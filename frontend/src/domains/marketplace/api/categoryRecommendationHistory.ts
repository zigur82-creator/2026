/**
 * 카테고리 추천 검색 히스토리 API
 */
import { apiClient } from '../../../shared/api/client';

export interface CategoryRecommendationHistory {
  id: number;
  product_name: string;
  product_description?: string;
  brand?: string;
  seller_sku_code?: string;
  attributes?: Record<string, string>;
  predicted_category_id?: string;
  predicted_category_name?: string;
  result_type?: string;
  comment?: string;
  searched_at: string;
  created_at?: string;
}

export interface CategoryRecommendationHistoryListResponse {
  success: boolean;
  data: CategoryRecommendationHistory[];
  total_count?: number;
}

export interface CategoryRecommendationHistoryCreateRequest {
  product_name: string;
  product_description?: string;
  brand?: string;
  seller_sku_code?: string;
  attributes?: Record<string, string>;
  predicted_category_id?: string;
  predicted_category_name?: string;
  result_type?: string;
  comment?: string;
}

export const categoryRecommendationHistoryApi = {
  /**
   * 검색 히스토리 목록 조회
   */
  getHistory: async (params?: {
    limit?: number;
  }): Promise<CategoryRecommendationHistoryListResponse> => {
    const response = await apiClient.get('/api/meta/category-recommendation-history', { params });
    return response.data;
  },

  /**
   * 검색 히스토리 저장
   */
  createHistory: async (data: CategoryRecommendationHistoryCreateRequest): Promise<{ success: boolean; data: CategoryRecommendationHistory }> => {
    const response = await apiClient.post('/api/meta/category-recommendation-history', data);
    return response.data;
  },

  /**
   * 검색 히스토리 삭제
   */
  deleteHistory: async (id: number): Promise<void> => {
    await apiClient.delete(`/api/meta/category-recommendation-history/${id}`);
  },
};


