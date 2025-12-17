import { useState, useEffect, useCallback, useMemo } from 'react';
import { Table, Button, Input, message, Empty, Flex, Typography, Modal, Form, Switch } from 'antd';
import {
  EditOutlined,
  SearchOutlined,
  PlusOutlined,
  DeleteOutlined,
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import {
  getUserGroups,
  getUsers,
  createUserGroup,
  updateUserGroup,
  deleteUserGroup,
  changeUserGroup,
  updateUserStatus,
  type UserGroup,
  type User,
  type UserGroupCreateRequest,
  type UserGroupUpdateRequest,
  type UpdateUserGroupRequest,
} from '../api/user';
import styled from 'styled-components';
import './RoleList.css';

const { Text } = Typography;

const UserList = () => {
  const [userGroups, setUserGroups] = useState<UserGroup[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<UserGroup | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [deletingGroupId, setDeletingGroupId] = useState<number | null>(null);
  const [editingGroup, setEditingGroup] = useState<UserGroup | null>(null);
  const [form] = Form.useForm();
  const [usersTotal, setUsersTotal] = useState(0);
  const [usersOffset, setUsersOffset] = useState(0);
  const [usersCount, setUsersCount] = useState(10);
  const [draggedUser, setDraggedUser] = useState<User | null>(null);
  const [dragOverGroupId, setDragOverGroupId] = useState<number | null>(null);

  const fetchUserGroups = useCallback(async () => {
    try {
      const response = await getUserGroups({
        search_text: searchText || undefined,
      });
      setUserGroups(response.items);
    } catch (error) {
      console.error('사용자 그룹 목록 조회 실패:', error);
      message.error('사용자 그룹 목록을 불러오는데 실패했습니다.');
    }
  }, [searchText]);

  const fetchUsers = useCallback(async (groupId?: number) => {
    // groupId가 undefined이면 조회하지 않음
    if (groupId === undefined) {
      setUsers([]);
      setUsersTotal(0);
      return;
    }

    try {
      setUsersLoading(true);
      // groupId가 0이면 미지정 그룹 (null) 조회
      const response = await getUsers({
        group_id: groupId === 0 ? 0 : groupId,
        offset: usersOffset,
        count: usersCount,
      });
      setUsers(response.items);
      setUsersTotal(response.total);
    } catch (error) {
      console.error('사용자 목록 조회 실패:', error);
      message.error('사용자 목록을 불러오는데 실패했습니다.');
    } finally {
      setUsersLoading(false);
    }
  }, [usersOffset, usersCount]);

  useEffect(() => {
    fetchUserGroups();
  }, [fetchUserGroups]);

  useEffect(() => {
    if (selectedGroup) {
      fetchUsers(selectedGroup.id);
    } else {
      setUsers([]);
      setUsersTotal(0);
    }
  }, [selectedGroup, usersOffset, usersCount, fetchUsers]);

  const handleSearch = (value: string) => {
    setSearchText(value);
  };

  const handleAdd = () => {
    setEditingGroup(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEdit = useCallback((group: UserGroup, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
    }
    setEditingGroup(group);
    form.setFieldsValue({
      group_name: group.group_name,
      description: group.description || '',
    });
    setModalVisible(true);
  }, [form]);

  const handleDelete = useCallback((groupId: number) => {
    setDeletingGroupId(groupId);
    setDeleteModalVisible(true);
  }, []);

  const handleDeleteConfirm = useCallback(async () => {
    if (!deletingGroupId) return;
    
    try {
      await deleteUserGroup(deletingGroupId);
      message.success('사용자 그룹이 삭제되었습니다.');
      if (selectedGroup?.id === deletingGroupId) {
        setSelectedGroup(null);
      }
      setDeleteModalVisible(false);
      setDeletingGroupId(null);
      await fetchUserGroups();
    } catch (error: any) {
      console.error('사용자 그룹 삭제 실패:', error);
      const errorMessage = error?.response?.data?.detail || error?.message || '사용자 그룹 삭제에 실패했습니다.';
      message.error(errorMessage);
    }
  }, [deletingGroupId, selectedGroup, fetchUserGroups]);

  const handleDeleteCancel = useCallback(() => {
    setDeleteModalVisible(false);
    setDeletingGroupId(null);
  }, []);

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      
      if (editingGroup) {
        // 수정
        const updateData: UserGroupUpdateRequest = {
          group_name: values.group_name,
          description: values.description,
        };
        await updateUserGroup(editingGroup.id, updateData);
        message.success('사용자 그룹이 수정되었습니다.');
      } else {
        // 생성
        const createData: UserGroupCreateRequest = {
          group_name: values.group_name,
          description: values.description,
        };
        await createUserGroup(createData);
        message.success('사용자 그룹이 생성되었습니다.');
      }
      
      setModalVisible(false);
      form.resetFields();
      await fetchUserGroups();
    } catch (error) {
      console.error('사용자 그룹 저장 실패:', error);
      message.error(editingGroup ? '사용자 그룹 수정에 실패했습니다.' : '사용자 그룹 생성에 실패했습니다.');
    }
  };

  const handleGroupClick = (group: UserGroup) => {
    setSelectedGroup(group);
  };

  const handleUserDragStart = (user: User) => {
    setDraggedUser(user);
  };

  const handleUserDragEnd = () => {
    setDraggedUser(null);
    setDragOverGroupId(null);
  };

  const handleGroupDragOver = (e: React.DragEvent, groupId: number) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverGroupId(groupId);
  };

  const handleGroupDragLeave = () => {
    setDragOverGroupId(null);
  };

  const handleGroupDrop = async (e: React.DragEvent, targetGroupId: number) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverGroupId(null);

    if (!draggedUser) return;

    // 같은 그룹이면 무시
    const currentGroupId = draggedUser.group_id || 0;
    if (currentGroupId === targetGroupId) {
      setDraggedUser(null);
      return;
    }

    try {
      // group_id가 0이면 null로 전송 (미지정 그룹)
      const updateData: UpdateUserGroupRequest = {
        group_id: targetGroupId === 0 ? null : targetGroupId,
      };
      
      await changeUserGroup(draggedUser.id, updateData);
      message.success('사용자 그룹이 변경되었습니다.');
      
      // 그룹 목록 새로고침 (사용자 수 업데이트)
      await fetchUserGroups();
      
      // 현재 선택된 그룹이면 목록 새로고침
      if (selectedGroup && (selectedGroup.id === currentGroupId || selectedGroup.id === targetGroupId)) {
        await fetchUsers(selectedGroup.id);
      }
      
      setDraggedUser(null);
    } catch (error: any) {
      console.error('사용자 그룹 변경 실패:', error);
      const errorMessage = error?.response?.data?.detail || error?.message || '사용자 그룹 변경에 실패했습니다.';
      message.error(errorMessage);
      setDraggedUser(null);
    }
  };

  const userColumns: ColumnsType<User> = useMemo(() => [
    {
      title: 'No',
      key: 'no',
      width: 60,
      align: 'center',
      render: (_: any, __: any, index: number) => (
        <span style={{ fontSize: '12px' }}>{usersOffset + index + 1}</span>
      ),
    },
    {
      title: '이메일',
      dataIndex: 'email',
      key: 'email',
      align: 'center',
      render: (text: any) => <span style={{ fontSize: '12px' }}>{text}</span>,
    },
    {
      title: '사용자명',
      dataIndex: 'username',
      key: 'username',
      align: 'center',
      render: (text: any) => <span style={{ fontSize: '12px' }}>{text || '-'}</span>,
    },
    {
      title: '이름',
      dataIndex: 'full_name',
      key: 'full_name',
      align: 'center',
      render: (text: any) => <span style={{ fontSize: '12px' }}>{text || '-'}</span>,
    },
    {
      title: '전화번호',
      dataIndex: 'phone',
      key: 'phone',
      align: 'center',
      render: (text: any) => <span style={{ fontSize: '12px' }}>{text || '-'}</span>,
    },
    {
      title: '상태',
      dataIndex: 'is_active',
      key: 'is_active',
      width: 150,
      align: 'center',
      render: (isActive: boolean, record: User) => {
        const handleStatusChange = async (checked: boolean) => {
          // 낙관적 업데이트: 즉시 로컬 상태 업데이트
          setUsers(prevUsers => 
            prevUsers.map(user => 
              user.id === record.id ? { ...user, is_active: checked } : user
            )
          );
          
          try {
            await updateUserStatus(record.id, { is_active: checked });
            message.success(`사용자 상태가 ${checked ? '활성' : '비활성'}으로 변경되었습니다.`);
            if (!checked) {
              Modal.warning({
                title: '사용자 비활성화',
                content: '사용자가 비활성화되었습니다. 로그인할 수 없습니다.',
              });
            }
            // 백그라운드에서 목록 새로고침 (최신 데이터 반영)
            if (selectedGroup) {
              fetchUsers(selectedGroup.id).catch(console.error);
            }
          } catch (error: any) {
            console.error('사용자 상태 변경 실패:', error);
            // 실패 시 원래 상태로 복구
            setUsers(prevUsers => 
              prevUsers.map(user => 
                user.id === record.id ? { ...user, is_active: !checked } : user
              )
            );
            const errorMessage = error?.response?.data?.detail || error?.message || '사용자 상태 변경에 실패했습니다.';
            message.error(errorMessage);
          }
        };

        return (
          <div onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
            <Switch
              checked={isActive}
              onChange={(checked) => {
                handleStatusChange(checked);
              }}
            />
          </div>
        );
      },
    },
    {
      title: '마지막 로그인',
      dataIndex: 'last_login_at',
      key: 'last_login_at',
      width: 200,
      align: 'center',
      render: (lastLoginAt: string | null) => (
        <span style={{ fontSize: '12px' }}>
          {lastLoginAt ? new Date(lastLoginAt).toLocaleString('ko-KR') : '-'}
        </span>
      ),
    },
  ], [usersOffset, selectedGroup, fetchUsers]);

  const filteredGroups = useMemo(() => {
    if (!searchText) return userGroups;
    return userGroups.filter(group =>
      group.group_name.toLowerCase().includes(searchText.toLowerCase()) ||
      (group.description && group.description.toLowerCase().includes(searchText.toLowerCase()))
    );
  }, [userGroups, searchText]);

  return (
    <StyledFlex vertical>
      {/* 상단 액션 바 */}
      <ActionBarWrapper>
        <Text style={{ fontWeight: '500', fontSize: '16px', whiteSpace: 'nowrap' }}>
          사용자 관리
        </Text>
      </ActionBarWrapper>

      {/* 메인 컨텐츠 영역 */}
      <TableWrapper>
        <Flex flex={1} style={{ alignItems: 'flex-start', overflow: 'hidden' }} gap={24}>
          {/* 좌측: 사용자 그룹 리스트 */}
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
              placeholder="그룹명으로 검색"
              allowClear
              value={searchText}
              onChange={(e) => handleSearch(e.target.value)}
              prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
              style={{ width: '100%', marginBottom: '12px', flexShrink: 0 }}
            />
            <GroupListWrapper style={{ flex: 1, overflow: 'auto', minHeight: 0, width: '100%' }}>
              {filteredGroups.length > 0 ? (
                <GroupList>
                  {filteredGroups.map((group) => (
                    <GroupItem
                      key={group.id}
                      onClick={() => handleGroupClick(group)}
                      className={`${selectedGroup?.id === group.id ? 'selected' : ''} ${dragOverGroupId === group.id ? 'drag-over' : ''}`}
                      onDragOver={(e) => handleGroupDragOver(e, group.id)}
                      onDragLeave={handleGroupDragLeave}
                      onDrop={(e) => handleGroupDrop(e, group.id)}
                    >
                      <Flex justify="space-between" align="center" style={{ width: '100%' }}>
                        <Flex vertical style={{ flex: 1, minWidth: 0 }}>
                          <Flex align="center" gap={8}>
                            <Text strong style={{ fontSize: '14px' }}>{group.group_name}</Text>
                            {group.user_count !== undefined && (
                              <Text type="secondary" style={{ fontSize: '12px', fontWeight: 500 }}>
                                ({group.user_count})
                              </Text>
                            )}
                          </Flex>
                          {group.description && (
                            <Text type="secondary" style={{ fontSize: '12px', marginTop: '4px' }}>
                              {group.description}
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
                              handleEdit(group, e);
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
                              handleDelete(group.id);
                            }}
                            style={{ padding: '0 4px', height: 'auto' }}
                          />
                        </Flex>
                      </Flex>
                    </GroupItem>
                  ))}
                </GroupList>
              ) : (
                <Empty description="사용자 그룹이 없습니다." style={{ marginTop: '40px' }} />
              )}
            </GroupListWrapper>
            {/* 그룹 리스트 하단 버튼 */}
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

          {/* 우측: 사용자 리스트 */}
          <Flex
            vertical
            flex={1}
            style={{
              minWidth: 0,
              overflow: 'hidden',
              height: '100%',
            }}
          >
            {selectedGroup ? (
              <DetailContainer>
                <StyledTableWrapper>
                  <Table<User>
                    columns={userColumns}
                    dataSource={users}
                    rowKey="id"
                    loading={usersLoading}
                    size="small"
                    pagination={{
                      current: Math.floor(usersOffset / usersCount) + 1,
                      pageSize: usersCount,
                      total: usersTotal,
                      showSizeChanger: true,
                      showTotal: (total) => `총 ${total}건`,
                      onChange: (page, pageSize) => {
                        setUsersOffset((page - 1) * pageSize);
                        setUsersCount(pageSize);
                      },
                    }}
                    onRow={(record) => ({
                      draggable: true,
                      onDragStart: () => handleUserDragStart(record),
                      onDragEnd: handleUserDragEnd,
                      style: { cursor: 'move' },
                    })}
                    style={{ height: '100%' }}
                    className="user-list-table"
                  />
                </StyledTableWrapper>
              </DetailContainer>
            ) : (
              <Flex flex={1} align="center" justify="center" style={{ color: '#999' }}>
                <Empty description="사용자 그룹을 선택해 주세요." />
              </Flex>
            )}
          </Flex>
        </Flex>
      </TableWrapper>

      {/* 사용자 그룹 추가/수정 모달 */}
      <Modal
        title={editingGroup ? '사용자 그룹 수정' : '사용자 그룹 추가'}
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
            name="group_name"
            label="그룹명"
            rules={[{ required: true, message: '그룹명을 입력해주세요.' }]}
          >
            <Input placeholder="예: 관리자 그룹, 일반 사용자 그룹" />
          </Form.Item>
          <Form.Item
            name="description"
            label="설명"
          >
            <Input.TextArea rows={3} placeholder="그룹에 대한 설명을 입력해주세요." />
          </Form.Item>
        </Form>
      </Modal>

      {/* 사용자 그룹 삭제 모달 */}
      <Modal
        title="사용자 그룹 삭제"
        open={deleteModalVisible}
        onOk={handleDeleteConfirm}
        onCancel={handleDeleteCancel}
        okText="삭제"
        cancelText="취소"
        okType="danger"
        width={400}
        centered
      >
        <p>사용자 그룹을 삭제하시겠습니까?</p>
        <p style={{ color: '#ff4d4f', marginTop: 8 }}>삭제된 그룹은 복구할 수 없습니다.</p>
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

const GroupListWrapper = styled(Flex)`
  width: 100%;
`;

const GroupList = styled.div`
  width: 100%;
`;

const GroupItem = styled.div`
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
  
  &.drag-over {
    background-color: #e6f7ff;
    border-color: #1890ff;
    border-width: 2px;
    box-shadow: 0 0 8px rgba(24, 144, 255, 0.3);
  }
`;

const StyledTableWrapper = styled.div`
  .user-list-table {
    .ant-table-thead > tr > th {
      font-size: 12px;
      padding: 8px 12px;
      font-weight: 500;
    }
    
    .ant-table-tbody > tr > td {
      font-size: 12px;
      padding: 6px 12px;
    }
    
    .ant-table-tbody > tr {
      height: 36px;
    }
    
    .ant-pagination {
      font-size: 12px;
    }
  }
`;

export default UserList;

