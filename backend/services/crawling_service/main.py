"""
Crawling Service - 크롤링 작업 마이크로서비스
기존 Crawling/main.py를 마이크로서비스로 통합
"""
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, Dict, List
import os
import sys
from pathlib import Path
import httpx
import json
import time
from datetime import datetime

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

# 크롤링 로직 임포트
# 기존 Crawling/main.py의 함수들을 직접 사용
crawling_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../Crawling"))
if os.path.exists(crawling_path) and crawling_path not in sys.path:
    sys.path.insert(0, crawling_path)

# Crawling/main.py의 crawl_domeggook 함수를 직접 사용
crawling_main_module = None
try:
    # importlib.util을 사용하여 명시적으로 모듈 로드 (순환 import 방지)
    import importlib.util
    crawling_main_file = os.path.join(crawling_path, "main.py")
    if os.path.exists(crawling_main_file):
        spec = importlib.util.spec_from_file_location("crawling_main", crawling_main_file)
        crawling_main_module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(crawling_main_module)
        
        # crawl_product_detail과 extract_price 함수 가져오기
        if hasattr(crawling_main_module, 'crawl_product_detail'):
            crawl_product_detail = crawling_main_module.crawl_product_detail
        if hasattr(crawling_main_module, 'extract_price'):
            extract_price = crawling_main_module.extract_price
        
        print(f"[크롤링 서비스] Crawling/main.py 모듈 로드 성공: {crawling_main_file}")
        if hasattr(crawling_main_module, 'crawl_domeggook'):
            print(f"[크롤링 서비스] crawl_domeggook 함수 확인됨")
        else:
            print(f"[크롤링 서비스] crawl_domeggook 함수를 찾을 수 없습니다")
    else:
        print(f"[크롤링 서비스] Crawling/main.py 파일을 찾을 수 없습니다: {crawling_main_file}")
except Exception as e:
    print(f"[크롤링 서비스] Crawling/main.py import 실패: {e}")
    import traceback
    traceback.print_exc()
    # 크롤러 모듈에서 임포트 시도
    try:
        from crawlers.domaekkuk_crawler import crawl_product_detail, extract_price
    except ImportError:
        # 임시 구현
        def crawl_product_detail(product_url, headers, session=None):
            return None
        def extract_price(price_text):
            import re
            if not price_text:
                return 0
            numbers = re.sub(r'[^0-9]', '', price_text)
            return int(numbers) if numbers else 0

app = FastAPI(
    title="Crawling Service",
    description="크롤링 작업 마이크로서비스",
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

# Product Service URL (크롤링 결과 저장용)
# 통합 실행 시 "internal"이면 localhost:8000 사용
if USE_SHARED_LIB:
    product_service_url_env = config.PRODUCT_SERVICE_URL
else:
    product_service_url_env = os.getenv("PRODUCT_SERVICE_URL", "http://localhost:8001")

if product_service_url_env == "internal":
    PRODUCT_SERVICE_URL = "http://localhost:8000"
else:
    PRODUCT_SERVICE_URL = product_service_url_env

@app.get("/health")
async def health():
    """헬스체크"""
    return {"status": "healthy", "service": "crawling-service"}

@app.get("/")
async def root():
    """루트 엔드포인트"""
    return {
        "service": "AutoSelling Crawling Worker",
        "version": "1.0.0",
        "status": "running"
    }

@app.get("/api/sites")
async def get_sites():
    """사용 가능한 크롤링 사이트 목록"""
    return {
        "sites": [
            {
                "id": "domaekkuk",
                "name": "도매꾹",
                "url": "https://www.domaekkuk.com",
                "enabled": True
            },
            {
                "id": "esmplus",
                "name": "ESM플러스",
                "url": "https://www.esmplus.com",
                "enabled": False
            },
            {
                "id": "topten",
                "name": "텐바이텐",
                "url": "https://www.10x10.co.kr",
                "enabled": False
            }
        ]
    }

class CrawlDomeggookRequest(BaseModel):
    type: str = "best"  # best, search, detail
    keyword: Optional[str] = None
    url: Optional[str] = None  # detail 타입일 때 사용
    pages: int = 1
    tasktype: Optional[str] = None  # AS_Schedulers.Type 값
    job_quantity: Optional[int] = None  # 작업 수량 (스케줄러의 JobQuantity 값)
    skip_job_creation: bool = False  # CrawlingJob 생성 건너뛰기 (동기화 작업용)


class DomeggookPurchaseRequest(BaseModel):
    username: str
    password: str
    product_url: str
    option_value: Optional[str] = None
    quantity: int = 1
    headless: bool = True

@app.post("/api/crawl/domeggook")
async def crawl_domeggook(request: CrawlDomeggookRequest):
    """도매꾹 크롤링 실행 - Crawling/main.py의 함수를 직접 호출"""
    # Crawling/main.py의 crawl_domeggook 함수를 직접 호출
    if crawling_main_module and hasattr(crawling_main_module, 'crawl_domeggook'):
        # Pydantic 모델을 dict로 변환
        request_dict = request.dict()
        print(f"[크롤링 서비스] Crawling/main.py의 crawl_domeggook 함수 호출: {request_dict}")
        
        # 크롤링 시작 시간 기록
        started_at = datetime.now()
        start_timestamp = time.time()
        
        # Crawling/main.py의 함수 호출
        result = await crawling_main_module.crawl_domeggook(request_dict)
        
        # 크롤링 완료 시간 기록
        completed_at = datetime.now()
        duration = time.time() - start_timestamp
        
        print(f"[크롤링 서비스] Crawling/main.py 결과: {result.get('count', 0)}개 수집, 소요시간: {duration:.2f}초")
        
        # Product Service에 데이터 저장 (Crawling/main.py에서는 저장하지 않으므로 여기서 처리)
        products = result.get('products', [])
        count = result.get('count', 0)
        job_id = None
        db_save_success = False
        skip_job_creation = request_dict.get('skip_job_creation', False)
        
        if not skip_job_creation:
            # skip_job_creation이 True이면 CrawlingJob 생성을 건너뛰고 상품 데이터만 반환
            # (동기화 작업은 별도로 CrawlingJob을 관리함)
            # products가 없어도 CrawlingJob을 생성하여 실패 로그를 남김
            try:
                async with httpx.AsyncClient(timeout=30.0) as client:
                    # 1. 크롤링 작업 시작
                    crawl_type = request_dict.get('type', 'best')
                    job_type = "Search" if crawl_type == "search" else "ProductList"
                    start_job_data = {
                        "site_type": "domaekkuk",
                        "job_type": job_type,
                        "tasktype": request_dict.get('tasktype'),  # AS_Schedulers.Type 값 전달
                        "parameters": request_dict,
                        "started_at": started_at.isoformat()  # 크롤링 시작 시간 전달
                    }
                    
                    start_response = await client.post(
                        f"{PRODUCT_SERVICE_URL}/api/crawling/start",
                        json=start_job_data
                    )
                    
                    if start_response.status_code == 200:
                        start_result = start_response.json()
                        if start_result.get("success"):
                            job_id = start_result.get("job_id")
                            
                            if products:
                                # 2. 상품 데이터 저장
                                save_data = {
                                    "job_id": job_id,
                                    "site_type": "domaekkuk",
                                    "products": products,
                                    "completed_at": completed_at.isoformat()  # 크롤링 완료 시간 전달
                                }
                                
                                save_response = await client.post(
                                    f"{PRODUCT_SERVICE_URL}/api/crawling/save",
                                    json=save_data
                                )
                                
                                if save_response.status_code == 200:
                                    save_result = save_response.json()
                                    if save_result.get("success"):
                                        db_save_success = True
                                        print(f"[크롤링 서비스] DB 저장 성공: {save_result.get('success_count', 0)}개 저장")
                            else:
                                # 상품이 없을 경우 실패 상태로 CrawlingJob 완료 처리
                                error_message = f"크롤링 완료: 0개 상품 수집됨. 소요시간: {duration:.2f}초"
                                fail_data = {
                                    "job_id": job_id,
                                    "site_type": "domaekkuk",
                                    "products": [],
                                    "completed_at": completed_at.isoformat(),
                                    "error_log": error_message
                                }
                                
                                fail_response = await client.post(
                                    f"{PRODUCT_SERVICE_URL}/api/crawling/save",
                                    json=fail_data
                                )
                                
                                if fail_response.status_code == 200:
                                    print(f"[크롤링 서비스] 크롤링 실패 로그 기록: {error_message}")
            except Exception as e:
                print(f"[크롤링 서비스] DB 저장 오류: {str(e)}")
                import traceback
                traceback.print_exc()
        elif skip_job_creation:
            # 동기화 작업 모드: CrawlingJob 생성 없이 상품 데이터만 반환
            print(f"[크롤링 서비스] 동기화 모드: CrawlingJob 생성 건너뛰기, {len(products)}개 상품 데이터 반환")
        
        # 결과에 DB 저장 정보 추가
        result['job_id'] = job_id
        result['db_saved'] = db_save_success
        
        return result
    else:
        print(f"[크롤링 서비스] Crawling/main.py 모듈을 찾을 수 없습니다. crawling_main_module={crawling_main_module}")
    
    # fallback: 기존 로직 사용
    from concurrent.futures import ThreadPoolExecutor
    import requests
    from bs4 import BeautifulSoup
    from urllib.parse import quote
    
    start_time = time.time()
    crawl_type = request.type
    
    try:
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
        }
        
        products = []
        url = ""
        keyword = None
        
        # 상세 페이지 크롤링 타입
        if crawl_type == "detail":
            product_url = request.url or ""
            if not product_url:
                raise HTTPException(status_code=400, detail="상품 URL이 필요합니다")
            
            detail_data = crawl_product_detail(product_url, headers)
            if detail_data:
                products.append(detail_data)
                return {
                    "success": True,
                    "count": 1,
                    "duration": f"{time.time() - start_time:.2f}초",
                    "products": products,
                    "type": crawl_type
                }
            else:
                raise HTTPException(status_code=400, detail="상세 페이지 크롤링 실패 또는 상세설명 이미지 사용불가")
        
        if crawl_type == "best":
            # 베스트 상품 크롤링
            url = "https://domeggook.com/main/item/itemPopular.php"
            
            try:
                response = requests.get(url, headers=headers, timeout=10)
                response.encoding = 'euc-kr'
                
                soup = BeautifulSoup(response.text, 'html.parser')
                
                # 베스트 상품 목록 추출
                item_list = soup.find('ul', id='itemPopularsUl')
                print(f"[크롤링 디버그] itemPopularsUl 찾기: {item_list is not None}")
                if item_list:
                    items = item_list.find_all('li', class_=['topBigLi', 'topMiddleLi', 'topSmallLi'])
                    print(f"[크롤링 디버그] 상품 목록 개수: {len(items)}")
                    
                    # 상품 목록 먼저 파싱
                    product_tasks = []
                    for idx, item in enumerate(items[:10]):
                        try:
                            rank_elem = item.find('span', class_='grade')
                            rank = rank_elem.text.strip() if rank_elem else str(idx + 1)
                            
                            title_elem = item.find('div', class_='title')
                            if title_elem:
                                title_link = title_elem.find('a')
                                name = title_link.text.strip() if title_link else ''
                                product_url = 'https://domeggook.com' + title_link['href'] if title_link and title_link.get('href') else ''
                            else:
                                continue
                            
                            price_elem = item.find('div', class_='price')
                            price = extract_price(price_elem.text) if price_elem else 0
                            
                            qty_elem = item.find('div', class_='qty')
                            min_qty = '1'
                            if qty_elem:
                                qty_text = qty_elem.text
                                import re
                                qty_match = re.search(r'최소\s*(\d+)개', qty_text)
                                min_qty = qty_match.group(1) if qty_match else '1'
                            
                            if name and price > 0:
                                product_tasks.append({
                                    'rank': rank,
                                    'name': name,
                                    'price': price,
                                    'min_qty': min_qty,
                                    'url': product_url
                                })
                        except Exception as e:
                            print(f"  [오류] 상품 파싱 실패: {str(e)}")
                            continue
                    
                    # 병렬로 상세 크롤링 실행
                    def process_product_task(task):
                        session = requests.Session()
                        detail_data = crawl_product_detail(task['url'], headers, session=session)
                        session.close()
                        if detail_data:
                            if detail_data.get('purchase_quantity', 1) > 1:
                                return None  # 최소구매수량 1개인 상품만 수집
                            keyword = detail_data.get('keyword') or task.get('keyword')
                            print(f"[크롤링 서비스] process_product_task (best): keyword={keyword}, detail_data.keyword={detail_data.get('keyword')}, task.keyword={task.get('keyword')}")
                            return {
                                "rank": task['rank'],
                                "product_name": detail_data.get('product_name') or task['name'],
                                "keyword": keyword,  # 추출된 키워드 (JSON 형식)
                                "price": detail_data.get('price') or task['price'],
                                "purchase_quantity": 1,  # 도매꾹 수집 시 최소수량 1개만 사용
                                "delivery_info": detail_data.get('delivery_info'),
                                "stock_quantity": detail_data.get('stock_quantity'),
                                "origin": detail_data.get('origin'),
                                "option_info": detail_data.get('option_info'),
                                "detail_image_usage_allowed": detail_data.get('detail_image_usage_allowed'),
                                "product_info": detail_data.get('product_info'),
                                "product_image_url": detail_data.get('product_image_url'),
                                "image_urls": detail_data.get('image_urls'),
                                "product_notice": detail_data.get('product_notice'),
                                "trade_condition": detail_data.get('trade_condition'),
                                "supplier_info": detail_data.get('supplier_info'),
                                "return_exchange_info": detail_data.get('return_exchange_info'),
                                "url": task['url']
                            }
                        return None
                    
                    # 병렬 처리로 상세 크롤링 (작업 수량에 따라 결정)
                    target_count = request.job_quantity if request.job_quantity else 5
                    max_workers = min(5, target_count)  # 최대 5개 동시 실행
                    print(f"[크롤링 디버그] 상품 작업 개수: {len(product_tasks)}, 목표: {target_count}")
                    with ThreadPoolExecutor(max_workers=max_workers) as executor:
                        futures = [executor.submit(process_product_task, task) for task in product_tasks[:target_count * 2]]
                        for future in futures:
                            try:
                                product_data = future.result()
                                if product_data:
                                    products.append(product_data)
                                    print(f"[크롤링 디버그] 상품 수집 성공: {len(products)}/{target_count}")
                                    if len(products) >= target_count:
                                        break
                            except Exception as e:
                                print(f"  [오류] 상세 크롤링 실패: {str(e)}")
                                import traceback
                                traceback.print_exc()
                                continue
                    print(f"[크롤링 디버그] 최종 수집된 상품 개수: {len(products)}")
                else:
                    print(f"[크롤링 디버그] itemPopularsUl을 찾을 수 없습니다. HTML 일부: {soup.prettify()[:500]}")
                    raise HTTPException(status_code=404, detail="상품 목록을 찾을 수 없음")
                            
            except requests.RequestException as e:
                raise HTTPException(status_code=500, detail=f"HTTP 요청 실패: {str(e)}")
                
        elif crawl_type == "search":
            # 검색 크롤링
            keyword = request.keyword or ""
            if not keyword:
                raise HTTPException(status_code=400, detail="검색 키워드가 필요합니다")
            
            encoded_keyword = quote(keyword.encode('euc-kr'))
            url = f"https://domeggook.com/main/item/itemList.php?sfc=ttl&sf=ttl&sw={encoded_keyword}"
            
            try:
                response = requests.get(url, headers=headers, timeout=10)
                response.encoding = 'euc-kr'
                
                soup = BeautifulSoup(response.text, 'html.parser')
                
                # 검색 결과 목록 추출
                l_lst = soup.find('div', id='lLst')
                item_list = None
                if l_lst:
                    item_list = l_lst.find('ol', class_='lItemList')
                
                if not item_list:
                    item_list = soup.find('ol', class_='lItemList')
                
                if not item_list:
                    import re
                    all_lis = soup.find_all('li', id=re.compile(r'^li\d+'))
                    if all_lis:
                        items = all_lis
                    else:
                        items = []
                else:
                    import re
                    items = item_list.find_all('li', id=re.compile(r'^li\d+'))
                
                if items:
                    # 상품 목록 먼저 파싱
                    product_tasks = []
                    for idx, item in enumerate(items[:20]):
                        try:
                            title_elem = item.find('a', class_=re.compile(r'title'))
                            if not title_elem:
                                continue
                            name = title_elem.text.strip()
                            product_url = 'https://domeggook.com' + title_elem['href'] if title_elem.get('href') else ''
                            
                            price = 0
                            discount_price = item.find('div', class_='lDiscountAmt')
                            if discount_price:
                                price_text = discount_price.find('b')
                                if price_text:
                                    price = extract_price(price_text.text)
                            
                            if price == 0:
                                amt_elem = item.find('div', class_='amt')
                                if amt_elem:
                                    price_text = amt_elem.find('b')
                                    if price_text:
                                        price = extract_price(price_text.text)
                            
                            min_qty = '1'
                            qty_elem = item.find('div', class_='unitQty')
                            if qty_elem:
                                qty_text = qty_elem.text
                                import re
                                if '최소' in qty_text:
                                    qty_match = re.search(r'최소\s*(\d+)개', qty_text)
                                    min_qty = qty_match.group(1) if qty_match else '1'
                            
                            if name and price > 0:
                                product_tasks.append({
                                    'name': name,
                                    'price': price,
                                    'min_qty': min_qty,
                                    'url': product_url
                                })
                        except Exception as e:
                            print(f"  [오류] 상품 파싱 실패: {str(e)}")
                            continue
                    
                    # 병렬로 상세 크롤링 실행
                    def process_product_task(task):
                        session = requests.Session()
                        detail_data = crawl_product_detail(task['url'], headers, session=session)
                        session.close()
                        if detail_data:
                            if detail_data.get('purchase_quantity', 1) > 1:
                                return None  # 최소구매수량 1개인 상품만 수집
                            keyword = detail_data.get('keyword') or task.get('keyword')
                            print(f"[크롤링 서비스] process_product_task: keyword={keyword}, detail_data.keyword={detail_data.get('keyword')}, task.keyword={task.get('keyword')}")
                            return {
                                "product_name": detail_data.get('product_name') or task['name'],
                                "keyword": keyword,  # 추출된 키워드 (JSON 형식)
                                "price": detail_data.get('price') or task['price'],
                                "purchase_quantity": 1,  # 도매꾹 수집 시 최소수량 1개만 사용
                                "delivery_info": detail_data.get('delivery_info'),
                                "stock_quantity": detail_data.get('stock_quantity'),
                                "origin": detail_data.get('origin'),
                                "option_info": detail_data.get('option_info'),
                                "detail_image_usage_allowed": detail_data.get('detail_image_usage_allowed'),
                                "product_info": detail_data.get('product_info'),
                                "product_image_url": detail_data.get('product_image_url'),
                                "image_urls": detail_data.get('image_urls'),
                                "product_notice": detail_data.get('product_notice'),
                                "trade_condition": detail_data.get('trade_condition'),
                                "supplier_info": detail_data.get('supplier_info'),
                                "return_exchange_info": detail_data.get('return_exchange_info'),
                                "url": task['url']
                            }
                        return None
                    
                    # 병렬 처리로 상세 크롤링 (작업 수량에 따라 결정)
                    target_count = request.job_quantity if request.job_quantity else 5
                    max_workers = min(5, target_count)  # 최대 5개 동시 실행
                    with ThreadPoolExecutor(max_workers=max_workers) as executor:
                        futures = [executor.submit(process_product_task, task) for task in product_tasks[:target_count * 2]]
                        for future in futures:
                            try:
                                product_data = future.result()
                                if product_data:
                                    products.append(product_data)
                                    if len(products) >= target_count:
                                        break
                            except Exception as e:
                                print(f"  [오류] 상세 크롤링 실패: {str(e)}")
                                continue
                else:
                    raise HTTPException(status_code=404, detail="상품 목록을 찾을 수 없음")
                            
            except requests.RequestException as e:
                raise HTTPException(status_code=500, detail=f"HTTP 요청 실패: {str(e)}")
        else:
            raise HTTPException(status_code=400, detail=f"알 수 없는 크롤링 타입: {crawl_type}")
        
        duration = f"{time.time() - start_time:.2f}초"
        
        # Product Service에 데이터 저장
        job_id = None
        db_save_success = False
        skip_job_creation = request.skip_job_creation if hasattr(request, 'skip_job_creation') else request_dict.get('skip_job_creation', False)
        
        if products and not skip_job_creation:
            # skip_job_creation이 True이면 CrawlingJob 생성을 건너뛰고 상품 데이터만 반환
            try:
                async with httpx.AsyncClient(timeout=30.0) as client:
                    # 1. 크롤링 작업 시작
                    crawl_type = request.type if hasattr(request, 'type') else request_dict.get('type', 'best')
                    job_type = "Search" if crawl_type == "search" else "ProductList"
                    request_dict = request.dict() if hasattr(request, 'dict') else request_dict
                    start_job_data = {
                        "site_type": "domaekkuk",
                        "job_type": job_type,
                        "tasktype": request_dict.get('tasktype'),  # AS_Schedulers.Type 값 전달
                        "parameters": request_dict
                    }
                    
                    start_response = await client.post(
                        f"{PRODUCT_SERVICE_URL}/api/crawling/start",
                        json=start_job_data
                    )
                    
                    if start_response.status_code == 200:
                        start_result = start_response.json()
                        if start_result.get("success"):
                            job_id = start_result.get("job_id")
                            
                            # 2. 상품 데이터 저장
                            save_data = {
                                "job_id": job_id,
                                "site_type": "domaekkuk",
                                "products": products
                            }
                            
                            save_response = await client.post(
                                f"{PRODUCT_SERVICE_URL}/api/crawling/save",
                                json=save_data
                            )
                            
                            if save_response.status_code == 200:
                                save_result = save_response.json()
                                if save_result.get("success"):
                                    db_save_success = True
            except Exception as e:
                print(f"[DB 저장] 오류: {str(e)}")
        elif skip_job_creation:
            # 동기화 작업 모드: CrawlingJob 생성 없이 상품 데이터만 반환
            print(f"[크롤링 서비스] 동기화 모드: CrawlingJob 생성 건너뛰기, {len(products)}개 상품 데이터 반환")
        
        result = {
            "success": True,
            "count": len(products),
            "duration": duration,
            "products": products,
            "type": crawl_type,
            "url": url,
            "job_id": job_id,
            "db_saved": db_save_success
        }
        
        if keyword:
            result["keyword"] = keyword
        
        return result
        
    except HTTPException:
        raise
    except Exception as e:
        print(f"[오류] 예외 발생: {str(e)}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/domeggook/purchase")
async def domeggook_purchase(request: DomeggookPurchaseRequest):
    """도매꾹 DOM 제어 기반 구매 (로그인→옵션선택→장바구니 담기)"""
    import asyncio
    try:
        domaekkuk_purchase_mod = None
        purchase_module_path = os.path.join(crawling_path, "domaekkuk_purchase.py")
        if os.path.exists(purchase_module_path):
            import importlib.util
            spec = importlib.util.spec_from_file_location("domaekkuk_purchase", purchase_module_path)
            domaekkuk_purchase_mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(domaekkuk_purchase_mod)
        if not domaekkuk_purchase_mod or not hasattr(domaekkuk_purchase_mod, "execute_purchase"):
            raise HTTPException(status_code=503, detail="domaekkuk_purchase 모듈을 로드할 수 없습니다")

        result = await asyncio.to_thread(
            domaekkuk_purchase_mod.execute_purchase,
            username=request.username,
            password=request.password,
            product_url=request.product_url,
            option_value=request.option_value,
            quantity=request.quantity,
            headless=request.headless,
        )
        return {
            "success": result.success,
            "message": result.message,
            "cart_url": result.cart_url,
            "error": result.error,
            "logs": getattr(result, "logs", []) or [],
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.exception(f"[도매꾹구매] 오류: {e}")
        raise HTTPException(status_code=500, detail=str(e)[:200])


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8002)
