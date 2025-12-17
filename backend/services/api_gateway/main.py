"""
API Gateway - 모든 요청의 진입점
"""
from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import httpx
import os
from typing import Optional
import logging

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    datefmt='%Y-%m-%d %H:%M:%S'
)
logger = logging.getLogger(__name__)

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

# 서비스 URL 설정 (환경변수 또는 기본값)
SERVICES = {
    "product": os.getenv("PRODUCT_SERVICE_URL", "http://localhost:8001"),
    "crawling": os.getenv("CRAWLING_SERVICE_URL", "http://localhost:8002"),
    "marketplace": os.getenv("MARKETPLACE_SERVICE_URL", "http://localhost:8003"),
}

@app.get("/")
async def root():
    """루트 엔드포인트"""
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
    """서비스로 요청 프록시"""
    if service not in SERVICES:
        logger.error(f"Service '{service}' not found in SERVICES")
        raise HTTPException(status_code=404, detail=f"Service '{service}' not found")
    
    service_url = SERVICES[service]
    target_url = f"{service_url}/api/{path}"
    
    # 쿼리 파라미터 포함
    if request.url.query:
        target_url += f"?{request.url.query}"
    
    logger.info(f"Proxying request to: {target_url}")
    
    # 요청 본문 읽기
    body = None
    if request.method in ["POST", "PUT", "PATCH"]:
        body = await request.body()
    
    # 헤더 복사 (인증 헤더 등)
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
            
            logger.info(f"Response from {service}: status={response.status_code}")
            
            return JSONResponse(
                content=response.json() if response.headers.get("content-type", "").startswith("application/json") else {"data": response.text},
                status_code=response.status_code,
                headers=dict(response.headers)
            )
    except httpx.TimeoutException:
        logger.error(f"Timeout when calling {service} at {target_url}")
        raise HTTPException(status_code=504, detail="Service timeout")
    except httpx.RequestError as e:
        logger.error(f"Request error to {service} at {target_url}: {str(e)}")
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

@app.get("/api/products/{product_id}")
async def get_product_proxy(product_id: int, request: Request):
    """상품 상세 조회 프록시"""
    return await proxy_to_service("product", f"products/{product_id}", request)

@app.api_route("/api/{service}/{path:path}", methods=["GET", "POST", "PUT", "DELETE", "PATCH"])
async def proxy_request(service: str, path: str, request: Request):
    """서비스로 요청 프록시"""
    # products는 별도 라우트로 처리되므로 제외
    if service == "products":
        raise HTTPException(status_code=404, detail="Use /api/products instead")
    return await proxy_to_service(service, path, request)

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



