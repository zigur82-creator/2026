-- ============================================
-- AS_MarketplaceSites 테이블 임시 데이터 생성
-- ============================================

PRINT '=== AS_MarketplaceSites 테이블 임시 데이터 삽입 시작 ===';

-- ============================================
-- 테이블 존재 여부 확인 및 생성
-- ============================================
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_MarketplaceSites]') AND type in (N'U'))
BEGIN
    PRINT 'AS_MarketplaceSites 테이블이 존재하지 않습니다. 테이블을 생성합니다.';
    
    CREATE TABLE [dbo].[AS_MarketplaceSites] (
        [Id] INT IDENTITY(1,1) NOT NULL,
        [MarketplaceType] NVARCHAR(50) NOT NULL,
        [MarketplaceName] NVARCHAR(100) NOT NULL,
        [BaseUrl] NVARCHAR(500) NOT NULL,
        [IsEnabled] BIT NOT NULL DEFAULT 1,
        [Configuration] NVARCHAR(MAX) NULL,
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

PRINT '';

-- ============================================
-- 쿠팡 마켓플레이스 데이터
-- ============================================
IF NOT EXISTS (SELECT * FROM [dbo].[AS_MarketplaceSites] WHERE [MarketplaceType] = 'Coupang')
BEGIN
    INSERT INTO [dbo].[AS_MarketplaceSites] 
        ([MarketplaceType], [MarketplaceName], [BaseUrl], [IsEnabled], [Configuration])
    VALUES
        ('Coupang', '쿠팡', 'https://api-gateway.coupang.com', 1, 
         '{"apiVersion": "v2", "endpoints": {"product": "/v2/providers/affiliate_open_api/apis/openapi/products/search", "register": "/v2/providers/affiliate_open_api/apis/openapi/products/register"}, "authType": "API_KEY"}');
    PRINT '쿠팡 마켓플레이스 데이터가 삽입되었습니다.';
END
ELSE
BEGIN
    PRINT '쿠팡 마켓플레이스 데이터가 이미 존재합니다.';
END

-- ============================================
-- 네이버 스마트스토어 데이터
-- ============================================
IF NOT EXISTS (SELECT * FROM [dbo].[AS_MarketplaceSites] WHERE [MarketplaceType] = 'Naver')
BEGIN
    INSERT INTO [dbo].[AS_MarketplaceSites] 
        ([MarketplaceType], [MarketplaceName], [BaseUrl], [IsEnabled], [Configuration])
    VALUES
        ('Naver', '네이버 스마트스토어', 'https://api.commerce.naver.com', 1, 
         '{"apiVersion": "v1", "endpoints": {"product": "/products", "register": "/products"}, "authType": "OAUTH2"}');
    PRINT '네이버 스마트스토어 데이터가 삽입되었습니다.';
END
ELSE
BEGIN
    PRINT '네이버 스마트스토어 데이터가 이미 존재합니다.';
END

-- ============================================
-- 지마켓 데이터
-- ============================================
IF NOT EXISTS (SELECT * FROM [dbo].[AS_MarketplaceSites] WHERE [MarketplaceType] = 'Gmarket')
BEGIN
    INSERT INTO [dbo].[AS_MarketplaceSites] 
        ([MarketplaceType], [MarketplaceName], [BaseUrl], [IsEnabled], [Configuration])
    VALUES
        ('Gmarket', '지마켓', 'https://api.gmarket.co.kr', 1, 
         '{"apiVersion": "v1", "endpoints": {"product": "/products", "register": "/products"}, "authType": "API_KEY"}');
    PRINT '지마켓 데이터가 삽입되었습니다.';
END
ELSE
BEGIN
    PRINT '지마켓 데이터가 이미 존재합니다.';
END

-- ============================================
-- 11번가 데이터
-- ============================================
IF NOT EXISTS (SELECT * FROM [dbo].[AS_MarketplaceSites] WHERE [MarketplaceType] = '11st')
BEGIN
    INSERT INTO [dbo].[AS_MarketplaceSites] 
        ([MarketplaceType], [MarketplaceName], [BaseUrl], [IsEnabled], [Configuration])
    VALUES
        ('11st', '11번가', 'https://api.11st.co.kr', 1, 
         '{"apiVersion": "v1", "endpoints": {"product": "/products", "register": "/products"}, "authType": "API_KEY"}');
    PRINT '11번가 데이터가 삽입되었습니다.';
END
ELSE
BEGIN
    PRINT '11번가 데이터가 이미 존재합니다.';
END

-- ============================================
-- 옥션 데이터
-- ============================================
IF NOT EXISTS (SELECT * FROM [dbo].[AS_MarketplaceSites] WHERE [MarketplaceType] = 'Auction')
BEGIN
    INSERT INTO [dbo].[AS_MarketplaceSites] 
        ([MarketplaceType], [MarketplaceName], [BaseUrl], [IsEnabled], [Configuration])
    VALUES
        ('Auction', '옥션', 'https://api.auction.co.kr', 1, 
         '{"apiVersion": "v1", "endpoints": {"product": "/products", "register": "/products"}, "authType": "API_KEY"}');
    PRINT '옥션 데이터가 삽입되었습니다.';
END
ELSE
BEGIN
    PRINT '옥션 데이터가 이미 존재합니다.';
END

-- ============================================
-- 쿠팡이츠 데이터
-- ============================================
IF NOT EXISTS (SELECT * FROM [dbo].[AS_MarketplaceSites] WHERE [MarketplaceType] = 'CoupangEats')
BEGIN
    INSERT INTO [dbo].[AS_MarketplaceSites] 
        ([MarketplaceType], [MarketplaceName], [BaseUrl], [IsEnabled], [Configuration])
    VALUES
        ('CoupangEats', '쿠팡이츠', 'https://api.coupangeats.com', 1, 
         '{"apiVersion": "v1", "endpoints": {"product": "/products", "register": "/products"}, "authType": "OAUTH2"}');
    PRINT '쿠팡이츠 데이터가 삽입되었습니다.';
END
ELSE
BEGIN
    PRINT '쿠팡이츠 데이터가 이미 존재합니다.';
END

-- ============================================
-- 삽입된 데이터 확인
-- ============================================
PRINT '';
PRINT '=== 삽입된 마켓플레이스 목록 ===';

-- 삽입된 데이터 조회
SELECT 
    [Id],
    [MarketplaceType],
    [MarketplaceName],
    [BaseUrl],
    [IsEnabled],
    [CreatedAt]
FROM [dbo].[AS_MarketplaceSites]
ORDER BY [Id];

-- 총 개수 변수에 저장
DECLARE @TotalCount INT;
SELECT @TotalCount = COUNT(*) FROM [dbo].[AS_MarketplaceSites];

PRINT '';
PRINT '=== AS_MarketplaceSites 테이블 임시 데이터 삽입 완료 ===';
PRINT '총 ' + CAST(@TotalCount AS NVARCHAR(10)) + '개의 마켓플레이스가 등록되었습니다.';

