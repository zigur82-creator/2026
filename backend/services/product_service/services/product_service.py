"""
상품 서비스 비즈니스 로직
"""
from sqlalchemy.orm import Session
from models import CrawledProduct, CrawlingJob, CrawlingSite, RegisteredProduct
from datetime import datetime
import json
import re
from typing import Dict, List

class ProductService:
    """상품 관리 서비스"""
    
    def _format_json_field(self, value):
        """JSON 필드를 포맷팅 (이미 문자열이면 그대로, 아니면 JSON 변환)"""
        if value is None:
            return None
        if isinstance(value, str):
            return value
        return json.dumps(value, ensure_ascii=False)
    
    def _format_category(self, category):
        """카테고리 필드 포맷팅 (길이 제한)"""
        if not category:
            return None
        if isinstance(category, str):
            # 카테고리명 길이 제한 (200자)
            if len(category) > 200:
                return category[:200]
            return category
        return str(category)[:200] if category else None
    
    def _format_category_code(self, category_code):
        """카테고리 코드 필드 포맷팅 (길이 제한)"""
        if not category_code:
            return None
        if isinstance(category_code, str):
            # 카테고리 코드 길이 제한 (100자)
            if len(category_code) > 100:
                return category_code[:100]
            return category_code
        return str(category_code)[:100] if category_code else None
    
    def extract_product_id_from_url(self, url: str) -> str:
        """URL에서 상품 ID 추출"""
        if not url:
            return None
        
        try:
            # 예: https://domeggook.com/51582338?from=popular100 -> 51582338
            match = re.search(r'/(\d+)(?:\?|$)', url)
            if match:
                return match.group(1)
        except Exception:
            pass
        
        return None
    
    # 품절/판매종료 상품명 문구 (상품 수집 시 제외)
    OUT_OF_STOCK_PRODUCT_NAME_PHRASE = "상품이 품절 또는 판매종료되었습니다"

    def should_skip_product(self, product: dict):
        """상품을 건너뛰어야 하는지 확인"""
        # 조건 0: 품절/판매종료 상품 (상품명이 해당 문구인 경우)
        product_name = (product.get("product_name") or product.get("name") or "").strip()
        if product_name and self.OUT_OF_STOCK_PRODUCT_NAME_PHRASE in product_name:
            return True, "품절 또는 판매종료 상품"
        # 조건 1: 이미지 사용불가
        detail_image_usage_allowed = product.get("detail_image_usage_allowed", "")
        if detail_image_usage_allowed == "사용불가":
            return True, "이미지 사용불가"
        
        # 조건 2: 모든 재고가 0개인 경우
        stock_quantity = product.get("stock_quantity", 0)
        option_info_str = product.get("option_info", "")
        
        if option_info_str:
            try:
                option_info = json.loads(option_info_str) if isinstance(option_info_str, str) else option_info_str
                if isinstance(option_info, list) and len(option_info) > 0:
                    all_stock_zero = all(
                        opt.get("stock", 0) == 0 
                        for opt in option_info 
                        if isinstance(opt, dict)
                    )
                    if all_stock_zero and stock_quantity == 0:
                        return True, "모든 재고가 0개"
                elif stock_quantity == 0:
                    return True, "모든 재고가 0개"
            except (json.JSONDecodeError, TypeError):
                if stock_quantity == 0:
                    return True, "모든 재고가 0개"
        elif stock_quantity == 0:
            return True, "모든 재고가 0개"
        
        return (False, "")
    
    def _get_existing_product_ids(self, db: Session, site: CrawlingSite) -> set:
        """AS_Products 테이블에 있는 기존 상품의 SourceProductId 목록 조회"""
        existing_products = db.query(CrawledProduct.SourceProductId).filter(
            CrawledProduct.SourceSiteId == site.Id
        ).all()
        return {product_id[0] for product_id in existing_products if product_id[0]}
    
    async def save_crawled_products(
        self,
        db: Session,
        job: CrawlingJob,
        site: CrawlingSite,
        products: List[Dict]
    ) -> Dict:
        """크롤링된 상품 데이터 저장
        
        작업 타입별 동작:
        - 크롤링 작업: 기존 상품 제외하고 신규만 저장 (중복 방지)
        - 동기화 작업: 기존 상품 업데이트/삭제, 신규 상품 추가
        """
        total_items = 0
        success_count = 0
        fail_count = 0
        
        # 작업 타입 확인 (크롤링 or 동기화)
        task_type = job.Tasktype or "crawling"
        is_sync = task_type.lower() in ["동기화", "sync", "synchronization"]
        
        # 크롤링 작업인 경우 기존 상품 ID 목록 조회 (제외용)
        existing_product_ids = set()
        if not is_sync:
            existing_product_ids = self._get_existing_product_ids(db, site)
            print(f"[DB 저장] 작업 타입: 크롤링, 기존 상품 {len(existing_product_ids)}개 제외하고 신규만 저장")
        else:
            print(f"[DB 저장] 작업 타입: 동기화, 기존 상품 업데이트/삭제 처리")
        
        print(f"[DB 저장] 총 {len(products)}개 상품 처리 시작")
        
        for product_data in products:
            try:
                total_items += 1
                
                # URL에서 상품 ID 추출
                product_url = product_data.get("url") or product_data.get("product_url", "")
                source_product_id = self.extract_product_id_from_url(product_url)
                
                # 동기화 작업인 경우 URL로 기존 상품을 찾아서 SourceProductId 사용
                if is_sync and not source_product_id:
                    existing_product_by_url = db.query(CrawledProduct).filter(
                        CrawledProduct.SourceSiteId == site.Id,
                        CrawledProduct.ProductUrl == product_url
                    ).first()
                    if existing_product_by_url:
                        source_product_id = existing_product_by_url.SourceProductId
                        print(f"[동기화] URL로 기존 상품 찾음: {product_url} -> SourceProductId={source_product_id}")
                
                if not source_product_id:
                    source_product_id = f"temp_{datetime.now().strftime('%Y%m%d%H%M%S')}{total_items}"
                
                # 필수 필드 검증
                product_name = product_data.get("product_name") or product_data.get("name", "")
                if not product_name or not product_name.strip():
                    product_name = "상품명 없음"
                
                # 길이 제한
                if len(product_name) > 500:
                    product_name = product_name[:500]
                if len(source_product_id) > 100:
                    source_product_id = source_product_id[:100]
                if len(product_url) > 1000:
                    product_url = product_url[:1000]
                
                # 가격 파싱
                price = 0
                try:
                    price_value = product_data.get("price", 0)
                    if price_value:
                        price = float(price_value)
                except (ValueError, TypeError):
                    price = 0
                
                # 동기화 작업인 경우 가격이 0이면 기존 상품의 가격 유지
                if is_sync and price == 0:
                    existing_product_by_url = db.query(CrawledProduct).filter(
                        CrawledProduct.SourceSiteId == site.Id,
                        CrawledProduct.ProductUrl == product_url
                    ).first()
                    if existing_product_by_url and existing_product_by_url.Price:
                        price = float(existing_product_by_url.Price)
                        print(f"[동기화] 가격이 0이므로 기존 가격 유지: {product_url} -> {price}")
                
                # 디버그 로그
                print(f"[DB 저장] 상품 처리 시작 ({total_items}/{len(products)}): name={product_name[:50]}..., url={product_url}, SourceProductId={source_product_id}")
                
                # 키워드 디버그
                keyword = product_data.get("keyword")
                if not keyword:
                    print(f"[DB 저장] Keyword 없음: product_name={product_name}, keyword={keyword}")
                
                # 숫자 필드 파싱
                purchase_quantity = None
                if product_data.get("purchase_quantity"):
                    try:
                        purchase_quantity = int(product_data.get("purchase_quantity"))
                    except (ValueError, TypeError):
                        pass
                
                stock_quantity = None
                if product_data.get("stock_quantity"):
                    try:
                        stock_quantity = int(product_data.get("stock_quantity"))
                    except (ValueError, TypeError):
                        pass
                
                # 건너뛰기 조건 확인 (저장 전에 먼저 확인)
                should_skip, skip_reason = self.should_skip_product(product_data)
                
                # 기존 상품 확인
                existing_product = db.query(CrawledProduct).filter(
                    CrawledProduct.SourceSiteId == site.Id,
                    CrawledProduct.SourceProductId == source_product_id
                ).first()
                
                # 크롤링 작업인 경우 기존 상품이면 건너뛰기
                if not is_sync:
                    print(f"[DB 저장] 크롤링 작업 - 기존 상품 확인 중: SourceProductId={source_product_id}, existing_product={existing_product is not None}, in_existing_ids={source_product_id in existing_product_ids}")
                    if existing_product:
                        print(f"[DB 저장] 기존 상품 건너뛰기: {product_name} (SourceProductId: {source_product_id})")
                        continue  # 기존 상품은 제외하고 신규만 처리
                    if source_product_id in existing_product_ids:
                        print(f"[DB 저장] 기존 상품 ID 목록에 있음, 건너뛰기: {product_name} (SourceProductId: {source_product_id})")
                        continue  # 기존 상품은 제외하고 신규만 처리
                    print(f"[DB 저장] 신규 상품 확인됨: {product_name} (SourceProductId: {source_product_id}), 저장 진행")
                
                # 기존 상품 처리
                if existing_product:
                    # 동기화 작업인 경우에만 업데이트/삭제 처리
                    if is_sync:
                        if should_skip:
                            # 등록 조건에 안 맞을 경우 삭제 (재고, 상품이미지 등)
                            print(f"[동기화] 상품 삭제: {product_name} (이유: {skip_reason})")
                            db.delete(existing_product)
                            db.commit()
                        else:
                            # 기존 상품 업데이트 (금액, 재고, 옵션 등 정보 변경 반영)
                            existing_product.ProductName = product_name
                            existing_product.Price = price
                            existing_product.ProductUrl = product_url
                            # image_urls가 이미 JSON 문자열인지 확인
                            image_urls = product_data.get("image_urls")
                            if image_urls:
                                if isinstance(image_urls, str):
                                    existing_product.ImageUrls = image_urls
                                else:
                                    existing_product.ImageUrls = json.dumps(image_urls, ensure_ascii=False)
                            else:
                                existing_product.ImageUrls = None
                            
                            existing_product.PurchaseQuantity = purchase_quantity
                            
                            # delivery_info가 이미 JSON 문자열인지 확인
                            delivery_info = product_data.get("delivery_info")
                            if delivery_info:
                                if isinstance(delivery_info, str):
                                    existing_product.DeliveryInfo = delivery_info
                                else:
                                    existing_product.DeliveryInfo = json.dumps(delivery_info, ensure_ascii=False)
                            else:
                                existing_product.DeliveryInfo = None
                            
                            existing_product.StockQuantity = stock_quantity
                            existing_product.Origin = product_data.get("origin")
                            
                            # 카테고리 정보 저장
                            category = product_data.get("category") or product_data.get("category_name")
                            if category:
                                # 카테고리명 길이 제한 (200자)
                                if len(category) > 200:
                                    category = category[:200]
                                existing_product.Category = category
                            
                            # 카테고리 코드 저장
                            category_code = product_data.get("category_code")
                            if category_code:
                                # 카테고리 코드 길이 제한 (100자)
                                if len(category_code) > 100:
                                    category_code = category_code[:100]
                                existing_product.CategoryCode = category_code
                            
                            # option_info가 이미 JSON 문자열인지 확인
                            option_info = product_data.get("option_info")
                            if option_info:
                                if isinstance(option_info, str):
                                    existing_product.OptionInfo = option_info
                                else:
                                    existing_product.OptionInfo = json.dumps(option_info, ensure_ascii=False)
                            else:
                                existing_product.OptionInfo = None
                            existing_product.DetailImageUsageAllowed = product_data.get("detail_image_usage_allowed")
                            existing_product.ProductInfo = self._format_json_field(product_data.get("product_info"))
                            existing_product.ProductImageUrl = product_data.get("product_image_url")
                            existing_product.ProductNotice = self._format_json_field(product_data.get("product_notice"))
                            existing_product.TradeCondition = self._format_json_field(product_data.get("trade_condition"))
                            existing_product.SupplierInfo = self._format_json_field(product_data.get("supplier_info"))
                            existing_product.ReturnExchangeInfo = self._format_json_field(product_data.get("return_exchange_info"))
                            # keyword 저장 (이미 JSON 형식인 문자열)
                            keyword = product_data.get("keyword")
                            if keyword:
                                existing_product.Keyword = keyword if isinstance(keyword, str) else json.dumps(keyword, ensure_ascii=False)
                            else:
                                existing_product.Keyword = None
                            existing_product.RawData = json.dumps(product_data)
                            existing_product.CrawledAt = datetime.now()
                            db.commit()
                            success_count += 1
                            print(f"[DB 저장] 기존 상품 업데이트 완료: {product_name}")
                    # 크롤링 작업인 경우 기존 상품은 이미 위에서 건너뛰었으므로 여기 도달하지 않아야 함
                    else:
                        print(f"[DB 저장] 오류: 크롤링 작업에서 기존 상품이 발견됨 (이미 건너뛰어야 함): {product_name}")
                        continue
                else:
                    # 신규 상품 처리
                    if should_skip:
                        print(f"[DB 저장] 신규 상품 건너뛰기: {product_name} (이유: {skip_reason})")
                        continue
                    
                    # 새 상품 생성
                    if is_sync:
                        print(f"[동기화] 신규 상품 추가: {product_name} (SourceProductId: {source_product_id})")
                    else:
                        print(f"[크롤링] 신규 상품 저장 시작: {product_name} (SourceProductId: {source_product_id})")
                    
                    new_product = CrawledProduct(
                        SourceSiteId=site.Id,
                        SourceProductId=source_product_id,
                        ProductName=product_name,
                        Price=price,
                        ProductUrl=product_url,
                        ImageUrls=self._format_json_field(product_data.get("image_urls")),
                        PurchaseQuantity=purchase_quantity,
                        DeliveryInfo=self._format_json_field(product_data.get("delivery_info")),
                        StockQuantity=stock_quantity,
                        Origin=product_data.get("origin"),
                        Category=self._format_category(product_data.get("category") or product_data.get("category_name")),
                        CategoryCode=self._format_category_code(product_data.get("category_code")),
                        OptionInfo=self._format_json_field(product_data.get("option_info")),
                        DetailImageUsageAllowed=product_data.get("detail_image_usage_allowed"),
                        ProductInfo=self._format_json_field(product_data.get("product_info")),
                        ProductImageUrl=product_data.get("product_image_url"),
                        ProductNotice=self._format_json_field(product_data.get("product_notice")),
                        TradeCondition=self._format_json_field(product_data.get("trade_condition")),
                        SupplierInfo=self._format_json_field(product_data.get("supplier_info")),
                        ReturnExchangeInfo=self._format_json_field(product_data.get("return_exchange_info")),
                        Keyword=product_data.get("keyword") if product_data.get("keyword") else None,  # 추출된 키워드 (JSON 형식)
                        RawData=json.dumps(product_data),
                        CrawledAt=datetime.now()
                    )
                    db.add(new_product)
                    db.commit()
                    success_count += 1
                    if is_sync:
                        print(f"[동기화] 신규 상품 추가 완료: {product_name} (Id: {new_product.Id})")
                    else:
                        print(f"[크롤링] 신규 상품 저장 완료: {product_name} (Id: {new_product.Id})")
            except Exception as e:
                fail_count += 1
                import traceback
                error_trace = traceback.format_exc()
                print(f"[DB 저장] 상품 저장 실패 ({total_items}/{len(products)}): {product_name[:50]}...")
                print(f"[DB 저장] 오류 메시지: {str(e)}")
                print(f"[DB 저장] 오류 상세:\n{error_trace}")
        
        # 작업 정보 업데이트
        job.TotalItems = total_items
        job.ProcessedItems = total_items
        job.SuccessCount = success_count
        job.FailCount = fail_count
        job.Status = "Completed"
        job.CompletedAt = datetime.now()
        
        # 사이트의 마지막 크롤링 시간 업데이트
        site.LastCrawledAt = datetime.now()
        site.UpdatedAt = datetime.now()
        
        db.commit()
        
        if is_sync:
            print(f"[동기화] 저장 완료: 총 {total_items}개 중 {success_count}개 처리 성공 (업데이트/추가/삭제), {fail_count}개 실패")
        else:
            print(f"[크롤링] 저장 완료: 총 {total_items}개 중 {success_count}개 신규 저장 성공, {fail_count}개 실패")
        
        return {
            "total_items": total_items,
            "success_count": success_count,
            "fail_count": fail_count
        }

    def refresh_pending_registered_products(self, db: Session, product_ids: List[int]) -> int:
        """동기화로 갱신된 상품에 대해 등록대기(pending/failed) 리스트 정보 최신화.
        해당 상품의 ApiRequestMessage를 비워 다음 조회 시 최신 상품 정보로 재생성되도록 한다."""
        if not product_ids:
            return 0
        updated = db.query(RegisteredProduct).filter(
            RegisteredProduct.ProductId.in_(product_ids),
            RegisteredProduct.Status.in_(["pending", "failed"])
        ).update(
            {
                RegisteredProduct.ApiRequestMessage: None,
                RegisteredProduct.UpdatedAt: datetime.now()
            },
            synchronize_session="fetch"
        )
        db.commit()
        return updated

    def delete_product_by_url_if_out_of_stock(
        self, db: Session, site: CrawlingSite, product_url: str
    ) -> bool:
        """동기화 시 품절/판매종료로 크롤링 결과가 없거나 해당 문구일 때, 기존 상품을 DB에서 삭제.
        RegisteredProduct(등록대기 등) 선 삭제 후 CrawledProduct 삭제. 삭제 시 True 반환."""
        if not product_url or not site:
            return False
        source_product_id = self.extract_product_id_from_url(product_url)
        if not source_product_id:
            existing = db.query(CrawledProduct).filter(
                CrawledProduct.SourceSiteId == site.Id,
                CrawledProduct.ProductUrl == product_url
            ).first()
        else:
            existing = db.query(CrawledProduct).filter(
                CrawledProduct.SourceSiteId == site.Id,
                CrawledProduct.SourceProductId == source_product_id
            ).first()
        if not existing:
            return False
        product_id = existing.Id
        deleted_reg = db.query(RegisteredProduct).filter(
            RegisteredProduct.ProductId == product_id
        ).delete()
        db.delete(existing)
        db.commit()
        if deleted_reg:
            print(f"[동기화] 품절/판매종료 상품 삭제: ProductId={product_id}, 등록건 {deleted_reg}건 함께 삭제")
        else:
            print(f"[동기화] 품절/판매종료 상품 삭제: ProductId={product_id}")
        return True
