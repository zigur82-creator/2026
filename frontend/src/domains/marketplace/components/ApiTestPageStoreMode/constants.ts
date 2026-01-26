/**
 * API 테스트 페이지 관련 상수 정의
 */

import type { ApiCategory } from './types';

// 출고지 관련 API 정의
export const getOutboundApis = () => ({
  create: {
    id: 'create-outbound',
    name: '출고지 생성 API',
    method: 'POST' as const,
    path: '/v2/providers/openapi/apis/api/v5/vendors/{vendorId}/outboundShippingCenters',
    description: '상품 출고지를 생성합니다. 판매자는 이 API를 사용하여 하나 이상의 출고지를 만들 수 있으며, 생성된 출고지는 상품 등록시 출고지를 지정할 때 사용됩니다.',
    requiredParams: [
      { key: 'vendorId', description: '판매자 ID (쿠팡에서 업체에게 발급한 고유 코드, 예: A00012345) - Path 및 Body 파라미터', required: true },
      { key: 'userId', description: '사용자 아이디(쿠팡 WING 로그인 계정)', required: true },
      { key: 'shippingPlaceName', description: '출고지 이름, 최대 50 자 (동일한 명칭의 출고지 중복 등록 불가)', required: true },
      { key: 'placeAddresses', description: '출고지 주소 (배열, 필수)', required: true },
      { key: 'usable', description: '사용가능여부 (boolean, 선택) - 기본값: true', required: false },
      { key: 'global', description: '국내/해외 여부 (boolean, 선택) - false: 국내, true: 해외, 기본값: false', required: false },
      { key: 'remoteInfos', description: '도서산간 추가배송비 (배열, 선택)', required: false },
    ],
  },
  get: {
    id: 'get-outbound',
    name: '출고지 조회 API',
    method: 'GET' as const,
    path: '/v2/providers/marketplace_openapi/apis/api/v2/vendor/shipping-place/outbound',
    description: '등록된 출고지 목록을 조회합니다. 전체 목록 조회 시 pageNum과 pageSize를 사용하고, 특정 출고지 조회 시 placeNames 또는 placeCodes를 사용합니다.',
    requiredParams: [
      { key: 'pageNum', description: '조회 페이지 (Min = 1, 전체 목록 조회 시 필수)', required: false },
      { key: 'pageSize', description: '페이지당 최대 호출 수 (Default=10, Max=50, 전체 목록 조회 시 필수)', required: false },
      { key: 'placeNames', description: '출고지명 (특정 출고지 조회 시 사용, shippingPlaceName과 동일)', required: false },
      { key: 'placeCodes', description: '출고지 코드 (특정 출고지 조회 시 사용, outboundShippingPlaceCode와 동일)', required: false },
    ],
  },
  update: {
    id: 'update-outbound',
    name: '출고지 수정 API',
    method: 'PUT' as const,
    path: '/v2/providers/openapi/apis/api/v5/vendors/{vendorId}/outboundShippingCenters/{outboundShippingPlaceCode}',
    description: '등록된 출고지 정보를 수정합니다. 출고지 이름, 주소, 사용 가능 여부 등을 변경할 수 있습니다.',
    requiredParams: [
      { key: 'vendorId', description: '판매자 ID (쿠팡에서 업체에게 발급한 고유 코드, 예: A00012345) - Path 및 Body 파라미터', required: true },
      { key: 'outboundShippingPlaceCode', description: '수정하려는 출고지 코드 (Path 파라미터, Number 타입)', required: true },
      { key: 'userId', description: '사용자 ID(쿠팡 WING ID) - Body 파라미터', required: true },
      { key: 'placeAddresses', description: '출고지 주소 (배열, 필수)', required: true },
      { key: 'shippingPlaceName', description: '출고지 이름, 최대 50 자 (선택, "null"인 경우 출고지 이름은 변하지 않음)', required: false },
      { key: 'usable', description: '사용가능여부 (boolean, 선택) - 기본값: true', required: false },
      { key: 'global', description: '국내/해외 여부 (boolean, 선택) - false: 국내, true: 해외, 기본값: false', required: false },
      { key: 'remoteInfos', description: '도서산간 추가배송비 (배열, 선택)', required: false },
    ],
  },
});

// 반품지 관련 API 정의
export const getInboundApis = () => ({
  create: {
    id: 'create-inbound',
    name: '반품지 생성 API',
    method: 'POST' as const,
    path: '/v2/providers/openapi/apis/api/v5/vendors/{vendorId}/returnShippingCenters',
    description: '상품 반품지를 생성합니다. 판매자는 이 API를 사용하여 하나 이상의 반품지를 만들 수 있으며, 생성된 반품지는 상품 등록시 반품지를 지정할 때 사용됩니다.',
    requiredParams: [
      { key: 'vendorId', description: '판매자 ID (쿠팡에서 업체에게 발급한 고유 코드, 예: A00012345) - Path 및 Body 파라미터', required: true },
      { key: 'userId', description: '사용자 아이디(쿠팡 WING 로그인 계정)', required: true },
      { key: 'shippingPlaceName', description: '반품지 이름, 최대 50 자 (동일한 명칭의 반품지 중복 등록 불가)', required: true },
      { key: 'placeAddresses', description: '반품지 주소 (배열, 필수)', required: true },
      { key: 'usable', description: '사용가능여부 (boolean, 선택) - 기본값: true', required: false },
      { key: 'global', description: '국내/해외 여부 (boolean, 선택) - false: 국내, true: 해외, 기본값: false', required: false },
      { key: 'remoteInfos', description: '도서산간 추가배송비 (배열, 선택)', required: false },
    ],
  },
  get: {
    id: 'get-inbound',
    name: '반품지 조회 API',
    method: 'GET' as const,
    path: '/v2/providers/openapi/apis/api/v5/vendors/{vendorId}/returnShippingCenters',
    description: '등록된 반품지 목록을 조회합니다. 전체 목록 조회 시 pageNum과 pageSize를 사용합니다.',
    requiredParams: [
      { key: 'vendorId', description: '판매자 ID (쿠팡에서 업체에게 발급한 고유 코드, 예: A00012345) - Path 파라미터', required: true },
      { key: 'pageNum', description: '페이지 수 (기본값 1)', required: false },
      { key: 'pageSize', description: '페이지당 건수 (기본값 10, 최대값 50)', required: false },
    ],
  },
  update: {
    id: 'update-inbound',
    name: '반품지 수정 API',
    method: 'PUT' as const,
    path: '/v2/providers/openapi/apis/api/v5/vendors/{vendorId}/returnShippingCenters/{returnCenterCode}',
    description: '등록된 반품지 정보를 수정합니다. 반품지 이름, 주소, 사용 가능 여부 등을 변경할 수 있습니다.',
    requiredParams: [
      { key: 'vendorId', description: '판매자 ID (쿠팡에서 업체에게 발급한 고유 코드, 예: A00012345) - Path 및 Body 파라미터', required: true },
      { key: 'returnCenterCode', description: '수정하려는 반품지 코드 (Path 파라미터, Number 타입)', required: true },
      { key: 'userId', description: '사용자 ID(쿠팡 WING ID) - Body 파라미터', required: true },
      { key: 'placeAddresses', description: '반품지 주소 (배열, 필수)', required: true },
      { key: 'shippingPlaceName', description: '반품지 이름, 최대 50 자 (선택, "null"인 경우 반품지 이름은 변하지 않음)', required: false },
      { key: 'usable', description: '사용가능여부 (boolean, 선택) - 기본값: true', required: false },
      { key: 'goodsflowInfoOpenApiDto', description: '굿스플로 택배 연동 정보 (택배사 코드, 각종 요금 정보 포함)', required: false },
    ],
  },
});

// 쿠팡 API 구조
export const getCoupangApiStructure = (): ApiCategory[] => {
  return [
    {
      id: 'logistics',
      name: '물류센터',
      apis: [
        {
          id: 'outbound',
          name: '출고지',
          method: 'GET',
          path: '',
          description: '출고지 관리',
        },
        {
          id: 'inbound',
          name: '반품지',
          method: 'GET',
          path: '',
          description: '반품지 관리',
        },
      ],
    },
    {
      id: 'category',
      name: '카테고리',
      apis: [
        {
          id: 'get-category-list',
          name: '카테고리 목록',
          method: 'GET',
          path: '/v2/providers/seller_api/apis/api/v1/marketplace/meta/display-categories',
          description: '노출 카테고리 목록 전체를 조회합니다.',
          requiredParams: [],
        },
        {
          id: 'get-category-meta',
          name: '메타정보 검색',
          method: 'GET',
          path: '/v2/providers/seller_api/apis/api/v1/marketplace/meta/category-related-metas/display-category-codes/{displayCategoryCode}',
          description: '노출 카테고리코드(displayCategoryCode)를 이용하여 해당 카테고리에 속한 고시정보, 옵션, 구비서류, 인증정보 목록 등을 조회합니다.',
          requiredParams: [
            { key: 'displayCategoryCode', description: '노출 카테고리코드' },
          ],
        },
        {
          id: 'predict-category',
          name: '카테고리 추천',
          method: 'POST',
          path: '/v2/providers/openapi/apis/api/v1/categorization/predict',
          description: '상품정보(상품명, 브랜드, 속성 등)를 입력하면 해당 정보와 가장 일치하는 쿠팡 카테고리(displayCategoryCode)를 찾아서 제안합니다.',
          requiredParams: [
            { key: 'productName', description: '상품명 (필수)' },
          ],
        },
        {
          id: 'validate-category',
          name: '카테고리 유효성 검사',
          method: 'GET',
          path: '/v2/providers/seller_api/apis/api/v1/marketplace/meta/display-categories/{displayCategoryCode}/status',
          description: '해당 노출 카테고리가 현재 사용 가능한지 체크합니다.',
          requiredParams: [
            { key: 'displayCategoryCode', description: '노출 카테고리코드 (필수)' },
          ],
        },
      ],
    },
    {
      id: 'product',
      name: '상품',
      apis: [
        {
          id: 'get-product',
          name: '상품조회',
          method: 'GET',
          path: '/v2/providers/seller_api/apis/api/v1/marketplace/seller-products/{sellerProductId}',
          description: '등록상품 ID(sellerProductId)로 등록된 상품의 정보를 조회합니다. 상품 가격/재고/판매상태 수정 시 필요한 옵션ID(vendorItemId)를 확인할 수 있습니다.',
          requiredParams: [
            { key: 'sellerProductId', description: '등록상품ID (상품 생성 시, 결과 값으로 획득한 ID)', required: true },
          ],
        },
      ],
    },
  ];
};

// 기본 주소 필드 값
export const DEFAULT_PLACE_ADDRESS_FIELDS = {
  addressType: 'JIBUN',
  countryCode: 'KR',
  companyContactNumber: '02-1577-1234',
  phoneNumber2: '010-1234-5678',
  returnZipCode: '10516',
  returnAddress: '경기도 파주시 탄현면 월롱산로',
  returnAddressDetail: '294-58',
};

// 마켓플레이스별 Base URL
export const MARKETPLACE_BASE_URLS: Record<string, string> = {
  'Coupang': 'https://api-gateway.coupang.com',
  'Naver': 'https://api.commerce.naver.com',
  'Gmarket': 'https://api.gmarket.co.kr',
};

