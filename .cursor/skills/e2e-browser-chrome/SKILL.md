---
name: e2e-browser-chrome
description: Chrome MCP로 브라우저 E2E·UI 검증. "UI 확인", "스냅샷", "폼 테스트", "E2E" 요청 시 적용.
---

# Chrome MCP — 브라우저 테스트

## 워크플로우

1. `list_pages` — 열린 탭 확인
2. `take_snapshot` — a11y 트리로 요소 uid 확인 (스크린샷보다 우선)
3. 상호작용: `click`, `fill`, `press_key`

## 주의

- 요소 조작 전 snapshot으로 uid 확인
- iframe 내부 요소 접근 불가
- 대기 시 짧은 간격(1~3초) + snapshot으로 상태 확인
