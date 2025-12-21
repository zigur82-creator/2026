import { useState, useEffect, useMemo } from 'react';
import { Table, Checkbox, Button, message, Input, Flex } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { getRolePagePermissions, updateRolePagePermissions, type RolePagePermission } from '../api/role';
import { getMenus, type Menu } from '../api/menu';
import styled from 'styled-components';

interface RoleMenuDetailProps {
  roleCode?: string;
}

interface MenuPermissionRow {
  key: string;
  menuId: number;
  menuName: string;
  menuPath: string;
  pageId?: number;
  level: number;
  hasAccess: boolean;
  canRead: boolean;
  canWrite: boolean;
  canDelete: boolean;
  isParent: boolean;
}

const RoleMenuDetail = ({ roleCode }: RoleMenuDetailProps) => {
  const [menus, setMenus] = useState<Menu[]>([]);
  const [pagePermissions, setPagePermissions] = useState<RolePagePermission[]>([]);
  const [originalPagePermissions, setOriginalPagePermissions] = useState<RolePagePermission[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [searchText, setSearchText] = useState('');

  useEffect(() => {
    if (roleCode) {
      fetchData();
    }
  }, [roleCode]);

  const fetchData = async () => {
    if (!roleCode) return;
    
    try {
      setLoading(true);
      const [menusData, permissionsData] = await Promise.all([
        getMenus(),
        getRolePagePermissions(roleCode),
      ]);
      
      setMenus(menusData);
      setPagePermissions(permissionsData);
      setOriginalPagePermissions(permissionsData); // 원본 데이터 저장
    } catch (error: any) {
      console.error('데이터 조회 실패:', error);
      const errorMessage = error?.response?.status === 503 
        ? '서버에 연결할 수 없습니다. 백엔드 서버가 실행 중인지 확인해주세요.'
        : error?.response?.data?.detail || '데이터를 불러오는데 실패했습니다.';
      message.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const dataSource = useMemo(() => {
    if (menus.length === 0 || pagePermissions.length === 0) return [];

    const permissionMap = new Map<string, RolePagePermission>();
    pagePermissions.forEach(p => {
      permissionMap.set(p.page_path, p);
    });

    const rows: MenuPermissionRow[] = [];
    
    const buildRows = (items: Menu[], level: number = 0) => {
      items.forEach(menu => {
        const permission = permissionMap.get(menu.key);
        const isParent = menu.children && menu.children.length > 0;
        
        // permission이 있으면 해당 값 사용, 없으면 false
        rows.push({
          key: `menu-${menu.id}`,
          menuId: menu.id,
          menuName: menu.label,
          menuPath: menu.key,
          pageId: permission?.page_id,
          level,
          hasAccess: permission?.has_access ?? false,
          canRead: permission?.can_read ?? false,
          canWrite: permission?.can_write ?? false,
          canDelete: permission?.can_delete ?? false,
          isParent: isParent || false,
        });

        if (menu.children) {
          buildRows(menu.children, level + 1);
      }
      });
    };

    buildRows(menus);
    
    console.log('[RoleMenuDetail] dataSource 생성:', {
      menusCount: menus.length,
      permissionsCount: pagePermissions.length,
      rowsCount: rows.length,
      sampleRow: rows[0],
      samplePermission: pagePermissions[0]
    });
    
    return rows;
  }, [menus, pagePermissions]);

  const filteredDataSource = useMemo(() => {
    if (!searchText) return dataSource;
    
          const searchLower = searchText.toLowerCase();
    return dataSource.filter(row => 
      row.menuName.toLowerCase().includes(searchLower) ||
      row.menuPath.toLowerCase().includes(searchLower)
          );
  }, [dataSource, searchText]);

  const handleCheckboxChange = (
    pageId: number | undefined, 
    field: 'has_access' | 'can_read' | 'can_write' | 'can_delete', 
    checked: boolean
  ) => {
    if (!pageId) return; // pageId가 없으면 업데이트 안함

    setPagePermissions(prev => {
      return prev.map(p => {
        if (p.page_id === pageId) {
          return { ...p, [field]: checked };
        }
        return p;
      });
        });
    };

  const handleSelectAll = (field: 'has_access' | 'can_read' | 'can_write' | 'can_delete', checked: boolean) => {
                setPagePermissions(prev => 
      prev.map(p => ({ ...p, [field]: checked }))
                );
  };

  const allChecked = (field: 'has_access' | 'can_read' | 'can_write' | 'can_delete') => {
    if (pagePermissions.length === 0) return false;
    return pagePermissions.every(p => p[field]);
  };

  // 변경사항이 있는지 확인
  const hasChanges = useMemo(() => {
    if (pagePermissions.length !== originalPagePermissions.length) return true;
    
    return pagePermissions.some((current) => {
      const original = originalPagePermissions.find(o => o.page_id === current.page_id);
      if (!original) return true;
      
      return (
        current.has_access !== original.has_access ||
        current.can_read !== original.can_read ||
        current.can_write !== original.can_write ||
        current.can_delete !== original.can_delete
      );
    });
  }, [pagePermissions, originalPagePermissions]);

  const handleSave = async () => {
    if (!roleCode) return;
    
    try {
      setSaving(true);
      
      console.log('[RoleMenuDetail] 저장 시작:', { roleCode, pagePermissionsCount: pagePermissions.length });
      
      // pagePermissions를 기반으로 업데이트 (undefined를 false로 변환)
      const pagePermissionsToUpdate = pagePermissions.map(p => ({
        page_id: p.page_id,
        has_access: p.has_access ?? false,
        can_read: p.can_read ?? false,
        can_write: p.can_write ?? false,
        can_delete: p.can_delete ?? false,
      }));
      
      console.log('[RoleMenuDetail] 업데이트할 권한:', pagePermissionsToUpdate.slice(0, 3)); // 처음 3개만 로그
      
      await updateRolePagePermissions(roleCode, pagePermissionsToUpdate);
      
      console.log('[RoleMenuDetail] 저장 성공');
      message.success('메뉴 권한이 저장되었습니다.');
      
      // 원본 데이터 갱신
      setOriginalPagePermissions([...pagePermissions]);
    } catch (error: any) {
      console.error('[RoleMenuDetail] 메뉴 권한 저장 실패:', error);
      console.error('[RoleMenuDetail] 에러 상세:', {
        status: error?.response?.status,
        data: error?.response?.data,
        message: error?.message
      });
      
      const errorMessage = error?.response?.data?.detail || error?.message || '메뉴 권한 저장에 실패했습니다.';
      message.error(errorMessage);
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnsType<MenuPermissionRow> = [
    {
      title: () => <div style={{ paddingLeft: '15px' }}>메뉴명</div>,
      dataIndex: 'menuName',
      key: 'menuName',
      render: (text: string, record: MenuPermissionRow) => (
        <div style={{ paddingLeft: `${15 + record.level * 24}px` }}>
          <span style={{ fontWeight: record.level === 0 ? 600 : 400 }}>
            {text}
          </span>
          <span style={{ marginLeft: '8px', fontSize: '12px', color: '#999' }}>
            ({record.menuPath})
          </span>
        </div>
      ),
    },
    {
      title: () => (
        <Flex align="center" justify="center" gap={8}>
          <Checkbox
            checked={allChecked('has_access')}
            onChange={(e) => handleSelectAll('has_access', e.target.checked)}
          />
          <span>접근</span>
        </Flex>
      ),
      key: 'hasAccess',
      width: 120,
      align: 'center',
      onCell: () => ({
        style: { width: '120px', minWidth: '120px', maxWidth: '120px' }
      }),
      render: (_: any, record: MenuPermissionRow) => (
        <Checkbox
          checked={record.hasAccess}
          onChange={(e) => handleCheckboxChange(record.pageId, 'has_access', e.target.checked)}
          disabled={!record.pageId}
        />
      ),
    },
    {
      title: () => (
        <Flex align="center" justify="center" gap={8}>
          <Checkbox
            checked={allChecked('can_read')}
            onChange={(e) => handleSelectAll('can_read', e.target.checked)}
          />
          <span>조회</span>
        </Flex>
      ),
      key: 'canRead',
      width: 120,
      align: 'center',
      onCell: () => ({
        style: { width: '120px', minWidth: '120px', maxWidth: '120px' }
      }),
      render: (_: any, record: MenuPermissionRow) => (
        <Checkbox
          checked={record.canRead}
          onChange={(e) => handleCheckboxChange(record.pageId, 'can_read', e.target.checked)}
          disabled={!record.pageId}
        />
      ),
    },
    {
      title: () => (
        <Flex align="center" justify="center" gap={8}>
          <Checkbox
            checked={allChecked('can_write')}
            onChange={(e) => handleSelectAll('can_write', e.target.checked)}
          />
          <span>작성</span>
        </Flex>
      ),
      key: 'canWrite',
      width: 120,
      align: 'center',
      onCell: () => ({
        style: { width: '120px', minWidth: '120px', maxWidth: '120px' }
      }),
      render: (_: any, record: MenuPermissionRow) => (
        <Checkbox
          checked={record.canWrite}
          onChange={(e) => handleCheckboxChange(record.pageId, 'can_write', e.target.checked)}
          disabled={!record.pageId}
        />
      ),
    },
    {
      title: () => (
        <Flex align="center" justify="center" gap={8}>
          <Checkbox
            checked={allChecked('can_delete')}
            onChange={(e) => handleSelectAll('can_delete', e.target.checked)}
          />
          <span>삭제</span>
        </Flex>
      ),
      key: 'canDelete',
      width: 120,
      align: 'center',
      onCell: () => ({
        style: { width: '120px', minWidth: '120px', maxWidth: '120px' }
      }),
      render: (_: any, record: MenuPermissionRow) => (
        <Checkbox
          checked={record.canDelete}
          onChange={(e) => handleCheckboxChange(record.pageId, 'can_delete', e.target.checked)}
          disabled={!record.pageId}
        />
      ),
    },
  ];

  return (
    <Container>
      <ActionBarWrapper>
        <Flex align="center" gap={8} style={{ width: '100%', justifyContent: 'space-between' }}>
          <Input
            placeholder="메뉴명 또는 경로로 검색해주세요."
            allowClear
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
            style={{ width: 300 }}
          />
          <Button 
            type="primary" 
            onClick={handleSave} 
            loading={saving}
            disabled={!hasChanges}
          >
            저장
          </Button>
        </Flex>
      </ActionBarWrapper>
      
      <TableWrapper>
        <Table
          columns={columns}
          dataSource={filteredDataSource}
          loading={loading}
          pagination={false}
          size="middle"
          bordered
          scroll={{ y: 'calc(100vh - 280px)' }}
          tableLayout="fixed"
        />
      </TableWrapper>
    </Container>
  );
};

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  padding: 16px;
`;

const ActionBarWrapper = styled.div`
  display: flex;
  align-items: center;
  margin-bottom: 16px;
  padding: 16px;
  background-color: #f5f5f5;
  border-radius: 6px;
`;

const TableWrapper = styled.div`
  flex: 1;
  overflow: auto;
  
  .ant-table-wrapper {
    height: 100%;
  }
  
  .ant-table {
    font-size: 13px;
    table-layout: fixed !important;
  }
  
  .ant-table-thead > tr > th {
    background-color: #fafafa;
    font-weight: 600;
    padding: 12px 8px;
    
    &:nth-child(2),
    &:nth-child(3),
    &:nth-child(4),
    &:nth-child(5) {
      width: 120px !important;
      min-width: 120px !important;
      max-width: 120px !important;
    }
  }
  
  .ant-table-tbody > tr > td {
    padding: 8px;
    
    &:nth-child(2),
    &:nth-child(3),
    &:nth-child(4),
    &:nth-child(5) {
      width: 120px !important;
      min-width: 120px !important;
      max-width: 120px !important;
    }
  }
  
  .ant-table colgroup col {
    &:nth-child(2),
    &:nth-child(3),
    &:nth-child(4),
    &:nth-child(5) {
      width: 120px !important;
    }
  }
`;

export default RoleMenuDetail;
