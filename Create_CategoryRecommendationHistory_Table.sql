-- ============================================
-- AS_CategoryRecommendationHistory 테이블 생성
-- 카테고리 추천 검색 히스토리 저장용 테이블
-- ============================================
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_CategoryRecommendationHistory]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[AS_CategoryRecommendationHistory] (
        [Id] INT IDENTITY(1,1) NOT NULL,
        [ProductName] NVARCHAR(500) NOT NULL,
        [ProductDescription] NVARCHAR(MAX) NULL,
        [Brand] NVARCHAR(200) NULL,
        [SellerSkuCode] NVARCHAR(200) NULL,
        [Attributes] NVARCHAR(MAX) NULL, -- JSON 형식으로 저장
        [PredictedCategoryId] NVARCHAR(100) NULL,
        [PredictedCategoryName] NVARCHAR(500) NULL,
        [ResultType] NVARCHAR(50) NULL, -- SUCCESS, FAILURE, INSUFFICIENT_INFORMATION
        [Comment] NVARCHAR(MAX) NULL,
        [SearchedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        [CreatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT [PK_AS_CategoryRecommendationHistory] PRIMARY KEY CLUSTERED ([Id] ASC)
    );

    -- 인덱스 생성
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_CategoryRecommendationHistory_ProductName' AND object_id = OBJECT_ID('dbo.AS_CategoryRecommendationHistory'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_CategoryRecommendationHistory_ProductName] 
        ON [dbo].[AS_CategoryRecommendationHistory] ([ProductName]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_CategoryRecommendationHistory_PredictedCategoryId' AND object_id = OBJECT_ID('dbo.AS_CategoryRecommendationHistory'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_CategoryRecommendationHistory_PredictedCategoryId] 
        ON [dbo].[AS_CategoryRecommendationHistory] ([PredictedCategoryId]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_CategoryRecommendationHistory_SearchedAt' AND object_id = OBJECT_ID('dbo.AS_CategoryRecommendationHistory'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_CategoryRecommendationHistory_SearchedAt] 
        ON [dbo].[AS_CategoryRecommendationHistory] ([SearchedAt] DESC);
    END

    PRINT 'AS_CategoryRecommendationHistory 테이블이 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_CategoryRecommendationHistory 테이블이 이미 존재합니다.';
END


