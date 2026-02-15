---
name: pdf-api-spec
description: API 명세·가이드 PDF에서 제약사항·필드 추출. "쿠팡 API", "API 명세 PDF", "PDF 가이드" 요청 시 적용.
---

# PDF API 명세 조회

pdf-reader MCP로 로컬/URL PDF에서 API 제약·필드·워크플로우를 추출한다.

## 워크플로우

1. **mcp_pdf-reader_read_pdf** 호출
   - `sources`: `path` (로컬) 또는 `url` (URL)
   - `include_full_text`: true
   - `include_tables`: true (테이블 구조 필드 매핑 시)
   - `include_metadata`: 필요 시

2. 추출 내용에서 다음 확인
   - 필드 제약 (길이, 형식, 필수 여부)
   - API 엔드포인트·인증
   - 워크플로우 순서

## 사용처

- 쿠팡 API 명세 PDF
- 마켓플레이스 가이드 PDF
- 아키텍처/설계 문서 PDF
