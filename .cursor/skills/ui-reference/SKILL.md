---
name: ui-reference
description: UI/UX 구현 시 프로젝트 내 레퍼런스 우선 검색, 없으면 uibowl.io 참고. "UI", "디자인", "컴포넌트 참고", "화면 구현" 요청 시 적용.
---

# UI 레퍼런스 워크플로우

UI 구현 요청 시 다음 순서로 레퍼런스를 찾는다.

## 1단계: 프로젝트 내 검색

먼저 `frontend/src/`에서 관련 패턴을 검색한다.

| 검색 대상 | 경로 |
|-----------|------|
| 공통 컴포넌트 | `shared/components/` (DataTable, PageLayout, TableWrapper, Skeleton, Toast 등) |
| 레이아웃 패턴 | `layouts/` (Content, Header, Sider, DefaultLayout) |
| 도메인별 화면 | `domains/*/components/` (ProductList, StoreProductRegistration, ApiDocsPage 등) |
| 스타일 패턴 | `*.css` (컴포넌트별 CSS, index.css) |
| 공통 유틸 | `shared/utils/` (brandGenerator, pricingPolicy, productNameUtils) |

코드베이스 검색으로 비슷한 UI·패턴이 있으면 그 구조·스타일을 따른다.

## 2단계: 프로젝트에 없을 때 — uibowl.io

프로젝트 내에 적합한 레퍼런스가 없으면 [uibowl.io](https://uibowl.io/)를 참고한다.

- **역할**: 국내 서비스 UI/UX 패턴 (토스, 카카오페이, 우리동네GS, 올리브영 등)
- **활용**: Firecrawl로 https://uibowl.io/ 스크래핑하거나, 유사 도메인(커머스·금융 등) 화면 참고
- **범위**: 모바일·웹 컴포넌트, 리스트·폼·모달 등 UI 패턴

## 워크플로우 요약

1. 요청된 UI(예: 테이블, 폼, 카드)와 관련된 기존 코드 검색
2. 있음 → 해당 패턴 재사용·확장
3. 없음 → uibowl.io에서 유사 패턴 검색 후 적용
