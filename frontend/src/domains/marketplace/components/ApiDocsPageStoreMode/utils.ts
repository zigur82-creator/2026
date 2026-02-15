/**
 * API 테스트 페이지 유틸리티 함수
 */

import type { PlaceAddressFields } from './types';
import { MARKETPLACE_BASE_URLS } from './constants';

export const getBaseUrl = (marketplaceType: string): string => {
  return MARKETPLACE_BASE_URLS[marketplaceType] || '';
};

export const buildPlaceAddressesJson = (placeAddressFields: PlaceAddressFields): any[] => {
  const address: any = {
    addressType: placeAddressFields.addressType,
    returnZipCode: placeAddressFields.returnZipCode,
    returnAddress: placeAddressFields.returnAddress,
    returnAddressDetail: placeAddressFields.returnAddressDetail,
  };
  
  if (placeAddressFields.companyContactNumber) {
    address.companyContactNumber = placeAddressFields.companyContactNumber;
  }
  
  if (placeAddressFields.phoneNumber2) {
    address.phoneNumber2 = placeAddressFields.phoneNumber2;
  }
  
  return [address];
};

export const extractPathParams = (path: string): string[] => {
  const matches = path.match(/\{([^}]+)\}/g);
  return matches ? matches.map(m => m.replace(/[{}]/g, '')) : [];
};

export const formatJson = (obj: any): string => {
  try {
    return JSON.stringify(obj, null, 2);
  } catch {
    return String(obj);
  }
};

export const getStatusColor = (status: number | null): string => {
  if (!status) return '#999';
  if (status >= 200 && status < 300) return '#52c41a';
  if (status >= 400 && status < 500) return '#faad14';
  return '#ff4d4f';
};

