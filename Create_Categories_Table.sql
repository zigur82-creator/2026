-- ============================================
-- AS_Categories 테이블 생성
-- 쿠팡 카테고리 목록 저장용 테이블
-- ============================================
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_Categories]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[AS_Categories] (
        [Id] INT IDENTITY(1,1) NOT NULL,
        [DisplayCategoryCode] BIGINT NOT NULL,
        [Name] NVARCHAR(500) NOT NULL,
        [Status] NVARCHAR(50) NOT NULL,
        [ParentCategoryCode] BIGINT NULL,
        [MarketplaceType] NVARCHAR(50) NOT NULL DEFAULT 'Coupang',
        [CategoryPath] NVARCHAR(2000) NULL, -- 전체 경로 (예: 패션의류잡화 > 여성패션 > 여성의류)
        [Level] INT NOT NULL DEFAULT 0, -- 트리 레벨 (0부터 시작)
        [CreatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        [UpdatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT [PK_AS_Categories] PRIMARY KEY CLUSTERED ([Id] ASC)
    );

    -- 인덱스 생성
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Categories_DisplayCategoryCode' AND object_id = OBJECT_ID('dbo.AS_Categories'))
    BEGIN
        CREATE UNIQUE NONCLUSTERED INDEX [IX_AS_Categories_DisplayCategoryCode] 
        ON [dbo].[AS_Categories] ([DisplayCategoryCode], [MarketplaceType]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Categories_ParentCategoryCode' AND object_id = OBJECT_ID('dbo.AS_Categories'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_Categories_ParentCategoryCode] 
        ON [dbo].[AS_Categories] ([ParentCategoryCode], [MarketplaceType]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Categories_MarketplaceType' AND object_id = OBJECT_ID('dbo.AS_Categories'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_Categories_MarketplaceType] 
        ON [dbo].[AS_Categories] ([MarketplaceType]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Categories_Name' AND object_id = OBJECT_ID('dbo.AS_Categories'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_Categories_Name] 
        ON [dbo].[AS_Categories] ([Name]);
    END

    -- 외래키 제약조건 (자기 자신 참조)
    IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_AS_Categories_Parent' AND parent_object_id = OBJECT_ID('dbo.AS_Categories'))
    BEGIN
        ALTER TABLE [dbo].[AS_Categories]
        ADD CONSTRAINT [FK_AS_Categories_Parent] 
        FOREIGN KEY ([ParentCategoryCode], [MarketplaceType]) 
        REFERENCES [dbo].[AS_Categories] ([DisplayCategoryCode], [MarketplaceType])
        ON DELETE NO ACTION;
    END

    PRINT 'AS_Categories 테이블이 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_Categories 테이블이 이미 존재합니다.';
END







