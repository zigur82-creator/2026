-- ============================================
-- 요금제 관리 테이블 생성 (SQL Server)
-- 작성일: 2025-12-15
-- ============================================

-- ============================================
-- AS_SubscriptionPlans 테이블 생성
-- ============================================
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_SubscriptionPlans]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[AS_SubscriptionPlans] (
        [Id] INT IDENTITY(1,1) NOT NULL,
        [PlanName] NVARCHAR(100) NOT NULL,
        [PlanCode] NVARCHAR(50) NOT NULL,
        [Description] NVARCHAR(MAX) NULL,
        [Price] DECIMAL(18, 2) NOT NULL,
        [BillingCycle] NVARCHAR(50) NOT NULL DEFAULT 'monthly',
        [MaxUsers] INT NULL,
        [MaxProducts] INT NULL,
        [MaxCrawlingJobs] INT NULL,
        [MaxMarketplaces] INT NULL,
        [Features] NVARCHAR(MAX) NULL,
        [IsActive] BIT NOT NULL DEFAULT 1,
        [IsFeatured] BIT NOT NULL DEFAULT 0,
        [SortOrder] INT NOT NULL DEFAULT 0,
        [CreatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        [UpdatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT [PK_AS_SubscriptionPlans] PRIMARY KEY CLUSTERED ([Id] ASC),
        CONSTRAINT [UQ_AS_SubscriptionPlans_PlanCode] UNIQUE ([PlanCode])
    );

    -- 인덱스 생성
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_SubscriptionPlans_PlanCode' AND object_id = OBJECT_ID('dbo.AS_SubscriptionPlans'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_SubscriptionPlans_PlanCode] 
        ON [dbo].[AS_SubscriptionPlans] ([PlanCode]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_SubscriptionPlans_IsActive' AND object_id = OBJECT_ID('dbo.AS_SubscriptionPlans'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_SubscriptionPlans_IsActive] 
        ON [dbo].[AS_SubscriptionPlans] ([IsActive]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_SubscriptionPlans_SortOrder' AND object_id = OBJECT_ID('dbo.AS_SubscriptionPlans'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_SubscriptionPlans_SortOrder] 
        ON [dbo].[AS_SubscriptionPlans] ([SortOrder]);
    END

    PRINT 'AS_SubscriptionPlans 테이블이 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_SubscriptionPlans 테이블이 이미 존재합니다.';
END

-- ============================================
-- AS_UserSubscriptions 테이블 생성
-- ============================================
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_UserSubscriptions]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[AS_UserSubscriptions] (
        [Id] INT IDENTITY(1,1) NOT NULL,
        [UserId] INT NOT NULL,
        [PlanId] INT NOT NULL,
        [Status] NVARCHAR(50) NOT NULL DEFAULT 'active',
        [StartDate] DATETIME NOT NULL,
        [EndDate] DATETIME NULL,
        [AutoRenewal] BIT NOT NULL DEFAULT 1,
        [PaymentMethod] NVARCHAR(100) NULL,
        [LastPaymentDate] DATETIME NULL,
        [NextPaymentDate] DATETIME NULL,
        [TotalAmount] DECIMAL(18, 2) NULL,
        [Notes] NVARCHAR(MAX) NULL,
        [CreatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        [UpdatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT [PK_AS_UserSubscriptions] PRIMARY KEY CLUSTERED ([Id] ASC),
        CONSTRAINT [FK_AS_UserSubscriptions_Users] FOREIGN KEY ([UserId]) 
            REFERENCES [dbo].[AS_Users] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_AS_UserSubscriptions_SubscriptionPlans] FOREIGN KEY ([PlanId]) 
            REFERENCES [dbo].[AS_SubscriptionPlans] ([Id])
    );

    -- 인덱스 생성
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_UserSubscriptions_UserId' AND object_id = OBJECT_ID('dbo.AS_UserSubscriptions'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_UserSubscriptions_UserId] 
        ON [dbo].[AS_UserSubscriptions] ([UserId]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_UserSubscriptions_PlanId' AND object_id = OBJECT_ID('dbo.AS_UserSubscriptions'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_UserSubscriptions_PlanId] 
        ON [dbo].[AS_UserSubscriptions] ([PlanId]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_UserSubscriptions_Status' AND object_id = OBJECT_ID('dbo.AS_UserSubscriptions'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_UserSubscriptions_Status] 
        ON [dbo].[AS_UserSubscriptions] ([Status]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_UserSubscriptions_StartDate' AND object_id = OBJECT_ID('dbo.AS_UserSubscriptions'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_UserSubscriptions_StartDate] 
        ON [dbo].[AS_UserSubscriptions] ([StartDate]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_UserSubscriptions_EndDate' AND object_id = OBJECT_ID('dbo.AS_UserSubscriptions'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_UserSubscriptions_EndDate] 
        ON [dbo].[AS_UserSubscriptions] ([EndDate]);
    END

    PRINT 'AS_UserSubscriptions 테이블이 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_UserSubscriptions 테이블이 이미 존재합니다.';
END

-- ============================================
-- 기본 요금제 데이터 삽입
-- ============================================

-- Basic 요금제
IF NOT EXISTS (SELECT * FROM [dbo].[AS_SubscriptionPlans] WHERE [PlanCode] = 'basic')
BEGIN
    INSERT INTO [dbo].[AS_SubscriptionPlans] 
        ([PlanName], [PlanCode], [Description], [Price], [BillingCycle], 
         [MaxUsers], [MaxProducts], [MaxCrawlingJobs], [MaxMarketplaces],
         [Features], [IsActive], [IsFeatured], [SortOrder])
    VALUES 
        (N'Basic', 'basic', N'개인 및 소규모 비즈니스를 위한 기본 요금제',
         29000, 'monthly', 1, 100, 10, 2,
         N'["최대 1명 사용자","최대 100개 상품 관리","월 10회 크롤링","2개 마켓플레이스 연동","기본 고객 지원","데이터 보관 30일"]',
         1, 0, 1);
    PRINT 'Basic 요금제가 추가되었습니다.';
END

-- Standard 요금제
IF NOT EXISTS (SELECT * FROM [dbo].[AS_SubscriptionPlans] WHERE [PlanCode] = 'standard')
BEGIN
    INSERT INTO [dbo].[AS_SubscriptionPlans] 
        ([PlanName], [PlanCode], [Description], [Price], [BillingCycle], 
         [MaxUsers], [MaxProducts], [MaxCrawlingJobs], [MaxMarketplaces],
         [Features], [IsActive], [IsFeatured], [SortOrder])
    VALUES 
        (N'Standard', 'standard', N'중소기업을 위한 표준 요금제',
         89000, 'monthly', 5, 500, 50, 5,
         N'["최대 5명 사용자","최대 500개 상품 관리","월 50회 크롤링","5개 마켓플레이스 연동","우선 고객 지원","데이터 보관 90일","자동 가격 최적화","재고 자동 업데이트"]',
         1, 1, 2);
    PRINT 'Standard 요금제가 추가되었습니다.';
END

-- Premium 요금제
IF NOT EXISTS (SELECT * FROM [dbo].[AS_SubscriptionPlans] WHERE [PlanCode] = 'premium')
BEGIN
    INSERT INTO [dbo].[AS_SubscriptionPlans] 
        ([PlanName], [PlanCode], [Description], [Price], [BillingCycle], 
         [MaxUsers], [MaxProducts], [MaxCrawlingJobs], [MaxMarketplaces],
         [Features], [IsActive], [IsFeatured], [SortOrder])
    VALUES 
        (N'Premium', 'premium', N'대규모 비즈니스를 위한 프리미엄 요금제',
         199000, 'monthly', NULL, NULL, NULL, NULL,
         N'["무제한 사용자","무제한 상품 관리","무제한 크롤링","모든 마켓플레이스 연동","전담 고객 지원","데이터 무제한 보관","자동 가격 최적화","재고 자동 업데이트","AI 상품 분석","맞춤형 리포트","API 접근 권한"]',
         1, 0, 3);
    PRINT 'Premium 요금제가 추가되었습니다.';
END

-- Enterprise 요금제
IF NOT EXISTS (SELECT * FROM [dbo].[AS_SubscriptionPlans] WHERE [PlanCode] = 'enterprise')
BEGIN
    INSERT INTO [dbo].[AS_SubscriptionPlans] 
        ([PlanName], [PlanCode], [Description], [Price], [BillingCycle], 
         [MaxUsers], [MaxProducts], [MaxCrawlingJobs], [MaxMarketplaces],
         [Features], [IsActive], [IsFeatured], [SortOrder])
    VALUES 
        (N'Enterprise', 'enterprise', N'대기업을 위한 맞춤형 요금제',
         0, 'custom', NULL, NULL, NULL, NULL,
         N'["모든 Premium 기능 포함","맞춤형 기능 개발","전용 서버","24/7 기술 지원","SLA 보장","온프레미스 배포 가능","전용 계정 관리자"]',
         1, 0, 4);
    PRINT 'Enterprise 요금제가 추가되었습니다.';
END

PRINT 'AS_SubscriptionPlans 및 AS_UserSubscriptions 테이블 생성 스크립트가 완료되었습니다.';

