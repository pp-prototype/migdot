# 메타 월렛: 단말기를 에셋팩 그림으로 바꾸고 효과음 더하기

- 변경일 2026-12-30 (Asia/Seoul)
- 대상 메타 월렛 카드 단말기(`src/modules/meta-wallet/`), `public/meta-wallet/`, `scripts/meta-wallet-assets.mjs`
- 근거 [계획](../meetings/2026-12-30-meta-wallet-terminal-plan.md), [디자인](../development/meta-wallet/design.md)

## 변경 사항

- **에셋:** `node scripts/meta-wallet-assets.mjs <푼 폴더>`가 에셋팩(`art/meta-wallet/meta_wallet_asset_pack_v1.zip`, git에 올리지 않음)을 `public/meta-wallet/`로 옮긴다. 몸체 `shell`, 액정 `lcd`, 숫자판 `keybed`, 키캡 `keys/{ivory,red,yellow,green}-{up,down}`는 webp, 소리 4개는 wav다. 전체 약 196KB. 키캡 가장자리의 반투명 테두리는 스크립트가 지운다.
- **단말기 그림:** 몸체, 액정 홈, 숫자판 홈, 키캡을 9-slice `border-image`로 그려 액정 내용이 달라도 어떤 폭에서든 늘어난다. 몸체 바탕색 `#e2cdac`은 안쪽 여백 경계까지만 칠한다. 카드 높이를 96px에서 76px로 줄여 위쪽 홈에 걸친다. 비활성 액션 키는 회색 키캡에 잉크색 글자다.
- **효과음:** `sound.ts`. 숫자판과 액션 키 `key_click`, 카드 긁기 성공 `scan_confirm`, 종이 출력 `receipt_print`(500ms에 한 번까지), 단계 승인 `call_button`(승인 도장이 찍히는 때, 종이가 나온 뒤 350ms. 움직임 줄이기에서는 바로). 크기 0.35는 wav 파일에 미리 구워 넣었다(에셋 스크립트가 샘플을 0.35배로 줄여 쓴다. 아이폰은 `volume`을 무시한다). 카드 긁기 소리는 단말기가 긁기를 받아들였을 때만 난다. 잔액을 찍기 전에 긁어 거절되면 나지 않는다. 움직임 줄이기에서도 소리는 난다. 지원하는 브라우저(Safari 16.4 이상)에서는 오디오 세션을 `ambient`로 정해 무음 스위치를 따르고 사용자의 음악과 섞인다. 단말기 화면을 열 때 소리 파일 4개를 미리 불러둔다.
- **효과음 토글:** 헤더의 "효과음" 아이콘 버튼(`aria-pressed`). 기기마다 `localStorage['meta-wallet:sound']`에 저장하고 기본은 켜짐이다. 꺼도 숫자판 입력은 그대로 된다.
- 화면 흐름, 문구, 계산, 저장, DB는 바꾸지 않았다.

## 에셋 출처

사용자가 만든 에셋팩 `meta_wallet_asset_pack_v1`. 이번에 쓴 것은 단말기 몸체, 액정, 숫자판, 키캡 네 색, 소리 4개다. 컴퓨터 몸체, 영수증 프린터, 부팅음 등은 쓰지 않았다.

## 확인

- `npm run check` 통과
- Playwright 전체 350개 중 349개 통과. hub 런처 테스트 1개가 전체 실행에서 한 번 실패했으나 단독 실행에서는 통과(메타 월렛과 무관)
- 숫자판이 자기 키 소리를 내는지, 소리를 끈 숫자판이 입력을 받는지 테스트로 확인
- 확인하지 못함: 실제 아이폰의 소리 크기와 무음 스위치, 실제 휴대폰에서 카드 끌기

## 후속

- 기록 화면을 CRT 컴퓨터 안에 넣기(`computer_body.png`, `crt_boot.wav`)
- 잠긴 통장 인출 신고에 호출 버튼·지문 서랍 연출 쓰기
- 월말 결산을 별도 프린터(`receipt_printer.png`)로 뽑기
- 실제 아이폰에서 소리 크기와 무음 스위치 동작 확인
- 실제 아이폰에서 저장 뒤나 승인 도장의 소리가 안 나면 Web Audio(`AudioContext` + `GainNode`)로 바꾸기
