# 갈피 제품 설계

- 논의일 2026-12-07 (Asia/Seoul)
- 상태 설계 확정 · 1차 구현 완료(2026-12-07) · 원격 마이그레이션 적용 대기
- 결과: [1차 구현 계획](2026-12-07-galpi-v1-plan.md) · [개발 업데이트](../updates/2026-12-07-galpi-v1.md)
- 참고: [곰찌의 맛집 도장깨기](https://bakki47.github.io/matjip/) (정적 HTML + Firebase)

**목표:** 함께 다닐 장소를 지도에서 검색해 공유 스페이스에 모으고, 다녀온 곳에는 리뷰와 실제 사진을 남기며, 장소를 엮어 데이트 계획을 세우고 다녀온 뒤 돌아본다.

## 배경

참고 앱은 광주·전남·전북의 짬뽕·국밥·돈까스 가게 133곳을 HTML 안에 하드코딩하고, 미리 그려 둔 SVG 시군구 지도 위에 도장을 찍는다. 두 사람이 Firebase Auth(아이디 + 비밀번호)로 로그인해 Firestore 문서 하나를 실시간으로 함께 쓴다.

한계는 다음과 같다.

- 가게를 추가하려면 코드를 고쳐야 한다. 검색해서 넣는 흐름이 없다.
- 지도가 호남 고정 SVG라 다른 지역으로 넓힐 수 없다.
- 분류가 음식 세 종류로 고정되어 있고, 필터는 이름 검색뿐이다.
- 기록은 날짜와 한 줄 메모뿐이다. 사진, 평점, 일정 계획이 없다.
- 회원 UID가 설정 파일과 규칙 파일에 하드코딩되어 있어 사람을 바꾸거나 늘릴 수 없다.

## 사용자 결정 (2026-12-07)

| 항목 | 결정 |
|---|---|
| 지도·검색 | **카카오맵 JS SDK + `services` 라이브러리(장소 키워드 검색)** |
| 공유 범위 | **공유 스페이스**: 스페이스를 만들고 MIG DOT 회원을 초대해 함께 쓴다 |
| 기존 데이터 | **가게 목록(133곳)만 가져온다.** Firebase 방문 기록은 옮기지 않는다 |
| 진행 방식 | **3단계로 나눠 만든다.** 단계마다 검증 후 커밋 |

## 이름과 용어 (사용자 결정, 2026-12-07)

- 화면 이름 **갈피**, 모듈 ID `galpi`, 경로 `/galpi`
- 뜻: "**갈**까?" 싶은 곳을 책**갈피**처럼 꽂아 둔다. 어디 갈지 '갈피를 잡는다'는 뜻도 함께 담는다. 이름은 당근·무신사처럼 일상어에 뜻을 하나 더 얹는 방식으로 정했다.
- 슬로건(제안): "갈까? 싶으면 갈피에 꽂아 두세요."
- **자체 용어**: 저장한 장소 하나하나가 갈피다. 갈피는 세 갈래로 나눈다.

| 용어 | 뜻 | 카카오 카테고리 그룹 기본 매핑 |
|---|---|---|
| **맛갈피** | 먹고 마시는 곳 | `FD6` 음식점, `CE7` 카페 |
| **볼갈피** | 보러 가는 곳 | `AT4` 관광명소, `CT1` 문화시설 |
| **놀갈피** | 놀고 즐기는 곳 | 그 밖의 모든 것(그룹 코드 없음 포함: 방탈출, 공방, 볼링 등) |

- 담을 때는 위 매핑에 따라 갈래를 자동으로 고르고, 사용자가 바꿀 수 있다. 저장 컬럼은 `kind` (`mat` · `bol` · `nol`).
- 그 밖의 화면 용어(제안): 장소 담기 → **"갈피 꽂기"**, 스페이스 → **"우리 갈피"**(이름은 스페이스마다 정함)

## 검토와 결정

### 1. 지도와 장소 검색 (카카오)

- `//dapi.kakao.com/v2/maps/sdk.js?appkey=…&libraries=services&autoload=false`를 필요할 때만 동적으로 불러온다. 키는 `VITE_KAKAO_MAP_APP_KEY`(JavaScript 키)에 둔다. JavaScript 키는 원래 브라우저에 노출되는 값이며, 카카오 개발자 콘솔에 **허용 도메인**(배포 도메인, `localhost:5173` 등)을 등록해 보호한다. REST 키는 쓰지 않으므로 Edge Function이 필요 없다.
- 검색은 `kakao.maps.services.Places.keywordSearch`를 쓴다. 지도 중심을 기준으로 검색하는 옵션과 전국 검색을 함께 둔다. 결과마다 이름, 카테고리(`음식점 > 한식 > 국밥`), 지번·도로명 주소, 전화, 좌표, 카카오 장소 링크를 보여준다.
- 결과를 누르면 상세 시트에서 내용을 확인하고 **스페이스에 담기**로 저장한다. 같은 스페이스에 같은 `kakao_place_id`는 한 번만 저장된다(DB 유니크 제약).
- 카카오는 사진과 평점을 API로 주지 않는다. 사진은 우리가 직접 올린 것만 쓰고, 그 밖의 정보는 "카카오맵에서 보기" 링크로 연결한다.
- 키가 없을 때(`dev:local`, 테스트)는 지도 대신 목록과 안내 문구를 보여주고, 검색은 예시 결과로 대신한다. 이 상태에서도 Playwright 테스트가 돌아가야 한다.

### 2. 공유 스페이스와 권한 (Firebase → MIG DOT 리팩토링)

| 참고 앱 | MIG DOT |
|---|---|
| Firebase Auth, 아이디 + `@matjip.example.com` | 공통 `AuthProvider`(Supabase Auth) 그대로 사용 |
| `firestore.rules`에 UID 두 개 하드코딩 | `can_access_module('galpi')` **그리고** 스페이스 멤버 여부를 RLS로 확인 |
| `firebase-config.js`의 UID → 이름 매핑 | `galpi_members.display_name` |
| Firestore 실시간 스냅샷 | Supabase Realtime `postgres_changes`(스페이스 단위 구독) |
| localStorage 캐시 + 디바운스 쓰기 | 낙관적 갱신 후 저장. 실패하면 되돌리고 알림 |

- 스페이스에 들어가려면 두 가지가 모두 필요하다. ① owner가 관리 화면에서 `galpi` 모듈 권한을 준 MIG DOT 회원이고 ② 스페이스 멤버여야 한다.
- 초대는 owner 역할의 스페이스 멤버가 이메일로 한다. `galpi_invite(space_id, email)` RPC(security definer)가 `auth.users`에서 회원을 찾아 추가한다. 회원이 아니거나 모듈 권한이 없으면 이유를 알려준다. 초대 링크나 토큰은 1차에 두지 않는다.
- 멤버 판정은 `app_private.is_galpi_member(space_id)`(security definer, `search_path = ''`) 하나로 모아 모든 정책에서 쓴다. 정책에서 멤버 테이블을 직접 조회하면 RLS가 재귀하기 때문이다.

### 3. 탭과 필터

맨 위에 갈래 선택(**전체 · 맛갈피 · 볼갈피 · 놀갈피**)을 두고, 그 아래 대주제 탭 **지역 · 카테고리 · 사람** 세 개를 둔다. 탭 아래 상세 칩으로 좁히고, 모든 탭에 공통 필터를 함께 쓴다. 갈래 선택과 탭은 서로 독립이라 "맛갈피 × 지역 × 광산구"처럼 조합된다.

| 대주제 | 상세 칩의 출처 |
|---|---|
| 지역 | 카카오 주소에서 뽑은 시도 → 시군구 (자동) |
| 카테고리 | 카카오 카테고리 2단계(한식, 카페, 박물관 등, 자동) + 스페이스에서 만든 카테고리 태그(예: 짬뽕, 국밥). 선택한 갈래에 속한 칩만 보여준다 |
| 사람 | 스페이스 멤버(누가 담았나, 누가 다녀왔나) + 함께 간 사람 태그(예: 대학 친구들) |

- **상세 필터 데이터를 사용자가 추가할 수 있다.** 스페이스마다 태그(`facet`: category · person · custom)를 만들고 장소에 여러 개를 붙인다. 자동 칩(지역, 카카오 카테고리)과 사용자 태그를 같은 칩 줄에 보여준다.
- 공통 필터: 상태(가고 싶음 / 다녀옴), 평균 평점 이상, 사진 있음, 이름·메모 검색.
- 필터 상태는 URL 쿼리(`?kind=mat&tab=region&chip=광주 광산구&status=visited`)에 둔다. 새로고침하거나 공유해도 같은 화면이 나온다.
- 지도 마커는 현재 필터를 그대로 따른다. 다녀온 곳은 채운 원, 가고 싶은 곳은 빈 원으로 그린다. 참고 앱의 도장 표현을 이어받는 것이다.

### 4. 방문, 리뷰, 사진

- 장소 하나에 **방문**을 여러 번 기록한다(날짜). 방문마다 멤버가 각자 **리뷰** 한 개를 쓴다(평점 1–5, 본문, 사진 최대 10장).
- 장소 상태는 저장하지 않고 계산한다. 방문이 하나라도 있으면 "다녀옴"이다.
- 사진은 Supabase Storage의 비공개 버킷 `galpi-photos`에 `{space_id}/{review_id}/{uuid}.webp` 경로로 올린다. 브라우저에서 긴 변 1600px WebP로 줄이고, 이때 EXIF(위치 정보 포함)가 빠진다. 화면에는 signed URL로 보여준다.
- Storage 정책은 경로 첫 부분의 `space_id`로 멤버 여부를 확인한다. 지우기는 작성자만 할 수 있다. MIG DOT에서 Storage를 쓰는 것은 처음이므로 마이그레이션과 문서에 버킷 설정을 함께 남긴다.

### 5. 데이트 계획

- **계획**: 제목, 날짜, 상태(구상 중 / 확정 / 다녀옴 / 취소), 메모.
- **코스**: 스페이스에 담은 장소를 순서대로 놓고, 장소마다 예정 시각과 메모를 단다. 드래그 또는 위아래 버튼으로 순서를 바꾼다. 지도에는 번호 마커를 놓고 선으로 잇는다.
- 계획을 "다녀옴"으로 바꾸면 코스의 장소마다 그 날짜로 방문을 만들지 묻는다. 그러면 장소 리뷰로 바로 이어진다.
- **계획 리뷰**: 멤버가 각자 계획 전체에 평점과 소감을 남긴다(사진은 장소 리뷰의 사진을 모아서 보여준다).
- 생성·수정·삭제는 멤버 누구나 할 수 있다. 삭제는 한 번 더 확인한다.

### 6. 데이터 모델 (초안)

```
galpi_spaces(id, name, created_by, created_at)
galpi_members(space_id, user_id, role owner|member, display_name, joined_at)
galpi_places(id, space_id, kakao_place_id?, name, kind mat|bol|nol, kakao_category, category_group,
            address, road_address, phone, lat, lng, kakao_url,
            region_sido, region_sigungu, note, source kakao|legacy|manual,
            created_by, created_at)              unique(space_id, kakao_place_id)
galpi_tags(id, space_id, facet category|person|custom, label)  unique(space_id, facet, label)
galpi_place_tags(place_id, tag_id)
galpi_visits(id, place_id, space_id, visited_on, plan_id?, created_by)
galpi_reviews(id, visit_id, space_id, author_id, rating, body, created_at, updated_at)
                                                  unique(visit_id, author_id)
galpi_review_photos(id, review_id, space_id, storage_path, width, height, position)
galpi_plans(id, space_id, title, plan_date?, status, memo, created_by, updated_at)
galpi_plan_stops(id, plan_id, space_id, place_id, position, start_time?, memo)
galpi_plan_reviews(plan_id, author_id, space_id, rating, body)  pk(plan_id, author_id)
```

- 이 모듈은 기존 모듈의 "사용자별 jsonb 한 행 + revision" 방식을 쓰지 않는다. **여러 사람이 동시에 쓰고, 사진 행과 연결되므로 정규화한 테이블**로 둔다. 하위 테이블에도 `space_id`를 중복해서 두어, RLS가 조인 없이 멤버 여부를 바로 확인하게 한다. 부모와 `space_id`가 일치하는지는 복합 FK로 보장한다.
- 모든 정책: `can_access_module('galpi') and app_private.is_galpi_member(space_id)`. 리뷰·사진·계획 리뷰의 수정과 삭제는 작성자만 할 수 있다.

### 7. 기존 가게 133곳 가져오기 (초안의 82곳은 잘못 센 수)

- 참고 앱의 `PAGES`를 스크립트로 한 번 추출해 `src/modules/galpi/legacy/matjip-shops.json`으로 둔다. 각 항목에는 이름, 도시, 좌표, 소개, 영업시간, 음식 종류를 담는다.
- 스페이스 설정에 **"맛집 도장깨기 목록 가져오기"** 버튼을 둔다. 장소는 모두 맛갈피(`kind = mat`), `source = legacy`로 넣는다. 음식 종류(짬뽕·국밥·돈까스)는 카테고리 태그로, 소개와 영업시간은 메모로 옮긴다. 다시 눌러도 중복되지 않게 이름과 좌표로 확인한다.
- `kakao_place_id`는 비워 둔다. 상세 화면의 **"카카오 장소와 연결"**에서 이름으로 검색해 하나를 고르면 연결된다.

## 단계별 범위

| 단계 | 범위 | 완료 기준 |
|---|---|---|
| **1차** | 모듈 등록, 마이그레이션(스페이스·멤버·장소·태그), 스페이스 만들기와 초대, 카카오 지도, 검색 후 담기, 지역·카테고리·사람 탭과 필터, 사용자 태그, 133곳 가져오기, Realtime 동기화, 키 없는 미리보기 | `npm run check` 통과, RLS 테스트(비멤버·권한 없는 회원 차단), Playwright로 검색·담기·필터 흐름, 1440px와 400px 화면 확인 |
| **2차** | 방문, 리뷰(평점·본문), 사진 업로드(Storage 버킷과 정책, 리사이즈), 사진 있음·평점 필터 | 사진 업로드·조회·삭제 권한 테스트, Playwright |
| **3차** | 계획 CRUD, 코스 순서 편집과 지도 경로, 다녀옴으로 바꿀 때 방문 만들기, 계획 리뷰 | 계획 흐름 Playwright, 문서·업데이트 기록 |

TDD 대상은 필터 계산, 주소 → 지역 파싱, 카카오 응답 → 장소 변환, 가져오기 중복 판정, 코스 순서 변경, RLS다. 지도 시각 요소는 Playwright 스크린샷으로 확인한다.

## 보류·후속

- 카카오 개발자 앱 생성과 JavaScript 키 발급, 허용 도메인 등록 (**사용자 작업**)
- 원격 Supabase에 마이그레이션 적용, owner가 파트너에게 `galpi` 모듈 권한 부여 (**사용자 작업**)
- 초대 링크, 사진 대표 지정, 길찾기 연동, 계획 공유 링크는 3차 이후 검토
- Firebase 방문 기록 이관은 하지 않기로 했다. 필요해지면 참고 앱의 inbox JSON 형식을 읽는 가져오기를 추가한다
