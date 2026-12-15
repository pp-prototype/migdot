# Wear & Out 1단계: 저장소 Supabase 이전

- 논의일 2026-12-13 (Asia/Seoul)
- 상태 구현 완료, 실제 프로젝트 적용 대기
- 이전 논의: [Wear & Out 전반 점검](2026-12-13-wear-and-out-review.md)

## 배경

옷장·착용 기록·조합·사진이 모두 브라우저 `localStorage`에 있다. 다른 기기에서 볼 수 없고, 약 5MB에서 저장이 막히고, 배경을 지우기 전 원본이 남지 않는다. 사용자가 Supabase 이전을 결정했다.

## 검토

- **테이블 구조.** 옷·기록·조합을 테이블로 나누는 방법과 옷장 전체를 JSON 한 행으로 두는 방법이 있다. exp=essay(`exp_essay_workspaces`)가 이미 "계정당 JSON 한 행 + revision으로 오래된 쓰기 거부" 방식을 쓴다. 혼자 쓰는 옷장은 수백 벌 규모라 한 행으로 충분하고, 위시리스트·치수처럼 앞으로 늘어날 필드를 마이그레이션 없이 넣을 수 있다. → 한 행을 택한다.
- **사진.** data URL을 JSON에 넣으면 행이 커진다. 사진은 비공개 Storage 버킷에 두고 JSON에는 경로만 남긴다.
- **사진 표시.** 비공개 버킷이라 서명 URL이 필요하다. 화면에서는 경로를 서명 URL로 바꿔 주는 컨텍스트를 둔다.
- **착용 기록의 사진.** 착용 기록은 당시 옷을 복사해 둔다. 옷을 지워도 기록 속 사진은 남아야 하므로, 사진 파일은 옷장과 기록 어디에서도 쓰지 않을 때만 지운다.
- **로컬 미리보기.** `npm run dev:local`과 Playwright 테스트는 Supabase 없이 돈다. 같은 저장 인터페이스의 `localStorage` 구현을 남긴다.

## 결정

1. 테이블 `wear_and_out_wardrobes(owner_id, revision, wardrobe jsonb)`. 정책은 본인 행 + `can_access_module('wear-and-out')`. 크기는 4MB 이하로 제한한다.
2. 비공개 버킷 `wear-and-out`. 경로는 `<사용자 ID>/<옷 ID>/<무작위>.webp`이고, 첫 폴더가 본인 ID일 때만 읽고 쓴다. 파일은 2MB 이하 이미지만 받는다.
3. JSON 안의 사진 값은 세 가지다: 앱에 포함된 그림(`/wear-and-out/...`), 클라우드 사진(`storage:<경로>`), 로컬 미리보기의 data URL.
4. 옷을 등록할 때 배경 제거본과 함께 원본(긴 변 640px)을 `originalPhoto`로 저장한다. "배경 다듬기"는 원본에서 다시 시작한다.
5. 처음 클라우드에 접속했을 때 행이 없고 이 계정의 `localStorage` 옷장이 있으면, 사진을 올리고 행을 만든다. `localStorage` 원본은 지우지 않고 백업으로 둔다.
6. 저장은 순서대로 한다. revision이 다르면(다른 기기에서 바뀜) 저장하지 않고 새로고침을 안내한다.

## 후속

- 구현: `store.ts`(저장 인터페이스, 로컬·클라우드 구현), 사진 경로 해석 컨텍스트, `Workspace`의 비동기 저장
- 마이그레이션 `202612130001_wear_and_out_wardrobes.sql`과 `supabase/tests/wear-and-out.sql`
- 사용자 작업: Supabase SQL Editor에서 마이그레이션 실행
- 문서: `docs/documentations/wear-and-out/`, `docs/updates/`
