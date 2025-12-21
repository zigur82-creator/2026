# AutoSelling MSA 아키텍처 문서

## 개요

AutoSelling은 마이크로서비스 아키텍처(MSA)를 기반으로 구축된 시스템입니다.

## 아키텍처 다이어그램

```
┌─────────────────────────────────────────────────────────┐
│                    Frontend (React)                      │
└──────────────────────┬──────────────────────────────────┘
                       │
                       │ HTTP/REST
                       │
┌──────────────────────▼──────────────────────────────────┐
│              API Gateway (Port 8000)                      │
│  - 라우팅                                                │
│  - 인증/인가                                             │
│  - 로깅                                                  │
│  - 요청/응답 변환                                         │
└──┬──────────────┬──────────────┬────────────────────────┘
   │              │              │
   │              │              │
   ▼              ▼              ▼
┌─────────┐  ┌──────────┐  ┌─────────────┐
│ Product │  │ Crawling │  │ Marketplace │
│ Service │  │ Service  │  │   Service   │
│ :8001   │  │ :8002    │  │   :8003     │
└────┬────┘  └────┬─────┘  └──────┬──────┘
     │            │                │
     └────────────┴────────────────┘
                    │
                    ▼
            ┌──────────────┐
            │   Database   │
            │  (SQL Server) │
            └──────────────┘
```

## 서비스 구성

### 1. API Gateway (Port 8000)
- **역할**: 모든 클라이언트 요청의 진입점
- **기능**:
  - 요청 라우팅
  - 인증/인가 처리
  - 로깅 및 모니터링
  - 서비스 헬스체크
  - 요청/응답 변환

### 2. Product Service (Port 8001)
- **역할**: 상품 및 사용자 관리
- **기능**:
  - 상품 CRUD
  - 사용자 인증/인가
  - 권한 관리
  - 구독/결제 관리
  - 스케줄러 관리
  - 시스템 로그

### 3. Crawling Service (Port 8002)
- **역할**: 웹 크롤링 작업 수행
- **기능**:
  - 상품 정보 크롤링
  - 크롤링 작업 스케줄링
  - 크롤링 결과 저장

### 4. Marketplace Service (Port 8003)
- **역할**: 마켓플레이스 연동
- **기능**:
  - 쿠팡 API 연동
  - 상품 등록/수정/삭제
  - 주문 관리

## 공통 라이브러리 (shared)

### 구조
```
shared/
├── common/          # 공통 유틸리티
│   ├── config.py    # 설정 관리
│   ├── logger.py    # 로깅
│   ├── exceptions.py # 예외 클래스
│   ├── service_client.py # 서비스 간 통신
│   └── middleware.py # 미들웨어
└── api/             # API 공통 모듈
    ├── schemas.py   # 공통 스키마
    └── router.py    # 공통 라우터
```

### 주요 기능

#### 1. 설정 관리 (config.py)
- 환경 변수 기반 설정
- 서비스 URL 관리
- 데이터베이스 설정

#### 2. 서비스 클라이언트 (service_client.py)
- 표준화된 서비스 간 통신
- 자동 재시도
- 타임아웃 처리
- 에러 핸들링

#### 3. 예외 처리 (exceptions.py)
- 표준화된 예외 클래스
- 서비스별 예외 타입
- 에러 코드 관리

## 서비스 간 통신

### 통신 방식
- **HTTP/REST**: 동기 통신
- **서비스 클라이언트**: 표준화된 통신 인터페이스

### 통신 흐름
1. API Gateway가 요청 수신
2. 라우팅 규칙에 따라 대상 서비스 결정
3. ServiceClient를 통해 서비스 호출
4. 응답 반환 및 로깅

## 데이터베이스

- **타입**: SQL Server
- **접근**: Product Service만 직접 접근
- **다른 서비스**: Product Service를 통해 데이터 접근

## 배포

### Docker Compose
```yaml
services:
  api-gateway:      # Port 8000
  product-service:  # Port 8001 (내부)
  crawling-service: # Port 8002 (내부)
  marketplace-service: # Port 8003 (내부)
```

### 네트워크
- 모든 서비스는 `autoselling-network`에 연결
- API Gateway만 외부 포트 노출
- 서비스 간 통신은 내부 네트워크 사용

## 환경 변수

### 공통
- `ENV`: 환경 (development/production)
- `LOG_LEVEL`: 로그 레벨
- `DATABASE_URL`: 데이터베이스 연결 문자열

### 서비스별
- `PRODUCT_SERVICE_URL`: Product Service URL
- `CRAWLING_SERVICE_URL`: Crawling Service URL
- `MARKETPLACE_SERVICE_URL`: Marketplace Service URL

## 보안

### 인증
- JWT 기반 인증
- API Gateway에서 토큰 검증
- 서비스 간 통신은 내부 네트워크 사용

### 권한
- 역할 기반 접근 제어 (RBAC)
- 페이지별 권한 관리

## 모니터링

### 헬스체크
- 각 서비스: `/health`
- API Gateway: `/health` (모든 서비스 상태 포함)

### 로깅
- 구조화된 로깅
- 요청/응답 로깅
- 에러 로깅

## 확장성

### 수평 확장
- 각 서비스를 독립적으로 스케일링 가능
- 로드밸런서를 통한 트래픽 분산

### 수직 확장
- 서비스별 리소스 조정 가능

## 향후 개선 사항

1. **서비스 디스커버리**
   - Consul 또는 Eureka 도입
   - 동적 서비스 등록/해제

2. **메시지 큐**
   - RabbitMQ 또는 Kafka 도입
   - 비동기 통신 지원

3. **API 버저닝**
   - API 버전 관리
   - 하위 호환성 유지

4. **캐싱**
   - Redis 도입
   - 성능 최적화

5. **모니터링**
   - Prometheus + Grafana
   - 분산 추적 (Jaeger)

## 참고 자료

- [공통 라이브러리 문서](./shared/README.md)
- [서비스별 README](./services/*/README.md)

