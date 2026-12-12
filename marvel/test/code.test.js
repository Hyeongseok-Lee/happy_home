// 실행: node marvel/test/code.test.js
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
const sheetRows = () => ss.getSheetByName('기록').rows.filter((r) => r.some((v) => v !== ''));

test('setup 전에는 NO_SETUP', () => assert.strictEqual(me({ action: 'list' }).error, 'NO_SETUP'));
test('setup: 기록 탭, 빈 시트1 삭제', () => {
  ctx.setup();
  assert.deepStrictEqual(ss.sheets.map((s) => s.name), ['기록']);
  assert.deepStrictEqual(sheetRows()[0], ['영화ID', '영화', '봤어요', '보고싶어', '본날짜', '별점', '한줄감상', '고친시각']);
});
test('PIN 확인', () => {
  assert.strictEqual(post({ action: 'list', pin: '0000' }).error, 'PIN');
  assert.strictEqual(post({ action: 'list' }).error, 'PIN');
  assert.deepStrictEqual(me({ action: 'list' }).records, []);
});
test('본 영화 저장 → 시트에 O, 다시 읽으면 true', () => {
  const r = me({ action: 'save', row: { id: 'iron-man', title: '아이언맨', seen: true, want: true, date: '2026-12-01', stars: 5, note: '최고!' } });
  assert.ok(r.ok);
  assert.deepStrictEqual(r.records[0], { id: 'iron-man', title: '아이언맨', seen: true, want: false, date: '2026-12-01', stars: 5, note: '최고!', at: r.records[0].at });
  assert.deepStrictEqual(sheetRows()[1].slice(0, 7), ['iron-man', '아이언맨', 'O', '', '2026-12-01', '5', '최고!']);
});
test('보고 싶어만: 날짜·별점·감상은 지워진다', () => {
  const r = me({ action: 'save', row: { id: 'thor', title: '토르', seen: false, want: true, date: '2026-12-01', stars: 3, note: 'x' } });
  const thor = r.records.find((x) => x.id === 'thor');
  assert.deepStrictEqual([thor.want, thor.date, thor.stars, thor.note], [true, '', 0, '']);
});
test('같은 영화를 다시 저장하면 그 줄을 고친다', () => {
  me({ action: 'save', row: { id: 'iron-man', title: '아이언맨', seen: true, stars: 4 } });
  const r = me({ action: 'list' });
  assert.strictEqual(r.records.length, 2);
  assert.strictEqual(r.records.find((x) => x.id === 'iron-man').stars, 4);
});
test('둘 다 끄면 그 줄을 지운다', () => {
  const r = me({ action: 'save', row: { id: 'thor', title: '토르', seen: false, want: false } });
  assert.deepStrictEqual(r.records.map((x) => x.id), ['iron-man']);
  assert.strictEqual(me({ action: 'save', row: { id: 'logan', seen: false, want: false } }).ok, true); // 없는 줄 지우기도 괜찮음
});
test('잘못된 값은 BAD_ROW', () => {
  const bad = (row) => assert.strictEqual(me({ action: 'save', row }).error, 'BAD_ROW', JSON.stringify(row));
  bad({ id: 'Iron Man', seen: true });
  bad({ id: '', seen: true });
  bad({ id: 'x', seen: true, date: '2026-12-13' }); // 오늘 뒤
  bad({ id: 'x', seen: true, date: '12/01' });
  bad({ id: 'x', seen: true, stars: 6 });
  bad({ id: 'x', seen: true, stars: 2.5 });
  assert.strictEqual(me({ action: 'nope' }).error, 'BAD_ACTION');
});
test('감상은 80자까지, 줄바꿈은 빈칸으로', () => {
  const r = me({ action: 'save', row: { id: 'x', seen: true, note: '가\n나' + 'a'.repeat(100) } });
  const n = r.records.find((x) => x.id === 'x').note;
  assert.strictEqual(n.length, 80);
  assert.ok(n.startsWith('가 나'));
});
test('시트에서 날짜 칸이 Date로 바뀌어 있어도 읽는다', () => {
  const sh = ss.getSheetByName('기록');
  sh.rows[1][4] = new Date('2026-11-30T00:00:00+09:00');
  const im = me({ action: 'list' }).records.find((x) => x.id === 'iron-man');
  assert.strictEqual(typeof im.date, 'string');
});

if (failed) { console.log(`\n${failed}개 실패`); process.exit(1); } else console.log('\n모두 통과');
