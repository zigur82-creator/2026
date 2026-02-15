"""
Product Service - 상품 관리 마이크로서비스 (리팩토링 버전)
"""
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import os
import sys
import asyncio
from pathlib import Path

# 공통 라이브러리 경로 추가
shared_path = Path(__file__).parent.parent.parent / "shared"
if str(shared_path) not in sys.path:
    sys.path.insert(0, str(shared_path))

# 공통 라이브러리 사용
try:
    from common import config, setup_logger, LoggingMiddleware
    USE_SHARED_LIB = True
except ImportError:
    import logging
    USE_SHARED_LIB = False
    logging.basicConfig(
        level=logging.INFO,
        format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
        datefmt='%Y-%m-%d %H:%M:%S'
    )

# 로거 설정
if USE_SHARED_LIB:
    logger = setup_logger(__name__, level=config.LOG_LEVEL)
else:
    logger = logging.getLogger(__name__)

from database import engine
from models import Base
from services.scheduler_service import SchedulerService
from services.crawling_client import CrawlingClient

# 라우터 임포트
from routers.auth_router import router as auth_router
from routers.meta_router import router as meta_router
from routers.category_router import router as category_router
from routers.admin_router import router as admin_router
from routers.sellers_router import router as sellers_router
from routers.crawling_router import router as crawling_router
from routers.products_router import router as products_router
from routers.jobs_router import router as jobs_router
from routers.schedulers_router import router as schedulers_router, set_scheduler_service
from routers.system_router import router as system_router
from routers.subscription_router import router as subscription_router
from routers.payments_router import router as payments_router
from routers.supplier_names_router import router as supplier_names_router

# 데이터베이스 테이블 생성 (연결 실패 시에도 서비스는 계속 실행)
try:
    Base.metadata.create_all(bind=engine)
    logger.info("Database tables created successfully")
except Exception as e:
    logger.warning(f"Failed to create database tables (database may not be available): {str(e)}")
    logger.warning("Service will continue to run, but database operations may fail")

# Lifespan 이벤트 핸들러
@asynccontextmanager
async def lifespan(app: FastAPI):
    """앱 시작 및 종료 시 실행되는 lifespan 이벤트 핸들러"""
    # Startup
    logger.info("백그라운드 스케줄러 시작 중...")
    # 스케줄러 시작 및 등록
    scheduler_ids = scheduler_service.start()
    logger.info("백그라운드 스케줄러 시작 완료")
    
    # 서버가 완전히 시작된 후 최초 실행을 위해 백그라운드 태스크로 실행
    if scheduler_ids:
        async def run_initial_executions_delayed():
            # 서버가 완전히 시작될 때까지 약간 대기
            await asyncio.sleep(2)
            logger.info("스케줄러 최초 실행 시작...")
            try:
                await scheduler_service.run_initial_executions(scheduler_ids)
                logger.info("스케줄러 최초 실행 완료")
            except Exception as e:
                logger.error(f"스케줄러 최초 실행 실패: {e}")
                import traceback
                traceback.print_exc()
        
        # 백그라운드 태스크로 실행 (서버 시작을 블로킹하지 않음)
        asyncio.create_task(run_initial_executions_delayed())
    
    yield
    
    # Shutdown
    logger.info("백그라운드 스케줄러 종료 중...")
    scheduler_service.shutdown()
    logger.info("백그라운드 스케줄러 종료 완료")

app = FastAPI(
    title="Product Service",
    description="상품 관리 마이크로서비스",
    version="1.0.0",
    lifespan=lifespan
)

# CORS 설정
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 로깅 미들웨어 추가 (공통 라이브러리 사용 가능한 경우)
if USE_SHARED_LIB:
    app.add_middleware(LoggingMiddleware)

# 의존성 주입
# 크롤링 모듈이 환경변수로 전달될 수 있음 (통합 실행 시)
crawling_module = None
if os.getenv("CRAWLING_MODULE_AVAILABLE") == "true":
    # 통합 실행 시 크롤링 모듈을 직접 전달받을 수 있도록 준비
    # 실제 모듈은 main.py에서 나중에 설정됨
    pass

# 크롤링 서비스 URL 설정 (공통 라이브러리 사용 가능한 경우)
if USE_SHARED_LIB:
    crawling_service_url = config.CRAWLING_SERVICE_URL
else:
    crawling_service_url = os.getenv("CRAWLING_SERVICE_URL", "http://localhost:8002")

crawling_client = CrawlingClient(
    base_url=crawling_service_url,
    crawling_module=crawling_module  # 통합 실행 시 모듈 전달
)

# 스케줄러 서비스 초기화
scheduler_service = SchedulerService(crawling_client)

# 스케줄러 라우터에 서비스 주입
set_scheduler_service(scheduler_service)

# 통합 실행을 위해 외부에서 접근 가능하도록 export
__all__ = ['app', 'scheduler_service']

# 라우터 등록
# auth_router는 /auth와 /api/auth 두 경로로 등록 (기존 경로 호환성 유지)
app.include_router(auth_router, prefix="/auth", tags=["인증"])
app.include_router(auth_router, prefix="/api/auth", tags=["인증"])
app.include_router(meta_router, prefix="/api/meta", tags=["메타정보"])
app.include_router(category_router, prefix="/api/categories", tags=["카테고리"])
app.include_router(admin_router, prefix="/api/admin", tags=["관리자"])
app.include_router(sellers_router, prefix="/api/sellers", tags=["판매자"])
app.include_router(crawling_router, prefix="/api/crawling", tags=["크롤링"])
app.include_router(products_router, prefix="/api/products", tags=["상품"])
app.include_router(jobs_router, prefix="/api/jobs", tags=["작업"])
app.include_router(schedulers_router, prefix="/api/schedulers", tags=["스케줄러"])
app.include_router(system_router, prefix="/api/system", tags=["시스템"])
app.include_router(subscription_router, prefix="/api", tags=["구독"])
app.include_router(payments_router, prefix="/api/payments", tags=["결제"])
app.include_router(supplier_names_router, prefix="/api/admin", tags=["공급사명관리"])

@app.get("/health")
async def health():
    """헬스체크"""
    return {"status": "healthy", "service": "product-service"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        app,
        host="0.0.0.0",
        port=8001,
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
