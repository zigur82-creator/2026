---
name: crawl-with-firecrawl
description: Firecrawl MCP로 웹 스크래핑·검색. "스크래핑", "크롤링", "웹 검색", "사이트 구조 확인", "API 문서 수집" 요청 시 적용.
---

# Firecrawl MCP — 스크래핑·검색

## 도구 선택

| 목적 | 도구 | 용도 |
|------|------|------|
| 단일 페이지 | `firecrawl_scrape` | URL 하나 마크다운/HTML 추출 |
| 사이트 URL 목록 | `firecrawl_map` | 사이트 내 링크 탐색 |
| 정보 검색 | `firecrawl_search` | 웹 검색 후 스크래핑 |
| 구조화 추출 | `firecrawl_extract` | 스키마 기반 JSON 추출 |

## scrape 옵션

- `formats: ["markdown"]` — 본문 마크다운
- `onlyMainContent: true` — 본문만 추출
- `maxAge: 172800000` — 캐시 2일 (빠른 재요청)

## 워크플로우

1. URL 있음 → scrape
2. 사이트 탐색 필요 → map
3. 키워드 검색 필요 → search
4. 특정 필드 추출 → extract (schema 지정)
