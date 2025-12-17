"""
크롤링 유틸리티 함수
"""
import re
import requests

def extract_price(price_text):
    """가격 텍스트에서 숫자만 추출"""
    if not price_text:
        return 0
    numbers = re.sub(r'[^0-9]', '', price_text)
    return int(numbers) if numbers else 0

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







