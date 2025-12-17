import { useState, useEffect, useRef, useCallback } from 'react';
import { Table, Button, message, Input, Flex, Modal, Switch, Tree, Radio, Space, Segmented } from 'antd';
import { CloseCircleFilled, SearchOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import type { DataNode } from 'antd/es/tree';
import { getRoleUsers, updateRoleUsers, getRoleGroups, updateRoleGroups, getRole, setAnonymousDefaultRole, type RoleUserPermission } from '../api/role';
import { getUserGroups, getUsers, type User, type UserGroup } from '../api/user';
import styled from 'styled-components';

interface RoleMemberDetailProps {
  roleCode?: string;
}

const RoleMemberDetail = ({ roleCode }: RoleMemberDetailProps) => {
  const tableWrapperRef = useRef<HTMLDivElement>(null);
  const [assignedUsers, setAssignedUsers] = useState<RoleUserPermission[]>([]);
  const [allUsers, setAllUsers] = useState<RoleUserPermission[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [addUserModalVisible, setAddUserModalVisible] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([]);
  const [isDefaultForAnonymous, setIsDefaultForAnonymous] = useState(false);
  const [loadingDefaultRole, setLoadingDefaultRole] = useState(false);
  const [treeData, setTreeData] = useState<DataNode[]>([]);
  const [loadingTree, setLoadingTree] = useState(false);
  const [checkedKeys, setCheckedKeys] = useState<React.Key[]>([]);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [deletingUserId, setDeletingUserId] = useState<number | null>(null);
  const [addMode, setAddMode] = useState<'group' | 'individual'>('group');
  const [groupList, setGroupList] = useState<UserGroup[]>([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState<number[]>([]);
  const [allUsersData, setAllUsersData] = useState<User[]>([]);
  const [userViewMode, setUserViewMode] = useState<'group' | 'individual'>('group');
  const [assignedGroups, setAssignedGroups] = useState<UserGroup[]>([]);
  const [groupUsersMap, setGroupUsersMap] = useState<Map<number, RoleUserPermission[]>>(new Map());
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [groupSearchText, setGroupSearchText] = useState('');
  // 개별사용자로 할당된 사용자 ID 목록 (개별사용자 탭 전용, 그룹과 완전히 독립)
  const [assignedIndividualUserIds, setAssignedIndividualUserIds] = useState<Set<number>>(new Set());
  // 개별 사용자 추가 모달에서 이미 추가된 사용자 ID 목록 (체크박스 표시용)
  const [modalIndividualAssignedUserIds, setModalIndividualAssignedUserIds] = useState<Set<number>>(new Set());
  // 그룹 추가 모달에서 이미 추가된 그룹 ID 목록 (체크박스 표시용)
  const [modalAssignedGroupIds, setModalAssignedGroupIds] = useState<Set<number>>(new Set());
  // 모달 열릴 때의 초기 선택 상태 (변경사항 비교용)
  const [initialSelectedGroupIds, setInitialSelectedGroupIds] = useState<Set<number>>(new Set());
  const [initialSelectedUserIds, setInitialSelectedUserIds] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (roleCode) {
      // 롤 변경 시 검색창 및 리스트 초기화
      setSearchText('');
      setGroupSearchText('');
      setAllUsers([]);
      setAssignedUsers([]);
      console.log('[RoleMemberDetail] 롤 변경으로 검색창 및 리스트 초기화:', { roleCode });
      fetchRoleInfo();
      // 검색 useEffect가 자동으로 빈 검색어로 조회하도록 함
    }
  }, [roleCode]);

  useEffect(() => {
    if (roleCode && !isDefaultForAnonymous) {
      if (userViewMode === 'group') {
        fetchGroupUsers();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userViewMode, roleCode, isDefaultForAnonymous]);

  useEffect(() => {
    // 비로그인 기본 역할 상태가 변경될 때 사용자 목록 초기화
    if (roleCode && isDefaultForAnonymous) {
      // 비로그인 기본 역할로 설정되면 사용자 목록 초기화
      setAllUsers([]);
      setAssignedUsers([]);
      console.log('[RoleMemberDetail] 비로그인 기본 역할로 설정되어 리스트 초기화');
    }
    // 비로그인 기본 역할이 아니거나 해제되면 검색 useEffect가 자동으로 조회
  }, [isDefaultForAnonymous, roleCode]);

  const fetchUsers = useCallback(async (overrideSearchText?: string) => {
    if (!roleCode) {
      console.log('[RoleMemberDetail] fetchUsers: roleCode가 없어서 조회를 건너뜁니다.');
      return;
    }
    
    const currentSearchText = overrideSearchText !== undefined ? overrideSearchText : searchText;
    console.log('[RoleMemberDetail] fetchUsers 시작:', { roleCode, searchText: currentSearchText, overrideSearchText });
    
    try {
      setLoading(true);
      console.log('[RoleMemberDetail] API 호출 시작:', { roleCode, searchText: currentSearchText || undefined });
      const data = await getRoleUsers(roleCode, currentSearchText || undefined);
      console.log('[RoleMemberDetail] API 응답 받음:', { 
        totalUsers: data.length, 
        assignedUsers: data.filter(u => u.has_role).length,
        searchText: currentSearchText 
      });
      
      setAllUsers(data);
      const assigned = data.filter(u => u.has_role);
      
      // 모든 사용자 조회하여 그룹 정보 확인
      const usersData: User[] = [];
      let offset = 0;
      const pageSize = 100;
      let hasMore = true;
      
      while (hasMore) {
        const response = await getUsers({ offset, count: pageSize });
        usersData.push(...response.items);
        
        if (response.items.length < pageSize || usersData.length >= response.total) {
          hasMore = false;
        } else {
          offset += pageSize;
        }
      }
      
      // 개별사용자 탭은 그룹 단위 할당과 무관하게 개별로 할당된 모든 사용자 표시
      // 그룹사용자 탭과 완전히 독립적으로 동작
      const individualAssignedUserIds = new Set(assigned.map(u => u.user_id));
      
      console.log('[RoleMemberDetail] 상태 업데이트:', { 
        allUsersCount: data.length, 
        assignedUsersCount: assigned.length,
        individualAssignedUsersCount: assigned.length
      });
      setAssignedUsers(assigned);
      setAssignedIndividualUserIds(individualAssignedUserIds);
    } catch (error: any) {
      console.error('[RoleMemberDetail] 사용자 목록 조회 실패:', error);
      const errorMessage = error?.response?.status === 503 
        ? '서버에 연결할 수 없습니다. 백엔드 서버가 실행 중인지 확인해주세요.'
        : error?.response?.data?.detail || '사용자 목록을 불러오는데 실패했습니다.';
      message.error(errorMessage);
    } finally {
      setLoading(false);
      console.log('[RoleMemberDetail] fetchUsers 완료');
    }
  }, [roleCode, searchText]);

  const fetchGroupUsers = useCallback(async () => {
    if (!roleCode) return;
    
    try {
      setLoadingGroups(true);
      
      // 그룹 단위 할당 조회 (새 API 사용)
      const roleGroupsData = await getRoleGroups(roleCode);
      const assignedGroupsList = roleGroupsData.filter(g => g.has_role);
      
      // 모든 사용자 조회 (그룹별 사용자 수 표시용)
      const usersData: User[] = [];
      let offset = 0;
      const pageSize = 100;
      let hasMore = true;
      
      while (hasMore) {
        const response = await getUsers({ offset, count: pageSize });
        usersData.push(...response.items);
        
        if (response.items.length < pageSize || usersData.length >= response.total) {
          hasMore = false;
        } else {
          offset += pageSize;
        }
      }
      
      // 그룹별 사용자 수 계산
      const groupUsersMap = new Map<number, RoleUserPermission[]>();
      assignedGroupsList.forEach(group => {
        const groupId = group.id === 0 ? null : group.id;
        const groupUsers = usersData.filter(u => (u.group_id || null) === groupId);
        // RoleUserPermission 형식으로 변환 (표시용)
        const groupUserPermissions: RoleUserPermission[] = groupUsers.map(user => ({
          user_id: user.id,
          user_email: user.email,
          user_name: user.full_name || user.username || user.email,
          has_role: true,
        }));
        groupUsersMap.set(group.id, groupUserPermissions);
      });
      
      setGroupUsersMap(groupUsersMap);
      setAssignedGroups(assignedGroupsList.map(g => ({
        id: g.id,
        group_name: g.group_name,
        description: g.description,
      })));
    } catch (error: any) {
      console.error('그룹 사용자 목록 조회 실패:', error);
      const errorMessage = error?.response?.status === 503 
        ? '서버에 연결할 수 없습니다. 백엔드 서버가 실행 중인지 확인해주세요.'
        : error?.response?.data?.detail || '그룹 사용자 목록을 불러오는데 실패했습니다.';
      message.error(errorMessage);
    } finally {
      setLoadingGroups(false);
    }
  }, [roleCode]);

  // 검색어가 변경되면 DB에서 실시간 조회
  useEffect(() => {
    console.log('[RoleMemberDetail] 검색 useEffect 트리거:', { 
      roleCode, 
      searchText, 
      isDefaultForAnonymous 
    });
    
    if (!roleCode || isDefaultForAnonymous) {
      console.log('[RoleMemberDetail] 검색 건너뜀:', { 
        reason: !roleCode ? 'roleCode 없음' : '비로그인 기본 역할' 
      });
      return;
    }
    
    // 디바운싱을 위한 타이머
    const timeoutId = setTimeout(() => {
      console.log('[RoleMemberDetail] fetchUsers 호출 (디바운싱 후)');
      fetchUsers();
    }, 300);

    return () => {
      clearTimeout(timeoutId);
    };
  }, [searchText, roleCode, isDefaultForAnonymous, fetchUsers]);

  const fetchRoleInfo = async () => {
    if (!roleCode) return;
    
    try {
      const role = await getRole(roleCode);
      const isAnonymousDefault = role.is_default_for_anonymous || false;
      setIsDefaultForAnonymous(isAnonymousDefault);
      
      // 비로그인 기본 역할이 아닐 때만 사용자 목록 조회
      if (!isAnonymousDefault) {
        if (userViewMode === 'group') {
          fetchGroupUsers();
        } else {
          fetchUsers();
        }
      }
    } catch (error: any) {
      console.error('역할 정보 조회 실패:', error);
    }
  };

  const handleDeleteUser = (userId: number) => {
    if (!roleCode) {
      console.error('roleCode가 없습니다.');
      return;
    }
    setDeletingUserId(userId);
    setDeleteModalVisible(true);
  };

  const handleDeleteGroup = async (groupId: number) => {
    if (!roleCode) return;
    
    try {
      // 현재 역할에 할당된 그룹 조회
      const roleGroupsData = await getRoleGroups(roleCode);
      const currentGroupIds = roleGroupsData.filter(g => g.has_role).map(g => g.id);
      
      // 해당 그룹 제거
      const updatedGroupIds = currentGroupIds.filter(id => id !== groupId);
      
      await updateRoleGroups(roleCode, updatedGroupIds);
      
      message.success('그룹이 삭제되었습니다.');
      fetchGroupUsers();
    } catch (error) {
      console.error('그룹 삭제 실패:', error);
      message.error('그룹 삭제에 실패했습니다.');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!roleCode || !deletingUserId) return;

    try {
      // 낙관적 업데이트: 즉시 UI 업데이트
      const previousAllUsers = [...allUsers];
      const previousAssignedUsers = [...assignedUsers];
      
      // allUsers 업데이트
      const updatedAllUsers = allUsers.map(u => ({
        ...u,
        has_role: u.user_id === deletingUserId ? false : u.has_role,
      }));
      setAllUsers(updatedAllUsers);
      
      // assignedUsers에서 제거
      const updatedAssignedUsers = assignedUsers.filter(u => u.user_id !== deletingUserId);
      setAssignedUsers(updatedAssignedUsers);
      
      // 개별사용자 탭에서는 그룹 단위 할당 여부와 무관하게 삭제 가능
      // API 호출
      const updatedUsers = updatedAllUsers.map(u => ({
        user_id: u.user_id,
        has_role: u.has_role,
      }));
      
      await updateRoleUsers(roleCode, updatedUsers);
      
      // 개별사용자로 할당된 사용자 ID에서 제거
      const newAssignedIndividualUserIds = new Set(assignedIndividualUserIds);
      newAssignedIndividualUserIds.delete(deletingUserId);
      setAssignedIndividualUserIds(newAssignedIndividualUserIds);
      
      message.success('사용자가 삭제되었습니다.');
      setDeleteModalVisible(false);
      setDeletingUserId(null);
      
      // 백그라운드에서 최신 데이터 가져오기
      if (userViewMode === 'group') {
        fetchGroupUsers();
      } else {
        fetchUsers().catch((error) => {
          console.error('사용자 목록 새로고침 실패:', error);
          // 실패 시 이전 상태로 복구
          setAllUsers(previousAllUsers);
          setAssignedUsers(previousAssignedUsers);
        });
      }
    } catch (error) {
      console.error('사용자 삭제 실패:', error);
      message.error('사용자 삭제에 실패했습니다.');
      // 실패 시 이전 상태로 복구
      fetchUsers();
      setDeleteModalVisible(false);
      setDeletingUserId(null);
    }
  };

  const handleDeleteCancel = () => {
    setDeleteModalVisible(false);
    setDeletingUserId(null);
  };

  const handleAddUser = async () => {
    // 현재 탭 모드에 따라 addMode 설정
    const newAddMode = userViewMode === 'group' ? 'group' : 'individual';
    setAddMode(newAddMode);
    setAddUserModalVisible(true);
    
    // 먼저 데이터를 가져온 후 초기화
    const { modalAssignedGroupIds: fetchedGroupIds, modalIndividualAssignedUserIds: fetchedUserIds } = await fetchTreeData();
    
    // 데이터 로드 완료 후 즉시 현재 할당 상태를 선택 상태로 초기화
    if (newAddMode === 'group') {
      // 그룹 추가 모드: 현재 할당된 그룹을 선택 상태로 초기화
      const initialGroupIds = Array.from(fetchedGroupIds);
      setSelectedGroupIds(initialGroupIds);
      setInitialSelectedGroupIds(new Set(initialGroupIds));
    } else {
      // 개별 사용자 추가 모드: 현재 할당된 사용자를 선택 상태로 초기화
      const initialUserIds = Array.from(fetchedUserIds);
      const currentAssignedUserKeys = initialUserIds.map(id => `user-${id}`);
      setCheckedKeys(currentAssignedUserKeys);
      setSelectedUserIds(initialUserIds);
      setInitialSelectedUserIds(new Set(initialUserIds));
    }
  };

  const fetchTreeData = async (): Promise<{
    modalAssignedGroupIds: Set<number>;
    modalIndividualAssignedUserIds: Set<number>;
  }> => {
    if (!roleCode) {
      return {
        modalAssignedGroupIds: new Set<number>(),
        modalIndividualAssignedUserIds: new Set<number>(),
      };
    }
    
    try {
      setLoadingTree(true);
      
      // 그룹 목록 조회
      const groupsResponse = await getUserGroups();
      const groups = groupsResponse.items;
      setGroupList(groups);
      
      // 모든 사용자 조회 (페이징 처리)
      // count 최대값이 100이므로 페이징을 사용하여 모든 사용자 가져오기
      const usersData: User[] = [];
      let offset = 0;
      const pageSize = 100;
      let hasMore = true;
      
      while (hasMore) {
        const response = await getUsers({ offset, count: pageSize });
        usersData.push(...response.items);
        
        if (response.items.length < pageSize || usersData.length >= response.total) {
          hasMore = false;
        } else {
          offset += pageSize;
        }
      }
      
      setAllUsersData(usersData);
      
      // 그룹 할당 정보 조회 (그룹 추가 모달용)
      const roleGroupsData = await getRoleGroups(roleCode).catch(() => []);
      const assignedGroupIdsForModal = new Set(roleGroupsData.filter(g => g.has_role).map(g => g.id));
      setModalAssignedGroupIds(assignedGroupIdsForModal);
      
      // 개별 사용자 추가 모드용: 개별 할당된 사용자 조회
      const roleUsersData = await getRoleUsers(roleCode);
      const allAssignedUserIds = new Set(roleUsersData.filter(u => u.has_role).map(u => u.user_id));
      
      // 개별 사용자 추가 모드용: 모든 사용자 표시 (그룹 단위 할당 여부와 무관하게 모두 표시)
      // 그룹별로 사용자 그룹화
      const usersByGroup = new Map<number | null, User[]>();
      
      // 모든 사용자 포함 (필터링 없음)
      usersData.forEach(user => {
        const groupId = user.group_id || null;
        if (!usersByGroup.has(groupId)) {
          usersByGroup.set(groupId, []);
        }
        usersByGroup.get(groupId)!.push(user);
      });
      
      // 개별사용자로 할당된 사용자 ID 목록 (체크박스 표시용)
      // 개별사용자 탭에서 할당된 사용자만 표시 (그룹 단위 할당과 무관)
      const individualAssignedUserIds = new Set<number>();
      usersData.forEach(user => {
        if (allAssignedUserIds.has(user.id)) {
          individualAssignedUserIds.add(user.id);
        }
      });
      
      // 모달에서 사용할 개별사용자로 할당된 사용자 ID 목록 저장
      setModalIndividualAssignedUserIds(individualAssignedUserIds);
      
      console.log('전체 사용자 수:', usersData.length);
      console.log('할당된 사용자 수:', allAssignedUserIds.size);
      console.log('개별사용자로 할당된 사용자 수:', individualAssignedUserIds.size);
      
      // 트리 데이터 생성 (개별 사용자 추가 모드용)
      // 모든 그룹 표시 (사용자가 있는 그룹만)
      const tree: DataNode[] = groups
        .filter(group => {
          const groupId = group.id === 0 ? null : group.id;
          const users = usersByGroup.get(groupId) || [];
          return users.length > 0;
        })
        .map(group => {
          const groupId = group.id === 0 ? null : group.id;
          const users = usersByGroup.get(groupId) || [];
          // 이메일 기준으로 정렬 (이메일 로컬 부분의 숫자 추출하여 자연 정렬)
          const sortedUsers = [...users].sort((a, b) => {
            const emailA = (a.email || '').toLowerCase();
            const emailB = (b.email || '').toLowerCase();
            
            // 이메일 로컬 부분(@ 앞부분)에서 숫자 추출 (예: test1@example.com -> 1)
            const extractNumber = (email: string): number => {
              const localPart = email.split('@')[0] || '';
              const match = localPart.match(/(\d+)/);
              return match ? parseInt(match[1], 10) : 0;
            };
            
            const numA = extractNumber(emailA);
            const numB = extractNumber(emailB);
            
            // 숫자가 있으면 숫자 기준으로 정렬 (test1, test2, ..., test10 순서)
            if (numA > 0 && numB > 0) {
              return numA - numB;
            }
            
            // 숫자가 없거나 둘 다 없으면 문자열 기준 정렬
            return emailA.localeCompare(emailB);
          });
          
          return {
            title: (
              <span 
                onClick={(e) => {
                  e.stopPropagation();
                  const allUserKeysInGroup = sortedUsers.map(u => `user-${u.id}`);
                  const isGroupSelected = allUserKeysInGroup.every(key => checkedKeys.includes(key));
                  if (isGroupSelected) {
                    // 그룹의 모든 사용자 해제
                    const newKeys = checkedKeys.filter(key => !allUserKeysInGroup.includes(key as string) && key !== `group-${group.id}`);
                    handleTreeCheck(newKeys);
                  } else {
                    // 그룹의 모든 사용자 선택
                    const newKeys = [...new Set([...checkedKeys, ...allUserKeysInGroup, `group-${group.id}`])];
                    handleTreeCheck(newKeys);
                  }
                }}
                style={{ cursor: 'pointer' }}
              >
                {group.group_name}
              </span>
            ),
            key: `group-${group.id}`,
            children: sortedUsers.map(user => {
              const isAssigned = individualAssignedUserIds.has(user.id);
              return {
                title: (
                  <div 
                    onClick={(e) => {
                      e.stopPropagation();
                      const userKey = `user-${user.id}`;
                      const isSelected = checkedKeys.includes(userKey);
                      if (isSelected) {
                        handleTreeCheck(checkedKeys.filter(key => key !== userKey));
                      } else {
                        handleTreeCheck([...checkedKeys, userKey]);
                      }
                    }}
                    style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', cursor: 'pointer' }}
                  >
                    <span>{user.full_name || user.username || user.email}</span>
                    <span style={{ margin: '0 8px', color: '#d9d9d9' }}>|</span>
                    <span style={{ fontSize: '12px', color: '#666' }}>{user.email}</span>
                    {isAssigned && (
                      <span style={{ marginLeft: '8px', fontSize: '12px', color: '#52c41a' }}>
                        (추가됨)
                      </span>
                    )}
                  </div>
                ),
                key: `user-${user.id}`,
                isLeaf: true,
                disabled: false, // 이미 추가된 사용자도 선택 가능하도록
              };
            }),
          };
        })
        .filter(node => node.children && node.children.length > 0);
      
      setTreeData(tree);
      
      // 할당된 그룹과 사용자 ID 반환
      return {
        modalAssignedGroupIds: assignedGroupIdsForModal,
        modalIndividualAssignedUserIds: individualAssignedUserIds,
      };
    } catch (error: any) {
      console.error('트리 데이터 조회 실패:', error);
      const errorMessage = error?.response?.status === 503 
        ? '서버에 연결할 수 없습니다. 백엔드 서버가 실행 중인지 확인해주세요.'
        : error?.response?.data?.detail || '사용자 목록을 불러오는데 실패했습니다.';
      message.error(errorMessage);
      
      // 에러 시 빈 Set 반환
      return {
        modalAssignedGroupIds: new Set<number>(),
        modalIndividualAssignedUserIds: new Set<number>(),
      };
    } finally {
      setLoadingTree(false);
    }
  };

  const handleAddUsersConfirm = async () => {
    if (!roleCode) {
      message.warning('역할 코드가 없습니다.');
      return;
    }

    if (addMode === 'group') {
      // 그룹 추가 모드 - 그룹 단위로 추가 (새 API 사용)
      try {
        // 선택된 그룹 ID만 저장 (선택 해제된 그룹은 삭제, 빈 배열도 저장 가능)
        await updateRoleGroups(roleCode, selectedGroupIds);
        
        const selectedSet = new Set(selectedGroupIds);
        const addedCount = selectedGroupIds.filter(id => !modalAssignedGroupIds.has(id)).length;
        const removedCount = Array.from(modalAssignedGroupIds).filter(id => !selectedSet.has(id)).length;
        
        if (removedCount > 0 && addedCount > 0) {
          message.success(`${addedCount}개 그룹이 추가되고 ${removedCount}개 그룹이 삭제되었습니다.`);
        } else if (removedCount > 0) {
          message.success(`${removedCount}개 그룹이 삭제되었습니다.`);
        } else if (addedCount > 0) {
          message.success(`${addedCount}개 그룹이 추가되었습니다.`);
        } else {
          message.success('변경사항이 없습니다.');
        }
        
        setAddUserModalVisible(false);
        setSelectedGroupIds([]);
        setSelectedUserIds([]);
        setCheckedKeys([]);
        setInitialSelectedGroupIds(new Set());
        setInitialSelectedUserIds(new Set());
        fetchGroupUsers();
      } catch (error) {
        console.error('그룹 추가 실패:', error);
        message.error('그룹 추가에 실패했습니다.');
      }
    } else {
      // 개별 사용자 추가 모드 - 개별 사용자만 추가 (그룹과 무관)
      try {
        // 현재 역할에 할당된 모든 사용자 조회
        const roleUsersData = await getRoleUsers(roleCode);
        
        // 모든 사용자에 대해 선택 여부 반영 (선택 해제된 사용자는 삭제)
        const allUserIds = new Set(roleUsersData.map(u => u.user_id));
        const selectedUserIdsSet = new Set(selectedUserIds);
        
        // 모든 사용자 목록 생성 (선택된 사용자는 has_role=true, 선택 해제된 사용자는 has_role=false)
        const currentUserRoles = roleUsersData.map(u => ({
          user_id: u.user_id,
          has_role: selectedUserIdsSet.has(u.user_id),
        }));
        
        // 새로 추가할 사용자 (기존에 없던 사용자)
        selectedUserIds.forEach(userId => {
          if (!allUserIds.has(userId)) {
            currentUserRoles.push({ user_id: userId, has_role: true });
          }
        });

        await updateRoleUsers(roleCode, currentUserRoles);
        
        const selectedSet = new Set(selectedUserIds);
        const addedCount = selectedUserIds.filter(id => !modalIndividualAssignedUserIds.has(id)).length;
        const removedCount = Array.from(modalIndividualAssignedUserIds).filter(id => !selectedSet.has(id)).length;
        
        if (removedCount > 0 && addedCount > 0) {
          message.success(`${addedCount}명의 사용자가 추가되고 ${removedCount}명의 사용자가 삭제되었습니다.`);
        } else if (removedCount > 0) {
          message.success(`${removedCount}명의 사용자가 삭제되었습니다.`);
        } else if (addedCount > 0) {
          message.success(`${addedCount}명의 사용자가 추가되었습니다.`);
        } else {
          message.success('변경사항이 없습니다.');
        }
        
        setAddUserModalVisible(false);
        setSelectedUserIds([]);
        setCheckedKeys([]);
        setInitialSelectedGroupIds(new Set());
        setInitialSelectedUserIds(new Set());
        if (userViewMode === 'group') {
          fetchGroupUsers();
        } else {
          fetchUsers();
        }
      } catch (error) {
        console.error('사용자 추가 실패:', error);
        message.error('사용자 추가에 실패했습니다.');
      }
    }
  };

  const handleTreeCheck = (checkedKeysValue: React.Key[]) => {
    setCheckedKeys(checkedKeysValue);
    
    // 선택된 키에서 사용자 ID만 추출
    const userIds: number[] = [];
    checkedKeysValue.forEach(key => {
      if (typeof key === 'string' && key.startsWith('user-')) {
        const userId = parseInt(key.replace('user-', ''), 10);
        if (!isNaN(userId)) {
          userIds.push(userId);
        }
      }
    });
    
    setSelectedUserIds(userIds);
  };


  const handleGroupCheck = (checkedGroupIds: number[]) => {
    setSelectedGroupIds(checkedGroupIds);
  };

  const handleOnSearch = (value: string) => {
    const trimmedValue = value.trim();
    console.log('[RoleMemberDetail] handleOnSearch:', { 
      originalValue: value, 
      trimmedValue,
      previousSearchText: searchText 
    });
    setSearchText(trimmedValue);
    // 검색은 useEffect에서 실시간으로 처리
  };

  const handleToggleAnonymousDefault = async (checked: boolean) => {
    if (!roleCode) return;

    // 즉시 UI 업데이트 (낙관적 업데이트)
    const previousValue = isDefaultForAnonymous;
    setIsDefaultForAnonymous(checked);

    try {
      setLoadingDefaultRole(true);
      await setAnonymousDefaultRole(roleCode, checked);
      message.success(checked ? '비로그인 기본 역할로 설정되었습니다.' : '비로그인 기본 역할 설정이 해제되었습니다.');
    } catch (error: any) {
      console.error('비로그인 기본 역할 설정 실패:', error);
      const errorMessage = error?.response?.data?.detail || '비로그인 기본 역할 설정에 실패했습니다.';
      message.error(errorMessage);
      // 실패 시 이전 상태로 복원
      setIsDefaultForAnonymous(previousValue);
    } finally {
      setLoadingDefaultRole(false);
    }
  };


  // 이름 마스킹 함수
  const maskName = (name: string): string => {
    if (!name || name.length <= 2) return name;
    const firstChar = name[0];
    const lastChar = name[name.length - 1];
    const middleStars = '*'.repeat(name.length - 2);
    return `${firstChar}${middleStars}${lastChar}`;
  };

  // 이메일 마스킹 함수
  const maskEmail = (email: string): string => {
    if (!email) return email;
    const [localPart, domain] = email.split('@');
    if (!localPart || !domain) return email;
    
    if (localPart.length <= 2) {
      return `${localPart}@${domain}`;
    }
    const firstChar = localPart[0];
    const lastChar = localPart[localPart.length - 1];
    const middleStars = '*'.repeat(localPart.length - 2);
    return `${firstChar}${middleStars}${lastChar}@${domain}`;
  };

  const columns: ColumnsType<RoleUserPermission> = [
    {
      title: '이름',
      dataIndex: 'user_name',
      key: 'user_name',
      render: (text: string) => (
        <div>{maskName(text)}</div>
      ),
    },
    {
      title: '이메일',
      dataIndex: 'user_email',
      key: 'user_email',
      render: (text: string) => (
        <div style={{ fontSize: '13px', color: '#666' }}>{maskEmail(text)}</div>
      ),
    },
    {
      title: '삭제',
      key: 'action',
      width: 60,
      render: (_, record: RoleUserPermission) => (
        <Flex gap={8} style={{ justifyContent: 'center', width: '100%' }}>
          <Button
            size="small"
            icon={<CloseCircleFilled />}
            onClick={(e) => {
              e.stopPropagation();
              handleDeleteUser(record.user_id);
            }}
          />
        </Flex>
      ),
    },
  ];

  const groupColumns: ColumnsType<{ group: UserGroup; users: RoleUserPermission[] }> = [
    {
      title: '사용자 그룹',
      dataIndex: ['group', 'group_name'],
      key: 'group_name',
      width: 200,
    },
    {
      title: '그룹 설명',
      dataIndex: ['group', 'description'],
      key: 'description',
      render: (text: string) => (
        <div style={{ fontSize: '13px', color: '#666' }}>{text || '-'}</div>
      ),
    },
    {
      title: '사용자 수',
      key: 'user_count',
      width: 100,
      render: (_, record) => (
        <div>{record.users.length}명</div>
      ),
    },
    {
      title: '삭제',
      key: 'action',
      width: 60,
      render: (_, record) => (
        <Flex gap={8} style={{ justifyContent: 'center', width: '100%' }}>
          <Button
            size="small"
            icon={<CloseCircleFilled />}
            onClick={(e) => {
              e.stopPropagation();
              handleDeleteGroup(record.group.id);
            }}
          />
        </Flex>
      ),
    },
  ];

  const handleGroupSearch = (value: string) => {
    const trimmedValue = value.trim();
    setGroupSearchText(trimmedValue);
  };

  const groupTableData = assignedGroups
    .filter(group => {
      if (!groupSearchText) return true;
      const searchLower = groupSearchText.toLowerCase();
      return (
        group.group_name.toLowerCase().includes(searchLower) ||
        (group.description && group.description.toLowerCase().includes(searchLower))
      );
    })
    .map(group => ({
      key: group.id,
      group,
      users: groupUsersMap.get(group.id) || [],
    }));

  return (
    <Container>
      {!isDefaultForAnonymous && (
        <ContentWrapper>
          <FilterBar>
            <Flex align="center" gap={12}>
              <Segmented
                value={userViewMode}
                onChange={(value) => {
                  setUserViewMode(value as 'group' | 'individual');
                  // 탭 전환 시 검색어 초기화
                  if (value === 'group') {
                    setGroupSearchText('');
                    fetchGroupUsers();
                  } else {
                    setSearchText('');
                    fetchUsers();
                  }
                }}
                options={[
                  { label: '그룹사용자', value: 'group' },
                  { label: '개별사용자', value: 'individual' },
                ]}
                className="custom-segmented"
              />
            </Flex>
            
            <Flex align="center" gap={8}>
              {userViewMode === 'individual' && (
                <>
                  <Input
                    placeholder="이름으로 검색해주세요."
                    allowClear
                    value={searchText}
                    onChange={(e) => handleOnSearch(e.target.value)}
                    onPressEnter={(e) => handleOnSearch((e.target as HTMLInputElement).value)}
                    prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
                    style={{ width: 256 }}
                  />
                  <Button onClick={handleAddUser}>
                    사용자 권한관리
                  </Button>
                </>
              )}
              {userViewMode === 'group' && (
                <>
                  <Input
                    placeholder="사용자 그룹으로 검색해주세요."
                    allowClear
                    value={groupSearchText}
                    onChange={(e) => handleGroupSearch(e.target.value)}
                    onPressEnter={(e) => handleGroupSearch((e.target as HTMLInputElement).value)}
                    prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
                    style={{ width: 256 }}
                  />
                  <Button onClick={handleAddUser}>
                    그룹 권한관리
                  </Button>
                </>
              )}
            </Flex>
          </FilterBar>
          
          <TabContentWrapper>
            {userViewMode === 'group' ? (
              <TableWrapper ref={tableWrapperRef}>
                <Table
                  columns={groupColumns}
                  dataSource={groupTableData}
                  rowKey="key"
                  loading={loadingGroups}
                  pagination={{
                    pageSize: 10,
                    showSizeChanger: true,
                    showTotal: (total) => `총 ${total}건`,
                  }}
                />
              </TableWrapper>
            ) : (
              <TableWrapper ref={tableWrapperRef}>
                <Table
                  columns={columns}
                  dataSource={assignedUsers}
                  rowKey="user_id"
                  loading={loading}
                  pagination={{
                    pageSize: 10,
                    showSizeChanger: true,
                    showTotal: (total) => `총 ${total}건`,
                  }}
                />
              </TableWrapper>
            )}
          </TabContentWrapper>
        </ContentWrapper>
      )}

      {isDefaultForAnonymous && (
        <EmptyStateWrapper>
          <div style={{ textAlign: 'center', padding: '40px 16px' }}>
            <div style={{ fontSize: '14px', color: '#666', marginBottom: '8px' }}>
              비로그인 기본 역할로 설정된 경우 사용자 할당이 필요하지 않습니다.
            </div>
            <div style={{ fontSize: '12px', color: '#999' }}>
              비로그인 사용자에게 자동으로 이 역할이 적용됩니다.
            </div>
          </div>
        </EmptyStateWrapper>
      )}

      <BottomActionBar>
        <Flex align="center" gap={12} style={{ marginLeft: 'auto' }}>
          <div style={{ fontSize: '14px', fontWeight: 500 }}>비로그인 기본 설정</div>
          <Switch
            checked={isDefaultForAnonymous}
            onChange={handleToggleAnonymousDefault}
            loading={loadingDefaultRole}
          />
        </Flex>
      </BottomActionBar>

      <Modal
        title={userViewMode === 'group' ? '그룹 권한관리' : '사용자 권한관리'}
        open={addUserModalVisible}
        onOk={handleAddUsersConfirm}
        onCancel={() => {
          setAddUserModalVisible(false);
          setSelectedUserIds([]);
          setCheckedKeys([]);
          setSelectedGroupIds([]);
          setInitialSelectedGroupIds(new Set());
          setInitialSelectedUserIds(new Set());
          setAddMode(userViewMode === 'group' ? 'group' : 'individual');
        }}
        okText="저장"
        cancelText="취소"
        width={600}
        centered
        okButtonProps={{
          disabled: (() => {
            if (addMode === 'group') {
              // 그룹 추가 모드: 초기 상태와 현재 선택 상태 비교
              const currentSet = new Set(selectedGroupIds);
              const initialSet = initialSelectedGroupIds;
              // 두 Set이 같은지 비교 (변경사항 없으면 true 반환 → disabled)
              if (currentSet.size !== initialSet.size) return false;
              return Array.from(currentSet).every(id => initialSet.has(id)) &&
                     Array.from(initialSet).every(id => currentSet.has(id));
            } else {
              // 개별 사용자 추가 모드: 초기 상태와 현재 선택 상태 비교
              const currentSet = new Set(selectedUserIds);
              const initialSet = initialSelectedUserIds;
              // 두 Set이 같은지 비교 (변경사항 없으면 true 반환 → disabled)
              if (currentSet.size !== initialSet.size) return false;
              return Array.from(currentSet).every(id => initialSet.has(id)) &&
                     Array.from(initialSet).every(id => currentSet.has(id));
            }
          })()
        }}
      >
        <ModalContentWrapper>
          {/* 그룹사용자 탭에서 열면 그룹탭만, 개별사용자 탭에서 열면 사용자탭만 표시 */}
          {userViewMode === 'group' ? null : userViewMode === 'individual' ? null : (
            <Radio.Group
              value={addMode}
              onChange={(e) => {
                setAddMode(e.target.value);
                setSelectedUserIds([]);
                setCheckedKeys([]);
                setSelectedGroupIds([]);
              }}
              style={{ marginBottom: 16 }}
            >
              <Space direction="vertical">
                <Radio value="group">그룹 권한관리</Radio>
                <Radio value="individual">사용자 권한관리</Radio>
              </Space>
            </Radio.Group>
          )}

          <TreeModalWrapper>
            {loadingTree ? (
              <div style={{ textAlign: 'center', padding: '20px' }}>
                로딩 중...
              </div>
            ) : addMode === 'group' ? (
              // 그룹 추가 모드 - 그룹 할당 API 사용
              (() => {
                // 모든 그룹 표시 (사용자가 있는 그룹만)
                const allGroupsDisplay = groupList
                  .filter(group => {
                    const groupId = group.id === 0 ? null : group.id;
                    const groupUsers = allUsersData.filter(u => (u.group_id || null) === groupId);
                    return groupUsers.length > 0;
                  })
                  .map(group => {
                    const groupId = group.id === 0 ? null : group.id;
                    const groupUsers = allUsersData.filter(u => (u.group_id || null) === groupId);
                    const totalCount = groupUsers.length;
                    const isAssigned = modalAssignedGroupIds.has(group.id);
                    
                    return {
                      title: (
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            const isSelected = selectedGroupIds.includes(group.id);
                            if (isSelected) {
                              handleGroupCheck(selectedGroupIds.filter(id => id !== group.id));
                            } else {
                              handleGroupCheck([...selectedGroupIds, group.id]);
                            }
                          }}
                          style={{ cursor: 'pointer' }}
                        >
                          <span>{group.group_name}</span>
                          <span style={{ marginLeft: '8px', fontSize: '12px', color: '#666' }}>
                            ({totalCount}명)
                          </span>
                          {isAssigned && (
                            <span style={{ marginLeft: '8px', fontSize: '12px', color: '#52c41a' }}>
                              (추가됨)
                            </span>
                          )}
                        </div>
                      ),
                      key: `group-${group.id}`,
                      isLeaf: true,
                      disabled: false,
                    };
                  });

                // 선택된 그룹 키 (selectedGroupIds만 사용, 선택 해제 가능)
                const checkedGroupKeys = selectedGroupIds.map(id => `group-${id}`);
                
                // 최상위 노드 추가: 전체 선택/해제
                const allGroupIds = allGroupsDisplay.map(g => {
                  const key = g.key as string;
                  return parseInt(key.replace('group-', ''), 10);
                }).filter(id => !isNaN(id));
                const allSelected = allGroupIds.length > 0 && allGroupIds.every(id => selectedGroupIds.includes(id));
                
                const treeDataWithRoot = [
                  {
                    title: (
                      <span 
                        onClick={(e) => {
                          e.stopPropagation();
                          const isAllSelected = allSelected;
                          if (isAllSelected) {
                            handleGroupCheck([]);
                          } else {
                            handleGroupCheck(allGroupIds);
                          }
                        }}
                        style={{ cursor: 'pointer' }}
                      >
                        전체
                      </span>
                    ),
                    key: 'select-all-groups',
                    children: allGroupsDisplay,
                  }
                ];
                
                // 최상위 노드도 체크 상태에 포함
                const allCheckedKeys = allSelected 
                  ? [...checkedGroupKeys, 'select-all-groups']
                  : checkedGroupKeys;

                return allGroupsDisplay.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '20px' }}>
                    추가할 수 있는 그룹이 없습니다.
                  </div>
                ) : (
                  <Tree
                    checkable
                    checkedKeys={allCheckedKeys}
                    onCheck={(checkedKeysValue, info) => {
                      const checked = Array.isArray(checkedKeysValue) 
                        ? checkedKeysValue 
                        : checkedKeysValue.checked;
                      
                      // 최상위 노드(전체 선택) 클릭 시
                      if (info?.node?.key === 'select-all-groups') {
                        const isAllSelected = checked.includes('select-all-groups');
                        if (isAllSelected) {
                          // 전체 선택
                          handleGroupCheck(allGroupIds);
                        } else {
                          // 전체 해제
                          handleGroupCheck([]);
                        }
                        return;
                      }
                      
                      // 개별 그룹 선택/해제
                      const groupKeys = checked.filter(key => 
                        typeof key === 'string' && key.startsWith('group-')
                      );
                      const groupIds = groupKeys
                        .map(key => parseInt((key as string).replace('group-', ''), 10))
                        .filter(id => !isNaN(id));
                      handleGroupCheck(groupIds);
                    }}
                    treeData={treeDataWithRoot}
                    defaultExpandAll
                    style={{ fontSize: '13px', width: '100%' }}
                    blockNode
                  />
                );
              })()
            ) : (
              // 개별 사용자 추가 모드 - 선택 해제 가능
              (() => {
                // 모든 사용자 키 수집
                const allUserKeys: string[] = [];
                const allGroupKeys: string[] = [];
                treeData.forEach(group => {
                  if (group.key) {
                    allGroupKeys.push(group.key as string);
                  }
                  if (group.children) {
                    group.children.forEach(user => {
                      if (typeof user.key === 'string') {
                        allUserKeys.push(user.key);
                      }
                    });
                  }
                });
                
                // 전체 선택 여부 확인
                const allSelected = allUserKeys.length > 0 && 
                  allUserKeys.every(key => checkedKeys.includes(key));
                
                // 최상위 노드 추가: 전체 선택/해제
                const treeDataWithRoot = [
                  {
                    title: (
                      <span 
                        onClick={(e) => {
                          e.stopPropagation();
                          if (allSelected) {
                            handleTreeCheck([]);
                          } else {
                            handleTreeCheck([...allUserKeys, ...allGroupKeys]);
                          }
                        }}
                        style={{ cursor: 'pointer' }}
                      >
                        전체
                      </span>
                    ),
                    key: 'select-all-users',
                    children: treeData,
                  }
                ];
                
                // 최상위 노드도 체크 상태에 포함
                const allCheckedKeys = allSelected 
                  ? [...checkedKeys, 'select-all-users']
                  : checkedKeys;

                return treeData.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '20px' }}>
                    추가할 수 있는 사용자가 없습니다.
                  </div>
                ) : (
                  <Tree
                    checkable
                    checkedKeys={allCheckedKeys}
                    onCheck={(checkedKeysValue, info) => {
                      const checked = Array.isArray(checkedKeysValue) 
                        ? checkedKeysValue 
                        : checkedKeysValue.checked;
                      
                      // 최상위 노드(전체 선택) 클릭 시
                      if (info?.node?.key === 'select-all-users') {
                        const isAllSelected = checked.includes('select-all-users');
                        if (isAllSelected) {
                          // 전체 선택
                          handleTreeCheck([...allUserKeys, ...allGroupKeys]);
                        } else {
                          // 전체 해제
                          handleTreeCheck([]);
                        }
                        return;
                      }
                      
                      // 그룹(최상위 노드)이 선택/해제된 경우 해당 그룹의 모든 사용자 선택/해제
                      if (info?.node?.key && typeof info.node.key === 'string' && info.node.key.startsWith('group-')) {
                        const groupId = parseInt(info.node.key.replace('group-', ''), 10);
                        const groupNode = treeData.find(node => node.key === `group-${groupId}`);
                        
                        if (groupNode && groupNode.children) {
                          const allUserKeysInGroup = groupNode.children.map(child => child.key as string);
                          // 그룹이 체크되었는지 확인
                          const isGroupChecked = checked.includes(info.node.key);
                          const newCheckedKeys = isGroupChecked
                            ? [...new Set([...checked, ...allUserKeysInGroup])]
                            : checked.filter(key => !allUserKeysInGroup.includes(String(key)) && key !== info.node.key);
                          
                          handleTreeCheck([...new Set(newCheckedKeys)]);
                          return;
                        }
                      }
                      
                      // 모든 선택된 키 사용 (선택 해제 가능)
                      handleTreeCheck([...new Set(checked)]);
                    }}
                    treeData={treeDataWithRoot}
                    defaultExpandAll
                    style={{ fontSize: '13px', width: '100%' }}
                    blockNode
                  />
                );
              })()
            )}
          </TreeModalWrapper>
        </ModalContentWrapper>
      </Modal>

      {/* 삭제 확인 모달 */}
      <Modal
        title="사용자 삭제"
        open={deleteModalVisible}
        onOk={handleDeleteConfirm}
        onCancel={handleDeleteCancel}
        okText="삭제"
        cancelText="취소"
        okType="danger"
        centered
      >
        <p>사용자를 삭제하시겠습니까?</p>
      </Modal>
    </Container>
  );
};

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
`;

const BottomActionBar = styled.div`
  display: flex;
  align-items: center;
  padding: 16px;
  margin-top: auto;
  background-color: #f5f5f5;
  border-radius: 6px;
  min-height: 56px;
  flex-shrink: 0;
  border-top: 1px solid #d9d9d9;
  position: sticky;
  bottom: 0;
  z-index: 10;
`;


const TableWrapper = styled.div`
  flex: 1;
  overflow: auto;
  display: flex;
  flex-direction: column;
  padding: 0 16px 16px 16px;
  min-height: 0;
`;

const EmptyStateWrapper = styled.div`
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 16px 16px 16px;
`;

const ModalContentWrapper = styled.div`
  display: flex;
  flex-direction: column;
`;

const TreeModalWrapper = styled.div`
  max-height: 400px;
  overflow-y: auto;
  padding: 8px 12px;
  border: 1px solid #D9D9D9;
  border-radius: 8px;
  background-color: #fff;
  
  .ant-tree {
    width: 100%;
  }
  
  .ant-tree-treenode {
    padding-bottom: 1px;
    
    &:last-child {
      padding-bottom: 0;
    }
  }
`;

const ContentWrapper = styled.div`
  display: flex;
  flex-direction: column;
  flex: 1;
  overflow: hidden;
`;

const FilterBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  background-color: #fff;
  border-bottom: 1px solid #f0f0f0;
  flex-shrink: 0;
  
  .custom-segmented.ant-segmented {
    background-color: transparent !important;
    padding: 0 !important;
    border: none !important;
    
    .ant-segmented-group {
      background-color: transparent !important;
    }
    
    .ant-segmented-item {
      border-radius: 0 !important;
      padding: 12px 0px !important;
      transition: none !important;
      background-color: transparent !important;
      border: none !important;
      box-shadow: none !important;
      
      &::before, &::after {
        display: none !important;
      }
      
      /* 기본 상태 (비선택) - 모든 자식에 적용 */
      color: #d9d9d9 !important;
      font-weight: 500 !important;
      
      * {
        color: #d9d9d9 !important;
        font-weight: 500 !important;
      }
      
      &:hover, &:focus, &:active {
        background-color: transparent !important;
        box-shadow: none !important;
        border: none !important;
        color: #d9d9d9 !important;
        
        * {
          color: #d9d9d9 !important;
        }
      }
      
      /* 선택된 상태 - 여러 방식으로 감지 */
      &.ant-segmented-item-selected,
      &[aria-checked="true"],
      &:has(input:checked) {
        background-color: transparent !important;
        box-shadow: none !important;
        border: none !important;
        color: #000000 !important;
        font-weight: 600 !important;
        
        * {
          color: #000000 !important;
          font-weight: 600 !important;
        }
        
        &:hover, &:focus, &:active {
          background-color: transparent !important;
          box-shadow: none !important;
          border: none !important;
          color: #000000 !important;
          font-weight: 600 !important;
          
          * {
            color: #000000 !important;
            font-weight: 600 !important;
          }
        }
      }
    }
    
    .ant-segmented-thumb {
      display: none !important;
    }
  }
`;

const TabContentWrapper = styled.div`
  flex: 1;
  overflow: hidden;
  display: flex;
  flex-direction: column;
`;

export default RoleMemberDetail;
