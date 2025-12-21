import { apiClient } from '../../../shared/api/client';

export interface UserPermission {
  page_path: string;
  page_name: string;
  requires_admin: boolean;
}

export interface UserPermissionsResponse {
  is_admin: boolean;
  is_active: boolean;
  permissions: UserPermission[];
}

export interface PagePermissionCheckResponse {
  has_access: boolean;
  reason: string;
}

export const getUserPermissions = async (): Promise<UserPermissionsResponse> => {
  const response = await apiClient.get<UserPermissionsResponse>('/api/auth/permissions');
  return response.data;
};

export const checkPagePermission = async (pagePath: string): Promise<PagePermissionCheckResponse> => {
  const response = await apiClient.post<PagePermissionCheckResponse>('/api/auth/check-page-permission', {
    page_path: pagePath,
  });
  return response.data;
};





