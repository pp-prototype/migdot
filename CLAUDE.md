# MIG DOT — Claude 작업 안내

개인용 모듈형 모놀리스 웹 플랫폼. React 19 + Vite + Tailwind 4 + Supabase, 테스트는 Playwright.
설계 원칙은 `Readme.md`, 모듈 추가·문서 작성 규칙은 `docs/development/mig-dot/development.md`를 따른다.
새 앱이나 기능을 기획할 때는 **`docs/development/mig-dot/philosophy.md`(철학서)를 가장 먼저 읽고**, 해당 앱의 서비스 카드(`docs/development/<앱 id>/service-card.md`, 양식은 `docs/development/mig-dot/service-card.md`)를 따른다. 카드가 없거나 카드와 어긋나는 요구면 먼저 개발자와 대담으로 카드를 채운다.

## 명령

- 개발 서버: `npm run dev` (Supabase 없이 체험: `npm run dev:local`)
- 검증: `npm run check` (lint + typecheck + build). 작업 완료 전에 반드시 실행하고 결과를 확인한다.
- UI 테스트: `npm run test:ui` (Playwright가 5177/5176/4175 포트에 서버를 직접 띄운다. 이미 떠 있으면 충돌하므로 먼저 종료)
- 단일 테스트: `npx playwright test tests/<이름>.spec.ts`
- UI 점검: `npm run ui:audit` (5191 포트에 직접 서버를 띄움). 판정은 `ui-audit` 스킬과 `docs/development/mig-dot/design-criteria.md` 기준으로 한다

## 플러그인 활용 흐름

### 1. 새 기능·모듈 — superpowers
- 새 모듈이나 동작이 바뀌는 기능은 `superpowers:brainstorming`으로 요구사항을 먼저 정리한다. 오타·문구·한두 줄 수정은 생략한다.
- 여러 단계 작업은 `superpowers:writing-plans`로 계획을 쓰고, 계획은 `docs/meetings/`의 회의록 형식(배경·검토·결정·후속)과 맞춘다.
- 버그는 `superpowers:systematic-debugging`으로 원인을 확인한 뒤 고친다.
- "완료"라고 말하기 전에 `superpowers:verification-before-completion`: `npm run check` 통과, UI 변경이면 관련 Playwright 테스트까지 실행한다.
- TDD는 비즈니스 로직(저장·이월·권한 등)에 적용하고, 순수 시각 작업은 Playwright 확인으로 대신한다.

### 2. UI 작업 — frontend-design + playwright
- 새 화면·큰 UI 개편은 `frontend-design` 스킬로 방향을 잡는다. 기존 모듈의 시각 언어(공통 셸, Tailwind 토큰)와 어긋나지 않게 한다.
- UI를 바꾼 뒤에는 Playwright MCP로 `npm run dev:local` 서버를 열어 스냅샷/스크린샷으로 직접 확인한다. 데스크톱(1440px)과 모바일(400px) 두 폭을 본다.
- 회귀 방지가 필요한 흐름은 `tests/<모듈>.spec.ts`에 테스트로 남긴다.

### 3. 라이브러리 사용
- React 19, React Router 7, Tailwind 4, Supabase JS는 최근 버전에서 바뀐 부분이 많다. 확신이 없는 API는 `node_modules`의 타입 정의나 공식 문서로 확인한 뒤 작성한다. (context7 플러그인은 보류 중)

### 4. 글 다듬기 — unslop
- unslop은 영어·독일어 문장용이다. 한국어 문서(`docs/`)에는 쓰지 않고, 영어 README·커밋 메시지·영문 UI 문구에만 적용한다.

## 마무리 체크

1. `npm run check` 통과
2. UI 변경 시 Playwright로 확인 (필요하면 테스트 추가)
3. 동작이 바뀌었으면 `docs/documentations/<모듈>/` 갱신, 변경 결과는 `docs/updates/`에 기록
4. 새 모듈이면 `src/shell/modules.ts` 등록 + Supabase 마이그레이션에 모듈 ID 등록
