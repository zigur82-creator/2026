---
name: db-migration-script
description: 신규 테이블/컬럼 추가 시 scripts/에 SQL 작성. "테이블 추가", "컬럼 추가", "마이그레이션", "스키마 변경" 요청 시 적용.
---

# DB 마이그레이션 스크립트

이 프로젝트는 **SQL Server**를 사용한다. 신규 테이블/컬럼은 `scripts/`에 SQL 파일로 추가한다.

## 규칙

1. **위치**: `scripts/` (예: `scripts/add_xxx_column.sql`, `scripts/create_xxx_table.sql`)
2. **형식**: SQL Server 문법 (T-SQL)
3. **컬럼 추가 시**: `IF NOT EXISTS`로 기존 컬럼 중복 방지

## 컬럼 추가 예시

```sql
-- AS_TableName에 ColumnName 컬럼 추가
IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE object_id = OBJECT_ID(N'dbo.AS_TableName') AND name = 'ColumnName'
)
BEGIN
    ALTER TABLE dbo.AS_TableName
    ADD ColumnName NVARCHAR(100) NULL;
END
GO
```

## 기존 스크립트 참고

- `scripts/add_approval_status_name_column.sql`
- `scripts/check_domaekkuk_coupang_mapping.sql`
