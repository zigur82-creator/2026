-- AS_RegisteredProducts에 판매가 캐시 컬럼 추가
-- 동기화 시 ApiRequestMessage가 비워져도 마지막 판매가를 유지하여 목록에서 계속 표시
IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE object_id = OBJECT_ID(N'dbo.AS_RegisteredProducts') AND name = 'SalePrice'
)
BEGIN
    ALTER TABLE dbo.AS_RegisteredProducts
    ADD SalePrice DECIMAL(18,2) NULL;
END
GO
