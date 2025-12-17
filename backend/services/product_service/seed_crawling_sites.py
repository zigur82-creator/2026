"""
AS_CrawlingSites 테이블 초기 데이터 삽입 스크립트
도매꾹 사이트 설정 추가
"""
import sys
from pathlib import Path

# 프로젝트 루트 경로 추가
project_root = Path(__file__).parent.parent.parent.parent
sys.path.insert(0, str(project_root))

from datetime import datetime
from database import SessionLocal, engine
from models import CrawlingSite, Base

def seed_crawling_sites():
    """AS_CrawlingSites 테이블에 초기 데이터 삽입"""
    
    # 테이블 생성 (없으면 생성)
    Base.metadata.create_all(bind=engine)
    
    db = SessionLocal()
    try:
        # 기존 데이터 확인
        existing_site = db.query(CrawlingSite).filter(
            CrawlingSite.SiteType == 'domaekkuk'
        ).first()
        
        if existing_site:
            print(f"기존 도매꾹 사이트 데이터가 있습니다. (ID: {existing_site.Id})")
            # 업데이트할지 물어볼 수도 있지만, 여기서는 삭제 후 재생성
            db.delete(existing_site)
            db.commit()
            print("기존 데이터를 삭제했습니다.")
        
        # 도매꾹 사이트 데이터 생성
        new_site = CrawlingSite(
            SiteType='domaekkuk',
            SiteName='도매꾹',
            BaseUrl='https://domeggook.com/',
            IsEnabled=True,
            Configuration=None,  # 필요시 JSON 설정 추가
            RequestDelayMs=1000,
            LastCrawledAt=None,
            CreatedAt=datetime.now(),
            UpdatedAt=datetime.now()
        )
        
        db.add(new_site)
        db.commit()
        db.refresh(new_site)
        
        print(f"✅ 도매꾹 사이트 데이터가 삽입되었습니다.")
        print(f"   - ID: {new_site.Id}")
        print(f"   - SiteType: {new_site.SiteType}")
        print(f"   - SiteName: {new_site.SiteName}")
        print(f"   - BaseUrl: {new_site.BaseUrl}")
        print(f"   - IsEnabled: {new_site.IsEnabled}")
        print(f"   - RequestDelayMs: {new_site.RequestDelayMs}")
        
        # 삽입된 데이터 확인
        print("\n📋 삽입된 데이터 확인:")
        sites = db.query(CrawlingSite).all()
        for site in sites:
            print(f"   [{site.Id}] {site.SiteType} - {site.SiteName} ({site.BaseUrl})")
        
        return new_site
        
    except Exception as e:
        db.rollback()
        print(f"❌ 오류 발생: {str(e)}")
        import traceback
        traceback.print_exc()
        raise
    finally:
        db.close()

if __name__ == "__main__":
    print("=" * 50)
    print("AS_CrawlingSites 초기 데이터 삽입")
    print("=" * 50)
    seed_crawling_sites()
    print("=" * 50)
    print("완료!")
    print("=" * 50)

