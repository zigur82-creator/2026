"""
공급사명 관리 라우터
"""
from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
from typing import Optional, List
from datetime import datetime
import logging

from database import get_db
from models import User, SupplierName
from dependencies import require_auth
from pydantic import BaseModel

logger = logging.getLogger(__name__)

router = APIRouter()


class SupplierNameCreate(BaseModel):
    """공급사명 생성 요청"""
    name: str
    description: Optional[str] = None


class SupplierNameUpdate(BaseModel):
    """공급사명 수정 요청"""
    name: Optional[str] = None
    is_enabled: Optional[bool] = None
    description: Optional[str] = None


class SupplierNameResponse(BaseModel):
    """공급사명 응답"""
    id: int
    name: str
    is_enabled: bool
    description: Optional[str]
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


@router.get("/supplier-names", response_model=List[SupplierNameResponse])
async def get_supplier_names(
    is_enabled: Optional[bool] = None,
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """공급사명 목록 조회"""
    try:
        query = db.query(SupplierName)
        
        if is_enabled is not None:
            query = query.filter(SupplierName.IsEnabled == is_enabled)
        
        supplier_names = query.order_by(SupplierName.CreatedAt.desc()).all()
        
        return [
            SupplierNameResponse(
                id=s.Id,
                name=s.Name,
                is_enabled=s.IsEnabled,
                description=s.Description,
                created_at=s.CreatedAt,
                updated_at=s.UpdatedAt
            )
            for s in supplier_names
        ]
    except Exception as e:
        logger.error(f"공급사명 목록 조회 실패: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/supplier-names", response_model=SupplierNameResponse)
async def create_supplier_name(
    data: SupplierNameCreate,
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """공급사명 생성"""
    try:
        # 중복 체크
        existing = db.query(SupplierName).filter(SupplierName.Name == data.name).first()
        if existing:
            raise HTTPException(status_code=400, detail="이미 존재하는 공급사명입니다.")
        
        supplier_name = SupplierName(
            Name=data.name,
            Description=data.description,
            IsEnabled=True
        )
        
        db.add(supplier_name)
        db.commit()
        db.refresh(supplier_name)
        
        # 캐시 무효화
        from routers.sellers_router import _supplier_names_cache, _supplier_names_cache_time
        globals()['_supplier_names_cache'] = None
        globals()['_supplier_names_cache_time'] = None
        
        return SupplierNameResponse(
            id=supplier_name.Id,
            name=supplier_name.Name,
            is_enabled=supplier_name.IsEnabled,
            description=supplier_name.Description,
            created_at=supplier_name.CreatedAt,
            updated_at=supplier_name.UpdatedAt
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"공급사명 생성 실패: {str(e)}", exc_info=True)
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/supplier-names/{supplier_name_id}", response_model=SupplierNameResponse)
async def update_supplier_name(
    supplier_name_id: int,
    data: SupplierNameUpdate,
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """공급사명 수정"""
    try:
        supplier_name = db.query(SupplierName).filter(SupplierName.Id == supplier_name_id).first()
        if not supplier_name:
            raise HTTPException(status_code=404, detail="공급사명을 찾을 수 없습니다.")
        
        if data.name is not None:
            # 중복 체크 (자기 자신 제외)
            existing = db.query(SupplierName).filter(
                SupplierName.Name == data.name,
                SupplierName.Id != supplier_name_id
            ).first()
            if existing:
                raise HTTPException(status_code=400, detail="이미 존재하는 공급사명입니다.")
            supplier_name.Name = data.name
        
        if data.is_enabled is not None:
            supplier_name.IsEnabled = data.is_enabled
        
        if data.description is not None:
            supplier_name.Description = data.description
        
        db.commit()
        db.refresh(supplier_name)
        
        # 캐시 무효화
        from routers.sellers_router import _supplier_names_cache, _supplier_names_cache_time
        globals()['_supplier_names_cache'] = None
        globals()['_supplier_names_cache_time'] = None
        
        return SupplierNameResponse(
            id=supplier_name.Id,
            name=supplier_name.Name,
            is_enabled=supplier_name.IsEnabled,
            description=supplier_name.Description,
            created_at=supplier_name.CreatedAt,
            updated_at=supplier_name.UpdatedAt
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"공급사명 수정 실패: {str(e)}", exc_info=True)
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/supplier-names/{supplier_name_id}")
async def delete_supplier_name(
    supplier_name_id: int,
    current_user: Optional[User] = Depends(require_auth),
    db: Session = Depends(get_db)
):
    """공급사명 삭제"""
    try:
        supplier_name = db.query(SupplierName).filter(SupplierName.Id == supplier_name_id).first()
        if not supplier_name:
            raise HTTPException(status_code=404, detail="공급사명을 찾을 수 없습니다.")
        
        db.delete(supplier_name)
        db.commit()
        
        # 캐시 무효화
        from routers.sellers_router import _supplier_names_cache, _supplier_names_cache_time
        globals()['_supplier_names_cache'] = None
        globals()['_supplier_names_cache_time'] = None
        
        return {"success": True, "message": "공급사명이 삭제되었습니다."}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"공급사명 삭제 실패: {str(e)}", exc_info=True)
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))
