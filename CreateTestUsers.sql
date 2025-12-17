-- ============================================
-- 임시 테스트 사용자 10명 생성
-- ============================================
-- 
-- 이 스크립트는 테스트용 사용자 10명을 생성합니다.
-- 모든 사용자의 비밀번호는 "password"입니다.
--
-- ============================================

-- 비밀번호 "password"의 bcrypt 해시 (라운드 12)
-- 해시 생성: python generate_password_hash.py
DECLARE @PasswordHash NVARCHAR(255) = '$2b$12$nLk79vfLQRxto9wQTsH0Ju8I5e3o02875TNuPbRx44V7y/WQovQZe';  -- password

-- 기본 사용자 그룹 ID 가져오기 (없으면 NULL)
DECLARE @DefaultGroupId INT = NULL;
SELECT TOP 1 @DefaultGroupId = [Id] FROM [dbo].[AS_UserGroups] ORDER BY [Id];

-- 임시 사용자 데이터
DECLARE @Users TABLE (
    Email NVARCHAR(255),
    Name NVARCHAR(100)
);

INSERT INTO @Users (Email, Name) VALUES
    ('test1@example.com', '테스트 사용자1'),
    ('test2@example.com', '테스트 사용자2'),
    ('test3@example.com', '테스트 사용자3'),
    ('test4@example.com', '테스트 사용자4'),
    ('test5@example.com', '테스트 사용자5'),
    ('test6@example.com', '테스트 사용자6'),
    ('test7@example.com', '테스트 사용자7'),
    ('test8@example.com', '테스트 사용자8'),
    ('test9@example.com', '테스트 사용자9'),
    ('test10@example.com', '테스트 사용자10');

-- 사용자 생성
DECLARE @Email NVARCHAR(255);
DECLARE @Name NVARCHAR(100);
DECLARE @UserId INT;
DECLARE @CreatedCount INT = 0;
DECLARE @SkippedCount INT = 0;

DECLARE user_cursor CURSOR FOR
    SELECT Email, Name FROM @Users;

OPEN user_cursor;
FETCH NEXT FROM user_cursor INTO @Email, @Name;

WHILE @@FETCH_STATUS = 0
BEGIN
    -- 이미 존재하는 사용자인지 확인
    IF NOT EXISTS (SELECT * FROM [dbo].[AS_Users] WHERE [Email] = @Email)
    BEGIN
        -- 사용자 생성
        INSERT INTO [dbo].[AS_Users] ([Email], [PasswordHash], [Name], [IsActive], [GroupId])
        VALUES (@Email, @PasswordHash, @Name, 1, @DefaultGroupId);
        
        SET @UserId = SCOPE_IDENTITY();
        SET @CreatedCount = @CreatedCount + 1;
        PRINT '사용자 생성: ' + @Email + ' (ID: ' + CAST(@UserId AS NVARCHAR(10)) + ')';
    END
    ELSE
    BEGIN
        SET @SkippedCount = @SkippedCount + 1;
        PRINT '사용자 건너뜀 (이미 존재): ' + @Email;
    END
    
    FETCH NEXT FROM user_cursor INTO @Email, @Name;
END;

CLOSE user_cursor;
DEALLOCATE user_cursor;

PRINT '';
PRINT '========================================';
PRINT '사용자 생성 완료';
PRINT '  - 생성된 사용자: ' + CAST(@CreatedCount AS NVARCHAR(10)) + '명';
PRINT '  - 건너뛴 사용자: ' + CAST(@SkippedCount AS NVARCHAR(10)) + '명';
PRINT '========================================';
PRINT '';
PRINT '모든 사용자의 비밀번호: password';
PRINT '';

-- 생성된 사용자 목록 출력
SELECT 
    [Id],
    [Email],
    [Name],
    [IsActive],
    [CreatedAt]
FROM [dbo].[AS_Users]
WHERE [Email] LIKE 'test%@example.com'
ORDER BY [Id];

