-- ============================================
-- 사용자에게 ADMIN 역할 할당 및 권한 설정
-- ============================================
-- 
-- 사용 방법:
-- 1. 아래 @UserEmail 변수에 이메일 주소를 입력하거나
-- 2. @UserId 변수에 사용자 ID를 직접 입력하세요
-- 
-- 예시:
--   DECLARE @UserEmail NVARCHAR(255) = 'lasidos@naver.com';
--   또는
--   DECLARE @UserId INT = 1;
--
-- ============================================

-- 사용자 찾기 설정 (아래 중 하나를 선택)
DECLARE @UserEmail NVARCHAR(255) = 'lasidos@naver.com';  -- 이메일로 찾기 (권장)
-- DECLARE @UserId INT = 1;  -- 또는 직접 ID 지정

-- ============================================
-- 1. ADMIN 역할 확인 및 생성 (없는 경우)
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

-- ============================================
-- 2. 사용자 찾기 (ID 또는 이메일로)
-- ============================================
DECLARE @UserId INT = NULL;
DECLARE @AdminRoleId INT = (SELECT [Id] FROM [dbo].[AS_Roles] WHERE [RoleCode] = 'ADMIN');

-- 이메일로 사용자 찾기 (이메일이 지정된 경우)
IF @UserEmail IS NOT NULL AND @UserEmail != ''
BEGIN
    SELECT @UserId = [Id] FROM [dbo].[AS_Users] WHERE [Email] = @UserEmail;
    IF @UserId IS NOT NULL
    BEGIN
        PRINT '이메일 "' + @UserEmail + '"로 사용자를 찾았습니다. (ID: ' + CAST(@UserId AS NVARCHAR(10)) + ')';
    END
    ELSE
    BEGIN
        PRINT '이메일 "' + @UserEmail + '"로 사용자를 찾을 수 없습니다.';
    END
END

-- 사용자를 찾지 못한 경우
IF @UserId IS NULL
BEGIN
    PRINT '========================================';
    PRINT '사용자를 찾을 수 없습니다.';
    PRINT '현재 데이터베이스의 사용자 목록:';
    PRINT '========================================';
    SELECT [Id], [Email], [Name], [IsActive] FROM [dbo].[AS_Users] ORDER BY [Id];
    PRINT '========================================';
    
    -- 사용자 생성 옵션 (이메일이 지정된 경우)
    IF @UserEmail IS NOT NULL AND @UserEmail != ''
    BEGIN
        PRINT '사용자가 존재하지 않습니다.';
        PRINT '사용자를 생성하시겠습니까? (아래 주석을 해제하고 실행하세요)';
        PRINT '';
        PRINT '-- 사용자 생성 코드:';
        PRINT '-- DECLARE @NewUserName NVARCHAR(100) = ''유지혁'';';
        PRINT '-- DECLARE @NewPasswordHash NVARCHAR(255) = ''$2b$12$c13bXInoGFXVB0q8OZYp2ex9i9amdsLWfIUHpCYS9.S7P6wNdBvem'';';
        PRINT '-- INSERT INTO [dbo].[AS_Users] ([Email], [PasswordHash], [Name], [IsActive])';
        PRINT '-- VALUES (@UserEmail, @NewPasswordHash, @NewUserName, 1);';
        PRINT '-- SET @UserId = SCOPE_IDENTITY();';
        PRINT '-- PRINT ''사용자가 생성되었습니다. (ID: '' + CAST(@UserId AS NVARCHAR(10)) + '')'';';
        PRINT '';
        PRINT '위 코드를 사용하여 사용자를 생성하거나,';
        PRINT '웹 애플리케이션을 통해 회원가입을 진행하세요.';
    END
    ELSE
    BEGIN
        PRINT '위 목록에서 사용자 이메일을 확인한 후, 스크립트 상단의 @UserEmail 변수를 수정하세요.';
        PRINT '예시: DECLARE @UserEmail NVARCHAR(255) = ''사용자이메일@example.com'';';
    END
    PRINT '========================================';
    RETURN;
END

-- 사용자 정보 출력
DECLARE @UserName NVARCHAR(100);
DECLARE @UserEmailActual NVARCHAR(255);
DECLARE @UserIsActive BIT;
SELECT @UserName = [Name], @UserEmailActual = [Email], @UserIsActive = [IsActive] 
FROM [dbo].[AS_Users] 
WHERE [Id] = @UserId;

PRINT '========================================';
PRINT '사용자 정보:';
PRINT '  - ID: ' + CAST(@UserId AS NVARCHAR(10));
PRINT '  - 이메일: ' + @UserEmailActual;
PRINT '  - 이름: ' + @UserName;
PRINT '  - 활성 상태: ' + CASE WHEN @UserIsActive = 1 THEN '활성' ELSE '비활성' END;
PRINT '========================================';

-- 기존 역할 할당이 있는지 확인
IF EXISTS (SELECT * FROM [dbo].[AS_UserRoles] WHERE [UserId] = @UserId AND [RoleId] = @AdminRoleId)
BEGIN
    PRINT '사용자 ID ' + CAST(@UserId AS NVARCHAR(10)) + '에게 이미 ADMIN 역할이 할당되어 있습니다.';
END
ELSE
BEGIN
    -- ADMIN 역할 할당
    INSERT INTO [dbo].[AS_UserRoles] ([UserId], [RoleId])
    VALUES (@UserId, @AdminRoleId);
    PRINT '사용자 ID ' + CAST(@UserId AS NVARCHAR(10)) + '에게 ADMIN 역할이 할당되었습니다.';
END

-- 3. ADMIN 역할에 모든 활성 페이지 권한 할당
DECLARE @PagePermissionId INT;
DECLARE page_cursor CURSOR FOR
    SELECT [Id] FROM [dbo].[AS_PagePermissions] WHERE [IsActive] = 1;

OPEN page_cursor;
FETCH NEXT FROM page_cursor INTO @PagePermissionId;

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
        PRINT '페이지 권한이 할당되었습니다. (PagePermissionId: ' + CAST(@PagePermissionId AS NVARCHAR(10)) + ')';
    END
    
    FETCH NEXT FROM page_cursor INTO @PagePermissionId;
END;

CLOSE page_cursor;
DEALLOCATE page_cursor;

PRINT '========================================';
PRINT '권한 할당이 완료되었습니다.';
PRINT '사용자 ID: ' + CAST(@UserId AS NVARCHAR(10));
PRINT '역할: ADMIN';
PRINT '========================================';

-- 4. 할당 결과 확인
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

