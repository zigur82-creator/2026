/**
 * 사용자별 마켓플레이스 설정 API (API 키 관리)
 */
import { apiClient } from '../../../shared/api/client';

export interface MarketplaceSetting {
  id: number;
  marketplace_site_id: number;
  marketplace_name: string;
  marketplace_type: string;
  is_enabled: boolean;
  api_key: string | null;
  api_secret: string | null;
  has_api_key: boolean;
  has_api_secret: boolean;
  has_access_token: boolean;
  token_expires_at: string | null;
  last_registered_at: string | null;
  created_at: string;
  updated_at: string;
  // 상품 등록 현황 (옵셔널)
  restricted?: boolean;
  registeredCount?: number | null;
  permittedCount?: number | null;
  /** 쿠팡 Wing ID (user_configuration.vendor_user_id) */
  vendor_user_id?: string | null;
}

export interface InflowStatus {
  vendorId: string | null;
  restricted: boolean;
  registeredCount: number | null;
  permittedCount: number | null;
  message?: string;
  error?: string;
}

export interface InflowStatusResponse {
  success: boolean;
  data: InflowStatus;
}

export interface MarketplaceSettingDetail extends MarketplaceSetting {
  has_refresh_token: boolean;
  user_configuration: string | null;
}

export interface MarketplaceSettingCreateRequest {
  marketplace_site_id: number;
  is_enabled?: boolean;
  api_key?: string;
  api_secret?: string;
  access_token?: string;
  refresh_token?: string;
  token_expires_at?: string;
  user_configuration?: string;
  vendor_user_id?: string;
}

export interface MarketplaceSettingUpdateRequest {
  is_enabled?: boolean;
  api_key?: string;
  api_secret?: string;
  access_token?: string;
  refresh_token?: string;
  token_expires_at?: string;
  user_configuration?: string;
  vendor_user_id?: string;
}

export interface MarketplaceSettingListResponse {
  success: boolean;
  data: MarketplaceSetting[];
}

export interface MarketplaceSettingDetailResponse {
  success: boolean;
  data: MarketplaceSettingDetail;
}

export interface MarketplaceSettingCreateResponse {
  success: boolean;
  data: {
    id: number;
    marketplace_site_id: number;
    marketplace_name: string;
    is_enabled: boolean;
    created_at: string;
  };
}

export interface MarketplaceSettingUpdateResponse {
  success: boolean;
  data: {
    id: number;
    marketplace_site_id: number;
    marketplace_name: string;
    is_enabled: boolean;
    has_api_key: boolean;
    has_api_secret: boolean;
    has_access_token: boolean;
    updated_at: string;
  };
}

export const marketplaceSettingApi = {
  /**
   * 사용자의 마켓플레이스 설정 목록 조회
   */
  getSettings: async (): Promise<MarketplaceSettingListResponse> => {
    const response = await apiClient.get('/api/sellers/marketplace-settings');
    return response.data;
  },

  /**
   * 사용자의 특정 마켓플레이스 설정 조회
   */
  getSetting: async (settingId: number): Promise<MarketplaceSettingDetailResponse> => {
    const response = await apiClient.get(`/api/sellers/marketplace-settings/${settingId}`);
    return response.data;
  },

  /**
   * 마켓플레이스 설정 생성
   */
  createSetting: async (data: MarketplaceSettingCreateRequest): Promise<MarketplaceSettingCreateResponse> => {
    const response = await apiClient.post('/api/sellers/marketplace-settings', data);
    return response.data;
  },

  /**
   * 마켓플레이스 설정 업데이트
   */
  updateSetting: async (settingId: number, data: MarketplaceSettingUpdateRequest): Promise<MarketplaceSettingUpdateResponse> => {
    const response = await apiClient.put(`/api/sellers/marketplace-settings/${settingId}`, data);
    return response.data;
  },

  /**
   * 마켓플레이스 설정 삭제
   */
  deleteSetting: async (settingId: number): Promise<{ success: boolean; message: string }> => {
    const response = await apiClient.delete(`/api/sellers/marketplace-settings/${settingId}`);
    return response.data;
  },

  /**
   * 마켓플레이스 상품 등록 현황 조회 (쿠팡 API)
   */
  getInflowStatus: async (settingId: number): Promise<InflowStatusResponse> => {
    const response = await apiClient.get(`/api/sellers/marketplace-settings/${settingId}/inflow-status`);
    return response.data;
  },
};

