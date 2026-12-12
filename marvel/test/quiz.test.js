// 실행: node marvel/test/quiz.test.js
const assert = require('assert');
const { MOVIES, GROUPS, released } = require('../movies.js');
const { makeQuiz, josa, cheer } = require('../quiz.js');

let failed = 0;
const t = (name, fn) => { try { fn(); console.log('ok  ', name); } catch (e) { failed++; console.log('FAIL', name, '\n    ', e.message); } };
const seeded = (s) => () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };

t('영화 id는 겹치지 않고 모양이 맞다', () => {
  const ids = MOVIES.map((m) => m.id);
  assert.strictEqual(new Set(ids).size, ids.length);
  ids.forEach((id) => assert.match(id, /^[a-z0-9-]{1,40}$/));
});
t('모든 영화의 묶음이 있고, 묶음 안에서 나온 순서대로다', () => {
  for (const g of GROUPS) {
    const ms = MOVIES.filter((m) => m.group === g.key);
    assert.ok(ms.length, g.key);
    for (let i = 1; i < ms.length; i++) assert.ok(ms[i - 1].ym <= ms[i].ym, ms[i].title);
  }
  MOVIES.forEach((m) => assert.ok(GROUPS.some((g) => g.key === m.group), m.title));
});
t('톰 홀랜드 스파이더맨은 두 묶음에 보이고, 영화 수는 한 번만 센다', () => {
  const sp = require('../movies.js').groupMovies('spider');
  assert.deepStrictEqual(sp.filter((x) => x.sub === '톰 홀랜드 스파이더맨').map((x) => x.m.id), ['homecoming', 'far-from-home', 'no-way-home', 'brand-new-day']);
  assert.strictEqual(sp[5].m.id, 'homecoming'); // 앤드류 가필드 다음
  assert.strictEqual(sp.length, 12);
  assert.strictEqual(sp[11].m.id, 'beyond-the-spider-verse');
  assert.strictEqual(require('../movies.js').groupMovies('mcu').length, 50);
  assert.deepStrictEqual(require('../movies.js').groupMovies('deadpool').map((x) => x.m.id), ['deadpool', 'deadpool-2', 'deadpool-wolverine']);
  assert.deepStrictEqual(require('../movies.js').groupMovies('ff').map((x) => x.m.id), ['fantastic-four-2005', 'rise-of-silver-surfer', 'fantastic-four-2015', 'fantastic-four-first-steps']);
});
t('히어로별: 어벤져스 세계 영화가 모두 딱 한 칸에 들어 있다', () => {
  const { MCU_HEROES, groupMovies } = require('../movies.js');
  const ids = MCU_HEROES.flatMap((h) => h[1]);
  const mcu = MOVIES.filter((m) => m.group === 'mcu').map((m) => m.id);
  assert.strictEqual(new Set(ids).size, ids.length, '두 칸에 들어간 영화가 있다');
  assert.deepStrictEqual(ids.slice().sort(), mcu.slice().sort());
  for (const h of MCU_HEROES) { // 칸 안에서는 나온 순서
    const ms = h[1].map((id) => MOVIES.find((m) => m.id === id));
    for (let i = 1; i < ms.length; i++) assert.ok(ms[i - 1].ym <= ms[i].ym, h[0]);
  }
  assert.strictEqual(groupMovies('mcu', true).length, 50);
  assert.strictEqual(groupMovies('mcu', true)[0].sub, '아이언맨');
});
t('개봉 예정 영화는 그 날부터 본 영화로 칠 수 있다', () => {
  const d = MOVIES.find((m) => m.id === 'doomsday');
  assert.strictEqual(released(d, '2026-12-15'), false);
  assert.strictEqual(released(d, '2026-12-16'), true);
  assert.strictEqual(released(MOVIES.find((m) => m.id === 'iron-man'), '2026-12-12'), true);
});
t('드라마·애니메이션 표시, 날짜 모르는 개봉 예정', () => {
  const by = (id) => MOVIES.find((m) => m.id === id);
  assert.strictEqual(by('she-hulk').kind, '드라마');
  assert.strictEqual(by('eyes-of-wakanda').kind, '애니메이션');
  assert.strictEqual(by('iron-man').kind, '영화');
  assert.strictEqual(released(by('black-panther-3'), '2030-01-01'), false);
  assert.strictEqual(require('../movies.js').opensText(by('black-panther-3')), '2028년');
  assert.strictEqual(require('../movies.js').opensText(by('doomsday')), '2026년 12월 16일');
});
t('은/는, 이에요/예요가 맞게 붙는다', () => {
  assert.strictEqual(josa('아이언맨', '은', '는'), '아이언맨은');
  assert.strictEqual(josa('아이언맨 2', '은', '는'), '아이언맨 2는');
  assert.strictEqual(josa('아이언맨 3', '은', '는'), '아이언맨 3은');
  assert.strictEqual(josa('썬더볼츠*', '은', '는'), '썬더볼츠*는');
  assert.strictEqual(josa('타노스', '이에요', '예요'), '타노스예요');
  assert.strictEqual(josa('로키', '이에요', '예요'), '로키예요');
  assert.strictEqual(josa('정복자 캉', '이에요', '예요'), '정복자 캉이에요');
});
t('퀴즈: 10문제, 영화가 겹치지 않고, 정답이 보기에 있고, 보기가 겹치지 않는다', () => {
  const ms = MOVIES.filter((m) => released(m, '2026-12-12'));
  for (let seed = 1; seed <= 200; seed++) {
    const qs = makeQuiz(ms, { rand: seeded(seed) });
    assert.strictEqual(qs.length, 10, 'seed ' + seed);
    for (const q of qs) {
      assert.ok(q.answer >= 0 && q.answer < q.choices.length, q.text);
      assert.strictEqual(new Set(q.choices).size, q.choices.length, q.text);
      assert.ok(q.explain && q.label);
    }
  }
});
t('퀴즈: 순서 문제의 정답이 진짜 먼저 나온 영화다', () => {
  const ms = MOVIES.filter((m) => released(m, '2026-12-12'));
  const year = Object.fromEntries(ms.map((m) => [m.title, m.year]));
  let n = 0;
  for (let seed = 1; seed <= 100; seed++) {
    for (const q of makeQuiz(ms, { rand: seeded(seed) }).filter((x) => x.type === 'order')) {
      const other = q.choices[1 - q.answer];
      assert.ok(year[q.choices[q.answer]] < year[other], q.choices.join(' / '));
      n++;
    }
  }
  assert.ok(n > 0);
});
t('퀴즈: 다섯 종류가 다 나온다', () => {
  const ms = MOVIES.filter((m) => released(m, '2026-12-12'));
  const types = new Set();
  for (let seed = 1; seed <= 30; seed++) makeQuiz(ms, { rand: seeded(seed) }).forEach((q) => types.add(q.type));
  assert.deepStrictEqual([...types].sort(), ['group', 'hero', 'order', 'villain', 'year']);
});
t('퀴즈: 본 영화가 적어도 멈추지 않는다', () => {
  const ms = MOVIES.filter((m) => ['iron-man', 'avengers', 'thor', 'logan', 'venom', 'blade', 'deadpool', 'guardians'].includes(m.id));
  const qs = makeQuiz(ms, { rand: seeded(7) });
  assert.ok(qs.length >= 1 && qs.length <= 8);
});
t('점수 한마디', () => {
  assert.match(cheer(10, 10), /만점/);
  assert.match(cheer(3, 10), /괜찮아/);
});

if (failed) { console.log(`\n${failed}개 실패`); process.exit(1); } else console.log('\n모두 통과');
