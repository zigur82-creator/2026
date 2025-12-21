import { useState, useEffect, useCallback, useMemo } from 'react';
import { Button, Input, message, Empty, Flex, Typography, Modal, Form } from 'antd';
import {
  EditOutlined,
  SearchOutlined,
  PlusOutlined,
  DeleteOutlined,
} from '@ant-design/icons';
import { getRoles, createRole, updateRole, deleteRole, type Role, type RoleCreateRequest, type RoleUpdateRequest } from '../api/role';
import RoleDetail from './RoleDetail';
import styled from 'styled-components';
import './RoleList.css';

const { Text } = Typography;

const RoleList = () => {
  const [roles, setRoles] = useState<Role[]>([]);
  const [searchText, setSearchText] = useState('');
  const [selectedRole, setSelectedRole] = useState<Role | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [deletingRoleCode, setDeletingRoleCode] = useState<string | null>(null);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [form] = Form.useForm();

  const fetchRoles = useCallback(async () => {
    try {
      const response = await getRoles({
        search_text: searchText || undefined,
      });
      setRoles(response.items);
    } catch (error) {
      console.error('역할 목록 조회 실패:', error);
      message.error('역할 목록을 불러오는데 실패했습니다.');
    }
  }, [searchText]);

  useEffect(() => {
    fetchRoles();
  }, [fetchRoles]);

  const handleSearch = (value: string) => {
    setSearchText(value);
  };

  const handleAdd = () => {
    setEditingRole(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEdit = useCallback((role: Role, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
    }
    setEditingRole(role);
    form.setFieldsValue({
      role_name: role.role_name,
      description: role.description || '',
    });
    setModalVisible(true);
  }, [form]);

  const handleDelete = useCallback((roleCode: string) => {
    setDeletingRoleCode(roleCode);
    setDeleteModalVisible(true);
  }, []);

  const handleDeleteConfirm = useCallback(async () => {
    if (!deletingRoleCode) return;
    
    try {
      await deleteRole(deletingRoleCode);
      message.success('역할이 삭제되었습니다.');
      if (selectedRole?.role_code === deletingRoleCode) {
        setSelectedRole(null);
      }
      setDeleteModalVisible(false);
      setDeletingRoleCode(null);
      await fetchRoles();
    } catch (error: any) {
      console.error('역할 삭제 실패:', error);
      const errorMessage = error?.response?.data?.detail || error?.message || '역할 삭제에 실패했습니다.';
      message.error(errorMessage);
    }
  }, [deletingRoleCode, selectedRole, fetchRoles]);

  const handleDeleteCancel = useCallback(() => {
    setDeleteModalVisible(false);
    setDeletingRoleCode(null);
  }, []);

  // role_name을 기반으로 role_code 자동 생성
  const generateRoleCode = (roleName: string): string => {
    if (!roleName) return '';
    
    // 한글, 영문, 숫자, 공백을 처리하여 영문 대문자 코드로 변환
    // 예: "관리자" -> "ADMIN", "일반 사용자" -> "USER"
    const roleCodeMap: { [key: string]: string } = {
      '관리자': 'ADMIN',
      '일반 사용자': 'USER',
      '사용자': 'USER',
      '게스트': 'GUEST',
      '게스트 사용자': 'GUEST',
    };
    
    // 매핑된 값이 있으면 사용
    if (roleCodeMap[roleName]) {
      return roleCodeMap[roleName];
    }
    
    // 영문인 경우 대문자로 변환하고 공백을 언더스코어로 변경
    if (/^[a-zA-Z0-9\s]+$/.test(roleName)) {
      return roleName.toUpperCase().replace(/\s+/g, '_').replace(/[^A-Z0-9_]/g, '');
    }
    
    // 한글인 경우 간단한 변환 (첫 글자 기반)
    // 더 정확한 변환이 필요하면 라이브러리 사용 고려
    const firstChar = roleName.charAt(0);
    const charMap: { [key: string]: string } = {
      '관': 'ADMIN',
      '일': 'USER',
      '게': 'GUEST',
      '운': 'OPERATOR',
      '개': 'DEVELOPER',
    };
    
    if (charMap[firstChar]) {
      return charMap[firstChar];
    }
    
    // 기본값: ROLE_ + 타임스탬프 기반 코드
    return `ROLE_${Date.now().toString(36).toUpperCase()}`;
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      
      if (editingRole) {
        // 수정
        const updateData: RoleUpdateRequest = {
          role_name: values.role_name,
          description: values.description,
        };
        await updateRole(editingRole.role_code, updateData);
        message.success('역할이 수정되었습니다.');
      } else {
        // 생성 - role_code 자동 생성
        const autoRoleCode = generateRoleCode(values.role_name);
        const createData: RoleCreateRequest = {
          role_code: autoRoleCode,
          role_name: values.role_name,
          description: values.description,
        };
        await createRole(createData);
        message.success('역할이 생성되었습니다.');
      }
      
      setModalVisible(false);
      form.resetFields();
      await fetchRoles();
    } catch (error) {
      console.error('역할 저장 실패:', error);
      message.error(editingRole ? '역할 수정에 실패했습니다.' : '역할 생성에 실패했습니다.');
    }
  };

  const handleRoleClick = (role: Role) => {
    setSelectedRole(role);
  };

  const filteredRoles = useMemo(() => {
    if (!searchText) return roles;
    return roles.filter(role =>
      role.role_code.toLowerCase().includes(searchText.toLowerCase()) ||
      role.role_name.toLowerCase().includes(searchText.toLowerCase()) ||
      (role.description && role.description.toLowerCase().includes(searchText.toLowerCase()))
    );
  }, [roles, searchText]);

  return (
    <StyledFlex vertical>
      {/* 상단 액션 바 */}
      <ActionBarWrapper>
        <Text style={{ fontWeight: '500', fontSize: '16px', whiteSpace: 'nowrap' }}>
          역할 관리
        </Text>
      </ActionBarWrapper>

      {/* 메인 컨텐츠 영역 */}
      <TableWrapper>
        <Flex flex={1} style={{ alignItems: 'flex-start', overflow: 'hidden' }} gap={24}>
          {/* 좌측: 역할 리스트 */}
          <Flex
            style={{
              height: '100%',
              border: '1px solid #D9D9D9',
              width: '340px',
              padding: '8px 12px',
              borderRadius: '8px',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <Input
              placeholder="역할명으로 검색"
              allowClear
              value={searchText}
              onChange={(e) => handleSearch(e.target.value)}
              prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
              style={{ width: '100%', marginBottom: '12px', flexShrink: 0 }}
            />
            <RoleListWrapper style={{ flex: 1, overflow: 'auto', minHeight: 0, width: '100%' }}>
              {filteredRoles.length > 0 ? (
                <RoleItemsList>
                  {filteredRoles.map((role) => (
                    <RoleItem
                      key={role.role_code}
                      onClick={() => handleRoleClick(role)}
                      className={selectedRole?.role_code === role.role_code ? 'selected' : ''}
                    >
                      <Flex justify="space-between" align="center" style={{ width: '100%' }}>
                        <Flex vertical style={{ flex: 1, minWidth: 0 }}>
                          <Flex align="center" gap={8}>
                            <Text strong style={{ fontSize: '14px' }}>{role.role_name}</Text>
                            <Text type="secondary" style={{ fontSize: '12px' }}>
                              ({role.role_code})
                            </Text>
                          </Flex>
                          {role.description && (
                            <Text type="secondary" style={{ fontSize: '12px', marginTop: '4px' }}>
                              {role.description}
                            </Text>
                          )}
                        </Flex>
                        <Flex gap={4} onClick={(e) => e.stopPropagation()}>
                          <Button
                            type="text"
                            size="small"
                            icon={<EditOutlined />}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleEdit(role, e);
                            }}
                            style={{ padding: '0 4px', height: 'auto' }}
                          />
                          <Button
                            type="text"
                            size="small"
                            danger
                            icon={<DeleteOutlined />}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDelete(role.role_code);
                            }}
                            style={{ padding: '0 4px', height: 'auto' }}
                          />
                        </Flex>
                      </Flex>
                    </RoleItem>
                  ))}
                </RoleItemsList>
              ) : (
                <Empty description="역할이 없습니다." style={{ marginTop: '40px' }} />
              )}
            </RoleListWrapper>
            {/* 역할 리스트 하단 버튼 */}
            <Flex style={{ height: '40px', marginTop: 'auto', borderTop: '1px solid #f0f0f0', flexShrink: 0 }}>
              <Flex flex={1} align="center" justify="center">
                <Button
                  type="text"
                  icon={<PlusOutlined />}
                  onClick={handleAdd}
                >
                  추가
                </Button>
              </Flex>
            </Flex>
          </Flex>

          {/* 우측: 역할 상세 */}
          <Flex
            vertical
            flex={1}
            style={{
              minWidth: 0,
              overflow: 'hidden',
              height: '100%',
            }}
          >
            {selectedRole ? (
              <DetailContainer>
                <RoleDetail roleCode={selectedRole.role_code} />
              </DetailContainer>
            ) : (
              <Flex flex={1} align="center" justify="center" style={{ color: '#999' }}>
                <Empty description="역할을 선택해 주세요." />
              </Flex>
            )}
          </Flex>
        </Flex>
      </TableWrapper>

      {/* 역할 추가/수정 모달 */}
      <Modal
        title={editingRole ? '역할 수정' : '역할 추가'}
        open={modalVisible}
        onOk={handleSubmit}
        onCancel={() => {
          setModalVisible(false);
          form.resetFields();
        }}
        okText="저장"
        cancelText="취소"
        width={400}
        centered
      >
        <Form
          form={form}
          layout="vertical"
        >
          <Form.Item
            name="role_name"
            label="역할명"
            rules={[{ required: true, message: '역할명을 입력해주세요.' }]}
          >
            <Input placeholder="예: 관리자, 일반 사용자" />
          </Form.Item>
          <Form.Item
            name="description"
            label="설명"
          >
            <Input.TextArea rows={3} placeholder="역할에 대한 설명을 입력해주세요." />
          </Form.Item>
        </Form>
      </Modal>

      {/* 역할 삭제 모달 */}
      <Modal
        title="역할 삭제"
        open={deleteModalVisible}
        onOk={handleDeleteConfirm}
        onCancel={handleDeleteCancel}
        okText="삭제"
        cancelText="취소"
        okType="danger"
        width={400}
        centered
      >
        <p>역할을 삭제하시겠습니까?</p>
        <p style={{ color: '#ff4d4f', marginTop: 8 }}>삭제된 역할은 복구할 수 없습니다.</p>
      </Modal>
    </StyledFlex>
  );
};

const StyledFlex = styled(Flex)`
  height: 100%;
  overflow: hidden;
`;

const ActionBarWrapper = styled.div`
  padding: 16px 20px;
  background-color: #fff;
  border-bottom: 1px solid #d9d9d9;
  border-radius: 6px 6px 0 0;
`;

const TableWrapper = styled.div`
  flex: 1;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 8px;
  border-radius: 0 0 6px 6px;
  background-color: #fff;
  padding: 16px;
  width: 100%;
`;

const DetailContainer = styled.div`
  padding: 20px;
  background: #fff;
  border-radius: 6px;
  border: 1px solid #d9d9d9;
  height: 100%;
  overflow: auto;
  display: flex;
  flex-direction: column;
`;

const RoleListWrapper = styled(Flex)`
  width: 100%;
`;

const RoleItemsList = styled.div`
  width: 100%;
`;

const RoleItem = styled.div`
  padding: 12px;
  margin-bottom: 8px;
  border: 1px solid #f0f0f0;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
  
  &:hover {
    background-color: #f5f5f5;
    border-color: #d9d9d9;
  }
  
  &.selected {
    background-color: #e6f7ff;
    border-color: #1890ff;
  }
`;

export default RoleList;
