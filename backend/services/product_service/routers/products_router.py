"""
상품 라우터
"""
from fastapi import APIRouter, HTTPException, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import or_
from typing import Optional
import json
import logging

from database import get_db
from models import CrawledProduct, CrawlingSite, RegisteredProduct, UserMarketplaceSetting, User, ProductSpam
from dependencies import get_current_user

logger = logging.getLogger(__name__)

router = APIRouter()

# SSE 헤더 (캐시·버퍼 비활성화)
SSE_HEADERS = {
    "Cache-Control": "no-cache",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
}


def _check_price_variation(option_info_str: str, base_price: float) -> bool:
    """옵션에 따라 가격이 다른지 확인"""
    if not option_info_str:
        return False
    
    try:
        option_info = json.loads(option_info_str) if isinstance(option_info_str, str) else option_info_str
        
        if isinstance(option_info, list):
            prices = []
            for opt in option_info:
                if isinstance(opt, dict):
                    price = opt.get("price") or opt.get("Price")
                    if price:
                        try:
                            prices.append(float(price))
                        except (ValueError, TypeError):
                            pass
            
            if len(prices) > 0:
                unique_prices = set(prices)
                return len(unique_prices) > 1 or (len(unique_prices) == 1 and prices[0] != base_price)
        
        return False
    except (json.JSONDecodeError, TypeError, AttributeError):
        return False


def _get_registered_product_ids_for_user(db: Session, user_id: int) -> set:
    """해당 사용자가 한 번이라도 등록한 AS_Products.Id 집합 (상품등록 히스토리 기준)"""
    rows = (
        db.query(RegisteredProduct.ProductId)
        .join(UserMarketplaceSetting, RegisteredProduct.UserMarketplaceSettingId == UserMarketplaceSetting.Id)
        .filter(UserMarketplaceSetting.UserId == user_id)
        .distinct()
        .all()
    )
    return {r[0] for r in rows if r[0] is not None}


# 스토어 등록 상태 우선순위: registered > pending > failed (숫자 큰 쪽이 우선)
_STATUS_PRIORITY = {"registered": 3, "pending": 2, "failed": 1}


def _get_spam_product_ids(db: Session) -> set:
    """스팸 처리 등록된 AS_Products.Id 집합 (자동등록 대상 제외용)"""
    rows = db.query(ProductSpam.ProductId).distinct().all()
    return {r[0] for r in rows if r[0] is not None}


def _get_registration_status_by_product_for_user(db: Session, user_id: int) -> dict:
    """사용자별 상품(AS_Products.Id)의 스토어 등록 상태·승인상태. 동일 상품이 여러 스토어에 있으면 우선순위 높은 상태 반환."""
    rows = (
        db.query(RegisteredProduct.ProductId, RegisteredProduct.Status, RegisteredProduct.ApprovalStatusName)
        .join(UserMarketplaceSetting, RegisteredProduct.UserMarketplaceSettingId == UserMarketplaceSetting.Id)
        .filter(UserMarketplaceSetting.UserId == user_id)
        .all()
    )
    # product_id -> {"status": str, "approval_status_name": str | None}
    result: dict = {}
    for product_id, status, approval_status_name in rows:
        if product_id is None or status is None:
            continue
        status_lower = (status or "").strip().lower()
        if status_lower not in _STATUS_PRIORITY:
            continue
        priority = _STATUS_PRIORITY[status_lower]
        prev = result.get(product_id)
        if prev is None or priority > _STATUS_PRIORITY.get(prev["status"], 0):
            result[product_id] = {
                "status": status_lower,
                "approval_status_name": (approval_status_name or "").strip() or None,
            }
    return result


@router.get("")
async def get_products(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    search: Optional[str] = None,
    category: Optional[str] = None,
    site_name: Optional[str] = None,
    sort_by: str = Query("CrawledAt", pattern="^(CrawledAt|CreatedAt|ProductName|Price|Category)$"),
    sort_order: str = Query("desc", pattern="^(asc|desc)$"),
    exclude_registered: bool = Query(False, description="true면 현재 사용자 기준 이미 등록한 상품 제외 (자동상품등록 대상에서 제외)"),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user),
):
    """상품 목록 조회. exclude_registered=true 이면 이미 등록한 상품·스팸처리 등록 상품 제외 (자동등록 대상)."""
    try:
        query = db.query(CrawledProduct, CrawlingSite).outerjoin(
            CrawlingSite, CrawledProduct.SourceSiteId == CrawlingSite.Id
        )

        if exclude_registered:
            exclude_ids: set = set()
            if current_user:
                exclude_ids = _get_registered_product_ids_for_user(db, current_user.Id)
            spam_ids = _get_spam_product_ids(db)
            exclude_ids |= spam_ids
            if exclude_ids:
                query = query.filter(CrawledProduct.Id.notin_(exclude_ids))
        
        if search:
            query = query.filter(
                or_(
                    CrawledProduct.ProductName.contains(search),
                    CrawledProduct.Origin.contains(search),
                    CrawledProduct.Category.contains(search)
                )
            )
        
        if category:
            query = query.filter(CrawledProduct.Category == category)
        
        if site_name:
            query = query.filter(CrawlingSite.SiteName.contains(site_name))
        
        if sort_by == "CrawledAt":
            order_by = CrawledProduct.CrawledAt
        elif sort_by == "CreatedAt":
            order_by = CrawledProduct.CreatedAt
        elif sort_by == "ProductName":
            order_by = CrawledProduct.ProductName
        elif sort_by == "Category":
            order_by = CrawledProduct.Category
        else:
            order_by = CrawledProduct.Price
        
        if sort_order == "desc":
            query = query.order_by(order_by.desc())
        else:
            query = query.order_by(order_by.asc())
        
        total_count = query.count()
        results = query.offset((page - 1) * page_size).limit(page_size).all()

        registered_ids_for_flag: set = set()
        registration_status_by_product: dict = {}
        if current_user:
            if not exclude_registered:
                registered_ids_for_flag = _get_registered_product_ids_for_user(db, current_user.Id)
            registration_status_by_product = _get_registration_status_by_product_for_user(db, current_user.Id)
        
        spam_ids_for_flag = _get_spam_product_ids(db)
        items = []
        for product, site in results:
            base_price = float(product.Price) if product.Price else 0
            has_price_variation = _check_price_variation(product.OptionInfo, base_price)
            reg_info = registration_status_by_product.get(product.Id)
            reg_status: Optional[str] = reg_info["status"] if reg_info else None
            approval_status_name: Optional[str] = reg_info.get("approval_status_name") if reg_info else None
            is_registered = reg_status == "registered"
            is_spam = product.Id in spam_ids_for_flag

            items.append({
                "id": product.Id,
                "site_name": site.SiteName if site else None,
                "category": product.Category,
                "product_name": product.ProductName,
                "price": "옵션에 따른 금액변동" if has_price_variation else float(base_price),
                "option_info": product.OptionInfo,
                "crawled_at": product.CrawledAt.isoformat() if product.CrawledAt else None,
                "created_at": product.CreatedAt.isoformat() if product.CreatedAt else None,
                "product_url": product.ProductUrl,
                "product_image_url": product.ProductImageUrl,
                "stock_quantity": product.StockQuantity,
                "purchase_quantity": product.PurchaseQuantity,
                "origin": product.Origin,
                "is_registered": is_registered,
                "registration_status": reg_status,
                "approval_status_name": approval_status_name,
                "is_spam": is_spam,
            })

        payload = {
            "success": True,
            "data": {
                "items": items,
                "total_count": total_count,
                "page": page,
                "page_size": page_size,
                "total_pages": (total_count + page_size - 1) // page_size
            }
        }

        async def event_stream():
            yield f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"

        return StreamingResponse(
            event_stream(),
            media_type="text/event-stream",
            headers=SSE_HEADERS,
        )
    except Exception as e:
        logger.error(f"Error getting products: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/{product_id}/spam")
async def add_product_spam(product_id: int, db: Session = Depends(get_db)):
    """스팸 처리 등록. 마켓 상품 자동등록 대상에서 제외."""
    try:
        product = db.query(CrawledProduct).filter(CrawledProduct.Id == product_id).first()
        if not product:
            raise HTTPException(status_code=404, detail="상품을 찾을 수 없습니다.")
        existing = db.query(ProductSpam).filter(ProductSpam.ProductId == product_id).first()
        if existing:
            return {"success": True, "data": {"id": product_id, "message": "이미 스팸 등록된 상품입니다."}}
        spam = ProductSpam(ProductId=product_id)
        db.add(spam)
        db.commit()
        logger.info(f"스팸 등록: product_id={product_id}")
        return {"success": True, "data": {"id": product_id}}
    except HTTPException:
        raise
    except Exception as e:
        logger.exception(f"스팸 등록 실패: product_id={product_id}")
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/{product_id}/spam")
async def remove_product_spam(product_id: int, db: Session = Depends(get_db)):
    """스팸 처리 해제."""
    try:
        deleted = db.query(ProductSpam).filter(ProductSpam.ProductId == product_id).delete()
        db.commit()
        if deleted:
            logger.info(f"스팸 해제: product_id={product_id}")
        return {"success": True, "data": {"id": product_id, "removed": deleted > 0}}
    except Exception as e:
        logger.exception(f"스팸 해제 실패: product_id={product_id}")
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{product_id}")
async def get_product(product_id: int, db: Session = Depends(get_db)):
    """상품 상세 조회"""
    try:
        product = db.query(CrawledProduct).filter(CrawledProduct.Id == product_id).first()
        if not product:
            raise HTTPException(status_code=404, detail="상품을 찾을 수 없습니다.")
        
        return {
            "success": True,
            "data": {
                "id": product.Id,
                "product_name": product.ProductName,
                "price": float(product.Price),
                "product_url": product.ProductUrl,
                "image_urls": product.ImageUrls,
                "purchase_quantity": product.PurchaseQuantity,
                "stock_quantity": product.StockQuantity,
                "origin": product.Origin,
                "category": product.Category,
                "option_info": product.OptionInfo,
                "delivery_info": product.DeliveryInfo,
                "product_info": product.ProductInfo,
                "product_notice": product.ProductNotice,
                "trade_condition": product.TradeCondition,
                "supplier_info": product.SupplierInfo,
                "return_exchange_info": product.ReturnExchangeInfo,
                "detail_image_usage_allowed": product.DetailImageUsageAllowed,
                "crawled_at": product.CrawledAt.isoformat(),
                "site": {
                    "id": product.SourceSite.Id if product.SourceSite else None,
                    "name": product.SourceSite.SiteName if product.SourceSite else None,
                    "type": product.SourceSite.SiteType if product.SourceSite else None
                }
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/{product_id}")
async def delete_product(product_id: int, db: Session = Depends(get_db)):
    """상품 삭제. 해당 상품에 연결된 스토어 등록 이력(RegisteredProduct)을 먼저 삭제한 뒤 CrawledProduct 삭제."""
    try:
        product = db.query(CrawledProduct).filter(CrawledProduct.Id == product_id).first()
        if not product:
            raise HTTPException(status_code=404, detail="상품을 찾을 수 없습니다.")
        deleted_reg = db.query(RegisteredProduct).filter(RegisteredProduct.ProductId == product_id).delete()
        db.delete(product)
        db.commit()
        logger.info(f"상품 삭제: product_id={product_id}, 등록이력 {deleted_reg}건 함께 삭제")
        return {"success": True, "data": {"id": product_id, "deleted_registrations": deleted_reg}}
    except HTTPException:
        raise
    except Exception as e:
        logger.exception(f"상품 삭제 실패: product_id={product_id}")
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))

