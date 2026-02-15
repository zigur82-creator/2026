"""
AutoSelling 백엔드 통합 실행 스크립트
모든 서비스를 하나의 포트(8000)로 통합하여 실행합니다.
내부 서비스는 HTTP 호출 없이 직접 함수 호출로 처리합니다.
"""
import os
import sys
from pathlib import Path
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import logging

# 프로젝트 루트 디렉토리
ROOT_DIR = Path(__file__).parent.absolute()
BACKEND_DIR = ROOT_DIR / "backend" / "services"

# Python 경로 설정
sys.path.insert(0, str(ROOT_DIR))
sys.path.insert(0, str(BACKEND_DIR))

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# 환경 변수 설정
os.environ.setdefault(
    "DATABASE_URL",
    "mssql+pyodbc://mkapi:akvmfzh1!@@211.233.51.65/mkapi_godohosting_com?driver=ODBC+Driver+17+for+SQL+Server&TrustServerCertificate=yes"
)
# 내부 서비스 통신을 위한 환경 변수 (실제로는 사용하지 않지만 호환성을 위해)
os.environ.setdefault("CRAWLING_SERVICE_URL", "internal")
os.environ.setdefault("PRODUCT_SERVICE_URL", "internal")

# Lifespan 이벤트 핸들러
@asynccontextmanager
async def lifespan(app: FastAPI):
    """앱 시작 및 종료 시 실행되는 lifespan 이벤트 핸들러"""
    # Startup
    if scheduler_service:
        logger.info("=" * 50)
        logger.info("백그라운드 스케줄러 시작 중...")
        try:
            # 스케줄러 시작 및 등록
            scheduler_ids = scheduler_service.start()
            logger.info("백그라운드 스케줄러 시작 완료")
            
            # 서버가 완전히 시작된 후 최초 실행을 위해 백그라운드 태스크로 실행
            if scheduler_ids:
                import asyncio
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
            
            logger.info("=" * 50)
        except Exception as e:
            logger.error(f"백그라운드 스케줄러 시작 실패: {e}")
            import traceback
            traceback.print_exc()
    else:
        logger.warning("스케줄러 서비스를 찾을 수 없습니다. Product Service가 로드되지 않았을 수 있습니다.")
    
    yield
    
    # Shutdown
    import asyncio
    
    # 모든 예외를 무시하고 최소한의 작업만 수행
    try:
        if scheduler_service:
            try:
                scheduler_service.shutdown()
                logger.info("백그라운드 스케줄러 종료 완료")
            except:
                pass  # 모든 예외 무시
        
        # 모든 백그라운드 태스크 취소 (대기 없이 즉시 취소만 수행)
        try:
            tasks = [task for task in asyncio.all_tasks() if task is not asyncio.current_task()]
            if tasks:
                for task in tasks:
                    if not task.done():
                        task.cancel()
        except:
            pass  # 모든 예외 무시
    except asyncio.CancelledError:
        # CancelledError는 정상적인 종료 과정이므로 무시
        pass
    except:
        pass  # 모든 예외 무시 (즉시 종료)

# 통합 FastAPI 앱 생성
app = FastAPI(
    title="AutoSelling API",
    description="통합 마이크로서비스 API",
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

# 내부 서비스 앱 임포트 및 마운트
product_app = None
crawling_app = None
crawling_app_module = None  # 크롤링 서비스 모듈 참조 (직접 함수 호출용)
marketplace_app = None
scheduler_service = None  # 스케줄러 서비스 참조

# 크롤링 모듈을 전역으로 설정 (product_service에서 사용)
import os
os.environ["CRAWLING_MODULE_AVAILABLE"] = "false"

try:
    # Product Service 임포트 및 라우트 포함
    product_service_path = BACKEND_DIR / "product_service"
    sys.path.insert(0, str(product_service_path))
    original_cwd = os.getcwd()
    os.chdir(product_service_path)
    from main import app as product_app
    # 스케줄러 서비스 가져오기 시도
    try:
        from main import scheduler_service as product_scheduler_service
        scheduler_service = product_scheduler_service
        logger.info("스케줄러 서비스 로드 완료")
    except ImportError:
        logger.warning("스케줄러 서비스를 가져올 수 없습니다. 백그라운드 스케줄러가 작동하지 않을 수 있습니다.")
        scheduler_service = None
    os.chdir(original_cwd)
    # Product Service의 모든 라우트를 메인 앱에 포함 (Crawling/Marketplace와 동일하게 add_api_route 사용)
    from fastapi.routing import APIRoute
    for route in product_app.routes:
        if isinstance(route, APIRoute):
            app.add_api_route(
                route.path,
                route.endpoint,
                methods=route.methods,
                name=route.name,
                include_in_schema=route.include_in_schema,
            )
        else:
            app.routes.append(route)
    product_app = product_app  # 참조 유지
    logger.info("Product Service 로드 완료")
except Exception as e:
    logger.error(f"Product Service 로드 실패: {e}")
    import traceback
    traceback.print_exc()

try:
    # Crawling Service 임포트 및 라우트 포함
    # 주의: "from main import app" 사용 시 product_service의 main과 sys.modules 충돌로
    # crawling_service가 로드되지 않음. importlib로 고유 모듈명 사용 필수.
    crawling_service_path = BACKEND_DIR / "crawling_service"
    sys.path.insert(0, str(crawling_service_path))
    original_cwd = os.getcwd()
    os.chdir(crawling_service_path)
    import importlib.util
    crawling_main_file = crawling_service_path / "main.py"
    spec = importlib.util.spec_from_file_location("crawling_service_main", crawling_main_file)
    crawling_main_module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(crawling_main_module)
    crawling_app_module = crawling_main_module
    crawling_app = crawling_app_module.app
    
    # 크롤링 모듈 경로를 환경변수로 설정 (product_service에서 사용)
    os.environ["CRAWLING_SERVICE_PATH"] = str(crawling_service_path)
    os.environ["CRAWLING_MODULE_AVAILABLE"] = "true"
    os.chdir(original_cwd)
    
    # 디버그: 크롤링 모듈에 crawl_domeggook이 있는지 확인
    if hasattr(crawling_app_module, 'crawl_domeggook'):
        logger.info(f"크롤링 모듈 로드 성공: crawl_domeggook 함수 확인됨")
    else:
        logger.warning(f"크롤링 모듈에 crawl_domeggook이 없습니다. 사용 가능한 속성: {[attr for attr in dir(crawling_app_module) if not attr.startswith('_')][:30]}")
    
    # product_service의 crawling_client에 크롤링 모듈 전달
    try:
        # product_service 모듈 다시 import하여 crawling_client 가져오기
        import importlib
        product_service_path_for_import = BACKEND_DIR / "product_service"
        sys.path.insert(0, str(product_service_path_for_import))
        original_cwd2 = os.getcwd()
        os.chdir(product_service_path_for_import)
        import main as product_main_module
        if hasattr(product_main_module, 'crawling_client'):
            product_main_module.crawling_client.crawling_module = crawling_app_module
            # 모듈이 전달되었으므로 함수 설정
            # crawl_domeggook과 CrawlDomeggookRequest가 있는지 확인
            if hasattr(crawling_app_module, 'crawl_domeggook'):
                product_main_module.crawling_client._crawl_function = crawling_app_module.crawl_domeggook
                logger.info(f"crawl_domeggook 함수 찾음: {type(crawling_app_module.crawl_domeggook)}")
            else:
                logger.warning(f"crawling_app_module에 crawl_domeggook이 없습니다. 사용 가능한 속성: {dir(crawling_app_module)[:20]}")
            
            if hasattr(crawling_app_module, 'CrawlDomeggookRequest'):
                product_main_module.crawling_client._crawl_request_class = crawling_app_module.CrawlDomeggookRequest
                logger.info("CrawlDomeggookRequest 클래스 찾음")
            else:
                logger.warning("crawling_app_module에 CrawlDomeggookRequest가 없습니다.")
            
            if hasattr(product_main_module.crawling_client, '_crawl_function') and product_main_module.crawling_client._crawl_function:
                logger.info("크롤링 모듈을 Product Service에 전달 완료")
            else:
                logger.warning("크롤링 함수를 설정하지 못했습니다.")
        os.chdir(original_cwd2)
    except Exception as e:
        logger.warning(f"크롤링 모듈 전달 실패 (무시 가능): {e}")
        import traceback
        logger.debug(traceback.format_exc())
    # Crawling Service의 모든 라우트를 메인 앱에 포함
    from fastapi.routing import APIRoute
    domeggook_purchase_registered = False
    for route in crawling_app.routes:
        if isinstance(route, APIRoute):
            if "/api/domeggook/purchase" in str(route.path):
                domeggook_purchase_registered = True
            app.add_api_route(
                route.path,
                route.endpoint,
                methods=route.methods,
                name=route.name,
                include_in_schema=route.include_in_schema
            )
        else:
            app.routes.append(route)
    if domeggook_purchase_registered:
        logger.info("Crawling Service 로드 완료 (domeggook purchase 포함)")
    else:
        logger.warning("Crawling Service 로드됐으나 /api/domeggook/purchase 미등록")
except Exception as e:
    logger.error(f"Crawling Service 로드 실패: {e}")
    import traceback
    traceback.print_exc()

try:
    # Marketplace Service: BACKEND_DIR 기준 패키지로 로드하여 .routers/.utils 상대 import 정상 동작
    if str(BACKEND_DIR) not in sys.path:
        sys.path.insert(0, str(BACKEND_DIR))
    import marketplace_service.main as marketplace_main_module
    marketplace_app = marketplace_main_module.app

    print(f"Marketplace Service 모듈 로드 성공: {BACKEND_DIR / 'marketplace_service' / 'main.py'}")
    # Marketplace Service의 모든 라우트를 메인 앱에 포함
    # FastAPI의 include_router 방식 사용 (Crawling Service와 동일)
    from fastapi.routing import APIRoute, APIRouter
    print(f"Marketplace Service 라우트 수: {len(marketplace_app.routes)}")
    for route in marketplace_app.routes:
        route_type = type(route).__name__
        route_path = getattr(route, 'path', 'N/A')
        route_methods = getattr(route, 'methods', 'N/A')
        
        print(f"  - 라우트 타입: {route_type}, 경로: {route_path}, 메서드: {route_methods}")
        
        if isinstance(route, APIRoute):
            # 라우트를 새로 생성하여 메인 앱에 추가
            app.add_api_route(
                route.path,
                route.endpoint,
                methods=route.methods,
                name=route.name,
                include_in_schema=route.include_in_schema
            )
            # 프록시 엔드포인트 등록 확인
            if '/api/marketplace/proxy' in str(route.path):
                logger.info(f"프록시 엔드포인트 등록 확인: {route.path}, methods: {route.methods}")
                print(f"프록시 엔드포인트 등록 확인: {route.path}, methods: {route.methods}")
        else:
            # api_route로 등록된 라우트도 처리
            if hasattr(route, 'path') and hasattr(route, 'endpoint'):
                try:
                    app.add_api_route(
                        route.path,
                        route.endpoint,
                        methods=getattr(route, 'methods', ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']),
                        name=getattr(route, 'name', None),
                        include_in_schema=getattr(route, 'include_in_schema', True)
                    )
                    if '/api/marketplace/proxy' in str(route.path):
                        logger.info(f"프록시 엔드포인트 등록 확인 (api_route): {route.path}, methods: {getattr(route, 'methods', 'N/A')}")
                        print(f"프록시 엔드포인트 등록 확인 (api_route): {route.path}, methods: {getattr(route, 'methods', 'N/A')}")
                except Exception as e:
                    logger.warning(f"라우트 등록 실패: {route_path}, 오류: {e}")
                    print(f"라우트 등록 실패: {route_path}, 오류: {e}")
            else:
                # 기타 라우트는 그대로 추가
                app.routes.append(route)
    marketplace_app = marketplace_app  # 참조 유지
    
    # 등록된 라우트 확인
    registered_routes = [r.path for r in app.routes if hasattr(r, 'path')]
    proxy_routes = [r for r in registered_routes if '/api/marketplace/proxy' in r]
    logger.info(f"Marketplace Service 로드 완료 - 등록된 프록시 라우트: {proxy_routes}")
    print(f"Marketplace Service 로드 완료 - 등록된 프록시 라우트: {proxy_routes}")
    print(f"전체 등록된 라우트 수: {len(registered_routes)}")
except Exception as e:
    logger.error(f"Marketplace Service 로드 실패: {e}")
    print(f"Marketplace Service 로드 실패: {e}")
    import traceback
    traceback.print_exc()

# 루트 엔드포인트
@app.get("/")
async def root():
    """루트 엔드포인트"""
    return {
        "service": "AutoSelling API",
        "version": "1.0.0",
        "status": "running",
        "services": {
            "product": "loaded" if product_app else "not loaded",
            "crawling": "loaded" if crawling_app else "not loaded",
            "marketplace": "loaded" if marketplace_app else "not loaded",
        }
    }


# 헬스체크
@app.get("/health")
async def health():
    """헬스체크"""
    service_status = {}
    
    # 각 서비스의 헬스체크 직접 호출
    if product_app:
        try:
            from fastapi.testclient import TestClient
            client = TestClient(product_app)
            response = client.get("/health")
            service_status["product"] = {
                "status": "healthy" if response.status_code == 200 else "unhealthy",
                "status_code": response.status_code
            }
        except Exception as e:
            service_status["product"] = {
                "status": "error",
                "error": str(e)
            }
    else:
        service_status["product"] = {"status": "not loaded"}
    
    if crawling_app:
        try:
            from fastapi.testclient import TestClient
            client = TestClient(crawling_app)
            response = client.get("/health")
            service_status["crawling"] = {
                "status": "healthy" if response.status_code == 200 else "unhealthy",
                "status_code": response.status_code
            }
        except Exception as e:
            service_status["crawling"] = {
                "status": "error",
                "error": str(e)
            }
    else:
        service_status["crawling"] = {"status": "not loaded"}
    
    if marketplace_app:
        try:
            from fastapi.testclient import TestClient
            client = TestClient(marketplace_app)
            response = client.get("/health")
            service_status["marketplace"] = {
                "status": "healthy" if response.status_code == 200 else "unhealthy",
                "status_code": response.status_code
            }
        except Exception as e:
            service_status["marketplace"] = {
                "status": "error",
                "error": str(e)
            }
    else:
        service_status["marketplace"] = {"status": "not loaded"}
    
    all_healthy = all(
        status.get("status") == "healthy" 
        for status in service_status.values()
    )
    
    return {
        "status": "healthy" if all_healthy else "degraded",
        "gateway": "healthy",
        "services": service_status
    }


if __name__ == "__main__":
    import uvicorn
    import signal
    import sys
    
    print("=" * 50)
    print("AutoSelling 백엔드 서비스 시작")
    print("=" * 50)
    print()
    print("서비스 접속 주소:")
    print("  - API Gateway: http://localhost:8000")
    print()
    print("API 문서: http://localhost:8000/docs")
    print()
    if scheduler_service:
        print("백그라운드 스케줄러: 활성화됨")
    else:
        print("백그라운드 스케줄러: 비활성화됨 (Product Service 로드 실패)")
    print()
    print("서비스를 종료하려면 Ctrl+C를 누르세요.")
    print()
    
    # 강제 종료 핸들러
    def signal_handler(sig, frame):
        logger.info("\n종료 신호 수신. 서버를 종료합니다...")
        sys.exit(0)
    
    signal.signal(signal.SIGINT, signal_handler)
    signal.signal(signal.SIGTERM, signal_handler)
    
    try:
        uvicorn.run(
            app, 
            host="0.0.0.0", 
            port=8000, 
            log_level="info",
            timeout_keep_alive=5,  # Keep-alive 타임아웃
            timeout_graceful_shutdown=1  # 종료 대기 시간 (1초로 단축)
        )
    except KeyboardInterrupt:
        logger.info("\nKeyboardInterrupt 수신. 서버를 종료합니다...")
        sys.exit(0)
    except Exception as e:
        logger.error(f"서버 실행 중 오류: {e}")
        sys.exit(1)
