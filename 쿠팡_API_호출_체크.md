# 쿠팡 API 호출 체크 가이드

## 개요
쿠팡 API가 제대로 호출되고 있는지 확인하는 방법입니다.

## 체크 항목

### 1. 백엔드 서비스 실행 확인
```bash
# API Gateway 확인 (포트 8000)
curl http://localhost:8000/api/marketplace/health

# Marketplace Service 확인 (포트 8003)
curl http://localhost:8003/health
```

### 2. 환경 변수 설정 확인
```bash
export COUPANG_ACCESS_KEY=your_access_key
export COUPANG_SECRET_KEY=your_secret_key
```

### 3. 체크 스크립트 실행
```bash
python check_coupang_api.py
```

## 호출 흐름

1. **프론트엔드** (`ApiTestPageStoreMode.tsx`)
   - 쿠팡 API 요청 생성
   - `X-Coupang-Access-Key`, `X-Coupang-Secret-Key` 헤더에 키 전달
   - 백엔드 프록시로 요청: `/api/marketplace/proxy/{path}`

2. **백엔드 프록시** (`marketplace_service/main.py`)
   - `X-Coupang-Access-Key`, `X-Coupang-Secret-Key` 헤더에서 키 추출
   - HMAC 서명 생성 (`coupang.py`)
   - `Authorization` 헤더에 서명 추가
   - 쿠팡 API로 실제 요청 전달

3. **쿠팡 API** (`https://api-gateway.coupang.com`)
   - HMAC 서명 검증
   - API 처리 및 응답 반환

## 로그 확인

### 백엔드 로그에서 확인할 내용

1. **프록시 요청 수신**
   ```
   [프록시 함수 호출됨!] POST /api/marketplace/proxy/...
   [프록시] path 변수: ...
   ```

2. **HMAC 서명 생성**
   ```
   [HMAC 서명 생성] datetime: ...
   [HMAC 서명 생성] method: ...
   [HMAC 서명 생성] path: ...
   [HMAC 서명 생성] signature: ...
   ```

3. **쿠팡 API 호출**
   ```
   [프록시] 쿠팡 API 호출 시작: GET https://api-gateway.coupang.com/...
   [프록시] 쿠팡 API 응답 수신: 200
   ```

4. **오류 발생 시**
   ```
   [프록시] 401 오류 응답 본문: ...
   [프록시] HTTP 상태 오류: ...
   ```

## 문제 해결

### 401 Unauthorized
- **원인**: Access Key 또는 Secret Key가 잘못됨
- **해결**: 환경 변수 확인 및 재설정

### 403 Forbidden
- **원인**: API 권한 없음 또는 잘못된 API 경로
- **해결**: 쿠팡 API 문서에서 올바른 경로 확인

### 404 Not Found
- **원인**: 잘못된 API 경로
- **해결**: API 경로 확인 (vendorId, userId 등 파라미터 확인)

### 타임아웃
- **원인**: 네트워크 문제 또는 쿠팡 API 서버 응답 지연
- **해결**: 네트워크 연결 확인, 타임아웃 시간 증가

### HMAC 서명 오류
- **원인**: 서명 생성 로직 오류 또는 시간 동기화 문제
- **해결**: 
  - 서버 시간이 UTC로 올바르게 설정되어 있는지 확인
  - `coupang.py`의 서명 생성 로직 확인

## 주요 파일

- `backend/services/marketplace_service/main.py` - 프록시 엔드포인트
- `backend/services/marketplace_service/utils/coupang.py` - HMAC 서명 생성
- `frontend/src/components/ApiTestPageStoreMode.tsx` - 프론트엔드 API 테스트 페이지
- `frontend/src/utils/coupang.ts` - 프론트엔드 쿠팡 유틸리티
- `check_coupang_api.py` - 체크 스크립트

## 테스트 방법

1. 프론트엔드에서 API 테스트 페이지 접근 (`/sellers/api-test`)
2. 쿠팡 스토어 선택
3. API 선택 (예: 출고지 목록 조회)
4. Send 버튼 클릭
5. 응답 확인 및 백엔드 로그 확인
