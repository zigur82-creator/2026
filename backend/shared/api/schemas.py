"""
공통 API 스키마
"""
from pydantic import BaseModel
from typing import Optional, Dict, Any, List
from datetime import datetime


class HealthResponse(BaseModel):
    """헬스체크 응답"""
    status: str
    service: str
    timestamp: Optional[datetime] = None
    version: Optional[str] = None


class ErrorResponse(BaseModel):
    """에러 응답"""
    success: bool = False
    error: str
    error_code: Optional[str] = None
    details: Optional[Dict[str, Any]] = None
    timestamp: datetime = datetime.now()


class SuccessResponse(BaseModel):
    """성공 응답"""
    success: bool = True
    message: Optional[str] = None
    data: Optional[Any] = None
    timestamp: datetime = datetime.now()


class PaginatedResponse(BaseModel):
    """페이지네이션 응답"""
    items: List[Any]
    total_count: int
    page: int
    page_size: int
    total_pages: int


class ServiceStatus(BaseModel):
    """서비스 상태"""
    name: str
    url: str
    status: str
    response_time: Optional[float] = None
    last_check: Optional[datetime] = None

