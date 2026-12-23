# 갈피 설정과 저장 구조

사용 방법은 [갈피 사용 안내](../../documentations/galpi/galpi.md)에 있습니다. 이 문서는 카카오 키 설정, 개발 서버, 서버 함수와 테이블을 다룹니다. 갈래 그림 기준은 [갈래 그림 제작 요청서](kind-illustrations.md)에 있습니다.

## 사진 검색

- 카카오 REST API 키는 브라우저에 보내지 않습니다.
  - 배포 환경에서는 Supabase Edge Function `galpi-photos`가 검색합니다. 로그인했고 갈피 권한이 있는 사람만 쓸 수 있습니다.
  - 개발 서버(`npm run dev`, `npm run dev:local`)에서는 `.env`의 `KAKAO_REST_API_KEY`를 읽는 개발용 프록시(`/__galpi/photos`)가 먼저 답합니다.
- 키가 없으면 사진 없이 갈래 그림만 나오고, 나머지 기능은 그대로 됩니다.

## 설정과 문제 해결

- **카카오 지도 키**: `.env`의 `VITE_KAKAO_MAP_APP_KEY`(JavaScript 키). 카카오 개발자 콘솔의 **해당 JavaScript 키 상세 화면**에 허용 도메인을 등록해야 합니다.
- **로컬 개발**: 카카오는 `localhost`와 `127.0.0.1`을 도메인으로 받지 않습니다. 그래서 hosts 파일에 `127.0.0.1 migdot.test`를 넣고, `.env`에 `DEV_HOST=migdot.test`를 둡니다. 그다음 `npm run dev`를 실행하고 `http://migdot.test:5173`으로 접속합니다. 이 주소를 카카오 콘솔과 Supabase Redirect URLs에도 등록해야 합니다.
- **"카카오 지도를 불러오지 못해 간이 지도로 보여드려요"**: 키가 없거나, 지금 주소가 등록되지 않았거나, 네트워크가 막힌 경우입니다. 이때는 위치를 단순한 점 지도로 보여주고, 저장·필터는 그대로 됩니다. 로컬 체험(`npm run dev:local`)에서 카카오를 쓸 수 없으면 예시 장소에서 검색합니다.
- **도로 경로 대신 직선이 나와요**: Edge Function `galpi-route`가 배포되어 있는지 확인합니다. 배포했는데도 "카카오가 길찾기를 거절했어요"가 나오면 카카오 개발자 콘솔에서 그 앱의 카카오모빌리티 길찾기(카카오내비) 사용 설정을 확인합니다. 개발 서버는 `.env`의 `KAKAO_REST_API_KEY`로 `/__galpi/route`가 대신 답합니다.
- **사진이 하나도 안 나와요**: 개발 서버라면 `.env`에 `KAKAO_REST_API_KEY`(카카오 앱의 REST API 키)를 넣고 서버를 다시 시작합니다. 배포 환경이라면 Edge Function `galpi-photos`가 배포되어 있고 비밀값 `KAKAO_REST_API_KEY`가 있는지 확인합니다.

## 테이블과 함수

- 코스는 `galpi_courses`, 들를 곳은 `galpi_course_stops`, 방문 기록은 `galpi_visits`, 후기는 `galpi_reviews`와 `galpi_course_reviews`에 저장합니다. 들를 곳 저장과 다녀옴 처리는 각각 데이터베이스 함수 하나(`galpi_save_course_stops`, `galpi_finish_course`, `galpi_reopen_course`)로 한 번에 처리합니다.
- 공유 요청은 `galpi_shares`에 보낸 사람, 받는 사람, 사본(JSON), 상태로 저장합니다. 보내기는 `galpi_share_send`, 받기는 `galpi_share_accept`가 처리하고, 보낸 사람과 받는 사람만 그 요청을 읽습니다.
- 함께 간 사람은 `galpi_visit_companions`에 방문마다 멤버(`user_id`) 또는 사람 태그(`tag_id`) 하나씩 저장합니다. 사람 태그를 지우면 방문에서도 빠집니다.
- 후기 사진의 정보(경로, 크기, 순서)는 `galpi_review_photos`에, 파일은 Storage `galpi-photos` 버킷의 `<우리 갈피 id>/<후기 id>/<임의 id>.webp`에 저장합니다.
- 고른 사진은 `galpi_places.photo_url`(원본)과 `photo_thumb`(카카오 썸네일)에 주소만 저장합니다. 둘 다 https 주소만 받습니다.
- 데이터는 Supabase의 `galpi_spaces`, `galpi_members`, `galpi_places`, `galpi_tags`, `galpi_place_tags`에 저장됩니다. 모든 행에는 갈피(스페이스) ID가 붙습니다.
- 읽고 쓰려면 **갈피 모듈 권한**과 **그 갈피의 멤버 자격**이 모두 있어야 합니다(RLS). 권한이 회수되면 멤버로 남아 있어도 아무것도 읽을 수 없습니다.
