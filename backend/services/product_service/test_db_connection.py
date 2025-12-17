"""
데이터베이스 연결 테스트 스크립트
"""
import sys
from pathlib import Path

# 프로젝트 루트를 경로에 추가
project_root = Path(__file__).parent.parent.parent.parent
sys.path.insert(0, str(project_root))

from dotenv import load_dotenv
import os
import pyodbc

# .env 파일 로드
env_path = project_root / '.env'
load_dotenv(dotenv_path=env_path)

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "mssql+pyodbc://mkapi:akvmfzh1!@@211.233.51.65:1433/mkapi_godohosting_com?driver=ODBC+Driver+17+for+SQL+Server&TrustServerCertificate=yes&Encrypt=yes"
)

def test_connection():
    """데이터베이스 연결 테스트"""
    print("=" * 60)
    print("데이터베이스 연결 테스트")
    print("=" * 60)
    
    # 연결 문자열에서 정보 추출
    try:
        # URL 파싱
        if "mssql+pyodbc://" in DATABASE_URL:
            url_part = DATABASE_URL.replace("mssql+pyodbc://", "")
            auth_part = url_part.split("@")[0]
            server_part = url_part.split("@")[1].split("/")[0]
            db_part = url_part.split("/")[1].split("?")[0] if "/" in url_part.split("@")[1] else ""
            
            username = auth_part.split(":")[0]
            password = ":".join(auth_part.split(":")[1:])
            server = server_part.split(":")[0]
            port = server_part.split(":")[1] if ":" in server_part else "1433"
            database = db_part
            
            print(f"서버: {server}")
            print(f"포트: {port}")
            print(f"데이터베이스: {database}")
            print(f"사용자: {username}")
            print(f"비밀번호: {'*' * len(password)}")
            print()
            
            # pyodbc 연결 문자열 생성
            connection_string = (
                f"DRIVER={{ODBC Driver 17 for SQL Server}};"
                f"SERVER={server},{port};"
                f"DATABASE={database};"
                f"UID={username};"
                f"PWD={password};"
                f"TrustServerCertificate=yes;"
                f"Encrypt=yes;"
                f"Connection Timeout=10;"
            )
            
            print("연결 시도 중...")
            conn = pyodbc.connect(connection_string, timeout=10)
            print("✓ 연결 성공!")
            
            # 간단한 쿼리 테스트
            cursor = conn.cursor()
            cursor.execute("SELECT @@VERSION")
            version = cursor.fetchone()
            print(f"✓ SQL Server 버전: {version[0][:50]}...")
            
            cursor.close()
            conn.close()
            print("✓ 연결 종료 성공")
            return True
            
    except pyodbc.Error as e:
        print(f"✗ 연결 실패: {e}")
        print()
        print("가능한 원인:")
        print("1. 서버가 실행 중이지 않음")
        print("2. 네트워크 연결 문제 (방화벽, VPN 등)")
        print("3. SQL Server가 원격 연결을 허용하지 않음")
        print("4. 잘못된 서버 주소 또는 포트")
        print("5. 인증 정보 오류")
        return False
    except Exception as e:
        print(f"✗ 오류 발생: {e}")
        return False

if __name__ == "__main__":
    success = test_connection()
    sys.exit(0 if success else 1)





