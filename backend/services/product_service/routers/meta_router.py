"""
메타정보 라우터
"""
from fastapi import APIRouter, HTTPException, Depends, Query
from sqlalchemy.orm import Session
from typing import Optional
from datetime import datetime
import logging

from database import get_db
from models import MetaSearchHistory, CategoryRecommendationHistory
from schemas import MetaSearchHistoryCreate, MetaSearchHistoryResponse, CategoryRecommendationHistoryCreate, CategoryRecommendationHistoryResponse
from dependencies import get_current_user
import json

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("/search-history", response_model=dict)
async def get_meta_search_history(
    limit: Optional[int] = Query(10, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: Optional = Depends(get_current_user)
):
    """메타정보 검색 히스토리 목록 조회"""
    try:
        history_list = db.query(MetaSearchHistory)\
            .order_by(MetaSearchHistory.SearchedAt.desc())\
            .limit(limit)\
            .all()
        
        return {
            "success": True,
            "data": [
                {
                    "id": h.Id,
                    "category_id": h.CategoryId,
                    "category_name": h.CategoryName,
                    "searched_at": h.SearchedAt.isoformat() if h.SearchedAt else None,
                    "created_at": h.CreatedAt.isoformat() if h.CreatedAt else None,
                }
                for h in history_list
            ],
            "total_count": len(history_list)
        }
    except Exception as e:
        logger.error(f"Error fetching meta search history: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/search-history", response_model=dict)
async def create_meta_search_history(
    data: MetaSearchHistoryCreate,
    db: Session = Depends(get_db),
    current_user: Optional = Depends(get_current_user)
):
    """메타정보 검색 히스토리 저장 (중복 체크 포함)"""
    try:
        # 중복 체크: 같은 카테고리 ID가 이미 존재하는지 확인
        existing_history = db.query(MetaSearchHistory)\
            .filter(MetaSearchHistory.CategoryId == data.category_id)\
            .first()
        
        if existing_history:
            # 기존 레코드가 있으면 검색 시간과 카테고리명 업데이트
            existing_history.SearchedAt = datetime.now()
            if data.category_name:
                existing_history.CategoryName = data.category_name
            
            db.commit()
            db.refresh(existing_history)
            
            return {
                "success": True,
                "data": {
                    "id": existing_history.Id,
                    "category_id": existing_history.CategoryId,
                    "category_name": existing_history.CategoryName,
                    "searched_at": existing_history.SearchedAt.isoformat() if existing_history.SearchedAt else None,
                    "created_at": existing_history.CreatedAt.isoformat() if existing_history.CreatedAt else None,
                }
            }
        else:
            # 새 레코드 생성
            history = MetaSearchHistory(
                CategoryId=data.category_id,
                CategoryName=data.category_name,
                SearchedAt=datetime.now(),
                CreatedAt=datetime.now()
            )
            
            db.add(history)
            db.commit()
            db.refresh(history)
            
            return {
                "success": True,
                "data": {
                    "id": history.Id,
                    "category_id": history.CategoryId,
                    "category_name": history.CategoryName,
                    "searched_at": history.SearchedAt.isoformat() if history.SearchedAt else None,
                    "created_at": history.CreatedAt.isoformat() if history.CreatedAt else None,
                }
            }
    except Exception as e:
        db.rollback()
        logger.error(f"Error creating meta search history: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/search-history/{history_id}", response_model=dict)
async def delete_meta_search_history(
    history_id: int,
    db: Session = Depends(get_db),
    current_user: Optional = Depends(get_current_user)
):
    """메타정보 검색 히스토리 삭제"""
    try:
        history = db.query(MetaSearchHistory).filter(MetaSearchHistory.Id == history_id).first()
        if not history:
            raise HTTPException(status_code=404, detail="검색 히스토리를 찾을 수 없습니다.")
        
        db.delete(history)
        db.commit()
        
        return {
            "success": True,
            "message": "검색 히스토리가 삭제되었습니다."
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error deleting meta search history: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/search-history", response_model=dict)
async def delete_all_meta_search_history(
    db: Session = Depends(get_db),
    current_user: Optional = Depends(get_current_user)
):
    """전체 메타정보 검색 히스토리 삭제"""
    try:
        deleted_count = db.query(MetaSearchHistory).delete()
        db.commit()
        
        return {
            "success": True,
            "message": f"{deleted_count}개의 검색 히스토리가 삭제되었습니다."
        }
    except Exception as e:
        db.rollback()
        logger.error(f"Error deleting all meta search history: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


# ============================================
# 카테고리 추천 히스토리 API
# ============================================

@router.get("/category-recommendation-history", response_model=dict)
async def get_category_recommendation_history(
    limit: Optional[int] = Query(10, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: Optional = Depends(get_current_user)
):
    """카테고리 추천 검색 히스토리 목록 조회"""
    try:
        history_list = db.query(CategoryRecommendationHistory)\
            .order_by(CategoryRecommendationHistory.SearchedAt.desc())\
            .limit(limit)\
            .all()
        
        return {
            "success": True,
            "data": [
                {
                    "id": h.Id,
                    "product_name": h.ProductName,
                    "product_description": h.ProductDescription,
                    "brand": h.Brand,
                    "seller_sku_code": h.SellerSkuCode,
                    "attributes": json.loads(h.Attributes) if h.Attributes else None,
                    "predicted_category_id": h.PredictedCategoryId,
                    "predicted_category_name": h.PredictedCategoryName,
                    "result_type": h.ResultType,
                    "comment": h.Comment,
                    "searched_at": h.SearchedAt.isoformat() if h.SearchedAt else None,
                    "created_at": h.CreatedAt.isoformat() if h.CreatedAt else None,
                }
                for h in history_list
            ],
            "total_count": len(history_list)
        }
    except Exception as e:
        logger.error(f"Error fetching category recommendation history: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/category-recommendation-history", response_model=dict)
async def create_category_recommendation_history(
    data: CategoryRecommendationHistoryCreate,
    db: Session = Depends(get_db),
    current_user: Optional = Depends(get_current_user)
):
    """카테고리 추천 검색 히스토리 저장"""
    try:
        # 새 레코드 생성
        history = CategoryRecommendationHistory(
            ProductName=data.product_name,
            ProductDescription=data.product_description,
            Brand=data.brand,
            SellerSkuCode=data.seller_sku_code,
            Attributes=json.dumps(data.attributes, ensure_ascii=False) if data.attributes else None,
            PredictedCategoryId=data.predicted_category_id,
            PredictedCategoryName=data.predicted_category_name,
            ResultType=data.result_type,
            Comment=data.comment,
            SearchedAt=datetime.now(),
            CreatedAt=datetime.now()
        )
        
        db.add(history)
        db.commit()
        db.refresh(history)
        
        return {
            "success": True,
            "data": {
                "id": history.Id,
                "product_name": history.ProductName,
                "product_description": history.ProductDescription,
                "brand": history.Brand,
                "seller_sku_code": history.SellerSkuCode,
                "attributes": json.loads(history.Attributes) if history.Attributes else None,
                "predicted_category_id": history.PredictedCategoryId,
                "predicted_category_name": history.PredictedCategoryName,
                "result_type": history.ResultType,
                "comment": history.Comment,
                "searched_at": history.SearchedAt.isoformat() if history.SearchedAt else None,
                "created_at": history.CreatedAt.isoformat() if history.CreatedAt else None,
            }
        }
    except Exception as e:
        db.rollback()
        logger.error(f"Error creating category recommendation history: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/category-recommendation-history/{history_id}", response_model=dict)
async def delete_category_recommendation_history(
    history_id: int,
    db: Session = Depends(get_db),
    current_user: Optional = Depends(get_current_user)
):
    """카테고리 추천 검색 히스토리 삭제"""
    try:
        history = db.query(CategoryRecommendationHistory).filter(CategoryRecommendationHistory.Id == history_id).first()
        if not history:
            raise HTTPException(status_code=404, detail="검색 히스토리를 찾을 수 없습니다.")
        
        db.delete(history)
        db.commit()
        
        return {
            "success": True,
            "message": "검색 히스토리가 삭제되었습니다."
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error deleting category recommendation history: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

