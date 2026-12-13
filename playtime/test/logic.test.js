// 실행: node playtime/test/logic.test.js
const assert = require('assert');
const P = require('../logic.js');

let failed = 0;
const t = (name, fn) => { try { fn(); console.log('ok  ', name); } catch (e) { failed++; console.log('FAIL', name, '\n    ', e.message); } };
const R = (date, kind, start, promise, end) => ({ date, kind, start, promise, end });

t('한 시간과 약속보다 더 한 시간', () => {
  assert.strictEqual(P.minutes(R('2026-12-12', '게임', '15:00', '15:30', '15:40')), 40);
  assert.strictEqual(P.overBy(R('2026-12-12', '게임', '15:00', '15:30', '15:40')), 10);
  assert.strictEqual(P.overBy(R('2026-12-12', '게임', '15:00', '15:30', '15:20')), -10);
  assert.strictEqual(P.minutes(R('2026-12-12', '게임', '15:00', '15:30', '')), null);
});
t('오늘 합계와 지난 7일 하루 평균 (오늘·8일 전·하는 중은 평균에서 뺌)', () => {
  const recs = [
    R('2026-12-12', '게임', '10:00', '10:30', '10:50'), // 오늘 50분
    R('2026-12-12', '유튜브', '11:00', '11:20', ''), // 하는 중 → 안 셈
    R('2026-12-11', '게임', '10:00', '11:00', '11:10'), // 70분
    R('2026-12-05', '게임', '10:00', '10:30', '10:30'), // 7일 전 30분 → 셈
    R('2026-12-04', '게임', '10:00', '13:00', '13:00'), // 8일 전 → 안 셈
    R('2026-12-08', '만화 영상', '10:00', '10:30', '10:35'), // 35분
  ];
  const c = P.compare(recs, '2026-12-12');
  assert.strictEqual(c.today['게임'], 50);
  assert.strictEqual(c.today['유튜브'], 0);
  assert.strictEqual(c.today['합계'], 50);
  assert.strictEqual(c.avg['게임'], Math.round(100 / 7));
  assert.strictEqual(c.avg['만화 영상'], 5);
  assert.strictEqual(c.avg['합계'], Math.round(135 / 7));
  assert.strictEqual(c.hasPast, true);
  assert.strictEqual(P.compare([recs[0]], '2026-12-12').hasPast, false);
});
t('저장 전 검사', () => {
  const ok = R('2026-12-12', '게임', '15:00', '15:30', '15:40');
  assert.strictEqual(P.check(ok, '2026-12-12', '16:00'), null);
  assert.strictEqual(P.check({ ...ok, end: '' }, '2026-12-12', '15:10'), null);
  assert.match(P.check({ ...ok, date: '2026-12-13' }, '2026-12-12', '16:00'), /오늘보다 뒤/);
  assert.match(P.check({ ...ok, kind: '' }, '2026-12-12', '16:00'), /골라/);
  assert.match(P.check({ ...ok, start: '' }, '2026-12-12', '16:00'), /시작/);
  assert.match(P.check({ ...ok, promise: '14:00' }, '2026-12-12', '16:00'), /약속한 끝 시각은/);
  assert.match(P.check({ ...ok, end: '15:00' }, '2026-12-12', '16:00'), /실제로 끝난 시각은/);
  assert.match(P.check(ok, '2026-12-12', '15:30'), /아직 안 됐어/);
  assert.strictEqual(P.check(ok, '2026-12-13', '09:00'), null); // 어제 기록은 지금 시각과 상관없음
  for (const k of ['출력', '학교 과제', '기타']) assert.strictEqual(P.check({ ...ok, kind: k }, '2026-12-12', '16:00'), null); // 새 종류
  assert.strictEqual(P.check({ ...ok, kind: '게임, 유튜브' }, '2026-12-12', '16:00'), null); // 여러 개
  assert.match(P.check({ ...ok, kind: '유튜브, 게임' }, '2026-12-12', '16:00'), /골라/); // 순서가 다르면 안 됨(화면은 joinKinds로 맞춰 보냄)
  assert.match(P.check({ ...ok, kind: '게임, 게임' }, '2026-12-12', '16:00'), /골라/);
  assert.match(P.check({ ...ok, kind: '게임, 숙제' }, '2026-12-12', '16:00'), /골라/);
  assert.strictEqual(P.joinKinds(['기타', '게임', '유튜브']), '게임, 유튜브, 기타');
  assert.deepStrictEqual(P.kindsOf('게임, 유튜브'), ['게임', '유튜브']);
  { const c3 = P.compare([R('2026-12-12', '게임, 유튜브', '15:00', '16:00', '16:00')], '2026-12-12'); assert.strictEqual(c3.today['게임'], 60); assert.strictEqual(c3.today['유튜브'], 60); assert.strictEqual(c3.today['합계'], 120); }
  { const c2 = P.compare([R('2026-12-12', '학교 과제', '15:00', '15:30', '15:30'), R('2026-12-12', '게임', '16:00', '16:10', '16:10')], '2026-12-12'); assert.strictEqual(c2.today['학교 과제'], 30); assert.strictEqual(c2.today['합계'], 40); }
});
t('글자: 시간 길이, 시계', () => {
  assert.strictEqual(P.dur(0), '0분');
  assert.strictEqual(P.dur(45), '45분');
  assert.strictEqual(P.dur(60), '1시간');
  assert.strictEqual(P.dur(75), '1시간 15분');
  assert.strictEqual(P.clock('15:05'), '오후 3시 5분');
  assert.strictEqual(P.clock('12:00'), '오후 12시');
  assert.strictEqual(P.clock('00:30'), '오전 12시 30분');
  assert.strictEqual(P.clock('09:00'), '오전 9시');
});
t('시각에 분 더하기 (타이머 약속 끝 시각)', () => {
  assert.strictEqual(P.addMin('15:00', 30), '15:30');
  assert.strictEqual(P.addMin('15:45', 30), '16:15');
  assert.strictEqual(P.addMin('23:30', 29), '23:59');
  assert.strictEqual(P.addMin('23:30', 30), ''); // 자정을 넘으면 안 됨
});
t('날짜 더하기 (달·해 넘어가기)', () => {
  assert.strictEqual(P.addDays('2026-12-01', -1), '2026-11-30');
  assert.strictEqual(P.addDays('2026-12-31', 1), '2027-01-01');
});

if (failed) { console.log(`\n${failed}개 실패`); process.exit(1); } else console.log('\n모두 통과');
