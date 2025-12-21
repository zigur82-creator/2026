/**
 * 상품 API
 */
import { apiClient } from '../../../shared/api/client';

export interface Product {
  id: number;
  product_name: string;
  price: number;
  product_url: string;
  site_name: string;
  crawled_at: string;
  created_at: string;
  purchase_quantity?: number;
  stock_quantity?: number;
  origin?: string;
  product_image_url?: string;
  option_info?: string | null;
  category?: string;
}

export interface ProductDetail extends Product {
  image_urls?: string;
  option_info?: string;
  delivery_info?: string;
  product_info?: string;
  product_notice?: string;
  trade_condition?: string;
  supplier_info?: string;
  return_exchange_info?: string;
  detail_image_usage_allowed?: string;
  site: {
    id: number;
    name: string;
    type: string;
  };
}

export interface ProductListResponse {
  success: boolean;
  data: {
    items: Product[];
    total_count: number;
    page: number;
    page_size: number;
    total_pages: number;
  };
}

export interface ProductDetailResponse {
  success: boolean;
  data: ProductDetail;
}

export const productApi = {
  /**
   * 상품 목록 조회
   */
  getProducts: async (params: {
    page?: number;
    page_size?: number;
    search?: string;
    category?: string;
    sort_by?: string;
    sort_order?: 'asc' | 'desc';
  }): Promise<ProductListResponse> => {
    const response = await apiClient.get('/api/products', { params });
    return response.data;
  },

  /**
   * 상품 상세 조회
   */
  getProduct: async (productId: number): Promise<ProductDetailResponse> => {
    const response = await apiClient.get(`/api/product/products/${productId}`);
    return response.data;
  },

  /**
   * 상품 카테고리 목록 조회
   */
  getCategories: async (): Promise<{ success: boolean; data: string[] }> => {
    try {
      const response = await apiClient.get('/api/products/categories');
      return response.data;
    } catch (error) {
      // API가 없는 경우 빈 배열 반환
      return { success: true, data: [] };
    }
  },
};



