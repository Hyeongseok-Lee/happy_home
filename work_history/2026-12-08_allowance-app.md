# 2026-12-08 용돈 한도 앱 — 첫 구축과 버그 수정

## 한 줄 요약
우빈·윤서의 월 지출 한도를 관리하는 웹앱을 만들었다. 화면은 GitHub Pages(`index.html`), 데이터 저장은 구글 시트 + Apps Script(`Code.gs`)로 한다. 배포 후 날짜 표시 버그를 고쳤고, 가족 PIN과 부모 PIN을 분리했다.

## 배경: 용돈 규칙 (현재 확정안)
- 용돈은 아이들이 각자 관리한다. 이 앱은 **지출 한도**만 관리하고, 용돈 잔액은 다루지 않는다.
- 매달 1일에 한 사람당 한도 30,000원이 생긴다. 쓰지 않은 한도는 이월되고, 최대 180,000원(6배)까지 쌓인다. 넘치는 금액은 소멸한다.
- 가불(다음 달 한도 당겨쓰기)은 없다. 남은 한도보다 비싼 건 살 수 없다.
- 배송비, 인앱결제, 구독료도 한도에 포함한다. 환불받으면 한도가 복원된다(180,000원 상한은 유지).
- 10만 원을 **넘는** 물건(배송비 포함)은 말한 날부터 14일 숙려 후 구매한다. 1일에 말하면 15일부터 살 수 있다.
- 학용품, 생필품 같은 필수품은 부모가 판단해서 사 준다(한도 미차감). "없어도 되지 않아?"에 합리적으로 답하지 못하면 사 주지 않는다. "예뻐서", "갖고 싶어서"는 이유가 안 된다.
- 품목은 "가능"과 "금지" 목록으로 나누고, 목록에 없는 건 상의 후 결정해서 문서에 적는다. 말로만 정한 건 규칙이 아니다.
- 규칙을 어기면 그 금액만큼 한도를 차감한다.
- 규칙 원문(아이용 문서): Claude Docs "우리집 온라인 용돈 규칙" — https://claude.ai/artifact/XWLUV8BSsZj3mZT1Cp2nya

## 구성
| 파일/위치 | 역할 |
| --- | --- |
| `index.html` (이 저장소, GitHub Pages) | 화면 전부. 한도 계산은 클라이언트 JS에서 한다 |
| `Code.gs` (구글 시트의 Apps Script, **저장소에 올리지 않음**) | 시트 읽기·쓰기 API. PIN 확인 |
| 구글 시트 탭 `사용내역` | `id, date, kid, item, amount, type, memo, createdAt` — type: `사용`/`환불`/`벌칙` |
| 구글 시트 탭 `숙려목록` | `id, kid, item, price, reason, askedDate, status, createdAt` — status: `기다리는중`/`샀음`/`안삼` |

- 저장소는 Public이다. `index.html`에는 Apps Script URL이 들어 있지만 PIN은 없다. **PIN이 든 `Code.gs`는 커밋하지 않는다.**
- 통신은 `fetch(API_URL, {method:'POST', body: JSON})` 하나로 한다. Content-Type을 지정하지 않아서(text/plain) CORS preflight가 생기지 않는다. 액션은 `list`/`add`/`update`/`delete`다.

## 핵심 로직 (`index.html`의 `compute()`)
- `START_MONTH`(현재 `2026-12`)부터 이번 달까지 한 달씩 돈다.
  1. 매달 1일: `bal = min(bal + 30000, 180000)`
  2. 그 달 기록을 날짜 → `createdAt` 순으로 반영한다. `사용`·`벌칙`은 빼고, `환불`은 더한 뒤 `min(…, 180000)`
- 오늘 날짜는 기기 시간대와 상관없이 `Asia/Seoul` 기준이다(`Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Seoul'})`).
- 저장 차단 조건: 남은 한도 초과, 미래 날짜, `START_MONTH` 이전 날짜, 10만 원 초과인데 14일이 지난 숙려 항목이 없음.
- 설정값은 `index.html` 위쪽 `CONFIG`에 있다(`API_URL`, `START_MONTH`, `MONTHLY`, `CAP`, `THINK_OVER`, `THINK_DAYS`, `KIDS`). `API_URL`이 비면 localStorage 체험 모드로 동작한다.

## PIN 모델
- **가족 PIN** (`Code.gs`의 `PIN`): 보기, 기록 추가, 숙려 상태 변경(`샀음`/`안삼`만). 기기 localStorage `allowance-pin`에 저장한다.
- **부모 PIN** (`Code.gs`의 `ADMIN_PIN`): 기록 삭제. 저장하지 않고 매번 묻는다. 서버에서 `body.adminPin`을 확인한다.
- 서버 에러 코드: `PIN`, `ADMIN_PIN`, `NOT_ALLOWED`, `BAD_*`.

## 오늘 한 일
1. `index.html`과 `Code.gs`를 처음 작성했고, 사용자가 GitHub Pages와 Apps Script로 배포했다.
2. 버그 수정: 숙려 목록에 `D-NaN`이 뜨고, 기록 날짜가 `ec 08 2026 00:00:00 GMT+0900 (한국 표준시)`로 표시됐다.
   - 원인: 시트가 `yyyy-MM-dd` 글자를 Date로 자동 변환했다. 서버의 `v instanceof Date` 판별이 실패해서 `String(Date)`가 그대로 전달됐다. 화면은 이걸 `slice(5)`로 잘라 썼다.
   - 서버 수정: `Object.prototype.toString.call(v) === '[object Date]'`로 판별해서 `yyyy-MM-dd`로 내보낸다. 날짜 칸은 `'` 접두어를 붙여 글자로 저장한다.
   - 화면 수정: `normDate()`로 어떤 형식이든 KST `yyyy-MM-dd`로 정규화한다. 표시는 `showDate()`로 "12월 8일" 형식이다.
3. 가족 PIN과 부모 PIN을 분리했다(위 PIN 모델).
4. 테스트: Playwright에서 가짜 API로 확인했다. 긴 Date 문자열 정규화, D-14 표시, 틀린 부모 PIN은 거부, 맞는 PIN은 삭제, America/New_York 시간대에서도 한국 날짜가 나오는 것까지 확인했다.

## 배포 방법 (반복 작업)
- `index.html`: 이 저장소에 commit 후 push하면 1~2분 뒤 Pages에 반영된다.
- `Code.gs`: Apps Script 편집기에서 교체한 뒤 **배포 → 배포 관리 → 수정 → 새 버전**으로 배포한다. URL이 유지된다. "새 배포"를 누르면 URL이 바뀌니 하지 않는다.
- `setup()`은 시트 탭을 만드는 함수다. 처음에 한 번만 실행한다.

## 남은 일 / 미결 사항
- [ ] 2026-12-08 수정본 반영 확인: `Code.gs` 새 버전 배포(PIN/ADMIN_PIN 설정), `index.html` push.
- [ ] 오프라인(현금) 구매도 한도에 포함하는지 결정해야 한다. 포함하면 문서 제목의 "온라인"을 빼고 앱 규칙 요약을 고친다.
- [ ] 180,000원을 넘는 금액은 지금 "소멸"로 되어 있다. 저금통으로 옮기는 대안을 검토 중이다(문서에 코멘트로 남김).
- [ ] 품목 리뷰(사용자와 하나씩): "살 수 있는 것" 5종(장난감, 수집품, 책, 꾸미기, 그리기·만들기 재료)의 예시, 부모가 안 사 준 물건을 용돈으로 사는 것을 허용할지, 중고거래·해외 직구 금지, 게임 아이템·앱 결제·구독을 "먼저 이야기하기"로 둘지.
- [ ] 아이디어(미착수): 숙려 항목 수정, 부모 전용 `벌칙` 입력 제한, 월별 내역 보기.
