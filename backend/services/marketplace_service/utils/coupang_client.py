"""
쿠팡 API 클라이언트
문서에 명시된 모든 API를 구현
"""
import httpx
import logging
from typing import Optional, Dict, Any, List
from urllib.parse import urlencode

from .coupang import CoupangAPIUtils

logger = logging.getLogger(__name__)


class CoupangAPIClient:
    """쿠팡 API 클라이언트"""
    
    BASE_URL = "https://api-gateway.coupang.com"
    
    def __init__(
        self,
        access_key: str,
        secret_key: str,
        vendor_id: str,
        vendor_user_id: Optional[str] = None,
        base_url: Optional[str] = None
    ):
        """
        Args:
            access_key: 쿠팡 API Access Key
            secret_key: 쿠팡 API Secret Key
            vendor_id: 업체코드 (예: A00012345)
            vendor_user_id: 쿠팡 Wing ID (선택)
            base_url: API 기본 URL (기본값: https://api-gateway.coupang.com)
        """
        self.access_key = access_key
        self.secret_key = secret_key
        self.vendor_id = vendor_id
        self.vendor_user_id = vendor_user_id
        self.base_url = base_url or self.BASE_URL
        self.timeout = 90.0  # 쿠팡 API는 처리 시간이 오래 걸릴 수 있음
    
    def _build_headers(self, method: str, path: str, query: str = "") -> Dict[str, str]:
        """요청 헤더 생성"""
        headers = CoupangAPIUtils.build_authorization_header(
            method=method,
            path=path,
            query=query,
            access_key=self.access_key,
            secret_key=self.secret_key
        )
        headers["X-Extended-Timeout"] = "90000"  # 90초 타임아웃
        return headers
    
    async def _request(
        self,
        method: str,
        path: str,
        params: Optional[Dict[str, Any]] = None,
        json_data: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """API 요청 실행"""
        # 쿼리 문자열 생성
        query_str = ""
        if params:
            # None 값 제거
            filtered_params = {k: v for k, v in params.items() if v is not None}
            if filtered_params:
                query_str = urlencode(filtered_params)
        
        # 헤더 생성
        headers = self._build_headers(method, path, query_str)
        
        # URL 구성
        url = f"{self.base_url}{path}"
        if query_str and method.upper() in ["GET", "DELETE"]:
            url += f"?{query_str}"
        
        logger.info(f"[쿠팡 API] {method} {url}")
        
        async with httpx.AsyncClient(timeout=self.timeout, follow_redirects=True) as client:
            response = await client.request(
                method=method,
                url=url,
                headers=headers,
                params=params if method.upper() in ["GET", "DELETE"] else None,
                json=json_data if method.upper() in ["POST", "PUT", "PATCH"] else None
            )
            
            response.raise_for_status()
            return response.json()
    
    # ==================== 물류센터 API ====================
    
    async def create_outbound_shipping_center(
        self,
        place_name: str,
        place_addresses: List[Dict[str, Any]],
        phone_number1: str,
        phone_number2: Optional[str] = None,
        return_center_code: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        출고지 생성 API
        
        Args:
            place_name: 출고지명
            place_addresses: 출고지 주소 목록
            phone_number1: 전화번호1
            phone_number2: 전화번호2 (선택)
            return_center_code: 반품지 센터코드 (선택)
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v5/vendors/{self.vendor_id}/outboundShippingCenters"
        
        body = {
            "placeName": place_name,
            "placeAddresses": place_addresses,
            "phoneNumber1": phone_number1
        }
        
        if phone_number2:
            body["phoneNumber2"] = phone_number2
        if return_center_code:
            body["returnCenterCode"] = return_center_code
        
        return await self._request("POST", path, json_data=body)
    
    async def get_outbound_shipping_centers(
        self,
        page_num: Optional[int] = None,
        page_size: Optional[int] = None,
        place_names: Optional[List[str]] = None,
        place_codes: Optional[List[int]] = None
    ) -> Dict[str, Any]:
        """
        출고지 조회 API (marketplace_openapi v2)
        문서: https://developers.coupangcorp.com/hc/ko/articles/360033644754

        1) 전체 목록: pageNum, pageSize만 전달 (기본 pageNum=1, pageSize=50)
        2) 특정 출고지: placeNames 또는 placeCodes만 전달
        (pageNum & pageSize) or placeCodes or placeNames 중 하나 필수.
        """
        path = "/v2/providers/marketplace_openapi/apis/api/v2/vendor/shipping-place/outbound"
        params: Dict[str, Any] = {}
        if place_names:
            params["placeNames"] = place_names[0] if len(place_names) == 1 else place_names
        elif place_codes:
            params["placeCodes"] = place_codes[0] if len(place_codes) == 1 else place_codes
        else:
            params["pageNum"] = page_num if page_num is not None else 1
            params["pageSize"] = min(page_size if page_size is not None else 50, 50)

        return await self._request("GET", path, params=params)
    
    async def create_return_center(
        self,
        return_charge_name: str,
        company_contact_number: str,
        return_zip_code: str,
        return_address: str,
        return_address_detail: str,
        return_charge: int
    ) -> Dict[str, Any]:
        """
        반품지 생성 API
        
        Args:
            return_charge_name: 반품지명
            company_contact_number: 회사 연락처
            return_zip_code: 반품지 우편번호
            return_address: 반품지 주소
            return_address_detail: 반품지 상세주소
            return_charge: 반품배송비
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v5/vendors/{self.vendor_id}/returnCenters"
        
        body = {
            "returnChargeName": return_charge_name,
            "companyContactNumber": company_contact_number,
            "returnZipCode": return_zip_code,
            "returnAddress": return_address,
            "returnAddressDetail": return_address_detail,
            "returnCharge": return_charge
        }
        
        return await self._request("POST", path, json_data=body)
    
    async def get_return_centers(
        self,
        user_id: Optional[str] = None,
        page_num: Optional[int] = None,
        page_size: Optional[int] = None
    ) -> Dict[str, Any]:
        """
        반품지 목록 조회 API
        
        Args:
            user_id: 쿠팡 Wing ID (선택, 기본값: vendor_user_id)
            page_num: 페이지 번호 (기본값: 1)
            page_size: 페이지당 건수 (기본값: 10, 최대값: 50)
        
        Returns:
            API 응답 데이터
        """
        user_id = user_id or self.vendor_user_id
        if not user_id:
            raise ValueError("user_id가 필요합니다")
        
        path = f"/v2/providers/openapi/apis/api/v5/vendors/{self.vendor_id}/returnShippingCenters"
        params = {}
        if page_num:
            params["pageNum"] = page_num
        if page_size:
            params["pageSize"] = page_size
        
        return await self._request("GET", path, params=params)
    
    async def get_return_center_by_code(
        self,
        return_center_codes: List[str]
    ) -> Dict[str, Any]:
        """
        반품지 단건 조회 API (센터코드로 조회)
        
        Args:
            return_center_codes: 반품지 센터코드 목록 (최대 100개)
        
        Returns:
            API 응답 데이터
        """
        if not return_center_codes:
            raise ValueError("return_center_codes가 필요합니다")
        if len(return_center_codes) > 100:
            raise ValueError("return_center_codes는 최대 100개까지 조회 가능합니다")
        
        path = "/v2/providers/openapi/apis/api/v3/return/shipping-places/center-code"
        params = {"returnCenterCodes": ",".join(return_center_codes)}
        
        return await self._request("GET", path, params=params)
    
    async def update_return_center(
        self,
        return_center_code: str,
        user_id: str,
        shipping_place_name: Optional[str] = None,
        usable: Optional[bool] = None,
        place_addresses: Optional[List[Dict[str, Any]]] = None,
        goodsflow_info: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """
        반품지 수정 API
        
        Args:
            return_center_code: 반품지 센터코드
            user_id: 쿠팡 Wing ID
            shipping_place_name: 반품지 이름 (선택, "null"이면 변경 안 함)
            usable: 사용 가능 여부 (선택)
            place_addresses: 반품지 주소 목록 (선택)
            goodsflow_info: 굿스플로 택배 연동 정보 (선택)
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v5/vendors/{self.vendor_id}/returnShippingCenters/{return_center_code}"
        
        body = {
            "vendorId": self.vendor_id,
            "returnCenterCode": return_center_code,
            "userId": user_id
        }
        
        if shipping_place_name is not None:
            body["shippingPlaceName"] = shipping_place_name
        if usable is not None:
            body["usable"] = usable
        if place_addresses:
            body["placeAddresses"] = place_addresses
        if goodsflow_info:
            body["goodsflowInfoDto"] = goodsflow_info
        
        return await self._request("PUT", path, json_data=body)
    
    async def update_outbound_shipping_center(
        self,
        outbound_shipping_place_code: str,
        user_id: str,
        place_name: Optional[str] = None,
        place_addresses: Optional[List[Dict[str, Any]]] = None,
        phone_number1: Optional[str] = None,
        phone_number2: Optional[str] = None,
        return_center_code: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        출고지 수정 API
        
        Args:
            outbound_shipping_place_code: 출고지 주소코드
            user_id: 쿠팡 Wing ID
            place_name: 출고지명 (선택)
            place_addresses: 출고지 주소 목록 (선택)
            phone_number1: 전화번호1 (선택)
            phone_number2: 전화번호2 (선택)
            return_center_code: 반품지 센터코드 (선택)
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v5/vendors/{self.vendor_id}/outboundShippingCenters/{outbound_shipping_place_code}"
        
        try:
            code_num = int(outbound_shipping_place_code)
        except (TypeError, ValueError):
            code_num = None

        body = {
            "vendorId": self.vendor_id,
            "userId": user_id,
        }
        if code_num is not None:
            body["outboundShippingPlaceCode"] = code_num
        if place_name:
            body["shippingPlaceName"] = place_name
        if place_addresses and len(place_addresses) > 0:
            # 쿠팡 API: 단일 주소는 JIBUN만 허용, 2개일 때는 JIBUN+ROADNAME. ROADNAME만 단일로 보내면 400.
            def _default_address_type(idx: int) -> str:
                return "JIBUN" if idx == 0 else "ROADNAME"

            body["placeAddresses"] = [
                {
                    "addressType": addr.get("addressType") or _default_address_type(i),
                    "countryCode": addr.get("countryCode") or "KR",
                    "companyContactNumber": addr.get("companyContactNumber") or (phone_number1 or ""),
                    "phoneNumber2": addr.get("phoneNumber2") or (phone_number2 or ""),
                    "returnZipCode": str(addr.get("returnZipCode") or addr.get("zipCode") or ""),
                    "returnAddress": addr.get("returnAddress") or addr.get("address") or "",
                    "returnAddressDetail": addr.get("returnAddressDetail") or addr.get("addressDetail") or "",
                }
                for i, addr in enumerate(place_addresses)
            ]
        elif return_center_code:
            body["returnCenterCode"] = return_center_code

        return await self._request("PUT", path, json_data=body)
    
    # ==================== 카테고리 API ====================
    
    async def get_categories(
        self,
        user_id: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        카테고리 목록 조회 API (전체 카테고리 트리)
        
        Args:
            user_id: 쿠팡 Wing ID (선택, 기본값: vendor_user_id)
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/seller_api/apis/api/v1/marketplace/meta/display-categories"
        
        return await self._request("GET", path)
    
    async def get_category(
        self,
        display_category_code: int = 0
    ) -> Dict[str, Any]:
        """
        카테고리 조회 API (특정 카테고리의 1 Depth 하위 카테고리 조회)
        
        Args:
            display_category_code: 노출카테고리코드 (0이면 1 Depth 카테고리 조회)
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/seller_api/apis/api/v1/marketplace/meta/display-categories/{display_category_code}"
        
        return await self._request("GET", path)
    
    async def get_category_meta(
        self,
        display_category_code: int
    ) -> Dict[str, Any]:
        """
        카테고리 메타정보 조회 API
        
        Args:
            display_category_code: 노출카테고리코드
        
        Returns:
            API 응답 데이터 (고시정보, 속성, 인증정보 등 포함)
        """
        path = f"/v2/providers/seller_api/apis/api/v1/marketplace/meta/category-related-metas/display-category-codes/{display_category_code}"
        
        return await self._request("GET", path)
    
    async def check_category_validity(
        self,
        display_category_code: int
    ) -> Dict[str, Any]:
        """
        카테고리 유효성 검사 API
        
        Args:
            display_category_code: 노출카테고리코드 (leaf category code만 가능)
        
        Returns:
            API 응답 데이터 (사용 가능 여부)
        """
        path = f"/v2/providers/seller_api/apis/api/v1/marketplace/meta/display-categories/{display_category_code}/status"
        
        return await self._request("GET", path)
    
    async def recommend_category(
        self,
        product_name: str,
        product_description: Optional[str] = None,
        brand: Optional[str] = None,
        attributes: Optional[Dict[str, str]] = None,
        seller_sku_code: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        카테고리 추천 API
        
        Args:
            product_name: 상품명 (필수)
            product_description: 상품 설명 (선택)
            brand: 브랜드 (선택)
            attributes: 속성 딕셔너리 (선택, 예: {"색상": "빨강", "사이즈": "L"})
            seller_sku_code: 판매자 상품코드(업체상품코드) (선택)
        
        Returns:
            API 응답 데이터 (추천 카테고리 정보 포함)
        """
        path = "/v2/providers/openapi/apis/api/v1/categorization/predict"
        
        body = {
            "productName": product_name
        }
        
        if product_description:
            body["productDescription"] = product_description
        if brand:
            body["brand"] = brand
        if attributes:
            body["attributes"] = attributes
        if seller_sku_code:
            body["sellerSkuCode"] = seller_sku_code
        
        return await self._request("POST", path, json_data=body)
    
    # ==================== 상품 생성 API ====================
    
    async def create_product(
        self,
        product_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        상품 생성 API
        쿠팡 공식 문서: POST /v2/providers/seller_api/apis/api/v1/marketplace/seller-products
        
        Args:
            product_data: 상품 데이터 (문서에 명시된 모든 필드 포함, vendorId는 body에 포함)
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/seller_api/apis/api/v1/marketplace/seller-products"
        return await self._request("POST", path, json_data=product_data)
    
    async def request_product_approval(
        self,
        seller_product_id: int
    ) -> Dict[str, Any]:
        """
        상품 승인 요청 API
        
        Args:
            seller_product_id: 등록상품ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v5/vendors/{self.vendor_id}/products/{seller_product_id}/approval-request"
        
        return await self._request("POST", path)
    
    async def get_product(
        self,
        seller_product_id: int
    ) -> Dict[str, Any]:
        """
        상품 조회 API
        
        Args:
            seller_product_id: 등록상품ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/seller_api/apis/api/v1/marketplace/seller-products/{seller_product_id}"
        
        return await self._request("GET", path)
    
    async def get_product_without_approval(
        self,
        seller_product_id: int
    ) -> Dict[str, Any]:
        """
        상품 조회 API (승인불필요)
        
        Args:
            seller_product_id: 등록상품ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/seller_api/apis/api/v1/marketplace/seller-products/{seller_product_id}/without-approval"
        
        return await self._request("GET", path)
    
    async def update_product_approval_required(
        self,
        seller_product_id: int,
        product_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        상품 수정 API (승인필요)
        
        Args:
            seller_product_id: 등록상품ID
            product_data: 상품 데이터
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v5/vendors/{self.vendor_id}/products/{seller_product_id}"
        
        return await self._request("PUT", path, json_data=product_data)
    
    async def update_product_no_approval(
        self,
        seller_product_id: int,
        product_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        상품 수정 API (승인불필요)
        
        Args:
            seller_product_id: 등록상품ID
            product_data: 상품 데이터
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/seller_api/apis/api/v1/marketplace/seller-products/{seller_product_id}/without-approval"
        
        return await self._request("PUT", path, json_data=product_data)
    
    async def delete_product(
        self,
        seller_product_id: int
    ) -> Dict[str, Any]:
        """
        상품 삭제 API (seller_api)
        상품이 승인대기중이 아니고, 옵션(아이템)이 모두 판매중지된 경우에만 삭제 가능.
        
        Args:
            seller_product_id: 등록상품ID (sellerProductId)
        
        Returns:
            API 응답 데이터 (code, message, data)
        """
        path = f"/v2/providers/seller_api/apis/api/v1/marketplace/seller-products/{seller_product_id}"
        return await self._request("DELETE", path)
    
    async def get_product_inflow_status(
        self
    ) -> Dict[str, Any]:
        """
        상품 등록 현황 조회 API
        
        Returns:
            API 응답 데이터 (등록된 상품수, 생성 가능한 최대 상품수 등)
        """
        path = "/v2/providers/seller_api/apis/api/v1/marketplace/seller-products/inflow-status"
        
        return await self._request("GET", path)
    
    async def get_products_paging(
        self,
        page_num: int = 1,
        page_size: int = 10,
        status_name: Optional[str] = None,
        seller_product_name: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        상품 목록 페이징 조회 API
        
        Args:
            page_num: 페이지 번호 (기본값: 1)
            page_size: 페이지당 건수 (기본값: 10)
            status_name: 상품 상태명 (선택)
            seller_product_name: 등록상품명 (선택, 20자 이하)
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/seller_api/apis/api/v1/marketplace/seller-products"
        params = {
            "pageNum": page_num,
            "pageSize": page_size
        }
        
        if status_name:
            params["statusName"] = status_name
        if seller_product_name:
            params["sellerProductName"] = seller_product_name
        
        return await self._request("GET", path, params=params)
    
    async def get_products_time_frame(
        self,
        created_at_from: str,
        created_at_to: str
    ) -> Dict[str, Any]:
        """
        상품 목록 구간 조회 API
        
        Args:
            created_at_from: 생성시작일시 ("yyyy-MM-ddTHH:mm:ss" 형식)
            created_at_to: 생성종료일시 ("yyyy-MM-ddTHH:mm:ss" 형식, 최대 10분 범위)
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/seller_api/apis/api/v1/marketplace/seller-products/time-frame"
        params = {
            "vendorId": self.vendor_id,
            "createdAtFrom": created_at_from,
            "createdAtTo": created_at_to
        }
        
        return await self._request("GET", path, params=params)
    
    async def get_product_status_history(
        self,
        seller_product_id: int
    ) -> Dict[str, Any]:
        """
        상품 상태변경이력 조회 API
        
        Args:
            seller_product_id: 등록상품ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/seller_api/apis/api/v1/marketplace/seller-products/{seller_product_id}/status-history"
        
        return await self._request("GET", path)
    
    async def get_product_summary(
        self,
        external_vendor_sku_code: str
    ) -> Dict[str, Any]:
        """
        상품 요약 정보 조회 API
        
        Args:
            external_vendor_sku_code: 판매자상품코드(업체상품코드)
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/seller_api/apis/api/v1/marketplace/seller-products/external-vendor-sku-codes/{external_vendor_sku_code}"
        
        return await self._request("GET", path)
    
    async def get_vendor_item_info(
        self,
        vendor_item_id: int
    ) -> Dict[str, Any]:
        """
        상품 아이템별 수량/가격/상태 조회 API
        
        Args:
            vendor_item_id: 옵션ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/seller_api/apis/api/v1/marketplace/vendor-items/{vendor_item_id}"
        
        return await self._request("GET", path)
    
    async def update_vendor_item_quantity(
        self,
        vendor_item_id: int,
        quantity: int
    ) -> Dict[str, Any]:
        """
        상품 아이템별 수량 변경 API
        
        Args:
            vendor_item_id: 옵션ID
            quantity: 재고수량
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/seller_api/apis/api/v1/marketplace/vendor-items/{vendor_item_id}/quantities/{quantity}"
        
        return await self._request("PUT", path)
    
    async def update_vendor_item_price(
        self,
        vendor_item_id: int,
        sale_price: int
    ) -> Dict[str, Any]:
        """
        상품 아이템별 가격 변경 API
        
        Args:
            vendor_item_id: 옵션ID
            sale_price: 판매가격
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/seller_api/apis/api/v1/marketplace/vendor-items/{vendor_item_id}/prices/{sale_price}"
        
        return await self._request("PUT", path)
    
    async def resume_vendor_item_sales(
        self,
        vendor_item_id: int
    ) -> Dict[str, Any]:
        """
        상품 아이템별 판매 재개 API
        
        Args:
            vendor_item_id: 옵션ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/seller_api/apis/api/v1/marketplace/vendor-items/{vendor_item_id}/sales/resume"
        
        return await self._request("PUT", path)
    
    async def stop_vendor_item_sales(
        self,
        vendor_item_id: int
    ) -> Dict[str, Any]:
        """
        상품 아이템별 판매 중지 API
        
        Args:
            vendor_item_id: 옵션ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/seller_api/apis/api/v1/marketplace/vendor-items/{vendor_item_id}/sales/stop"
        
        return await self._request("PUT", path)
    
    async def update_vendor_item_original_price(
        self,
        vendor_item_id: int,
        original_price: int
    ) -> Dict[str, Any]:
        """
        상품 아이템별 할인율 기준가격 변경 API
        
        Args:
            vendor_item_id: 옵션ID
            original_price: 할인율 기준가 (0원부터 최소 10원 단위)
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/seller_api/apis/api/v1/marketplace/vendor-items/{vendor_item_id}/original-prices/{original_price}"
        
        return await self._request("PUT", path)
    
    async def enable_auto_generated_option_for_item(
        self,
        vendor_item_id: int
    ) -> Dict[str, Any]:
        """
        자동생성옵션 활성화 (옵션 상품 단위) API
        
        Args:
            vendor_item_id: 옵션ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/seller_api/apis/api/v1/marketplace/vendor-items/{vendor_item_id}/auto-generated/opt-in"
        
        return await self._request("POST", path)
    
    async def enable_auto_generated_option_for_all(
        self
    ) -> Dict[str, Any]:
        """
        자동생성옵션 활성화 (전체 상품 단위) API
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/seller_api/apis/api/v1/marketplace/seller/auto-generated/opt-in"
        
        return await self._request("POST", path)
    
    async def disable_auto_generated_option_for_item(
        self,
        vendor_item_id: int
    ) -> Dict[str, Any]:
        """
        자동생성옵션 비활성화 (옵션 상품 단위) API
        
        Args:
            vendor_item_id: 옵션ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/seller_api/apis/api/v1/marketplace/vendor-items/{vendor_item_id}/auto-generated/opt-out"
        
        return await self._request("POST", path)
    
    async def disable_auto_generated_option_for_all(
        self
    ) -> Dict[str, Any]:
        """
        자동생성옵션 비활성화 (전체 상품 단위) API
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/seller_api/apis/api/v1/marketplace/seller/auto-generated/opt-out"
        
        return await self._request("POST", path)
    
    # ==================== 배송/환불 API ====================
    
    async def get_shipment_boxes_paging(
        self,
        created_at_from: str,
        created_at_to: str,
        status: Optional[str] = None,
        shipment_box_id: Optional[str] = None,
        order_id: Optional[str] = None,
        page_num: int = 1,
        page_size: int = 50
    ) -> Dict[str, Any]:
        """
        발주서 목록 조회 API (일단위 페이징)
        
        Args:
            created_at_from: 생성시작일시 (yyyy-MM-ddTHH:mm:ss 형식)
            created_at_to: 생성종료일시 (yyyy-MM-ddTHH:mm:ss 형식, 최대 1일 범위)
            status: 배송상태 (선택)
            shipment_box_id: 발주서ID (선택)
            order_id: 주문ID (선택)
            page_num: 페이지 번호 (기본값: 1)
            page_size: 페이지당 건수 (기본값: 50, 최대값: 200)
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes"
        params = {
            "createdAtFrom": created_at_from,
            "createdAtTo": created_at_to,
            "pageNum": page_num,
            "pageSize": page_size
        }
        
        if status:
            params["status"] = status
        if shipment_box_id:
            params["shipmentBoxId"] = shipment_box_id
        if order_id:
            params["orderId"] = order_id
        
        return await self._request("GET", path, params=params)
    
    async def get_shipment_boxes_time_frame(
        self,
        created_at_from: str,
        created_at_to: str,
        status: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        발주서 목록 조회 API (분단위 전체)
        
        Args:
            created_at_from: 생성시작일시 (yyyy-MM-ddTHH:mm:ss 형식)
            created_at_to: 생성종료일시 (yyyy-MM-ddTHH:mm:ss 형식, 최대 10분 범위)
            status: 배송상태 (선택)
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes/time-frame"
        params = {
            "createdAtFrom": created_at_from,
            "createdAtTo": created_at_to
        }
        
        if status:
            params["status"] = status
        
        return await self._request("GET", path, params=params)
    
    async def get_shipment_box_by_shipment_box_id(
        self,
        shipment_box_id: str
    ) -> Dict[str, Any]:
        """
        발주서 단건 조회 API (shipmentBoxId)
        
        Args:
            shipment_box_id: 발주서ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes/{shipment_box_id}"
        
        return await self._request("GET", path)
    
    async def get_shipment_box_by_order_id(
        self,
        order_id: str
    ) -> Dict[str, Any]:
        """
        발주서 단건 조회 API (orderId)
        
        Args:
            order_id: 주문ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes/order-id/{order_id}"
        
        return await self._request("GET", path)
    
    async def get_shipment_status_history(
        self,
        shipment_box_id: str
    ) -> Dict[str, Any]:
        """
        배송상태 변경 히스토리 조회 API
        
        Args:
            shipment_box_id: 발주서ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes/{shipment_box_id}/status-history"
        
        return await self._request("GET", path)
    
    async def process_preparing_product(
        self,
        shipment_box_id: str,
        vendor_item_ids: Optional[List[int]] = None
    ) -> Dict[str, Any]:
        """
        상품준비중 처리 API
        
        Args:
            shipment_box_id: 발주서ID
            vendor_item_ids: 옵션ID 목록 (선택, 전체 처리 시 생략)
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes/{shipment_box_id}/preparing-product"
        
        body = {}
        if vendor_item_ids:
            body["vendorItemIds"] = vendor_item_ids
        
        return await self._request("PUT", path, json_data=body if body else None)
    
    async def process_upload_invoice(
        self,
        shipment_box_id: str,
        invoice_number: str,
        delivery_company_code: str,
        vendor_item_ids: Optional[List[int]] = None
    ) -> Dict[str, Any]:
        """
        송장업로드 처리 API
        
        Args:
            shipment_box_id: 발주서ID
            invoice_number: 운송장번호
            delivery_company_code: 택배사 코드
            vendor_item_ids: 옵션ID 목록 (선택, 전체 처리 시 생략)
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes/{shipment_box_id}/upload-invoice"
        
        body = {
            "invoiceNumber": invoice_number,
            "deliveryCompanyCode": delivery_company_code
        }
        
        if vendor_item_ids:
            body["vendorItemIds"] = vendor_item_ids
        
        return await self._request("PUT", path, json_data=body)
    
    async def process_update_invoice(
        self,
        shipment_box_id: str,
        invoice_number: str,
        delivery_company_code: str,
        vendor_item_ids: Optional[List[int]] = None
    ) -> Dict[str, Any]:
        """
        송장업데이트 처리 API
        
        Args:
            shipment_box_id: 발주서ID
            invoice_number: 운송장번호
            delivery_company_code: 택배사 코드
            vendor_item_ids: 옵션ID 목록 (선택, 전체 처리 시 생략)
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes/{shipment_box_id}/update-invoice"
        
        body = {
            "invoiceNumber": invoice_number,
            "deliveryCompanyCode": delivery_company_code
        }
        
        if vendor_item_ids:
            body["vendorItemIds"] = vendor_item_ids
        
        return await self._request("PUT", path, json_data=body)
    
    async def process_stop_outbound(
        self,
        shipment_box_id: str,
        vendor_item_ids: Optional[List[int]] = None
    ) -> Dict[str, Any]:
        """
        출고중지완료 처리 API
        
        Args:
            shipment_box_id: 발주서ID
            vendor_item_ids: 옵션ID 목록 (선택, 전체 처리 시 생략)
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes/{shipment_box_id}/stop-outbound"
        
        body = {}
        if vendor_item_ids:
            body["vendorItemIds"] = vendor_item_ids
        
        return await self._request("PUT", path, json_data=body if body else None)
    
    async def process_already_outbound(
        self,
        shipment_box_id: str,
        vendor_item_ids: Optional[List[int]] = None
    ) -> Dict[str, Any]:
        """
        이미출고 처리 API
        
        Args:
            shipment_box_id: 발주서ID
            vendor_item_ids: 옵션ID 목록 (선택, 전체 처리 시 생략)
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes/{shipment_box_id}/already-outbound"
        
        body = {}
        if vendor_item_ids:
            body["vendorItemIds"] = vendor_item_ids
        
        return await self._request("PUT", path, json_data=body if body else None)
    
    async def process_cancel_order_item(
        self,
        shipment_box_id: str,
        vendor_item_ids: List[int],
        cancel_reason: str
    ) -> Dict[str, Any]:
        """
        주문 상품 취소 처리 API
        
        Args:
            shipment_box_id: 발주서ID
            vendor_item_ids: 옵션ID 목록 (필수)
            cancel_reason: 취소사유
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes/{shipment_box_id}/cancel-order-item"
        
        body = {
            "vendorItemIds": vendor_item_ids,
            "cancelReason": cancel_reason
        }
        
        return await self._request("PUT", path, json_data=body)
    
    async def process_long_term_undelivered_completion(
        self,
        shipment_box_id: str,
        vendor_item_ids: Optional[List[int]] = None
    ) -> Dict[str, Any]:
        """
        장기미배송 배송완료 처리 API
        
        Args:
            shipment_box_id: 발주서ID
            vendor_item_ids: 옵션ID 목록 (선택, 전체 처리 시 생략)
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes/{shipment_box_id}/long-term-undelivered-completion"
        
        body = {}
        if vendor_item_ids:
            body["vendorItemIds"] = vendor_item_ids
        
        return await self._request("PUT", path, json_data=body if body else None)
    
    # ==================== 반품 API ====================
    
    async def get_return_requests(
        self,
        created_at_from: Optional[str] = None,
        created_at_to: Optional[str] = None,
        status: Optional[str] = None,
        receipt_no: Optional[str] = None,
        page_num: int = 1,
        page_size: int = 50
    ) -> Dict[str, Any]:
        """
        반품 취소 요청 목록 조회 API
        
        Args:
            created_at_from: 생성시작일시 (yyyy-MM-ddTHH:mm:ss 형식, 선택)
            created_at_to: 생성종료일시 (yyyy-MM-ddTHH:mm:ss 형식, 선택)
            status: 반품상태 (선택)
            receipt_no: 접수번호 (선택)
            page_num: 페이지 번호 (기본값: 1)
            page_size: 페이지당 건수 (기본값: 50)
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/openapi/apis/api/v1/marketplace/seller/return-requests"
        params = {
            "pageNum": page_num,
            "pageSize": page_size
        }
        
        if created_at_from:
            params["createdAtFrom"] = created_at_from
        if created_at_to:
            params["createdAtTo"] = created_at_to
        if status:
            params["status"] = status
        if receipt_no:
            params["receiptNo"] = receipt_no
        
        return await self._request("GET", path, params=params)
    
    async def get_return_request(
        self,
        receipt_no: str
    ) -> Dict[str, Any]:
        """
        반품요청 단건 조회 API
        
        Args:
            receipt_no: 접수번호
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/return-requests/{receipt_no}"
        
        return await self._request("GET", path)
    
    async def process_return_product_receipt(
        self,
        receipt_no: str,
        vendor_item_ids: Optional[List[int]] = None
    ) -> Dict[str, Any]:
        """
        반품상품 입고 확인처리 API
        
        Args:
            receipt_no: 접수번호
            vendor_item_ids: 옵션ID 목록 (선택, 전체 처리 시 생략)
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/return-requests/{receipt_no}/receipt-confirmation"
        
        body = {}
        if vendor_item_ids:
            body["vendorItemIds"] = vendor_item_ids
        
        return await self._request("PUT", path, json_data=body if body else None)
    
    async def process_approve_return_request(
        self,
        receipt_no: str,
        vendor_item_ids: Optional[List[int]] = None
    ) -> Dict[str, Any]:
        """
        반품요청 승인 처리 API
        
        Args:
            receipt_no: 접수번호
            vendor_item_ids: 옵션ID 목록 (선택, 전체 처리 시 생략)
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/return-requests/{receipt_no}/approval"
        
        body = {}
        if vendor_item_ids:
            body["vendorItemIds"] = vendor_item_ids
        
        return await self._request("PUT", path, json_data=body if body else None)
    
    async def get_return_withdrawal_history_time_frame(
        self,
        created_at_from: str,
        created_at_to: str
    ) -> Dict[str, Any]:
        """
        반품철회 이력 기간별 조회 API
        
        Args:
            created_at_from: 생성시작일시 (yyyy-MM-ddTHH:mm:ss 형식)
            created_at_to: 생성종료일시 (yyyy-MM-ddTHH:mm:ss 형식)
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/openapi/apis/api/v1/marketplace/seller/return-withdrawal-history/time-frame"
        params = {
            "createdAtFrom": created_at_from,
            "createdAtTo": created_at_to
        }
        
        return await self._request("GET", path, params=params)
    
    async def get_return_withdrawal_history_by_receipt_no(
        self,
        receipt_no: str
    ) -> Dict[str, Any]:
        """
        반품철회 이력 접수번호로 조회 API
        
        Args:
            receipt_no: 접수번호
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/return-withdrawal-history/{receipt_no}"
        
        return await self._request("GET", path)
    
    async def process_register_collection_invoice(
        self,
        receipt_no: str,
        invoice_number: str,
        delivery_company_code: str,
        vendor_item_ids: Optional[List[int]] = None
    ) -> Dict[str, Any]:
        """
        회수 송장 등록 API
        
        Args:
            receipt_no: 접수번호
            invoice_number: 운송장번호
            delivery_company_code: 택배사 코드
            vendor_item_ids: 옵션ID 목록 (선택, 전체 처리 시 생략)
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/return-requests/{receipt_no}/collection-invoice"
        
        body = {
            "invoiceNumber": invoice_number,
            "deliveryCompanyCode": delivery_company_code
        }
        
        if vendor_item_ids:
            body["vendorItemIds"] = vendor_item_ids
        
        return await self._request("PUT", path, json_data=body)
    
    # ==================== 교환 API ====================
    
    async def get_exchange_requests(
        self,
        created_at_from: Optional[str] = None,
        created_at_to: Optional[str] = None,
        status: Optional[str] = None,
        receipt_no: Optional[str] = None,
        page_num: int = 1,
        page_size: int = 50
    ) -> Dict[str, Any]:
        """
        교환요청 목록조회 API
        
        Args:
            created_at_from: 생성시작일시 (yyyy-MM-ddTHH:mm:ss 형식, 선택)
            created_at_to: 생성종료일시 (yyyy-MM-ddTHH:mm:ss 형식, 선택)
            status: 교환상태 (선택)
            receipt_no: 접수번호 (선택)
            page_num: 페이지 번호 (기본값: 1)
            page_size: 페이지당 건수 (기본값: 50)
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/openapi/apis/api/v1/marketplace/seller/exchange-requests"
        params = {
            "pageNum": page_num,
            "pageSize": page_size
        }
        
        if created_at_from:
            params["createdAtFrom"] = created_at_from
        if created_at_to:
            params["createdAtTo"] = created_at_to
        if status:
            params["status"] = status
        if receipt_no:
            params["receiptNo"] = receipt_no
        
        return await self._request("GET", path, params=params)
    
    async def process_exchange_product_receipt(
        self,
        receipt_no: str,
        vendor_item_ids: Optional[List[int]] = None
    ) -> Dict[str, Any]:
        """
        교환요청상품 입고 확인처리 API
        
        Args:
            receipt_no: 접수번호
            vendor_item_ids: 옵션ID 목록 (선택, 전체 처리 시 생략)
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/exchange-requests/{receipt_no}/receipt-confirmation"
        
        body = {}
        if vendor_item_ids:
            body["vendorItemIds"] = vendor_item_ids
        
        return await self._request("PUT", path, json_data=body if body else None)
    
    async def process_reject_exchange_request(
        self,
        receipt_no: str,
        reject_reason: str,
        vendor_item_ids: Optional[List[int]] = None
    ) -> Dict[str, Any]:
        """
        교환요청 거부 처리 API
        
        Args:
            receipt_no: 접수번호
            reject_reason: 거부사유
            vendor_item_ids: 옵션ID 목록 (선택, 전체 처리 시 생략)
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/exchange-requests/{receipt_no}/rejection"
        
        body = {
            "rejectReason": reject_reason
        }
        
        if vendor_item_ids:
            body["vendorItemIds"] = vendor_item_ids
        
        return await self._request("PUT", path, json_data=body)
    
    async def process_upload_exchange_invoice(
        self,
        receipt_no: str,
        invoice_number: str,
        delivery_company_code: str,
        vendor_item_ids: Optional[List[int]] = None
    ) -> Dict[str, Any]:
        """
        교환상품 송장 업로드 처리 API
        
        Args:
            receipt_no: 접수번호
            invoice_number: 운송장번호
            delivery_company_code: 택배사 코드
            vendor_item_ids: 옵션ID 목록 (선택, 전체 처리 시 생략)
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/exchange-requests/{receipt_no}/exchange-invoice"
        
        body = {
            "invoiceNumber": invoice_number,
            "deliveryCompanyCode": delivery_company_code
        }
        
        if vendor_item_ids:
            body["vendorItemIds"] = vendor_item_ids
        
        return await self._request("PUT", path, json_data=body)
    
    # ==================== 쿠폰/캐시백 API ====================
    
    async def get_common_budget_status(
        self
    ) -> Dict[str, Any]:
        """
        공통 예산현황 조회 API
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/openapi/apis/api/v1/marketplace/seller/common/budget-status"
        
        return await self._request("GET", path)
    
    async def get_common_contract(
        self,
        contract_id: int
    ) -> Dict[str, Any]:
        """
        공통 계약서 단건 조회 API
        
        Args:
            contract_id: 계약서ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/common/contracts/{contract_id}"
        
        return await self._request("GET", path)
    
    async def get_common_contracts(
        self,
        page_num: int = 1,
        page_size: int = 50
    ) -> Dict[str, Any]:
        """
        공통 계약서 목록 조회 API
        
        Args:
            page_num: 페이지 번호 (기본값: 1)
            page_size: 페이지당 건수 (기본값: 50)
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/openapi/apis/api/v1/marketplace/seller/common/contracts"
        params = {
            "pageNum": page_num,
            "pageSize": page_size
        }
        
        return await self._request("GET", path, params=params)
    
    async def create_instant_discount_coupon(
        self,
        coupon_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        즉시할인쿠폰 생성 API
        
        Args:
            coupon_data: 쿠폰 데이터 (문서에 명시된 모든 필드 포함)
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/openapi/apis/api/v1/marketplace/seller/instant-discount-coupons"
        
        return await self._request("POST", path, json_data=coupon_data)
    
    async def cancel_instant_discount_coupon(
        self,
        coupon_id: int
    ) -> Dict[str, Any]:
        """
        즉시할인쿠폰 파기 API
        
        Args:
            coupon_id: 쿠폰ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/instant-discount-coupons/{coupon_id}/cancel"
        
        return await self._request("PUT", path)
    
    async def check_instant_discount_coupon_request_status(
        self,
        request_id: str
    ) -> Dict[str, Any]:
        """
        즉시할인쿠폰 요청상태 확인 API
        
        Args:
            request_id: 요청ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/instant-discount-coupons/request-status/{request_id}"
        
        return await self._request("GET", path)
    
    async def create_instant_discount_coupon_item(
        self,
        coupon_id: int,
        item_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        즉시할인쿠폰 아이템 생성 API
        
        Args:
            coupon_id: 쿠폰ID
            item_data: 아이템 데이터
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/instant-discount-coupons/{coupon_id}/items"
        
        return await self._request("POST", path, json_data=item_data)
    
    async def get_instant_discount_coupon_by_coupon_id(
        self,
        coupon_id: int
    ) -> Dict[str, Any]:
        """
        즉시할인쿠폰 단건 조회 API (couponId)
        
        Args:
            coupon_id: 쿠폰ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/instant-discount-coupons/{coupon_id}"
        
        return await self._request("GET", path)
    
    async def get_instant_discount_coupon_by_coupon_item_id(
        self,
        coupon_item_id: int
    ) -> Dict[str, Any]:
        """
        즉시할인쿠폰 단건 조회 API (couponItemId)
        
        Args:
            coupon_item_id: 쿠폰아이템ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/instant-discount-coupons/items/{coupon_item_id}"
        
        return await self._request("GET", path)
    
    async def get_instant_discount_coupon_by_vendor_item_id(
        self,
        vendor_item_id: int
    ) -> Dict[str, Any]:
        """
        즉시할인쿠폰 단건 조회 API (vendorItemId)
        
        Args:
            vendor_item_id: 옵션ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/instant-discount-coupons/vendor-items/{vendor_item_id}"
        
        return await self._request("GET", path)
    
    async def get_instant_discount_coupons_by_status(
        self,
        status: str,
        page_num: int = 1,
        page_size: int = 50
    ) -> Dict[str, Any]:
        """
        즉시할인쿠폰 목록 조회 API (status)
        
        Args:
            status: 쿠폰 상태
            page_num: 페이지 번호 (기본값: 1)
            page_size: 페이지당 건수 (기본값: 50)
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/openapi/apis/api/v1/marketplace/seller/instant-discount-coupons"
        params = {
            "status": status,
            "pageNum": page_num,
            "pageSize": page_size
        }
        
        return await self._request("GET", path, params=params)
    
    async def get_instant_discount_coupons_by_order_id(
        self,
        order_id: str,
        page_num: int = 1,
        page_size: int = 50
    ) -> Dict[str, Any]:
        """
        즉시할인쿠폰 목록 조회 API (orderId)
        
        Args:
            order_id: 주문ID
            page_num: 페이지 번호 (기본값: 1)
            page_size: 페이지당 건수 (기본값: 50)
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/openapi/apis/api/v1/marketplace/seller/instant-discount-coupons"
        params = {
            "orderId": order_id,
            "pageNum": page_num,
            "pageSize": page_size
        }
        
        return await self._request("GET", path, params=params)
    
    async def get_instant_discount_coupon_items_by_status(
        self,
        coupon_id: int,
        status: str,
        page_num: int = 1,
        page_size: int = 50
    ) -> Dict[str, Any]:
        """
        즉시할인쿠폰 아이템 목록 조회 API (status)
        
        Args:
            coupon_id: 쿠폰ID
            status: 쿠폰 아이템 상태
            page_num: 페이지 번호 (기본값: 1)
            page_size: 페이지당 건수 (기본값: 50)
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/instant-discount-coupons/{coupon_id}/items"
        params = {
            "status": status,
            "pageNum": page_num,
            "pageSize": page_size
        }
        
        return await self._request("GET", path, params=params)
    
    async def create_download_coupon(
        self,
        coupon_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        다운로드쿠폰 생성 API
        
        Args:
            coupon_data: 쿠폰 데이터 (문서에 명시된 모든 필드 포함)
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/openapi/apis/api/v1/marketplace/seller/download-coupons"
        
        return await self._request("POST", path, json_data=coupon_data)
    
    async def cancel_download_coupon(
        self,
        coupon_id: int
    ) -> Dict[str, Any]:
        """
        다운로드쿠폰 파기 API
        
        Args:
            coupon_id: 쿠폰ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/download-coupons/{coupon_id}/cancel"
        
        return await self._request("PUT", path)
    
    async def create_download_coupon_item(
        self,
        coupon_id: int,
        item_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        다운로드쿠폰 아이템 생성 API
        
        Args:
            coupon_id: 쿠폰ID
            item_data: 아이템 데이터
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/download-coupons/{coupon_id}/items"
        
        return await self._request("POST", path, json_data=item_data)
    
    async def check_download_coupon_request_status(
        self,
        request_id: str
    ) -> Dict[str, Any]:
        """
        다운로드쿠폰 요청상태 확인 API
        
        Args:
            request_id: 요청ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/download-coupons/request-status/{request_id}"
        
        return await self._request("GET", path)
    
    async def get_download_coupon_by_coupon_id(
        self,
        coupon_id: int
    ) -> Dict[str, Any]:
        """
        다운로드쿠폰 단건 조회 API (couponId)
        
        Args:
            coupon_id: 쿠폰ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/download-coupons/{coupon_id}"
        
        return await self._request("GET", path)
    
    async def apply_book_product_cashback(
        self,
        cashback_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        도서 상품 캐시백 적용 API
        
        Args:
            cashback_data: 캐시백 데이터
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/openapi/apis/api/v1/marketplace/seller/book-product-cashback"
        
        return await self._request("POST", path, json_data=cashback_data)
    
    async def search_book_product_cashback(
        self,
        vendor_item_id: Optional[int] = None,
        page_num: int = 1,
        page_size: int = 50
    ) -> Dict[str, Any]:
        """
        도서 상품 캐시백 검색 API
        
        Args:
            vendor_item_id: 옵션ID (선택)
            page_num: 페이지 번호 (기본값: 1)
            page_size: 페이지당 건수 (기본값: 50)
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/openapi/apis/api/v1/marketplace/seller/book-product-cashback"
        params = {
            "pageNum": page_num,
            "pageSize": page_size
        }
        
        if vendor_item_id:
            params["vendorItemId"] = vendor_item_id
        
        return await self._request("GET", path, params=params)
    
    async def delete_book_product_cashback(
        self,
        vendor_item_id: int
    ) -> Dict[str, Any]:
        """
        도서 상품 캐시백 삭제 API
        
        Args:
            vendor_item_id: 옵션ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/book-product-cashback/{vendor_item_id}"
        
        return await self._request("DELETE", path)
    
    # ==================== CS APIs ====================
    
    async def get_product_customer_inquiries(
        self,
        vendor_item_id: Optional[int] = None,
        page_num: int = 1,
        page_size: int = 50
    ) -> Dict[str, Any]:
        """
        상품별 고객문의 조회 API
        
        Args:
            vendor_item_id: 옵션ID (선택)
            page_num: 페이지 번호 (기본값: 1)
            page_size: 페이지당 건수 (기본값: 50)
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/openapi/apis/api/v1/marketplace/seller/product-customer-inquiries"
        params = {
            "pageNum": page_num,
            "pageSize": page_size
        }
        
        if vendor_item_id:
            params["vendorItemId"] = vendor_item_id
        
        return await self._request("GET", path, params=params)
    
    async def reply_product_customer_inquiry(
        self,
        inquiry_id: int,
        reply_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        상품별 고객문의 답변 API
        
        Args:
            inquiry_id: 문의ID
            reply_data: 답변 데이터
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/product-customer-inquiries/{inquiry_id}/reply"
        
        return await self._request("POST", path, json_data=reply_data)
    
    async def get_coupang_customer_center_inquiries(
        self,
        page_num: int = 1,
        page_size: int = 50,
        status: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        쿠팡 고객센터 문의조회 API
        
        Args:
            page_num: 페이지 번호 (기본값: 1)
            page_size: 페이지당 건수 (기본값: 50)
            status: 문의 상태 (선택)
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/openapi/apis/api/v1/marketplace/seller/coupang-customer-center-inquiries"
        params = {
            "pageNum": page_num,
            "pageSize": page_size
        }
        
        if status:
            params["status"] = status
        
        return await self._request("GET", path, params=params)
    
    async def get_coupang_customer_center_inquiry(
        self,
        inquiry_id: int
    ) -> Dict[str, Any]:
        """
        쿠팡 고객센터 문의 단건 조회 API
        
        Args:
            inquiry_id: 문의ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/coupang-customer-center-inquiries/{inquiry_id}"
        
        return await self._request("GET", path)
    
    async def reply_coupang_customer_center_inquiry(
        self,
        inquiry_id: int,
        reply_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        쿠팡 고객센터 문의 답변 API
        
        Args:
            inquiry_id: 문의ID
            reply_data: 답변 데이터
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/coupang-customer-center-inquiries/{inquiry_id}/reply"
        
        return await self._request("POST", path, json_data=reply_data)
    
    async def confirm_coupang_customer_center_inquiry(
        self,
        inquiry_id: int
    ) -> Dict[str, Any]:
        """
        쿠팡 고객센터 문의확인 API
        
        Args:
            inquiry_id: 문의ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/coupang-customer-center-inquiries/{inquiry_id}/confirm"
        
        return await self._request("PUT", path)
    
    # ==================== 정산 APIs ====================
    
    async def get_sales_details(
        self,
        start_date: str,
        end_date: str,
        page_num: int = 1,
        page_size: int = 50
    ) -> Dict[str, Any]:
        """
        매출내역 조회 API
        
        Args:
            start_date: 시작일자 (yyyy-MM-dd 형식)
            end_date: 종료일자 (yyyy-MM-dd 형식)
            page_num: 페이지 번호 (기본값: 1)
            page_size: 페이지당 건수 (기본값: 50)
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/openapi/apis/api/v1/marketplace/seller/sales-details"
        params = {
            "startDate": start_date,
            "endDate": end_date,
            "pageNum": page_num,
            "pageSize": page_size
        }
        
        return await self._request("GET", path, params=params)
    
    async def get_payment_details(
        self,
        start_date: str,
        end_date: str,
        page_num: int = 1,
        page_size: int = 50
    ) -> Dict[str, Any]:
        """
        지급내역조회 API
        
        Args:
            start_date: 시작일자 (yyyy-MM-dd 형식)
            end_date: 종료일자 (yyyy-MM-dd 형식)
            page_num: 페이지 번호 (기본값: 1)
            page_size: 페이지당 건수 (기본값: 50)
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/openapi/apis/api/v1/marketplace/seller/payment-details"
        params = {
            "startDate": start_date,
            "endDate": end_date,
            "pageNum": page_num,
            "pageSize": page_size
        }
        
        return await self._request("GET", path, params=params)
    
    # ==================== 로켓그로스 APIs ====================
    
    async def get_rocketgross_orders(
        self,
        created_at_from: Optional[str] = None,
        created_at_to: Optional[str] = None,
        order_status: Optional[str] = None,
        page_num: int = 1,
        page_size: int = 50
    ) -> Dict[str, Any]:
        """
        로켓그로스 주문 API 목록 쿼리
        
        Args:
            created_at_from: 생성시작일시 (yyyy-MM-ddTHH:mm:ss 형식, 선택)
            created_at_to: 생성종료일시 (yyyy-MM-ddTHH:mm:ss 형식, 선택)
            order_status: 주문상태 (선택)
            page_num: 페이지 번호 (기본값: 1)
            page_size: 페이지당 건수 (기본값: 50)
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/openapi/apis/api/v1/marketplace/seller/rocketgross/orders"
        params = {
            "pageNum": page_num,
            "pageSize": page_size
        }
        
        if created_at_from:
            params["createdAtFrom"] = created_at_from
        if created_at_to:
            params["createdAtTo"] = created_at_to
        if order_status:
            params["orderStatus"] = order_status
        
        return await self._request("GET", path, params=params)
    
    async def get_rocketgross_order(
        self,
        order_id: str
    ) -> Dict[str, Any]:
        """
        로켓그로스 주문API (단건 조회)
        
        Args:
            order_id: 주문ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/rocketgross/orders/{order_id}"
        
        return await self._request("GET", path)
    
    async def get_rocket_warehouse_inventory(
        self,
        vendor_item_id: Optional[int] = None,
        page_num: int = 1,
        page_size: int = 50
    ) -> Dict[str, Any]:
        """
        로켓창고 재고 API
        
        Args:
            vendor_item_id: 옵션ID (선택)
            page_num: 페이지 번호 (기본값: 1)
            page_size: 페이지당 건수 (기본값: 50)
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/openapi/apis/api/v1/marketplace/seller/rocket-warehouse/inventory"
        params = {
            "pageNum": page_num,
            "pageSize": page_size
        }
        
        if vendor_item_id:
            params["vendorItemId"] = vendor_item_id
        
        return await self._request("GET", path, params=params)
    
    async def get_rocketgross_products_paging(
        self,
        page_num: int = 1,
        page_size: int = 50,
        status_name: Optional[str] = None,
        seller_product_name: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        상품 목록 페이징 조회 API (로켓그로스 및 로켓그로스 마켓플레이스 동시 운영 상품)
        
        Args:
            page_num: 페이지 번호 (기본값: 1)
            page_size: 페이지당 건수 (기본값: 50)
            status_name: 상품 상태명 (선택)
            seller_product_name: 등록상품명 (선택, 20자 이하)
        
        Returns:
            API 응답 데이터
        """
        path = "/v2/providers/openapi/apis/api/v1/marketplace/seller/rocketgross/products"
        params = {
            "pageNum": page_num,
            "pageSize": page_size
        }
        
        if status_name:
            params["statusName"] = status_name
        if seller_product_name:
            params["sellerProductName"] = seller_product_name
        
        return await self._request("GET", path, params=params)
    
    async def create_rocketgross_product(
        self,
        product_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        상품 생성 API (로켓그로스 및 마켓플레이스 로켓그로스 동시 운영 상품)
        
        Args:
            product_data: 상품 데이터 (문서에 명시된 모든 필드 포함)
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/rocketgross/products"
        
        return await self._request("POST", path, json_data=product_data)
    
    async def update_rocketgross_product(
        self,
        seller_product_id: int,
        product_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        상품 수정 API (로켓그로스 또는 마켓플레이스 로켓그로스 동시 운영 상품)
        
        Args:
            seller_product_id: 등록상품ID
            product_data: 상품 데이터
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/rocketgross/products/{seller_product_id}"
        
        return await self._request("PUT", path, json_data=product_data)
    
    async def get_rocketgross_product(
        self,
        seller_product_id: int
    ) -> Dict[str, Any]:
        """
        상품 조회 API (로켓그로스 또는 마켓플레이스 로켓그로스 동시 운영 상품)
        
        Args:
            seller_product_id: 등록상품ID
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/rocketgross/products/{seller_product_id}"
        
        return await self._request("GET", path)
    
    async def get_rocketgross_category_meta(
        self,
        display_category_code: int
    ) -> Dict[str, Any]:
        """
        카테고리 메타 정보 조회 API (로켓그로스)
        
        Args:
            display_category_code: 노출카테고리코드
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/rocketgross/category-related-metas/display-category-codes/{display_category_code}"
        
        return await self._request("GET", path)
    
    async def get_rocketgross_categories(
        self,
        display_category_code: int = 0
    ) -> Dict[str, Any]:
        """
        카테고리 목록 조회 API (로켓그로스 운영 카테고리)
        
        Args:
            display_category_code: 노출카테고리코드 (0이면 1 Depth 카테고리 조회)
        
        Returns:
            API 응답 데이터
        """
        path = f"/v2/providers/openapi/apis/api/v1/marketplace/seller/rocketgross/display-categories/{display_category_code}"
        
        return await self._request("GET", path)
