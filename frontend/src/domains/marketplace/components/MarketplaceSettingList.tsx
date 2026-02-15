/**
 * 스토어별 API 키 관리 페이지
 * 상점별 정보 제공 및 API 관리
 */
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Input, message, Empty, Flex, Typography, Modal, Form, Switch, Select, Tag, Tooltip } from 'antd';
import {
  EditOutlined,
  PlusOutlined,
  DeleteOutlined,
  QuestionCircleOutlined,
  ApiOutlined,
} from '@ant-design/icons';
import {
  marketplaceSettingApi,
  type MarketplaceSetting,
  type MarketplaceSettingCreateRequest,
  type MarketplaceSettingUpdateRequest,
  type InflowStatus,
} from '../api/marketplaceSetting';
import { getMarketplaceSites, type MarketplaceSite } from '../api/marketplace';
import { PageLayout, PageHeader, TableActionBar, TableWrapper } from '../../../shared/components/layout';
import DataTable, { type Column } from '../../../shared/components/base/DataTable';
import './MarketplaceSettingList.css';

const { Text } = Typography;

const MarketplaceSettingList = () => {
  const navigate = useNavigate();
  const [settings, setSettings] = useState<MarketplaceSetting[]>([]);
  const [marketplaceSites, setMarketplaceSites] = useState<MarketplaceSite[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [statusFilter] = useState<'all' | 'active' | 'inactive' | 'connected' | 'disconnected'>('all');
  const [modalVisible, setModalVisible] = useState(false);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [deletingSettingId, setDeletingSettingId] = useState<number | null>(null);
  const [editingSetting, setEditingSetting] = useState<MarketplaceSetting | null>(null);
  const [form] = Form.useForm();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortField, setSortField] = useState<string | undefined>(undefined);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc' | null>(null);
  const [inflowStatuses, setInflowStatuses] = useState<Record<number, InflowStatus>>({});
  const [loadingInflowStatuses, setLoadingInflowStatuses] = useState<Set<number>>(new Set());

  const fetchSettings = useCallback(async () => {
    try {
      setLoading(true);
      const response = await marketplaceSettingApi.getSettings();
      setSettings(response.data);
      
      // 쿠팡 설정에 대해서만 상품 등록 현황 조회
      const coupangSettings = response.data.filter(
        s => s.marketplace_type === 'Coupang' && s.has_api_key && s.has_api_secret
      );
      
      // 각 설정에 대해 상품 등록 현황 조회
      for (const setting of coupangSettings) {
        fetchInflowStatus(setting.id);
      }
    } catch (error) {
      console.error('마켓플레이스 설정 목록 조회 실패:', error);
      message.error('마켓플레이스 설정 목록을 불러오는데 실패했습니다.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchInflowStatus = useCallback(async (settingId: number) => {
    if (loadingInflowStatuses.has(settingId)) {
      return; // 이미 로딩 중이면 스킵
    }
    
    try {
      setLoadingInflowStatuses(prev => new Set(prev).add(settingId));
      const response = await marketplaceSettingApi.getInflowStatus(settingId);
      
      if (response.success && response.data) {
        setInflowStatuses(prev => ({
          ...prev,
          [settingId]: response.data,
        }));
        
        // settings 상태도 업데이트
        setSettings(prev => prev.map(s => 
          s.id === settingId 
            ? { 
                ...s, 
                restricted: response.data.restricted,
                registeredCount: response.data.registeredCount,
                permittedCount: response.data.permittedCount,
              }
            : s
        ));
      }
    } catch (error) {
      console.error(`상품 등록 현황 조회 실패 (설정 ID: ${settingId}):`, error);
      // 에러가 발생해도 계속 진행 (조용히 실패)
    } finally {
      setLoadingInflowStatuses(prev => {
        const newSet = new Set(prev);
        newSet.delete(settingId);
        return newSet;
      });
    }
  }, [loadingInflowStatuses]);

  const fetchMarketplaceSites = useCallback(async () => {
    try {
      const response = await getMarketplaceSites();
      setMarketplaceSites(response.items);
    } catch (error) {
      console.error('마켓플레이스 사이트 목록 조회 실패:', error);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
    fetchMarketplaceSites();
  }, [fetchSettings, fetchMarketplaceSites]);

  const handleAdd = () => {
    setEditingSetting(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEdit = useCallback((setting: MarketplaceSetting) => {
    setEditingSetting(setting);
    marketplaceSettingApi.getSetting(setting.id).then((response) => {
      const detail = response.data;
      // user_configuration에서 업체코드, Wing ID 추출 (컬럼 값 없을 때 fallback)
      let companyCode = '';
      let vendorUserIdFromConfig = '';
      if (detail.user_configuration) {
        try {
          const config = JSON.parse(detail.user_configuration);
          companyCode = config.company_code || '';
          vendorUserIdFromConfig = config.vendor_user_id || config.vendorUserId || '';
        } catch (e) {
          // JSON 파싱 실패 시 무시
        }
      }
      const wingId = detail.vendor_user_id ?? vendorUserIdFromConfig;

      form.setFieldsValue({
        marketplace_site_id: detail.marketplace_site_id,
        company_code: companyCode,
        vendor_user_id: wingId,
        api_key: detail.api_key || '',
        api_secret: detail.api_secret || '',
      });
      setModalVisible(true);
    }).catch((error) => {
      console.error('설정 상세 조회 실패:', error);
      message.error('설정 정보를 불러오는데 실패했습니다.');
    });
  }, [form]);

  const handleDelete = useCallback((settingId: number) => {
    setDeletingSettingId(settingId);
    setDeleteModalVisible(true);
  }, []);

  const handleDeleteConfirm = useCallback(async () => {
    if (!deletingSettingId) return;
    
    try {
      await marketplaceSettingApi.deleteSetting(deletingSettingId);
      message.success('스토어 설정이 삭제되었습니다.');
      setDeleteModalVisible(false);
      setDeletingSettingId(null);
      await fetchSettings();
    } catch (error: any) {
      console.error('스토어 설정 삭제 실패:', error);
      const errorMessage = error?.response?.data?.detail || error?.message || '스토어 설정 삭제에 실패했습니다.';
      message.error(errorMessage);
    }
  }, [deletingSettingId, fetchSettings]);

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      
      // user_configuration JSON 생성 (업체코드, Wing ID 포함)
      const config: Record<string, string> = {};
      if (values.company_code) config.company_code = values.company_code;
      if (values.vendor_user_id?.trim()) config.vendor_user_id = values.vendor_user_id.trim();
      const userConfiguration = Object.keys(config).length > 0 ? JSON.stringify(config) : null;
      
      if (editingSetting) {
        const updateData: MarketplaceSettingUpdateRequest = {
          api_key: values.api_key || undefined,
          api_secret: values.api_secret && values.api_secret.trim() ? values.api_secret : undefined,
          user_configuration: userConfiguration || undefined,
          vendor_user_id: values.vendor_user_id?.trim() || undefined,
        };
        await marketplaceSettingApi.updateSetting(editingSetting.id, updateData);
        message.success('스토어 설정이 수정되었습니다.');
      } else {
        const createData: MarketplaceSettingCreateRequest = {
          marketplace_site_id: Number(values.marketplace_site_id),
          is_enabled: true, // 기본값으로 활성화
          api_key: values.api_key || undefined,
          api_secret: values.api_secret || undefined,
          user_configuration: userConfiguration || undefined,
          vendor_user_id: values.vendor_user_id?.trim() || undefined,
        };
        await marketplaceSettingApi.createSetting(createData);
        message.success('스토어 설정이 생성되었습니다.');
      }
      
      setModalVisible(false);
      form.resetFields();
      await fetchSettings();
    } catch (error: any) {
      console.error('스토어 설정 저장 실패:', error);
      const errorMessage = error?.response?.data?.detail || error?.message || (editingSetting ? '스토어 설정 수정에 실패했습니다.' : '스토어 설정 생성에 실패했습니다.');
      message.error(errorMessage);
    }
  };

  const handleToggleStatus = async (setting: MarketplaceSetting) => {
    try {
      await marketplaceSettingApi.updateSetting(setting.id, {
        is_enabled: !setting.is_enabled,
      });
      message.success(`스토어가 ${!setting.is_enabled ? '활성화' : '비활성화'}되었습니다.`);
      await fetchSettings();
    } catch (error: any) {
      console.error('스토어 상태 변경 실패:', error);
      message.error('스토어 상태 변경에 실패했습니다.');
    }
  };

  const handleTestConnection = useCallback(async (setting: MarketplaceSetting) => {
    // API 키가 없으면 경고
    if (!setting.has_api_key) {
      message.warning('API 키가 등록되지 않았습니다. 먼저 API 키를 등록해주세요.');
      return;
    }

    // 상세 정보 가져오기
    try {
      const response = await marketplaceSettingApi.getSetting(setting.id);
      const detail = response.data;
      
      // API 문서 페이지로 이동 (상태 전달)
      // marketplace 타입을 소문자로 변환하여 쿼리 파라미터로 전달
      const marketplaceParam = detail.marketplace_type?.toLowerCase() || 'coupang';
      navigate(`/sellers/apidocs?marketplace=${marketplaceParam}`, {
        state: {
          setting: detail,
          apiKey: detail.api_key,
          apiSecret: detail.api_secret,
          marketplaceType: detail.marketplace_type,
        },
      });
    } catch (error: any) {
      console.error('설정 상세 조회 실패:', error);
      message.error('설정 정보를 불러오는데 실패했습니다.');
    }
  }, [navigate]);

  // 필터링 및 정렬된 데이터
  const filteredSettings = useMemo(() => {
    let filtered = settings;
    
    // 검색 필터
    if (searchText) {
      const lowerSearch = searchText.toLowerCase();
      filtered = filtered.filter(setting =>
        setting.marketplace_name.toLowerCase().includes(lowerSearch) ||
        setting.marketplace_type.toLowerCase().includes(lowerSearch)
      );
    }
    
    // 상태 필터
    if (statusFilter !== 'all') {
      if (statusFilter === 'active') {
        filtered = filtered.filter(s => s.is_enabled);
      } else if (statusFilter === 'inactive') {
        filtered = filtered.filter(s => !s.is_enabled);
      } else if (statusFilter === 'connected') {
        filtered = filtered.filter(s => s.has_api_key && s.is_enabled);
      } else if (statusFilter === 'disconnected') {
        filtered = filtered.filter(s => !s.has_api_key || !s.is_enabled);
      }
    }
    
    // 정렬
    if (sortField && sortOrder) {
      filtered = [...filtered].sort((a, b) => {
        const aValue = a[sortField as keyof MarketplaceSetting];
        const bValue = b[sortField as keyof MarketplaceSetting];
        
        if (aValue === null || aValue === undefined) return 1;
        if (bValue === null || bValue === undefined) return -1;
        
        if (typeof aValue === 'string' && typeof bValue === 'string') {
          return sortOrder === 'asc' 
            ? aValue.localeCompare(bValue, 'ko')
            : bValue.localeCompare(aValue, 'ko');
        }
        
        if (typeof aValue === 'number' && typeof bValue === 'number') {
          return sortOrder === 'asc' ? aValue - bValue : bValue - aValue;
        }
        
        if (aValue && bValue && typeof aValue === 'object' && typeof bValue === 'object' && 
            'getTime' in aValue && 'getTime' in bValue && 
            typeof (aValue as any).getTime === 'function' && typeof (bValue as any).getTime === 'function') {
          const aTime = (aValue as any).getTime();
          const bTime = (bValue as any).getTime();
          return sortOrder === 'asc' 
            ? aTime - bTime
            : bTime - aTime;
        }
        
        // 날짜 문자열 비교
        if (typeof aValue === 'string' && typeof bValue === 'string') {
          const aDate = new Date(aValue);
          const bDate = new Date(bValue);
          if (!isNaN(aDate.getTime()) && !isNaN(bDate.getTime())) {
            return sortOrder === 'asc'
              ? aDate.getTime() - bDate.getTime()
              : bDate.getTime() - aDate.getTime();
          }
        }
        
        return 0;
      });
    }
    
    return filtered;
  }, [settings, searchText, statusFilter, sortField, sortOrder]);

  const handleSort = (field: string, order: 'asc' | 'desc' | null) => {
    setSortField(field);
    setSortOrder(order);
  };

  // 통계 계산
  const stats = useMemo(() => {
    const total = settings.length;
    const active = settings.filter(s => s.is_enabled).length;
    const connected = settings.filter(s => s.has_api_key && s.is_enabled).length;
    const withApiKey = settings.filter(s => s.has_api_key).length;
    
    return { total, active, connected, withApiKey };
  }, [settings]);

  // 등록 가능한 마켓플레이스 사이트
  const availableMarketplaceSites = useMemo(() => {
    const settingSiteIds = new Set(settings.map(s => s.marketplace_site_id));
    return marketplaceSites.filter(site => !settingSiteIds.has(site.id));
  }, [marketplaceSites, settings]);

  // 페이지네이션된 데이터
  const paginatedData = useMemo(() => {
    const start = (page - 1) * pageSize;
    const end = start + pageSize;
    return filteredSettings.slice(start, end);
  }, [filteredSettings, page, pageSize]);

  const formatDate = (dateString: string | null): string => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleString('ko-KR', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getStatusTag = (setting: MarketplaceSetting) => {
    if (!setting.is_enabled) {
      return <Tag color="default">비활성</Tag>;
    }
    if (!setting.has_api_key) {
      return <Tag color="warning">API 키 미등록</Tag>;
    }
    return <Tag color="success">연결됨</Tag>;
  };

  const columns: Column<MarketplaceSetting>[] = [
    {
      key: 'no',
      title: 'NO',
      width: 80,
      align: 'center',
      fixed: 'left',
      render: (_value, _record, index) => {
        const start = (page - 1) * pageSize;
        return start + index + 1;
      },
    },
    {
      key: 'marketplace_name',
      title: '스토어 이름',
      dataIndex: 'marketplace_name',
      width: 200,
      sortable: true,
      align: 'center',
      render: (_value, record) => (
        <div style={{ fontWeight: 500 }}>
          {record.marketplace_name} ({record.marketplace_type})
        </div>
      ),
    },
    {
      key: 'status',
      title: '상태',
      dataIndex: 'is_enabled',
      width: 120,
      sortable: true,
      align: 'center',
      render: (_, record) => getStatusTag(record),
    },
    {
      key: 'is_enabled',
      title: 'ON/OFF',
      dataIndex: 'is_enabled',
      width: 100,
      sortable: true,
      align: 'center',
      render: (_, record) => (
        <Switch
          checked={record.is_enabled}
          onChange={() => handleToggleStatus(record)}
          size="small"
        />
      ),
    },
    {
      key: 'vendor_user_id',
      title: 'Wing ID',
      dataIndex: 'vendor_user_id',
      width: 140,
      align: 'center',
      render: (_, record) => (
        <span style={{ fontSize: '12px' }}>
          {record.marketplace_type === 'Coupang' ? (record.vendor_user_id || '-') : '-'}
        </span>
      ),
    },
    {
      key: 'api_key',
      title: 'Access Key',
      dataIndex: 'api_key',
      width: 200,
      sortable: true,
      align: 'center',
      render: (_, record) => {
        return (
          <div style={{ fontSize: '12px', color: '#000' }}>
            {record.api_key || '-'}
          </div>
        );
      },
    },
    {
      key: 'api_secret',
      title: 'Secret Key',
      dataIndex: 'api_secret',
      width: 200,
      sortable: true,
      align: 'center',
      render: (_, record) => {
        return (
          <div style={{ fontSize: '12px', color: '#000' }}>
            {record.api_secret || '-'}
          </div>
        );
      },
    },
    {
      key: 'restricted',
      title: '생성 불가여부',
      dataIndex: 'restricted',
      width: 120,
      align: 'center',
      render: (_, record) => {
        const status = inflowStatuses[record.id];
        if (record.marketplace_type !== 'Coupang' || !record.has_api_key || !record.has_api_secret) {
          return <span style={{ color: '#999' }}>-</span>;
        }
        if (loadingInflowStatuses.has(record.id)) {
          return <span style={{ color: '#999' }}>조회 중...</span>;
        }
        if (!status && record.restricted === undefined) {
          return <span style={{ color: '#999' }}>-</span>;
        }
        const isRestricted = status?.restricted ?? record.restricted ?? false;
        return (
          <Tag color={isRestricted ? 'error' : 'success'}>
            {isRestricted ? '생성 불가' : '생성 가능'}
          </Tag>
        );
      },
    },
    {
      key: 'product_status',
      title: '상태',
      dataIndex: 'registeredCount',
      width: 180,
      align: 'center',
      render: (_, record) => {
        const status = inflowStatuses[record.id];
        if (record.marketplace_type !== 'Coupang' || !record.has_api_key || !record.has_api_secret) {
          return <span style={{ color: '#999' }}>-</span>;
        }
        if (loadingInflowStatuses.has(record.id)) {
          return <span style={{ color: '#999' }}>조회 중...</span>;
        }
        if (!status && record.registeredCount === undefined) {
          return <span style={{ color: '#999' }}>-</span>;
        }
        const registeredCount = status?.registeredCount ?? record.registeredCount ?? 0;
        const permittedCount = status?.permittedCount ?? record.permittedCount ?? null;
        
        if (permittedCount === null) {
          return (
            <div style={{ fontSize: '13px' }}>
              {registeredCount.toLocaleString()} / 제한없음
            </div>
          );
        }
        
        return (
          <div style={{ fontSize: '13px' }}>
            {registeredCount.toLocaleString()} / {permittedCount.toLocaleString()}
          </div>
        );
      },
    },
    {
      key: 'last_sync',
      title: '마지막 동기화',
      dataIndex: 'last_registered_at',
      width: 180,
      sortable: true,
      align: 'center',
      render: (_, record) => (
        <div style={{ fontSize: '13px' }}>
          {formatDate(record.last_registered_at)}
        </div>
      ),
    },
    {
      key: 'actions',
      title: '작업',
      width: 120,
      align: 'center',
      fixed: 'right',
      render: (_, record) => (
        <Flex gap={8} justify="center">
          <Button
            type="text"
            size="small"
            icon={<ApiOutlined />}
            onClick={() => handleTestConnection(record)}
            title="API 테스트"
            disabled={!record.has_api_key}
          />
          <Button
            type="text"
            size="small"
            icon={<EditOutlined />}
            onClick={() => handleEdit(record)}
            title="수정"
          />
          <Button
            type="text"
            size="small"
            danger
            icon={<DeleteOutlined />}
            onClick={() => handleDelete(record.id)}
            title="삭제"
          />
        </Flex>
      ),
    },
  ];

  return (
    <PageLayout header={<PageHeader />}>
      <div className="marketplace-setting-container">
        {/* 상단 통계 요약 카드 */}
        <div className="summary-section">
          <div className="summary-header">
            <Text strong style={{ fontSize: '16px' }}>스토어 연결 현황</Text>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={handleAdd}
              disabled={availableMarketplaceSites.length === 0}
            >
              스토어 추가
            </Button>
          </div>
          <div className="summary-cards">
            <div className="summary-card">
              <div className="card-header">
                <Text type="secondary" style={{ fontSize: '13px' }}>전체 스토어</Text>
                <Tooltip title="등록된 모든 스토어의 개수입니다.">
                  <QuestionCircleOutlined style={{ color: '#8c8c8c', fontSize: '14px', cursor: 'help' }} />
                </Tooltip>
              </div>
              <div className="card-value">{stats.total}개</div>
            </div>
            <div className="summary-card">
              <div className="card-header">
                <Text type="secondary" style={{ fontSize: '13px' }}>활성 스토어</Text>
                <Tooltip title="현재 활성화된 스토어의 개수입니다.">
                  <QuestionCircleOutlined style={{ color: '#8c8c8c', fontSize: '14px', cursor: 'help' }} />
                </Tooltip>
              </div>
              <div className="card-value" style={{ color: '#52c41a' }}>{stats.active}개</div>
            </div>
            <div className="summary-card">
              <div className="card-header">
                <Text type="secondary" style={{ fontSize: '13px' }}>연결된 스토어</Text>
                <Tooltip title="API 키가 등록되어 있고 활성화된 스토어의 개수입니다.">
                  <QuestionCircleOutlined style={{ color: '#8c8c8c', fontSize: '14px', cursor: 'help' }} />
                </Tooltip>
              </div>
              <div className="card-value" style={{ color: '#1890ff' }}>{stats.connected}개</div>
            </div>
            <div className="summary-card">
              <div className="card-header">
                <Text type="secondary" style={{ fontSize: '13px' }}>API 키 등록</Text>
                <Tooltip title="API 키가 등록된 스토어의 개수입니다.">
                  <QuestionCircleOutlined style={{ color: '#8c8c8c', fontSize: '14px', cursor: 'help' }} />
                </Tooltip>
              </div>
              <div className="card-value">{stats.withApiKey}개</div>
            </div>
          </div>
        </div>

        {/* 스토어 목록 테이블 */}
        <TableActionBar>
          <div className="table-search-wrapper">
            <input
              type="text"
              placeholder="검색어 입력"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                }
              }}
              className="table-search-input"
            />
            {searchText && (
              <button
                type="button"
                onClick={() => setSearchText('')}
                className="table-search-clear"
                aria-label="검색어 지우기"
              >
                ×
              </button>
            )}
          </div>
        </TableActionBar>

        <TableWrapper>
          <DataTable
            columns={columns}
            dataSource={paginatedData}
            rowKey="id"
            loading={loading}
            emptyText={<Empty description="등록된 스토어가 없습니다." />}
            pagination={{
              current: page,
              pageSize: pageSize,
              total: filteredSettings.length,
              onChange: (newPage, newPageSize) => {
                setPage(newPage);
                if (newPageSize) setPageSize(newPageSize);
              },
              showTotal: (total) => `총 ${total}개`,
            }}
            sort={{
              field: sortField,
              order: sortOrder,
              onChange: handleSort,
            }}
          />
        </TableWrapper>

        {/* 추가/수정 모달 */}
        <Modal
          title={editingSetting ? '스토어 설정 수정' : '스토어 설정 추가'}
          open={modalVisible}
          onOk={handleSubmit}
          onCancel={() => {
            setModalVisible(false);
            form.resetFields();
          }}
          width={600}
          okText="저장"
          cancelText="취소"
          centered
        >
          <Form
            form={form}
            layout="vertical"
          >
            <Form.Item
              name="marketplace_site_id"
              label="스토어"
              rules={[{ required: true, message: '스토어를 선택해주세요' }]}
            >
              <Select 
                placeholder="스토어를 선택하세요"
                disabled={!!editingSetting}
              >
                {editingSetting ? (
                  <Select.Option value={editingSetting.marketplace_site_id}>
                    {editingSetting.marketplace_name} ({editingSetting.marketplace_type})
                  </Select.Option>
                ) : (
                  availableMarketplaceSites.map((site) => (
                    <Select.Option key={site.id} value={site.id}>
                      {site.marketplace_name} ({site.marketplace_type})
                    </Select.Option>
                  ))
                )}
              </Select>
            </Form.Item>

            <Form.Item
              name="company_code"
              label="업체코드"
            >
              <Input placeholder="업체코드를 입력하세요" />
            </Form.Item>

            <Form.Item
              name="vendor_user_id"
              label={
                <span>
                  Wing ID (쿠팡){' '}
                  <Tooltip title="쿠팡 Wing 로그인 시 사용하는 ID. 출고지/반품지 조회 및 상품 등록 시 사용됩니다.">
                    <QuestionCircleOutlined style={{ color: '#8c8c8c', cursor: 'help' }} />
                  </Tooltip>
                </span>
              }
            >
              <Input placeholder="쿠팡 Wing 로그인 ID를 입력하세요" />
            </Form.Item>

            <Form.Item
              name="api_key"
              label="Access Key"
            >
              <Input placeholder="Access Key를 입력하세요" />
            </Form.Item>

            <Form.Item
              name="api_secret"
              label="Secret Key"
            >
              <Input
                placeholder={editingSetting ? '기존 값 유지 (변경하려면 입력)' : 'Secret Key를 입력하세요'}
              />
            </Form.Item>
          </Form>
        </Modal>

        {/* 삭제 확인 모달 */}
        <Modal
          title="스토어 설정 삭제"
          open={deleteModalVisible}
          onOk={handleDeleteConfirm}
          onCancel={() => {
            setDeleteModalVisible(false);
            setDeletingSettingId(null);
          }}
          okText="삭제"
          cancelText="취소"
          okButtonProps={{ danger: true }}
        >
          <p>정말로 이 스토어 설정을 삭제하시겠습니까?</p>
          <p style={{ color: '#999', fontSize: '12px' }}>삭제된 설정은 복구할 수 없습니다.</p>
        </Modal>
      </div>
    </PageLayout>
  );
};

export default MarketplaceSettingList;
