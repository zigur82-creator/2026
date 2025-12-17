"""
도매꾹 크롤러
기존 Crawling/main.py의 크롤링 로직
"""
# 이 파일은 Crawling/main.py의 내용을 포함합니다
# 실제 구현은 기존 파일을 참조하세요

# 임시로 기본 함수만 export
def crawl_product_detail(product_url, headers, session=None):
    """상품 상세 페이지 크롤링 - 기존 로직 사용"""
    # TODO: Crawling/main.py의 crawl_product_detail 함수를 여기로 이동
    pass

def extract_price(price_text):
    """가격 텍스트에서 숫자만 추출"""
    import re
    if not price_text:
        return 0
    numbers = re.sub(r'[^0-9]', '', price_text)
    return int(numbers) if numbers else 0







