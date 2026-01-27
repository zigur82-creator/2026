# 쿠팡 상품 수정 API - 수정 가능한 항목 리스트

## API 엔드포인트
- **Method**: `PUT`
- **Path**: `/v2/providers/seller_api/apis/api/v1/marketplace/seller-products`
- **Path Parameter**: `sellerProductId` (등록상품ID)

## 수정 가능한 항목 분류

### 1. 기본 상품 정보 (항상 수정 가능)

#### 상품명 관련
- `displayProductName` (노출상품명) - **수정 가능**
- `sellerProductName` (등록상품명) - **수정 가능**
- `brand` (브랜드) - **수정 가능**
- `generalProductName` (제품명) - **수정 가능**
- `productGroup` (상품군) - **수정 가능**
- `manufacture` (제조사) - **수정 가능**

#### 카테고리
- `displayCategoryCode` (노출카테고리코드) - **수정 불가** (생성 후 변경 불가)

#### 판매 기간
- `saleStartedAt` (판매시작일시) - **수정 가능**
- `saleEndedAt` (판매종료일시) - **수정 가능**

#### 기타 기본 정보
- `vendorId` (판매자ID) - **수정 불가** (생성 후 변경 불가)
- `sellerProductId` (등록상품ID) - **수정 불가** (생성 후 변경 불가)
- `vendorUserId` (실사용자아이디) - **수정 가능**
- `requested` (자동승인요청여부) - **수정 가능**
- `extraInfoMessage` (주문제작 안내 메시지) - **수정 가능**

### 2. 상품 상태 정보

- `offerCondition` (상품상태: NEW/USED) - **수정 가능** (단, 생성 후 변경 불가능한 경우도 있음)
- `offerDescription` (중고상품 상세설명) - **수정 가능** (offerCondition이 USED인 경우)

### 3. 배송 정보 (항상 수정 가능)

- `deliveryMethod` (배송방법) - **수정 가능**
- `deliveryCompanyCode` (택배사 코드) - **수정 가능**
- `deliveryChargeType` (배송비종류) - **수정 가능**
- `deliveryCharge` (기본배송비) - **수정 가능**
- `freeShipOverAmount` (무료배송을 위한 조건 금액) - **수정 가능**
- `deliveryChargeOnReturn` (초도반품배송비) - **수정 가능**
- `remoteAreaDeliverable` (도서산간 배송여부) - **수정 가능**
- `unionDeliveryType` (묶음 배송여부) - **수정 가능**
- `outboundShippingPlaceCode` (출고지주소코드) - **수정 가능**

### 4. 반품/교환 정보 (항상 수정 가능)

- `returnCenterCode` (반품지센터코드) - **수정 가능**
- `returnChargeName` (반품지담당자명) - **수정 가능**
- `companyContactNumber` (반품지연락처) - **수정 가능**
- `returnZipCode` (반품지우편번호) - **수정 가능**
- `returnAddress` (반품지주소) - **수정 가능**
- `returnAddressDetail` (반품지주소상세) - **수정 가능**
- `returnCharge` (반품배송비) - **수정 가능**

### 5. 옵션(Items) 정보

#### 옵션별 수정 가능 항목

각 옵션(item)별로 다음 항목들이 수정 가능합니다:

##### 가격/재고 정보 (승인 상태에 따라 제한)
- `salePrice` (판매가격) - **조건부 수정 가능**
  - ✅ 상품 승인 요청 전: 수정 가능
  - ❌ 상품 승인 완료 후: 수정 불가 (별도 API 사용 필요)
- `originalPrice` (정상가/할인율기준가) - **수정 가능**
- `maximumBuyCount` (판매가능수량/재고수량) - **조건부 수정 가능**
  - ✅ 상품 승인 요청 전: 수정 가능
  - ❌ 상품 승인 완료 후: 수정 불가 (별도 API 사용 필요)

##### 구매 제한 정보
- `maximumBuyForPerson` (인당 최대 구매 수량) - **수정 가능**
- `maximumBuyForPersonPeriod` (최대 구매 수량 기간) - **수정 가능**

##### 출고 정보
- `outboundShippingTimeDay` (기준출고일) - **수정 가능**
- `unitCount` (단위수량) - **수정 가능**

##### 상품 코드 정보
- `itemName` (업체상품옵션명) - **수정 가능**
- `externalVendorSku` (판매자상품코드/업체상품코드) - **수정 가능**
- `barcode` (바코드) - **수정 가능**
- `emptyBarcode` (바코드 없음) - **수정 가능**
- `modelNo` (모델번호) - **수정 가능**

##### 옵션 ID (수정 불가)
- `sellerProductItemId` - **수정 불가** (시스템 생성)
- `vendorItemId` - **수정 불가** (시스템 생성)

##### 속성(Attributes) 정보
- `attributes[]` (옵션목록/속성) - **조건부 수정 가능**
  - 각 속성별로 `editable` 필드 확인 필요
  - `editable: false`인 속성은 수정 불가
  - `editable: true` 또는 `editable` 필드가 없는 경우 수정 가능

##### 이미지 정보
- `images[]` (이미지목록) - **수정 가능**
  - `imageType` (이미지타입: REPRESENTATION/DETAIL/USED_PRODUCT)
  - `imageOrder` (이미지표시순서)
  - `cdnPath` (쿠팡CDN경로)
  - `vendorPath` (업체이미지경로)

##### 상품고시정보
- `notices[]` (상품고시정보 목록) - **수정 가능**
  - `noticeCategoryName` (고시정보 카테고리명)
  - `noticeCategoryDetailName` (고시정보 명)
  - `content` (내용)
  - `useDetailPage` (상품 상세페이지 참조 여부)

##### 상세설명
- `contents[]` (컨텐츠목록) - **수정 가능**
  - `contentsType` (컨텐츠 타입: IMAGE/TEXT/HTML 등)
  - `contentDetails[]` (상세 컨텐츠)
    - `detailType` (세부타입: IMAGE/TEXT)
    - `content` (내용)

##### 검색어
- `searchTags[]` (검색어) - **수정 가능**
  - 최대 20개
  - 각 검색어당 20자 이내

##### 인증정보
- `certifications[]` (상품인증정보) - **수정 가능**
  - `certificationType` (인증정보Type)
  - `certificationCode` (상품인증정보코드)
  - `certificationFilePath` (인증정보 첨부파일)

##### 기타
- `extraProperties` (업체상품옵션추가정보) - **수정 가능**
- `bundleInfo` / `bundleType` (번들상품 구분) - **수정 가능**
  - SINGLE: 단일구성상품
  - AB: 혼합구성상품

### 6. 구비서류 (항상 수정 가능)

- `requiredDocuments[]` (구비서류 목록) - **수정 가능**
  - `templateName` (구비서류템플릿명)
  - `documentPath` (구비서류 쿠팡CDN경로)
  - `vendorDocumentPath` (구비서류벤더경로)

## 수정 불가능한 항목

### 생성 후 변경 불가
- `displayCategoryCode` (노출카테고리코드)
- `vendorId` (판매자ID)
- `sellerProductId` (등록상품ID)
- `sellerProductItemId` (옵션 ID)
- `vendorItemId` (옵션 ID)

### 승인 완료 후 수정 불가 (별도 API 필요)
- `salePrice` (판매가격) - 승인 완료 후에는 가격 수정 API 사용
- `maximumBuyCount` (판매가능수량) - 승인 완료 후에는 재고 수정 API 사용

### 속성별 수정 불가
- `attributes[]` 중 `editable: false`로 설정된 속성

## 주의사항

### 1. 승인 상태별 수정 가능 범위
- **승인 요청 전**: 대부분의 필드 수정 가능
- **승인 완료 후**: 가격/재고는 별도 API 사용 필요, 나머지 필드는 수정 가능

### 2. Attributes 수정 가능 여부 확인
- API 응답에서 각 속성의 `editable` 필드를 확인
- `editable: false`인 속성은 수정 불가
- 카테고리 메타 정보 조회 API에서 속성별 수정 가능 여부 확인 가능

### 3. 필수 필드 유지
- 수정 시 필수 필드는 반드시 포함해야 함
- 기존 데이터의 필수 필드가 누락되면 오류 발생

### 4. 데이터 타입 및 형식
- 날짜/시간: `YYYY-MM-DDTHH:mm:ss` 형식
- 전화번호: E.164 형식으로 자동 변환 (`+82` 접두사)
- 숫자 필드: 문자열이 아닌 숫자 타입으로 전송

## 참고

- 쿠팡 Open API 상품등록 가이드 v1.3
- 쿠팡 API 문서: `/v2/providers/seller_api/apis/api/v1/marketplace/seller-products`
- 카테고리 메타 정보 조회 API로 속성별 수정 가능 여부 확인 가능
