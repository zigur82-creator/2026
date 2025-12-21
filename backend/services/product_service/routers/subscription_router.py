"""
구독 라우터
"""
from fastapi import APIRouter, HTTPException, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import or_
from typing import Optional
from datetime import datetime
import logging

from database import get_db
from models import SubscriptionPlan, UserSubscription, User
from schemas import SubscriptionPlanCreate, SubscriptionPlanUpdate
from dependencies import get_current_user, is_admin_user
from services.auth_service import AuthService

logger = logging.getLogger(__name__)

router = APIRouter()
auth_service = AuthService()


@router.get("/subscription-plans")
async def get_subscription_plans(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    search: Optional[str] = Query(None),
    is_active: Optional[bool] = None,
    sort_by: str = "SortOrder",
    sort_order: str = "asc",
    db: Session = Depends(get_db)
):
    """요금제 목록 조회"""
    try:
        query = db.query(SubscriptionPlan)
        
        if search:
            query = query.filter(
                or_(
                    SubscriptionPlan.PlanName.like(f"%{search}%"),
                    SubscriptionPlan.PlanCode.like(f"%{search}%"),
                    SubscriptionPlan.Description.like(f"%{search}%")
                )
            )
        
        if is_active is not None:
            query = query.filter(SubscriptionPlan.IsActive == is_active)
        
        sort_column = getattr(SubscriptionPlan, sort_by, SubscriptionPlan.SortOrder)
        if sort_order.lower() == "desc":
            query = query.order_by(sort_column.desc())
        else:
            query = query.order_by(sort_column.asc())
        
        total_count = query.count()
        offset = (page - 1) * page_size
        items = query.offset(offset).limit(page_size).all()
        
        data = []
        for plan in items:
            data.append({
                "id": plan.Id,
                "plan_name": plan.PlanName,
                "plan_code": plan.PlanCode,
                "description": plan.Description,
                "price": float(plan.Price) if plan.Price else 0,
                "billing_cycle": plan.BillingCycle,
                "max_users": plan.MaxUsers,
                "max_products": plan.MaxProducts,
                "max_crawling_jobs": plan.MaxCrawlingJobs,
                "max_marketplaces": plan.MaxMarketplaces,
                "features": plan.Features,
                "is_active": plan.IsActive,
                "is_featured": plan.IsFeatured,
                "sort_order": plan.SortOrder,
                "created_at": plan.CreatedAt.isoformat() if plan.CreatedAt else None,
                "updated_at": plan.UpdatedAt.isoformat() if plan.UpdatedAt else None,
            })
        
        return {
            "success": True,
            "data": {
                "items": data,
                "total_count": total_count,
                "page": page,
                "page_size": page_size,
                "total_pages": (total_count + page_size - 1) // page_size,
            }
        }
    except Exception as e:
        logger.error(f"Error fetching subscription plans: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/subscription-plans/{plan_id}")
async def get_subscription_plan(
    plan_id: int,
    db: Session = Depends(get_db)
):
    """요금제 상세 조회"""
    try:
        plan = db.query(SubscriptionPlan).filter(SubscriptionPlan.Id == plan_id).first()
        if not plan:
            raise HTTPException(status_code=404, detail="요금제를 찾을 수 없습니다.")
        
        return {
            "success": True,
            "data": {
                "id": plan.Id,
                "plan_name": plan.PlanName,
                "plan_code": plan.PlanCode,
                "description": plan.Description,
                "price": float(plan.Price) if plan.Price else 0,
                "billing_cycle": plan.BillingCycle,
                "max_users": plan.MaxUsers,
                "max_products": plan.MaxProducts,
                "max_crawling_jobs": plan.MaxCrawlingJobs,
                "max_marketplaces": plan.MaxMarketplaces,
                "features": plan.Features,
                "is_active": plan.IsActive,
                "is_featured": plan.IsFeatured,
                "sort_order": plan.SortOrder,
                "created_at": plan.CreatedAt.isoformat() if plan.CreatedAt else None,
                "updated_at": plan.UpdatedAt.isoformat() if plan.UpdatedAt else None,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error fetching subscription plan: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/subscription-plans")
async def create_subscription_plan(
    plan_data: SubscriptionPlanCreate,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user)
):
    """요금제 생성 (관리자만)"""
    try:
        if not current_user or not is_admin_user(current_user, db):
            raise HTTPException(status_code=403, detail="관리자 권한이 필요합니다.")
        
        existing_plan = db.query(SubscriptionPlan).filter(
            SubscriptionPlan.PlanCode == plan_data.plan_code
        ).first()
        if existing_plan:
            raise HTTPException(status_code=400, detail="이미 존재하는 요금제 코드입니다.")
        
        new_plan = SubscriptionPlan(
            PlanName=plan_data.plan_name,
            PlanCode=plan_data.plan_code,
            Description=plan_data.description,
            Price=plan_data.price,
            BillingCycle=plan_data.billing_cycle,
            MaxUsers=plan_data.max_users,
            MaxProducts=plan_data.max_products,
            MaxCrawlingJobs=plan_data.max_crawling_jobs,
            MaxMarketplaces=plan_data.max_marketplaces,
            Features=plan_data.features,
            IsActive=plan_data.is_active,
            IsFeatured=plan_data.is_featured,
            SortOrder=plan_data.sort_order,
        )
        db.add(new_plan)
        db.commit()
        db.refresh(new_plan)
        
        return {
            "success": True,
            "data": {
                "id": new_plan.Id,
                "plan_name": new_plan.PlanName,
                "plan_code": new_plan.PlanCode,
                "created_at": new_plan.CreatedAt.isoformat() if new_plan.CreatedAt else None,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error creating subscription plan: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/subscription-plans/{plan_id}")
async def update_subscription_plan(
    plan_id: int,
    plan_data: SubscriptionPlanUpdate,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user)
):
    """요금제 수정 (관리자만)"""
    try:
        if not current_user or not is_admin_user(current_user, db):
            raise HTTPException(status_code=403, detail="관리자 권한이 필요합니다.")
        
        plan = db.query(SubscriptionPlan).filter(SubscriptionPlan.Id == plan_id).first()
        if not plan:
            raise HTTPException(status_code=404, detail="요금제를 찾을 수 없습니다.")
        
        if plan_data.plan_code and plan_data.plan_code != plan.PlanCode:
            existing_plan = db.query(SubscriptionPlan).filter(
                SubscriptionPlan.PlanCode == plan_data.plan_code,
                SubscriptionPlan.Id != plan_id
            ).first()
            if existing_plan:
                raise HTTPException(status_code=400, detail="이미 존재하는 요금제 코드입니다.")
        
        if plan_data.plan_name is not None:
            plan.PlanName = plan_data.plan_name
        if plan_data.plan_code is not None:
            plan.PlanCode = plan_data.plan_code
        if plan_data.description is not None:
            plan.Description = plan_data.description
        if plan_data.price is not None:
            plan.Price = plan_data.price
        if plan_data.billing_cycle is not None:
            plan.BillingCycle = plan_data.billing_cycle
        if plan_data.max_users is not None:
            plan.MaxUsers = plan_data.max_users
        if plan_data.max_products is not None:
            plan.MaxProducts = plan_data.max_products
        if plan_data.max_crawling_jobs is not None:
            plan.MaxCrawlingJobs = plan_data.max_crawling_jobs
        if plan_data.max_marketplaces is not None:
            plan.MaxMarketplaces = plan_data.max_marketplaces
        if plan_data.features is not None:
            plan.Features = plan_data.features
        if plan_data.is_active is not None:
            plan.IsActive = plan_data.is_active
        if plan_data.is_featured is not None:
            plan.IsFeatured = plan_data.is_featured
        if plan_data.sort_order is not None:
            plan.SortOrder = plan_data.sort_order
        
        plan.UpdatedAt = datetime.now()
        db.commit()
        db.refresh(plan)
        
        return {
            "success": True,
            "data": {
                "id": plan.Id,
                "plan_name": plan.PlanName,
                "updated_at": plan.UpdatedAt.isoformat() if plan.UpdatedAt else None,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error updating subscription plan: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/subscription-plans/{plan_id}")
async def delete_subscription_plan(
    plan_id: int,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user)
):
    """요금제 삭제 (관리자만)"""
    try:
        if not current_user or not is_admin_user(current_user, db):
            raise HTTPException(status_code=403, detail="관리자 권한이 필요합니다.")
        
        plan = db.query(SubscriptionPlan).filter(SubscriptionPlan.Id == plan_id).first()
        if not plan:
            raise HTTPException(status_code=404, detail="요금제를 찾을 수 없습니다.")
        
        active_subscriptions = db.query(UserSubscription).filter(
            UserSubscription.PlanId == plan_id,
            UserSubscription.Status == "active"
        ).count()
        
        if active_subscriptions > 0:
            raise HTTPException(
                status_code=400, 
                detail=f"활성 구독이 {active_subscriptions}개 있어 삭제할 수 없습니다."
            )
        
        db.delete(plan)
        db.commit()
        
        return {
            "success": True,
            "message": "요금제가 삭제되었습니다."
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error deleting subscription plan: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/my-subscription")
async def get_my_subscription(
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user)
):
    """현재 사용자의 구독 정보 조회"""
    try:
        if not current_user:
            return {
                "success": True,
                "data": None
            }
        
        subscription = db.query(UserSubscription).filter(
            UserSubscription.UserId == current_user.Id,
            UserSubscription.Status == "active"
        ).order_by(UserSubscription.StartDate.desc()).first()
        
        if not subscription:
            return {
                "success": True,
                "data": None
            }
        
        plan = db.query(SubscriptionPlan).filter(
            SubscriptionPlan.Id == subscription.PlanId
        ).first()
        
        if not plan:
            return {
                "success": True,
                "data": None
            }
        
        return {
            "success": True,
            "data": {
                "subscription": {
                    "id": subscription.Id,
                    "status": subscription.Status,
                    "start_date": subscription.StartDate.isoformat() if subscription.StartDate else None,
                    "end_date": subscription.EndDate.isoformat() if subscription.EndDate else None,
                    "auto_renewal": subscription.AutoRenewal,
                },
                "plan": {
                    "id": plan.Id,
                    "plan_name": plan.PlanName,
                    "plan_code": plan.PlanCode,
                    "description": plan.Description,
                    "price": float(plan.Price) if plan.Price else 0,
                    "billing_cycle": plan.BillingCycle,
                    "max_users": plan.MaxUsers,
                    "max_products": plan.MaxProducts,
                    "max_crawling_jobs": plan.MaxCrawlingJobs,
                    "max_marketplaces": plan.MaxMarketplaces,
                    "features": plan.Features,
                }
            }
        }
    except Exception as e:
        logger.error(f"Error fetching my subscription: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

