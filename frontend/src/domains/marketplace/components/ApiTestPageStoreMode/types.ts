/**
 * API 테스트 페이지 관련 타입 정의
 */

export interface ApiEndpoint {
  id: string;
  name: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  path: string;
  baseUrl?: string;
  description?: string;
  defaultHeaders?: Record<string, string>;
  defaultBody?: any;
  requiredParams?: Array<{ key: string; description?: string; required?: boolean }>;
}

export interface ApiCategory {
  id: string;
  name: string;
  apis: ApiEndpoint[];
}

export interface StoreDetail {
  company_code?: string;
  api_key?: string;
  api_secret?: string;
}

export interface UserInfo {
  name?: string;
  email?: string;
  username?: string;
}

export interface PlaceAddressFields {
  addressType: string;
  countryCode: string;
  companyContactNumber: string;
  phoneNumber2: string;
  returnZipCode: string;
  returnAddress: string;
  returnAddressDetail: string;
}

export interface PaginationState {
  current: number;
  pageSize: number;
  total: number;
}

export interface QueryParam {
  key: string;
  value: string;
  enabled: boolean;
}

export interface RequestHeader {
  key: string;
  value: string;
  enabled: boolean;
}

