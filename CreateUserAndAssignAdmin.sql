-- ============================================
-- 사용자 생성 및 ADMIN 역할 할당
-- ============================================
-- 
-- 이 스크립트는 사용자가 존재하지 않을 때 사용자를 생성하고
-- ADMIN 역할을 할당합니다.
--
-- ============================================

-- 사용자 정보 설정
DECLARE @UserEmail NVARCHAR(255) = 'lasidos@naver.com';
DECLARE @UserName NVARCHAR(100) = '유지혁';
DECLARE @PasswordHash NVARCHAR(255) = '$2b$12$c13bXInoGFXVB0q8OZYp2ex9i9amdsLWfIUHpCYS9.S7P6wNdBvem';  -- 기존 비밀번호 해시
DECLARE @UserId INT = NULL;

-- ============================================
-- 1. ADMIN 역할 확인 및 생성
-- ============================================
IF NOT EXISTS (SELECT * FROM [dbo].[AS_Roles] WHERE [RoleCode] = 'ADMIN')
BEGIN
    INSERT INTO [dbo].[AS_Roles] ([RoleCode], [RoleName], [Description], [IsActive], [IsDefaultForAnonymous])
    VALUES ('ADMIN', '관리자', '시스템 관리자 역할', 1, 0);
    PRINT 'ADMIN 역할이 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'ADMIN 역할이 이미 존재합니다.';
END

DECLARE @AdminRoleId INT = (SELECT [Id] FROM [dbo].[AS_Roles] WHERE [RoleCode] = 'ADMIN');

-- ============================================
-- 2. 사용자 확인 및 생성
-- ============================================
-- 기존 사용자 확인
SELECT @UserId = [Id] FROM [dbo].[AS_Users] WHERE [Email] = @UserEmail;

IF @UserId IS NOT NULL
BEGIN
    PRINT '사용자가 이미 존재합니다. (ID: ' + CAST(@UserId AS NVARCHAR(10)) + ')';
END
ELSE
BEGIN
    -- 사용자 그룹 확인 (없으면 기본값 사용)
    DECLARE @DefaultGroupId INT = NULL;
    SELECT TOP 1 @DefaultGroupId = [Id] FROM [dbo].[AS_UserGroups] ORDER BY [Id];
    
    -- 사용자 생성
    INSERT INTO [dbo].[AS_Users] ([Email], [PasswordHash], [Name], [IsActive], [GroupId])
    VALUES (@UserEmail, @PasswordHash, @UserName, 1, @DefaultGroupId);
    
    SET @UserId = SCOPE_IDENTITY();
    PRINT '========================================';
    PRINT '사용자가 생성되었습니다.';
    PRINT '  - ID: ' + CAST(@UserId AS NVARCHAR(10));
    PRINT '  - 이메일: ' + @UserEmail;
    PRINT '  - 이름: ' + @UserName;
    PRINT '========================================';
END

-- ============================================
-- 3. ADMIN 역할 할당
-- ============================================
IF EXISTS (SELECT * FROM [dbo].[AS_UserRoles] WHERE [UserId] = @UserId AND [RoleId] = @AdminRoleId)
BEGIN
    PRINT '사용자에게 이미 ADMIN 역할이 할당되어 있습니다.';
END
ELSE
BEGIN
    INSERT INTO [dbo].[AS_UserRoles] ([UserId], [RoleId])
    VALUES (@UserId, @AdminRoleId);
    PRINT '사용자에게 ADMIN 역할이 할당되었습니다.';
END

-- ============================================
-- 4. ADMIN 역할에 모든 활성 페이지 권한 할당
-- ============================================
DECLARE @PagePermissionId INT;
DECLARE page_cursor CURSOR FOR
    SELECT [Id] FROM [dbo].[AS_PagePermissions] WHERE [IsActive] = 1;

OPEN page_cursor;
FETCH NEXT FROM page_cursor INTO @PagePermissionId;

DECLARE @PermissionCount INT = 0;

WHILE @@FETCH_STATUS = 0
BEGIN
    -- 이미 권한이 할당되어 있는지 확인
    IF NOT EXISTS (
        SELECT * FROM [dbo].[AS_RolePagePermissions] 
        WHERE [RoleId] = @AdminRoleId AND [PagePermissionId] = @PagePermissionId
    )
    BEGIN
        INSERT INTO [dbo].[AS_RolePagePermissions] ([RoleId], [PagePermissionId], [HasAccess])
        VALUES (@AdminRoleId, @PagePermissionId, 1);
        SET @PermissionCount = @PermissionCount + 1;
    END
    
    FETCH NEXT FROM page_cursor INTO @PagePermissionId;
END;

CLOSE page_cursor;
DEALLOCATE page_cursor;

IF @PermissionCount > 0
BEGIN
    PRINT CAST(@PermissionCount AS NVARCHAR(10)) + '개의 페이지 권한이 할당되었습니다.';
END

-- ============================================
-- 5. 결과 확인
-- ============================================
PRINT '';
PRINT '========================================';
PRINT '권한 할당이 완료되었습니다.';
PRINT '========================================';
PRINT '사용자 정보:';
PRINT '  - ID: ' + CAST(@UserId AS NVARCHAR(10));
PRINT '  - 이메일: ' + @UserEmail;
PRINT '  - 이름: ' + @UserName;
PRINT '  - 역할: ADMIN';
PRINT '========================================';

-- 할당 결과 상세 조회
SELECT 
    u.[Id] AS [UserId],
    u.[Email],
    u.[Name],
    r.[RoleCode],
    r.[RoleName],
    COUNT(DISTINCT rpp.[PagePermissionId]) AS [PagePermissionCount]
FROM [dbo].[AS_Users] u
INNER JOIN [dbo].[AS_UserRoles] ur ON u.[Id] = ur.[UserId]
INNER JOIN [dbo].[AS_Roles] r ON ur.[RoleId] = r.[Id]
LEFT JOIN [dbo].[AS_RolePagePermissions] rpp ON r.[Id] = rpp.[RoleId] AND rpp.[HasAccess] = 1
WHERE u.[Id] = @UserId
GROUP BY u.[Id], u.[Email], u.[Name], r.[RoleCode], r.[RoleName];



