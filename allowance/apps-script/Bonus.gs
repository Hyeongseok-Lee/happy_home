/**
 * 용돈 한도 — 한도 더하기 (Apps Script에 Code.gs와 나란히 넣는 파일)
 *
 * PIN은 여기 적지 않는다. Code.gs에 있는 ADMIN_PIN(부모 PIN)을 그대로 쓴다. 그래서 저장소에 올려도 된다.
 *
 * 넣는 방법
 *   1. Code.gs에서 function doPost(e) 를 function doPostBase_(e) 로 이름만 바꾼다.
 *   2. Apps Script 편집기에서 새 스크립트 파일 Bonus를 만들고 이 내용을 통째로 붙여 넣는다.
 *   3. 배포 → 배포 관리 → 수정 → 새 버전. ("새 배포"는 주소가 바뀌므로 누르지 않는다)
 *
 * 하는 일
 *   - addBonus: 부모 PIN이 맞을 때만 '사용내역' 탭에 type '추가' 한 줄을 적는다.
 *   - 보통 기록(add)으로 '추가'를 몰래 넣는 것은 막는다.
 *   - 환불(add, type '환불')도 한도를 늘리므로 부모 PIN이 맞을 때만 예전 코드로 넘긴다.
 *   - 금액이 0보다 크지 않은 기록은 막는다(마이너스 금액으로 한도를 늘리지 못하게).
 *   - 나머지 요청은 모두 예전 doPost(doPostBase_)로 넘긴다.
 */

const BONUS_TYPE = '추가';
const REFUND_TYPE = '환불';
const BONUS_TAB = '사용내역';
const BONUS_KIDS = ['우빈', '윤서'];
const BONUS_MAX = 10000000;

function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return bonusOut_({ ok: false, error: 'BAD_JSON' }); }
  if (body && body.action === 'addBonus') return addBonus_(body);
  const row = (body && body.row) || {}, patch = (body && body.patch) || {};
  const rowType = String(row.type).trim(), patchType = String(patch.type).trim();
  if (rowType === BONUS_TYPE || patchType === BONUS_TYPE || patchType === REFUND_TYPE) return bonusOut_({ ok: false, error: 'NOT_ALLOWED' });
  if (row.amount !== undefined && !(Number(row.amount) > 0)) return bonusOut_({ ok: false, error: 'BAD_AMOUNT' });
  if (rowType === REFUND_TYPE) {
    const err = adminError_(body);
    if (err) return bonusOut_({ ok: false, error: err });
  }
  return doPostBase_(e);
}

// 부모 PIN이 맞으면 null
function adminError_(body) {
  const admin = typeof ADMIN_PIN === 'undefined' ? '' : String(ADMIN_PIN);
  if (!admin) return 'NO_SETUP';
  return String(body.adminPin || '') === admin ? null : 'ADMIN_PIN';
}

function bonusOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function addBonus_(body) {
  // 가족 PIN은 예전 코드가 확인한다. 틀리면 아무것도 적지 않고 그 답을 그대로 돌려준다
  const listReq = { postData: { contents: JSON.stringify({ action: 'list', pin: body.pin }) } };
  const before = doPostBase_(listReq);
  if (!JSON.parse(before.getContent()).ok) return before;

  const adminErr = adminError_(body);
  if (adminErr) return bonusOut_({ ok: false, error: adminErr });

  const src = body.row || {};
  const text = function (v, n) { return String(v == null ? '' : v).replace(/[\r\n\t]/g, ' ').trim().slice(0, n); };
  const amount = Number(src.amount);
  const date = String(src.date || '');
  const item = text(src.item, 60);
  const today = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd');
  if (BONUS_KIDS.indexOf(src.kid) < 0 || !item) return bonusOut_({ ok: false, error: 'BAD_ROW' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) return bonusOut_({ ok: false, error: 'BAD_DATE' });
  if (Math.floor(amount) !== amount || !(amount > 0 && amount <= BONUS_MAX)) return bonusOut_({ ok: false, error: 'BAD_AMOUNT' });

  const id = Utilities.getUuid();
  // 글자 앞의 ' 는 시트가 날짜·수식으로 바꾸지 않게 하는 표시 (시트 값에는 안 남는다)
  const row = {
    id: "'" + id, date: "'" + date, kid: src.kid, item: "'" + item, amount: amount,
    type: BONUS_TYPE, memo: "'" + text(src.memo, 100), createdAt: "'" + new Date().toISOString(),
  };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName(BONUS_TAB);
    if (!sh) return bonusOut_({ ok: false, error: 'NO_SETUP' });
    const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
    if (Object.keys(row).some(function (k) { return head.indexOf(k) < 0; })) return bonusOut_({ ok: false, error: 'BAD_SHEET' });
    sh.appendRow(head.map(function (h) { return Object.prototype.hasOwnProperty.call(row, h) ? row[h] : ''; }));
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  const after = JSON.parse(doPostBase_(listReq).getContent());
  after.bonusId = id; // 화면은 이 값이 있어야 진짜로 더해졌다고 본다
  return bonusOut_(after);
}
