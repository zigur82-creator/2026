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
        {
          id: 'return-center-by-code',
          name: '반품지 단건 조회',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v3/return/shipping-places/center-code',
          description: '반품지 센터코드로 반품지 정보를 조회합니다.',
          requiredParams: [
            { key: 'returnCenterCodes', description: '반품지 센터코드 (쉼표로 구분, 최대 100개)', required: true },
          ],
        },
        {
          id: 'delivery-companies',
          name: '택배사 코드',
          method: 'GET',
          path: '/api/coupang/delivery-companies',
          description: '쿠팡 API에서 사용 가능한 택배사 코드 및 운송장 자리수 정보를 조회합니다.',
          requiredParams: [
            { key: 'code', description: '택배사 코드 (선택, 특정 택배사만 조회)', required: false },
            { key: 'activeOnly', description: '활성화된 택배사만 조회 (기본값: true)', required: false },
          ],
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
          id: 'get-category',
          name: '카테고리 조회',
          method: 'GET',
          path: '/v2/providers/seller_api/apis/api/v1/marketplace/meta/display-categories/{displayCategoryCode}',
          description: '특정 카테고리의 1 Depth 하위 카테고리를 조회합니다. displayCategoryCode를 0으로 설정하면 1 Depth 카테고리 조회',
          requiredParams: [
            { key: 'displayCategoryCode', description: '노출 카테고리코드 (0이면 1 Depth 카테고리 조회)', required: true },
          ],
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
            { key: 'displayCategoryCode', description: '노출 카테고리코드 (필수, leaf category code만 가능)', required: true },
          ],
        },
      ],
    },
    {
      id: 'product',
      name: '상품',
      apis: [
        {
          id: 'create-product',
          name: '상품 생성',
          method: 'POST',
          path: '/v2/providers/openapi/apis/api/v5/vendors/{vendorId}/products',
          description: '새로운 상품을 생성합니다.',
          requiredParams: [
            { key: 'product_data', description: '상품 데이터 (문서에 명시된 모든 필드 포함)', required: true },
          ],
        },
        {
          id: 'request-product-approval',
          name: '상품 승인 요청',
          method: 'POST',
          path: '/v2/providers/openapi/apis/api/v5/vendors/{vendorId}/products/{sellerProductId}/approval-request',
          description: '등록된 상품의 승인을 요청합니다.',
          requiredParams: [
            { key: 'sellerProductId', description: '등록상품ID', required: true },
          ],
        },
        {
          id: 'get-product',
          name: '상품 조회',
          method: 'GET',
          path: '/v2/providers/seller_api/apis/api/v1/marketplace/seller-products/{sellerProductId}',
          description: '등록상품 ID(sellerProductId)로 등록된 상품의 정보를 조회합니다. 상품 가격/재고/판매상태 수정 시 필요한 옵션ID(vendorItemId)를 확인할 수 있습니다.',
          requiredParams: [
            { key: 'sellerProductId', description: '등록상품ID (상품 생성 시, 결과 값으로 획득한 ID)', required: true },
          ],
        },
        {
          id: 'get-product-without-approval',
          name: '상품 조회 (승인불필요)',
          method: 'GET',
          path: '/v2/providers/seller_api/apis/api/v1/marketplace/seller-products/{sellerProductId}/without-approval',
          description: '등록상품 ID로 상품 정보를 조회합니다 (승인 불필요).',
          requiredParams: [
            { key: 'sellerProductId', description: '등록상품ID', required: true },
          ],
        },
        {
          id: 'update-product-approval-required',
          name: '상품 수정 (승인필요)',
          method: 'PUT',
          path: '/v2/providers/openapi/apis/api/v5/vendors/{vendorId}/products/{sellerProductId}',
          description: '등록된 상품 정보를 수정합니다 (승인 필요).',
          requiredParams: [
            { key: 'sellerProductId', description: '등록상품ID', required: true },
            { key: 'product_data', description: '상품 데이터', required: true },
          ],
        },
        {
          id: 'update-product-no-approval',
          name: '상품 수정 (승인불필요)',
          method: 'PUT',
          path: '/v2/providers/seller_api/apis/api/v1/marketplace/seller-products/{sellerProductId}/without-approval',
          description: '등록된 상품 정보를 수정합니다 (승인 불필요).',
          requiredParams: [
            { key: 'sellerProductId', description: '등록상품ID', required: true },
            { key: 'product_data', description: '상품 데이터', required: true },
          ],
        },
        {
          id: 'delete-product',
          name: '상품 삭제',
          method: 'DELETE',
          path: '/v2/providers/openapi/apis/api/v5/vendors/{vendorId}/products/{sellerProductId}',
          description: '등록된 상품을 삭제합니다.',
          requiredParams: [
            { key: 'sellerProductId', description: '등록상품ID', required: true },
          ],
        },
        {
          id: 'get-product-inflow-status',
          name: '상품 등록 현황 조회',
          method: 'GET',
          path: '/v2/providers/seller_api/apis/api/v1/marketplace/seller-products/inflow-status',
          description: '판매자가 등록할 수 있는 상품수와 현재 등록되어 있는 상품수를 조회합니다.',
          requiredParams: [],
        },
        {
          id: 'get-products-paging',
          name: '상품 목록 페이징 조회',
          method: 'GET',
          path: '/v2/providers/seller_api/apis/api/v1/marketplace/seller-products',
          description: '등록된 상품 목록을 페이징하여 조회합니다.',
          requiredParams: [
            { key: 'pageNum', description: '페이지 번호 (기본값: 1)', required: false },
            { key: 'pageSize', description: '페이지당 건수 (기본값: 10)', required: false },
            { key: 'statusName', description: '상품 상태명 (선택)', required: false },
            { key: 'sellerProductName', description: '등록상품명 (선택, 20자 이하)', required: false },
          ],
        },
        {
          id: 'get-products-time-frame',
          name: '상품 목록 구간 조회',
          method: 'GET',
          path: '/v2/providers/seller_api/apis/api/v1/marketplace/seller-products/time-frame',
          description: '등록된 상품 목록을 생성일시 기준으로 조회합니다 (최대 조회 범위는 10분).',
          requiredParams: [
            { key: 'createdAtFrom', description: '생성시작일시 (yyyy-MM-ddTHH:mm:ss 형식)', required: true },
            { key: 'createdAtTo', description: '생성종료일시 (yyyy-MM-ddTHH:mm:ss 형식, 최대 10분 범위)', required: true },
          ],
        },
        {
          id: 'get-product-status-history',
          name: '상품 상태변경이력 조회',
          method: 'GET',
          path: '/v2/providers/seller_api/apis/api/v1/marketplace/seller-products/{sellerProductId}/status-history',
          description: '등록상품의 상태변경 이력을 조회합니다.',
          requiredParams: [
            { key: 'sellerProductId', description: '등록상품ID', required: true },
          ],
        },
        {
          id: 'get-product-summary',
          name: '상품 요약 정보 조회',
          method: 'GET',
          path: '/v2/providers/seller_api/apis/api/v1/marketplace/seller-products/external-vendor-sku-codes/{externalVendorSkuCode}',
          description: '판매자상품코드(externalVendorSku)로 상품 요약 정보를 조회합니다.',
          requiredParams: [
            { key: 'externalVendorSkuCode', description: '판매자상품코드(업체상품코드)', required: true },
          ],
        },
        {
          id: 'get-vendor-item-info',
          name: '상품 아이템별 수량/가격/상태 조회',
          method: 'GET',
          path: '/v2/providers/seller_api/apis/api/v1/marketplace/vendor-items/{vendorItemId}',
          description: '옵션ID로 상품 아이템의 수량, 가격, 상태를 조회합니다.',
          requiredParams: [
            { key: 'vendorItemId', description: '옵션ID', required: true },
          ],
        },
        {
          id: 'update-vendor-item-quantity',
          name: '상품 아이템별 수량 변경',
          method: 'PUT',
          path: '/v2/providers/seller_api/apis/api/v1/marketplace/vendor-items/{vendorItemId}/quantities/{quantity}',
          description: '상품 아이템별 재고수량을 변경합니다.',
          requiredParams: [
            { key: 'vendorItemId', description: '옵션ID', required: true },
            { key: 'quantity', description: '재고수량', required: true },
          ],
        },
        {
          id: 'update-vendor-item-price',
          name: '상품 아이템별 가격 변경',
          method: 'PUT',
          path: '/v2/providers/seller_api/apis/api/v1/marketplace/vendor-items/{vendorItemId}/prices/{salePrice}',
          description: '상품 아이템별 판매가격을 변경합니다.',
          requiredParams: [
            { key: 'vendorItemId', description: '옵션ID', required: true },
            { key: 'salePrice', description: '판매가격', required: true },
          ],
        },
        {
          id: 'resume-vendor-item-sales',
          name: '상품 아이템별 판매 재개',
          method: 'PUT',
          path: '/v2/providers/seller_api/apis/api/v1/marketplace/vendor-items/{vendorItemId}/sales/resume',
          description: '판매 중지된 상품 아이템의 판매를 재개합니다.',
          requiredParams: [
            { key: 'vendorItemId', description: '옵션ID', required: true },
          ],
        },
        {
          id: 'stop-vendor-item-sales',
          name: '상품 아이템별 판매 중지',
          method: 'PUT',
          path: '/v2/providers/seller_api/apis/api/v1/marketplace/vendor-items/{vendorItemId}/sales/stop',
          description: '상품 아이템의 판매를 중지합니다.',
          requiredParams: [
            { key: 'vendorItemId', description: '옵션ID', required: true },
          ],
        },
        {
          id: 'update-vendor-item-original-price',
          name: '상품 아이템별 할인율 기준가격 변경',
          method: 'PUT',
          path: '/v2/providers/seller_api/apis/api/v1/marketplace/vendor-items/{vendorItemId}/original-prices/{originalPrice}',
          description: '상품 아이템별 할인율 기준가격을 변경합니다 (0원부터 최소 10원 단위).',
          requiredParams: [
            { key: 'vendorItemId', description: '옵션ID', required: true },
            { key: 'originalPrice', description: '할인율 기준가 (0원부터 최소 10원 단위)', required: true },
          ],
        },
        {
          id: 'enable-auto-generated-option-item',
          name: '자동생성옵션 활성화 (옵션 상품 단위)',
          method: 'POST',
          path: '/v2/providers/seller_api/apis/api/v1/marketplace/vendor-items/{vendorItemId}/auto-generated/opt-in',
          description: '특정 옵션 상품에 대해 자동생성옵션을 활성화합니다.',
          requiredParams: [
            { key: 'vendorItemId', description: '옵션ID', required: true },
          ],
        },
        {
          id: 'enable-auto-generated-option-all',
          name: '자동생성옵션 활성화 (전체 상품 단위)',
          method: 'POST',
          path: '/v2/providers/seller_api/apis/api/v1/marketplace/seller/auto-generated/opt-in',
          description: '전체 상품에 대해 자동생성옵션을 활성화합니다.',
          requiredParams: [],
        },
        {
          id: 'disable-auto-generated-option-item',
          name: '자동생성옵션 비활성화 (옵션 상품 단위)',
          method: 'POST',
          path: '/v2/providers/seller_api/apis/api/v1/marketplace/vendor-items/{vendorItemId}/auto-generated/opt-out',
          description: '특정 옵션 상품에 대해 자동생성옵션을 비활성화합니다.',
          requiredParams: [
            { key: 'vendorItemId', description: '옵션ID', required: true },
          ],
        },
        {
          id: 'disable-auto-generated-option-all',
          name: '자동생성옵션 비활성화 (전체 상품 단위)',
          method: 'POST',
          path: '/v2/providers/seller_api/apis/api/v1/marketplace/seller/auto-generated/opt-out',
          description: '전체 상품에 대해 자동생성옵션을 비활성화합니다.',
          requiredParams: [],
        },
      ],
    },
    {
      id: 'shipping',
      name: '배송/환불',
      apis: [
        {
          id: 'get-shipment-boxes-paging',
          name: '발주서 목록 조회 (일단위 페이징)',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes',
          description: '발주서 목록을 일단위로 페이징하여 조회합니다 (최대 1일 범위).',
          requiredParams: [
            { key: 'createdAtFrom', description: '생성시작일시 (yyyy-MM-ddTHH:mm:ss 형식)', required: true },
            { key: 'createdAtTo', description: '생성종료일시 (yyyy-MM-ddTHH:mm:ss 형식, 최대 1일 범위)', required: true },
            { key: 'pageNum', description: '페이지 번호 (기본값: 1)', required: false },
            { key: 'pageSize', description: '페이지당 건수 (기본값: 50, 최대값: 200)', required: false },
            { key: 'status', description: '배송상태 (선택)', required: false },
            { key: 'shipmentBoxId', description: '발주서ID (선택)', required: false },
            { key: 'orderId', description: '주문ID (선택)', required: false },
          ],
        },
        {
          id: 'get-shipment-boxes-time-frame',
          name: '발주서 목록 조회 (분단위 전체)',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes/time-frame',
          description: '발주서 목록을 분단위로 전체 조회합니다 (최대 10분 범위).',
          requiredParams: [
            { key: 'createdAtFrom', description: '생성시작일시 (yyyy-MM-ddTHH:mm:ss 형식)', required: true },
            { key: 'createdAtTo', description: '생성종료일시 (yyyy-MM-ddTHH:mm:ss 형식, 최대 10분 범위)', required: true },
            { key: 'status', description: '배송상태 (선택)', required: false },
          ],
        },
        {
          id: 'get-shipment-box-by-shipment-box-id',
          name: '발주서 단건 조회 (shipmentBoxId)',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes/{shipmentBoxId}',
          description: '발주서ID로 발주서 정보를 조회합니다.',
          requiredParams: [
            { key: 'shipmentBoxId', description: '발주서ID', required: true },
          ],
        },
        {
          id: 'get-shipment-box-by-order-id',
          name: '발주서 단건 조회 (orderId)',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes/order-id/{orderId}',
          description: '주문ID로 발주서 정보를 조회합니다.',
          requiredParams: [
            { key: 'orderId', description: '주문ID', required: true },
          ],
        },
        {
          id: 'get-shipment-status-history',
          name: '배송상태 변경 히스토리 조회',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes/{shipmentBoxId}/status-history',
          description: '발주서의 배송상태 변경 이력을 조회합니다.',
          requiredParams: [
            { key: 'shipmentBoxId', description: '발주서ID', required: true },
          ],
        },
        {
          id: 'process-preparing-product',
          name: '상품준비중 처리',
          method: 'PUT',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes/{shipmentBoxId}/preparing-product',
          description: '발주서의 상품을 준비중 상태로 변경합니다.',
          requiredParams: [
            { key: 'shipmentBoxId', description: '발주서ID', required: true },
            { key: 'vendorItemIds', description: '옵션ID 목록 (선택, 전체 처리 시 생략)', required: false },
          ],
        },
        {
          id: 'process-upload-invoice',
          name: '송장업로드 처리',
          method: 'PUT',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes/{shipmentBoxId}/upload-invoice',
          description: '발주서에 송장 정보를 업로드합니다.',
          requiredParams: [
            { key: 'shipmentBoxId', description: '발주서ID', required: true },
            { key: 'invoiceNumber', description: '운송장번호', required: true },
            { key: 'deliveryCompanyCode', description: '택배사 코드', required: true },
            { key: 'vendorItemIds', description: '옵션ID 목록 (선택, 전체 처리 시 생략)', required: false },
          ],
        },
        {
          id: 'process-update-invoice',
          name: '송장업데이트 처리',
          method: 'PUT',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes/{shipmentBoxId}/update-invoice',
          description: '발주서의 송장 정보를 업데이트합니다.',
          requiredParams: [
            { key: 'shipmentBoxId', description: '발주서ID', required: true },
            { key: 'invoiceNumber', description: '운송장번호', required: true },
            { key: 'deliveryCompanyCode', description: '택배사 코드', required: true },
            { key: 'vendorItemIds', description: '옵션ID 목록 (선택, 전체 처리 시 생략)', required: false },
          ],
        },
        {
          id: 'process-stop-outbound',
          name: '출고중지완료 처리',
          method: 'PUT',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes/{shipmentBoxId}/stop-outbound',
          description: '발주서의 출고를 중지완료 처리합니다.',
          requiredParams: [
            { key: 'shipmentBoxId', description: '발주서ID', required: true },
            { key: 'vendorItemIds', description: '옵션ID 목록 (선택, 전체 처리 시 생략)', required: false },
          ],
        },
        {
          id: 'process-already-outbound',
          name: '이미출고 처리',
          method: 'PUT',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes/{shipmentBoxId}/already-outbound',
          description: '발주서를 이미 출고된 상태로 처리합니다.',
          requiredParams: [
            { key: 'shipmentBoxId', description: '발주서ID', required: true },
            { key: 'vendorItemIds', description: '옵션ID 목록 (선택, 전체 처리 시 생략)', required: false },
          ],
        },
        {
          id: 'process-cancel-order-item',
          name: '주문 상품 취소 처리',
          method: 'PUT',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes/{shipmentBoxId}/cancel-order-item',
          description: '발주서의 주문 상품을 취소 처리합니다.',
          requiredParams: [
            { key: 'shipmentBoxId', description: '발주서ID', required: true },
            { key: 'vendorItemIds', description: '옵션ID 목록 (필수)', required: true },
            { key: 'cancelReason', description: '취소사유', required: true },
          ],
        },
        {
          id: 'process-long-term-undelivered-completion',
          name: '장기미배송 배송완료 처리',
          method: 'PUT',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes/{shipmentBoxId}/long-term-undelivered-completion',
          description: '장기간 미배송된 발주서를 배송완료 처리합니다.',
          requiredParams: [
            { key: 'shipmentBoxId', description: '발주서ID', required: true },
            { key: 'vendorItemIds', description: '옵션ID 목록 (선택, 전체 처리 시 생략)', required: false },
          ],
        },
      ],
    },
    {
      id: 'return',
      name: '반품',
      apis: [
        {
          id: 'get-return-requests',
          name: '반품 취소 요청 목록 조회',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/return-requests',
          description: '반품 취소 요청 목록을 조회합니다.',
          requiredParams: [
            { key: 'pageNum', description: '페이지 번호 (기본값: 1)', required: false },
            { key: 'pageSize', description: '페이지당 건수 (기본값: 50)', required: false },
            { key: 'createdAtFrom', description: '생성시작일시 (yyyy-MM-ddTHH:mm:ss 형식, 선택)', required: false },
            { key: 'createdAtTo', description: '생성종료일시 (yyyy-MM-ddTHH:mm:ss 형식, 선택)', required: false },
            { key: 'status', description: '반품상태 (선택)', required: false },
            { key: 'receiptNo', description: '접수번호 (선택)', required: false },
          ],
        },
        {
          id: 'get-return-request',
          name: '반품요청 단건 조회',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/return-requests/{receiptNo}',
          description: '접수번호로 반품요청 정보를 조회합니다.',
          requiredParams: [
            { key: 'receiptNo', description: '접수번호', required: true },
          ],
        },
        {
          id: 'process-return-product-receipt',
          name: '반품상품 입고 확인처리',
          method: 'PUT',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/return-requests/{receiptNo}/receipt-confirmation',
          description: '반품상품의 입고를 확인 처리합니다.',
          requiredParams: [
            { key: 'receiptNo', description: '접수번호', required: true },
            { key: 'vendorItemIds', description: '옵션ID 목록 (선택, 전체 처리 시 생략)', required: false },
          ],
        },
        {
          id: 'process-approve-return-request',
          name: '반품요청 승인 처리',
          method: 'PUT',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/return-requests/{receiptNo}/approval',
          description: '반품요청을 승인 처리합니다.',
          requiredParams: [
            { key: 'receiptNo', description: '접수번호', required: true },
            { key: 'vendorItemIds', description: '옵션ID 목록 (선택, 전체 처리 시 생략)', required: false },
          ],
        },
        {
          id: 'get-return-withdrawal-history-time-frame',
          name: '반품철회 이력 기간별 조회',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/return-withdrawal-history/time-frame',
          description: '반품철회 이력을 기간별로 조회합니다.',
          requiredParams: [
            { key: 'createdAtFrom', description: '생성시작일시 (yyyy-MM-ddTHH:mm:ss 형식)', required: true },
            { key: 'createdAtTo', description: '생성종료일시 (yyyy-MM-ddTHH:mm:ss 형식)', required: true },
          ],
        },
        {
          id: 'get-return-withdrawal-history-by-receipt-no',
          name: '반품철회 이력 접수번호로 조회',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/return-withdrawal-history/{receiptNo}',
          description: '접수번호로 반품철회 이력을 조회합니다.',
          requiredParams: [
            { key: 'receiptNo', description: '접수번호', required: true },
          ],
        },
        {
          id: 'process-register-collection-invoice',
          name: '회수 송장 등록',
          method: 'PUT',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/return-requests/{receiptNo}/collection-invoice',
          description: '반품 회수 송장을 등록합니다.',
          requiredParams: [
            { key: 'receiptNo', description: '접수번호', required: true },
            { key: 'invoiceNumber', description: '운송장번호', required: true },
            { key: 'deliveryCompanyCode', description: '택배사 코드', required: true },
            { key: 'vendorItemIds', description: '옵션ID 목록 (선택, 전체 처리 시 생략)', required: false },
          ],
        },
      ],
    },
    {
      id: 'exchange',
      name: '교환',
      apis: [
        {
          id: 'get-exchange-requests',
          name: '교환요청 목록조회',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/exchange-requests',
          description: '교환요청 목록을 조회합니다.',
          requiredParams: [
            { key: 'pageNum', description: '페이지 번호 (기본값: 1)', required: false },
            { key: 'pageSize', description: '페이지당 건수 (기본값: 50)', required: false },
            { key: 'createdAtFrom', description: '생성시작일시 (yyyy-MM-ddTHH:mm:ss 형식, 선택)', required: false },
            { key: 'createdAtTo', description: '생성종료일시 (yyyy-MM-ddTHH:mm:ss 형식, 선택)', required: false },
            { key: 'status', description: '교환상태 (선택)', required: false },
            { key: 'receiptNo', description: '접수번호 (선택)', required: false },
          ],
        },
        {
          id: 'process-exchange-product-receipt',
          name: '교환요청상품 입고 확인처리',
          method: 'PUT',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/exchange-requests/{receiptNo}/receipt-confirmation',
          description: '교환요청상품의 입고를 확인 처리합니다.',
          requiredParams: [
            { key: 'receiptNo', description: '접수번호', required: true },
            { key: 'vendorItemIds', description: '옵션ID 목록 (선택, 전체 처리 시 생략)', required: false },
          ],
        },
        {
          id: 'process-reject-exchange-request',
          name: '교환요청 거부 처리',
          method: 'PUT',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/exchange-requests/{receiptNo}/rejection',
          description: '교환요청을 거부 처리합니다.',
          requiredParams: [
            { key: 'receiptNo', description: '접수번호', required: true },
            { key: 'rejectReason', description: '거부사유', required: true },
            { key: 'vendorItemIds', description: '옵션ID 목록 (선택, 전체 처리 시 생략)', required: false },
          ],
        },
        {
          id: 'process-upload-exchange-invoice',
          name: '교환상품 송장 업로드 처리',
          method: 'PUT',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/exchange-requests/{receiptNo}/exchange-invoice',
          description: '교환상품의 송장을 업로드 처리합니다.',
          requiredParams: [
            { key: 'receiptNo', description: '접수번호', required: true },
            { key: 'invoiceNumber', description: '운송장번호', required: true },
            { key: 'deliveryCompanyCode', description: '택배사 코드', required: true },
            { key: 'vendorItemIds', description: '옵션ID 목록 (선택, 전체 처리 시 생략)', required: false },
          ],
        },
      ],
    },
    {
      id: 'coupon',
      name: '쿠폰/캐시백',
      apis: [
        {
          id: 'get-common-budget-status',
          name: '공통 예산현황 조회',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/common/budget-status',
          description: '공통 예산현황을 조회합니다.',
          requiredParams: [],
        },
        {
          id: 'get-common-contract',
          name: '공통 계약서 단건 조회',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/common/contracts/{contractId}',
          description: '계약서ID로 공통 계약서 정보를 조회합니다.',
          requiredParams: [
            { key: 'contractId', description: '계약서ID', required: true },
          ],
        },
        {
          id: 'get-common-contracts',
          name: '공통 계약서 목록 조회',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/common/contracts',
          description: '공통 계약서 목록을 조회합니다.',
          requiredParams: [
            { key: 'pageNum', description: '페이지 번호 (기본값: 1)', required: false },
            { key: 'pageSize', description: '페이지당 건수 (기본값: 50)', required: false },
          ],
        },
        {
          id: 'create-instant-discount-coupon',
          name: '즉시할인쿠폰 생성',
          method: 'POST',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/instant-discount-coupons',
          description: '즉시할인쿠폰을 생성합니다.',
          requiredParams: [
            { key: 'coupon_data', description: '쿠폰 데이터 (JSON 형식으로 입력)', required: true },
          ],
        },
        {
          id: 'cancel-instant-discount-coupon',
          name: '즉시할인쿠폰 파기',
          method: 'PUT',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/instant-discount-coupons/{couponId}/cancel',
          description: '즉시할인쿠폰을 파기합니다.',
          requiredParams: [
            { key: 'couponId', description: '쿠폰ID', required: true },
          ],
        },
        {
          id: 'check-instant-discount-coupon-request-status',
          name: '즉시할인쿠폰 요청상태 확인',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/instant-discount-coupons/request-status/{requestId}',
          description: '즉시할인쿠폰 요청상태를 확인합니다.',
          requiredParams: [
            { key: 'requestId', description: '요청ID', required: true },
          ],
        },
        {
          id: 'create-instant-discount-coupon-item',
          name: '즉시할인쿠폰 아이템 생성',
          method: 'POST',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/instant-discount-coupons/{couponId}/items',
          description: '즉시할인쿠폰 아이템을 생성합니다.',
          requiredParams: [
            { key: 'couponId', description: '쿠폰ID', required: true },
            { key: 'item_data', description: '아이템 데이터 (JSON 형식으로 입력)', required: true },
          ],
        },
        {
          id: 'get-instant-discount-coupon-by-coupon-id',
          name: '즉시할인쿠폰 단건 조회 (couponId)',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/instant-discount-coupons/{couponId}',
          description: '쿠폰ID로 즉시할인쿠폰 정보를 조회합니다.',
          requiredParams: [
            { key: 'couponId', description: '쿠폰ID', required: true },
          ],
        },
        {
          id: 'get-instant-discount-coupon-by-coupon-item-id',
          name: '즉시할인쿠폰 단건 조회 (couponItemId)',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/instant-discount-coupons/items/{couponItemId}',
          description: '쿠폰아이템ID로 즉시할인쿠폰 정보를 조회합니다.',
          requiredParams: [
            { key: 'couponItemId', description: '쿠폰아이템ID', required: true },
          ],
        },
        {
          id: 'get-instant-discount-coupon-by-vendor-item-id',
          name: '즉시할인쿠폰 단건 조회 (vendorItemId)',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/instant-discount-coupons/vendor-items/{vendorItemId}',
          description: '옵션ID로 즉시할인쿠폰 정보를 조회합니다.',
          requiredParams: [
            { key: 'vendorItemId', description: '옵션ID', required: true },
          ],
        },
        {
          id: 'get-instant-discount-coupons-by-status',
          name: '즉시할인쿠폰 목록 조회 (status)',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/instant-discount-coupons',
          description: '쿠폰 상태로 즉시할인쿠폰 목록을 조회합니다.',
          requiredParams: [
            { key: 'status', description: '쿠폰 상태', required: true },
            { key: 'pageNum', description: '페이지 번호 (기본값: 1)', required: false },
            { key: 'pageSize', description: '페이지당 건수 (기본값: 50)', required: false },
          ],
        },
        {
          id: 'get-instant-discount-coupons-by-order-id',
          name: '즉시할인쿠폰 목록 조회 (orderId)',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/instant-discount-coupons',
          description: '주문ID로 즉시할인쿠폰 목록을 조회합니다.',
          requiredParams: [
            { key: 'orderId', description: '주문ID', required: true },
            { key: 'pageNum', description: '페이지 번호 (기본값: 1)', required: false },
            { key: 'pageSize', description: '페이지당 건수 (기본값: 50)', required: false },
          ],
        },
        {
          id: 'get-instant-discount-coupon-items-by-status',
          name: '즉시할인쿠폰 아이템 목록 조회 (status)',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/instant-discount-coupons/{couponId}/items',
          description: '쿠폰 아이템 상태로 즉시할인쿠폰 아이템 목록을 조회합니다.',
          requiredParams: [
            { key: 'couponId', description: '쿠폰ID', required: true },
            { key: 'status', description: '쿠폰 아이템 상태', required: true },
            { key: 'pageNum', description: '페이지 번호 (기본값: 1)', required: false },
            { key: 'pageSize', description: '페이지당 건수 (기본값: 50)', required: false },
          ],
        },
        {
          id: 'create-download-coupon',
          name: '다운로드쿠폰 생성',
          method: 'POST',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/download-coupons',
          description: '다운로드쿠폰을 생성합니다.',
          requiredParams: [
            { key: 'coupon_data', description: '쿠폰 데이터 (JSON 형식으로 입력)', required: true },
          ],
        },
        {
          id: 'cancel-download-coupon',
          name: '다운로드쿠폰 파기',
          method: 'PUT',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/download-coupons/{couponId}/cancel',
          description: '다운로드쿠폰을 파기합니다.',
          requiredParams: [
            { key: 'couponId', description: '쿠폰ID', required: true },
          ],
        },
        {
          id: 'create-download-coupon-item',
          name: '다운로드쿠폰 아이템 생성',
          method: 'POST',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/download-coupons/{couponId}/items',
          description: '다운로드쿠폰 아이템을 생성합니다.',
          requiredParams: [
            { key: 'couponId', description: '쿠폰ID', required: true },
            { key: 'item_data', description: '아이템 데이터 (JSON 형식으로 입력)', required: true },
          ],
        },
        {
          id: 'check-download-coupon-request-status',
          name: '다운로드쿠폰 요청상태 확인',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/download-coupons/request-status/{requestId}',
          description: '다운로드쿠폰 요청상태를 확인합니다.',
          requiredParams: [
            { key: 'requestId', description: '요청ID', required: true },
          ],
        },
        {
          id: 'get-download-coupon-by-coupon-id',
          name: '다운로드쿠폰 단건 조회 (couponId)',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/download-coupons/{couponId}',
          description: '쿠폰ID로 다운로드쿠폰 정보를 조회합니다.',
          requiredParams: [
            { key: 'couponId', description: '쿠폰ID', required: true },
          ],
        },
        {
          id: 'apply-book-product-cashback',
          name: '도서 상품 캐시백 적용',
          method: 'POST',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/book-product-cashback',
          description: '도서 상품에 캐시백을 적용합니다.',
          requiredParams: [
            { key: 'cashback_data', description: '캐시백 데이터 (JSON 형식으로 입력)', required: true },
          ],
        },
        {
          id: 'search-book-product-cashback',
          name: '도서 상품 캐시백 검색',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/book-product-cashback',
          description: '도서 상품 캐시백을 검색합니다.',
          requiredParams: [
            { key: 'vendorItemId', description: '옵션ID (선택)', required: false },
            { key: 'pageNum', description: '페이지 번호 (기본값: 1)', required: false },
            { key: 'pageSize', description: '페이지당 건수 (기본값: 50)', required: false },
          ],
        },
        {
          id: 'delete-book-product-cashback',
          name: '도서 상품 캐시백 삭제',
          method: 'DELETE',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/book-product-cashback/{vendorItemId}',
          description: '도서 상품 캐시백을 삭제합니다.',
          requiredParams: [
            { key: 'vendorItemId', description: '옵션ID', required: true },
          ],
        },
      ],
    },
    {
      id: 'cs',
      name: 'CS',
      apis: [
        {
          id: 'get-product-customer-inquiries',
          name: '상품별 고객문의 조회',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/product-customer-inquiries',
          description: '상품별 고객문의 목록을 조회합니다.',
          requiredParams: [
            { key: 'vendorItemId', description: '옵션ID (선택)', required: false },
            { key: 'pageNum', description: '페이지 번호 (기본값: 1)', required: false },
            { key: 'pageSize', description: '페이지당 건수 (기본값: 50)', required: false },
          ],
        },
        {
          id: 'reply-product-customer-inquiry',
          name: '상품별 고객문의 답변',
          method: 'POST',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/product-customer-inquiries/{inquiryId}/reply',
          description: '상품별 고객문의에 답변합니다.',
          requiredParams: [
            { key: 'inquiryId', description: '문의ID', required: true },
            { key: 'reply_data', description: '답변 데이터 (JSON 형식으로 입력)', required: true },
          ],
        },
        {
          id: 'get-coupang-customer-center-inquiries',
          name: '쿠팡 고객센터 문의조회',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/coupang-customer-center-inquiries',
          description: '쿠팡 고객센터 문의 목록을 조회합니다.',
          requiredParams: [
            { key: 'pageNum', description: '페이지 번호 (기본값: 1)', required: false },
            { key: 'pageSize', description: '페이지당 건수 (기본값: 50)', required: false },
            { key: 'status', description: '문의 상태 (선택)', required: false },
          ],
        },
        {
          id: 'get-coupang-customer-center-inquiry',
          name: '쿠팡 고객센터 문의 단건 조회',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/coupang-customer-center-inquiries/{inquiryId}',
          description: '쿠팡 고객센터 문의 정보를 조회합니다.',
          requiredParams: [
            { key: 'inquiryId', description: '문의ID', required: true },
          ],
        },
        {
          id: 'reply-coupang-customer-center-inquiry',
          name: '쿠팡 고객센터 문의 답변',
          method: 'POST',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/coupang-customer-center-inquiries/{inquiryId}/reply',
          description: '쿠팡 고객센터 문의에 답변합니다.',
          requiredParams: [
            { key: 'inquiryId', description: '문의ID', required: true },
            { key: 'reply_data', description: '답변 데이터 (JSON 형식으로 입력)', required: true },
          ],
        },
        {
          id: 'confirm-coupang-customer-center-inquiry',
          name: '쿠팡 고객센터 문의확인',
          method: 'PUT',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/coupang-customer-center-inquiries/{inquiryId}/confirm',
          description: '쿠팡 고객센터 문의를 확인 처리합니다.',
          requiredParams: [
            { key: 'inquiryId', description: '문의ID', required: true },
          ],
        },
      ],
    },
    {
      id: 'settlement',
      name: '정산',
      apis: [
        {
          id: 'get-sales-details',
          name: '매출내역 조회',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/sales-details',
          description: '매출내역을 조회합니다.',
          requiredParams: [
            { key: 'startDate', description: '시작일자 (yyyy-MM-dd 형식)', required: true },
            { key: 'endDate', description: '종료일자 (yyyy-MM-dd 형식)', required: true },
            { key: 'pageNum', description: '페이지 번호 (기본값: 1)', required: false },
            { key: 'pageSize', description: '페이지당 건수 (기본값: 50)', required: false },
          ],
        },
        {
          id: 'get-payment-details',
          name: '지급내역조회',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/payment-details',
          description: '지급내역을 조회합니다.',
          requiredParams: [
            { key: 'startDate', description: '시작일자 (yyyy-MM-dd 형식)', required: true },
            { key: 'endDate', description: '종료일자 (yyyy-MM-dd 형식)', required: true },
            { key: 'pageNum', description: '페이지 번호 (기본값: 1)', required: false },
            { key: 'pageSize', description: '페이지당 건수 (기본값: 50)', required: false },
          ],
        },
      ],
    },
    {
      id: 'rocketgross',
      name: '로켓그로스',
      apis: [
        {
          id: 'get-rocketgross-orders',
          name: '로켓그로스 주문 API 목록 쿼리',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/rocketgross/orders',
          description: '로켓그로스 주문 목록을 조회합니다.',
          requiredParams: [
            { key: 'pageNum', description: '페이지 번호 (기본값: 1)', required: false },
            { key: 'pageSize', description: '페이지당 건수 (기본값: 50)', required: false },
            { key: 'createdAtFrom', description: '생성시작일시 (yyyy-MM-ddTHH:mm:ss 형식, 선택)', required: false },
            { key: 'createdAtTo', description: '생성종료일시 (yyyy-MM-ddTHH:mm:ss 형식, 선택)', required: false },
            { key: 'orderStatus', description: '주문상태 (선택)', required: false },
          ],
        },
        {
          id: 'get-rocketgross-order',
          name: '로켓그로스 주문API',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/rocketgross/orders/{orderId}',
          description: '주문ID로 로켓그로스 주문 정보를 조회합니다.',
          requiredParams: [
            { key: 'orderId', description: '주문ID', required: true },
          ],
        },
        {
          id: 'get-rocket-warehouse-inventory',
          name: '로켓창고 재고 API',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/rocket-warehouse/inventory',
          description: '로켓창고 재고를 조회합니다.',
          requiredParams: [
            { key: 'vendorItemId', description: '옵션ID (선택)', required: false },
            { key: 'pageNum', description: '페이지 번호 (기본값: 1)', required: false },
            { key: 'pageSize', description: '페이지당 건수 (기본값: 50)', required: false },
          ],
        },
        {
          id: 'get-rocketgross-products-paging',
          name: '상품 목록 페이징 조회 (로켓그로스)',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/rocketgross/products',
          description: '로켓그로스 및 로켓그로스 마켓플레이스 동시 운영 상품 목록을 페이징하여 조회합니다.',
          requiredParams: [
            { key: 'pageNum', description: '페이지 번호 (기본값: 1)', required: false },
            { key: 'pageSize', description: '페이지당 건수 (기본값: 50)', required: false },
            { key: 'statusName', description: '상품 상태명 (선택)', required: false },
            { key: 'sellerProductName', description: '등록상품명 (선택, 20자 이하)', required: false },
          ],
        },
        {
          id: 'create-rocketgross-product',
          name: '상품 생성 (로켓그로스)',
          method: 'POST',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/rocketgross/products',
          description: '로켓그로스 및 마켓플레이스 로켓그로스 동시 운영 상품을 생성합니다.',
          requiredParams: [
            { key: 'product_data', description: '상품 데이터 (JSON 형식으로 입력)', required: true },
          ],
        },
        {
          id: 'update-rocketgross-product',
          name: '상품 수정 (로켓그로스)',
          method: 'PUT',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/rocketgross/products/{sellerProductId}',
          description: '로켓그로스 또는 마켓플레이스 로켓그로스 동시 운영 상품을 수정합니다.',
          requiredParams: [
            { key: 'sellerProductId', description: '등록상품ID', required: true },
            { key: 'product_data', description: '상품 데이터 (JSON 형식으로 입력)', required: true },
          ],
        },
        {
          id: 'get-rocketgross-product',
          name: '상품 조회 (로켓그로스)',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/rocketgross/products/{sellerProductId}',
          description: '로켓그로스 또는 마켓플레이스 로켓그로스 동시 운영 상품 정보를 조회합니다.',
          requiredParams: [
            { key: 'sellerProductId', description: '등록상품ID', required: true },
          ],
        },
        {
          id: 'get-rocketgross-category-meta',
          name: '카테고리 메타 정보 조회 (로켓그로스)',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/rocketgross/category-related-metas/display-category-codes/{displayCategoryCode}',
          description: '로켓그로스 카테고리의 메타 정보를 조회합니다.',
          requiredParams: [
            { key: 'displayCategoryCode', description: '노출카테고리코드', required: true },
          ],
        },
        {
          id: 'get-rocketgross-categories',
          name: '카테고리 목록 조회 (로켓그로스)',
          method: 'GET',
          path: '/v2/providers/openapi/apis/api/v1/marketplace/seller/rocketgross/display-categories/{displayCategoryCode}',
          description: '로켓그로스 운영 카테고리 목록을 조회합니다. displayCategoryCode를 0으로 설정하면 1 Depth 카테고리 조회',
          requiredParams: [
            { key: 'displayCategoryCode', description: '노출카테고리코드 (0이면 1 Depth 카테고리 조회)', required: true },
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

