// 실행: node yongdon/test/ledger.test.js
const assert = require('assert');
const L = require('../ledger.js');

let n = 0;
const r = (date, kind, cat, item, amount) => ({ id: 'r' + ++n, date, kind, cat, item, amount, at: date + 'T00:00:' + String(n).padStart(2, '0') });
const T = '2026-12-12';

// 시작 전
assert.strictEqual(L.summarize([], T).started, false);
assert.strictEqual(L.check([], { kind: '나감', date: T, cat: '기타', item: 'x', amount: 1 }, T), '먼저 지금 가진 돈을 적고 시작해 줘.');
assert.strictEqual(L.check([], { kind: '시작', date: T, amount: 0 }, T), null, '0원으로 시작할 수 있다');
assert.ok(L.check([], { kind: '시작', date: '2026-12-13', amount: 0 }, T), '미래 날짜 안 됨');

const recs = [
  r('2026-10-05', '시작', '', '처음 가진 돈', 10000),
  r('2026-10-05', '들어옴', '용돈', '10월 용돈', 20000),
  r('2026-10-20', '나감', '간식·음식', '과자', 3000),
  r('2026-10-21', '나감', '간식·음식', '음료수', 1500),
  r('2026-12-01', '들어옴', '용돈', '12월 용돈', 20000),
  r('2026-12-02', '나감', '게임·앱', '게임 아이템', 5000),
];
const s = L.summarize(recs, T);
assert.deepStrictEqual(s.order, ['2026-10', '2026-11', '2026-12'], '기록 없는 11월도 들어간다');
assert.strictEqual(s.balance, 10000 + 20000 - 3000 - 1500 + 20000 - 5000);
assert.strictEqual(s.months['2026-10'].in, 20000);
assert.strictEqual(s.months['2026-10'].out, 4500);
assert.strictEqual(s.months['2026-10'].outByCat['간식·음식'], 4500);
assert.strictEqual(s.months['2026-10'].startAmount, 10000);
assert.strictEqual(s.months['2026-11'].end, 25500);
assert.strictEqual(s.months['2026-11'].begin, 25500);
assert.strictEqual(s.months['2026-12'].end, s.balance);

// 저장 검사
const out = (amount, date = T) => ({ kind: '나감', date, cat: '기타', item: '선물', amount });
assert.strictEqual(L.check(recs, out(40500), T), null, '가진 돈 전부는 쓸 수 있다');
assert.ok(L.check(recs, out(40501), T), '가진 돈보다 많이는 못 쓴다');
// 10월 6일에 쓰면, 그 뒤 10월 20·21일 기록까지 따져서 0원 밑으로 내려가는지 본다
assert.ok(L.check(recs, out(25501, '2026-10-06'), T), '뒤에 쓴 기록 때문에 모자라게 되면 안 된다');
assert.strictEqual(L.check(recs, out(25500, '2026-10-06'), T), null, '뒤의 기록까지 다 해도 0원이면 된다');
assert.ok(L.check(recs, out(100, '2026-10-01'), T), '시작 전 날짜는 안 된다');
assert.ok(L.check(recs, { ...out(100), cat: '없는종류' }, T), '종류는 목록에서');
assert.ok(L.check(recs, { ...out(100), item: '  ' }, T), '내용 필요');
assert.ok(L.check(recs, out(0), T), '0원 안 됨');
assert.ok(L.check(recs, out(1.5), T), '소수 안 됨');
assert.ok(L.check(recs, { kind: '시작', date: T, amount: 1 }, T), '시작은 하나만');

// 고치기: 10월 20일 과자를 28501원으로 바꾸면 다음 날 음료수에서 모자라서 안 된다 (자기 자신은 빼고 계산)
const snack = recs[2], allowance = recs[1];
assert.ok(L.check(recs, { ...snack, amount: 28501 }, T, snack.id));
assert.strictEqual(L.check(recs, { ...snack, amount: 28500 }, T, snack.id), null);
// 시작한 돈 고치기
const start = recs[0];
assert.strictEqual(L.check(recs, { ...start, amount: 0 }, T, start.id), null, '0원으로 시작해도 용돈이 먼저 들어와서 괜찮다');
assert.ok(L.check(recs, { ...start, date: '2026-11-01' }, T, start.id), '시작 날짜를 기록보다 늦게 못 바꾼다');

// 지우기
assert.ok(L.checkRemove(recs, start.id), '다른 기록이 있으면 시작은 못 지움');
// 돈이 빠듯한 예시: 0원으로 시작 → 용돈 5000 → 4000 씀
const tight = [r('2026-11-01', '시작', '', '처음 가진 돈', 0), r('2026-11-02', '들어옴', '용돈', '용돈', 5000), r('2026-11-03', '나감', '기타', '선물', 4000)];
assert.ok(L.checkRemove(tight, tight[1].id), '용돈을 지우면 모자라게 되므로 안 됨');
assert.ok(L.check(tight, { ...tight[1], date: '2026-11-04' }, T, tight[1].id), '용돈 날짜를 쓴 날 뒤로 미루면 모자란다');
assert.ok(L.check(tight, { ...tight[1], amount: 3999 }, T, tight[1].id), '용돈을 줄이면 모자란다');
assert.strictEqual(L.check(tight, { ...tight[1], amount: 4000 }, T, tight[1].id), null);
assert.strictEqual(L.checkRemove(recs, recs[5].id), null, '쓴 돈은 지울 수 있다');
assert.strictEqual(L.checkRemove([start], start.id), null, '시작만 있으면 지울 수 있다');

// 오늘 이후 기록은 계산에서 빠진다 (시트에 직접 적은 경우)
assert.strictEqual(L.summarize(recs.concat([r('2026-12-30', '나감', '기타', '미래', 1000)]), T).balance, s.balance);

console.log('ledger.test.js: 모두 통과');
