---
name: ui-audit
description: Audit MIG DOT's hub and apps against the project's own design criteria (docs/development/mig-dot/design-criteria.md), not generic taste. Captures every app at 1440/400, measures defects, judges sameness/philosophy/smoothness with evidence, puts decisions to the developer, then fixes. Use when asked to 점검/audit/review the UI, check whether apps look alike or feel unpolished, or before and after a design change.
---

# MIG DOT UI 점검

순서: **측정 → 확인 → 판정 → 결정 → 실행 → 재측정.** 동의하려고 점검하지 않는다. 증거가 개발자의 전제와 다르면 그렇다고 말한다.

## 1. 기준 읽기

`docs/development/mig-dot/philosophy.md`(철학서), `docs/development/mig-dot/design-criteria.md`(감각 기준서), 점검할 앱의 `docs/development/<앱 id>/service-card.md`를 읽는다. 판정 근거는 기준서 문항(B1~B2, S1~S7), 철학서 원칙(원칙 1~11), 카드 항목뿐이다. 카드가 없는 앱의 S2·S5·S6·S7은 "기준 공백: 카드 없음"으로 보고한다. 일반적인 "좋은 디자인" 취향으로 판정하지 않는다. unslop이나 frontend-design 같은 일반 스킬은 결과를 서로 비슷하게 만드는 쪽으로 끈다. 이 점검에서는 그 스킬들을 판정에 쓰지 않는다.

## 2. 측정

```sh
npm run ui:audit                       # 전체 (5191 포트에 local-preview를 직접 띄우고 끈다)
npm run ui:audit -- --only galpi,hub   # 일부
```

결과는 `temp/ui-audit/<시각>/`에 남는다. `report.md`(자동 후보, 첫 화면 순서 묶음, 앱 안 일관성, 체험 안내), `contact-desktop.png`, `contact-mobile.png`, `shots/`.

## 3. 확인 (자동 후보 → 결함, 의도, 오탐)

`report.md`의 후보를 하나씩 해당 `shots/` 화면이나 코드로 확인한다. 알려진 오탐은 다음과 같다.
- 버튼 대비: 비활성 버튼이나 일부러 흐리게 둔 미래 요일. 코드에서 `disabled` 여부를 본다.
- 단어 중간 줄바꿈: 측정은 14자 이하 레이블이 단어 중간에서 끊긴 것만 잡는다. 공백에서 나뉜 줄바꿈은 잡지 않는다. 긴 설명 줄의 단어 중간 끊김(예: "스트레 / 이트")은 화면으로 직접 본다.
- 런처 가림: 측정은 페이지 끝(런처를 보이게 한 채)과 스크롤 없는 화면만 결함 후보로 잡는다. 첫 화면에서만 겹치는 것은 "관찰"에 따로 적는다. 스크롤하면 런처가 숨기 때문이다.
- 런처 가림: 데스크톱에서 런처가 빈 여백 위에 있으면 문제가 아니다.

## 4. 판정

비교 시트 두 장을 먼저 보고, 다음 순서로 판단 항목을 판정한다.
0. **S7 설득:** 앱마다 ① 내러티브 → ② 시스템 디자인 → ③ 시각 언어 → ④ 다듬기를 순서대로 본다. 막힌 단계에서 멈추고 뒤 단계는 "보류"로 적는다. 앱별로 "어디까지 설득되었는지"를 한 줄로 쓰고 근거 화면을 붙인다. 앞 단계가 막힌 앱의 다듬기 결함(S1 보통)은 고칠 목록이 아니라 그 앱의 재설계 항목으로 넘긴다.
1. **S3 비슷함:** 첫 화면 순서 묶음과 비교 시트. 색만 다르고 구조가 같은 앱을 묶는다.
2. **S2 독특함:** 이름을 가린다고 생각하고 맞힐 수 있는지 본다. 그 근거가 카드의 은유 = 동작, 지시자에서 나오는지도 본다.
3. **S4:** 허브 데스크톱·모바일 첫 화면.
4. **S5·S6:** 카드의 손맛 있는 순간과 1분 바닥이 화면에 실제로 있는지, 철학서의 원칙과 "피할 것"을 어기는 곳이 없는지 본다.

판정 결과에는 근거 화면 경로와 문항 번호를 붙인다. 기준서가 다루지 않는 문제는 "기준 공백"으로 올리고 직접 정하지 않는다.

## 5. 보고와 결정

개발자에게 한국어로 보고한다.
- **결함** 표(심각 → 보통): 화면, 폭, 무엇이, 근거
- **설득 표**(S7): 앱, 설득된 단계(①~④), 막힌 단계와 근거
- **관찰**: S2~S6 판정. 개발자의 전제와 다르면 그 점을 분명히 쓴다.
- **결정 필요** 2~4개: AskUserQuestion으로 묻는다. 권장안을 첫 번째에 두고, 질문만 읽어도 맥락이 통하게 쓴다.

결정을 받으면 `docs/meetings/<날짜>-ui-audit-<범위>.md`를 회의록 형식(배경, 점검 결과, 결정, 후속)으로 남긴다. 기준서를 바꾸는 결정이면 기준서 버전을 올린다.

## 6. 실행과 재측정

- 결정된 것만 고친다. 고친 앱은 `npm run ui:audit -- --only <id,...>`로 다시 재고, 후보가 사라졌는지 확인한다.
- `npm run check`를 실행하고, 고친 앱의 `tests/<모듈>.spec.ts`도 실행한다(`npx playwright test tests/<이름>.spec.ts`).
- 변경 결과는 `docs/updates/`에 기록한다.
