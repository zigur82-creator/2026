-- ============================================
-- AS_MarketplaceSites 테이블 생성
-- 상품등록 대상 마켓플레이스 사이트 관리 (공통 정보)
-- ============================================

-- 테이블이 이미 존재하는지 확인하고 삭제 (필요시)
-- IF EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_MarketplaceSites]') AND type in (N'U'))
-- BEGIN
--     DROP TABLE [dbo].[AS_MarketplaceSites];
--     PRINT 'AS_MarketplaceSites 테이블이 삭제되었습니다.';
-- END

-- ============================================
-- AS_MarketplaceSites 테이블 생성
-- ============================================
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_MarketplaceSites]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[AS_MarketplaceSites] (
        [Id] INT IDENTITY(1,1) NOT NULL,
        [MarketplaceType] NVARCHAR(50) NOT NULL,  -- 쿠팡, 네이버, 지마켓 등
        [MarketplaceName] NVARCHAR(100) NOT NULL,  -- 마켓플레이스 표시명
        [BaseUrl] NVARCHAR(500) NOT NULL,  -- API 기본 URL
        [IsEnabled] BIT NOT NULL DEFAULT 1,  -- 활성화 여부 (전역 설정)
        [Configuration] NVARCHAR(MAX) NULL,  -- API 설정 정보 (JSON 형식: 엔드포인트, API 버전 등 공통 설정)
        [CreatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        [UpdatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT [PK_AS_MarketplaceSites] PRIMARY KEY CLUSTERED ([Id] ASC)
    );

    -- 인덱스 생성
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_MarketplaceSites_MarketplaceType' AND object_id = OBJECT_ID('dbo.AS_MarketplaceSites'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_MarketplaceSites_MarketplaceType] 
        ON [dbo].[AS_MarketplaceSites] ([MarketplaceType]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_MarketplaceSites_IsEnabled' AND object_id = OBJECT_ID('dbo.AS_MarketplaceSites'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_MarketplaceSites_IsEnabled] 
        ON [dbo].[AS_MarketplaceSites] ([IsEnabled]);
    END

    PRINT 'AS_MarketplaceSites 테이블이 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_MarketplaceSites 테이블이 이미 존재합니다.';
END

-- ============================================
-- AS_UserMarketplaceSettings 테이블 생성
-- 사용자별 마켓플레이스 인증 정보 및 설정
-- ============================================
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_UserMarketplaceSettings]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[AS_UserMarketplaceSettings] (
        [Id] INT IDENTITY(1,1) NOT NULL,
        [UserId] INT NOT NULL,  -- 사용자 ID
        [MarketplaceSiteId] INT NOT NULL,  -- 마켓플레이스 사이트 ID
        [IsEnabled] BIT NOT NULL DEFAULT 1,  -- 사용자가 해당 마켓플레이스를 활성화했는지
        [ApiKey] NVARCHAR(500) NULL,  -- API 키
        [ApiSecret] NVARCHAR(500) NULL,  -- API 시크릿
        [AccessToken] NVARCHAR(1000) NULL,  -- 액세스 토큰 (OAuth 등)
        [RefreshToken] NVARCHAR(1000) NULL,  -- 리프레시 토큰 (OAuth 등)
        [TokenExpiresAt] DATETIME NULL,  -- 토큰 만료 시간
        [LastRegisteredAt] DATETIME NULL,  -- 마지막 상품등록 시간
        [UserConfiguration] NVARCHAR(MAX) NULL,  -- 사용자별 추가 설정 (JSON 형식)
        [CreatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        [UpdatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT [PK_AS_UserMarketplaceSettings] PRIMARY KEY CLUSTERED ([Id] ASC),
        CONSTRAINT [FK_AS_UserMarketplaceSettings_Users] FOREIGN KEY ([UserId]) 
            REFERENCES [dbo].[AS_Users] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_AS_UserMarketplaceSettings_MarketplaceSites] FOREIGN KEY ([MarketplaceSiteId]) 
            REFERENCES [dbo].[AS_MarketplaceSites] ([Id]) ON DELETE CASCADE
    );

    -- 인덱스 생성
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_UserMarketplaceSettings_UserId' AND object_id = OBJECT_ID('dbo.AS_UserMarketplaceSettings'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_UserMarketplaceSettings_UserId] 
        ON [dbo].[AS_UserMarketplaceSettings] ([UserId]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_UserMarketplaceSettings_MarketplaceSiteId' AND object_id = OBJECT_ID('dbo.AS_UserMarketplaceSettings'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_UserMarketplaceSettings_MarketplaceSiteId] 
        ON [dbo].[AS_UserMarketplaceSettings] ([MarketplaceSiteId]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_UserMarketplaceSettings_UserId_MarketplaceSiteId' AND object_id = OBJECT_ID('dbo.AS_UserMarketplaceSettings'))
    BEGIN
        CREATE UNIQUE NONCLUSTERED INDEX [IX_AS_UserMarketplaceSettings_UserId_MarketplaceSiteId] 
        ON [dbo].[AS_UserMarketplaceSettings] ([UserId], [MarketplaceSiteId]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_UserMarketplaceSettings_IsEnabled' AND object_id = OBJECT_ID('dbo.AS_UserMarketplaceSettings'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_UserMarketplaceSettings_IsEnabled] 
        ON [dbo].[AS_UserMarketplaceSettings] ([IsEnabled]);
    END

    PRINT 'AS_UserMarketplaceSettings 테이블이 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_UserMarketplaceSettings 테이블이 이미 존재합니다.';
END

-- ============================================
-- 기본 데이터 삽입 (선택적)
-- ============================================
-- ============================================
-- 기본 데이터 삽입 (선택적)
-- ============================================
-- IF NOT EXISTS (SELECT * FROM [dbo].[AS_MarketplaceSites] WHERE [MarketplaceType] = 'Coupang')
-- BEGIN
--     INSERT INTO [dbo].[AS_MarketplaceSites] 
--         ([MarketplaceType], [MarketplaceName], [BaseUrl], [IsEnabled], [Configuration])
--     VALUES
--         ('Coupang', '쿠팡', 'https://api-gateway.coupang.com', 1, 
--          '{"apiVersion": "v2", "endpoints": {"product": "/v2/providers/affiliate_open_api/apis/openapi/products/search"}}');
--     PRINT '쿠팡 마켓플레이스 데이터가 삽입되었습니다.';
-- END

-- IF NOT EXISTS (SELECT * FROM [dbo].[AS_MarketplaceSites] WHERE [MarketplaceType] = 'Naver')
-- BEGIN
--     INSERT INTO [dbo].[AS_MarketplaceSites] 
--         ([MarketplaceType], [MarketplaceName], [BaseUrl], [IsEnabled], [Configuration])
--     VALUES
--         ('Naver', '네이버 스마트스토어', 'https://api.commerce.naver.com', 1, 
--          '{"apiVersion": "v1", "endpoints": {"product": "/products"}}');
--     PRINT '네이버 스마트스토어 데이터가 삽입되었습니다.';
-- END

-- IF NOT EXISTS (SELECT * FROM [dbo].[AS_MarketplaceSites] WHERE [MarketplaceType] = 'Gmarket')
-- BEGIN
--     INSERT INTO [dbo].[AS_MarketplaceSites] 
--         ([MarketplaceType], [MarketplaceName], [BaseUrl], [IsEnabled], [Configuration])
--     VALUES
--         ('Gmarket', '지마켓', 'https://api.gmarket.co.kr', 1, 
--          '{"apiVersion": "v1", "endpoints": {"product": "/products"}}');
--     PRINT '지마켓 데이터가 삽입되었습니다.';
-- END

PRINT 'AS_MarketplaceSites 및 AS_UserMarketplaceSettings 테이블 생성 스크립트가 완료되었습니다.';

