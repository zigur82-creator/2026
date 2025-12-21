import { apiClient } from '../../../shared/api/client';

export interface CrawlingSite {
  id: number;
  site_type: string;
  site_name: string;
  base_url: string;
  is_enabled: boolean;
  configuration?: string;
  request_delay_ms: number;
  last_crawled_at?: string;
  created_at?: string;
  updated_at?: string;
}

export interface CrawlingSiteListResponse {
  items: CrawlingSite[];
  total: number;
}

export interface CrawlingSiteCreateRequest {
  site_type: string;
  site_name: string;
  base_url: string;
  is_enabled?: boolean;
  configuration?: string;
  request_delay_ms?: number;
}

export interface CrawlingSiteUpdateRequest {
  site_type?: string;
  site_name?: string;
  base_url?: string;
  is_enabled?: boolean;
  configuration?: string;
  request_delay_ms?: number;
}

export interface GetCrawlingSitesParams {
  search_text?: string;
}

/**
 * 크롤링 사이트 목록 조회
 */
export const getCrawlingSites = async (params?: GetCrawlingSitesParams): Promise<CrawlingSiteListResponse> => {
  const response = await apiClient.get<CrawlingSiteListResponse>('/api/admin/crawling-sites', { params });
  return response.data;
};

/**
 * 크롤링 사이트 상세 조회
 */
export const getCrawlingSite = async (siteId: number): Promise<CrawlingSite> => {
  const response = await apiClient.get<CrawlingSite>(`/api/admin/crawling-sites/${siteId}`);
  return response.data;
};

/**
 * 크롤링 사이트 생성
 */
export const createCrawlingSite = async (data: CrawlingSiteCreateRequest): Promise<CrawlingSite> => {
  const response = await apiClient.post<CrawlingSite>('/api/admin/crawling-sites', data);
  return response.data;
};

/**
 * 크롤링 사이트 수정
 */
export const updateCrawlingSite = async (siteId: number, data: CrawlingSiteUpdateRequest): Promise<CrawlingSite> => {
  const response = await apiClient.put<CrawlingSite>(`/api/admin/crawling-sites/${siteId}`, data);
  return response.data;
};

/**
 * 크롤링 사이트 삭제
 */
export const deleteCrawlingSite = async (siteId: number): Promise<void> => {
  await apiClient.delete(`/api/admin/crawling-sites/${siteId}`);
};












