import { apiClient } from '../../../shared/api/client';

export interface Menu {
  id: number;
  key: string;
  label: string;
  icon_path?: string;
  parent_id?: number;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
  created_by?: string;
  updated_by?: string;
  children?: Menu[];
}

export interface MenuCreateRequest {
  menu_key: string;
  label: string;
  icon_path?: string;
  parent_id?: number;
  sort_order?: number;
  is_active?: boolean;
}

export interface MenuUpdateRequest {
  menu_key?: string;
  label?: string;
  icon_path?: string;
  parent_id?: number;
  sort_order?: number;
  is_active?: boolean;
}

export interface GetMenusParams {
  is_active?: boolean;
}

/**
 * 메뉴 목록 조회 (트리 구조)
 */
export const getMenus = async (params?: GetMenusParams): Promise<Menu[]> => {
  const response = await apiClient.get<Menu[]>('/api/admin/menus', { params });
  return response.data;
};

/**
 * 메뉴 상세 조회
 */
export const getMenu = async (menuId: number): Promise<Menu> => {
  const response = await apiClient.get<Menu>(`/api/admin/menus/${menuId}`);
  return response.data;
};

/**
 * 메뉴 생성
 */
export const createMenu = async (data: MenuCreateRequest): Promise<Menu> => {
  const response = await apiClient.post<Menu>('/api/admin/menus', data);
  return response.data;
};

/**
 * 메뉴 수정
 */
export const updateMenu = async (menuId: number, data: MenuUpdateRequest): Promise<Menu> => {
  const response = await apiClient.put<Menu>(`/api/admin/menus/${menuId}`, data);
  return response.data;
};

/**
 * 메뉴 삭제
 */
export const deleteMenu = async (menuId: number): Promise<void> => {
  await apiClient.delete(`/api/admin/menus/${menuId}`);
};

