import { apiClient } from '../../../shared/api/client';

export interface UserGroup {
  id: number;
  group_name: string;
  description?: string;
  user_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface User {
  id: number;
  email: string;
  username?: string;
  full_name?: string;
  phone?: string;
  is_active: boolean;
  group_id?: number;
  last_login_at?: string;
  created_at?: string;
  updated_at?: string;
}

export interface UserGroupListResponse {
  items: UserGroup[];
  total: number;
}

export interface UserListResponse {
  items: User[];
  total: number;
  offset: number;
  count: number;
}

export interface UserGroupCreateRequest {
  group_name: string;
  description?: string;
}

export interface UserGroupUpdateRequest {
  group_name?: string;
  description?: string;
}

export interface GetUserGroupsParams {
  search_text?: string;
}

export interface GetUsersParams {
  group_id?: number;
  search_text?: string;
  offset?: number;
  count?: number;
}

/**
 * 사용자 그룹 목록 조회
 */
export const getUserGroups = async (params?: GetUserGroupsParams): Promise<UserGroupListResponse> => {
  const response = await apiClient.get<UserGroupListResponse>('/api/admin/user-groups', { params });
  return response.data;
};

/**
 * 사용자 그룹 상세 조회
 */
export const getUserGroup = async (groupId: number): Promise<UserGroup> => {
  const response = await apiClient.get<UserGroup>(`/api/admin/user-groups/${groupId}`);
  return response.data;
};

/**
 * 사용자 그룹 생성
 */
export const createUserGroup = async (data: UserGroupCreateRequest): Promise<UserGroup> => {
  const response = await apiClient.post<UserGroup>('/api/admin/user-groups', data);
  return response.data;
};

/**
 * 사용자 그룹 수정
 */
export const updateUserGroup = async (groupId: number, data: UserGroupUpdateRequest): Promise<UserGroup> => {
  const response = await apiClient.put<UserGroup>(`/api/admin/user-groups/${groupId}`, data);
  return response.data;
};

/**
 * 사용자 그룹 삭제
 */
export const deleteUserGroup = async (groupId: number): Promise<void> => {
  await apiClient.delete(`/api/admin/user-groups/${groupId}`);
};

/**
 * 사용자 목록 조회
 */
export const getUsers = async (params?: GetUsersParams): Promise<UserListResponse> => {
  const response = await apiClient.get<UserListResponse>('/api/admin/users', { params });
  return response.data;
};

/**
 * 사용자 상세 조회
 */
export const getUser = async (userId: number): Promise<User> => {
  const response = await apiClient.get<User>(`/api/admin/users/${userId}`);
  return response.data;
};

/**
 * 사용자 그룹 변경
 */
export interface UpdateUserGroupRequest {
  group_id: number | null; // null이면 미지정 그룹
}

export const changeUserGroup = async (userId: number, data: UpdateUserGroupRequest): Promise<User> => {
  const response = await apiClient.put<User>(`/api/admin/users/${userId}/group`, data);
  return response.data;
};

/**
 * 사용자 상태 변경
 */
export interface UpdateUserStatusRequest {
  is_active: boolean;
}

export const updateUserStatus = async (userId: number, data: UpdateUserStatusRequest): Promise<User> => {
  const response = await apiClient.put<User>(`/api/admin/users/${userId}/status`, data);
  return response.data;
};

