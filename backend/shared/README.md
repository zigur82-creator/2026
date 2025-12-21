# AutoSelling 공통 라이브러리

MSA 아키텍처를 위한 공통 모듈입니다.

## 구조

```
shared/
├── common/          # 공통 유틸리티
│   ├── config.py    # 설정 관리
│   ├── logger.py    # 로깅
│   ├── exceptions.py # 예외 클래스
│   ├── service_client.py # 서비스 간 통신 클라이언트
│   └── middleware.py # 미들웨어
├── api/             # API 공통 모듈
│   ├── schemas.py   # 공통 스키마
│   └── router.py    # 공통 라우터
└── README.md
```

## 사용법

### 설정 사용

```python
from shared.common import config

# 서비스 URL 가져오기
product_url = config.PRODUCT_SERVICE_URL

# 데이터베이스 설정
db_config = config.get_database_config()
```

### 서비스 클라이언트 사용

```python
from shared.common import ServiceClientFactory, config

# 서비스 클라이언트 가져오기
client = ServiceClientFactory.get_client(
    service_name="product",
    base_url=config.PRODUCT_SERVICE_URL
)

# 요청 보내기
response = await client.get("/api/products")
```

### 예외 처리

```python
from shared.common import (
    ServiceUnavailableException,
    ServiceTimeoutException,
    ValidationException
)

try:
    # 서비스 호출
    pass
except ServiceUnavailableException as e:
    # 서비스 사용 불가 처리
    pass
except ServiceTimeoutException as e:
    # 타임아웃 처리
    pass
```

### 로깅

```python
from shared.common import setup_logger

logger = setup_logger(__name__)
logger.info("로그 메시지")
```

## 설치

각 서비스의 `requirements.txt`에 다음을 추가:

```
# 공통 라이브러리 사용을 위해 shared 디렉토리를 PYTHONPATH에 추가
# 또는 pip install -e ../shared (setup.py 필요)
```

