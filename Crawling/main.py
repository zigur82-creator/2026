"""
AutoSelling Python Worker - FastAPI 크롤링 엔진
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import requests
from bs4 import BeautifulSoup, Tag
from urllib.parse import quote, urljoin
import time
import re
import html
import uvicorn
import json
import os
import urllib3
import threading
from concurrent.futures import ThreadPoolExecutor
import itertools
import sys
from pathlib import Path

# Backend 서비스 import를 위한 경로 추가
backend_path = Path(__file__).parent.parent / "backend" / "services" / "product_service"
if str(backend_path) not in sys.path:
    sys.path.insert(0, str(backend_path))

from services.product_classification_service import ProductClassificationService
import logging

# 로깅 설정 (시분초 포함)
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    datefmt='%Y-%m-%d %H:%M:%S'
)

try:
    import httpx
    HTTPX_AVAILABLE = True
except ImportError:
    HTTPX_AVAILABLE = False
    print("[경고] httpx가 설치되지 않았습니다. 크롤링 최적화 기능을 사용하려면 'pip install httpx'를 실행하세요.")
try:
    from playwright.sync_api import sync_playwright
    PLAYWRIGHT_AVAILABLE = True
except ImportError:
    PLAYWRIGHT_AVAILABLE = False
    print("[경고] Playwright가 설치되지 않았습니다. 동적 크롤링을 사용하려면 'pip install playwright && playwright install chromium'을 실행하세요.")

# 개발 환경에서 SSL 경고 비활성화
urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

# C# ASP.NET API URL (레거시 - 더 이상 사용하지 않음)
# 이제는 backend/services/crawling_service/main.py를 사용하며, Product Service와 통신합니다.
# ASP_API_URL = os.getenv("ASP_API_URL", "https://localhost:44307")  # 사용 안 함

app = FastAPI(
    title="AutoSelling Crawling Worker",
    description="다중 소스 크롤링 엔진",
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

@app.get("/")
async def root():
    """루트 엔드포인트"""
    return {
        "service": "AutoSelling Crawling Worker",
        "version": "1.0.0",
        "status": "running"
    }

@app.get("/health")
async def health():
    """헬스체크 엔드포인트"""
    return {
        "status": "healthy",
        "service": "crawling-worker",
        "version": "1.0.0"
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

@app.post("/api/crawl")
async def crawl(request: dict):
    """크롤링 실행"""
    return {
        "success": True,
        "message": "크롤링 기능은 추후 구현 예정입니다.",
        "request": request
    }

def extract_price(price_text):
    """가격 텍스트에서 숫자만 추출"""
    if not price_text:
        return 0
    numbers = re.sub(r'[^0-9]', '', price_text)
    return int(numbers) if numbers else 0

# ProductClassificationService 인스턴스 생성
product_classification_service = ProductClassificationService()

def clean_product_name(product_name, site_id='domaekkuk'):
    """
    도매꾹 크롤링 시 상품명에서 불필요한 수식어를 제거하고 키워드를 추출
    (레거시 함수 - extract_keywords_from_title 사용 권장)
    
    Args:
        product_name: 원본 상품명
        site_id: 사이트 ID (기본값: 'domaekkuk')
    
    Returns:
        정제된 상품명
    """
    if not product_name:
        return ''
    
    # 공백 정리
    cleaned = product_name.strip()
    
    # 도매꾹 특화 불필요한 수식어 제거
    if site_id == 'domaekkuk':
        # 제거할 불필요한 수식어 패턴 (정규식)
        unnecessary_patterns = [
            r'\[.*?\]',  # 대괄호 안의 모든 내용 (예: [특가], [할인])
            r'\(.*?특가.*?\)',  # 괄호 안의 "특가" 관련 문구
            r'\(.*?할인.*?\)',  # 괄호 안의 "할인" 관련 문구
            r'\(.*?세일.*?\)',  # 괄호 안의 "세일" 관련 문구
            r'\(.*?이벤트.*?\)',  # 괄호 안의 "이벤트" 관련 문구
            r'\(.*?프리미엄.*?\)',  # 괄호 안의 "프리미엄" 관련 문구
            r'\(.*?럭셔리.*?\)',  # 괄호 안의 "럭셔리" 관련 문구
            r'\(.*?신상품.*?\)',  # 괄호 안의 "신상품" 관련 문구
            r'\(.*?인기.*?\)',  # 괄호 안의 "인기" 관련 문구
            r'\(.*?추천.*?\)',  # 괄호 안의 "추천" 관련 문구
            r'\(.*?베스트.*?\)',  # 괄호 안의 "베스트" 관련 문구
            r'\(.*?고급.*?\)',  # 괄호 안의 "고급" 관련 문구
            r'\(.*?최신.*?\)',  # 괄호 안의 "최신" 관련 문구
            r'\(.*?NEW.*?\)',  # 괄호 안의 "NEW" 관련 문구
            r'\(.*?HOT.*?\)',  # 괄호 안의 "HOT" 관련 문구
        ]
        
        # 패턴 제거
        for pattern in unnecessary_patterns:
            cleaned = re.sub(pattern, '', cleaned, flags=re.IGNORECASE)
        
        # 제거할 불필요한 단어 (앞뒤 공백 고려)
        unnecessary_words = [
            '특가', '할인', '세일', '이벤트', '프리미엄', '럭셔리',
            '신상품', '신제품', '인기', '추천', '베스트', '고급',
            '최신', 'NEW', 'HOT', 'SALE', 'PROMOTION',
            '도매가', '도매', '대량', '벌크', '옥션', '경매',
            '무료배송', '배송비무료', '당일발송', '즉시발송',
            '정품', 'A급', 'B급', 'C급', '불량품', '반품',
            '★', '☆', '◆', '◇', '■', '□', '●', '○', '▲', '△',
            '!', '!!', '!!!', '♡', '♥', '❤',
        ]
        
        # 단어 제거 (단어 경계 고려)
        for word in unnecessary_words:
            # 단어 앞뒤에 공백이나 특수문자가 있는 경우만 제거
            pattern = r'\s*' + re.escape(word) + r'\s*'
            cleaned = re.sub(pattern, ' ', cleaned, flags=re.IGNORECASE)
        
        # 중복 공백 제거
        cleaned = re.sub(r'\s+', ' ', cleaned)
        
        # 앞뒤 공백 제거
        cleaned = cleaned.strip()
        
        # 연속된 특수문자 제거 (예: ---, ===, ***)
        cleaned = re.sub(r'[-=*_]{2,}', ' ', cleaned)
        cleaned = re.sub(r'\s+', ' ', cleaned).strip()
    
    return cleaned

def is_product_image(img_src):
    """상품 이미지인지 확인 (아이콘, 버튼, SNS 이미지 등 제외)"""
    if not img_src:
        return False
    
    img_src_lower = img_src.lower()
    
    # 제외할 키워드 목록
    exclude_keywords = [
        'sns', 'ico_', 'icon', 'btn_', 'button', 'arrow', 'logo', 
        'banner', 'ad', 'share', 'layer', 'common', 'special',
        'questionmark', 'partnerprogram', 'toktak', 'close',
        'facebook', 'twitter', 'band', 'kakaolink'
    ]
    
    # 제외 키워드가 포함되어 있으면 False
    if any(keyword in img_src_lower for keyword in exclude_keywords):
        return False
    
    # 이미지 확장자 확인
    if not any(ext in img_src_lower for ext in ['.jpg', '.jpeg', '.png', '.gif', '.webp']):
        return False
    
    return True

def validate_image_url(img_url, session=None, timeout=5):
    """이미지 URL이 유효한지 확인 (404 체크)"""
    try:
        if session:
            response = session.head(img_url, timeout=timeout, allow_redirects=True)
        else:
            response = requests.head(img_url, timeout=timeout, allow_redirects=True)
        
        # 200-299 범위의 상태 코드는 성공
        if 200 <= response.status_code < 300:
            return True
        else:
            print(f"[이미지 검증] 404 또는 오류: {img_url} (상태 코드: {response.status_code})")
            return False
    except requests.exceptions.RequestException as e:
        print(f"[이미지 검증] 요청 실패: {img_url} (오류: {str(e)})")
        return False
    except Exception as e:
        print(f"[이미지 검증] 예외 발생: {img_url} (오류: {str(e)})")
        return False

def filter_valid_image_urls(image_urls, session=None):
    """이미지 URL 목록에서 404인 항목을 제거"""
    if not image_urls:
        return []
    
    valid_urls = []
    invalid_count = 0
    
    print(f"[이미지 검증] 총 {len(image_urls)}개 이미지 URL 검증 시작...")
    
    for img_url in image_urls:
        if validate_image_url(img_url, session):
            valid_urls.append(img_url)
        else:
            invalid_count += 1
    
    print(f"[이미지 검증] 완료: 유효 {len(valid_urls)}개, 무효 {invalid_count}개")
    
    return valid_urls


def fetch_safetykorea_cert_detail(cert_num):
    """
    인증번호로 제품안전정보센터(safetykorea.kr)에서 상세 인증정보 수집
    https://www.safetykorea.kr/search/searchPop?certNum={certNum}&menu=search
    """
    if not cert_num or not re.match(r'^[A-Z0-9\-]+$', str(cert_num).strip()):
        return None
    cert_num = str(cert_num).strip()
    url = f"https://www.safetykorea.kr/search/searchPop?certNum={quote(cert_num)}&menu=search"
    try:
        resp = requests.get(url, headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}, timeout=8)
        resp.encoding = 'utf-8'
        if resp.status_code != 200:
            return None
        soup = BeautifulSoup(resp.text, 'html.parser')
        result = {'certNum': cert_num, 'url': url}
        for section in soup.find_all('div', class_='section'):
            tit = section.find('p', class_='tit')
            sect_name = tit.get_text(strip=True) if tit else ''
            table = section.find('table', class_='tb')
            if not table:
                continue
            tbody = table.find('tbody')
            rows = (tbody or table).find_all('tr')
            for tr in rows:
                th = tr.find('th')
                td = tr.find('td')
                if th and td:
                    key = re.sub(r'\s*\([^)]*\)\s*', '', th.get_text(strip=True))
                    value = td.get_text(strip=True) if td else ''
                    if key and key not in ('인증번호',):
                        result[key] = value
            if sect_name == '제품사진':
                img = section.find('img', src=True)
                if img and img.get('src'):
                    result['제품사진_url'] = img['src'] if img['src'].startswith('http') else urljoin('https://www.safetykorea.kr', img['src'])
        return result if len(result) > 2 else None
    except Exception as e:
        print(f"[safetykorea] 인증번호 {cert_num} 조회 실패: {e}")
        return None


def crawl_product_detail(product_url, headers, session=None):
    """상품 상세 페이지 크롤링"""
    try:
        print(f"[상세 크롤링] URL: {product_url}")
        if session:
            response = session.get(product_url, headers=headers, timeout=10)
        else:
            response = requests.get(product_url, headers=headers, timeout=10)
        response.encoding = 'euc-kr'
        
        if response.status_code != 200:
            print(f"[상세 크롤링] HTTP 오류: {response.status_code}")
            return None
        
        soup = BeautifulSoup(response.text, 'html.parser')
        
        # 카테고리 정보 추출
        category_code = None
        category_name = None
        
        # 1. URL에서 카테고리 코드 추출 (ca=12_08_07_08_00 형식)
        if 'ca=' in product_url:
            ca_match = re.search(r'ca=([^&]+)', product_url)
            if ca_match:
                category_code = ca_match.group(1)
                print(f"[상세 크롤링] URL에서 카테고리 코드 추출: {category_code}")
        
        # 2. 상품 상세 페이지에서 카테고리명 및 카테고리 코드 추출 (//*[@id="lPathCat5"]/a)
        # 카테고리 경로 전체 확인 (lPathCat1 ~ lPathCat5)
        for i in range(5, 0, -1):  # 5부터 1까지 역순
            lPathCat = soup.find(id=f'lPathCat{i}')
            if lPathCat:
                cat_link = lPathCat.find('a')
                if cat_link:
                    # 카테고리명 추출
                    if not category_name:
                        category_name = cat_link.get_text(strip=True)
                        print(f"[상세 크롤링] 카테고리명 추출 (lPathCat{i}): {category_name}")
                    
                    # 카테고리 코드 추출 (href에서 ca= 파라미터 추출)
                    if not category_code:
                        href = cat_link.get('href', '')
                        if 'ca=' in href:
                            ca_match = re.search(r'ca=([^&]+)', href)
                            if ca_match:
                                category_code = ca_match.group(1)
                                print(f"[상세 크롤링] 카테고리 코드 추출 (lPathCat{i}): {category_code}")
                                break
                    
                    # 카테고리명과 코드를 모두 찾았으면 종료
                    if category_name and category_code:
                        break
        
        # 상세설명 이미지 사용여부 체크 (가장 중요!)
        detail_image_allowed = None
        # 방법 1: lInfoViewSubTr1 내에서 찾기 (도매꾹 특화)
        sub_trs = soup.find_all('tr', class_='lInfoViewSubTr1')
        for sub_tr in sub_trs:
            # "상세설명 이미지 사용여부" 텍스트가 있는 td 찾기
            td1 = sub_tr.find('td', class_='lInfoViewSubTd1')
            if td1 and '상세설명 이미지 사용여부' in td1.get_text():
                # lInfoViewImgUse div 찾기
                img_use_div = sub_tr.find('div', class_='lInfoViewImgUse')
                if img_use_div:
                    # b 태그 내부 텍스트 우선 확인
                    b_tag = img_use_div.find('b')
                    if b_tag:
                        detail_text = b_tag.get_text(strip=True)
                    else:
                        detail_text = img_use_div.get_text(strip=True)
                    
                    print(f"[상세 크롤링] 상세설명 이미지 사용여부 텍스트: '{detail_text}'")
                    
                    if '사용허용' in detail_text or '사용 가능' in detail_text or '허용' in detail_text:
                        detail_image_allowed = '사용허용'
                        break
                    elif '사용불가' in detail_text or '사용 불가' in detail_text or '불가' in detail_text:
                        detail_image_allowed = '사용불가'
                        break
        
        # 방법 2: 기존 방법 (fallback)
        if not detail_image_allowed:
            detail_image_elem = soup.find('div', class_='detailImageUsage') or \
                               soup.find('span', string=re.compile(r'상세설명.*이미지.*사용'))
            if detail_image_elem:
                detail_text = detail_image_elem.get_text()
                if '사용허용' in detail_text or '사용 가능' in detail_text or '허용' in detail_text:
                    detail_image_allowed = '사용허용'
                elif '사용불가' in detail_text or '사용 불가' in detail_text or '불가' in detail_text:
                    detail_image_allowed = '사용불가'
        
        # 상세설명 이미지 사용여부 확인
        print(f"[상세 크롤링] 상세설명 이미지 사용여부: {detail_image_allowed}")
        
        # 상세설명 이미지 사용여부가 사용허용이 아니면 패스
        if detail_image_allowed and detail_image_allowed != '사용허용':
            print(f"[상세 크롤링] 상세설명 이미지 사용불가 - 패스: {detail_image_allowed}")
            return None
        
        # 상품명 (원본 그대로 저장, 도매꾹: 인증/배지 접두사 제거)
        product_name = ''
        print(f"[상세 크롤링] 상품명 추출 시작")
        name_elem = soup.find('h1', class_='productName') or \
                   soup.find('div', class_='productTitle') or \
                   soup.find('h2', class_='itemTitle') or \
                   soup.find(id='lInfoItemTitle')
        if name_elem:
            product_name = name_elem.get_text(strip=True)
            print(f"[상세 크롤링] 상품명 추출 성공 (원본): {product_name}")
        else:
            h1_elem = soup.find('h1')
            if h1_elem:
                product_name = h1_elem.get_text(strip=True)
                print(f"[상세 크롤링] 상품명 추출 성공 (h1 fallback): {product_name}")
            else:
                print(f"[상세 크롤링] 상품명 요소를 찾을 수 없음")
        # 도매꾹: 상품명 앞 인증/배지 문구 제거 (예: "kc인증 크리스마스..." -> "크리스마스...")
        if product_name:
            for prefix in ('kc인증 ', 'KC인증 ', 'KC 인증 ', '공급자적합성확인 ', '어린이제품 '):
                if product_name.startswith(prefix):
                    product_name = product_name[len(prefix):].strip()
                    print(f"[상세 크롤링] 상품명 접두사 제거 후: {product_name}")
                    break
        
        # 품절/판매종료 상품 제외 (상품명이 해당 문구인 경우 수집하지 않음)
        if product_name and "상품이 품절 또는 판매종료되었습니다" in product_name.strip():
            print(f"[상세 크롤링] 품절/판매종료 상품 제외: {product_name[:80]}")
            return None
        
        # 키워드 추출 (lInfoItemTitle에서 추출, 상품명은 원본 그대로 저장)
        keyword_list = []
        print(f"[상세 크롤링] ===== 키워드 추출 시작 =====")
        print(f"[상세 크롤링] product_name={product_name}, soup 존재={soup is not None}, category_name={category_name}")
        try:
            if soup:
                print(f"[상세 크롤링] extract_keywords_from_title 호출 전")
                keyword_list = product_classification_service.extract_keywords_from_title(soup, site_id='domaekkuk', category_name=category_name)
                print(f"[상세 크롤링] extract_keywords_from_title 결과: keyword_list={keyword_list} (type={type(keyword_list)}, len={len(keyword_list) if keyword_list else 0})")
                if keyword_list:
                    print(f"[상세 크롤링] 키워드 추출 성공: {product_name} -> {keyword_list}")
                elif product_name:
                    # fallback: 기존 방식 사용 (문자열로 반환되므로 배열로 변환)
                    print(f"[상세 크롤링] fallback으로 키워드 추출 시도: {product_name}")
                    keyword_str = clean_product_name(product_name, site_id='domaekkuk')
                    print(f"[상세 크롤링] clean_product_name 결과: keyword_str='{keyword_str}'")
                    if keyword_str:
                        keyword_list = keyword_str.split()  # 문자열을 배열로 변환
                        print(f"[상세 크롤링] 키워드 추출 (fallback) 성공: {product_name} -> {keyword_list}")
            else:
                print(f"[상세 크롤링] soup이 None입니다!")
        except Exception as e:
            print(f"[상세 크롤링] 키워드 추출 중 예외 발생: {str(e)}")
            import traceback
            traceback.print_exc()
        
        if not keyword_list:
            print(f"[상세 크롤링] ⚠️ 키워드 추출 최종 실패: product_name={product_name}, soup={soup is not None}")
        else:
            print(f"[상세 크롤링] ✅ 키워드 추출 최종 성공: keyword_list={keyword_list}")
        print(f"[상세 크롤링] ===== 키워드 추출 종료 =====")
        
        # 금액
        price = 0
        price_elem = soup.find('span', class_='price') or \
                    soup.find('div', class_='itemPrice') or \
                    soup.find('strong', class_='price')
        if price_elem:
            price = extract_price(price_elem.get_text())
        
        # 구매수량 (최소구매수량) - XPath: //*[@id="lInfoBody"]/div[2]/table/tbody/tr[2]/td/b
        purchase_quantity = 1
        # 방법 1: XPath 기반 - #lInfoBody > div[2] > table > tbody > tr[2] > td > b
        info_body = soup.find('div', id='lInfoBody')
        if info_body:
            divs = info_body.find_all('div', recursive=False)
            if len(divs) >= 2:
                second_div = divs[1]  # div[2] (0-based index)
                table = second_div.find('table')
                if table:
                    tbody = table.find('tbody')
                    if tbody:
                        rows = tbody.find_all('tr', recursive=False)
                        if len(rows) >= 2:
                            second_row = rows[1]  # tr[2] (0-based index)
                            td = second_row.find('td')
                            if td:
                                b_tag = td.find('b')
                                if b_tag:
                                    qty_text = b_tag.get_text(strip=True)
                                    qty_match = re.search(r'(\d+)', qty_text)
                                    if qty_match:
                                        purchase_quantity = int(qty_match.group(1))
                                        print(f"[상세 크롤링] 최소구매수량 추출 (XPath): {purchase_quantity}")
        
        # 방법 2: 일반적인 방법
        if purchase_quantity == 1:
            qty_elem = soup.find('div', class_='minQty') or \
                      soup.find('span', string=re.compile(r'최소.*구매'))
            if qty_elem:
                qty_text = qty_elem.get_text()
                qty_match = re.search(r'최소\s*(\d+)', qty_text)
                if qty_match:
                    purchase_quantity = int(qty_match.group(1))
                    print(f"[상세 크롤링] 최소구매수량 추출 (일반): {purchase_quantity}")
        
        # 배송정보 (도매꾹 특화: 거래조건에서 찾기, 여러 행 수집)
        delivery_info = {}
        delivery_parts = []
        # 거래조건에서 배송 관련 정보 찾기 (여러 행 합침: 공급방법, 수량별비례, 추가배송비 등)
        info_duty_for_delivery = soup.find('div', id='lInfoDuty')
        if info_duty_for_delivery:
            info_duty_list_trade = info_duty_for_delivery.find('div', id='lInfoDutyListTrade')
            if info_duty_list_trade:
                rows = info_duty_list_trade.find_all('div', class_='lTblRow')
                for row in rows:
                    label = row.find('label', class_='lTblCellLabel')
                    cell = row.find('div', class_='lTblCell')
                    if label and cell:
                        label_text = label.get_text(strip=True)
                        cell_text = cell.get_text(strip=True)
                        if '공급방법' in label_text or '공급시기' in label_text or '배송' in label_text or '추가배송비' in label_text or '수량별' in label_text:
                            delivery_parts.append(cell_text)
                if delivery_parts:
                    full_text = ' '.join(delivery_parts)
                    delivery_info = {
                        'text': full_text,
                        'free_shipping': '무료배송' in full_text or '배송비무료' in full_text or '무료' in full_text,
                        'shipping_fee': extract_price(re.search(r'배송비[:\s]*(\d+)', full_text).group(1)) if re.search(r'배송비[:\s]*(\d+)', full_text) else None,
                        'method': full_text
                    }
        
        # #lInfoViewItemInfoWrap 내에서도 찾기
        if not delivery_info:
            info_wrap_for_delivery = soup.find('div', id='lInfoViewItemInfoWrap')
            if info_wrap_for_delivery:
                all_labels = info_wrap_for_delivery.find_all('label', class_='lTblCellLabel')
                for label in all_labels:
                    label_text = label.get_text(strip=True)
                    if '배송' in label_text or '공급' in label_text:
                        delivery_row = label.find_parent('div', class_='lTblRow')
                        if delivery_row:
                            delivery_cell = delivery_row.find('div', class_='lTblCell')
                            if delivery_cell:
                                delivery_text = delivery_cell.get_text(strip=True)
                                delivery_info = {
                                    'text': delivery_text,
                                    'free_shipping': '무료배송' in delivery_text or '배송비무료' in delivery_text or '무료' in delivery_text,
                                    'shipping_fee': extract_price(re.search(r'배송비[:\s]*(\d+)', delivery_text).group(1)) if re.search(r'배송비[:\s]*(\d+)', delivery_text) else None,
                                    'method': delivery_text
                                }
                                break
        
        # 일반적인 방법도 시도
        if not delivery_info:
            delivery_elem = soup.find('div', class_='deliveryInfo') or \
                           soup.find('table', class_='deliveryTable')
            if delivery_elem:
                delivery_text = delivery_elem.get_text()
                delivery_info = {
                    'text': delivery_text.strip(),
                    'free_shipping': '무료배송' in delivery_text or '배송비무료' in delivery_text,
                    'shipping_fee': extract_price(re.search(r'배송비[:\s]*(\d+)', delivery_text).group(1)) if re.search(r'배송비[:\s]*(\d+)', delivery_text) else None
                }
        
        if delivery_info:
            print(f"[상세 크롤링] 배송정보 추출: {delivery_info}")
        
        # 재고수량 - 도매꾹: 라벨 기반 검색 우선, XPath/옵션합산 fallback
        stock_quantity = None
        # 방법 1: #lInfoBody 테이블에서 "재고수량" 행 찾기 (행 순서 가변 대응)
        info_body_for_stock = soup.find('div', id='lInfoBody')
        if info_body_for_stock:
            for table in info_body_for_stock.find_all('table'):
                tbody = table.find('tbody')
                if not tbody:
                    tbody = table
                for tr in tbody.find_all('tr', recursive=False):
                    tds = tr.find_all('td')
                    if len(tds) >= 2:
                        first_text = tds[0].get_text(strip=True)
                        if '재고수량' in first_text or ('재고' in first_text and '수량' in first_text):
                            stock_text = tds[1].get_text(strip=True) if len(tds) > 1 else tds[0].get_text(strip=True)
                            stock_text_clean = stock_text.replace(',', '').replace('개', '').strip()
                            stock_match = re.search(r'(\d+)', stock_text_clean)
                            if stock_match:
                                stock_quantity = int(stock_match.group(1))
                                print(f"[상세 크롤링] 재고수량 추출 (lInfoBody 라벨): {stock_quantity} (원본: {stock_text})")
                                break
                    elif len(tds) == 1:
                        cell_text = tds[0].get_text(strip=True)
                        if '재고수량' in cell_text or ('재고' in cell_text and '개' in cell_text):
                            stock_match = re.search(r'(\d+)', cell_text.replace(',', '').replace('개', ''))
                            if stock_match:
                                stock_quantity = int(stock_match.group(1))
                                print(f"[상세 크롤링] 재고수량 추출 (lInfoBody 단일셀): {stock_quantity}")
                                break
                if stock_quantity is not None:
                    break
            # 방법 1-2: XPath 고정 (tr[4]) fallback
            if stock_quantity is None:
                divs = info_body_for_stock.find_all('div', recursive=False)
                if len(divs) >= 2:
                    second_div = divs[1]
                    table = second_div.find('table')
                    if table:
                        tbody = table.find('tbody') or table
                        rows = tbody.find_all('tr', recursive=False)
                        if len(rows) >= 4:
                            fourth_row = rows[3]
                            td = fourth_row.find('td')
                            if td:
                                stock_text = td.get_text(strip=True)
                                stock_text_clean = stock_text.replace(',', '').replace('개', '').strip()
                                stock_match = re.search(r'(\d+)', stock_text_clean)
                                if stock_match:
                                    stock_quantity = int(stock_match.group(1))
                                    print(f"[상세 크롤링] 재고수량 추출 (XPath tr[4]): {stock_quantity} (원본: {stock_text})")
        
        # 방법 2: #lInfoViewItemInfoWrap 내에서 찾기
        if stock_quantity is None:
            info_wrap_for_stock = soup.find('div', id='lInfoViewItemInfoWrap')
            if info_wrap_for_stock:
                # 모든 라벨 찾아서 재고/수량 관련 확인
                all_labels = info_wrap_for_stock.find_all('label', class_='lTblCellLabel')
                for label in all_labels:
                    label_text = label.get_text(strip=True)
                    # '구매수량'과 구분: '재고수량' 또는 '재고'와 '수량'이 함께 있는 라벨만
                    if '재고수량' in label_text or ('재고' in label_text and '수량' in label_text):
                        stock_row = label.find_parent('div', class_='lTblRow')
                        if stock_row:
                            stock_cell = stock_row.find('div', class_='lTblCell')
                            if stock_cell:
                                stock_text = stock_cell.get_text(strip=True)
                                stock_text_clean = stock_text.replace(',', '').replace('개', '').strip()
                                stock_match = re.search(r'(\d+)', stock_text_clean)
                                if stock_match:
                                    stock_quantity = int(stock_match.group(1))
                                    print(f"[상세 크롤링] 재고수량 추출 (라벨): {stock_quantity}")
                                    break
        
        # 방법 3: 일반적인 방법
        if stock_quantity is None:
            stock_elem = soup.find('span', class_='stock') or \
                        soup.find('div', class_='stockInfo') or \
                        soup.find('span', string=re.compile(r'재고'))
            if stock_elem:
                stock_text = stock_elem.get_text()
                stock_text_clean = stock_text.replace(',', '').replace('개', '').strip()
                stock_match = re.search(r'(\d+)', stock_text_clean)
                if stock_match:
                    stock_quantity = int(stock_match.group(1))
                    print(f"[상세 크롤링] 재고수량 추출 (일반): {stock_quantity}")
        
        if stock_quantity is None:
            print(f"[상세 크롤링] 재고수량 추출 실패")
        
        # 원산지 (도매꾹 특화: #lInfoViewItemInfoWrap 내에서 찾기)
        origin = ''
        info_wrap_for_origin = soup.find('div', id='lInfoViewItemInfoWrap')
        if info_wrap_for_origin:
            origin_label = info_wrap_for_origin.find('label', string=re.compile(r'원산지'))
            if origin_label:
                origin_row = origin_label.find_parent('div', class_='lTblRow')
                if origin_row:
                    origin_cell = origin_row.find('div', class_='lTblCell')
                    if origin_cell:
                        origin = origin_cell.get_text(strip=True)
        
        # 일반적인 방법도 시도
        if not origin:
            origin_elem = soup.find('td', string=re.compile(r'원산지')) or \
                         soup.find('th', string=re.compile(r'원산지'))
            if origin_elem:
                origin_row = origin_elem.find_parent('tr')
                if origin_row:
                    origin_cell = origin_row.find('td')
                    if origin_cell:
                        origin = origin_cell.get_text(strip=True)
        
        # 모델명/제조사 (도매꾹 상품정보 테이블 #lInfoViewItemInfoWrap, 원산지와 동일 방식)
        model_name = ''
        manufacturer = ''
        if info_wrap_for_origin:
            for label_pattern, var_ref in [(r'모델명', 'model_name'), (r'제조사', 'manufacturer')]:
                lbl = info_wrap_for_origin.find('label', string=re.compile(label_pattern))
                if lbl:
                    row = lbl.find_parent('div', class_='lTblRow')
                    if row:
                        cell = row.find('div', class_='lTblCell')
                        if cell:
                            val = cell.get_text(strip=True)
                            if label_pattern == r'모델명':
                                model_name = val
                            else:
                                manufacturer = val
            if model_name:
                print(f"[상세 크롤링] 모델명 추출: {model_name}")
            if manufacturer:
                print(f"[상세 크롤링] 제조사 추출: {manufacturer}")
        
        # 옵션정보 - XPath: //*[@id="lPayInfoBody"]/table/tbody/tr/td/div[1]/div/div/div[2]
        option_info = []
        # 방법 1: XPath 기반 - #lPayInfoBody > table > tbody > tr > td > div[1] > div > div > div[2]
        pay_info_body = soup.find('div', id='lPayInfoBody')
        print(f"[상세 크롤링] #lPayInfoBody 찾기: {'발견' if pay_info_body else '실패'}")
        if pay_info_body:
            table = pay_info_body.find('table')
            print(f"[상세 크롤링] #lPayInfoBody 내 table 찾기: {'발견' if table else '실패'}")
            if table:
                tbody = table.find('tbody')
                print(f"[상세 크롤링] table 내 tbody 찾기: {'발견' if tbody else '실패'}")
                # tbody가 있으면 tbody에서, 없으면 table에서 직접 tr 찾기
                tr = None
                if tbody:
                    tr = tbody.find('tr')
                    print(f"[상세 크롤링] tbody 내 tr 찾기: {'발견' if tr else '실패'}")
                else:
                    # tbody가 없으면 table에서 직접 tr 찾기
                    tr = table.find('tr')
                    print(f"[상세 크롤링] table 내 tr 찾기 (tbody 없음): {'발견' if tr else '실패'}")
                
                if tr:
                    td = tr.find('td')
                    print(f"[상세 크롤링] tr 내 td 찾기: {'발견' if td else '실패'}")
                    if td:
                        # div[1] 찾기
                        divs = td.find_all('div', recursive=False)
                        print(f"[상세 크롤링] td 내 div 개수: {len(divs)}")
                        if len(divs) >= 1:
                            first_div = divs[0]  # div[1] (0-based index)
                            
                            # div[1]과 div[2] 모두 확인
                            second_div = None
                            if len(divs) >= 2:
                                second_div = divs[1]  # div[2] (0-based index)
                                second_div_html = str(second_div)[:500]
                                print(f"[상세 크롤링] div[2] HTML 샘플: {second_div_html}...")
                            
                            # 방법 1: XPath 구조대로 찾기 (div[1]/div/div/div[2])
                            # 첫 번째 div 내부의 div들 찾기 (직접 자식)
                            nested_divs = first_div.find_all('div', recursive=False)
                            print(f"[상세 크롤링] div[1] 내부 div 개수 (직접 자식): {len(nested_divs)}")
                            
                            target_div = None
                            ul_menu = None
                            
                            if len(nested_divs) >= 1:
                                # 두 번째 레벨 div
                                second_level = nested_divs[0]
                                third_level_divs = second_level.find_all('div', recursive=False)
                                print(f"[상세 크롤링] 두 번째 레벨 div 내부 div 개수: {len(third_level_divs)}")
                                if len(third_level_divs) >= 2:
                                    target_div = third_level_divs[1]  # div[2] (0-based index)
                                    print(f"[상세 크롤링] 옵션정보 target_div 발견 (XPath 구조)")
                            
                            # 방법 2: div[2]에서 직접 ul.pSelectUIMenu 찾기
                            if second_div and not ul_menu:
                                second_div_uls = second_div.find_all('ul', recursive=True)
                                print(f"[상세 크롤링] div[2] 내부 ul 개수: {len(second_div_uls)}")
                                for idx, ul in enumerate(second_div_uls):
                                    ul_classes = ul.get('class', [])
                                    print(f"[상세 크롤링] div[2] 내부 ul[{idx}] 클래스: {ul_classes}")
                                    if ul_classes and 'pSelectUIMenu' in ul_classes:
                                        ul_menu = ul
                                        print(f"[상세 크롤링] div[2] 내부에서 ul.pSelectUIMenu 발견")
                                        break
                            
                            # 방법 3: div[1] 내부에서 직접 ul.pSelectUIMenu 찾기 (재귀적)
                            if not ul_menu:
                                # div[1] 내부 HTML 샘플 출력 (디버깅)
                                first_div_html = str(first_div)[:500]
                                print(f"[상세 크롤링] div[1] HTML 샘플: {first_div_html}...")
                                
                                # div[1] 내부의 모든 ul 찾기
                                all_uls_in_first = first_div.find_all('ul', recursive=True)
                                print(f"[상세 크롤링] div[1] 내부 ul 개수: {len(all_uls_in_first)}")
                                for idx, ul in enumerate(all_uls_in_first):
                                    ul_classes = ul.get('class', [])
                                    print(f"[상세 크롤링] div[1] 내부 ul[{idx}] 클래스: {ul_classes}")
                                    if ul_classes and 'pSelectUIMenu' in ul_classes:
                                        ul_menu = ul
                                        print(f"[상세 크롤링] div[1] 내부에서 ul.pSelectUIMenu 직접 발견")
                                        break
                                
                                # 여러 방법으로 ul.pSelectUIMenu 찾기
                                if not ul_menu:
                                    ul_menu = first_div.find('ul', class_='pSelectUIMenu')
                                if not ul_menu:
                                    ul_menu = first_div.find('ul', class_=['pSelectUIMenu'])
                                if not ul_menu:
                                    ul_menu = first_div.find('ul', class_=lambda x: x and 'pSelectUIMenu' in x)
                            
                            # 방법 4: target_div가 있으면 그 안에서 찾기
                            if target_div and not ul_menu:
                                ul_menu = target_div.find('ul', class_='pSelectUIMenu')
                                if not ul_menu:
                                    ul_menu = target_div.find('ul', class_=['pSelectUIMenu'])
                                if not ul_menu:
                                    ul_menu = target_div.find('ul', class_=lambda x: x and 'pSelectUIMenu' in x)
                                if not ul_menu:
                                    # target_div 내부의 모든 ul 찾기
                                    all_uls_in_target = target_div.find_all('ul')
                                    for ul in all_uls_in_target:
                                        ul_classes = ul.get('class', [])
                                        if ul_classes and 'pSelectUIMenu' in ul_classes:
                                            ul_menu = ul
                                            break
                            
                            # 방법 5: 전체 td 내에서 ul.pSelectUIMenu 찾기 (최후의 수단)
                            if not ul_menu:
                                td_uls = td.find_all('ul', recursive=True)
                                print(f"[상세 크롤링] td 내부 전체 ul 개수: {len(td_uls)}")
                                for idx, ul in enumerate(td_uls):
                                    ul_classes = ul.get('class', [])
                                    if idx < 5:  # 처음 5개만 출력
                                        print(f"[상세 크롤링] td 내부 ul[{idx}] 클래스: {ul_classes}")
                                    if ul_classes and 'pSelectUIMenu' in ul_classes:
                                        ul_menu = ul
                                        print(f"[상세 크롤링] td 내부 전체에서 ul.pSelectUIMenu 발견")
                                        break
                            
                            print(f"[상세 크롤링] ul.pSelectUIMenu 찾기: {'발견' if ul_menu else '실패'}")
                            if ul_menu:
                                print(f"[상세 크롤링] ul.pSelectUIMenu 발견")
                                lis = ul_menu.find_all('li', recursive=False)
                                print(f"[상세 크롤링] ul.pSelectUIMenu 내 li 개수: {len(lis)}")
                                for li in lis:
                                    # data-val 속성에서 옵션 값 가져오기
                                    li_value = li.get('data-val', '')
                                    li_idx = li.get('data-idx', '')
                                    
                                    # button.pSelectUIBtn 찾기
                                    button = li.find('button', class_='pSelectUIBtn')
                                    if button:
                                        # label 태그 찾기 (재고 정보)
                                        label = button.find('label')
                                        label_text = ''
                                        stock_quantity = None
                                        
                                        if label:
                                            label_text = label.get_text(strip=True)
                                            # 재고 수량 추출 (예: "(99,282개)" -> 99282)
                                            stock_match = re.search(r'\(([\d,]+)개\)', label_text)
                                            if stock_match:
                                                stock_str = stock_match.group(1).replace(',', '')
                                                try:
                                                    stock_quantity = int(stock_str)
                                                except:
                                                    pass
                                            else:
                                                # "개" 없이 숫자만 있는 경우도 시도
                                                stock_match = re.search(r'\(([\d,]+)\)', label_text)
                                                if stock_match:
                                                    stock_str = stock_match.group(1).replace(',', '')
                                                    try:
                                                        stock_quantity = int(stock_str)
                                                    except:
                                                        pass
                                        
                                        # 옵션명: button의 전체 텍스트에서 label 제거
                                        button_text = button.get_text(strip=True)
                                        if label_text:
                                            option_name = button_text.replace(label_text, '').strip()
                                        else:
                                            option_name = button_text
                                        
                                        if option_name and option_name != '선택' and option_name != '옵션선택':
                                            # SNS 공유 옵션 제외
                                            exclude_keywords = ['페이스북', '트위터', '밴드', '네이버', '카카오톡', '공유', 'share', 'sns']
                                            if not any(keyword in option_name for keyword in exclude_keywords):
                                                option_data = {
                                                    'value': li_value or option_name,
                                                    'text': option_name,
                                                    'idx': li_idx
                                                }
                                                if stock_quantity is not None:
                                                    option_data['stock'] = stock_quantity
                                                option_info.append(option_data)
                                                print(f"[상세 크롤링] 옵션 발견 (XPath-ul-li): {option_name} (재고: {stock_quantity})")
                            else:
                                # ul.pSelectUIMenu가 없으면 일반 ul > li 구조 시도
                                if target_div:
                                    uls = target_div.find_all('ul', recursive=True)
                                    for ul in uls:
                                        lis = ul.find_all('li', recursive=True)
                                        for li in lis:
                                            li_text = li.get_text(strip=True)
                                            if li_text and li_text != '선택' and li_text != '옵션선택':
                                                # SNS 공유 옵션 제외
                                                exclude_keywords = ['페이스북', '트위터', '밴드', '네이버', '카카오톡', '공유', 'share', 'sns']
                                                if not any(keyword in li_text for keyword in exclude_keywords):
                                                    li_value = li.get('data-val') or li.get('data-value') or li.get('value') or li_text
                                                    option_info.append({
                                                        'value': li_value,
                                                        'text': li_text
                                                    })
                                                    print(f"[상세 크롤링] 옵션 발견 (XPath-ul-li-일반): {li_text}")
                                    # select > option 구조
                                    if not option_info:
                                        selects = target_div.find_all('select', recursive=True)
                                        for select in selects:
                                            options = select.find_all('option')
                                            for opt in options:
                                                opt_value = opt.get('value', '')
                                                opt_text = opt.get_text(strip=True)
                                                if opt_value and opt_value != '' and opt_text and opt_text != '선택' and opt_text != '옵션선택':
                                                    option_info.append({
                                                        'value': opt_value,
                                                        'text': opt_text
                                                    })
                                                    print(f"[상세 크롤링] 옵션 발견 (XPath-select): {opt_text}")
        
        # 방법 2: ul.pSelectUIMenu 직접 찾기 (XPath 실패 시 대비)
        if not option_info:
            # 전체 페이지에서 ul.pSelectUIMenu 찾기
            all_uls = soup.find_all('ul')
            pselect_uls = [ul for ul in all_uls if 'pSelectUIMenu' in str(ul.get('class', []))]
            print(f"[상세 크롤링] 전체 페이지에서 ul.pSelectUIMenu 찾기: {len(pselect_uls)}개 발견")
            
            # 여러 방법으로 ul.pSelectUIMenu 찾기
            ul_menu = soup.find('ul', class_='pSelectUIMenu')
            if not ul_menu:
                # class를 리스트로 찾기
                ul_menu = soup.find('ul', class_=['pSelectUIMenu'])
            if not ul_menu:
                # lambda 함수로 찾기
                ul_menu = soup.find('ul', class_=lambda x: x and 'pSelectUIMenu' in x)
            if not ul_menu and pselect_uls:
                # 직접 찾은 리스트에서 첫 번째 사용
                ul_menu = pselect_uls[0]
            
            print(f"[상세 크롤링] ul.pSelectUIMenu 직접 찾기: {'발견' if ul_menu else '실패'}")
            if ul_menu:
                print(f"[상세 크롤링] ul.pSelectUIMenu 직접 발견")
                lis = ul_menu.find_all('li', recursive=False)
                for li in lis:
                    # data-val 속성에서 옵션 값 가져오기
                    li_value = li.get('data-val', '')
                    li_idx = li.get('data-idx', '')
                    
                    # button.pSelectUIBtn 찾기
                    button = li.find('button', class_='pSelectUIBtn')
                    if button:
                        # label 태그 찾기 (재고 정보)
                        label = button.find('label')
                        label_text = ''
                        stock_quantity = None
                        
                        if label:
                            label_text = label.get_text(strip=True)
                            # 재고 수량 추출 (예: "(99,282개)" -> 99282)
                            stock_match = re.search(r'\(([\d,]+)개\)', label_text)
                            if stock_match:
                                stock_str = stock_match.group(1).replace(',', '')
                                try:
                                    stock_quantity = int(stock_str)
                                except:
                                    pass
                            else:
                                # "개" 없이 숫자만 있는 경우도 시도
                                stock_match = re.search(r'\(([\d,]+)\)', label_text)
                                if stock_match:
                                    stock_str = stock_match.group(1).replace(',', '')
                                    try:
                                        stock_quantity = int(stock_str)
                                    except:
                                        pass
                        
                        # 옵션명: button의 전체 텍스트에서 label 제거
                        button_text = button.get_text(strip=True)
                        if label_text:
                            option_name = button_text.replace(label_text, '').strip()
                        else:
                            option_name = button_text
                        
                        if option_name and option_name != '선택' and option_name != '옵션선택':
                            # SNS 공유 옵션 제외
                            exclude_keywords = ['페이스북', '트위터', '밴드', '네이버', '카카오톡', '공유', 'share', 'sns']
                            if not any(keyword in option_name for keyword in exclude_keywords):
                                option_data = {
                                    'value': li_value or option_name,
                                    'text': option_name,
                                    'idx': li_idx
                                }
                                if stock_quantity is not None:
                                    option_data['stock'] = stock_quantity
                                option_info.append(option_data)
                                print(f"[상세 크롤링] 옵션 발견 (직접-ul-li): {option_name} (재고: {stock_quantity})")
        
        # 방법 3: select 태그 찾기 (전체 페이지)
        if not option_info:
            option_selects = soup.find_all('select')
            print(f"[상세 크롤링] select 태그 개수: {len(option_selects)}")
            for select in option_selects:
                select_name = select.get('name', '')
                select_id = select.get('id', '')
                print(f"[상세 크롤링] select 발견: name={select_name}, id={select_id}")
                options = select.find_all('option')
                for opt in options:
                    opt_value = opt.get('value', '')
                    opt_text = opt.get_text(strip=True)
                    if opt_value and opt_value != '' and opt_text and opt_text != '선택' and opt_text != '옵션선택':
                        option_info.append({
                            'value': opt_value,
                            'text': opt_text
                        })
                        print(f"[상세 크롤링] 옵션 발견 (select): {opt_text} (value={opt_value})")
        
        # 방법 4: optionList 클래스 찾기
        if not option_info:
            option_list = soup.find('div', class_='optionList') or \
                         soup.find('ul', class_='optionList') or \
                         soup.find('div', id='optionList')
            if option_list:
                print(f"[상세 크롤링] optionList 발견")
                options = option_list.find_all('option') or option_list.find_all('li')
                for opt in options:
                    opt_value = opt.get('value', '') or opt.get('data-value', '')
                    opt_text = opt.get_text(strip=True)
                    if opt_text and opt_text != '선택' and opt_text != '옵션선택':
                        option_info.append({
                            'value': opt_value or opt_text,
                            'text': opt_text
                        })
        
        # 방법 5: input[type="radio"] 또는 checkbox 찾기
        if not option_info:
            option_inputs = soup.find_all('input', type=['radio', 'checkbox'])
            print(f"[상세 크롤링] input[radio/checkbox] 개수: {len(option_inputs)}")
            for inp in option_inputs:
                inp_value = inp.get('value', '')
                inp_name = inp.get('name', '')
                # 라벨 찾기
                inp_id = inp.get('id', '')
                if inp_id:
                    label = soup.find('label', {'for': inp_id})
                    if label:
                        label_text = label.get_text(strip=True)
                        if label_text and label_text != '선택':
                            option_info.append({
                                'value': inp_value or label_text,
                                'text': label_text,
                                'name': inp_name
                            })
                            print(f"[상세 크롤링] 옵션 발견 (input): {label_text}")
        
        # 방법 6: 팝업 페이지에서 옵션 정보 추출 (우선 시도)
        if not option_info:
            print(f"[상세 크롤링] 팝업 페이지에서 옵션 정보 추출 시도")
            try:
                # 상품 URL에서 상품 번호 추출
                # 예: https://domeggook.com/12088597 -> 12088597
                product_no = None
                url_match = re.search(r'/(\d+)(?:\?|$)', product_url)
                if url_match:
                    product_no = url_match.group(1)
                
                if product_no:
                    popup_url = f"https://domeggook.com/main/popup/item/popup_itemOptionView.php?no={product_no}&market=dome"
                    print(f"[상세 크롤링] 팝업 페이지 URL: {popup_url}")
                    
                    if session:
                        popup_response = session.get(popup_url, headers=headers, timeout=10)
                    else:
                        popup_response = requests.get(popup_url, headers=headers, timeout=10)
                    popup_response.encoding = 'euc-kr'
                    
                    if popup_response.status_code == 200:
                        popup_soup = BeautifulSoup(popup_response.text, 'html.parser')
                        
                        # tbody 내의 tr 태그에서 직접 파싱
                        tbody = popup_soup.find('tbody')
                        if tbody:
                            rows = tbody.find_all('tr')
                            for row in rows:
                                cells = row.find_all('td')
                                if len(cells) >= 4:
                                    option_code = cells[0].get_text(strip=True)
                                    option_name = cells[1].get_text(strip=True)
                                    price_text = cells[2].get_text(strip=True)
                                    stock_text = cells[3].get_text(strip=True)
                                    
                                    # 옵션코드가 유효한지 확인
                                    if option_code and option_name and option_code.strip():
                                        # 재고 수량 추출
                                        stock_quantity = None
                                        if stock_text:
                                            # "1,951개" 형식에서 숫자 추출
                                            stock_match = re.search(r'([\d,]+)', stock_text.replace('개', '').replace(' ', ''))
                                            if stock_match:
                                                try:
                                                    stock_quantity = int(stock_match.group(1).replace(',', ''))
                                                except:
                                                    pass
                                        
                                        # 옵션 추가 금액 추출 (예: "3,780원 (+2,030원)" -> 2030)
                                        additional_price = None
                                        if price_text:
                                            # "(+2,030원)" 형식에서 숫자 추출
                                            additional_match = re.search(r'\(\+([\d,]+)원\)', price_text)
                                            if additional_match:
                                                try:
                                                    additional_price = int(additional_match.group(1).replace(',', ''))
                                                except:
                                                    pass
                                        
                                        option_data = {
                                            'value': option_code,
                                            'text': option_name,
                                            'idx': option_code
                                        }
                                        if stock_quantity is not None:
                                            option_data['stock'] = stock_quantity
                                        if additional_price is not None:
                                            option_data['additional_price'] = additional_price
                                        
                                        option_info.append(option_data)
                                        print(f"[상세 크롤링] 팝업 페이지 옵션 발견: {option_name} (재고: {stock_quantity}, 추가금액: {additional_price})")
                        
                        if option_info:
                            print(f"[상세 크롤링] 팝업 페이지에서 옵션정보 추출: {len(option_info)}개")
                    else:
                        print(f"[상세 크롤링] 팝업 페이지 HTTP 오류: {popup_response.status_code}")
                else:
                    print(f"[상세 크롤링] 상품 번호를 추출할 수 없음: {product_url}")
            except Exception as e:
                print(f"[상세 크롤링] 팝업 페이지 크롤링 오류: {str(e)}")
        
        # 방법 7: Playwright를 사용한 동적 크롤링 (옵션 정보가 JavaScript로 로드되는 경우) - 비활성화
        # 팝업 페이지에서 옵션을 찾지 못한 경우에만 사용 (거의 사용하지 않음)
        if False and not option_info and PLAYWRIGHT_AVAILABLE:
            print(f"[상세 크롤링] Playwright를 사용한 동적 크롤링 시도")
            try:
                # 별도 스레드에서 Playwright 실행 (asyncio 루프와 충돌 방지)
                def run_playwright(url):
                    """별도 스레드에서 Playwright 실행 - 동적 옵션 조합 수집"""
                    result = {'option_combinations': [], 'html': None, 'error': None}
                    try:
                        with sync_playwright() as p:
                            browser = p.chromium.launch(headless=True)
                            page = browser.new_page()
                            page.goto(url, wait_until='networkidle', timeout=30000)
                            
                            # ul.pSelectUIMenu가 나타날 때까지 대기
                            try:
                                page.wait_for_selector('ul.pSelectUIMenu', timeout=5000)
                                print(f"[상세 크롤링] Playwright: ul.pSelectUIMenu 발견")
                            except:
                                print(f"[상세 크롤링] Playwright: ul.pSelectUIMenu 대기 시간 초과")
                            
                            # pOptSelectList 찾기
                            opt_select_list = page.query_selector('div.pOptSelectList')
                            if not opt_select_list:
                                # pOptSelectList가 없으면 HTML만 반환
                                result['html'] = page.content()
                                browser.close()
                                return result
                            
                            # 첫 번째 옵션 그룹 찾기
                            first_group = opt_select_list.query_selector('div.pSelectUI:first-child')
                            if not first_group:
                                result['html'] = page.content()
                                browser.close()
                                return result
                            
                            # 첫 번째 옵션 그룹의 모든 옵션 찾기 (비활성화 제외)
                            first_options = first_group.query_selector_all('ul.pSelectUIMenu > li:not(.pDisabled)')
                            print(f"[상세 크롤링] Playwright: 첫 번째 옵션 그룹 옵션 수: {len(first_options)}")
                            
                            if len(first_options) == 0:
                                result['html'] = page.content()
                                browser.close()
                                return result
                            
                            # 두 번째 옵션 그룹 확인
                            second_group = opt_select_list.query_selector('div.pSelectUI:nth-child(2)')
                            has_second_group = second_group is not None
                            
                            if has_second_group:
                                # 두 번째 옵션 그룹이 비활성화되어 있는지 확인
                                second_group_classes = second_group.get_attribute('class') or ''
                                is_second_disabled = 'pDisabled' in second_group_classes
                                
                                if is_second_disabled:
                                    # 두 번째 옵션이 비활성화되어 있으면, 첫 번째 옵션을 클릭하여 활성화
                                    print(f"[상세 크롤링] Playwright: 두 번째 옵션 그룹이 비활성화됨, 동적 옵션 수집 시작")
                                    
                                    # 각 첫 번째 옵션을 클릭하고 두 번째 옵션 확인
                                    for first_idx, first_li in enumerate(first_options):
                                        try:
                                            # 페이지 새로고침하여 깨끗한 상태에서 시작 (첫 번째 옵션 제외)
                                            if first_idx > 0:
                                                page.reload(wait_until='networkidle', timeout=30000)
                                                page.wait_for_selector('ul.pSelectUIMenu', timeout=5000)
                                                opt_select_list = page.query_selector('div.pOptSelectList')
                                                if not opt_select_list:
                                                    continue
                                                first_group = opt_select_list.query_selector('div.pSelectUI:first-child')
                                                if not first_group:
                                                    continue
                                                first_options_reload = first_group.query_selector_all('ul.pSelectUIMenu > li:not(.pDisabled)')
                                                if first_idx < len(first_options_reload):
                                                    first_li = first_options_reload[first_idx]
                                                else:
                                                    continue
                                            
                                            # 첫 번째 옵션 정보 추출
                                            first_button = first_li.query_selector('button.pSelectUIBtn')
                                            if not first_button:
                                                continue
                                            
                                            first_text = first_button.inner_text().strip()
                                            first_value = first_li.get_attribute('data-val') or ''
                                            first_idx_val = first_li.get_attribute('data-idx') or ''
                                            
                                            if not first_text or first_text == '선택' or first_text == '옵션선택':
                                                continue
                                            
                                            # 첫 번째 옵션 클릭
                                            first_button.click()
                                            page.wait_for_timeout(1500)  # 옵션 변경 대기 (AJAX 요청 대기)
                                            
                                            # opt_select_list 다시 찾기 (상태 변경 후)
                                            opt_select_list = page.query_selector('div.pOptSelectList')
                                            if not opt_select_list:
                                                continue
                                            
                                            # 두 번째 옵션 그룹 다시 찾기
                                            second_group = opt_select_list.query_selector('div.pSelectUI:nth-child(2)')
                                            if second_group:
                                                # 비활성화 상태 확인
                                                second_group_classes = second_group.get_attribute('class') or ''
                                                is_still_disabled = 'pDisabled' in second_group_classes
                                                
                                                if not is_still_disabled:
                                                    # 두 번째 옵션 그룹이 활성화됨
                                                    second_options = second_group.query_selector_all('ul.pSelectUIMenu > li:not(.pDisabled)')
                                                    
                                                    for second_li in second_options:
                                                        second_button = second_li.query_selector('button.pSelectUIBtn')
                                                        if not second_button:
                                                            continue
                                                        
                                                        second_text = second_button.inner_text().strip()
                                                        second_value = second_li.get_attribute('data-val') or ''
                                                        second_idx_val = second_li.get_attribute('data-idx') or ''
                                                        
                                                        if not second_text or second_text == '선택' or second_text == '옵션선택':
                                                            continue
                                                        
                                                        # 재고 정보 추출 (여러 방법 시도)
                                                        stock_quantity = None
                                                        
                                                        # 방법 1: button 내부의 label에서 찾기
                                                        second_label = second_button.query_selector('label')
                                                        if second_label:
                                                            label_text = second_label.inner_text().strip()
                                                            # "(99,282개)" 형식
                                                            stock_match = re.search(r'\(([\d,]+)개\)', label_text)
                                                            if stock_match:
                                                                try:
                                                                    stock_quantity = int(stock_match.group(1).replace(',', ''))
                                                                except:
                                                                    pass
                                                            else:
                                                                # "(99,282)" 형식
                                                                stock_match = re.search(r'\(([\d,]+)\)', label_text)
                                                                if stock_match:
                                                                    try:
                                                                        stock_quantity = int(stock_match.group(1).replace(',', ''))
                                                                    except:
                                                                        pass
                                                        
                                                        # 방법 2: li 요소 내부의 모든 label에서 찾기
                                                        if stock_quantity is None:
                                                            all_labels = second_li.query_selector_all('label')
                                                            for label in all_labels:
                                                                label_text = label.inner_text().strip()
                                                                stock_match = re.search(r'\(([\d,]+)개\)', label_text)
                                                                if stock_match:
                                                                    try:
                                                                        stock_quantity = int(stock_match.group(1).replace(',', ''))
                                                                        break
                                                                    except:
                                                                        pass
                                                        
                                                        # 방법 3: button 텍스트 자체에서 찾기
                                                        if stock_quantity is None:
                                                            button_full_text = second_button.inner_text().strip()
                                                            stock_match = re.search(r'\(([\d,]+)개\)', button_full_text)
                                                            if stock_match:
                                                                try:
                                                                    stock_quantity = int(stock_match.group(1).replace(',', ''))
                                                                except:
                                                                    pass
                                                        
                                                        # 조합 생성
                                                        combination = {
                                                            'value': f"{first_value}_{second_value}",
                                                            'text': f"{first_text} / {second_text}",
                                                            'idx': f"{first_idx_val}_{second_idx_val}"
                                                        }
                                                        if stock_quantity is not None:
                                                            combination['stock'] = stock_quantity
                                                        
                                                        result['option_combinations'].append(combination)
                                                        print(f"[상세 크롤링] Playwright: 동적 옵션 조합 발견: {combination['text']} (재고: {stock_quantity})")
                                                else:
                                                    # 여전히 비활성화되어 있으면 첫 번째 옵션만 저장
                                                    combination = {
                                                        'value': first_value,
                                                        'text': first_text,
                                                        'idx': first_idx_val
                                                    }
                                                    result['option_combinations'].append(combination)
                                                    print(f"[상세 크롤링] Playwright: 단일 옵션 발견: {combination['text']}")
                                            else:
                                                # 두 번째 옵션 그룹이 없으면 첫 번째 옵션만 저장
                                                combination = {
                                                    'value': first_value,
                                                    'text': first_text,
                                                    'idx': first_idx_val
                                                }
                                                result['option_combinations'].append(combination)
                                                print(f"[상세 크롤링] Playwright: 단일 옵션 발견: {combination['text']}")
                                        
                                        except Exception as e:
                                            print(f"[상세 크롤링] Playwright: 첫 번째 옵션 {first_idx} 처리 중 오류: {str(e)}")
                                            continue
                                    
                                    # 동적 옵션 조합을 찾았으면 반환
                                    if result['option_combinations']:
                                        browser.close()
                                        return result
                            
                            # 동적 옵션 조합을 찾지 못한 경우, HTML로 fallback
                            result['html'] = page.content()
                            browser.close()
                    except Exception as e:
                        result['error'] = str(e)
                    return result
                
                # ThreadPoolExecutor를 사용하여 별도 스레드에서 실행
                with ThreadPoolExecutor(max_workers=1) as executor:
                    future = executor.submit(run_playwright, product_url)
                    playwright_result = future.result(timeout=60)  # 최대 60초 대기
                
                if playwright_result['error']:
                    print(f"[상세 크롤링] Playwright 오류: {playwright_result['error']}")
                elif playwright_result.get('option_combinations'):
                    # 동적 옵션 조합이 수집된 경우
                    option_info.extend(playwright_result['option_combinations'])
                    print(f"[상세 크롤링] Playwright: 동적 옵션 조합 {len(playwright_result['option_combinations'])}개 수집 완료")
                elif playwright_result.get('html'):
                    # BeautifulSoup으로 파싱
                    dynamic_soup = BeautifulSoup(playwright_result['html'], 'html.parser')
                    
                    # pOptSelectList 내부의 pSelectUI를 기준으로 옵션 그룹 찾기
                    # 이렇게 하면 실제 옵션 그룹만 찾을 수 있음
                    opt_select_list = dynamic_soup.find('div', class_='pOptSelectList')
                    if not opt_select_list:
                        opt_select_list = dynamic_soup.find('div', class_=lambda x: x and 'pOptSelectList' in str(x))
                    
                    option_groups = []
                    
                    if opt_select_list:
                        # pOptSelectList 내부의 모든 pSelectUI 찾기
                        p_select_uis = opt_select_list.find_all('div', class_='pSelectUI')
                        if not p_select_uis:
                            p_select_uis = opt_select_list.find_all('div', class_=lambda x: x and 'pSelectUI' in str(x))
                        
                        print(f"[상세 크롤링] Playwright: pOptSelectList 내 pSelectUI 발견: {len(p_select_uis)}개 그룹")
                        
                        # 각 pSelectUI 내부의 ul.pSelectUIMenu 찾기
                        for group_idx, p_select_ui in enumerate(p_select_uis):
                            ul_menu = p_select_ui.find('ul', class_='pSelectUIMenu')
                            if not ul_menu:
                                ul_menu = p_select_ui.find('ul', class_=['pSelectUIMenu'])
                            if not ul_menu:
                                ul_menu = p_select_ui.find('ul', class_=lambda x: x and 'pSelectUIMenu' in str(x))
                            
                            if not ul_menu:
                                continue
                            
                            # 각 옵션 그룹의 옵션들을 수집
                            group_options = []
                            lis = ul_menu.find_all('li', recursive=False)
                            print(f"[상세 크롤링] Playwright: 옵션 그룹 {group_idx + 1} 내 li 개수: {len(lis)}")
                            
                            for li in lis:
                                # pDisabled 클래스가 있는 옵션은 제외 (판매종료)
                                if 'pDisabled' in li.get('class', []):
                                    print(f"[상세 크롤링] 옵션 그룹 {group_idx + 1} 비활성화 옵션 제외")
                                    continue
                                
                                # data-val 속성에서 옵션 값 가져오기
                                li_value = li.get('data-val', '')
                                li_idx = li.get('data-idx', '')
                                
                                # button.pSelectUIBtn 찾기
                                button = li.find('button', class_='pSelectUIBtn')
                                if button:
                                    # label 태그 찾기 (재고 정보) - 여러 방법 시도
                                    label = button.find('label')
                                    label_text = ''
                                    stock_quantity = None
                                    
                                    # 방법 1: button 내부의 label에서 찾기
                                    if label:
                                        label_text = label.get_text(strip=True)
                                        # 재고 수량 추출 (예: "(99,282개)" -> 99282)
                                        stock_match = re.search(r'\(([\d,]+)개\)', label_text)
                                        if stock_match:
                                            stock_str = stock_match.group(1).replace(',', '')
                                            try:
                                                stock_quantity = int(stock_str)
                                            except:
                                                pass
                                        else:
                                            # "개" 없이 숫자만 있는 경우도 시도
                                            stock_match = re.search(r'\(([\d,]+)\)', label_text)
                                            if stock_match:
                                                stock_str = stock_match.group(1).replace(',', '')
                                                try:
                                                    stock_quantity = int(stock_str)
                                                except:
                                                    pass
                                    
                                    # 방법 2: li 요소 내부의 모든 label에서 찾기
                                    if stock_quantity is None:
                                        all_labels = li.find_all('label')
                                        for lbl in all_labels:
                                            lbl_text = lbl.get_text(strip=True)
                                            stock_match = re.search(r'\(([\d,]+)개\)', lbl_text)
                                            if stock_match:
                                                stock_str = stock_match.group(1).replace(',', '')
                                                try:
                                                    stock_quantity = int(stock_str)
                                                    if not label_text:
                                                        label_text = lbl_text
                                                    break
                                                except:
                                                    pass
                                    
                                    # 방법 3: button 텍스트 자체에서 찾기
                                    if stock_quantity is None:
                                        button_full_text = button.get_text(strip=True)
                                        stock_match = re.search(r'\(([\d,]+)개\)', button_full_text)
                                        if stock_match:
                                            stock_str = stock_match.group(1).replace(',', '')
                                            try:
                                                stock_quantity = int(stock_str)
                                            except:
                                                pass
                                    
                                    # 옵션명: button의 전체 텍스트에서 label 제거
                                    button_text = button.get_text(strip=True)
                                    if label_text:
                                        option_name = button_text.replace(label_text, '').strip()
                                    else:
                                        option_name = button_text
                                    
                                    if option_name and option_name != '선택' and option_name != '옵션선택':
                                        # SNS 공유 옵션 제외
                                        exclude_keywords = ['페이스북', '트위터', '밴드', '네이버', '카카오톡', '공유', 'share', 'sns']
                                        if not any(keyword in option_name for keyword in exclude_keywords):
                                            option_data = {
                                                'value': li_value or option_name,
                                                'text': option_name,
                                                'idx': li_idx
                                            }
                                            if stock_quantity is not None:
                                                option_data['stock'] = stock_quantity
                                            group_options.append(option_data)
                                            print(f"[상세 크롤링] 옵션 그룹 {group_idx + 1} 옵션: {option_name} (재고: {stock_quantity})")
                            
                            if group_options:
                                option_groups.append(group_options)
                        
                        # 모든 옵션 그룹의 조합 생성
                        if len(option_groups) == 1:
                            # 옵션 그룹이 1개인 경우: 그대로 사용
                            option_info.extend(option_groups[0])
                            print(f"[상세 크롤링] Playwright: 단일 옵션 그룹, {len(option_groups[0])}개 옵션 추가")
                        elif len(option_groups) > 1:
                            # 옵션 그룹이 2개 이상인 경우: 모든 조합 생성
                            print(f"[상세 크롤링] Playwright: {len(option_groups)}개 옵션 그룹 발견, 모든 조합 생성 중...")
                            for combination in itertools.product(*option_groups):
                                # 조합된 옵션 정보 생성
                                combined_texts = []
                                combined_values = []
                                combined_idxs = []
                                combined_stocks = []
                                
                                for opt in combination:
                                    combined_texts.append(opt['text'])
                                    combined_values.append(opt['value'])
                                    combined_idxs.append(opt['idx'])
                                    if 'stock' in opt:
                                        combined_stocks.append(opt['stock'])
                                
                                # 조합된 옵션 데이터
                                combined_option = {
                                    'value': '_'.join(combined_values),
                                    'text': ' / '.join(combined_texts),
                                    'idx': '_'.join(combined_idxs)
                                }
                                
                                # 재고가 모두 있는 경우, 최소값 사용 (또는 합계 사용 가능)
                                if combined_stocks and all(s is not None for s in combined_stocks):
                                    combined_option['stock'] = min(combined_stocks)  # 최소값 사용
                                
                                option_info.append(combined_option)
                                print(f"[상세 크롤링] 옵션 조합 생성: {combined_option['text']} (재고: {combined_option.get('stock', 'N/A')})")
                            
                            print(f"[상세 크롤링] Playwright: 총 {len(option_info)}개 옵션 조합 생성 완료")
                    else:
                        # pOptSelectList를 찾지 못한 경우: 직접 ul.pSelectUIMenu 찾기 (fallback)
                        print(f"[상세 크롤링] Playwright: pOptSelectList를 찾지 못함, 직접 ul.pSelectUIMenu 검색")
                        ul_menus = dynamic_soup.find_all('ul', class_='pSelectUIMenu')
                        if not ul_menus:
                            ul_menus = dynamic_soup.find_all('ul', class_=['pSelectUIMenu'])
                        if not ul_menus:
                            ul_menus = dynamic_soup.find_all('ul', class_=lambda x: x and 'pSelectUIMenu' in str(x))
                        
                        if ul_menus:
                            # 중복 제거: 같은 옵션 그룹이 여러 번 나타날 수 있으므로
                            # 각 ul_menu의 옵션들을 비교하여 고유한 그룹만 수집
                            seen_groups = []
                            unique_option_groups = []
                            
                            for ul_menu in ul_menus:
                                group_options = []
                                lis = ul_menu.find_all('li', recursive=False)
                                
                                for li in lis:
                                    if 'pDisabled' in li.get('class', []):
                                        continue
                                    
                                    li_value = li.get('data-val', '')
                                    button = li.find('button', class_='pSelectUIBtn')
                                    if button:
                                        label = button.find('label')
                                        label_text = label.get_text(strip=True) if label else ''
                                        button_text = button.get_text(strip=True)
                                        option_name = button_text.replace(label_text, '').strip() if label_text else button_text
                                        
                                        if option_name and option_name != '선택' and option_name != '옵션선택':
                                            exclude_keywords = ['페이스북', '트위터', '밴드', '네이버', '카카오톡', '공유', 'share', 'sns']
                                            if not any(keyword in option_name for keyword in exclude_keywords):
                                                stock_match = re.search(r'\(([\d,]+)개\)', label_text)
                                                stock_quantity = None
                                                if stock_match:
                                                    try:
                                                        stock_quantity = int(stock_match.group(1).replace(',', ''))
                                                    except:
                                                        pass
                                                
                                                option_data = {
                                                    'value': li_value or option_name,
                                                    'text': option_name,
                                                    'idx': li.get('data-idx', '')
                                                }
                                                if stock_quantity is not None:
                                                    option_data['stock'] = stock_quantity
                                                group_options.append(option_data)
                                
                                # 그룹의 옵션 값들을 정렬하여 고유성 확인
                                if group_options:
                                    group_signature = tuple(sorted([opt['value'] for opt in group_options]))
                                    if group_signature not in seen_groups:
                                        seen_groups.append(group_signature)
                                        unique_option_groups.append(group_options)
                            
                            # 고유한 옵션 그룹 처리
                            if len(unique_option_groups) == 1:
                                option_info.extend(unique_option_groups[0])
                                print(f"[상세 크롤링] Playwright: 단일 옵션 그룹 (fallback), {len(unique_option_groups[0])}개 옵션 추가")
                            elif len(unique_option_groups) > 1:
                                print(f"[상세 크롤링] Playwright: {len(unique_option_groups)}개 옵션 그룹 발견 (fallback), 모든 조합 생성 중...")
                                for combination in itertools.product(*unique_option_groups):
                                    combined_texts = [opt['text'] for opt in combination]
                                    combined_values = [opt['value'] for opt in combination]
                                    combined_idxs = [opt['idx'] for opt in combination]
                                    combined_stocks = [opt['stock'] for opt in combination if 'stock' in opt]
                                    
                                    combined_option = {
                                        'value': '_'.join(combined_values),
                                        'text': ' / '.join(combined_texts),
                                        'idx': '_'.join(combined_idxs)
                                    }
                                    
                                    if combined_stocks and all(s is not None for s in combined_stocks):
                                        combined_option['stock'] = min(combined_stocks)
                                    
                                    option_info.append(combined_option)
                                print(f"[상세 크롤링] Playwright: 총 {len(option_info)}개 옵션 조합 생성 완료 (fallback)")
                        else:
                            print(f"[상세 크롤링] Playwright: ul.pSelectUIMenu를 찾지 못함")
            except Exception as e:
                print(f"[상세 크롤링] Playwright 오류: {str(e)}")
        
        if option_info:
            print(f"[상세 크롤링] 옵션정보 추출: {len(option_info)}개")
            print(f"[상세 크롤링] 옵션정보 샘플: {option_info[:2] if len(option_info) > 0 else '없음'}")
        else:
            print(f"[상세 크롤링] 옵션정보 추출 실패")
        
        # 이미지 URL 목록 (다양한 셀렉터 시도)
        image_urls = []
        
        # 방법 0: #lInfoViewItemInfoWrap 및 #lInfoViewItemContents 내의 모든 이미지 추출 (도매꾹 특화)
        # 우선순위: 이 방법으로 이미지를 찾으면 다른 방법은 사용하지 않음
        
        # 디버깅: 실제 HTML에서 해당 ID가 있는지 확인
        all_divs_with_id = soup.find_all('div', id=True)
        found_ids = [div.get('id') for div in all_divs_with_id if 'InfoView' in div.get('id', '') or 'ItemInfo' in div.get('id', '') or 'ItemContents' in div.get('id', '')]
        if found_ids:
            print(f"[상세 크롤링] 발견된 관련 ID: {found_ids[:10]}")  # 최대 10개만 출력
        
        # 1. #lInfoViewItemInfoWrap 내 이미지 추출 (다양한 방법 시도)
        info_wrap = soup.find('div', id='lInfoViewItemInfoWrap')
        if not info_wrap:
            # 대소문자 구분 없이 찾기
            info_wrap = soup.find('div', id=lambda x: x and 'linfoviewiteminfowrap' in x.lower())
        if not info_wrap:
            # class로 찾기
            info_wrap = soup.find('div', class_=lambda x: x and 'lInfoViewItemInfoWrap' in str(x))
        
        if info_wrap:
            # 모든 이미지 태그 찾기 (직접 자식뿐만 아니라 모든 하위 요소 포함)
            imgs = info_wrap.find_all('img', recursive=True)
            print(f"[상세 크롤링] #lInfoViewItemInfoWrap 내 이미지 태그 발견: {len(imgs)}개")
            
            # table 내부의 이미지도 찾기 (사용자가 제공한 XPath 예시: table/tbody/tr/td/div/a/img)
            tables = info_wrap.find_all('table', recursive=True)
            for table in tables:
                table_imgs = table.find_all('img', recursive=True)
                if table_imgs:
                    print(f"[상세 크롤링] #lInfoViewItemInfoWrap 내 table에서 이미지 발견: {len(table_imgs)}개")
                    imgs.extend(table_imgs)
            
            # div 내부의 이미지도 찾기 (사용자가 제공한 XPath 예시: div/img)
            divs = info_wrap.find_all('div', recursive=True)
            for div in divs:
                div_imgs = div.find_all('img', recursive=True)
                if div_imgs:
                    # 직접 자식인지 확인
                    for div_img in div_imgs:
                        if div_img.parent == div:  # 직접 자식인 경우
                            if div_img not in imgs:
                                imgs.append(div_img)
                                print(f"[상세 크롤링] #lInfoViewItemInfoWrap 내 div의 직접 자식 이미지 발견")
            
            for img in imgs:
                img_src = img.get('src') or img.get('data-src') or img.get('data-original') or img.get('data-lazy')
                if img_src:
                    if not img_src.startswith('http'):
                        img_src = urljoin('https://domeggook.com', img_src)
                    
                    if is_product_image(img_src):
                        if img_src not in image_urls:
                            image_urls.append(img_src)
                            print(f"  [이미지-상품] {img_src}")
                    else:
                        print(f"  [이미지-제외] {img_src}")
        else:
            print(f"[상세 크롤링] #lInfoViewItemInfoWrap 요소를 찾을 수 없음")
        
        # 2. #lInfoViewItemContents (상품설명) 내 이미지 추출
        # 이 영역의 이미지는 상품 상세 설명 이미지이므로 우선적으로 수집
        item_contents = soup.find('div', id='lInfoViewItemContents')
        if not item_contents:
            # 대소문자 구분 없이 찾기
            item_contents = soup.find('div', id=lambda x: x and 'linfoviewitemcontents' in x.lower())
        if not item_contents:
            # class로 찾기
            item_contents = soup.find('div', class_='lInfoViewItemContents')
        if not item_contents:
            # class에 포함되어 있는지 확인
            item_contents = soup.find('div', class_=lambda x: x and 'lInfoViewItemContents' in str(x))
        
        if item_contents:
            # 디버깅: 요소 내부 구조 확인
            item_contents_html = str(item_contents)[:500]  # 처음 500자만
            
            # 모든 이미지 태그 찾기 (직접 자식뿐만 아니라 모든 하위 요소 포함)
            imgs = item_contents.find_all('img', recursive=True)
            print(f"[상세 크롤링] #lInfoViewItemContents 내 이미지 태그 발견: {len(imgs)}개")
            
            # 만약 이미지가 없다면, textarea#contentsBuffer에서 이스케이프된 HTML 파싱
            if len(imgs) == 0:
                # textarea#contentsBuffer 찾기
                contents_buffer = item_contents.find('textarea', id='contentsBuffer')
                if contents_buffer:
                    # textarea 내부의 이스케이프된 HTML 가져오기
                    escaped_html = contents_buffer.get_text()
                    if escaped_html:
                        # HTML 엔티티 디코딩
                        decoded_html = html.unescape(escaped_html)
                        print(f"[상세 크롤링] textarea#contentsBuffer에서 HTML 발견, 길이: {len(decoded_html)}")
                        
                        # 디코딩된 HTML을 다시 파싱
                        decoded_soup = BeautifulSoup(decoded_html, 'html.parser')
                        buffer_imgs = decoded_soup.find_all('img')
                        if buffer_imgs:
                            print(f"[상세 크롤링] textarea#contentsBuffer 내 이미지 태그 발견: {len(buffer_imgs)}개")
                            imgs.extend(buffer_imgs)
                
                # 여전히 이미지가 없다면, style 속성에서 background-image 찾기
                if len(imgs) == 0:
                    all_elements = item_contents.find_all(True, recursive=True)
                    for elem in all_elements:
                        style = elem.get('style', '')
                        if 'background-image' in style or 'url(' in style:
                            url_match = re.search(r'url\(["\']?([^"\']+)["\']?\)', style)
                            if url_match:
                                bg_img_src = url_match.group(1)
                                if not bg_img_src.startswith('http'):
                                    bg_img_src = urljoin('https://domeggook.com', bg_img_src)
                                # 가상 img 태그처럼 처리
                                fake_img = Tag(name='img')
                                fake_img['src'] = bg_img_src
                                imgs.append(fake_img)
                                print(f"[상세 크롤링] #lInfoViewItemContents 내 background-image 발견: {bg_img_src}")
            
            for img in imgs:
                img_src = img.get('src') or img.get('data-src') or img.get('data-original') or img.get('data-lazy')
                if img_src:
                    # 상대 URL을 절대 URL로 변환
                    if not img_src.startswith('http'):
                        img_src = urljoin('https://domeggook.com', img_src)
                    
                    # #lInfoViewItemContents 내 이미지는 상품 설명 이미지로 간주
                    # 단, 명백한 아이콘/버튼은 제외
                    img_src_lower = img_src.lower()
                    exclude_keywords = ['ico_', 'icon', 'btn_', 'button', 'arrow', 'logo', 'banner', 'ad', 'share', 'layer', 'close']
                    
                    # 제외 키워드가 없고 이미지 확장자가 있으면 추가
                    if not any(keyword in img_src_lower for keyword in exclude_keywords):
                        if any(ext in img_src_lower for ext in ['.jpg', '.jpeg', '.png', '.gif', '.webp']):
                            if img_src not in image_urls:
                                image_urls.append(img_src)
                                print(f"  [이미지-상품설명] {img_src}")
                        else:
                            print(f"  [이미지-제외] 이미지 확장자 없음: {img_src}")
                    else:
                        print(f"  [이미지-제외] 제외 키워드 포함: {img_src}")
        else:
            print(f"[상세 크롤링] #lInfoViewItemContents 요소를 찾을 수 없음")
        
        # 3. 공급사 공지사항 영역 (#sellerNoticeT) 내 이미지 추출
        notice_wrap = soup.find('div', class_='lInfoViewNoticeWrap')
        if notice_wrap:
            # sellerNoticeT div 찾기
            seller_notice = notice_wrap.find('div', id='sellerNoticeT')
            if not seller_notice:
                # 다른 방법으로 찾기
                notice_tbl = notice_wrap.find('table', class_='lInfoViewNoticeTbl')
                if notice_tbl:
                    notice_td = notice_tbl.find('td', class_='lInfoViewNoticeTd')
                    if notice_td:
                        seller_notice = notice_td.find('div', id='sellerNoticeT')
            
            if seller_notice:
                print(f"[상세 크롤링] #sellerNoticeT 요소 발견")
                notice_imgs = seller_notice.find_all('img', recursive=True)
                print(f"[상세 크롤링] #sellerNoticeT 내 이미지 태그 발견: {len(notice_imgs)}개")
                
                for img in notice_imgs:
                    img_src = img.get('src') or img.get('data-src') or img.get('data-original') or img.get('data-lazy')
                    if img_src:
                        # 상대 URL을 절대 URL로 변환
                        if not img_src.startswith('http'):
                            img_src = urljoin('https://domeggook.com', img_src)
                        
                        # 아이콘은 제외 (ico_notice.png 등)
                        img_src_lower = img_src.lower()
                        exclude_keywords = ['ico_notice', 'ico_', 'icon', 'btn_', 'button', 'arrow', 'logo', 'banner', 'ad', 'share', 'layer', 'close']
                        
                        # 제외 키워드가 없고 이미지 확장자가 있으면 추가
                        if not any(keyword in img_src_lower for keyword in exclude_keywords):
                            if any(ext in img_src_lower for ext in ['.jpg', '.jpeg', '.png', '.gif', '.webp']):
                                if img_src not in image_urls:
                                    image_urls.append(img_src)
                                    print(f"  [이미지-공급사공지] {img_src}")
                            else:
                                print(f"  [이미지-제외] 이미지 확장자 없음: {img_src}")
                        else:
                            print(f"  [이미지-제외] 제외 키워드 포함: {img_src}")
            else:
                print(f"[상세 크롤링] #sellerNoticeT 요소를 찾을 수 없음")
        else:
            print(f"[상세 크롤링] .lInfoViewNoticeWrap 요소를 찾을 수 없음")
        
        if info_wrap or item_contents or notice_wrap:
            print(f"[상세 크롤링] 최종 수집 이미지: {len(image_urls)}개")
        
        # 방법 1: 일반적인 이미지 셀렉터
        img_selectors = [
            ('div', {'class': 'productImages'}),
            ('ul', {'class': 'imageList'}),
            ('div', {'id': 'productImages'}),
            ('div', {'class': 'itemImages'}),
            ('div', {'class': 'thumbList'}),
            ('ul', {'class': 'thumbList'}),
        ]
        
        img_elem = None
        for tag, attrs in img_selectors:
            img_elem = soup.find(tag, attrs)
            if img_elem:
                break
        
        # #lInfoViewItemInfoWrap에서 이미지를 찾지 못한 경우에만 다른 방법 시도
        if len(image_urls) == 0:
            # 방법 2: 상품 상세 영역 내의 모든 이미지 찾기
            if not img_elem:
                detail_area = soup.find('div', class_='itemDetail') or \
                             soup.find('div', id='itemDetail') or \
                             soup.find('div', class_='productDetail')
                if detail_area:
                    imgs = detail_area.find_all('img')
                    for img in imgs:
                        img_src = img.get('src') or img.get('data-src') or img.get('data-original')
                        if img_src and is_product_image(img_src):
                            if not img_src.startswith('http'):
                                img_src = urljoin('https://domeggook.com', img_src)
                            if img_src not in image_urls:
                                image_urls.append(img_src)
        
        # 방법 1에서 찾은 이미지들 추가
        if img_elem:
            imgs = img_elem.find_all('img')
            for img in imgs:
                img_src = img.get('src') or img.get('data-src') or img.get('data-original') or img.get('data-lazy')
                if img_src and is_product_image(img_src):
                    if not img_src.startswith('http'):
                        img_src = urljoin('https://domeggook.com', img_src)
                    if img_src not in image_urls:
                        image_urls.append(img_src)
            
            # 방법 4: 페이지 전체에서 상품 이미지 찾기 (도매꾹 특화) - 최후의 수단
            if len(image_urls) == 0:
                all_imgs = soup.find_all('img')
                for img in all_imgs:
                    img_src = img.get('src') or img.get('data-src') or img.get('data-original') or img.get('data-lazy')
                    if img_src and is_product_image(img_src):
                        if not img_src.startswith('http'):
                            img_src = urljoin('https://domeggook.com', img_src)
                        if img_src not in image_urls and len(image_urls) < 10:  # 최대 10개
                            image_urls.append(img_src)
        
        # 방법 3: 메인 이미지 영역에서 찾기
        main_img_selectors = [
            ('img', {'class': 'mainImage'}),
            ('img', {'id': 'mainImage'}),
            ('div', {'class': 'mainImage'}),
            ('div', {'id': 'mainImage'}),
        ]
        
        product_image_url = ''
        main_img = None
        for tag, attrs in main_img_selectors:
            if tag == 'img':
                main_img = soup.find(tag, attrs)
            else:
                main_div = soup.find(tag, attrs)
                if main_div:
                    main_img = main_div.find('img')
            if main_img:
                break
        
        if main_img:
            product_image_url = main_img.get('src') or main_img.get('data-src') or main_img.get('data-original')
            if product_image_url:
                if not product_image_url.startswith('http'):
                    product_image_url = urljoin('https://domeggook.com', product_image_url)
                # 상품 이미지인지 확인 후 메인 이미지를 목록에도 추가
                if is_product_image(product_image_url):
                    if product_image_url not in image_urls:
                        image_urls.insert(0, product_image_url)
                else:
                    # 메인 이미지가 상품 이미지가 아니면 빈 문자열로 설정
                    product_image_url = ''
        
        # 메인 이미지를 찾지 못했지만 image_urls가 있으면 첫 번째 이미지를 메인으로 사용
        if not product_image_url and len(image_urls) > 0:
            product_image_url = image_urls[0]
        
        print(f"[상세 크롤링] 이미지 수집: 메인={product_image_url}, 목록={len(image_urls)}개")
        
        # 이미지 URL 검증: 404인 항목 제거
        if image_urls:
            image_urls = filter_valid_image_urls(image_urls, session)
            # 메인 이미지도 검증
            if product_image_url:
                if not validate_image_url(product_image_url, session):
                    print(f"[상세 크롤링] 메인 이미지가 404이므로 제거: {product_image_url}")
                    product_image_url = ''
                    # 유효한 이미지가 있으면 첫 번째를 메인으로 사용
                    if image_urls:
                        product_image_url = image_urls[0]
                elif product_image_url not in image_urls:
                    # 메인 이미지가 유효하지만 목록에 없으면 추가
                    image_urls.insert(0, product_image_url)
        
        print(f"[상세 크롤링] 이미지 검증 후: 메인={product_image_url}, 목록={len(image_urls)}개")
        
        # 상품정보 - JSON 형식으로 저장 (lTblWrap 구조 파싱)
        product_info_dict = {}
        # 방법 1: lTblWrap 구조에서 파싱 (#lInfoViewItemInfoWrap 내부)
        info_wrap_for_product_info = soup.find('div', id='lInfoViewItemInfoWrap')
        if info_wrap_for_product_info:
            # lTblWrap 찾기
            tbl_wrap = info_wrap_for_product_info.find('div', class_='lTblWrap')
            if tbl_wrap:
                # 모든 lTblRow 찾기
                tbl_rows = tbl_wrap.find_all('div', class_='lTblRow')
                for row in tbl_rows:
                    # 각 lTblRow 내부의 모든 lTbl 찾기
                    tbls = row.find_all('div', class_='lTbl')
                    for tbl in tbls:
                        # label과 cell 찾기
                        label_elem = tbl.find('label', class_='lTblCellLabel')
                        cell_elem = tbl.find('div', class_='lTblCell')
                        if label_elem and cell_elem:
                            label_text = label_elem.get_text(strip=True)
                            cell_text = cell_elem.get_text(strip=True)
                            if label_text and cell_text:
                                product_info_dict[label_text] = cell_text
                                print(f"[상세 크롤링] 상품정보 항목: {label_text} = {cell_text}")
        
        # JSON 문자열로 변환
        product_info = json.dumps(product_info_dict, ensure_ascii=False) if product_info_dict else None
        if product_info:
            print(f"[상세 크롤링] 상품정보 추출 (JSON): {len(product_info_dict)}개 항목")
        
        # 방법 2: #lInfoViewItemContents에서 추출 (텍스트 형식)
        if not product_info:
            item_contents_for_info = soup.find('div', id='lInfoViewItemContents') or soup.find('div', class_='lInfoViewItemContents')
            if item_contents_for_info:
                # textarea#contentsBuffer에서 HTML 추출
                contents_buffer = item_contents_for_info.find('textarea', id='contentsBuffer')
                if contents_buffer:
                    escaped_html = contents_buffer.get_text()
                    if escaped_html:
                        decoded_html = html.unescape(escaped_html)
                        # HTML 태그 제거하고 텍스트만 추출
                        decoded_soup = BeautifulSoup(decoded_html, 'html.parser')
                        # script, style 태그 제거
                        for script in decoded_soup(['script', 'style']):
                            script.decompose()
                        # 텍스트 추출
                        text_content = decoded_soup.get_text(separator='\n', strip=True)
                        # 빈 줄 제거 및 정리
                        text_content = '\n'.join(line.strip() for line in text_content.split('\n') if line.strip())
                        
                        # 텍스트가 없지만 이미지가 있는 경우, 이미지 URL 목록 저장
                        if not text_content:
                            # 이미지가 있는지 확인
                            imgs_in_content = decoded_soup.find_all('img')
                            if imgs_in_content:
                                img_urls = []
                                for img in imgs_in_content:
                                    img_src = img.get('src') or img.get('data-src') or img.get('data-original')
                                    if img_src:
                                        if not img_src.startswith('http'):
                                            img_src = urljoin('https://domeggook.com', img_src)
                                        img_urls.append(img_src)
                                if img_urls:
                                    product_info = json.dumps({'text': '', 'images': img_urls}, ensure_ascii=False)
                                    print(f"[상세 크롤링] 상품정보 추출 (textarea-이미지): {len(img_urls)}개 이미지")
                        else:
                            product_info = json.dumps({'text': text_content}, ensure_ascii=False)
                            print(f"[상세 크롤링] 상품정보 추출 (textarea-텍스트): 길이={len(text_content)}")
                else:
                    # textarea가 없으면 직접 텍스트 추출
                    # script, style 태그 제거
                    for script in item_contents_for_info(['script', 'style']):
                        script.decompose()
                    text_content = item_contents_for_info.get_text(separator='\n', strip=True)
                    text_content = '\n'.join(line.strip() for line in text_content.split('\n') if line.strip())
                    if text_content:
                        product_info = json.dumps({'text': text_content}, ensure_ascii=False)
                        print(f"[상세 크롤링] 상품정보 추출 (직접): 길이={len(text_content)}")
        
        # 방법 3: 일반적인 방법 (텍스트 형식)
        if not product_info:
            info_elem = soup.find('div', class_='productDetail') or \
                       soup.find('div', class_='itemDetail') or \
                       soup.find('div', id='productDetail')
            if info_elem:
                text_content = info_elem.get_text(strip=True)
                if text_content:
                    product_info = json.dumps({'text': text_content}, ensure_ascii=False)
                    print(f"[상세 크롤링] 상품정보 추출 (일반): 길이={len(text_content)}")
        
        if not product_info:
            print(f"[상세 크롤링] 상품정보 추출 실패")
        
        # 전자상거래 등에서의 상품정보제공고시 (도매꾹 특화: #lInfoDuty 내 #lInfoDutyList)
        product_notice = {}
        info_duty = soup.find('div', id='lInfoDuty')
        if info_duty:
            info_duty_list = info_duty.find('div', id='lInfoDutyList')
            if info_duty_list:
                rows = info_duty_list.find_all('div', class_='lTblRow')
                for row in rows:
                    label = row.find('label', class_='lTblCellLabel')
                    cell = row.find('div', class_='lTblCell')
                    if label and cell:
                        key = label.get_text(strip=True)
                        value = cell.get_text(strip=True)
                        product_notice[key] = value
        
        # 일반적인 방법도 시도
        if not product_notice:
            notice_elem = soup.find('table', class_='productNotice') or \
                         soup.find('div', class_='noticeTable')
            if notice_elem:
                rows = notice_elem.find_all('tr')
                for row in rows:
                    th = row.find('th')
                    td = row.find('td')
                    if th and td:
                        key = th.get_text(strip=True)
                        value = td.get_text(strip=True)
                        product_notice[key] = value
        
        # 인증정보 블록(ul#lSafetyCert)에서 KC인증 등 추출 → product_notice에 병합 (쿠팡 고시 인증/허가 매핑용)
        # + 인증번호로 safetykorea.kr에서 상세 정보 수집
        # '상세정보 별도표기'는 placeholder이므로 lSafetyCert/product_info_dict에서 실제 인증정보 추출 시도
        _empty_or_placeholder = lambda v: not (v or '').strip() or (v or '').strip() == '상세정보 별도표기'
        safety_cert_details = []
        _cert_key = "법에 의한 인증·허가 등을 받았음을 확인할 수 있는 경우 그에 대한 사항"
        existing_cert = product_notice.get(_cert_key) or product_notice.get("인증") or product_notice.get("허가")
        if _empty_or_placeholder(existing_cert):
            safety_cert = soup.find('ul', id='lSafetyCert')
            if safety_cert:
                cert_parts = []
                cert_nums = []
                for li in safety_cert.find_all('li'):
                    title_el = li.find('div', class_='lCertTitle')
                    num_el = li.find('div', class_='lCertNum')
                    if title_el and num_el:
                        title = title_el.get_text(strip=True)
                        raw_num = (num_el.get_text(strip=True) or '').replace('자세히보기', '').replace('>', '').strip()
                        cert_num_match = re.search(r'([A-Z]{2}\d+[A-Z0-9\-]*)', raw_num)
                        cert_num = cert_num_match.group(1) if cert_num_match else raw_num.split()[0] if raw_num.split() else None
                        if cert_num:
                            cert_parts.append(f"{title}: {cert_num}")
                            cert_nums.append(cert_num)
                if cert_parts:
                    product_notice[_cert_key] = ' / '.join(cert_parts)
                    print(f"[상세 크롤링] 인증정보 추출 (lSafetyCert): {product_notice[_cert_key]}")
                for cn in cert_nums:
                    detail = fetch_safetykorea_cert_detail(cn)
                    if detail:
                        safety_cert_details.append(detail)
                        print(f"[상세 크롤링] safetykorea 인증상세 수집: {cn} ({detail.get('인증상태', '')})")
            elif product_info_dict.get('인증정보'):
                product_notice[_cert_key] = product_info_dict['인증정보'].replace('자세히보기', '').replace('>', '').strip()
                cert_num_match = re.search(r'([A-Z]{2}\d+[A-Z0-9\-]*)', product_notice[_cert_key])
                if cert_num_match:
                    detail = fetch_safetykorea_cert_detail(cert_num_match.group(1))
                    if detail:
                        safety_cert_details.append(detail)
                print(f"[상세 크롤링] 인증정보 추출 (product_info fallback): {product_notice[_cert_key][:80]}...")
        
        # 상품정보 테이블에서 추출한 모델명/제조사를 product_notice에 반영 (쿠팡 고시 매핑용)
        if model_name and _empty_or_placeholder(product_notice.get('모델명')):
            product_notice['모델명'] = model_name
        if manufacturer and _empty_or_placeholder(product_notice.get('제조사')):
            product_notice['제조사'] = manufacturer
        
        # 거래조건에 관한 정보 (도매꾹 특화: #lInfoDuty 내 #lInfoDutyListTrade)
        trade_condition = {}
        if info_duty:
            info_duty_list_trade = info_duty.find('div', id='lInfoDutyListTrade')
            if info_duty_list_trade:
                rows = info_duty_list_trade.find_all('div', class_='lTblRow')
                for row in rows:
                    label = row.find('label', class_='lTblCellLabel')
                    cell = row.find('div', class_='lTblCell')
                    if label and cell:
                        key = label.get_text(strip=True)
                        value = cell.get_text(strip=True)
                        trade_condition[key] = value
        
        # 일반적인 방법도 시도
        if not trade_condition:
            trade_elem = soup.find('div', class_='tradeCondition') or \
                        soup.find('table', class_='tradeTable')
            if trade_elem:
                trade_text = trade_elem.get_text()
                trade_condition = {
                    'text': trade_text.strip(),
                    'payment_methods': [],
                    'delivery_method': ''
                }
        
        # 공급사정보 - JSON 형식으로 저장 (table#lSellerInfo 구조 파싱)
        supplier_info = {}
        # 방법 1: table#lSellerInfo에서 추출 (우선)
        seller_table = soup.find('table', id='lSellerInfo')
        if seller_table:
            tbody = seller_table.find('tbody')
            if tbody:
                rows = tbody.find_all('tr')
            else:
                rows = seller_table.find_all('tr')
            
            for row in rows:
                # 한 행에 여러 개의 th와 td가 있을 수 있으므로 모두 찾기
                ths = row.find_all('th')
                tds = row.find_all('td')
                
                # th와 td를 순서대로 매칭
                for i in range(min(len(ths), len(tds))):
                    key = ths[i].get_text(strip=True)
                    value = tds[i].get_text(strip=True)
                    if key and value:
                        supplier_info[key] = value
                        print(f"[상세 크롤링] 공급사정보 항목: {key} = {value}")
        
        # 방법 2: 공급사 공지사항 영역에서 추출 (fallback)
        if not supplier_info:
            notice_wrap = soup.find('div', class_='lInfoViewNoticeWrap')
            if notice_wrap:
                notice_tbl = notice_wrap.find('table', class_='lInfoViewNoticeTbl')
                if notice_tbl:
                    notice_td = notice_tbl.find('td', class_='lInfoViewNoticeTd')
                    if notice_td:
                        supplier_info = {
                            'notice': notice_td.get_text(strip=True)
                        }
        
        # 방법 3: 일반적인 방법 (fallback)
        if not supplier_info:
            supplier_elem = soup.find('div', class_='supplierInfo') or \
                           soup.find('table', class_='supplierTable')
            if supplier_elem:
                rows = supplier_elem.find_all('tr')
                for row in rows:
                    th = row.find('th')
                    td = row.find('td')
                    if th and td:
                        key = th.get_text(strip=True)
                        value = td.get_text(strip=True)
                        supplier_info[key] = value
        
        if supplier_info:
            print(f"[상세 크롤링] 공급사정보 추출: {len(supplier_info)}개 항목")
        
        # 반품/교환정보 - JSON 형식으로 저장 (table#lReturnInfo 구조 파싱)
        return_exchange_info = {}
        # 방법 1: table#lReturnInfo에서 추출 (우선)
        return_table = soup.find('table', id='lReturnInfo')
        if return_table:
            tbody = return_table.find('tbody')
            if tbody:
                rows = tbody.find_all('tr')
            else:
                rows = return_table.find_all('tr')
            
            for row in rows:
                th = row.find('th')
                td = row.find('td')
                if th and td:
                    # th 텍스트를 키로 사용 (개행 제거 및 정리)
                    key = th.get_text(separator=' ', strip=True)
                    # td 텍스트 추출 (HTML 태그는 유지하지 않고 텍스트만)
                    value = td.get_text(separator=' ', strip=True)
                    # 빈 줄 제거 및 정리
                    value = ' '.join(value.split())
                    if key and value:
                        return_exchange_info[key] = value
                        print(f"[상세 크롤링] 반품/교환정보 항목: {key} = {value[:50]}...")
        
        # 방법 2: 거래조건에서 반품/교환 관련 정보 추출 (fallback)
        if not return_exchange_info and trade_condition:
            for key, value in trade_condition.items():
                if '반품' in key or '교환' in key or '환불' in key:
                    return_exchange_info[key] = value
        
        # 방법 3: 일반적인 방법 (fallback)
        if not return_exchange_info:
            return_elem = soup.find('div', class_='returnInfo') or \
                         soup.find('table', class_='returnTable')
            if return_elem:
                return_text = return_elem.get_text()
                return_exchange_info = {
                    'text': return_text.strip(),
                    'return_period': re.search(r'(\d+)일', return_text).group(1) if re.search(r'(\d+)일', return_text) else None,
                    'exchange_period': re.search(r'교환.*?(\d+)일', return_text).group(1) if re.search(r'교환.*?(\d+)일', return_text) else None
                }
        
        if return_exchange_info:
            print(f"[상세 크롤링] 반품/교환정보 추출: {len(return_exchange_info)}개 항목")
        
        # 재고수량 fallback: 옵션별 재고 합산 (도매꾹 옵션만 있을 때)
        if stock_quantity is None and option_info:
            option_stocks = []
            for o in option_info:
                s = o.get('stock')
                if s is None:
                    continue
                if isinstance(s, (int, float)):
                    option_stocks.append(int(s))
                elif isinstance(s, str) and s.strip().isdigit():
                    option_stocks.append(int(s.strip()))
            if option_stocks:
                stock_quantity = sum(option_stocks)
                print(f"[상세 크롤링] 재고수량 추출 (옵션 합산): {stock_quantity}")
        
        # safetykorea 인증상세 → product_info에 병합
        if safety_cert_details and product_info:
            try:
                pi = json.loads(product_info) if isinstance(product_info, str) else (product_info or {})
                if isinstance(pi, dict):
                    pi['safety_cert_details'] = safety_cert_details
                    product_info = json.dumps(pi, ensure_ascii=False)
                    print(f"[상세 크롤링] product_info에 safety_cert_details 병합: {len(safety_cert_details)}건")
            except Exception as e:
                print(f"[상세 크롤링] safety_cert_details 병합 실패: {e}")
        elif safety_cert_details:
            product_info = json.dumps({'safety_cert_details': safety_cert_details}, ensure_ascii=False)
        
        # 키워드를 JSON 배열 형식으로 변환
        keyword_json = None
        print(f"[상세 크롤링] 키워드 JSON 변환 시작: keyword_list={keyword_list}")
        if keyword_list:
            keyword_json = json.dumps(keyword_list, ensure_ascii=False)
            print(f"[상세 크롤링] 키워드 JSON 변환 성공: keyword_json={keyword_json}")
        else:
            print(f"[상세 크롤링] 키워드가 비어있으므로 JSON 변환하지 않음")
        
        # 이미지 1장인 경우 수집 제외 (2장 이상만 수집)
        if not image_urls or len(image_urls) <= 1:
            print(f"[상세 크롤링] 이미지 1장 이하라 수집 제외: {len(image_urls or [])}개")
            return None
        
        result = {
            'product_name': product_name,  # 원본 상품명 그대로 저장
            'keyword': keyword_json,  # 추출된 키워드 (JSON 형식)
            'price': price,
            'purchase_quantity': purchase_quantity,
            'delivery_info': json.dumps(delivery_info, ensure_ascii=False) if delivery_info else None,
            'stock_quantity': stock_quantity,
            'origin': origin,
            'option_info': json.dumps(option_info, ensure_ascii=False),
            'detail_image_usage_allowed': detail_image_allowed if detail_image_allowed else None,
            'product_info': product_info,  # 이미 JSON 문자열 형식
            'product_image_url': product_image_url,
            'image_urls': json.dumps(image_urls, ensure_ascii=False) if image_urls else None,
            'product_notice': json.dumps(product_notice, ensure_ascii=False) if product_notice else None,
            'trade_condition': json.dumps(trade_condition, ensure_ascii=False) if trade_condition else None,
            'supplier_info': json.dumps(supplier_info, ensure_ascii=False) if supplier_info else None,
            'return_exchange_info': json.dumps(return_exchange_info, ensure_ascii=False) if return_exchange_info else None,
            'category_code': category_code,  # 카테고리 코드 (예: 12_08_07_08_00)
            'category': category_name,  # 카테고리명
            'url': product_url  # 상품 URL (동기화 작업에서 기존 상품 찾기용)
        }
        
        print(f"[상세 크롤링] 완료: {product_name}")
        return result
        
    except Exception as e:
        print(f"[상세 크롤링] 오류: {str(e)}")
        import traceback
        traceback.print_exc()
        return None

@app.post("/api/crawl/domeggook")
async def crawl_domeggook(request: dict):
    """도매꾹 크롤링 실행"""
    print(f"[크롤링 시작] 요청: {request}")
    start_time = time.time()
    crawl_type = request.get("type", "best")
    job_quantity = request.get("job_quantity")  # 작업 수량 (스케줄러의 JobQuantity 값)
    tasktype = request.get("tasktype", "crawling")  # 작업 타입 (크롤링 or 동기화)
    
    # 크롤링 작업인 경우 기존 상품 ID 목록 조회 (최적화)
    existing_product_ids = set()
    is_crawling_task = tasktype and tasktype.lower() not in ["동기화", "sync", "synchronization"]
    print(f"[크롤링 시작] 작업 타입: {tasktype}, 크롤링 작업 여부: {is_crawling_task}")
    
    if is_crawling_task:
        if HTTPX_AVAILABLE:
            try:
                # Product Service URL 가져오기
                product_service_url = os.getenv("PRODUCT_SERVICE_URL", "http://localhost:8001")
                if product_service_url == "internal":
                    product_service_url = "http://localhost:8000"
                
                print(f"[크롤링 최적화] 기존 상품 ID 조회 시작: {product_service_url}/api/crawling/existing-product-ids")
                
                # 기존 상품 ID 목록 조회
                async with httpx.AsyncClient(timeout=10.0) as client:
                    response = await client.get(
                        f"{product_service_url}/api/crawling/existing-product-ids",
                        params={"site_type": "domaekkuk"}
                    )
                    print(f"[크롤링 최적화] API 응답: status={response.status_code}")
                    if response.status_code == 200:
                        result = response.json()
                        if result.get("success"):
                            existing_product_ids = set(result.get("product_ids", []))
                            print(f"[크롤링 최적화] 기존 상품 {len(existing_product_ids)}개 발견, 신규 상품만 상세 크롤링 수행")
                        else:
                            print(f"[크롤링 최적화] API 응답 실패: {result}")
                    else:
                        print(f"[크롤링 최적화] API 호출 실패: status={response.status_code}, body={response.text[:200]}")
            except Exception as e:
                print(f"[크롤링 최적화] 기존 상품 ID 조회 실패 (계속 진행): {str(e)}")
                import traceback
                traceback.print_exc()
                existing_product_ids = set()
        else:
            print(f"[크롤링 최적화] httpx가 설치되지 않아 최적화 기능을 사용할 수 없습니다.")
    else:
        print(f"[크롤링 최적화] 동기화 작업이므로 최적화 기능을 사용하지 않습니다.")
    
    try:
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
        }
        
        products = []
        url = ""
        keyword = None
        
        # 상세 페이지 크롤링 타입
        if crawl_type == "detail":
            product_url = request.get("url", "")
            if not product_url:
                return {
                    "success": False,
                    "error": "상품 URL이 필요합니다"
                }
            
            detail_data = crawl_product_detail(product_url, headers)
            if detail_data:
                if detail_data.get('purchase_quantity', 1) > 1:
                    return {
                        "success": False,
                        "error": f"최소구매수량이 1개가 아닌 상품은 수집하지 않습니다. (현재: {detail_data.get('purchase_quantity')}개)"
                    }
                detail_data['purchase_quantity'] = 1  # 도매꾹 수집 시 최소수량 1개만 사용
                products.append(detail_data)
                return {
                    "success": True,
                    "count": 1,
                    "duration": f"{time.time() - start_time:.2f}초",
                    "products": products,
                    "type": crawl_type
                }
            else:
                return {
                    "success": False,
                    "error": "상세 페이지 크롤링 실패 또는 상세설명 이미지 사용불가"
                }
        
        if crawl_type == "best":
            # 베스트 상품 크롤링
            url = "https://domeggook.com/main/item/itemPopular.php"
            print(f"[크롤링] 베스트 상품 URL: {url}")
            
            try:
                response = requests.get(url, headers=headers, timeout=10)
                response.encoding = 'euc-kr'
                print(f"[크롤링] HTTP 응답: {response.status_code}")
                
                soup = BeautifulSoup(response.text, 'html.parser')
                
                # 베스트 상품 목록 추출
                item_list = soup.find('ul', id='itemPopularsUl')
                if item_list:
                    items = item_list.find_all('li', class_=['topBigLi', 'topMiddleLi', 'topSmallLi'])
                    print(f"[크롤링] 발견된 상품: {len(items)}개")
                    
                    # 병렬로 상세 크롤링 실행 (최대 5개 동시 처리)
                    # 각 스레드마다 독립적인 session 사용
                    def process_product_task(task):
                        try:
                            print(f"[상세 크롤링] 시작: {task['url']}")
                            session = requests.Session()
                            detail_data = crawl_product_detail(task['url'], headers, session=session)
                            session.close()
                            if detail_data:
                                if detail_data.get('purchase_quantity', 1) > 1:
                                    print(f"[상세 크롤링] 최소구매수량 1개만 수집: 건너뜀 (최소 {detail_data.get('purchase_quantity')}개): {task['name']}")
                                    return None
                                print(f"[상세 크롤링] 성공: {task['name']}")
                                return {
                                    "rank": task['rank'],
                                    "name": detail_data.get('product_name') or task['name'],
                                    "keyword": detail_data.get('keyword'),  # 추출된 키워드 (JSON 형식)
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
                                    "category_code": detail_data.get('category_code'),  # 카테고리 코드
                                    "category": detail_data.get('category'),  # 카테고리명
                                    "url": task['url']
                                }
                            else:
                                print(f"[상세 크롤링] 실패 (detail_data=None): {task['name']}")
                        except Exception as e:
                            print(f"[상세 크롤링] 예외 발생: {task['name']} - {str(e)}")
                            import traceback
                            traceback.print_exc()
                        return None
                    
                    # 병렬 처리로 상세 크롤링 (작업 수량에 따라 결정)
                    target_count = job_quantity if job_quantity else 5
                    max_workers = min(5, target_count)  # 최대 5개 동시 실행
                    
                    # 목표 개수에 도달할 때까지 리스트에서 더 많은 아이템 크롤링
                    processed_indices = set()  # 이미 처리한 인덱스 추적
                    batch_size = max_workers  # 한 번에 처리할 작업 수
                    
                    print(f"[크롤링] 상세 크롤링 시작: 목표 {target_count}개")
                    
                    while len(products) < target_count and len(processed_indices) < len(items):
                        # 아직 처리하지 않은 아이템 중에서 다음 배치 선택
                        product_tasks = []
                        for idx, item in enumerate(items):
                            if idx in processed_indices:
                                continue
                            if len(product_tasks) >= batch_size * 2:  # 충분한 작업 수 확보
                                break
                            
                            try:
                                # 순위
                                rank_elem = item.find('span', class_='grade')
                                rank = rank_elem.text.strip() if rank_elem else str(idx + 1)
                                
                                # 상품명 (원본 그대로 저장)
                                name = ''
                                keyword_list = []
                                title_elem = item.find('div', class_='title')
                                if title_elem:
                                    title_link = title_elem.find('a')
                                    name = title_link.text.strip() if title_link else ''
                                    # 키워드 추출 (상품명은 원본 그대로, keyword만 추출)
                                    if name:
                                        keyword_str = clean_product_name(name, site_id='domaekkuk')
                                        if keyword_str:
                                            keyword_list = keyword_str.split()  # 문자열을 배열로 변환
                                    product_url = 'https://domeggook.com' + title_link['href'] if title_link and title_link.get('href') else ''
                                else:
                                    processed_indices.add(idx)
                                    continue
                                
                                # 가격
                                price_elem = item.find('div', class_='price')
                                price = extract_price(price_elem.text) if price_elem else 0
                                
                                # 최소 수량
                                qty_elem = item.find('div', class_='qty')
                                min_qty = '1'
                                if qty_elem:
                                    qty_text = qty_elem.text
                                    qty_match = re.search(r'최소\s*(\d+)개', qty_text)
                                    min_qty = qty_match.group(1) if qty_match else '1'
                                
                                if name and price > 0:
                                    # 크롤링 작업인 경우 기존 상품 ID 확인
                                    if existing_product_ids:
                                        # URL에서 상품 ID 추출
                                        product_id_match = re.search(r'/(\d+)(?:\?|$)', product_url)
                                        if product_id_match:
                                            product_id = product_id_match.group(1)
                                            if product_id in existing_product_ids:
                                                print(f"[크롤링 최적화] 기존 상품 건너뛰기: {name} (ID: {product_id})")
                                                processed_indices.add(idx)
                                                continue
                                            else:
                                                print(f"[크롤링 최적화] 신규 상품 발견: {name} (ID: {product_id})")
                                        else:
                                            print(f"[크롤링 최적화] 상품 ID 추출 실패: {product_url}")
                                    else:
                                        print(f"[크롤링 최적화] 기존 상품 ID 목록 없음, 모든 상품 크롤링: {name}")
                                    
                                    # 키워드를 JSON 배열 형식으로 변환
                                    keyword_json = None
                                    if keyword_list:
                                        keyword_json = json.dumps(keyword_list, ensure_ascii=False)
                                    
                                    product_tasks.append({
                                        'rank': rank,
                                        'name': name,  # 원본 상품명
                                        'keyword': keyword_json,  # 추출된 키워드 (JSON 형식)
                                        'price': price,
                                        'min_qty': min_qty,
                                        'url': product_url,
                                        'index': idx
                                    })
                                else:
                                    processed_indices.add(idx)
                            except Exception as e:
                                print(f"  [오류] 상품 파싱 실패: {str(e)}")
                                processed_indices.add(idx)
                                continue
                        
                        if not product_tasks:
                            print(f"[크롤링] 더 이상 처리할 상품이 없습니다.")
                            break
                        
                        # 배치 크롤링 실행
                        print(f"[크롤링] 배치 크롤링: {len(product_tasks)}개 작업, 현재 수집: {len(products)}/{target_count}개")
                        with ThreadPoolExecutor(max_workers=max_workers) as executor:
                            futures = [executor.submit(process_product_task, task) for task in product_tasks]
                            for idx, future in enumerate(futures):
                                try:
                                    product_data = future.result()
                                    task = product_tasks[idx]  # 해당 future의 task 가져오기
                                    if product_data:
                                        products.append(product_data)
                                        # 처리된 인덱스 기록
                                        processed_indices.add(task.get('index', -1))
                                        print(f"  [{product_data['rank']}] {product_data['name']} - {product_data['price']}원")
                                        if len(products) >= target_count:
                                            break
                                    else:
                                        # 실패한 작업의 인덱스 기록
                                        processed_indices.add(task.get('index', -1))
                                except Exception as e:
                                    print(f"  [오류] 상세 크롤링 실패: {str(e)}")
                                    # 예외 발생 시에도 인덱스 기록
                                    if idx < len(product_tasks):
                                        processed_indices.add(product_tasks[idx].get('index', -1))
                                    import traceback
                                    traceback.print_exc()
                                    continue
                        
                        # 목표 개수에 도달했으면 종료
                        if len(products) >= target_count:
                            break
                    
                    print(f"[크롤링] 최종 수집된 상품: {len(products)}개 (목표: {target_count}개)")
                else:
                    print("[오류] 상품 목록을 찾을 수 없음")
                            
            except requests.RequestException as e:
                print(f"[오류] HTTP 요청 실패: {str(e)}")
                return {
                    "success": False,
                    "error": f"HTTP 요청 실패: {str(e)}"
                }
                
        elif crawl_type == "search":
            # 검색 크롤링
            keyword = request.get("keyword", "")
            if not keyword:
                return {
                    "success": False,
                    "error": "검색 키워드가 필요합니다"
                }
            
            # EUC-KR 인코딩
            encoded_keyword = quote(keyword.encode('euc-kr'))
            url = f"https://domeggook.com/main/item/itemList.php?sfc=ttl&sf=ttl&sw={encoded_keyword}"
            print(f"[크롤링] 검색 URL: {url}")
            
            try:
                response = requests.get(url, headers=headers, timeout=10)
                response.encoding = 'euc-kr'
                print(f"[크롤링] HTTP 응답: {response.status_code}")
                
                soup = BeautifulSoup(response.text, 'html.parser')
                
                # 검색 결과 목록 추출
                # 방법 1: #lLst 내부의 ol.lItemList 찾기
                l_lst = soup.find('div', id='lLst')
                item_list = None
                if l_lst:
                    item_list = l_lst.find('ol', class_='lItemList')
                
                # 방법 2: 직접 ol.lItemList 찾기
                if not item_list:
                    item_list = soup.find('ol', class_='lItemList')
                
                # 방법 3: class에 lItemList가 포함된 ol 찾기
                if not item_list:
                    item_list = soup.find('ol', class_=lambda x: x and 'lItemList' in str(x))
                
                # 방법 4: id가 li로 시작하는 모든 li 찾기 (최후의 수단)
                if not item_list:
                    print(f"[크롤링] ol.lItemList를 찾지 못함, 직접 li 요소 검색")
                    all_lis = soup.find_all('li', id=re.compile(r'^li\d+'))
                    if all_lis:
                        print(f"[크롤링] 직접 발견된 li 요소: {len(all_lis)}개")
                        items = all_lis
                    else:
                        items = []
                else:
                    items = item_list.find_all('li', id=re.compile(r'^li\d+'))
                
                    print(f"[크롤링] 발견된 상품: {len(items)}개")
                    
                if items:
                    # 병렬로 상세 크롤링 실행 (최대 5개 동시 처리)
                    # 각 스레드마다 독립적인 session 사용
                    def process_product_task(task):
                        try:
                            session = requests.Session()
                            detail_data = crawl_product_detail(task['url'], headers, session=session)
                            session.close()
                            if detail_data:
                                if detail_data.get('purchase_quantity', 1) > 1:
                                    print(f"[상세 크롤링] 최소구매수량 1개만 수집: 건너뜀 (최소 {detail_data.get('purchase_quantity')}개): {task['name']}")
                                    return None
                                return {
                                    "name": detail_data.get('product_name') or task['name'],
                                    "keyword": detail_data.get('keyword'),  # 추출된 키워드 (JSON 형식)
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
                                    "category_code": detail_data.get('category_code'),  # 카테고리 코드
                                    "category": detail_data.get('category'),  # 카테고리명
                                    "seller": task['seller'],
                                    "url": task['url']
                                }
                        except Exception as e:
                            print(f"[상세 크롤링] 예외 발생: {task['name']} - {str(e)}")
                            import traceback
                            traceback.print_exc()
                        return None
                    
                    # 병렬 처리로 상세 크롤링 (작업 수량에 따라 결정)
                    target_count = job_quantity if job_quantity else 5
                    max_workers = min(5, target_count)  # 최대 5개 동시 실행
                    
                    # 목표 개수에 도달할 때까지 리스트에서 더 많은 아이템 크롤링
                    processed_indices = set()  # 이미 처리한 인덱스 추적
                    batch_size = max_workers  # 한 번에 처리할 작업 수
                    
                    print(f"[크롤링] 상세 크롤링 시작: 목표 {target_count}개")
                    
                    while len(products) < target_count and len(processed_indices) < len(items):
                        # 아직 처리하지 않은 아이템 중에서 다음 배치 선택
                        product_tasks = []
                        for idx, item in enumerate(items):
                            if idx in processed_indices:
                                continue
                            if len(product_tasks) >= batch_size * 2:  # 충분한 작업 수 확보
                                break
                            
                            try:
                                # 상품명 (원본 그대로 저장)
                                title_elem = item.find('a', class_=re.compile(r'title'))
                                if not title_elem:
                                    processed_indices.add(idx)
                                    continue
                                name = title_elem.text.strip()
                                # 키워드 추출 (상품명은 원본 그대로, keyword만 추출)
                                keyword_list = []
                                if name:
                                    keyword_str = clean_product_name(name, site_id='domaekkuk')
                                    if keyword_str:
                                        keyword_list = keyword_str.split()  # 문자열을 배열로 변환
                                product_url = 'https://domeggook.com' + title_elem['href'] if title_elem.get('href') else ''
                                
                                # 가격 - 여러 형식 처리
                                price = 0
                                
                                # 할인가격 먼저 확인
                                discount_price = item.find('div', class_='lDiscountAmt')
                                if discount_price:
                                    price_text = discount_price.find('b')
                                    if price_text:
                                        price = extract_price(price_text.text)
                                
                                # 일반 가격
                                if price == 0:
                                    amt_elem = item.find('div', class_='amt')
                                    if amt_elem:
                                        price_text = amt_elem.find('b')
                                        if price_text:
                                            price = extract_price(price_text.text)
                                
                                # 최소 수량
                                min_qty = '1'
                                qty_elem = item.find('div', class_='unitQty')
                                if qty_elem:
                                    qty_text = qty_elem.text
                                    if '최소' in qty_text:
                                        qty_match = re.search(r'최소\s*(\d+)개', qty_text)
                                        min_qty = qty_match.group(1) if qty_match else '1'
                                    elif '낱개구매가능' in qty_text:
                                        min_qty = '1'
                                
                                # 판매자
                                seller = ''
                                seller_elem = item.find('div', class_='nick')
                                if seller_elem:
                                    seller_link = seller_elem.find('a')
                                    if seller_link:
                                        seller = seller_link.text.strip()
                                
                                if name and price > 0:
                                    # 크롤링 작업인 경우 기존 상품 ID 확인
                                    if existing_product_ids:
                                        # URL에서 상품 ID 추출
                                        product_id_match = re.search(r'/(\d+)(?:\?|$)', product_url)
                                        if product_id_match:
                                            product_id = product_id_match.group(1)
                                            if product_id in existing_product_ids:
                                                print(f"[크롤링 최적화] 기존 상품 건너뛰기: {name} (ID: {product_id})")
                                                processed_indices.add(idx)
                                                continue
                                            else:
                                                print(f"[크롤링 최적화] 신규 상품 발견: {name} (ID: {product_id})")
                                        else:
                                            print(f"[크롤링 최적화] 상품 ID 추출 실패: {product_url}")
                                    else:
                                        print(f"[크롤링 최적화] 기존 상품 ID 목록 없음, 모든 상품 크롤링: {name}")
                                    
                                    # 키워드를 JSON 배열 형식으로 변환
                                    keyword_json = None
                                    if keyword_list:
                                        keyword_json = json.dumps(keyword_list, ensure_ascii=False)
                                    
                                    product_tasks.append({
                                        'name': name,  # 원본 상품명
                                        'keyword': keyword_json,  # 추출된 키워드 (JSON 형식)
                                        'price': price,
                                        'min_qty': min_qty,
                                        'seller': seller,
                                        'url': product_url,
                                        'index': idx
                                    })
                                else:
                                    processed_indices.add(idx)
                            except Exception as e:
                                print(f"  [오류] 상품 파싱 실패: {str(e)}")
                                processed_indices.add(idx)
                                continue
                        
                        if not product_tasks:
                            print(f"[크롤링] 더 이상 처리할 상품이 없습니다.")
                            break
                        
                        # 배치 크롤링 실행
                        print(f"[크롤링] 배치 크롤링: {len(product_tasks)}개 작업, 현재 수집: {len(products)}/{target_count}개")
                        with ThreadPoolExecutor(max_workers=max_workers) as executor:
                            futures = [executor.submit(process_product_task, task) for task in product_tasks]
                            for idx, future in enumerate(futures):
                                try:
                                    product_data = future.result()
                                    task = product_tasks[idx]  # 해당 future의 task 가져오기
                                    if product_data:
                                        products.append(product_data)
                                        # 처리된 인덱스 기록
                                        processed_indices.add(task.get('index', -1))
                                        print(f"  [{len(products)}] {product_data['name']} - {product_data['price']}원 ({product_data.get('seller', '')})")
                                        if len(products) >= target_count:
                                            break
                                    else:
                                        # 실패한 작업의 인덱스 기록
                                        processed_indices.add(task.get('index', -1))
                                except Exception as e:
                                    print(f"  [오류] 상세 크롤링 실패: {str(e)}")
                                    # 예외 발생 시에도 인덱스 기록
                                    if idx < len(product_tasks):
                                        processed_indices.add(product_tasks[idx].get('index', -1))
                                    import traceback
                                    traceback.print_exc()
                                    continue
                        
                        # 목표 개수에 도달했으면 종료
                        if len(products) >= target_count:
                            break
                    
                    print(f"[크롤링] 최종 수집된 상품: {len(products)}개 (목표: {target_count}개)")
                    if len(products) < target_count:
                        print(f"[크롤링] 요청한 {target_count}개 중 {len(products)}개만 수집됨 (더 이상 수집할 상품이 없음)")
                else:
                    print("[오류] 상품 목록을 찾을 수 없음")
                            
            except requests.RequestException as e:
                print(f"[오류] HTTP 요청 실패: {str(e)}")
                return {
                    "success": False,
                    "error": f"HTTP 요청 실패: {str(e)}"
                }
        else:
            return {
                "success": False,
                "error": f"알 수 없는 크롤링 타입: {crawl_type}"
            }
        
        duration = f"{time.time() - start_time:.2f}초"
        print(f"[완료] 수집된 상품: {len(products)}개, 소요시간: {duration}")
        
        # C# API에 데이터 저장 (레거시 - 더 이상 사용하지 않음)
        # 이제는 backend/services/crawling_service/main.py에서 Product Service와 통신합니다.
        job_id = None
        db_save_success = False
        # ASP_API_URL 사용 코드는 주석 처리됨 (레거시)
        """
        if products:
            try:
                print(f"[DB 저장] C# API 연결 시도: {ASP_API_URL}")
                
                # 1. 크롤링 작업 시작
                job_type = "Search" if crawl_type == "search" else "ProductList"
                start_job_data = {
                    "site_type": "domaekkuk",
                    "job_type": job_type,
                    "parameters": json.dumps(request)
                }
                
                start_response = requests.post(
                    f"{ASP_API_URL}/Api/StartCrawlingJob",
                    json=start_job_data,
                    headers={"Content-Type": "application/json"},
                    timeout=10,
                    verify=False  # 개발 환경에서 SSL 인증서 검증 비활성화
                )
                
                if start_response.status_code == 200:
                    start_result = start_response.json()
                    if start_result.get("success"):
                        job_id = start_result.get("job_id")
                        print(f"[DB 저장] 작업 ID: {job_id}")
                    else:
                        print(f"[DB 저장] 작업 시작 실패: {start_result.get('error')}")
                else:
                    print(f"[DB 저장] 작업 시작 HTTP 오류: {start_response.status_code}")
                    print(f"[DB 저장] 응답 내용: {start_response.text[:200]}")
                
                # 2. 상품 데이터 저장
                if job_id:
                    print(f"[DB 저장] 저장할 상품 개수: {len(products)}")
                    if len(products) > 0:
                        print(f"[DB 저장] 첫 번째 상품 샘플: {json.dumps(products[0], ensure_ascii=False, indent=2)[:500]}")
                    
                    save_data = {
                        "job_id": job_id,
                        "site_type": "domaekkuk",
                        "products": products
                    }
                    
                    save_response = requests.post(
                        f"{ASP_API_URL}/Api/SaveCrawledProducts",
                        json=save_data,
                        headers={"Content-Type": "application/json"},
                        timeout=30,
                        verify=False  # 개발 환경에서 SSL 인증서 검증 비활성화
                    )
                    
                    print(f"[DB 저장] 저장 응답 상태: {save_response.status_code}")
                    if save_response.status_code != 200:
                        print(f"[DB 저장] 응답 내용: {save_response.text[:500]}")
                    
                    if save_response.status_code == 200:
                        save_result = save_response.json()
                        if save_result.get("success"):
                            db_save_success = True
                            print(f"[DB 저장] ✅ 성공: {save_result.get('success_count')}개 저장 완료")
                        else:
                            print(f"[DB 저장] ❌ 저장 실패: {save_result.get('error')}")
                            # 작업 실패 처리
                            try:
                                requests.post(
                                    f"{ASP_API_URL}/Api/FailCrawlingJob",
                                    json={"job_id": job_id, "error": save_result.get('error', '저장 실패')},
                                    headers={"Content-Type": "application/json"},
                                    timeout=10,
                                    verify=False
                                )
                            except:
                                pass
                    else:
                        print(f"[DB 저장] ❌ 저장 HTTP 오류: {save_response.status_code}")
                        print(f"[DB 저장] 응답 내용: {save_response.text[:200]}")
                        # 작업 실패 처리
                        if job_id:
                            try:
                                requests.post(
                                    f"{ASP_API_URL}/Api/FailCrawlingJob",
                                    json={"job_id": job_id, "error": f"HTTP {save_response.status_code}"},
                                    headers={"Content-Type": "application/json"},
                                    timeout=10,
                                    verify=False
                                )
                            except:
                                pass
            except requests.exceptions.ConnectionError as e:
                print(f"[DB 저장] ⚠️ 연결 실패: C# API 서버가 실행 중이지 않습니다.")
                print(f"[DB 저장] ⚠️ URL 확인: {ASP_API_URL}")
                print(f"[DB 저장] ⚠️ 환경변수로 설정: set ASP_API_URL=https://localhost:44307")
            except requests.exceptions.SSLError as e:
                print(f"[DB 저장] ⚠️ SSL 인증서 오류: HTTPS 연결 실패")
                print(f"[DB 저장] ⚠️ SSL 검증 비활성화 필요 시 verify=False 옵션 사용")
            except requests.exceptions.Timeout as e:
                print(f"[DB 저장] ⚠️ 타임아웃: C# API 응답 시간 초과")
            except Exception as e:
                print(f"[DB 저장] ⚠️ 오류 발생: {str(e)}")
                import traceback
                traceback.print_exc()
                # 작업 실패 처리
                if job_id:
                    try:
                        requests.post(
                            f"{ASP_API_URL}/Api/FailCrawlingJob",
                            json={"job_id": job_id, "error": str(e)},
                            headers={"Content-Type": "application/json"},
                            timeout=10,
                            verify=False
                        )
                    except:
                        pass
        """
        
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
        
    except Exception as e:
        print(f"[오류] 예외 발생: {str(e)}")
        import traceback
        traceback.print_exc()
        return {
            "success": False,
            "error": str(e)
        }

if __name__ == "__main__":
    print("=" * 50)
    print("🚀 AutoSelling Python Worker 시작")
    print("=" * 50)
    print("📍 URL: http://localhost:5001")
    print("📖 Docs: http://localhost:5001/docs")
    print("=" * 50)
    
    uvicorn.run(
        app,
        host="0.0.0.0",
        port=5001,
        log_level="info",
        access_log=True,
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
