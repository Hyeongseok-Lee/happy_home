# 2026-12-12 앱마다 따로 설치되게 폴더 나누기 (PR)

## 한 일
- 마블 노트를 홈 화면에 설치하면 새 앱이 생기지 않고 이미 설치한 용돈 앱의 주소만 바뀌는 문제를 고쳤다.
- 원인: 용돈 한도 앱이 저장소 맨 위(`/happy_home/`)에 있어서 설치 범위(scope)가 `marvel/`, `study/`, `yongdon/`까지 덮었다. 공부 계획표도 같은 문제였다(아이 화면 `study/`가 부모 화면 `study/parent.html`을 품음).
- 앱을 모두 **형제 폴더**로 나눴다.
  - 용돈 한도: `/` → `allowance/` (`index.html`, `manifest.webmanifest`, `icons/` 옮김. 안의 경로는 상대 경로라 그대로)
  - 공부 계획표 아이 화면: `study/index.html` → `study/kid/index.html`
  - 공부 계획표 부모 화면: `study/parent.html` → `study/parent/index.html`, 매니페스트 `study/parent/manifest.webmanifest`(id·start_url을 `./`로)
  - 공용 파일(`style.css`, `plan.js`, `common.js`, `icons/`)은 `study/`에 그대로 두고 `../`로 읽는다.
- 맨 위 `index.html`은 manifest 없는 앱 목록 페이지(우리 집 앱)로 새로 만들었다.
- 예전 주소는 새 주소로 넘겨 준다: `/?sample` → `allowance/?sample`, `study/` → `study/kid/`, `study/parent.html` → `study/parent/` (검색어·#탭 유지).
- `README.md`, `study/README.md` 주소와 파일 표 갱신.
- 합치기 직전 main에 들어온 우빈이의 `playtime/`(형제 폴더라 겹치지 않음)을 PR 브랜치에 merge하고, 목록 페이지와 README에 게임·만화 시간 기록을 더했다.

## 정한 것과 이유
- localStorage는 주소 경로가 아니라 사이트(hyeongseok-lee.github.io) 단위라서 폴더를 옮겨도 저장된 PIN·탭 선택이 그대로 남는다.
- 구글 시트 주소(`CONFIG.API_URL`)는 바꾸지 않았다. Apps Script 다시 배포할 필요 없음.
- 용돈기입장 PNG 아이콘은 만들지 않았다. 아이콘 그림은 우빈이가 정하기로 한 미결 사항이라서.
- main에 바로 넣지 않고 PR(`pwa-separate-apps`)로 올렸다. 우빈이가 같은 저장소에서 작업 중이라.

## 테스트한 방법
- `node` 테스트 6개(study·marvel·yongdon) 통과.
- 로컬 서버(`/happy_home/` 경로)에서 Chromium(playwright)으로 모든 페이지 열기: 404 없음, 콘솔 오류 없음, 앱마다 manifest id·scope가 서로 겹치지 않는 형제 폴더인지 확인, 아이콘 200.
- 예전 주소 넘겨 주기, 아이↔부모 화면 링크(샘플 모드 유지), 목록 페이지 링크 클릭 확인.

## 남은 일
- [ ] PR 합치기 전에 우빈이 작업과 겹치는지 확인.
- [ ] 합친 뒤 폰·태블릿에서 예전에 설치한 앱(용돈, 공부 계획표)을 지우고 새 주소에서 다시 설치.
- [ ] 용돈기입장 아이콘 그림 정하고 PNG(32/180/192/512) 추가 (기존 미결).
