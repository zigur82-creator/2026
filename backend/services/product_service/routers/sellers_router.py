"""
판매자 라우터
"""
from fastapi import APIRouter, HTTPException, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy.orm import joinedload
from typing import Optional
from datetime import datetime, timedelta
import logging
import httpx
import os

from database import get_db
from models import (
    User, UserMarketplaceSetting, MarketplaceSite, CrawledProduct,
    RegisteredProduct
)
from schemas import (
    MarketplaceSettingCreate, MarketplaceSettingUpdate,
    RegisteredProductCreate, RegisteredProductUpdate
)
from dependencies import get_current_user, require_auth

logger = logging.getLogger(__name__)

router = APIRouter()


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
        from sqlalchemy import or_, func
        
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
                }
            }
        
        query = db.query(RegisteredProduct).join(
            UserMarketplaceSetting
        ).filter(
            RegisteredProduct.UserMarketplaceSettingId.in_(user_setting_ids)
        )
        
        if marketplace_setting_id:
            query = query.filter(RegisteredProduct.UserMarketplaceSettingId == marketplace_setting_id)
        
        if status:
            query = query.filter(RegisteredProduct.Status == status)
        
        if search:
            search_pattern = f"%{search}%"
            query = query.join(CrawledProduct).filter(
                or_(
                    CrawledProduct.ProductName.like(search_pattern),
                    RegisteredProduct.MarketplaceProductId.like(search_pattern)
                )
            )
        
        # 전체 개수 계산 (정렬 전에 수행)
        total_count = query.count()
        
        # SQL Server는 OFFSET 사용 시 ORDER BY가 필수
        # 기본 정렬: CreatedAt 내림차순
        query = query.order_by(RegisteredProduct.CreatedAt.desc())
        
        offset = (page - 1) * page_size
        items = query.offset(offset).limit(page_size).all()
        
        return {
            "success": True,
            "data": {
                "items": [
                    {
                        "id": item.Id,
                        "product_id": item.ProductId,
                        "marketplace_setting_id": item.UserMarketplaceSettingId,
                        "status": item.Status,
                        "marketplace_product_id": item.MarketplaceProductId,
                        "registered_at": item.RegisteredAt.isoformat() if item.RegisteredAt else None,
                        "error_message": item.ErrorMessage,
                        "created_at": item.CreatedAt.isoformat() if item.CreatedAt else None,
                        "updated_at": item.UpdatedAt.isoformat() if item.UpdatedAt else None,
                    }
                    for item in items
                ],
                "total_count": total_count,
                "page": page,
                "page_size": page_size,
                "total_pages": (total_count + page_size - 1) // page_size,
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
        ).filter(
            RegisteredProduct.Id == registered_product_id,
            UserMarketplaceSetting.UserId == current_user.Id
        ).first()
        
        if not registered_product:
            raise HTTPException(status_code=404, detail="등록된 상품을 찾을 수 없습니다.")
        
        return {
            "success": True,
            "data": {
                "id": registered_product.Id,
                "product_id": registered_product.ProductId,
                "marketplace_setting_id": registered_product.UserMarketplaceSettingId,
                "status": registered_product.Status,
                "marketplace_product_id": registered_product.MarketplaceProductId,
                "registered_at": registered_product.RegisteredAt.isoformat() if registered_product.RegisteredAt else None,
                "error_message": registered_product.ErrorMessage,
                "upload_options": registered_product.UploadOptions,
                "created_at": registered_product.CreatedAt.isoformat() if registered_product.CreatedAt else None,
                "updated_at": registered_product.UpdatedAt.isoformat() if registered_product.UpdatedAt else None,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting registered product: {str(e)}")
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


@router.post("/registered-products")
async def create_registered_product(
    product_data: RegisteredProductCreate,
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """등록된 상품 생성"""
    try:
        # 마켓플레이스 설정이 사용자 소유인지 확인
        marketplace_setting = db.query(UserMarketplaceSetting).filter(
            UserMarketplaceSetting.Id == product_data.marketplace_setting_id,
            UserMarketplaceSetting.UserId == current_user.Id
        ).first()
        
        if not marketplace_setting:
            raise HTTPException(status_code=404, detail="마켓플레이스 설정을 찾을 수 없습니다.")
        
        # 상품 존재 확인
        product = db.query(CrawledProduct).filter(
            CrawledProduct.Id == product_data.product_id
        ).first()
        
        if not product:
            raise HTTPException(status_code=404, detail="상품을 찾을 수 없습니다.")
        
        registered_product = RegisteredProduct(
            ProductId=product_data.product_id,
            UserMarketplaceSettingId=product_data.marketplace_setting_id,
            Status="pending",
            UploadOptions=product_data.upload_options
        )
        
        db.add(registered_product)
        db.commit()
        db.refresh(registered_product)
        
        return {
            "success": True,
            "data": {
                "id": registered_product.Id,
                "product_id": registered_product.ProductId,
                "marketplace_setting_id": registered_product.UserMarketplaceSettingId,
                "status": registered_product.Status,
                "created_at": registered_product.CreatedAt.isoformat() if registered_product.CreatedAt else None,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error creating registered product: {str(e)}")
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
    """등록된 상품 삭제"""
    try:
        registered_product = db.query(RegisteredProduct).join(
            UserMarketplaceSetting
        ).filter(
            RegisteredProduct.Id == registered_product_id,
            UserMarketplaceSetting.UserId == current_user.Id
        ).first()
        
        if not registered_product:
            raise HTTPException(status_code=404, detail="등록된 상품을 찾을 수 없습니다.")
        
        db.delete(registered_product)
        db.commit()
        
        return {"success": True, "message": "등록된 상품이 삭제되었습니다."}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error deleting registered product: {str(e)}")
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

