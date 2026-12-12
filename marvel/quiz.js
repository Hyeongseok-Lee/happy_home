/* 우빈이의 마블 노트 — 퀴즈 만들기 (DOM 없음, Node 테스트 가능)
 *
 * makeQuiz(movies, { count, rand }) → [{ type, label, text, choices, answer, explain }]
 *   movies : 문제에 쓸 영화들 (이미 나온 영화만 넘긴다)
 *   rand   : 0~1 난수 함수 (테스트에서 고정하려고 받는다)
 * 문제 종류: 순서(먼저 나온 영화), 연도, 악당, 주인공, 묶음(어느 시리즈?)
 */
(function (root) {
  const GROUP_NAMES = { mcu: '어벤져스 세계', xmen: '엑스맨', deadpool: '데드풀', spider: '스파이더맨', venom: '베놈과 친구들', ff: '판타스틱 4', etc: '그 밖의 옛날 마블 영화' };

  function shuffle(a, rand) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  const pick = (a, rand) => a[Math.floor(rand() * a.length)];
  const uniq = (a) => a.filter((v, i) => v && a.indexOf(v) === i);

  // 받침이 있으면 a, 없으면 b를 붙인다 (예: 은/는). 끝이 숫자면 읽는 소리로 따진다
  function josa(word, a, b) {
    const s = String(word).replace(/[^0-9A-Za-z\uAC00-\uD7A3]+$/, '');
    const c = s.slice(-1);
    let has;
    if (/[0-9]/.test(c)) has = '013678'.includes(c);
    else if (/[\uAC00-\uD7A3]/.test(c)) has = (c.charCodeAt(0) - 0xac00) % 28 > 0;
    else has = /[lmnr]/i.test(c);
    return word + (has ? a : b);
  }
  const T = (m) => `「${m.title}」`;
  const topic = (m) => josa(T(m).slice(0, -1), '」은', '」는'); // 「제목」은/는
  const is = (w) => josa(w, '이에요', '예요');

  // 정답 하나 + 오답 n개를 섞어서 { choices, answer }
  function withWrong(right, pool, n, rand) {
    const wrong = shuffle(uniq(pool).filter((v) => v !== right), rand).slice(0, n);
    if (wrong.length < n) return null;
    const choices = shuffle([right].concat(wrong), rand);
    return { choices: choices, answer: choices.indexOf(right) };
  }

  const MAKERS = {
    // 두 영화 중 먼저 나온 것. 나온 해가 다른 영화끼리만 (같은 해는 헷갈리니까)
    order(m, all, rand) {
      const other = shuffle(all.filter((x) => x.year !== m.year), rand)[0];
      if (!other) return null;
      const choices = shuffle([m, other], rand);
      const first = m.year < other.year ? m : other;
      return {
        label: '순서', text: '둘 중에 먼저 나온 건?',
        choices: choices.map((x) => x.title), answer: choices.indexOf(first),
        explain: `${topic(first)} ${first.year}년, ${topic(first === m ? other : m)} ${(first === m ? other : m).year}년에 나왔어요.`,
      };
    },
    // 나온 해. 보기는 가까운 해들
    year(m, all, rand) {
      const near = [];
      for (let d = -4; d <= 4; d++) if (d) near.push(String(m.year + d));
      const q = withWrong(String(m.year), near, 3, rand);
      if (!q) return null;
      q.choices = q.choices.slice().sort();
      q.answer = q.choices.indexOf(String(m.year));
      return Object.assign(q, { label: '연도', text: `${topic(m)} 몇 년에 나왔을까?`, explain: `${topic(m)} ${m.year}년에 나왔어요.`, choices: q.choices.map((y) => y + '년') });
    },
    villain(m, all, rand) {
      if (!m.villain) return null;
      const q = withWrong(m.villain, all.map((x) => x.villain), 3, rand);
      return q && Object.assign(q, { label: '악당', text: `${T(m)}에 나오는 악당은?`, explain: `${T(m)}의 악당은 ${is(m.villain)}.` });
    },
    // 주인공. 제목에 주인공 이름이 들어 있으면 너무 쉬우니까 뺀다
    hero(m, all, rand) {
      if (!m.hero || m.title.replace(/\s/g, '').includes(m.hero.replace(/\s/g, ''))) return null;
      const q = withWrong(m.hero, all.map((x) => x.hero), 3, rand);
      return q && Object.assign(q, { label: '주인공', text: `${T(m)}의 주인공 히어로는?`, explain: `${T(m)}의 주인공은 ${is(m.hero)}.` });
    },
    // 어느 묶음? 제목에 묶음 이름이 보이면(예: 엑스맨 2) 너무 쉬우니까 뺀다
    group(m, all, rand) {
      if (/엑스맨|데드풀|스파이더맨|베놈|판타스틱/.test(m.title) && m.group !== 'mcu') return null;
      if (m.also) return null; // 두 묶음에 다 있는 영화는 정답이 둘이라 뺀다
      const q = withWrong(GROUP_NAMES[m.group], Object.keys(GROUP_NAMES).map((k) => GROUP_NAMES[k]), 3, rand);
      return q && Object.assign(q, { label: '시리즈', text: `${topic(m)} 어느 묶음에 들어 있을까?`, explain: `${topic(m)} "${GROUP_NAMES[m.group]}"에 있어요.` });
    },
  };
  const TYPES = Object.keys(MAKERS);

  function makeQuiz(movies, opt) {
    opt = opt || {};
    const rand = opt.rand || Math.random;
    const count = opt.count || 10;
    const out = [];
    const used = {};
    // 종류를 골고루: 종류 순서를 섞어 돌아가며 만들고, 못 만들면 다른 종류로
    let types = shuffle(TYPES, rand);
    let tries = 0;
    while (out.length < count && tries < count * 40) {
      tries++;
      const type = types[out.length % types.length];
      const left = movies.filter((m) => !used[m.id]);
      if (!left.length) break;
      const m = pick(left, rand);
      let t = type;
      let q = MAKERS[t](m, movies, rand);
      if (!q) { t = pick(TYPES, rand); q = MAKERS[t](m, movies, rand); }
      if (!q) continue;
      used[m.id] = true;
      out.push(Object.assign({ type: t }, q));
      if (out.length % types.length === 0) types = shuffle(TYPES, rand);
    }
    return out;
  }

  // 점수에 맞는 한마디
  function cheer(score, total) {
    const r = total ? score / total : 0;
    if (r === 1) return '만점! 진짜 마블 박사네! 🏆';
    if (r >= 0.8) return '대단해! 거의 다 맞혔어! 🦸';
    if (r >= 0.5) return '잘했어! 영화를 더 보면 더 잘 맞힐 거야! 🎬';
    return '괜찮아! 다시 하면 더 잘할 수 있어! 💪';
  }

  const api = { makeQuiz: makeQuiz, cheer: cheer, josa: josa, TYPES: TYPES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Quiz = api;
})(this);
