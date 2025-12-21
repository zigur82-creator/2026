/**
 * 카테고리 API 클라이언트
 */
import { apiClient } from '../../../shared/api/client';

export interface CategoryNode {
  displayCategoryCode?: number;
  displayItemCategoryCode?: number;
  name: string;
  status: string;
  child: CategoryNode[];
}

export interface CategoryUpsertRequest {
  marketplace_type?: string;
  categories: CategoryNode;
}

export interface CategoryResponse {
  success: boolean;
  data: {
    displayItemCategoryCode: number;
    name: string;
    status: string;
    child: CategoryNode[];
  };
  message?: string;
}

export const categoryApi = {
  /**
   * 카테고리 목록 조회 (DB에서)
   */
  getCategories: async (marketplaceType: string = 'Coupang'): Promise<CategoryResponse> => {
    const response = await apiClient.get(`/api/categories/categories`, {
      params: { marketplace_type: marketplaceType },
    });
    return response.data;
  },

  /**
   * 카테고리 목록 저장/업데이트
   */
  upsertCategories: async (
    categories: CategoryNode,
    marketplaceType: string = 'Coupang'
  ): Promise<{ success: boolean; message: string }> => {
    const response = await apiClient.post(`/api/categories/categories/upsert`, {
      marketplace_type: marketplaceType,
      categories,
    });
    return response.data;
  },

  /**
   * 카테고리 목록 전체 삭제
   */
  deleteCategories: async (marketplaceType: string = 'Coupang'): Promise<{ success: boolean; message: string }> => {
    const response = await apiClient.delete(`/api/categories/categories`, {
      params: { marketplace_type: marketplaceType },
    });
    return response.data;
  },
};

