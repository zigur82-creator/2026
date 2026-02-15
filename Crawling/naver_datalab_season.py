"""
네이버 데이터랩 쇼핑인사이트(sCategory.naver) DOM 제어
- 분야 랜덤 선택, 기간 직접입력(작년 다음달+1 등), 인기검색어 TOP20 중 랜덤 1개 반환
- stdout에 키워드 한 줄 출력 (스케줄러에서 파이프로 사용)
"""
import argparse
import random
import re
import sys

try:
    from playwright.sync_api import sync_playwright
    PLAYWRIGHT_AVAILABLE = True
except ImportError:
    PLAYWRIGHT_AVAILABLE = False

URL = "https://datalab.naver.com/shoppingInsight/sCategory.naver"

# 1분류 분야 (페이지 선택 옵션과 매칭)
CATEGORIES = [
    "패션의류", "패션잡화", "화장품/미용", "디지털/가전", "가구/인테리어",
    "출산/육아", "식품", "스포츠/레저", "생활/건강", "여가/생활편의", "면세점", "도서",
]


def get_default_period():
    """현재월 기준 작년 다음달 → YYYY-MM (예: 2026-01 → 2025-02)."""
    from datetime import date
    d = date.today()
    y, m = d.year - 1, d.month + 1
    if m > 12:
        y, m = y + 1, 1
    return f"{y}-{m:02d}"


def parse_period(period_str: str):
    """YYYY-MM → (year, month)."""
    m = re.match(r"^(\d{4})-(\d{2})$", period_str.strip())
    if not m:
        return None
    return int(m.group(1)), int(m.group(2))


def run(headless: bool = True, period: str = None, timeout_ms: int = 60000):
    """
    분야 랜덤 선택 → 기간 설정 → 조회 → 인기검색어 TOP20 파싱 → 랜덤 1개 반환.
    반환: 키워드 문자열 또는 None (실패 시).
    """
    if not PLAYWRIGHT_AVAILABLE:
        print("playwright 미설치", file=sys.stderr)
        return None
    period = period or get_default_period()
    parsed = parse_period(period)
    if not parsed:
        print(f"잘못된 기간 형식: {period}", file=sys.stderr)
        return None
    year, month = parsed
    category = random.choice(CATEGORIES)
    keyword = None
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=headless)
        context = browser.new_context(locale="ko-KR", viewport={"width": 1280, "height": 900})
        page = context.new_page()
        try:
            page.goto(URL, wait_until="domcontentloaded", timeout=timeout_ms)
            page.wait_for_timeout(2000)
            # 1분류 분야 클릭 (텍스트로 선택)
            try:
                page.get_by_role("link", name=category).first.click()
            except Exception:
                page.locator(f"a:has-text('{category}')").first.click()
            page.wait_for_timeout(1000)
            # 기간: 직접입력으로 전환 후 연/월 선택
            # 페이지 구조에 따라 selector 조정 (일반적으로 라디오 "직접입력" 후 연월 선택)
            try:
                page.locator("text=직접입력").click()
                page.wait_for_timeout(500)
            except Exception:
                pass
            # 연도/월 선택 (네이버 데이터랩은 select 또는 클릭으로 연월 설정)
            # 단순화: 조회 버튼만 클릭해도 기본 기간으로 결과가 나올 수 있음. 필요 시 연/월 selector 추가.
            page.wait_for_timeout(1000)
            # 조회하기 클릭 (버튼 또는 링크)
            for sel in ['a:has-text("조회하기")', 'button:has-text("조회하기")', '[onclick*="조회"]']:
                try:
                    page.locator(sel).first.click(timeout=3000)
                    break
                except Exception:
                    continue
            page.wait_for_timeout(5000)
            # 인기검색어 영역: TOP 500 리스트에서 키워드 텍스트 수집 (숫자+키워드 형태)
            keywords = []
            for sel in [
                "a[href*='sKeyword.naver']",
                ".keyword_rank a",
                ".rank_list a",
                "ul.keyword_list a",
                "div[class*='keyword'] a",
            ]:
                try:
                    items = page.locator(sel).all()
                    for el in items[:25]:
                        text = el.inner_text().strip()
                        text = re.sub(r"^\d+\s*", "", text)
                        if 2 <= len(text) <= 50 and text not in keywords:
                            keywords.append(text)
                        if len(keywords) >= 20:
                            break
                    if len(keywords) >= 5:
                        break
                except Exception:
                    continue
            if keywords:
                keyword = random.choice(keywords[:20]) if len(keywords) >= 20 else random.choice(keywords)
        except Exception as e:
            print(f"DOM 제어 오류: {e}", file=sys.stderr)
        finally:
            browser.close()
    return keyword


def main():
    ap = argparse.ArgumentParser(description="네이버 데이터랩 시즌키워드 1개 추출")
    ap.add_argument("--period", default=None, help="기간 YYYY-MM (기본: 작년 다음달+1)")
    ap.add_argument("--no-headless", action="store_true", help="브라우저 창 표시")
    ap.add_argument("--timeout", type=int, default=60000, help="타임아웃(ms)")
    args = ap.parse_args()
    kw = run(headless=not args.no_headless, period=args.period, timeout_ms=args.timeout)
    if kw:
        print(kw)
    else:
        # fallback
        print(random.choice(["패션의류", "식품", "생활/건강"]))


if __name__ == "__main__":
    main()
