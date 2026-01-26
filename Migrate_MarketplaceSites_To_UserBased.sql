-- ============================================
-- AS_MarketplaceSites 테이블 마이그레이션 스크립트
-- 사용자별 인증 정보 컬럼 제거 및 AS_UserMarketplaceSettings로 분리
-- ============================================

-- 주의: 이 스크립트는 기존 AS_MarketplaceSites 테이블의 사용자별 인증 정보 컬럼을 제거합니다.
-- 기존 데이터가 있다면 백업 후 실행하세요.

PRINT '=== AS_MarketplaceSites 테이블 마이그레이션 시작 ===';

-- ============================================
-- 1단계: AS_UserMarketplaceSettings 테이블의 외래키 제약조건 삭제
-- ============================================
IF EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_AS_UserMarketplaceSettings_MarketplaceSites' AND parent_object_id = OBJECT_ID('dbo.AS_UserMarketplaceSettings'))
BEGIN
    ALTER TABLE [dbo].[AS_UserMarketplaceSettings] DROP CONSTRAINT FK_AS_UserMarketplaceSettings_MarketplaceSites;
    PRINT 'AS_UserMarketplaceSettings 테이블의 MarketplaceSites 외래키 제약조건이 삭제되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_UserMarketplaceSettings 테이블의 MarketplaceSites 외래키 제약조건이 존재하지 않습니다.';
END

IF EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_AS_UserMarketplaceSettings_Users' AND parent_object_id = OBJECT_ID('dbo.AS_UserMarketplaceSettings'))
BEGIN
    ALTER TABLE [dbo].[AS_UserMarketplaceSettings] DROP CONSTRAINT FK_AS_UserMarketplaceSettings_Users;
    PRINT 'AS_UserMarketplaceSettings 테이블의 Users 외래키 제약조건이 삭제되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_UserMarketplaceSettings 테이블의 Users 외래키 제약조건이 존재하지 않습니다.';
END

-- ============================================
-- 2단계: AS_UserMarketplaceSettings 테이블 임시 백업 (선택적)
-- ============================================
-- 기존 데이터가 있다면 백업 테이블 생성
IF EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_UserMarketplaceSettings]') AND type in (N'U'))
BEGIN
    IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_UserMarketplaceSettings_Backup]') AND type in (N'U'))
    BEGIN
        SELECT * INTO [dbo].[AS_UserMarketplaceSettings_Backup] FROM [dbo].[AS_UserMarketplaceSettings];
        PRINT 'AS_UserMarketplaceSettings 테이블이 백업되었습니다. (AS_UserMarketplaceSettings_Backup)';
    END
END

-- ============================================
-- 3단계: AS_UserMarketplaceSettings 테이블 삭제
-- ============================================
IF EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_UserMarketplaceSettings]') AND type in (N'U'))
BEGIN
    DROP TABLE [dbo].[AS_UserMarketplaceSettings];
    PRINT 'AS_UserMarketplaceSettings 테이블이 삭제되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_UserMarketplaceSettings 테이블이 존재하지 않습니다.';
END

-- ============================================
-- 4단계: AS_MarketplaceSites 테이블의 사용자별 컬럼 제거
-- ============================================
IF EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_MarketplaceSites]') AND type in (N'U'))
BEGIN
    -- ApiKey 컬럼 제거
    IF EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.AS_MarketplaceSites') AND name = 'ApiKey')
    BEGIN
        ALTER TABLE [dbo].[AS_MarketplaceSites] DROP COLUMN [ApiKey];
        PRINT 'AS_MarketplaceSites 테이블에서 ApiKey 컬럼이 제거되었습니다.';
    END

    -- ApiSecret 컬럼 제거
    IF EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.AS_MarketplaceSites') AND name = 'ApiSecret')
    BEGIN
        ALTER TABLE [dbo].[AS_MarketplaceSites] DROP COLUMN [ApiSecret];
        PRINT 'AS_MarketplaceSites 테이블에서 ApiSecret 컬럼이 제거되었습니다.';
    END

    -- AccessToken 컬럼 제거
    IF EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.AS_MarketplaceSites') AND name = 'AccessToken')
    BEGIN
        ALTER TABLE [dbo].[AS_MarketplaceSites] DROP COLUMN [AccessToken];
        PRINT 'AS_MarketplaceSites 테이블에서 AccessToken 컬럼이 제거되었습니다.';
    END

    -- RefreshToken 컬럼 제거
    IF EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.AS_MarketplaceSites') AND name = 'RefreshToken')
    BEGIN
        ALTER TABLE [dbo].[AS_MarketplaceSites] DROP COLUMN [RefreshToken];
        PRINT 'AS_MarketplaceSites 테이블에서 RefreshToken 컬럼이 제거되었습니다.';
    END

    -- TokenExpiresAt 컬럼 제거
    IF EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.AS_MarketplaceSites') AND name = 'TokenExpiresAt')
    BEGIN
        ALTER TABLE [dbo].[AS_MarketplaceSites] DROP COLUMN [TokenExpiresAt];
        PRINT 'AS_MarketplaceSites 테이블에서 TokenExpiresAt 컬럼이 제거되었습니다.';
    END

    -- LastRegisteredAt 컬럼 제거
    IF EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.AS_MarketplaceSites') AND name = 'LastRegisteredAt')
    BEGIN
        ALTER TABLE [dbo].[AS_MarketplaceSites] DROP COLUMN [LastRegisteredAt];
        PRINT 'AS_MarketplaceSites 테이블에서 LastRegisteredAt 컬럼이 제거되었습니다.';
    END

    PRINT 'AS_MarketplaceSites 테이블의 사용자별 컬럼 제거가 완료되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_MarketplaceSites 테이블이 존재하지 않습니다.';
END

-- ============================================
-- 5단계: AS_UserMarketplaceSettings 테이블 재생성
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

    PRINT 'AS_UserMarketplaceSettings 테이블이 재생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_UserMarketplaceSettings 테이블이 이미 존재합니다.';
END

-- ============================================
-- 6단계: 백업 데이터 복원 (선택적)
-- ============================================
-- 백업 테이블이 있고 데이터를 복원하려면 아래 주석을 해제하세요.
-- IF EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_UserMarketplaceSettings_Backup]') AND type in (N'U'))
-- BEGIN
--     -- 백업 데이터에서 필요한 정보를 추출하여 AS_UserMarketplaceSettings에 삽입
--     -- 주의: 이 부분은 실제 데이터 구조에 맞게 수정이 필요합니다.
--     -- INSERT INTO [dbo].[AS_UserMarketplaceSettings] ([UserId], [MarketplaceSiteId], [IsEnabled], [ApiKey], [ApiSecret], ...)
--     -- SELECT [UserId], [MarketplaceSiteId], [IsEnabled], [ApiKey], [ApiSecret], ... FROM [dbo].[AS_UserMarketplaceSettings_Backup];
--     PRINT '백업 데이터 복원을 수행하세요. (수동 작업 필요)';
-- END

PRINT '=== AS_MarketplaceSites 테이블 마이그레이션 완료 ===';


















