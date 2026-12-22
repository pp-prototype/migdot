# 항적 항해 사진: Safari·아이폰에서 올리기 실패 고침

- 변경일 2026-12-22 (Asia/Seoul)
- 대상 항적(`hangjeok`)
- 브랜치 `feature/hangjeok`

## 증상

사진을 고르면 "이 브라우저에서는 사진을 줄이지 못했어요"가 나오고 사진이 올라가지 않았다.

## 원인

사진은 올리기 전에 canvas로 긴 변 1600px로 다시 그려 WebP로 저장한다(`src/shared/lib/prepare-photo.ts`). Safari, 그리고 아이폰에서는 Chrome을 포함한 모든 브라우저가 Safari 엔진을 쓰는데, 이 엔진의 canvas는 WebP로 저장하지 못한다. WebP를 달라고 하면 PNG를 돌려주고, 코드는 이를 실패로 보고 멈췄다. Chrome으로 돌리는 기존 테스트에서는 이 경로가 드러나지 않았다.

## 변경 사항

- `preparePhoto`에 `jpegFallback` 선택지를 더했다. 켜면 WebP를 만들지 못하는 브라우저에서 JPEG(품질 0.82→0.7→0.55, 2MB 이하)로 줄인다. 투명한 PNG가 검게 나오지 않도록 흰 바탕에 그린다. 결과에 `type`이 붙는다.
- 항적은 이 선택지를 켜고, JPEG는 `<owner>/<uuid>.jpg`로 `image/jpeg`로 올린다.
- 마이그레이션 `202612220001_hangjeok_photos_jpeg.sql`: `hangjeok-photos` 버킷이 `image/jpeg`도 받는다. 용량 제한(2MB)과 본인 폴더 정책은 그대로다. **배포 전에 이 마이그레이션을 적용해야 한다.**
- 갈피 리뷰 사진은 같은 함수를 쓰지만 선택지를 켜지 않아 동작이 그대로다. 갈피는 DB가 `.webp` 경로만 받기 때문에, 같은 문제를 고치려면 따로 마이그레이션이 필요하다.

## 검증 결과

- `npm run check` 통과.
- `tests/hangjeok.spec.ts`, 갈피 테스트: 101개 통과. 새 테스트는 Chrome의 canvas가 Safari처럼 WebP 대신 PNG를 내게 만든 뒤 2400×1600 사진을 올린다. 사진이 1600×1067 JPEG로 올라가고, 투명한 부분은 흰색이 되는지 확인한다.
- 실제 아이폰과 Supabase에서는 아직 확인하지 않았다.
