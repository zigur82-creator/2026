"""
스케줄러 서비스 - 백그라운드 자동 실행
"""
import re
import json
import asyncio
import random
from datetime import datetime
from pathlib import Path
from typing import Optional, Dict, Any
from concurrent.futures import ThreadPoolExecutor
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.interval import IntervalTrigger
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy.orm import Session
from sqlalchemy import case
import logging

from database import SessionLocal
from models import Scheduler, SystemLog, CrawledProduct, CrawlingSite
from services.crawling_client import CrawlingClient
import traceback as tb

logger = logging.getLogger(__name__)


class SchedulerService:
    """스케줄러 자동 실행 서비스"""
    
    def __init__(self, crawling_client: CrawlingClient):
        self.scheduler = AsyncIOScheduler()
        self.crawling_client = crawling_client
        self.running_jobs = {}  # job_id -> scheduler_job_id 매핑
        # 별도 스레드 풀 생성 (스케줄러 작업 실행용)
        # max_workers: 동시에 실행할 수 있는 스케줄러 작업 수
        self.executor = ThreadPoolExecutor(max_workers=5, thread_name_prefix="scheduler-worker")
    
    def parse_job_cycle(self, job_cycle: str) -> Optional[Any]:
        """
        JobCycle 문자열을 APScheduler 트리거로 변환
        
        지원 형식:
        - "5분", "10분", "30분", "1시간", "2시간" 등
        - "매일", "매주 월요일" 등
        - cron 형식: "0 0 * * *" (분 시 일 월 요일)
        """
        if not job_cycle:
            return None
        
        job_cycle = job_cycle.strip()
        
        # 분 단위: "5분", "10분", "30분"
        minute_match = re.match(r'^(\d+)분$', job_cycle)
        if minute_match:
            minutes = int(minute_match.group(1))
            return IntervalTrigger(minutes=minutes)
        
        # 시간 단위: "1시간", "2시간", "12시간"
        hour_match = re.match(r'^(\d+)시간$', job_cycle)
        if hour_match:
            hours = int(hour_match.group(1))
            return IntervalTrigger(hours=hours)
        
        # 일 단위: "1일", "2일"
        day_match = re.match(r'^(\d+)일$', job_cycle)
        if day_match:
            days = int(day_match.group(1))
            return IntervalTrigger(days=days)
        
        # 매일: "매일"
        if job_cycle == "매일":
            return CronTrigger(hour=0, minute=0)  # 매일 자정
        
        # 매주 요일: "매주 월요일", "매주 화요일" 등
        weekday_match = re.match(r'^매주\s*([월화수목금토일])요일$', job_cycle)
        if weekday_match:
            weekday_kr = weekday_match.group(1)
            weekday_map = {
                '월': 0, '화': 1, '수': 2, '목': 3,
                '금': 4, '토': 5, '일': 6
            }
            weekday = weekday_map.get(weekday_kr)
            if weekday is not None:
                return CronTrigger(day_of_week=weekday, hour=0, minute=0)
        
        # Cron 형식: "0 0 * * *" (분 시 일 월 요일)
        cron_match = re.match(r'^(\d+)\s+(\d+)\s+(\*|\d+)\s+(\*|\d+)\s+(\*|\d+)$', job_cycle)
        if cron_match:
            minute, hour, day, month, day_of_week = cron_match.groups()
            return CronTrigger(
                minute=int(minute) if minute != '*' else None,
                hour=int(hour) if hour != '*' else None,
                day=int(day) if day != '*' else None,
                month=int(month) if month != '*' else None,
                day_of_week=int(day_of_week) if day_of_week != '*' else None
            )
        
        logger.warning(f"알 수 없는 JobCycle 형식: {job_cycle}")
        return None
    
    def _save_log(self, db: Session, log_level: str, source: str, message: str, 
                  exception: str = None, stack_trace: str = None, additional_data: dict = None):
        """시스템 로그 저장"""
        try:
            log = SystemLog(
                LogLevel=log_level,
                Source=source,
                Message=message,
                Exception=exception,
                StackTrace=stack_trace,
                AdditionalData=json.dumps(additional_data, ensure_ascii=False) if additional_data else None,
                CreatedAt=datetime.now()
            )
            db.add(log)
            db.commit()
        except Exception as e:
            logger.error(f"로그 저장 실패: {str(e)}")
            db.rollback()
    
    def _run_async_in_thread(self, coro):
        """비동기 함수를 별도 스레드에서 실행하는 헬퍼 함수"""
        # 새로운 이벤트 루프 생성 (스레드별로 독립적인 루프)
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        try:
            return loop.run_until_complete(coro)
        finally:
            loop.close()
    
    async def execute_scheduler_job(self, scheduler_id: int):
        """스케줄러 작업 실행 (래퍼 함수 - 별도 스레드에서 실행)"""
        # 별도 스레드 풀에서 비동기 작업 실행하여 FastAPI 이벤트 루프 블로킹 방지
        logger.info(f"스케줄러 작업을 별도 스레드에서 실행 시작: ID={scheduler_id}")
        future = self.executor.submit(self._run_async_in_thread, self._execute_scheduler_job_async(scheduler_id))
        
        # 작업이 완료될 때까지 대기하지 않고 즉시 반환 (백그라운드 실행)
        # 결과는 로그로 확인 가능
        try:
            # 타임아웃 없이 백그라운드에서 실행 (결과는 기다리지 않음)
            # 실제 작업은 _execute_scheduler_job_async에서 처리
            pass
        except Exception as e:
            logger.error(f"스케줄러 작업 스레드 실행 중 오류: {str(e)}", exc_info=True)
    
    async def _execute_scheduler_job_async(self, scheduler_id: int):
        """스케줄러 작업 실행"""
        db: Session = SessionLocal()
        start_time = datetime.now()
        try:
            scheduler = db.query(Scheduler).filter(Scheduler.Id == scheduler_id).first()
            if not scheduler:
                error_msg = f"스케줄러를 찾을 수 없습니다: {scheduler_id}"
                logger.error(error_msg)
                self._save_log(db, "Error", "SchedulerService", error_msg)
                return
            
            # 1회 실행(수동 실행)은 상태(Active/Off)와 관계없이 허용. 주기 실행만 상태에 따라 스케줄 등록/해제됨.
            start_msg = f"스케줄러 실행 시작: ID={scheduler_id}, Type={scheduler.Type}, Content={scheduler.JobContent}"
            logger.info(start_msg)
            self._save_log(db, "Info", "SchedulerService", start_msg, 
                          additional_data={"scheduler_id": scheduler_id, "type": scheduler.Type})
            
            # 실행 시간 업데이트
            scheduler.LastExecutedAt = datetime.now()
            db.commit()
            
            # 작업 타입에 따라 실행
            if scheduler.Type == "crawling":
                await self._execute_crawling_job(scheduler, db)
            elif scheduler.Type.lower() in ["동기화", "sync", "synchronization"]:
                await self._execute_sync_job(scheduler, db)
            elif scheduler.Type.lower() in ["auto_register", "상품자동등록", "auto-register"]:
                await self._execute_auto_register_job(scheduler, db)
            else:
                warning_msg = f"알 수 없는 작업 타입: {scheduler.Type}"
                logger.warning(warning_msg)
                self._save_log(db, "Warning", "SchedulerService", warning_msg,
                              additional_data={"scheduler_id": scheduler_id, "type": scheduler.Type})
            
            duration = (datetime.now() - start_time).total_seconds()
            success_msg = f"스케줄러 실행 완료: ID={scheduler_id}, 소요시간: {duration:.2f}초"
            logger.info(success_msg)
            self._save_log(db, "Info", "SchedulerService", success_msg,
                          additional_data={"scheduler_id": scheduler_id, "duration_seconds": duration})
            
        except Exception as e:
            error_msg = f"스케줄러 실행 오류 (ID={scheduler_id}): {str(e)}"
            logger.error(error_msg, exc_info=True)
            stack_trace = ''.join(tb.format_exception(type(e), e, e.__traceback__))
            self._save_log(db, "Error", "SchedulerService", error_msg,
                          exception=str(e), stack_trace=stack_trace,
                          additional_data={"scheduler_id": scheduler_id})
            db.rollback()
        finally:
            db.close()
    
    async def _execute_crawling_job(self, scheduler: Scheduler, db: Session):
        """크롤링 작업 실행"""
        try:
            # Parameters 파싱
            parameters = {}
            if scheduler.Parameters:
                try:
                    parameters = json.loads(scheduler.Parameters)
                except:
                    pass
            
            # 사이트별 크롤링 실행
            if scheduler.Site == "domaekkuk":
                # 작업 내용에 따라 크롤링 타입 결정
                job_content = scheduler.JobContent.lower()
                
                if "베스트" in scheduler.JobContent or "best" in job_content:
                    crawl_type = "best"
                    keyword = None
                elif "검색" in scheduler.JobContent or "search" in job_content:
                    crawl_type = "search"
                    keyword_mode = parameters.get("keyword_mode")
                    if keyword_mode == "auto":
                        keyword = self._resolve_auto_keyword(db)
                    elif keyword_mode == "season":
                        keyword = await self._resolve_season_keyword(parameters.get("season_period"))
                    elif parameters.get("use_category_keyword"):
                        keyword = scheduler.Category
                    else:
                        keyword = parameters.get("keyword") or scheduler.Category
                else:
                    crawl_type = "best"
                    keyword = None
                
                # 작업 수량
                pages = 1
                if scheduler.JobQuantity:
                    # JobQuantity가 10이면 1페이지, 20이면 2페이지 등으로 계산
                    pages = max(1, (scheduler.JobQuantity + 9) // 10)
                
                # 크롤링 실행
                crawl_start_msg = f"크롤링 시작: Type={crawl_type}, Pages={pages}, Keyword={keyword or 'N/A'}"
                logger.info(crawl_start_msg)
                self._save_log(db, "Info", "CrawlingService", crawl_start_msg,
                              additional_data={"scheduler_id": scheduler.Id, "crawl_type": crawl_type, 
                                             "pages": pages, "keyword": keyword})
                
                result = await self.crawling_client.crawl_domeggook(
                    crawl_type=crawl_type,
                    keyword=keyword,
                    pages=pages,
                    tasktype=scheduler.Type,  # AS_Schedulers.Type 값을 Tasktype으로 전달
                    job_quantity=scheduler.JobQuantity  # 작업 수량 전달
                )
                
                count = result.get('count', 0)
                duration = result.get('duration', 'N/A')
                success_count = result.get('db_saved', False)
                job_id = result.get('job_id')
                
                # 크롤링 완료 후 마지막 실행시간 업데이트
                scheduler.LastExecutedAt = datetime.now()
                db.commit()
                
                # 0개 수집된 경우에도 로그 기록
                if count == 0:
                    error_msg = f"크롤링 완료: 0개 상품 수집, 소요시간: {duration}, DB저장: {success_count}"
                    logger.warning(error_msg)
                    self._save_log(db, "Warning", "CrawlingService", error_msg,
                                  additional_data={
                                      "scheduler_id": scheduler.Id,
                                      "crawl_type": crawl_type,
                                      "count": count,
                                      "duration": duration,
                                      "db_saved": success_count,
                                      "job_id": job_id,
                                      "error": "상품 수집 실패"
                                  })
                else:
                    success_msg = f"크롤링 완료: {count}개 상품 수집, 소요시간: {duration}, DB저장: {success_count}"
                    logger.info(success_msg)
                    self._save_log(db, "Info", "CrawlingService", success_msg,
                                  additional_data={
                                      "scheduler_id": scheduler.Id,
                                      "crawl_type": crawl_type,
                                      "count": count,
                                      "duration": duration,
                                      "db_saved": success_count,
                                      "job_id": job_id
                                  })
            else:
                warning_msg = f"지원하지 않는 사이트: {scheduler.Site}"
                logger.warning(warning_msg)
                self._save_log(db, "Warning", "CrawlingService", warning_msg,
                              additional_data={"scheduler_id": scheduler.Id, "site": scheduler.Site})
                
        except Exception as e:
            error_msg = f"크롤링 작업 실행 오류: {str(e)}"
            logger.error(error_msg, exc_info=True)
            stack_trace = ''.join(tb.format_exception(type(e), e, e.__traceback__))
            self._save_log(db, "Error", "CrawlingService", error_msg,
                          exception=str(e), stack_trace=stack_trace,
                          additional_data={"scheduler_id": scheduler.Id})
            raise

    def _resolve_auto_keyword(self, db: Session) -> Optional[str]:
        """자동키워드: 쇼핑키워드 임의선정. DB 카테고리 또는 기본 목록에서 랜덤 1개."""
        try:
            rows = (
                db.query(CrawledProduct.Category)
                .filter(CrawledProduct.Category.isnot(None), CrawledProduct.Category != "")
                .distinct()
                .limit(500)
                .all()
            )
            pool = [r[0].strip() for r in rows if r[0] and r[0].strip()]
            if pool:
                return random.choice(pool)
        except Exception as e:
            logger.warning(f"자동키워드 DB 조회 실패: {e}")
        fallback = [
            "패션의류", "패션잡화", "화장품/미용", "디지털/가전", "가구/인테리어",
            "출산/육아", "식품", "스포츠/레저", "생활/건강", "여가/생활편의", "도서",
        ]
        return random.choice(fallback)

    async def _resolve_season_keyword(self, period: Optional[str]) -> Optional[str]:
        """시즌키워드: 네이버 데이터랩 쇼핑인사이트 DOM 제어 → 분야 랜덤, 기간 설정, 인기검색어 TOP20 중 랜덤 1개."""
        if not period or not re.match(r"^\d{4}-\d{2}$", period.strip()):
            from datetime import date
            d = date.today()
            y, m = d.year - 1, d.month + 1
            if m > 12:
                y, m = y + 1, 1
            period = f"{y}-{m:02d}"  # 현재월 기준 작년 다음달 (예: 2026-01 → 2025-02)
        else:
            period = period.strip()
        crawl_root = Path(__file__).resolve().parent.parent.parent.parent / "Crawling"
        script = crawl_root / "naver_datalab_season.py"
        if not script.is_file():
            logger.warning(f"시즌키워드 스크립트 없음: {script}, 기본 키워드 사용")
            return random.choice(["패션의류", "식품", "생활/건강"])
        try:
            proc = await asyncio.create_subprocess_exec(
                "python", str(script), "--period", period,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                cwd=str(crawl_root),
            )
            stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=90)
            out = (stdout or b"").decode("utf-8", errors="ignore").strip()
            if proc.returncode == 0 and out:
                return out.split("\n")[0].strip()
            if stderr:
                logger.warning(f"시즌키워드 스크립트 stderr: {stderr.decode('utf-8', errors='ignore')[:300]}")
        except asyncio.TimeoutError:
            logger.warning("시즌키워드 스크립트 타임아웃(90s)")
        except Exception as e:
            logger.warning(f"시즌키워드 실행 오류: {e}")
        return random.choice(["패션의류", "식품", "생활/건강"])

    async def _execute_sync_job(self, scheduler: Scheduler, db: Session):
        """동기화 작업 실행 - AS_Products 상품 최신화 (CrawledAt 기준 오래된 것부터)"""
        start_time = datetime.now()
        try:
            # 사이트별 동기화 실행
            if scheduler.Site == "domaekkuk":
                # 동기화: 기존 상품 URL 목록을 CrawledAt 기준 오래된 것부터 가져와서 상세 크롤링
                job_quantity = scheduler.JobQuantity or 100  # 기본값 100개
                
                sync_start_msg = f"동기화 시작: 기존 상품 {job_quantity}개 업데이트 (CrawledAt 기준 오래된 것부터)"
                logger.info(sync_start_msg)
                self._save_log(db, "Info", "SyncService", sync_start_msg,
                              additional_data={"scheduler_id": scheduler.Id, "job_quantity": job_quantity})
                
                # 기존 상품 URL 목록 조회 (CrawledAt ASC - 오래된 것부터)
                site = db.query(CrawlingSite).filter(
                    CrawlingSite.SiteType == "domaekkuk"
                ).first()
                
                if not site:
                    error_msg = "도매꾹 사이트를 찾을 수 없습니다"
                    logger.error(error_msg)
                    self._save_log(db, "Error", "SyncService", error_msg)
                    scheduler.LastExecutedAt = datetime.now()
                    db.commit()
                    return
                
                # CrawledAt 기준 오래된 것부터 정렬하여 URL 목록 가져오기
                # SQL Server 호환: NULL 값은 CASE 문으로 먼저 정렬
                existing_products = db.query(
                    CrawledProduct.ProductUrl,
                    CrawledProduct.SourceProductId,
                    CrawledProduct.CrawledAt
                ).filter(
                    CrawledProduct.SourceSiteId == site.Id
                ).order_by(
                    case((CrawledProduct.CrawledAt.is_(None), 0), else_=1),  # NULL 값 먼저
                    CrawledProduct.CrawledAt.asc()  # 오래된 것부터
                ).limit(job_quantity).all()
                
                # URL과 SourceProductId 매핑 생성 (동기화 시 기존 SourceProductId 사용)
                url_to_product_id = {product[0]: product[1] for product in existing_products if product[0] and product[1]}
                product_urls = [product[0] for product in existing_products if product[0]]
                
                if not product_urls:
                    info_msg = "동기화할 기존 상품이 없습니다"
                    logger.info(info_msg)
                    self._save_log(db, "Info", "SyncService", info_msg)
                    scheduler.LastExecutedAt = datetime.now()
                    db.commit()
                    return
                
                logger.info(f"동기화 대상 상품 {len(product_urls)}개 발견 (CrawledAt 기준 오래된 것부터)")
                
                # 동기화 작업용 CrawlingJob 생성 (하나만 생성)
                from models import CrawlingJob
                sync_job = CrawlingJob(
                    Tasktype=scheduler.Type,
                    SiteType="domaekkuk",
                    JobType="Sync",
                    Status="Running",
                    Parameters=json.dumps({"scheduler_id": scheduler.Id, "job_quantity": job_quantity}),
                    StartedAt=datetime.now()
                )
                db.add(sync_job)
                db.commit()
                db.refresh(sync_job)
                sync_job_id = sync_job.Id
                
                # 각 상품 URL에 대해 상세 크롤링 실행
                total_count = 0
                success_count = 0
                failed_count = 0
                failed_urls = []
                all_products = []  # 모든 상품 데이터 수집
                
                from services.product_service import ProductService
                _product_service = ProductService()
                _out_of_stock_phrase = ProductService.OUT_OF_STOCK_PRODUCT_NAME_PHRASE

                for idx, url in enumerate(product_urls, 1):
                    try:
                        logger.info(f"[동기화 진행] {idx}/{len(product_urls)}: {url}")
                        
                        result = await self.crawling_client.crawl_domeggook(
                            crawl_type="detail",
                            keyword=None,
                            pages=1,
                            tasktype=scheduler.Type,  # AS_Schedulers.Type 값을 Tasktype으로 전달 (동기화)
                            job_quantity=1,  # 상세 크롤링은 1개씩
                            url=url,  # 상세 크롤링용 상품 URL
                            skip_job_creation=True  # CrawlingJob 생성 건너뛰기 (동기화 작업은 하나의 Job만 사용)
                        )
                        
                        products_from_crawl = result.get('products') or []
                        # 품절/판매종료: 결과 없음 또는 상품명이 해당 문구 → 기존 상품 삭제
                        if not products_from_crawl:
                            if _product_service.delete_product_by_url_if_out_of_stock(db, site, url):
                                logger.info(f"[동기화] 품절/판매종료로 상품 삭제: {url}")
                            failed_count += 1
                            failed_urls.append(url)
                            logger.warning(f"[동기화 실패] {idx}/{len(product_urls)}: {url} (상품 데이터 없음)")
                        else:
                            first = products_from_crawl[0]
                            name = (first.get('product_name') or first.get('name') or '').strip()
                            if name and _out_of_stock_phrase in name:
                                if _product_service.delete_product_by_url_if_out_of_stock(db, site, url):
                                    logger.info(f"[동기화] 품절/판매종료로 상품 삭제: {url}")
                                failed_count += 1
                                failed_urls.append(url)
                                logger.warning(f"[동기화 실패] {idx}/{len(product_urls)}: {url} (품절/판매종료)")
                            else:
                                all_products.extend(products_from_crawl)
                                success_count += 1
                                total_count += len(products_from_crawl)
                                logger.info(f"[동기화 성공] {idx}/{len(product_urls)}: {url}")
                        if not result.get('success', False) and products_from_crawl:
                            error_detail = result.get('error', 'Unknown error')
                            logger.warning(f"[동기화] URL 성공했으나 success=False: {url} - {error_detail}")
                            
                    except Exception as e:
                        failed_count += 1
                        failed_urls.append(url)
                        logger.error(f"[동기화 오류] {idx}/{len(product_urls)}: {url} - {str(e)}", exc_info=True)
                
                # 수집한 모든 상품을 하나의 CrawlingJob으로 저장 (금액·재고 등 변경분 업데이트)
                if all_products:
                    try:
                        await _product_service.save_crawled_products(
                            db=db,
                            job=sync_job,
                            site=site,
                            products=all_products
                        )
                        logger.info(f"[동기화] {len(all_products)}개 상품 데이터 저장 완료")
                        # 등록대기 리스트 정보 최신화: 이번에 갱신된 상품의 pending/failed 등록건 ApiRequestMessage 비우기
                        updated_product_ids = []
                        for p in all_products:
                            url = p.get("url") or p.get("product_url", "")
                            sid = _product_service.extract_product_id_from_url(url)
                            if not sid:
                                continue
                            row = db.query(CrawledProduct).filter(
                                CrawledProduct.SourceSiteId == site.Id,
                                CrawledProduct.SourceProductId == sid
                            ).first()
                            if row:
                                updated_product_ids.append(row.Id)
                        updated_product_ids = list(set(updated_product_ids))
                        if updated_product_ids:
                            refreshed = _product_service.refresh_pending_registered_products(db, updated_product_ids)
                            logger.info(f"[동기화] 등록대기 리스트 최신화: {refreshed}건 ApiRequestMessage 갱신 예정")
                    except Exception as e:
                        logger.error(f"[동기화] 상품 데이터 저장 실패: {str(e)}", exc_info=True)
                
                # CrawlingJob·스케줄러 DB 반영 (동기화 결과 저장)
                sync_job.Status = "Completed"
                sync_job.TotalItems = len(product_urls)
                sync_job.ProcessedItems = len(product_urls)
                sync_job.SuccessCount = success_count
                sync_job.FailCount = failed_count
                sync_job.CompletedAt = datetime.now()
                scheduler.LastExecutedAt = datetime.now()
                db.commit()
                
                duration = (datetime.now() - start_time).total_seconds()
                success_msg = f"동기화 완료: 총 {len(product_urls)}개 중 {success_count}개 성공, {failed_count}개 실패, 소요시간: {duration:.2f}초"
                logger.info(success_msg)
                self._save_log(db, "Info", "SyncService", success_msg,
                              additional_data={
                                  "scheduler_id": scheduler.Id,
                                  "job_id": sync_job_id,
                                  "total_urls": len(product_urls),
                                  "success_count": success_count,
                                  "failed_count": failed_count,
                                  "total_count": total_count,
                                  "duration_seconds": duration,
                                  "failed_urls": failed_urls[:10] if failed_urls else []  # 최대 10개만 저장
                              })
            else:
                warning_msg = f"지원하지 않는 사이트: {scheduler.Site}"
                logger.warning(warning_msg)
                self._save_log(db, "Warning", "SyncService", warning_msg,
                              additional_data={"scheduler_id": scheduler.Id, "site": scheduler.Site})
                
        except Exception as e:
            error_msg = f"동기화 작업 실행 오류: {str(e)}"
            logger.error(error_msg, exc_info=True)
            stack_trace = ''.join(tb.format_exception(type(e), e, e.__traceback__))
            self._save_log(db, "Error", "SyncService", error_msg,
                          exception=str(e), stack_trace=stack_trace,
                          additional_data={"scheduler_id": scheduler.Id})
            raise
    
    async def _execute_auto_register_job(self, scheduler: Scheduler, db: Session):
        """
        상품 자동등록 스케줄: 크롤링된 상품 중 등록 가능한 것을 registered-products에 pending 추가 후,
        대기상품(pending_registerable) 일괄 쿠팡 등록(confirm-and-register) 실행.
        """
        import os
        import json as _json
        from services.auto_register_service import (
            get_coupang_settings_for_auto_register,
            create_pending_registered_product_rows,
            get_pending_registerable_registered_product_ids,
        )
        from routers.sellers_router import _confirm_and_register_impl
        from fastapi import HTTPException

        start_time = datetime.now()
        try:
            parameters = {}
            if scheduler.Parameters:
                try:
                    parameters = _json.loads(scheduler.Parameters)
                except Exception:
                    pass
            user_id_filter = parameters.get("user_id")
            marketplace_setting_id_filter = parameters.get("marketplace_setting_id")
            max_create = parameters.get("max_create") or scheduler.JobQuantity or 10
            max_confirm = parameters.get("max_confirm", 10)

            settings = get_coupang_settings_for_auto_register(
                db,
                user_id_filter=user_id_filter,
                marketplace_setting_id_filter=marketplace_setting_id_filter,
            )
            if not settings:
                msg = "상품자동등록: 대상 쿠팡 마켓플레이스 설정이 없습니다."
                logger.info(msg)
                self._save_log(db, "Info", "AutoRegisterService", msg,
                              additional_data={"scheduler_id": scheduler.Id})
                scheduler.LastExecutedAt = datetime.now()
                db.commit()
                return

            total_created = 0
            total_confirm_ok = 0
            total_confirm_fail = 0
            base_url = os.getenv("PUBLIC_API_BASE_URL", "").strip() or "http://localhost:8000"

            for user_id, setting_id in settings:
                try:
                    created = create_pending_registered_product_rows(
                        db, user_id, setting_id, limit=max_create
                    )
                    total_created += created
                    if created:
                        logger.info(f"[상품자동등록] 설정 {setting_id} 사용자 {user_id}: pending 등록 {created}건 추가")

                    rp_ids = get_pending_registerable_registered_product_ids(
                        db, user_id, setting_id, limit=max_confirm
                    )
                    for rp_id in rp_ids:
                        try:
                            await _confirm_and_register_impl(
                                db, rp_id, user_id, base_url, api_request_message_override=None
                            )
                            total_confirm_ok += 1
                        except HTTPException as he:
                            total_confirm_fail += 1
                            logger.warning(f"[상품자동등록] confirm-and-register 실패 rp_id={rp_id}: {he.detail}")
                        except Exception as e:
                            total_confirm_fail += 1
                            logger.warning(f"[상품자동등록] confirm-and-register 예외 rp_id={rp_id}: {e}")
                except Exception as e:
                    logger.warning(f"[상품자동등록] 설정 {setting_id} 처리 중 오류: {e}")
                    self._save_log(db, "Warning", "AutoRegisterService", str(e),
                                  additional_data={"scheduler_id": scheduler.Id, "setting_id": setting_id})

            scheduler.LastExecutedAt = datetime.now()
            db.commit()
            duration = (datetime.now() - start_time).total_seconds()
            success_msg = (
                f"상품자동등록 완료: pending 추가 {total_created}건, 쿠팡 일괄등록 성공 {total_confirm_ok}건, 실패 {total_confirm_fail}건, 소요 {duration:.2f}초"
            )
            logger.info(success_msg)
            self._save_log(db, "Info", "AutoRegisterService", success_msg,
                          additional_data={
                              "scheduler_id": scheduler.Id,
                              "total_created": total_created,
                              "total_confirm_ok": total_confirm_ok,
                              "total_confirm_fail": total_confirm_fail,
                              "duration_seconds": duration,
                          })
        except Exception as e:
            error_msg = f"상품자동등록 스케줄 실행 오류: {str(e)}"
            logger.error(error_msg, exc_info=True)
            stack_trace = "".join(tb.format_exception(type(e), e, e.__traceback__))
            self._save_log(db, "Error", "AutoRegisterService", error_msg,
                          exception=str(e), stack_trace=stack_trace,
                          additional_data={"scheduler_id": scheduler.Id})
            raise

    def load_and_schedule_all(self):
        """데이터베이스에서 모든 Active 스케줄러를 로드하여 스케줄링"""
        db: Session = SessionLocal()
        try:
            schedulers = db.query(Scheduler).filter(Scheduler.Status == "Active").all()
            
            logger.info(f"데이터베이스에서 Active 스케줄러 조회: {len(schedulers)}개")
            
            if len(schedulers) == 0:
                logger.info("등록된 Active 스케줄러가 없습니다.")
                return []
            
            scheduled_count = 0
            scheduler_ids = []
            
            for scheduler in schedulers:
                try:
                    # 스케줄러 작업 등록
                    self.add_scheduler_job(scheduler)
                    scheduled_count += 1
                    scheduler_ids.append(scheduler.Id)
                except Exception as e:
                    logger.error(f"스케줄러 작업 추가 실패 (ID={scheduler.Id}): {str(e)}")
            
            logger.info(f"스케줄러 작업 등록 완료: {scheduled_count}/{len(schedulers)}개")
            return scheduler_ids
                
        except Exception as e:
            logger.error(f"스케줄러 로드 오류: {str(e)}", exc_info=True)
            return []
        finally:
            db.close()
    
    async def run_initial_executions(self, scheduler_ids: list):
        """서버 시작 시 최초 1회 실행 (별도 스레드에서 실행)"""
        if not scheduler_ids:
            return
        
        logger.info(f"스케줄러 최초 실행 시작: {len(scheduler_ids)}개 (별도 스레드에서 실행)")
        executed_count = 0
        
        for scheduler_id in scheduler_ids:
            try:
                # 별도 스레드에서 실행 (블로킹하지 않음)
                await self.execute_scheduler_job(scheduler_id)
                executed_count += 1
                logger.info(f"스케줄러 최초 실행 요청 완료: ID={scheduler_id} (백그라운드에서 실행 중)")
            except Exception as e:
                logger.error(f"스케줄러 최초 실행 실패 (ID={scheduler_id}): {str(e)}", exc_info=True)
        
        logger.info(f"스케줄러 최초 실행 요청 완료: {executed_count}/{len(scheduler_ids)}개 (백그라운드에서 실행 중)")
    
    def add_scheduler_job(self, scheduler: Scheduler):
        """스케줄러 작업 추가"""
        try:
            # 기존 작업이 있으면 제거
            if scheduler.Id in self.running_jobs:
                try:
                    self.scheduler.remove_job(self.running_jobs[scheduler.Id])
                except:
                    pass
            
            # JobCycle 파싱
            trigger = self.parse_job_cycle(scheduler.JobCycle)
            if not trigger:
                logger.warning(f"스케줄러 JobCycle을 파싱할 수 없습니다: ID={scheduler.Id}, Cycle={scheduler.JobCycle}")
                return
            
            # 작업 추가 (execute_scheduler_job은 래퍼 함수로 별도 스레드에서 실행)
            job_id = f"scheduler_{scheduler.Id}"
            self.scheduler.add_job(
                self.execute_scheduler_job,
                trigger=trigger,
                args=[scheduler.Id],
                id=job_id,
                replace_existing=True,
                max_instances=1  # 동시 실행 방지
            )
            
            self.running_jobs[scheduler.Id] = job_id
            logger.info(f"스케줄러 작업 추가: ID={scheduler.Id}, Cycle={scheduler.JobCycle}, JobID={job_id} (별도 스레드 풀에서 실행)")
            
        except Exception as e:
            logger.error(f"스케줄러 작업 추가 오류 (ID={scheduler.Id}): {str(e)}", exc_info=True)
    
    def get_job_next_run_time(self, scheduler_id: int):
        """등록된 스케줄 작업의 다음 실행 시각 반환 (없으면 None)."""
        if scheduler_id not in self.running_jobs:
            return None
        job_id = self.running_jobs[scheduler_id]
        try:
            job = self.scheduler.get_job(job_id)
            if job and getattr(job, "next_run_time", None):
                return job.next_run_time
        except Exception:
            pass
        return None

    def remove_scheduler_job(self, scheduler_id: int):
        """스케줄러 작업 제거"""
        if scheduler_id in self.running_jobs:
            try:
                job_id = self.running_jobs[scheduler_id]
                self.scheduler.remove_job(job_id)
                del self.running_jobs[scheduler_id]
                logger.info(f"스케줄러 작업 제거: ID={scheduler_id}")
            except Exception as e:
                logger.error(f"스케줄러 작업 제거 오류 (ID={scheduler_id}): {str(e)}")
    
    def start(self):
        """스케줄러 시작 (동기 함수)"""
        if not self.scheduler.running:
            self.scheduler.start()
            logger.info("=" * 50)
            logger.info("백그라운드 스케줄러 시작")
            logger.info("=" * 50)
            # 모든 스케줄러 로드 (최초 실행은 별도 async 함수에서 처리)
            scheduler_ids = self.load_and_schedule_all()
            logger.info("=" * 50)
            return scheduler_ids
        return []
    
    def shutdown(self):
        """스케줄러 종료"""
        if self.scheduler.running:
            self.scheduler.shutdown(wait=False)  # 즉시 종료
            logger.info("백그라운드 스케줄러 종료")
        # 스레드 풀 종료 (진행 중인 작업 완료 대기하지 않고 즉시 종료)
        self.executor.shutdown(wait=False)
        logger.info("스케줄러 스레드 풀 종료 완료")

