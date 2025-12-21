"""
공통 설정 관리
"""
import os
from typing import Optional, Dict
from dataclasses import dataclass


@dataclass
class DatabaseConfig:
    """데이터베이스 설정"""
    url: str
    pool_size: int = 10
    max_overflow: int = 20
    pool_timeout: int = 30
    echo: bool = False


@dataclass
class ServiceConfig:
    """서비스 설정"""
    name: str
    url: str
    timeout: float = 30.0
    retry_count: int = 3


class Config:
    """애플리케이션 설정"""
    
    # 환경
    ENV: str = os.getenv("ENV", "development")
    DEBUG: bool = os.getenv("DEBUG", "false").lower() == "true"
    
    # 데이터베이스
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL",
        "mssql+pyodbc://mkapi:akvmfzh1!@@211.233.51.65/mkapi_godohosting_com?driver=ODBC+Driver+17+for+SQL+Server&TrustServerCertificate=yes"
    )
    DATABASE_POOL_SIZE: int = int(os.getenv("DATABASE_POOL_SIZE", "10"))
    DATABASE_MAX_OVERFLOW: int = int(os.getenv("DATABASE_MAX_OVERFLOW", "20"))
    
    # 서비스 URL
    PRODUCT_SERVICE_URL: str = os.getenv("PRODUCT_SERVICE_URL", "http://localhost:8001")
    CRAWLING_SERVICE_URL: str = os.getenv("CRAWLING_SERVICE_URL", "http://localhost:8002")
    MARKETPLACE_SERVICE_URL: str = os.getenv("MARKETPLACE_SERVICE_URL", "http://localhost:8003")
    API_GATEWAY_URL: str = os.getenv("API_GATEWAY_URL", "http://localhost:8000")
    
    # 서비스 타임아웃
    SERVICE_TIMEOUT: float = float(os.getenv("SERVICE_TIMEOUT", "30.0"))
    SERVICE_RETRY_COUNT: int = int(os.getenv("SERVICE_RETRY_COUNT", "3"))
    
    # 로깅
    LOG_LEVEL: str = os.getenv("LOG_LEVEL", "INFO")
    LOG_FORMAT: str = os.getenv(
        "LOG_FORMAT",
        "%(asctime)s - %(name)s - %(levelname)s - %(message)s"
    )
    
    # 인증
    JWT_SECRET: Optional[str] = os.getenv("JWT_SECRET")
    JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
    JWT_EXPIRATION: int = int(os.getenv("JWT_EXPIRATION", "3600"))
    
    # API Gateway
    API_GATEWAY_ENABLED: bool = os.getenv("API_GATEWAY_ENABLED", "true").lower() == "true"
    
    @classmethod
    def get_database_config(cls) -> DatabaseConfig:
        """데이터베이스 설정 반환"""
        return DatabaseConfig(
            url=cls.DATABASE_URL,
            pool_size=cls.DATABASE_POOL_SIZE,
            max_overflow=cls.DATABASE_MAX_OVERFLOW
        )
    
    @classmethod
    def get_service_configs(cls) -> Dict[str, ServiceConfig]:
        """서비스 설정 반환"""
        return {
            "product": ServiceConfig(
                name="product",
                url=cls.PRODUCT_SERVICE_URL,
                timeout=cls.SERVICE_TIMEOUT,
                retry_count=cls.SERVICE_RETRY_COUNT
            ),
            "crawling": ServiceConfig(
                name="crawling",
                url=cls.CRAWLING_SERVICE_URL,
                timeout=cls.SERVICE_TIMEOUT,
                retry_count=cls.SERVICE_RETRY_COUNT
            ),
            "marketplace": ServiceConfig(
                name="marketplace",
                url=cls.MARKETPLACE_SERVICE_URL,
                timeout=cls.SERVICE_TIMEOUT,
                retry_count=cls.SERVICE_RETRY_COUNT
            ),
        }
    
    @classmethod
    def get_service_url(cls, service_name: str) -> str:
        """서비스 URL 반환"""
        service_configs = cls.get_service_configs()
        if service_name in service_configs:
            return service_configs[service_name].url
        raise ValueError(f"Unknown service: {service_name}")


config = Config()
