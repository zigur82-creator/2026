import { apiClient } from '../../../shared/api/client';

export interface MarketplaceSite {
  id: number;
  marketplace_type: string;
  marketplace_name: string;
  base_url: string;
  is_enabled: boolean;
  configuration?: string;
  created_at?: string;
  updated_at?: string;
}

export interface MarketplaceSiteListResponse {
  items: MarketplaceSite[];
  total: number;
}

export interface MarketplaceSiteCreateRequest {
  marketplace_type: string;
  marketplace_name: string;
  base_url: string;
  is_enabled?: boolean;
  configuration?: string;
}

export interface MarketplaceSiteUpdateRequest {
  marketplace_type?: string;
  marketplace_name?: string;
  base_url?: string;
  is_enabled?: boolean;
  configuration?: string;
}

export interface GetMarketplaceSitesParams {
  search_text?: string;
}

/**
 * 마켓플레이스 사이트 목록 조회
 */
export const getMarketplaceSites = async (params?: GetMarketplaceSitesParams): Promise<MarketplaceSiteListResponse> => {
  const response = await apiClient.get<MarketplaceSiteListResponse>('/api/admin/marketplace-sites', { params });
  return response.data;
};

/**
 * 마켓플레이스 사이트 상세 조회
 */
export const getMarketplaceSite = async (siteId: number): Promise<MarketplaceSite> => {
  const response = await apiClient.get<MarketplaceSite>(`/api/admin/marketplace-sites/${siteId}`);
  return response.data;
};

/**
 * 마켓플레이스 사이트 생성
 */
export const createMarketplaceSite = async (data: MarketplaceSiteCreateRequest): Promise<MarketplaceSite> => {
  const response = await apiClient.post<MarketplaceSite>('/api/admin/marketplace-sites', data);
  return response.data;
};

/**
 * 마켓플레이스 사이트 수정
 */
export const updateMarketplaceSite = async (siteId: number, data: MarketplaceSiteUpdateRequest): Promise<MarketplaceSite> => {
  const response = await apiClient.put<MarketplaceSite>(`/api/admin/marketplace-sites/${siteId}`, data);
  return response.data;
};

/**
 * 마켓플레이스 사이트 삭제
 */
export const deleteMarketplaceSite = async (siteId: number): Promise<void> => {
  await apiClient.delete(`/api/admin/marketplace-sites/${siteId}`);
};












