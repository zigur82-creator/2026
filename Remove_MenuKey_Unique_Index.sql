-- 메뉴 키 UNIQUE 인덱스 제거 및 복합 UNIQUE 인덱스 추가
-- AS_Menus 테이블의 MenuKey 단일 UNIQUE 제약조건 제거
-- MenuKey + Label 조합의 UNIQUE 인덱스 추가

-- 기존 MenuKey 단일 UNIQUE 인덱스 제거
IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Menus_MenuKey' AND object_id = OBJECT_ID('dbo.AS_Menus'))
BEGIN
    DROP INDEX [IX_AS_Menus_MenuKey] ON [dbo].[AS_Menus];
    PRINT 'IX_AS_Menus_MenuKey UNIQUE 인덱스가 제거되었습니다.';
END
ELSE
BEGIN
    PRINT 'IX_AS_Menus_MenuKey 인덱스가 존재하지 않습니다.';
END

-- MenuKey + Label 복합 UNIQUE 인덱스 추가
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Menus_MenuKey_Label' AND object_id = OBJECT_ID('dbo.AS_Menus'))
BEGIN
    CREATE UNIQUE NONCLUSTERED INDEX [IX_AS_Menus_MenuKey_Label] 
    ON [dbo].[AS_Menus] ([MenuKey], [Label]);
    PRINT 'IX_AS_Menus_MenuKey_Label 복합 UNIQUE 인덱스가 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'IX_AS_Menus_MenuKey_Label 인덱스가 이미 존재합니다.';
END

-- MenuKey 단일 NON-UNIQUE 인덱스 추가 (성능을 위해, 조회용)
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Menus_MenuKey_NonUnique' AND object_id = OBJECT_ID('dbo.AS_Menus'))
BEGIN
    CREATE NONCLUSTERED INDEX [IX_AS_Menus_MenuKey_NonUnique] 
    ON [dbo].[AS_Menus] ([MenuKey]);
    PRINT 'IX_AS_Menus_MenuKey_NonUnique NON-UNIQUE 인덱스가 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'IX_AS_Menus_MenuKey_NonUnique 인덱스가 이미 존재합니다.';
END

