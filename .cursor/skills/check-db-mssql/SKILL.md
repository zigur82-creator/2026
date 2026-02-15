---
name: check-db-mssql
description: AutoSelling 프로젝트에서 DB·데이터 확인 시 MS SQL MCP만 사용한다. "db 확인", "데이터 확인", "DB 조회", "테이블 데이터", "스키마 확인" 요청 시 적용.
---

# AutoSelling 프로젝트 — DB/데이터 확인 (MS SQL)

이 프로젝트에서는 **MS SQL Server**를 사용한다. DB·데이터 확인 요청 시 **MS SQL MCP**만 사용한다.

## 사용할 MCP 도구 (MS SQL 전용)

| 목적 | 도구 |
|------|------|
| 연결 | `mcp_mssql_connect_database` (환경변수 사용) |
| 연결 상태 | `mcp_mssql_connection_status` |
| 스키마(테이블/뷰 등) | `mcp_mssql_get_schema` |
| 테이블 구조 | `mcp_mssql_describe_table` |
| 테이블 데이터 | `mcp_mssql_get_table_data` 또는 `mcp_mssql_execute_query` |
| 쿼리 실행 | `mcp_mssql_execute_query` (사용자 입력은 반드시 parameters로) |
| DB 목록 | `mcp_mssql_list_databases` |
| 연결 해제 | `mcp_mssql_disconnect_database` |

## 워크플로우

1. 연결 필요 시 `mcp_mssql_connect_database` 호출. 실패 시 환경변수 설정 안내.
2. DB/테이블 지정이 없으면: `list_databases` 또는 `get_schema` → `describe_table` / `get_table_data` / `execute_query`
3. 구조 확인: `describe_table` 또는 `get_schema`
4. 데이터 확인: `get_table_data` 또는 `execute_query`
5. 결과를 요약해 사용자에게 전달

## 주의

- 쿼리 값은 `parameters`로 전달해 SQL 인젝션 방지.
- MariaDB 도구(`mcp_mariadb_*`)는 이 프로젝트에서 DB 확인 시 사용하지 않는다.
