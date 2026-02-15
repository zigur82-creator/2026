/**
 * 상품 API (목록은 SSE 스트림으로 수신)
 */
import { apiClient } from '../../../shared/api/client';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

/** SSE 스트림에서 첫 번째 data 이벤트 JSON 파싱 */
async function parseSSEStream(response: Response): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('No response body');
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line.startsWith('data: ')) {
        const jsonStr = line.slice(6).trim();
        if (jsonStr) return JSON.parse(jsonStr) as unknown;
      }
    }
  }
  if (buffer.startsWith('data: ')) {
    const jsonStr = buffer.slice(6).trim();
    if (jsonStr) return JSON.parse(jsonStr) as unknown;
  }
  throw new Error('No SSE data event');
}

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
  /** 현재 사용자 기준 이미 스토어에 등록한 상품 여부 (상품등록 히스토리) */
  is_registered?: boolean;
  /** 스토어 등록 상태: registered=등록, pending=등록대기, failed=미등록 (null=미등록) */
  registration_status?: 'registered' | 'pending' | 'failed' | null;
  /** 쿠팡 판매/승인상태 (승인완료일 때만 등록완료로 표시) */
  approval_status_name?: string | null;
  /** 스팸 처리 등록 여부 (true면 마켓 상품 자동등록 대상에서 제외) */
  is_spam?: boolean;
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
    /** true면 이미 등록한 상품 제외 (자동상품등록 대상에서 제외, 로그인 시에만 적용) */
    exclude_registered?: boolean;
  }): Promise<ProductListResponse> => {
    const searchParams = new URLSearchParams();
    if (params.page != null) searchParams.set('page', String(params.page));
    if (params.page_size != null) searchParams.set('page_size', String(params.page_size));
    if (params.search != null) searchParams.set('search', params.search);
    if (params.category != null) searchParams.set('category', params.category);
    if (params.sort_by != null) searchParams.set('sort_by', params.sort_by);
    if (params.sort_order != null) searchParams.set('sort_order', params.sort_order);
    if (params.exclude_registered != null) searchParams.set('exclude_registered', String(params.exclude_registered));
    const token = localStorage.getItem('access_token') || sessionStorage.getItem('access_token');
    const headers: HeadersInit = { Accept: 'text/event-stream' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const url = `${API_BASE_URL}/api/products?${searchParams.toString()}`;
    const response = await fetch(url, { headers });
    if (!response.ok) throw new Error(`Products SSE failed: ${response.status}`);
    const data = await parseSSEStream(response);
    return data as ProductListResponse;
  },

  /**
   * 상품 상세 조회
   */
  getProduct: async (productId: number): Promise<ProductDetailResponse> => {
    const response = await apiClient.get(`/api/products/${productId}`);
    return response.data;
  },

  /**
   * 상품 삭제
   */
  deleteProduct: async (productId: number): Promise<{ success: boolean; data: { id: number; deleted_registrations: number } }> => {
    const response = await apiClient.delete(`/api/products/${productId}`);
    return response.data;
  },

  /**
   * 스팸 처리 등록 (마켓 상품 자동등록 대상에서 제외)
   */
  addSpam: async (productId: number): Promise<{ success: boolean; data: { id: number; message?: string } }> => {
    const response = await apiClient.post(`/api/products/${productId}/spam`);
    return response.data;
  },

  /**
   * 스팸 처리 해제
   */
  removeSpam: async (productId: number): Promise<{ success: boolean; data: { id: number; removed: boolean } }> => {
    const response = await apiClient.delete(`/api/products/${productId}/spam`);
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



