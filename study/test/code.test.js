// 실행: node study/test/code.test.js
// Code.gs를 가짜 SpreadsheetApp 위에서 돌려 본다 (실제 구글 시트 없이 API 동작 확인)
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const P = require('../plan.js');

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
let NOW = '2026-12-08';
const ctx = {
  SpreadsheetApp: { getActive: () => ss, flush() {} },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => ({ PIN: '1111', ADMIN_PIN: '9999' })[k] }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  ContentService: { createTextOutput: (s) => ({ text: s, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
  Utilities: {
    getUuid: (() => { let n = 0; return () => 'u' + ++n; })(),
    formatDate: (d, tz, fmt) => (fmt.includes('HH') ? NOW + 'T10:00:00' : NOW),
  },
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps-script/Code.gs'), 'utf8'), ctx);
const post = (body) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).text);
const kid = (b) => post({ pin: '1111', ...b });
const adm = (b) => post({ adminPin: '9999', ...b });

let failed = 0;
function test(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.stack.split('\n').slice(0, 3).join('\n     ')); }
}

test('setup 전에는 NO_SETUP', () => assert.strictEqual(kid({ action: 'list' }).error, 'NO_SETUP'));
test('setup: 탭 4개, 빈 시트1 삭제', () => {
  ctx.setup();
  assert.deepStrictEqual(ss.sheets.map((s) => s.name), ['아이', '교재', '완료', '쉬는날']);
  assert.deepStrictEqual(ss.getSheetByName('교재').rows[0].slice(0, 4), ['id', '아이', '과목', '교재명']);
});
test('PIN 확인', () => {
  assert.strictEqual(post({ action: 'list', pin: '0000' }).error, 'PIN');
  assert.strictEqual(post({ action: 'list', adminPin: '0000' }).error, 'ADMIN_PIN');
  assert.strictEqual(kid({ action: 'list' }).ok, true);
  assert.strictEqual(adm({ action: 'list' }).ok, true);
});
test('가족 PIN으로는 교재 추가·시작 데이터 넣기 불가', () => {
  assert.strictEqual(kid({ action: 'seed', data: P.makeSeed() }).error, 'NOT_ALLOWED');
  assert.strictEqual(kid({ action: 'addRest', rows: [] }).error, 'NOT_ALLOWED');
});
test('시작 데이터 넣기 → 화면 계산이 md와 같음', () => {
  const r = adm({ action: 'seed', data: P.makeSeed() });
  assert.strictEqual(r.ok, true, r.error);
  assert.strictEqual(r.books.length, 7);
  assert.strictEqual(r.units.b2.length, 80);
  assert.strictEqual(r.units.b2[0].text, '1단원 1/4');
  assert.strictEqual(r.rest.length, 8);
  assert.ok(ss.getSheetByName('진도_b2 영어 독해'), '진도 탭 이름');
  const p = P.buildPlan(normalize(r), '우빈', '2026-12-07');
  assert.strictEqual(p.info.b2.end, '2027-06-23');
  assert.strictEqual(p.info.b6.end, '2027-01-12');
  assert.strictEqual(adm({ action: 'seed', data: P.makeSeed() }).error, 'NOT_EMPTY', '두 번은 안 됨');
});
test('아이: 오늘 완료 → 다시 누르면 취소', () => {
  let r = kid({ action: 'setDone', kid: '우빈', bookId: 'b4', seq: 1, date: NOW, done: true });
  assert.strictEqual(r.done.length, 1);
  assert.deepStrictEqual([r.done[0].seq, r.done[0].date, r.done[0].by], ['1', NOW, '아이']);
  r = kid({ action: 'setDone', kid: '우빈', bookId: 'b4', seq: 1, date: NOW, done: true });
  assert.strictEqual(r.done.length, 1, '두 번 눌러도 한 줄');
  r = kid({ action: 'setDone', kid: '우빈', bookId: 'b4', seq: 1, date: NOW, done: false });
  assert.strictEqual(r.done.length, 0);
  r = kid({ action: 'setDone', kid: '우빈', bookId: 'b1', seq: '', date: NOW, done: true });
  assert.strictEqual(r.done[0].seq, '', '매일형은 순번 없음');
});
test('아이: 어제 기록은 못 바꿈, 부모는 가능', () => {
  assert.strictEqual(kid({ action: 'setDone', kid: '우빈', bookId: 'b2', seq: 1, date: '2026-12-07', done: true }).error, 'NOT_TODAY');
  const r = adm({ action: 'setDone', kid: '우빈', bookId: 'b2', seq: 1, date: '2026-12-07', done: true });
  assert.strictEqual(r.done.find((d) => d.bookId === 'b2').by, '부모');
  assert.strictEqual(kid({ action: 'setDone', kid: '우빈', bookId: 'b2', seq: 1, date: NOW, done: false }).error, 'NOT_TODAY', '어제 완료를 아이가 취소 못 함');
  assert.strictEqual(adm({ action: 'setDone', kid: '우빈', bookId: 'b2', seq: 1, date: '2026-12-09', done: true }).error, 'BAD_DATE', '미래 날짜 안 됨');
});
test('부모: 교재 추가 → 진도 탭 생김, "1/20" 같은 내용도 글자 그대로', () => {
  const units = Array.from({ length: 20 }, (_, i) => ({ chapter: '', text: `${i + 1}/20` }));
  const book = { kid: '우빈', subject: '수학', title: '5-2 수학', track: '수학 월수금', order: 2, type: '진도형', mon: 1, tue: 0, wed: 1, thu: 0, fri: 1, sat: 0, sun: 0, min: 60, daily: '', start: '', status: '진행', memo: '' };
  const r = adm({ action: 'addBook', book, units });
  assert.strictEqual(r.ok, true, r.error);
  const b = r.books.find((x) => x.title === '5-2 수학');
  assert.strictEqual(b.id, 'b8');
  assert.strictEqual(r.units.b8.length, 20);
  assert.strictEqual(r.units.b8[0].text, '1/20');
  assert.ok(ss.getSheetByName('진도_b8 5-2 수학'));
  let p = P.buildPlan(normalize(r), '우빈', '2026-12-07');
  assert.strictEqual(p.info.b8.first, '2027-01-18', '5-1 수학 다음 공부하는 날부터');
  p = P.buildPlan(normalize(r), '우빈', NOW); // 12/7 5-1 수학을 안 해서 하루 밀림
  assert.strictEqual(p.info.b3.end, '2027-01-18');
  assert.strictEqual(p.info.b8.first, '2027-01-20');
});
test('부모: 교재 고치기 (주간 계획, 이름 → 탭 이름도)', () => {
  const r = adm({ action: 'updateBook', id: 'b8', patch: { title: '5-2 수학 (개념)', tue: 1, thu: 1, status: '보류' } });
  const b = r.books.find((x) => x.id === 'b8');
  assert.deepStrictEqual([b.title, b.tue, b.status, b.mon], ['5-2 수학 (개념)', '1', '보류', '1']);
  assert.ok(ss.getSheetByName('진도_b8 5-2 수학 (개념)'));
  assert.strictEqual(r.units.b8.length, 20, '탭 이름이 바뀌어도 회차를 찾음');
  assert.strictEqual(adm({ action: 'updateBook', id: 'b8', patch: { status: '몰라' } }).error, 'BAD_BOOK');
});
test('부모: 쉬는 날 넣기·지우기', () => {
  let r = adm({ action: 'addRest', rows: [{ date: '2026-12-21', name: '여행', kid: '', bookId: '' }, { date: '2026-12-22', name: '여행', kid: '우빈', bookId: 'b4' }] });
  assert.strictEqual(r.rest.length, 10);
  const id = r.rest.find((x) => x.date === '2026-12-21').id;
  r = adm({ action: 'deleteRest', id });
  assert.strictEqual(r.rest.length, 9);
  assert.strictEqual(adm({ action: 'addRest', rows: [{ date: '12/21', name: 'x' }] }).error, 'BAD_REST');
});
test('시트에서 날짜가 Date로 바뀌어 있어도 yyyy-MM-dd로 돌려줌', () => {
  const sh = ss.getSheetByName('쉬는날');
  sh.rows[1][1] = new Date('2026-12-25T00:00:00+09:00');
  const r = kid({ action: 'list' });
  assert.ok(r.rest.some((x) => x.date === NOW), 'formatDate 거침'); // 가짜 formatDate는 NOW를 돌려줌
});

function normalize(r) {
  const units = {};
  for (const [id, list] of Object.entries(r.units)) units[id] = list.map((u) => ({ ...u, seq: Number(u.seq) }));
  return { ...r, units, done: r.done.map((d) => ({ ...d, seq: d.seq === '' ? '' : Number(d.seq) })) };
}

if (failed) { console.log(`\n${failed}개 실패`); process.exit(1); }
console.log('\n모두 통과');
