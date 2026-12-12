/* 우빈이의 마블 노트 — 화면 */
const CONFIG = {
  API_URL: 'https://script.google.com/macros/s/AKfycbxRxnSlo-rZ42q91i7s0l42bjEgE6RqS9wSujG7nRceUAZnqdng_SEL0H9nXIMehw01/exec', // Apps Script 웹 앱 URL (…/exec). 비워 두면 이 기기에만 저장하는 체험 모드
};
const { GROUPS, MOVIES, groupMovies, released, opensText } = Movies;
const { makeQuiz, cheer } = Quiz;

/* ===== 공통 ===== */
const $ = (id) => document.getElementById(id);
const KST = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
const todayStr = () => KST.format(new Date()); // 기기 설정과 상관없이 항상 한국 날짜
const normDate = (v) => {
  const s = String(v || '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s.replace(/\s*\(.*\)\s*$/, ''));
  return isNaN(d) ? '' : KST.format(d);
};
const longDate = (s) => { const [y, m, d] = s.split('-').map(Number); return `${y}년 ${m}월 ${d}일`; };
const starText = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);

function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) n.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c != null && c !== false) n.append(c instanceof Node ? c : String(c));
  return n;
}
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};
function setMsg(n, text, kind) { n.textContent = text || ''; n.className = 'msg' + (kind ? ' ' + kind : ''); }

/* ===== 데이터 ===== */
let recs = {}; // 영화ID → { seen, want, date, stars, note, at }
let loaded = false;
const ui = { tab: 'list', filter: 'all', closed: {}, byHero: store.get('marvel-by-hero') === '1' };

// 주소 끝에 ?sample 을 붙이면 예시 기록으로 보는 샘플 모드 (구글 시트와 상관없음, 이 기기에만 저장)
const SAMPLE = new URLSearchParams(location.search).get('sample');
const DEMO = SAMPLE != null || !CONFIG.API_URL;
const DEMO_KEY = SAMPLE != null ? 'marvel-sample-v1' : 'marvel-demo-v1';
const PIN_KEY = 'marvel-pin';
const BEST_KEY = SAMPLE != null ? 'marvel-sample-best' : 'marvel-quiz-best';
if (SAMPLE != null) setupSample();

function setupSample() {
  if (SAMPLE !== 'reset' && store.get(DEMO_KEY)) return;
  const s = (id, date, stars, note) => ({ id, title: MOVIES.find((m) => m.id === id).title, seen: true, want: false, date, stars, note, at: (date || '2026-08-01') + 'T10:00:00' });
  const w = (id) => ({ id, title: MOVIES.find((m) => m.id === id).title, seen: false, want: true, date: '', stars: 0, note: '', at: '2026-12-01T10:00:00' });
  store.set(DEMO_KEY, JSON.stringify([
    s('iron-man', '2026-09-05', 5, '아이언맨 슈트 만드는 장면이 제일 멋있었어!'),
    s('incredible-hulk', '2026-09-12', 3, ''),
    s('thor', '2026-09-20', 4, '망치가 돌아오는 게 신기해'),
    s('first-avenger', '2026-10-03', 4, ''),
    s('avengers', '2026-10-10', 5, '다 같이 싸우는 장면 최고!'),
    s('guardians', '2026-11-02', 5, '그루트 귀여워'),
    s('homecoming', '2026-11-20', 4, ''),
    s('spider-man', '', 3, ''),
    w('infinity-war'), w('black-panther'), w('doomsday'),
  ]));
}

function demoApi(body) {
  let list = [];
  try { list = JSON.parse(store.get(DEMO_KEY)) || []; } catch {}
  if (body.action === 'save') {
    const r = { ...body.row, at: new Date().toISOString() };
    list = list.filter((x) => x.id !== r.id);
    if (r.seen || r.want) list.push(r);
  }
  store.set(DEMO_KEY, JSON.stringify(list));
  return Promise.resolve({ ok: true, records: list });
}

async function api(body) {
  if (DEMO) return demoApi(body);
  const pin = store.get(PIN_KEY);
  if (!pin) { askPin(); throw new Error('PIN이 필요해요.'); }
  busy(body.action === 'list' ? '불러오는 중이에요…' : '저장하는 중이에요…');
  let json;
  try {
    const res = await fetch(CONFIG.API_URL, { method: 'POST', body: JSON.stringify({ ...body, pin }) });
    json = await res.json();
  } catch {
    throw new Error('인터넷 연결을 확인해 줘.');
  } finally {
    busy(null);
  }
  if (!json.ok) {
    if (json.error === 'PIN') { store.del(PIN_KEY); askPin('PIN이 맞지 않아요.'); }
    const msgs = { PIN: 'PIN이 맞지 않아요.', NO_SETUP: '구글 시트 준비가 아직 안 됐어요. 엄마 아빠에게 말해 줘.', BAD_ROW: '적은 내용을 다시 확인해 줘.' };
    throw new Error(msgs[json.error] || '저장하지 못했어요. (' + json.error + ')');
  }
  return json;
}

let busyN = 0;
function busy(label) {
  busyN = Math.max(0, busyN + (label ? 1 : -1));
  let chip = $('busyChip');
  if (!chip) { chip = el('div', { id: 'busyChip', class: 'busy-chip', role: 'status', 'aria-live': 'polite' }); document.body.append(chip); }
  chip.classList.toggle('on', busyN > 0);
  if (label) chip.replaceChildren(el('span', { class: 'spin', 'aria-hidden': 'true' }), label);
}

function setData(r) {
  recs = {};
  for (const x of r.records || []) {
    if (!x.id) continue;
    recs[x.id] = { seen: !!x.seen, want: !!x.want, date: normDate(x.date), stars: Number(x.stars) || 0, note: x.note || '', at: x.at || '' };
  }
}

async function load() {
  try {
    setData(await api({ action: 'list' }));
    setBanner();
  } catch (e) {
    setBanner('기록을 불러오지 못했어요: ' + e.message, true);
  }
  loaded = true;
  render();
}

function setBanner(text, isErr) {
  const b = $('banner'); b.replaceChildren();
  if (SAMPLE != null) b.append(el('div', { class: 'banner' }, '샘플 모드예요. 연습용 예시 기록이에요. 여기서 고친 건 이 기기에만 저장돼요.'));
  else if (DEMO) b.append(el('div', { class: 'banner' }, '체험 모드예요. 기록이 이 기기에만 저장돼요. app.js의 API_URL을 채우면 구글 시트에 저장돼요.'));
  if (text) b.append(el('div', { class: 'banner' + (isErr ? ' err' : '') }, text));
}

/* ===== 화면 ===== */
function setTab(tab) {
  ui.tab = tab;
  $('tabList').setAttribute('aria-selected', String(tab === 'list'));
  $('tabQuiz').setAttribute('aria-selected', String(tab === 'quiz'));
  render();
}
$('tabList').addEventListener('click', () => setTab('list'));
$('tabQuiz').addEventListener('click', () => setTab('quiz'));

function render() {
  const app = $('app');
  if (!loaded) { app.replaceChildren(el('div', { class: 'loading-box' }, el('span', { class: 'spin dark', 'aria-hidden': 'true' }), '구글 시트에서 불러오는 중이에요…')); return; }
  if (ui.tab === 'quiz') { app.replaceChildren(quizView()); return; }
  app.replaceChildren(summaryCard(), filterRow(), ...groupCards());
}

function summaryCard() {
  const t = todayStr();
  const out = MOVIES.filter((m) => released(m, t));
  const seen = out.filter((m) => recs[m.id] && recs[m.id].seen);
  const want = MOVIES.filter((m) => recs[m.id] && recs[m.id].want).length;
  const five = seen.filter((m) => recs[m.id].stars === 5).length;
  const soon = MOVIES.length - out.length;
  // 최근 본 영화: 마지막으로 저장한 시각으로
  const last = seen.slice().sort((a, b) => (recs[a.id].at < recs[b.id].at ? 1 : recs[a.id].at > recs[b.id].at ? -1 : 0))[0];
  const best = store.get(BEST_KEY);
  const pct = out.length ? (seen.length / out.length) * 100 : 0;
  const stat = (k, v) => el('div', { class: 'stat' }, el('div', { class: 'k' }, k), el('div', { class: 'v', title: v }, v));
  return el('section', { class: 'sum' },
    el('div', {},
      el('div', { style: 'font-weight:700;color:var(--red-deep)' }, '지금까지 본 마블 영화·드라마'),
      el('div', { class: 'big num' }, `${seen.length}편 `, el('small', {}, `/ ${out.length}편`)),
      el('div', { class: 'progress', role: 'img', 'aria-label': `나온 작품 ${out.length}편 중 ${seen.length}편을 봤어요` }, el('div', { style: `width:${pct.toFixed(1)}%` })),
      el('div', { style: 'font-size:14px;color:var(--muted);margin-top:6px' },
        seen.length === out.length && out.length ? '나온 작품을 전부 봤어! 🏆' : `${out.length - seen.length}편 남았어요.`,
        soon ? ` 앞으로 나올 작품도 ${soon}편 있어요.` : '')),
    el('div', { class: 'stats' },
      stat('💖 보고 싶은 영화', `${want}편`),
      stat('⭐ 별 5개 준 영화', `${five}편`),
      stat('🎬 최근에 본 영화', last ? last.title : '아직 없어요'),
      stat('🏆 퀴즈 최고 점수', best ? `${best}점` : '아직 없어요')));
}

const FILTERS = [['all', '전체'], ['seen', '본 영화'], ['unseen', '안 본 영화'], ['want', '보고 싶어']];
function filterRow() {
  return el('div', { class: 'filters', role: 'group', 'aria-label': '영화 고르기' },
    FILTERS.map(([k, label]) => el('button', { class: 'chip', type: 'button', 'aria-pressed': String(ui.filter === k), onclick: () => { ui.filter = k; render(); } }, label)));
}

function matches(m) {
  const r = recs[m.id];
  if (ui.filter === 'seen') return !!(r && r.seen);
  if (ui.filter === 'unseen') return !(r && r.seen);
  if (ui.filter === 'want') return !!(r && r.want);
  return true;
}

function groupCards() {
  const t = todayStr();
  const cards = [];
  for (const g of GROUPS) {
    const hero = g.key === 'mcu' && ui.byHero;
    const all = groupMovies(g.key, hero);
    const shown = all.filter((x) => matches(x.m));
    if (!shown.length) continue;
    const seenN = all.filter((x) => recs[x.m.id] && recs[x.m.id].seen).length;
    const body = el('div', { class: 'g-body' });
    if (g.key === 'mcu') body.append(modeSeg());
    body.append(el('p', { class: 'g-note' }, hero ? '히어로별로 모았어요. 같은 히어로 안에서는 나온 순서예요.' : g.note));
    let sub = null;
    for (const x of shown) {
      if (x.sub && x.sub !== sub) { sub = x.sub; body.append(el('div', { class: 'sub' }, sub)); }
      // 번호: 나온 순서로 볼 때는 묶음 전체에서, 히어로별로 볼 때는 그 히어로 칸 안에서
      const no = hero ? all.filter((y) => y.sub === x.sub).indexOf(x) + 1 : all.indexOf(x) + 1;
      body.append(movieRow(x.m, no, t));
    }
    const d = el('details', { class: 'group' },
      el('summary', {},
        el('span', { class: 'g-emoji', 'aria-hidden': 'true' }, g.emoji),
        el('span', {}, el('div', { class: 'g-name' }, g.name), el('div', { class: 'g-count' }, `${all.length}편 중 ${seenN}편 봤어요`))),
      body);
    d.open = !ui.closed[g.key];
    d.addEventListener('toggle', () => { ui.closed[g.key] = !d.open; });
    cards.push(d);
  }
  if (!cards.length) cards.push(el('div', { class: 'card empty' }, ui.filter === 'want' ? '아직 "보고 싶어"로 표시한 영화가 없어요. 영화를 눌러서 표시해 봐!' : '여기에 맞는 영화가 없어요.'));
  return cards;
}

// 어벤져스 세계: 나온 순서 ↔ 히어로별
function modeSeg() {
  const set = (v) => { ui.byHero = v; store.set('marvel-by-hero', v ? '1' : '0'); render(); };
  return el('div', { class: 'mode-seg', role: 'group', 'aria-label': '어벤져스 세계 보는 방법' },
    el('button', { type: 'button', 'aria-pressed': String(!ui.byHero), onclick: () => set(false) }, '📅 나온 순서'),
    el('button', { type: 'button', 'aria-pressed': String(ui.byHero), onclick: () => set(true) }, '🦸 히어로별'));
}

function movieRow(m, no, t) {
  const r = recs[m.id];
  const out = released(m, t);
  const meta = [el('span', {}, `${m.year}년`)];
  if (m.kind !== '영화') meta.push(el('span', { class: 'tag kind' }, m.kind === '드라마' ? '📺 드라마' : '🎨 애니메이션'));
  if (!out) meta.push(el('span', { class: 'tag soon' }, `${opensText(m)} 개봉 예정`));
  if (m.adult) meta.push(el('span', { class: 'tag adult' }, '청소년 관람불가'));
  const right = r && r.seen
    ? el('span', { class: 'right' }, el('span', { class: 'tag seen' }, '봤어요'), r.stars ? el('span', { class: 'stars', 'aria-label': `별 ${r.stars}개` }, starText(r.stars)) : null)
    : r && r.want ? el('span', { class: 'right' }, el('span', { class: 'tag want' }, '💖 보고 싶어')) : el('span', { class: 'right' });
  return el('button', { class: 'movie' + (r && r.seen ? ' seen' : ''), type: 'button', onclick: () => openMovie(m) },
    el('span', { class: 'no num', 'aria-hidden': 'true' }, r && r.seen ? '✓' : no),
    el('span', {},
      el('span', { class: 't' }, m.title),
      el('span', { class: 'meta' }, meta),
      r && r.seen && r.note ? el('span', { class: 'note' }, `“${r.note}”`) : null),
    right);
}

/* ===== 영화 창 ===== */
const form = { m: null, seen: false, want: false, stars: 0 };

function openMovie(m) {
  const r = recs[m.id] || {};
  const f = $('movieForm');
  form.m = m; form.seen = !!r.seen; form.want = !!r.want; form.stars = r.stars || 0;
  f.note.value = r.note || '';
  $('mTitle').textContent = m.title;
  const g = GROUPS.find((x) => x.key === m.group);
  const out = released(m, todayStr());
  $('mInfo').textContent = `${m.year}년 · ${m.kind} · ${g.name}${m.sub ? ' · ' + m.sub : ''}${m.also ? ' · ' + GROUPS.find((x) => x.key === m.also).name + '에도 있어요' : ''}${m.adult ? ' · 청소년 관람불가' : ''}${out ? '' : ` · ${opensText(m)} 개봉 예정이라 아직 볼 수 없어요`}`;
  setMsg($('mMsg'), '');
  paintForm();
  $('movieSheet').hidden = false;
  setTimeout(() => $('seenBtn').focus(), 0);
}
function closeMovie() { $('movieSheet').hidden = true; }

function paintForm() {
  const out = released(form.m, todayStr());
  if (!out) form.seen = false;
  $('seenBtn').disabled = !out;
  $('seenBtn').setAttribute('aria-pressed', String(form.seen));
  $('wantBtn').setAttribute('aria-pressed', String(form.want));
  $('seenFields').hidden = !form.seen;
  $('starPick').replaceChildren(...[1, 2, 3, 4, 5].map((n) => el('button', {
    type: 'button', class: n <= form.stars ? 'on' : '', 'aria-label': `별 ${n}개`, 'aria-pressed': String(form.stars === n),
    onclick: () => { form.stars = form.stars === n ? 0 : n; paintForm(); }, // 같은 별을 다시 누르면 별점 없애기
  }, '★')));
}
// 누른 걸 다시 누르면 꺼진다. 봤어요를 켜면 보고 싶어는 꺼진다
$('seenBtn').addEventListener('click', () => { form.seen = !form.seen; if (form.seen) form.want = false; paintForm(); });
$('wantBtn').addEventListener('click', () => { form.want = !form.want; if (form.want) form.seen = false; paintForm(); });

$('movieForm').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = ev.target, msg = $('mMsg'), m = form.m;
  const row = {
    id: m.id, title: m.title, seen: form.seen, want: form.want,
    // 본 날짜 칸은 뺐다. 예전에 적은 날짜는 시트에 그대로 둔다
    date: form.seen ? (recs[m.id] && recs[m.id].date) || '' : '',
    stars: form.seen ? form.stars : 0, note: form.seen ? f.note.value.trim() : '',
  };
  const btn = $('mSubmit'); btn.disabled = true;
  setMsg(msg, '저장하는 중…');
  try {
    setData(await api({ action: 'save', row }));
    setMsg(msg, row.seen ? '저장했어! 🎉' : row.want ? '보고 싶은 영화에 넣었어!' : '표시를 지웠어.', 'ok');
    render();
    setTimeout(closeMovie, 700);
  } catch (e) {
    setMsg(msg, e.message, 'bad');
  }
  btn.disabled = false;
});
$('movieSheet').addEventListener('click', (e) => { if (e.target === $('movieSheet') || e.target.closest('[data-close]')) closeMovie(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMovie(); });

/* ===== 퀴즈 ===== */
const QUIZ_N = 10;
const MIN_SEEN = 8; // "내가 본 영화로만"은 본 영화가 이만큼 있어야 켤 수 있다
const quiz = { qs: null, i: 0, score: 0, picked: null, onlySeen: false };

function quizMovies() {
  const t = todayStr();
  const out = MOVIES.filter((m) => released(m, t));
  return quiz.onlySeen ? out.filter((m) => recs[m.id] && recs[m.id].seen) : out;
}
function startQuiz() {
  quiz.qs = makeQuiz(quizMovies(), { count: QUIZ_N });
  quiz.i = 0; quiz.score = 0; quiz.picked = null;
  render();
}

function quizView() {
  const best = Number(store.get(BEST_KEY)) || 0;
  if (!quiz.qs) {
    const seenN = MOVIES.filter((m) => recs[m.id] && recs[m.id].seen).length;
    const can = seenN >= MIN_SEEN;
    if (!can) quiz.onlySeen = false;
    const box = el('input', { type: 'checkbox', disabled: !can, onchange: (e) => { quiz.onlySeen = e.target.checked; } });
    box.checked = quiz.onlySeen;
    return el('section', { class: 'quiz' },
      el('h2', {}, '마블 퀴즈 ❓'),
      el('p', {}, `문제 ${QUIZ_N}개! 몇 개나 맞힐 수 있을까? 영화 순서, 나온 해, 주인공, 악당, 시리즈 문제가 섞여서 나와.`),
      best ? el('p', { style: 'color:var(--red-deep);font-weight:700' }, `🏆 지금까지 최고 점수: ${best}점`) : null,
      el('label', { class: 'toggle' }, box, '내가 본 영화로만 문제 내기'),
      can ? null : el('p', { style: 'font-size:14px;color:var(--muted);margin-top:-8px' }, `본 영화를 ${MIN_SEEN}편 넘게 체크하면 켤 수 있어. (지금 ${seenN}편)`),
      el('button', { class: 'primary', type: 'button', onclick: startQuiz }, '퀴즈 시작!'));
  }
  if (quiz.i >= quiz.qs.length) {
    const total = quiz.qs.length;
    const score = Math.round((quiz.score / total) * 100);
    const isBest = score > best;
    if (isBest || store.get(BEST_KEY) == null) store.set(BEST_KEY, String(Math.max(score, best)));
    return el('section', { class: 'quiz center' },
      el('h2', {}, '퀴즈 끝!'),
      el('div', { class: 'score-big num' }, `${quiz.score} / ${total}`),
      el('p', { style: 'font-size:18px;font-weight:700' }, cheer(quiz.score, total)),
      isBest ? el('p', { style: 'color:var(--red-deep);font-weight:700' }, `🎉 최고 점수를 새로 세웠어! (${score}점)`) : best ? el('p', { style: 'color:var(--muted)' }, `최고 점수는 ${best}점이야.`) : null,
      el('button', { class: 'primary', type: 'button', onclick: startQuiz }, '한 번 더 하기'),
      el('p', {}, el('button', { class: 'link', type: 'button', onclick: () => { quiz.qs = null; render(); } }, '처음 화면으로')));
  }
  const q = quiz.qs[quiz.i];
  const done = quiz.picked != null;
  const choices = q.choices.map((c, k) => {
    let cls = 'choice', mark = null;
    if (done && k === q.answer) { cls += ' right'; mark = '⭕ 정답'; }
    else if (done && k === quiz.picked) { cls += ' wrong'; mark = '❌'; }
    return el('button', {
      class: cls, type: 'button', disabled: done,
      onclick: () => { quiz.picked = k; if (k === q.answer) quiz.score++; render(); },
    }, c, mark ? el('span', { class: 'mark' }, mark) : null);
  });
  const view = el('section', { class: 'quiz' },
    el('div', { class: 'qbar', 'aria-hidden': 'true' }, el('div', { style: `width:${((quiz.i + (done ? 1 : 0)) / quiz.qs.length) * 100}%` })),
    el('div', { class: 'qhead' }, el('span', {}, `${quiz.i + 1}번째 문제 / ${quiz.qs.length}`), el('span', { class: 'tag want' }, q.label)),
    el('div', { class: 'qtext' }, q.text),
    el('div', { class: 'choices' }, choices),
    done ? el('div', { class: 'explain', role: 'status' }, quiz.picked === q.answer ? '맞았어! 👏 ' : '아쉬워! ', q.explain) : null,
    done ? el('button', { class: 'primary', type: 'button', style: 'margin-top:14px', id: 'nextBtn', onclick: () => { quiz.i++; quiz.picked = null; render(); } }, quiz.i + 1 < quiz.qs.length ? '다음 문제 ▶' : '점수 보기') : null);
  if (done) setTimeout(() => { const b = $('nextBtn'); if (b) b.focus(); }, 0);
  return view;
}

/* ===== PIN ===== */
function pinDialog({ title, note }) {
  return new Promise((resolve) => {
    const input = el('input', { type: 'password', inputmode: 'numeric', maxlength: '12', autocomplete: 'off', 'aria-label': 'PIN' });
    const ov = el('div', { class: 'overlay pin' },
      el('form', { class: 'dialog', onsubmit: (e) => { e.preventDefault(); if (input.value) { ov.remove(); resolve(input.value); } } },
        el('h2', {}, title),
        el('div', { style: 'color:var(--muted);font-size:15px' }, note),
        input,
        el('button', { class: 'primary', type: 'submit' }, '확인')));
    document.body.append(ov);
    input.focus();
  });
}
async function askPin(note) {
  if (DEMO || document.querySelector('.overlay.pin')) return;
  const pin = await pinDialog({ title: 'PIN 입력', note: note || '우빈이 PIN을 입력해 줘. 이 기기에서는 한 번만 입력하면 돼.' });
  store.set(PIN_KEY, pin);
  load();
}
$('lockBtn').addEventListener('click', () => { store.del(PIN_KEY); askPin(); });
if (DEMO) $('lockBtn').style.display = 'none';

/* ===== 시작 ===== */
setBanner();
render();
if (DEMO || store.get(PIN_KEY)) load(); else askPin();
