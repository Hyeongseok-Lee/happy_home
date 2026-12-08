// 실행: node study/test/plan.test.js
const assert = require('assert');
const P = require('../plan.js');

let failed = 0;
function test(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); }
}
const seed = () => P.makeSeed();
const done = (bookId, seq, date) => ({ id: bookId + seq + date, kid: '우빈', bookId, seq, date, by: '아이' });

test('인수인계 md의 완료 예정일과 같다', () => {
  const p = P.buildPlan(seed(), '우빈', '2026-12-07');
  assert.strictEqual(p.info.b4.end, '2026-12-31', '4학년 수학');
  assert.strictEqual(p.info.b5.end, '2027-01-07', '전략 이룸 60제');
  assert.strictEqual(p.info.b5.first, '2027-01-05', '전략 이룸 시작');
  assert.strictEqual(p.info.b6.end, '2027-01-12', '경시 대비 평가');
  assert.strictEqual(p.info.b3.end, '2027-01-15', '5-1 수학');
  assert.strictEqual(p.info.b2.dates[20], '2027-01-25', '영어 독해 5단원');
  assert.strictEqual(p.info.b2.dates[40], '2027-03-17', '영어 독해 10단원');
  assert.strictEqual(p.info.b2.dates[60], '2027-05-07', '영어 독해 15단원');
  assert.strictEqual(p.info.b2.end, '2027-06-23', '영어 독해 20단원');
  assert.strictEqual(p.lastDate, '2027-06-23');
});

test('xlsx 날짜별 진도 첫 주와 같다', () => {
  const p = P.buildPlan(seed(), '우빈', '2026-12-07');
  const t = (d) => p.itemsOn(d).map((x) => x.text).join(', ');
  assert.strictEqual(t('2026-12-07'), '약 25개, 1단원 1/4, 남은 진도 1/16, 1장');
  assert.strictEqual(t('2026-12-08'), '약 25개, 섹션 1, 1장');
  assert.strictEqual(t('2026-12-14'), '약 25개, 1단원 4/4, 남은 진도 4/16, 1장');
  assert.strictEqual(t('2026-12-12'), '', '토요일');
});

test('쉬는 날에는 아무것도 없다', () => {
  const p = P.buildPlan(seed(), '우빈', '2026-12-07');
  for (const d of ['2026-12-25', '2027-01-01', '2027-02-08', '2027-02-09', '2027-03-01', '2027-05-05']) {
    assert.strictEqual(p.itemsOn(d).length, 0, d);
    assert.ok(p.restName(d), d + ' 이름');
  }
});

test('하루 시간 합계 (월 135분, 화 120분)', () => {
  const p = P.buildPlan(seed(), '우빈', '2026-12-07');
  const sum = (d) => p.itemsOn(d).reduce((s, x) => s + x.min, 0);
  assert.strictEqual(sum('2026-12-07'), 135);
  assert.strictEqual(sum('2026-12-08'), 120);
});

test('어제 못 한 회차는 오늘로 밀린다', () => {
  const d = seed();
  d.done.push(done('b2', 1, '2026-12-07')); // 독해만 하고 5-1 수학은 못 함
  const p = P.buildPlan(d, '우빈', '2026-12-09');
  const txt = p.itemsOn('2026-12-09').map((x) => x.text);
  assert.ok(txt.includes('1단원 2/4'), '독해는 다음 회차');
  assert.ok(txt.includes('남은 진도 1/16'), '수학은 1회차가 다시');
  assert.strictEqual(p.info.b3.end, '2027-01-18', '5-1 수학 끝나는 날 한 번 밀림');
  // 지난 날에는 한 것만 남는다
  assert.deepStrictEqual(p.itemsOn('2026-12-07').filter((x) => x.seq !== '').map((x) => x.text), ['1단원 1/4']);
});

test('오늘 완료하면 오늘 칸에 완료로 남고, 취소하면 다시 할 일로 돌아온다', () => {
  const d = seed();
  d.done.push(done('b3', 1, '2026-12-07'));
  let p = P.buildPlan(d, '우빈', '2026-12-07');
  let it = p.itemsOn('2026-12-07').find((x) => x.bookId === 'b3');
  assert.strictEqual(it.text, '남은 진도 1/16'); assert.strictEqual(it.done, true);
  assert.strictEqual(p.itemsOn('2026-12-07').filter((x) => x.bookId === 'b3').length, 1, '오늘 분량을 더 넣지 않음');
  d.done.pop();
  p = P.buildPlan(d, '우빈', '2026-12-07');
  it = p.itemsOn('2026-12-07').find((x) => x.bookId === 'b3');
  assert.strictEqual(it.text, '남은 진도 1/16'); assert.strictEqual(it.done, false);
});

test('같은 트랙 앞 교재를 일찍 끝내면 다음 교재가 앞당겨진다', () => {
  const d = seed();
  // 4학년 수학 8섹션을 12/8~12/10에 몰아서 끝냄
  [1, 2, 3].forEach((s) => d.done.push(done('b4', s, '2026-12-08')));
  [4, 5, 6, 7, 8].forEach((s) => d.done.push(done('b4', s, '2026-12-10')));
  const p = P.buildPlan(d, '우빈', '2026-12-11');
  assert.strictEqual(p.info.b4.end, '2026-12-10');
  assert.strictEqual(p.info.b5.first, '2026-12-15', '다음 화요일부터 전략 이룸');
  assert.strictEqual(p.info.b6.end, '2026-12-22');
});

test('교재 하나만 쉬는 날', () => {
  const d = seed();
  d.rest.push({ date: '2026-12-08', name: '수학 쉼', kid: '', bookId: 'b4' });
  const p = P.buildPlan(d, '우빈', '2026-12-07');
  assert.ok(!p.itemsOn('2026-12-08').some((x) => x.bookId === 'b4'));
  assert.ok(p.itemsOn('2026-12-08').some((x) => x.bookId === 'b1'), '다른 교재는 그대로');
  assert.strictEqual(p.info.b4.first, '2026-12-10');
  assert.strictEqual(p.restName('2026-12-08'), '', '전체 쉬는 날은 아님');
});

test('매일형은 못 한 날을 밀지 않는다', () => {
  const p = P.buildPlan(seed(), '우빈', '2026-12-09');
  const w = p.itemsOn('2026-12-08').find((x) => x.bookId === 'b1');
  assert.ok(w && !w.done, '어제 단어는 못 한 것으로 남음');
  assert.strictEqual(p.itemsOn('2026-12-09').filter((x) => x.bookId === 'b1').length, 1);
});

test('보류한 교재는 배정하지 않고 다음 교재가 이어진다', () => {
  const d = seed();
  d.books.find((b) => b.id === 'b5').status = '보류';
  const p = P.buildPlan(d, '우빈', '2026-12-07');
  assert.strictEqual(p.info.b5.end, '');
  assert.strictEqual(p.info.b6.end, '2027-01-05');
});

test('주간 계획이 비면 끝나는 날을 정할 수 없고 다음 교재도 기다린다', () => {
  const d = seed();
  const b = d.books.find((x) => x.id === 'b4');
  P.DAY_KEYS.forEach((k) => (b[k] = 0));
  const p = P.buildPlan(d, '우빈', '2026-12-07');
  assert.strictEqual(p.info.b4.end, '');
  assert.strictEqual(p.info.b4.unscheduled, 8);
  assert.strictEqual(p.info.b5.end, '');
});

test('하루 2회차로 바꾸면 두 배로 빨리 끝난다', () => {
  const d = seed();
  const b = d.books.find((x) => x.id === 'b3');
  b.mon = b.wed = b.fri = 2;
  const p = P.buildPlan(d, '우빈', '2026-12-07');
  assert.strictEqual(p.itemsOn('2026-12-07').filter((x) => x.bookId === 'b3').length, 2);
  assert.strictEqual(p.info.b3.end, '2026-12-23');
});

test('도장: 그날 아침 계획을 다 하면 도장', () => {
  const d = seed();
  ['b1', 'b7'].forEach((b) => d.done.push(done(b, '', '2026-12-07')));
  d.done.push(done('b2', 1, '2026-12-07'), done('b3', 1, '2026-12-07'));
  const r = P.dayResult(d, '우빈', '2026-12-07');
  assert.deepStrictEqual([r.planned, r.done, r.stamp], [4, 4, true]);
});

test('도장: 수학을 건너뛰면 지난 날이어도 도장 없음, 못 한 회차가 그날에 보임', () => {
  const d = seed();
  ['b1', 'b7'].forEach((b) => d.done.push(done(b, '', '2026-12-07')));
  d.done.push(done('b2', 1, '2026-12-07')); // 5-1 수학 안 함
  const r = P.dayResult(d, '우빈', '2026-12-07');
  assert.strictEqual(r.stamp, false);
  const missed = r.items.filter((x) => !x.done).map((x) => x.text);
  assert.deepStrictEqual(missed, ['남은 진도 1/16']);
  // 다음 공부하는 날에는 그 회차가 계획에 들어 있음
  const r2 = P.dayResult(d, '우빈', '2026-12-09');
  assert.ok(r2.items.some((x) => x.text === '남은 진도 1/16'));
});

test('도장: 쉬는 날·주말은 도장 없음, 계획보다 더 한 것은 extra', () => {
  const d = seed();
  assert.strictEqual(P.dayResult(d, '우빈', '2026-12-12').stamp, false);
  d.done.push(done('b2', 1, '2026-12-08')); // 화요일에 독해 미리 함
  const r = P.dayResult(d, '우빈', '2026-12-08');
  assert.ok(r.items.find((x) => x.bookId === 'b2').extra);
  assert.strictEqual(r.planned, 3);
});

test('이번 주 도장 수', () => {
  const d = seed();
  for (const day of ['2026-12-07', '2026-12-08']) {
    for (const it of P.buildPlan(d, '우빈', day).itemsOn(day)) d.done.push(done(it.bookId, it.seq, day));
  }
  assert.strictEqual(P.weekStamps(d, '우빈', '2026-12-08', '2026-12-08'), 2);
});

if (failed) { console.log(`\n${failed}개 실패`); process.exit(1); }
console.log('\n모두 통과');
