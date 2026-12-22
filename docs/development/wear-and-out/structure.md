# 웨어 앤 아웃 구조와 설정

사용 방법은 [웨어 앤 아웃 사용 안내](../../documentations/wear-and-out/overview.md)에 있다. 경로는 `/wear-and-out`이다.

## 마네킹 좌표

- 좌표와 틀 규칙은 `src/modules/wear-and-out/figure.ts`(`guides`, `frameBox`), 자동 배치는 `photo.ts`의 `autoFrame`에 있다.

## 저장

- 로그인한 계정의 옷장은 Supabase에 저장된다. 다른 기기에서도 같은 옷장이 보인다.
  - 옷장 데이터: `wear_and_out_wardrobes` 테이블에 계정당 한 행
  - 사진: 비공개 Storage 버킷 `wear-and-out`의 `<계정 ID>/<옷 ID>/` 폴더. 화면에는 24시간짜리 서명 URL로 보여 주고, 12시간마다 다시 받는다.
- 다른 기기나 탭에서 먼저 저장했으면 저장하지 않고 새로고침하라고 안내한다.
- 착용 기록은 당시의 옷을 복사해 둔다. 옷을 지워도 기록에 쓰인 사진은 남고, 어디에도 쓰이지 않게 된 사진 파일만 지운다.
- `npm run dev:local`(Supabase 없음)에서는 이 브라우저의 `localStorage`(`migdot:wear-and-out:v1:preview`)에 저장한다.

### 이전 기록 옮기기

클라우드 저장 이전에는 옷장이 브라우저 `localStorage`(`migdot:wear-and-out:v1:<계정 ID>`)에 있었다. 클라우드에 이 계정의 옷장이 아직 없을 때 처음 들어가면, 그 브라우저의 옷장과 사진을 자동으로 올린다. 브라우저의 원래 데이터는 백업으로 남겨 둔다. 다른 브라우저에 남은 옛 기록은 옮겨지지 않는다.

## 설정

Supabase SQL Editor에서 다음 마이그레이션을 순서대로 실행한다.

1. `supabase/migrations/202612030002_wear_and_out_access.sql` (모듈 등록, 이미 했으면 생략)
2. `supabase/migrations/202612130001_wear_and_out_wardrobes.sql` (테이블, 버킷, 정책)

## 검증

- `npm run test:access`: 테이블·사진 폴더의 계정 분리, 오래된 쓰기 거부, 권한 회수
- `npm run test:wear-store`: 기록 옮기기, 충돌, 사진 정리(가짜 Supabase)
- `npx playwright test tests/wear-and-out.spec.ts`: 로컬 미리보기 화면 흐름(위시리스트 포함)
