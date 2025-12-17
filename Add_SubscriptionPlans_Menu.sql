-- ============================================
-- 요금제 관리 메뉴 추가 (SQL Server)
-- 작성일: 2025-12-15
-- ============================================

-- 1. 관리자 메뉴에 요금제 관리 추가
IF NOT EXISTS (SELECT 1 FROM [dbo].[AS_Menus] WHERE [MenuKey] = '/admin/subscription-plans')
BEGIN
    INSERT INTO [dbo].[AS_Menus] ([MenuKey], [Label], [IconPath], [ParentId], [SortOrder], [IsActive], [CreatedAt], [UpdatedAt])
    VALUES (
        '/admin/subscription-plans',
        N'요금제 관리',
        NULL,
        (SELECT TOP 1 [Id] FROM [dbo].[AS_Menus] WHERE [MenuKey] = '/admin'),
        90,
        1,
        GETDATE(),
        GETDATE()
    );
    PRINT '요금제 관리 메뉴가 추가되었습니다.';
END
ELSE
BEGIN
    PRINT '요금제 관리 메뉴가 이미 존재합니다.';
END;

-- 2. 요금제 관리 페이지 권한 추가
IF NOT EXISTS (SELECT 1 FROM [dbo].[AS_PagePermissions] WHERE [PagePath] = '/admin/subscription-plans')
BEGIN
    INSERT INTO [dbo].[AS_PagePermissions] ([PagePath], [PageName], [Description], [RoleCode], [IsActive], [CreatedAt], [UpdatedAt])
    VALUES (
        '/admin/subscription-plans',
        N'요금제 관리',
        N'시스템 요금제 조회 및 관리',
        'ADMIN',
        1,
        GETDATE(),
        GETDATE()
    );
    PRINT '요금제 관리 페이지 권한이 추가되었습니다.';
END
ELSE
BEGIN
    PRINT '요금제 관리 페이지 권한이 이미 존재합니다.';
END;

-- 3. ADMIN 역할에 요금제 관리 페이지 권한 부여
IF NOT EXISTS (
    SELECT 1 FROM [dbo].[AS_RolePagePermissions] 
    WHERE [RoleId] = (SELECT TOP 1 [Id] FROM [dbo].[AS_Roles] WHERE [RoleCode] = 'ADMIN')
    AND [PagePermissionId] = (SELECT TOP 1 [Id] FROM [dbo].[AS_PagePermissions] WHERE [PagePath] = '/admin/subscription-plans')
)
BEGIN
    INSERT INTO [dbo].[AS_RolePagePermissions] 
        ([RoleId], [PagePermissionId], [HasAccess], [CanRead], [CanWrite], [CanDelete], [CreatedAt], [UpdatedAt])
    VALUES (
        (SELECT TOP 1 [Id] FROM [dbo].[AS_Roles] WHERE [RoleCode] = 'ADMIN'),
        (SELECT TOP 1 [Id] FROM [dbo].[AS_PagePermissions] WHERE [PagePath] = '/admin/subscription-plans'),
        1, 1, 1, 1,
        GETDATE(),
        GETDATE()
    );
    PRINT 'ADMIN 역할에 요금제 관리 페이지 권한이 부여되었습니다.';
END
ELSE
BEGIN
    PRINT 'ADMIN 역할에 요금제 관리 페이지 권한이 이미 존재합니다.';
END;

-- 4. 확인 쿼리
SELECT 
    m.[Id],
    m.[MenuKey],
    m.[Label],
    m.[SortOrder],
    m.[IsActive],
    p.[Id] as ParentId,
    p.[Label] as ParentLabel
FROM [dbo].[AS_Menus] m
LEFT JOIN [dbo].[AS_Menus] p ON m.[ParentId] = p.[Id]
WHERE m.[MenuKey] = '/admin/subscription-plans';

SELECT 
    pp.[Id],
    pp.[PagePath],
    pp.[PageName],
    pp.[IsActive],
    r.[RoleCode],
    r.[RoleName]
FROM [dbo].[AS_PagePermissions] pp
LEFT JOIN [dbo].[AS_Roles] r ON pp.[RoleCode] = r.[RoleCode]
WHERE pp.[PagePath] = '/admin/subscription-plans';

