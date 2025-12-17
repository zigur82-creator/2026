-- 모든 테이블 DROP 및 CREATE (통합 스크립트)
-- 역할 기반 권한 체크 시스템 적용
-- 
-- 테이블 목록 (역할 기반 권한 체크 시스템):
-- 1. AS_UserGroups (사용자 그룹)
-- 2. AS_Roles (역할)
-- 3. AS_Menus (메뉴)
-- 4. AS_Users (사용자)
-- 5. AS_PagePermissions (페이지 권한)
-- 6. AS_UserRoles (사용자-역할 매핑)
-- 7. AS_RolePagePermissions (역할-페이지 권한 매핑) - 모든 권한 체크는 이 테이블 기반
-- 8. AS_CrawlingSites (크롤링 사이트)
-- 9. AS_CrawlingJobs (크롤링 작업)
-- 10. AS_Schedulers (스케줄러)
-- 11. AS_SystemLogs (시스템 로그)
-- 12. AS_Products (상품)
-- 13. AS_MarketplaceSites (상품등록 대상 마켓플레이스 사이트)
-- 14. AS_UserMarketplaceSettings (사용자별 마켓플레이스 인증 정보 및 설정)
--
-- 주의: 모든 데이터가 삭제됩니다!

-- ================================================================================
-- 모든 테이블 DROP 및 CREATE 시작
-- ================================================================================
-- 1단계: 테이블 삭제 시작 (외래키 의존성 역순)
-- 외래키 제약조건 먼저 삭제
IF EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_AS_Products_AS_CrawlingSites' AND parent_object_id = OBJECT_ID('dbo.AS_Products'))
BEGIN
    ALTER TABLE [dbo].[AS_Products] DROP CONSTRAINT FK_AS_Products_AS_CrawlingSites;
    PRINT 'AS_Products 테이블의 외래키 제약조건이 삭제되었습니다.';
END


-- 외래키 참조하는 테이블부터 삭제
IF EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_Products]') AND type in (N'U'))
BEGIN
    DROP TABLE [dbo].[AS_Products];
    PRINT 'AS_Products 테이블이 삭제되었습니다.';
END


-- AS_RolePagePermissions 테이블의 외래키 제약조건 먼저 삭제
IF EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_AS_RolePagePermissions_PagePermissions' AND parent_object_id = OBJECT_ID('dbo.AS_RolePagePermissions'))
BEGIN
    ALTER TABLE [dbo].[AS_RolePagePermissions] DROP CONSTRAINT FK_AS_RolePagePermissions_PagePermissions;
    PRINT 'AS_RolePagePermissions 테이블의 PagePermissions 외래키 제약조건이 삭제되었습니다.';
END

IF EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_AS_RolePagePermissions_Roles' AND parent_object_id = OBJECT_ID('dbo.AS_RolePagePermissions'))
BEGIN
    ALTER TABLE [dbo].[AS_RolePagePermissions] DROP CONSTRAINT FK_AS_RolePagePermissions_Roles;
    PRINT 'AS_RolePagePermissions 테이블의 Roles 외래키 제약조건이 삭제되었습니다.';
END

IF EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_RolePagePermissions]') AND type in (N'U'))
BEGIN
    DROP TABLE [dbo].[AS_RolePagePermissions];
    PRINT 'AS_RolePagePermissions 테이블이 삭제되었습니다.';
END

IF EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_UserRoles]') AND type in (N'U'))
BEGIN
    DROP TABLE [dbo].[AS_UserRoles];
    PRINT 'AS_UserRoles 테이블이 삭제되었습니다.';
END

-- AS_PagePermissions를 참조하는 모든 외래키 제약조건 삭제
DECLARE @FKName NVARCHAR(200);
DECLARE @TableName NVARCHAR(200);
DECLARE @SQL NVARCHAR(MAX);

DECLARE fk_cursor CURSOR FOR
SELECT 
    fk.name AS FKName,
    OBJECT_NAME(fk.parent_object_id) AS TableName
FROM sys.foreign_keys fk
INNER JOIN sys.foreign_key_columns fkc ON fk.object_id = fkc.constraint_object_id
WHERE OBJECT_NAME(fkc.referenced_object_id) = 'AS_PagePermissions';

OPEN fk_cursor;
FETCH NEXT FROM fk_cursor INTO @FKName, @TableName;

WHILE @@FETCH_STATUS = 0
BEGIN
    SET @SQL = 'ALTER TABLE [dbo].[' + @TableName + '] DROP CONSTRAINT [' + @FKName + ']';
    EXEC sp_executesql @SQL;
    PRINT '외래키 제약조건이 삭제되었습니다: ' + @TableName + '.' + @FKName;
    FETCH NEXT FROM fk_cursor INTO @FKName, @TableName;
END;

CLOSE fk_cursor;
DEALLOCATE fk_cursor;

-- AS_PagePermissions 테이블의 RoleCode 외래키 제약조건 먼저 삭제
IF EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_AS_PagePermissions_Roles' AND parent_object_id = OBJECT_ID('dbo.AS_PagePermissions'))
BEGIN
    ALTER TABLE [dbo].[AS_PagePermissions] DROP CONSTRAINT FK_AS_PagePermissions_Roles;
    PRINT 'AS_PagePermissions 테이블의 RoleCode 외래키 제약조건이 삭제되었습니다.';
END

IF EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_PagePermissions]') AND type in (N'U'))
BEGIN
    DROP TABLE [dbo].[AS_PagePermissions];
    PRINT 'AS_PagePermissions 테이블이 삭제되었습니다.';
END


-- AS_Users를 참조하는 모든 외래키 제약조건 삭제
DECLARE @FKName2 NVARCHAR(200);
DECLARE @TableName2 NVARCHAR(200);
DECLARE @SQL2 NVARCHAR(MAX);

DECLARE fk_cursor2 CURSOR FOR
SELECT 
    fk.name AS FKName,
    OBJECT_NAME(fk.parent_object_id) AS TableName
FROM sys.foreign_keys fk
INNER JOIN sys.foreign_key_columns fkc ON fk.object_id = fkc.constraint_object_id
WHERE OBJECT_NAME(fkc.referenced_object_id) = 'AS_Users';

OPEN fk_cursor2;
FETCH NEXT FROM fk_cursor2 INTO @FKName2, @TableName2;

WHILE @@FETCH_STATUS = 0
BEGIN
    SET @SQL2 = 'ALTER TABLE [dbo].[' + @TableName2 + '] DROP CONSTRAINT [' + @FKName2 + ']';
    EXEC sp_executesql @SQL2;
    PRINT '외래키 제약조건이 삭제되었습니다: ' + @TableName2 + '.' + @FKName2;
    FETCH NEXT FROM fk_cursor2 INTO @FKName2, @TableName2;
END;

CLOSE fk_cursor2;
DEALLOCATE fk_cursor2;

-- AS_Users 테이블의 외래키 제약조건 먼저 삭제
IF EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_AS_Users_UserGroups' AND parent_object_id = OBJECT_ID('dbo.AS_Users'))
BEGIN
    ALTER TABLE [dbo].[AS_Users] DROP CONSTRAINT FK_AS_Users_UserGroups;
    PRINT 'AS_Users 테이블의 외래키 제약조건이 삭제되었습니다.';
END

IF EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_Users]') AND type in (N'U'))
BEGIN
    DROP TABLE [dbo].[AS_Users];
    PRINT 'AS_Users 테이블이 삭제되었습니다.';
END


IF EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_Roles]') AND type in (N'U'))
BEGIN
    DROP TABLE [dbo].[AS_Roles];
    PRINT 'AS_Roles 테이블이 삭제되었습니다.';
END


IF EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_UserGroups]') AND type in (N'U'))
BEGIN
    DROP TABLE [dbo].[AS_UserGroups];
    PRINT 'AS_UserGroups 테이블이 삭제되었습니다.';
END


IF EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_Menus]') AND type in (N'U'))
BEGIN
    DROP TABLE [dbo].[AS_Menus];
    PRINT 'AS_Menus 테이블이 삭제되었습니다.';
END


IF EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_CrawlingSites]') AND type in (N'U'))
BEGIN
    DROP TABLE [dbo].[AS_CrawlingSites];
    PRINT 'AS_CrawlingSites 테이블이 삭제되었습니다.';
END


IF EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_CrawlingJobs]') AND type in (N'U'))
BEGIN
    DROP TABLE [dbo].[AS_CrawlingJobs];
    PRINT 'AS_CrawlingJobs 테이블이 삭제되었습니다.';
END


IF EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_Schedulers]') AND type in (N'U'))
BEGIN
    DROP TABLE [dbo].[AS_Schedulers];
    PRINT 'AS_Schedulers 테이블이 삭제되었습니다.';
END


IF EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_SystemLogs]') AND type in (N'U'))
BEGIN
    DROP TABLE [dbo].[AS_SystemLogs];
    PRINT 'AS_SystemLogs 테이블이 삭제되었습니다.';
END


-- AS_UserMarketplaceSettings 테이블의 외래키 제약조건 먼저 삭제
IF EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_AS_UserMarketplaceSettings_Users' AND parent_object_id = OBJECT_ID('dbo.AS_UserMarketplaceSettings'))
BEGIN
    ALTER TABLE [dbo].[AS_UserMarketplaceSettings] DROP CONSTRAINT FK_AS_UserMarketplaceSettings_Users;
    PRINT 'AS_UserMarketplaceSettings 테이블의 Users 외래키 제약조건이 삭제되었습니다.';
END

IF EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_AS_UserMarketplaceSettings_MarketplaceSites' AND parent_object_id = OBJECT_ID('dbo.AS_UserMarketplaceSettings'))
BEGIN
    ALTER TABLE [dbo].[AS_UserMarketplaceSettings] DROP CONSTRAINT FK_AS_UserMarketplaceSettings_MarketplaceSites;
    PRINT 'AS_UserMarketplaceSettings 테이블의 MarketplaceSites 외래키 제약조건이 삭제되었습니다.';
END

IF EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_UserMarketplaceSettings]') AND type in (N'U'))
BEGIN
    DROP TABLE [dbo].[AS_UserMarketplaceSettings];
    PRINT 'AS_UserMarketplaceSettings 테이블이 삭제되었습니다.';
END


IF EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_MarketplaceSites]') AND type in (N'U'))
BEGIN
    DROP TABLE [dbo].[AS_MarketplaceSites];
    PRINT 'AS_MarketplaceSites 테이블이 삭제되었습니다.';
END


-- === 2단계: 테이블 생성 시작 ===

-- ============================================
-- 1. AS_UserGroups 테이블 생성
-- ============================================
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_UserGroups]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[AS_UserGroups] (
        [Id] INT IDENTITY(1,1) NOT NULL,
        [GroupName] NVARCHAR(200) NOT NULL,
        [Description] NVARCHAR(MAX) NULL,
        [CreatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        [UpdatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT [PK_AS_UserGroups] PRIMARY KEY CLUSTERED ([Id] ASC)
    );
    PRINT 'AS_UserGroups 테이블이 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_UserGroups 테이블이 이미 존재합니다.';
END


IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_UserGroups_GroupName' AND object_id = OBJECT_ID('dbo.AS_UserGroups'))
BEGIN
    CREATE NONCLUSTERED INDEX [IX_AS_UserGroups_GroupName] 
    ON [dbo].[AS_UserGroups] ([GroupName]);
END


-- ============================================
-- 2. AS_Roles 테이블 생성
-- ============================================
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_Roles]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[AS_Roles] (
        [Id] INT IDENTITY(1,1) NOT NULL,
        [RoleCode] NVARCHAR(100) NOT NULL,
        [RoleName] NVARCHAR(200) NOT NULL,
        [Description] NVARCHAR(MAX) NULL,
        [IsActive] BIT NOT NULL DEFAULT 1,
        [IsDefaultForAnonymous] BIT NOT NULL DEFAULT 0,
        [CreatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        [UpdatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT [PK_AS_Roles] PRIMARY KEY CLUSTERED ([Id] ASC)
    );
    PRINT 'AS_Roles 테이블이 생성되었습니다.';
END


IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Roles_RoleCode' AND object_id = OBJECT_ID('dbo.AS_Roles'))
BEGIN
    CREATE UNIQUE NONCLUSTERED INDEX [IX_AS_Roles_RoleCode] 
    ON [dbo].[AS_Roles] ([RoleCode]);
END


IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Roles_IsActive' AND object_id = OBJECT_ID('dbo.AS_Roles'))
BEGIN
    CREATE NONCLUSTERED INDEX [IX_AS_Roles_IsActive] 
    ON [dbo].[AS_Roles] ([IsActive]);
END


-- ============================================
-- 3. AS_Menus 테이블 생성
-- ============================================
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_Menus]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[AS_Menus] (
        [Id] INT IDENTITY(1,1) NOT NULL,
        [MenuKey] NVARCHAR(500) NOT NULL,
        [Label] NVARCHAR(200) NOT NULL,
        [IconPath] NVARCHAR(500) NULL,
        [ParentId] INT NULL,
        [SortOrder] INT NOT NULL DEFAULT 0,
        [IsActive] BIT NOT NULL DEFAULT 1,
        [CreatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        [UpdatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT [PK_AS_Menus] PRIMARY KEY CLUSTERED ([Id] ASC),
        CONSTRAINT [FK_AS_Menus_Parent] FOREIGN KEY ([ParentId]) 
            REFERENCES [dbo].[AS_Menus] ([Id]) ON DELETE NO ACTION
    );
    PRINT 'AS_Menus 테이블이 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_Menus 테이블이 이미 존재합니다.';
END


IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Menus_MenuKey' AND object_id = OBJECT_ID('dbo.AS_Menus'))
BEGIN
    CREATE UNIQUE NONCLUSTERED INDEX [IX_AS_Menus_MenuKey] 
    ON [dbo].[AS_Menus] ([MenuKey]);
END


IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Menus_ParentId' AND object_id = OBJECT_ID('dbo.AS_Menus'))
BEGIN
    CREATE NONCLUSTERED INDEX [IX_AS_Menus_ParentId] 
    ON [dbo].[AS_Menus] ([ParentId]);
END


IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Menus_SortOrder' AND object_id = OBJECT_ID('dbo.AS_Menus'))
BEGIN
    CREATE NONCLUSTERED INDEX [IX_AS_Menus_SortOrder] 
    ON [dbo].[AS_Menus] ([SortOrder]);
END


IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Menus_IsActive' AND object_id = OBJECT_ID('dbo.AS_Menus'))
BEGIN
    CREATE NONCLUSTERED INDEX [IX_AS_Menus_IsActive] 
    ON [dbo].[AS_Menus] ([IsActive]);
END


-- ============================================
-- 4. AS_Users 테이블 생성
-- ============================================
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_Users]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[AS_Users] (
        [Id] INT IDENTITY(1,1) NOT NULL,
        [Email] NVARCHAR(255) NOT NULL,
        [PasswordHash] NVARCHAR(255) NOT NULL,
        [Name] NVARCHAR(100) NOT NULL,
        [IsActive] BIT NOT NULL DEFAULT 1,
        [GroupId] INT NULL,
        [LastLoginAt] DATETIME NULL,
        [CreatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        [UpdatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT [PK_AS_Users] PRIMARY KEY CLUSTERED ([Id] ASC),
        CONSTRAINT [FK_AS_Users_UserGroups] FOREIGN KEY ([GroupId]) 
            REFERENCES [dbo].[AS_UserGroups] ([Id]) ON DELETE SET NULL
    );

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Users_Email' AND object_id = OBJECT_ID('dbo.AS_Users'))
    BEGIN
        CREATE UNIQUE NONCLUSTERED INDEX [IX_AS_Users_Email] 
        ON [dbo].[AS_Users] ([Email]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Users_IsActive' AND object_id = OBJECT_ID('dbo.AS_Users'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_Users_IsActive] 
        ON [dbo].[AS_Users] ([IsActive]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Users_GroupId' AND object_id = OBJECT_ID('dbo.AS_Users'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_Users_GroupId] 
        ON [dbo].[AS_Users] ([GroupId]);
    END

    PRINT 'AS_Users 테이블이 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_Users 테이블이 이미 존재합니다.';
END


-- ============================================
-- 5. AS_PagePermissions 테이블 생성
-- ============================================
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_PagePermissions]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[AS_PagePermissions] (
        [Id] INT IDENTITY(1,1) NOT NULL,
        [PagePath] NVARCHAR(500) NOT NULL,
        [PageName] NVARCHAR(200) NOT NULL,
        [Description] NVARCHAR(MAX) NULL,
        [RoleCode] NVARCHAR(100) NULL,
        [IsActive] BIT NOT NULL DEFAULT 1,
        [CreatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        [UpdatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT [PK_AS_PagePermissions] PRIMARY KEY CLUSTERED ([Id] ASC),
        CONSTRAINT [FK_AS_PagePermissions_Roles] FOREIGN KEY ([RoleCode]) 
            REFERENCES [dbo].[AS_Roles] ([RoleCode]) ON DELETE SET NULL
    );

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_PagePermissions_PagePath' AND object_id = OBJECT_ID('dbo.AS_PagePermissions'))
    BEGIN
        CREATE UNIQUE NONCLUSTERED INDEX [IX_AS_PagePermissions_PagePath] 
        ON [dbo].[AS_PagePermissions] ([PagePath]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_PagePermissions_IsActive' AND object_id = OBJECT_ID('dbo.AS_PagePermissions'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_PagePermissions_IsActive] 
        ON [dbo].[AS_PagePermissions] ([IsActive]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_PagePermissions_RoleCode' AND object_id = OBJECT_ID('dbo.AS_PagePermissions'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_PagePermissions_RoleCode] 
        ON [dbo].[AS_PagePermissions] ([RoleCode]);
    END

    PRINT 'AS_PagePermissions 테이블이 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_PagePermissions 테이블이 이미 존재합니다.';
END


-- ============================================
-- 6. AS_UserRoles 테이블 생성
-- ============================================
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_UserRoles]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[AS_UserRoles] (
        [Id] INT IDENTITY(1,1) NOT NULL,
        [UserId] INT NOT NULL,
        [RoleId] INT NOT NULL,
        [CreatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT [PK_AS_UserRoles] PRIMARY KEY CLUSTERED ([Id] ASC),
        CONSTRAINT [FK_AS_UserRoles_Users] FOREIGN KEY ([UserId]) 
            REFERENCES [dbo].[AS_Users] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_AS_UserRoles_Roles] FOREIGN KEY ([RoleId]) 
            REFERENCES [dbo].[AS_Roles] ([Id]) ON DELETE CASCADE
    );

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_UserRoles_UserId' AND object_id = OBJECT_ID('dbo.AS_UserRoles'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_UserRoles_UserId] 
        ON [dbo].[AS_UserRoles] ([UserId]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_UserRoles_RoleId' AND object_id = OBJECT_ID('dbo.AS_UserRoles'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_UserRoles_RoleId] 
        ON [dbo].[AS_UserRoles] ([RoleId]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_UserRoles_UserId_RoleId' AND object_id = OBJECT_ID('dbo.AS_UserRoles'))
    BEGIN
        CREATE UNIQUE NONCLUSTERED INDEX [IX_AS_UserRoles_UserId_RoleId] 
        ON [dbo].[AS_UserRoles] ([UserId], [RoleId]);
    END

    PRINT 'AS_UserRoles 테이블이 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_UserRoles 테이블이 이미 존재합니다.';
END


-- ============================================
-- 7. AS_RolePagePermissions 테이블 생성
-- ============================================
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_RolePagePermissions]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[AS_RolePagePermissions] (
        [Id] INT IDENTITY(1,1) NOT NULL,
        [RoleId] INT NOT NULL,
        [PagePermissionId] INT NOT NULL,
        [HasAccess] BIT NOT NULL DEFAULT 1,
        [CreatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        [UpdatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT [PK_AS_RolePagePermissions] PRIMARY KEY CLUSTERED ([Id] ASC),
        CONSTRAINT [FK_AS_RolePagePermissions_Roles] FOREIGN KEY ([RoleId]) 
            REFERENCES [dbo].[AS_Roles] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_AS_RolePagePermissions_PagePermissions] FOREIGN KEY ([PagePermissionId]) 
            REFERENCES [dbo].[AS_PagePermissions] ([Id]) ON DELETE CASCADE
    );

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_RolePagePermissions_RoleId' AND object_id = OBJECT_ID('dbo.AS_RolePagePermissions'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_RolePagePermissions_RoleId] 
        ON [dbo].[AS_RolePagePermissions] ([RoleId]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_RolePagePermissions_PagePermissionId' AND object_id = OBJECT_ID('dbo.AS_RolePagePermissions'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_RolePagePermissions_PagePermissionId] 
        ON [dbo].[AS_RolePagePermissions] ([PagePermissionId]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_RolePagePermissions_RoleId_PagePermissionId' AND object_id = OBJECT_ID('dbo.AS_RolePagePermissions'))
    BEGIN
        CREATE UNIQUE NONCLUSTERED INDEX [IX_AS_RolePagePermissions_RoleId_PagePermissionId] 
        ON [dbo].[AS_RolePagePermissions] ([RoleId], [PagePermissionId]);
    END

    PRINT 'AS_RolePagePermissions 테이블이 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_RolePagePermissions 테이블이 이미 존재합니다.';
END


-- ============================================
-- 8. AS_CrawlingSites 테이블 생성
-- ============================================
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_CrawlingSites]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[AS_CrawlingSites] (
        [Id] INT IDENTITY(1,1) NOT NULL,
        [SiteType] NVARCHAR(50) NOT NULL,
        [SiteName] NVARCHAR(100) NOT NULL,
        [BaseUrl] NVARCHAR(500) NOT NULL,
        [IsEnabled] BIT NOT NULL DEFAULT 1,
        [Configuration] NVARCHAR(MAX) NULL,
        [RequestDelayMs] INT NULL DEFAULT 1000,
        [LastCrawledAt] DATETIME NULL,
        [CreatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        [UpdatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT [PK_AS_CrawlingSites] PRIMARY KEY CLUSTERED ([Id] ASC)
    );

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_CrawlingSites_SiteType' AND object_id = OBJECT_ID('dbo.AS_CrawlingSites'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_CrawlingSites_SiteType] 
        ON [dbo].[AS_CrawlingSites] ([SiteType]);
    END

    PRINT 'AS_CrawlingSites 테이블이 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_CrawlingSites 테이블이 이미 존재합니다.';
END


-- ============================================
-- 9. AS_CrawlingJobs 테이블 생성
-- ============================================
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_CrawlingJobs]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[AS_CrawlingJobs] (
        [Id] INT IDENTITY(1,1) NOT NULL,
        [Tasktype] NVARCHAR(50) NULL,
        [SiteType] NVARCHAR(50) NOT NULL,
        [JobType] NVARCHAR(50) NOT NULL,
        [Status] NVARCHAR(50) NOT NULL DEFAULT 'Pending',
        [TotalItems] INT NULL DEFAULT 0,
        [ProcessedItems] INT NULL DEFAULT 0,
        [SuccessCount] INT NULL DEFAULT 0,
        [FailCount] INT NULL DEFAULT 0,
        [Parameters] NVARCHAR(MAX) NULL,
        [ErrorLog] NVARCHAR(MAX) NULL,
        [StartedAt] DATETIME NULL,
        [CompletedAt] DATETIME NULL,
        [CreatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT [PK_AS_CrawlingJobs] PRIMARY KEY CLUSTERED ([Id] ASC)
    );

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_CrawlingJobs_Tasktype' AND object_id = OBJECT_ID('dbo.AS_CrawlingJobs'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_CrawlingJobs_Tasktype] 
        ON [dbo].[AS_CrawlingJobs] ([Tasktype]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_CrawlingJobs_SiteType' AND object_id = OBJECT_ID('dbo.AS_CrawlingJobs'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_CrawlingJobs_SiteType] 
        ON [dbo].[AS_CrawlingJobs] ([SiteType]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_CrawlingJobs_Status' AND object_id = OBJECT_ID('dbo.AS_CrawlingJobs'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_CrawlingJobs_Status] 
        ON [dbo].[AS_CrawlingJobs] ([Status]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_CrawlingJobs_CreatedAt' AND object_id = OBJECT_ID('dbo.AS_CrawlingJobs'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_CrawlingJobs_CreatedAt] 
        ON [dbo].[AS_CrawlingJobs] ([CreatedAt]);
    END

    PRINT 'AS_CrawlingJobs 테이블이 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_CrawlingJobs 테이블이 이미 존재합니다.';
END


-- ============================================
-- 10. AS_Schedulers 테이블 생성
-- ============================================
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_Schedulers]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[AS_Schedulers] (
        [Id] INT IDENTITY(1,1) NOT NULL,
        [Type] NVARCHAR(50) NOT NULL,
        [Site] NVARCHAR(50) NULL,
        [Category] NVARCHAR(100) NULL,
        [JobContent] NVARCHAR(500) NOT NULL,
        [JobQuantity] INT NULL,
        [JobCycle] NVARCHAR(100) NULL,
        [LastExecutedAt] DATETIME NULL,
        [Status] NVARCHAR(50) NULL DEFAULT 'Active',
        [Parameters] NVARCHAR(MAX) NULL,
        [CreatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        [UpdatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT [PK_AS_Schedulers] PRIMARY KEY CLUSTERED ([Id] ASC)
    );

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Schedulers_Type' AND object_id = OBJECT_ID('dbo.AS_Schedulers'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_Schedulers_Type] 
        ON [dbo].[AS_Schedulers] ([Type]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Schedulers_Status' AND object_id = OBJECT_ID('dbo.AS_Schedulers'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_Schedulers_Status] 
        ON [dbo].[AS_Schedulers] ([Status]);
    END

    PRINT 'AS_Schedulers 테이블이 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_Schedulers 테이블이 이미 존재합니다.';
END


-- ============================================
-- 11. AS_SystemLogs 테이블 생성
-- ============================================
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_SystemLogs]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[AS_SystemLogs] (
        [Id] INT IDENTITY(1,1) NOT NULL,
        [LogLevel] NVARCHAR(50) NOT NULL,
        [Source] NVARCHAR(100) NULL,
        [Message] NVARCHAR(MAX) NOT NULL,
        [Exception] NVARCHAR(MAX) NULL,
        [StackTrace] NVARCHAR(MAX) NULL,
        [AdditionalData] NVARCHAR(MAX) NULL,
        [CreatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT [PK_AS_SystemLogs] PRIMARY KEY CLUSTERED ([Id] ASC)
    );

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_SystemLogs_LogLevel' AND object_id = OBJECT_ID('dbo.AS_SystemLogs'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_SystemLogs_LogLevel] 
        ON [dbo].[AS_SystemLogs] ([LogLevel]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_SystemLogs_CreatedAt' AND object_id = OBJECT_ID('dbo.AS_SystemLogs'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_SystemLogs_CreatedAt] 
        ON [dbo].[AS_SystemLogs] ([CreatedAt]);
    END

    PRINT 'AS_SystemLogs 테이블이 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_SystemLogs 테이블이 이미 존재합니다.';
END


-- ============================================
-- 12. AS_Products 테이블 생성
-- ============================================
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_Products]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[AS_Products] (
        [Id] INT IDENTITY(1,1) NOT NULL,
        [SourceSiteId] INT NOT NULL,
        [SourceProductId] NVARCHAR(100) NOT NULL,
        [Category] NVARCHAR(200) NULL,
        [CategoryCode] NVARCHAR(100) NULL,
        [ProductName] NVARCHAR(500) NOT NULL,
        [Keyword] NVARCHAR(MAX) NULL,
        [Price] DECIMAL(18, 2) NOT NULL,
        [ProductUrl] NVARCHAR(1000) NOT NULL,
        [ImageUrls] NVARCHAR(MAX) NULL,
        [RawData] NVARCHAR(MAX) NULL,
        [PurchaseQuantity] INT NULL,
        [DeliveryInfo] NVARCHAR(MAX) NULL,
        [StockQuantity] INT NULL,
        [Origin] NVARCHAR(100) NULL,
        [OptionInfo] NVARCHAR(MAX) NULL,
        [DetailImageUsageAllowed] NVARCHAR(50) NULL,
        [ProductInfo] NVARCHAR(MAX) NULL,
        [ProductImageUrl] NVARCHAR(1000) NULL,
        [ProductNotice] NVARCHAR(MAX) NULL,
        [TradeCondition] NVARCHAR(MAX) NULL,
        [SupplierInfo] NVARCHAR(MAX) NULL,
        [ReturnExchangeInfo] NVARCHAR(MAX) NULL,
        [CrawledAt] DATETIME NULL,
        [CreatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT [PK_AS_Products] PRIMARY KEY CLUSTERED ([Id] ASC),
        CONSTRAINT [FK_AS_Products_AS_CrawlingSites] FOREIGN KEY ([SourceSiteId]) 
            REFERENCES [dbo].[AS_CrawlingSites] ([Id])
    );

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Products_SourceSiteId' AND object_id = OBJECT_ID('dbo.AS_Products'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_Products_SourceSiteId] 
        ON [dbo].[AS_Products] ([SourceSiteId]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Products_SourceProductId' AND object_id = OBJECT_ID('dbo.AS_Products'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_Products_SourceProductId] 
        ON [dbo].[AS_Products] ([SourceSiteId], [SourceProductId]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Products_CategoryCode' AND object_id = OBJECT_ID('dbo.AS_Products'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_Products_CategoryCode] 
        ON [dbo].[AS_Products] ([CategoryCode]);
    END

    PRINT 'AS_Products 테이블이 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_Products 테이블이 이미 존재합니다.';
END


-- ============================================
-- 13. AS_MarketplaceSites 테이블 생성
-- ============================================
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_MarketplaceSites]') AND type in (N'U'))
BEGIN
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
-- 14. AS_UserMarketplaceSettings 테이블 생성
-- ============================================
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_UserMarketplaceSettings]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[AS_UserMarketplaceSettings] (
        [Id] INT IDENTITY(1,1) NOT NULL,
        [UserId] INT NOT NULL,
        [MarketplaceSiteId] INT NOT NULL,
        [IsEnabled] BIT NOT NULL DEFAULT 1,
        [ApiKey] NVARCHAR(500) NULL,
        [ApiSecret] NVARCHAR(500) NULL,
        [AccessToken] NVARCHAR(1000) NULL,
        [RefreshToken] NVARCHAR(1000) NULL,
        [TokenExpiresAt] DATETIME NULL,
        [LastRegisteredAt] DATETIME NULL,
        [UserConfiguration] NVARCHAR(MAX) NULL,
        [CreatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        [UpdatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT [PK_AS_UserMarketplaceSettings] PRIMARY KEY CLUSTERED ([Id] ASC),
        CONSTRAINT [FK_AS_UserMarketplaceSettings_Users] FOREIGN KEY ([UserId]) 
            REFERENCES [dbo].[AS_Users] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_AS_UserMarketplaceSettings_MarketplaceSites] FOREIGN KEY ([MarketplaceSiteId]) 
            REFERENCES [dbo].[AS_MarketplaceSites] ([Id]) ON DELETE CASCADE
    );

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


-- === 3단계: 기본 데이터 삽입 시작 ===

-- 기본 사용자 그룹 데이터 삽입
INSERT INTO [dbo].[AS_UserGroups] ([GroupName], [Description])
VALUES
    ('미지정', '그룹이 할당되지 않은 사용자'),
    ('관리자 그룹', '시스템 관리자 그룹'),
    ('일반 사용자 그룹', '일반 사용자 그룹');


PRINT '기본 사용자 그룹 데이터가 삽입되었습니다.';


-- 기본 역할 데이터 삽입
INSERT INTO [dbo].[AS_Roles] ([RoleCode], [RoleName], [Description], [IsActive], [IsDefaultForAnonymous])
VALUES
    ('ADMIN', '관리자', '시스템 관리자 역할', 1, 0),
    ('USER', '일반 사용자', '일반 사용자 역할', 1, 0);


PRINT '기본 역할 데이터가 삽입되었습니다.';


-- 기본 메뉴 데이터 삽입
INSERT INTO [dbo].[AS_Menus] ([MenuKey], [Label], [IconPath], [ParentId], [SortOrder], [IsActive])
VALUES
    ('/products', '상품 정보', '/icons/ic_sidemenu_product.svg', NULL, 1, 1),
    ('/sellers', '판매자 정보', '/icons/ic_sidemenu_seller.svg', NULL, 2, 1),
    ('/admin', '관리자', '/icons/ic_sidemenu_admin.svg', NULL, 3, 1);


DECLARE @AdminMenuId INT = (SELECT Id FROM [dbo].[AS_Menus] WHERE [MenuKey] = '/admin');

INSERT INTO [dbo].[AS_Menus] ([MenuKey], [Label], [IconPath], [ParentId], [SortOrder], [IsActive])
VALUES
    ('/admin/crawling-scheduler', '스케쥴러 관리', NULL, @AdminMenuId, 1, 1),
    ('/admin/users', '사용자 관리', NULL, @AdminMenuId, 2, 1),
    ('/admin/role', '권한 관리', NULL, @AdminMenuId, 3, 1),
    ('/admin/menu', '메뉴 관리', NULL, @AdminMenuId, 4, 1);


DECLARE @SchedulerMenuId INT = (SELECT Id FROM [dbo].[AS_Menus] WHERE [MenuKey] = '/admin/crawling-scheduler');

INSERT INTO [dbo].[AS_Menus] ([MenuKey], [Label], [IconPath], [ParentId], [SortOrder], [IsActive])
VALUES
    ('/admin/scheduler', '스케쥴러 설정', NULL, @SchedulerMenuId, 1, 1),
    ('/admin/crawling/history', '작업 이력', NULL, @SchedulerMenuId, 2, 1);


PRINT '기본 메뉴 데이터가 삽입되었습니다.';


-- 기본 페이지 권한 데이터 삽입
INSERT INTO [dbo].[AS_PagePermissions] ([PagePath], [PageName], [Description], [RoleCode], [IsActive])
VALUES
    ('/products', '상품 정보', '상품 목록 조회 페이지', NULL, 1),
    ('/sellers', '판매자 정보', '판매자 정보 조회 페이지', NULL, 1),
    ('/admin/users', '사용자 관리', '사용자 관리 페이지 (관리자 전용)', 'ADMIN', 1),
    ('/admin/role', '역할 관리', '역할 관리 페이지 (관리자 전용)', 'ADMIN', 1),
    ('/admin/menu', '메뉴 관리', '메뉴 관리 페이지 (관리자 전용)', 'ADMIN', 1),
    ('/admin/scheduler', '스케줄러 설정', '스케줄러 관리 페이지 (관리자 전용)', 'ADMIN', 1),
    ('/admin/crawling/history', '작업 이력', '크롤링 작업 이력 조회 페이지 (관리자 전용)', 'ADMIN', 1);


PRINT '기본 페이지 권한 데이터가 삽입되었습니다.';


-- ================================================================================
-- 모든 테이블 생성 완료
-- ================================================================================
