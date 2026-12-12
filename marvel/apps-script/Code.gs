/**
 * 우빈이의 마블 노트 — 구글 시트 API (Apps Script)
 *
 * PIN은 이 코드에 적지 않는다. Apps Script 편집기 → 프로젝트 설정 → 스크립트 속성에
 *   PIN : 우빈이 PIN
 * 을 넣는다. 그래서 이 파일은 저장소에 올려도 된다.
 *
 * 처음 한 번: 빈 스프레드시트에서 setup() 실행 → '기록' 탭과 머리글이 생긴다.
 * 한 줄 = 영화 하나. 아무것도 표시하지 않은 영화는 줄이 없다.
 */

const TZ = 'Asia/Seoul';
const TAB = '기록';
// [JSON 키, 시트 머리글]. 읽을 때는 머리글 이름으로 칸을 찾으므로 칸 순서를 바꿔도 된다.
const COLS = [['id', '영화ID'], ['title', '영화'], ['seen', '봤어요'], ['want', '보고싶어'], ['date', '본날짜'], ['stars', '별점'], ['note', '한줄감상'], ['at', '고친시각']];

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
  return ContentService.createTextOutput('마블 노트 API입니다. 화면은 GitHub Pages의 marvel/ 에서 열어 주세요.');
}

function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'BAD_JSON' }); }
  const PIN = String(PropertiesService.getScriptProperties().getProperty('PIN') || '');
  if (!PIN) return out_({ ok: false, error: 'NO_SETUP' });
  if (String(body.pin || '') !== PIN) return out_({ ok: false, error: 'PIN' });

  const sh = SpreadsheetApp.getActive().getSheetByName(TAB);
  if (!sh) return out_({ ok: false, error: 'NO_SETUP' });
  if (body.action === 'list') return out_(list_(sh));
  if (body.action !== 'save') return out_({ ok: false, error: 'BAD_ACTION' });

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const err = save_(sh, body.row || {});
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
    COLS.forEach(function (c, i) { o[c[0]] = idx[i] < 0 ? '' : cell_(values[r][idx[i]], c[0]); });
    if (o.id) rows.push(o);
  }
  return rows;
}

function list_(sh) {
  return {
    ok: true,
    today: today_(),
    records: readRows_(sh).map(function (o) {
      return {
        id: o.id, title: o.title,
        seen: o.seen === 'O', want: o.want === 'O',
        date: o.date, stars: Number(o.stars) || 0, note: o.note, at: o.at,
      };
    }),
  };
}

/* ===== 쓰기 ===== */
const clean_ = function (s, n) { return String(s == null ? '' : s).replace(/[\r\n\t]/g, ' ').trim().slice(0, n); };

// 화면이 보낸 값을 다듬고 검사. 틀리면 null
function cleanRow_(src) {
  const r = {
    id: String(src.id || ''),
    title: clean_(src.title, 60),
    seen: src.seen === true,
    want: src.want === true,
    date: String(src.date || ''),
    stars: Number(src.stars || 0),
    note: clean_(src.note, 80),
  };
  if (!/^[a-z0-9-]{1,40}$/.test(r.id)) return null;
  if (r.date && (!/^\d{4}-\d{2}-\d{2}$/.test(r.date) || r.date > today_())) return null;
  if (!(Math.floor(r.stars) === r.stars && r.stars >= 0 && r.stars <= 5)) return null;
  if (r.seen) r.want = false;              // 본 영화는 '보고 싶어'가 아님
  else { r.date = ''; r.stars = 0; r.note = ''; } // 본 날짜·별점·감상은 본 영화만
  return r;
}

function writeRow_(sh, rowNum, o) {
  const vals = head_(sh).map(function (h) {
    const c = COLS.filter(function (x) { return x[1] === h; })[0];
    if (!c) return '';
    const v = o[c[0]];
    if (c[0] === 'seen' || c[0] === 'want') return v ? 'O' : '';
    if (c[0] === 'stars') return v ? String(v) : '';
    return v == null ? '' : String(v);
  });
  if (rowNum > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), rowNum - sh.getMaxRows());
  sh.getRange(rowNum, 1, 1, vals.length).setNumberFormat('@').setValues([vals]);
}

// 영화 하나 저장. 봤어요도 보고 싶어도 아니면 그 줄을 지운다
function save_(sh, src) {
  const r = cleanRow_(src);
  if (!r) return 'BAD_ROW';
  const ex = readRows_(sh).filter(function (x) { return x.id === r.id; })[0];
  if (!r.seen && !r.want) {
    if (ex) sh.deleteRow(ex._row);
    return null;
  }
  r.at = now_();
  writeRow_(sh, ex ? ex._row : sh.getLastRow() + 1, r);
  return null;
}
