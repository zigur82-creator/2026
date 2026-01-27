"""
크롤링 라우터
"""
from fastapi import APIRouter, HTTPException, Depends, Query, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import or_, func, text
from typing import Optional, List
from datetime import datetime
import asyncio
import json
import logging

from database import get_db
from models import CrawlingJob, CrawlingSite, CrawledProduct, Scheduler
from schemas import StartCrawlingRequest, SaveCrawledProductsRequest
from services.product_service import ProductService

logger = logging.getLogger(__name__)

router = APIRouter()
product_service = ProductService()


@router.post("/start")
async def start_crawling_job(request: StartCrawlingRequest, db: Session = Depends(get_db)):
    """크롤링 작업 시작"""
    try:
        # 사이트 정보 가져오기 또는 생성
        site = db.query(CrawlingSite).filter(
            CrawlingSite.SiteType == request.site_type
        ).first()
        
        if not site:
            site = CrawlingSite(
                SiteType=request.site_type,
                SiteName=request.site_type,
                BaseUrl=f"https://www.{request.site_type}.com",
                IsEnabled=True,
                RequestDelayMs=1000
            )
            db.add(site)
            db.commit()
            db.refresh(site)
        
        # 크롤링 작업 생성
        started_at = datetime.fromisoformat(request.started_at) if request.started_at else datetime.now()
        
        job = CrawlingJob(
            Tasktype=request.tasktype,
            SiteType=request.site_type,
            JobType=request.job_type,
            Status="Running",
            Parameters=str(request.parameters),
            StartedAt=started_at
        )
        db.add(job)
        db.commit()
        db.refresh(job)
        
        return {
            "success": True,
            "job_id": job.Id,
            "site_id": site.Id,
            "message": "크롤링 작업이 시작되었습니다."
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/save")
async def save_crawled_products(request: SaveCrawledProductsRequest, db: Session = Depends(get_db)):
    """크롤링된 상품 데이터 저장"""
    try:
        job = db.query(CrawlingJob).filter(CrawlingJob.Id == request.job_id).first()
        if not job:
            raise HTTPException(status_code=404, detail=f"작업 ID {request.job_id}를 찾을 수 없습니다.")
        
        site = db.query(CrawlingSite).filter(
            CrawlingSite.SiteType == request.site_type
        ).first()
        if not site:
            raise HTTPException(status_code=404, detail=f"사이트 타입 {request.site_type}를 찾을 수 없습니다.")
        
        # products가 비어있고 error_log가 있으면 실패 처리
        if not request.products and request.error_log:
            job.Status = "Failed"
            job.TotalItems = 0
            job.ProcessedItems = 0
            job.SuccessCount = 0
            job.FailCount = 0
            job.ErrorLog = request.error_log
            if request.completed_at:
                job.CompletedAt = datetime.fromisoformat(request.completed_at)
            else:
                job.CompletedAt = datetime.now()
            db.commit()
            
            return {
                "success": True,
                "job_id": request.job_id,
                "total_items": 0,
                "success_count": 0,
                "fail_count": 0,
                "message": "크롤링 실패: 상품 수집 실패"
            }
        
        result = await product_service.save_crawled_products(
            db=db,
            job=job,
            site=site,
            products=request.products
        )
        
        if request.completed_at:
            job.CompletedAt = datetime.fromisoformat(request.completed_at)
            db.commit()
        
        return {
            "success": True,
            "job_id": request.job_id,
            "total_items": result["total_items"],
            "success_count": result["success_count"],
            "fail_count": result["fail_count"],
            "message": f"총 {result['total_items']}개 중 {result['success_count']}개 저장 완료"
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/fail")
async def fail_crawling_job(job_id: int, error: str, db: Session = Depends(get_db)):
    """크롤링 작업 실패 처리"""
    try:
        job = db.query(CrawlingJob).filter(CrawlingJob.Id == job_id).first()
        if job:
            job.Status = "Failed"
            job.ErrorLog = error
            job.CompletedAt = datetime.now()
            db.commit()
        
        return {"success": True, "message": "작업 실패 상태로 업데이트되었습니다."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/existing-product-ids")
async def get_existing_product_ids(
    site_type: str = Query("domaekkuk"),
    db: Session = Depends(get_db)
):
    """기존 상품 ID 목록 조회 (크롤링 최적화용)"""
    try:
        site = db.query(CrawlingSite).filter(
            CrawlingSite.SiteType == site_type
        ).first()
        if not site:
            return {
                "success": True,
                "product_ids": [],
                "count": 0
            }
        
        existing_products = db.query(CrawledProduct.SourceProductId).filter(
            CrawledProduct.SourceSiteId == site.Id
        ).all()
        
        product_ids = {product_id[0] for product_id in existing_products if product_id[0]}
        
        return {
            "success": True,
            "product_ids": list(product_ids),
            "count": len(product_ids)
        }
    except Exception as e:
        logger.error(f"Error getting existing product IDs: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/history")
async def get_crawling_history(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    search: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    site_type: Optional[str] = Query(None),
    tasktype: Optional[str] = Query(None),
    scheduler_id: Optional[int] = Query(None),
    sort_by: str = Query("CreatedAt", pattern="^(Id|Tasktype|SiteType|JobType|Status|TotalItems|ProcessedItems|SuccessCount|FailCount|StartedAt|CompletedAt|CreatedAt)$"),
    sort_order: str = Query("desc", pattern="^(asc|desc)$"),
    db: Session = Depends(get_db)
):
    """크롤링 로그 목록 조회"""
    try:
        # CrawlingJob과 Scheduler를 outer join하여 Category, JobContent 가져오기
        query = db.query(CrawlingJob, Scheduler).outerjoin(
            Scheduler, 
            CrawlingJob.Tasktype == Scheduler.Type
        )
        
        # 검색 필터
        if search:
            query = query.filter(
                or_(
                    CrawlingJob.SiteType.contains(search),
                    CrawlingJob.JobType.contains(search),
                    CrawlingJob.Tasktype.contains(search),
                    CrawlingJob.ErrorLog.contains(search),
                    Scheduler.Category.contains(search),
                    Scheduler.JobContent.contains(search)
                )
            )
        
        # 상태 필터
        if status:
            query = query.filter(CrawlingJob.Status == status)
        
        # 사이트 타입 필터
        if site_type:
            query = query.filter(CrawlingJob.SiteType == site_type)
        
        # 작업 타입 필터
        if tasktype:
            query = query.filter(CrawlingJob.Tasktype == tasktype)
        
        # 스케줄러 ID 필터
        if scheduler_id:
            query = query.filter(Scheduler.Id == scheduler_id)
        
        # 정렬
        if sort_by == "Id":
            order_by = CrawlingJob.Id
        elif sort_by == "Tasktype":
            order_by = CrawlingJob.Tasktype
        elif sort_by == "SiteType":
            order_by = CrawlingJob.SiteType
        elif sort_by == "JobType":
            order_by = CrawlingJob.JobType
        elif sort_by == "Status":
            order_by = CrawlingJob.Status
        elif sort_by == "TotalItems":
            order_by = CrawlingJob.TotalItems
        elif sort_by == "ProcessedItems":
            order_by = CrawlingJob.ProcessedItems
        elif sort_by == "SuccessCount":
            order_by = CrawlingJob.SuccessCount
        elif sort_by == "FailCount":
            order_by = CrawlingJob.FailCount
        elif sort_by == "StartedAt":
            order_by = CrawlingJob.StartedAt
        elif sort_by == "CompletedAt":
            order_by = CrawlingJob.CompletedAt
        else:  # CreatedAt
            order_by = CrawlingJob.CreatedAt
        
        if sort_order == "desc":
            query = query.order_by(order_by.desc())
        else:
            query = query.order_by(order_by.asc())
        
        # 전체 개수
        total_count = query.count()
        
        # 페이징
        results = query.offset((page - 1) * page_size).limit(page_size).all()
        
        return {
            "success": True,
            "data": {
                "items": [
                    {
                        "id": j.Id,
                        "tasktype": j.Tasktype,
                        "site_type": j.SiteType,
                        "job_type": j.JobType,
                        "status": j.Status,
                        "total_items": j.TotalItems,
                        "processed_items": j.ProcessedItems,
                        "success_count": j.SuccessCount,
                        "fail_count": j.FailCount,
                        "parameters": j.Parameters,
                        "error_log": j.ErrorLog,
                        "started_at": j.StartedAt.isoformat() if j.StartedAt else None,
                        "completed_at": j.CompletedAt.isoformat() if j.CompletedAt else None,
                        "created_at": j.CreatedAt.isoformat() if j.CreatedAt else None,
                        "category": s.Category if s else None,
                        "job_content": s.JobContent if s else None,
                    }
                    for j, s in results
                ],
                "total_count": total_count,
                "page": page,
                "page_size": page_size,
                "total_pages": (total_count + page_size - 1) // page_size
            }
        }
    except Exception as e:
        logger.error(f"Error getting crawling history: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/history/stats")
async def get_crawling_history_stats(
    scheduler_id: Optional[int] = Query(None),
    db: Session = Depends(get_db)
):
    """크롤링 히스토리 통계 조회"""
    try:
        query = db.query(CrawlingJob, Scheduler).outerjoin(
            Scheduler, 
            CrawlingJob.Tasktype == Scheduler.Type
        )
        
        if scheduler_id:
            query = query.filter(Scheduler.Id == scheduler_id)
        
        total_count = query.count()
        total_items_sum = query.with_entities(func.sum(CrawlingJob.TotalItems)).scalar() or 0
        
        success_job_count = query.filter(
            CrawlingJob.Status == 'Completed',
            CrawlingJob.FailCount == 0
        ).count()
        
        success_items_sum = query.filter(
            CrawlingJob.Status == 'Completed',
            CrawlingJob.FailCount == 0
        ).with_entities(func.sum(CrawlingJob.SuccessCount)).scalar() or 0
        
        fail_job_count = query.filter(
            or_(
                CrawlingJob.Status == 'Failed',
                CrawlingJob.FailCount > 0
            )
        ).count()
        
        fail_items_sum = query.filter(
            or_(
                CrawlingJob.Status == 'Failed',
                CrawlingJob.FailCount > 0
            )
        ).with_entities(func.sum(CrawlingJob.FailCount)).scalar() or 0
        
        failure_rate = (fail_job_count / total_count * 100) if total_count > 0 else 0
        failure_rate_items = (fail_items_sum / total_items_sum * 100) if total_items_sum > 0 else 0
        
        avg_duration_seconds = None
        try:
            avg_duration_sql = text("""
                SELECT AVG(DATEDIFF(SECOND, j.StartedAt, j.CompletedAt))
                FROM AS_CrawlingJobs j
                LEFT OUTER JOIN AS_Schedulers s ON j.Tasktype = s.Type
                WHERE j.StartedAt IS NOT NULL 
                  AND j.CompletedAt IS NOT NULL
            """)
            
            if scheduler_id:
                avg_duration_sql = text("""
                    SELECT AVG(DATEDIFF(SECOND, j.StartedAt, j.CompletedAt))
                    FROM AS_CrawlingJobs j
                    LEFT OUTER JOIN AS_Schedulers s ON j.Tasktype = s.Type
                    WHERE j.StartedAt IS NOT NULL 
                      AND j.CompletedAt IS NOT NULL
                      AND s.Id = :scheduler_id
                """)
                result = db.execute(avg_duration_sql, {"scheduler_id": scheduler_id}).scalar()
            else:
                result = db.execute(avg_duration_sql).scalar()
            
            if result:
                avg_duration_seconds = float(result)
        except Exception as e:
            logger.warning(f"평균 실행시간 계산 실패: {str(e)}")
            avg_duration_seconds = None
        
        last_execution = query.filter(
            or_(
                CrawlingJob.CompletedAt.isnot(None),
                CrawlingJob.StartedAt.isnot(None)
            )
        ).order_by(
            func.coalesce(CrawlingJob.CompletedAt, CrawlingJob.StartedAt).desc()
        ).first()
        
        last_execution_time = None
        if last_execution:
            job, scheduler = last_execution
            last_execution_time = job.CompletedAt if job.CompletedAt else job.StartedAt
            if last_execution_time:
                last_execution_time = last_execution_time.isoformat()
        
        return {
            "success": True,
            "data": {
                "total_count": total_count,
                "total_items_sum": int(total_items_sum),
                "success_count": success_job_count,
                "success_items_sum": int(success_items_sum),
                "fail_count": fail_job_count,
                "fail_items_sum": int(fail_items_sum),
                "failure_rate": round(failure_rate, 2),
                "failure_rate_items": round(failure_rate_items, 2),
                "avg_duration_seconds": avg_duration_seconds,
                "last_execution_time": last_execution_time
            }
        }
    except Exception as e:
        logger.error(f"Error getting crawling history stats: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/history/sse")
async def get_crawling_history_sse(
    request: Request,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    search: Optional[str] = None,
    status: Optional[str] = None,
    site_type: Optional[str] = None,
    tasktype: Optional[str] = None,
    scheduler_id: Optional[int] = None,
    sort_by: str = Query("CreatedAt", pattern="^(Id|Tasktype|SiteType|JobType|Status|TotalItems|ProcessedItems|SuccessCount|FailCount|StartedAt|CompletedAt|CreatedAt)$"),
    sort_order: str = Query("desc", pattern="^(asc|desc)$"),
):
    """크롤링 로그 목록 SSE 스트리밍 (실시간 업데이트)"""
    async def event_generator():
        last_update_time = datetime.now()
        last_job_ids = set()
        
        try:
            while True:
                # 클라이언트 연결 확인
                try:
                    if await request.is_disconnected():
                        logger.info("SSE 클라이언트 연결 끊김 (크롤링 히스토리)")
                        break
                except (asyncio.CancelledError, RuntimeError):
                    # 연결 확인 중 취소되면 종료
                    logger.info("SSE 연결 확인 중 취소됨 (크롤링 히스토리)")
                    break
                
                # 데이터베이스 세션 생성
                db: Session = next(get_db())
                try:
                    # CrawlingJob과 Scheduler를 outer join하여 Category, JobContent 가져오기
                    query = db.query(CrawlingJob, Scheduler).outerjoin(
                        Scheduler, 
                        CrawlingJob.Tasktype == Scheduler.Type
                    )
                    
                    # 검색 필터
                    if search:
                        query = query.filter(
                            or_(
                                CrawlingJob.SiteType.contains(search),
                                CrawlingJob.JobType.contains(search),
                                CrawlingJob.Tasktype.contains(search),
                                CrawlingJob.ErrorLog.contains(search),
                                Scheduler.Category.contains(search),
                                Scheduler.JobContent.contains(search)
                            )
                        )
                    
                    # 상태 필터
                    if status:
                        query = query.filter(CrawlingJob.Status == status)
                    
                    # 사이트 타입 필터
                    if site_type:
                        query = query.filter(CrawlingJob.SiteType == site_type)
                    
                    # 작업 타입 필터
                    if tasktype:
                        query = query.filter(CrawlingJob.Tasktype == tasktype)
                    
                    # 스케줄러 ID 필터
                    if scheduler_id:
                        query = query.filter(Scheduler.Id == scheduler_id)
                    
                    # 정렬
                    if sort_by == "Id":
                        order_by = CrawlingJob.Id
                    elif sort_by == "Tasktype":
                        order_by = CrawlingJob.Tasktype
                    elif sort_by == "SiteType":
                        order_by = CrawlingJob.SiteType
                    elif sort_by == "JobType":
                        order_by = CrawlingJob.JobType
                    elif sort_by == "Status":
                        order_by = CrawlingJob.Status
                    elif sort_by == "TotalItems":
                        order_by = CrawlingJob.TotalItems
                    elif sort_by == "ProcessedItems":
                        order_by = CrawlingJob.ProcessedItems
                    elif sort_by == "SuccessCount":
                        order_by = CrawlingJob.SuccessCount
                    elif sort_by == "FailCount":
                        order_by = CrawlingJob.FailCount
                    elif sort_by == "StartedAt":
                        order_by = CrawlingJob.StartedAt
                    elif sort_by == "CompletedAt":
                        order_by = CrawlingJob.CompletedAt
                    else:  # CreatedAt
                        order_by = CrawlingJob.CreatedAt
                    
                    if sort_order == "desc":
                        query = query.order_by(order_by.desc())
                    else:
                        query = query.order_by(order_by.asc())
                    
                    # 전체 개수
                    total_count = query.count()
                    
                    # 페이징
                    results = query.offset((page - 1) * page_size).limit(page_size).all()
                    
                    # 현재 작업 ID 집합
                    current_job_ids = {j.Id for j, _ in results}
                    
                    # 변경사항 확인 (새로운 작업 추가 또는 기존 작업 업데이트)
                    has_changes = (
                        current_job_ids != last_job_ids or
                        any(
                            (j.CreatedAt and j.CreatedAt > last_update_time) or
                            (j.CompletedAt and j.CompletedAt and j.CompletedAt > last_update_time) or
                            (j.Status == "Running")  # 실행 중인 작업은 항상 업데이트
                            for j, _ in results
                        )
                    )
                    
                    if has_changes:
                        # 데이터 전송
                        items = [
                            {
                                "id": j.Id,
                                "tasktype": j.Tasktype,
                                "site_type": j.SiteType,
                                "job_type": j.JobType,
                                "status": j.Status,
                                "total_items": j.TotalItems,
                                "processed_items": j.ProcessedItems,
                                "success_count": j.SuccessCount,
                                "fail_count": j.FailCount,
                                "parameters": j.Parameters,
                                "error_log": j.ErrorLog,
                                "started_at": j.StartedAt.isoformat() if j.StartedAt else None,
                                "completed_at": j.CompletedAt.isoformat() if j.CompletedAt else None,
                                "created_at": j.CreatedAt.isoformat() if j.CreatedAt else None,
                                "category": s.Category if s else None,
                                "job_content": s.JobContent if s else None,
                            }
                            for j, s in results
                        ]
                        
                        data = {
                            "success": True,
                            "data": {
                                "items": items,
                                "total_count": total_count,
                                "page": page,
                                "page_size": page_size,
                                "total_pages": (total_count + page_size - 1) // page_size
                            }
                        }
                        
                        yield f"data: {json.dumps(data, ensure_ascii=False)}\n\n"
                        
                        last_update_time = datetime.now()
                        last_job_ids = current_job_ids
                    else:
                        # 하트비트 전송 (연결 유지)
                        yield f"data: {json.dumps({'type': 'heartbeat', 'timestamp': datetime.now().isoformat()}, ensure_ascii=False)}\n\n"
                    
                except Exception as e:
                    logger.error(f"SSE 데이터 조회 오류: {str(e)}")
                    error_data = {
                        "success": False,
                        "error": str(e)
                    }
                    yield f"data: {json.dumps(error_data, ensure_ascii=False)}\n\n"
                finally:
                    db.close()
                
                # 2초마다 체크 (CancelledError 발생 시 즉시 종료)
                try:
                    await asyncio.sleep(2)
                except asyncio.CancelledError:
                    logger.info("SSE 연결 취소됨 (크롤링 히스토리)")
                    break
                
        except asyncio.CancelledError:
            # CancelledError는 정상적인 종료이므로 raise하지 않고 종료
            logger.info("SSE 연결 종료 (크롤링 히스토리)")
            # raise하지 않음 - 정상 종료로 처리
        except Exception as e:
            logger.error(f"SSE 스트림 오류 (크롤링 히스토리): {str(e)}")
    
    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        }
    )

