"""
시스템 라우터
"""
from fastapi import APIRouter, HTTPException, Depends, Query, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import or_
from typing import Optional
from datetime import datetime
import asyncio
import json
import logging

from database import get_db
from models import SystemLog

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("/logs")
async def get_system_logs(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    search: Optional[str] = Query(None),
    log_level: Optional[str] = Query(None),
    log_levels: Optional[str] = Query(None),
    source: Optional[str] = Query(None),
    sort_by: str = Query("CreatedAt", pattern="^(Id|LogLevel|Source|Message|CreatedAt)$"),
    sort_order: str = Query("desc", pattern="^(asc|desc)$"),
    db: Session = Depends(get_db)
):
    """시스템 로그 목록 조회"""
    try:
        query = db.query(SystemLog)
        
        if search:
            query = query.filter(
                or_(
                    SystemLog.Message.contains(search),
                    SystemLog.Source.contains(search),
                    SystemLog.Exception.contains(search),
                    SystemLog.StackTrace.contains(search)
                )
            )
        
        if log_levels:
            level_list = [level.strip() for level in log_levels.split(',') if level.strip()]
            if level_list:
                query = query.filter(or_(*[SystemLog.LogLevel == level for level in level_list]))
        elif log_level:
            query = query.filter(SystemLog.LogLevel == log_level)
        
        if source:
            query = query.filter(SystemLog.Source == source)
        
        if sort_by == "Id":
            order_by = SystemLog.Id
        elif sort_by == "LogLevel":
            order_by = SystemLog.LogLevel
        elif sort_by == "Source":
            order_by = SystemLog.Source
        elif sort_by == "Message":
            order_by = SystemLog.Message
        else:
            order_by = SystemLog.CreatedAt
        
        if sort_order == "desc":
            query = query.order_by(order_by.desc())
        else:
            query = query.order_by(order_by.asc())
        
        total_count = query.count()
        logs = query.offset((page - 1) * page_size).limit(page_size).all()
        
        level_counts = {}
        for level in ['Info', 'Warning', 'Error', 'Debug']:
            count = db.query(SystemLog).filter(SystemLog.LogLevel == level).count()
            level_counts[level] = count
        
        return {
            "success": True,
            "data": {
                "items": [
                    {
                        "id": log.Id,
                        "log_level": log.LogLevel,
                        "source": log.Source,
                        "message": log.Message,
                        "exception": log.Exception,
                        "stack_trace": log.StackTrace,
                        "additional_data": log.AdditionalData,
                        "created_at": log.CreatedAt.isoformat() if log.CreatedAt else None,
                    }
                    for log in logs
                ],
                "total_count": total_count,
                "page": page,
                "page_size": page_size,
                "total_pages": (total_count + page_size - 1) // page_size,
                "level_counts": level_counts
            }
        }
    except Exception as e:
        logger.error(f"Error getting system logs: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/logs/sse")
async def get_system_logs_sse(
    request: Request,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    search: Optional[str] = Query(None),
    log_level: Optional[str] = Query(None),
    log_levels: Optional[str] = Query(None),
    source: Optional[str] = Query(None),
    sort_by: str = Query("CreatedAt", pattern="^(Id|LogLevel|Source|Message|CreatedAt)$"),
    sort_order: str = Query("desc", pattern="^(asc|desc)$"),
):
    """시스템 로그 목록 SSE 스트리밍"""
    async def event_generator():
        last_update_time = datetime.now()
        last_log_ids = set()
        
        try:
            while True:
                try:
                    if await request.is_disconnected():
                        logger.info("SSE 클라이언트 연결 끊김 (시스템 로그)")
                        break
                except (asyncio.CancelledError, RuntimeError):
                    logger.info("SSE 연결 확인 중 취소됨 (시스템 로그)")
                    break
                
                db: Session = next(get_db())
                try:
                    query = db.query(SystemLog)
                    
                    if search:
                        query = query.filter(
                            or_(
                                SystemLog.Message.contains(search),
                                SystemLog.Source.contains(search),
                                SystemLog.Exception.contains(search),
                                SystemLog.StackTrace.contains(search)
                            )
                        )
                    
                    if log_levels:
                        level_list = [level.strip() for level in log_levels.split(',') if level.strip()]
                        if level_list:
                            query = query.filter(or_(*[SystemLog.LogLevel == level for level in level_list]))
                    elif log_level:
                        query = query.filter(SystemLog.LogLevel == log_level)
                    
                    if source:
                        query = query.filter(SystemLog.Source == source)
                    
                    if sort_by == "Id":
                        order_by = SystemLog.Id
                    elif sort_by == "LogLevel":
                        order_by = SystemLog.LogLevel
                    elif sort_by == "Source":
                        order_by = SystemLog.Source
                    elif sort_by == "Message":
                        order_by = SystemLog.Message
                    else:
                        order_by = SystemLog.CreatedAt
                    
                    if sort_order == "desc":
                        query = query.order_by(order_by.desc())
                    else:
                        query = query.order_by(order_by.asc())
                    
                    total_count = query.count()
                    logs = query.offset((page - 1) * page_size).limit(page_size).all()
                    
                    current_log_ids = {log.Id for log in logs}
                    
                    has_changes = (
                        current_log_ids != last_log_ids or
                        any(
                            (log.CreatedAt and log.CreatedAt > last_update_time)
                            for log in logs
                        )
                    )
                    
                    if has_changes:
                        data = {
                            "success": True,
                            "data": {
                                "items": [
                                    {
                                        "id": log.Id,
                                        "log_level": log.LogLevel,
                                        "source": log.Source,
                                        "message": log.Message,
                                        "exception": log.Exception,
                                        "stack_trace": log.StackTrace,
                                        "additional_data": log.AdditionalData,
                                        "created_at": log.CreatedAt.isoformat() if log.CreatedAt else None,
                                    }
                                    for log in logs
                                ],
                                "total_count": total_count,
                                "page": page,
                                "page_size": page_size,
                                "total_pages": (total_count + page_size - 1) // page_size,
                            }
                        }
                        
                        yield f"data: {json.dumps(data, ensure_ascii=False)}\n\n"
                        
                        last_update_time = datetime.now()
                        last_log_ids = current_log_ids
                    else:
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
                
                try:
                    await asyncio.sleep(2)
                except asyncio.CancelledError:
                    logger.info("SSE 연결 취소됨 (시스템 로그)")
                    break
                
        except asyncio.CancelledError:
            logger.info("SSE 연결 종료 (시스템 로그)")
        except Exception as e:
            logger.error(f"SSE 스트림 오류 (시스템 로그): {str(e)}")
    
    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        }
    )

