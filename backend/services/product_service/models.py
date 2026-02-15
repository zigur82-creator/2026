"""
SQLAlchemy 모델 정의
"""
from sqlalchemy import Column, Integer, String, DateTime, Text, ForeignKey, Boolean
from sqlalchemy.types import DECIMAL
from sqlalchemy.orm import relationship
from datetime import datetime
from database import Base

class CrawlingSite(Base):
    """크롤링 사이트 설정"""
    __tablename__ = "AS_CrawlingSites"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    SiteType = Column(String(50), nullable=False)
    SiteName = Column(String(100), nullable=False)
    BaseUrl = Column(String(500), nullable=False)
    IsEnabled = Column(Boolean, default=True)
    Configuration = Column(Text)
    RequestDelayMs = Column(Integer, default=1000)
    LastCrawledAt = Column(DateTime)
    CreatedAt = Column(DateTime, default=datetime.now)
    UpdatedAt = Column(DateTime, default=datetime.now, onupdate=datetime.now)
    
    CrawledProducts = relationship("CrawledProduct", back_populates="SourceSite")

class CrawledProduct(Base):
    """크롤링된 원본 상품"""
    __tablename__ = "AS_Products"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    SourceSiteId = Column(Integer, ForeignKey("AS_CrawlingSites.Id"), nullable=False)
    SourceProductId = Column(String(100), nullable=False)
    ProductName = Column(String(500), nullable=False)
    Keyword = Column(Text, nullable=True)  # 상품명에서 추출한 키워드 (JSON 형식)
    Price = Column(DECIMAL(18, 2), nullable=False)
    ProductUrl = Column(String(1000), nullable=False)
    ImageUrls = Column(Text)
    PurchaseQuantity = Column(Integer)
    DeliveryInfo = Column(Text)
    StockQuantity = Column(Integer)
    Origin = Column(String(100))
    Category = Column(String(200))  # 카테고리명
    CategoryCode = Column(String(100))  # 카테고리 코드 (예: 12_08_07_08_00)
    OptionInfo = Column(Text)
    DetailImageUsageAllowed = Column(String(50))
    ProductInfo = Column(Text)
    ProductImageUrl = Column(String(1000))
    ProductNotice = Column(Text)
    TradeCondition = Column(Text)
    SupplierInfo = Column(Text)
    ReturnExchangeInfo = Column(Text)
    RawData = Column(Text)
    CrawledAt = Column(DateTime, default=datetime.now)
    CreatedAt = Column(DateTime, default=datetime.now, nullable=False)
    
    SourceSite = relationship("CrawlingSite", back_populates="CrawledProducts")

class CrawlingJob(Base):
    """크롤링 작업 이력"""
    __tablename__ = "AS_CrawlingJobs"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    Tasktype = Column(String(50), nullable=True)  # AS_Schedulers.Type 값 입력
    SiteType = Column(String(50), nullable=False)
    JobType = Column(String(50), nullable=False)
    Status = Column(String(50), nullable=False, default="Pending")
    TotalItems = Column(Integer, default=0)
    ProcessedItems = Column(Integer, default=0)
    SuccessCount = Column(Integer, default=0)
    FailCount = Column(Integer, default=0)
    Parameters = Column(Text)
    ErrorLog = Column(Text)
    StartedAt = Column(DateTime)
    CompletedAt = Column(DateTime)
    CreatedAt = Column(DateTime, default=datetime.now, nullable=False)

class SystemLog(Base):
    """시스템 로그"""
    __tablename__ = "AS_SystemLogs"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    LogLevel = Column(String(50), nullable=False)  # Info, Warning, Error
    Source = Column(String(100))  # ServiceName 대신 Source 사용
    Message = Column(Text, nullable=False)
    Exception = Column(Text)  # 예외 메시지
    StackTrace = Column(Text)  # 스택 트레이스
    AdditionalData = Column(Text)  # 추가 데이터 (JSON)
    CreatedAt = Column(DateTime, default=datetime.now)
    
    # 호환성을 위한 속성
    @property
    def ServiceName(self):
        return self.Source
    
    @ServiceName.setter
    def ServiceName(self, value):
        self.Source = value
    
    @property
    def Details(self):
        return self.AdditionalData
    
    @Details.setter
    def Details(self, value):
        self.AdditionalData = value

class Scheduler(Base):
    """스케줄러 작업"""
    __tablename__ = "AS_Schedulers"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    Type = Column(String(50), nullable=False)  # 작업구분 (크롤링, 동기화)
    Site = Column(String(50))  # 사이트 (도매꾹 등)
    Category = Column(String(100))  # 상품카테고리
    JobContent = Column(String(500), nullable=False)  # 작업내용
    JobQuantity = Column(Integer)  # 작업수량 (크롤링일 때)
    JobCycle = Column(String(100))  # 작업주기 (예: "매일", "매주 월요일", "0 0 * * *" 등)
    LastExecutedAt = Column(DateTime)  # 최근실행
    Status = Column(String(50), default="Active")  # Active, Inactive, Paused
    Parameters = Column(Text)  # 작업 파라미터 (JSON)
    CreatedAt = Column(DateTime, default=datetime.now)
    UpdatedAt = Column(DateTime, default=datetime.now, onupdate=datetime.now)

class UserGroup(Base):
    """사용자 그룹"""
    __tablename__ = "AS_UserGroups"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    GroupName = Column(String(200), nullable=False)
    Description = Column(Text, nullable=True)
    CreatedAt = Column(DateTime, default=datetime.now)
    UpdatedAt = Column(DateTime, default=datetime.now, onupdate=datetime.now)
    
    Users = relationship("User", back_populates="UserGroup")
    RoleAssignments = relationship("GroupRoleAssignment", back_populates="UserGroup", cascade="all, delete-orphan")

class User(Base):
    """사용자"""
    __tablename__ = "AS_Users"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    Email = Column(String(255), nullable=False, unique=True)
    Name = Column(String(100), nullable=False)
    PasswordHash = Column(String(255), nullable=False)
    GroupId = Column(Integer, ForeignKey("AS_UserGroups.Id"), nullable=True)
    IsActive = Column(Boolean, default=True)
    LastLoginAt = Column(DateTime, nullable=True)
    CreatedAt = Column(DateTime, default=datetime.now)
    UpdatedAt = Column(DateTime, default=datetime.now, onupdate=datetime.now)
    
    UserGroup = relationship("UserGroup", back_populates="Users")
    Roles = relationship("UserRole", back_populates="User", cascade="all, delete-orphan")

class PagePermission(Base):
    """페이지 권한 정의"""
    __tablename__ = "AS_PagePermissions"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    PagePath = Column(String(500), nullable=False, unique=True)
    PageName = Column(String(200), nullable=False)
    Description = Column(Text, nullable=True)
    RoleCode = Column(String(100), ForeignKey("AS_Roles.RoleCode"), nullable=True)
    IsActive = Column(Boolean, default=True)
    CreatedAt = Column(DateTime, default=datetime.now)
    UpdatedAt = Column(DateTime, default=datetime.now, onupdate=datetime.now)
    
    RolePermissions = relationship("RolePagePermission", back_populates="PagePermission", cascade="all, delete-orphan")
    Role = relationship("Role", foreign_keys=[RoleCode], primaryjoin="PagePermission.RoleCode == Role.RoleCode")

class Role(Base):
    """역할 정의"""
    __tablename__ = "AS_Roles"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    RoleCode = Column(String(100), nullable=False, unique=True)
    RoleName = Column(String(100), nullable=False)
    Description = Column(Text, nullable=True)
    IsActive = Column(Boolean, default=True)
    IsDefaultForAnonymous = Column(Boolean, default=False)
    CreatedAt = Column(DateTime, default=datetime.now)
    UpdatedAt = Column(DateTime, default=datetime.now, onupdate=datetime.now)
    
    PagePermissions = relationship("RolePagePermission", back_populates="Role", cascade="all, delete-orphan")
    UserRoles = relationship("UserRole", back_populates="Role", cascade="all, delete-orphan")
    GroupRoleAssignments = relationship("GroupRoleAssignment", back_populates="Role", cascade="all, delete-orphan")

class RolePagePermission(Base):
    """역할별 페이지 권한 매핑"""
    __tablename__ = "AS_RolePagePermissions"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    RoleId = Column(Integer, ForeignKey("AS_Roles.Id"), nullable=False)
    PagePermissionId = Column(Integer, ForeignKey("AS_PagePermissions.Id"), nullable=False)
    HasAccess = Column(Boolean, default=True)
    CanRead = Column(Boolean, default=False)
    CanWrite = Column(Boolean, default=False)
    CanDelete = Column(Boolean, default=False)
    CreatedAt = Column(DateTime, default=datetime.now)
    UpdatedAt = Column(DateTime, default=datetime.now, onupdate=datetime.now)
    
    Role = relationship("Role", back_populates="PagePermissions")
    PagePermission = relationship("PagePermission", back_populates="RolePermissions")

class UserRole(Base):
    """개별 사용자-역할 매핑"""
    __tablename__ = "AS_UserRoles"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    UserId = Column(Integer, ForeignKey("AS_Users.Id"), nullable=False)
    RoleId = Column(Integer, ForeignKey("AS_Roles.Id"), nullable=False)
    CreatedAt = Column(DateTime, default=datetime.now)
    # UpdatedAt 컬럼은 SQL 스크립트에 없으므로 제거
    
    User = relationship("User", back_populates="Roles")
    Role = relationship("Role", back_populates="UserRoles")

class GroupRoleAssignment(Base):
    """그룹 단위 역할 할당"""
    __tablename__ = "AS_GroupRoleAssignments"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    GroupId = Column(Integer, ForeignKey("AS_UserGroups.Id"), nullable=False)
    RoleId = Column(Integer, ForeignKey("AS_Roles.Id"), nullable=False)
    CreatedAt = Column(DateTime, default=datetime.now)
    
    UserGroup = relationship("UserGroup", back_populates="RoleAssignments")
    Role = relationship("Role", back_populates="GroupRoleAssignments")

class Menu(Base):
    """메뉴 구조"""
    __tablename__ = "AS_Menus"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    MenuKey = Column(String(500), nullable=False, unique=True)
    Label = Column(String(200), nullable=False)
    IconPath = Column(String(500), nullable=True)
    ParentId = Column(Integer, ForeignKey("AS_Menus.Id"), nullable=True)
    SortOrder = Column(Integer, default=0)
    IsActive = Column(Boolean, default=True)
    CreatedAt = Column(DateTime, default=datetime.now)
    UpdatedAt = Column(DateTime, default=datetime.now, onupdate=datetime.now)
    CreatedBy = Column(Integer, ForeignKey("AS_Users.Id"), nullable=True)
    UpdatedBy = Column(Integer, ForeignKey("AS_Users.Id"), nullable=True)
    
    Parent = relationship("Menu", remote_side=[Id], backref="Children")
    Creator = relationship("User", foreign_keys=[CreatedBy])
    Updater = relationship("User", foreign_keys=[UpdatedBy])

class MarketplaceSite(Base):
    """상품등록 대상 마켓플레이스 사이트 (공통 정보)"""
    __tablename__ = "AS_MarketplaceSites"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    MarketplaceType = Column(String(50), nullable=False)  # 쿠팡, 네이버, 지마켓 등
    MarketplaceName = Column(String(100), nullable=False)  # 마켓플레이스 표시명
    BaseUrl = Column(String(500), nullable=False)  # API 기본 URL
    IsEnabled = Column(Boolean, default=True)  # 활성화 여부 (전역 설정)
    Configuration = Column(Text)  # API 설정 정보 (JSON 형식: 엔드포인트, API 버전 등 공통 설정)
    CreatedAt = Column(DateTime, default=datetime.now)
    UpdatedAt = Column(DateTime, default=datetime.now, onupdate=datetime.now)
    
    UserSettings = relationship("UserMarketplaceSetting", back_populates="MarketplaceSite", cascade="all, delete-orphan")

class UserMarketplaceSetting(Base):
    """사용자별 마켓플레이스 인증 정보 및 설정"""
    __tablename__ = "AS_UserMarketplaceSettings"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    UserId = Column(Integer, ForeignKey("AS_Users.Id"), nullable=False)
    MarketplaceSiteId = Column(Integer, ForeignKey("AS_MarketplaceSites.Id"), nullable=False)
    IsEnabled = Column(Boolean, default=True)  # 사용자가 해당 마켓플레이스를 활성화했는지
    ApiKey = Column(String(500), nullable=True)  # API 키
    ApiSecret = Column(String(500), nullable=True)  # API 시크릿
    AccessToken = Column(String(1000), nullable=True)  # 액세스 토큰 (OAuth 등)
    RefreshToken = Column(String(1000), nullable=True)  # 리프레시 토큰 (OAuth 등)
    TokenExpiresAt = Column(DateTime, nullable=True)  # 토큰 만료 시간
    LastRegisteredAt = Column(DateTime, nullable=True)  # 마지막 상품등록 시간
    UserConfiguration = Column(Text)  # 사용자별 추가 설정 (JSON 형식)
    VendorUserId = Column(String(200), nullable=True)  # 쿠팡 Wing ID (업체사용자ID)
    CreatedAt = Column(DateTime, default=datetime.now)
    UpdatedAt = Column(DateTime, default=datetime.now, onupdate=datetime.now)
    
    User = relationship("User")
    MarketplaceSite = relationship("MarketplaceSite", back_populates="UserSettings")
    RegisteredProducts = relationship("RegisteredProduct", back_populates="MarketplaceSetting")

class RegisteredProduct(Base):
    """스토어별 등록된 상품"""
    __tablename__ = "AS_RegisteredProducts"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    ProductId = Column(Integer, ForeignKey("AS_Products.Id"), nullable=False)  # 크롤링된 상품 ID
    UserMarketplaceSettingId = Column(Integer, ForeignKey("AS_UserMarketplaceSettings.Id"), nullable=False)
    Status = Column(String(50), nullable=False, default="pending")  # pending, registered, failed, updating
    ApprovalStatusName = Column(String(100), nullable=True)  # 쿠팡 판매/승인상태 (승인완료, 심사중, 승인대기중 등)
    MarketplaceProductId = Column(String(200), nullable=True)  # 마켓플레이스에서 반환한 상품 ID
    RegisteredAt = Column(DateTime, nullable=True)  # 등록 완료 일시
    ErrorMessage = Column(Text, nullable=True)  # 에러 메시지
    UploadOptions = Column(Text, nullable=True)  # 업로드 옵션 (JSON 형식)
    ApiRequestMessage = Column(Text, nullable=True)  # 쿠팡 API 요청 메시지 (JSON 형식)
    ApiResponseMessage = Column(Text, nullable=True)  # 쿠팡 API 응답 메시지 (JSON 형식)
    SalePrice = Column(DECIMAL(18, 2), nullable=True)  # 판매가 캐시 (동기화로 ApiRequestMessage 비워져도 유지)
    CreatedAt = Column(DateTime, default=datetime.now, nullable=False)
    UpdatedAt = Column(DateTime, default=datetime.now, onupdate=datetime.now)
    
    Product = relationship("CrawledProduct")
    MarketplaceSetting = relationship("UserMarketplaceSetting", back_populates="RegisteredProducts")


class ProductSpam(Base):
    """스팸 처리 등록 상품 (마켓 상품 자동등록 대상에서 제외)"""
    __tablename__ = "AS_ProductSpam"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    ProductId = Column(Integer, ForeignKey("AS_Products.Id"), nullable=False)
    CreatedAt = Column(DateTime, default=datetime.now, nullable=False)
    
    Product = relationship("CrawledProduct")


class DomeggookCredential(Base):
    """도매꾹 로그인 계정 (사용자별)"""
    __tablename__ = "AS_DomeggookCredentials"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    UserId = Column(Integer, ForeignKey("AS_Users.Id"), nullable=False)
    Username = Column(String(200), nullable=False)
    PasswordEnc = Column(String(500), nullable=True)
    IsActive = Column(Boolean, default=True, nullable=False)
    CreatedAt = Column(DateTime, default=datetime.now, nullable=False)
    UpdatedAt = Column(DateTime, default=datetime.now, onupdate=datetime.now, nullable=False)
    
    User = relationship("User", backref="DomeggookCredential")


class DomeggookPurchaseJob(Base):
    """도매꾹 구매 작업 (DOM 제어 기반)"""
    __tablename__ = "AS_DomeggookPurchaseJobs"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    UserId = Column(Integer, ForeignKey("AS_Users.Id"), nullable=False)
    RegisteredProductId = Column(Integer, ForeignKey("AS_RegisteredProducts.Id"), nullable=True)
    ProductUrl = Column(String(1000), nullable=False)
    OptionValue = Column(String(200), nullable=True)
    Quantity = Column(Integer, nullable=False, default=1)
    Status = Column(String(50), nullable=False, default="pending")
    ErrorMessage = Column(Text, nullable=True)
    StartedAt = Column(DateTime, nullable=True)
    CompletedAt = Column(DateTime, nullable=True)
    CreatedAt = Column(DateTime, default=datetime.now, nullable=False)
    
    User = relationship("User", backref="DomeggookPurchaseJobs")
    RegisteredProduct = relationship("RegisteredProduct", backref="DomeggookPurchaseJobs")


class SubscriptionPlan(Base):
    """요금제 정보"""
    __tablename__ = "AS_SubscriptionPlans"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    PlanName = Column(String(100), nullable=False)
    PlanCode = Column(String(50), nullable=False, unique=True)
    Description = Column(Text)
    Price = Column(DECIMAL(18, 2), nullable=False)
    BillingCycle = Column(String(50), nullable=False, default="monthly")
    MaxUsers = Column(Integer, nullable=True)
    MaxProducts = Column(Integer, nullable=True)
    MaxCrawlingJobs = Column(Integer, nullable=True)
    MaxMarketplaces = Column(Integer, nullable=True)
    Features = Column(Text)  # JSON 형식
    IsActive = Column(Boolean, default=True)
    IsFeatured = Column(Boolean, default=False)
    SortOrder = Column(Integer, default=0)
    CreatedAt = Column(DateTime, default=datetime.now)
    UpdatedAt = Column(DateTime, default=datetime.now, onupdate=datetime.now)
    
    UserSubscriptions = relationship("UserSubscription", back_populates="Plan")

class UserSubscription(Base):
    """사용자 구독 정보"""
    __tablename__ = "AS_UserSubscriptions"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    UserId = Column(Integer, ForeignKey("AS_Users.Id"), nullable=False)
    PlanId = Column(Integer, ForeignKey("AS_SubscriptionPlans.Id"), nullable=False)
    Status = Column(String(50), nullable=False, default="active")  # active, cancelled, expired, suspended
    StartDate = Column(DateTime, nullable=False)
    EndDate = Column(DateTime, nullable=True)
    AutoRenewal = Column(Boolean, default=True)
    PaymentMethod = Column(String(100), nullable=True)
    LastPaymentDate = Column(DateTime, nullable=True)
    NextPaymentDate = Column(DateTime, nullable=True)
    TotalAmount = Column(DECIMAL(18, 2), nullable=True)
    Notes = Column(Text, nullable=True)
    CreatedAt = Column(DateTime, default=datetime.now)
    UpdatedAt = Column(DateTime, default=datetime.now, onupdate=datetime.now)
    
    User = relationship("User")
    Plan = relationship("SubscriptionPlan", back_populates="UserSubscriptions")
    Payments = relationship("Payment", back_populates="Subscription", cascade="all, delete-orphan")

class Payment(Base):
    """결제 내역"""
    __tablename__ = "AS_Payments"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    SubscriptionId = Column(Integer, ForeignKey("AS_UserSubscriptions.Id"), nullable=False)
    UserId = Column(Integer, nullable=False)  # AS_UserSubscriptions를 통해 간접 참조 (순환 참조 방지)
    PlanId = Column(Integer, ForeignKey("AS_SubscriptionPlans.Id"), nullable=False)
    PaymentMethod = Column(String(100), nullable=False)  # card, bank_transfer, virtual_account, etc.
    PaymentStatus = Column(String(50), nullable=False, default="pending")  # pending, completed, failed, refunded, cancelled
    Amount = Column(DECIMAL(18, 2), nullable=False)
    Currency = Column(String(10), nullable=False, default="KRW")
    PaymentDate = Column(DateTime, nullable=True)
    DueDate = Column(DateTime, nullable=True)
    TransactionId = Column(String(200), nullable=True)  # 외부 결제 시스템 거래 ID
    ReceiptNumber = Column(String(100), nullable=True)  # 영수증 번호
    PaymentGateway = Column(String(100), nullable=True)  # 결제 게이트웨이
    PaymentDetails = Column(Text, nullable=True)  # 결제 상세 정보 (JSON)
    FailureReason = Column(Text, nullable=True)  # 결제 실패 사유
    RefundAmount = Column(DECIMAL(18, 2), nullable=True)
    RefundDate = Column(DateTime, nullable=True)
    RefundReason = Column(Text, nullable=True)
    Notes = Column(Text, nullable=True)
    CreatedAt = Column(DateTime, default=datetime.now)
    UpdatedAt = Column(DateTime, default=datetime.now, onupdate=datetime.now)
    
    Subscription = relationship("UserSubscription", back_populates="Payments")
    # UserId에 ForeignKey가 없으므로 primaryjoin을 명시적으로 지정
    User = relationship("User", foreign_keys=[UserId], primaryjoin="Payment.UserId == User.Id")
    Plan = relationship("SubscriptionPlan", foreign_keys=[PlanId])

class MetaSearchHistory(Base):
    """메타정보 검색 히스토리"""
    __tablename__ = "AS_MetaSearchHistory"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    CategoryId = Column(String(100), nullable=False)
    CategoryName = Column(String(500), nullable=True)
    SearchedAt = Column(DateTime, default=datetime.now, nullable=False)
    CreatedAt = Column(DateTime, default=datetime.now, nullable=False)

class CategoryRecommendationHistory(Base):
    """카테고리 추천 검색 히스토리"""
    __tablename__ = "AS_CategoryRecommendationHistory"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    ProductName = Column(String(500), nullable=False)
    ProductDescription = Column(Text, nullable=True)
    Brand = Column(String(200), nullable=True)
    SellerSkuCode = Column(String(200), nullable=True)
    Attributes = Column(Text, nullable=True)  # JSON 형식으로 저장
    PredictedCategoryId = Column(String(100), nullable=True)
    PredictedCategoryName = Column(String(500), nullable=True)
    ResultType = Column(String(50), nullable=True)  # SUCCESS, FAILURE, INSUFFICIENT_INFORMATION
    Comment = Column(Text, nullable=True)
    SearchedAt = Column(DateTime, default=datetime.now, nullable=False)
    CreatedAt = Column(DateTime, default=datetime.now, nullable=False)

class Category(Base):
    """카테고리 정보"""
    __tablename__ = "AS_Categories"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    DisplayCategoryCode = Column(String(50), nullable=False)
    Name = Column(String(500), nullable=False)
    Status = Column(String(50), nullable=False)
    ParentCategoryCode = Column(String(50), nullable=True)
    MarketplaceType = Column(String(50), nullable=False, default='Coupang')
    CategoryPath = Column(String(2000), nullable=True)
    Level = Column(Integer, nullable=False, default=0)
    CreatedAt = Column(DateTime, default=datetime.now, nullable=False)
    UpdatedAt = Column(DateTime, default=datetime.now, onupdate=datetime.now, nullable=False)

class SupplierName(Base):
    """공급사명 관리 (제목에서 제거할 공급사명 목록)"""
    __tablename__ = "AS_SupplierNames"
    
    Id = Column(Integer, primary_key=True, autoincrement=True)
    Name = Column(String(200), nullable=False, unique=True)
    IsEnabled = Column(Boolean, default=True, nullable=False)
    Description = Column(String(500), nullable=True)
    CreatedAt = Column(DateTime, default=datetime.now, nullable=False)
    UpdatedAt = Column(DateTime, default=datetime.now, onupdate=datetime.now, nullable=False)
