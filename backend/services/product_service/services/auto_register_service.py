"""
상품 자동등록 서비스 - 스케줄러에서 /sellers/registered-products 기준
등록 가능 상품 자동 등록 + 대기상품 일괄 쿠팡등록 실행
"""
from typing import List, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import and_, or_

from models import (
    CrawledProduct,
    MarketplaceSite,
    RegisteredProduct,
    UserMarketplaceSetting,
    ProductSpam,
)
from database import SessionLocal
import logging

logger = logging.getLogger(__name__)


def _get_registered_product_ids_for_setting(db: Session, marketplace_setting_id: int) -> set:
    """해당 마켓플레이스 설정으로 이미 등록된(히스토리 있는) CrawledProduct.Id 집합"""
    rows = (
        db.query(RegisteredProduct.ProductId)
        .filter(RegisteredProduct.UserMarketplaceSettingId == marketplace_setting_id)
        .distinct()
        .all()
    )
    return {r[0] for r in rows if r[0] is not None}


def _get_spam_product_ids(db: Session) -> set:
    """스팸 처리된 AS_Products.Id 집합"""
    rows = db.query(ProductSpam.ProductId).distinct().all()
    return {r[0] for r in rows if r[0] is not None}


def get_registerable_crawled_product_ids(
    db: Session,
    user_id: int,
    marketplace_setting_id: int,
    limit: int = 20,
) -> List[int]:
    """
    해당 사용자·마켓플레이스 설정 기준으로 아직 등록되지 않은 크롤링 상품 ID 목록.
    (이미 RegisteredProduct로 등록된 적 있는 상품·스팸 제외, CrawledAt 최신순)
    """
    setting = (
        db.query(UserMarketplaceSetting)
        .filter(
            UserMarketplaceSetting.Id == marketplace_setting_id,
            UserMarketplaceSetting.UserId == user_id,
        )
        .first()
    )
    if not setting:
        return []
    registered_ids = _get_registered_product_ids_for_setting(db, marketplace_setting_id)
    spam_ids = _get_spam_product_ids(db)
    exclude_ids = registered_ids | spam_ids
    q = db.query(CrawledProduct.Id).filter(CrawledProduct.Id.notin_(exclude_ids)) if exclude_ids else db.query(CrawledProduct.Id)
    q = q.order_by(CrawledProduct.CrawledAt.desc(), CrawledProduct.Id.desc())
    rows = q.limit(limit).all()
    return [r[0] for r in rows if r[0] is not None]


def get_pending_registerable_registered_product_ids(
    db: Session,
    user_id: int,
    marketplace_setting_id: int,
    limit: int = 10,
) -> List[int]:
    """
    /sellers/registered-products의 pending_registerable과 동일 조건:
    pending 상태이면서 보류(이미지 접근불가 등) 메시지가 없는 건.
    """
    q = (
        db.query(RegisteredProduct.Id)
        .join(UserMarketplaceSetting, RegisteredProduct.UserMarketplaceSettingId == UserMarketplaceSetting.Id)
        .filter(
            UserMarketplaceSetting.UserId == user_id,
            UserMarketplaceSetting.Id == marketplace_setting_id,
            RegisteredProduct.Status == "pending",
            or_(
                RegisteredProduct.ErrorMessage.is_(None),
                and_(
                    ~RegisteredProduct.ErrorMessage.like("%보류%"),
                    ~RegisteredProduct.ErrorMessage.like("%PUBLIC_API_BASE_URL%"),
                    ~RegisteredProduct.ErrorMessage.like("%접근할 수 없습니다%"),
                    ~RegisteredProduct.ErrorMessage.like("%접근 불가%"),
                ),
            ),
        )
    )
    rows = q.order_by(RegisteredProduct.CreatedAt.asc()).limit(limit).all()
    return [r[0] for r in rows if r[0] is not None]


def create_pending_registered_product_rows(
    db: Session,
    user_id: int,
    marketplace_setting_id: int,
    limit: int = 20,
) -> int:
    """
    등록 가능한 크롤링 상품에 대해 RegisteredProduct 행만 생성 (Status=pending, ApiRequestMessage=null).
    상세 조회/confirm-and-register 시 ApiRequestMessage 재생성됨.
    생성된 건수 반환.
    """
    product_ids = get_registerable_crawled_product_ids(db, user_id, marketplace_setting_id, limit)
    if not product_ids:
        return 0
    setting = (
        db.query(UserMarketplaceSetting)
        .filter(
            UserMarketplaceSetting.Id == marketplace_setting_id,
            UserMarketplaceSetting.UserId == user_id,
        )
        .first()
    )
    if not setting:
        return 0
    created = 0
    for product_id in product_ids:
        existing = (
            db.query(RegisteredProduct)
            .filter(
                RegisteredProduct.ProductId == product_id,
                RegisteredProduct.UserMarketplaceSettingId == marketplace_setting_id,
            )
            .first()
        )
        if existing:
            continue
        rp = RegisteredProduct(
            ProductId=product_id,
            UserMarketplaceSettingId=marketplace_setting_id,
            Status="pending",
            UploadOptions=None,
        )
        db.add(rp)
        created += 1
    if created:
        db.commit()
    return created


def get_coupang_settings_for_auto_register(
    db: Session,
    user_id_filter: int = None,
    marketplace_setting_id_filter: int = None,
) -> List[Tuple[int, int]]:
    """
    상품자동등록 대상 마켓플레이스 설정 목록.
    (쿠팡만, 옵션으로 user_id / marketplace_setting_id 필터)
    반환: [(user_id, marketplace_setting_id), ...]
    """
    q = (
        db.query(UserMarketplaceSetting.UserId, UserMarketplaceSetting.Id)
        .join(MarketplaceSite, UserMarketplaceSetting.MarketplaceSiteId == MarketplaceSite.Id)
        .filter(MarketplaceSite.MarketplaceType == "Coupang")
    )
    if user_id_filter is not None:
        q = q.filter(UserMarketplaceSetting.UserId == user_id_filter)
    if marketplace_setting_id_filter is not None:
        q = q.filter(UserMarketplaceSetting.Id == marketplace_setting_id_filter)
    rows = q.all()
    return [(r[0], r[1]) for r in rows if r[0] is not None and r[1] is not None]
