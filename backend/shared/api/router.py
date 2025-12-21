"""
공통 API 라우터
"""
from fastapi import APIRouter
from typing import Dict
import time

from ..common import config
from .schemas import HealthResponse, ServiceStatus

router = APIRouter()


@router.get("/health", response_model=HealthResponse)
async def health():
    """헬스체크"""
    return HealthResponse(
        status="healthy",
        service=config.ENV,
        timestamp=time.time()
    )


@router.get("/services/status")
async def services_status():
    """모든 서비스 상태 조회"""
    from ..common.service_client import ServiceClient
    
    service_configs = config.get_service_configs()
    statuses = []
    
    for service_name, service_config in service_configs.items():
        client = ServiceClient(
            base_url=service_config.url,
            service_name=service_name,
            timeout=5.0
        )
        
        start_time = time.time()
        is_healthy = await client.health_check()
        response_time = time.time() - start_time
        
        statuses.append(ServiceStatus(
            name=service_name,
            url=service_config.url,
            status="healthy" if is_healthy else "unhealthy",
            response_time=response_time if is_healthy else None
        ))
    
    return {"services": statuses}

