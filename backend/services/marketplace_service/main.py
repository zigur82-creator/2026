"""
Marketplace Service - 마켓플레이스 연동 마이크로서비스
"""
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from typing import List, Optional, Dict
import os
import sys
from pathlib import Path
import httpx
import hashlib
import time
from collections import defaultdict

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

# 쿠팡 API 라우터 import
coupang_router = None
try:
    from .routers import coupang_router
except ImportError:
    try:
        from routers import coupang_router
    except ImportError:
        try:
            # main.py에서 동적 로드 시 경로 문제 해결
            import importlib.util
            
            # utils 경로를 먼저 sys.path에 추가 (coupang_router가 상대 import 사용)
            utils_path = Path(__file__).parent / "utils"
            routers_path = Path(__file__).parent / "routers"
            if str(utils_path) not in sys.path:
                sys.path.insert(0, str(utils_path))
            if str(routers_path) not in sys.path:
                sys.path.insert(0, str(routers_path))
            
            # coupang_client를 먼저 로드
            client_path = utils_path / "coupang_client.py"
            if client_path.exists():
                spec_client = importlib.util.spec_from_file_location("coupang_client", client_path)
                coupang_client_module = importlib.util.module_from_spec(spec_client)
                sys.modules["coupang_client"] = coupang_client_module
                spec_client.loader.exec_module(coupang_client_module)
            
            # coupang_router 로드 (상대 import 문제 우회)
            router_path = routers_path / "coupang_router.py"
            if router_path.exists():
                # 파일 내용 수정하여 상대 import를 절대 import로 변경
                with open(router_path, 'r', encoding='utf-8') as f:
                    router_code = f.read()
                
                # 상대 import를 절대 import로 변경
                modified_code = router_code.replace(
                    "from ..utils.coupang_client import CoupangAPIClient",
                    "from coupang_client import CoupangAPIClient"
                )
                
                # 수정된 코드 실행
                import types
                coupang_router = types.ModuleType("coupang_router")
                sys.modules["coupang_router"] = coupang_router
                exec(compile(modified_code, router_path, 'exec'), coupang_router.__dict__)
                
                logger.info(f"쿠팡 API 라우터를 동적으로 로드했습니다: {router_path}")
            else:
                logger.warning(f"쿠팡 API 라우터 파일을 찾을 수 없습니다: {router_path}")
        except Exception as e:
            import traceback
            logger.warning(f"쿠팡 API 라우터를 로드할 수 없습니다: {e}")
            traceback.print_exc()

# 중복 요청 방지를 위한 캐시 (요청 해시 -> 타임스탬프)
_request_cache = defaultdict(lambda: {'timestamp': 0, 'response': None})
_CACHE_TTL = 1.0  # 1초 내 동일 요청은 캐시 사용

# 쿠팡 API 유틸리티를 지연 로드 (모듈 로드 실패 방지)
_coupang_utils = None

def get_coupang_utils():
    """쿠팡 API 유틸리티를 지연 로드"""
    global _coupang_utils
    if _coupang_utils is None:
        try:
            # 상대 import 시도
            from .utils.coupang import CoupangAPIUtils
            _coupang_utils = CoupangAPIUtils
        except ImportError:
            try:
                # 절대 import 시도
                import sys
                from pathlib import Path
                utils_path = Path(__file__).parent / "utils"
                if str(utils_path) not in sys.path:
                    sys.path.insert(0, str(utils_path))
                from coupang import CoupangAPIUtils
                _coupang_utils = CoupangAPIUtils
            except ImportError as e:
                logger.error(f"쿠팡 API 유틸리티 import 실패: {e}")
                import traceback
                traceback.print_exc()
                # import 실패 시에도 서비스는 동작하도록 기본 함수 제공
                class FallbackCoupangAPIUtils:
                    @staticmethod
                    def generate_hmac_signature(*args, **kwargs):
                        raise ImportError("쿠팡 API 유틸리티를 로드할 수 없습니다. utils/coupang.py 파일을 확인하세요.")
                _coupang_utils = FallbackCoupangAPIUtils
    return _coupang_utils

app = FastAPI(
    title="Marketplace Service",
    description="마켓플레이스 연동 마이크로서비스",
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

# 로깅 미들웨어 추가 (공통 라이브러리 사용 가능한 경우)
if USE_SHARED_LIB:
    app.add_middleware(LoggingMiddleware)

# 쿠팡 API 라우터 등록
if coupang_router:
    app.include_router(coupang_router.router)
    logger.info("쿠팡 API 라우터가 등록되었습니다.")
else:
    logger.warning("쿠팡 API 라우터가 등록되지 않았습니다.")

@app.get("/health")
async def health():
    """헬스체크"""
    return {"status": "healthy", "service": "marketplace-service"}

@app.get("/api/marketplace/providers")
async def get_providers():
    """사용 가능한 마켓플레이스 목록"""
    return {
        "success": True,
        "data": {
            "providers": [
                {
                    "type": "Coupang",
                    "displayName": "쿠팡",
                    "enabled": True,
                    "features": ["AutoCategory", "BulkUpload", "PriceSync"]
                },
                {
                    "type": "Naver",
                    "displayName": "네이버 스마트스토어",
                    "enabled": True,
                    "features": ["ManualCategory", "OptionManagement"]
                },
                {
                    "type": "Gmarket",
                    "displayName": "지마켓",
                    "enabled": True,
                    "features": ["BulkUpload", "ESMIntegration"]
                }
            ]
        }
    }

class CategoryRecommendationRequest(BaseModel):
    product_name: str
    product_description: Optional[str] = None

@app.post("/api/marketplace/{marketplace_type}/categories/recommend")
async def recommend_category(marketplace_type: str, request: CategoryRecommendationRequest):
    """카테고리 추천"""
    # TODO: 실제 마켓플레이스 API 연동 구현
    return {
        "success": True,
        "data": {
            "recommendations": [
                {
                    "categoryId": "cat_12345",
                    "categoryName": "휴대폰 액세서리 > 케이스",
                    "categoryPath": "전자제품 > 휴대폰 액세서리 > 케이스",
                    "confidence": 0.95
                }
            ]
        }
    }

class UploadRequest(BaseModel):
    product_id: int
    marketplaces: List[str]
    upload_options: Optional[Dict] = None

@app.post("/api/marketplace/upload")
async def upload_product(request: UploadRequest):
    """상품 업로드"""
    # TODO: 실제 마켓플레이스 API 연동 구현
    return {
        "success": True,
        "data": {
            "uploadId": "upload_xyz",
            "results": [
                {
                    "marketplace": marketplace,
                    "status": "Success",
                    "marketplaceProductId": f"{marketplace.lower()}_123"
                }
                for marketplace in request.marketplaces
            ]
        }
    }

@app.api_route("/api/marketplace/proxy/{path:path}", methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"])
async def marketplace_proxy(path: str, request: Request):
    """
    마켓플레이스 API 프록시 엔드포인트
    프론트엔드에서 외부 마켓플레이스 API를 호출할 때 CORS 문제를 해결하기 위한 프록시
    
    요청 예시:
    - 프론트엔드: POST /api/marketplace/proxy/v2/providers/openapi/apis/api/v5/vendors/A01300876/outboundShippingCenters?userId=...
    - path 변수: v2/providers/openapi/apis/api/v5/vendors/A01300876/outboundShippingCenters
    - 최종 URL: https://api-gateway.coupang.com/v2/providers/openapi/apis/api/v5/vendors/A01300876/outboundShippingCenters?userId=...
    """
    # 함수 시작 즉시 로그 출력 (가장 먼저)
    print("=" * 80)
    print(f"[프록시 함수 호출됨!] {request.method} {request.url.path}")
    print(f"[프록시] path 변수: {path}")
    print(f"[프록시] request.url.query: {request.url.query}")
    print("=" * 80)
    
    target_url = ""
    try:
        # 디버깅: 받은 path와 전체 요청 URL 로그 (print와 logger 모두 사용)
        logger.info(f"[프록시] 요청 수신: {request.method} {request.url.path}")
        logger.info(f"[프록시] path 변수: {path}")
        logger.info(f"[프록시] request.url.query: {request.url.query}")
        
        # OPTIONS 요청 처리 (CORS preflight)
        if request.method == "OPTIONS":
            return JSONResponse(
                content={},
                status_code=200,
                headers={
                    "Access-Control-Allow-Origin": "*",
                    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, PATCH, OPTIONS",
                    "Access-Control-Allow-Headers": "*",
                    "Access-Control-Max-Age": "3600",
                }
            )
        
        # GET 요청 중복 체크 (1초 내 동일 요청은 캐시된 응답 반환)
        if request.method == "GET":
            request_hash = hashlib.md5(
                f"{request.method}:{path}:{request.url.query}".encode()
            ).hexdigest()
            
            current_time = time.time()
            cached = _request_cache.get(request_hash)
            
            if cached and (current_time - cached['timestamp']) < _CACHE_TTL and cached['response']:
                logger.info(f"[프록시] 중복 GET 요청 감지, 캐시된 응답 반환: {path}")
                return JSONResponse(
                    content=cached['response'],
                    status_code=200,
                    headers={
                        "Access-Control-Allow-Origin": "*",
                        "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, PATCH, OPTIONS",
                        "Access-Control-Allow-Headers": "*",
                    }
                )
        
        # 요청 본문 읽기
        body = None
        if request.method in ["POST", "PUT", "PATCH"]:
            try:
                body = await request.body()
            except Exception as e:
                logger.warning(f"요청 본문 읽기 실패: {e}")
                body = None
        
        # 헤더 복사 (필요한 헤더만)
        headers = {}
        for key, value in request.headers.items():
            # CORS 관련 헤더와 내부 헤더는 제외
            lower_key = key.lower()
            if lower_key not in [
                "host", 
                "content-length", 
                "connection", 
                "accept-encoding", 
                "x-target-base-url",
                "origin",
                "referer",
            ]:
                headers[key] = value
        
        # 최종 URL 구성
        # base URL은 헤더에서 가져오거나, 기본값 사용
        base_url = request.headers.get("X-Target-Base-Url", "https://api-gateway.coupang.com")
        
        # path에서 쿼리 파라미터 분리
        # path는 이미 v2/providers/... 또는 /v2/providers/... 형태일 수 있음
        # 또는 v2/providers/...?query 형태일 수 있음
        path_only = path
        query_from_path = ""
        if "?" in path:
            path_parts = path.split("?", 1)
            path_only = path_parts[0]
            query_from_path = path_parts[1]
        
        # path가 /로 시작하지 않으면 추가
        if not path_only.startswith("/"):
            path_only = "/" + path_only
        
        target_url = f"{base_url}{path_only}"
        
        # 쿼리 파라미터 추가 (GET, DELETE 요청에만 추가, POST/PUT/PATCH는 Body에 데이터 포함)
        # POST/PUT/PATCH 요청의 경우 쿼리 파라미터를 URL에 추가하지 않음 (Body에 데이터 포함)
        if request.method.upper() in ["GET", "DELETE"]:
            if query_from_path:
                target_url += f"?{query_from_path}"
            elif request.url.query:
                target_url += f"?{request.url.query}"
        
        print(f"[프록시] 최종 타겟 URL: {target_url}")
        print(f"[프록시]   - Base URL: {base_url}")
        print(f"[프록시]   - Path: {path_only}")
        print(f"[프록시]   - Query: {query_from_path or request.url.query or '(none)' if request.method.upper() in ['GET', 'DELETE'] else '(POST/PUT/PATCH - Body에 포함)'}")
        logger.info(f"[프록시] 최종 타겟 URL: {target_url}")
        logger.info(f"[프록시]   - Base URL: {base_url}")
        logger.info(f"[프록시]   - Path: {path_only}")
        logger.info(f"[프록시]   - Query: {query_from_path or request.url.query or '(none)' if request.method.upper() in ['GET', 'DELETE'] else '(POST/PUT/PATCH - Body에 포함)'}")
        # 헤더 로깅 (Authorization, Content-Type 헤더 확인)
        auth_header = headers.get("Authorization") or headers.get("authorization")
        content_type = headers.get("Content-Type") or headers.get("content-type")
        print(f"[프록시] Authorization 헤더: {auth_header[:100] if auth_header else '(없음)'}")
        print(f"[프록시] Content-Type 헤더: {content_type or '(없음)'}")
        logger.info(f"[프록시] Authorization 헤더: {auth_header[:100] if auth_header else '(없음)'}")
        logger.info(f"[프록시] Content-Type 헤더: {content_type or '(없음)'}")
        logger.debug(f"[프록시] 요청 헤더: {headers}")
        
        # 요청 본문 로깅 (전체 JSON 표시)
        if body:
            try:
                body_str = body.decode('utf-8') if isinstance(body, bytes) else str(body)
                print(f"[프록시] 요청 본문 길이: {len(body)} bytes")
                logger.info(f"[프록시] 요청 본문 길이: {len(body)} bytes")
                
                # JSON 파싱하여 전체 본문 표시
                try:
                    import json
                    body_json = json.loads(body_str)
                    # 전체 JSON을 보기 좋게 포맷팅하여 출력
                    body_json_formatted = json.dumps(body_json, ensure_ascii=False, indent=2)
                    print(f"[프록시] 요청 본문 (전체 JSON):\n{body_json_formatted}")
                    logger.info(f"[프록시] 요청 본문 (전체 JSON):\n{body_json_formatted}")
                    
                    # placeAddresses 포함 여부 확인
                    if "placeAddresses" in body_json:
                        print(f"[프록시] placeAddresses 포함됨: {json.dumps(body_json['placeAddresses'], ensure_ascii=False, indent=2)}")
                        logger.info(f"[프록시] placeAddresses 포함됨: {json.dumps(body_json['placeAddresses'], ensure_ascii=False)}")
                    else:
                        print(f"[프록시] ⚠️ placeAddresses가 요청 본문에 없습니다!")
                        logger.warning(f"[프록시] ⚠️ placeAddresses가 요청 본문에 없습니다!")
                except json.JSONDecodeError:
                    print(f"[프록시] 요청 본문 JSON 파싱 실패 (전체 본문 출력):\n{body_str}")
                    logger.warning(f"[프록시] 요청 본문 JSON 파싱 실패")
            except Exception as e:
                print(f"[프록시] 요청 본문 디코딩 실패: {e}")
                logger.warning(f"[프록시] 요청 본문 디코딩 실패: {e}")
        else:
            print(f"[프록시] 요청 본문: (없음)")
            logger.info(f"[프록시] 요청 본문: (없음)")
        
        # POST/PUT/PATCH 요청의 경우 Content-Type이 없으면 application/json으로 설정
        if request.method.upper() in ["POST", "PUT", "PATCH"] and body:
            if "content-type" not in {k.lower(): v for k, v in headers.items()}:
                headers["Content-Type"] = "application/json"
                print(f"[프록시] Content-Type 자동 설정: application/json")
                logger.info(f"[프록시] Content-Type 자동 설정: application/json")
        
        # 쿠팡 API용 HMAC 서명 생성 (백엔드에서 생성하여 만료 방지)
        coupang_access_key = request.headers.get("X-Coupang-Access-Key")
        coupang_secret_key = request.headers.get("X-Coupang-Secret-Key")
        
        if coupang_access_key and coupang_secret_key:
            # 쿼리 문자열 구성
            query_str = ""
            if request.method.upper() in ["GET", "DELETE"]:
                if query_from_path:
                    query_str = query_from_path
                elif request.url.query:
                    query_str = request.url.query
            
            # HMAC 서명 생성 (공통 유틸리티 사용)
            CoupangAPIUtils = get_coupang_utils()
            hmac_signature = CoupangAPIUtils.generate_hmac_signature(
                method=request.method,
                path=path_only,
                query=query_str,
                body=body,
                access_key=coupang_access_key,
                secret_key=coupang_secret_key,
                debug=True  # 디버그 로그 출력
            )
            
            # Authorization 헤더 교체
            headers["Authorization"] = hmac_signature
            print(f"[프록시] 백엔드에서 생성한 HMAC 서명: {hmac_signature[:100]}...")
            logger.info(f"[프록시] 백엔드에서 생성한 HMAC 서명: {hmac_signature[:100]}...")
            
            # 내부 헤더 제거
            headers.pop("X-Coupang-Access-Key", None)
            headers.pop("X-Coupang-Secret-Key", None)
        
        # 쿠팡 API Gateway 타임아웃 연장 헤더 추가
        # 기본 API Gateway 응답시간은 3초이므로, X-Extended-Timeout 헤더로 연장
        # 반품지 생성/수정 API는 처리 시간이 오래 걸릴 수 있으므로 90초로 설정
        # 헤더는 HMAC 서명 생성 이후에 추가 (쿠팡 API Gateway 내부 헤더이므로 서명에 포함되지 않음)
        # 헤더 값은 문자열로 전달 (밀리초 단위: 90000 = 90초)
        headers["X-Extended-Timeout"] = "90000"
        print(f"[프록시] X-Extended-Timeout 헤더 추가: 90초 (값: {headers['X-Extended-Timeout']})")
        logger.info(f"[프록시] X-Extended-Timeout 헤더 추가: 90초 (값: {headers['X-Extended-Timeout']})")
        # 최종 요청 헤더 확인 (X-Extended-Timeout 포함 여부 및 값 확인)
        print(f"[프록시] 최종 요청 헤더에 X-Extended-Timeout 포함: {'X-Extended-Timeout' in headers}, 값: {headers.get('X-Extended-Timeout', 'N/A')}")
        logger.info(f"[프록시] 최종 요청 헤더에 X-Extended-Timeout 포함: {'X-Extended-Timeout' in headers}, 값: {headers.get('X-Extended-Timeout', 'N/A')}")
        logger.debug(f"[프록시] 최종 요청 헤더: {headers}")
        
        # httpx를 사용하여 외부 API 호출
        # 반품지 생성/수정 API는 처리 시간이 오래 걸릴 수 있으므로 타임아웃을 90초로 증가
        async with httpx.AsyncClient(timeout=90.0, follow_redirects=True) as client:
            response = await client.request(
                method=request.method,
                url=target_url,
                headers=headers,
                content=body,
            )
            
            # 응답 본문 읽기
            try:
                content_type = response.headers.get("content-type", "")
                if "application/json" in content_type:
                    response_data = response.json()
                else:
                    response_data = {"data": response.text, "content_type": content_type}
            except Exception as e:
                logger.warning(f"응답 본문 파싱 실패: {e}")
                response_data = {"data": response.text, "raw": True}
            
            logger.info(f"프록시 응답: {response.status_code} (Content-Type: {response.headers.get('content-type', 'unknown')})")
            
            # 응답 본문 전체 JSON 표시
            try:
                import json
                if isinstance(response_data, dict):
                    response_json_formatted = json.dumps(response_data, ensure_ascii=False, indent=2)
                    print(f"[프록시] 응답 본문 (전체 JSON):\n{response_json_formatted}")
                    logger.info(f"[프록시] 응답 본문 (전체 JSON):\n{response_json_formatted}")
                else:
                    print(f"[프록시] 응답 본문: {response_data}")
                    logger.info(f"[프록시] 응답 본문: {response_data}")
            except Exception as e:
                print(f"[프록시] 응답 본문 포맷팅 실패: {e}")
                logger.warning(f"[프록시] 응답 본문 포맷팅 실패: {e}")
                print(f"[프록시] 응답 본문 (원본): {response_data}")
                logger.info(f"[프록시] 응답 본문 (원본): {response_data}")
            
            # 응답 헤더 필터링 및 CORS 헤더 추가
            response_headers = {
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, PATCH, OPTIONS",
                "Access-Control-Allow-Headers": "*",
            }
            for key, value in response.headers.items():
                lower_key = key.lower()
                # Content-Length는 제거 (JSONResponse가 자동으로 계산)
                if lower_key not in [
                    "content-encoding", 
                    "transfer-encoding", 
                    "connection",
                    "content-length",  # Content-Length 제거 (JSONResponse가 자동 계산)
                    "access-control-allow-origin",
                    "access-control-allow-methods",
                    "access-control-allow-headers",
                ]:
                    response_headers[key] = value
            
            # GET 요청 성공 시 캐시에 저장
            if request.method == "GET" and response.status_code == 200:
                request_hash = hashlib.md5(
                    f"{request.method}:{path}:{request.url.query}".encode()
                ).hexdigest()
                _request_cache[request_hash] = {
                    'timestamp': time.time(),
                    'response': response_data
                }
            
            return JSONResponse(
                content=response_data,
                status_code=response.status_code,
                headers=response_headers
            )
            
    except httpx.TimeoutException:
        logger.error(f"프록시 요청 타임아웃: {target_url if target_url else 'unknown'}")
        raise HTTPException(
            status_code=504, 
            detail="Request timeout",
            headers={"Access-Control-Allow-Origin": "*"}
        )
    except httpx.RequestError as e:
        logger.error(f"프록시 요청 실패: {str(e)} (URL: {target_url if target_url else 'unknown'})")
        raise HTTPException(
            status_code=502, 
            detail=f"Request failed: {str(e)}",
            headers={"Access-Control-Allow-Origin": "*"}
        )
    except Exception as e:
        logger.error(f"프록시 처리 중 오류: {str(e)} (URL: {target_url if target_url else 'unknown'})")
        import traceback
        logger.error(traceback.format_exc())
        raise HTTPException(
            status_code=500, 
            detail=f"Proxy error: {str(e)}",
            headers={"Access-Control-Allow-Origin": "*"}
        )

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8003)







