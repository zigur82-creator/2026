"""
공통 미들웨어
"""
import time
import logging
from typing import Callable
from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware

logger = logging.getLogger(__name__)


class LoggingMiddleware(BaseHTTPMiddleware):
    """요청/응답 로깅 미들웨어"""
    
    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        """요청 처리 및 로깅"""
        start_time = time.time()
        
        # 요청 정보 로깅
        logger.info(
            f"Request: {request.method} {request.url.path} - "
            f"Client: {request.client.host if request.client else 'unknown'}"
        )
        
        # 요청 처리
        response = await call_next(request)
        
        # 응답 정보 로깅
        process_time = time.time() - start_time
        logger.info(
            f"Response: {request.method} {request.url.path} - "
            f"Status: {response.status_code} - "
            f"Time: {process_time:.3f}s"
        )
        
        # 응답 헤더에 처리 시간 추가
        response.headers["X-Process-Time"] = str(process_time)
        
        return response


class CORSMiddleware:
    """CORS 미들웨어 (FastAPI 기본 미들웨어 대신 커스텀)"""
    
    def __init__(self, app, allow_origins: list = None):
        self.app = app
        self.allow_origins = allow_origins or ["*"]
    
    async def __call__(self, scope, receive, send):
        if scope["type"] == "http":
            headers = dict(scope.get("headers", []))
            origin = headers.get(b"origin", b"").decode()
            
            # CORS 헤더 설정
            cors_headers = {
                b"access-control-allow-origin": b"*" if "*" in self.allow_origins else origin.encode(),
                b"access-control-allow-methods": b"GET, POST, PUT, DELETE, PATCH, OPTIONS",
                b"access-control-allow-headers": b"*",
                b"access-control-allow-credentials": b"true",
            }
            
            if scope["method"] == "OPTIONS":
                response = Response(status_code=200, headers=cors_headers)
                await response(scope, receive, send)
                return
        
        await self.app(scope, receive, send)

