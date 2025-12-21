"""
작업 라우터
"""
from fastapi import APIRouter, HTTPException, Depends, Query
from sqlalchemy.orm import Session
from typing import Optional
import logging

from database import get_db
from models import CrawlingJob

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("")
async def get_jobs(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    status: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """크롤링 작업 목록 조회"""
    try:
        query = db.query(CrawlingJob)
        
        if status:
            query = query.filter(CrawlingJob.Status == status)
        
        query = query.order_by(CrawlingJob.StartedAt.desc())
        
        total_count = query.count()
        jobs = query.offset((page - 1) * page_size).limit(page_size).all()
        
        return {
            "success": True,
            "data": {
                "items": [
                    {
                        "id": j.Id,
                        "site_type": j.SiteType,
                        "job_type": j.JobType,
                        "status": j.Status,
                        "total_items": j.TotalItems,
                        "processed_items": j.ProcessedItems,
                        "success_count": j.SuccessCount,
                        "fail_count": j.FailCount,
                        "started_at": j.StartedAt.isoformat() if j.StartedAt else None,
                        "completed_at": j.CompletedAt.isoformat() if j.CompletedAt else None,
                        "error_log": j.ErrorLog
                    }
                    for j in jobs
                ],
                "total_count": total_count,
                "page": page,
                "page_size": page_size
            }
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

