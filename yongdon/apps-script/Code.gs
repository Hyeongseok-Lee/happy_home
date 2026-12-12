/**
 * 우빈이 용돈기입장 — 구글 시트 API (Apps Script)
 *
 * PIN은 이 코드에 적지 않는다. Apps Script 편집기 → 프로젝트 설정 → 스크립트 속성에
 *   PIN : 우빈이 PIN (보기, 적기, 고치기, 지우기)
 * 을 넣는다. 그래서 이 파일은 저장소에 올려도 된다.
 *
 * 처음 한 번: 빈 스프레드시트에서 setup() 실행 → '기록' 탭과 머리글이 생긴다.
 */

const TZ = 'Asia/Seoul';
const TAB = '기록';
// [JSON 키, 시트 머리글]. 읽을 때는 머리글 이름으로 칸을 찾으므로 칸 순서를 바꿔도 된다.
const COLS = [['id', 'id'], ['date', '날짜'], ['kind', '구분'], ['cat', '종류'], ['item', '내용'], ['amount', '금액'], ['at', '적은시각']];
const KINDS = ['시작', '들어옴', '나감'];

/* ===== 처음 한 번 실행 ===== */
function setup() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(TAB);
  if (!sh) sh = ss.insertSheet(TAB);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, COLS.length).setValues([COLS.map(function (c) { return c[1]; })]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  // 모든 칸을 글자 형식으로: 날짜가 자동으로 날짜 값으로 바뀌지 않게
  sh.getRange(1, 1, sh.getMaxRows(), Math.max(COLS.length, sh.getLastColumn())).setNumberFormat('@');
  const first = ss.getSheets()[0];
  if (first.getName() === '시트1' || first.getName() === 'Sheet1') { if (first.getLastRow() === 0) ss.deleteSheet(first); }
}

/* ===== 웹 앱 ===== */
function doGet() {
  return ContentService.createTextOutput('용돈기입장 API입니다. 화면은 GitHub Pages의 yongdon/ 에서 열어 주세요.');
}

function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'BAD_JSON' }); }
  const PIN = String(PropertiesService.getScriptProperties().getProperty('PIN') || '');
  if (!PIN) return out_({ ok: false, error: 'NO_SETUP' });
  if (String(body.pin || '') !== PIN) return out_({ ok: false, error: 'PIN' });

  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(TAB);
  if (!sh) return out_({ ok: false, error: 'NO_SETUP' });
  if (body.action === 'list') return out_(list_(sh));

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    let err;
    if (body.action === 'add') err = add_(sh, body.row || {});
    else if (body.action === 'update') err = update_(sh, String(body.id || ''), body.row || {});
    else if (body.action === 'delete') err = remove_(sh, String(body.id || ''));
    else err = 'BAD_ACTION';
    if (err) return out_({ ok: false, error: err });
    SpreadsheetApp.flush();
    return out_(list_(sh));
  } finally {
    lock.releaseLock();
  }
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ===== 읽기 ===== */
function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function now_() { return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ss"); }

function cell_(v, key) {
  if (Object.prototype.toString.call(v) === '[object Date]') {
    return key === 'at' ? Utilities.formatDate(v, TZ, "yyyy-MM-dd'T'HH:mm:ss") : Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  }
  return v === null || v === undefined ? '' : String(v).trim();
}

function head_(sh) {
  return sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(function (h) { return String(h).trim(); });
}

// [{키: 값, _row: 시트 줄 번호}]
function readRows_(sh) {
  const values = sh.getDataRange().getValues();
  if (values.length < 2) return [];
  const head = values[0].map(function (h) { return String(h).trim(); });
  const idx = COLS.map(function (c) { return head.indexOf(c[1]); });
  const rows = [];
  for (let r = 1; r < values.length; r++) {
    const o = { _row: r + 1 };
    let empty = true;
    COLS.forEach(function (c, i) {
      o[c[0]] = idx[i] < 0 ? '' : cell_(values[r][idx[i]], c[0]);
      if (o[c[0]] !== '') empty = false;
    });
    if (!empty) rows.push(o);
  }
  return rows;
}

function list_(sh) {
  return {
    ok: true,
    today: today_(),
    records: readRows_(sh).map(function (o) {
      const c = {};
      COLS.forEach(function (k) { c[k[0]] = o[k[0]]; });
      c.amount = Number(String(c.amount).replace(/[^\d]/g, '')) || 0;
      return c;
    }),
  };
}

/* ===== 쓰기 ===== */
const isDate_ = function (s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s)); };
const clean_ = function (s, n) { return String(s == null ? '' : s).replace(/[\r\n\t]/g, ' ').trim().slice(0, n); };

// 화면이 보낸 값을 다듬고 기본 검사. 틀리면 null
// (가진 돈이 0원 밑으로 내려가는지 같은 계산 검사는 화면의 ledger.js가 한다)
function cleanRow_(src) {
  const r = {
    date: String(src.date || ''),
    kind: String(src.kind || ''),
    cat: clean_(src.cat, 20),
    item: clean_(src.item, 60),
    amount: Number(src.amount),
  };
  if (KINDS.indexOf(r.kind) < 0 || !isDate_(r.date) || r.date > today_()) return null;
  if (!(Math.floor(r.amount) === r.amount && r.amount >= 0 && r.amount <= 100000000)) return null;
  if (r.kind === '시작') { r.cat = ''; r.item = '처음 가진 돈'; return r; }
  if (r.amount === 0 || !r.cat || !r.item) return null;
  return r;
}

function writeRow_(sh, rowNum, o) {
  const head = head_(sh);
  const vals = head.map(function (h) {
    const c = COLS.filter(function (x) { return x[1] === h; })[0];
    return c && o[c[0]] != null ? String(o[c[0]]) : '';
  });
  if (rowNum > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), rowNum - sh.getMaxRows());
  sh.getRange(rowNum, 1, 1, head.length).setNumberFormat('@').setValues([vals]);
}

function add_(sh, src) {
  const r = cleanRow_(src);
  if (!r) return 'BAD_ROW';
  const rows = readRows_(sh);
  const start = rows.filter(function (x) { return x.kind === '시작'; })[0];
  if (r.kind === '시작' && start) return 'ALREADY_STARTED';
  if (r.kind !== '시작' && !start) return 'NOT_STARTED';
  if (r.kind !== '시작' && r.date < start.date) return 'BEFORE_START';
  r.id = Utilities.getUuid();
  r.at = now_();
  writeRow_(sh, sh.getLastRow() + 1, r);
  return null;
}

function update_(sh, id, src) {
  const r = cleanRow_(src);
  if (!r) return 'BAD_ROW';
  const rows = readRows_(sh);
  const ex = rows.filter(function (x) { return x.id === id; })[0];
  if (!ex) return 'BAD_ID';
  if ((ex.kind === '시작') !== (r.kind === '시작')) return 'BAD_ROW';
  if (r.kind === '시작') {
    if (rows.some(function (x) { return x.kind !== '시작' && x.date < r.date; })) return 'BEFORE_START';
  } else {
    const start = rows.filter(function (x) { return x.kind === '시작'; })[0];
    if (r.date < start.date) return 'BEFORE_START';
  }
  r.id = ex.id;
  r.at = ex.at; // 적은 순서는 그대로
  writeRow_(sh, ex._row, r);
  return null;
}

function remove_(sh, id) {
  const rows = readRows_(sh);
  const ex = rows.filter(function (x) { return x.id === id; })[0];
  if (!ex) return 'BAD_ID';
  if (ex.kind === '시작' && rows.length > 1) return 'NOT_ALLOWED';
  sh.deleteRow(ex._row);
  return null;
}
