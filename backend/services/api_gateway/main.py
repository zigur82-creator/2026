"""
API Gateway - 모든 요청의 진입점
MSA 아키텍처를 위한 API Gateway
"""
from fastapi import FastAPI, Request, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import httpx
import os
from typing import Optional
import logging
import time

# 공통 라이브러리 사용 (경로 조정 필요)
import sys
from pathlib import Path
shared_path = Path(__file__).parent.parent.parent / "shared"
if str(shared_path) not in sys.path:
    sys.path.insert(0, str(shared_path))

try:
    from common import config, setup_logger, LoggingMiddleware
    from common.exceptions import (
        ServiceUnavailableException,
        ServiceTimeoutException,
        ServiceCommunicationException
    )
    from common.service_client import ServiceClientFactory
    from routes import get_route_config, ROUTES
    USE_SHARED_LIB = True
except ImportError as e:
    # 공통 라이브러리를 사용할 수 없는 경우 기본 설정 사용
    USE_SHARED_LIB = False
    logger = logging.getLogger(__name__)
    logger.warning(f"Shared library not available, using default config: {e}")

app = FastAPI(
    title="AutoSelling API Gateway",
    description="마이크로서비스 아키텍처 API Gateway",
    version="1.0.0"
)

# CORS 설정
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 로깅 미들웨어 추가
if USE_SHARED_LIB:
    app.add_middleware(LoggingMiddleware)
    service_configs = config.get_service_configs()
    SERVICES = {name: cfg.url for name, cfg in service_configs.items()}
    logger = setup_logger(__name__, level=config.LOG_LEVEL)
else:
    # 기본 설정
    SERVICES = {
        "product": os.getenv("PRODUCT_SERVICE_URL", "http://localhost:8001"),
        "crawling": os.getenv("CRAWLING_SERVICE_URL", "http://localhost:8002"),
        "marketplace": os.getenv("MARKETPLACE_SERVICE_URL", "http://localhost:8003"),
    }
    service_configs = None
    logger = logging.getLogger(__name__)

@app.get("/")
async def root():
    """루트 엔드포인트"""
    service_status = {}
    
    if USE_SHARED_LIB:
        for name, url in SERVICES.items():
            try:
                client = ServiceClientFactory.get_client(name, url, timeout=5.0)
                is_healthy = await client.health_check()
                service_status[name] = {
                    "url": url,
                    "status": "healthy" if is_healthy else "unhealthy"
                }
            except:
                service_status[name] = {
                    "url": url,
                    "status": "unknown"
                }
        
        return {
            "service": "AutoSelling API Gateway",
            "version": "1.0.0",
            "status": "running",
            "environment": config.ENV if hasattr(config, 'ENV') else "development",
            "services": service_status,
            "routes_count": len(ROUTES) if USE_SHARED_LIB else 0
        }
    else:
        return {
            "service": "AutoSelling API Gateway",
            "version": "1.0.0",
            "status": "running",
            "services": {
                name: {"url": url, "status": "unknown"}
                for name, url in SERVICES.items()
            }
        }

@app.get("/api/test")
async def test():
    """라우트 테스트"""
    return {"message": "API Gateway is working", "route": "/api/test"}

@app.get("/health")
async def health():
    """헬스체크"""
    service_status = {}
    async with httpx.AsyncClient(timeout=5.0) as client:
        for name, url in SERVICES.items():
            try:
                response = await client.get(f"{url}/health")
                service_status[name] = {
                    "url": url,
                    "status": "healthy" if response.status_code == 200 else "unhealthy",
                    "status_code": response.status_code
                }
            except Exception as e:
                service_status[name] = {
                    "url": url,
                    "status": "unreachable",
                    "error": str(e)
                }
    
    all_healthy = all(
        status.get("status") == "healthy" 
        for status in service_status.values()
    )
    
    return {
        "status": "healthy" if all_healthy else "degraded",
        "gateway": "healthy",
        "services": service_status
    }

async def proxy_to_service(service: str, path: str, request: Request):
    """서비스로 요청 프록시 (ServiceClient 사용)"""
    if service not in SERVICES:
        logger.error(f"Service '{service}' not found in SERVICES")
        raise HTTPException(status_code=404, detail=f"Service '{service}' not found")
    
    # 경로 구성 (path가 이미 /api로 시작하는지 확인)
    if path.startswith("/api/"):
        target_path = path
    elif path.startswith("/"):
        target_path = f"/api{path}"
    else:
        target_path = f"/api/{path}"
    
    # 쿼리 파라미터 파싱
    params = dict(request.query_params) if request.query_params else None
    
    # 요청 본문 읽기
    json_data = None
    if request.method in ["POST", "PUT", "PATCH"]:
        try:
            json_data = await request.json()
        except:
            pass
    
    # 헤더 복사 (인증 헤더 등)
    headers = dict(request.headers)
    headers.pop("host", None)
    headers.pop("content-length", None)
    
    # 서비스 클라이언트 사용 (공통 라이브러리 사용 가능한 경우)
    if USE_SHARED_LIB and service_configs:
        try:
            service_config = service_configs[service]
            client = ServiceClientFactory.get_client(
                service_name=service,
                base_url=service_config.url,
                timeout=service_config.timeout
            )
            
            start_time = time.time()
            
            # HTTP 메서드에 따라 요청
            if request.method == "GET":
                response_data = await client.get(target_path, headers=headers, params=params)
            elif request.method == "POST":
                response_data = await client.post(target_path, json_data=json_data, headers=headers, params=params)
            elif request.method == "PUT":
                response_data = await client.put(target_path, json_data=json_data, headers=headers, params=params)
            elif request.method == "DELETE":
                response_data = await client.delete(target_path, headers=headers, params=params)
            elif request.method == "PATCH":
                response_data = await client.patch(target_path, json_data=json_data, headers=headers, params=params)
            else:
                raise HTTPException(status_code=405, detail="Method not allowed")
            
            process_time = time.time() - start_time
            logger.info(f"Proxied {request.method} {target_path} to {service} - Time: {process_time:.3f}s")
            
            return JSONResponse(content=response_data)
            
        except ServiceTimeoutException as e:
            logger.error(f"Timeout when calling {service}: {str(e)}")
            raise HTTPException(status_code=504, detail="Service timeout")
        except ServiceUnavailableException as e:
            logger.error(f"Service unavailable: {service}: {str(e)}")
            raise HTTPException(status_code=503, detail="Service unavailable")
        except ServiceCommunicationException as e:
            logger.error(f"Communication error with {service}: {str(e)}")
            raise HTTPException(status_code=502, detail="Service communication error")
        except Exception as e:
            logger.error(f"Unexpected error proxying to {service}: {str(e)}")
            raise HTTPException(status_code=500, detail="Internal server error")
    else:
        # 기본 HTTP 클라이언트 사용 (fallback)
        service_url = SERVICES[service]
        if path.startswith("/api/"):
            target_url = f"{service_url}{path}"
        else:
            target_url = f"{service_url}/api/{path}"
        
        logger.info(f"[API Gateway] Proxying to: {target_url}")
        
        if request.url.query:
            target_url += f"?{request.url.query}"
        
        body = None
        if request.method in ["POST", "PUT", "PATCH"]:
            body = await request.body()
        
        headers = dict(request.headers)
        headers.pop("host", None)
        headers.pop("content-length", None)
        
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.request(
                    method=request.method,
                    url=target_url,
                    headers=headers,
                    content=body
                )
                logger.info(f"[API Gateway] Response from {service}: {response.status_code}")
                return JSONResponse(
                    content=response.json() if response.headers.get("content-type", "").startswith("application/json") else {"data": response.text},
                    status_code=response.status_code,
                    headers=dict(response.headers)
                )
        except httpx.TimeoutException:
            logger.error(f"[API Gateway] Timeout when calling {target_url}")
            raise HTTPException(status_code=504, detail="Service timeout")
        except httpx.RequestError as e:
            logger.error(f"[API Gateway] Request error when calling {target_url}: {str(e)}")
            raise HTTPException(status_code=502, detail=f"Service unavailable: {str(e)}")

@app.get("/api/products")
async def get_products_proxy(request: Request):
    """상품 목록 조회 프록시"""
    logger.info(f"Received request to /api/products with query: {request.url.query}")
    try:
        result = await proxy_to_service("product", "products", request)
        logger.info(f"Successfully proxied to product service")
        return result
    except Exception as e:
        logger.error(f"Error in get_products_proxy: {str(e)}")
        raise

@app.get("/api/products/categories")
async def get_products_categories_proxy(request: Request):
    """상품 카테고리 조회 프록시 (product_id보다 먼저 매칭되도록 정의)"""
    return await proxy_to_service("product", "categories", request)

@app.get("/api/products/{product_id}")
async def get_product_proxy(product_id: int, request: Request):
    """상품 상세 조회 프록시"""
    return await proxy_to_service("product", f"products/{product_id}", request)

@app.delete("/api/products/{product_id}")
async def delete_product_proxy(product_id: int, request: Request):
    """상품 삭제 프록시"""
    return await proxy_to_service("product", f"products/{product_id}", request)

@app.post("/api/products/{product_id}/spam")
async def add_product_spam_proxy(product_id: int, request: Request):
    """상품 스팸 등록 프록시"""
    return await proxy_to_service("product", f"products/{product_id}/spam", request)

@app.delete("/api/products/{product_id}/spam")
async def remove_product_spam_proxy(product_id: int, request: Request):
    """상품 스팸 해제 프록시"""
    return await proxy_to_service("product", f"products/{product_id}/spam", request)

@app.api_route("/api/{service}/{path:path}", methods=["GET", "POST", "PUT", "DELETE", "PATCH"])
async def proxy_request(service: str, path: str, request: Request):
    """서비스로 요청 프록시"""
    logger.info(f"[API Gateway] Received request: {request.method} /api/{service}/{path}")
    
    # products는 별도 라우트로 처리되므로 제외
    if service == "products":
        raise HTTPException(status_code=404, detail="Use /api/products instead")
    
    # meta 서비스는 product 서비스로 라우팅
    if service == "meta":
        logger.info(f"[API Gateway] Routing meta/{path} to product service")
        return await proxy_to_service("product", f"meta/{path}", request)
    
    # marketplace 서비스는 marketplace 서비스로 라우팅
    if service == "marketplace":
        logger.info(f"[API Gateway] Routing {path} to marketplace service")
        return await proxy_to_service("marketplace", path, request)
    
    # sellers, admin 등은 모두 product 서비스로 라우팅
    # service를 포함한 전체 경로 전달
    full_path = f"{service}/{path}"
    logger.info(f"[API Gateway] Routing {full_path} to product service")
    return await proxy_to_service("product", full_path, request)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        app,
        host="0.0.0.0",
        port=8000,
        log_config={
            "version": 1,
            "disable_existing_loggers": False,
            "formatters": {
                "default": {
                    "format": "%(asctime)s - %(name)s - %(levelname)s - %(message)s",
                    "datefmt": "%Y-%m-%d %H:%M:%S"
                },
                "access": {
                    "format": "%(asctime)s - %(name)s - %(levelname)s - %(message)s",
                    "datefmt": "%Y-%m-%d %H:%M:%S"
                }
            },
            "handlers": {
                "default": {
                    "formatter": "default",
                    "class": "logging.StreamHandler",
                    "stream": "ext://sys.stdout"
                },
                "access": {
                    "formatter": "access",
                    "class": "logging.StreamHandler",
                    "stream": "ext://sys.stdout"
                }
            },
            "loggers": {
                "uvicorn": {
                    "handlers": ["default"],
                    "level": "INFO"
                },
                "uvicorn.error": {
                    "handlers": ["default"],
                    "level": "INFO"
                },
                "uvicorn.access": {
                    "handlers": ["access"],
                    "level": "INFO"
                }
            }
        }
    )



