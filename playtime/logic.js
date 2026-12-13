/* 우빈·윤서의 게임·만화 시간 기록 — 계산과 검사 (DOM 없음, Node 테스트 가능)
 *
 * 기록 하나: { id, who, date: 'yyyy-MM-dd', kind, start: 'HH:mm', promise: 'HH:mm', end: 'HH:mm' 또는 '', at }
 *   end가 비어 있으면 아직 하는 중이다.
 */
(function (root) {
  const KINDS = ['게임', '유튜브', '만화 영상', '출력', '학교 과제', '기타'];
  // '기타'는 맞는 이모지가 없어 화면(app.js의 kindIcon)에서 동그라미+네모 그림을 그린다. 여기 글자는 그림을 못 쓸 때 쓰는 대신 글자
  const KIND_ICON = { '게임': '🎮', '유튜브': '▶️', '만화 영상': '📺', '출력': '🖨️', '학교 과제': '📖', '기타': '🔷' };
  const PEOPLE = ['우빈', '윤서'];

  /* 한 기록에 종류를 여러 개 고를 수 있다(기록하기에서만). 시트에는 "게임, 유튜브"처럼 KINDS 순서로 쉼표로 이어 적는다 */
  const kindsOf = (k) => String(k == null ? '' : k).split(',').map((s) => s.trim()).filter(Boolean);
  const joinKinds = (arr) => KINDS.filter((k) => arr.indexOf(k) >= 0).join(', ');

  const isTime = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s));
  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s));
  const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

  // 실제로 한 분 (아직 하는 중이면 null)
  function minutes(r) { return r.end ? toMin(r.end) - toMin(r.start) : null; }
  // 약속보다 더 한 분 (0 이하면 약속을 지킴, 하는 중이면 null)
  function overBy(r) { return r.end ? toMin(r.end) - toMin(r.promise) : null; }

  // 'HH:mm'에 m분 더하기. 자정(24:00)을 넘으면 '' (하루 안에서만 기록하니까)
  function addMin(t, m) {
    const x = toMin(t) + m;
    return x >= 24 * 60 ? '' : `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
  }

  // yyyy-MM-dd에서 n일 전/후
  function addDays(d, n) {
    const t = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + n));
    return t.toISOString().slice(0, 10);
  }

  /* 오늘 합계와 지난 7일 하루 평균 (오늘은 평균에 넣지 않는다. 기록 없는 날은 0분)
   * → { today: {게임: 분, …, 합계: 분}, avg: {…}, hasPast: 지난 7일에 기록이 있었는지 } */
  function compare(records, today) {
    const from = addDays(today, -7);
    const zero = () => { const o = { '합계': 0 }; KINDS.forEach((k) => { o[k] = 0; }); return o; };
    const t = zero(), past = zero();
    let hasPast = false;
    for (const r of records) {
      const m = minutes(r);
      if (m == null) continue;
      // 종류를 여러 개 골랐으면 종류마다 그 시간을 다 넣고, 합계에도 종류마다 더한다(우빈이가 정함: 게임·유튜브 1시간 → 게임 1시간, 유튜브 1시간)
      const ks = kindsOf(r.kind).filter((k) => KINDS.indexOf(k) >= 0);
      const box = r.date === today ? t : r.date >= from && r.date < today ? past : null;
      if (!box || !ks.length) continue;
      for (const k of ks) { box[k] += m; box['합계'] += m; }
      if (box === past) hasPast = true;
    }
    const avg = {};
    Object.keys(past).forEach((k) => { avg[k] = Math.round(past[k] / 7); });
    return { today: t, avg: avg, hasPast: hasPast };
  }

  /* 저장 전 검사. 문제가 있으면 아이에게 보여 줄 문장, 괜찮으면 null
   *   now: 지금 한국 시각 'HH:mm' (오늘 기록의 실제 끝 시각이 지금보다 뒤인지 보려고) */
  function check(r, today, now) {
    if (!isDate(r.date)) return '날짜를 골라 줘.';
    if (r.date > today) return '오늘보다 뒤의 날짜는 적을 수 없어.';
    const ks = kindsOf(r.kind);
    if (!ks.length || ks.some((k) => KINDS.indexOf(k) < 0) || joinKinds(ks) !== ks.join(', ')) return '무엇을 했는지 골라 줘.';
    if (!isTime(r.start)) return '시작한 시각을 적어 줘.';
    if (!isTime(r.promise)) return '약속한 끝 시각을 적어 줘.';
    if (toMin(r.promise) <= toMin(r.start)) return '약속한 끝 시각은 시작한 시각보다 뒤여야 해.';
    if (r.end) {
      if (!isTime(r.end)) return '실제로 끝난 시각을 다시 확인해 줘.';
      if (toMin(r.end) <= toMin(r.start)) return '실제로 끝난 시각은 시작한 시각보다 뒤여야 해.';
      if (r.date === today && now && toMin(r.end) > toMin(now)) return '실제로 끝난 시각이 아직 안 됐어. 지금보다 앞의 시각을 적어 줘.';
    }
    return null;
  }

  // 0분 → '0분', 75분 → '1시간 15분'
  function dur(m) {
    m = Math.abs(m);
    const h = Math.floor(m / 60), mm = m % 60;
    return h ? (mm ? `${h}시간 ${mm}분` : `${h}시간`) : `${mm}분`;
  }
  // '15:05' → '오후 3시 5분'
  function clock(t) {
    const h = Number(t.slice(0, 2)), m = Number(t.slice(3, 5));
    const ap = h < 12 ? '오전' : '오후';
    const hh = h % 12 === 0 ? 12 : h % 12;
    return `${ap} ${hh}시${m ? ` ${m}분` : ''}`;
  }

  const api = { KINDS, KIND_ICON, PEOPLE, kindsOf, joinKinds, isTime, isDate, toMin, minutes, overBy, addMin, addDays, compare, check, dur, clock };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Play = api;
})(this);
