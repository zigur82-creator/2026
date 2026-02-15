-- ============================================================
-- 도매꾹 수집 필드별 데이터 보유 현황 vs 쿠팡 변환 사용 여부 (누락 체크)
-- MCP MSSQL 또는 SSMS에서 실행
-- ============================================================

-- 0) 도매꾹 상품 수
DECLARE @Total INT = (SELECT COUNT(*) FROM AS_Products WHERE SourceSiteId = 1);

-- 1) 필드별 데이터 보유 건수 (도매꾹 전체)
SELECT
  @Total AS 전체상품수,
  SUM(CASE WHEN ProductName IS NOT NULL AND LEN(LTRIM(RTRIM(ProductName))) > 0 THEN 1 ELSE 0 END) AS ProductName_보유건수,
  SUM(CASE WHEN Price IS NOT NULL THEN 1 ELSE 0 END) AS Price_보유건수,
  SUM(CASE WHEN Category IS NOT NULL AND LEN(LTRIM(RTRIM(Category))) > 0 THEN 1 ELSE 0 END) AS Category_보유건수,
  SUM(CASE WHEN Origin IS NOT NULL AND LEN(LTRIM(RTRIM(Origin))) > 0 THEN 1 ELSE 0 END) AS Origin_보유건수,
  SUM(CASE WHEN ImageUrls IS NOT NULL AND LEN(LTRIM(RTRIM(ImageUrls))) > 0 THEN 1 ELSE 0 END) AS ImageUrls_보유건수,
  SUM(CASE WHEN OptionInfo IS NOT NULL AND LEN(LTRIM(RTRIM(OptionInfo))) > 0 THEN 1 ELSE 0 END) AS OptionInfo_보유건수,
  SUM(CASE WHEN ProductNotice IS NOT NULL AND LEN(LTRIM(RTRIM(ProductNotice))) > 0 THEN 1 ELSE 0 END) AS ProductNotice_보유건수,
  SUM(CASE WHEN DeliveryInfo IS NOT NULL AND LEN(LTRIM(RTRIM(DeliveryInfo))) > 0 THEN 1 ELSE 0 END) AS DeliveryInfo_보유건수,
  SUM(CASE WHEN StockQuantity IS NOT NULL THEN 1 ELSE 0 END) AS StockQuantity_보유건수,
  SUM(CASE WHEN CategoryCode IS NOT NULL AND LEN(LTRIM(RTRIM(CategoryCode))) > 0 THEN 1 ELSE 0 END) AS CategoryCode_보유건수,
  SUM(CASE WHEN ProductInfo IS NOT NULL AND LEN(LTRIM(RTRIM(ProductInfo))) > 0 THEN 1 ELSE 0 END) AS ProductInfo_보유건수,
  SUM(CASE WHEN SupplierInfo IS NOT NULL AND LEN(LTRIM(RTRIM(SupplierInfo))) > 0 THEN 1 ELSE 0 END) AS SupplierInfo_보유건수,
  SUM(CASE WHEN ReturnExchangeInfo IS NOT NULL AND LEN(LTRIM(RTRIM(ReturnExchangeInfo))) > 0 THEN 1 ELSE 0 END) AS ReturnExchangeInfo_보유건수,
  SUM(CASE WHEN TradeCondition IS NOT NULL AND LEN(LTRIM(RTRIM(TradeCondition))) > 0 THEN 1 ELSE 0 END) AS TradeCondition_보유건수,
  SUM(CASE WHEN Keyword IS NOT NULL AND LEN(LTRIM(RTRIM(Keyword))) > 0 THEN 1 ELSE 0 END) AS Keyword_보유건수
FROM AS_Products
WHERE SourceSiteId = 1;

-- 2) ProductNotice 샘플 (고시정보 JSON → 쿠팡 notices 매핑 가능 여부)
SELECT TOP 3
  Id,
  ProductName,
  LEFT(ProductNotice, 400) AS ProductNoticeSample
FROM AS_Products
WHERE SourceSiteId = 1 AND ProductNotice IS NOT NULL AND LEN(ProductNotice) > 20;

-- 3) OptionInfo 샘플 (옵션별 text/stock → 쿠팡 items[] 매핑 가능 여부)
SELECT TOP 3
  Id,
  ProductName,
  LEFT(OptionInfo, 350) AS OptionInfoSample
FROM AS_Products
WHERE SourceSiteId = 1 AND OptionInfo IS NOT NULL AND LEN(OptionInfo) > 10;
