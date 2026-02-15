"""
스케줄러 라우터
"""
from fastapi import APIRouter, HTTPException, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import or_
from typing import Optional
from datetime import datetime
import json
import logging

from database import get_db, engine
from models import Base, Scheduler, SystemLog
from schemas import SchedulerCreateRequest, SchedulerUpdateRequest
from dependencies import get_current_user, is_admin_user
from services.scheduler_service import SchedulerService

logger = logging.getLogger(__name__)

router = APIRouter()

# 스케줄러 서비스는 main.py에서 초기화되므로 여기서는 None으로 설정
# 실제 사용 시 main.py에서 주입받아야 함
scheduler_service: Optional[SchedulerService] = None


def set_scheduler_service(service: SchedulerService):
    """스케줄러 서비스 주입"""
    global scheduler_service
    scheduler_service = service


@router.get("")
async def get_schedulers(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    search: Optional[str] = Query(None),
    type: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    sort_by: str = Query("Id", pattern="^(Id|Type|Site|Category|JobContent|JobQuantity|JobCycle|Status|LastExecutedAt)$"),
    sort_order: str = Query("desc", pattern="^(asc|desc)$"),
    db: Session = Depends(get_db)
):
    """스케줄러 목록 조회"""
    try:
        try:
            query = db.query(Scheduler)
        except Exception as table_error:
            logger.warning(f"Table may not exist: {str(table_error)}")
            try:
                Base.metadata.create_all(bind=engine, tables=[Scheduler.__table__])
                logger.info("Scheduler table created")
                query = db.query(Scheduler)
            except Exception as create_error:
                logger.error(f"Failed to create table: {str(create_error)}")
                return {
                    "success": True,
                    "data": {
                        "items": [],
                        "total_count": 0,
                        "page": page,
                        "page_size": page_size,
                        "total_pages": 0
                    }
                }
        
        if search:
            query = query.filter(
                or_(
                    Scheduler.JobContent.contains(search),
                    Scheduler.Category.contains(search),
                    Scheduler.Type.contains(search),
                    Scheduler.Site.contains(search)
                )
            )
        
        if type:
            query = query.filter(Scheduler.Type == type)
        
        if category:
            query = query.filter(Scheduler.Category == category)
        
        if sort_by == "Id":
            order_by = Scheduler.Id
        elif sort_by == "Type":
            order_by = Scheduler.Type
        elif sort_by == "Site":
            order_by = Scheduler.Site
        elif sort_by == "Category":
            order_by = Scheduler.Category
        elif sort_by == "JobContent":
            order_by = Scheduler.JobContent
        elif sort_by == "JobQuantity":
            order_by = Scheduler.JobQuantity
        elif sort_by == "JobCycle":
            order_by = Scheduler.JobCycle
        elif sort_by == "Status":
            order_by = Scheduler.Status
        else:
            order_by = Scheduler.LastExecutedAt
        
        if sort_order == "desc":
            query = query.order_by(order_by.desc())
        else:
            query = query.order_by(order_by.asc())
        
        total_count = query.count()
        schedulers = query.offset((page - 1) * page_size).limit(page_size).all()
        next_run_times = {}
        if scheduler_service:
            for s in schedulers:
                nt = scheduler_service.get_job_next_run_time(s.Id)
                next_run_times[s.Id] = nt.isoformat() if nt else None
        return {
            "success": True,
            "data": {
                "items": [
                    {
                        "id": s.Id,
                        "type": s.Type,
                        "site": s.Site,
                        "category": s.Category or "-",
                        "job_content": s.JobContent,
                        "job_quantity": s.JobQuantity,
                        "job_cycle": s.JobCycle or "-",
                        "last_executed_at": s.LastExecutedAt.isoformat() if s.LastExecutedAt else None,
                        "next_run_at": next_run_times.get(s.Id),
                        "status": s.Status,
                    }
                    for s in schedulers
                ],
                "total_count": total_count,
                "page": page,
                "page_size": page_size,
                "total_pages": (total_count + page_size - 1) // page_size
            }
        }
    except Exception as e:
        logger.error(f"Error getting schedulers: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{scheduler_id}")
async def get_scheduler(scheduler_id: int, db: Session = Depends(get_db)):
    """스케줄러 상세 조회"""
    try:
        scheduler = db.query(Scheduler).filter(Scheduler.Id == scheduler_id).first()
        if not scheduler:
            raise HTTPException(status_code=404, detail="스케줄러를 찾을 수 없습니다.")
        
        return {
            "success": True,
            "data": {
                "id": scheduler.Id,
                "type": scheduler.Type,
                "site": scheduler.Site,
                "category": scheduler.Category,
                "job_content": scheduler.JobContent,
                "job_quantity": scheduler.JobQuantity,
                "job_cycle": scheduler.JobCycle,
                "last_executed_at": scheduler.LastExecutedAt.isoformat() if scheduler.LastExecutedAt else None,
                "status": scheduler.Status,
                "parameters": scheduler.Parameters,
                "created_at": scheduler.CreatedAt.isoformat() if scheduler.CreatedAt else None,
                "updated_at": scheduler.UpdatedAt.isoformat() if scheduler.UpdatedAt else None,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting scheduler: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("")
async def create_scheduler(request: SchedulerCreateRequest, db: Session = Depends(get_db)):
    """스케줄러 생성"""
    try:
        job_content = request.job_content
        if request.type.lower() in ["sync", "동기화", "synchronization"]:
            if not job_content:
                job_content = "동기화"
        if request.type.lower() in ["auto_register", "상품자동등록", "auto-register"]:
            if not job_content:
                job_content = "상품자동등록"
        
        scheduler = Scheduler(
            Type=request.type,
            Site=request.site,
            Category=request.category,
            JobContent=job_content,
            JobQuantity=request.job_quantity,
            JobCycle=request.job_cycle,
            Status=request.status,
            Parameters=json.dumps(request.parameters) if request.parameters else None
        )
        db.add(scheduler)
        db.commit()
        db.refresh(scheduler)
        
        if scheduler_service and scheduler.Status == "Active":
            scheduler_service.add_scheduler_job(scheduler)
        
        try:
            log_message = f"스케줄러 추가: ID={scheduler.Id}, Type={scheduler.Type}, Site={scheduler.Site}, JobContent={scheduler.JobContent}, Status={scheduler.Status}"
            system_log = SystemLog(
                LogLevel="Info",
                Source="SchedulerManagement",
                Message=log_message,
                AdditionalData=json.dumps({
                    "scheduler_id": scheduler.Id,
                    "type": scheduler.Type,
                    "site": scheduler.Site,
                    "category": scheduler.Category,
                    "job_content": scheduler.JobContent,
                    "job_quantity": scheduler.JobQuantity,
                    "job_cycle": scheduler.JobCycle,
                    "status": scheduler.Status,
                    "action": "create"
                }, ensure_ascii=False)
            )
            db.add(system_log)
            db.commit()
        except Exception as log_error:
            logger.error(f"시스템 로그 저장 실패: {str(log_error)}")
        
        return {
            "success": True,
            "data": {
                "id": scheduler.Id,
                "type": scheduler.Type,
                "site": scheduler.Site,
                "category": scheduler.Category,
                "job_content": scheduler.JobContent,
                "job_quantity": scheduler.JobQuantity,
                "job_cycle": scheduler.JobCycle,
                "status": scheduler.Status,
            }
        }
    except Exception as e:
        db.rollback()
        logger.error(f"Error creating scheduler: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/{scheduler_id}")
async def update_scheduler(scheduler_id: int, request: SchedulerUpdateRequest, db: Session = Depends(get_db)):
    """스케줄러 수정"""
    try:
        scheduler = db.query(Scheduler).filter(Scheduler.Id == scheduler_id).first()
        if not scheduler:
            raise HTTPException(status_code=404, detail="스케줄러를 찾을 수 없습니다.")
        
        old_status = scheduler.Status
        changed_fields = []
        
        if request.type is not None and scheduler.Type != request.type:
            changed_fields.append(f"Type: {scheduler.Type} -> {request.type}")
            scheduler.Type = request.type
        if request.site is not None and scheduler.Site != request.site:
            changed_fields.append(f"Site: {scheduler.Site} -> {request.site}")
            scheduler.Site = request.site
        if request.category is not None and scheduler.Category != request.category:
            changed_fields.append(f"Category: {scheduler.Category} -> {request.category}")
            scheduler.Category = request.category
        if request.job_content is not None and scheduler.JobContent != request.job_content:
            changed_fields.append(f"JobContent: {scheduler.JobContent} -> {request.job_content}")
            scheduler.JobContent = request.job_content
        if request.job_quantity is not None and scheduler.JobQuantity != request.job_quantity:
            changed_fields.append(f"JobQuantity: {scheduler.JobQuantity} -> {request.job_quantity}")
            scheduler.JobQuantity = request.job_quantity
        if request.job_cycle is not None and scheduler.JobCycle != request.job_cycle:
            changed_fields.append(f"JobCycle: {scheduler.JobCycle} -> {request.job_cycle}")
            scheduler.JobCycle = request.job_cycle
        if request.status is not None and scheduler.Status != request.status:
            changed_fields.append(f"Status: {scheduler.Status} -> {request.status}")
            scheduler.Status = request.status
        if request.parameters is not None:
            scheduler.Parameters = json.dumps(request.parameters)
            changed_fields.append("Parameters: updated")
        
        scheduler.UpdatedAt = datetime.now()
        db.commit()
        db.refresh(scheduler)
        
        if scheduler_service:
            if scheduler.Status == "Active":
                scheduler_service.add_scheduler_job(scheduler)
            else:
                scheduler_service.remove_scheduler_job(scheduler_id)
        
        try:
            if changed_fields:
                is_status_change = old_status != scheduler.Status if request.status is not None else False
                
                if is_status_change:
                    log_message = f"스케줄러 상태 변경: ID={scheduler_id}, {old_status} -> {scheduler.Status}"
                else:
                    log_message = f"스케줄러 편집: ID={scheduler_id}, 변경사항: {', '.join(changed_fields)}"
                
                system_log = SystemLog(
                    LogLevel="Info",
                    Source="SchedulerManagement",
                    Message=log_message,
                    AdditionalData=json.dumps({
                        "scheduler_id": scheduler_id,
                        "changed_fields": changed_fields,
                        "old_status": old_status if is_status_change else None,
                        "new_status": scheduler.Status if is_status_change else None,
                        "action": "status_change" if is_status_change else "update"
                    }, ensure_ascii=False)
                )
                db.add(system_log)
                db.commit()
        except Exception as log_error:
            logger.error(f"시스템 로그 저장 실패: {str(log_error)}")
        
        return {
            "success": True,
            "data": {
                "id": scheduler.Id,
                "type": scheduler.Type,
                "site": scheduler.Site,
                "category": scheduler.Category,
                "job_content": scheduler.JobContent,
                "job_quantity": scheduler.JobQuantity,
                "job_cycle": scheduler.JobCycle,
                "status": scheduler.Status,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error updating scheduler: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/{scheduler_id}")
async def delete_scheduler(scheduler_id: int, db: Session = Depends(get_db)):
    """스케줄러 삭제"""
    try:
        scheduler = db.query(Scheduler).filter(Scheduler.Id == scheduler_id).first()
        if not scheduler:
            raise HTTPException(status_code=404, detail="스케줄러를 찾을 수 없습니다.")
        
        scheduler_info = {
            "id": scheduler.Id,
            "type": scheduler.Type,
            "site": scheduler.Site,
            "category": scheduler.Category,
            "job_content": scheduler.JobContent,
            "status": scheduler.Status
        }
        
        scheduler_id_to_remove = scheduler.Id
        db.delete(scheduler)
        db.commit()
        
        if scheduler_service:
            scheduler_service.remove_scheduler_job(scheduler_id_to_remove)
        
        try:
            log_message = f"스케줄러 삭제: ID={scheduler_id}, Type={scheduler_info['type']}, Site={scheduler_info['site']}, JobContent={scheduler_info['job_content']}"
            system_log = SystemLog(
                LogLevel="Info",
                Source="SchedulerManagement",
                Message=log_message,
                AdditionalData=json.dumps({
                    "scheduler_id": scheduler_id,
                    "deleted_scheduler": scheduler_info,
                    "action": "delete"
                }, ensure_ascii=False)
            )
            db.add(system_log)
            db.commit()
        except Exception as log_error:
            logger.error(f"시스템 로그 저장 실패: {str(log_error)}")
        
        return {"success": True, "message": "스케줄러가 삭제되었습니다."}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error deleting scheduler: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/{scheduler_id}/execute")
async def execute_scheduler(scheduler_id: int, db: Session = Depends(get_db)):
    """스케줄러 실행 (비동기 작업으로 백그라운드 실행)"""
    try:
        scheduler = db.query(Scheduler).filter(Scheduler.Id == scheduler_id).first()
        if not scheduler:
            raise HTTPException(status_code=404, detail="스케줄러를 찾을 수 없습니다.")
        
        if scheduler_service:
            import asyncio
            asyncio.create_task(scheduler_service.execute_scheduler_job(scheduler_id))
        
        logger.info(f"스케줄러 실행 요청: ID={scheduler_id} (백그라운드 작업으로 시작됨)")
        
        try:
            log_message = f"스케줄러 수동 실행: ID={scheduler_id}, Type={scheduler.Type}, Site={scheduler.Site}, JobContent={scheduler.JobContent}"
            system_log = SystemLog(
                LogLevel="Info",
                Source="SchedulerManagement",
                Message=log_message,
                AdditionalData=json.dumps({
                    "scheduler_id": scheduler_id,
                    "type": scheduler.Type,
                    "site": scheduler.Site,
                    "job_content": scheduler.JobContent,
                    "action": "execute_manual"
                }, ensure_ascii=False)
            )
            db.add(system_log)
            db.commit()
        except Exception as log_error:
            logger.error(f"시스템 로그 저장 실패: {str(log_error)}")
        
        return {
            "success": True,
            "message": "스케줄러 실행이 요청되었습니다.",
            "scheduler_id": scheduler_id
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error executing scheduler: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

