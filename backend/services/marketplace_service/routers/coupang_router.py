"""
쿠팡 API 라우터
문서에 명시된 모든 API 엔드포인트 구현
"""
from fastapi import APIRouter, HTTPException, Header, Query
from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
import logging
import os
import httpx

from ..utils.coupang_client import CoupangAPIClient

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/coupang", tags=["쿠팡 API"])


# ==================== 요청/응답 모델 ====================

class OutboundShippingCenterCreateRequest(BaseModel):
    """출고지 생성 요청"""
    place_name: str = Field(..., description="출고지명")
    place_addresses: List[Dict[str, Any]] = Field(..., description="출고지 주소 목록")
    phone_number1: str = Field(..., description="전화번호1")
    phone_number2: Optional[str] = Field(None, description="전화번호2")
    return_center_code: Optional[str] = Field(None, description="반품지 센터코드")


class ReturnCenterCreateRequest(BaseModel):
    """반품지 생성 요청"""
    return_charge_name: str = Field(..., description="반품지명")
    company_contact_number: str = Field(..., description="회사 연락처")
    return_zip_code: str = Field(..., description="반품지 우편번호")
    return_address: str = Field(..., description="반품지 주소")
    return_address_detail: str = Field(..., description="반품지 상세주소")
    return_charge: int = Field(..., description="반품배송비")


class ReturnCenterUpdateRequest(BaseModel):
    """반품지 수정 요청"""
    user_id: str = Field(..., description="쿠팡 Wing ID")
    shipping_place_name: Optional[str] = Field(None, description="반품지 이름")
    usable: Optional[bool] = Field(None, description="사용 가능 여부")
    place_addresses: Optional[List[Dict[str, Any]]] = Field(None, description="반품지 주소 목록")
    goodsflow_info: Optional[Dict[str, Any]] = Field(None, description="굿스플로 택배 연동 정보")


class OutboundShippingCenterUpdateRequest(BaseModel):
    """출고지 수정 요청"""
    user_id: str = Field(..., description="쿠팡 Wing ID")
    place_name: Optional[str] = Field(None, description="출고지명")
    place_addresses: Optional[List[Dict[str, Any]]] = Field(None, description="출고지 주소 목록")
    phone_number1: Optional[str] = Field(None, description="전화번호1")
    phone_number2: Optional[str] = Field(None, description="전화번호2")
    return_center_code: Optional[str] = Field(None, description="반품지 센터코드")


class CategoryRecommendRequest(BaseModel):
    """카테고리 추천 요청"""
    product_name: str = Field(..., description="상품명")
    product_description: Optional[str] = Field(None, description="상품 설명")
    brand: Optional[str] = Field(None, description="브랜드")
    attributes: Optional[Dict[str, str]] = Field(None, description="상품 속성 정보 (예: 사이즈, 색상, 소재 등)")
    seller_sku_code: Optional[str] = Field(None, description="판매자 상품코드(업체상품코드)")


class ProductCreateRequest(BaseModel):
    """상품 생성 요청"""
    product_data: Dict[str, Any] = Field(..., description="상품 데이터")


class ShipmentBoxProcessRequest(BaseModel):
    """발주서 처리 요청"""
    vendor_item_ids: Optional[List[int]] = Field(None, description="옵션ID 목록 (선택)")


class UploadInvoiceRequest(BaseModel):
    """송장업로드 요청"""
    invoice_number: str = Field(..., description="운송장번호")
    delivery_company_code: str = Field(..., description="택배사 코드")
    vendor_item_ids: Optional[List[int]] = Field(None, description="옵션ID 목록 (선택)")


class CancelOrderItemRequest(BaseModel):
    """주문 상품 취소 요청"""
    vendor_item_ids: List[int] = Field(..., description="옵션ID 목록 (필수)")
    cancel_reason: str = Field(..., description="취소사유")


class ReturnRequestProcessRequest(BaseModel):
    """반품 요청 처리 요청"""
    vendor_item_ids: Optional[List[int]] = Field(None, description="옵션ID 목록 (선택)")


class RegisterCollectionInvoiceRequest(BaseModel):
    """회수 송장 등록 요청"""
    invoice_number: str = Field(..., description="운송장번호")
    delivery_company_code: str = Field(..., description="택배사 코드")
    vendor_item_ids: Optional[List[int]] = Field(None, description="옵션ID 목록 (선택)")


class RejectExchangeRequest(BaseModel):
    """교환 요청 거부 요청"""
    reject_reason: str = Field(..., description="거부사유")
    vendor_item_ids: Optional[List[int]] = Field(None, description="옵션ID 목록 (선택)")


class CouponCreateRequest(BaseModel):
    """쿠폰 생성 요청"""
    coupon_data: Dict[str, Any] = Field(..., description="쿠폰 데이터")


class CouponItemCreateRequest(BaseModel):
    """쿠폰 아이템 생성 요청"""
    item_data: Dict[str, Any] = Field(..., description="아이템 데이터")


class BookProductCashbackRequest(BaseModel):
    """도서 상품 캐시백 요청"""
    cashback_data: Dict[str, Any] = Field(..., description="캐시백 데이터")


class InquiryReplyRequest(BaseModel):
    """문의 답변 요청"""
    reply_data: Dict[str, Any] = Field(..., description="답변 데이터")


# ==================== 헬퍼 함수 ====================

def get_coupang_client(
    access_key: Optional[str] = None,
    secret_key: Optional[str] = None,
    vendor_id: Optional[str] = None,
    vendor_user_id: Optional[str] = None
) -> CoupangAPIClient:
    """쿠팡 API 클라이언트 생성"""
    access_key = access_key or os.getenv("COUPANG_ACCESS_KEY")
    secret_key = secret_key or os.getenv("COUPANG_SECRET_KEY")
    vendor_id = vendor_id or os.getenv("COUPANG_VENDOR_ID")
    vendor_user_id = vendor_user_id or os.getenv("COUPANG_VENDOR_USER_ID")
    
    if not all([access_key, secret_key, vendor_id]):
        raise HTTPException(
            status_code=400,
            detail="쿠팡 API 인증 정보가 필요합니다 (access_key, secret_key, vendor_id)"
        )
    
    return CoupangAPIClient(
        access_key=access_key,
        secret_key=secret_key,
        vendor_id=vendor_id,
        vendor_user_id=vendor_user_id
    )


# ==================== 물류센터 API ====================

@router.post("/outbound-shipping-centers")
async def create_outbound_shipping_center(
    request: OutboundShippingCenterCreateRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    출고지 생성 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.create_outbound_shipping_center(
            place_name=request.place_name,
            place_addresses=request.place_addresses,
            phone_number1=request.phone_number1,
            phone_number2=request.phone_number2,
            return_center_code=request.return_center_code
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"출고지 생성 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/outbound-shipping-centers")
async def get_outbound_shipping_centers(
    page_num: Optional[int] = Query(None, description="페이지 번호 (전체 목록 조회 시)"),
    page_size: Optional[int] = Query(None, description="페이지당 건수, Max=50 (전체 목록 조회 시)"),
    place_names: Optional[str] = Query(None, description="출고지명, 쉼표 구분 (특정 출고지 조회 시)"),
    place_codes: Optional[str] = Query(None, description="출고지 코드, 쉼표 구분 (특정 출고지 조회 시)"),
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    출고지 조회 API (marketplace_openapi v2)
    문서: https://developers.coupangcorp.com/hc/ko/articles/360033644754
    - 전체 목록: page_num, page_size
    - 특정 출고지: place_names 또는 place_codes
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        names_list = [s.strip() for s in place_names.split(",") if s.strip()] if place_names and place_names.strip() else None
        codes_list = [int(s.strip()) for s in place_codes.split(",") if s.strip() and s.strip().isdigit()] if place_codes and place_codes.strip() else None
        result = await client.get_outbound_shipping_centers(
            page_num=page_num,
            page_size=page_size,
            place_names=names_list,
            place_codes=codes_list,
        )
        
        return {"success": True, "data": result}
    except httpx.HTTPStatusError as e:
        logger.error(f"출고지 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=e.response.status_code, detail=str(e))
    except Exception as e:
        logger.error(f"출고지 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/return-centers")
async def create_return_center(
    request: ReturnCenterCreateRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    반품지 생성 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.create_return_center(
            return_charge_name=request.return_charge_name,
            company_contact_number=request.company_contact_number,
            return_zip_code=request.return_zip_code,
            return_address=request.return_address,
            return_address_detail=request.return_address_detail,
            return_charge=request.return_charge
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"반품지 생성 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/return-centers")
async def get_return_centers(
    user_id: Optional[str] = Query(None, description="쿠팡 Wing ID"),
    page_num: Optional[int] = Query(None, description="페이지 번호 (기본값: 1)"),
    page_size: Optional[int] = Query(None, description="페이지당 건수 (기본값: 10, 최대값: 50)"),
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    반품지 목록 조회 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id or user_id
        )
        
        result = await client.get_return_centers(
            user_id=user_id,
            page_num=page_num,
            page_size=page_size
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"반품지 목록 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/return-centers/by-code")
async def get_return_center_by_code(
    return_center_codes: str = Query(..., description="반품지 센터코드 (쉼표로 구분, 최대 100개)"),
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    반품지 단건 조회 API (센터코드로 조회)
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        # 쉼표로 구분된 코드를 리스트로 변환
        codes = [code.strip() for code in return_center_codes.split(",") if code.strip()]
        
        result = await client.get_return_center_by_code(return_center_codes=codes)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"반품지 단건 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/return-centers/{return_center_code}")
async def update_return_center(
    return_center_code: str,
    request: ReturnCenterUpdateRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    반품지 수정 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.update_return_center(
            return_center_code=return_center_code,
            user_id=request.user_id,
            shipping_place_name=request.shipping_place_name,
            usable=request.usable,
            place_addresses=request.place_addresses,
            goodsflow_info=request.goodsflow_info
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"반품지 수정 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/outbound-shipping-centers/{outbound_shipping_place_code}")
async def update_outbound_shipping_center(
    outbound_shipping_place_code: str,
    request: OutboundShippingCenterUpdateRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    출고지 수정 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.update_outbound_shipping_center(
            outbound_shipping_place_code=outbound_shipping_place_code,
            user_id=request.user_id,
            place_name=request.place_name,
            place_addresses=request.place_addresses,
            phone_number1=request.phone_number1,
            phone_number2=request.phone_number2,
            return_center_code=request.return_center_code
        )
        
        return {"success": True, "data": result}
    except httpx.HTTPStatusError as e:
        try:
            detail = e.response.json()
            if isinstance(detail, dict) and "message" in detail:
                detail = detail.get("message", detail)
        except Exception:
            detail = e.response.text or str(e)
        logger.error(f"출고지 수정 실패: {e.response.status_code} {detail}", exc_info=True)
        raise HTTPException(status_code=e.response.status_code, detail=detail)
    except Exception as e:
        logger.error(f"출고지 수정 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


# ==================== 카테고리 API ====================

@router.get("/categories")
async def get_categories(
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    카테고리 목록 조회 API (전체 카테고리 트리)
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_categories()
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"카테고리 목록 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/categories/{display_category_code}")
async def get_category(
    display_category_code: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    카테고리 조회 API
    특정 카테고리의 1 Depth 하위 카테고리 조회
    displayCategoryCode를 0으로 설정하면 1 Depth 카테고리 조회
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_category(display_category_code=display_category_code)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"카테고리 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/categories/{display_category_code}/meta")
async def get_category_meta(
    display_category_code: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    카테고리 메타정보 조회 API
    고시정보, 속성, 인증정보 등을 포함한 카테고리 상세 정보 조회
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_category_meta(display_category_code=display_category_code)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"카테고리 메타정보 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/categories/{display_category_code}/status")
async def check_category_validity(
    display_category_code: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    카테고리 유효성 검사 API
    해당 노출 카테고리가 현재 사용 가능한지 체크
    leaf category code만 입력 가능
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.check_category_validity(display_category_code=display_category_code)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"카테고리 유효성 검사 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/categories/recommend")
async def recommend_category(
    request: CategoryRecommendRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    카테고리 추천 API
    상품명, 설명, 브랜드, 속성 등을 기반으로 적합한 카테고리 추천
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.recommend_category(
            product_name=request.product_name,
            product_description=request.product_description,
            brand=request.brand,
            attributes=request.attributes,
            seller_sku_code=request.seller_sku_code
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"카테고리 추천 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


# ==================== 상품 생성 API ====================

# ==================== 상품 API ====================

@router.post("/products")
async def create_product(
    request: ProductCreateRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품 생성 API
    문서에 명시된 모든 필드를 포함한 상품 등록
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.create_product(product_data=request.product_data)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"상품 생성 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/products/{seller_product_id}/approval-request")
async def request_product_approval(
    seller_product_id: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품 승인 요청 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.request_product_approval(seller_product_id=seller_product_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"상품 승인 요청 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/products/{seller_product_id}")
async def get_product(
    seller_product_id: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품 조회 API
    등록상품ID로 등록된 상품의 정보를 조회
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_product(seller_product_id=seller_product_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"상품 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/products/{seller_product_id}/without-approval")
async def get_product_without_approval(
    seller_product_id: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품 조회 API (승인불필요)
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_product_without_approval(seller_product_id=seller_product_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"상품 조회(승인불필요) 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/products/{seller_product_id}")
async def update_product_approval_required(
    seller_product_id: int,
    request: ProductCreateRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품 수정 API (승인필요)
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.update_product_approval_required(
            seller_product_id=seller_product_id,
            product_data=request.product_data
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"상품 수정(승인필요) 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/products/{seller_product_id}/without-approval")
async def update_product_no_approval(
    seller_product_id: int,
    request: ProductCreateRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품 수정 API (승인불필요)
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.update_product_no_approval(
            seller_product_id=seller_product_id,
            product_data=request.product_data
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"상품 수정(승인불필요) 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/products/{seller_product_id}")
async def delete_product(
    seller_product_id: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품 삭제 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.delete_product(seller_product_id=seller_product_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"상품 삭제 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/products/inflow-status")
async def get_product_inflow_status(
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품 등록 현황 조회 API
    판매자가 등록할 수 있는 상품수와 현재 등록되어 있는 상품수를 조회
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_product_inflow_status()
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"상품 등록 현황 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/products/list/paging")
async def get_products_paging(
    page_num: int = Query(1, ge=1, description="페이지 번호"),
    page_size: int = Query(10, ge=1, le=100, description="페이지당 건수"),
    status_name: Optional[str] = Query(None, description="상품 상태명"),
    seller_product_name: Optional[str] = Query(None, max_length=20, description="등록상품명 (20자 이하)"),
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품 목록 페이징 조회 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_products_paging(
            page_num=page_num,
            page_size=page_size,
            status_name=status_name,
            seller_product_name=seller_product_name
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"상품 목록 페이징 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/products/list/time-frame")
async def get_products_time_frame(
    created_at_from: str = Query(..., description="생성시작일시 (yyyy-MM-ddTHH:mm:ss 형식)"),
    created_at_to: str = Query(..., description="생성종료일시 (yyyy-MM-ddTHH:mm:ss 형식, 최대 10분 범위)"),
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품 목록 구간 조회 API
    등록된 상품 목록을 생성일시 기준으로 조회 (최대 조회 범위는 10분)
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_products_time_frame(
            created_at_from=created_at_from,
            created_at_to=created_at_to
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"상품 목록 구간 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/products/{seller_product_id}/status-history")
async def get_product_status_history(
    seller_product_id: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품 상태변경이력 조회 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_product_status_history(seller_product_id=seller_product_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"상품 상태변경이력 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/products/summary/{external_vendor_sku_code}")
async def get_product_summary(
    external_vendor_sku_code: str,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품 요약 정보 조회 API
    판매자상품코드(externalVendorSku)로 상품 요약 정보를 조회
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_product_summary(external_vendor_sku_code=external_vendor_sku_code)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"상품 요약 정보 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/vendor-items/{vendor_item_id}")
async def get_vendor_item_info(
    vendor_item_id: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품 아이템별 수량/가격/상태 조회 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_vendor_item_info(vendor_item_id=vendor_item_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"상품 아이템별 정보 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/vendor-items/{vendor_item_id}/quantities/{quantity}")
async def update_vendor_item_quantity(
    vendor_item_id: int,
    quantity: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품 아이템별 수량 변경 API
    상품 아이템별 재고수량을 변경
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.update_vendor_item_quantity(
            vendor_item_id=vendor_item_id,
            quantity=quantity
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"상품 아이템별 수량 변경 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/vendor-items/{vendor_item_id}/prices/{sale_price}")
async def update_vendor_item_price(
    vendor_item_id: int,
    sale_price: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품 아이템별 가격 변경 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.update_vendor_item_price(
            vendor_item_id=vendor_item_id,
            sale_price=sale_price
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"상품 아이템별 가격 변경 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/vendor-items/{vendor_item_id}/sales/resume")
async def resume_vendor_item_sales(
    vendor_item_id: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품 아이템별 판매 재개 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.resume_vendor_item_sales(vendor_item_id=vendor_item_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"상품 아이템별 판매 재개 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/vendor-items/{vendor_item_id}/sales/stop")
async def stop_vendor_item_sales(
    vendor_item_id: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품 아이템별 판매 중지 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.stop_vendor_item_sales(vendor_item_id=vendor_item_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"상품 아이템별 판매 중지 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/vendor-items/{vendor_item_id}/original-prices/{original_price}")
async def update_vendor_item_original_price(
    vendor_item_id: int,
    original_price: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품 아이템별 할인율 기준가격 변경 API
    할인율 기준가 (0원부터 최소 10원 단위)
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.update_vendor_item_original_price(
            vendor_item_id=vendor_item_id,
            original_price=original_price
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"상품 아이템별 할인율 기준가격 변경 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/vendor-items/{vendor_item_id}/auto-generated/opt-in")
async def enable_auto_generated_option_for_item(
    vendor_item_id: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    자동생성옵션 활성화 (옵션 상품 단위) API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.enable_auto_generated_option_for_item(vendor_item_id=vendor_item_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"자동생성옵션 활성화(옵션 상품 단위) 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/seller/auto-generated/opt-in")
async def enable_auto_generated_option_for_all(
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    자동생성옵션 활성화 (전체 상품 단위) API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.enable_auto_generated_option_for_all()
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"자동생성옵션 활성화(전체 상품 단위) 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/vendor-items/{vendor_item_id}/auto-generated/opt-out")
async def disable_auto_generated_option_for_item(
    vendor_item_id: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    자동생성옵션 비활성화 (옵션 상품 단위) API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.disable_auto_generated_option_for_item(vendor_item_id=vendor_item_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"자동생성옵션 비활성화(옵션 상품 단위) 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/seller/auto-generated/opt-out")
async def disable_auto_generated_option_for_all(
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    자동생성옵션 비활성화 (전체 상품 단위) API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.disable_auto_generated_option_for_all()
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"자동생성옵션 비활성화(전체 상품 단위) 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


# ==================== 택배사 코드 정보 ====================

@router.get("/delivery-companies")
async def get_delivery_companies(
    code: Optional[str] = Query(None, description="택배사 코드 (선택, 특정 택배사만 조회)"),
    active_only: bool = Query(True, description="활성화된 택배사만 조회 (폐업/합병 제외)")
):
    """
    택배사 코드 정보 조회 API
    쿠팡 API에서 사용 가능한 택배사 코드 및 운송장 자리수 정보 제공
    """
    try:
        from ..utils.delivery_codes import (
            get_delivery_company,
            get_all_delivery_companies,
            get_active_delivery_companies,
            is_discontinued
        )
        
        if code:
            # 특정 택배사 조회
            company_info = get_delivery_company(code)
            if not company_info:
                raise HTTPException(status_code=404, detail=f"택배사 코드 '{code}'를 찾을 수 없습니다")
            
            result = {
                "code": code.upper(),
                "name": company_info["name"],
                "tracking_length": company_info["tracking_length"],
                "example": company_info["example"],
                "discontinued": is_discontinued(code)
            }
            
            return {"success": True, "data": result}
        else:
            # 전체 택배사 조회
            companies = get_active_delivery_companies() if active_only else get_all_delivery_companies()
            
            result = []
            for code_key, info in companies.items():
                result.append({
                    "code": code_key,
                    "name": info["name"],
                    "tracking_length": info["tracking_length"],
                    "example": info["example"],
                    "discontinued": is_discontinued(code_key)
                })
            
            return {"success": True, "data": result, "count": len(result)}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"택배사 코드 정보 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


# ==================== 배송/환불 API ====================

@router.get("/shipment-boxes/paging")
async def get_shipment_boxes_paging(
    created_at_from: str = Query(..., description="생성시작일시 (yyyy-MM-ddTHH:mm:ss 형식)"),
    created_at_to: str = Query(..., description="생성종료일시 (yyyy-MM-ddTHH:mm:ss 형식, 최대 1일 범위)"),
    status: Optional[str] = Query(None, description="배송상태 (선택)"),
    shipment_box_id: Optional[str] = Query(None, description="발주서ID (선택)"),
    order_id: Optional[str] = Query(None, description="주문ID (선택)"),
    page_num: int = Query(1, ge=1, description="페이지 번호"),
    page_size: int = Query(50, ge=1, le=200, description="페이지당 건수 (최대값: 200)"),
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    발주서 목록 조회 API (일단위 페이징)
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_shipment_boxes_paging(
            created_at_from=created_at_from,
            created_at_to=created_at_to,
            status=status,
            shipment_box_id=shipment_box_id,
            order_id=order_id,
            page_num=page_num,
            page_size=page_size
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"발주서 목록 조회(페이징) 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/shipment-boxes/time-frame")
async def get_shipment_boxes_time_frame(
    created_at_from: str = Query(..., description="생성시작일시 (yyyy-MM-ddTHH:mm:ss 형식)"),
    created_at_to: str = Query(..., description="생성종료일시 (yyyy-MM-ddTHH:mm:ss 형식, 최대 10분 범위)"),
    status: Optional[str] = Query(None, description="배송상태 (선택)"),
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    발주서 목록 조회 API (분단위 전체)
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_shipment_boxes_time_frame(
            created_at_from=created_at_from,
            created_at_to=created_at_to,
            status=status
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"발주서 목록 조회(구간) 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/shipment-boxes/{shipment_box_id}")
async def get_shipment_box_by_shipment_box_id(
    shipment_box_id: str,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    발주서 단건 조회 API (shipmentBoxId)
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_shipment_box_by_shipment_box_id(shipment_box_id=shipment_box_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"발주서 단건 조회(shipmentBoxId) 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/shipment-boxes/order-id/{order_id}")
async def get_shipment_box_by_order_id(
    order_id: str,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    발주서 단건 조회 API (orderId)
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_shipment_box_by_order_id(order_id=order_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"발주서 단건 조회(orderId) 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/shipment-boxes/{shipment_box_id}/status-history")
async def get_shipment_status_history(
    shipment_box_id: str,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    배송상태 변경 히스토리 조회 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_shipment_status_history(shipment_box_id=shipment_box_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"배송상태 변경 히스토리 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/shipment-boxes/{shipment_box_id}/preparing-product")
async def process_preparing_product(
    shipment_box_id: str,
    request: ShipmentBoxProcessRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품준비중 처리 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.process_preparing_product(
            shipment_box_id=shipment_box_id,
            vendor_item_ids=request.vendor_item_ids
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"상품준비중 처리 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/shipment-boxes/{shipment_box_id}/upload-invoice")
async def process_upload_invoice(
    shipment_box_id: str,
    request: UploadInvoiceRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    송장업로드 처리 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.process_upload_invoice(
            shipment_box_id=shipment_box_id,
            invoice_number=request.invoice_number,
            delivery_company_code=request.delivery_company_code,
            vendor_item_ids=request.vendor_item_ids
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"송장업로드 처리 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/shipment-boxes/{shipment_box_id}/update-invoice")
async def process_update_invoice(
    shipment_box_id: str,
    request: UploadInvoiceRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    송장업데이트 처리 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.process_update_invoice(
            shipment_box_id=shipment_box_id,
            invoice_number=request.invoice_number,
            delivery_company_code=request.delivery_company_code,
            vendor_item_ids=request.vendor_item_ids
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"송장업데이트 처리 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/shipment-boxes/{shipment_box_id}/stop-outbound")
async def process_stop_outbound(
    shipment_box_id: str,
    request: ShipmentBoxProcessRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    출고중지완료 처리 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.process_stop_outbound(
            shipment_box_id=shipment_box_id,
            vendor_item_ids=request.vendor_item_ids
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"출고중지완료 처리 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/shipment-boxes/{shipment_box_id}/already-outbound")
async def process_already_outbound(
    shipment_box_id: str,
    request: ShipmentBoxProcessRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    이미출고 처리 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.process_already_outbound(
            shipment_box_id=shipment_box_id,
            vendor_item_ids=request.vendor_item_ids
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"이미출고 처리 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/shipment-boxes/{shipment_box_id}/cancel-order-item")
async def process_cancel_order_item(
    shipment_box_id: str,
    request: CancelOrderItemRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    주문 상품 취소 처리 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.process_cancel_order_item(
            shipment_box_id=shipment_box_id,
            vendor_item_ids=request.vendor_item_ids,
            cancel_reason=request.cancel_reason
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"주문 상품 취소 처리 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/shipment-boxes/{shipment_box_id}/long-term-undelivered-completion")
async def process_long_term_undelivered_completion(
    shipment_box_id: str,
    request: ShipmentBoxProcessRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    장기미배송 배송완료 처리 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.process_long_term_undelivered_completion(
            shipment_box_id=shipment_box_id,
            vendor_item_ids=request.vendor_item_ids
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"장기미배송 배송완료 처리 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


# ==================== 반품 API ====================

@router.get("/return-requests")
async def get_return_requests(
    created_at_from: Optional[str] = Query(None, description="생성시작일시 (yyyy-MM-ddTHH:mm:ss 형식)"),
    created_at_to: Optional[str] = Query(None, description="생성종료일시 (yyyy-MM-ddTHH:mm:ss 형식)"),
    status: Optional[str] = Query(None, description="반품상태 (선택)"),
    receipt_no: Optional[str] = Query(None, description="접수번호 (선택)"),
    page_num: int = Query(1, ge=1, description="페이지 번호"),
    page_size: int = Query(50, ge=1, description="페이지당 건수"),
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    반품 취소 요청 목록 조회 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_return_requests(
            created_at_from=created_at_from,
            created_at_to=created_at_to,
            status=status,
            receipt_no=receipt_no,
            page_num=page_num,
            page_size=page_size
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"반품 취소 요청 목록 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/return-requests/{receipt_no}")
async def get_return_request(
    receipt_no: str,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    반품요청 단건 조회 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_return_request(receipt_no=receipt_no)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"반품요청 단건 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/return-requests/{receipt_no}/receipt-confirmation")
async def process_return_product_receipt(
    receipt_no: str,
    request: ReturnRequestProcessRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    반품상품 입고 확인처리 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.process_return_product_receipt(
            receipt_no=receipt_no,
            vendor_item_ids=request.vendor_item_ids
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"반품상품 입고 확인처리 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/return-requests/{receipt_no}/approval")
async def process_approve_return_request(
    receipt_no: str,
    request: ReturnRequestProcessRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    반품요청 승인 처리 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.process_approve_return_request(
            receipt_no=receipt_no,
            vendor_item_ids=request.vendor_item_ids
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"반품요청 승인 처리 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/return-withdrawal-history/time-frame")
async def get_return_withdrawal_history_time_frame(
    created_at_from: str = Query(..., description="생성시작일시 (yyyy-MM-ddTHH:mm:ss 형식)"),
    created_at_to: str = Query(..., description="생성종료일시 (yyyy-MM-ddTHH:mm:ss 형식)"),
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    반품철회 이력 기간별 조회 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_return_withdrawal_history_time_frame(
            created_at_from=created_at_from,
            created_at_to=created_at_to
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"반품철회 이력 기간별 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/return-withdrawal-history/{receipt_no}")
async def get_return_withdrawal_history_by_receipt_no(
    receipt_no: str,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    반품철회 이력 접수번호로 조회 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_return_withdrawal_history_by_receipt_no(receipt_no=receipt_no)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"반품철회 이력 접수번호로 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/return-requests/{receipt_no}/collection-invoice")
async def process_register_collection_invoice(
    receipt_no: str,
    request: RegisterCollectionInvoiceRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    회수 송장 등록 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.process_register_collection_invoice(
            receipt_no=receipt_no,
            invoice_number=request.invoice_number,
            delivery_company_code=request.delivery_company_code,
            vendor_item_ids=request.vendor_item_ids
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"회수 송장 등록 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


# ==================== 교환 API ====================

@router.get("/exchange-requests")
async def get_exchange_requests(
    created_at_from: Optional[str] = Query(None, description="생성시작일시 (yyyy-MM-ddTHH:mm:ss 형식)"),
    created_at_to: Optional[str] = Query(None, description="생성종료일시 (yyyy-MM-ddTHH:mm:ss 형식)"),
    status: Optional[str] = Query(None, description="교환상태 (선택)"),
    receipt_no: Optional[str] = Query(None, description="접수번호 (선택)"),
    page_num: int = Query(1, ge=1, description="페이지 번호"),
    page_size: int = Query(50, ge=1, description="페이지당 건수"),
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    교환요청 목록조회 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_exchange_requests(
            created_at_from=created_at_from,
            created_at_to=created_at_to,
            status=status,
            receipt_no=receipt_no,
            page_num=page_num,
            page_size=page_size
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"교환요청 목록조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/exchange-requests/{receipt_no}/receipt-confirmation")
async def process_exchange_product_receipt(
    receipt_no: str,
    request: ReturnRequestProcessRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    교환요청상품 입고 확인처리 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.process_exchange_product_receipt(
            receipt_no=receipt_no,
            vendor_item_ids=request.vendor_item_ids
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"교환요청상품 입고 확인처리 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/exchange-requests/{receipt_no}/rejection")
async def process_reject_exchange_request(
    receipt_no: str,
    request: RejectExchangeRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    교환요청 거부 처리 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.process_reject_exchange_request(
            receipt_no=receipt_no,
            reject_reason=request.reject_reason,
            vendor_item_ids=request.vendor_item_ids
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"교환요청 거부 처리 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/exchange-requests/{receipt_no}/exchange-invoice")
async def process_upload_exchange_invoice(
    receipt_no: str,
    request: RegisterCollectionInvoiceRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    교환상품 송장 업로드 처리 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.process_upload_exchange_invoice(
            receipt_no=receipt_no,
            invoice_number=request.invoice_number,
            delivery_company_code=request.delivery_company_code,
            vendor_item_ids=request.vendor_item_ids
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"교환상품 송장 업로드 처리 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


# ==================== 쿠폰/캐시백 API ====================

@router.get("/common/budget-status")
async def get_common_budget_status(
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    공통 예산현황 조회 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_common_budget_status()
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"공통 예산현황 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/common/contracts/{contract_id}")
async def get_common_contract(
    contract_id: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    공통 계약서 단건 조회 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_common_contract(contract_id=contract_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"공통 계약서 단건 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/common/contracts")
async def get_common_contracts(
    page_num: int = Query(1, ge=1, description="페이지 번호"),
    page_size: int = Query(50, ge=1, description="페이지당 건수"),
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    공통 계약서 목록 조회 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_common_contracts(
            page_num=page_num,
            page_size=page_size
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"공통 계약서 목록 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/instant-discount-coupons")
async def create_instant_discount_coupon(
    request: CouponCreateRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    즉시할인쿠폰 생성 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.create_instant_discount_coupon(coupon_data=request.coupon_data)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"즉시할인쿠폰 생성 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/instant-discount-coupons/{coupon_id}/cancel")
async def cancel_instant_discount_coupon(
    coupon_id: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    즉시할인쿠폰 파기 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.cancel_instant_discount_coupon(coupon_id=coupon_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"즉시할인쿠폰 파기 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/instant-discount-coupons/request-status/{request_id}")
async def check_instant_discount_coupon_request_status(
    request_id: str,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    즉시할인쿠폰 요청상태 확인 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.check_instant_discount_coupon_request_status(request_id=request_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"즉시할인쿠폰 요청상태 확인 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/instant-discount-coupons/{coupon_id}/items")
async def create_instant_discount_coupon_item(
    coupon_id: int,
    request: CouponItemCreateRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    즉시할인쿠폰 아이템 생성 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.create_instant_discount_coupon_item(
            coupon_id=coupon_id,
            item_data=request.item_data
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"즉시할인쿠폰 아이템 생성 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/instant-discount-coupons/{coupon_id}")
async def get_instant_discount_coupon_by_coupon_id(
    coupon_id: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    즉시할인쿠폰 단건 조회 API (couponId)
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_instant_discount_coupon_by_coupon_id(coupon_id=coupon_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"즉시할인쿠폰 단건 조회(couponId) 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/instant-discount-coupons/items/{coupon_item_id}")
async def get_instant_discount_coupon_by_coupon_item_id(
    coupon_item_id: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    즉시할인쿠폰 단건 조회 API (couponItemId)
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_instant_discount_coupon_by_coupon_item_id(coupon_item_id=coupon_item_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"즉시할인쿠폰 단건 조회(couponItemId) 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/instant-discount-coupons/vendor-items/{vendor_item_id}")
async def get_instant_discount_coupon_by_vendor_item_id(
    vendor_item_id: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    즉시할인쿠폰 단건 조회 API (vendorItemId)
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_instant_discount_coupon_by_vendor_item_id(vendor_item_id=vendor_item_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"즉시할인쿠폰 단건 조회(vendorItemId) 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/instant-discount-coupons")
async def get_instant_discount_coupons_by_status(
    status: Optional[str] = Query(None, description="쿠폰 상태"),
    order_id: Optional[str] = Query(None, description="주문ID"),
    page_num: int = Query(1, ge=1, description="페이지 번호"),
    page_size: int = Query(50, ge=1, description="페이지당 건수"),
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    즉시할인쿠폰 목록 조회 API (status 또는 orderId)
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        if order_id:
            result = await client.get_instant_discount_coupons_by_order_id(
                order_id=order_id,
                page_num=page_num,
                page_size=page_size
            )
        elif status:
            result = await client.get_instant_discount_coupons_by_status(
                status=status,
                page_num=page_num,
                page_size=page_size
            )
        else:
            raise HTTPException(status_code=400, detail="status 또는 orderId 중 하나는 필수입니다.")
        
        return {"success": True, "data": result}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"즉시할인쿠폰 목록 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/instant-discount-coupons/{coupon_id}/items")
async def get_instant_discount_coupon_items_by_status(
    coupon_id: int,
    status: str = Query(..., description="쿠폰 아이템 상태"),
    page_num: int = Query(1, ge=1, description="페이지 번호"),
    page_size: int = Query(50, ge=1, description="페이지당 건수"),
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    즉시할인쿠폰 아이템 목록 조회 API (status)
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_instant_discount_coupon_items_by_status(
            coupon_id=coupon_id,
            status=status,
            page_num=page_num,
            page_size=page_size
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"즉시할인쿠폰 아이템 목록 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/download-coupons")
async def create_download_coupon(
    request: CouponCreateRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    다운로드쿠폰 생성 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.create_download_coupon(coupon_data=request.coupon_data)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"다운로드쿠폰 생성 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/download-coupons/{coupon_id}/cancel")
async def cancel_download_coupon(
    coupon_id: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    다운로드쿠폰 파기 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.cancel_download_coupon(coupon_id=coupon_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"다운로드쿠폰 파기 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/download-coupons/{coupon_id}/items")
async def create_download_coupon_item(
    coupon_id: int,
    request: CouponItemCreateRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    다운로드쿠폰 아이템 생성 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.create_download_coupon_item(
            coupon_id=coupon_id,
            item_data=request.item_data
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"다운로드쿠폰 아이템 생성 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/download-coupons/request-status/{request_id}")
async def check_download_coupon_request_status(
    request_id: str,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    다운로드쿠폰 요청상태 확인 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.check_download_coupon_request_status(request_id=request_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"다운로드쿠폰 요청상태 확인 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/download-coupons/{coupon_id}")
async def get_download_coupon_by_coupon_id(
    coupon_id: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    다운로드쿠폰 단건 조회 API (couponId)
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_download_coupon_by_coupon_id(coupon_id=coupon_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"다운로드쿠폰 단건 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/book-product-cashback")
async def apply_book_product_cashback(
    request: BookProductCashbackRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    도서 상품 캐시백 적용 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.apply_book_product_cashback(cashback_data=request.cashback_data)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"도서 상품 캐시백 적용 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/book-product-cashback")
async def search_book_product_cashback(
    vendor_item_id: Optional[int] = Query(None, description="옵션ID (선택)"),
    page_num: int = Query(1, ge=1, description="페이지 번호"),
    page_size: int = Query(50, ge=1, description="페이지당 건수"),
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    도서 상품 캐시백 검색 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.search_book_product_cashback(
            vendor_item_id=vendor_item_id,
            page_num=page_num,
            page_size=page_size
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"도서 상품 캐시백 검색 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/book-product-cashback/{vendor_item_id}")
async def delete_book_product_cashback(
    vendor_item_id: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    도서 상품 캐시백 삭제 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.delete_book_product_cashback(vendor_item_id=vendor_item_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"도서 상품 캐시백 삭제 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


# ==================== CS APIs ====================

@router.get("/product-customer-inquiries")
async def get_product_customer_inquiries(
    vendor_item_id: Optional[int] = Query(None, description="옵션ID (선택)"),
    page_num: int = Query(1, ge=1, description="페이지 번호"),
    page_size: int = Query(50, ge=1, description="페이지당 건수"),
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품별 고객문의 조회 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_product_customer_inquiries(
            vendor_item_id=vendor_item_id,
            page_num=page_num,
            page_size=page_size
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"상품별 고객문의 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/product-customer-inquiries/{inquiry_id}/reply")
async def reply_product_customer_inquiry(
    inquiry_id: int,
    request: InquiryReplyRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품별 고객문의 답변 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.reply_product_customer_inquiry(
            inquiry_id=inquiry_id,
            reply_data=request.reply_data
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"상품별 고객문의 답변 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/coupang-customer-center-inquiries")
async def get_coupang_customer_center_inquiries(
    page_num: int = Query(1, ge=1, description="페이지 번호"),
    page_size: int = Query(50, ge=1, description="페이지당 건수"),
    status: Optional[str] = Query(None, description="문의 상태 (선택)"),
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    쿠팡 고객센터 문의조회 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_coupang_customer_center_inquiries(
            page_num=page_num,
            page_size=page_size,
            status=status
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"쿠팡 고객센터 문의조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/coupang-customer-center-inquiries/{inquiry_id}")
async def get_coupang_customer_center_inquiry(
    inquiry_id: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    쿠팡 고객센터 문의 단건 조회 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_coupang_customer_center_inquiry(inquiry_id=inquiry_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"쿠팡 고객센터 문의 단건 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/coupang-customer-center-inquiries/{inquiry_id}/reply")
async def reply_coupang_customer_center_inquiry(
    inquiry_id: int,
    request: InquiryReplyRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    쿠팡 고객센터 문의 답변 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.reply_coupang_customer_center_inquiry(
            inquiry_id=inquiry_id,
            reply_data=request.reply_data
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"쿠팡 고객센터 문의 답변 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/coupang-customer-center-inquiries/{inquiry_id}/confirm")
async def confirm_coupang_customer_center_inquiry(
    inquiry_id: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    쿠팡 고객센터 문의확인 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.confirm_coupang_customer_center_inquiry(inquiry_id=inquiry_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"쿠팡 고객센터 문의확인 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


# ==================== 정산 APIs ====================

@router.get("/sales-details")
async def get_sales_details(
    start_date: str = Query(..., description="시작일자 (yyyy-MM-dd 형식)"),
    end_date: str = Query(..., description="종료일자 (yyyy-MM-dd 형식)"),
    page_num: int = Query(1, ge=1, description="페이지 번호"),
    page_size: int = Query(50, ge=1, description="페이지당 건수"),
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    매출내역 조회 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_sales_details(
            start_date=start_date,
            end_date=end_date,
            page_num=page_num,
            page_size=page_size
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"매출내역 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/payment-details")
async def get_payment_details(
    start_date: str = Query(..., description="시작일자 (yyyy-MM-dd 형식)"),
    end_date: str = Query(..., description="종료일자 (yyyy-MM-dd 형식)"),
    page_num: int = Query(1, ge=1, description="페이지 번호"),
    page_size: int = Query(50, ge=1, description="페이지당 건수"),
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    지급내역조회 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_payment_details(
            start_date=start_date,
            end_date=end_date,
            page_num=page_num,
            page_size=page_size
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"지급내역조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


# ==================== 로켓그로스 APIs ====================

@router.get("/rocketgross/orders")
async def get_rocketgross_orders(
    created_at_from: Optional[str] = Query(None, description="생성시작일시 (yyyy-MM-ddTHH:mm:ss 형식)"),
    created_at_to: Optional[str] = Query(None, description="생성종료일시 (yyyy-MM-ddTHH:mm:ss 형식)"),
    order_status: Optional[str] = Query(None, description="주문상태 (선택)"),
    page_num: int = Query(1, ge=1, description="페이지 번호"),
    page_size: int = Query(50, ge=1, description="페이지당 건수"),
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    로켓그로스 주문 API 목록 쿼리
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_rocketgross_orders(
            created_at_from=created_at_from,
            created_at_to=created_at_to,
            order_status=order_status,
            page_num=page_num,
            page_size=page_size
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"로켓그로스 주문 목록 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/rocketgross/orders/{order_id}")
async def get_rocketgross_order(
    order_id: str,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    로켓그로스 주문API (단건 조회)
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_rocketgross_order(order_id=order_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"로켓그로스 주문 단건 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/rocket-warehouse/inventory")
async def get_rocket_warehouse_inventory(
    vendor_item_id: Optional[int] = Query(None, description="옵션ID (선택)"),
    page_num: int = Query(1, ge=1, description="페이지 번호"),
    page_size: int = Query(50, ge=1, description="페이지당 건수"),
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    로켓창고 재고 API
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_rocket_warehouse_inventory(
            vendor_item_id=vendor_item_id,
            page_num=page_num,
            page_size=page_size
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"로켓창고 재고 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/rocketgross/products")
async def get_rocketgross_products_paging(
    page_num: int = Query(1, ge=1, description="페이지 번호"),
    page_size: int = Query(50, ge=1, description="페이지당 건수"),
    status_name: Optional[str] = Query(None, description="상품 상태명 (선택)"),
    seller_product_name: Optional[str] = Query(None, max_length=20, description="등록상품명 (20자 이하)"),
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품 목록 페이징 조회 API (로켓그로스 및 로켓그로스 마켓플레이스 동시 운영 상품)
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_rocketgross_products_paging(
            page_num=page_num,
            page_size=page_size,
            status_name=status_name,
            seller_product_name=seller_product_name
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"로켓그로스 상품 목록 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/rocketgross/products")
async def create_rocketgross_product(
    request: ProductCreateRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품 생성 API (로켓그로스 및 마켓플레이스 로켓그로스 동시 운영 상품)
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.create_rocketgross_product(product_data=request.product_data)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"로켓그로스 상품 생성 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/rocketgross/products/{seller_product_id}")
async def update_rocketgross_product(
    seller_product_id: int,
    request: ProductCreateRequest,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품 수정 API (로켓그로스 또는 마켓플레이스 로켓그로스 동시 운영 상품)
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.update_rocketgross_product(
            seller_product_id=seller_product_id,
            product_data=request.product_data
        )
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"로켓그로스 상품 수정 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/rocketgross/products/{seller_product_id}")
async def get_rocketgross_product(
    seller_product_id: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    상품 조회 API (로켓그로스 또는 마켓플레이스 로켓그로스 동시 운영 상품)
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_rocketgross_product(seller_product_id=seller_product_id)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"로켓그로스 상품 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/rocketgross/category-related-metas/display-category-codes/{display_category_code}")
async def get_rocketgross_category_meta(
    display_category_code: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    카테고리 메타 정보 조회 API (로켓그로스)
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_rocketgross_category_meta(display_category_code=display_category_code)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"로켓그로스 카테고리 메타 정보 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/rocketgross/display-categories/{display_category_code}")
async def get_rocketgross_categories(
    display_category_code: int,
    x_coupang_access_key: Optional[str] = Header(None, alias="X-Coupang-Access-Key"),
    x_coupang_secret_key: Optional[str] = Header(None, alias="X-Coupang-Secret-Key"),
    x_coupang_vendor_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-Id"),
    x_coupang_vendor_user_id: Optional[str] = Header(None, alias="X-Coupang-Vendor-User-Id")
):
    """
    카테고리 목록 조회 API (로켓그로스 운영 카테고리)
    display_category_code를 0으로 설정하면 1 Depth 카테고리 조회
    """
    try:
        client = get_coupang_client(
            access_key=x_coupang_access_key,
            secret_key=x_coupang_secret_key,
            vendor_id=x_coupang_vendor_id,
            vendor_user_id=x_coupang_vendor_user_id
        )
        
        result = await client.get_rocketgross_categories(display_category_code=display_category_code)
        
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"로켓그로스 카테고리 목록 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))
