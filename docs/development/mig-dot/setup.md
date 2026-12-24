# MIG DOT 개발 환경과 배포

사용 방법은 [MIG DOT 시작하기](../../documentations/mig-dot/getting-started.md)에 있습니다. 모듈 추가와 문서 작성 규칙은 [모듈 개발 안내](development.md)를 따릅니다.

## 개발 환경

Node.js 22.12 이상과 npm이 필요합니다. `.nvmrc`는 Node.js 22를 지정합니다.

```sh
nvm use
npm ci
npm run dev
```

터미널에 출력되는 로컬 주소를 엽니다. `npm run dev`는 프로젝트의 Supabase 설정을 읽습니다.

DB 연결 없이 화면을 확인할 때는 다음 명령을 실행합니다.

```sh
npm run dev:local
```

이 모드에서는 프로젝트에 Supabase 설정이 있어도 연결하지 않습니다. 익스큐셔너의 예시 근무와 마감, Habit Ninja의 예시 루틴과 실천 기록은 브라우저 메모리에 반영됩니다. 새로고침하거나 앱을 나가면 초기화됩니다. 권한이 필요한 앱은 로컬 체험에서 체험할 수 있는 앱만 표시됩니다.

Supabase 설정이 전혀 없는 일반 개발 서버는 안내와 함께 예시 체험으로 실행됩니다. 배포 빌드에서 보호 모듈을 이용하려면 공통 로그인 설정이 필요합니다.

## Supabase 연결

`.env.example`을 `.env.local`로 복사하고 프로젝트 URL 및 publishable key를 설정한 뒤 개발 서버를 재시작합니다. 이 키는 클라이언트에 포함되는 공개용 키입니다. secret key 또는 service_role key를 입력하지 않습니다.

공통 Google 로그인·모듈 접근 제한과 권한 SQL이 준비되어 있습니다. 실제 OAuth 공급자와 프로젝트 연결, 마이그레이션 적용 및 첫 운영자 지정은 저장소의 `supabase/README.md`를 따릅니다. 각 앱의 개인 기록은 그 모듈의 Supabase 마이그레이션을 적용한 환경에서 사용할 수 있습니다(예: 결심 출격 관제실은 `202611260001_resolve_launch_access.sql`).

설정이 전혀 없는 개발 서버는 예시 확인용 로컬 체험이며 실제 로그인이 아닙니다. 배포 빌드는 이 체험 권한을 사용하지 않고, 설정이 없으면 보호 모듈을 차단합니다. 부분/잘못된 설정도 체험으로 전환하지 않습니다.

## 문서 구성

| 폴더 | 문서 페이지 | 내용 |
|---|---|---|
| `docs/documentations/<모듈>/` | 문서 → 사용 안내, 앱 소개의 사용 안내(`/apps/<앱>/guide`) | 앱을 쓰는 사람이 읽는 안내. 첫 섹션은 '처음 5분' |
| `docs/development/<모듈>/` | 문서 → 개발 문서 | 설치, 설정, 테이블·함수, 코드 구조, 그림 제작 기준, 장애 기록 |
| `docs/meetings/` | 회의록 | 배경·검토·결정·후속 |
| `docs/updates/` | 개발업데이트 | 변경 결과 |

- 검색은 빌드에 포함된 Markdown 본문을 대상으로 브라우저에서 실행합니다. 문서 파일을 수정하면 개발 서버 또는 다음 빌드에 반영됩니다. 원시 HTML은 렌더링하지 않습니다.
- 허브는 문서 목록(제목·날짜·분류)만 `virtual:doc-index`로 받고, 본문은 문서 페이지와 사용 안내 페이지가 따로 불러옵니다.
- Markdown 문서는 빌드에 포함되므로 메뉴와 화면 접근을 제한해도 정적 원문까지 비공개가 되는 것은 아닙니다. 비밀 정보나 개인 데이터를 넣지 않습니다. 비공개 문서 제공은 별도 저장·배포 방식이 필요합니다.

## 앱 아이콘

앱마다 브라우저 탭 아이콘과 알림 아이콘이 따로 있습니다. 앱 목록 아이콘을 앱 색 타일에 얹은 모양이고, `node scripts/app-icons.mjs`로 `public/icons/`에 다시 만듭니다. 익스큐셔너는 캐릭터 아이콘을 씁니다.

## 검증 및 빌드

```sh
npm run check
npm run preview
```

`check`는 ESLint, TypeScript 검사, Vite 프로덕션 빌드를 실행합니다. `npm run test:access`는 임시 메모리 PostgreSQL에서 권한 SQL을 검증합니다. 빌드 결과는 `dist/`에 생성됩니다. GitHub Actions에서도 같은 검사를 실행합니다.

## 브라우저 검증

Google Chrome이 설치된 환경에서 `npm run test:ui`를 실행합니다. Playwright가 설정 없는 체험 서버 5177, 테스트 인증 서버 5176, 배포 빌드 서버 4175를 실행합니다. 기존 개발 서버를 켜 둔 경우 이 세 테스트 포트와 충돌하지 않게 합니다. 익스큐셔너 저장 테스트는 실제 마이그레이션을 실행한 로컬 PostgreSQL 엔진(PGlite)에 연결하며 원격 업무 기록을 변경하지 않습니다. 화면 확인용 캡처는 테스트가 아니라 `npm run ui:audit`으로 남깁니다(결과는 `temp/ui-audit/`).

## 배포 설정

Vercel이나 Cloudflare Pages에 Git 저장소를 연결할 때 빌드 명령은 `npm run build`, 출력 디렉터리는 `dist`, Node 버전은 `22`를 사용합니다. Supabase 사용 시 해당 환경 변수를 빌드 환경에 설정합니다. SPA 경로 처리는 Vercel의 `vercel.json`과 Cloudflare Pages의 `public/_redirects`에서 설정합니다.

## 문제 해결

- Node 버전 오류: `nvm use` 후 `npm ci`로 다시 설치합니다.
- Supabase 미설정 표시: `.env.local`의 두 값을 확인하고 서버를 재시작합니다.
- 문서가 보이지 않음: `docs/documentations/`, `docs/development/`, `docs/meetings/`, `docs/updates/` 아래 `.md` 파일인지 확인합니다.
- 의존성 설치 후 개발 서버에서 빈 화면과 `Outdated Optimize Dep` 오류가 발생하면 서버를 종료하고 `npm run dev -- --force`로 캐시를 갱신합니다.
