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
  source_product_id?: string | null;
  price: number;
  sale_price?: number | null;
  status: 'pending' | 'registered' | 'failed' | 'updating';
  marketplace_product_id: string | null;
  registered_at: string | null;
  updated_at: string | null;
  created_at: string;
  error_message: string | null;
  api_request_message?: string | null;  // 쿠팡 API 요청 메시지 (pending 상태일 때만)
  api_response_message?: string | null;  // 쿠팡 API 응답 메시지
}

export interface RegisteredProductListResponse {
  success: boolean;
  data: {
    items: RegisteredProduct[];
    total_count: number;
    page: number;
    page_size: number;
    total_pages: number;
    overall_counts?: {
      total: number;
      registered: number;
      pending: number;
      pending_registerable?: number;  // 보류 제외 일괄 등록 가능 건수
      failed: number;
    };
  };
}

/** AS_Products 테이블 원본 (쿠팡 API 호출/가공 없음) */
export interface ProductOrigin {
  id: number;
  source_product_id: string;
  product_name: string;
  category: string | null;
  category_code: string | null;  // 도매꾹 카테고리 코드 (displayCategoryCode 아님)
  price: number | null;
  product_url: string;
  image_urls: string | null;
  stock_quantity: number | null;
  origin: string | null;
  option_info: string | null;
  delivery_info: string | null;
  product_info: string | null;
  crawled_at: string | null;
}

export interface RegisteredProductDetailResponse {
  success: boolean;
  data: RegisteredProduct & { product_origin?: ProductOrigin | null };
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
  registerProduct: async (data: RegisterProductRequest): Promise<{ success: boolean; data: RegisteredProduct & { api_request_message?: string; product_origin?: ProductOrigin | null } }> => {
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

  /**
   * 상품 승인/판매상태 조회 (externalVendorSku로 쿠팡 상품 요약 API)
   */
  getApprovalStatus: async (registeredProductId: number): Promise<{
    success: boolean;
    data: {
      statusName: string | null;
      sellerProductId?: number;
      sellerProductName?: string;
      comment?: string | null;
      histories?: Array<{ status?: string; statusName?: string; comment?: string; createdAt?: string }>;
    };
  }> => {
    const response = await apiClient.get(
      `/api/sellers/registered-products/${registeredProductId}/approval-status`
    );
    return response.data;
  },

  /**
   * 사용자 확인 후 쿠팡 API 호출하여 상품 등록
   * @param registeredProductId - 등록된 상품 ID
   * @param apiRequestMessage - 수정된 API 요청 메시지 (선택사항)
   */
  confirmAndRegisterProduct: async (
    registeredProductId: number,
    apiRequestMessage?: string
  ): Promise<{ success: boolean; data: RegisteredProduct }> => {
    const response = await apiClient.post(
      `/api/sellers/registered-products/${registeredProductId}/confirm-and-register`,
      apiRequestMessage ? { api_request_message: apiRequestMessage } : {}
    );
    return response.data;
  },

  /**
   * 쿠팡 카테고리 메타 정보 조회 (고시정보, 속성, 인증정보 등)
   * @param displayCategoryCode - 노출 카테고리 코드
   * @param marketplaceSettingId - 마켓플레이스 설정 ID (API 키 조회용)
   * @param productName - 상품명 (카테고리 코드가 0이거나 유효하지 않을 때 카테고리 추천 API 호출용)
   */
  getCategoryMeta: async (
    displayCategoryCode: number,
    marketplaceSettingId: number,
    productName?: string
  ): Promise<{
    success: boolean;
    data: {
      code?: string;
      message?: string;
      displayCategoryCode?: number;
      data?: {
        predictedCategoryId?: string;
        predictedCategoryName?: string;
        displayCategoryCode?: number;
        noticeCategories?: Array<{
          noticeCategoryName: string;
          noticeCategoryDetailNames: Array<{
            noticeCategoryDetailName: string;
            required: boolean;
          }>;
        }>;
        attributes?: Array<{
          attributeTypeName: string;
          attributeTypeCode: string;
          required: boolean;
          dataType: string;
          usableUnits?: string[];
          basicUnit?: string;
          attributeValueList?: Array<{
            attributeValueName: string;
            exposed: boolean;
          }>;
        }>;
        certifications?: Array<{
          certificationType: string;
          certificationTypeName: string;
          required: boolean;
        }>;
      };
    };
  }> => {
    const params: { marketplace_setting_id: number; product_name?: string } = {
      marketplace_setting_id: marketplaceSettingId
    };
    if (productName) {
      params.product_name = productName;
    }
    
    const response = await apiClient.get(
      `/api/sellers/registered-products/category-meta/${displayCategoryCode}`,
      { params }
    );
    return response.data;
  },

  /**
   * 출고지(배송지) 목록 조회 - 쿠팡 API
   */
  getOutboundShippingCenters: async (
    marketplaceSettingId: number,
    userId?: string
  ): Promise<{ success: boolean; data?: any }> => {
    const params: { marketplace_setting_id: number; user_id?: string } = {
      marketplace_setting_id: marketplaceSettingId
    };
    if (userId) params.user_id = userId;
    const response = await apiClient.get('/api/sellers/outbound-shipping-centers', { params });
    return response.data;
  },

  /**
   * 출고지(배송지) 생성 - 쿠팡 API
   */
  createOutboundShippingCenter: async (body: {
    marketplace_setting_id: number;
    place_name: string;
    place_addresses: Array<{ zipCode?: string; address: string; addressDetail?: string }>;
    phone_number1: string;
    phone_number2?: string;
    return_center_code?: string;
  }): Promise<{ success: boolean; data?: any }> => {
    const response = await apiClient.post('/api/sellers/outbound-shipping-centers', body);
    return response.data;
  },

  /**
   * 출고지(배송지) 수정 - 쿠팡 API
   */
  updateOutboundShippingCenter: async (
    outboundShippingPlaceCode: string,
    body: {
      marketplace_setting_id: number;
      user_id: string;
      place_name?: string;
      place_addresses?: Array<{ zipCode?: string; address: string; addressDetail?: string }>;
      phone_number1?: string;
      phone_number2?: string;
      return_center_code?: string;
    }
  ): Promise<{ success: boolean; data?: any }> => {
    const response = await apiClient.put(
      `/api/sellers/outbound-shipping-centers/${encodeURIComponent(outboundShippingPlaceCode)}`,
      body
    );
    return response.data;
  },

  /**
   * 반품지 생성 - 쿠팡 API
   */
  createReturnShippingCenter: async (body: {
    marketplace_setting_id: number;
    return_charge_name: string;
    company_contact_number: string;
    return_zip_code: string;
    return_address: string;
    return_address_detail: string;
    return_charge: number;
  }): Promise<{ success: boolean; data?: any }> => {
    const response = await apiClient.post('/api/sellers/return-centers', body);
    return response.data;
  },

  /**
   * 반품지 목록 조회 - 쿠팡 API
   */
  getReturnShippingCenters: async (
    marketplaceSettingId: number,
    params?: { page_num?: number; page_size?: number; user_id?: string }
  ): Promise<{ success: boolean; data?: any }> => {
    const response = await apiClient.get('/api/sellers/return-centers', {
      params: { marketplace_setting_id: marketplaceSettingId, page_num: 1, page_size: 50, ...params },
    });
    return response.data;
  },

  /**
   * 도매꾹 로그인 계정 조회
   */
  getDomeggookCredentials: async (): Promise<{
    success: boolean;
    data: { id: number; username: string; has_password: boolean } | null;
  }> => {
    const response = await apiClient.get('/api/sellers/domeggook-credentials');
    return response.data;
  },

  /**
   * 도매꾹 로그인 계정 저장
   */
  updateDomeggookCredentials: async (body: {
    username: string;
    password: string;
  }): Promise<{ success: boolean; message: string }> => {
    const response = await apiClient.put('/api/sellers/domeggook-credentials', body);
    return response.data;
  },

  /**
   * 도매꾹 구매 실행 (DOM 제어)
   */
  purchaseDomeggook: async (
    registeredProductId: number,
    body?: { option_value?: string; quantity?: number; headless?: boolean }
  ): Promise<{
    success: boolean;
    job_id?: number;
    message?: string;
    cart_url?: string;
    error?: string;
    logs?: string[];
  }> => {
    const response = await apiClient.post(
      `/api/sellers/registered-products/${registeredProductId}/purchase-domeggook`,
      body ?? {}
    );
    return response.data;
  },

  /**
   * 반품지 수정 - 쿠팡 API
   */
  updateReturnShippingCenter: async (
    returnCenterCode: string,
    body: {
      marketplace_setting_id: number;
      user_id: string;
      shipping_place_name?: string;
      usable?: boolean;
      place_addresses?: Array<{
        addressType?: string;
        returnZipCode?: string;
        returnAddress?: string;
        returnAddressDetail?: string;
        companyContactNumber?: string;
        phoneNumber2?: string;
        zipCode?: string;
        address?: string;
        addressDetail?: string;
      }>;
      goodsflow_info?: Record<string, unknown>;
    }
  ): Promise<{ success: boolean; data?: any }> => {
    const response = await apiClient.put(
      `/api/sellers/return-centers/${encodeURIComponent(returnCenterCode)}`,
      body
    );
    return response.data;
  },
};

