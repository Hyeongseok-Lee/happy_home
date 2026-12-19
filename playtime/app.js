/* 우빈·윤서의 게임·만화 시간 기록 — 화면 */
const CONFIG = {
  API_URL: 'https://script.google.com/macros/s/AKfycbxH02X_YxnPQOQQUGs2gV8VEU8KGO5liig47itz9uOlbNaZkYjDa3qP_dnTkVTV6Yql/exec', // Apps Script 웹 앱 URL (…/exec). 비워 두면 이 기기에만 저장하는 체험 모드
};
const { KINDS, KIND_ICON, PEOPLE, kindsOf, joinKinds, toMin, minutes, overBy, addMin, addDays, compare, check, dur, clock } = Play;

/* ===== 공통 ===== */
const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, '0');
const KST = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
const KST_T = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const todayStr = () => KST.format(new Date()); // 기기 설정과 상관없이 항상 한국 날짜
const nowHM = () => KST_T.format(new Date()); // 한국 시각 'HH:mm'
const normDate = (v) => {
  const s = String(v || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s.replace(/\s*\(.*\)\s*$/, ''));
  return isNaN(d) ? '' : KST.format(d);
};
const normTime = (v) => { const m = String(v || '').trim().match(/^(\d{1,2}):(\d{2})/); return m ? pad(m[1]) + ':' + m[2] : ''; };
const WEEK = '일월화수목금토';
const dayName = (d) => WEEK[new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))).getUTCDay()];
const dayLabel = (d, t) => {
  if (d === t) return '오늘';
  if (d === addDays(t, -1)) return '어제';
  return `${+d.slice(5, 7)}월 ${+d.slice(8, 10)}일 ${dayName(d)}요일`;
};
const CLS = { '우빈': 'woobin', '윤서': 'yunseo' };

// 종류 아이콘. '기타'는 동그라미와 네모를 겹친 그림, 나머지는 이모지
const OTHER_SVG = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="9" cy="9" r="8.5" fill="#f5a623"/><rect x="8" y="8" width="15.5" height="15.5" rx="2.5" fill="#3b82f6" fill-opacity=".85"/></svg>');
const kindIcon = (k) => (k === '기타'
  ? el('span', { class: 'ki', 'aria-hidden': 'true' }, el('img', { src: OTHER_SVG, alt: '', class: 'ki-img' }))
  : el('span', { class: 'ki', 'aria-hidden': 'true' }, KIND_ICON[k] || ''));
const kindIcons = (kind) => kindsOf(kind).map(kindIcon); // 여러 개 고른 기록은 아이콘도 여러 개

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

/* ===== 누구 / 데이터 ===== */
// 이 기기에는 지금 쓰는 사람 한 명과 그 사람 PIN만 기억한다. "바꾸기"를 누르면 PIN을 지워서, 다른 사람 기록은 그 사람 PIN이 있어야 볼 수 있다
const WHO_KEY = 'playtime-who', PIN_KEY = 'playtime-pin';
let who = store.get(WHO_KEY);
if (!PEOPLE.includes(who)) who = null;
let records = [];
let loaded = false;
const ui = { days: 7 };

// 주소 끝에 ?sample 을 붙이면 예시 기록으로 보는 샘플 모드 (구글 시트와 상관없음, 이 기기에만 저장)
const SAMPLE = new URLSearchParams(location.search).get('sample');
const DEMO = SAMPLE != null || !CONFIG.API_URL;
const demoKey = () => (SAMPLE != null ? 'playtime-sample-v1-' : 'playtime-demo-v1-') + who;
if (SAMPLE != null) setupSample();

// 오늘까지 10일 동안의 예시 기록 (오늘 기록은 지금 시각보다 앞의 것만)
function setupSample() {
  const t = todayStr(), now = toMin(nowHM());
  for (const p of PEOPLE) {
    const key = 'playtime-sample-v1-' + p;
    if (SAMPLE !== 'reset' && store.get(key)) continue;
    const list = [];
    let n = 0;
    const r = (k, kind, s, pr, e) => {
      const date = addDays(t, -k);
      if (k === 0 && toMin(e || pr) > now) return;
      list.push({ id: p + ++n, who: p, date, kind, start: s, promise: pr, end: e, at: `${date}T${s}:00` });
    };
    const plan = p === '우빈'
      ? [[9, '게임', '16:00', '16:30', '16:45'], [8, '유튜브', '19:00', '19:20', '19:20'], [7, '게임', '15:00', '16:00', '16:10'], [6, '만화 영상', '18:30', '19:00', '18:55'],
        [5, '게임', '16:00', '16:30', '16:30'], [4, '유튜브', '20:00', '20:20', '20:35'], [3, '게임', '14:00', '15:00', '15:20'], [2, '만화 영상', '17:00', '17:30', '17:30'],
        [1, '게임', '16:00', '16:40', '16:50'], [1, '유튜브', '19:30', '19:50', '19:50'], [0, '게임', '09:00', '09:40', '09:55'], [0, '만화 영상', '10:30', '11:00', '11:00']]
      : [[9, '만화 영상', '17:00', '17:30', '17:30'], [8, '유튜브', '18:00', '18:20', '18:30'], [7, '만화 영상', '16:00', '16:40', '16:40'], [6, '게임', '15:00', '15:30', '15:25'],
        [5, '유튜브', '19:00', '19:20', '19:20'], [4, '만화 영상', '17:00', '17:30', '17:45'], [3, '게임', '15:00', '15:20', '15:20'], [2, '유튜브', '18:30', '18:50', '19:00'],
        [1, '만화 영상', '16:00', '16:30', '16:30'], [0, '유튜브', '09:30', '09:50', '09:50']];
    plan.forEach((x) => r(...x));
    store.set(key, JSON.stringify(list));
  }
}

function demoApi(body) {
  let list = [];
  try { list = JSON.parse(store.get(demoKey())) || []; } catch {}
  const now = new Date().toISOString();
  if (body.action === 'add') list.push({ ...body.row, id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()), who, at: now });
  if (body.action === 'update') list = list.map((r) => (r.id === body.id ? { ...body.row, id: r.id, who, at: r.at } : r));
  if (body.action === 'delete') list = list.filter((r) => r.id !== body.id);
  store.set(demoKey(), JSON.stringify(list));
  return Promise.resolve({ ok: true, records: list });
}

async function api(body) {
  if (DEMO) return demoApi(body);
  const pin = store.get(PIN_KEY);
  if (!pin) { askPin(); throw new Error('PIN이 필요해.'); }
  busy(body.action === 'list' ? '불러오는 중이에요…' : '저장하는 중이에요…');
  let json;
  try {
    const res = await fetch(CONFIG.API_URL, { method: 'POST', body: JSON.stringify({ ...body, who, pin }) });
    json = await res.json();
  } catch {
    throw new Error('인터넷 연결을 확인해 줘.');
  } finally {
    busy(null);
  }
  if (!json.ok) {
    if (json.error === 'PIN') { store.del(PIN_KEY); askPin('PIN이 맞지 않아요.'); }
    const msgs = {
      PIN: 'PIN이 맞지 않아요.', NO_SETUP: '구글 시트 준비가 아직 안 됐어요. 엄마 아빠에게 말해 줘.',
      BAD_ROW: '적은 내용을 다시 확인해 줘.', BAD_ID: '이미 지워진 기록이에요. 새로고침해 줘.', BAD_WHO: '누구인지 다시 골라 줘.',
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
  records = (r.records || []).map((x) => ({
    ...x, date: normDate(x.date), start: normTime(x.start), promise: normTime(x.promise), end: normTime(x.end),
  })).filter((x) => x.date && x.start && x.promise);
}

async function load() {
  loaded = false; render();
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
  if (SAMPLE != null) b.append(el('div', { class: 'banner' }, '샘플 모드예요. 연습용 예시 기록이에요. 여기서 적은 건 이 기기에만 저장돼요.'));
  else if (DEMO) b.append(el('div', { class: 'banner' }, '체험 모드예요. 기록이 이 기기에만 저장돼요. app.js의 API_URL을 채우면 구글 시트에 저장돼요.'));
  if (text) b.append(el('div', { class: 'banner' + (isErr ? ' err' : '') }, text));
}

/* ===== 누구야? ===== */
function choose(p) {
  who = p;
  store.set(WHO_KEY, p);
  store.del(PIN_KEY);
  records = [];
  loaded = false;
  if (DEMO) load(); else askPin();
  render();
}
function switchPerson() {
  $('bgPanel').hidden = true;
  who = null;
  store.del(WHO_KEY);
  store.del(PIN_KEY);
  records = [];
  closeRec();
  render();
}

/* ===== 화면 ===== */
function render() {
  const t = todayStr();
  $('today').textContent = `${+t.slice(0, 4)}년 ${+t.slice(5, 7)}월 ${+t.slice(8, 10)}일 ${dayName(t)}요일`;
  const bg = who ? store.get(BG_KEY + who) : null;
  document.body.className = (who ? CLS[who] : '') + (bg ? ' has-bg' : '');
  $('bgLayer').style.setProperty('--bg-img', bg ? `url("${bg}")` : 'none');
  applyBg(bg);
  $('bgLinks').replaceChildren(...(who ? [
    el('button', { class: 'link', type: 'button', onclick: () => $('bgFile').click() }, '🖼️ 배경 사진 바꾸기'),
    bg ? el('button', { class: 'link', type: 'button', onclick: openBgPanel }, '🎚️ 크기·위치 조절') : null,
    bg ? el('button', { class: 'link', type: 'button', onclick: () => { store.del(BG_KEY + who); store.del(BGPOS_KEY + who); $('bgPanel').hidden = true; render(); } }, '배경 사진 지우기') : null,
  ].filter(Boolean) : []));
  const snd = who ? store.get(SOUND_KEY + who) : null;
  $('soundLinks').replaceChildren(...(who ? [
    el('button', { class: 'link', type: 'button', onclick: () => $('soundFile').click() }, '🔔 타이머 소리 바꾸기'),
    el('button', { class: 'link', type: 'button', onclick: testSound }, '🔊 소리 들어 보기'),
    snd ? el('button', { class: 'link', type: 'button', onclick: () => { store.del(SOUND_KEY + who); render(); } }, '기본 소리로') : null,
  ].filter(Boolean) : []));
  const me = $('me'); me.replaceChildren();
  const app = $('app');
  if (!who) {
    app.replaceChildren(el('section', { class: 'pick' },
      el('h2', {}, '누구야?'),
      el('p', {}, '자기 이름을 눌러 줘. 자기 기록만 보여.'),
      el('div', { class: 'people' }, PEOPLE.map((p) => el('button', { class: 'person ' + CLS[p], type: 'button', onclick: () => choose(p) }, el('span', { 'aria-hidden': 'true' }, p === '우빈' ? '💚' : '💗'), p)))));
    return;
  }
  me.append(el('span', { class: 'name' }, who), el('button', { class: 'small-btn', type: 'button', onclick: switchPerson }, '바꾸기'));
  if (!loaded) { app.replaceChildren(el('div', { class: 'loading-box' }, el('span', { class: 'spin dark', 'aria-hidden': 'true' }), '불러오는 중이에요…')); return; }
  const doing = records.filter((r) => !r.end).sort((a, b) => (a.date + a.start < b.date + b.start ? -1 : 1));
  app.replaceChildren(
    ...doing.map(doingCard),
    timerCard(),
    el('button', { class: 'primary big-add', type: 'button', onclick: () => openRec() }, '+ 기록하기'),
    compareCard(t),
    listCard(t));
}

// 아직 하는 중인 기록: "지금 끝났어" 한 번으로 실제 끝 시각 넣기
function doingCard(r) {
  const msg = el('div', { class: 'msg' });
  const t = todayStr();
  return el('section', { class: 'now', 'aria-label': '하는 중' },
    el('div', {},
      el('div', { class: 't' }, kindIcons(r.kind), ` ${r.kind} 하는 중`),
      el('div', { class: 's' }, `${r.date === t ? '' : dayLabel(r.date, t) + ' '}${clock(r.start)}에 시작 · 약속은 ${clock(r.promise)}까지`)),
    el('div', {},
      el('button', {
        class: 'go', type: 'button',
        onclick: async (e) => {
          const row = { date: r.date, kind: r.kind, start: r.start, promise: r.promise, end: nowHM() };
          if (r.date !== todayStr()) return openRec(r); // 지난 날 기록은 시각을 직접 적어야 한다
          const err = check(row, todayStr(), nowHM());
          if (err) return setMsg(msg, err, 'bad');
          e.target.disabled = true;
          const ok = await mutate({ action: 'update', id: r.id, row }, null);
          if (!ok) { e.target.disabled = false; setMsg(msg, '저장하지 못했어. 다시 눌러 줘.', 'bad'); }
        },
      }, '지금 끝났어'),
      el('div', { style: 'text-align:center' }, el('button', { class: 'link', type: 'button', onclick: () => openRec(r) }, '고치기'))),
    msg);
}

// 오늘 한 시간 vs 지난 7일 하루 평균
function compareCard(t) {
  const c = compare(records, t);
  const diffText = (a, b) => (a > b ? `평균보다 ${dur(a - b)} 더 했어요` : a < b ? `평균보다 ${dur(b - a)} 덜 했어요` : '평균이랑 같아요');
  const diffCls = (a, b) => (a > b ? 'over' : a < b ? 'kept' : 'same');
  const max = Math.max(1, ...KINDS.map((k) => Math.max(c.today[k], c.avg[k])));
  const w = (v) => `${((v / max) * 100).toFixed(1)}%`;
  const card = el('section', { class: 'card' },
    el('div', { class: 'cmp-head' },
      el('div', {}, el('h2', { style: 'margin:0' }, '오늘 한 시간'), el('div', { class: 'big num' }, dur(c.today['합계']))),
      c.hasPast ? el('div', { class: 'muted' }, `지난 7일 하루 평균 ${dur(c.avg['합계'])}`) : null),
    c.hasPast
      ? el('div', { class: 'verdict ' + diffCls(c.today['합계'], c.avg['합계']) }, diffText(c.today['합계'], c.avg['합계']))
      : el('p', { class: 'muted' }, '지난 7일 기록이 아직 없어서 평균을 낼 수 없어. 며칠 기록하면 평균이랑 비교해 줄게!'));
  if (c.hasPast) {
    card.append(
      el('div', { class: 'legend' }, el('span', {}, el('span', { class: 'dot t' }), '오늘'), el('span', {}, el('span', { class: 'dot a' }), '지난 7일 하루 평균')),
      el('div', { class: 'rows' }, KINDS.map((k) => el('div', { class: 'crow', role: 'img', 'aria-label': `${k}: 오늘 ${dur(c.today[k])}, 평균 ${dur(c.avg[k])}. ${diffText(c.today[k], c.avg[k])}` },
        el('div', { class: 'k' }, kindIcon(k), ` ${k}`),
        el('div', { class: 'bar' }, el('div', { class: 'track' }, el('div', { class: 'fill t', style: `width:${w(c.today[k])}` })), el('span', { class: 'v num' }, `오늘 ${dur(c.today[k])}`)),
        el('div', { class: 'bar' }, el('div', { class: 'track' }, el('div', { class: 'fill a', style: `width:${w(c.avg[k])}` })), el('span', { class: 'v num muted' }, `평균 ${dur(c.avg[k])}`)),
        el('div', { class: 'd ' + diffCls(c.today[k], c.avg[k]) }, diffText(c.today[k], c.avg[k]))))));
  }
  return card;
}

// 날짜별 기록 (최근 날짜부터)
function listCard(t) {
  const dates = [...new Set(records.map((r) => r.date))].sort().reverse();
  const shown = dates.slice(0, ui.days);
  const body = el('div', {});
  for (const d of shown) {
    body.append(el('div', { class: 'day-h' }, dayLabel(d, t)));
    records.filter((r) => r.date === d).sort((a, b) => (a.start < b.start ? 1 : -1)).forEach((r) => body.append(recRow(r)));
  }
  return el('section', { class: 'card' },
    el('h2', {}, '기록'),
    dates.length ? body : el('div', { class: 'empty' }, '아직 기록이 없어. "+ 기록하기"를 눌러 봐!'),
    dates.length > ui.days ? el('button', { class: 'small-btn', type: 'button', style: 'margin-top:10px;width:100%', onclick: () => { ui.days += 7; render(); } }, '더 보기') : null,
    el('div', { class: 'msg', id: 'listMsg' }));
}

function recRow(r) {
  const m = minutes(r), over = overBy(r);
  const tag = r.end == null || r.end === ''
    ? el('span', { class: 'tag doing' }, '⏳ 하는 중')
    : over > 0 ? el('span', { class: 'tag over' }, `⏰ ${dur(over)} 더 했어요`) : el('span', { class: 'tag kept' }, '👍 약속 지킴');
  return el('div', { class: 'rec' },
    el('div', { class: 'ic' + (kindsOf(r.kind).length > 1 ? ' many' : ''), 'aria-hidden': 'true' }, kindIcons(r.kind)),
    el('div', { class: 'main' }, `${r.kind} · ${clock(r.start)} ~ ${r.end ? clock(r.end) : '하는 중'}${m != null ? ` (${dur(m)})` : ''}`),
    el('div', { class: 'right' }, tag, el('div', {},
      el('button', { class: 'link', type: 'button', onclick: () => openRec(r) }, '고치기'),
      el('button', { class: 'link', type: 'button', onclick: () => removeRec(r) }, '지우기'))),
    el('div', { class: 'sub' }, `약속: ${clock(r.promise)}까지`));
}

async function removeRec(r) {
  if (!confirm(`${dayLabel(r.date, todayStr())} ${clock(r.start)} ${r.kind} 기록을 지울까?`)) return;
  await mutate({ action: 'delete', id: r.id }, $('listMsg'), '지웠어.');
}

/* ===== 시각 고르기 (오전/오후 · 시 · 분) =====
 * <input type="time">은 기기 언어에 따라 AM/PM으로 나와서 직접 만든다. 분은 숫자로 직접 적는다(우빈이가 정함).
 * 고른 값은 숨은 칸(name=start 등)에 'HH:mm'으로 들어간다. 하나라도 비었거나 분이 0~59가 아니면 빈칸이고 box.bad가 참 */
function makeTimePicker(box) {
  const name = box.dataset.name;
  const hidden = el('input', { type: 'hidden', name });
  const opt = (v, t) => el('option', { value: v }, t);
  const ap = el('select', { 'aria-label': '오전 오후' }, opt('', '--'), opt('am', '오전'), opt('pm', '오후'));
  const hh = el('select', { 'aria-label': '시' }, opt('', '--'), Array.from({ length: 12 }, (_, i) => opt(String(i + 1), `${i + 1}시`)));
  const mm = el('input', { type: 'text', inputmode: 'numeric', maxlength: '2', 'aria-label': '분', placeholder: '0' });
  const mmBox = el('label', { class: 'mm' }, mm, el('span', {}, '분'));
  const sync = () => {
    const m = mm.value.trim();
    box.bad = m !== '' && !(/^\d{1,2}$/.test(m) && Number(m) <= 59);
    if (!ap.value || !hh.value || m === '' || box.bad) { hidden.value = ''; return; }
    const h = (Number(hh.value) % 12) + (ap.value === 'pm' ? 12 : 0);
    hidden.value = `${pad(h)}:${pad(Number(m))}`;
  };
  [ap, hh].forEach((x) => x.addEventListener('change', sync));
  mm.addEventListener('input', sync);
  box.replaceChildren(ap, hh, mmBox, hidden);
  box.setTime = (v) => {
    if (!v) { ap.value = hh.value = mm.value = ''; sync(); return; }
    const h = Number(v.slice(0, 2));
    ap.value = h < 12 ? 'am' : 'pm';
    hh.value = String(h % 12 === 0 ? 12 : h % 12);
    mm.value = String(Number(v.slice(3, 5)));
    sync();
  };
}
document.querySelectorAll('.tp').forEach(makeTimePicker);
const setTime = (name, v) => document.querySelector(`.tp[data-name="${name}"]`).setTime(v);

/* ===== 적기 / 고치기 창 ===== */
const form = { kinds: [], editId: null }; // 기록하기에서는 종류를 여러 개 고를 수 있다

function openRec(rec) {
  const f = $('recForm');
  form.editId = rec ? rec.id : null;
  form.kinds = rec ? kindsOf(rec.kind) : [];
  const now = nowHM();
  f.date.value = rec ? rec.date : todayStr();
  f.date.max = todayStr();
  setTime('start', rec ? rec.start : now);
  setTime('promise', rec ? rec.promise : '');
  setTime('end', rec ? rec.end : '');
  $('recTitle').textContent = rec ? '기록 고치기' : '기록하기';
  setMsg($('recMsg'), '');
  paintKinds();
  $('recSheet').hidden = false;
}
function closeRec() { $('recSheet').hidden = true; }

function paintKinds() {
  $('kindSeg').replaceChildren(...KINDS.map((k) => el('button', {
    type: 'button', 'aria-pressed': String(form.kinds.includes(k)),
    onclick: () => { form.kinds = form.kinds.includes(k) ? form.kinds.filter((x) => x !== k) : [...form.kinds, k]; setMsg($('recMsg'), ''); paintKinds(); },
  }, kindIcon(k), k)));
}
$('endNow').addEventListener('click', () => setTime('end', nowHM()));

$('recForm').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = ev.target, msg = $('recMsg');
  const row = { date: f.date.value, kind: joinKinds(form.kinds), start: f.start.value, promise: f.promise.value, end: f.end.value };
  if ([...document.querySelectorAll('.tp')].some((b) => b.bad)) return setMsg(msg, '분은 0부터 59까지 숫자로 적어 줘.', 'bad');
  const err = check(row, todayStr(), nowHM());
  if (err) return setMsg(msg, err, 'bad');
  const btn = $('recSubmit'); btn.disabled = true;
  setMsg(msg, '저장하는 중…');
  const body = form.editId ? { action: 'update', id: form.editId, row } : { action: 'add', row };
  const ok = await mutate(body, msg, form.editId ? '고쳤어.' : '저장했어!');
  btn.disabled = false;
  if (ok) setTimeout(closeRec, 700);
});
$('recSheet').addEventListener('click', (e) => { if (e.target === $('recSheet') || e.target.closest('[data-close]')) closeRec(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeRec(); });

/* ===== 타이머 =====
 * "타이머 시작!"을 누르자마자 정한 분만큼 센다. 다 되면 소리가 한 번 울린다.
 * 기록은 게임을 끝내고 "끝! 기록하기"를 누를 때 시작·약속 끝·실제 끝 시각을 한 번에 적는다.
 * 타이머는 사람마다 이 기기에 저장해서, 새로고침하거나 앱을 다시 열어도 이어서 센다. */
const TIMER_KEY = 'playtime-timer-';
const tset = { kind: '', h: '0', m: '30' }; // 아직 시작 안 한 타이머의 설정
const getTimer = () => { try { return JSON.parse(store.get(TIMER_KEY + who) || 'null'); } catch { return null; } };
const putTimer = (t) => (t ? store.set(TIMER_KEY + who, JSON.stringify(t)) : store.del(TIMER_KEY + who));
// 타이머를 시작할 때 시계 앱 타이머도 같이 켤지 (이 기기에만, 사람마다 따로).
// 시계 앱 타이머는 위쪽 알림줄에 남은 시간이 계속 보여서 유튜브 앱을 보면서도 확인할 수 있다.
// 아직 고른 적이 없으면 윤서는 켜고 우빈이는 끈다.
const AUTOCLOCK_KEY = 'playtime-autoclock-';
const getAutoClock = () => { const v = store.get(AUTOCLOCK_KEY + who); return v == null ? who === '윤서' : v === '1'; };
const mmss = (ms) => { const x = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(x / 3600), m = Math.floor((x % 3600) / 60), s = x % 60; return (h ? `${h}:${pad(m)}` : `${m}`) + `:${pad(s)}`; };

function timerCard() {
  const tm = getTimer();
  return tm ? runningTimer(tm) : timerSetup();
}

function timerSetup() {
  const msg = el('div', { class: 'msg' });
  const tp = el('div', { class: 'tp', 'data-name': 'tstart', role: 'group', 'aria-labelledby': 'tstartL' });
  makeTimePicker(tp);
  tp.setTime(nowHM());
  // 타이머 시간: 시간 칸 + 분 칸 (초는 안 씀: 기록이 분까지라서)
  const hrs = el('input', { type: 'text', inputmode: 'numeric', maxlength: '1', value: tset.h, 'aria-label': '타이머 몇 시간' });
  const mins = el('input', { type: 'text', inputmode: 'numeric', maxlength: '2', value: tset.m, 'aria-label': '타이머 몇 분' });
  const QUICK = [10, 20, 30, 60];
  const total = () => (/^\d{0,2}$/.test(tset.h) && /^\d{0,2}$/.test(tset.m) ? Number(tset.h) * 60 + Number(tset.m) : NaN); // 빈 칸은 0
  const quick = QUICK.map((n) => el('button', { type: 'button', class: 'chip', onclick: () => { tset.h = String(Math.floor(n / 60)); tset.m = String(n % 60); hrs.value = tset.h; mins.value = tset.m; paintQuick(); } }, dur(n)));
  const paintQuick = () => quick.forEach((b, i) => b.setAttribute('aria-pressed', String(total() === QUICK[i])));
  paintQuick();
  hrs.addEventListener('input', () => { tset.h = hrs.value.trim(); paintQuick(); });
  mins.addEventListener('input', () => { tset.m = mins.value.trim(); paintQuick(); });
  const kinds = KINDS.map((k) => el('button', { type: 'button', 'aria-pressed': String(tset.kind === k), onclick: () => { tset.kind = k; kinds.forEach((b, i) => b.setAttribute('aria-pressed', String(KINDS[i] === k))); } }, kindIcon(k), k));
  return el('section', { class: 'timer' },
    el('h2', {}, '⏰ 타이머'),
    el('div', { class: 'seg', role: 'group', 'aria-label': '무엇을 할 거야?' }, kinds),
    el('div', { class: 'row' },
      el('div', { class: 'field' }, el('span', { id: 'tstartL' }, '시작 시각'), tp),
      el('div', { class: 'field' }, '타이머 시간', el('div', { class: 'mins-row' }, el('label', { class: 'mins' }, hrs, el('span', {}, '시간')), el('label', { class: 'mins' }, mins, el('span', {}, '분')), quick))),
    IS_ANDROID ? el('label', { class: 'check' },
      el('input', { type: 'checkbox', checked: getAutoClock(), onchange: (e) => store.set(AUTOCLOCK_KEY + who, e.target.checked ? '1' : '0') }),
      el('span', {}, '시작하면 시계 앱 타이머도 같이 켜기', el('small', {}, '위쪽 알림줄에 남은 시간이 보여서 유튜브를 보면서도 알 수 있어'))) : null,
    el('button', {
      class: 'primary', type: 'button',
      onclick: () => {
        const start = tp.querySelector('input[type=hidden]').value;
        const m = total();
        if (!tset.kind) return setMsg(msg, '무엇을 할지 골라 줘.', 'bad');
        if (tp.bad || !start) return setMsg(msg, '시작 시각을 적어 줘. 분은 0부터 59까지 숫자로.', 'bad');
        if (toMin(start) > toMin(nowHM())) return setMsg(msg, '시작 시각이 아직 안 됐어. 지금이나 지금보다 앞의 시각을 적어 줘.', 'bad');
        if (Number.isNaN(m) || Number(tset.m) > 59) return setMsg(msg, '타이머 시간은 숫자로 적어 줘. 분은 0부터 59까지야.', 'bad');
        if (m < 1 || m > 300) return setMsg(msg, '타이머는 1분부터 5시간까지 맞출 수 있어.', 'bad');
        const promise = addMin(start, m);
        if (!promise) return setMsg(msg, '밤 12시를 넘는 타이머는 만들 수 없어.', 'bad');
        unlockAudio();
        const auto = IS_ANDROID && getAutoClock();
        const tm = { kind: tset.kind, date: todayStr(), start, promise, mins: m, endsAt: Date.now() + m * 60000, rang: false, clockSet: auto };
        putTimer(tm);
        keepAwake();
        render();
        if (auto) setClockTimer(tm); // 버튼을 누른 바로 그때 보내야 브라우저가 막지 않는다
      },
    }, '타이머 시작!'),
    msg);
}

function runningTimer(tm) {
  const msg = el('div', { class: 'msg' });
  const left = tm.endsAt - Date.now();
  return el('section', { class: 'timer' + (tm.rang ? ' rang' : '') },
    el('h2', {}, ...(tm.rang ? ['🔔 시간이 다 됐어!'] : [kindIcon(tm.kind), ` ${tm.kind} 타이머`])),
    el('div', { class: 'countdown', id: 'tLeft', role: 'timer', 'aria-live': 'off' }, mmss(left)),
    el('p', { class: 'center muted' }, `${clock(tm.start)}에 시작 · ${dur(tm.mins)} 타이머 · 약속은 ${clock(tm.promise)}까지`),
    el('button', {
      class: 'primary', type: 'button',
      onclick: async (e) => {
        const now = nowHM();
        const row = { date: tm.date, kind: tm.kind, start: tm.start, promise: tm.promise, end: now };
        if (tm.date !== todayStr()) { putTimer(null); letSleep(); render(); return openRec({ ...row, end: '' }); } // 날짜가 바뀌었으면 끝 시각은 직접
        if (toMin(now) <= toMin(tm.start)) return setMsg(msg, '아직 1분도 안 지났어. 조금 있다가 눌러 줘.', 'bad');
        const err = check(row, todayStr(), now);
        if (err) return setMsg(msg, err, 'bad');
        e.target.disabled = true;
        setMsg(msg, '저장하는 중…');
        try {
          setData(await api({ action: 'add', row }));
          putTimer(null);
          letSleep();
          render();
        } catch (er) {
          e.target.disabled = false;
          setMsg(msg, er.message, 'bad');
        }
      },
    }, '🏁 끝! 기록하기'),
    !tm.rang && IS_ANDROID ? el('button', { class: 'small-btn wide', type: 'button', onclick: () => setClockTimer(tm) }, tm.clockSet ? '📱 시계 앱에 다시 맞추기' : '📱 시계 앱에도 맞추기') : null,
    tm.clockSet && !tm.rang ? el('p', { class: 'center muted' }, '시계 앱 타이머도 켰어. 일찍 끝나면 시계 앱 타이머는 직접 꺼 줘.') : null,
    el('div', { class: 'center' }, el('button', { class: 'link', type: 'button', onclick: () => { if (confirm('타이머를 취소할까? 기록은 남지 않아.')) { putTimer(null); letSleep(); render(); } } }, '타이머 취소')),
    msg);
}

/* 태블릿 시계 앱에 남은 시간만큼 타이머 맞추기.
 * 안드로이드 "타이머 맞춰 줘" 부탁(AlarmClock.ACTION_SET_TIMER)을 intent: 주소로 보낸다.
 * 브라우저가 막으면 아무 일도 안 일어난다. 2026-12-13 우빈이 갤럭시 태블릿에서 되는 것을 확인했다 */
const IS_ANDROID = /Android/i.test(navigator.userAgent);
function setClockTimer(tm) {
  const sec = Math.max(1, Math.round((tm.endsAt - Date.now()) / 1000));
  const msg = encodeURIComponent(`${tm.kind} 끝! (${clock(tm.promise)})`);
  location.href = `intent:#Intent;action=android.intent.action.SET_TIMER;i.android.intent.extra.alarm.LENGTH=${sec};S.android.intent.extra.alarm.MESSAGE=${msg};B.android.intent.extra.alarm.SKIP_UI=true;end`;
}

// 1초마다 남은 시간 고치기. 다 되면 소리 한 번
function tick() {
  if (!who) return;
  const tm = getTimer();
  if (!tm) return;
  const left = tm.endsAt - Date.now();
  const box = $('tLeft');
  if (box) box.textContent = mmss(left);
  if (left <= 0 && !tm.rang) {
    tm.rang = true;
    putTimer(tm);
    playAlarm();
    letSleep();
    render();
  }
}
setInterval(tick, 1000);

// 화면이 꺼지면 타이머가 멈출 수 있어서, 타이머가 도는 동안 화면을 켜 둔다 (되는 기기에서만)
let wake = null;
async function keepAwake() {
  const tm = getTimer();
  if (!tm || tm.rang || wake || !navigator.wakeLock || document.visibilityState !== 'visible') return;
  try { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } catch {}
}
function letSleep() { if (wake) { wake.release().catch(() => {}); wake = null; } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { keepAwake(); tick(); } });

/* ===== 타이머 소리 =====
 * 고른 소리 파일은 배경 사진처럼 이 기기(localStorage)에만 저장한다. 없으면 직접 만든 "띠리링" 소리.
 * 휴대폰·태블릿은 사람이 버튼을 누른 뒤에만 소리를 낼 수 있어서, "타이머 시작!"을 누를 때 소리를 미리 깨워 둔다 */
const SOUND_KEY = 'playtime-sound-';
let actx = null;
const sound = { src: null, buf: null };
function unlockAudio() {
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch { actx = null; }
  return loadSound();
}
async function loadSound() {
  const d = who ? store.get(SOUND_KEY + who) : null;
  if (!actx || sound.src === d) return;
  sound.src = d; sound.buf = null;
  if (!d) return;
  try { sound.buf = await actx.decodeAudioData(await (await fetch(d)).arrayBuffer()); } catch { sound.buf = null; }
}
async function playAlarm() {
  await unlockAudio();
  if (!actx) return;
  if (sound.buf) { const s = actx.createBufferSource(); s.buffer = sound.buf; s.connect(actx.destination); s.start(); return; }
  const t0 = actx.currentTime + 0.05; // 기본 소리: 띠-리링 세 번
  [0, 0.45, 0.9].forEach((dt) => [880, 1175].forEach((f, j) => {
    const o = actx.createOscillator(), g = actx.createGain(), st = t0 + dt + j * 0.13;
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(0.4, st + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, st + 0.3);
    o.connect(g); g.connect(actx.destination); o.start(st); o.stop(st + 0.35);
  }));
}
function testSound() { playAlarm(); }
$('soundFile').addEventListener('change', (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file || !who) return;
  if (file.size > 1500000) { alert('소리 파일이 너무 커. 1.5MB보다 작은 파일을 골라 줘.'); return; }
  const rd = new FileReader();
  rd.onload = () => {
    try { localStorage.setItem(SOUND_KEY + who, rd.result); } catch { alert('소리 파일을 저장하지 못했어. 더 작은 파일을 골라 줘.'); return; }
    render();
    playAlarm(); // 고른 소리를 바로 들려 주기
  };
  rd.readAsDataURL(file);
});

/* ===== 배경 사진 =====
 * 사진은 이 기기(localStorage)에만 저장한다. 인터넷(저장소, 구글 시트)에는 올리지 않는다.
 * 사람마다 따로. 너무 크면 저장이 안 되므로 긴 쪽 1600px, JPEG로 줄인다 */
const BG_KEY = 'playtime-bg-';
$('bgFile').addEventListener('change', (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file || !who) return;
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    try { localStorage.setItem(BG_KEY + who, c.toDataURL('image/jpeg', 0.8)); store.del(BGPOS_KEY + who); }
    catch { alert('사진이 너무 커서 저장하지 못했어. 다른 사진을 골라 줘.'); return; }
    render();
    openBgPanel();
  };
  img.onerror = () => { URL.revokeObjectURL(url); alert('이 사진은 열 수 없어. 다른 사진을 골라 줘.'); };
  img.src = url;
});

/* 크기·위치: 크기 100 = 사진 전체가 보이는 크기, 400 = 그 4배. 좌우·위아래는 0~100%. 사람마다 이 기기에 저장 */
const BGPOS_KEY = 'playtime-bgpos-';
const BG_DEFAULT = { z: 100, x: 50, y: 50 };
const bgSize = { src: '', w: 0, h: 0 };
function bgPos() {
  try { return { ...BG_DEFAULT, ...JSON.parse(store.get(BGPOS_KEY + who) || '{}') }; } catch { return { ...BG_DEFAULT }; }
}
function applyBg(bg) {
  const box = document.querySelector('#bgLayer .img');
  if (!bg) return;
  if (bgSize.src !== bg) { // 사진 원래 크기를 알아야 배율을 계산할 수 있다
    const im = new Image();
    im.onload = () => { bgSize.src = bg; bgSize.w = im.naturalWidth; bgSize.h = im.naturalHeight; applyBg(bg); };
    im.src = bg;
    return;
  }
  const p = bgPos();
  const k = Math.min(innerWidth / bgSize.w, innerHeight / bgSize.h) * (p.z / 100);
  box.style.backgroundSize = `${Math.round(bgSize.w * k)}px ${Math.round(bgSize.h * k)}px`;
  box.style.backgroundPosition = `${p.x}% ${p.y}%`;
}
function openBgPanel() {
  const p = bgPos();
  $('bgZ').value = p.z; $('bgX').value = p.x; $('bgY').value = p.y;
  $('bgPanel').hidden = false;
}
function saveBgPos() {
  store.set(BGPOS_KEY + who, JSON.stringify({ z: +$('bgZ').value, x: +$('bgX').value, y: +$('bgY').value }));
  applyBg(store.get(BG_KEY + who));
}
['bgZ', 'bgX', 'bgY'].forEach((id) => $(id).addEventListener('input', saveBgPos));
$('bgReset').addEventListener('click', () => { store.del(BGPOS_KEY + who); openBgPanel(); applyBg(store.get(BG_KEY + who)); });
$('bgDone').addEventListener('click', () => { $('bgPanel').hidden = true; });
addEventListener('resize', () => { if (who) applyBg(store.get(BG_KEY + who)); });

/* ===== PIN ===== */
function pinDialog({ title, note }) {
  return new Promise((resolve) => {
    const input = el('input', { type: 'password', inputmode: 'numeric', maxlength: '12', autocomplete: 'off', 'aria-label': 'PIN' });
    const ov = el('div', { class: 'overlay pin' },
      el('form', { class: 'dialog', onsubmit: (e) => { e.preventDefault(); if (input.value) { ov.remove(); resolve(input.value); } } },
        el('h2', {}, title),
        el('div', { style: 'color:var(--muted);font-size:15px' }, note),
        input,
        el('button', { class: 'primary', type: 'submit' }, '확인'),
        el('div', { style: 'text-align:center;margin-top:8px' }, el('button', { class: 'link', type: 'button', onclick: () => { ov.remove(); resolve(null); } }, '다른 사람 고르기'))));
    document.body.append(ov);
    input.focus();
  });
}
async function askPin(note) {
  if (DEMO || !who || document.querySelector('.overlay.pin')) return;
  const pin = await pinDialog({ title: `${who} PIN`, note: note || `${who} PIN을 입력해 줘. 이 기기에서는 한 번만 입력하면 돼.` });
  if (pin == null) return switchPerson();
  store.set(PIN_KEY, pin);
  load();
}

/* ===== 시작 ===== */
// 타이머가 돌던 중에 다시 열었으면 화면 켜 두기를 다시 부탁
setBanner();
render();
if (who) { if (DEMO || store.get(PIN_KEY)) load(); else askPin(); keepAwake(); }
// 날짜가 바뀌면(자정) 화면을 다시 계산
let shownDay = todayStr();
setInterval(() => { if (shownDay !== todayStr()) { shownDay = todayStr(); render(); } }, 60000);
