"""
크롤링 서비스 클라이언트
"""
import httpx
import os
import sys
from pathlib import Path
from typing import Dict, List, Optional

# 공통 라이브러리 경로 추가
shared_path = Path(__file__).parent.parent.parent.parent / "shared"
if str(shared_path) not in sys.path:
    sys.path.insert(0, str(shared_path))

# 공통 라이브러리 사용
try:
    from common import config, setup_logger
    USE_SHARED_LIB = True
except ImportError:
    import logging
    USE_SHARED_LIB = False

# 로거 설정
if USE_SHARED_LIB:
    logger = setup_logger(__name__)
else:
    logger = logging.getLogger(__name__)

class CrawlingClient:
    """크롤링 서비스와 통신하는 클라이언트"""
    
    def __init__(self, base_url: str = "http://localhost:8002", crawling_module=None):
        self.base_url = base_url
        self.is_internal = base_url == "internal"
        self.crawling_module = crawling_module  # 통합 실행 시 크롤링 모듈 직접 전달
        if not self.is_internal:
            self.client = httpx.AsyncClient(timeout=300.0)  # 크롤링은 오래 걸릴 수 있음
        else:
            self.client = None
            # 내부 통신을 위한 크롤링 함수 import 시도
            self._crawl_function = None
            self._crawl_request_class = None
            if self.crawling_module:
                # 모듈이 직접 전달된 경우
                try:
                    if hasattr(self.crawling_module, 'crawl_domeggook'):
                        self._crawl_function = self.crawling_module.crawl_domeggook
                        logger.info(f"크롤링 함수 찾음: {type(self._crawl_function)}")
                    else:
                        logger.warning(f"crawling_module에 crawl_domeggook이 없습니다. 사용 가능한 속성: {[attr for attr in dir(self.crawling_module) if not attr.startswith('_')][:20]}")
                    
                    if hasattr(self.crawling_module, 'CrawlDomeggookRequest'):
                        self._crawl_request_class = self.crawling_module.CrawlDomeggookRequest
                        logger.info("CrawlDomeggookRequest 클래스 찾음")
                    else:
                        logger.warning("crawling_module에 CrawlDomeggookRequest가 없습니다.")
                    
                    if self._crawl_function and self._crawl_request_class:
                        logger.info("크롤링 함수 직접 호출 모드 활성화 (모듈 전달)")
                    else:
                        logger.warning("크롤링 함수 또는 요청 클래스를 찾지 못했습니다. 경로로 import 시도합니다.")
                        self._try_import_crawl_function()
                except Exception as e:
                    logger.warning(f"크롤링 모듈에서 함수 import 실패: {str(e)}")
                    self._try_import_crawl_function()
            else:
                # 모듈이 전달되지 않은 경우 경로로 import 시도
                self._try_import_crawl_function()
    
    def _try_import_crawl_function(self):
        """크롤링 함수를 직접 import 시도"""
        try:
            import sys
            from pathlib import Path
            import os
            
            # 환경변수에서 크롤링 서비스 경로 확인
            crawling_service_path_env = os.getenv("CRAWLING_SERVICE_PATH")
            if crawling_service_path_env:
                crawling_service_path = Path(crawling_service_path_env)
            else:
                # 환경변수가 없으면 기본 경로 사용 (backend/services/crawling_service)
                crawling_service_path = Path(__file__).parent.parent.parent / "crawling_service"
            
            if not crawling_service_path.exists():
                logger.warning(f"크롤링 서비스 경로를 찾을 수 없습니다: {crawling_service_path}")
                return
            
            if str(crawling_service_path) not in sys.path:
                sys.path.insert(0, str(crawling_service_path))
            
            # 크롤링 서비스의 함수 import
            # 명시적으로 크롤링 서비스 모듈을 import (circular import 방지)
            original_cwd = os.getcwd()
            try:
                os.chdir(crawling_service_path)
                # importlib를 사용하여 명시적으로 모듈 로드
                import importlib.util
                spec = importlib.util.spec_from_file_location(
                    "crawling_service_main",
                    crawling_service_path / "main.py"
                )
                crawling_module = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(crawling_module)
                
                self._crawl_function = crawling_module.crawl_domeggook
                self._crawl_request_class = crawling_module.CrawlDomeggookRequest
                logger.info("크롤링 함수 직접 호출 모드 활성화")
            finally:
                os.chdir(original_cwd)
        except Exception as e:
            # import 실패 시 상세 로그
            logger.error(f"크롤링 함수 import 실패: {str(e)}")
            import traceback
            logger.error(traceback.format_exc())
            self._crawl_function = None
            self._crawl_request_class = None
    
    async def crawl_domeggook(
        self,
        crawl_type: str = "best",
        keyword: Optional[str] = None,
        pages: int = 1,
        tasktype: Optional[str] = None,  # AS_Schedulers.Type 값
        job_quantity: Optional[int] = None,  # 작업 수량 (스케줄러의 JobQuantity 값)
        url: Optional[str] = None,  # 상세 크롤링용 상품 URL
        skip_job_creation: bool = False  # CrawlingJob 생성 건너뛰기 (동기화 작업용)
    ) -> Dict:
        """도매꾹 크롤링 실행"""
        # 내부 통신이면 반드시 직접 함수 호출 사용 (HTTP 요청 사용 안 함)
        if self.is_internal:
            if not self._crawl_function or not self._crawl_request_class:
                # 함수를 아직 import하지 못했으면 다시 시도
                self._try_import_crawl_function()
            
            if self._crawl_function and self._crawl_request_class:
                try:
                    request = self._crawl_request_class(
                        type=crawl_type,
                        keyword=keyword,
                        pages=pages,
                        tasktype=tasktype,  # AS_Schedulers.Type 값 전달
                        job_quantity=job_quantity,  # 작업 수량 전달
                        url=url,  # 상세 크롤링용 상품 URL 전달
                        skip_job_creation=skip_job_creation  # CrawlingJob 생성 건너뛰기
                    )
                    result = await self._crawl_function(request)
                    logger.info(f"크롤링 직접 호출 성공: {result.get('count', 0)}개 수집")
                    return result
                except Exception as e:
                    # 직접 호출 실패 시 상세 오류 로그
                    logger.error(f"크롤링 직접 호출 실패: {str(e)}", exc_info=True)
                    raise Exception(f"크롤링 실행 실패: {str(e)}")
            else:
                raise Exception("크롤링 함수를 import할 수 없습니다. 크롤링 서비스 경로를 확인하세요.")
        
        # 외부 통신인 경우에만 HTTP 요청 사용
        api_url = f"{self.base_url}/api/crawl/domeggook"
        payload = {
            "type": crawl_type,
            "keyword": keyword,
            "pages": pages,
            "tasktype": tasktype,  # AS_Schedulers.Type 값 전달
            "job_quantity": job_quantity,  # 작업 수량 전달
            "url": url,  # 상세 크롤링용 상품 URL 전달
            "skip_job_creation": skip_job_creation  # CrawlingJob 생성 건너뛰기
        }
        
        response = await self.client.post(api_url, json=payload)
        response.raise_for_status()
        return response.json()
    
    async def get_available_sites(self) -> List[Dict]:
        """사용 가능한 크롤링 사이트 목록 조회"""
        url = f"{self.base_url}/api/sites"
        response = await self.client.get(url)
        response.raise_for_status()
        return response.json().get("sites", [])





