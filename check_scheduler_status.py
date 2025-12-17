"""
스케줄러 상태 확인 스크립트
현재 등록된 스케줄러와 실행 상태를 확인합니다.
"""
import os
import sys
from pathlib import Path

# 프로젝트 루트 디렉토리
ROOT_DIR = Path(__file__).parent.absolute()
BACKEND_DIR = ROOT_DIR / "backend" / "services" / "product_service"

# Python 경로 설정
sys.path.insert(0, str(BACKEND_DIR))

# Windows 콘솔 인코딩 설정
if sys.platform == 'win32':
    import io
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8')

# 환경 변수 설정
os.environ.setdefault(
    "DATABASE_URL",
    "mssql+pyodbc://mkapi:akvmfzh1!@@211.233.51.65/mkapi_godohosting_com?driver=ODBC+Driver+17+for+SQL+Server&TrustServerCertificate=yes"
)

from database import SessionLocal
from models import Scheduler
from datetime import datetime

def check_scheduler_status():
    """스케줄러 상태 확인"""
    print("=" * 80)
    print("[백그라운드 스케줄러 상태 확인]")
    print("=" * 80)
    print()
    
    db = SessionLocal()
    
    try:
        # 전체 스케줄러 조회
        schedulers = db.query(Scheduler).order_by(Scheduler.Id).all()
        
        if not schedulers:
            print("[경고] 등록된 스케줄러가 없습니다.")
            return
        
        print(f"[확인] 총 {len(schedulers)}개의 스케줄러가 등록되어 있습니다.")
        print()
        
        active_count = 0
        for scheduler in schedulers:
            is_active = scheduler.Status == "Active"
            if is_active:
                active_count += 1
            
            print(f"[{scheduler.Id}] 스케줄러 ID: {scheduler.Id}")
            print(f"    상태: {scheduler.Status} {'(활성)' if is_active else '(비활성)'}")
            print(f"    작업구분: {scheduler.Type}")
            print(f"    사이트: {scheduler.Site or '-'}")
            print(f"    작업내용: {scheduler.JobContent}")
            print(f"    작업주기: {scheduler.JobCycle or '-'}")
            
            if scheduler.LastExecutedAt:
                last_exec = scheduler.LastExecutedAt
                now = datetime.now()
                time_diff = now - last_exec
                
                print(f"    최근실행: {last_exec.strftime('%Y-%m-%d %H:%M:%S')}")
                print(f"    경과시간: {time_diff}")
                
                # 다음 실행 시간 계산 (5분 주기 기준)
                if scheduler.JobCycle == "5분":
                    next_exec = last_exec.replace(second=0, microsecond=0)
                    from datetime import timedelta
                    while next_exec <= now:
                        next_exec += timedelta(minutes=5)
                    print(f"    예상다음실행: {next_exec.strftime('%Y-%m-%d %H:%M:%S')}")
            else:
                print(f"    최근실행: 실행 이력 없음")
                print(f"    상태: 대기 중 (스케줄러가 시작되면 자동 실행됩니다)")
            
            print()
        
        print("=" * 80)
        print("[요약]")
        print("=" * 80)
        print(f"전체 스케줄러: {len(schedulers)}개")
        print(f"활성 스케줄러: {active_count}개")
        print(f"비활성 스케줄러: {len(schedulers) - active_count}개")
        print()
        print("[동작 방식]")
        print("=" * 80)
        print("1. python main.py 실행 시 백그라운드 스케줄러가 자동으로 시작됩니다.")
        print("2. 데이터베이스에서 Active 상태의 스케줄러를 조회합니다.")
        print("3. 각 스케줄러의 JobCycle(작업주기)에 따라 APScheduler에 작업을 등록합니다.")
        print("4. 설정된 주기(예: 5분)마다 자동으로 크롤링 작업이 실행됩니다.")
        print("5. 실행 완료 후 LastExecutedAt이 업데이트됩니다.")
        print()
        print("[현재 상태]")
        print("=" * 80)
        if active_count > 0:
            print(f"✅ {active_count}개의 활성 스케줄러가 백그라운드에서 실행 대기 중입니다.")
            print("   서버가 실행 중이면 설정된 주기마다 자동으로 실행됩니다.")
        else:
            print("⚠️  활성 스케줄러가 없습니다.")
            print("   프론트엔드에서 스케줄러를 생성하고 상태를 'Active'로 설정하세요.")
        print("=" * 80)
        
    except Exception as e:
        print(f"[오류] 오류 발생: {str(e)}")
        import traceback
        traceback.print_exc()
    finally:
        db.close()

if __name__ == "__main__":
    check_scheduler_status()



