# 웨어 앤 아웃 옷장의 Supabase 저장

- 변경일 2026-12-13 (Asia/Seoul)
- 대상 웨어 앤 아웃
- 결정: [저장소 Supabase 이전](../meetings/2026-12-13-wear-and-out-cloud-storage.md)

## 변경 사항

- 로그인한 계정의 옷장·착용 기록·조합·아바타 설정을 `wear_and_out_wardrobes` 테이블에 저장한다. 사진은 비공개 버킷 `wear-and-out`에 두고 옷장 데이터에는 경로만 남긴다.
- 클라우드에 옷장이 없으면, 이 브라우저에 있던 옷장과 사진을 처음 들어갈 때 자동으로 옮긴다. 브라우저의 원래 데이터는 지우지 않는다.
- 옷을 등록할 때 배경을 지우기 전 원본을 함께 저장한다. "배경 다듬기"는 원본에서 다시 시작한다.
- 다른 기기에서 먼저 저장한 경우 덮어쓰지 않고 새로고침을 안내한다.
- 어디에도 쓰이지 않게 된 사진 파일은 저장 뒤 지운다. 착용 기록에 남은 사진은 지우지 않는다.
- `npm run dev:local`은 계속 브라우저 저장을 쓴다.

## 적용 방법

Supabase SQL Editor에서 `supabase/migrations/202612130001_wear_and_out_wardrobes.sql`을 실행한다.

## 검증 결과

- `npm run test:access` 통과: 다른 계정의 옷장·사진 읽기/쓰기/삭제 차단, 오래된 revision 거부, 모듈 권한 회수 후 차단
- `npm run test:wear-store` 통과: 기록 옮기기(같은 사진은 한 번만 올림), 재방문 시 다시 옮기지 않음, 충돌, 사진 정리, 새 계정
- `tests/wear-and-out.spec.ts` 6개 통과
- `crypto.randomUUID`가 없는 환경(평문 http 개발 주소)에서 1440px·400px로 옷 등록과 배경 다듬기를 확인
- 실제 Supabase 프로젝트에서의 확인은 마이그레이션 적용 후 필요
