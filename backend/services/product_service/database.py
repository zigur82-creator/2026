"""
데이터베이스 연결 설정
"""
from sqlalchemy import create_engine, text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from fastapi import HTTPException
import os
from pathlib import Path
from dotenv import load_dotenv

# .env 파일 로드 (프로젝트 루트에서)
env_path = Path(__file__).parent.parent.parent.parent / '.env'
load_dotenv(dotenv_path=env_path)

# 데이터베이스 연결 문자열
# 비밀번호에 특수문자가 있으므로 URL 인코딩 필요
from urllib.parse import quote_plus

# 기본 연결 정보
DB_USER = os.getenv("DB_USER", "mkapi")
DB_PASSWORD = os.getenv("DB_PASSWORD", "akvmfzh1!@")
DB_SERVER = os.getenv("DB_SERVER", "211.233.51.65")
DB_PORT = os.getenv("DB_PORT", "1433")
DB_NAME = os.getenv("DB_NAME", "mkapi_godohosting_com")

# URL 인코딩된 비밀번호
encoded_password = quote_plus(DB_PASSWORD)

# 연결 문자열 생성
# 환경변수 DATABASE_URL이 설정되어 있으면 사용, 없으면 개별 변수로 구성
env_db_url = os.getenv("DATABASE_URL")
if env_db_url:
    DATABASE_URL = env_db_url
    # 포트가 포함되어 있는지 확인하고 없으면 추가
    if "@" in DATABASE_URL:
        server_part = DATABASE_URL.split("@")[1].split("/")[0]
        # 포트가 없으면 추가
        if ":" not in server_part:
            # 포트 추가 (서버 부분만 교체)
            server_with_port = f"{server_part}:{DB_PORT}"
            DATABASE_URL = DATABASE_URL.replace(f"@{server_part}", f"@{server_with_port}")
else:
    # 항상 개별 변수로 구성하여 포트를 명시적으로 포함 (TCP/IP 강제)
    DATABASE_URL = f"mssql+pyodbc://{DB_USER}:{encoded_password}@{DB_SERVER}:{DB_PORT}/{DB_NAME}?driver=ODBC+Driver+17+for+SQL+Server&TrustServerCertificate=yes&Encrypt=yes"

# 연결 문자열 파싱 및 로깅 (비밀번호는 마스킹)
import logging
logger = logging.getLogger(__name__)
if DATABASE_URL:
    try:
        # URL 파싱하여 서버 정보 추출
        if '@' in DATABASE_URL:
            parts = DATABASE_URL.split('@')
            if len(parts) == 2:
                server_db = parts[1]
                if '/' in server_db:
                    server_part = server_db.split('/')[0]
                    db_part = server_db.split('/')[1].split('?')[0] if '?' in server_db.split('/')[1] else server_db.split('/')[1]
                    logger.info(f"Database connection: mssql+pyodbc://***@{server_part}/{db_part}")
                else:
                    server_part = server_db.split('?')[0] if '?' in server_db else server_db
                    logger.info(f"Database connection: mssql+pyodbc://***@{server_part}")
        else:
            logger.info("Database URL configured from environment")
    except Exception as e:
        logger.warning(f"Failed to parse database URL for logging: {e}")

# 포트 확인 및 로깅
try:
    if "@" in DATABASE_URL:
        server_part = DATABASE_URL.split("@")[1].split("/")[0]
        if ":" in server_part:
            port = server_part.split(":")[1] if ":" in server_part else None
            logger.info(f"Port specified in connection string: {port}")
        else:
            logger.warning("Port not specified in connection string, TCP/IP connection may fail")
except Exception as e:
    logger.warning(f"Failed to check port in connection string: {e}")

# pyodbc 연결을 위한 커스텀 creator 함수 (TCP/IP 강제)
import pyodbc

def create_pyodbc_connection():
    """TCP/IP를 강제하는 pyodbc 연결 생성"""
    # 직접 변수 사용 (파싱 오류 방지)
    server = DB_SERVER
    port = DB_PORT
    database = DB_NAME
    username = DB_USER
    password = DB_PASSWORD  # 이미 디코딩된 비밀번호 사용
    
    # pyodbc 연결 문자열 (TCP/IP 강제: SERVER=host,port 형식)
    conn_str = (
        f"DRIVER={{ODBC Driver 17 for SQL Server}};"
        f"SERVER={server},{port};"  # 포트를 명시하여 TCP/IP 강제
        f"DATABASE={database};"
        f"UID={username};"
        f"PWD={password};"
        f"TrustServerCertificate=yes;"
        f"Encrypt=yes;"
        f"Connection Timeout=10;"
    )
    
    logger.info(f"Connecting to {server}:{port}/{database} via TCP/IP")
    try:
        return pyodbc.connect(conn_str, timeout=10)
    except Exception as e:
        logger.error(f"Error creating pyodbc connection: {e}")
        raise

# 엔진 생성
# creator 함수를 사용하여 TCP/IP 연결 강제
# 최소한의 URL 형식 제공 (드라이버 정보만)
engine = create_engine(
    f"mssql+pyodbc://{DB_USER}:{encoded_password}@{DB_SERVER}:{DB_PORT}/{DB_NAME}?driver=ODBC+Driver+17+for+SQL+Server",
    creator=create_pyodbc_connection,
    pool_pre_ping=True,
    pool_size=10,  # 연결 풀 크기 증가 (5 -> 10)
    max_overflow=20,  # 오버플로우 증가 (10 -> 20)
    echo=False,
    pool_recycle=3600,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def get_db():
    """데이터베이스 세션 의존성"""
    db = None
    try:
        db = SessionLocal()
        # 연결 테스트 (SQLAlchemy 2.0 문법)
        db.execute(text("SELECT 1"))
        yield db
    except HTTPException:
        if db:
            db.close()
        raise  # API/비즈니스 예외는 그대로 전파 (503으로 덮지 않음)
    except Exception as e:
        if db:
            db.close()
        logger.error(f"Database connection error: {str(e)}")
        raise HTTPException(
            status_code=503,
            detail=f"Database connection failed: {str(e)}. Please check database configuration."
        )
    finally:
        if db:
            db.close()



