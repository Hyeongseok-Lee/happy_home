// 실행: node playtime/test/code.test.js
// Code.gs를 가짜 SpreadsheetApp 위에서 돌려 본다 (실제 구글 시트 없이 API 동작 확인)
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

/* ===== 가짜 구글 시트 ===== */
class Sheet {
  constructor(ss, name) { this.ss = ss; this.name = name; this.rows = []; this.maxRows = 1000; }
  getName() { return this.name; }
  setName(n) { this.name = n; }
  getLastRow() { let n = this.rows.length; while (n && this.rows[n - 1].every((v) => v === '')) n--; return n; }
  getLastColumn() { return this.rows.reduce((m, r) => Math.max(m, r.length), 0); }
  getMaxRows() { return this.maxRows; }
  insertRowsAfter(_, n) { this.maxRows += n; }
  setFrozenRows() {}
  deleteRow(r) { this.rows.splice(r - 1, 1); }
  getDataRange() { return this.getRange(1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  getRange(r, c, nr = 1, nc = 1) {
    if (r + nr - 1 > this.maxRows) throw new Error('범위가 시트를 넘음');
    const sh = this;
    const cell = (i, j) => { const row = sh.rows[r - 1 + i] || []; const v = row[c - 1 + j]; return v === undefined ? '' : v; };
    const put = (i, j, v) => { while (sh.rows.length < r + i) sh.rows.push([]); const row = sh.rows[r - 1 + i]; while (row.length < c + j) row.push(''); row[c - 1 + j] = v; };
    const range = {
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => cell(i, j))),
      setValues: (vals) => { vals.forEach((row, i) => row.forEach((v, j) => put(i, j, v))); return range; },
      setValue: (v) => { put(0, 0, v); return range; },
      setNumberFormat: () => range,
      setFontWeight: () => range,
    };
    return range;
  }
}
const ss = {
  sheets: [],
  getSheetByName(n) { return this.sheets.find((s) => s.name === n) || null; },
  getSheets() { return this.sheets; },
  insertSheet(n) { const s = new Sheet(this, n); this.sheets.push(s); return s; },
  deleteSheet(s) { this.sheets = this.sheets.filter((x) => x !== s); },
};
ss.insertSheet('시트1');
let NOW = '2026-12-12';
const ctx = {
  SpreadsheetApp: { getActive: () => ss, flush() {} },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => ({ PIN_WOOBIN: '1111', PIN_YUNSEO: '2222' })[k] }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  ContentService: { createTextOutput: (s) => ({ text: s, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
  Utilities: {
    getUuid: (() => { let n = 0; return () => 'u' + ++n; })(),
    formatDate: (d, tz, fmt) => (fmt.includes('HH') ? NOW + 'T10:00:0' + (++tick % 10) : NOW),
  },
};
let tick = 0;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps-script/Code.gs'), 'utf8'), ctx);
const post = (body) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).text);
const wb = (b) => post({ who: '우빈', pin: '1111', ...b });
const ys = (b) => post({ who: '윤서', pin: '2222', ...b });

let failed = 0;
function test(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.stack.split('\n').slice(0, 3).join('\n     ')); }
}
const row = (o) => ({ date: '2026-12-12', kind: '게임', start: '15:00', promise: '15:30', end: '15:40', ...o });

test('setup 전에는 NO_SETUP', () => assert.strictEqual(wb({ action: 'list' }).error, 'NO_SETUP'));
test('setup: 기록 탭', () => {
  ctx.setup();
  assert.deepStrictEqual(ss.sheets.map((s) => s.name), ['기록']);
  assert.deepStrictEqual(ss.getSheetByName('기록').rows[0], ['id', '누구', '날짜', '종류', '시작', '약속끝', '실제끝', '적은시각']);
});
test('PIN은 사람마다 따로', () => {
  assert.strictEqual(post({ who: '우빈', pin: '2222', action: 'list' }).error, 'PIN'); // 윤서 PIN으로 우빈 못 봄
  assert.strictEqual(post({ who: '윤서', pin: '1111', action: 'list' }).error, 'PIN');
  assert.strictEqual(post({ who: '엄마', pin: '1111', action: 'list' }).error, 'BAD_WHO');
  assert.deepStrictEqual(wb({ action: 'list' }).records, []);
});
let wid, yid;
test('적기: 자기 기록만 보인다', () => {
  wid = wb({ action: 'add', row: row({}) }).records[0].id;
  const y = ys({ action: 'add', row: row({ kind: '유튜브', end: '' }) });
  assert.strictEqual(y.records.length, 1);
  yid = y.records[0].id;
  assert.deepStrictEqual(y.records[0], { id: yid, who: '윤서', date: '2026-12-12', kind: '유튜브', start: '15:00', promise: '15:30', end: '', at: y.records[0].at });
  assert.strictEqual(wb({ action: 'list' }).records.length, 1);
});
test('다른 사람 기록은 고치거나 지울 수 없다', () => {
  assert.strictEqual(wb({ action: 'update', id: yid, row: row({}) }).error, 'BAD_ID');
  assert.strictEqual(wb({ action: 'delete', id: yid }).error, 'BAD_ID');
  assert.strictEqual(ys({ action: 'list' }).records.length, 1);
});
test('고치기: 하는 중 → 끝난 시각 넣기, 적은시각은 그대로', () => {
  const before = ys({ action: 'list' }).records[0].at;
  const r = ys({ action: 'update', id: yid, row: row({ kind: '유튜브', end: '15:50' }) }).records[0];
  assert.strictEqual(r.end, '15:50');
  assert.strictEqual(r.at, before);
});
test('새 종류(출력·학교 과제·기타)도 저장된다', () => {
  for (const k of ['출력', '학교 과제', '기타', '게임, 유튜브', '유튜브, 학교 과제, 기타']) {
    const before = wb({ action: 'list' }).records.map((r) => r.id);
    const res = wb({ action: 'add', row: row({ kind: k }) });
    assert.ok(res.ok, k);
    const added = res.records.find((r) => !before.includes(r.id));
    assert.strictEqual(added.kind, k);
    assert.ok(wb({ action: 'delete', id: added.id }).ok); // 다음 시험에 영향 없게 지우기
  }
});

test('잘못된 값은 BAD_ROW', () => {
  const bad = (o) => assert.strictEqual(wb({ action: 'add', row: row(o) }).error, 'BAD_ROW', JSON.stringify(o));
  bad({ date: '2026-12-13' });
  bad({ kind: '숙제' });
  bad({ kind: '유튜브, 게임' });
  bad({ kind: '게임, 게임' });
  bad({ kind: '게임,' });
  bad({ start: '3:00' });
  bad({ promise: '14:00' });
  bad({ end: '14:59' });
  bad({ end: '25:00' });
  assert.strictEqual(wb({ action: 'nope' }).error, 'BAD_ACTION');
});
test('지우기', () => {
  assert.deepStrictEqual(wb({ action: 'delete', id: wid }).records, []);
  assert.strictEqual(ys({ action: 'list' }).records.length, 1);
});
test('시트에서 시각 칸이 Date로 바뀌어 있어도 HH:mm으로 읽는다', () => {
  const sh = ss.getSheetByName('기록');
  sh.rows[1][4] = new Date('2026-12-12T15:00:00+09:00');
  assert.strictEqual(typeof ys({ action: 'list' }).records[0].start, 'string');
});

if (failed) { console.log(`\n${failed}개 실패`); process.exit(1); } else console.log('\n모두 통과');
