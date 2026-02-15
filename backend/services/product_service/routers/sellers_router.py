"""
판매자 라우터
"""
from fastapi import APIRouter, HTTPException, Depends, Query, Body, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from typing import Optional, Dict, Any, List, Tuple
from sqlalchemy.orm import Session
from sqlalchemy.orm import joinedload
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import quote
import asyncio
import io
import logging
import httpx
import os
import json
import re
import random
import uuid

from database import get_db
from models import (
    User, UserMarketplaceSetting, MarketplaceSite, CrawledProduct,
    RegisteredProduct, SupplierName, DomeggookCredential, DomeggookPurchaseJob
)
from schemas import (
    MarketplaceSettingCreate, MarketplaceSettingUpdate,
    RegisteredProductCreate, RegisteredProductUpdate
)
from dependencies import get_current_user, require_auth

logger = logging.getLogger(__name__)

router = APIRouter()

# 공급사명 캐시 (메모리에 저장하여 매번 DB 조회 방지)
_supplier_names_cache = None
_supplier_names_cache_time = None

def _get_supplier_names(db: Session) -> list:
    """DB에서 활성화된 공급사명 목록 조회 (캐싱)"""
    global _supplier_names_cache, _supplier_names_cache_time
    
    # 캐시가 있고 5분 이내면 캐시 사용
    if _supplier_names_cache is not None and _supplier_names_cache_time is not None:
        from datetime import datetime, timedelta
        if datetime.now() - _supplier_names_cache_time < timedelta(minutes=5):
            return _supplier_names_cache
    
    # DB에서 조회
    try:
        supplier_names = db.query(SupplierName).filter(SupplierName.IsEnabled == True).all()
        _supplier_names_cache = [s.Name for s in supplier_names]
        from datetime import datetime
        _supplier_names_cache_time = datetime.now()
        logger.info(f"[공급사명] DB에서 {len(_supplier_names_cache)}개 공급사명 로드: {_supplier_names_cache}")
        return _supplier_names_cache
    except Exception as e:
        logger.warning(f"[공급사명] DB 조회 실패: {e}, 기본 목록 사용")
        # DB 조회 실패 시 기본 목록 사용
        return ['도매꾹', '[도매꾹]', '(도매꾹)', '【도매꾹】', 'domaekkuk']

# 용량/중량 패턴: 180g, 250g, 500ml, 1kg 등 (옵션 없이도 제거)
_CAPACITY_PATTERN = re.compile(
    r"\d+\s*(?:g|G|ml|mL|ML|kg|KG|mg|MG|oz|Oz|OZ|L|cc|CC)\b"
)


def _remove_capacity_patterns(product_name: str) -> str:
    """상품명에서 용량 정보 제거 (180g, 250g, 500ml 등)"""
    if not product_name or not isinstance(product_name, str):
        return product_name or ""
    cleaned = _CAPACITY_PATTERN.sub("", product_name)
    # 연속 구분자·공백 정리
    cleaned = re.sub(r"[\s,，、/]+", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    cleaned = re.sub(r"^[\s,，、/]+|[\s,，、/]+$", "", cleaned)
    return cleaned.strip() or product_name.strip()


def _remove_option_duplicate_words(product_name: str, option_info_list: list) -> str:
    """상품명에서 옵션과 중복된 단어 제거"""
    if not product_name or not isinstance(product_name, str) or not product_name.strip():
        return product_name or ""
    if not option_info_list or not isinstance(option_info_list, list):
        return product_name.strip()

    option_tokens = set()
    for opt in option_info_list:
        if not isinstance(opt, dict):
            continue
        text = (opt.get("text") or opt.get("itemName") or opt.get("option_name") or opt.get("name") or opt.get("value") or opt.get("title") or "")
        if not text:
            continue
        text = str(text).strip()
        option_tokens.add(text)
        for t in re.split(r"[\s,，、xX×/]+", text):
            t = t.strip()
            if len(t) >= 1:
                option_tokens.add(t)

    segments = re.split(r"[\s,，、/]+", product_name)
    filtered = [s.strip() for s in segments if s.strip() and s.strip() not in option_tokens]
    return ", ".join(filtered).strip() or product_name.strip()


def _remove_store_name_from_title(product_name: str, db: Session = None) -> str:
    """
    상품명에서 공급사명 제거 (DB 기반)
    
    예시:
    - "[도매꾹] 상품명" -> "상품명"
    - "도매꾹 상품명" -> "상품명"
    - "제이몰 상품명" -> "상품명"
    - "(도매꾹) 상품명" -> "상품명"
    """
    import re
    
    if not product_name:
        return product_name
    
    # DB에서 공급사명 목록 조회
    supplier_names = _get_supplier_names(db) if db else ['도매꾹', '[도매꾹]', '(도매꾹)', '【도매꾹】']
    
    cleaned_name = product_name
    
    # 각 공급사명에 대해 제거 패턴 적용
    for supplier_name in supplier_names:
        # 특수문자 이스케이프
        escaped_name = re.escape(supplier_name)
        
        # 패턴 목록
        patterns = [
            # 대괄호, 소괄호 등으로 감싸진 경우
            rf'^\s*[\[\(【\{{]?\s*{escaped_name}\s*[\]\)】\}}]?\s*',
            # 공백으로 구분된 경우
            rf'^\s*{escaped_name}\s+',
        ]
        
        for pattern in patterns:
            cleaned_name = re.sub(pattern, '', cleaned_name, flags=re.IGNORECASE)
    
    return cleaned_name.strip()


# 상품카테고리별 수식어 (제목 생성 시 랜덤 조합) — 브랜드 한글부는 명사만 사용
_CATEGORY_MODIFIERS = [
    {
        "keywords": ["의류", "패션", "잡화", "신발", "가방", "코트", "트렌치", "점퍼", "자켓", "재킷", "패딩", "조끼", "바지", "스커트", "원피스", "니트", "블라우스", "셔츠", "티셔츠", "아우터", "상의", "하의", "여성", "남성", "남녀공용"],
        "modifiers": ["프리미엄", "트렌드", "퀄리티", "스타일", "인기", "베스트", "신상", "스페셜", "모던룩", "클래식", "캐주얼룩", "컬렉션", "디자인", "코트", "자켓", "점퍼", "원피스", "니트", "스커트", "바지", "패딩", "아우터"],
    },
    {
        "keywords": ["뷰티", "화장품", "스킨케어", "메이크업"],
        "modifiers": ["프리미엄", "네이처", "오가닉", "퓨어", "글로우", "실크", "보습", "클렌징", "토닝", "세럼", "넛리치", "바이오", "수분", "케어", "스킨", "크림", "로션", "마스크"],
    },
    {
        "keywords": ["식품", "건강", "간식", "음료", "식료품"],
        "modifiers": ["프레시", "프리미엄", "건강", "자연", "유기농", "비타민", "프로바이오틱", "슈퍼푸드", "델리", "그레인", "프로틴", "영양", "헬스", "푸드", "네이처"],
    },
    {
        "keywords": ["주방", "조리", "식기"],
        "modifiers": ["프리미엄", "스테인리스", "에코", "멀티", "프로", "키친", "쿠킹", "디럭스", "베스트", "쿡웨어", "키친웨어", "팬", "포트", "냄비"],
    },
    {
        "keywords": ["생활", "세제", "청소", "수납"],
        "modifiers": ["프리미엄", "친환경", "에코", "뉴클린", "울트라", "슈퍼", "멀티", "스마트", "클린", "케어", "리빙", "홈케어", "세제", "청소제"],
    },
    {
        "keywords": ["가구", "침구", "인테리어"],
        "modifiers": ["프리미엄", "모던", "클래식", "미니멀", "컴포트", "디자인", "퀄리티", "럭셔리", "베스트", "신상", "리빙", "홈", "가구", "침구", "인테리어"],
    },
    {
        "keywords": ["문구", "사무", "학용", "도서"],
        "modifiers": ["프리미엄", "스마트", "프로", "에코", "다이어리", "멀티", "디자인", "클래식", "모던", "베스트", "노트", "펜", "문구", "오피스", "스테이션"],
    },
    {
        "keywords": ["전자", "가전", "모바일", "컴퓨터", "디지털"],
        "modifiers": ["스마트", "프로", "프리미엄", "하이엔드", "울트라", "슈퍼", "넥스트", "퓨처", "디지털", "테크", "와이파이", "블루투스", "USB", "가전", "전자"],
    },
    {
        "keywords": ["유아", "키즈", "어린이"],
        "modifiers": ["안전", "프리미엄", "친환경", "다기능", "캐릭터", "베이비", "키즈", "베베", "키즈룸", "토들러", "인팬트", "베이비케어", "육아용품"],
    },
    {
        "keywords": ["반려", "펫", "강아지", "고양이"],
        "modifiers": ["프리미엄", "네추럴", "그레인프리", "덴탈", "퍼피", "캣", "펫케어", "건강", "펫푸드", "애니멀", "도그", "캣푸드", "펫용품"],
    },
    {
        "keywords": ["레저", "캠핑", "스포츠", "아웃도어"],
        "modifiers": ["프리미엄", "워터프루프", "경량", "다기능", "아웃도어", "스포츠", "캠핑", "트레킹", "익스트림", "프로", "슈퍼", "액티브", "아웃도어웨어"],
    },
]
_DEFAULT_MODIFIERS = ["프리미엄", "베스트", "인기", "신상", "스페셜", "퀄리티", "프로", "트렌드", "스타일", "디자인", "컬렉션"]

# 브랜드명 생성: 영어 + 한글 조합용 영어 접두사 (3글자 이상)
_BRAND_ENGLISH_PARTS = [
    "Premium", "Best", "New", "Pro", "Top", "Smart", "Pure", "Fresh", "Good",
    "Real", "True", "Core", "Prime", "Elite", "Grand", "Super", "Ultra", "Max",
    "Plus", "Live", "Style", "Trend", "Eco", "Bio", "Natural", "Simple", "Clean",
    "Soft", "Luxe", "Royal", "First", "One", "Well", "Fit", "Cool", "Mega",
]


def _apply_category_modifiers(title: str, category: str) -> str:
    """상품카테고리별 수식어를 제목에 랜덤 조합하여 추가"""
    spec = _get_category_modifier_spec(category)
    return _apply_modifier_spec(title, *spec)


def _get_category_modifier_spec(category: str, fixed_sep: Optional[str] = None) -> Tuple[str, str, bool]:
    """카테고리에 대한 수식어·구분자·앞/뒤 위치를 한 번만 결정해 반환. fixed_sep이 있으면 구분자 통일."""
    cat = (category or "").strip()
    modifiers = _DEFAULT_MODIFIERS
    for rule in _CATEGORY_MODIFIERS:
        if any(k in cat for k in rule["keywords"]):
            modifiers = rule["modifiers"]
            break
    modifier = random.choice(modifiers)
    sep = fixed_sep if fixed_sep is not None else (" " if random.random() < 0.5 else random.choice((", ", "_", " / ")))
    at_front = random.random() < 0.5
    return (modifier, sep, at_front)


def _apply_modifier_spec(title: str, modifier: str, sep: str, at_front: bool) -> str:
    """이미 정해진 수식어·구분자·위치를 제목에 적용"""
    if not title or not isinstance(title, str):
        return title or ""
    return f"{modifier}{sep}{title}" if at_front else f"{title}{sep}{modifier}"


def _generate_randomized_title(product_name: str, sep: Optional[str] = None) -> str:
    """
    원본 product_name을 특수문자 및 공백으로 split → array 반환 후 랜덤 셔플 → join
    sep이 주어지면 동일 구분자로 통일(등록/노출/제품명 공백·특수문자 동일), 없으면 구간별 랜덤
    """
    if not product_name or not isinstance(product_name, str):
        return product_name or ""
    # 특수문자 및 공백으로 split (한글·영문·숫자 외 구분)
    parts = re.split(r'[\s\W_]+', product_name)
    parts = [p.strip() for p in parts if p and p.strip()]
    if not parts:
        return product_name.strip()
    random.shuffle(parts)
    if sep is not None:
        return (sep.join(parts))
    def pick_sep():
        return " " if random.random() < 0.5 else random.choice((", ", "_", " / "))
    return "".join(parts[i] + pick_sep() for i in range(len(parts) - 1)) + parts[-1]


def _parse_product_notice(product: CrawledProduct) -> Dict[str, str]:
    """도매꾹 ProductNotice JSON을 파싱해 키→값 딕셔너리로 반환"""
    raw = getattr(product, "ProductNotice", None)
    if not raw:
        return {}
    try:
        if isinstance(raw, str):
            data = json.loads(raw) if raw.strip().startswith("{") else {}
        else:
            data = raw if isinstance(raw, dict) else {}
        return {k.strip(): (v or "").strip() for k, v in (data or {}).items() if v}
    except Exception:
        return {}


def _get_cert_content_from_product_info(product: CrawledProduct) -> Optional[str]:
    """ProductInfo.safety_cert_details 또는 인증정보에서 인증 문자열 생성. 상품 자동등록 시 인증정보 fallback용"""
    raw = getattr(product, "ProductInfo", None)
    if not raw:
        return None
    try:
        data = json.loads(raw) if isinstance(raw, str) and raw.strip().startswith("{") else (raw if isinstance(raw, dict) else None)
        if not data or not isinstance(data, dict):
            return None
        # safety_cert_details 우선 (safetykorea 수집 데이터)
        details = data.get("safety_cert_details") or []
        if details and isinstance(details, list):
            parts = []
            for d in details:
                if isinstance(d, dict):
                    cert_num = d.get("certNum") or d.get("인증번호", "")
                    cert_type = d.get("인증구분") or d.get("제품분류코드", "")
                    if cert_type and cert_num:
                        parts.append(f"{cert_type}: {cert_num}")
                    elif cert_num:
                        parts.append(cert_num)
            if parts:
                return " / ".join(parts)
        # product_info 인증정보 fallback
        cert_str = data.get("인증정보")
        if cert_str and isinstance(cert_str, str):
            # "자세히보기 >" 등 정리
            s = cert_str.replace("자세히보기", "").replace(">", "").strip()
            if s and s != "상세정보 별도표기":
                return s[:500]
    except Exception:
        pass
    return None


def _get_notice_content_from_domaekkuk(detail_name: str, product_notice: Dict[str, str], product: Optional[CrawledProduct] = None) -> Optional[str]:
    """쿠팡 고시 항목명(detail_name)에 대응하는 도매꾹 고시 값을 반환. 없으면 None. 인증/허가 항목은 ProductInfo.safety_cert_details fallback"""
    if not detail_name:
        return None
    # 쿠팡 detail_name → 도매꾹에서 찾을 키 후보 (순서대로 시도)
    key_candidates = []
    is_cert_detail = "인증" in detail_name or "허가" in detail_name or "KC" in detail_name
    if "제조국" in detail_name or "원산지" in detail_name:
        key_candidates = ["제조국 또는 원산지", "제조국", "원산지"]
    elif "제조자" in detail_name or "수입자" in detail_name:
        key_candidates = ["제조자 및 수입자", "제조자", "수입자", "제조사"]
    elif "품명" in detail_name or "모델명" in detail_name:
        key_candidates = ["품명 및 모델명", "품명", "모델명"]
    elif "A/S" in detail_name or "전화번호" in detail_name or "소비자상담" in detail_name:
        key_candidates = ["A/S 책임자와 전화번호 또는 소비자상담 관련 전화번호", "A/S 책임자와 전화번호", "소비자상담 관련 전화번호", "A/S 전화번호"]
    elif is_cert_detail:
        key_candidates = ["법에 의한 인증·허가 등을 받았음을 확인할 수 있는 경우 그에 대한 사항", "인증", "허가"]
    else:
        key_candidates = [detail_name]
    # ProductNotice에서 먼저 찾기
    if product_notice:
        for key in key_candidates:
            if key in product_notice and product_notice[key]:
                val = (product_notice[key] or "").strip()
                if val and val != "상세정보 별도표기":
                    return product_notice[key]
        for k, v in product_notice.items():
            if v and (detail_name in k or k in detail_name):
                val = (v or "").strip()
                if val and val != "상세정보 별도표기":
                    return v
    # 인증/허가 항목: ProductInfo.safety_cert_details fallback (상품 자동등록 시 사용)
    if is_cert_detail and product:
        cert_content = _get_cert_content_from_product_info(product)
        if cert_content:
            return cert_content
    return None


async def _apply_outbound_return_from_api(
    coupang_product_data: Dict[str, Any],
    marketplace_setting: Any,
    vendor_id: str,
    vendor_user_id: Optional[str],
    log_prefix: str = "[상품등록]",
) -> None:
    """출고지·반품센터 API에서 0번째 항목을 조회해 coupang_product_data에 적용"""
    marketplace_url = os.getenv("MARKETPLACE_SERVICE_URL", "http://localhost:8000")
    coupang_headers = {
        "X-Coupang-Access-Key": marketplace_setting.ApiKey,
        "X-Coupang-Secret-Key": marketplace_setting.ApiSecret,
        "X-Coupang-Vendor-Id": vendor_id,
        "X-Coupang-Vendor-User-Id": vendor_user_id or "",
    }
    try:
        async with httpx.AsyncClient(timeout=30.0) as http_client:
            # 출고지 목록 조회 → 0번째 코드 적용
            outbound_resp = await http_client.get(
                f"{marketplace_url}/api/coupang/outbound-shipping-centers",
                headers=coupang_headers,
                params={"page_num": 1, "page_size": 50},
            )
            if outbound_resp.status_code == 200:
                ob_data = outbound_resp.json()
                # marketplace: {"success": true, "data": <coupang_raw>}, coupang: {"content": [...], "pagination": {...}}
                data_val = (ob_data.get("data") if isinstance(ob_data, dict) else ob_data) or {}
                items = (
                    data_val.get("content")  # 쿠팡 공식: content (문서 기준)
                    or data_val.get("dataList")
                    or data_val.get("data")
                    or data_val.get("contents")
                    or (data_val if isinstance(data_val, list) else [])
                )
                if isinstance(items, list) and len(items) > 0:
                    first_ob = items[0]
                    code = (
                        first_ob.get("outboundShippingPlaceCode")
                        or first_ob.get("outbound_shipping_place_code")
                        or first_ob.get("placeCode")
                        or first_ob.get("code")
                    )
                    if code is not None:
                        coupang_product_data["outboundShippingPlaceCode"] = str(code)
                        logger.info(f"{log_prefix} 출고지 0번 적용: {code}")

            # 반품센터 목록 조회 → 0번째 코드 적용 (vendor_user_id 필요)
            if vendor_user_id:
                return_resp = await http_client.get(
                    f"{marketplace_url}/api/coupang/return-centers",
                    headers=coupang_headers,
                    params={"page_num": 1, "page_size": 50},
                )
                if return_resp.status_code == 200:
                    ret_data = return_resp.json()
                    ret_val = (ret_data.get("data") if isinstance(ret_data, dict) else ret_data) or {}
                    # 반품지: {"code":200,"data":{"content":[...],"pagination":{}}}
                    inner = ret_val.get("data") if isinstance(ret_val.get("data"), dict) else {}
                    ret_items = (
                        inner.get("content")
                        or ret_val.get("content")
                        or ret_val.get("dataList")
                        or ret_val.get("data")
                        or ret_val.get("contents")
                        or (ret_val if isinstance(ret_val, list) else [])
                    )
                    if isinstance(ret_items, list) and len(ret_items) > 0:
                        first_ret = ret_items[0]
                        ret_code = (
                            first_ret.get("returnCenterCode")
                            or first_ret.get("return_center_code")
                            or first_ret.get("code")
                        )
                        if ret_code is not None:
                            coupang_product_data["returnCenterCode"] = str(ret_code)
                            logger.info(f"{log_prefix} 반품센터 0번 적용: {ret_code}")
    except Exception as shp_err:
        logger.warning(f"{log_prefix} 출고지/반품센터 조회 실패 (기본값 유지): {shp_err}")


def _extract_sale_price_from_coupang_data(data: Optional[Dict[str, Any]]) -> Optional[float]:
    """쿠팡 API 요청/응답 dict에서 items[0].salePrice 추출. SalePrice 컬럼 캐시용."""
    if not data or not isinstance(data, dict):
        return None
    items_list = data.get("items")
    if not items_list or not isinstance(items_list, list) or len(items_list) == 0:
        return None
    first = items_list[0]
    if not isinstance(first, dict):
        return None
    sp = first.get("salePrice")
    if sp is None:
        return None
    try:
        return float(sp)
    except (TypeError, ValueError):
        return None


async def _regenerate_coupang_api_request_message_if_empty(
    registered_product: RegisteredProduct,
    db: Session,
    log_prefix: str = "[상품등록확인]",
) -> None:
    """ApiRequestMessage가 비어 있을 때(동기화 등으로 비워진 경우) 쿠팡 API 요청 메시지를 재생성해 DB에 저장."""
    if registered_product.ApiRequestMessage:
        return
    marketplace_setting = registered_product.MarketplaceSetting
    if not marketplace_setting or (marketplace_setting.MarketplaceSite and marketplace_setting.MarketplaceSite.MarketplaceType != "Coupang"):
        return
    product = registered_product.Product
    if not product:
        return
    upload_options = None
    if registered_product.UploadOptions:
        try:
            upload_options = json.loads(registered_product.UploadOptions)
        except Exception:
            pass
    coupang_product_data = _convert_to_coupang_product_data(product, upload_options, db=db)
    vendor_id = None
    if marketplace_setting.UserConfiguration:
        try:
            config = json.loads(marketplace_setting.UserConfiguration)
            vendor_id = config.get("vendor_id") or config.get("vendorId") or config.get("company_code")
        except Exception:
            pass
    if not vendor_id:
        vendor_id = "A00012345"
    coupang_product_data["vendorId"] = vendor_id
    vendor_user_id = marketplace_setting.VendorUserId
    if not vendor_user_id and marketplace_setting.UserConfiguration:
        try:
            config = json.loads(marketplace_setting.UserConfiguration)
            vendor_user_id = config.get("vendor_user_id") or config.get("vendorUserId")
        except Exception:
            pass
    if vendor_user_id:
        coupang_product_data["vendorUserId"] = vendor_user_id
    current_cat_code = coupang_product_data.get("displayCategoryCode")
    if not current_cat_code or current_cat_code == 0:
        try:
            marketplace_url = os.getenv("MARKETPLACE_SERVICE_URL", "http://localhost:8000")
            original_product_name = coupang_product_data.get("sellerProductName", "상품명")
            cleaned_product_name = _remove_store_name_from_title(original_product_name, db)
            coupang_api_path = "v2/providers/openapi/apis/api/v1/categorization/predict"
            async with httpx.AsyncClient(timeout=30.0) as http_client:
                request_url = f"{marketplace_url}/api/marketplace/proxy/{coupang_api_path}"
                request_headers = {
                    "X-Coupang-Access-Key": marketplace_setting.ApiKey,
                    "X-Coupang-Secret-Key": marketplace_setting.ApiSecret,
                    "X-Coupang-Vendor-Id": vendor_id,
                    "X-Coupang-Vendor-User-Id": vendor_user_id or "",
                    "Content-Type": "application/json",
                }
                category_response = await http_client.post(
                    request_url,
                    headers=request_headers,
                    json={"productName": cleaned_product_name},
                )
                if category_response.status_code == 200:
                    category_result = category_response.json()
                    data = category_result.get("data")
                    if data:
                        if isinstance(data, dict):
                            category_code = data.get("predictedCategoryId") or data.get("displayCategoryCode")
                            if category_code:
                                coupang_product_data["displayCategoryCode"] = int(category_code)
                        elif isinstance(data, list) and len(data) > 0:
                            first_item = data[0]
                            category_code = first_item.get("predictedCategoryId") or first_item.get("displayCategoryCode")
                            if category_code:
                                coupang_product_data["displayCategoryCode"] = int(category_code)
                else:
                    coupang_product_data["displayCategoryCode"] = 0
        except Exception as cat_error:
            logger.warning(f"{log_prefix} 카테고리 추천 예외: {cat_error}")
            coupang_product_data["displayCategoryCode"] = 0
    await _apply_outbound_return_from_api(
        coupang_product_data=coupang_product_data,
        marketplace_setting=marketplace_setting,
        vendor_id=vendor_id,
        vendor_user_id=vendor_user_id,
        log_prefix=log_prefix,
    )
    registered_product.ApiRequestMessage = json.dumps(coupang_product_data, ensure_ascii=False, indent=2)
    sp = _extract_sale_price_from_coupang_data(coupang_product_data)
    if sp is not None:
        registered_product.SalePrice = sp
    db.commit()
    db.refresh(registered_product)
    logger.info(f"{log_prefix} ApiRequestMessage 재생성 및 저장 완료 (ID: {registered_product.Id})")


def _apply_pricing_policy(cost: float) -> tuple:
    """
    원가(cost)에 가격정책 적용 → (sale_price, original_price).
    프론트 pricingPolicy와 동일: 실효수수료율, 마진/최소이익, 부대비용·배송비, 라운딩.
    상품자동등록 등 upload_options 없을 때 사용.
    """
    import math
    r_cat, r_pay = 0.15, 0.029
    vat_mult = 1.1
    margin_rate = 0.2
    min_profit = 1000
    other_costs = 500
    shipping_cost = 3000
    round_unit = 100
    r = (r_cat + r_pay) * vat_mult
    net_rate = 1 - r
    A = other_costs + shipping_cost
    P = max(cost * margin_rate, min_profit)
    raw_sale = (cost + A + P) / net_rate
    sale_price = int(math.ceil(raw_sale / round_unit) * round_unit)
    orig_raw = sale_price * 1.2
    original_price = int(math.ceil(orig_raw / round_unit) * round_unit)
    return sale_price, original_price


def _convert_to_coupang_product_data(product: CrawledProduct, upload_options: Optional[Dict[str, Any]], category_meta: Optional[Dict[str, Any]] = None, db: Session = None) -> Dict[str, Any]:
    """크롤링된 상품 데이터를 쿠팡 API 형식으로 변환. 도매꾹 ProductNotice·OptionInfo·StockQuantity 반영"""
    from datetime import datetime, timedelta
    
    logger.info(f"[_convert_to_coupang_product_data] ========== 시작 ==========")
    logger.info(f"[_convert_to_coupang_product_data] upload_options: {upload_options}")
    logger.info(f"[_convert_to_coupang_product_data] product.ProductName: {product.ProductName}")
    logger.info(f"[_convert_to_coupang_product_data] product.Category: {product.Category}")
    logger.info(f"[_convert_to_coupang_product_data] category_meta 제공 여부: {category_meta is not None}")
    
    # upload_options에서 정보 추출
    upload_opts = upload_options or {}
    product_name = upload_opts.get('product_name') or product.ProductName

    # 옵션과 중복된 단어 제거 (180g, 250g 등)
    _opt_list = []
    _raw_opt = getattr(product, "OptionInfo", None)
    if _raw_opt:
        try:
            if isinstance(_raw_opt, str):
                _opt_list = json.loads(_raw_opt) if _raw_opt.strip().startswith("[") else []
            elif isinstance(_raw_opt, list):
                _opt_list = _raw_opt
        except Exception:
            pass
    if _opt_list:
        _before = product_name
        product_name = _remove_option_duplicate_words(product_name, _opt_list)
        if _before != product_name:
            logger.info(f"[_convert_to_coupang_product_data] 옵션 중복 제거: '{_before}' → '{product_name}'")

    # 용량 정보 제거 (180g, 250g 등 - 옵션 유무와 관계없이)
    _before_cap = product_name
    product_name = _remove_capacity_patterns(product_name)
    if _before_cap != product_name:
        logger.info(f"[_convert_to_coupang_product_data] 용량 제거: '{_before_cap}' → '{product_name}'")
    
    # 상호명 제거 로직 적용
    original_product_name = product_name
    product_name = _remove_store_name_from_title(product_name, db)
    if original_product_name != product_name:
        logger.info(f"[_convert_to_coupang_product_data] 상호명 제거: '{original_product_name}' → '{product_name}'")

    # 제목 생성 로직: 구분자 1종으로 통일 후 등록/노출/제품명 동일 적용
    category = upload_opts.get('category') or product.Category or '기타'
    _title_sep = random.choice([" ", ", ", "_", " / "])
    generated_title = _generate_randomized_title(product_name, _title_sep)
    _modifier_spec = _get_category_modifier_spec(category, fixed_sep=_title_sep)
    generated_title = _apply_modifier_spec(generated_title, *_modifier_spec)
    
    raw_price = upload_opts.get('price') or (float(product.Price) if product.Price else None) or 10000
    price = float(raw_price)
    # 가격정책 적용된 salePrice/originalPrice가 있으면 사용 (자동등록 시 프론트에서 calculateSellingPrice 적용)
    sale_price = None
    original_price = None
    if upload_opts.get('salePrice') is not None:
        try:
            sale_price = int(upload_opts['salePrice'])
        except (TypeError, ValueError):
            pass
    if upload_opts.get('originalPrice') is not None:
        try:
            original_price = int(upload_opts['originalPrice'])
        except (TypeError, ValueError):
            pass
    pricing_items = upload_opts.get('pricing_items')  # 옵션별 가격정책 적용 결과 [{salePrice, originalPrice}, ...]
    if sale_price is None or original_price is None:
        # upload_options 없을 때(상품자동등록 등) 가격정책 적용 (프론트 pricingPolicy와 동일)
        policy_sale, policy_orig = _apply_pricing_policy(price)
        if sale_price is None:
            sale_price = policy_sale
        if original_price is None:
            original_price = policy_orig
    image_urls_str = upload_opts.get('image_urls') or upload_opts.get('product_image_url') or product.ImageUrls or ''
    
    # 카테고리 코드 추출 (upload_options에서 직접 지정하거나, 기본값 사용)
    display_category_code = upload_opts.get('display_category_code') or upload_opts.get('displayCategoryCode') or 0
    logger.info(f"[_convert_to_coupang_product_data] display_category_code 추출: {display_category_code}")
    logger.info(f"[_convert_to_coupang_product_data] upload_opts.get('display_category_code'): {upload_opts.get('display_category_code')}")
    logger.info(f"[_convert_to_coupang_product_data] upload_opts.get('displayCategoryCode'): {upload_opts.get('displayCategoryCode')}")
    
    # 이미지 URL 파싱 (쉼표 구분, JSON 배열, 단일 URL 지원)
    image_urls = []
    if image_urls_str:
        try:
            if isinstance(image_urls_str, str):
                s = image_urls_str.strip()
                if s.startswith("["):
                    image_urls = json.loads(s)
                else:
                    # 쉼표 구분 또는 단일 URL
                    image_urls = [u.strip() for u in s.split(",") if u.strip()]
                    if not image_urls:
                        image_urls = [s]
            elif isinstance(image_urls_str, list):
                image_urls = [u for u in image_urls_str if u]
        except Exception:
            image_urls = [image_urls_str] if image_urls_str else []
    # ProductImageUrl fallback (단일 대표 이미지)
    if not image_urls and getattr(product, "ProductImageUrl", None):
        purl = (product.ProductImageUrl or "").strip()
        if purl and (purl.startswith("http://") or purl.startswith("https://")):
            image_urls = [purl]
    
    # 판매 기간 설정
    sale_started_at = datetime.now().strftime("%Y-%m-%dT00:00:00")
    sale_ended_at = (datetime.now() + timedelta(days=365*10)).strftime("%Y-%m-%dT23:59:59")
    
    # 브랜드: 영어 + 한글(적용 수식어) 조합, 3글자 이상
    korean_part = (_modifier_spec[0] or "").strip()
    english_part = random.choice(_BRAND_ENGLISH_PARTS)
    brand = (english_part + korean_part)[:50]
    if len(brand) < 3:
        brand = "기본브랜드"

    # 브랜드를 등록·노출·제품명에 적용 (프론트와 동일: 맨앞/맨뒤 + 구분자)
    # 브랜드에 포함된 한글이 base_name에 중복되면 제거 (예: Core따뜻한 + "따뜻한, 가을..." → "따뜻한" 제거)
    def _remove_brand_overlap_from_name(brand_val: str, base_name: str, sep: str) -> str:
        if not brand_val or not (base_name or "").strip():
            return (base_name or "").strip()
        korean_in_brand = set(re.findall(r'[가-힣]+', brand_val))
        if not korean_in_brand:
            return (base_name or "").strip()
        sep_pat = r'[\s,_/]+'
        tokens = [t.strip() for t in re.split(sep_pat, base_name) if t.strip()]
        filtered = [t for t in tokens if t not in korean_in_brand]
        return sep.join(filtered) if filtered else (base_name or "").strip()

    def _apply_brand_to_name(brand_val: str, base_name: str) -> str:
        if not brand_val or not (base_name or "").strip():
            return brand_val or (base_name or "").strip()
        sep = _title_sep
        at_front = random.random() < 0.5
        n = _remove_brand_overlap_from_name(brand_val, (base_name or "").strip(), sep)
        if not n:
            return brand_val
        return f"{brand_val}{sep}{n}" if at_front else f"{n}{sep}{brand_val}"

    name_with_brand = _apply_brand_to_name(brand, generated_title)
    
    # 도매꾹 OptionInfo·StockQuantity 반영: 옵션별 items[] 또는 단일 item + 재고
    option_info_list = []
    raw_option = getattr(product, "OptionInfo", None)
    if raw_option:
        try:
            if isinstance(raw_option, str):
                option_info_list = json.loads(raw_option) if raw_option.strip().startswith("[") else []
            elif isinstance(raw_option, list):
                option_info_list = raw_option
        except Exception:
            option_info_list = []
    
    stock_quantity = getattr(product, "StockQuantity", None)
    try:
        stock_quantity = int(stock_quantity) if stock_quantity is not None else None
    except (TypeError, ValueError):
        stock_quantity = None
    
    _MAX_BUY_COUNT = 99999  # 재고수량(판매가능수량) 최대값
    default_max_buy = min(stock_quantity, _MAX_BUY_COUNT) if stock_quantity is not None and stock_quantity > 0 else min(999, _MAX_BUY_COUNT)
    
    if option_info_list and len(option_info_list) > 0:
        # 옵션명 수식어: 상품당 한 번만 결정, 제목과 동일 구분자 사용
        option_modifier_spec = _get_category_modifier_spec(category, fixed_sep=_title_sep)
        items = []
        for idx, opt in enumerate(option_info_list):
            opt_text = (opt.get("text") or opt.get("itemName") or "").strip()
            raw_for_opt = opt_text if opt_text else product_name
            opt_name = _apply_modifier_spec(raw_for_opt.strip(), *option_modifier_spec)[:100]
            add_price = 0
            if opt.get("additional_price") is not None:
                try:
                    add_price = int(opt["additional_price"])
                except (TypeError, ValueError):
                    add_price = 0
            opt_stock = opt.get("stock")
            if opt_stock is not None:
                try:
                    opt_stock = int(opt_stock)
                except (TypeError, ValueError):
                    opt_stock = default_max_buy
            else:
                opt_stock = default_max_buy
            # 가격정책 적용된 pricing_items가 있으면 사용, 없으면 옵션 원가(price+add_price)에 가격정책 적용
            if pricing_items and isinstance(pricing_items, list) and idx < len(pricing_items):
                pi = pricing_items[idx]
                if isinstance(pi, dict) and pi.get("salePrice") is not None and pi.get("originalPrice") is not None:
                    item_price = int(pi["salePrice"])
                    item_orig = int(pi["originalPrice"])
                else:
                    opt_cost = price + add_price
                    item_price, item_orig = _apply_pricing_policy(opt_cost)
            else:
                opt_cost = price + add_price
                item_price, item_orig = _apply_pricing_policy(opt_cost)
            items.append({
                "itemName": opt_name,
                "originalPrice": item_orig,
                "salePrice": item_price,
                "maximumBuyCount": min(opt_stock, 99999),
                "maximumBuyForPerson": 0,
                "maximumBuyForPersonPeriod": 1,
                "outboundShippingTimeDay": 1,
                "unitCount": 1,
                "adultOnly": "EVERYONE",
                "taxType": "TAX",
                "parallelImported": "NOT_PARALLEL_IMPORTED",
                "overseasPurchased": "NOT_OVERSEAS_PURCHASED",
                "pccNeeded": False,
                "emptyBarcode": True,
                "emptyBarcodeReason": "상품확인불가_바코드없음사유",
                "offerCondition": "NEW",
            })
        # 쿠팡 API: 카테고리당 최대 3개 옵션만 허용 (초과 시 앞 3개만 사용)
        if len(items) > 3:
            items = items[:3]
        if not items:
            items = [{
                "itemName": generated_title[:100],
                "originalPrice": original_price,
                "salePrice": sale_price,
                "maximumBuyCount": default_max_buy,
                "maximumBuyForPerson": 0,
                "maximumBuyForPersonPeriod": 1,
                "outboundShippingTimeDay": 1,
                "unitCount": 1,
                "adultOnly": "EVERYONE",
                "taxType": "TAX",
                "parallelImported": "NOT_PARALLEL_IMPORTED",
                "overseasPurchased": "NOT_OVERSEAS_PURCHASED",
                "pccNeeded": False,
                "emptyBarcode": True,
                "emptyBarcodeReason": "상품확인불가_바코드없음사유",
                "offerCondition": "NEW",
            }]
    else:
        items = [{
            "itemName": generated_title[:100],
            "originalPrice": original_price,
            "salePrice": sale_price,
            "maximumBuyCount": default_max_buy,
            "maximumBuyForPerson": 0,
            "maximumBuyForPersonPeriod": 1,
            "outboundShippingTimeDay": 1,
            "unitCount": 1,
            "adultOnly": "EVERYONE",
            "taxType": "TAX",
            "parallelImported": "NOT_PARALLEL_IMPORTED",
            "overseasPurchased": "NOT_OVERSEAS_PURCHASED",
            "pccNeeded": False,
            "emptyBarcode": True,
            "emptyBarcodeReason": "상품확인불가_바코드없음사유",
            "offerCondition": "NEW",
        }]
    
    # 상품 데이터 구성 (등록·노출·제품명에 브랜드 적용)
    coupang_data = {
        "displayCategoryCode": display_category_code,  # upload_options에서 지정 또는 0
        "sellerProductName": name_with_brand[:200],
        "vendorId": "",  # vendor_id는 API 호출 시 설정
        "saleStartedAt": sale_started_at,
        "saleEndedAt": sale_ended_at,
        "displayProductName": name_with_brand[:200],
        "brand": None,  # 브랜드 필드는 None 전송, 상품명에는 브랜드 반영(name_with_brand)
        "generalProductName": name_with_brand[:100],
        "productGroup": category or "기타",
        "deliveryMethod": "SEQUENCIAL",
        "deliveryCompanyCode": "KGB",
        "deliveryChargeType": "FREE",
        "deliveryCharge": 0,
        "freeShipOverAmount": 0,
        "deliveryChargeOnReturn": 2500,
        "remoteAreaDeliverable": "N",
        "unionDeliveryType": "UNION_DELIVERY",
        "returnCenterCode": "1000274592",  # 기본 반품지 코드
        "returnChargeName": "반품지_1",
        "companyContactNumber": "02-1234-5678",
        "returnZipCode": "135-090",
        "returnAddress": "서울특별시강남구삼성동",
        "returnAddressDetail": "테스트주소지",
        "returnCharge": 2500,
        "returnChargeVendor": "N",
        "afterServiceInformation": "A/S 안내 1234-1234",
        "afterServiceContactNumber": "1577-7011",
        "outboundShippingPlaceCode": "74010",  # 기본 출고지 코드
        "vendorUserId": "",
        "requested": True,  # 상품자동등록 시 기본 승인요청(true)
        "items": items,
        "manufacture": brand[:50] if brand else "기본제조사",
        "extraInfoMessage": "",
        "bundleInfo": {"bundleType": "SINGLE"},
    }

    # 상품 상세설명 (ProductInfo from AS_Products) - 제조사/브랜드 일치 적용
    # 쿠팡 API: contents 필수, contentDetails에 최소 1개 이상의 유효한 content 필요
    # ProductInfo가 JSON({"원산지":"...","모델명":"..."}) 형태면 HTML 테이블로 변환
    manufacture_val = brand[:50] if brand else "기본제조사"

    def _escape_html(t: str) -> str:
        if not t:
            return ""
        return (str(t)
            .replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
            .replace('"', "&quot;").replace("'", "&#39;"))

    def _format_product_info_html(raw: str) -> str:
        if not raw or not isinstance(raw, str):
            return "<div>상세페이지 참조</div>"
        s = raw.strip()[:50000]
        if not s or len(s) < 2:
            return "<div>상세페이지 참조</div>"
        # JSON 객체 형태 감지
        if (s.startswith("{") and s.endswith("}")) or (s.startswith("[") and s.endswith("]")):
            try:
                data = json.loads(s)
                def _row(k: str, v: Any) -> str:
                    key_str = str(k or "")
                    if "제조사" in key_str or "제조자" in key_str or "제조판매업자" in key_str:
                        v = manufacture_val
                    val = str(v).strip() if v is not None else ""
                    if not val:
                        return ""
                    return f"<tr><th>{_escape_html(key_str)}</th><td>{_escape_html(val)}</td></tr>"

                if isinstance(data, dict) and data:
                    rows = [r for k, v in data.items() if (r := _row(k, v))]
                    if rows:
                        return "<div style='margin-bottom:16px;'><h4 style='margin:0 0 8px;'>상품 상세정보</h4>" + f"<table border='1' cellpadding='8' cellspacing='0' style='border-collapse:collapse;width:100%;max-width:600px;'><tbody>{''.join(rows)}</tbody></table></div>"
                elif isinstance(data, list) and data and isinstance(data[0], dict):
                    rows = []
                    for item in data[:20]:
                        if isinstance(item, dict):
                            for k, v in item.items():
                                r = _row(k, v)
                                if r:
                                    rows.append(r)
                    if rows:
                        return "<div style='margin-bottom:16px;'><h4 style='margin:0 0 8px;'>상품 상세정보</h4>" + f"<table border='1' cellpadding='8' cellspacing='0' style='border-collapse:collapse;width:100%;max-width:600px;'><tbody>{''.join(rows)}</tbody></table></div>"
            except (json.JSONDecodeError, TypeError):
                pass
        # HTML 미포함 텍스트
        if "<" not in s and ">" not in s:
            return f"<div style='white-space:pre-wrap;'>{_escape_html(s)}</div>"
        return s

    product_info = getattr(product, "ProductInfo", None) or upload_opts.get("product_info") or ""
    if product_info and not isinstance(product_info, str):
        product_info = str(product_info)
    default_content_html = _format_product_info_html(product_info or "")

    # 이미지·상세설명·고시정보를 각 item에 추가 (쿠팡 API: items[].images, items[].contents, items[].notices)
    # 쿠팡 API: 업체이미지경로(vendorPath) 최대 200자 (VENDOR_PATH_MAX_LEN)
    item_images = []
    if image_urls and len(image_urls) > 0:
        for i, url in enumerate(image_urls[:10]):
            u = (url if isinstance(url, str) and (url.startswith("http://") or url.startswith("https://")) else str(url)).strip()
            if not u:
                continue
            if len(u) > VENDOR_PATH_MAX_LEN:
                logger.warning(f"[상품등록] 이미지 URL이 업체이미지경로 최대 길이({VENDOR_PATH_MAX_LEN}자)를 초과하여 제외: {len(u)}자")
                continue
            item_images.append({
                "imageOrder": len(item_images),
                "imageType": "REPRESENTATION" if len(item_images) == 0 else "DETAIL",
                "vendorPath": u,
            })
    if not item_images and getattr(product, "ProductImageUrl", None):
        purl = (product.ProductImageUrl or "").strip()
        if purl and (purl.startswith("http://") or purl.startswith("https://")) and len(purl) <= VENDOR_PATH_MAX_LEN:
            item_images = [{"imageOrder": 0, "imageType": "REPRESENTATION", "vendorPath": purl}]
        elif purl and len(purl) > VENDOR_PATH_MAX_LEN:
            logger.warning(f"[상품등록] 대표 이미지 URL이 업체이미지경로 최대 길이({VENDOR_PATH_MAX_LEN}자)를 초과: {len(purl)}자")
    # contentDetails: 상세 텍스트 (필수) + 옵션 아이템 이미지 - 쿠팡 API "상세설명이 없음" 방지
    default_content_details = []
    img_tags = ""
    for im in item_images:
        url = im.get("vendorPath") or im.get("cdnPath") or ""
        if url and isinstance(url, str) and (url.startswith("http://") or url.startswith("https://")):
            img_tags += f"<div style='margin:10px 0;'><img src='{url}' alt='상품이미지' style='max-width:100%;height:auto;' /></div>"
    parts = [default_content_html]
    if img_tags:
        parts.append("<div style='margin-top:20px;'><h4 style='margin:16px 0 8px;'>상품 이미지</h4></div>")
        parts.append(img_tags)
    combined_html = "".join(parts)[:50000]
    default_content_details.append({"content": combined_html, "detailType": "TEXT"})
    default_contents = [{"contentsType": "TEXT", "contentDetails": default_content_details}]

    # 검색어 태그: 도매꾹 Keyword → 최대 20개, 각 20자 (쿠팡 searchTags)
    search_tags = _build_search_tags_from_keyword(getattr(product, "Keyword", None) or upload_opts.get("keyword"))
    if len(search_tags) < SEARCH_TAGS_MAX_COUNT and product_name:
        seen = set(search_tags)
        for word in re.split(r"[\s,/]+", product_name):
            if len(search_tags) >= SEARCH_TAGS_MAX_COUNT:
                break
            w = "".join(c for c in word if c.isalnum() or c.isspace() or c in _SEARCH_TAG_ALLOWED_SPECIAL).strip()[:SEARCH_TAG_MAX_LEN]
            if w and w not in seen:
                seen.add(w)
                search_tags.append(w)
    for idx, it in enumerate(coupang_data["items"]):
        it.setdefault("images", item_images)
        it.setdefault("contents", default_contents)
        it.setdefault("searchTags", search_tags)

    # 고시정보 자동 생성 (카테고리 메타 정보가 있는 경우)
    logger.info(f"[_convert_to_coupang_product_data] ========== 고시정보 자동 생성 체크 ==========")
    logger.info(f"[_convert_to_coupang_product_data] category_meta 제공 여부: {category_meta is not None}")
    
    if category_meta:
        logger.info(f"[_convert_to_coupang_product_data] category_meta 타입: {type(category_meta)}")
        if isinstance(category_meta, dict):
            logger.info(f"[_convert_to_coupang_product_data] category_meta 키 목록: {list(category_meta.keys())}")
        notice_categories = category_meta.get("noticeCategories")
        logger.info(f"[_convert_to_coupang_product_data] noticeCategories 존재 여부: {notice_categories is not None}")
        logger.info(f"[_convert_to_coupang_product_data] noticeCategories 타입: {type(notice_categories)}")
    
    # 도매꾹 ProductNotice 파싱 (고시·A/S 등에 우선 사용)
    product_notice_dict = _parse_product_notice(product)
    if product_notice_dict:
        logger.info(f"[_convert_to_coupang_product_data] 도매꾹 ProductNotice 항목 수: {len(product_notice_dict)}")
        a_s_phone = (
            product_notice_dict.get("A/S 책임자와 전화번호 또는 소비자상담 관련 전화번호")
            or product_notice_dict.get("A/S 책임자와 전화번호")
            or product_notice_dict.get("소비자상담 관련 전화번호")
        )
        if a_s_phone:
            coupang_data["afterServiceContactNumber"] = a_s_phone[:50]
            coupang_data["afterServiceInformation"] = f"A/S 안내 {a_s_phone[:30]}"
    
    if category_meta and category_meta.get("noticeCategories"):
        logger.info(f"[_convert_to_coupang_product_data] 고시정보 자동 생성 시작")
        notices = []
        notice_categories = category_meta.get("noticeCategories", [])
        
        if isinstance(notice_categories, list):
            logger.info(f"[_convert_to_coupang_product_data] noticeCategories 개수: {len(notice_categories)}")
            for idx, notice_cat in enumerate(notice_categories):
                logger.info(f"[_convert_to_coupang_product_data] 고시 카테고리 [{idx}]: {notice_cat.get('noticeCategoryName')}")
        
        # 쿠팡 API: 아이템당 하나의 고시 카테고리만 허용 (4 subschemas matched instead of one 방지) → 첫 번째만 사용
        if isinstance(notice_categories, list) and len(notice_categories) > 1:
            notice_categories = notice_categories[:1]
            logger.info(f"[_convert_to_coupang_product_data] 고시 카테고리 1개만 사용(첫 번째): {notice_categories[0].get('noticeCategoryName') if notice_categories else ''}")
        
        # 선택된 고시 카테고리(첫 번째)에 대해서만 notices 생성
        for notice_cat in (notice_categories or []):
            notice_category_name = notice_cat.get("noticeCategoryName", "")
            logger.info(f"[_convert_to_coupang_product_data] 고시 카테고리 처리: {notice_category_name}")
            
            # 필수 항목: 도매꾹 ProductNotice 값 우선, 없으면 기존 로직
            detail_names = notice_cat.get("noticeCategoryDetailNames", [])
            for detail_idx, detail in enumerate(detail_names):
                is_required = detail.get("required") == "MANDATORY"
                detail_name = detail.get("noticeCategoryDetailName", "")
                logger.info(f"[_convert_to_coupang_product_data]   - 항목 [{detail_idx}]: {detail_name} (필수: {is_required})")
                
                if is_required:
                    content = _get_notice_content_from_domaekkuk(detail_name, product_notice_dict, product)
                    if content:
                        logger.info(f"[_convert_to_coupang_product_data]     → 도매꾹 ProductNotice 사용: {detail_name} = {content[:50]}...")
                    else:
                        # 기존 상품 데이터 기반 자동 입력
                        if "품명" in detail_name or "모델명" in detail_name:
                            content = product_name
                            logger.info(f"[_convert_to_coupang_product_data]     → 매핑: 품명/모델명 → {content}")
                        elif "제조국" in detail_name or "원산지" in detail_name:
                            content = getattr(product, 'Origin', None) or "대한민국"
                            logger.info(f"[_convert_to_coupang_product_data]     → 매핑: 제조국/원산지 → {content}")
                        elif "제조자" in detail_name or "수입자" in detail_name:
                            content = brand or "기본제조자"
                            logger.info(f"[_convert_to_coupang_product_data]     → 매핑: 제조자/수입자 → {content}")
                        elif "전화번호" in detail_name or "연락처" in detail_name:
                            content = coupang_data.get("afterServiceContactNumber") or "쿠팡고객센터 1577-7011"
                            logger.info(f"[_convert_to_coupang_product_data]     → 매핑: 전화번호 → {content}")
                        elif "색상" in detail_name:
                            content = "상세페이지 참조"
                            logger.info(f"[_convert_to_coupang_product_data]     → 매핑: 색상 → {content}")
                        elif "크기" in detail_name or "사이즈" in detail_name:
                            content = "상세페이지 참조"
                            logger.info(f"[_convert_to_coupang_product_data]     → 매핑: 크기/사이즈 → {content}")
                        elif "재질" in detail_name or "소재" in detail_name:
                            content = "상세페이지 참조"
                            logger.info(f"[_convert_to_coupang_product_data]     → 매핑: 재질/소재 → {content}")
                        elif "구성품" in detail_name:
                            content = "상세페이지 참조"
                            logger.info(f"[_convert_to_coupang_product_data]     → 매핑: 구성품 → {content}")
                        elif "인증" in detail_name or "허가" in detail_name:
                            content = "해당없음"
                            logger.info(f"[_convert_to_coupang_product_data]     → 매핑: 인증/허가 → {content}")
                        else:
                            content = "상세페이지 참조"
                            logger.info(f"[_convert_to_coupang_product_data]     → 매핑: 기타 → {content}")
                    
                    notices.append({
                        "noticeCategoryName": notice_category_name,
                        "noticeCategoryDetailName": detail_name,
                        "content": content
                    })
                    logger.info(f"[_convert_to_coupang_product_data]     → 고시정보 추가 완료: {detail_name} = {content}")
        
        if notices:
            for it in coupang_data["items"]:
                it["notices"] = notices
            coupang_data["notices"] = notices  # 프론트 필수항목 탭 호환용 (formData.notices)
            logger.info(f"[_convert_to_coupang_product_data] ========== 고시정보 자동 생성 완료 ==========")
            logger.info(f"[_convert_to_coupang_product_data] 생성된 고시정보 개수: {len(notices)}개")
            logger.info(f"[_convert_to_coupang_product_data] 생성된 고시정보 전체:")
            for idx, notice in enumerate(notices):
                logger.info(f"[_convert_to_coupang_product_data]   [{idx}] {notice.get('noticeCategoryName')} > {notice.get('noticeCategoryDetailName')} = {notice.get('content')}")
        else:
            logger.warning(f"[_convert_to_coupang_product_data] 필수 고시정보 항목이 없음")
    else:
        logger.info(f"[_convert_to_coupang_product_data] 카테고리 메타 정보가 없어 고시정보 생성 건너뜀")
        if category_meta and isinstance(category_meta, dict):
            logger.info(f"[_convert_to_coupang_product_data] category_meta 전체 키: {list(category_meta.keys())}")
    
    # 상품자동등록 시 필수 옵션 누락 방지: 카테고리 메타의 MANDATORY 속성 기본값 보정
    if category_meta and isinstance(category_meta, dict):
        _fill_mandatory_attributes_from_category_meta(coupang_data, category_meta)
    
    return coupang_data


@router.get("/dashboard")
async def get_seller_dashboard(
    marketplace_site_id: Optional[int] = Query(None),
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """판매자 대시보드 데이터 조회"""
    try:
        # 사용자가 활성화한 마켓플레이스 목록 조회
        user_marketplace_settings = db.query(UserMarketplaceSetting).options(
            joinedload(UserMarketplaceSetting.MarketplaceSite)
        ).filter(
            UserMarketplaceSetting.UserId == current_user.Id,
            UserMarketplaceSetting.IsEnabled == True
        ).all()
        
        # 선택된 마켓플레이스 또는 첫 번째 활성화된 마켓플레이스
        selected_marketplace = None
        if marketplace_site_id:
            selected_marketplace = db.query(UserMarketplaceSetting).options(
                joinedload(UserMarketplaceSetting.MarketplaceSite)
            ).filter(
                UserMarketplaceSetting.MarketplaceSiteId == marketplace_site_id,
                UserMarketplaceSetting.UserId == current_user.Id,
                UserMarketplaceSetting.IsEnabled == True
            ).first()
        elif user_marketplace_settings:
            selected_marketplace = user_marketplace_settings[0]
        
        # 상품 통계
        total_products = db.query(CrawledProduct).count()
        active_products = db.query(CrawledProduct).filter(
            CrawledProduct.StockQuantity > 0
        ).count() if hasattr(CrawledProduct, 'StockQuantity') else total_products
        
        # 오늘 추가된 상품 수
        today_start = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
        today_end = datetime.now().replace(hour=23, minute=59, second=59, microsecond=999999)
        today_added = db.query(CrawledProduct).filter(
            CrawledProduct.CreatedAt >= today_start,
            CrawledProduct.CreatedAt <= today_end
        ).count()
        
        managed_products_count = total_products
        
        # 요금제 정보 (임시)
        max_products = 200
        base_price = 50000
        price_per_product = 500
        
        additional_products = max(0, managed_products_count - max_products)
        estimated_monthly_fee = base_price + (additional_products * price_per_product)
        
        automation_status = "normal"
        automation_message = "정상 운영 중"
        error_count = 0
        
        # 최근 30일 상품 수 추이
        product_count_trend = []
        for i in range(30, -1, -1):
            target_date = datetime.now().date() - timedelta(days=i)
            target_datetime = datetime.combine(target_date, datetime.max.time().replace(microsecond=999999))
            count = db.query(CrawledProduct).filter(
                CrawledProduct.CreatedAt <= target_datetime
            ).count()
            product_count_trend.append({
                "date": target_date.isoformat(),
                "count": count
            })
        
        # 월별 비용 추이
        monthly_cost_trend = []
        for i in range(6, -1, -1):
            month_date = datetime.now() - timedelta(days=30 * i)
            monthly_cost_trend.append({
                "month": month_date.strftime("%Y-%m"),
                "cost": estimated_monthly_fee
            })
        
        recent_automation_logs = []
        alerts = []
        
        # 연동 채널 상태
        integration_statuses = []
        for setting in user_marketplace_settings:
            integration_statuses.append({
                "marketplace_id": setting.MarketplaceSite.Id,
                "marketplace_name": setting.MarketplaceSite.MarketplaceName,
                "marketplace_type": setting.MarketplaceSite.MarketplaceType,
                "status": "connected" if setting.IsEnabled else "disconnected",
                "last_sync_time": setting.LastRegisteredAt.isoformat() if setting.LastRegisteredAt else None,
                "supplier_api_status": "connected" if setting.AccessToken else "disconnected"
            })
        
        dashboard_data = {
            "success": True,
            "data": {
                "selected_marketplace": {
                    "id": selected_marketplace.MarketplaceSite.Id if selected_marketplace else None,
                    "name": selected_marketplace.MarketplaceSite.MarketplaceName if selected_marketplace else None,
                    "type": selected_marketplace.MarketplaceSite.MarketplaceType if selected_marketplace else None,
                    "status": "connected" if selected_marketplace and selected_marketplace.IsEnabled else "disconnected",
                    "last_sync_time": selected_marketplace.LastRegisteredAt.isoformat() if selected_marketplace and selected_marketplace.LastRegisteredAt else None,
                } if selected_marketplace else None,
                "available_marketplaces": [
                    {
                        "id": setting.MarketplaceSite.Id,
                        "name": setting.MarketplaceSite.MarketplaceName,
                        "type": setting.MarketplaceSite.MarketplaceType,
                        "status": "connected" if setting.IsEnabled else "disconnected",
                        "last_sync_time": setting.LastRegisteredAt.isoformat() if setting.LastRegisteredAt else None,
                    }
                    for setting in user_marketplace_settings
                ],
                "kpi_summary": {
                    "current_plan": {
                        "plan_name": "Starter",
                        "max_products": max_products,
                        "base_price": base_price,
                        "price_per_product": price_per_product,
                    },
                    "managed_products_count": managed_products_count,
                    "max_products": max_products,
                    "estimated_monthly_fee": estimated_monthly_fee,
                    "automation_status": {
                        "status": automation_status,
                        "message": automation_message,
                        "error_count": error_count,
                    },
                },
                "product_management_status": {
                    "total_managed_products": total_products,
                    "active_products": active_products,
                    "inactive_products": total_products - active_products,
                    "today_added_products": today_added,
                    "scheduled_removal_products": 0,
                },
                "automation_features": {
                    "price_automation_count": int(managed_products_count * 0.8),
                    "inventory_automation_count": int(managed_products_count * 0.9),
                    "order_automation_count": int(managed_products_count * 0.7),
                },
                "billing_details": {
                    "base_fee": base_price,
                    "additional_products_fee": additional_products * price_per_product,
                    "overage_fee": 0,
                    "discount_amount": 0,
                    "promotion_discount": 0,
                    "monthly_total": estimated_monthly_fee,
                    "next_billing_date": (datetime.now().replace(day=1) + timedelta(days=32)).replace(day=1).isoformat(),
                },
                "product_count_trend": product_count_trend,
                "monthly_cost_trend": monthly_cost_trend,
                "order_summary": {
                    "today_orders": 0,
                    "monthly_orders": 0,
                    "auto_processed_orders_ratio": 0,
                    "total_revenue": 0,
                    "estimated_time_saved": 0,
                },
                "recent_automation_logs": recent_automation_logs,
                "alerts": alerts,
                "integration_statuses": integration_statuses,
                "last_updated": datetime.now().isoformat(),
            }
        }
        
        return dashboard_data
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting seller dashboard: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


# ========== 사용자별 마켓플레이스 설정 관리 ==========

@router.get("/marketplace-settings")
async def get_user_marketplace_settings(
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """사용자의 마켓플레이스 설정 목록 조회"""
    try:
        settings = db.query(UserMarketplaceSetting).options(
            joinedload(UserMarketplaceSetting.MarketplaceSite)
        ).filter(
            UserMarketplaceSetting.UserId == current_user.Id
        ).all()
        
        def _vendor_user_id_from_config(setting: UserMarketplaceSetting) -> Optional[str]:
            if not setting.UserConfiguration:
                return None
            try:
                config = json.loads(setting.UserConfiguration)
                return config.get("vendor_user_id") or config.get("vendorUserId") or None
            except Exception:
                return None

        return {
            "success": True,
            "data": [
                {
                    "id": setting.Id,
                    "marketplace_site_id": setting.MarketplaceSiteId,
                    "marketplace_name": setting.MarketplaceSite.MarketplaceName,
                    "marketplace_type": setting.MarketplaceSite.MarketplaceType,
                    "is_enabled": setting.IsEnabled,
                    "api_key": setting.ApiKey if setting.ApiKey else None,
                    "api_secret": setting.ApiSecret if setting.ApiSecret is not None else None,
                    "has_api_key": bool(setting.ApiKey),
                    "has_api_secret": bool(setting.ApiSecret),
                    "has_access_token": bool(setting.AccessToken),
                    "token_expires_at": setting.TokenExpiresAt.isoformat() if setting.TokenExpiresAt else None,
                    "last_registered_at": setting.LastRegisteredAt.isoformat() if setting.LastRegisteredAt else None,
                    "created_at": setting.CreatedAt.isoformat() if setting.CreatedAt else None,
                    "updated_at": setting.UpdatedAt.isoformat() if setting.UpdatedAt else None,
                    "vendor_user_id": setting.VendorUserId or _vendor_user_id_from_config(setting),
                }
                for setting in settings
            ]
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting user marketplace settings: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/marketplace-settings/{setting_id}")
async def get_user_marketplace_setting(
    setting_id: int,
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """사용자의 특정 마켓플레이스 설정 조회"""
    try:
        setting = db.query(UserMarketplaceSetting).options(
            joinedload(UserMarketplaceSetting.MarketplaceSite)
        ).filter(
            UserMarketplaceSetting.Id == setting_id,
            UserMarketplaceSetting.UserId == current_user.Id
        ).first()
        
        if not setting:
            raise HTTPException(status_code=404, detail="마켓플레이스 설정을 찾을 수 없습니다.")
        
        return {
            "success": True,
            "data": {
                "id": setting.Id,
                "marketplace_site_id": setting.MarketplaceSiteId,
                "marketplace_name": setting.MarketplaceSite.MarketplaceName,
                "marketplace_type": setting.MarketplaceSite.MarketplaceType,
                "is_enabled": setting.IsEnabled,
                "api_key": setting.ApiKey if setting.ApiKey else None,
                "api_secret": setting.ApiSecret if setting.ApiSecret is not None else None,
                "has_api_secret": bool(setting.ApiSecret),
                "access_token": None,
                "has_access_token": bool(setting.AccessToken),
                "refresh_token": None,
                "has_refresh_token": bool(setting.RefreshToken),
                "token_expires_at": setting.TokenExpiresAt.isoformat() if setting.TokenExpiresAt else None,
                "last_registered_at": setting.LastRegisteredAt.isoformat() if setting.LastRegisteredAt else None,
                "user_configuration": setting.UserConfiguration,
                "vendor_user_id": setting.VendorUserId,
                "created_at": setting.CreatedAt.isoformat() if setting.CreatedAt else None,
                "updated_at": setting.UpdatedAt.isoformat() if setting.UpdatedAt else None,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting user marketplace setting: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/marketplace-settings")
async def create_user_marketplace_setting(
    setting_data: MarketplaceSettingCreate,
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """사용자의 마켓플레이스 설정 생성"""
    try:
        marketplace_site = db.query(MarketplaceSite).filter(
            MarketplaceSite.Id == setting_data.marketplace_site_id
        ).first()
        if not marketplace_site:
            raise HTTPException(status_code=404, detail="마켓플레이스 사이트를 찾을 수 없습니다.")
        
        existing = db.query(UserMarketplaceSetting).filter(
            UserMarketplaceSetting.UserId == current_user.Id,
            UserMarketplaceSetting.MarketplaceSiteId == setting_data.marketplace_site_id
        ).first()
        if existing:
            raise HTTPException(status_code=400, detail="이미 등록된 마켓플레이스 설정입니다.")
        
        token_expires_at = None
        if setting_data.token_expires_at:
            try:
                token_expires_at = datetime.fromisoformat(setting_data.token_expires_at.replace('Z', '+00:00'))
            except:
                pass
        
        setting = UserMarketplaceSetting(
            UserId=current_user.Id,
            MarketplaceSiteId=setting_data.marketplace_site_id,
            IsEnabled=setting_data.is_enabled,
            ApiKey=setting_data.api_key,
            ApiSecret=setting_data.api_secret,
            AccessToken=setting_data.access_token,
            RefreshToken=setting_data.refresh_token,
            TokenExpiresAt=token_expires_at,
            UserConfiguration=setting_data.user_configuration,
            VendorUserId=setting_data.vendor_user_id,
            CreatedAt=datetime.now(),
            UpdatedAt=datetime.now()
        )
        
        db.add(setting)
        db.commit()
        db.refresh(setting)
        
        return {
            "success": True,
            "data": {
                "id": setting.Id,
                "marketplace_site_id": setting.MarketplaceSiteId,
                "marketplace_name": marketplace_site.MarketplaceName,
                "is_enabled": setting.IsEnabled,
                "created_at": setting.CreatedAt.isoformat(),
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error creating user marketplace setting: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/marketplace-settings/{setting_id}")
async def update_user_marketplace_setting(
    setting_id: int,
    setting_data: MarketplaceSettingUpdate,
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """사용자의 마켓플레이스 설정 업데이트"""
    try:
        setting = db.query(UserMarketplaceSetting).filter(
            UserMarketplaceSetting.Id == setting_id,
            UserMarketplaceSetting.UserId == current_user.Id
        ).first()
        
        if not setting:
            raise HTTPException(status_code=404, detail="마켓플레이스 설정을 찾을 수 없습니다.")
        
        if setting_data.is_enabled is not None:
            setting.IsEnabled = setting_data.is_enabled
        if setting_data.api_key is not None:
            setting.ApiKey = setting_data.api_key
        if setting_data.api_secret is not None:
            setting.ApiSecret = setting_data.api_secret
        if setting_data.access_token is not None:
            setting.AccessToken = setting_data.access_token
        if setting_data.refresh_token is not None:
            setting.RefreshToken = setting_data.refresh_token
        if setting_data.token_expires_at is not None:
            try:
                setting.TokenExpiresAt = datetime.fromisoformat(setting_data.token_expires_at.replace('Z', '+00:00'))
            except:
                pass
        if setting_data.user_configuration is not None:
            setting.UserConfiguration = setting_data.user_configuration
        if setting_data.vendor_user_id is not None:
            setting.VendorUserId = setting_data.vendor_user_id
        
        setting.UpdatedAt = datetime.now()
        
        db.commit()
        db.refresh(setting)
        
        setting = db.query(UserMarketplaceSetting).options(
            joinedload(UserMarketplaceSetting.MarketplaceSite)
        ).filter(UserMarketplaceSetting.Id == setting_id).first()
        
        return {
            "success": True,
            "data": {
                "id": setting.Id,
                "marketplace_site_id": setting.MarketplaceSiteId,
                "marketplace_name": setting.MarketplaceSite.MarketplaceName,
                "is_enabled": setting.IsEnabled,
                "has_api_key": bool(setting.ApiKey),
                "has_api_secret": bool(setting.ApiSecret),
                "has_access_token": bool(setting.AccessToken),
                "updated_at": setting.UpdatedAt.isoformat(),
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error updating user marketplace setting: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/marketplace-settings/{setting_id}")
async def delete_user_marketplace_setting(
    setting_id: int,
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """사용자의 마켓플레이스 설정 삭제"""
    try:
        setting = db.query(UserMarketplaceSetting).filter(
            UserMarketplaceSetting.Id == setting_id,
            UserMarketplaceSetting.UserId == current_user.Id
        ).first()
        
        if not setting:
            raise HTTPException(status_code=404, detail="마켓플레이스 설정을 찾을 수 없습니다.")
        
        db.delete(setting)
        db.commit()
        
        return {"success": True, "message": "마켓플레이스 설정이 삭제되었습니다."}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error deleting user marketplace setting: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/marketplace-settings/{setting_id}/inflow-status")
async def get_marketplace_inflow_status(
    setting_id: int,
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """마켓플레이스 상품 등록 현황 조회 (쿠팡 API)"""
    try:
        # 사용자의 마켓플레이스 설정 조회
        setting = db.query(UserMarketplaceSetting).options(
            joinedload(UserMarketplaceSetting.MarketplaceSite)
        ).filter(
            UserMarketplaceSetting.Id == setting_id,
            UserMarketplaceSetting.UserId == current_user.Id
        ).first()
        
        if not setting:
            raise HTTPException(status_code=404, detail="마켓플레이스 설정을 찾을 수 없습니다.")
        
        # 쿠팡이 아닌 경우 또는 API 키가 없는 경우
        if setting.MarketplaceSite.MarketplaceType != "Coupang":
            return {
                "success": True,
                "data": {
                    "vendorId": None,
                    "restricted": False,
                    "registeredCount": None,
                    "permittedCount": None,
                    "message": "쿠팡이 아닌 마켓플레이스는 지원하지 않습니다."
                }
            }
        
        if not setting.ApiKey or not setting.ApiSecret:
            return {
                "success": True,
                "data": {
                    "vendorId": None,
                    "restricted": False,
                    "registeredCount": None,
                    "permittedCount": None,
                    "message": "API 키가 등록되지 않았습니다."
                }
            }
        
        # 쿠팡 API 호출을 위한 HMAC 서명 생성
        # marketplace_service의 유틸리티 사용
        try:
            import sys
            import importlib.util
            from pathlib import Path
            # 현재 파일 위치: backend/services/product_service/routers/sellers_router.py
            # 목표 위치: backend/services/marketplace_service/utils/coupang.py
            current_file = Path(__file__).resolve()
            # backend/services/product_service/routers -> backend/services
            services_path = current_file.parent.parent.parent
            coupang_utils_path = services_path / "marketplace_service" / "utils" / "coupang.py"
            
            if not coupang_utils_path.exists():
                raise ImportError(f"쿠팡 API 유틸리티 파일을 찾을 수 없습니다: {coupang_utils_path}")
            
            # 직접 모듈 로드
            spec = importlib.util.spec_from_file_location("coupang", coupang_utils_path)
            coupang_module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(coupang_module)
            CoupangAPIUtils = coupang_module.CoupangAPIUtils
        except Exception as e:
            logger.error(f"쿠팡 API 유틸리티를 로드할 수 없습니다: {str(e)}")
            import traceback
            logger.error(traceback.format_exc())
            raise HTTPException(status_code=500, detail=f"쿠팡 API 유틸리티를 로드할 수 없습니다: {str(e)}")
        
        # 쿠팡 API 경로 및 쿼리
        api_path = "/v2/providers/seller_api/apis/api/v1/marketplace/seller-products/inflow-status"
        query_str = ""
        
        # HMAC 서명 생성
        authorization = CoupangAPIUtils.generate_hmac_signature(
            method="GET",
            path=api_path,
            query=query_str,
            body=None,
            access_key=setting.ApiKey,
            secret_key=setting.ApiSecret,
            debug=False
        )
        
        # 쿠팡 API 호출
        base_url = os.getenv("COUPANG_API_BASE_URL", "https://api-gateway.coupang.com")
        api_url = f"{base_url}{api_path}"
        
        headers = {
            "Authorization": authorization,
            "Content-Type": "application/json;charset=UTF-8"
        }
        
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.get(api_url, headers=headers)
                
                if response.status_code == 200:
                    response_data = response.json()
                    if response_data.get("code") == "SUCCESS":
                        return {
                            "success": True,
                            "data": response_data.get("data", {})
                        }
                    else:
                        logger.warning(f"쿠팡 API 응답 오류: {response_data.get('message', 'Unknown error')}")
                        return {
                            "success": False,
                            "data": {
                                "vendorId": None,
                                "restricted": False,
                                "registeredCount": None,
                                "permittedCount": None,
                                "error": response_data.get("message", "Unknown error")
                            }
                        }
                else:
                    logger.error(f"쿠팡 API 호출 실패: {response.status_code} - {response.text}")
                    raise HTTPException(
                        status_code=response.status_code,
                        detail=f"쿠팡 API 호출 실패: {response.text[:200]}"
                    )
        except httpx.TimeoutException:
            logger.error("쿠팡 API 호출 타임아웃")
            raise HTTPException(status_code=504, detail="쿠팡 API 호출 타임아웃")
        except httpx.RequestError as e:
            logger.error(f"쿠팡 API 호출 실패: {str(e)}")
            raise HTTPException(status_code=502, detail=f"쿠팡 API 호출 실패: {str(e)}")
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting marketplace inflow status: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


# ========== 등록된 상품 관리 ==========

@router.get("/registered-products")
async def get_registered_products(
    page: int = Query(1, ge=1),
    page_size: int = Query(30, ge=1, le=100),
    search: Optional[str] = Query(None),
    marketplace_setting_id: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """등록된 상품 목록 조회"""
    try:
        from sqlalchemy import or_, and_, func, case
        
        # 사용자의 마켓플레이스 설정 조회
        user_settings = db.query(UserMarketplaceSetting).filter(
            UserMarketplaceSetting.UserId == current_user.Id
        ).all()
        user_setting_ids = [s.Id for s in user_settings]
        
        if not user_setting_ids:
            return {
                "success": True,
                "data": {
                    "items": [],
                    "total_count": 0,
                    "page": page,
                    "page_size": page_size,
                    "total_pages": 0,
                    "overall_counts": {"total": 0, "registered": 0, "pending": 0, "pending_registerable": 0, "failed": 0},
                }
            }
        
        # 기본 쿼리 (joinedload는 나중에 추가)
        base_query = db.query(RegisteredProduct).join(
            UserMarketplaceSetting
        ).outerjoin(
            CrawledProduct, RegisteredProduct.ProductId == CrawledProduct.Id
        ).filter(
            RegisteredProduct.UserMarketplaceSettingId.in_(user_setting_ids)
        )
        
        if marketplace_setting_id:
            base_query = base_query.filter(RegisteredProduct.UserMarketplaceSettingId == marketplace_setting_id)
        
        if search:
            search_pattern = f"%{search}%"
            base_query = base_query.filter(
                or_(
                    CrawledProduct.ProductName.like(search_pattern),
                    RegisteredProduct.MarketplaceProductId.like(search_pattern)
                )
            )
        
        # 카드용 전체 통계 (status 필터 적용 전, 항상 고정값)
        overall_total = base_query.distinct().count()
        overall_registered = base_query.filter(RegisteredProduct.Status == "registered").distinct().count()
        overall_pending = base_query.filter(RegisteredProduct.Status == "pending").distinct().count()
        overall_failed = base_query.filter(RegisteredProduct.Status == "failed").distinct().count()
        # 일괄 등록 대상: pending 중 보류(이미지 접근불가 등) 제외
        pending_registerable_query = base_query.filter(RegisteredProduct.Status == "pending").filter(
            or_(
                RegisteredProduct.ErrorMessage.is_(None),
                and_(
                    ~RegisteredProduct.ErrorMessage.like("%보류%"),
                    ~RegisteredProduct.ErrorMessage.like("%PUBLIC_API_BASE_URL%"),
                    ~RegisteredProduct.ErrorMessage.like("%접근할 수 없습니다%"),
                    ~RegisteredProduct.ErrorMessage.like("%접근 불가%"),
                )
            )
        )
        overall_pending_registerable = pending_registerable_query.distinct().count()
        
        if status:
            base_query = base_query.filter(RegisteredProduct.Status == status)
        
        # 필터된 목록용 전체 개수
        total_count = base_query.distinct().count()
        
        # joinedload를 사용한 쿼리 (데이터 로딩용)
        query = base_query.options(
            joinedload(RegisteredProduct.MarketplaceSetting).joinedload(UserMarketplaceSetting.MarketplaceSite),
            joinedload(RegisteredProduct.Product)
        )
        
        # SQL Server는 OFFSET 사용 시 ORDER BY가 필수
        # 상태 우선순위: registered(성공) → pending → failed → 기타, 동일 시 CreatedAt 내림차순
        status_order = case(
            (RegisteredProduct.Status == "registered", 0),
            (RegisteredProduct.Status == "pending", 1),
            (RegisteredProduct.Status == "failed", 2),
            else_=3,
        )
        query = query.order_by(status_order.asc(), RegisteredProduct.CreatedAt.desc())
        
        offset = (page - 1) * page_size
        items = query.offset(offset).limit(page_size).all()

        def _sale_price_from_api_message(api_request_message: Optional[str]) -> Optional[float]:
            """ApiRequestMessage JSON에서 items[0].salePrice 추출 (판매가)."""
            if not api_request_message:
                return None
            try:
                data = json.loads(api_request_message)
                items_list = data.get("items") if isinstance(data, dict) else None
                if items_list and len(items_list) > 0 and isinstance(items_list[0], dict):
                    sp = items_list[0].get("salePrice")
                    if sp is not None:
                        return float(sp)
            except (json.JSONDecodeError, TypeError, ValueError):
                pass
            return None

        def _resolve_sale_price(rp: RegisteredProduct) -> Optional[float]:
            """DB SalePrice 컬럼 우선, 없으면 ApiRequestMessage에서 추출 (동기화로 메시지 비워져도 판매가 유지)."""
            if rp.SalePrice is not None:
                return float(rp.SalePrice)
            return _sale_price_from_api_message(rp.ApiRequestMessage)

        return {
            "success": True,
            "data": {
                "items": [
                    {
                        "id": item.Id,
                        "product_id": item.ProductId,
                        "marketplace_setting_id": item.UserMarketplaceSettingId,
                        "marketplace_name": item.MarketplaceSetting.MarketplaceSite.MarketplaceName if item.MarketplaceSetting else None,
                        "marketplace_type": item.MarketplaceSetting.MarketplaceSite.MarketplaceType if item.MarketplaceSetting else None,
                        "product_name": item.Product.ProductName if item.Product else None,
                        "product_url": item.Product.ProductUrl if item.Product else None,
                        "source_product_id": item.Product.SourceProductId if item.Product else None,
                        "price": float(item.Product.Price) if item.Product and item.Product.Price else None,
                        "sale_price": _resolve_sale_price(item),
                        "status": item.Status,
                        "marketplace_product_id": item.MarketplaceProductId,
                        "registered_at": item.RegisteredAt.isoformat() if item.RegisteredAt else None,
                        "error_message": item.ErrorMessage,
                        "api_request_message": item.ApiRequestMessage if item.Status == "pending" else None,  # pending 상태일 때만 반환
                        "created_at": item.CreatedAt.isoformat() if item.CreatedAt else None,
                        "updated_at": item.UpdatedAt.isoformat() if item.UpdatedAt else None,
                    }
                    for item in items
                ],
                "total_count": total_count,
                "page": page,
                "page_size": page_size,
                "total_pages": (total_count + page_size - 1) // page_size,
                "overall_counts": {
                    "total": overall_total,
                    "registered": overall_registered,
                    "pending": overall_pending,
                    "pending_registerable": overall_pending_registerable,
                    "failed": overall_failed,
                },
            }
        }
    except Exception as e:
        logger.error(f"Error getting registered products: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/registered-products/{registered_product_id}")
async def get_registered_product(
    registered_product_id: int,
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """등록된 상품 상세 조회"""
    try:
        registered_product = db.query(RegisteredProduct).join(
            UserMarketplaceSetting
        ).options(
            joinedload(RegisteredProduct.MarketplaceSetting).joinedload(UserMarketplaceSetting.MarketplaceSite),
            joinedload(RegisteredProduct.Product)
        ).filter(
            RegisteredProduct.Id == registered_product_id,
            UserMarketplaceSetting.UserId == current_user.Id
        ).first()
        
        if not registered_product:
            raise HTTPException(status_code=404, detail="등록된 상품을 찾을 수 없습니다.")
        
        # pending 상태이고 ApiRequestMessage가 없거나 displayCategoryCode가 0이면 새로 생성
        api_request_message = registered_product.ApiRequestMessage
        need_regenerate = False
        
        if registered_product.Status == "pending":
            if not api_request_message:
                need_regenerate = True
                logger.info(f"[상품조회] ApiRequestMessage가 없어 새로 생성 필요 (ID: {registered_product_id})")
            else:
                # 기존 메시지의 displayCategoryCode 확인
                try:
                    existing_data = json.loads(api_request_message)
                    existing_cat_code = existing_data.get("displayCategoryCode")
                    logger.info(f"[상품조회] 기존 ApiRequestMessage의 displayCategoryCode: {existing_cat_code}")
                    if not existing_cat_code or existing_cat_code == 0:
                        need_regenerate = True
                        logger.info(f"[상품조회] displayCategoryCode가 0이므로 재생성 필요")
                except Exception as parse_err:
                    logger.warning(f"[상품조회] 기존 메시지 파싱 실패: {parse_err}")
                    need_regenerate = True
        
        if need_regenerate:
            logger.info(f"[상품조회] ApiRequestMessage 재생성 시작 (ID: {registered_product_id})")
            marketplace_setting = registered_product.MarketplaceSetting
            
            # 쿠팡인 경우만 생성
            if marketplace_setting and marketplace_setting.MarketplaceSite.MarketplaceType == "Coupang":
                product = registered_product.Product
                if product:
                    # upload_options 파싱
                    upload_options = None
                    if registered_product.UploadOptions:
                        try:
                            upload_options = json.loads(registered_product.UploadOptions)
                        except:
                            pass
                    
                    # 쿠팡 API 요청 메시지 생성
                    coupang_product_data = _convert_to_coupang_product_data(product, upload_options, db=db)
                    
                    # vendor_id 설정
                    vendor_id = None
                    if marketplace_setting.UserConfiguration:
                        try:
                            config = json.loads(marketplace_setting.UserConfiguration)
                            vendor_id = config.get('vendor_id') or config.get('vendorId') or config.get('company_code')
                        except:
                            pass
                    if not vendor_id:
                        vendor_id = "A00012345"
                    
                    coupang_product_data["vendorId"] = vendor_id
                    
                    # vendor_user_id 설정 (컬럼 우선, 없으면 UserConfiguration)
                    vendor_user_id = marketplace_setting.VendorUserId
                    if not vendor_user_id and marketplace_setting.UserConfiguration:
                        try:
                            config = json.loads(marketplace_setting.UserConfiguration)
                            vendor_user_id = config.get('vendor_user_id') or config.get('vendorUserId')
                        except:
                            pass
                    if vendor_user_id:
                        coupang_product_data["vendorUserId"] = vendor_user_id
                    
                    # 카테고리 코드가 없으면 카테고리 추천 API 호출
                    current_cat_code = coupang_product_data.get("displayCategoryCode")
                    logger.info(f"[상품조회] 현재 displayCategoryCode: {current_cat_code} (타입: {type(current_cat_code)})")
                    
                    if not current_cat_code or current_cat_code == 0:
                        try:
                            # 프록시를 통해 쿠팡 카테고리 추천 API 직접 호출
                            marketplace_url = os.getenv("MARKETPLACE_SERVICE_URL", "http://localhost:8000")
                            logger.info(f"[상품조회] 카테고리 코드 없음(0), 카테고리 추천 API 호출 중...")
                            logger.info(f"[상품조회] marketplace_url: {marketplace_url}")
                            
                            # 상호명 제거 처리
                            original_product_name = coupang_product_data.get("sellerProductName", "상품명")
                            cleaned_product_name = _remove_store_name_from_title(original_product_name, db)
                            
                            logger.info(f"[상품조회] 원본 상품명: {original_product_name}")
                            logger.info(f"[상품조회] 상호명 제거 후: {cleaned_product_name}")
                            
                            # 쿠팡 카테고리 추천 API: POST /v2/providers/openapi/apis/api/v1/categorization/predict
                            coupang_api_path = "v2/providers/openapi/apis/api/v1/categorization/predict"
                            
                            async with httpx.AsyncClient(timeout=30.0) as http_client:
                                request_url = f"{marketplace_url}/api/marketplace/proxy/{coupang_api_path}"
                                # 쿠팡 API 요청 형식 (상호명 제거된 상품명 사용)
                                request_json = {
                                    "productName": cleaned_product_name
                                }
                                
                                request_headers = {
                                    "X-Coupang-Access-Key": marketplace_setting.ApiKey,
                                    "X-Coupang-Secret-Key": marketplace_setting.ApiSecret,
                                    "X-Coupang-Vendor-Id": vendor_id,
                                    "X-Coupang-Vendor-User-Id": vendor_user_id or "",
                                    "Content-Type": "application/json",
                                }
                                
                                # 카테고리 추천 API 호출 파라미터 로그
                                logger.info(f"[상품조회] ========== 카테고리 추천 API 호출 시작 ==========")
                                logger.info(f"[상품조회] 요청 URL: {request_url}")
                                logger.info(f"[상품조회] 요청 메서드: POST")
                                logger.info(f"[상품조회] 요청 본문 (JSON): {json.dumps(request_json, ensure_ascii=False)}")
                                logger.info(f"[상품조회] 요청 헤더:")
                                logger.info(f"[상품조회]   - X-Coupang-Access-Key: {marketplace_setting.ApiKey[:20]}...")
                                logger.info(f"[상품조회]   - X-Coupang-Secret-Key: {marketplace_setting.ApiSecret[:20]}...")
                                logger.info(f"[상품조회]   - X-Coupang-Vendor-Id: {vendor_id}")
                                logger.info(f"[상품조회]   - X-Coupang-Vendor-User-Id: {vendor_user_id or '(없음)'}")
                                logger.info(f"[상품조회]   - Content-Type: application/json")
                                
                                category_response = await http_client.post(
                                    request_url,
                                    headers=request_headers,
                                    json=request_json
                                )
                                
                                logger.info(f"[상품조회] ========== 카테고리 추천 API 응답 ==========")
                                logger.info(f"[상품조회] 응답 상태 코드: {category_response.status_code}")
                                logger.info(f"[상품조회] 응답 헤더: {dict(category_response.headers)}")
                                logger.info(f"[상품조회] 응답 본문 (원본): {category_response.text[:500]}")
                                
                                if category_response.status_code == 200:
                                    category_result = category_response.json()
                                    logger.info(f"[상품조회] 카테고리 추천 API 응답: {json.dumps(category_result, ensure_ascii=False)[:1000]}")
                                    
                                    # 쿠팡 API 응답 구조: { "code": 200, "message": "OK", "data": { "predictedCategoryId": "...", "predictedCategoryName": "...", ... } }
                                    data = category_result.get("data")
                                    if data:
                                        logger.info(f"[상품조회] data 타입: {type(data)}")
                                        
                                        # 응답 형식에 따라 카테고리 코드 추출
                                        if isinstance(data, dict):
                                            # 실제 API 응답: data가 딕셔너리이고 predictedCategoryId가 직접 포함됨
                                            category_code = data.get("predictedCategoryId") or data.get("displayCategoryCode")
                                            if category_code:
                                                coupang_product_data["displayCategoryCode"] = int(category_code)
                                                logger.info(f"[상품조회] 추천 카테고리 코드 설정: {category_code} (카테고리명: {data.get('predictedCategoryName', 'N/A')})")
                                            else:
                                                logger.warning(f"[상품조회] data에서 predictedCategoryId를 찾을 수 없음: {data}")
                                        elif isinstance(data, list) and len(data) > 0:
                                            # 리스트 형식 응답 (호환성 유지)
                                            first_item = data[0]
                                            logger.info(f"[상품조회] first_item: {first_item}")
                                            category_code = first_item.get("predictedCategoryId") or first_item.get("displayCategoryCode")
                                            if category_code:
                                                coupang_product_data["displayCategoryCode"] = int(category_code)
                                                logger.info(f"[상품조회] 추천 카테고리 코드 설정: {category_code}")
                                        else:
                                            logger.warning(f"[상품조회] 예상치 못한 data 형식: {type(data)}")
                                else:
                                    logger.warning(f"[상품조회] 카테고리 추천 API 호출 실패: {category_response.status_code} - {category_response.text[:200]}")
                                    # 카테고리 추천 실패 시 기본값 사용하지 않음 (0으로 유지)
                                    coupang_product_data["displayCategoryCode"] = 0
                                    logger.warning(f"[상품조회] 카테고리 추천 실패로 인해 displayCategoryCode를 0으로 유지합니다.")
                        except Exception as cat_error:
                            logger.warning(f"[상품조회] 카테고리 추천 API 호출 예외: {str(cat_error)}")
                            import traceback
                            logger.warning(f"[상품조회] 스택트레이스: {traceback.format_exc()}")
                            # 예외 발생 시에도 기본값 사용하지 않음 (0으로 유지)
                            coupang_product_data["displayCategoryCode"] = 0
                            logger.warning(f"[상품조회] 카테고리 추천 예외로 인해 displayCategoryCode를 0으로 유지합니다.")
                    else:
                        logger.info(f"[상품조회] 카테고리 코드가 이미 설정됨: {current_cat_code}")
                    
                    logger.info(f"[상품조회] 최종 displayCategoryCode: {coupang_product_data.get('displayCategoryCode')}")
                    
                    # 출고지·반품센터 0번째 자동 적용
                    await _apply_outbound_return_from_api(
                        coupang_product_data=coupang_product_data,
                        marketplace_setting=marketplace_setting,
                        vendor_id=vendor_id,
                        vendor_user_id=vendor_user_id,
                        log_prefix="[상품조회]",
                    )
                    
                    api_request_message = json.dumps(coupang_product_data, ensure_ascii=False, indent=2)
                    
                    # DB에 저장
                    registered_product.ApiRequestMessage = api_request_message
                    sp = _extract_sale_price_from_coupang_data(coupang_product_data)
                    if sp is not None:
                        registered_product.SalePrice = sp
                    db.commit()
                    db.refresh(registered_product)
                    logger.info(f"[상품조회] ApiRequestMessage 생성 및 저장 완료 (ID: {registered_product_id})")
        
        # 원본 = AS_Products 테이블 정보만 (쿠팡 API 호출/가공 없음)
        product_origin = None
        if registered_product.Product:
            p = registered_product.Product
            product_origin = {
                "id": p.Id,
                "source_product_id": p.SourceProductId,
                "product_name": p.ProductName,
                "category": p.Category,
                "category_code": p.CategoryCode,  # 도매꾹 카테고리 코드 (displayCategoryCode 아님)
                "price": float(p.Price) if p.Price is not None else None,
                "product_url": p.ProductUrl,
                "image_urls": p.ImageUrls,
                "stock_quantity": p.StockQuantity,
                "origin": p.Origin,
                "option_info": p.OptionInfo,
                "delivery_info": p.DeliveryInfo,
                "product_info": p.ProductInfo,
                "product_notice": p.ProductNotice,
                "crawled_at": p.CrawledAt.isoformat() if p.CrawledAt else None,
            }
        
        return {
            "success": True,
            "data": {
                "id": registered_product.Id,
                "product_id": registered_product.ProductId,
                "source_product_id": registered_product.Product.SourceProductId if registered_product.Product else None,
                "marketplace_setting_id": registered_product.UserMarketplaceSettingId,
                "status": registered_product.Status,
                "marketplace_product_id": registered_product.MarketplaceProductId,
                "registered_at": registered_product.RegisteredAt.isoformat() if registered_product.RegisteredAt else None,
                "error_message": registered_product.ErrorMessage,
                "upload_options": registered_product.UploadOptions,
                "api_request_message": api_request_message if registered_product.Status in ("pending", "failed") else None,
                "api_response_message": registered_product.ApiResponseMessage,
                "product_origin": product_origin,
                "created_at": registered_product.CreatedAt.isoformat() if registered_product.CreatedAt else None,
                "updated_at": registered_product.UpdatedAt.isoformat() if registered_product.UpdatedAt else None,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting registered product: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/registered-products/{registered_product_id}/coupang-detail")
async def get_coupang_product_detail(
    registered_product_id: int,
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """쿠팡 상품 상세 조회 (쿠팡 API)"""
    try:
        # 등록된 상품 조회
        registered_product = db.query(RegisteredProduct).join(
            UserMarketplaceSetting
        ).options(
            joinedload(UserMarketplaceSetting.MarketplaceSite)
        ).filter(
            RegisteredProduct.Id == registered_product_id,
            UserMarketplaceSetting.UserId == current_user.Id
        ).first()
        
        if not registered_product:
            raise HTTPException(status_code=404, detail="등록된 상품을 찾을 수 없습니다.")
        
        # 쿠팡이 아닌 경우 또는 sellerProductId가 없는 경우
        if registered_product.UserMarketplaceSetting.MarketplaceSite.MarketplaceType != "Coupang":
            raise HTTPException(status_code=400, detail="쿠팡이 아닌 마켓플레이스는 지원하지 않습니다.")
        
        seller_product_id = registered_product.MarketplaceProductId
        if not seller_product_id:
            raise HTTPException(status_code=400, detail="마켓플레이스 상품 ID가 없습니다.")
        
        # 마켓플레이스 설정 조회
        setting = registered_product.UserMarketplaceSetting
        if not setting.ApiKey or not setting.ApiSecret:
            raise HTTPException(status_code=400, detail="API 키가 등록되지 않았습니다.")
        
        # 쿠팡 API 호출을 위한 HMAC 서명 생성
        try:
            import sys
            import importlib.util
            from pathlib import Path
            current_file = Path(__file__).resolve()
            services_path = current_file.parent.parent.parent
            coupang_utils_path = services_path / "marketplace_service" / "utils" / "coupang.py"
            
            if not coupang_utils_path.exists():
                raise ImportError(f"쿠팡 API 유틸리티 파일을 찾을 수 없습니다: {coupang_utils_path}")
            
            spec = importlib.util.spec_from_file_location("coupang", coupang_utils_path)
            coupang_module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(coupang_module)
            CoupangAPIUtils = coupang_module.CoupangAPIUtils
        except Exception as e:
            logger.error(f"쿠팡 API 유틸리티를 로드할 수 없습니다: {str(e)}")
            import traceback
            logger.error(traceback.format_exc())
            raise HTTPException(status_code=500, detail=f"쿠팡 API 유틸리티를 로드할 수 없습니다: {str(e)}")
        
        # 쿠팡 API 경로
        api_path = f"/v2/providers/seller_api/apis/api/v1/marketplace/seller-products/{seller_product_id}"
        query_str = ""
        
        # HMAC 서명 생성
        authorization = CoupangAPIUtils.generate_hmac_signature(
            method="GET",
            path=api_path,
            query=query_str,
            body=None,
            access_key=setting.ApiKey,
            secret_key=setting.ApiSecret,
            debug=False
        )
        
        # 쿠팡 API 호출
        base_url = os.getenv("COUPANG_API_BASE_URL", "https://api-gateway.coupang.com")
        api_url = f"{base_url}{api_path}"
        
        headers = {
            "Authorization": authorization,
            "Content-Type": "application/json;charset=UTF-8"
        }
        
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.get(api_url, headers=headers)
                
                if response.status_code == 200:
                    response_data = response.json()
                    if response_data.get("code") == "SUCCESS":
                        return {
                            "success": True,
                            "data": response_data.get("data", {})
                        }
                    else:
                        logger.warning(f"쿠팡 API 응답 오류: {response_data.get('message', 'Unknown error')}")
                        raise HTTPException(
                            status_code=400,
                            detail=f"쿠팡 API 오류: {response_data.get('message', 'Unknown error')}"
                        )
                else:
                    logger.error(f"쿠팡 API 호출 실패: {response.status_code} - {response.text}")
                    raise HTTPException(
                        status_code=response.status_code,
                        detail=f"쿠팡 API 호출 실패: {response.text[:200]}"
                    )
        except httpx.TimeoutException:
            logger.error("쿠팡 API 호출 타임아웃")
            raise HTTPException(status_code=504, detail="쿠팡 API 호출 타임아웃")
        except httpx.RequestError as e:
            logger.error(f"쿠팡 API 호출 실패: {str(e)}")
            raise HTTPException(status_code=502, detail=f"쿠팡 API 호출 실패: {str(e)}")
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting coupang product detail: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/registered-products/{registered_product_id}/approval-status")
async def get_registered_product_approval_status(
    registered_product_id: int,
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """상품 승인/판매상태 조회 (쿠팡 상품 상태변경이력 조회 API 사용)"""
    try:
        registered_product = db.query(RegisteredProduct).join(
            UserMarketplaceSetting,
            RegisteredProduct.UserMarketplaceSettingId == UserMarketplaceSetting.Id
        ).options(
            joinedload(RegisteredProduct.MarketplaceSetting).joinedload(UserMarketplaceSetting.MarketplaceSite)
        ).filter(
            RegisteredProduct.Id == registered_product_id,
            UserMarketplaceSetting.UserId == current_user.Id
        ).first()

        if not registered_product:
            raise HTTPException(status_code=404, detail="등록된 상품을 찾을 수 없습니다.")

        if registered_product.MarketplaceSetting.MarketplaceSite.MarketplaceType != "Coupang":
            raise HTTPException(status_code=400, detail="쿠팡 상품만 지원합니다.")

        marketplace_product_id = registered_product.MarketplaceProductId
        if not marketplace_product_id:
            raise HTTPException(
                status_code=400,
                detail="등록상품ID가 없어 승인상태를 조회할 수 없습니다. 상품 등록이 완료된 후 조회해 주세요."
            )

        setting = registered_product.MarketplaceSetting
        if not setting.ApiKey or not setting.ApiSecret:
            raise HTTPException(status_code=400, detail="API 키가 등록되지 않았습니다.")

        try:
            from pathlib import Path
            import importlib.util
            current_file = Path(__file__).resolve()
            services_path = current_file.parent.parent.parent
            coupang_utils_path = services_path / "marketplace_service" / "utils" / "coupang.py"
            spec = importlib.util.spec_from_file_location("coupang", coupang_utils_path)
            coupang_module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(coupang_module)
            CoupangAPIUtils = coupang_module.CoupangAPIUtils
        except Exception as e:
            logger.error(f"쿠팡 API 유틸리티 로드 실패: {e}")
            raise HTTPException(status_code=500, detail="쿠팡 API 유틸리티를 로드할 수 없습니다.")

        api_path = (
            f"/v2/providers/seller_api/apis/api/v1/marketplace/seller-products/"
            f"{marketplace_product_id}/histories"
        )
        query_str = ""
        authorization = CoupangAPIUtils.generate_hmac_signature(
            method="GET",
            path=api_path,
            query=query_str,
            body=None,
            access_key=setting.ApiKey,
            secret_key=setting.ApiSecret,
            debug=False
        )
        base_url = os.getenv("COUPANG_API_BASE_URL", "https://api-gateway.coupang.com")
        api_url = f"{base_url}{api_path}"
        headers = {
            "Authorization": authorization,
            "Content-Type": "application/json;charset=UTF-8"
        }

        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(api_url, headers=headers)
            try:
                resp_data = response.json() if response.content else {}
            except Exception:
                resp_data = {}
            coupang_code = resp_data.get("code")
            coupang_message = resp_data.get("message", "")

            # 쿠팡 API의 모든 응답코드/메시지를 그대로 담아 반환
            def make_response(success: bool, data: dict) -> dict:
                return {
                    "success": success,
                    "code": coupang_code,
                    "message": coupang_message,
                    "httpStatus": response.status_code,
                    "data": data,
                }

            if response.status_code != 200:
                logger.warning(f"[승인상태] 쿠팡 API 오류: {response.status_code} - {response.text[:200]}")
                return make_response(False, {
                    "statusName": None,
                    "sellerProductId": marketplace_product_id,
                    "sellerProductName": None,
                    "error": response.text[:500] if response.text else None,
                })

            if str(coupang_code) not in ("SUCCESS", "200"):
                return make_response(False, {
                    "statusName": None,
                    "sellerProductId": marketplace_product_id,
                    "sellerProductName": None,
                })

            data_list = resp_data.get("data") or []
            if not data_list or not isinstance(data_list[0], dict):
                return make_response(True, {
                    "statusName": None,
                    "sellerProductId": marketplace_product_id,
                    "sellerProductName": None,
                    "message": "조회 결과 없음",
                })

            # 이력은 최신이 첫 번째(문서 기준). 판매/승인상태는 status 또는 statusName 필드
            first = data_list[0]
            status_name = first.get("status") or first.get("statusName")
            if isinstance(status_name, str):
                status_name = status_name.strip() or None
            else:
                status_name = None
            if status_name:
                registered_product.ApprovalStatusName = status_name
                db.commit()

            comment = first.get("comment") or first.get("rejectReason") or first.get("commentMessage")
            if isinstance(comment, str):
                comment = comment.strip() or None
            else:
                comment = None

            return make_response(True, {
                "statusName": status_name,
                "sellerProductId": marketplace_product_id,
                "sellerProductName": first.get("sellerProductName"),
                "comment": comment,
                "histories": data_list,
                "nextToken": resp_data.get("nextToken"),
            })
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"승인상태 조회 오류: {e}")
        import traceback
        logger.error(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/registered-products")
async def create_registered_product(
    product_data: RegisteredProductCreate,
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """등록된 상품 생성"""
    logger.info("=" * 80)
    logger.info("[상품등록] ========== 상품 등록 요청 시작 ==========")
    logger.info(f"[상품등록] 사용자 ID: {current_user.Id}, 이메일: {current_user.Email}, 이름: {current_user.Name}")
    logger.info(f"[상품등록] 요청 데이터: product_id={product_data.product_id}, marketplace_setting_id={product_data.marketplace_setting_id}")
    logger.info(f"[상품등록] upload_options: {product_data.upload_options}")
    
    try:
        # 마켓플레이스 설정이 사용자 소유인지 확인
        logger.info(f"[상품등록] 1단계: 마켓플레이스 설정 확인 (ID: {product_data.marketplace_setting_id})")
        marketplace_setting = db.query(UserMarketplaceSetting).filter(
            UserMarketplaceSetting.Id == product_data.marketplace_setting_id,
            UserMarketplaceSetting.UserId == current_user.Id
        ).first()
        
        if not marketplace_setting:
            logger.error(f"[상품등록] 마켓플레이스 설정을 찾을 수 없음 (ID: {product_data.marketplace_setting_id}, User ID: {current_user.Id})")
            raise HTTPException(status_code=404, detail="마켓플레이스 설정을 찾을 수 없습니다.")
        
        logger.info(f"[상품등록] 마켓플레이스 설정 확인 완료: {marketplace_setting.MarketplaceSite.MarketplaceName} ({marketplace_setting.MarketplaceSite.MarketplaceType})")
        
        # 상품 존재 확인
        logger.info(f"[상품등록] 2단계: 상품 존재 확인 (ID: {product_data.product_id})")
        product = db.query(CrawledProduct).filter(
            CrawledProduct.Id == product_data.product_id
        ).first()
        
        if not product:
            logger.error(f"[상품등록] 상품을 찾을 수 없음 (ID: {product_data.product_id})")
            raise HTTPException(status_code=404, detail="상품을 찾을 수 없습니다.")
        
        logger.info(f"[상품등록] 상품 확인 완료: {product.ProductName}")
        logger.info(f"[상품등록] 상품 정보: ID={product.Id}, 가격={product.Price}, 카테고리={product.Category}, URL={product.ProductUrl}")
        
        # 등록된 상품 생성
        logger.info(f"[상품등록] 3단계: 등록된 상품 레코드 생성")
        # upload_options가 dict인 경우 JSON 문자열로 변환
        upload_options_str = None
        if product_data.upload_options:
            if isinstance(product_data.upload_options, dict):
                upload_options_str = json.dumps(product_data.upload_options, ensure_ascii=False)
            else:
                upload_options_str = str(product_data.upload_options)
        
        registered_product = RegisteredProduct(
            ProductId=product_data.product_id,
            UserMarketplaceSettingId=product_data.marketplace_setting_id,
            Status="pending",
            UploadOptions=upload_options_str
        )
        
        logger.info(f"[상품등록] 등록된 상품 객체 생성 완료: ProductId={registered_product.ProductId}, Status={registered_product.Status}")
        
        db.add(registered_product)
        logger.info(f"[상품등록] 4단계: 데이터베이스에 추가 및 커밋")
        db.commit()
        db.refresh(registered_product)
        logger.info(f"[상품등록] 데이터베이스 커밋 완료: RegisteredProduct ID={registered_product.Id}")
        
        # 쿠팡 API 호출 (마켓플레이스가 쿠팡인 경우)
        if marketplace_setting.MarketplaceSite.MarketplaceType == "Coupang":
            logger.info(f"[상품등록] 5단계: 쿠팡 API 호출 시작")
            try:
                # 쿠팡 API 클라이언트 초기화 (패키지로 import하여 .coupang 상대 import 동작)
                import sys
                from pathlib import Path
                
                current_file = Path(__file__)
                services_path = current_file.parent.parent.parent
                if str(services_path) not in sys.path:
                    sys.path.insert(0, str(services_path))
                import marketplace_service.utils.coupang_client as coupang_client_module
                CoupangAPIClient = coupang_client_module.CoupangAPIClient
                
                if not marketplace_setting.ApiKey or not marketplace_setting.ApiSecret:
                    raise ValueError("쿠팡 API 키가 설정되지 않았습니다.")
                
                # vendor_id 추출 (UserConfiguration에서)
                vendor_id = None
                if marketplace_setting.UserConfiguration:
                    try:
                        config = json.loads(marketplace_setting.UserConfiguration)
                        vendor_id = config.get('vendor_id') or config.get('vendorId') or config.get('company_code')
                    except:
                        pass
                
                # vendor_id가 없으면 기본값 사용 (실제로는 설정에서 가져와야 함)
                if not vendor_id:
                    logger.warning(f"[상품등록] vendor_id를 찾을 수 없어 기본값 사용")
                    vendor_id = "A00012345"  # 기본값 (실제로는 설정에서 가져와야 함)
                
                # 상품 데이터를 쿠팡 API 형식으로 변환
                coupang_product_data = _convert_to_coupang_product_data(product, product_data.upload_options, db=db)
                coupang_product_data["vendorId"] = vendor_id
                
                # vendor_user_id 조회 (컬럼 우선, 없으면 UserConfiguration)
                vendor_user_id_for_category = marketplace_setting.VendorUserId
                if not vendor_user_id_for_category and marketplace_setting.UserConfiguration:
                    try:
                        config = json.loads(marketplace_setting.UserConfiguration)
                        vendor_user_id_for_category = config.get('vendor_user_id') or config.get('vendorUserId')
                    except:
                        pass
                
                # 카테고리 코드가 없으면 카테고리 추천 API 호출
                current_category_code = coupang_product_data.get("displayCategoryCode")
                logger.info(f"[상품등록] 현재 displayCategoryCode: {current_category_code} (타입: {type(current_category_code)})")
                
                if not current_category_code or current_category_code == 0:
                    try:
                        # 프록시를 통해 쿠팡 카테고리 추천 API 직접 호출
                        marketplace_url = os.getenv("MARKETPLACE_SERVICE_URL", "http://localhost:8000")
                        logger.info(f"[상품등록] 카테고리 코드 없음(0), 카테고리 추천 API 호출 중...")
                        logger.info(f"[상품등록] marketplace_url: {marketplace_url}")
                        
                        # 상호명 제거 처리
                        original_product_name = coupang_product_data.get("sellerProductName", "상품명")
                        cleaned_product_name = _remove_store_name_from_title(original_product_name, db)
                        
                        logger.info(f"[상품등록] 원본 상품명: {original_product_name}")
                        logger.info(f"[상품등록] 상호명 제거 후: {cleaned_product_name}")
                        logger.info(f"[상품등록] 브랜드: {coupang_product_data.get('brand')}")
                        
                        # 쿠팡 카테고리 추천 API: POST /v2/providers/openapi/apis/api/v1/categorization/predict
                        coupang_api_path = "v2/providers/openapi/apis/api/v1/categorization/predict"
                        
                        async with httpx.AsyncClient(timeout=30.0) as http_client:
                            request_url = f"{marketplace_url}/api/marketplace/proxy/{coupang_api_path}"
                            request_headers = {
                                "X-Coupang-Access-Key": marketplace_setting.ApiKey,
                                "X-Coupang-Secret-Key": marketplace_setting.ApiSecret,
                                "X-Coupang-Vendor-Id": vendor_id,
                                "X-Coupang-Vendor-User-Id": vendor_user_id_for_category or "",
                                "Content-Type": "application/json",
                            }
                            # 쿠팡 API 요청 형식 (상호명 제거된 상품명 사용)
                            request_json = {
                                "productName": cleaned_product_name
                            }
                            
                            # 카테고리 추천 API 호출 파라미터 로그
                            logger.info(f"[상품등록] ========== 카테고리 추천 API 호출 시작 ==========")
                            logger.info(f"[상품등록] 요청 URL: {request_url}")
                            logger.info(f"[상품등록] 요청 메서드: POST")
                            logger.info(f"[상품등록] 요청 본문 (JSON): {json.dumps(request_json, ensure_ascii=False)}")
                            logger.info(f"[상품등록] 요청 헤더:")
                            logger.info(f"[상품등록]   - X-Coupang-Access-Key: {marketplace_setting.ApiKey[:20]}...")
                            logger.info(f"[상품등록]   - X-Coupang-Secret-Key: {marketplace_setting.ApiSecret[:20]}...")
                            logger.info(f"[상품등록]   - X-Coupang-Vendor-Id: {vendor_id}")
                            logger.info(f"[상품등록]   - X-Coupang-Vendor-User-Id: {vendor_user_id_for_category or '(없음)'}")
                            logger.info(f"[상품등록]   - Content-Type: application/json")
                            
                            category_response = await http_client.post(
                                request_url,
                                headers=request_headers,
                                json=request_json
                            )
                            
                            logger.info(f"[상품등록] ========== 카테고리 추천 API 응답 ==========")
                            logger.info(f"[상품등록] 응답 상태 코드: {category_response.status_code}")
                            logger.info(f"[상품등록] 응답 헤더: {dict(category_response.headers)}")
                            logger.info(f"[상품등록] 응답 본문 (원본): {category_response.text[:500] if category_response.text else 'empty'}")
                            
                            if category_response.status_code == 200:
                                category_result = category_response.json()
                                logger.info(f"[상품등록] 카테고리 추천 API 응답 JSON: {json.dumps(category_result, ensure_ascii=False)[:1000]}")
                                
                                # 쿠팡 API 응답 구조: { "code": 200, "message": "OK", "data": { "predictedCategoryId": "...", "predictedCategoryName": "...", ... } }
                                data = category_result.get("data")
                                if data:
                                    logger.info(f"[상품등록] data 타입: {type(data)}")
                                    logger.info(f"[상품등록] data 내용: {json.dumps(data, ensure_ascii=False)[:500] if isinstance(data, (dict, list)) else str(data)[:500]}")
                                    
                                    # 응답 형식에 따라 카테고리 코드 추출
                                    if isinstance(data, dict):
                                        # 실제 API 응답: data가 딕셔너리이고 predictedCategoryId가 직접 포함됨
                                        category_code = data.get("predictedCategoryId") or data.get("displayCategoryCode")
                                        if category_code:
                                            coupang_product_data["displayCategoryCode"] = int(category_code)
                                            logger.info(f"[상품등록] 추천 카테고리 코드 설정 완료: {category_code} (카테고리명: {data.get('predictedCategoryName', 'N/A')})")
                                        else:
                                            logger.warning(f"[상품등록] data에서 predictedCategoryId를 찾을 수 없음: {data}")
                                    elif isinstance(data, list) and len(data) > 0:
                                        # 리스트 형식 응답 (호환성 유지)
                                        first_item = data[0]
                                        logger.info(f"[상품등록] first_item: {first_item}")
                                        category_code = first_item.get("predictedCategoryId") or first_item.get("displayCategoryCode")
                                        if category_code:
                                            coupang_product_data["displayCategoryCode"] = int(category_code)
                                            logger.info(f"[상품등록] 추천 카테고리 코드 설정 완료: {category_code}")
                                        else:
                                            logger.warning(f"[상품등록] first_item에서 카테고리 코드를 찾을 수 없음")
                                    else:
                                        logger.warning(f"[상품등록] 예상치 못한 data 형식: {type(data)}")
                                else:
                                    logger.warning(f"[상품등록] data 없음")
                            else:
                                logger.warning(f"[상품등록] 카테고리 추천 API 호출 실패: {category_response.status_code} - {category_response.text[:200]}")
                                # 카테고리 추천 실패 시 기본값 사용하지 않음 (0으로 유지)
                                coupang_product_data["displayCategoryCode"] = 0
                                logger.warning(f"[상품등록] 카테고리 추천 실패로 인해 displayCategoryCode를 0으로 유지합니다.")
                    except Exception as cat_error:
                        logger.warning(f"[상품등록] 카테고리 추천 API 호출 예외: {str(cat_error)}")
                        import traceback
                        logger.warning(f"[상품등록] 스택트레이스: {traceback.format_exc()}")
                        # 예외 발생 시에도 기본값 사용하지 않음 (0으로 유지)
                        coupang_product_data["displayCategoryCode"] = 0
                        logger.warning(f"[상품등록] 카테고리 추천 예외로 인해 displayCategoryCode를 0으로 유지합니다.")
                else:
                    logger.info(f"[상품등록] 카테고리 코드가 이미 설정됨: {current_category_code}")
                
                logger.info(f"[상품등록] 최종 displayCategoryCode: {coupang_product_data.get('displayCategoryCode')}")
                
                # 카테고리 메타 정보 조회하여 고시정보 생성
                final_category_code = coupang_product_data.get('displayCategoryCode')
                logger.info(f"[상품등록] ========== 고시정보 자동 생성 시작 ==========")
                logger.info(f"[상품등록] 최종 카테고리 코드: {final_category_code} (타입: {type(final_category_code)})")
                logger.info(f"[상품등록] 상품명: {product.ProductName}")
                logger.info(f"[상품등록] 상품 원산지: {getattr(product, 'Origin', None)}")
                logger.info(f"[상품등록] 브랜드: {coupang_product_data.get('brand')}")
                
                if final_category_code and final_category_code != 0:
                    try:
                        logger.info(f"[상품등록] 카테고리 메타 정보 조회 시작: {final_category_code}")
                        marketplace_url = os.getenv("MARKETPLACE_SERVICE_URL", "http://localhost:8000")
                        
                        # 카테고리 메타 정보 조회 API 호출
                        async with httpx.AsyncClient(timeout=30.0) as http_client:
                            meta_api_path = f"v2/providers/seller_api/apis/api/v1/marketplace/meta/display-categories/{final_category_code}"
                            meta_request_url = f"{marketplace_url}/api/marketplace/proxy/{meta_api_path}"
                            
                            logger.info(f"[상품등록] [고시정보] 기본 메타 정보 조회 API 호출")
                            logger.info(f"[상품등록] [고시정보] 요청 URL: {meta_request_url}")
                            logger.info(f"[상품등록] [고시정보] 요청 메서드: GET")
                            
                            meta_response = await http_client.get(
                                meta_request_url,
                                headers={
                                    "X-Coupang-Access-Key": marketplace_setting.ApiKey,
                                    "X-Coupang-Secret-Key": marketplace_setting.ApiSecret,
                                    "X-Coupang-Vendor-Id": vendor_id,
                                    "X-Coupang-Vendor-User-Id": vendor_user_id_for_category or "",
                                }
                            )
                            
                            logger.info(f"[상품등록] [고시정보] 기본 메타 정보 조회 응답 상태: {meta_response.status_code}")
                            logger.info(f"[상품등록] [고시정보] 기본 메타 정보 조회 응답 본문: {meta_response.text[:500] if meta_response.text else 'empty'}")
                            
                            if meta_response.status_code == 200:
                                meta_result = meta_response.json()
                                logger.info(f"[상품등록] [고시정보] 기본 메타 정보 응답 JSON: {json.dumps(meta_result, ensure_ascii=False)[:1000]}")
                                meta_data = meta_result.get("data", meta_result)
                                logger.info(f"[상품등록] [고시정보] 추출된 meta_data 타입: {type(meta_data)}")
                                logger.info(f"[상품등록] [고시정보] meta_data 키 목록: {list(meta_data.keys()) if isinstance(meta_data, dict) else 'N/A'}")
                                
                                # 상세 메타 정보 조회
                                try:
                                    detail_api_path = f"v2/providers/seller_api/apis/api/v1/marketplace/meta/category-related-metas/display-category-codes/{final_category_code}"
                                    detail_request_url = f"{marketplace_url}/api/marketplace/proxy/{detail_api_path}"
                                    
                                    logger.info(f"[상품등록] [고시정보] 상세 메타 정보 조회 API 호출")
                                    logger.info(f"[상품등록] [고시정보] 요청 URL: {detail_request_url}")
                                    
                                    detail_response = await http_client.get(
                                        detail_request_url,
                                        headers={
                                            "X-Coupang-Access-Key": marketplace_setting.ApiKey,
                                            "X-Coupang-Secret-Key": marketplace_setting.ApiSecret,
                                            "X-Coupang-Vendor-Id": vendor_id,
                                            "X-Coupang-Vendor-User-Id": vendor_user_id_for_category or "",
                                        }
                                    )
                                    
                                    logger.info(f"[상품등록] [고시정보] 상세 메타 정보 조회 응답 상태: {detail_response.status_code}")
                                    logger.info(f"[상품등록] [고시정보] 상세 메타 정보 조회 응답 본문: {detail_response.text[:500] if detail_response.text else 'empty'}")
                                    
                                    if detail_response.status_code == 200:
                                        detail_result = detail_response.json()
                                        logger.info(f"[상품등록] [고시정보] 상세 메타 정보 응답 JSON: {json.dumps(detail_result, ensure_ascii=False)[:1000]}")
                                        detail_data = detail_result.get("data", detail_result)
                                        logger.info(f"[상품등록] [고시정보] 추출된 detail_data 타입: {type(detail_data)}")
                                        logger.info(f"[상품등록] [고시정보] detail_data 키 목록: {list(detail_data.keys()) if isinstance(detail_data, dict) else 'N/A'}")
                                        
                                        if isinstance(meta_data, dict) and isinstance(detail_data, dict):
                                            meta_data.update(detail_data)
                                            logger.info(f"[상품등록] [고시정보] 메타 데이터 병합 완료")
                                            logger.info(f"[상품등록] [고시정보] 병합 후 meta_data 키 목록: {list(meta_data.keys())}")
                                        else:
                                            logger.warning(f"[상품등록] [고시정보] 메타 데이터 병합 실패: meta_data 타입={type(meta_data)}, detail_data 타입={type(detail_data)}")
                                    else:
                                        logger.warning(f"[상품등록] [고시정보] 상세 메타 정보 조회 실패: {detail_response.status_code} - {detail_response.text[:200]}")
                                except Exception as detail_error:
                                    logger.warning(f"[상품등록] [고시정보] 상세 메타 정보 조회 실패: {str(detail_error)}")
                                    import traceback
                                    logger.warning(f"[상품등록] [고시정보] 상세 메타 정보 조회 스택트레이스: {traceback.format_exc()}")
                                
                                # 고시정보 자동 생성
                                logger.info(f"[상품등록] [고시정보] ========== 고시정보 자동 생성 로직 시작 ==========")
                                notice_categories = meta_data.get("noticeCategories")
                                logger.info(f"[상품등록] [고시정보] noticeCategories 존재 여부: {notice_categories is not None}")
                                logger.info(f"[상품등록] [고시정보] noticeCategories 타입: {type(notice_categories)}")
                                
                                if notice_categories:
                                    if isinstance(notice_categories, list):
                                        logger.info(f"[상품등록] [고시정보] noticeCategories 개수: {len(notice_categories)}")
                                        for idx, notice_cat in enumerate(notice_categories):
                                            logger.info(f"[상품등록] [고시정보] 고시 카테고리 [{idx}]: {notice_cat.get('noticeCategoryName')}")
                                            detail_names = notice_cat.get("noticeCategoryDetailNames", [])
                                            logger.info(f"[상품등록] [고시정보]   - 상세 항목 개수: {len(detail_names)}")
                                            for detail_idx, detail in enumerate(detail_names):
                                                logger.info(f"[상품등록] [고시정보]   - 상세 항목 [{detail_idx}]: {detail.get('noticeCategoryDetailName')} (필수: {detail.get('required')})")
                                    
                                    notices = []
                                    # 도매꾹 ProductNotice 파싱 (고시·A/S 우선 사용)
                                    product_notice_dict = _parse_product_notice(product)
                                    if product_notice_dict:
                                        logger.info(f"[상품등록] [고시정보] 도매꾹 ProductNotice 항목 수: {len(product_notice_dict)}")
                                    
                                    # 쿠팡 API: 아이템당 하나의 고시 카테고리만 허용 (4 subschemas matched instead of one 방지) → 첫 번째만 사용
                                    notice_cats_to_use = (notice_categories or [])[:1]
                                    if len(notice_categories or []) > 1:
                                        logger.info(f"[상품등록] [고시정보] 고시 카테고리 1개만 사용(첫 번째): {(notice_cats_to_use[0].get('noticeCategoryName') if notice_cats_to_use else '')}")
                                    # 선택된 고시 카테고리(첫 번째)에 대해서만 notices 생성
                                    for notice_cat in notice_cats_to_use:
                                        notice_category_name = notice_cat.get("noticeCategoryName", "")
                                        logger.info(f"[상품등록] [고시정보] 고시 카테고리 처리: {notice_category_name}")
                                        
                                        detail_names = notice_cat.get("noticeCategoryDetailNames", [])
                                        for detail_idx, detail in enumerate(detail_names):
                                            is_required = detail.get("required") == "MANDATORY"
                                            detail_name = detail.get("noticeCategoryDetailName", "")
                                            logger.info(f"[상품등록] [고시정보]   - 항목 [{detail_idx}]: {detail_name} (필수: {is_required})")
                                            
                                            if is_required:
                                                content = _get_notice_content_from_domaekkuk(detail_name, product_notice_dict, product)
                                                if content:
                                                    logger.info(f"[상품등록] [고시정보]     → 도매꾹 ProductNotice 사용: {detail_name} = {content[:50]}...")
                                                else:
                                                    # 기존 상품 데이터를 기반으로 자동 입력
                                                    if "품명" in detail_name or "모델명" in detail_name:
                                                        content = coupang_product_data.get("sellerProductName", product.ProductName)
                                                        logger.info(f"[상품등록] [고시정보]     → 매핑: 품명/모델명 → {content}")
                                                    elif "제조국" in detail_name or "원산지" in detail_name:
                                                        content = getattr(product, 'Origin', None) or "대한민국"
                                                        logger.info(f"[상품등록] [고시정보]     → 매핑: 제조국/원산지 → {content}")
                                                    elif "제조자" in detail_name or "수입자" in detail_name:
                                                        content = coupang_product_data.get("brand", "기본제조자")
                                                        logger.info(f"[상품등록] [고시정보]     → 매핑: 제조자/수입자 → {content}")
                                                    elif "전화번호" in detail_name or "연락처" in detail_name or "상담" in detail_name:
                                                        content = coupang_product_data.get("afterServiceContactNumber") or "쿠팡고객센터 1577-7011"
                                                        logger.info(f"[상품등록] [고시정보]     → 매핑: 전화번호 → {content}")
                                                    elif "색상" in detail_name:
                                                        content = "상세페이지 참조"
                                                        logger.info(f"[상품등록] [고시정보]     → 매핑: 색상 → {content}")
                                                    elif "크기" in detail_name or "사이즈" in detail_name:
                                                        content = "상세페이지 참조"
                                                        logger.info(f"[상품등록] [고시정보]     → 매핑: 크기/사이즈 → {content}")
                                                    elif "재질" in detail_name or "소재" in detail_name:
                                                        content = "상세페이지 참조"
                                                        logger.info(f"[상품등록] [고시정보]     → 매핑: 재질/소재 → {content}")
                                                    elif "구성품" in detail_name:
                                                        content = "상세페이지 참조"
                                                        logger.info(f"[상품등록] [고시정보]     → 매핑: 구성품 → {content}")
                                                    elif "인증" in detail_name or "허가" in detail_name:
                                                        content = "해당없음"
                                                        logger.info(f"[상품등록] [고시정보]     → 매핑: 인증/허가 → {content}")
                                                    elif "KC" in detail_name:
                                                        content = "해당없음"
                                                        logger.info(f"[상품등록] [고시정보]     → 매핑: KC → {content}")
                                                    else:
                                                        content = "상세페이지 참조"
                                                        logger.info(f"[상품등록] [고시정보]     → 매핑: 기타 → {content}")
                                                
                                                notices.append({
                                                    "noticeCategoryName": notice_category_name,
                                                    "noticeCategoryDetailName": detail_name,
                                                    "content": content
                                                })
                                                logger.info(f"[상품등록] [고시정보]     → 고시정보 추가 완료: {detail_name} = {content}")
                                    
                                    if notices:
                                        coupang_product_data["notices"] = notices
                                        for it in coupang_product_data.get("items", []):
                                            it["notices"] = notices
                                        logger.info(f"[상품등록] [고시정보] ========== 고시정보 자동 생성 완료 ==========")
                                        logger.info(f"[상품등록] [고시정보] 생성된 고시정보 개수: {len(notices)}개")
                                        logger.info(f"[상품등록] [고시정보] 생성된 고시정보 전체:")
                                        for idx, notice in enumerate(notices):
                                            logger.info(f"[상품등록] [고시정보]   [{idx}] {notice.get('noticeCategoryName')} > {notice.get('noticeCategoryDetailName')} = {notice.get('content')}")
                                    else:
                                        logger.warning(f"[상품등록] [고시정보] 필수 고시정보 항목이 없음")
                                else:
                                    logger.info(f"[상품등록] [고시정보] 카테고리 메타 정보에 noticeCategories가 없음")
                                    if isinstance(meta_data, dict):
                                        logger.info(f"[상품등록] [고시정보] meta_data 전체 키: {list(meta_data.keys())}")
                            else:
                                logger.warning(f"[상품등록] [고시정보] 카테고리 메타 정보 조회 실패: {meta_response.status_code} - {meta_response.text[:200]}")
                    except Exception as meta_error:
                        logger.warning(f"[상품등록] [고시정보] 카테고리 메타 정보 조회 중 오류: {str(meta_error)}")
                        import traceback
                        logger.warning(f"[상품등록] [고시정보] 메타 정보 조회 스택트레이스: {traceback.format_exc()}")
                else:
                    logger.info(f"[상품등록] [고시정보] 카테고리 코드가 없거나 0이어서 고시정보 생성 건너뜀")
                
                logger.info(f"[상품등록] ========== 고시정보 자동 생성 종료 ==========")
                
                # vendor_user_id 설정 (컬럼 우선, 없으면 UserConfiguration)
                vendor_user_id = marketplace_setting.VendorUserId
                if not vendor_user_id and marketplace_setting.UserConfiguration:
                    try:
                        config = json.loads(marketplace_setting.UserConfiguration)
                        vendor_user_id = config.get('vendor_user_id') or config.get('vendorUserId')
                    except:
                        pass
                if vendor_user_id:
                    coupang_product_data["vendorUserId"] = vendor_user_id
                
                # 출고지·반품센터 0번째 자동 적용 (상품 자동등록)
                await _apply_outbound_return_from_api(
                    coupang_product_data=coupang_product_data,
                    marketplace_setting=marketplace_setting,
                    vendor_id=vendor_id,
                    vendor_user_id=vendor_user_id,
                    log_prefix="[상품등록]",
                )
                
                logger.info(f"[상품등록] 쿠팡 API 요청 데이터 준비 완료")
                api_request_message = json.dumps(coupang_product_data, ensure_ascii=False, indent=2)
                
                # 요청 메시지만 저장하고 API 호출은 하지 않음 (사용자 확인 대기)
                registered_product.Status = "pending"
                registered_product.ApiRequestMessage = api_request_message
                sp = _extract_sale_price_from_coupang_data(coupang_product_data)
                if sp is not None:
                    registered_product.SalePrice = sp
                db.commit()
                db.refresh(registered_product)
                
                logger.info(f"[상품등록] 쿠팡 API 요청 메시지 저장 완료 (사용자 확인 대기)")
                logger.info(f"[상품등록] 실제 API 호출은 /registered-products/{registered_product.Id}/confirm-and-register 엔드포인트를 통해 진행됩니다.")
                
            except Exception as api_error:
                logger.error(f"[상품등록] 쿠팡 API 요청 메시지 생성 실패: {str(api_error)}")
                import traceback
                logger.error(f"[상품등록] API 에러 스택:\n{traceback.format_exc()}")
                
                registered_product.Status = "failed"
                registered_product.ErrorMessage = f"요청 메시지 생성 실패: {str(api_error)}"
                db.commit()
                db.refresh(registered_product)
        
        # 원본 = AS_Products 테이블 정보만 (쿠팡 API 호출/가공 없음)
        product_origin = None
        if product:
            p = product
            product_origin = {
                "id": p.Id,
                "source_product_id": p.SourceProductId,
                "product_name": p.ProductName,
                "category": p.Category,
                "category_code": p.CategoryCode,
                "price": float(p.Price) if p.Price is not None else None,
                "product_url": p.ProductUrl,
                "image_urls": p.ImageUrls,
                "stock_quantity": p.StockQuantity,
                "origin": p.Origin,
                "option_info": p.OptionInfo,
                "delivery_info": p.DeliveryInfo,
                "product_info": p.ProductInfo,
                "product_notice": p.ProductNotice,
                "crawled_at": p.CrawledAt.isoformat() if p.CrawledAt else None,
            }
        
        result = {
            "success": True,
            "data": {
                "id": registered_product.Id,
                "product_id": registered_product.ProductId,
                "marketplace_setting_id": registered_product.UserMarketplaceSettingId,
                "status": registered_product.Status,
                "marketplace_product_id": registered_product.MarketplaceProductId,
                "api_request_message": registered_product.ApiRequestMessage,  # 사용자 확인용
                "product_origin": product_origin,
                "created_at": registered_product.CreatedAt.isoformat() if registered_product.CreatedAt else None,
            }
        }
        
        logger.info(f"[상품등록] ========== 상품 등록 완료 ==========")
        logger.info(f"[상품등록] 최종 상태: {registered_product.Status}")
        logger.info(f"[상품등록] 응답 데이터: {result}")
        logger.info("=" * 80)
        
        return result
    except HTTPException as e:
        logger.error(f"[상품등록] HTTP 예외 발생: status_code={e.status_code}, detail={e.detail}")
        logger.info("=" * 80)
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"[상품등록] ========== 상품 등록 실패 ==========")
        logger.error(f"[상품등록] 에러 타입: {type(e).__name__}")
        logger.error(f"[상품등록] 에러 메시지: {str(e)}")
        import traceback
        logger.error(f"[상품등록] 스택 트레이스:\n{traceback.format_exc()}")
        logger.info("=" * 80)
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/registered-products/{registered_product_id}")
async def update_registered_product(
    registered_product_id: int,
    product_data: RegisteredProductUpdate,
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """등록된 상품 수정"""
    try:
        registered_product = db.query(RegisteredProduct).join(
            UserMarketplaceSetting
        ).filter(
            RegisteredProduct.Id == registered_product_id,
            UserMarketplaceSetting.UserId == current_user.Id
        ).first()
        
        if not registered_product:
            raise HTTPException(status_code=404, detail="등록된 상품을 찾을 수 없습니다.")
        
        if product_data.upload_options is not None:
            registered_product.UploadOptions = product_data.upload_options
        if product_data.status is not None:
            registered_product.Status = product_data.status
        
        registered_product.UpdatedAt = datetime.now()
        
        db.commit()
        db.refresh(registered_product)
        
        return {
            "success": True,
            "data": {
                "id": registered_product.Id,
                "status": registered_product.Status,
                "updated_at": registered_product.UpdatedAt.isoformat() if registered_product.UpdatedAt else None,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error updating registered product: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/registered-products/{registered_product_id}")
async def delete_registered_product(
    registered_product_id: int,
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """등록된 상품 삭제. 쿠팡인 경우 쿠팡 API 삭제 후 DB 삭제."""
    try:
        registered_product = (
            db.query(RegisteredProduct)
            .options(
                joinedload(RegisteredProduct.MarketplaceSetting).joinedload(UserMarketplaceSetting.MarketplaceSite)
            )
            .join(UserMarketplaceSetting, RegisteredProduct.UserMarketplaceSettingId == UserMarketplaceSetting.Id)
            .filter(
                RegisteredProduct.Id == registered_product_id,
                UserMarketplaceSetting.UserId == current_user.Id
            )
            .first()
        )
        if not registered_product:
            raise HTTPException(status_code=404, detail="등록된 상품을 찾을 수 없습니다.")

        marketplace_setting = registered_product.MarketplaceSetting
        marketplace_type = marketplace_setting.MarketplaceSite.MarketplaceType if (marketplace_setting and marketplace_setting.MarketplaceSite) else None

        if marketplace_type == "Coupang" and marketplace_setting and (marketplace_setting.ApiKey and marketplace_setting.ApiSecret):
            seller_product_id_raw = registered_product.MarketplaceProductId
            if not seller_product_id_raw or not str(seller_product_id_raw).strip():
                raise HTTPException(
                    status_code=400,
                    detail="쿠팡 등록상품ID가 없어 삭제할 수 없습니다. 먼저 쿠팡에 상품을 등록한 뒤 삭제해 주세요."
                )
            try:
                seller_product_id = int(float(str(seller_product_id_raw).strip()))
            except (ValueError, TypeError):
                raise HTTPException(status_code=400, detail="등록상품ID(sellerProductId)는 숫자형으로 입력해 주세요.")

            try:
                import importlib.util
                from pathlib import Path
                current_file = Path(__file__).resolve()
                services_path = current_file.parent.parent.parent
                coupang_utils_path = services_path / "marketplace_service" / "utils" / "coupang.py"
                if not coupang_utils_path.exists():
                    raise ImportError(f"쿠팡 API 유틸리티 파일을 찾을 수 없습니다: {coupang_utils_path}")
                spec = importlib.util.spec_from_file_location("coupang", coupang_utils_path)
                coupang_module = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(coupang_module)
                CoupangAPIUtils = coupang_module.CoupangAPIUtils
            except Exception as e:
                logger.error(f"쿠팡 API 유틸리티 로드 실패: {str(e)}")
                raise HTTPException(status_code=500, detail=f"쿠팡 API 유틸리티를 로드할 수 없습니다: {str(e)}")

            api_path = f"/v2/providers/seller_api/apis/api/v1/marketplace/seller-products/{seller_product_id}"
            query_str = ""
            authorization = CoupangAPIUtils.generate_hmac_signature(
                method="DELETE",
                path=api_path,
                query=query_str,
                body=None,
                access_key=marketplace_setting.ApiKey,
                secret_key=marketplace_setting.ApiSecret,
                debug=False
            )
            base_url = os.getenv("COUPANG_API_BASE_URL", "https://api-gateway.coupang.com")
            api_url = f"{base_url}{api_path}"
            headers = {
                "Authorization": authorization,
                "Content-Type": "application/json;charset=UTF-8"
            }
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.delete(api_url, headers=headers)
                body = response.json() if response.text else {}
                if response.status_code != 200:
                    msg = body.get("message", response.text[:200] if response.text else "삭제 요청이 거부되었습니다.")
                    raise HTTPException(status_code=response.status_code, detail=msg)
                if body.get("code") != "SUCCESS":
                    raise HTTPException(
                        status_code=400,
                        detail=body.get("message", "삭제가 불가능한 상태입니다. 상품이 승인대기중이 아니며, 옵션(아이템)이 모두 판매중지된 경우에만 삭제 가능합니다.")
                    )
        # DB 삭제 (비쿠팡 또는 쿠팡 API 삭제 성공 후)
        db.delete(registered_product)
        db.commit()
        return {"success": True, "message": "등록된 상품이 삭제되었습니다."}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error deleting registered product: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


from pydantic import BaseModel


def _default_item_attributes(item_name: str, item_index: int = 0) -> list:
    """
    쿠팡 API 필수 구매옵션(속성)이 없을 때 사용할 기본값.
    - 수량: 1개 (대부분 카테고리 공통)
    - 색상: item_index가 0이면 '단일', 1 이상이면 '옵션2', '옵션3' ... (중복된 옵션값 방지)
    """
    color_value = "단일" if item_index <= 0 else f"옵션{item_index + 1}"
    return [
        {"attributeTypeName": "수량", "attributeValueName": "1개"},
        {"attributeTypeName": "색상", "attributeValueName": color_value},
    ]


def _is_valid_document_url(url: str) -> bool:
    """
    구비서류/이미지 다운로드용 URL 검증.
    쿠팡 문서: 80, 443 포트만 사용 가능. http(s):// 로 시작해야 함.
    placeholder('해당없음', '상세페이지 참조' 등) 또는 비어있는 값은 False.
    """
    if not url or not isinstance(url, str):
        return False
    s = url.strip()
    if not s or len(s) < 12:  # "https://a.b" 최소
        return False
    placeholders = ("해당없음", "상세페이지 참조", "해당 없음", "없음", "N/A", "null")
    if s in placeholders or any(p in s for p in placeholders):
        return False
    if not (s.startswith("http://") or s.startswith("https://")):
        return False
    # 포트 검사: :8080, :3000 등 명시적 포트가 80, 443이 아니면 거부
    try:
        from urllib.parse import urlparse
        parsed = urlparse(s)
        if parsed.port is not None and parsed.port not in (80, 443):
            return False
    except Exception:
        pass
    return True


# 쿠팡 API 업체이미지경로(vendorPath) 최대 길이
VENDOR_PATH_MAX_LEN = 200
# 쿠팡 이미지 규격: 대표(REPRESENTATION)·기타(DETAIL) 공통 — 최대 10MB, 최소 500×500px, 최대 5000×5000px
COUPANG_IMAGE_SPEC = "대표이미지/기타이미지(DETAIL): 최대 10MB, 최소 500×500px, 최대 5000×5000px"
COUPANG_IMAGE_MAX_BYTES = 10 * 1024 * 1024  # 10MB


def _is_image_url_accessible_by_coupang(url: str) -> bool:
    """쿠팡 서버가 이미지를 가져올 수 있는 URL인지 검사. localhost/127.0.0.1/비공개는 False."""
    if not url or not isinstance(url, str):
        return False
    u = url.strip()
    if not u.startswith("http://") and not u.startswith("https://"):
        return False
    try:
        from urllib.parse import urlparse
        parsed = urlparse(u)
        host = (parsed.hostname or "").lower()
        if host in ("localhost", "127.0.0.1", "::1", "0.0.0.0"):
            return False
        if host.startswith("127.") or host.startswith("10.") or host.startswith("192.168.") or host.startswith("172."):
            return False
    except Exception:
        return False
    return True


def _collect_inaccessible_image_paths(coupang_product_data: Dict[str, Any]) -> List[Tuple[int, int, str]]:
    """items[].images[].vendorPath 중 쿠팡이 접근할 수 없는 URL 목록 반환. (item_idx, image_idx, path)."""
    out: List[Tuple[int, int, str]] = []
    items = coupang_product_data.get("items") or []
    for i, item in enumerate(items):
        if not isinstance(item, dict):
            continue
        for j, im in enumerate(item.get("images") or []):
            if not isinstance(im, dict):
                continue
            path = im.get("vendorPath") or im.get("vendor_path") or ""
            path = (path if isinstance(path, str) else str(path)).strip()
            if path and not _is_image_url_accessible_by_coupang(path):
                out.append((i, j, path[:80]))
    return out
COUPANG_IMAGE_MIN_SIDE = 500
COUPANG_IMAGE_MAX_SIDE = 5000

# 리사이즈 이미지 저장 디렉터리 (규격 자동 보정용)
_RESIZED_IMAGES_DIR = Path(__file__).resolve().parent.parent / "static" / "resized"
# 쿠팡 검색어 태그: 최대 20개, 각 20자 이내. 허용 특수문자: !@#$%^&*-+;:'.
SEARCH_TAGS_MAX_COUNT = 20
SEARCH_TAG_MAX_LEN = 20
_SEARCH_TAG_ALLOWED_SPECIAL = set("!@#$%^&*-+;:'.")


def _build_search_tags_from_keyword(keyword_field: Any) -> List[str]:
    """도매꾹 Keyword(JSON 배열) → 쿠팡 searchTags. 최대 20개, 각 20자, 허용 특수문자만."""
    tags: List[str] = []
    if not keyword_field:
        return tags
    try:
        if isinstance(keyword_field, str):
            s = (keyword_field or "").strip()
            if s.startswith("["):
                raw = json.loads(s)
            else:
                raw = [s] if s else []
        elif isinstance(keyword_field, list):
            raw = keyword_field
        else:
            raw = []
    except Exception:
        raw = []
    for v in raw:
        if len(tags) >= SEARCH_TAGS_MAX_COUNT:
            break
        t = (v if isinstance(v, str) else str(v)).strip()
        t = "".join(c for c in t if c.isalnum() or c.isspace() or c in _SEARCH_TAG_ALLOWED_SPECIAL).strip()
        t = t[:SEARCH_TAG_MAX_LEN]
        if t and t not in tags:
            tags.append(t)
    return tags


def _sanitize_vendor_image_paths(data: dict) -> dict:
    """
    items[].images[].vendorPath가 200자 초과 시 해당 이미지 제외.
    저장된 ApiRequestMessage 또는 수정 메시지 전송 직전 적용.
    """
    items = data.get("items")
    if not items or not isinstance(items, list):
        return data
    for item in items:
        if not isinstance(item, dict):
            continue
        imgs = item.get("images")
        if not imgs or not isinstance(imgs, list):
            continue
        kept = []
        for im in imgs:
            if not isinstance(im, dict):
                continue
            path = im.get("vendorPath") or im.get("vendor_path") or ""
            if not path or len(str(path).strip()) > VENDOR_PATH_MAX_LEN:
                if path:
                    logger.warning(f"[상품등록확인] 업체이미지경로 200자 초과 제외: {len(str(path))}자")
                continue
            kept.append(im)
        # imageOrder 재부여 (0부터), 첫 번째만 REPRESENTATION
        for idx, im in enumerate(kept):
            im["imageOrder"] = idx
            im["imageType"] = "REPRESENTATION" if idx == 0 else "DETAIL"
        item["images"] = kept
    return data


async def _check_image_spec_single(url: str, timeout: float = 20.0) -> Optional[str]:
    """
    쿠팡 이미지 규격 검사: 최대 10MB, 최소 500×500, 최대 5000×5000.
    반환: None이면 통과, 아니면 오류 메시지.
    """
    url = (url or "").strip()
    if not url or not url.startswith("http"):
        return "유효한 이미지 URL이 아닙니다."
    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
            # HEAD로 10MB 초과 여부만 먼저 확인 (선택적)
            try:
                head_resp = await client.head(url)
                if head_resp.status_code == 200:
                    cl = head_resp.headers.get("content-length")
                    if cl:
                        try:
                            if int(cl) > COUPANG_IMAGE_MAX_BYTES:
                                return f"이미지 크기가 10MB를 초과합니다({int(cl) // (1024*1024)}MB)."
                        except (TypeError, ValueError):
                            pass
            except Exception:
                pass
            # 스트림 GET으로 최대 10MB만 수신
            body = b""
            async with client.stream("GET", url) as resp:
                if resp.status_code != 200:
                    return f"이미지 요청 실패(HTTP {resp.status_code})"
                async for chunk in resp.aiter_bytes(chunk_size=65536):
                    body += chunk
                    if len(body) > COUPANG_IMAGE_MAX_BYTES:
                        return "이미지 크기가 10MB를 초과합니다."
            if len(body) > COUPANG_IMAGE_MAX_BYTES:
                return f"이미지 크기가 10MB를 초과합니다({len(body) // (1024*1024)}MB)."
            if len(body) == 0:
                return "이미지 데이터가 비어 있습니다."
            try:
                from PIL import Image
                img = Image.open(io.BytesIO(body))
                w, h = img.size
                if w < COUPANG_IMAGE_MIN_SIDE or h < COUPANG_IMAGE_MIN_SIDE:
                    return f"이미지 크기는 최소 500×500px 이상이어야 합니다. (현재: {w}×{h})"
                if w > COUPANG_IMAGE_MAX_SIDE or h > COUPANG_IMAGE_MAX_SIDE:
                    return f"이미지 크기는 최대 5000×5000px 이하여야 합니다. (현재: {w}×{h})"
            except ImportError:
                pass
            except Exception as e:
                return f"이미지 해석 실패: {str(e)[:100]}"
    except httpx.TimeoutException:
        return "이미지 요청 시간 초과."
    except Exception as e:
        return f"검증 오류: {str(e)[:80]}"
    return None


async def _validate_coupang_images_spec(
    coupang_product_data: Dict[str, Any],
    max_concurrent: int = 5,
) -> List[Tuple[str, int, str]]:
    """
    items[].images[].vendorPath에 대해 쿠팡 이미지 규격 검사.
    반환: (옵션라벨, 이미지순서, 오류메시지) 목록. 비어 있으면 모두 통과.
    """
    items = coupang_product_data.get("items") or []
    if not isinstance(items, list):
        return []
    sem = asyncio.Semaphore(max_concurrent)
    errors: List[Tuple[str, int, str]] = []

    async def check_one(item_label: str, order: int, url: str) -> None:
        async with sem:
            err = await _check_image_spec_single(url)
            if err:
                errors.append((item_label, order, err))

    tasks = []
    for i, item in enumerate(items):
        if not isinstance(item, dict):
            continue
        imgs = item.get("images") or []
        item_label = (item.get("itemName") or item.get("item_name") or f"옵션 {i+1}").strip() or f"옵션 {i+1}"
        for j, im in enumerate(imgs):
            if not isinstance(im, dict):
                continue
            path = im.get("vendorPath") or im.get("vendor_path") or ""
            if not path or not str(path).strip().startswith("http"):
                continue
            tasks.append(check_one(item_label, j, str(path).strip()))
    if tasks:
        await asyncio.gather(*tasks)
    return errors


async def _ensure_coupang_images_spec(coupang_product_data: Dict[str, Any], base_url: str) -> None:
    """
    규격 미충족 이미지를 리사이즈 후 URL로 교체. 인-place 수정.
    쿠팡 규격: 최대 10MB, 최소 500×500, 최대 5000×5000.
    base_url이 쿠팡에서 접근 불가(localhost 등)이면 리사이즈하지 않음(등록 직전 검증에서 실패 유도).
    """
    items = coupang_product_data.get("items") or []
    if not isinstance(items, list):
        return
    base_url = (base_url or "").rstrip("/")
    if not base_url:
        logger.warning("[이미지리사이즈] base_url 없음, 규격 보정 건너뜀")
        return
    if not _is_image_url_accessible_by_coupang(base_url + "/"):
        logger.warning("[이미지리사이즈] base_url이 쿠팡에서 접근 불가(localhost 등), 리사이즈 건너뜀. PUBLIC_API_BASE_URL 설정 필요.")
        return

    # (item_idx, img_idx, url) 수집 (http URL만)
    to_check: List[Tuple[int, int, str]] = []
    for i, item in enumerate(items):
        if not isinstance(item, dict):
            continue
        imgs = item.get("images") or []
        for j, im in enumerate(imgs):
            if not isinstance(im, dict):
                continue
            path = im.get("vendorPath") or im.get("vendor_path") or ""
            url = (path if isinstance(path, str) else str(path)).strip()
            if url.startswith("http"):
                to_check.append((i, j, url))

    if not to_check:
        return

    # 병렬로 규격 검사
    sem = asyncio.Semaphore(5)
    async def check_one(t: Tuple[int, int, str]) -> Tuple[int, int, str, Optional[str]]:
        i, j, url = t
        async with sem:
            err = await _check_image_spec_single(url)
            return (i, j, url, err)

    results = await asyncio.gather(*[check_one(t) for t in to_check])
    # 미충족만 리사이즈 (순차로 처리해 리소스 제한)
    for i, j, url, err in results:
        if err is None:
            continue
        new_url = await _resize_image_to_coupang_spec(url, base_url)
        if new_url:
            items[i]["images"][j]["vendorPath"] = new_url
            items[i]["images"][j]["vendor_path"] = new_url
            logger.info(f"[이미지리사이즈] 규격 미충족 → 리사이즈 적용: item {i} image {j}")
        else:
            logger.warning(f"[이미지리사이즈] 리사이즈 실패, 원본 유지: item {i} image {j} — {err}")


async def _resize_image_to_coupang_spec(
    url: str,
    base_url: str,
    timeout: float = 25.0,
    max_download_bytes: int = 15 * 1024 * 1024,
) -> Optional[str]:
    """
    이미지를 쿠팡 규격(최대 10MB, 500×500~5000×5000)에 맞춰 리사이즈 후 저장하고 공개 URL 반환.
    실패 시 None.
    """
    url = (url or "").strip()
    if not url or not url.startswith("http"):
        return None
    base_url = (base_url or "").rstrip("/")
    try:
        from PIL import Image
    except ImportError:
        logger.warning("[이미지리사이즈] Pillow 없음, 규격 보정 건너뜀")
        return None
    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
            body = b""
            async with client.stream("GET", url) as resp:
                if resp.status_code != 200:
                    return None
                async for chunk in resp.aiter_bytes(chunk_size=65536):
                    body += chunk
                    if len(body) > max_download_bytes:
                        return None
            if len(body) < 100:
                return None
        img = Image.open(io.BytesIO(body))
        if img.mode in ("RGBA", "P"):
            img = img.convert("RGB")
        w, h = img.size
        # 1) 5000×5000 이하로 축소 (비율 유지)
        if w > COUPANG_IMAGE_MAX_SIDE or h > COUPANG_IMAGE_MAX_SIDE:
            r = min(COUPANG_IMAGE_MAX_SIDE / w, COUPANG_IMAGE_MAX_SIDE / h, 1.0)
            nw, nh = int(w * r), int(h * r)
            nw, nh = max(1, nw), max(1, nh)
            img = img.resize((nw, nh), Image.Resampling.LANCZOS)
            w, h = nw, nh
        # 2) 500×500 이상으로 확대 (한쪽이라도 500 미만이면)
        if w < COUPANG_IMAGE_MIN_SIDE or h < COUPANG_IMAGE_MIN_SIDE:
            scale_up = max(COUPANG_IMAGE_MIN_SIDE / w, COUPANG_IMAGE_MIN_SIDE / h)
            nw, nh = max(COUPANG_IMAGE_MIN_SIDE, int(w * scale_up)), max(COUPANG_IMAGE_MIN_SIDE, int(h * scale_up))
            img = img.resize((nw, nh), Image.Resampling.LANCZOS)
            w, h = nw, nh
        # 3) 5000 초과 시 축소 또는 중앙 크롭
        if w > COUPANG_IMAGE_MAX_SIDE or h > COUPANG_IMAGE_MAX_SIDE:
            if w > COUPANG_IMAGE_MAX_SIDE and h > COUPANG_IMAGE_MAX_SIDE:
                r = COUPANG_IMAGE_MAX_SIDE / max(w, h)
                nw, nh = int(w * r), int(h * r)
                img = img.resize((nw, nh), Image.Resampling.LANCZOS)
                w, h = nw, nh
            elif w > COUPANG_IMAGE_MAX_SIDE:
                # 세로는 5000 이하, 가로만 크롭
                left = (w - COUPANG_IMAGE_MAX_SIDE) // 2
                img = img.crop((left, 0, left + COUPANG_IMAGE_MAX_SIDE, h))
                w, h = img.size
            else:
                # 가로는 5000 이하, 세로만 크롭
                top = (h - COUPANG_IMAGE_MAX_SIDE) // 2
                img = img.crop((0, top, w, top + COUPANG_IMAGE_MAX_SIDE))
                w, h = img.size
        # 4) 여전히 500 미만이면 500×500으로 리사이즈 (극단 비율은 축소 후 패딩 생략하고 최소만 맞춤)
        if w < COUPANG_IMAGE_MIN_SIDE or h < COUPANG_IMAGE_MIN_SIDE:
            nw = max(w, COUPANG_IMAGE_MIN_SIDE)
            nh = max(h, COUPANG_IMAGE_MIN_SIDE)
            img = img.resize((nw, nh), Image.Resampling.LANCZOS)
            w, h = nw, nh
        _RESIZED_IMAGES_DIR.mkdir(parents=True, exist_ok=True)
        filename = f"{uuid.uuid4().hex}.jpg"
        out_path = _RESIZED_IMAGES_DIR / filename
        for quality in (88, 82, 75, 65, 55):
            img.save(out_path, "JPEG", quality=quality, optimize=True)
            if out_path.stat().st_size <= COUPANG_IMAGE_MAX_BYTES:
                break
        if out_path.stat().st_size > COUPANG_IMAGE_MAX_BYTES:
            # 해상도 축소 후 재시도
            img_small = img.resize((int(w * 0.7), int(h * 0.7)), Image.Resampling.LANCZOS)
            img_small.save(out_path, "JPEG", quality=75, optimize=True)
            if out_path.stat().st_size > COUPANG_IMAGE_MAX_BYTES:
                out_path.unlink(missing_ok=True)
                return None
        return f"{base_url}/api/sellers/resized-images/{filename}"
    except Exception as e:
        logger.warning(f"[이미지리사이즈] 실패: {url[:60]}... — {e}")
        return None


def _sanitize_required_documents(data: dict) -> dict:
    """
    requiredDocuments에서 쿠팡이 다운로드할 수 없는 항목 제거.
    vendorDocumentPath/documentPath가 유효한 URL이 아닌 경우 제외.
    """
    docs = data.get("requiredDocuments")
    if not docs or not isinstance(docs, list):
        return data
    valid = []
    for d in docs:
        if not isinstance(d, dict):
            continue
        vdp = d.get("vendorDocumentPath") or d.get("vendorPath") or ""
        dp = d.get("documentPath") or ""
        if _is_valid_document_url(vdp) or (dp and dp.strip() and str(dp).strip() not in ("해당없음", "상세페이지 참조", "해당 없음")):
            valid.append(d)
        else:
            logger.info(f"[구비서류] 유효하지 않은 항목 제외: templateName={d.get('templateName')}, vendorDocumentPath={vdp[:50] if vdp else ''}...")
    data["requiredDocuments"] = valid
    if not valid:
        data.pop("requiredDocuments", None)
    return data


def _normalize_coupang_items_for_api(data: dict) -> dict:
    """
    쿠팡 API 규격에 맞게 items 항목 정규화.
    - adultOnly: N/Y → EVERYONE/ADULT_ONLY
    - parallelImported: N/Y → NOT_PARALLEL_IMPORTED/PARALLEL_IMPORTED
    - overseasPurchased: N/Y → NOT_OVERSEAS_PURCHASED/OVERSEAS_PURCHASED
    - 누락된 필수 필드 기본값 보정 (maximumBuyForPersonPeriod, unitCount, pccNeeded, emptyBarcode 등)
    - attributes 없거나 비어 있으면 필수 구매옵션 기본값 주입 (아이템의 속성값을 입력하지 않았습니다. 방지)
    """
    items = data.get("items")
    if not items or not isinstance(items, list):
        return data
    result = json.loads(json.dumps(data))
    for i, item in enumerate(result.get("items", [])):
        if not isinstance(item, dict):
            continue
        # adultOnly
        v = item.get("adultOnly")
        if v in ("Y", "N", True, False):
            item["adultOnly"] = "ADULT_ONLY" if v in ("Y", True) else "EVERYONE"
        elif v not in ("EVERYONE", "ADULT_ONLY"):
            item.setdefault("adultOnly", "EVERYONE")
        # parallelImported
        v = item.get("parallelImported")
        if v in ("Y", "N", True, False):
            item["parallelImported"] = "PARALLEL_IMPORTED" if v in ("Y", True) else "NOT_PARALLEL_IMPORTED"
        elif v not in ("NOT_PARALLEL_IMPORTED", "PARALLEL_IMPORTED"):
            item.setdefault("parallelImported", "NOT_PARALLEL_IMPORTED")
        # overseasPurchased
        v = item.get("overseasPurchased")
        if v in ("Y", "N", True, False):
            item["overseasPurchased"] = "OVERSEAS_PURCHASED" if v in ("Y", True) else "NOT_OVERSEAS_PURCHASED"
        elif v not in ("NOT_OVERSEAS_PURCHASED", "OVERSEAS_PURCHASED"):
            item.setdefault("overseasPurchased", "NOT_OVERSEAS_PURCHASED")
        # 필수 기본값
        item.setdefault("maximumBuyForPerson", 0)
        item.setdefault("maximumBuyForPersonPeriod", 1)
        item.setdefault("unitCount", 1)
        # 재고수량(판매가능수량) 최대 99999 제한
        if "maximumBuyCount" in item and item["maximumBuyCount"] is not None:
            try:
                item["maximumBuyCount"] = min(int(item["maximumBuyCount"]), 99999)
            except (TypeError, ValueError):
                item["maximumBuyCount"] = 99999
        item.setdefault("pccNeeded", False)
        if "emptyBarcode" not in item:
            item["emptyBarcode"] = True
        if item.get("emptyBarcode") and "emptyBarcodeReason" not in item:
            item.setdefault("emptyBarcodeReason", "상품확인불가_바코드없음사유")
        item.setdefault("offerCondition", "NEW")
        # attributes 없거나 비어 있으면 기본 필수 속성 주입 (쿠팡 "아이템의 속성값을 입력하지 않았습니다." 방지)
        # item_index별로 색상 값을 구분해 "중복된 옵션값이 있습니다" 방지
        existing = item.get("attributes")
        if not existing or not isinstance(existing, list) or len(existing) == 0:
            item["attributes"] = _default_item_attributes(item.get("itemName") or "", item_index=i)
        # 고시정보: 쿠팡은 아이템당 하나의 notice category만 허용 (4 subschemas matched instead of one 방지)
        notices = item.get("notices")
        if notices and isinstance(notices, list) and len(notices) > 0:
            first_category = None
            for n in notices:
                if isinstance(n, dict) and n.get("noticeCategoryName"):
                    first_category = n.get("noticeCategoryName")
                    break
            if first_category is not None:
                item["notices"] = [n for n in notices if isinstance(n, dict) and n.get("noticeCategoryName") == first_category]
    return result


def _default_value_for_mandatory_attribute(meta_attr: Dict[str, Any], item_index: int = 0) -> str:
    """
    카테고리 메타의 필수 속성(attributeTypeName)에 대한 안전한 기본값.
    쿠팡 가이드: 필수 옵션은 반드시 입력, 값은 '단일상품', '1개' 등으로 채워 등록 가능.
    item_index: 아이템 순서(0부터). 색상/사이즈 등은 아이템별로 서로 다른 값 사용해 "중복된 옵션값이 있습니다" 방지.
    """
    if not meta_attr or not isinstance(meta_attr, dict):
        return "상세페이지 참조"
    # attributeValueList 첫 값 사용 (카테고리에서 허용하는 값) — 단, 색상/사이즈 계열은 item_index로 구분
    name = (meta_attr.get("attributeTypeName") or "").strip()
    is_color_like = "색상" in name or "색상계열" in name
    is_size_like = "사이즈" in name or "치수" in name or "크기" in name
    if not (is_color_like or is_size_like):
        value_list = meta_attr.get("attributeValueList") or []
        if value_list and isinstance(value_list, list) and len(value_list) > 0:
            first = value_list[0] if isinstance(value_list[0], dict) else None
            if first:
                v = first.get("attributeValueName") or first.get("attributeValue")
                if v and str(v).strip():
                    return str(v).strip()
    basic_unit = (meta_attr.get("basicUnit") or "").strip()
    usable_units = meta_attr.get("usableUnits") or []
    if isinstance(usable_units, list) and len(usable_units) > 0 and isinstance(usable_units[0], str):
        unit = usable_units[0].strip()
    elif basic_unit and basic_unit != "없음":
        unit = basic_unit
    else:
        unit = ""
    # 카테고리별 필수 옵션명에 따른 기본값 (노출제한 방지)
    if "수량" in name and "개당" not in name:
        return f"1{unit}" if unit else "1개"
    if "최소 중량" in name or "개당중량" in name:
        return f"0{unit}" if unit else "0g"
    if "개당 수량" in name:
        return f"1{unit}" if unit else "1개입"
    if "개당용량" in name or "용량" in name:
        return f"1{unit}" if unit else "1ml"
    # 색상/사이즈 계열: 아이템별로 서로 다른 값 (쿠팡 "중복된 옵션값이 있습니다" 방지)
    if is_color_like or is_size_like:
        return "단일" if item_index <= 0 else f"옵션{item_index + 1}"
    if "소재" in name or "재질" in name:
        return "상세페이지 참조"
    if unit:
        return f"1{unit}"
    return "1"


def _fill_mandatory_attributes_from_category_meta(
    coupang_product_data: Dict[str, Any],
    category_meta: Dict[str, Any],
) -> None:
    """
    카테고리 메타의 MANDATORY(필수) 속성 중 아이템에 누락된 항목을 기본값으로 채움.
    상품 노출 제한(누락된 필수 옵션 정보) 방지. in-place 수정.
    """
    meta_attrs = category_meta.get("attributes") if category_meta else None
    if not meta_attrs or not isinstance(meta_attrs, list):
        return
    # 필수: required == MANDATORY
    mandatory_list = [a for a in meta_attrs if isinstance(a, dict) and a.get("required") == "MANDATORY"]
    if not mandatory_list:
        return
    items = coupang_product_data.get("items") or []
    if not isinstance(items, list):
        return
    for idx, item in enumerate(items):
        if not isinstance(item, dict):
            continue
        existing = item.get("attributes") or []
        if not isinstance(existing, list):
            existing = []
        existing_names = {str((e.get("attributeTypeName") or "").strip()) for e in existing if isinstance(e, dict)}
        added = False
        for meta_attr in mandatory_list:
            name = (meta_attr.get("attributeTypeName") or "").strip()
            if not name or name in existing_names:
                continue
            value = _default_value_for_mandatory_attribute(meta_attr, item_index=idx)
            existing.append({"attributeTypeName": name, "attributeValueName": value})
            existing_names.add(name)
            added = True
            logger.info(f"[필수옵션보정] item[{idx}] attributeTypeName={name}, attributeValueName={value}")
        if added:
            item["attributes"] = existing


def _filter_attributes_by_category_meta(
    coupang_product_data: Dict[str, Any], category_meta: Optional[Dict[str, Any]]
) -> None:
    """
    카테고리 메타에 정의된 속성(attributeTypeName)만 남기고 제거.
    '색상' 등 유효하지 않은 구매 옵션 제거로 API 경고 방지. in-place 수정.
    """
    if not category_meta or not isinstance(category_meta, dict):
        return
    meta_attrs = category_meta.get("attributes")
    if not meta_attrs or not isinstance(meta_attrs, list):
        return
    allowed_names = {str((a.get("attributeTypeName") or "").strip()) for a in meta_attrs if isinstance(a, dict) and (a.get("attributeTypeName") or "").strip()}
    if not allowed_names:
        return
    items = coupang_product_data.get("items") or []
    for idx, item in enumerate(items):
        if not isinstance(item, dict):
            continue
        attrs = item.get("attributes")
        if not attrs or not isinstance(attrs, list):
            continue
        filtered = [a for a in attrs if isinstance(a, dict) and str((a.get("attributeTypeName") or "").strip()) in allowed_names]
        removed = len(attrs) - len(filtered)
        if removed > 0:
            item["attributes"] = filtered
            logger.info(f"[속성필터] 아이템[{idx}] 카테고리 메타에 없는 속성 {removed}건 제거 (허용 {len(allowed_names)}개)")


def _normalize_notice_detail_name(detail_name: str) -> str:
    """고시 상세명 오타 정규화 (쿠팡 API 오류 방지). '크기o체중의 한계' → '크기∙체중의 한계'"""
    if not detail_name or not isinstance(detail_name, str):
        return detail_name or ""
    s = detail_name.strip()
    if "크기" in s and "체중" in s and "한계" in s:
        # 알파벳 o/O → 중간점 ∙ (U+2219)
        s = re.sub(r"크기\s*[oO]\s*체중", "크기∙체중", s)
    return s


def _force_single_notice_category_per_item(coupang_product_data: Dict[str, Any]) -> None:
    """
    쿠팡 API '4 subschemas matched instead of one' 방지: 아이템당 고시 카테고리를 정확히 하나만 남김.
    저장된 ApiRequestMessage에 여러 고시 카테고리가 섞여 있어도 전송 직전에 한 카테고리만 유지. in-place 수정.
    """
    items = coupang_product_data.get("items")
    if not items or not isinstance(items, list):
        return
    top_notices = coupang_product_data.get("notices")
    if isinstance(top_notices, list) and len(top_notices) > 0:
        for idx, item in enumerate(items):
            if not isinstance(item, dict):
                continue
            if not item.get("notices") and not item.get("Notices"):
                item["notices"] = list(top_notices)
                logger.info(f"[고시1개강제] 아이템[{idx}]에 상단 notices 복사 ({len(item['notices'])}건)")
    logger.info(f"[고시1개강제] 진입 items={len(items)}, item0.notices 개수={len(items[0].get('notices') or items[0].get('Notices') or []) if items else 0}")

    def _cat_name(n: Dict[str, Any]) -> str:
        v = n.get("noticeCategoryName") or n.get("notice_category_name") or ""
        return str(v).strip()

    def _to_canonical_notice(n: Dict[str, Any]) -> Dict[str, Any]:
        """API가 기대하는 키만 남겨 다른 스키마와 매칭되지 않도록 함."""
        return {
            "noticeCategoryName": (n.get("noticeCategoryName") or n.get("notice_category_name") or "").strip(),
            "noticeCategoryDetailName": (n.get("noticeCategoryDetailName") or n.get("notice_category_detail_name") or "").strip(),
            "content": str(n.get("content") or ""),
        }

    for idx, item in enumerate(items):
        notices = item.get("notices") or item.get("Notices")
        if isinstance(notices, dict):
            first_key = next(iter(notices), None)
            notices = list(notices[first_key]) if first_key and isinstance(notices[first_key], list) else []
            logger.info(f"[고시1개강제] 아이템[{idx}] notices가 객체 → 첫 키 '{first_key}' 리스트로 변환 ({len(notices)}건)")
        if not notices or not isinstance(notices, list):
            continue

        by_cat: Dict[str, List[Dict[str, Any]]] = {}
        for n in notices:
            if not isinstance(n, dict):
                continue
            cat = _cat_name(n) or "(없음)"
            if cat not in by_cat:
                by_cat[cat] = []
            by_cat[cat].append(n)
        if not by_cat:
            item["notices"] = []
            continue
        first_cat = None
        for n in notices:
            if not isinstance(n, dict):
                continue
            c = _cat_name(n) or "(없음)"
            if c in by_cat:
                first_cat = c
                break
        if first_cat is None:
            first_cat = next(iter(by_cat))
        single = [_to_canonical_notice(n) for n in by_cat[first_cat]]
        item["notices"] = single
        if "Notices" in item:
            item.pop("Notices")
        if len(by_cat) > 1:
            logger.info(f"[고시1개강제] 아이템[{idx}] 고시 카테고리 {len(by_cat)}개 → '{first_cat}' 1개만 유지 ({len(single)}건)")
        else:
            logger.info(f"[고시1개강제] 아이템[{idx}] 고시 카테고리 1개 '{first_cat}' ({len(single)}건)")

    if items and coupang_product_data.get("notices") is not None:
        first_notices = (items[0].get("notices") if items else None) or []
        coupang_product_data["notices"] = first_notices


def _filter_notices_by_category_meta(coupang_product_data: Dict[str, Any], category_meta: Dict[str, Any]) -> None:
    """
    displayCategoryCode에 허용된 고시정보만 남기고 제거 (카테고리명/카테고리상세명 불일치 API 오류 방지).
    in-place 수정.
    """
    notice_categories = category_meta.get("noticeCategories") if category_meta else None
    if not notice_categories or not isinstance(notice_categories, list):
        return
    # (noticeCategoryName, normalized_detail_name) -> (canonical noticeCategoryName, canonical noticeCategoryDetailName)
    allowed_canonical: Dict[Tuple[str, str], Tuple[str, str]] = {}
    for notice_cat in notice_categories:
        cat_name = (notice_cat.get("noticeCategoryName") or "").strip()
        for detail in notice_cat.get("noticeCategoryDetailNames") or []:
            detail_name = (detail.get("noticeCategoryDetailName") or "").strip()
            norm = _normalize_notice_detail_name(detail_name)
            allowed_canonical[(cat_name, norm)] = (cat_name, detail_name)
    if not allowed_canonical:
        return
    items = coupang_product_data.get("items")
    if not items or not isinstance(items, list):
        return
    for idx, item in enumerate(items):
        notices = item.get("notices")
        if not notices or not isinstance(notices, list):
            continue
        filtered: List[Dict[str, Any]] = []
        for n in notices:
            if not isinstance(n, dict) or not n.get("noticeCategoryName"):
                continue
            n_cat = (n.get("noticeCategoryName") or "").strip()
            n_detail = (n.get("noticeCategoryDetailName") or "").strip()
            n_detail_norm = _normalize_notice_detail_name(n_detail)
            key = (n_cat, n_detail_norm)
            if key in allowed_canonical:
                cat_canon, detail_canon = allowed_canonical[key]
                filtered.append({
                    "noticeCategoryName": cat_canon,
                    "noticeCategoryDetailName": detail_canon,
                    "content": n.get("content") or "",
                })
            else:
                logger.info(
                    f"[고시필터] 아이템[{idx}] 제외: noticeCategoryName={n_cat!r}, noticeCategoryDetailName={n_detail!r} (카테고리 허용 목록에 없음)"
                )
        if filtered:
            # 아이템당 하나의 notice category만 허용 (3 subschemas matched instead of one 방지)
            by_cat: Dict[str, List[Dict[str, Any]]] = {}
            for n in filtered:
                cat = (n.get("noticeCategoryName") or "").strip()
                if cat not in by_cat:
                    by_cat[cat] = []
                by_cat[cat].append(n)
            if len(by_cat) > 1:
                # 카테고리 하나만 유지: 메타 순서상 첫 번째 카테고리 사용
                first_cat = None
                for nc in notice_categories:
                    cname = (nc.get("noticeCategoryName") or "").strip()
                    if cname in by_cat:
                        first_cat = cname
                        break
                if first_cat is None:
                    first_cat = next(iter(by_cat))
                filtered = by_cat[first_cat]
                logger.info(f"[고시필터] 아이템[{idx}] 고시 카테고리 다수 → '{first_cat}' 하나만 유지 ({len(filtered)}건)")
            item["notices"] = filtered
            logger.info(f"[고시필터] 아이템[{idx}] 고시정보 {len(notices)}개 → 허용 목록 기준 {len(filtered)}개로 정리")
        else:
            # 허용 목록 매칭 0건이어도 비우지 않음 (이미 고시1개강제로 한 카테고리만 남아 있음, 비우면 4 subschemas 오류 가능)
            logger.warning(f"[고시필터] 아이템[{idx}] 허용 목록 매칭 0건 → 기존 notices 유지 ({len(notices)}건)")
    if coupang_product_data.get("notices") and isinstance(coupang_product_data["notices"], list):
        first_item_notices = (items[0].get("notices") if items else None) or []
        coupang_product_data["notices"] = first_item_notices
        logger.info(f"[고시필터] formData.notices 동기화: {len(first_item_notices)}개")


def _fill_empty_item_notices_from_category_meta(
    coupang_product_data: Dict[str, Any], category_meta: Optional[Dict[str, Any]]
) -> None:
    """
    item의 notices가 비어 있으면 카테고리 메타의 첫 번째 고시 카테고리로 채움.
    빈 배열 전송 시 API oneOf 검증에서 '4 subschemas matched' 발생하므로, 한 카테고리 전체 필수 항목을 채워 전송.
    """
    if not category_meta or not isinstance(category_meta, dict):
        return
    notice_categories = category_meta.get("noticeCategories")
    if not notice_categories or not isinstance(notice_categories, list) or len(notice_categories) == 0:
        return
    first_cat = notice_categories[0]
    cat_name = (first_cat.get("noticeCategoryName") or "").strip()
    detail_names = first_cat.get("noticeCategoryDetailNames") or []
    if not cat_name or not detail_names:
        return
    items = coupang_product_data.get("items")
    if not items or not isinstance(items, list):
        return
    default_content = "상세페이지 참조"
    template: List[Dict[str, Any]] = []
    for d in detail_names:
        detail_name = (d.get("noticeCategoryDetailName") or "").strip()
        if detail_name:
            template.append({
                "noticeCategoryName": cat_name,
                "noticeCategoryDetailName": detail_name,
                "content": default_content,
            })
    if not template:
        return
    filled = 0
    for idx, item in enumerate(items):
        if not isinstance(item, dict):
            continue
        notices = item.get("notices") or item.get("Notices")
        if notices and isinstance(notices, list) and len(notices) > 0:
            continue
        item["notices"] = [dict(t) for t in template]
        if item.get("Notices") is not None:
            item.pop("Notices", None)
        filled += 1
        logger.info(f"[고시빈값채움] 아이템[{idx}] notices 비어 있음 → '{cat_name}' {len(template)}건 채움")
    if filled:
        logger.info(f"[고시빈값채움] 총 {filled}개 아이템에 고시 템플릿 적용")


def _limit_exposed_attributes_per_item(
    coupang_product_data: Dict[str, Any],
    max_exposed: int = 3,
    category_meta: Optional[Dict[str, Any]] = None,
) -> None:
    """
    아이템당 노출(구매)옵션(attributes 중 exposed != NONE)을 max_exposed개 이하로 제한.
    '카테고리는 최대 3개까지 옵션생성이 가능합니다' 오류 대응.
    category_meta가 있으면 MANDATORY 속성을 우선 노출로 유지(필수 구매 옵션 누락 방지).
    """
    items = coupang_product_data.get("items") or []
    if not items or max_exposed < 1:
        return
    mandatory_names: set = set()
    if category_meta and isinstance(category_meta, dict):
        for a in (category_meta.get("attributes") or []):
            if isinstance(a, dict) and a.get("required") == "MANDATORY":
                name = (a.get("attributeTypeName") or "").strip()
                if name:
                    mandatory_names.add(name)
    for idx, item in enumerate(items):
        if not isinstance(item, dict):
            continue
        attrs = item.get("attributes")
        if not attrs or not isinstance(attrs, list):
            continue
        exposed_indices: List[int] = []
        for i, a in enumerate(attrs):
            if not isinstance(a, dict):
                continue
            exp = (a.get("exposed") or a.get("Exposed") or "").strip().upper()
            if exp != "NONE":
                exposed_indices.append(i)
        if len(exposed_indices) <= max_exposed:
            continue
        # 노출 유지할 max_exposed개: MANDATORY 우선, 그 중 '수량'보다 '개당 수량' 우선(필수 구매 옵션 경고 방지)
        def sort_key(i: int) -> tuple:
            name = (attrs[i].get("attributeTypeName") or "").strip()
            mandatory_first = 0 if name in mandatory_names else 1
            # 동일 MANDATORY일 때 '수량'을 나중에 두어 NONE 후보로
            demote_if_duplicate = 1 if name == "수량" else 0
            return (mandatory_first, demote_if_duplicate, i)
        keep_indices = sorted(exposed_indices, key=sort_key)[:max_exposed]
        demote = [i for i in exposed_indices if i not in keep_indices]
        for i in demote:
            attrs[i]["exposed"] = "NONE"
            if "Exposed" in attrs[i]:
                attrs[i]["Exposed"] = "NONE"
        logger.info(
            f"[옵션제한] 아이템[{idx}] 노출속성 {len(exposed_indices)}개 → {max_exposed}개로 제한 (MANDATORY 우선 유지)"
        )


async def _fetch_category_meta_for_display_code(
    display_category_code: int,
    marketplace_setting: Any,
    db: Session,
) -> Optional[Dict[str, Any]]:
    """displayCategoryCode에 대한 카테고리 메타(noticeCategories 등) 조회. confirm-and-register용."""
    api_key = getattr(marketplace_setting, "ApiKey", None) or (marketplace_setting.get("ApiKey") if isinstance(marketplace_setting, dict) else None)
    secret_key = getattr(marketplace_setting, "ApiSecret", None) or (marketplace_setting.get("ApiSecret") if isinstance(marketplace_setting, dict) else None)
    vendor_id = None
    vendor_user_id = getattr(marketplace_setting, "VendorUserId", None) or (marketplace_setting.get("VendorUserId") if isinstance(marketplace_setting, dict) else None)
    if getattr(marketplace_setting, "UserConfiguration", None):
        try:
            config = json.loads(marketplace_setting.UserConfiguration)
            vendor_id = config.get("vendor_id") or config.get("vendorId") or config.get("company_code")
            if not vendor_user_id:
                vendor_user_id = config.get("vendor_user_id") or config.get("vendorUserId")
        except Exception:
            pass
    if not all([api_key, secret_key, vendor_id]):
        return None
    marketplace_url = os.getenv("MARKETPLACE_SERVICE_URL", "http://localhost:8000")
    coupang_api_path = f"v2/providers/seller_api/apis/api/v1/marketplace/meta/display-categories/{display_category_code}"
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.get(
                f"{marketplace_url}/api/marketplace/proxy/{coupang_api_path}",
                headers={
                    "X-Coupang-Access-Key": api_key,
                    "X-Coupang-Secret-Key": secret_key,
                    "X-Coupang-Vendor-Id": vendor_id,
                    "X-Coupang-Vendor-User-Id": vendor_user_id or "",
                },
            )
            if response.status_code != 200:
                logger.warning(f"[상품등록확인] 카테고리 메타 조회 실패: {response.status_code} (displayCategoryCode={display_category_code})")
                return None
            result = response.json()
            data = result.get("data", result)
            detail_api_path = f"v2/providers/seller_api/apis/api/v1/marketplace/meta/category-related-metas/display-category-codes/{display_category_code}"
            detail_response = await client.get(
                f"{marketplace_url}/api/marketplace/proxy/{detail_api_path}",
                headers={
                    "X-Coupang-Access-Key": api_key,
                    "X-Coupang-Secret-Key": secret_key,
                    "X-Coupang-Vendor-Id": vendor_id,
                    "X-Coupang-Vendor-User-Id": vendor_user_id or "",
                },
            )
            if detail_response.status_code == 200:
                detail_result = detail_response.json()
                detail_data = detail_result.get("data", detail_result)
                if isinstance(data, dict) and isinstance(detail_data, dict):
                    data = {**data, **detail_data}
            return data if isinstance(data, dict) else None
    except Exception as e:
        logger.warning(f"[상품등록확인] 카테고리 메타 조회 중 오류: {e}")
        return None


class ConfirmAndRegisterRequest(BaseModel):
    """확인 및 등록 요청 모델"""
    api_request_message: Optional[str] = None  # 수정된 API 요청 메시지 (선택사항)


@router.get("/resized-images/{filename}")
async def serve_resized_image(filename: str):
    """규격 보정으로 저장된 이미지 제공 (쿠팡 등록용). filename은 uuidhex.jpg 형식만 허용."""
    if not re.match(r"^[a-f0-9]{32}\.jpg$", filename):
        raise HTTPException(status_code=400, detail="Invalid filename")
    path = _RESIZED_IMAGES_DIR / filename
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Not found")
    return FileResponse(path, media_type="image/jpeg")


async def _confirm_and_register_impl(
    db: Session,
    registered_product_id: int,
    user_id: int,
    base_url: str,
    api_request_message_override: Optional[str] = None,
) -> dict:
    """상품 등록 확인 및 쿠팡 API 호출 (스케줄러/라우터 공용). base_url은 PUBLIC_API_BASE_URL 또는 요청 base_url."""
    registered_product = db.query(RegisteredProduct).join(
        UserMarketplaceSetting
    ).filter(
        RegisteredProduct.Id == registered_product_id,
        UserMarketplaceSetting.UserId == user_id
    ).first()
    
    if not registered_product:
        raise HTTPException(status_code=404, detail="등록된 상품을 찾을 수 없습니다.")
    
    if registered_product.Status not in ("pending", "failed"):
        raise HTTPException(status_code=400, detail=f"등록 확인 또는 재등록은 대기/실패 상태에서만 가능합니다. (현재 상태: {registered_product.Status})")
    
    api_request_message_to_use = registered_product.ApiRequestMessage
    if api_request_message_override:
        logger.info(f"[상품등록확인] 수정된 API 요청 메시지 사용")
        api_request_message_to_use = api_request_message_override
        registered_product.ApiRequestMessage = api_request_message_override
        try:
            data = json.loads(api_request_message_override)
            sp = _extract_sale_price_from_coupang_data(data)
            if sp is not None:
                registered_product.SalePrice = sp
        except (json.JSONDecodeError, TypeError, ValueError):
            pass
        db.commit()
    if not api_request_message_to_use:
        await _regenerate_coupang_api_request_message_if_empty(registered_product, db, log_prefix="[상품등록확인]")
        api_request_message_to_use = registered_product.ApiRequestMessage
    if not api_request_message_to_use:
        raise HTTPException(status_code=400, detail="API 요청 메시지가 없습니다.")
    
    marketplace_setting = registered_product.MarketplaceSetting
    if marketplace_setting.MarketplaceSite.MarketplaceType != "Coupang":
        raise HTTPException(status_code=400, detail="쿠팡 상품만 등록할 수 있습니다.")
    
    import sys
    from pathlib import Path
    current_file = Path(__file__)
    services_path = current_file.parent.parent.parent
    if str(services_path) not in sys.path:
        sys.path.insert(0, str(services_path))
    import marketplace_service.utils.coupang_client as coupang_client_module
    CoupangAPIClient = coupang_client_module.CoupangAPIClient
    
    if not marketplace_setting.ApiKey or not marketplace_setting.ApiSecret:
        raise ValueError("쿠팡 API 키가 설정되지 않았습니다.")
    
    vendor_id = None
    if marketplace_setting.UserConfiguration:
        try:
            config = json.loads(marketplace_setting.UserConfiguration)
            vendor_id = config.get('vendor_id') or config.get('vendorId') or config.get('company_code')
        except Exception:
            pass
    if not vendor_id:
        vendor_id = "A00012345"
    
    client = CoupangAPIClient(
        access_key=marketplace_setting.ApiKey,
        secret_key=marketplace_setting.ApiSecret,
        vendor_id=vendor_id,
        vendor_user_id=None
    )
    
    coupang_product_data = json.loads(api_request_message_to_use)
    coupang_product_data = _normalize_coupang_items_for_api(coupang_product_data)
    coupang_product_data = _sanitize_required_documents(coupang_product_data)
    coupang_product_data = _sanitize_vendor_image_paths(coupang_product_data)
    coupang_product_data["brand"] = None
    sp = _extract_sale_price_from_coupang_data(coupang_product_data)
    if sp is not None:
        registered_product.SalePrice = sp
    
    _force_single_notice_category_per_item(coupang_product_data)
    display_category_code = coupang_product_data.get("displayCategoryCode")
    category_meta = None
    if display_category_code is not None:
        try:
            dcc = int(display_category_code)
        except (TypeError, ValueError):
            dcc = None
        if dcc:
            category_meta = await _fetch_category_meta_for_display_code(dcc, marketplace_setting, db)
            if category_meta:
                if category_meta.get("noticeCategories"):
                    _filter_notices_by_category_meta(coupang_product_data, category_meta)
                _fill_mandatory_attributes_from_category_meta(coupang_product_data, category_meta)
                _filter_attributes_by_category_meta(coupang_product_data, category_meta)
    
    base_url_use = os.getenv("PUBLIC_API_BASE_URL", "").strip() or base_url.rstrip("/")
    if not _is_image_url_accessible_by_coupang(base_url_use + "/"):
        public_env = os.getenv("PUBLIC_API_BASE_URL", "").strip()
        base_url_use = public_env or base_url_use
    await _ensure_coupang_images_spec(coupang_product_data, base_url_use)
    inaccessible = _collect_inaccessible_image_paths(coupang_product_data)
    if inaccessible:
        sample = inaccessible[0][2] if inaccessible else ""
        detail_msg = (
            "대표이미지/기타이미지 경로가 쿠팡에서 접근할 수 없습니다. "
            "이미지 URL이 localhost·내부 IP이면 쿠팡이 다운로드하지 못해 반려됩니다. "
            "서버에 PUBLIC_API_BASE_URL을 공개 HTTPS URL(예: https://your-domain.com)로 설정한 뒤, "
            "동일 상품을 다시 등록해 주세요. (접근 불가 예: " + sample + ")"
        )
        registered_product.ErrorMessage = "보류: 이미지 URL이 쿠팡에서 접근할 수 없습니다. PUBLIC_API_BASE_URL 설정 후 다시 시도해 주세요."
        db.commit()
        raise HTTPException(status_code=400, detail=detail_msg)
    image_errors = await _validate_coupang_images_spec(coupang_product_data)
    if image_errors:
        lines = [COUPANG_IMAGE_SPEC]
        for item_label, order, msg in image_errors[:20]:
            lines.append(f"[{item_label}] 이미지 {order + 1}번: {msg}")
        if len(image_errors) > 20:
            lines.append(f"... 외 {len(image_errors) - 20}건")
        detail_text = "\n".join(lines)
        hint = ""
        if not _is_image_url_accessible_by_coupang(base_url_use + "/"):
            hint = " 서버에 PUBLIC_API_BASE_URL을 공개 HTTPS URL로 설정하면 대표이미지를 자동 리사이즈해 규격에 맞출 수 있습니다."
        detail_msg = (
            "대표이미지는 최대 10MB, 최소 500×500px, 최대 5000×5000px를 만족해야 합니다. "
            "규격 미충족 이미지가 있어 쿠팡 등록을 보류했습니다." + hint + "\n\n" + detail_text
        )
        registered_product.ErrorMessage = "보류: 대표이미지 규격 미충족. PUBLIC_API_BASE_URL 설정 후 다시 시도해 주세요."
        db.commit()
        raise HTTPException(status_code=400, detail=detail_msg)
    
    registered_product.Status = "updating"
    db.commit()
    
    _force_single_notice_category_per_item(coupang_product_data)
    _fill_empty_item_notices_from_category_meta(coupang_product_data, category_meta)
    if "notices" in coupang_product_data:
        coupang_product_data = dict(coupang_product_data)
        coupang_product_data.pop("notices", None)
    
    _items = coupang_product_data.get("items") or []
    max_items = 3
    if category_meta and category_meta.get("isAllowSingleItem") is True:
        max_items = 1
    if len(_items) > max_items:
        coupang_product_data["items"] = _items[:max_items]
    _limit_exposed_attributes_per_item(coupang_product_data, max_exposed=3, category_meta=category_meta)
    
    api_response = await client.create_product(coupang_product_data)
    api_response_message = json.dumps(api_response, ensure_ascii=False, indent=2)
    
    marketplace_product_id = None
    if api_response and isinstance(api_response, dict):
        data = api_response.get('data')
        if isinstance(data, (int, float)):
            marketplace_product_id = str(int(data))
        elif isinstance(data, dict):
            marketplace_product_id = (
                data.get('sellerProductId') or
                api_response.get('sellerProductId') or
                data.get('id')
            )
            marketplace_product_id = str(marketplace_product_id) if marketplace_product_id is not None else None
        else:
            raw = api_response.get('sellerProductId')
            marketplace_product_id = str(raw) if raw is not None else None
    
    if marketplace_product_id:
        registered_product.Status = "registered"
        registered_product.MarketplaceProductId = str(marketplace_product_id)
        registered_product.RegisteredAt = datetime.now()
        registered_product.ErrorMessage = None
    else:
        registered_product.Status = "failed"
        api_code = api_response.get('code') if api_response else None
        api_message = api_response.get('message', '') if api_response else ''
        api_details = api_response.get('details') if api_response else None
        if api_code == "ERROR" and api_message:
            err_msg = f"{api_message}\n{api_details}" if api_details else api_message
            registered_product.ErrorMessage = err_msg
        else:
            registered_product.ErrorMessage = "상품 ID를 응답에서 찾을 수 없습니다."
    
    registered_product.ApiResponseMessage = api_response_message
    db.commit()
    db.refresh(registered_product)
    
    error_details = api_response.get('details') if api_response and isinstance(api_response, dict) and not marketplace_product_id else None
    error_items = api_response.get('errorItems') if api_response and isinstance(api_response, dict) and not marketplace_product_id else None
    
    return {
        "success": True,
        "data": {
            "id": registered_product.Id,
            "status": registered_product.Status,
            "marketplace_product_id": registered_product.MarketplaceProductId,
            "registered_at": registered_product.RegisteredAt.isoformat() if registered_product.RegisteredAt else None,
            "error_message": registered_product.ErrorMessage,
            "error_details": error_details,
            "error_items": error_items,
        }
    }


@router.post("/registered-products/{registered_product_id}/confirm-and-register")
async def confirm_and_register_product(
    registered_product_id: int,
    request: Request,
    request_data: Optional[ConfirmAndRegisterRequest] = None,
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """사용자 확인 후 쿠팡 API 호출하여 상품 등록 (수정된 메시지 사용 가능)"""
    logger.info("=" * 80)
    logger.info(f"[상품등록확인] ========== 상품 등록 확인 및 API 호출 시작 ==========")
    logger.info(f"[상품등록확인] RegisteredProduct ID: {registered_product_id}")
    logger.info(f"[상품등록확인] 사용자 ID: {current_user.Id}, 이메일: {current_user.Email}, 이름: {current_user.Name}")
    
    base_url = os.getenv("PUBLIC_API_BASE_URL", "").strip() or str(request.base_url).rstrip("/")
    api_override = request_data.api_request_message if request_data and request_data.api_request_message else None
    
    try:
        return await _confirm_and_register_impl(db, registered_product_id, current_user.Id, base_url, api_override)
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"[상품등록확인] ========== 상품 등록 확인 및 API 호출 실패 ==========")
        logger.error(f"[상품등록확인] 에러: {type(e).__name__}: {str(e)}")
        try:
            registered_product = db.query(RegisteredProduct).join(UserMarketplaceSetting).filter(
                RegisteredProduct.Id == registered_product_id,
                UserMarketplaceSetting.UserId == current_user.Id
            ).first()
            if registered_product:
                registered_product.Status = "failed"
                registered_product.ErrorMessage = str(e)
                db.commit()
        except Exception:
            pass
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/registered-products/{registered_product_id}/reregister")
async def reregister_product(
    registered_product_id: int,
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """상품 재등록"""
    try:
        registered_product = db.query(RegisteredProduct).join(
            UserMarketplaceSetting
        ).filter(
            RegisteredProduct.Id == registered_product_id,
            UserMarketplaceSetting.UserId == current_user.Id
        ).first()
        
        if not registered_product:
            raise HTTPException(status_code=404, detail="등록된 상품을 찾을 수 없습니다.")
        
        # 재등록을 위해 상태를 pending으로 변경
        registered_product.Status = "pending"
        registered_product.ErrorMessage = None
        registered_product.UpdatedAt = datetime.now()
        
        db.commit()
        db.refresh(registered_product)
        
        return {
            "success": True,
            "message": "상품 재등록이 요청되었습니다.",
            "data": {
                "id": registered_product.Id,
                "status": registered_product.Status,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error reregistering product: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


# ========== 도매꾹 구매 자동화 (DOM 제어) ==========

class DomeggookCredentialUpdate(BaseModel):
    username: str
    password: str


class DomeggookPurchaseRequest(BaseModel):
    option_value: Optional[str] = None
    quantity: int = 1
    headless: bool = True


@router.get("/domeggook-credentials")
async def get_domeggook_credentials(
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """도매꾹 로그인 계정 조회 (비밀번호 마스킹)"""
    cred = db.query(DomeggookCredential).filter(
        DomeggookCredential.UserId == current_user.Id,
        DomeggookCredential.IsActive == True
    ).first()
    if not cred:
        return {"success": True, "data": None}
    return {
        "success": True,
        "data": {
            "id": cred.Id,
            "username": cred.Username,
            "has_password": bool(cred.PasswordEnc),
        }
    }


@router.put("/domeggook-credentials")
async def update_domeggook_credentials(
    body: DomeggookCredentialUpdate,
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """도매꾹 로그인 계정 저장 (비밀번호 평문 저장 - 운영 시 암호화 권장)"""
    cred = db.query(DomeggookCredential).filter(
        DomeggookCredential.UserId == current_user.Id
    ).first()
    if cred:
        cred.Username = body.username
        cred.PasswordEnc = body.password  # TODO: 암호화 적용
        cred.UpdatedAt = datetime.now()
    else:
        cred = DomeggookCredential(
            UserId=current_user.Id,
            Username=body.username,
            PasswordEnc=body.password,
        )
        db.add(cred)
    db.commit()
    db.refresh(cred)
    return {"success": True, "message": "저장되었습니다"}


@router.post("/registered-products/{registered_product_id}/purchase-domeggook")
async def purchase_domeggook(
    registered_product_id: int,
    body: DomeggookPurchaseRequest = Body(default_factory=lambda: DomeggookPurchaseRequest()),
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """등록 상품의 원본(도매꾹) URL로 구매 실행 (DOM 제어)"""
    rp = db.query(RegisteredProduct).join(UserMarketplaceSetting).options(
        joinedload(RegisteredProduct.Product)
    ).filter(
        RegisteredProduct.Id == registered_product_id,
        UserMarketplaceSetting.UserId == current_user.Id
    ).first()
    if not rp or not rp.Product:
        raise HTTPException(status_code=404, detail="등록 상품을 찾을 수 없습니다.")
    product_url = rp.Product.ProductUrl
    if not product_url or "domeggook" not in product_url.lower():
        raise HTTPException(status_code=400, detail="도매꾹 상품 URL이 아닙니다.")

    cred = db.query(DomeggookCredential).filter(
        DomeggookCredential.UserId == current_user.Id,
        DomeggookCredential.IsActive == True
    ).first()
    if not cred or not cred.PasswordEnc:
        raise HTTPException(status_code=400, detail="도매꾹 로그인 계정을 먼저 설정해주세요.")

    job = DomeggookPurchaseJob(
        UserId=current_user.Id,
        RegisteredProductId=rp.Id,
        ProductUrl=product_url,
        OptionValue=body.option_value,
        Quantity=body.quantity,
        Status="pending",
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    crawling_url = os.getenv("CRAWLING_SERVICE_URL", "http://localhost:8002")
    if crawling_url == "internal":
        crawling_url = "http://localhost:8000"
    try:
        async with httpx.AsyncClient(timeout=120.0) as client:
            resp = await client.post(
                f"{crawling_url}/api/domeggook/purchase",
                json={
                    "username": cred.Username,
                    "password": cred.PasswordEnc,
                    "product_url": product_url,
                    "option_value": body.option_value,
                    "quantity": body.quantity,
                    "headless": body.headless,
                },
            )
            result = resp.json()
    except Exception as e:
        job.Status = "failed"
        job.ErrorMessage = str(e)[:500]
        job.CompletedAt = datetime.now()
        db.commit()
        raise HTTPException(status_code=503, detail=f"크롤링 서비스 호출 실패: {e}")

    job.StartedAt = datetime.now()
    job.Status = "completed" if result.get("success") else "failed"
    job.ErrorMessage = result.get("error")
    job.CompletedAt = datetime.now()
    db.commit()

    return {
        "success": result.get("success", False),
        "job_id": job.Id,
        "message": result.get("message"),
        "cart_url": result.get("cart_url"),
        "error": result.get("error"),
        "logs": result.get("logs") or [],
    }


@router.get("/registered-products/category-meta/{display_category_code}")
async def get_category_meta_for_registration(
    display_category_code: int,
    marketplace_setting_id: int = Query(..., description="마켓플레이스 설정 ID"),
    product_name: Optional[str] = Query(None, description="상품명 (카테고리 코드가 0이거나 유효하지 않을 때 카테고리 추천 API 호출용)"),
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """
    카테고리 메타 정보 조회 (고시정보, 속성, 인증정보 등)
    상품 등록 시 필수 항목을 확인하기 위해 사용
    display_category_code가 0이거나 유효하지 않은 경우, product_name을 사용하여 카테고리 추천 API를 호출합니다.
    """
    try:
        # 마켓플레이스 설정 조회
        marketplace_setting = db.query(UserMarketplaceSetting).filter(
            UserMarketplaceSetting.Id == marketplace_setting_id,
            UserMarketplaceSetting.UserId == current_user.Id
        ).first()
        
        if not marketplace_setting:
            raise HTTPException(status_code=404, detail="마켓플레이스 설정을 찾을 수 없습니다.")
        
        # 쿠팡 마켓플레이스만 지원
        if marketplace_setting.MarketplaceSite.MarketplaceType != "Coupang":
            raise HTTPException(status_code=400, detail="현재 쿠팡 마켓플레이스만 지원합니다.")
        
        # API 키 정보 가져오기
        api_key = marketplace_setting.ApiKey
        secret_key = marketplace_setting.ApiSecret  # 모델 속성명은 ApiSecret
        
        # vendor_id: UserConfiguration에서만. vendor_user_id: 컬럼 우선, 없으면 UserConfiguration
        vendor_id = None
        vendor_user_id = marketplace_setting.VendorUserId
        if marketplace_setting.UserConfiguration:
            try:
                config = json.loads(marketplace_setting.UserConfiguration)
                vendor_id = config.get('vendor_id') or config.get('vendorId') or config.get('company_code')
                if not vendor_user_id:
                    vendor_user_id = config.get('vendor_user_id') or config.get('vendorUserId')
            except:
                pass
        
        if not all([api_key, secret_key, vendor_id]):
            raise HTTPException(status_code=400, detail="마켓플레이스 API 설정이 완료되지 않았습니다. (API Key, Secret Key, Vendor ID 필요)")
        
        marketplace_url = os.getenv("MARKETPLACE_SERVICE_URL", "http://localhost:8000")
        
        # display_category_code가 0이거나 유효하지 않은 경우, 카테고리 추천 API 호출
        if display_category_code == 0 or display_category_code is None:
            if not product_name:
                raise HTTPException(
                    status_code=400, 
                    detail="카테고리 코드가 0이거나 유효하지 않습니다. 상품명(product_name)을 제공해주세요."
                )
            
            # 상호명 제거 처리
            cleaned_product_name = _remove_store_name_from_title(product_name, db)
            
            logger.info(f"[카테고리메타] 카테고리 코드가 0이므로 카테고리 추천 API 호출")
            logger.info(f"[카테고리메타] 원본 상품명: {product_name}")
            logger.info(f"[카테고리메타] 상호명 제거 후: {cleaned_product_name}")
            
            # 카테고리 추천 API 호출
            coupang_recommend_api_path = "v2/providers/openapi/apis/api/v1/categorization/predict"
            request_url = f"{marketplace_url}/api/marketplace/proxy/{coupang_recommend_api_path}"
            request_body = {"productName": cleaned_product_name}
            
            # 호출 파라미터 정보 표시
            logger.info(f"[카테고리메타] ========== 쿠팡 카테고리 추천 API 호출 파라미터 ==========")
            logger.info(f"[카테고리메타] [엔드포인트 파라미터] display_category_code={display_category_code}, marketplace_setting_id={marketplace_setting_id}, product_name={product_name!r}")
            logger.info(f"[카테고리메타] [요청 URL] {request_url}")
            logger.info(f"[카테고리메타] [요청 메서드] POST")
            logger.info(f"[카테고리메타] [요청 본문 JSON] {json.dumps(request_body, ensure_ascii=False)}")
            logger.info(f"[카테고리메타] [요청 헤더] X-Coupang-Access-Key: {api_key[:20] if api_key else ''}..., X-Coupang-Vendor-Id: {vendor_id}, Content-Type: application/json")
            logger.info(f"[카테고리메타] ================================================================")
            
            async with httpx.AsyncClient(timeout=30.0) as client:
                recommend_response = await client.post(
                    request_url,
                    headers={
                        "X-Coupang-Access-Key": api_key,
                        "X-Coupang-Secret-Key": secret_key,
                        "X-Coupang-Vendor-Id": vendor_id,
                        "X-Coupang-Vendor-User-Id": vendor_user_id or "",
                        "Content-Type": "application/json",
                    },
                    json=request_body
                )
                
                logger.info(f"[카테고리메타] [응답] 상태코드={recommend_response.status_code}, 본문(앞 500자)={recommend_response.text[:500] if recommend_response.text else 'empty'}")
                if recommend_response.status_code == 200:
                    recommend_result = recommend_response.json()
                    recommend_data = recommend_result.get("data")
                    if isinstance(recommend_data, dict):
                        new_category_code = recommend_data.get("predictedCategoryId")
                        if new_category_code:
                            display_category_code = int(new_category_code)
                            logger.info(f"[카테고리메타] 카테고리 추천 성공: {display_category_code} (카테고리명: {recommend_data.get('predictedCategoryName', 'N/A')})")
                            # 카테고리 추천 응답을 그대로 반환 (메타 정보 없이)
                            return {
                                "success": True, 
                                "data": {
                                    "predictedCategoryId": str(display_category_code),
                                    "predictedCategoryName": recommend_data.get("predictedCategoryName", ""),
                                    "displayCategoryCode": display_category_code
                                },
                                "displayCategoryCode": display_category_code
                            }
                        else:
                            raise HTTPException(status_code=400, detail="카테고리 추천 API에서 카테고리 코드를 찾을 수 없습니다.")
                    else:
                        raise HTTPException(status_code=400, detail="카테고리 추천 API 응답 형식이 올바르지 않습니다.")
                else:
                    error_text = recommend_response.text
                    logger.error(f"[카테고리메타] 카테고리 추천 API 실패: {recommend_response.status_code} - {error_text}")
                    raise HTTPException(
                        status_code=recommend_response.status_code,
                        detail=f"카테고리 추천 API 호출 실패: {error_text}"
                    )
        
        # 프록시를 통해 쿠팡 API 직접 호출
        # 쿠팡 카테고리 메타 API: GET /v2/providers/seller_api/apis/api/v1/marketplace/meta/display-categories/{displayCategoryCode}
        coupang_api_path = f"v2/providers/seller_api/apis/api/v1/marketplace/meta/display-categories/{display_category_code}"
        
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.get(
                f"{marketplace_url}/api/marketplace/proxy/{coupang_api_path}",
                headers={
                    "X-Coupang-Access-Key": api_key,
                    "X-Coupang-Secret-Key": secret_key,
                    "X-Coupang-Vendor-Id": vendor_id,
                    "X-Coupang-Vendor-User-Id": vendor_user_id or "",
                }
            )
            
            logger.info(f"카테고리 메타 API 응답 상태: {response.status_code}")
            
            if response.status_code != 200:
                error_text = response.text
                error_detail = error_text
                
                # 쿠팡 API 에러 메시지 파싱 시도
                try:
                    error_json = response.json()
                    if isinstance(error_json, dict):
                        error_message = error_json.get("message", error_text)
                        error_code = error_json.get("code", "")
                        error_detail = f"{error_message}" if error_message else error_text
                        if error_code:
                            error_detail = f"[{error_code}] {error_detail}"
                        
                        # 카테고리 코드를 찾을 수 없는 경우, 카테고리 추천 API 호출 시도
                        if response.status_code == 400 and product_name and "찾을 수 없습니다" in error_message:
                            logger.warning(f"[카테고리메타] 카테고리 코드 {display_category_code}가 유효하지 않음. 카테고리 추천 API 호출 시도...")
                            
                            # 상호명 제거 처리
                            cleaned_product_name_retry = _remove_store_name_from_title(product_name, db)
                            logger.info(f"[카테고리메타] 재시도 - 원본 상품명: {product_name}")
                            logger.info(f"[카테고리메타] 재시도 - 상호명 제거 후: {cleaned_product_name_retry}")
                            
                            # 카테고리 추천 API 호출
                            coupang_recommend_api_path = "v2/providers/openapi/apis/api/v1/categorization/predict"
                            
                            recommend_response = await client.post(
                                f"{marketplace_url}/api/marketplace/proxy/{coupang_recommend_api_path}",
                                headers={
                                    "X-Coupang-Access-Key": api_key,
                                    "X-Coupang-Secret-Key": secret_key,
                                    "X-Coupang-Vendor-Id": vendor_id,
                                    "X-Coupang-Vendor-User-Id": vendor_user_id or "",
                                    "Content-Type": "application/json",
                                },
                                json={"productName": cleaned_product_name_retry}
                            )
                            
                            if recommend_response.status_code == 200:
                                recommend_result = recommend_response.json()
                                recommend_data = recommend_result.get("data")
                                if isinstance(recommend_data, dict):
                                    new_category_code = recommend_data.get("predictedCategoryId")
                                    if new_category_code:
                                        display_category_code = int(new_category_code)
                                        logger.info(f"[카테고리메타] 카테고리 추천 성공: {display_category_code} (카테고리명: {recommend_data.get('predictedCategoryName', 'N/A')})")
                                        
                                        # 새로운 카테고리 코드로 메타 정보 재조회
                                        coupang_api_path = f"v2/providers/seller_api/apis/api/v1/marketplace/meta/display-categories/{display_category_code}"
                                        response = await client.get(
                                            f"{marketplace_url}/api/marketplace/proxy/{coupang_api_path}",
                                            headers={
                                                "X-Coupang-Access-Key": api_key,
                                                "X-Coupang-Secret-Key": secret_key,
                                                "X-Coupang-Vendor-Id": vendor_id,
                                                "X-Coupang-Vendor-User-Id": vendor_user_id or "",
                                            }
                                        )
                                    else:
                                        raise HTTPException(status_code=400, detail="카테고리 추천 API에서 카테고리 코드를 찾을 수 없습니다.")
                                else:
                                    raise HTTPException(status_code=400, detail="카테고리 추천 API 응답 형식이 올바르지 않습니다.")
                            else:
                                logger.error(f"[카테고리메타] 카테고리 추천 API 실패: {recommend_response.status_code} - {recommend_response.text}")
                                # 원래 에러 반환
                except:
                    pass
                
                if response.status_code != 200:
                    logger.error(f"카테고리 메타 조회 실패: {response.status_code} - {error_detail}")
                    
                    # 400 에러는 클라이언트 에러이므로 그대로 반환
                    # 500 이상은 서버 에러로 처리
                    status_code = response.status_code if response.status_code < 500 else 500
                    raise HTTPException(
                        status_code=status_code,
                        detail=error_detail
                    )
            
            result = response.json()
            logger.info(f"카테고리 메타 조회 성공: {display_category_code}")
            
            # 쿠팡 API 응답 구조에서 데이터 추출
            data = result.get("data", result)
            
            # 상세 메타 정보 조회 (attributes, noticeCategories 등)
            # GET /v2/providers/seller_api/apis/api/v1/marketplace/meta/category-related-metas/display-category-codes/{displayCategoryCode}
            try:
                logger.info(f"[카테고리메타] 상세 메타 정보 조회 시작: {display_category_code}")
                detail_api_path = f"v2/providers/seller_api/apis/api/v1/marketplace/meta/category-related-metas/display-category-codes/{display_category_code}"
                detail_response = await client.get(
                    f"{marketplace_url}/api/marketplace/proxy/{detail_api_path}",
                    headers={
                        "X-Coupang-Access-Key": api_key,
                        "X-Coupang-Secret-Key": secret_key,
                        "X-Coupang-Vendor-Id": vendor_id,
                        "X-Coupang-Vendor-User-Id": vendor_user_id or "",
                    }
                )
                
                if detail_response.status_code == 200:
                    detail_result = detail_response.json()
                    detail_data = detail_result.get("data", detail_result)
                    logger.info(f"[카테고리메타] 상세 메타 정보 조회 성공: {display_category_code}")
                    logger.info(f"[카테고리메타] 상세 메타 정보 요약: attributes={len(detail_data.get('attributes', []))}, noticeCategories={len(detail_data.get('noticeCategories', []))}, certifications={len(detail_data.get('certifications', []))}")
                    
                    # 기본 메타 정보와 상세 메타 정보 병합
                    if isinstance(data, dict) and isinstance(detail_data, dict):
                        data.update(detail_data)
                        logger.info(f"[카테고리메타] 메타 정보 병합 완료")
                    else:
                        logger.warning(f"[카테고리메타] 메타 정보 병합 실패: data 타입={type(data)}, detail_data 타입={type(detail_data)}")
                else:
                    logger.warning(f"[카테고리메타] 상세 메타 정보 조회 실패: {detail_response.status_code} - {detail_response.text}")
            except Exception as e:
                logger.error(f"[카테고리메타] 상세 메타 정보 조회 중 오류: {str(e)}", exc_info=True)
                # 상세 메타 정보 조회 실패해도 기본 메타 정보는 반환
            
            return {"success": True, "data": data, "displayCategoryCode": display_category_code}
            
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"카테고리 메타 조회 오류: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


# ==================== 출고지(배송지) CRUD - 쿠팡 API 프록시 ====================

class OutboundShippingCenterCreateBody(BaseModel):
    """출고지 생성 요청 (marketplace_setting_id 포함)"""
    marketplace_setting_id: int = Field(..., description="마켓플레이스 설정 ID")
    place_name: str = Field(..., description="출고지명")
    place_addresses: List[Dict[str, Any]] = Field(..., description="출고지 주소 목록")
    phone_number1: str = Field(..., description="전화번호1")
    phone_number2: Optional[str] = Field(None, description="전화번호2")
    return_center_code: Optional[str] = Field(None, description="반품지 센터코드")


class OutboundShippingCenterUpdateBody(BaseModel):
    """출고지 수정 요청"""
    marketplace_setting_id: int = Field(..., description="마켓플레이스 설정 ID")
    user_id: str = Field(..., description="쿠팡 Wing ID")
    place_name: Optional[str] = Field(None, description="출고지명")
    place_addresses: Optional[List[Dict[str, Any]]] = Field(None, description="출고지 주소 목록")
    phone_number1: Optional[str] = Field(None, description="전화번호1")
    phone_number2: Optional[str] = Field(None, description="전화번호2")
    return_center_code: Optional[str] = Field(None, description="반품지 센터코드")


class ReturnCenterCreateBody(BaseModel):
    """반품지 생성 요청"""
    marketplace_setting_id: int = Field(..., description="마켓플레이스 설정 ID")
    return_charge_name: str = Field(..., description="반품지명")
    company_contact_number: str = Field(..., description="회사 연락처")
    return_zip_code: str = Field(..., description="반품지 우편번호")
    return_address: str = Field(..., description="반품지 주소")
    return_address_detail: str = Field(..., description="반품지 상세주소")
    return_charge: int = Field(..., description="반품배송비")


class ReturnCenterUpdateBody(BaseModel):
    """반품지 수정 요청"""
    marketplace_setting_id: int = Field(..., description="마켓플레이스 설정 ID")
    user_id: str = Field(..., description="쿠팡 Wing ID")
    shipping_place_name: Optional[str] = Field(None, description="반품지 이름")
    usable: Optional[bool] = Field(None, description="사용 가능 여부")
    place_addresses: Optional[List[Dict[str, Any]]] = Field(None, description="반품지 주소 목록")
    goodsflow_info: Optional[Dict[str, Any]] = Field(None, description="굿스플로 택배 연동 정보")


def _get_coupang_credentials(marketplace_setting_id: int, current_user: User, db: Session):
    """마켓플레이스 설정에서 쿠팡 API 인증 정보 조회"""
    marketplace_setting = db.query(UserMarketplaceSetting).options(
        joinedload(UserMarketplaceSetting.MarketplaceSite)
    ).filter(
        UserMarketplaceSetting.Id == marketplace_setting_id,
        UserMarketplaceSetting.UserId == current_user.Id
    ).first()
    if not marketplace_setting:
        raise HTTPException(status_code=404, detail="마켓플레이스 설정을 찾을 수 없습니다.")
    if marketplace_setting.MarketplaceSite.MarketplaceType != "Coupang":
        raise HTTPException(status_code=400, detail="쿠팡 마켓플레이스만 지원합니다.")
    api_key = marketplace_setting.ApiKey
    secret_key = marketplace_setting.ApiSecret
    vendor_id = None
    vendor_user_id = marketplace_setting.VendorUserId
    if marketplace_setting.UserConfiguration:
        try:
            config = json.loads(marketplace_setting.UserConfiguration)
            vendor_id = config.get("vendor_id") or config.get("vendorId") or config.get("company_code")
            if not vendor_user_id:
                vendor_user_id = config.get("vendor_user_id") or config.get("vendorUserId")
        except Exception:
            pass
    if not all([api_key, secret_key, vendor_id]):
        raise HTTPException(status_code=400, detail="마켓플레이스 API 설정이 완료되지 않았습니다.")
    return {
        "api_key": api_key,
        "secret_key": secret_key,
        "vendor_id": vendor_id,
        "vendor_user_id": vendor_user_id or "",
    }


@router.get("/outbound-shipping-centers")
async def get_outbound_shipping_centers_proxy(
    marketplace_setting_id: int = Query(..., description="마켓플레이스 설정 ID"),
    page_num: int = Query(1, description="페이지 번호"),
    page_size: int = Query(50, description="페이지당 건수"),
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db),
):
    """출고지(배송지) 목록 조회 - 쿠팡 API 프록시 (marketplace_openapi v2)"""
    creds = _get_coupang_credentials(marketplace_setting_id, current_user, db)
    marketplace_url = os.getenv("MARKETPLACE_SERVICE_URL", "http://localhost:8000")
    headers = {
        "X-Coupang-Access-Key": creds["api_key"],
        "X-Coupang-Secret-Key": creds["secret_key"],
        "X-Coupang-Vendor-Id": creds["vendor_id"],
        "X-Coupang-Vendor-User-Id": creds["vendor_user_id"],
    }
    params = {"page_num": page_num, "page_size": page_size}
    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.get(
            f"{marketplace_url}/api/coupang/outbound-shipping-centers",
            headers=headers,
            params=params,
        )
    if response.status_code != 200:
        try:
            detail = response.json().get("detail", response.text)
        except Exception:
            detail = response.text
        raise HTTPException(status_code=response.status_code, detail=detail)
    return response.json()


@router.post("/outbound-shipping-centers")
async def create_outbound_shipping_center_proxy(
    body: OutboundShippingCenterCreateBody,
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db),
):
    """출고지(배송지) 생성 - 쿠팡 API 프록시"""
    creds = _get_coupang_credentials(body.marketplace_setting_id, current_user, db)
    marketplace_url = os.getenv("MARKETPLACE_SERVICE_URL", "http://localhost:8000")
    headers = {
        "X-Coupang-Access-Key": creds["api_key"],
        "X-Coupang-Secret-Key": creds["secret_key"],
        "X-Coupang-Vendor-Id": creds["vendor_id"],
        "X-Coupang-Vendor-User-Id": creds["vendor_user_id"],
    }
    payload = {
        "place_name": body.place_name,
        "place_addresses": body.place_addresses,
        "phone_number1": body.phone_number1,
    }
    if body.phone_number2:
        payload["phone_number2"] = body.phone_number2
    if body.return_center_code:
        payload["return_center_code"] = body.return_center_code
    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.post(
            f"{marketplace_url}/api/coupang/outbound-shipping-centers",
            headers=headers,
            json=payload,
        )
    if response.status_code != 200:
        try:
            detail = response.json().get("detail", response.text)
        except Exception:
            detail = response.text
        raise HTTPException(status_code=response.status_code, detail=detail)
    return response.json()


@router.put("/outbound-shipping-centers/{outbound_shipping_place_code}")
async def update_outbound_shipping_center_proxy(
    outbound_shipping_place_code: str,
    body: OutboundShippingCenterUpdateBody,
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db),
):
    """출고지(배송지) 수정 - 쿠팡 API 프록시"""
    creds = _get_coupang_credentials(body.marketplace_setting_id, current_user, db)
    marketplace_url = os.getenv("MARKETPLACE_SERVICE_URL", "http://localhost:8000")
    headers = {
        "X-Coupang-Access-Key": creds["api_key"],
        "X-Coupang-Secret-Key": creds["secret_key"],
        "X-Coupang-Vendor-Id": creds["vendor_id"],
        "X-Coupang-Vendor-User-Id": creds["vendor_user_id"],
    }
    payload = {
        "user_id": body.user_id,
        "place_name": body.place_name,
        "place_addresses": body.place_addresses,
        "phone_number1": body.phone_number1,
        "phone_number2": body.phone_number2,
        "return_center_code": body.return_center_code,
    }
    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.put(
            f"{marketplace_url}/api/coupang/outbound-shipping-centers/{outbound_shipping_place_code}",
            headers=headers,
            json=payload,
        )
    if response.status_code != 200:
        try:
            detail = response.json().get("detail", response.text)
        except Exception:
            detail = response.text
        raise HTTPException(status_code=response.status_code, detail=detail)
    return response.json()


# ==================== 반품지 API 프록시 ====================

@router.post("/return-centers")
async def create_return_center_proxy(
    body: ReturnCenterCreateBody,
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db),
):
    """반품지 생성 - 쿠팡 API 프록시"""
    creds = _get_coupang_credentials(body.marketplace_setting_id, current_user, db)
    marketplace_url = os.getenv("MARKETPLACE_SERVICE_URL", "http://localhost:8000")
    headers = {
        "X-Coupang-Access-Key": creds["api_key"],
        "X-Coupang-Secret-Key": creds["secret_key"],
        "X-Coupang-Vendor-Id": creds["vendor_id"],
        "X-Coupang-Vendor-User-Id": creds["vendor_user_id"],
    }
    payload = {
        "return_charge_name": body.return_charge_name,
        "company_contact_number": body.company_contact_number,
        "return_zip_code": body.return_zip_code,
        "return_address": body.return_address,
        "return_address_detail": body.return_address_detail,
        "return_charge": body.return_charge,
    }
    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.post(
            f"{marketplace_url}/api/coupang/return-centers",
            headers=headers,
            json=payload,
        )
    if response.status_code != 200:
        try:
            detail = response.json().get("detail", response.text)
        except Exception:
            detail = response.text
        raise HTTPException(status_code=response.status_code, detail=detail)
    return response.json()


@router.get("/return-centers")
async def get_return_centers_proxy(
    marketplace_setting_id: int = Query(..., description="마켓플레이스 설정 ID"),
    page_num: int = Query(1, description="페이지 번호"),
    page_size: int = Query(50, description="페이지당 건수"),
    user_id: Optional[str] = Query(None, description="쿠팡 Wing ID"),
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db),
):
    """반품지 목록 조회 - 쿠팡 API 프록시"""
    creds = _get_coupang_credentials(marketplace_setting_id, current_user, db)
    marketplace_url = os.getenv("MARKETPLACE_SERVICE_URL", "http://localhost:8000")
    headers = {
        "X-Coupang-Access-Key": creds["api_key"],
        "X-Coupang-Secret-Key": creds["secret_key"],
        "X-Coupang-Vendor-Id": creds["vendor_id"],
        "X-Coupang-Vendor-User-Id": creds["vendor_user_id"],
    }
    params = {"page_num": page_num, "page_size": page_size}
    if user_id:
        params["user_id"] = user_id
    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.get(
            f"{marketplace_url}/api/coupang/return-centers",
            headers=headers,
            params=params,
        )
    if response.status_code != 200:
        try:
            detail = response.json().get("detail", response.text)
        except Exception:
            detail = response.text
        raise HTTPException(status_code=response.status_code, detail=detail)
    return response.json()


@router.put("/return-centers/{return_center_code}")
async def update_return_center_proxy(
    return_center_code: str,
    body: ReturnCenterUpdateBody,
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db),
):
    """반품지 수정 - 쿠팡 API 프록시"""
    creds = _get_coupang_credentials(body.marketplace_setting_id, current_user, db)
    marketplace_url = os.getenv("MARKETPLACE_SERVICE_URL", "http://localhost:8000")
    headers = {
        "X-Coupang-Access-Key": creds["api_key"],
        "X-Coupang-Secret-Key": creds["secret_key"],
        "X-Coupang-Vendor-Id": creds["vendor_id"],
        "X-Coupang-Vendor-User-Id": creds["vendor_user_id"],
    }
    payload = {
        "user_id": body.user_id,
        "shipping_place_name": body.shipping_place_name,
        "usable": body.usable,
        "place_addresses": body.place_addresses,
        "goodsflow_info": body.goodsflow_info,
    }
    async with httpx.AsyncClient(timeout=90.0) as client:
        response = await client.put(
            f"{marketplace_url}/api/coupang/return-centers/{return_center_code}",
            headers=headers,
            json=payload,
        )
    if response.status_code != 200:
        try:
            detail = response.json().get("detail", response.text)
        except Exception:
            detail = response.text
        raise HTTPException(status_code=response.status_code, detail=detail)
    return response.json()

