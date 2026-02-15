"""
도매꾹 DOM 제어 기반 구매 자동화
- 상품 URL에서 상품번호 추출 → domeme.domeggook.com/s/{상품번호} 이동 → 구매하기 → 배송정보 입력 → 저장
"""
import re
import logging
from concurrent.futures import ThreadPoolExecutor
from typing import Optional, List
from dataclasses import dataclass, field

logger = logging.getLogger(__name__)

try:
    from playwright.sync_api import sync_playwright, TimeoutError as PlaywrightTimeout
    PLAYWRIGHT_AVAILABLE = True
except ImportError:
    PLAYWRIGHT_AVAILABLE = False

BASE_URL = "https://domeggook.com"
DOMEME_BASE = "https://domeme.domeggook.com"
LOGIN_URL = f"{BASE_URL}/main/member/mem_formLogin.php"

# 단계 간 대기(ms) - 속도 우선
T_FAST = 200
T_STEP = 400
T_NAV = 5000

# 입력값 임의 채우기 (추후 구현 예정)
PLACEHOLDER_STORE_NAME = "자동입력쇼핑몰"
PLACEHOLDER_CONSUMER_NAME = "자동입력소비자"
PLACEHOLDER_ADDRESS = "경기 성남시 분당구 판교역로 235"
PLACEHOLDER_ADDRESS_DETAIL = "101동 1001호"  # 상세주소(동/호 등)
PLACEHOLDER_ZIPCODE = "13487"  # 위 주소에 맞는 우편번호(판교역로 일대)
PLACEHOLDER_MOBILE = "01012345678"


@dataclass
class PurchaseResult:
    success: bool
    message: str
    cart_url: Optional[str] = None
    error: Optional[str] = None
    logs: List[str] = field(default_factory=list)


def _extract_product_no(product_url: str) -> Optional[str]:
    """상품 URL에서 상품 번호 추출. 예: https://domeggook.com/62628127?from=popular100 → 62628127"""
    match = re.search(r'/(\d+)(?:\?|$)', product_url)
    return match.group(1) if match else None


def _run_purchase_sync(
    username: str,
    password: str,
    product_url: str,
    option_value: Optional[str] = None,
    quantity: int = 1,
    headless: bool = True,
    timeout_ms: int = 60000,
) -> PurchaseResult:
    """
    상품 URL에서 상품번호 추출 → domeme.domeggook.com/s/{상품번호} 이동 → 로그인 → 구매하기 → 배송정보(직접작성) → 저장
    """
    if not PLAYWRIGHT_AVAILABLE:
        return PurchaseResult(success=False, message="Playwright 미설치", error="pip install playwright && playwright install chromium", logs=["Playwright 미설치"])

    product_no = _extract_product_no(product_url)
    if not product_no:
        return PurchaseResult(success=False, message="상품번호 추출 실패", error="URL에서 상품번호를 찾을 수 없습니다", logs=["상품번호 추출 실패"])

    domeme_order_url = f"{DOMEME_BASE}/s/{product_no}"
    logs_base: List[str] = [f"- 상품번호 추출: {product_no}", f"- domeme 주문 URL: {domeme_order_url}"]

    def _run() -> PurchaseResult:
        logs: List[str] = list(logs_base)
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(headless=headless)
                context = browser.new_context(locale="ko-KR", viewport={"width": 1280, "height": 800})
                page = context.new_page()
                page.set_default_timeout(timeout_ms)

                # 1. 로그인 (도매꾹)
                logs.append("- 로그인 진행 중...")
                page.goto(LOGIN_URL, wait_until="domcontentloaded", timeout=T_NAV)
                page.wait_for_timeout(T_STEP)

                for sel in ['input[name="id"]', '#idInput', 'input[name="mem_id"]']:
                    try:
                        el = page.locator(sel).first
                        if el.count() > 0:
                            el.fill(username)
                            logger.info(f"[도매꾹구매] ID 입력: {sel}")
                            break
                    except Exception:
                        continue
                for sel in ['input[name="pass"]', '#pwInput', 'input[name="mem_pw"]', 'input[name="password"]']:
                    try:
                        el = page.locator(sel).first
                        if el.count() > 0:
                            el.fill(password)
                            logger.info(f"[도매꾹구매] PW 입력: {sel}")
                            break
                    except Exception:
                        continue
                for sel in ['input.formSubmit[type="submit"]', 'input[type="submit"]', 'button[type="submit"]']:
                    try:
                        btn = page.locator(sel).first
                        if btn.count() > 0:
                            btn.click()
                            logger.info(f"[도매꾹구매] 로그인 버튼 클릭: {sel}")
                            break
                    except Exception:
                        continue
                page.wait_for_timeout(T_STEP)
                logs.append("- 로그인 완료")

                # 2. domeme 주문 페이지 이동
                logs.append("- domeme 주문 페이지 이동 중...")
                page.goto(domeme_order_url, wait_until="domcontentloaded", timeout=T_NAV)
                page.wait_for_timeout(T_FAST)

                # 3. 구매하기 클릭
                logs.append("- 구매하기 진행 중...")
                buy_selectors = [
                    'a:has-text("구매하기")',
                    'button:has-text("구매하기")',
                    'input[value="구매하기"]',
                    '#lOptBtnBuy',
                    '.btnBuy',
                ]
                buy_clicked = False
                for sel in buy_selectors:
                    try:
                        btn = page.locator(sel).first
                        if btn.count() > 0 and btn.is_visible():
                            btn.click()
                            page.wait_for_timeout(T_STEP)
                            buy_clicked = True
                            logger.info(f"[도매꾹구매] 구매하기 클릭: {sel}")
                            break
                    except Exception:
                        continue
                if not buy_clicked:
                    logs.append("- 구매하기 버튼을 찾을 수 없음")
                    return PurchaseResult(success=False, message="구매하기 버튼 없음", error="DOM 확인 필요", logs=logs)
                logs.append("- 구매하기 클릭 완료")

                # 폼 입력 구간은 짧은 타임아웃(5초)으로 미매칭 시 빠르게 다음 선택자 시도
                page.set_default_timeout(5000)

                # 4. 배송지선택 → 직접작성
                logs.append("- 배송지 직접작성 선택 중...")
                for sel in ['label:has-text("직접작성")', 'a:has-text("직접작성")', 'input[value*="직접"]', 'label:has-text("배송지선택")']:
                    try:
                        el = page.locator(sel).first
                        if el.count() > 0 and el.is_visible():
                            el.click()
                            page.wait_for_timeout(T_FAST)
                            logger.info(f"[도매꾹구매] 직접작성 선택: {sel}")
                            break
                    except Exception:
                        continue

                # 5. 쇼핑몰 상호 입력
                logs.append("- 쇼핑몰 상호 입력 중...")
                for sel in ['input[name*="shop"]', 'input[name*="mall"]', 'input[placeholder*="쇼핑몰"]', 'input[id*="store"]', 'input[name*="store"]']:
                    try:
                        el = page.locator(sel).first
                        if el.count() > 0 and el.is_visible():
                            el.fill(PLACEHOLDER_STORE_NAME)
                            logger.info(f"[도매꾹구매] 쇼핑몰 상호: {sel}")
                            break
                    except Exception:
                        continue

                # 6. 소비자명 입력
                logs.append("- 소비자명 입력 중...")
                for sel in ['input[name*="consumer"]', 'input[name*="name"]', 'input[placeholder*="소비자"]', 'input[id*="consumer"]']:
                    try:
                        el = page.locator(sel).first
                        if el.count() > 0 and el.is_visible():
                            el.fill(PLACEHOLDER_CONSUMER_NAME)
                            logger.info(f"[도매꾹구매] 소비자명: {sel}")
                            break
                    except Exception:
                        continue

                # 7. 수령지주소: 주소직접입력 체크 후 2번째 입력창(consumer_address1)에 주소 입력
                logs.append("- 주소직접입력 체크 및 수령지주소 입력 중...")
                addr_direct_checked = False
                # 7-1. 주소직접입력 체크박스 (도매매 소비자정보 모달: #lPayWritableAddress 우선)
                try:
                    cb = page.locator("#lPayWritableAddress")
                    if cb.count() > 0 and cb.first.is_visible():
                        if not cb.first.is_checked():
                            cb.first.check()
                        page.wait_for_timeout(T_FAST)
                        addr_direct_checked = True
                        logger.info("[도매꾹구매] 주소직접입력 체크: #lPayWritableAddress")
                except Exception:
                    pass
                if not addr_direct_checked:
                    try:
                        cb = page.get_by_label("주소직접입력")
                        if cb.count() > 0 and cb.first.is_visible():
                            cb.first.check()
                            page.wait_for_timeout(T_FAST)
                            addr_direct_checked = True
                            logger.info("[도매꾹구매] 주소직접입력 체크: get_by_label")
                    except Exception:
                        pass
                if not addr_direct_checked:
                    for sel in [
                        'label:has-text("주소직접입력")',
                        'input[name*="addrDirect"]',
                        'input[id*="addrDirect"]',
                        'input[type="checkbox"][name*="addrDirect"]',
                        'input[type="checkbox"][id*="addrDirect"]',
                    ]:
                        try:
                            loc = page.locator(sel)
                            if loc.count() == 0:
                                continue
                            el = loc.first
                            if not el.is_visible():
                                continue
                            if "label" in sel:
                                el.click()
                                addr_direct_checked = True
                                logger.info(f"[도매꾹구매] 주소직접입력 체크(라벨클릭): {sel}")
                            else:
                                if not el.is_checked():
                                    el.check()
                                addr_direct_checked = True
                                logger.info(f"[도매꾹구매] 주소직접입력 체크: {sel}")
                            if addr_direct_checked:
                                break
                        except Exception:
                            continue
                # 라벨 클릭 보조: "주소직접입력" 텍스트가 있는 클릭 가능 요소
                if not addr_direct_checked:
                    try:
                        page.locator('text=주소직접입력').first.click()
                        page.wait_for_timeout(T_FAST)
                        logger.info("[도매꾹구매] 주소직접입력 체크: text 클릭")
                    except Exception:
                        pass
                page.wait_for_timeout(T_STEP)  # 체크 후 DOM 반영 대기 (readonly 해제됨)
                # 7-2. 주소직접입력 선택 후 우편번호 입력창(consumer_zipcode = tr input[1])에 우편번호 입력
                zip_filled = False
                for zip_sel in ['input[name="consumer_zipcode"]', 'input[name*="zipcode"]', 'input[name*="zip"]', 'input[id*="zipcode"]', 'input[id*="zip"]']:
                    try:
                        zel = page.locator(zip_sel).first
                        if zel.count() > 0 and zel.is_visible():
                            zel.click()
                            page.wait_for_timeout(T_FAST)
                            zel.fill(PLACEHOLDER_ZIPCODE)
                            page.wait_for_timeout(T_FAST)
                            if zel.input_value().strip() != PLACEHOLDER_ZIPCODE:
                                zel.press_sequentially(PLACEHOLDER_ZIPCODE, delay=30)
                            zip_filled = True
                            logger.info(f"[도매꾹구매] 우편번호 입력: {zip_sel}")
                            break
                    except Exception:
                        continue
                if not zip_filled:
                    logs.append("- 우편번호 입력창을 찾지 못함(계속 진행)")
                # 수령지주소: 2번째 입력창(도매매 consumer_address1)에만 입력. 우편/검색 버튼은 건드리지 않음.
                def _is_zip_or_search(el) -> bool:
                    """우편번호 입력창·우편번호검색 버튼 여부: 해당 시 True 반환(클릭/입력 금지)."""
                    try:
                        place = el.get_attribute("placeholder") or ""
                        name = el.get_attribute("name") or ""
                        elem_id = el.get_attribute("id") or ""
                        value = el.get_attribute("value") or ""
                        combined = f"{place} {name} {elem_id} {value}"
                        if "우편" in place or "우편" in name or "검색" in place or "zip" in combined.lower() or "postal" in combined.lower() or "postcode" in combined.lower():
                            return True
                        return False
                    except Exception:
                        return False

                # 도매매 소비자정보: 2번째 주소입력창 = consumer_address1 (우선)
                addr_input_selectors = [
                    'input[name="consumer_address1"]',
                    'input[name*="address"]',
                    'input[name*="addr"]',
                    'input[name*="recv_addr"]',
                    'input[name*="receiver_addr"]',
                    'input[placeholder*="주소"]',
                    'textarea[name*="addr"]',
                    'textarea[placeholder*="주소"]',
                    'input[id*="address"]',
                    'input[id*="addr"]',
                ]
                addr_filled = False
                for sel in addr_input_selectors:
                    try:
                        loc = page.locator(sel)
                        n = loc.count()
                        # 우편 제외 후 첫 번째 = 화면상 2번째 입력창(바로 아래 큰 칸)에만 입력
                        for i in range(n):
                            el = loc.nth(i)
                            if not el.is_visible():
                                continue
                            if _is_zip_or_search(el):
                                continue
                            el.click()
                            page.wait_for_timeout(T_STEP)  # 포커스·편집 가능 대기
                            try:
                                el.fill(PLACEHOLDER_ADDRESS)
                            except Exception:
                                pass
                            page.wait_for_timeout(T_FAST)
                            # fill() 미반영 시(커스텀 입력 등) 한 글자씩 입력
                            try:
                                if el.input_value().strip() != PLACEHOLDER_ADDRESS:
                                    el.click()
                                    page.wait_for_timeout(T_FAST)
                                    el.press_sequentially(PLACEHOLDER_ADDRESS, delay=30)
                            except Exception:
                                pass
                            addr_filled = True
                            logger.info(f"[도매꾹구매] 수령지주소 입력(우편 제외 첫 필드): {sel} nth({i})")
                            break
                    except Exception:
                        continue
                    if addr_filled:
                        break

                # 7-4. 상세주소 입력 (같은 행 input[4] = consumer_address2)
                detail_filled = False
                for detail_sel in [
                    'input[name="consumer_address2"]',
                    'input[name*="address2"]',
                    'input[name*="detail_addr"]',
                    'input[placeholder*="상세"]',
                    'input[name*="addr2"]',
                    'input[id*="address2"]',
                ]:
                    try:
                        del_el = page.locator(detail_sel).first
                        if del_el.count() > 0 and del_el.is_visible():
                            del_el.click()
                            page.wait_for_timeout(T_FAST)
                            del_el.fill(PLACEHOLDER_ADDRESS_DETAIL)
                            page.wait_for_timeout(T_FAST)
                            if del_el.input_value().strip() != PLACEHOLDER_ADDRESS_DETAIL:
                                del_el.press_sequentially(PLACEHOLDER_ADDRESS_DETAIL, delay=30)
                            detail_filled = True
                            logger.info(f"[도매꾹구매] 상세주소 입력: {detail_sel}")
                            break
                    except Exception:
                        continue
                if not detail_filled:
                    logs.append("- 상세주소 입력창을 찾지 못함(계속 진행)")

                # 8. 휴대전화 입력: 010-1234-5678 → 첫 번째 칸 1234, 두 번째 칸 5678 (010은 드롭다운 기본값)
                logs.append("- 휴대전화 입력 중...")
                PLACEHOLDER_MOBILE_MID = "1234"
                PLACEHOLDER_MOBILE_END = "5678"
                phone_selectors = [
                    'input[name*="mobile"]',
                    'input[name*="cell"]',
                    'input[name*="hp"]',
                    'input[name*="phone"]',
                    'input[name*="tel"]',
                    'input[placeholder*="휴대"]',
                    'input[placeholder*="전화"]',
                    'input[id*="mobile"]',
                    'input[id*="phone"]',
                    'input[id*="cell"]',
                ]
                phone_filled = False
                for sel in phone_selectors:
                    try:
                        loc = page.locator(sel)
                        if loc.count() >= 2:
                            first_el = loc.nth(0)
                            second_el = loc.nth(1)
                            if first_el.is_visible() and second_el.is_visible():
                                first_el.fill(PLACEHOLDER_MOBILE_MID)
                                page.wait_for_timeout(T_FAST)
                                second_el.fill(PLACEHOLDER_MOBILE_END)
                                phone_filled = True
                                logger.info(f"[도매꾹구매] 휴대전화 2칸 입력(1234/5678): {sel}")
                                break
                        if not phone_filled and loc.count() >= 1:
                            el = loc.first
                            if el.is_visible():
                                el.fill(PLACEHOLDER_MOBILE_MID)
                                phone_filled = True
                                logger.info(f"[도매꾹구매] 휴대전화 1칸 입력: {sel}")
                                break
                    except Exception:
                        continue
                    if phone_filled:
                        break

                # 9. 저장 클릭
                logs.append("- 저장 진행 중...")
                save_selectors = [
                    'button:has-text("저장")',
                    'input[value="저장"]',
                    'a:has-text("저장")',
                    'button:has-text("확인")',
                    'input[type="submit"][value*="저장"]',
                    'input[type="submit"][value*="확인"]',
                    '.btnSave',
                    '#btnSave',
                    'button[type="submit"]',
                ]
                save_clicked = False
                for sel in save_selectors:
                    try:
                        btn = page.locator(sel).first
                        if btn.count() > 0 and btn.is_visible():
                            btn.click()
                            page.wait_for_timeout(T_STEP)
                            save_clicked = True
                            logger.info(f"[도매꾹구매] 저장 클릭: {sel}")
                            break
                    except Exception:
                        continue
                if save_clicked:
                    logs.append("- 저장 클릭 완료")
                    # 저장 후 페이지(모달 종료·화면 갱신) 로드 완료 대기
                    try:
                        page.wait_for_load_state("load", timeout=15000)
                        page.wait_for_load_state("networkidle", timeout=10000)
                    except Exception:
                        page.wait_for_timeout(2000)
                    logs.append("- 저장 후 페이지 로드 대기 완료")
                    # 주문/결제 페이지로 이동 (저장 후 나타나는 버튼/링크 클릭)
                    page.wait_for_timeout(T_STEP)
                    order_payment_clicked = False
                    for order_sel in [
                        'a:has-text("주문/결제")',
                        'button:has-text("주문/결제")',
                        'a:has-text("결제하기")',
                        'button:has-text("결제하기")',
                        'input[value="주문/결제"]',
                        'input[value="결제하기"]',
                        'a:has-text("주문결제")',
                        'button:has-text("주문결제")',
                        '.btnOrder',
                        '#btnOrder',
                    ]:
                        try:
                            ob = page.locator(order_sel).first
                            if ob.count() > 0 and ob.is_visible():
                                ob.click()
                                page.wait_for_timeout(T_STEP)
                                order_payment_clicked = True
                                logger.info(f"[도매꾹구매] 주문/결제 이동: {order_sel}")
                                logs.append("- 주문/결제 페이지 이동 시도 완료")
                                break
                        except Exception:
                            continue
                    if not order_payment_clicked:
                        logs.append("- 주문/결제 버튼 미발견(수동 진행)")
                    else:
                        # 주문/결제 페이지 로드 후: 약관 동의 → 결제하기
                        page.wait_for_timeout(T_STEP)
                        # 10-1. 약관 동의 (#agreeChkWrap 내 label)
                        agree_clicked = False
                        for agree_sel in ['#agreeChkWrap label', '#agreeChkWrap', 'label[for*="agreeChk"]', '[id="agreeChkWrap"] label']:
                            try:
                                al = page.locator(agree_sel).first
                                if al.count() > 0 and al.is_visible():
                                    al.click()
                                    page.wait_for_timeout(T_FAST)
                                    agree_clicked = True
                                    logger.info(f"[도매꾹구매] 약관 동의: {agree_sel}")
                                    logs.append("- 약관 동의 클릭 완료")
                                    break
                            except Exception:
                                continue
                        if not agree_clicked:
                            logs.append("- 약관 동의 요소 미발견(수동 진행)")
                        # 10-2. 결제하기 버튼 클릭
                        page.wait_for_timeout(T_FAST)
                        pay_clicked = False
                        for pay_sel in [
                            'input[value="결제하기"]',
                            'button:has-text("결제하기")',
                            'input[type="submit"][value*="결제"]',
                            'form div:nth-child(5) input:nth-child(2)',
                            'xpath=/html/body/div[6]/div/div/form[1]/div[5]/input[2]',
                        ]:
                            try:
                                pb = page.locator(pay_sel).first
                                if pb.count() > 0 and pb.is_visible():
                                    pb.click()
                                    page.wait_for_timeout(T_STEP)
                                    pay_clicked = True
                                    logger.info(f"[도매꾹구매] 결제하기 클릭: {pay_sel}")
                                    logs.append("- 결제하기 클릭 완료")
                                    break
                            except Exception:
                                continue
                        if not pay_clicked:
                            logs.append("- 결제하기 버튼 미발견(수동 진행)")
                else:
                    logs.append("- 저장 버튼 미발견(수동 확인 필요)")

                page.set_default_timeout(timeout_ms)  # 원래 타임아웃 복구
                final_url = page.url
                # 창 닫기 금지: headless가 아니면 반환 전 60초 대기(프로세스가 바로 끝나며 창이 닫히는 것 방지)
                if save_clicked and not headless:
                    try:
                        page.wait_for_timeout(60_000)  # 60초 대기(그동안 창 유지)
                    except Exception:
                        pass
                return PurchaseResult(
                    success=True,
                    message="domeme 구매·배송정보 입력 완료" if save_clicked else "구매하기까지 완료, 저장은 수동 확인",
                    cart_url=final_url,
                    logs=logs,
                )

        except PlaywrightTimeout as e:
            err_msg = str(e)[:200]
            logs.append(f"- 타임아웃: {err_msg}")
            return PurchaseResult(success=False, message="타임아웃", error=err_msg, logs=logs)
        except Exception as e:
            logger.exception("[도매꾹구매] 오류")
            err_msg = str(e)[:200]
            logs.append(f"- 실행 오류: {err_msg}")
            return PurchaseResult(success=False, message="실행 오류", error=err_msg, logs=logs)
        finally:
            # 창 닫기 금지: 브라우저를 닫지 않음(주문/결제 화면 확인용)
            pass

    with ThreadPoolExecutor(max_workers=1) as ex:
        future = ex.submit(_run)
        return future.result(timeout=(timeout_ms // 1000) + 30)


def execute_purchase(
    username: str,
    password: str,
    product_url: str,
    option_value: Optional[str] = None,
    quantity: int = 1,
    headless: bool = True,
) -> PurchaseResult:
    """
    도매꾹 구매 실행 (동기 래퍼)
    """
    return _run_purchase_sync(
        username=username,
        password=password,
        product_url=product_url,
        option_value=option_value,
        quantity=quantity,
        headless=headless,
        timeout_ms=60000,
    )
