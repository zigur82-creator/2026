---
name: api-docs-context7
description: Context7로 라이브러리·프레임워크 최신 문서 조회. "FastAPI", "React", "SQLAlchemy" 등 패턴·예제 필요 시 적용.
---

# Context7 MCP — 문서·예제 조회

## 워크플로우

1. **resolve-library-id** 호출
   - `libraryName`: 대상 라이브러리명
   - `query`: 검색 의도 (요청 맥락 포함)

2. **query-docs** 호출
   - `libraryId`: resolve-library-id에서 반환된 ID
   - `query`: 구체적 질문 (예: "JWT authentication middleware in FastAPI")

## 규칙

- resolve-library-id 없이 query-docs 호출 금지
- 쿼리는 구체적으로 작성
- 한 질문당 최대 3번 호출
