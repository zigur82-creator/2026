"""
공통 설정 관리
"""
import os
from typing import Optional

class Config:
    """애플리케이션 설정"""
    
    # 데이터베이스
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL",
        "mssql+pyodbc://mkapi:akvmfzh1!@@211.233.51.65/mkapi_godohosting_com?driver=ODBC+Driver+17+for+SQL+Server&TrustServerCertificate=yes"
    )
    
    # 서비스 URL
    PRODUCT_SERVICE_URL: str = os.getenv("PRODUCT_SERVICE_URL", "http://localhost:8001")
    CRAWLING_SERVICE_URL: str = os.getenv("CRAWLING_SERVICE_URL", "http://localhost:8002")
    MARKETPLACE_SERVICE_URL: str = os.getenv("MARKETPLACE_SERVICE_URL", "http://localhost:8003")
    API_GATEWAY_URL: str = os.getenv("API_GATEWAY_URL", "http://localhost:8000")
    
    # 로깅
    LOG_LEVEL: str = os.getenv("LOG_LEVEL", "INFO")
    
    # 인증 (향후 구현)
    JWT_SECRET: Optional[str] = os.getenv("JWT_SECRET")
    JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")

config = Config()







