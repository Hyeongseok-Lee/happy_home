/**
 * 우빈·윤서의 게임·만화 시간 기록 — 구글 시트 API (Apps Script)
 *
 * PIN은 이 코드에 적지 않는다. Apps Script 편집기 → 프로젝트 설정 → 스크립트 속성에
 *   PIN_WOOBIN : 우빈이 PIN
 *   PIN_YUNSEO : 윤서 PIN
 * 을 넣는다. 각자 자기 PIN으로 자기 기록만 보고 적을 수 있다. 그래서 이 파일은 저장소에 올려도 된다.
 *
 * 처음 한 번: 빈 스프레드시트에서 setup() 실행 → '기록' 탭과 머리글이 생긴다.
 */

const TZ = 'Asia/Seoul';
const TAB = '기록';
// [JSON 키, 시트 머리글]. 읽을 때는 머리글 이름으로 칸을 찾으므로 칸 순서를 바꿔도 된다.
const COLS = [['id', 'id'], ['who', '누구'], ['date', '날짜'], ['kind', '종류'], ['start', '시작'], ['promise', '약속끝'], ['end', '실제끝'], ['at', '적은시각']];
const PIN_KEYS = { '우빈': 'PIN_WOOBIN', '윤서': 'PIN_YUNSEO' };
const KINDS = ['게임', '유튜브', '만화 영상', '출력', '학교 과제', '기타'];

/* ===== 처음 한 번 실행 ===== */
function setup() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(TAB);
  if (!sh) sh = ss.insertSheet(TAB);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, COLS.length).setValues([COLS.map(function (c) { return c[1]; })]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  // 모든 칸을 글자 형식으로: 날짜·시각이 자동으로 날짜 값으로 바뀌지 않게
  sh.getRange(1, 1, sh.getMaxRows(), Math.max(COLS.length, sh.getLastColumn())).setNumberFormat('@');
  const first = ss.getSheets()[0];
  if (first.getName() === '시트1' || first.getName() === 'Sheet1') { if (first.getLastRow() === 0) ss.deleteSheet(first); }
}

/* ===== 웹 앱 ===== */
function doGet() {
  return ContentService.createTextOutput('게임·만화 시간 기록 API입니다. 화면은 GitHub Pages의 playtime/ 에서 열어 주세요.');
}

function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'BAD_JSON' }); }
  const who = String(body.who || '');
  if (!PIN_KEYS[who]) return out_({ ok: false, error: 'BAD_WHO' });
  const PIN = String(PropertiesService.getScriptProperties().getProperty(PIN_KEYS[who]) || '');
  if (!PIN) return out_({ ok: false, error: 'NO_SETUP' });
  if (String(body.pin || '') !== PIN) return out_({ ok: false, error: 'PIN' });

  const sh = SpreadsheetApp.getActive().getSheetByName(TAB);
  if (!sh) return out_({ ok: false, error: 'NO_SETUP' });
  if (body.action === 'list') return out_(list_(sh, who));

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    let err;
    if (body.action === 'add') err = add_(sh, who, body.row || {});
    else if (body.action === 'update') err = update_(sh, who, String(body.id || ''), body.row || {});
    else if (body.action === 'delete') err = remove_(sh, who, String(body.id || ''));
    else err = 'BAD_ACTION';
    if (err) return out_({ ok: false, error: err });
    SpreadsheetApp.flush();
    return out_(list_(sh, who));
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
    if (key === 'at') return Utilities.formatDate(v, TZ, "yyyy-MM-dd'T'HH:mm:ss");
    if (key === 'date') return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
    return Utilities.formatDate(v, TZ, 'HH:mm');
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
    COLS.forEach(function (c, i) { o[c[0]] = idx[i] < 0 ? '' : cell_(values[r][idx[i]], c[0]); });
    if (o.id) rows.push(o);
  }
  return rows;
}

// 그 사람 기록만
function list_(sh, who) {
  return {
    ok: true,
    today: today_(),
    records: readRows_(sh).filter(function (o) { return o.who === who; }).map(function (o) {
      const c = {};
      COLS.forEach(function (k) { c[k[0]] = o[k[0]]; });
      return c;
    }),
  };
}

/* ===== 쓰기 ===== */
const isTime_ = function (s) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s)); };
const toMin_ = function (t) { return Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)); };

// 화면이 보낸 값을 다듬고 기본 검사. 틀리면 null (자세한 검사와 안내 문장은 화면의 logic.js가 한다)
function cleanRow_(src) {
  const r = {
    date: String(src.date || ''), kind: String(src.kind || ''),
    start: String(src.start || ''), promise: String(src.promise || ''), end: String(src.end || ''),
  };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date) || r.date > today_()) return null;
  // 종류는 하나이거나 "게임, 유튜브"처럼 여러 개(KINDS 순서, 겹침 없이)
  const ks = r.kind.split(',').map(function (s) { return s.trim(); });
  if (!ks.length || ks.some(function (k) { return KINDS.indexOf(k) < 0; })) return null;
  if (KINDS.filter(function (k) { return ks.indexOf(k) >= 0; }).join(', ') !== ks.join(', ')) return null;
  if (!isTime_(r.start) || !isTime_(r.promise) || toMin_(r.promise) <= toMin_(r.start)) return null;
  if (r.end && (!isTime_(r.end) || toMin_(r.end) <= toMin_(r.start))) return null;
  return r;
}

function writeRow_(sh, rowNum, o) {
  const vals = head_(sh).map(function (h) {
    const c = COLS.filter(function (x) { return x[1] === h; })[0];
    return c && o[c[0]] != null ? String(o[c[0]]) : '';
  });
  if (rowNum > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), rowNum - sh.getMaxRows());
  sh.getRange(rowNum, 1, 1, vals.length).setNumberFormat('@').setValues([vals]);
}

// 내 기록 중에서 찾기 (다른 사람 기록은 못 고치고 못 지운다)
function mine_(sh, who, id) {
  return readRows_(sh).filter(function (x) { return x.id === id && x.who === who; })[0];
}

function add_(sh, who, src) {
  const r = cleanRow_(src);
  if (!r) return 'BAD_ROW';
  r.id = Utilities.getUuid();
  r.who = who;
  r.at = now_();
  writeRow_(sh, sh.getLastRow() + 1, r);
  return null;
}

function update_(sh, who, id, src) {
  const r = cleanRow_(src);
  if (!r) return 'BAD_ROW';
  const ex = mine_(sh, who, id);
  if (!ex) return 'BAD_ID';
  r.id = ex.id; r.who = who; r.at = ex.at;
  writeRow_(sh, ex._row, r);
  return null;
}

function remove_(sh, who, id) {
  const ex = mine_(sh, who, id);
  if (!ex) return 'BAD_ID';
  sh.deleteRow(ex._row);
  return null;
}
