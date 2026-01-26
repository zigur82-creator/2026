-- ============================================
-- AS_MetaSearchHistory 테이블 생성
-- 메타정보 검색 히스토리 저장용 테이블
-- ============================================
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_MetaSearchHistory]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[AS_MetaSearchHistory] (
        [Id] INT IDENTITY(1,1) NOT NULL,
        [CategoryId] NVARCHAR(100) NOT NULL,
        [CategoryName] NVARCHAR(500) NULL,
        [SearchedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        [CreatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT [PK_AS_MetaSearchHistory] PRIMARY KEY CLUSTERED ([Id] ASC)
    );

    -- 인덱스 생성
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_MetaSearchHistory_CategoryId' AND object_id = OBJECT_ID('dbo.AS_MetaSearchHistory'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_MetaSearchHistory_CategoryId] 
        ON [dbo].[AS_MetaSearchHistory] ([CategoryId]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_MetaSearchHistory_SearchedAt' AND object_id = OBJECT_ID('dbo.AS_MetaSearchHistory'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_MetaSearchHistory_SearchedAt] 
        ON [dbo].[AS_MetaSearchHistory] ([SearchedAt] DESC);
    END

    PRINT 'AS_MetaSearchHistory 테이블이 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_MetaSearchHistory 테이블이 이미 존재합니다.';
END







