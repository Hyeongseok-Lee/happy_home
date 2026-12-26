// node allowance/test/bonus.test.js — 가짜 구글 시트와 가짜 예전 doPost로 Bonus.gs를 확인
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');

const HEAD = ['id', 'date', 'kid', 'item', 'amount', 'type', 'memo', 'createdAt'];
function server({ admin = "'9999'", head = HEAD } = {}) {
  const rows = [head.slice()];
  const strip = (v) => (typeof v === 'string' && v[0] === "'" ? v.slice(1) : v);
  const sh = { getLastColumn: () => head.length, getRange: () => ({ getValues: () => [rows[0]] }), appendRow: (r) => rows.push(r.map(strip)) };
  const out = (t) => ({ getContent: () => t, setMimeType() { return this; } });
  const ctx = vm.createContext({
    rows, passed: [],
    ContentService: { createTextOutput: out, MimeType: { JSON: 1 } },
    SpreadsheetApp: { getActive: () => ({ getSheetByName: (n) => (n === '사용내역' ? sh : null) }), flush() {} },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { getUuid: () => 'uuid-1', formatDate: () => '2026-12-26' },
  });
  vm.runInContext(`${admin == null ? '' : `const ADMIN_PIN = ${admin};`}
    function doPostBase_(e) {
      const b = JSON.parse(e.postData.contents); passed.push(b.action);
      const o = b.pin === '1111' ? { ok: true, spend: rows.slice(1), wish: [] } : { ok: false, error: 'PIN' };
      return ContentService.createTextOutput(JSON.stringify(o));
    }`, ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps-script/Bonus.gs'), 'utf8'), ctx);
  return { ctx, rows, post: (b) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(b) } }).getContent()) };
}
const row = { kid: '우빈', date: '2026-12-25', item: '크리스마스 용돈', amount: 50000, type: '추가', memo: '메모' };
const ok = { action: 'addBonus', pin: '1111', adminPin: '9999', row };

// 부모 PIN이 맞으면 한 줄 적는다
let s = server(), r = s.post(ok);
assert.strictEqual(r.ok, true); assert.strictEqual(r.bonusId, 'uuid-1'); assert.strictEqual(r.spend.length, 1);
assert.deepStrictEqual(s.rows[1].slice(0, 7), ['uuid-1', '2026-12-25', '우빈', '크리스마스 용돈', 50000, '추가', '메모']);

// 막아야 하는 것: 모두 아무것도 적지 않는다
s = server();
const bad = (b, error) => { assert.strictEqual(s.post(b).error, error); assert.strictEqual(s.rows.length, 1); };
bad({ ...ok, adminPin: '1111' }, 'ADMIN_PIN');           // 가족 PIN으로는 안 됨
bad({ ...ok, adminPin: undefined }, 'ADMIN_PIN');
bad({ ...ok, pin: '0000' }, 'PIN');
bad({ action: 'add', sheet: 'spend', pin: '1111', row }, 'NOT_ALLOWED'); // 보통 기록으로 몰래 넣기
bad({ action: 'add', sheet: 'spend', pin: '1111', row: { ...row, type: ' 추가 ' } }, 'NOT_ALLOWED');
bad({ action: 'update', sheet: 'spend', pin: '1111', id: 'x', patch: { type: '추가' } }, 'NOT_ALLOWED');
for (const amount of [0, -1, 1.5, 'abc', 10000001]) bad({ ...ok, row: { ...row, amount } }, 'BAD_AMOUNT');
bad({ ...ok, row: { ...row, date: '2026-12-27' } }, 'BAD_DATE');
bad({ ...ok, row: { ...row, kid: '누구' } }, 'BAD_ROW');
bad({ ...ok, row: { ...row, item: ' ' } }, 'BAD_ROW');

// 환불: 부모 PIN이 맞을 때만 예전 코드로 넘긴다
const refund = { action: 'add', sheet: 'spend', pin: '1111', row: { ...row, type: '환불' } };
s = server();
bad(refund, 'ADMIN_PIN'); bad({ ...refund, adminPin: '1111' }, 'ADMIN_PIN');
bad({ ...refund, row: { ...row, type: '환불 ' } }, 'ADMIN_PIN');
bad({ action: 'update', sheet: 'spend', pin: '1111', id: 'x', patch: { type: '환불' } }, 'NOT_ALLOWED');
bad({ ...refund, row: { ...row, type: '사용', amount: -5000 } }, 'BAD_AMOUNT');
assert.deepStrictEqual([...s.ctx.passed], []);
assert.strictEqual(s.post({ ...refund, adminPin: '9999' }).ok, true);
assert.deepStrictEqual([...s.ctx.passed], ['add']);

// 부모 PIN이 설정되지 않았으면 빈 PIN으로도 못 한다
for (const admin of [null, "''"]) { s = server({ admin }); bad({ ...ok, adminPin: '' }, 'NO_SETUP'); }
s = server({ head: HEAD.slice(0, 5) }); bad(ok, 'BAD_SHEET');

// 나머지 요청은 예전 코드로 넘긴다
s = server();
s.post({ action: 'add', sheet: 'spend', pin: '1111', row: { ...row, type: '사용', item: '추가' } });
s.post({ action: 'update', sheet: 'wish', pin: '1111', id: 'w', patch: { status: '안삼' } }); s.post({ action: 'delete', pin: '1111' }); s.post({ action: 'list', pin: '1111' });
assert.deepStrictEqual([...s.ctx.passed], ['add', 'update', 'delete', 'list']);
console.log('bonus.test.js 통과');
