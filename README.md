# happy_home

우리 집 웹앱 모음. 화면은 GitHub Pages, 데이터는 구글 시트 + Apps Script.

- 첫 화면(앱 목록): https://hyeongseok-lee.github.io/happy_home/

앱마다 **형제 폴더**에 두고 폴더마다 `manifest.webmanifest`를 둔다. 그래야 홈 화면에 앱으로 따로 설치된다.
한 앱의 폴더 안에 다른 앱을 넣으면(설치 범위 scope가 겹치면) 나중 것을 설치할 때 먼저 설치한 앱의 주소만 바뀐다.
첫 화면(`index.html`)은 링크만 있고 manifest가 없다.

## 용돈 한도 (allowance)
우빈·윤서의 월 지출 한도.

- 주소: https://hyeongseok-lee.github.io/happy_home/allowance/
- 샘플 모드(연습용 예시 기록): https://hyeongseok-lee.github.io/happy_home/allowance/?sample
- 한도 더하기·환불(부모 PIN 필요): 서버 코드는 `allowance/apps-script/Bonus.gs`. 넣는 방법은 파일 맨 위 설명 참고. PIN이 든 `Code.gs`는 저장소에 없다.
- 테스트: `node allowance/test/bonus.test.js`

## 공부 계획표 (study)
우빈의 학습 계획(오늘 할 일, 전체 로드맵). 자세한 구조와 배포 방법은 [study/README.md](study/README.md).

- 아이 화면: https://hyeongseok-lee.github.io/happy_home/study/kid/
- 부모 화면: https://hyeongseok-lee.github.io/happy_home/study/parent/
- 샘플 모드: https://hyeongseok-lee.github.io/happy_home/study/kid/?sample

## 용돈기입장 (yongdon)
- 주소: https://hyeongseok-lee.github.io/happy_home/yongdon/ ([yongdon/README.md](yongdon/README.md))

## 우빈이의 마블 노트 (marvel)
- 주소: https://hyeongseok-lee.github.io/happy_home/marvel/ ([marvel/README.md](marvel/README.md))

## 게임·만화 시간 기록 (playtime)
- 주소: https://hyeongseok-lee.github.io/happy_home/playtime/ ([playtime/README.md](playtime/README.md))
