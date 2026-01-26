-- ============================================
-- AS_Categories 테이블 최적화
-- 쿼리 성능 개선을 위한 인덱스 추가 및 최적화
-- ============================================

-- 1. 복합 인덱스 추가 (가장 자주 사용되는 쿼리 패턴)
-- MarketplaceType + Level + ParentCategoryCode 조합으로 트리 조회 최적화
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Categories_MarketplaceType_Level_Parent' AND object_id = OBJECT_ID('dbo.AS_Categories'))
BEGIN
    CREATE NONCLUSTERED INDEX [IX_AS_Categories_MarketplaceType_Level_Parent] 
    ON [dbo].[AS_Categories] ([MarketplaceType], [Level], [ParentCategoryCode])
    INCLUDE ([DisplayCategoryCode], [Name], [Status]);
    PRINT 'IX_AS_Categories_MarketplaceType_Level_Parent 인덱스가 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'IX_AS_Categories_MarketplaceType_Level_Parent 인덱스가 이미 존재합니다.';
END

-- 2. MarketplaceType + ParentCategoryCode 복합 인덱스 (자식 조회 최적화)
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Categories_MarketplaceType_Parent' AND object_id = OBJECT_ID('dbo.AS_Categories'))
BEGIN
    CREATE NONCLUSTERED INDEX [IX_AS_Categories_MarketplaceType_Parent] 
    ON [dbo].[AS_Categories] ([MarketplaceType], [ParentCategoryCode])
    INCLUDE ([DisplayCategoryCode], [Name], [Status], [Level]);
    PRINT 'IX_AS_Categories_MarketplaceType_Parent 인덱스가 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'IX_AS_Categories_MarketplaceType_Parent 인덱스가 이미 존재합니다.';
END

-- 3. 사용하지 않는 인덱스 제거 (중복 최적화)
-- IX_AS_Categories_MarketplaceType은 복합 인덱스에 포함되므로 제거 가능
IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Categories_MarketplaceType' AND object_id = OBJECT_ID('dbo.AS_Categories'))
BEGIN
    -- 단독 MarketplaceType 인덱스는 복합 인덱스로 대체 가능하지만, 
    -- 다른 쿼리에서 사용될 수 있으므로 유지
    PRINT 'IX_AS_Categories_MarketplaceType 인덱스는 유지합니다.';
END

-- 4. 통계 정보 업데이트 (쿼리 최적화를 위해)
UPDATE STATISTICS [dbo].[AS_Categories];
PRINT 'AS_Categories 테이블 통계 정보가 업데이트되었습니다.';

-- 5. 인덱스 조각 모음 (성능 개선)
ALTER INDEX ALL ON [dbo].[AS_Categories] REORGANIZE;
PRINT 'AS_Categories 테이블 인덱스 조각 모음이 완료되었습니다.';






