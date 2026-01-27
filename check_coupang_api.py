#!/usr/bin/env python3
"""
쿠팡 API 호출 체크 스크립트
백엔드 프록시와 쿠팡 API 호출이 제대로 작동하는지 확인
"""
import os
import sys
import requests
import json
from datetime import datetime, timezone
import hmac
import hashlib

def generate_hmac_signature(method: str, path: str, query: str, access_key: str, secret_key: str) -> str:
    """HMAC 서명 생성"""
    now = datetime.now(timezone.utc)
    datetime_str = now.strftime("%y%m%dT%H%M%SZ")
    
    query_str = query if query else ""
    message = datetime_str + method.upper() + path + query_str
    
    signature = hmac.new(
        secret_key.encode('utf-8'),
        message.encode('utf-8'),
        hashlib.sha256
    ).hexdigest()
    
    authorization = f"CEA algorithm=HmacSHA256, access-key={access_key}, signed-date={datetime_str}, signature={signature}"
    return authorization

def check_backend_proxy():
    """백엔드 프록시 서비스 확인"""
    print("\n" + "="*80)
    print("1. 백엔드 프록시 서비스 체크")
    print("="*80)
    
    try:
        # API Gateway를 통한 마켓플레이스 서비스 헬스체크
        response = requests.get("http://localhost:8000/api/marketplace/health", timeout=5)
        if response.status_code == 200:
            print("✓ 백엔드 프록시 서비스 정상 작동")
            print(f"  응답: {response.json()}")
            return True
        else:
            print(f"✗ 백엔드 프록시 서비스 응답 오류: {response.status_code}")
            return False
    except requests.exceptions.ConnectionError:
        print("✗ 백엔드 프록시 서비스에 연결할 수 없습니다.")
        print("  - API Gateway가 실행 중인지 확인하세요 (포트 8000)")
        print("  - Marketplace Service가 실행 중인지 확인하세요 (포트 8003)")
        return False
    except Exception as e:
        print(f"✗ 백엔드 프록시 서비스 체크 실패: {e}")
        return False

def check_coupang_api_config():
    """쿠팡 API 설정 확인"""
    print("\n" + "="*80)
    print("2. 쿠팡 API 설정 체크")
    print("="*80)
    
    access_key = os.getenv("COUPANG_ACCESS_KEY")
    secret_key = os.getenv("COUPANG_SECRET_KEY")
    
    if not access_key:
        print("✗ COUPANG_ACCESS_KEY 환경변수가 설정되지 않았습니다.")
        print("  export COUPANG_ACCESS_KEY=your_access_key")
        return False, None, None
    
    if not secret_key:
        print("✗ COUPANG_SECRET_KEY 환경변수가 설정되지 않았습니다.")
        print("  export COUPANG_SECRET_KEY=your_secret_key")
        return False, None, None
    
    print(f"✓ COUPANG_ACCESS_KEY: {access_key[:10]}...{access_key[-4:]}")
    print(f"✓ COUPANG_SECRET_KEY: {'*' * len(secret_key)}")
    
    return True, access_key, secret_key

def test_hmac_signature(access_key: str, secret_key: str):
    """HMAC 서명 생성 테스트"""
    print("\n" + "="*80)
    print("3. HMAC 서명 생성 테스트")
    print("="*80)
    
    try:
        method = "GET"
        path = "/v2/providers/openapi/apis/api/v5/vendors/A01300876/outboundShippingCenters"
        query = "userId=test"
        
        signature = generate_hmac_signature(method, path, query, access_key, secret_key)
        
        print(f"✓ HMAC 서명 생성 성공")
        print(f"  Method: {method}")
        print(f"  Path: {path}")
        print(f"  Query: {query}")
        print(f"  Authorization: {signature[:80]}...")
        
        return True
    except Exception as e:
        print(f"✗ HMAC 서명 생성 실패: {e}")
        return False

def test_proxy_request(access_key: str, secret_key: str):
    """프록시를 통한 쿠팡 API 호출 테스트"""
    print("\n" + "="*80)
    print("4. 프록시를 통한 쿠팡 API 호출 테스트")
    print("="*80)
    
    # 간단한 GET 요청 테스트 (출고지 목록 조회)
    test_path = "/v2/providers/openapi/apis/api/v5/vendors/A01300876/outboundShippingCenters"
    test_query = "userId=test"
    
    proxy_url = f"http://localhost:8000/api/marketplace/proxy{test_path}?{test_query}"
    
    headers = {
        "X-Target-Base-Url": "https://api-gateway.coupang.com",
        "X-Coupang-Access-Key": access_key,
        "X-Coupang-Secret-Key": secret_key,
        "Content-Type": "application/json"
    }
    
    print(f"요청 URL: {proxy_url}")
    print(f"타겟 Base URL: https://api-gateway.coupang.com")
    print(f"Path: {test_path}")
    print(f"Query: {test_query}")
    
    try:
        response = requests.get(proxy_url, headers=headers, timeout=30)
        
        print(f"\n응답 상태 코드: {response.status_code}")
        
        if response.status_code == 200:
            print("✓ 쿠팡 API 호출 성공")
            try:
                data = response.json()
                print(f"응답 데이터 (처음 200자): {json.dumps(data, ensure_ascii=False)[:200]}...")
            except:
                print(f"응답 본문: {response.text[:200]}...")
        elif response.status_code == 401:
            print("✗ 인증 실패 (401)")
            print("  - Access Key와 Secret Key를 확인하세요")
            print(f"  응답: {response.text[:500]}")
        elif response.status_code == 403:
            print("✗ 권한 없음 (403)")
            print(f"  응답: {response.text[:500]}")
        elif response.status_code == 404:
            print("✗ 리소스를 찾을 수 없음 (404)")
            print("  - API 경로를 확인하세요")
            print(f"  응답: {response.text[:500]}")
        else:
            print(f"✗ API 호출 실패 ({response.status_code})")
            print(f"  응답: {response.text[:500]}")
        
        return response.status_code == 200
        
    except requests.exceptions.Timeout:
        print("✗ 요청 시간 초과")
        return False
    except requests.exceptions.ConnectionError:
        print("✗ 백엔드 프록시에 연결할 수 없습니다.")
        print("  - API Gateway가 실행 중인지 확인하세요")
        return False
    except Exception as e:
        print(f"✗ 요청 실패: {e}")
        return False

def main():
    print("="*80)
    print("쿠팡 API 호출 체크 스크립트")
    print("="*80)
    
    # 1. 백엔드 프록시 체크
    if not check_backend_proxy():
        print("\n백엔드 프록시 서비스를 먼저 시작하세요.")
        sys.exit(1)
    
    # 2. 쿠팡 API 설정 체크
    config_ok, access_key, secret_key = check_coupang_api_config()
    if not config_ok:
        print("\n쿠팡 API 설정을 확인하세요.")
        sys.exit(1)
    
    # 3. HMAC 서명 생성 테스트
    if not test_hmac_signature(access_key, secret_key):
        print("\nHMAC 서명 생성에 문제가 있습니다.")
        sys.exit(1)
    
    # 4. 프록시를 통한 실제 API 호출 테스트
    if not test_proxy_request(access_key, secret_key):
        print("\n쿠팡 API 호출에 문제가 있습니다.")
        print("\n체크리스트:")
        print("  1. COUPANG_ACCESS_KEY와 COUPANG_SECRET_KEY가 올바른지 확인")
        print("  2. API Gateway가 실행 중인지 확인 (포트 8000)")
        print("  3. Marketplace Service가 실행 중인지 확인 (포트 8003)")
        print("  4. 쿠팡 API 문서에서 올바른 API 경로인지 확인")
        sys.exit(1)
    
    print("\n" + "="*80)
    print("✓ 모든 체크 통과!")
    print("="*80)

if __name__ == "__main__":
    main()
