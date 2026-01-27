"""
상품 라우터
"""
from fastapi import APIRouter, HTTPException, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import or_
from typing import Optional
import json
import logging

from database import get_db
from models import CrawledProduct, CrawlingSite

logger = logging.getLogger(__name__)

router = APIRouter()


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


@router.get("")
async def get_products(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    search: Optional[str] = None,
    category: Optional[str] = None,
    site_name: Optional[str] = None,
    sort_by: str = Query("CrawledAt", pattern="^(CrawledAt|CreatedAt|ProductName|Price|Category)$"),
    sort_order: str = Query("desc", pattern="^(asc|desc)$"),
    db: Session = Depends(get_db)
):
    """상품 목록 조회"""
    try:
        query = db.query(CrawledProduct, CrawlingSite).outerjoin(
            CrawlingSite, CrawledProduct.SourceSiteId == CrawlingSite.Id
        )
        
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
        
        items = []
        for product, site in results:
            base_price = float(product.Price) if product.Price else 0
            has_price_variation = _check_price_variation(product.OptionInfo, base_price)
            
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
                "origin": product.Origin
            })
        
        return {
            "success": True,
            "data": {
                "items": items,
                "total_count": total_count,
                "page": page,
                "page_size": page_size,
                "total_pages": (total_count + page_size - 1) // page_size
            }
        }
    except Exception as e:
        logger.error(f"Error getting products: {str(e)}")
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

