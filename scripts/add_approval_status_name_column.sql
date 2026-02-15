-- AS_RegisteredProducts에 쿠팡 판매/승인상태 캐시 컬럼 추가
-- /products 스토어등록 컬럼에서 등록완료(승인완료) vs 등록대기 구분용
IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE object_id = OBJECT_ID(N'dbo.AS_RegisteredProducts') AND name = 'ApprovalStatusName'
)
BEGIN
    ALTER TABLE dbo.AS_RegisteredProducts
    ADD ApprovalStatusName NVARCHAR(100) NULL;
END
GO
