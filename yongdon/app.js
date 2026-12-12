/* 우빈이 용돈기입장 — 화면 */
const CONFIG = {
  API_URL: 'https://script.google.com/macros/s/AKfycbxExYYh_njqfPlwrINLdV3Tu3CEkHl2gTx-pcNkh-6DYHnXpTFjyfav_ZrWJr7zrLc7Ag/exec', // Apps Script 웹 앱 URL (…/exec). 비워 두면 이 기기에만 저장하는 체험 모드
};
const { CATS, summarize, check, checkRemove, nextYm, prevYm } = Ledger;

/* ===== 공통 ===== */
const $ = (id) => document.getElementById(id);
const won = (n) => (n < 0 ? '-' : '') + Math.abs(n).toLocaleString('ko-KR') + '원';
const pad = (n) => String(n).padStart(2, '0');
const KST = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
const todayStr = () => KST.format(new Date()); // 기기 설정과 상관없이 항상 한국 날짜
// 시트에서 어떤 모양으로 와도 yyyy-MM-dd(한국 날짜)로 맞춤
const normDate = (v) => {
  const s = String(v || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s.replace(/\s*\(.*\)\s*$/, ''));
  return isNaN(d) ? '' : KST.format(d);
};
const ymLabel = (ym, withYear) => { const [y, m] = ym.split('-').map(Number); return (withYear || y !== Number(todayStr().slice(0, 4)) ? `${y}년 ` : '') + `${m}월`; };
const shortDate = (s) => { const [, m, d] = s.split('-').map(Number); return `${m}월 ${d}일`; };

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
let records = [];
let loaded = false;
const ui = { month: todayStr().slice(0, 7) };

// 주소 끝에 ?sample 을 붙이면 예시 기록으로 보는 샘플 모드 (구글 시트와 상관없음, 이 기기에만 저장)
// ?sample=reset 이면 예시 기록을 처음 상태로 다시 만들어요
const SAMPLE = new URLSearchParams(location.search).get('sample');
const DEMO = SAMPLE != null || !CONFIG.API_URL;
const DEMO_KEY = SAMPLE != null ? 'yongdon-sample-v1' : 'yongdon-demo-v1';
const PIN_KEY = 'yongdon-pin';
if (SAMPLE != null) setupSample();

// 오늘 기준 5달 전에 12,000원으로 시작한 예시 기록 (이번 달 날짜는 오늘을 넘지 않게)
function setupSample() {
  if (SAMPLE !== 'reset' && store.get(DEMO_KEY)) return;
  const t = todayStr();
  const ymAgo = (k) => { let [y, m] = t.split('-').map(Number); m -= k; while (m < 1) { m += 12; y--; } return `${y}-${pad(m)}`; };
  const day = (k, d) => `${ymAgo(k)}-${pad(k === 0 ? Math.min(d, Number(t.slice(8))) : d)}`;
  let n = 0;
  const r = (k, d, kind, cat, item, amount) => ({ id: 's' + ++n, date: day(k, d), kind, cat, item, amount, at: day(k, d) + 'T10:' + pad(n % 60) + ':00' });
  const list = [
    r(5, 1, '시작', '', '처음 가진 돈', 12000),
    r(5, 1, '들어옴', '용돈', '이번 달 용돈', 20000),
    r(5, 6, '나감', '간식·음식', '편의점 과자', 3500),
    r(5, 14, '나감', '장난감·수집품', '포켓몬 카드', 5000),
    r(5, 23, '나감', '책·문구', '만화책', 9000),
    r(4, 1, '들어옴', '용돈', '이번 달 용돈', 20000),
    r(4, 9, '나감', '게임·앱', '게임 아이템', 11000),
    r(4, 18, '나감', '간식·음식', '떡볶이', 4000),
    r(4, 27, '들어옴', '선물·보너스', '할머니가 주신 돈', 10000),
    r(3, 1, '들어옴', '용돈', '이번 달 용돈', 20000),
    r(3, 12, '나감', '장난감·수집품', '레고 작은 세트', 19000),
    r(3, 20, '나감', '간식·음식', '아이스크림', 2000),
    r(3, 25, '들어옴', '환불', '레고 반품', 19000),
    r(2, 1, '들어옴', '용돈', '이번 달 용돈', 20000),
    r(2, 8, '들어옴', '세뱃돈·명절', '추석 용돈', 50000),
    r(2, 15, '나감', '책·문구', '그림 그리기 세트', 15000),
    r(2, 22, '나감', '기타', '친구 생일 선물', 12000),
    r(1, 1, '들어옴', '용돈', '이번 달 용돈', 20000),
    r(1, 10, '나감', '게임·앱', '게임 아이템', 5500),
    r(1, 19, '나감', '간식·음식', '편의점 음료수', 1800),
    r(0, 1, '들어옴', '용돈', '이번 달 용돈', 20000),
    r(0, 2, '나감', '장난감·수집품', '피규어', 13000),
    r(0, 3, '나감', '간식·음식', '붕어빵', 2000),
  ];
  store.set(DEMO_KEY, JSON.stringify(list));
}

function demoApi(body) {
  let list = [];
  try { list = JSON.parse(store.get(DEMO_KEY)) || []; } catch {}
  const now = new Date().toISOString();
  if (body.action === 'add') list.push({ ...body.row, id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()), at: now });
  if (body.action === 'update') list = list.map((r) => (r.id === body.id ? { ...body.row, id: r.id, at: r.at } : r));
  if (body.action === 'delete') list = list.filter((r) => r.id !== body.id);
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
    throw new Error('인터넷 연결을 확인해 주세요.');
  } finally {
    busy(null);
  }
  if (!json.ok) {
    if (json.error === 'PIN') { store.del(PIN_KEY); askPin('PIN이 맞지 않아요.'); }
    const msgs = {
      PIN: 'PIN이 맞지 않아요.', NO_SETUP: '구글 시트 준비가 아직 안 됐어요. 엄마 아빠에게 말해 주세요.',
      ALREADY_STARTED: '시작한 돈은 이미 적었어요.', NOT_STARTED: '먼저 지금 가진 돈을 적어 주세요.',
      BEFORE_START: '기입장을 시작한 날보다 앞선 날짜예요.', NOT_ALLOWED: '이 기록은 지울 수 없어요.',
      BAD_ROW: '적은 내용을 다시 확인해 주세요.', BAD_ID: '이미 지워진 기록이에요. 새로고침해 주세요.',
    };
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
  records = (r.records || []).map((x) => ({ ...x, date: normDate(x.date), amount: Number(x.amount) || 0 })).filter((x) => x.date);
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

async function mutate(body, msgEl, okText) {
  try {
    setData(await api(body));
    if (msgEl) setMsg(msgEl, okText, 'ok');
    render();
    return true;
  } catch (e) {
    if (msgEl) setMsg(msgEl, e.message, 'bad');
    return false;
  }
}

function setBanner(text, isErr) {
  const b = $('banner'); b.replaceChildren();
  if (SAMPLE != null) b.append(el('div', { class: 'banner' }, '샘플 모드예요. 연습용 예시 기록이라 진짜 내 돈과 상관없어요. 여기서 적은 건 이 기기에만 저장돼요.'));
  else if (DEMO) b.append(el('div', { class: 'banner' }, '체험 모드예요. 기록이 이 기기에만 저장돼요. app.js의 API_URL을 채우면 구글 시트에 저장돼요.'));
  if (text) b.append(el('div', { class: 'banner' + (isErr ? ' err' : '') }, text));
}

/* ===== 화면 ===== */
function render() {
  const t = todayStr();
  const [y, m, d] = t.split('-').map(Number);
  $('today').textContent = `${y}년 ${m}월 ${d}일 ${'일월화수목금토'[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}요일`;
  const app = $('app');
  if (!loaded) { app.replaceChildren(el('div', { class: 'loading-box' }, el('span', { class: 'spin dark', 'aria-hidden': 'true' }), '구글 시트에서 불러오는 중이에요…')); return; }
  const s = summarize(records, t);
  if (!s.started) { app.replaceChildren(setupCard()); return; }
  if (!s.months[ui.month]) ui.month = t.slice(0, 7);
  app.replaceChildren(heroCard(s, t), monthCard(s, t), chartCard(s, t));
}

function setupCard() {
  const msg = el('div', { class: 'msg' });
  const amount = el('input', { name: 'amount', type: 'number', inputmode: 'numeric', min: '0', step: '1', required: '', placeholder: '예: 15000' });
  const date = el('input', { name: 'date', type: 'date', required: '', value: todayStr(), max: todayStr() });
  const btn = el('button', { class: 'primary in', type: 'submit' }, '기입장 시작하기');
  return el('section', { class: 'setup' },
    el('h2', {}, '처음 시작하기'),
    el('p', {}, '지금 가지고 있는 돈이 모두 얼마인지 세어서 적어 줘. 지갑, 저금통, 통장에 있는 돈을 다 합친 금액이야. 하나도 없으면 0을 적으면 돼.'),
    el('form', {
      autocomplete: 'off',
      onsubmit: async (e) => {
        e.preventDefault();
        const row = { kind: '시작', date: date.value, cat: '', item: '처음 가진 돈', amount: Math.round(Number(amount.value)) };
        if (amount.value === '') return setMsg(msg, '금액을 적어 줘.', 'bad');
        const err = check(records, row, todayStr());
        if (err) return setMsg(msg, err, 'bad');
        btn.disabled = true;
        await mutate({ action: 'add', row }, msg, '시작했어!');
        btn.disabled = false;
      },
    },
    el('div', { class: 'row' }, el('label', {}, '지금 가진 돈 (원)', amount), el('label', {}, '시작하는 날', date)),
    btn, msg));
}

function heroCard(s, t) {
  const cur = s.months[t.slice(0, 7)];
  const stat = (dot, label, value) => el('div', { class: 'stat' }, el('div', { class: 'k' }, dot ? el('span', { class: 'dot ' + dot }) : null, label), el('div', { class: 'v num' }, value));
  return el('section', { class: 'hero' }, el('div', { class: 'hero-in' },
    el('div', {},
      el('div', { class: 'label' }, '지금 가진 돈'),
      el('div', { class: 'bal num' }, won(s.balance)),
      el('div', { class: 'since' }, `${shortDate(s.start.date)}에 ${won(Number(s.start.amount))}으로 시작했어요`)),
    el('div', {},
      el('div', { class: 'stats' },
        stat('in', '이번 달 들어온 돈', won(cur.in)),
        stat('out', '이번 달 쓴 돈', won(cur.out))),
      el('div', { class: 'actions' },
        el('button', { class: 'btn in', type: 'button', onclick: () => openRec({ kind: '들어옴' }) }, el('span', { class: 'plus', 'aria-hidden': 'true' }, '+'), '들어온 돈'),
        el('button', { class: 'btn out', type: 'button', onclick: () => openRec({ kind: '나감' }) }, el('span', { class: 'plus', 'aria-hidden': 'true' }, '−'), '쓴 돈')))));
}

function monthCard(s, t) {
  const mo = s.months[ui.month];
  const first = s.order[0], last = s.order[s.order.length - 1];
  const isCur = ui.month === t.slice(0, 7);
  const go = (ym) => { ui.month = ym; render(); };
  const stat = (dot, label, value) => el('div', { class: 'stat' }, el('div', { class: 'k' }, dot ? el('span', { class: 'dot ' + dot }) : null, label), el('div', { class: 'v num' }, value));

  // 종류별 쓴 돈: 많이 쓴 순서
  const cats = CATS['나감'].map((c) => [c, mo.outByCat[c] || 0]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const max = cats.length ? cats[0][1] : 0;
  const bars = cats.length
    ? el('div', { class: 'bars' }, cats.map(([c, v]) => el('div', { class: 'bar-row', role: 'img', 'aria-label': `${c} ${won(v)}, 쓴 돈의 ${Math.round((v / mo.out) * 100)}%` },
      el('span', { class: 'name', title: c }, c),
      el('div', { class: 'track' }, el('div', { class: 'fill', style: `width:${((v / max) * 100).toFixed(1)}%` })),
      el('span', { class: 'amt num' }, won(v), el('br'), el('span', { class: 'pct' }, Math.round((v / mo.out) * 100) + '%')))))
    : el('div', { class: 'empty' }, '이 달에는 쓴 돈이 없어요.');

  // 기록 목록: 최근 것이 위로. 시작한 달이면 맨 아래에 시작한 돈
  const rows = mo.rows.slice().reverse().map(recRow);
  if (mo.startAmount != null) rows.push(recRow(s.start));

  return el('section', { class: 'card' },
    el('div', { class: 'month-head' },
      el('button', { class: 'nav', type: 'button', 'aria-label': '이전 달', disabled: ui.month <= first, onclick: () => go(prevYm(ui.month)) }, '◀'),
      el('h2', {}, ymLabel(ui.month, true)),
      el('button', { class: 'nav', type: 'button', 'aria-label': '다음 달', disabled: ui.month >= last, onclick: () => go(nextYm(ui.month)) }, '▶')),
    el('div', { class: 'month-sum' },
      stat('in', '들어온 돈', won(mo.in)),
      stat('out', '쓴 돈', won(mo.out)),
      stat(null, isCur ? '지금 가진 돈' : '이 달 끝에 남은 돈', won(mo.end))),
    el('div', { class: 'sub' }, '어디에 썼을까?'),
    bars,
    el('div', { class: 'sub' }, '기록'),
    rows.length ? el('div', { class: 'list' }, rows) : el('div', { class: 'empty' }, '이 달에는 기록이 없어요.'),
    el('div', { class: 'msg', id: 'listMsg' }));
}

function recRow(r) {
  const [, m, d] = r.date.split('-').map(Number);
  const cls = r.kind === '들어옴' ? 'in' : r.kind === '나감' ? 'out' : 'start';
  const sign = r.kind === '나감' ? '−' : '+';
  return el('div', { class: 'rec' },
    el('div', { class: 'date' }, el('b', {}, d), `${m}월`),
    el('div', { class: 'item' }, r.item),
    el('div', { class: 'cat' }, el('span', { class: 'tag ' + cls }, r.kind === '시작' ? '시작한 돈' : r.cat)),
    el('div', { class: 'amt num ' + cls }, sign + won(Number(r.amount))),
    el('div', { class: 'act' },
      el('button', { class: 'link', type: 'button', onclick: () => openRec({ kind: r.kind, rec: r }) }, '고치기'),
      el('button', { class: 'link', type: 'button', onclick: () => removeRec(r) }, '지우기')));
}

async function removeRec(r) {
  const msg = $('listMsg');
  const err = checkRemove(records, r.id);
  if (err) return setMsg(msg, err, 'bad');
  if (!confirm(`${shortDate(r.date)} "${r.item}" ${won(Number(r.amount))} 기록을 지울까?`)) return;
  await mutate({ action: 'delete', id: r.id }, $('listMsg'), '지웠어.');
}

/* 최근 6달 들어온 돈·쓴 돈 (막대를 누르면 그 달로) */
function chartCard(s, t) {
  const yms = s.order.slice(-6);
  const max = Math.max(1, ...yms.map((ym) => Math.max(s.months[ym].in, s.months[ym].out)));
  const tip = el('div', { class: 'tip', hidden: '' });
  const chart = el('div', { class: 'chart' });
  const h = (v) => `${((v / max) * 100).toFixed(1)}%`;
  const showTip = (col, mo) => {
    tip.replaceChildren(el('b', {}, ymLabel(mo.ym)), `들어온 돈 ${won(mo.in)}`, el('br'), `쓴 돈 ${won(mo.out)}`, el('br'), `남은 돈 ${won(mo.end)}`);
    tip.hidden = false;
    const top = (1 - Math.max(mo.in, mo.out) / max) * chart.clientHeight;
    tip.style.left = col.offsetLeft + col.offsetWidth / 2 + 'px';
    tip.style.top = Math.max(60, top - 6) + 'px';
  };
  for (const ym of yms) {
    const mo = s.months[ym];
    const col = el('div', {
      class: 'col' + (ym === ui.month ? ' sel' : ''), tabindex: '0', role: 'button',
      'aria-label': `${ymLabel(ym)}: 들어온 돈 ${won(mo.in)}, 쓴 돈 ${won(mo.out)}. 누르면 이 달 기록을 봐요`,
      onclick: () => { ui.month = ym; render(); },
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ui.month = ym; render(); } },
    },
    el('div', { class: 'b in', style: `height:${h(mo.in)}` }),
    el('div', { class: 'b out', style: `height:${h(mo.out)}` }));
    col.addEventListener('pointerenter', () => showTip(col, mo));
    col.addEventListener('focus', () => showTip(col, mo));
    col.addEventListener('pointerleave', () => { tip.hidden = true; });
    col.addEventListener('blur', () => { tip.hidden = true; });
    chart.append(col);
  }
  chart.append(tip);
  return el('section', { class: 'card' },
    el('h2', {}, '달마다 들어온 돈과 쓴 돈'),
    el('div', { class: 'legend' }, el('span', {}, el('span', { class: 'dot in' }), '들어온 돈'), el('span', {}, el('span', { class: 'dot out' }), '쓴 돈')),
    chart,
    el('div', { class: 'chart-x' }, yms.map((ym) => el('span', { class: ym === ui.month ? 'sel' : '' }, ymLabel(ym)))),
    el('details', { class: 'table-view' },
      el('summary', {}, '숫자로 보기'),
      el('table', {},
        el('thead', {}, el('tr', {}, el('th', {}, '달'), el('th', {}, '들어온 돈'), el('th', {}, '쓴 돈'), el('th', {}, '달 끝에 남은 돈'))),
        el('tbody', {}, s.order.slice().reverse().map((ym) => { const mo = s.months[ym]; return el('tr', {}, el('td', {}, ymLabel(ym, true)), el('td', { class: 'num' }, won(mo.in)), el('td', { class: 'num' }, won(mo.out)), el('td', { class: 'num' }, won(mo.end))); })))));
}

/* ===== 적기 / 고치기 창 ===== */
const form = { kind: '나감', cat: '', editId: null, editAt: null };

function openRec({ kind, rec }) {
  const f = $('recForm');
  form.kind = kind; form.editId = rec ? rec.id : null; form.editAt = rec ? rec.at : null;
  form.cat = rec ? rec.cat : '';
  f.item.value = rec ? rec.item : '';
  f.amount.value = rec ? rec.amount : '';
  f.date.value = rec ? rec.date : todayStr();
  f.date.max = todayStr();
  setMsg($('recMsg'), '');
  paintForm();
  $('recSheet').hidden = false;
  setTimeout(() => (kind === '시작' ? f.amount : form.cat ? f.item : f.amount).focus(), 0);
}
function closeRec() { $('recSheet').hidden = true; }

function paintForm() {
  const start = form.kind === '시작', inn = form.kind === '들어옴';
  $('recTitle').textContent = start ? '시작한 돈 고치기' : (form.editId ? '기록 고치기' : inn ? '들어온 돈 적기' : '쓴 돈 적기');
  // 새로 적을 때만 들어온 돈 ↔ 쓴 돈을 바꿀 수 있다
  $('kindRow').hidden = start;
  $('kindSeg').replaceChildren(...['들어옴', '나감'].map((k) => el('button', {
    type: 'button', class: k === '들어옴' ? 'in' : 'out', 'aria-pressed': String(form.kind === k),
    onclick: () => { if (form.kind !== k) { form.kind = k; form.cat = ''; paintForm(); } },
  }, k === '들어옴' ? '들어온 돈' : '쓴 돈')));
  $('catRow').hidden = start;
  $('itemLabel').hidden = start;
  if (!start) {
    $('cats').className = 'cats ' + (inn ? 'in' : 'out');
    $('cats').replaceChildren(...CATS[form.kind].map((c) => el('button', {
      type: 'button', 'aria-pressed': String(form.cat === c), onclick: () => { form.cat = c; paintForm(); },
    }, c)));
    $('itemText').textContent = inn ? '어디서 받은 돈이야?' : '무엇을 샀어?';
    $('recForm').item.placeholder = inn ? '예: 12월 용돈' : '예: 포켓몬 카드';
  }
  $('recSubmit').className = 'primary ' + (start ? '' : inn ? 'in' : 'out');
}

$('recForm').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = ev.target, msg = $('recMsg');
  const start = form.kind === '시작';
  const row = {
    kind: form.kind, date: f.date.value, cat: start ? '' : form.cat,
    item: start ? '처음 가진 돈' : f.item.value.trim(), amount: f.amount.value === '' ? NaN : Math.round(Number(f.amount.value)),
  };
  if (form.editAt) row.at = form.editAt;
  const err = check(records, row, todayStr(), form.editId);
  if (err) return setMsg(msg, err, 'bad');
  const btn = $('recSubmit'); btn.disabled = true;
  setMsg(msg, '저장하는 중…');
  const body = form.editId ? { action: 'update', id: form.editId, row } : { action: 'add', row };
  const ok = await mutate(body, msg, form.editId ? '고쳤어.' : '저장했어.');
  btn.disabled = false;
  if (ok) {
    ui.month = row.date.slice(0, 7);
    render();
    setTimeout(closeRec, 700);
  }
});
$('recSheet').addEventListener('click', (e) => { if (e.target === $('recSheet') || e.target.closest('[data-close]')) closeRec(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeRec(); });

/* ===== PIN ===== */
function pinDialog({ title, note }) {
  return new Promise((resolve) => {
    const input = el('input', { type: 'password', inputmode: 'numeric', maxlength: '12', autocomplete: 'off', 'aria-label': 'PIN' });
    const ov = el('div', { class: 'overlay pin' },
      el('form', { class: 'dialog', onsubmit: (e) => { e.preventDefault(); if (input.value) { ov.remove(); resolve(input.value); } } },
        el('h2', {}, title),
        el('div', { style: 'color:var(--muted);font-size:15px' }, note),
        input,
        el('button', { class: 'primary in', type: 'submit' }, '확인')));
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
// 날짜가 바뀌면(자정) 화면을 다시 계산
let shownDay = todayStr();
setInterval(() => { if (shownDay !== todayStr()) { shownDay = todayStr(); render(); } }, 60000);
