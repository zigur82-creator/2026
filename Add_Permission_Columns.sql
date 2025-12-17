-- AS_RolePagePermissions 테이블에 CanRead, CanWrite, CanDelete 컬럼 추가
-- 기존 테이블을 삭제하지 않고 컬럼만 추가합니다.

-- CanRead 컬럼 추가
IF NOT EXISTS (SELECT * FROM sys.columns 
               WHERE object_id = OBJECT_ID('dbo.AS_RolePagePermissions') 
               AND name = 'CanRead')
BEGIN
    ALTER TABLE [dbo].[AS_RolePagePermissions]
    ADD [CanRead] BIT NOT NULL DEFAULT 0;
    
    PRINT 'CanRead 컬럼이 추가되었습니다.';
END
ELSE
BEGIN
    PRINT 'CanRead 컬럼이 이미 존재합니다.';
END

-- CanWrite 컬럼 추가
IF NOT EXISTS (SELECT * FROM sys.columns 
               WHERE object_id = OBJECT_ID('dbo.AS_RolePagePermissions') 
               AND name = 'CanWrite')
BEGIN
    ALTER TABLE [dbo].[AS_RolePagePermissions]
    ADD [CanWrite] BIT NOT NULL DEFAULT 0;
    
    PRINT 'CanWrite 컬럼이 추가되었습니다.';
END
ELSE
BEGIN
    PRINT 'CanWrite 컬럼이 이미 존재합니다.';
END

-- CanDelete 컬럼 추가
IF NOT EXISTS (SELECT * FROM sys.columns 
               WHERE object_id = OBJECT_ID('dbo.AS_RolePagePermissions') 
               AND name = 'CanDelete')
BEGIN
    ALTER TABLE [dbo].[AS_RolePagePermissions]
    ADD [CanDelete] BIT NOT NULL DEFAULT 0;
    
    PRINT 'CanDelete 컬럼이 추가되었습니다.';
END
ELSE
BEGIN
    PRINT 'CanDelete 컬럼이 이미 존재합니다.';
END

PRINT '===========================================';
PRINT '컬럼 추가 작업이 완료되었습니다.';
PRINT '===========================================';

