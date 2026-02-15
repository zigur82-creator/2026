-- ============================================================
-- 도매꾹 수집 데이터 → 쿠팡 양식(ApiRequestMessage) 정합성 체크
-- MCP MSSQL 또는 SSMS에서 실행
-- ============================================================

-- 0) 도매꾹 크롤링 사이트 확인
SELECT Id, SiteType, SiteName, BaseUrl
FROM AS_CrawlingSites
WHERE SiteType = 'domaekkuk' OR SiteName LIKE N'%도매꾹%';

-- 1) 도매꾹 원본 vs 쿠팡 필드 매핑 검증 (등록된 상품만)
-- 기대: sellerProductName=ProductName, productGroup=Category, salePrice=Price
SELECT
  p.Id AS ProductId,
  p.ProductName AS domaekkuk_ProductName,
  JSON_VALUE(r.ApiRequestMessage, '$.sellerProductName') AS coupang_sellerProductName,
  CASE WHEN p.ProductName = JSON_VALUE(r.ApiRequestMessage, '$.sellerProductName') THEN N'O' ELSE N'X' END AS 상품명일치,
  p.Category AS domaekkuk_Category,
  JSON_VALUE(r.ApiRequestMessage, '$.productGroup') AS coupang_productGroup,
  CASE WHEN p.Category = JSON_VALUE(r.ApiRequestMessage, '$.productGroup') THEN N'O' ELSE N'X' END AS 카테고리일치,
  p.Price AS domaekkuk_Price,
  (SELECT TOP 1 JSON_VALUE(value, '$.salePrice') FROM OPENJSON(r.ApiRequestMessage, '$.items')) AS coupang_salePrice,
  CASE WHEN CAST(p.Price AS INT) = CAST((SELECT TOP 1 JSON_VALUE(value, '$.salePrice') FROM OPENJSON(r.ApiRequestMessage, '$.items')) AS INT) THEN N'O' ELSE N'X' END AS 가격일치,
  p.Origin AS domaekkuk_Origin,
  r.Status
FROM AS_Products p
INNER JOIN AS_RegisteredProducts r ON r.ProductId = p.Id
WHERE p.SourceSiteId = (SELECT Id FROM AS_CrawlingSites WHERE SiteType = 'domaekkuk')
  AND r.ApiRequestMessage IS NOT NULL
ORDER BY r.CreatedAt DESC;

-- 2) 원산지(Origin) → 고시 제조국/원산지 반영 여부 (notices 있으면)
SELECT
  r.ProductId,
  p.Origin AS domaekkuk_Origin,
  (SELECT STRING_AGG(JSON_VALUE(n.value, '$.noticeCategoryDetailName') + N'=' + JSON_VALUE(n.value, '$.content'), N' | ')
   FROM OPENJSON(r.ApiRequestMessage, '$.notices') n
   WHERE JSON_VALUE(n.value, '$.noticeCategoryDetailName') LIKE N'%제조국%'
      OR JSON_VALUE(n.value, '$.noticeCategoryDetailName') LIKE N'%원산지%') AS coupang_notice_원산지,
  CASE WHEN r.ApiRequestMessage LIKE N'%"notices"%' THEN N'Y' ELSE N'N' END AS notices포함여부
FROM AS_RegisteredProducts r
INNER JOIN AS_Products p ON r.ProductId = p.Id
WHERE p.SourceSiteId = (SELECT Id FROM AS_CrawlingSites WHERE SiteType = 'domaekkuk')
  AND r.ApiRequestMessage IS NOT NULL;

-- 3) 이미지 매핑: 도매꾹 ImageUrls vs 쿠팡 images 개수
SELECT
  p.Id AS ProductId,
  p.ProductName,
  LEN(ISNULL(p.ImageUrls, '')) AS domaekkuk_ImageUrlsLen,
  (SELECT COUNT(*) FROM OPENJSON(r.ApiRequestMessage, '$.images')) AS coupang_images개수,
  CASE WHEN (SELECT COUNT(*) FROM OPENJSON(r.ApiRequestMessage, '$.images')) > 0 THEN N'O' ELSE N'X' END AS 이미지반영
FROM AS_Products p
INNER JOIN AS_RegisteredProducts r ON r.ProductId = p.Id
WHERE p.SourceSiteId = (SELECT Id FROM AS_CrawlingSites WHERE SiteType = 'domaekkuk')
  AND r.ApiRequestMessage IS NOT NULL;

-- 4) 요약: 정합성 불일치 건수 (서브쿼리로 salePrice 추출 후 집계)
;WITH Mapped AS (
  SELECT
    p.Id,
    p.ProductName,
    JSON_VALUE(r.ApiRequestMessage, '$.sellerProductName') AS coupang_sellerProductName,
    p.Category,
    JSON_VALUE(r.ApiRequestMessage, '$.productGroup') AS coupang_productGroup,
    CAST(p.Price AS INT) AS domaekkuk_Price,
    CAST((SELECT TOP 1 JSON_VALUE(value, '$.salePrice') FROM OPENJSON(r.ApiRequestMessage, '$.items')) AS INT) AS coupang_salePrice
  FROM AS_Products p
  INNER JOIN AS_RegisteredProducts r ON r.ProductId = p.Id
  WHERE p.SourceSiteId = (SELECT Id FROM AS_CrawlingSites WHERE SiteType = 'domaekkuk')
    AND r.ApiRequestMessage IS NOT NULL
)
SELECT
  SUM(CASE WHEN ProductName <> coupang_sellerProductName THEN 1 ELSE 0 END) AS 상품명불일치건수,
  SUM(CASE WHEN Category <> coupang_productGroup THEN 1 ELSE 0 END) AS 카테고리불일치건수,
  SUM(CASE WHEN domaekkuk_Price <> coupang_salePrice THEN 1 ELSE 0 END) AS 가격불일치건수,
  COUNT(*) AS 전체등록건수
FROM Mapped;
