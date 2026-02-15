"""
Pydantic 스키마 정의
"""
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


# ========== 인증 스키마 ==========
class RefreshTokenRequest(BaseModel):
    refresh_token: str


class CheckPagePermissionRequest(BaseModel):
    page_path: str


# ========== 관리자 스키마 ==========
class RoleCreate(BaseModel):
    role_code: str
    role_name: str
    description: Optional[str] = None


class RoleUpdate(BaseModel):
    role_name: str
    description: Optional[str] = None
    is_active: Optional[bool] = None


class RolePagePermissionUpdate(BaseModel):
    page_permissions: list[dict] = []


class RoleUserUpdate(BaseModel):
    user_roles: list[dict] = []


class GroupRoleUpdate(BaseModel):
    group_ids: List[int]


class SetAnonymousDefaultRoleRequest(BaseModel):
    is_default: bool


class MenuCreate(BaseModel):
    menu_key: str
    label: str
    icon_path: Optional[str] = None
    parent_id: Optional[int] = None
    sort_order: int = 0
    is_active: bool = True


class MenuUpdate(BaseModel):
    menu_key: Optional[str] = None
    label: Optional[str] = None
    icon_path: Optional[str] = None
    parent_id: Optional[int] = None
    sort_order: Optional[int] = None
    is_active: Optional[bool] = None


class UserGroupCreate(BaseModel):
    group_name: str
    description: Optional[str] = None


class UserGroupUpdate(BaseModel):
    group_name: Optional[str] = None
    description: Optional[str] = None


class UpdateUserStatusRequest(BaseModel):
    is_active: bool


class UpdateUserGroupRequest(BaseModel):
    group_id: Optional[int] = None  # None이면 미지정 그룹, 0도 미지정 그룹으로 처리


class MarketplaceSiteCreate(BaseModel):
    marketplace_type: str
    marketplace_name: str
    base_url: str
    is_enabled: bool = True
    configuration: Optional[str] = None


class MarketplaceSiteUpdate(BaseModel):
    marketplace_type: Optional[str] = None
    marketplace_name: Optional[str] = None
    base_url: Optional[str] = None
    is_enabled: Optional[bool] = None
    configuration: Optional[str] = None


class CrawlingSiteCreate(BaseModel):
    site_type: str
    site_name: str
    base_url: str
    is_enabled: bool = True
    configuration: Optional[str] = None
    request_delay_ms: int = 1000


class CrawlingSiteUpdate(BaseModel):
    site_type: Optional[str] = None
    site_name: Optional[str] = None
    base_url: Optional[str] = None
    is_enabled: Optional[bool] = None
    configuration: Optional[str] = None
    request_delay_ms: Optional[int] = None


# ========== 판매자 스키마 ==========
class MarketplaceSettingCreate(BaseModel):
    marketplace_site_id: int
    is_enabled: bool = True
    api_key: Optional[str] = None
    api_secret: Optional[str] = None
    access_token: Optional[str] = None
    refresh_token: Optional[str] = None
    token_expires_at: Optional[str] = None
    user_configuration: Optional[str] = None
    vendor_user_id: Optional[str] = None  # 쿠팡 Wing ID


class MarketplaceSettingUpdate(BaseModel):
    is_enabled: Optional[bool] = None
    api_key: Optional[str] = None
    api_secret: Optional[str] = None
    access_token: Optional[str] = None
    refresh_token: Optional[str] = None
    token_expires_at: Optional[str] = None
    user_configuration: Optional[str] = None
    vendor_user_id: Optional[str] = None  # 쿠팡 Wing ID


class RegisteredProductCreate(BaseModel):
    product_id: int
    marketplace_setting_id: int
    upload_options: Optional[dict] = None


class RegisteredProductUpdate(BaseModel):
    upload_options: Optional[dict] = None
    status: Optional[str] = None


# ========== 크롤링 스키마 ==========
class StartCrawlingRequest(BaseModel):
    site_type: str = "domaekkuk"
    job_type: str = "ProductList"
    tasktype: Optional[str] = None  # AS_Schedulers.Type 값
    parameters: dict = {}
    started_at: Optional[str] = None  # 크롤링 시작 시간 (ISO format)


class SaveCrawledProductsRequest(BaseModel):
    job_id: int
    site_type: str = "domaekkuk"
    products: List[dict]
    completed_at: Optional[str] = None  # 크롤링 완료 시간 (ISO format)
    error_log: Optional[str] = None  # 실패 로그 메시지


# ========== 스케줄러 스키마 ==========
class SchedulerCreateRequest(BaseModel):
    type: str
    site: Optional[str] = None
    category: Optional[str] = None
    job_content: Optional[str] = None
    job_quantity: Optional[int] = None
    job_cycle: Optional[str] = None
    status: str = "Active"
    parameters: Optional[dict] = None


class SchedulerUpdateRequest(BaseModel):
    type: Optional[str] = None
    site: Optional[str] = None
    category: Optional[str] = None
    job_content: Optional[str] = None
    job_quantity: Optional[int] = None
    job_cycle: Optional[str] = None
    status: Optional[str] = None
    parameters: Optional[dict] = None


# ========== 구독 스키마 ==========
class SubscriptionPlanCreate(BaseModel):
    """요금제 생성 DTO"""
    plan_name: str
    plan_code: str
    description: Optional[str] = None
    price: float
    billing_cycle: str = "monthly"
    max_users: Optional[int] = None
    max_products: Optional[int] = None
    max_crawling_jobs: Optional[int] = None
    max_marketplaces: Optional[int] = None
    features: Optional[str] = None
    is_active: bool = True
    is_featured: bool = False
    sort_order: int = 0


class SubscriptionPlanUpdate(BaseModel):
    """요금제 수정 DTO"""
    plan_name: Optional[str] = None
    plan_code: Optional[str] = None
    description: Optional[str] = None
    price: Optional[float] = None
    billing_cycle: Optional[str] = None
    max_users: Optional[int] = None
    max_products: Optional[int] = None
    max_crawling_jobs: Optional[int] = None
    max_marketplaces: Optional[int] = None
    features: Optional[str] = None
    is_active: Optional[bool] = None
    is_featured: Optional[bool] = None
    sort_order: Optional[int] = None


# ========== 결제 스키마 ==========
class PaymentCreate(BaseModel):
    """결제 생성 DTO"""
    subscription_id: int
    payment_method: str
    amount: float
    currency: str = "KRW"
    due_date: Optional[datetime] = None
    transaction_id: Optional[str] = None
    receipt_number: Optional[str] = None
    payment_gateway: Optional[str] = None
    payment_details: Optional[str] = None
    notes: Optional[str] = None


class PaymentUpdate(BaseModel):
    """결제 수정 DTO"""
    payment_status: Optional[str] = None
    payment_date: Optional[datetime] = None
    transaction_id: Optional[str] = None
    receipt_number: Optional[str] = None
    payment_details: Optional[str] = None
    failure_reason: Optional[str] = None
    refund_amount: Optional[float] = None
    refund_date: Optional[datetime] = None
    refund_reason: Optional[str] = None
    notes: Optional[str] = None


# ========== 메타정보 스키마 ==========
class MetaSearchHistoryCreate(BaseModel):
    category_id: str
    category_name: Optional[str] = None


class MetaSearchHistoryResponse(BaseModel):
    id: int
    category_id: str
    category_name: Optional[str]
    searched_at: str
    created_at: str
    
    class Config:
        from_attributes = True


class CategoryRecommendationHistoryCreate(BaseModel):
    product_name: str
    product_description: Optional[str] = None
    brand: Optional[str] = None
    seller_sku_code: Optional[str] = None
    attributes: Optional[dict] = None
    predicted_category_id: Optional[str] = None
    predicted_category_name: Optional[str] = None
    result_type: Optional[str] = None
    comment: Optional[str] = None


class CategoryRecommendationHistoryResponse(BaseModel):
    id: int
    product_name: str
    product_description: Optional[str]
    brand: Optional[str]
    seller_sku_code: Optional[str]
    attributes: Optional[dict]
    predicted_category_id: Optional[str]
    predicted_category_name: Optional[str]
    result_type: Optional[str]
    comment: Optional[str]
    searched_at: str
    created_at: str
    
    class Config:
        from_attributes = True


# ========== 카테고리 스키마 ==========
class CategoryNode(BaseModel):
    # 쿠팡 API는 displayItemCategoryCode를 사용하지만, displayCategoryCode도 지원
    displayCategoryCode: Optional[int] = None
    displayItemCategoryCode: Optional[int] = None
    name: str
    status: str
    child: List['CategoryNode'] = []
    
    def get_category_code(self) -> int:
        """displayCategoryCode 또는 displayItemCategoryCode 중 하나 반환"""
        return self.displayCategoryCode or self.displayItemCategoryCode or 0
    
    class Config:
        # 필드 이름 매핑 허용
        populate_by_name = True


class CategoryUpsertRequest(BaseModel):
    marketplace_type: str = 'Coupang'
    categories: CategoryNode


class CategoryResponse(BaseModel):
    id: int
    display_category_code: str
    name: str
    status: str
    parent_category_code: Optional[str]
    marketplace_type: str
    category_path: Optional[str]
    level: int
    created_at: str
    updated_at: str
    children: List['CategoryResponse'] = []
    
    class Config:
        from_attributes = True


# 순환 참조 해결
CategoryNode.model_rebuild()
CategoryResponse.model_rebuild()