"""
Product Classification Service
상품 분류 및 키워드 추출 서비스
"""
from bs4 import BeautifulSoup
from typing import List, Optional
import re


class ProductClassificationService:
    """상품 분류 및 키워드 추출 서비스"""
    
    def extract_keywords_from_title(
        self, 
        soup: BeautifulSoup, 
        site_id: str = 'domaekkuk', 
        category_name: Optional[str] = None
    ) -> List[str]:
        """
        상세페이지에서 키워드 추출
        - lInfoItemTitle에서 상품명 추출
        - 공백 기준 배열로 파싱
        - 중복 체크 후 중복되는 키워드 중요 키워드 판단
        - 중복 제거
        - 괄호 포함 괄호 안 텍스트 삭제
        - 중복 키워드가 없을 경우 카테고리명을 중요 키워드로 추가
        
        Args:
            soup: BeautifulSoup 객체
            site_id: 사이트 ID (기본값: 'domaekkuk')
            category_name: 카테고리명 (중복 키워드가 없을 경우 중요 키워드로 추가)
        
        Returns:
            추출된 키워드 배열 (List[str])
        """
        if not soup:
            return []
        
        # 1. lInfoItemTitle에서 상품명 추출
        title_elem = soup.find(id='lInfoItemTitle')
        if not title_elem:
            # fallback: 다른 방법으로 상품명 찾기
            title_elem = soup.find('h1', class_='productName') or \
                         soup.find('div', class_='productTitle') or \
                         soup.find('h2', class_='itemTitle')
        
        if not title_elem:
            print(f"[키워드 추출] lInfoItemTitle 요소를 찾을 수 없음")
            return []
        
        product_name = title_elem.get_text(strip=True)
        if not product_name:
            print(f"[키워드 추출] 상품명이 비어있음")
            return []
        
        print(f"[키워드 추출] 원본 상품명: {product_name}")
        
        # 2. 괄호 포함 괄호 안 텍스트 삭제
        # 소괄호, 대괄호 모두 제거
        cleaned = re.sub(r'\([^)]*\)', '', product_name)  # 소괄호 제거
        cleaned = re.sub(r'\[[^\]]*\]', '', cleaned)  # 대괄호 제거
        cleaned = re.sub(r'\{[^}]*\}', '', cleaned)  # 중괄호 제거
        
        # 3. 특수문자를 공백으로 치환 (+, /, -, =, *, &, %, $, #, @, !, ?, :, ;, ., , 등)
        # 단, 숫자와 단위가 붙어있는 경우는 보호 (예: 1.18리터, 100ml, 500g, 120X9cm, 1X1X1)
        # 숫자+특수문자+숫자+단위 패턴도 보호 (예: 120X9cm, 1X1X1)
        masked_tokens = {}
        mask_counter = 0
        
        def mask_token(match):
            nonlocal mask_counter
            token = match.group(0)
            mask = f"__MASKED_{mask_counter}__"
            masked_tokens[mask] = token
            mask_counter += 1
            return mask
        
        # 패턴 1: 숫자+특수문자(X, x 등)+숫자+단위 (예: 120X9cm, 1X1X1)
        pattern1 = r'\d+[Xx]\d+[가-힣a-zA-Z]*'
        cleaned = re.sub(pattern1, mask_token, cleaned)
        
        # 패턴 2: 숫자+단위 (예: 1.18리터, 100ml, 500g, 2배두툼)
        pattern2 = r'\d+\.?\d*[가-힣a-zA-Z]+'
        cleaned = re.sub(pattern2, mask_token, cleaned)
        
        # 알파벳, 숫자, 한글, 공백을 제외한 모든 문자를 공백으로 치환
        cleaned = re.sub(r'[^\w\s가-힣]', ' ', cleaned)
        
        # 4. 연속된 공백을 하나로 정리
        cleaned = re.sub(r'\s+', ' ', cleaned).strip()
        
        # 5. 공백 기준으로 배열로 파싱
        keywords = cleaned.split()
        
        # 6. 마스킹된 토큰을 원래 값으로 복원
        restored_keywords = []
        for keyword in keywords:
            if keyword in masked_tokens:
                restored_keywords.append(masked_tokens[keyword])
            elif '__MASKED_' in keyword:
                # 마스킹 토큰이 포함된 키워드 처리
                # 마스킹 토큰을 찾아서 원래 값으로 치환
                restored_keyword = keyword
                for mask, original in masked_tokens.items():
                    if mask in restored_keyword:
                        restored_keyword = restored_keyword.replace(mask, original)
                        print(f"[키워드 추출] 마스킹 토큰 복원: {keyword} -> {restored_keyword}")
                # 여전히 마스킹 토큰이 남아있으면 제거
                if '__MASKED_' in restored_keyword:
                    print(f"[키워드 추출] 마스킹 토큰 복원 실패, 제거: {keyword}")
                    continue
                restored_keywords.append(restored_keyword)
            else:
                restored_keywords.append(keyword)
        keywords = restored_keywords
        
        # 빈 키워드 제거
        keywords = [kw for kw in keywords if kw and kw.strip()]
        
        # 7. 중복 체크 후 중복되는 키워드 중요 키워드 판단 및 중복 제거
        keyword_count = {}
        for keyword in keywords:
            keyword_lower = keyword.lower().strip()
            if keyword_lower and len(keyword_lower) > 0:
                keyword_count[keyword_lower] = keyword_count.get(keyword_lower, 0) + 1
        
        # 키워드를 중복 빈도 순서로 정렬 (중복이 많은 것부터)
        keyword_with_count = []
        seen = set()
        
        for keyword in keywords:
            keyword_lower = keyword.lower().strip()
            if keyword_lower and keyword_lower not in seen:
                seen.add(keyword_lower)
                count = keyword_count.get(keyword_lower, 0)
                keyword_with_count.append((keyword, count))
        
        # 중복 빈도 순서로 정렬 (중복이 많은 것부터, 같으면 원래 순서 유지)
        keyword_with_count.sort(key=lambda x: (-x[1], keywords.index(x[0]) if x[0] in keywords else 999))
        
        # 키워드만 추출
        result_keywords = [kw[0] for kw in keyword_with_count]
        
        # 8. 카테고리명을 항상 첫 번째에 배치
        if category_name:
            # 카테고리명을 공백으로 분리하여 키워드로 추가
            category_keywords = category_name.split()
            # 역순으로 처리하여 첫 번째 카테고리 키워드가 가장 앞에 오도록
            for cat_keyword in reversed(category_keywords):
                cat_keyword_lower = cat_keyword.lower().strip()
                if cat_keyword_lower:
                    # 이미 키워드 배열에 있으면 제거
                    if cat_keyword_lower in seen:
                        # 기존 위치에서 제거
                        result_keywords = [kw for kw in result_keywords if kw.lower().strip() != cat_keyword_lower]
                        print(f"[키워드 추출] 카테고리명을 첫 번째로 이동: {cat_keyword}")
                    else:
                        seen.add(cat_keyword_lower)
                        print(f"[키워드 추출] 카테고리명을 첫 번째 키워드로 추가: {cat_keyword}")
                    # 항상 첫 번째에 추가
                    result_keywords.insert(0, cat_keyword)
        
        print(f"[키워드 추출] 최종 키워드 배열: {result_keywords}")
        
        return result_keywords

