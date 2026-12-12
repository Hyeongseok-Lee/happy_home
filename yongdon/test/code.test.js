// 실행: node yongdon/test/code.test.js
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
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => ({ PIN: '1234' })[k] }) },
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
const me = (b) => post({ pin: '1234', ...b });

let failed = 0;
function test(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.stack.split('\n').slice(0, 3).join('\n     ')); }
}

test('setup 전에는 NO_SETUP', () => assert.strictEqual(me({ action: 'list' }).error, 'NO_SETUP'));
test('setup: 기록 탭, 빈 시트1 삭제', () => {
  ctx.setup();
  assert.deepStrictEqual(ss.sheets.map((s) => s.name), ['기록']);
  assert.deepStrictEqual(ss.getSheetByName('기록').rows[0], ['id', '날짜', '구분', '종류', '내용', '금액', '적은시각']);
});
test('PIN 확인', () => {
  assert.strictEqual(post({ action: 'list', pin: '0000' }).error, 'PIN');
  assert.strictEqual(post({ action: 'list' }).error, 'PIN');
  assert.deepStrictEqual(me({ action: 'list' }).records, []);
});
test('시작 전에는 다른 기록 불가', () => {
  assert.strictEqual(me({ action: 'add', row: { kind: '나감', date: '2026-12-10', cat: '기타', item: 'x', amount: 1 } }).error, 'NOT_STARTED');
});
let startId, snackId;
test('시작 → 들어온 돈 → 쓴 돈', () => {
  let r = me({ action: 'add', row: { kind: '시작', date: '2026-12-01', amount: 15000 } });
  assert.strictEqual(r.ok, true, r.error);
  startId = r.records[0].id;
  assert.strictEqual(r.records[0].item, '처음 가진 돈');
  assert.strictEqual(me({ action: 'add', row: { kind: '시작', date: '2026-12-01', amount: 1 } }).error, 'ALREADY_STARTED');
  r = me({ action: 'add', row: { kind: '들어옴', date: '2026-12-02', cat: '용돈', item: '12월\n용돈', amount: 20000 } });
  assert.strictEqual(r.records[1].item, '12월 용돈', '줄바꿈은 칸으로');
  r = me({ action: 'add', row: { kind: '나감', date: '2026-12-03', cat: '간식·음식', item: '과자', amount: 3000 } });
  snackId = r.records[2].id;
  assert.strictEqual(r.records.length, 3);
  assert.strictEqual(typeof r.records[2].amount, 'number');
  assert.strictEqual(r.records[2].date, '2026-12-03');
});
test('잘못된 기록 거부', () => {
  const bad = (row) => me({ action: 'add', row: { kind: '나감', date: '2026-12-05', cat: '기타', item: 'x', amount: 100, ...row } }).error;
  assert.strictEqual(bad({ date: '2026-12-13' }), 'BAD_ROW', '미래 날짜');
  assert.strictEqual(bad({ date: '2026-11-30' }), 'BEFORE_START');
  assert.strictEqual(bad({ amount: 0 }), 'BAD_ROW');
  assert.strictEqual(bad({ amount: 1.5 }), 'BAD_ROW');
  assert.strictEqual(bad({ amount: -5 }), 'BAD_ROW');
  assert.strictEqual(bad({ kind: '빌림' }), 'BAD_ROW');
  assert.strictEqual(bad({ item: '' }), 'BAD_ROW');
  assert.strictEqual(bad({ date: '12/5' }), 'BAD_ROW');
});
test('고치기: 적은시각은 그대로', () => {
  const before = me({ action: 'list' }).records.find((x) => x.id === snackId);
  const r = me({ action: 'update', id: snackId, row: { kind: '나감', date: '2026-12-04', cat: '간식·음식', item: '아이스크림', amount: 2500 } });
  const after = r.records.find((x) => x.id === snackId);
  assert.strictEqual(after.item, '아이스크림');
  assert.strictEqual(after.amount, 2500);
  assert.strictEqual(after.at, before.at);
  assert.strictEqual(me({ action: 'update', id: snackId, row: { kind: '시작', date: '2026-12-01', amount: 1 } }).error, 'BAD_ROW', '종류를 시작으로 못 바꿈');
  assert.strictEqual(me({ action: 'update', id: startId, row: { kind: '시작', date: '2026-12-03', amount: 1 } }).error, 'BEFORE_START', '시작을 기록보다 늦게 못 바꿈');
  assert.strictEqual(me({ action: 'update', id: startId, row: { kind: '시작', date: '2026-12-01', amount: 9000 } }).records[0].amount, 9000);
  assert.strictEqual(me({ action: 'update', id: 'nope', row: { kind: '나감', date: '2026-12-04', cat: '기타', item: 'x', amount: 1 } }).error, 'BAD_ID');
});
test('지우기', () => {
  assert.strictEqual(me({ action: 'delete', id: startId }).error, 'NOT_ALLOWED', '다른 기록이 있으면 시작은 못 지움');
  assert.strictEqual(me({ action: 'delete', id: snackId }).records.length, 2);
  assert.strictEqual(me({ action: 'delete', id: snackId }).error, 'BAD_ID');
});
test('시트가 날짜를 Date로 바꿔 놓아도 yyyy-MM-dd로 읽음', () => {
  const sh = ss.getSheetByName('기록');
  sh.rows[1][1] = new Date('2026-12-01T00:00:00+09:00');
  const list = me({ action: 'list' }).records;
  assert.strictEqual(list[0].date, NOW, '가짜 formatDate는 NOW를 돌려준다 = Date 판별이 됐다');
});
test('알 수 없는 action', () => assert.strictEqual(me({ action: 'drop' }).error, 'BAD_ACTION'));

console.log(failed ? `\n${failed}개 실패` : '\ncode.test.js: 모두 통과');
process.exit(failed ? 1 : 0);
