---
name: use-magic-mcp
description: 21st.dev Magic MCP로 자연어 설명으로 UI 컴포넌트를 생성할 때 적용. "Magic MCP", "자연어로 UI", "Magic으로 컴포넌트", "21st.dev Magic", "/ui 컴포넌트" 요청 시 적용. Frontend 서브에이전트가 UI 생성 작업 시 이 MCP를 사용한다.
---

# Magic MCP (21st.dev) 사용

자연어 설명으로 React UI 컴포넌트를 생성하는 **21st.dev Magic AI Agent** MCP를 사용할 때 이 스킬을 적용한다.

## 적용 시점

- 사용자가 "Magic MCP 써줘", "자연어로 UI 만들어", "Magic으로 버튼/폼/카드 만들어", "21st.dev Magic 사용" 등으로 요청할 때
- 서브에이전트(Frontend)에게 UI 컴포넌트 생성 위임 시, 해당 에이전트가 Magic MCP 사용

## 사전 요구사항

1. **MCP 서버 등록**: Cursor 설정 > Features > MCP 에서 `@21st-dev/magic` 서버 추가
2. **API 키**: [21st.dev Magic Console](https://21st.dev/magic/console)에서 발급 후 MCP 설정의 `API_KEY` 환경변수로 전달

### Cursor 설정 예시 (~/.cursor/mcp.json)

```json
{
  "mcpServers": {
    "@21st-dev/magic": {
      "command": "npx",
      "args": ["-y", "@21st-dev/magic@latest"],
      "env": {
        "API_KEY": "your-api-key"
      }
    }
  }
}
```

CLI 한 줄 설치: `npx @21st-dev/cli@latest install cursor --api-key <key>`

## 사용 방법

- Composer/에이전트 채팅에서 **Magic MCP가 제공하는 도구**를 호출한다. (도구 목록은 MCP 연결 후 Cursor에 표시됨)
- 사용자에게 "어떤 UI를 원하는지 자연어로 설명해 주세요" 또는 "/ui [설명]" 형태로 요청하면, 에이전트가 Magic 도구를 사용해 컴포넌트를 생성·프로젝트에 반영한다.
- 생성된 컴포넌트는 프로젝트 코드 스타일·구조에 맞게 수정·통합할 수 있다.

## 서브에이전트 할당

- **Frontend** 에이전트(`.cursor/agents/frontend.md`)가 UI 컴포넌트 생성 작업을 담당할 때 Magic MCP를 권장 MCP로 사용한다.
- 메인 에이전트가 "자연어로 UI 컴포넌트 만들어줘" 같은 요청을 받으면, Frontend 서브에이전트를 지정하고 "Magic MCP 사용 가능 시 해당 도구로 생성 후 프로젝트 구조에 맞게 배치"라고 전달한다.

## 참고

- [21st.dev Magic](https://21st.dev/magic) · [magic-mcp GitHub](https://github.com/21st-dev/magic-mcp)
- 복잡한 UI는 작은 컴포넌트 단위로 나누어 요청하는 것이 좋다.
