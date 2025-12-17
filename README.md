# AutoSelling - 다중 플랫폼 자동 판매 시스템

React + Python FastAPI 기반 마이크로서비스 아키텍처로 구성된 다중 쇼핑몰 크롤링 및 자동 판매 시스템입니다.

## 🎯 주요 기능

### 다중 소스 크롤링
- 도매꾹
- ESM플러스
- 텐바이텐
- 알리익스프레스
- 기타 사이트 확장 가능

### 다중 플랫폼 판매
- 쿠팡
- 네이버 스마트스토어
- 지마켓
- 옥션
- 기타 플랫폼 확장 가능

### 자동화
- 스케줄 기반 자동 크롤링
- 자동 카테고리 매핑
- 자동 상품 등록
- 가격 동기화

## 🏗️ 아키텍처

```
┌─────────────────────────────────────┐
│    React Frontend (포트 5173)       │
└──────────────────┬──────────────────┘
                   │
┌──────────────────▼──────────────────┐
│      API Gateway (포트 8000)         │
│      모든 요청의 진입점                │
└──┬──────────────┬──────────────┬─────┘
   │              │              │
┌──▼──┐      ┌───▼───┐     ┌───▼────┐
│Product│     │Crawling│     │Market  │
│Service│     │Service │     │place   │
│ :8001│     │ :8002  │     │Service │
└──┬───┘     └───┬───┘     │ :8003  │
   │             │         └────────┘
   │             │
   └──────┬──────┘
          │
     SQL Server
```

## 📦 프로젝트 구조

```
AutoSelling/
├── frontend/                    # React 프론트엔드
│   ├── src/
│   │   ├── api/                 # API 클라이언트
│   │   ├── components/          # React 컴포넌트
│   │   └── App.tsx
│   └── package.json
│
├── backend/                     # Python FastAPI 백엔드
│   ├── services/
│   │   ├── api_gateway/         # API Gateway
│   │   ├── product_service/     # 상품 관리 서비스
│   │   ├── crawling_service/    # 크롤링 서비스
│   │   │   ├── crawlers/        # 크롤러 모듈
│   │   │   └── utils.py         # 유틸리티
│   │   └── marketplace_service/ # 마켓플레이스 서비스
│   └── shared/                  # 공통 라이브러리
│
├── AS_AllTables_DropCreate.sql # 데이터베이스 스키마 (통합)
└── docker-compose.yml          # Docker Compose 설정
```

## 🚀 시작하기

### 빠른 시작 (가장 간단)

```bash
# Windows
START_ALL.bat
```

이 스크립트 하나로 모든 서비스를 시작합니다!

### 사전 요구사항

- Node.js 18+
- Python 3.11+
- SQL Server 2019+
- Docker (선택사항)

### 실행 방법

#### 방법 1: 전체 시스템 실행 (추천)

```bash
# Windows
START_ALL.bat

# 또는 통합 실행
python main.py
```

모든 서비스를 하나의 포트(8000)로 통합하여 실행합니다.

#### 방법 2: 백엔드만 실행

**통합 실행 (추천):**
```bash
python main.py
```

**Windows (자동화 스크립트):**
```bash
START_BACKEND.bat
```

**수동 실행 (개별 서비스 - 개발/디버깅용):**
```bash
# 1. API Gateway (포트 8000)
cd backend/services/api_gateway
pip install -r requirements.txt
python main.py

# 2. Product Service (포트 8001) - 새 터미널
cd backend/services/product_service
pip install -r requirements.txt
python main.py

# 3. Crawling Service (포트 8002) - 새 터미널
cd backend/services/crawling_service
pip install -r requirements.txt
python main.py

# 4. Marketplace Service (포트 8003) - 새 터미널
cd backend/services/marketplace_service
pip install -r requirements.txt
python main.py
```

#### 방법 3: Docker Compose (추천)

```bash
# 전체 서비스 실행
docker-compose up -d

# 로그 확인
docker-compose logs -f

# 서비스 중지
docker-compose down
```

#### 방법 4: 프론트엔드만 실행

**Windows (자동화 스크립트):**
```bash
START_FRONTEND.bat
```

**수동 실행:**
```bash
cd frontend
npm install  # 최초 1회만
npm run dev
```

서버가 시작되면 브라우저에서 http://localhost:5173 접속

### 서비스 접속

- **Frontend**: http://localhost:5173
- **API Gateway**: http://localhost:8000 (모든 API 요청의 단일 진입점)
- **API 문서**: http://localhost:8000/docs

### API 엔드포인트 구조

모든 API 요청은 API Gateway(`http://localhost:8000`)를 통해 접근합니다:

- **Product Service**: `/api/product/*`
  - 예: `/api/product/products`, `/api/product/crawling/start`
- **Crawling Service**: `/api/crawling/*`
  - 예: `/api/crawling/sites`, `/api/crawling/crawl/domeggook`
- **Marketplace Service**: `/api/marketplace/*`
  - 예: `/api/marketplace/providers`, `/api/marketplace/upload`

## 📡 API 엔드포인트 예시

**Product Service:**
- `GET /api/product/products` - 상품 목록
- `GET /api/product/products/{id}` - 상품 상세
- `POST /api/product/crawling/start` - 크롤링 시작
- `GET /api/product/jobs` - 크롤링 작업 목록

**Crawling Service:**
- `GET /api/crawling/sites` - 크롤링 사이트 목록
- `POST /api/crawling/crawl/domeggook` - 도매꾹 크롤링 실행

**Marketplace Service:**
- `GET /api/marketplace/providers` - 마켓플레이스 목록
- `POST /api/marketplace/upload` - 상품 업로드

## 🔧 환경 설정

### 백엔드 환경 변수

각 서비스는 환경 변수로 설정을 관리합니다:

```bash
# .env 파일 예시 (Docker Compose 사용 시)
DATABASE_URL=mssql+pyodbc://user:pass@host/db?driver=ODBC+Driver+17+for+SQL+Server

# Docker 내부 네트워크에서 사용되는 서비스 URL (docker-compose.yml에서 자동 설정)
PRODUCT_SERVICE_URL=http://product-service:8001
CRAWLING_SERVICE_URL=http://crawling-service:8002
MARKETPLACE_SERVICE_URL=http://marketplace-service:8003
```

### 프론트엔드 환경 변수

`frontend/.env` 파일:

```
VITE_API_BASE_URL=http://localhost:8000
```

## 🗄️ 데이터베이스 설정

### 데이터베이스 생성

**SQL Server Management Studio (SSMS)에서 실행:**

```sql
-- 모든 테이블 DROP/CREATE (주의: 모든 데이터 삭제됨)
-- AS_AllTables_DropCreate.sql 파일 실행
```

**또는 sqlcmd 사용:**

```powershell
sqlcmd -S . -i AS_AllTables_DropCreate.sql
```

### 데이터베이스 구조

**테이블 목록 (역할 기반 권한 체크 시스템):**
1. AS_UserGroups (사용자 그룹)
2. AS_Roles (역할)
3. AS_Menus (메뉴)
4. AS_Users (사용자)
5. AS_PagePermissions (페이지 권한)
6. AS_UserRoles (사용자-역할 매핑)
7. AS_RolePagePermissions (역할-페이지 권한 매핑) - 모든 권한 체크는 이 테이블 기반
8. AS_CrawlingSites (크롤링 사이트)
9. AS_CrawlingJobs (크롤링 작업)
10. AS_Schedulers (스케줄러)
11. AS_SystemLogs (시스템 로그)
12. AS_Products (상품)

### 연결 문자열 설정

**Product Service 환경 변수:**

```bash
# Windows PowerShell
$env:DATABASE_URL="mssql+pyodbc://user:pass@host/db?driver=ODBC+Driver+17+for+SQL+Server&TrustServerCertificate=yes"
```

## 📦 패키지 설치

### 백엔드 패키지 설치

```bash
# 각 서비스 디렉토리에서
cd backend/services/product_service
pip install -r requirements.txt

cd ../crawling_service
pip install -r requirements.txt

cd ../marketplace_service
pip install -r requirements.txt

cd ../api_gateway
pip install -r requirements.txt
```

### 프론트엔드 패키지 설치

```bash
cd frontend
npm install
```

## ⏰ 스케줄러 자동 실행

### 스케줄러 기능

백그라운드에서 자동으로 스케줄러 작업을 실행합니다.

**지원하는 JobCycle 형식:**

#### 분/시간/일 단위
- `"5분"` - 5분마다 실행
- `"10분"` - 10분마다 실행
- `"30분"` - 30분마다 실행
- `"1시간"` - 1시간마다 실행
- `"2시간"` - 2시간마다 실행
- `"1일"` - 1일마다 실행

#### 매일/매주
- `"매일"` - 매일 자정 실행
- `"매주 월요일"` - 매주 월요일 자정 실행
- `"매주 화요일"` - 매주 화요일 자정 실행
- (수요일~일요일도 동일하게 지원)

#### Cron 형식
- `"0 0 * * *"` - 매일 자정 (분 시 일 월 요일)
- `"0 */6 * * *"` - 6시간마다
- 기타 표준 cron 형식 지원

### 스케줄러 등록

프론트엔드 또는 API를 통해 스케줄러를 등록하면 자동으로 백그라운드에서 실행됩니다.

**예시:**
- 작업구분: `crawling`
- 사이트: `domaekkuk`
- 작업내용: `베스트100`
- 작업수량: `10`
- 작업주기: `5분`
- 상태: `Active`

이렇게 등록하면 5분마다 자동으로 도매꾹 베스트 상품을 크롤링합니다.

## 🛠️ 개발 가이드

### 새 서비스 추가

1. `backend/services/` 폴더에 새 서비스 디렉토리 생성
2. `main.py`, `requirements.txt`, `Dockerfile` 생성
3. `docker-compose.yml`에 서비스 추가
4. `api_gateway/main.py`의 `SERVICES` 딕셔너리에 추가

### 새 크롤링 사이트 추가

1. `backend/services/crawling_service/crawlers/` 폴더에 새 크롤러 구현
2. `crawling_service/main.py`에 엔드포인트 추가

### 새 마켓플레이스 추가

1. `marketplace_service/` 폴더에 새 프로바이더 구현
2. API 엔드포인트 추가

## 🐳 Docker

### 전체 서비스 실행

```bash
docker-compose up --build
```

### 개별 서비스 빌드

```bash
docker build -t autoselling-api-gateway ./backend/services/api_gateway
docker build -t autoselling-product-service ./backend/services/product_service
docker build -t autoselling-crawling-service ./backend/services/crawling_service
docker build -t autoselling-marketplace-service ./backend/services/marketplace_service
```

## 🔐 권한 관리 시스템

### 역할 기반 권한 체크 (RBAC)

모든 권한 체크는 **RolePagePermission** 테이블을 기반으로 합니다.

**권한 체크 순서:**
1. ADMIN 역할을 가진 사용자는 모든 페이지 접근 가능
2. 역할 기반 권한 확인 (RolePagePermission)
3. 권한이 없으면 접근 거부

**테이블 구조:**
- `AS_Roles`: 역할 정의 (ADMIN, USER 등)
- `AS_UserRoles`: 사용자-역할 매핑
- `AS_PagePermissions`: 페이지 권한 정의
- `AS_RolePagePermissions`: 역할-페이지 권한 매핑

## 🐛 문제 해결

### 포트가 이미 사용 중인 경우

```bash
# Windows에서 포트 사용 확인
netstat -ano | findstr :8000

# 프로세스 종료
taskkill /PID [PID번호] /F
```

### 의존성 설치 오류

```bash
# pip 업그레이드
python -m pip install --upgrade pip

# 가상환경 재생성
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
```

### 데이터베이스 연결 오류

- SQL Server가 실행 중인지 확인
- 연결 문자열의 호스트, 포트, 인증 정보 확인
- 방화벽 설정 확인

### 프론트엔드 포트 문제

Vite는 기본적으로 5173 포트를 사용합니다. 포트가 사용 중이면 자동으로 다른 포트를 사용합니다.

수동으로 포트를 변경하려면:
```bash
npm run dev -- --port 3000
```

## 📝 TODO

- [ ] 인증/인가 구현 (JWT)
- [ ] 서비스 간 통신 보안 강화
- [ ] 로깅 및 모니터링 (ELK Stack)
- [ ] 메시지 큐 연동 (RabbitMQ/Kafka)
- [ ] 캐싱 레이어 (Redis)
- [ ] Rate Limiting
- [ ] Circuit Breaker 패턴

## 📞 문의

프로젝트 관련 문의는 개발팀에 연락하세요.

---

**버전**: 2.0.0  
**최종 수정**: 2025-01-11  
**개발팀**: AutoSelling Development Team
