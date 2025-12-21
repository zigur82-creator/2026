/**
 * 메타정보 검색 히스토리 API
 */
import { apiClient } from '../../../shared/api/client';

export interface MetaSearchHistory {
  id: number;
  category_id: string;
  category_name?: string;
  searched_at: string;
  created_at?: string;
}

export interface MetaSearchHistoryListResponse {
  success: boolean;
  data: MetaSearchHistory[];
  total_count?: number;
}

export interface MetaSearchHistoryCreateRequest {
  category_id: string;
  category_name?: string;
}

export const metaSearchHistoryApi = {
  /**
   * 검색 히스토리 목록 조회
   */
  getHistory: async (params?: {
    limit?: number;
  }): Promise<MetaSearchHistoryListResponse> => {
    const response = await apiClient.get('/api/meta/search-history', { params });
    return response.data;
  },

  /**
   * 검색 히스토리 저장
   */
  createHistory: async (data: MetaSearchHistoryCreateRequest): Promise<{ success: boolean; data: MetaSearchHistory }> => {
    const response = await apiClient.post('/api/meta/search-history', data);
    return response.data;
  },

  /**
   * 검색 히스토리 삭제
   */
  deleteHistory: async (id: number): Promise<void> => {
    await apiClient.delete(`/api/meta/search-history/${id}`);
  },

  /**
   * 전체 검색 히스토리 삭제
   */
  deleteAllHistory: async (): Promise<void> => {
    await apiClient.delete('/api/meta/search-history');
  },
};

