import { apiClient } from '../../../shared/api/client';

export interface Role {
  id: number;
  role_code: string;
  role_name: string;
  description?: string;
  is_active: boolean;
  is_default_for_anonymous?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface RoleListResponse {
  items: Role[];
  total: number;
  offset: number;
  count: number;
}

export interface RoleCreateRequest {
  role_code: string;
  role_name: string;
  description?: string;
}

export interface RoleUpdateRequest {
  role_name: string;
  description?: string;
  is_active?: boolean;
}

export interface GetRolesParams {
  search_text?: string;
  offset?: number;
  count?: number;
}

/**
 * 역할 목록 조회
 */
export const getRoles = async (params?: GetRolesParams): Promise<RoleListResponse> => {
  const response = await apiClient.get<RoleListResponse>('/api/admin/roles', { params });
  return response.data;
};

/**
 * 역할 상세 조회
 */
export const getRole = async (roleCode: string): Promise<Role> => {
  const response = await apiClient.get<Role>(`/api/admin/roles/${roleCode}`);
  return response.data;
};

/**
 * 역할 생성
 */
export const createRole = async (data: RoleCreateRequest): Promise<Role> => {
  const response = await apiClient.post<Role>('/api/admin/roles', data);
  return response.data;
};

/**
 * 역할 수정
 */
export const updateRole = async (roleCode: string, data: RoleUpdateRequest): Promise<Role> => {
  const response = await apiClient.put<Role>(`/api/admin/roles/${roleCode}`, data);
  return response.data;
};

/**
 * 역할 삭제
 */
export const deleteRole = async (roleCode: string): Promise<void> => {
  await apiClient.delete(`/api/admin/roles/${roleCode}`);
};

export interface RolePagePermission {
  page_id: number;
  page_path: string;
  page_name: string;
  has_access: boolean;
  can_read: boolean;
  can_write: boolean;
  can_delete: boolean;
}

export interface RoleUserPermission {
  user_id: number;
  user_email: string;
  user_name: string;
  has_role: boolean;
}

export interface UpdateRolePagePermissionsRequest {
  page_permissions: { page_id: number; has_access: boolean }[];
}

export interface UpdateRoleUsersRequest {
  user_roles: { user_id: number; has_role: boolean }[];
}

/**
 * 역할별 페이지 권한 조회
 */
export const getRolePagePermissions = async (roleCode: string): Promise<RolePagePermission[]> => {
  const response = await apiClient.get<RolePagePermission[]>(`/api/admin/roles/${roleCode}/page-permissions`);
  return response.data;
};

/**
 * 역할별 페이지 권한 수정
 */
export const updateRolePagePermissions = async (
  roleCode: string,
  pagePermissions: { 
    page_id: number; 
    has_access: boolean;
    can_read: boolean;
    can_write: boolean;
    can_delete: boolean;
  }[]
): Promise<void> => {
  await apiClient.put(`/api/admin/roles/${roleCode}/page-permissions`, {
    page_permissions: pagePermissions,
  });
};

/**
 * 역할별 사용자 조회
 */
export const getRoleUsers = async (roleCode: string, searchText?: string): Promise<RoleUserPermission[]> => {
  const params = searchText ? { search_text: searchText } : {};
  const response = await apiClient.get<RoleUserPermission[]>(`/api/admin/roles/${roleCode}/users`, { params });
  return response.data;
};

/**
 * 역할별 사용자 수정
 */
export const updateRoleUsers = async (
  roleCode: string,
  userRoles: { user_id: number; has_role: boolean }[]
): Promise<void> => {
  await apiClient.put(`/api/admin/roles/${roleCode}/users`, {
    user_roles: userRoles,
  });
};

/**
 * 비로그인 기본 역할 설정
 */
export const setAnonymousDefaultRole = async (
  roleCode: string,
  isDefault: boolean
): Promise<void> => {
  await apiClient.put(`/api/admin/roles/${roleCode}/anonymous-default`, {
    is_default: isDefault,
  });
};

/**
 * 비로그인 기본 역할 조회
 */
export const getAnonymousDefaultRole = async (
  roleCode: string
): Promise<{ role_code: string; is_default_for_anonymous: boolean }> => {
  const response = await apiClient.get<{
    role_code: string;
    is_default_for_anonymous: boolean;
  }>(`/api/admin/roles/${roleCode}/anonymous-default`);
  return response.data;
};

export interface RoleGroupPermission {
  id: number;
  group_name: string;
  description?: string;
  has_role: boolean;
}

export interface UpdateRoleGroupsRequest {
  group_ids: number[];
}

/**
 * 역할별 그룹 조회 (그룹 단위 할당)
 */
export const getRoleGroups = async (roleCode: string): Promise<RoleGroupPermission[]> => {
  const response = await apiClient.get<RoleGroupPermission[]>(`/api/admin/roles/${roleCode}/groups`);
  return response.data;
};

/**
 * 역할별 그룹 수정 (그룹 단위 할당)
 */
export const updateRoleGroups = async (
  roleCode: string,
  groupIds: number[]
): Promise<void> => {
  await apiClient.put(`/api/admin/roles/${roleCode}/groups`, {
    group_ids: groupIds,
  });
};

