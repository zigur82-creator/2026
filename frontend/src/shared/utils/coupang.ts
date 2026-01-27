/**
 * 쿠팡 API 공통 유틸리티
 */

/**
 * 전화번호를 E.164 형식으로 변환 (쿠팡 API용)
 * @param phoneNumber 전화번호 (예: "02-1577-1234", "010-1234-5678")
 * @returns E.164 형식 전화번호 (예: "+8215771234", "+821012345678")
 */
export const convertToE164 = (phoneNumber: string): string => {
  if (!phoneNumber) return phoneNumber;
  
  // 이미 E.164 형식인 경우 (+로 시작하고 숫자만 있는지 확인)
  if (phoneNumber.startsWith('+')) {
    // +로 시작하면 이미 E.164 형식이므로 그대로 반환
    return phoneNumber;
  }
  
  // 하이픈과 공백 제거
  const cleaned = phoneNumber.replace(/[\s-]/g, '');
  
  // 이미 82로 시작하는 경우 (변환된 값이 다시 들어온 경우)
  if (cleaned.startsWith('82') && cleaned.length >= 11) {
    return '+' + cleaned;
  }
  
  // 한국 전화번호인 경우 (+82 추가)
  if (cleaned.startsWith('02')) {
    // 서울 지역번호: 02 -> +822
    return '+82' + cleaned.substring(1);
  } else if (cleaned.startsWith('010') || cleaned.startsWith('011') || cleaned.startsWith('016') || 
             cleaned.startsWith('017') || cleaned.startsWith('018') || cleaned.startsWith('019')) {
    // 휴대폰: 010 -> +8210
    return '+82' + cleaned.substring(1);
  } else if (cleaned.startsWith('0')) {
    // 기타 지역번호: 0xx -> +82xx
    return '+82' + cleaned.substring(1);
  } else if (cleaned.length >= 9 && cleaned.length <= 13) {
    // 0이 없는 경우 이미 국가코드가 없는 것으로 간주하고 +82 추가
    return '+82' + cleaned;
  }
  
  // 변환 실패 시 원본 반환
  return phoneNumber;
};

/**
 * 쿠팡 API 요청용 Body 파라미터 변환
 * - 전화번호 필드를 E.164 형식으로 자동 변환
 * - null 값 제거 (쿠팡 API는 null을 허용하지 않음)
 * 
 * @param body 원본 Body 객체
 * @returns 변환된 Body 객체
 */
export const transformCoupangRequestBody = (body: any): any => {
  if (!body || typeof body !== 'object') {
    return body;
  }
  
  // null 값 제거 헬퍼 함수
  const removeNullValues = (obj: any): any => {
    if (obj === null || obj === undefined) {
      return undefined;
    }
    if (Array.isArray(obj)) {
      const filtered = obj.map(item => removeNullValues(item)).filter(item => item !== undefined);
      return filtered.length > 0 ? filtered : undefined;
    }
    if (typeof obj === 'object') {
      const cleaned: any = {};
      let hasValue = false;
      Object.keys(obj).forEach(key => {
        const value = removeNullValues(obj[key]);
        if (value !== undefined && value !== null) {
          cleaned[key] = value;
          hasValue = true;
        }
      });
      return hasValue ? cleaned : undefined;
    }
    return obj;
  };

  const transformed = Array.isArray(body) ? [...body] : { ...body };
  
  if (Array.isArray(transformed)) {
    const cleaned = transformed.map((item: any) => {
      if (typeof item === 'object' && item !== null) {
        return transformCoupangRequestBody(item);
      }
      return item;
    }).filter(item => item !== null && item !== undefined);
    return cleaned.length > 0 ? cleaned : undefined;
  }
  
  // 전화번호 필드를 E.164 형식으로 변환
  if (transformed.companyContactNumber && typeof transformed.companyContactNumber === 'string' && transformed.companyContactNumber.trim() !== '') {
    transformed.companyContactNumber = convertToE164(transformed.companyContactNumber);
  }
  // phoneNumber1은 반품지 API 스펙에 없으므로 변환하지 않음 (출고지 API용)
  if (transformed.phoneNumber1 && typeof transformed.phoneNumber1 === 'string' && transformed.phoneNumber1.trim() !== '') {
    transformed.phoneNumber1 = convertToE164(transformed.phoneNumber1);
  }
  if (transformed.phoneNumber2 && typeof transformed.phoneNumber2 === 'string' && transformed.phoneNumber2.trim() !== '') {
    transformed.phoneNumber2 = convertToE164(transformed.phoneNumber2);
  }
  
  // 중첩된 객체 처리 (placeAddresses 등)
  for (const key in transformed) {
    if (transformed[key] && typeof transformed[key] === 'object') {
      if (Array.isArray(transformed[key])) {
        transformed[key] = transformed[key].map((item: any) => {
          if (typeof item === 'object' && item !== null) {
            return transformCoupangRequestBody(item);
          }
          return item;
        }).filter((item: any) => item !== null && item !== undefined);
      } else {
        transformed[key] = transformCoupangRequestBody(transformed[key]);
      }
    }
  }
  
  // null 값 제거
  const cleaned = removeNullValues(transformed);
  return cleaned !== undefined ? cleaned : {};
};

/**
 * 쿠팡 API 요청 헤더 생성
 * @param accessKey 쿠팡 API Access Key
 * @param secretKey 쿠팡 API Secret Key
 * @returns 요청 헤더 객체
 */
export const createCoupangRequestHeaders = (
  accessKey: string,
  secretKey: string
): Record<string, string> => {
  return {
    'X-Coupang-Access-Key': accessKey,
    'X-Coupang-Secret-Key': secretKey,
    'Content-Type': 'application/json',
  };
};


