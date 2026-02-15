# AutoSelling 멀티에이전트

이 프로젝트는 역할별 에이전트를 사용합니다. 작업 유형에 맞는 에이전트(또는 규칙)를 선택하세요.

## 에이전트 역할

| 역할 | 설명 | 규칙 파일 | 권장 MCP |
|------|------|-----------|----------|
| **Planner / PM** | 요구사항 정리, 일정·태스크 분해, 우선순위 | `planner-pm.mdc` | firecrawl (검색/스크래핑), context7 (문서) |
| **Architect** | 설계, 아키텍처 결정, MSA/API 설계 | `architect.mdc` | context7, pdf-reader |
| **Crawling** | 크롤러·스크래핑 로직, Crawling/도매꾹 연동 | `crawling.mdc` | firecrawl, chrome (브라우저 테스트) |
| **Backend** | Python/FastAPI, DB, 서비스·라우터 구현 | `backend.mdc` | mssql (DB), context7 |
| **Frontend** | React/TypeScript, UI/UX, 마켓플레이스·상품 화면 | `frontend.mdc` | chrome (E2E/스냅샷), context7, **magic-mcp** (자연어 UI 생성) |
| **Reviewer / QA** | 코드 리뷰, 품질·테스트·정합성 검증 | `reviewer-qa.mdc` | mssql (데이터 검증), chrome, firecrawl |

## MCP 사용 권장

- **DB·데이터 확인**: MS SQL MCP 사용 (스키마/테이블/데이터 조회). 프로젝트 스킬 `.cursor/skills/check-db-mssql` 참고.
- **문서·라이브러리**: Context7로 최신 문서/코드 예제 조회.
- **웹 검색·스크래핑**: Firecrawl (search, scrape, map, extract).
- **브라우저 테스트**: Chrome MCP (스냅샷, 클릭, 폼 입력, 네트워크/콘솔).
- **PDF**: pdf-reader MCP로 로컬/URL PDF 텍스트·메타·테이블 추출.
- **자연어 UI 생성**: Magic MCP(21st.dev)로 자연어 설명 기반 React 컴포넌트 생성. 프로젝트 스킬 `.cursor/skills/use-magic-mcp` 참고. Frontend 서브에이전트 할당 권장.

역할별 상세 규칙은 `.cursor/rules/` 아래 해당 `.mdc` 파일을 참고하세요.
