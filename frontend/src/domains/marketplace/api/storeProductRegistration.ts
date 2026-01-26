/**
 * 스토어별 상품등록 관리 API
 */
import { apiClient } from '../../../shared/api/client';

export interface RegisteredProduct {
  id: number;
  product_id: number;
  marketplace_setting_id: number;
  marketplace_name: string;
  marketplace_type: string;
  product_name: string;
  product_url: string;
  price: number;
  status: 'pending' | 'registered' | 'failed' | 'updating';
  marketplace_product_id: string | null;
  registered_at: string | null;
  updated_at: string | null;
  created_at: string;
  error_message: string | null;
}

export interface RegisteredProductListResponse {
  success: boolean;
  data: {
    items: RegisteredProduct[];
    total_count: number;
    page: number;
    page_size: number;
    total_pages: number;
  };
}

export interface RegisteredProductDetailResponse {
  success: boolean;
  data: RegisteredProduct;
}

export interface RegisterProductRequest {
  product_id: number;
  marketplace_setting_id: number;
  upload_options?: Record<string, any>;
}

export interface UpdateRegisteredProductRequest {
  upload_options?: Record<string, any>;
  status?: 'pending' | 'registered' | 'failed' | 'updating';
}

export const storeProductRegistrationApi = {
  /**
   * 스토어별 등록된 상품 목록 조회
   */
  getRegisteredProducts: async (params: {
    page?: number;
    page_size?: number;
    search?: string;
    marketplace_setting_id?: number;
    status?: 'pending' | 'registered' | 'failed' | 'updating';
    sort_by?: string;
    sort_order?: 'asc' | 'desc';
  }): Promise<RegisteredProductListResponse> => {
    const response = await apiClient.get('/api/sellers/registered-products', { params });
    return response.data;
  },

  /**
   * 등록된 상품 상세 조회
   */
  getRegisteredProduct: async (registeredProductId: number): Promise<RegisteredProductDetailResponse> => {
    const response = await apiClient.get(`/api/sellers/registered-products/${registeredProductId}`);
    return response.data;
  },

  /**
   * 상품 등록
   */
  registerProduct: async (data: RegisterProductRequest): Promise<{ success: boolean; data: RegisteredProduct }> => {
    const response = await apiClient.post('/api/sellers/registered-products', data);
    return response.data;
  },

  /**
   * 등록된 상품 수정
   */
  updateRegisteredProduct: async (
    registeredProductId: number,
    data: UpdateRegisteredProductRequest
  ): Promise<{ success: boolean; data: RegisteredProduct }> => {
    const response = await apiClient.put(`/api/sellers/registered-products/${registeredProductId}`, data);
    return response.data;
  },

  /**
   * 등록된 상품 삭제
   */
  deleteRegisteredProduct: async (registeredProductId: number): Promise<{ success: boolean; message: string }> => {
    const response = await apiClient.delete(`/api/sellers/registered-products/${registeredProductId}`);
    return response.data;
  },

  /**
   * 상품 재등록
   */
  reregisterProduct: async (registeredProductId: number): Promise<{ success: boolean; data: RegisteredProduct }> => {
    const response = await apiClient.post(`/api/sellers/registered-products/${registeredProductId}/reregister`);
    return response.data;
  },

  /**
   * 쿠팡 상품 상세 조회
   */
  getCoupangProductDetail: async (registeredProductId: number): Promise<{ success: boolean; data: any }> => {
    const response = await apiClient.get(`/api/sellers/registered-products/${registeredProductId}/coupang-detail`);
    return response.data;
  },
};

