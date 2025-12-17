-- ============================================
-- AS_Menus 테이블에 CreatedBy, UpdatedBy 컬럼 추가
-- ============================================
-- 
-- 이 스크립트는 AS_Menus 테이블에 수정자 정보를 저장하기 위한
-- CreatedBy, UpdatedBy 컬럼을 추가합니다.
--
-- ============================================

-- CreatedBy 컬럼 추가 (이미 존재하지 않는 경우)
IF NOT EXISTS (
    SELECT * FROM sys.columns 
    WHERE object_id = OBJECT_ID('dbo.AS_Menus') 
    AND name = 'CreatedBy'
)
BEGIN
    ALTER TABLE [dbo].[AS_Menus]
    ADD [CreatedBy] INT NULL;
    PRINT 'CreatedBy 컬럼이 추가되었습니다.';
END
ELSE
BEGIN
    PRINT 'CreatedBy 컬럼이 이미 존재합니다.';
END

-- UpdatedBy 컬럼 추가 (이미 존재하지 않는 경우)
IF NOT EXISTS (
    SELECT * FROM sys.columns 
    WHERE object_id = OBJECT_ID('dbo.AS_Menus') 
    AND name = 'UpdatedBy'
)
BEGIN
    ALTER TABLE [dbo].[AS_Menus]
    ADD [UpdatedBy] INT NULL;
    PRINT 'UpdatedBy 컬럼이 추가되었습니다.';
END
ELSE
BEGIN
    PRINT 'UpdatedBy 컬럼이 이미 존재합니다.';
END

-- CreatedBy 외래키 제약조건 추가 (이미 존재하지 않는 경우)
IF NOT EXISTS (
    SELECT * FROM sys.foreign_keys 
    WHERE name = 'FK_AS_Menus_CreatedBy' 
    AND parent_object_id = OBJECT_ID('dbo.AS_Menus')
)
BEGIN
    ALTER TABLE [dbo].[AS_Menus]
    ADD CONSTRAINT [FK_AS_Menus_CreatedBy] 
    FOREIGN KEY ([CreatedBy]) 
    REFERENCES [dbo].[AS_Users] ([Id]) 
    ON DELETE NO ACTION;
    PRINT 'FK_AS_Menus_CreatedBy 제약조건이 추가되었습니다.';
END
ELSE
BEGIN
    PRINT 'FK_AS_Menus_CreatedBy 제약조건이 이미 존재합니다.';
END

-- UpdatedBy 외래키 제약조건 추가 (이미 존재하지 않는 경우)
IF NOT EXISTS (
    SELECT * FROM sys.foreign_keys 
    WHERE name = 'FK_AS_Menus_UpdatedBy' 
    AND parent_object_id = OBJECT_ID('dbo.AS_Menus')
)
BEGIN
    ALTER TABLE [dbo].[AS_Menus]
    ADD CONSTRAINT [FK_AS_Menus_UpdatedBy] 
    FOREIGN KEY ([UpdatedBy]) 
    REFERENCES [dbo].[AS_Users] ([Id]) 
    ON DELETE NO ACTION;
    PRINT 'FK_AS_Menus_UpdatedBy 제약조건이 추가되었습니다.';
END
ELSE
BEGIN
    PRINT 'FK_AS_Menus_UpdatedBy 제약조건이 이미 존재합니다.';
END

PRINT '';
PRINT '========================================';
PRINT 'AS_Menus 테이블 마이그레이션 완료';
PRINT '========================================';
PRINT '';


