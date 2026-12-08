/* 학습 앱 공통 (아이 화면·부모 화면): 설정, 날짜, 화면 도우미, 서버 통신, 샘플 모드 */

/* ===== 설정 ===== */
const CONFIG = {
  API_URL: 'https://script.google.com/macros/s/AKfycbyYAv09xmTxn2lfsCTbpBkkCF9p4Ad3Wg3OKDJSuc5R4ShhDGjos-OS-dqrlMOXMlXWmg/exec',   // Apps Script 웹 앱 URL (…/exec). 비워 두면 이 기기에만 저장하는 체험 모드
  SHEET_URL: 'https://docs.google.com/spreadsheets/d/1XWOvHjr2FJlr2CWJmWe8UOz5r8azKojw6QVKC53-ssM/edit', // 부모 화면의 "시트 열기" 링크 (선택)
  SUBJECT_COLORS: { 영어: '#2f6fd6', 수학: '#e8603f', 국어: '#24865a', 과학: '#7a4fc9', 사회: '#b7791f' },
  OTHER_COLORS: ['#0f8b8d', '#c2417a', '#5b6b2f', '#7a5c3e'],
};

/* ===== 날짜 (항상 한국 날짜 'yyyy-MM-dd') ===== */
const $ = (id) => document.getElementById(id);
const KST = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
const todayStr = () => KST.format(new Date());
const normDate = (v) => {
  const s = String(v || '').trim().replace(/^'/, '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (!s) return '';
  const d = new Date(s.replace(/\s*\(.*\)\s*$/, ''));
  return isNaN(d) ? '' : KST.format(d);
};
const showDate = (s, withDay) => {
  if (!s) return '';
  const [, m, d] = s.split('-');
  return `${Number(m)}월 ${Number(d)}일` + (withDay ? ` (${Plan.DAY_NAMES[Plan.dow(s)]})` : '');
};
const showDateFull = (s) => {
  const t = todayStr();
  return (s.slice(0, 4) === t.slice(0, 4) ? '' : `${Number(s.slice(0, 4))}년 `) + showDate(s, true);
};
const fmtMin = (n) => {
  n = Math.round(n);
  if (n < 60) return `${n}분`;
  return `${Math.floor(n / 60)}시간` + (n % 60 ? ` ${n % 60}분` : '');
};

/* ===== 화면 도우미 ===== */
function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) n.setAttribute(k, v);
  }
  for (const c of children.flat(Infinity)) if (c != null && c !== false) n.append(c instanceof Node ? c : String(c));
  return n;
}
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};
const session = {
  get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch {} },
  del(k) { try { sessionStorage.removeItem(k); } catch {} },
};
function subjectColor(subject) {
  if (CONFIG.SUBJECT_COLORS[subject]) return CONFIG.SUBJECT_COLORS[subject];
  let h = 0; for (const ch of String(subject)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return CONFIG.OTHER_COLORS[h % CONFIG.OTHER_COLORS.length];
}
function setMsg(n, text, kind) { n.textContent = text || ''; n.className = 'msg' + (kind ? ' ' + kind : ''); }

function pinDialog({ title, note, cancel }) {
  return new Promise((resolve) => {
    const input = el('input', { type: 'password', inputmode: 'numeric', maxlength: '12', autocomplete: 'off' });
    const close = (v) => { ov.remove(); resolve(v); };
    const ov = el('div', { class: 'overlay pin' },
      el('form', { class: 'dialog', onsubmit: (e) => { e.preventDefault(); if (input.value) close(input.value); } },
        el('h2', {}, title),
        el('div', { style: 'color:var(--muted);font-size:15px' }, note),
        input,
        el('button', { class: 'primary', type: 'submit' }, '확인'),
        cancel ? el('button', { class: 'link', type: 'button', style: 'display:block;margin:8px auto 0', onclick: () => close(null) }, '취소') : null,
      ));
    document.body.append(ov);
    input.focus();
  });
}

/* ===== 데이터 ===== */
// 주소 끝에 ?sample 이면 예시 기록으로 보는 샘플 모드 (이 기기에만 저장), ?sample=reset 이면 처음 상태로
const SAMPLE = new URLSearchParams(location.search).get('sample');
const DEMO = SAMPLE != null || !CONFIG.API_URL;
const DEMO_KEY = SAMPLE != null ? 'study-sample-v1' : 'study-demo-v1';
const PIN_KEY = 'study-pin';          // 가족 PIN (이 기기에 저장)
const ADMIN_KEY = 'study-admin-pin';  // 부모 PIN (이 탭에만, 탭을 닫으면 사라짐)

function normalize(r) {
  const units = {};
  for (const [id, list] of Object.entries(r.units || {})) {
    units[id] = (list || []).filter((u) => String(u.seq) !== '').map((u) => ({ ...u, seq: Number(u.seq) }));
  }
  return {
    kids: (r.kids || []).filter((k) => k.kid),
    books: (r.books || []).filter((b) => b.id).map((b) => ({ ...b, start: normDate(b.start) })),
    units,
    done: (r.done || []).map((d) => ({ ...d, date: normDate(d.date), seq: d.seq === '' || d.seq == null ? '' : Number(d.seq) })).filter((d) => d.date),
    rest: (r.rest || []).map((x) => ({ ...x, date: normDate(x.date) })).filter((x) => x.date),
  };
}

const ERRORS = {
  PIN: 'PIN이 맞지 않아요.', ADMIN_PIN: '부모 PIN이 맞지 않아요.', NOT_ALLOWED: '이 작업은 할 수 없어요.',
  NOT_TODAY: '오늘 할 일만 바꿀 수 있어요.', NOT_EMPTY: '이미 교재가 있어서 시작 데이터를 넣지 않았어요.', NO_SETUP: '시트 준비(setup)가 아직 안 됐어요.',
};

// opts.admin: 부모 PIN으로 보냄
async function api(body, opts = {}) {
  if (DEMO) return demoApi(body, opts);
  const auth = opts.admin ? { adminPin: session.get(ADMIN_KEY) } : { pin: store.get(PIN_KEY) };
  if (!auth.pin && !auth.adminPin) { const e = new Error('PIN이 필요해요.'); e.code = 'NEED_PIN'; throw e; }
  busyStart(body.action === 'list' ? '불러오는 중이에요…' : '저장하는 중이에요…');
  let json;
  try {
    const res = await fetch(CONFIG.API_URL, { method: 'POST', body: JSON.stringify({ ...body, ...auth }) });
    json = await res.json();
  } catch (err) {
    const e = new Error('인터넷 연결을 확인해 주세요.'); e.code = 'NETWORK'; throw e;
  } finally {
    busyEnd();
  }
  if (!json.ok) {
    const e = new Error(ERRORS[json.error] || json.error || '저장하지 못했어요.');
    e.code = json.error;
    throw e;
  }
  return normalize(json);
}

/* ===== 체험·샘플 모드: 서버와 같은 규칙으로 이 기기에 저장 ===== */
function demoLoad() {
  try { const d = JSON.parse(store.get(DEMO_KEY)); if (d) return d; } catch {}
  return { kids: [], books: [], units: {}, done: [], rest: [] };
}
function demoApi(body, opts) {
  const d = demoLoad();
  const today = todayStr();
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
  const fail = (code) => Promise.reject(Object.assign(new Error(ERRORS[code] || code), { code }));
  const admin = !!opts.admin;
  if (body.action !== 'list' && body.action !== 'setDone' && !admin) return fail('NOT_ALLOWED');
  if (body.action === 'setDone') {
    const { kid, bookId, date, done } = body;
    const seq = body.seq === '' || body.seq == null ? '' : Number(body.seq);
    if (!admin && date !== today) return fail('NOT_TODAY');
    const same = (x) => x.kid === kid && x.bookId === bookId && (seq === '' ? x.seq === '' && x.date === date : Number(x.seq) === seq);
    const ex = d.done.find(same);
    if (!admin && ex && ex.date !== today) return fail('NOT_TODAY');
    if (done && !ex) d.done.push({ id: uid(), kid, bookId, seq, date, at: new Date().toISOString(), by: admin ? '부모' : '아이' });
    else if (done && ex) ex.date = date;
    else if (!done && ex) d.done = d.done.filter((x) => x !== ex);
  }
  if (body.action === 'addBook') {
    const n = d.books.reduce((m, b) => Math.max(m, Number(String(b.id).replace(/\D/g, '')) || 0), 0) + 1;
    const id = 'b' + n;
    d.books.push({ ...body.book, id });
    d.units[id] = (body.units || []).map((u, i) => ({ seq: i + 1, chapter: u.chapter || '', text: u.text || '', min: u.min || '' }));
  }
  if (body.action === 'updateBook') Object.assign(d.books.find((b) => b.id === body.id) || {}, body.patch);
  if (body.action === 'addRest') for (const r of body.rows || []) d.rest.push({ ...r, id: uid() });
  if (body.action === 'deleteRest') d.rest = d.rest.filter((x) => x.id !== body.id);
  if (body.action === 'seed') {
    if (d.books.length) return fail('NOT_EMPTY');
    const s = body.data;
    Object.assign(d, { kids: s.kids, books: s.books, units: s.units, rest: s.rest.map((x) => ({ ...x, id: uid() })) });
  }
  store.set(DEMO_KEY, JSON.stringify(d));
  return Promise.resolve(normalize(d));
}

// 샘플: 인수인계 계획(2026-12-07 시작)으로, 어제까지 대부분 하고 가끔 빠뜨린 기록 + 오늘 1개 한 기록
function setupSample() {
  if (SAMPLE !== 'reset' && store.get(DEMO_KEY)) return;
  const s = Plan.makeSeed();
  s.rest = s.rest.map((x, i) => ({ ...x, id: 'r' + i }));
  const today = todayStr();
  let n = 0;
  for (let d = '2026-12-07'; d <= today; d = Plan.addDays(d, 1)) {
    const items = Plan.buildPlan(s, '우빈', d).itemsOn(d);
    items.forEach((it, i) => {
      const k = Plan.daysBetween('2026-12-07', d);
      if (d === today && i > 0) return;          // 오늘은 첫 번째만 함
      if (k % 9 === 2 && it.bookId === 'b3') return; // 가끔 수학을 못 해서 밀림
      if (k % 7 === 3 && it.bookId === 'b1') return; // 가끔 단어를 빠뜨림
      s.done.push({ id: 'd' + ++n, kid: '우빈', bookId: it.bookId, seq: it.seq, date: d, at: d + 'T18:00:00', by: '아이' });
    });
  }
  store.set(DEMO_KEY, JSON.stringify(s));
  if (SAMPLE === 'reset') history.replaceState(null, '', location.pathname + '?sample');
}
if (SAMPLE != null) setupSample();

function modeBanner() {
  if (SAMPLE != null) return el('div', { class: 'banner' }, '샘플 모드예요. 연습용 예시 기록이라 진짜 공부 기록과 상관없어요. 여기서 누른 것은 이 기기에만 저장돼요.');
  if (DEMO) return el('div', { class: 'banner' }, '체험 모드예요. 기록이 이 기기에만 저장돼요. common.js의 API_URL을 채우면 구글 시트에 저장돼요.');
  return null;
}

/* ===== 꾸밈 도우미 ===== */
// 이름 뒤 부르는 말: 받침 있으면 '아', 없으면 '야' (우빈아, 윤서야)
function callName(name) {
  const s = String(name || ''); const c = s.charCodeAt(s.length - 1);
  if (c >= 0xac00 && c <= 0xd7a3) return s + ((c - 0xac00) % 28 ? '아' : '야');
  return s;
}
const SVG_NS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs = {}, ...children) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  for (const c of children.flat(Infinity)) if (c != null) n.append(c);
  return n;
}
const ICONS = {
  star: () => svg('svg', { class: 'icon', viewBox: '0 0 24 24', fill: '#ffc93c', stroke: '#d99a00', 'stroke-width': '1.5', 'aria-hidden': 'true' }, svg('path', { d: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z' })),
  check: () => svg('svg', { width: 26, height: 26, viewBox: '0 0 24 24', fill: 'none', stroke: '#fff', 'stroke-width': '3', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, svg('path', { d: 'M5 12.5l4.5 4.5L19 7.5' })),
  book: () => svg('svg', { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: '#fff', 'stroke-width': '2.2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, svg('path', { d: 'M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5z' }), svg('path', { d: 'M20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 0 1.5-1.5z' })),
};
// 진행 고리 (n/total)
function ring(n, total) {
  const c = 2 * Math.PI * 34;
  return svg('svg', { width: 84, height: 84, viewBox: '0 0 84 84', role: 'img', 'aria-label': `${total}개 중 ${n}개 했어요`, style: 'flex:none' },
    svg('circle', { cx: 42, cy: 42, r: 34, fill: 'none', stroke: 'rgba(255,255,255,.25)', 'stroke-width': 10 }),
    svg('circle', { cx: 42, cy: 42, r: 34, fill: 'none', stroke: '#ffc93c', 'stroke-width': 10, 'stroke-linecap': 'round', 'stroke-dasharray': `${(c * n / (total || 1)).toFixed(1)} ${c.toFixed(1)}`, transform: 'rotate(-90 42 42)' }),
    svg('text', { x: 42, y: 49, 'text-anchor': 'middle', 'font-family': 'Jua, sans-serif', 'font-size': 22, fill: '#fff' }, `${n}/${total}`));
}

/* ===== 불러오는 중 / 저장하는 중 표시 (위쪽 진행 막대 + 알림) ===== */
const busyUI = { n: 0, label: '' };
function busyStart(label) { busyUI.n++; busyUI.label = label; paintBusy(); }
function busyEnd() { busyUI.n = Math.max(0, busyUI.n - 1); paintBusy(); }
function paintBusy() {
  let bar = document.getElementById('busyBar'), chip = document.getElementById('busyChip');
  if (!bar) {
    bar = el('div', { id: 'busyBar', class: 'busy-bar', 'aria-hidden': 'true' });
    chip = el('div', { id: 'busyChip', class: 'busy-chip', role: 'status', 'aria-live': 'polite' });
    document.body.append(bar, chip);
  }
  const on = busyUI.n > 0;
  bar.classList.toggle('on', on);
  chip.classList.toggle('on', on);
  chip.replaceChildren(...(on ? [el('span', { class: 'spin', 'aria-hidden': 'true' }), busyUI.label] : []));
}
// 처음 불러오기 전에 빈 화면 대신 보여 줄 칸
const loadingBox = (text) => el('div', { class: 'loading-box' }, el('span', { class: 'spin dark', 'aria-hidden': 'true' }), text || '구글 시트에서 불러오는 중이에요…');
