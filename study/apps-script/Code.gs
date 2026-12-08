/**
 * 공부 계획 앱 — 구글 시트 API (Apps Script)
 *
 * PIN은 이 코드에 적지 않는다. Apps Script 편집기 → 프로젝트 설정 → 스크립트 속성에
 *   PIN        : 가족 PIN (아이 화면: 보기, 오늘 할 일 완료/취소)
 *   ADMIN_PIN  : 부모 PIN (부모 화면: 지난 날 완료 수정, 교재 추가·수정, 쉬는 날)
 * 을 넣는다. 그래서 이 파일은 저장소에 올려도 된다.
 *
 * 처음 한 번: 빈 스프레드시트에서 setup() 실행 → 탭과 머리글이 생긴다.
 * 시작 데이터(인수인계 계획)는 부모 화면의 "인수인계 계획으로 시작하기" 버튼으로 넣는다.
 */

const TZ = 'Asia/Seoul';

// 탭 이름 → [JSON 키, 시트 머리글]. 읽을 때는 머리글 이름으로 칸을 찾으므로 칸 순서를 바꿔도 된다.
const SHEETS = {
  '아이': [['kid', '아이'], ['name', '이름'], ['color', '색']],
  '교재': [['id', 'id'], ['kid', '아이'], ['subject', '과목'], ['title', '교재명'], ['track', '트랙'], ['order', '순서'], ['type', '종류'],
    ['mon', '월'], ['tue', '화'], ['wed', '수'], ['thu', '목'], ['fri', '금'], ['sat', '토'], ['sun', '일'],
    ['min', '회차당분'], ['daily', '매일할일'], ['start', '시작일'], ['status', '상태'], ['memo', '메모']],
  '완료': [['id', 'id'], ['kid', '아이'], ['bookId', '교재id'], ['seq', '순번'], ['date', '날짜'], ['at', '누른시각'], ['by', '누가']],
  '쉬는날': [['id', 'id'], ['date', '날짜'], ['name', '이름'], ['kid', '아이'], ['bookId', '교재id']],
};
const UNIT_COLS = [['seq', '순번'], ['chapter', '단원'], ['text', '내용'], ['min', '분']];
const DATE_KEYS = { start: 1, date: 1 };
const BOOK_EDITABLE = ['kid', 'subject', 'title', 'track', 'order', 'type', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun', 'min', 'daily', 'start', 'status', 'memo'];

/* ===== 처음 한 번 실행 ===== */
function setup() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(SHEETS).forEach(function (name) { ensureSheet_(ss, name, SHEETS[name].map(function (c) { return c[1]; })); });
  const first = ss.getSheets()[0];
  if (first.getName() === '시트1' || first.getName() === 'Sheet1') { if (first.getLastRow() === 0) ss.deleteSheet(first); }
}

function ensureSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  // 모든 칸을 글자 형식으로: "1/16" 같은 내용이나 날짜가 자동으로 날짜·숫자로 바뀌지 않게
  sh.getRange(1, 1, sh.getMaxRows(), Math.max(headers.length, sh.getLastColumn())).setNumberFormat('@');
  return sh;
}

/* ===== 웹 앱 ===== */
function doGet() {
  return ContentService.createTextOutput('공부 계획 API입니다. 화면은 GitHub Pages의 study/ 에서 열어 주세요.');
}

function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'BAD_JSON' }); }
  const props = PropertiesService.getScriptProperties();
  const PIN = String(props.getProperty('PIN') || ''), ADMIN = String(props.getProperty('ADMIN_PIN') || '');
  if (!PIN || !ADMIN) return out_({ ok: false, error: 'NO_SETUP' });
  const admin = body.adminPin != null && body.adminPin !== '';
  if (admin && String(body.adminPin) !== ADMIN) return out_({ ok: false, error: 'ADMIN_PIN' });
  if (!admin && String(body.pin || '') !== PIN) return out_({ ok: false, error: 'PIN' });

  const ss = SpreadsheetApp.getActive();
  if (!ss.getSheetByName('교재')) return out_({ ok: false, error: 'NO_SETUP' });
  const action = body.action;
  if (action === 'list') return out_(listAll_(ss));
  if (action !== 'setDone' && !admin) return out_({ ok: false, error: 'NOT_ALLOWED' });

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    let err = null;
    if (action === 'setDone') err = setDone_(ss, body, admin);
    else if (action === 'addBook') err = addBook_(ss, body);
    else if (action === 'updateBook') err = updateBook_(ss, body);
    else if (action === 'addRest') err = addRest_(ss, body);
    else if (action === 'deleteRest') err = deleteRows_(ss, '쉬는날', function (r) { return r.id === String(body.id); });
    else if (action === 'seed') err = seed_(ss, body);
    else err = 'BAD_ACTION';
    if (err) return out_({ ok: false, error: err });
    SpreadsheetApp.flush();
    return out_(listAll_(ss));
  } finally {
    lock.releaseLock();
  }
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ===== 읽기 ===== */
function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }

function cell_(v, key) {
  if (Object.prototype.toString.call(v) === '[object Date]') {
    return key === 'at' ? Utilities.formatDate(v, TZ, "yyyy-MM-dd'T'HH:mm:ss") : Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  }
  return v === null || v === undefined ? '' : String(v).trim();
}

// 머리글 이름으로 칸을 찾아 [{키: 값}] 으로
function readRows_(sh, cols) {
  const values = sh.getDataRange().getValues();
  if (values.length < 2) return [];
  const head = values[0].map(function (h) { return String(h).trim(); });
  const idx = cols.map(function (c) { return head.indexOf(c[1]); });
  const rows = [];
  for (let r = 1; r < values.length; r++) {
    const o = { _row: r + 1 };
    let empty = true;
    cols.forEach(function (c, i) {
      o[c[0]] = idx[i] < 0 ? '' : cell_(values[r][idx[i]], c[0]);
      if (o[c[0]] !== '') empty = false;
    });
    if (!empty) rows.push(o);
  }
  return rows;
}
const strip_ = function (rows) { return rows.map(function (o) { const c = {}; Object.keys(o).forEach(function (k) { if (k !== '_row') c[k] = o[k]; }); return c; }); };

function unitSheet_(ss, id) {
  const exact = '진도_' + id;
  return ss.getSheets().filter(function (s) { const n = s.getName(); return n === exact || n.indexOf(exact + ' ') === 0; })[0] || null;
}

function listAll_(ss) {
  const books = readRows_(ss.getSheetByName('교재'), SHEETS['교재']);
  const units = {};
  books.forEach(function (b) {
    const sh = unitSheet_(ss, b.id);
    units[b.id] = sh ? strip_(readRows_(sh, UNIT_COLS)).filter(function (u) { return u.seq !== ''; }) : [];
  });
  return {
    ok: true,
    kids: strip_(readRows_(ss.getSheetByName('아이'), SHEETS['아이'])),
    books: strip_(books),
    units: units,
    done: strip_(readRows_(ss.getSheetByName('완료'), SHEETS['완료'])),
    rest: strip_(readRows_(ss.getSheetByName('쉬는날'), SHEETS['쉬는날'])),
  };
}

/* ===== 쓰기 ===== */
// 머리글 순서대로 한 줄을 만들어 맨 아래에 붙인다 (글자 형식으로)
function appendRows_(sh, cols, objs) {
  if (!objs.length) return;
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
  const keyOf = {};
  cols.forEach(function (c) { keyOf[c[1]] = c[0]; });
  const rows = objs.map(function (o) { return head.map(function (h) { const k = keyOf[h]; return k && o[k] != null ? String(o[k]) : ''; }); });
  const start = sh.getLastRow() + 1;
  const need = start + rows.length - 1 - sh.getMaxRows();
  if (need > 0) sh.insertRowsAfter(sh.getMaxRows(), need);
  const range = sh.getRange(start, 1, rows.length, head.length);
  range.setNumberFormat('@');
  range.setValues(rows);
}

function deleteRows_(ss, name, pred) {
  const sh = ss.getSheetByName(name);
  const rows = readRows_(sh, SHEETS[name]).filter(pred).map(function (r) { return r._row; }).sort(function (a, b) { return b - a; });
  rows.forEach(function (r) { sh.deleteRow(r); });
  return null;
}

const isDate_ = function (s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s)); };
const clean_ = function (s, n) { return String(s == null ? '' : s).replace(/[\r\n\t]/g, ' ').trim().slice(0, n || 100); };

function setDone_(ss, b, admin) {
  const kid = clean_(b.kid, 20), bookId = clean_(b.bookId, 20), date = String(b.date || '');
  const seq = b.seq === '' || b.seq == null ? '' : String(Math.floor(Number(b.seq)));
  if (!kid || !bookId || !isDate_(date) || (seq !== '' && !(Number(seq) > 0))) return 'BAD_INPUT';
  const today = today_();
  if (date > today) return 'BAD_DATE';
  if (!admin && date !== today) return 'NOT_TODAY';
  const sh = ss.getSheetByName('완료');
  const same = function (r) { return r.kid === kid && r.bookId === bookId && (seq === '' ? r.seq === '' && r.date === date : r.seq === seq); };
  const ex = readRows_(sh, SHEETS['완료']).filter(same)[0];
  if (!admin && ex && ex.date !== today) return 'NOT_TODAY';
  if (b.done && !ex) {
    appendRows_(sh, SHEETS['완료'], [{ id: Utilities.getUuid(), kid: kid, bookId: bookId, seq: seq, date: date, at: Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ss"), by: admin ? '부모' : '아이' }]);
  } else if (b.done && ex) {
    const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    sh.getRange(ex._row, head.indexOf('날짜') + 1).setNumberFormat('@').setValue(date);
  } else if (!b.done && ex) {
    sh.deleteRow(ex._row);
  }
  return null;
}

function bookRow_(src) {
  const o = {};
  BOOK_EDITABLE.forEach(function (k) { if (src[k] !== undefined) o[k] = clean_(src[k], k === 'memo' ? 200 : 60); });
  ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun', 'order'].forEach(function (k) { if (o[k] !== undefined) o[k] = String(Math.max(0, Math.floor(Number(o[k]) || 0))); });
  if (o.min !== undefined) o.min = String(Math.max(0, Number(o.min) || 0));
  if (o.type !== undefined && o.type !== '진도형' && o.type !== '매일형') return null;
  if (o.status !== undefined && ['진행', '보류', '끝'].indexOf(o.status) < 0) return null;
  if (o.start && !isDate_(o.start)) return null;
  return o;
}

function unitTabName_(id, title) {
  return ('진도_' + id + ' ' + String(title).replace(/[:\\\/?*\[\]']/g, ' ')).slice(0, 90).trim();
}

function writeUnits_(ss, id, title, units) {
  const sh = ss.insertSheet(unitTabName_(id, title));
  sh.getRange(1, 1, 1, UNIT_COLS.length).setValues([UNIT_COLS.map(function (c) { return c[1]; })]).setFontWeight('bold');
  sh.setFrozenRows(1);
  sh.getRange(1, 1, sh.getMaxRows(), UNIT_COLS.length).setNumberFormat('@');
  appendRows_(sh, UNIT_COLS, units.map(function (u, i) { return { seq: i + 1, chapter: clean_(u.chapter, 40), text: clean_(u.text, 60), min: u.min === '' || u.min == null ? '' : Number(u.min) || '' }; }));
}

function nextBookId_(ss) {
  const books = readRows_(ss.getSheetByName('교재'), SHEETS['교재']);
  return 'b' + (books.reduce(function (m, b) { return Math.max(m, Number(String(b.id).replace(/\D/g, '')) || 0); }, 0) + 1);
}

function addBook_(ss, b) {
  const row = bookRow_(b.book || {});
  if (!row || !row.title || !row.subject || !row.kid) return 'BAD_BOOK';
  const units = (b.units || []).slice(0, 2000);
  if (row.type === '진도형' && !units.length) return 'BAD_UNITS';
  row.id = nextBookId_(ss);
  if (!row.status) row.status = '진행';
  appendRows_(ss.getSheetByName('교재'), SHEETS['교재'], [row]);
  if (row.type === '진도형') writeUnits_(ss, row.id, row.title, units);
  return null;
}

function updateBook_(ss, b) {
  const patch = bookRow_(b.patch || {});
  if (!patch) return 'BAD_BOOK';
  const sh = ss.getSheetByName('교재');
  const ex = readRows_(sh, SHEETS['교재']).filter(function (r) { return r.id === String(b.id); })[0];
  if (!ex) return 'BAD_ID';
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
  SHEETS['교재'].forEach(function (c) {
    if (c[0] === 'id' || patch[c[0]] === undefined) return;
    const col = head.indexOf(c[1]);
    if (col >= 0) sh.getRange(ex._row, col + 1).setNumberFormat('@').setValue(patch[c[0]]);
  });
  if (patch.title && patch.title !== ex.title) {
    const us = unitSheet_(ss, ex.id);
    if (us) us.setName(unitTabName_(ex.id, patch.title));
  }
  return null;
}

function addRest_(ss, b) {
  const rows = (b.rows || []).slice(0, 120).map(function (r) {
    return { id: Utilities.getUuid(), date: String(r.date || ''), name: clean_(r.name, 30), kid: clean_(r.kid, 20), bookId: clean_(r.bookId, 20) };
  });
  if (!rows.length || rows.some(function (r) { return !isDate_(r.date) || !r.name; })) return 'BAD_REST';
  appendRows_(ss.getSheetByName('쉬는날'), SHEETS['쉬는날'], rows);
  return null;
}

// 교재가 하나도 없을 때만: 화면(plan.js makeSeed)에서 보낸 시작 데이터를 넣는다
function seed_(ss, b) {
  if (readRows_(ss.getSheetByName('교재'), SHEETS['교재']).length) return 'NOT_EMPTY';
  const d = b.data || {};
  const books = (d.books || []).map(function (x) { const r = bookRow_(x); if (r) r.id = clean_(x.id, 20); return r; });
  if (!books.length || books.some(function (x) { return !x || !x.id; })) return 'BAD_BOOK';
  if (!readRows_(ss.getSheetByName('아이'), SHEETS['아이']).length) {
    appendRows_(ss.getSheetByName('아이'), SHEETS['아이'], (d.kids || []).map(function (k) { return { kid: clean_(k.kid, 20), name: clean_(k.name, 20), color: clean_(k.color, 20) }; }));
  }
  appendRows_(ss.getSheetByName('교재'), SHEETS['교재'], books);
  books.forEach(function (x) { if (x.type === '진도형') writeUnits_(ss, x.id, x.title, (d.units || {})[x.id] || []); });
  return (d.rest || []).length ? addRest_(ss, { rows: d.rest }) : null;
}
