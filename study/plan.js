/* 학습 일정 계산 (화면·Node 테스트 공용, DOM 없음)
   시트에는 규칙(교재·주간 계획·회차 목록·쉬는 날)과 사실(완료 기록)만 있고,
   날짜별 할 일은 여기서 매번 계산한다. */
(function (root) {
  'use strict';

  /* ===== 날짜 (모두 'yyyy-MM-dd' 글자, 시간대 영향 없게 UTC로 계산) ===== */
  const pad = (n) => String(n).padStart(2, '0');
  const toUTC = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const fromUTC = (t) => { const d = new Date(t); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
  const addDays = (s, n) => fromUTC(toUTC(s) + n * 86400000);
  const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 86400000);
  const dow = (s) => new Date(toUTC(s)).getUTCDay(); // 0=일
  const mondayOf = (s) => addDays(s, -((dow(s) + 6) % 7));
  const maxDate = (...a) => a.filter(Boolean).sort().pop() || '';
  const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];
  const MAX_DAYS = 3660; // 10년 넘게는 배정하지 않음 (주간 계획이 비어 있을 때 무한 반복 방지)

  // 교재의 주간 계획 → [일, 월, …, 토] 요일별 회차 수
  const weekOf = (b) => DAY_KEYS.map((k) => Math.max(0, Math.floor(Number(b[k]) || 0)));
  const isDaily = (b) => b.type === '매일형';
  const statusOf = (b) => b.status || '진행';

  function restOn(rest, kid, bookId, date) {
    return rest.find((r) => r.date === date && (!r.kid || r.kid === kid) && (!r.bookId || r.bookId === bookId)) || null;
  }

  /* ===== 일정 계산 =====
     data = { books, units: { [bookId]: [{seq, chapter, text, min}] }, done, rest }
     - 진도형: 완료한 회차는 완료한 날에 고정. 남은 회차는 max(시작일, 오늘)부터 학습일마다 그 요일 회차 수만큼 채움
       (오늘은 오늘 이미 완료한 수만큼 빼고). → 못 한 건 자동으로 밀린다.
     - 같은 트랙의 교재는 순서대로: 앞 교재의 마지막 날 다음 날부터 시작 (시작일이 있으면 둘 중 늦은 날)
     - 매일형: 학습일마다 '매일할일' 1개. 못 한 날은 밀지 않는다.
     - 상태 보류: 남은 회차를 배정하지 않고 트랙을 막지도 않음. 끝: 완료한 회차만 표시. */
  function buildPlan(data, kid, today) {
    const rest = data.rest || [];
    const allBooks = (data.books || []).filter((b) => b.kid === kid);
    const rank = new Map(allBooks.map((b, i) => [b.id, i]));
    const done = (data.done || []).filter((d) => d.kid === kid);
    const prog = {}; // date → 진도형 항목들
    const info = {}; // bookId → 요약
    const put = (date, it) => (prog[date] ||= []).push(it);
    const item = (b, u, date, rec) => ({
      bookId: b.id, book: b, seq: u.seq, text: u.text || '', chapter: u.chapter || '',
      min: Number(u.min) || Number(b.min) || 0, date, done: !!rec, doneBy: rec ? rec.by || '' : '',
    });

    // 트랙별로 묶기 (트랙이 비어 있으면 교재 혼자 한 트랙)
    const tracks = new Map();
    for (const b of allBooks) {
      if (isDaily(b)) continue;
      const t = b.track || '#' + b.id;
      if (!tracks.has(t)) tracks.set(t, []);
      tracks.get(t).push(b);
    }

    for (const list of tracks.values()) {
      list.sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || rank.get(a.id) - rank.get(b.id));
      let prevEnd = '', blocked = false;
      for (const b of list) {
        const units = (data.units[b.id] || []).map((u) => ({ ...u, seq: Number(u.seq) })).sort((x, y) => x.seq - y.seq);
        const unitSeqs = new Set(units.map((u) => u.seq));
        const doneMap = new Map();
        for (const d of done) if (d.bookId === b.id && d.seq !== '' && d.seq != null && unitSeqs.has(Number(d.seq))) doneMap.set(Number(d.seq), d);
        const start = maxDate(b.start, prevEnd && addDays(prevEnd, 1));
        const dates = {}; // seq → 날짜
        const doneOn = {};
        let first = '', end = '';
        for (const u of units) {
          const d = doneMap.get(u.seq);
          if (!d) continue;
          put(d.date, item(b, u, d.date, d));
          dates[u.seq] = d.date;
          doneOn[d.date] = (doneOn[d.date] || 0) + 1;
          end = maxDate(end, d.date);
          first = first && first < d.date ? first : d.date;
        }
        const remaining = units.filter((u) => !doneMap.has(u.seq));
        let unscheduled = remaining.length;
        const st = statusOf(b);
        if (st === '진행' && remaining.length && !blocked && weekOf(b).some(Boolean)) {
          let d = maxDate(start, today), i = 0;
          for (let n = 0; i < remaining.length && n < MAX_DAYS; n++, d = addDays(d, 1)) {
            if (restOn(rest, kid, b.id, d)) continue;
            let cap = weekOf(b)[dow(d)] - (doneOn[d] || 0);
            while (cap-- > 0 && i < remaining.length) {
              const u = remaining[i++];
              put(d, item(b, u, d, null));
              dates[u.seq] = d;
              end = maxDate(end, d);
              first = first && first < d ? first : d;
            }
          }
          unscheduled = remaining.length - i;
        }
        const next = remaining[0] || null;
        info[b.id] = {
          book: b, total: units.length, doneCount: doneMap.size, start, first, dates,
          end: unscheduled && st === '진행' ? '' : end, // '' = 끝나는 날을 정할 수 없음
          finished: units.length > 0 && remaining.length === 0,
          next: next && st === '진행' ? { seq: next.seq, text: next.text, date: dates[next.seq] || '' } : null,
          unscheduled: st === '진행' ? unscheduled : 0,
        };
        if (st === '보류') continue;
        if (st === '진행' && unscheduled) blocked = true; // 끝을 모르면 다음 교재도 시작일을 정할 수 없음
        prevEnd = end || prevEnd;
      }
    }

    // 매일형 요약
    const dailyBooks = allBooks.filter(isDaily);
    const dailyDone = new Map();
    for (const d of done) if (d.seq === '' || d.seq == null) dailyDone.set(d.bookId + '|' + d.date, d);
    for (const b of dailyBooks) {
      const recs = done.filter((d) => d.bookId === b.id && (d.seq === '' || d.seq == null));
      info[b.id] = { book: b, daily: true, start: b.start || '', doneCount: recs.length, end: '', first: b.start || '' };
    }

    function dailyOn(date) {
      const out = [];
      for (const b of dailyBooks) {
        const rec = dailyDone.get(b.id + '|' + date) || null;
        const active = statusOf(b) === '진행' && (!b.start || date >= b.start) && weekOf(b)[dow(date)] > 0 && !restOn(rest, kid, b.id, date);
        if (active || rec) out.push({ bookId: b.id, book: b, seq: '', text: b.daily || '', chapter: '', min: Number(b.min) || 0, date, done: !!rec, doneBy: rec ? rec.by || '' : '' });
      }
      return out;
    }

    // 그날 할 일 (교재 순서대로)
    function itemsOn(date) {
      return [...(prog[date] || []), ...dailyOn(date)].sort((a, b) => rank.get(a.bookId) - rank.get(b.bookId) || a.seq - b.seq);
    }
    // 그날 쉬는 이유 (모든 교재를 쉬는 날일 때만)
    function restName(date) {
      const r = restOn(rest, kid, '', date);
      return r && !r.bookId ? r.name || '쉬는 날' : '';
    }
    const lastDate = Object.values(info).reduce((m, x) => maxDate(m, x.end), '');
    const firstDate = Object.values(info).reduce((m, x) => (x.first && (!m || x.first < m) ? x.first : m), '');
    return { kid, today, info, itemsOn, restName, firstDate, lastDate };
  }

  /* ===== 하루 결과와 도장 =====
     진도형은 못 한 회차가 뒤로 밀리므로, 지난 날 칸에는 한 것만 남는다.
     그래서 "그날 아침 기준 계획"(그날 이전 완료 기록만으로 계산한 그날 할 일)과 실제 완료를 비교한다.
     - items: 그날 계획된 할 일(done 표시) + 계획에 없었지만 그날 한 것(extra)
     - stamp: 그날 계획된 할 일이 하나 이상 있고 모두 그날 했으면 true */
  function dayResult(data, kid, date) {
    const before = { ...data, done: (data.done || []).filter((d) => d.date < date) };
    const planned = buildPlan(before, kid, date).itemsOn(date);
    const doneToday = (data.done || []).filter((d) => d.kid === kid && d.date === date);
    const key = (bookId, seq) => bookId + '|' + (seq === '' || seq == null ? '' : Number(seq));
    const doneKeys = new Set(doneToday.map((d) => key(d.bookId, d.seq)));
    const items = planned.map((it) => ({ ...it, done: doneKeys.has(key(it.bookId, it.seq)), extra: false }));
    const plannedKeys = new Set(items.map((it) => key(it.bookId, it.seq)));
    const actual = buildPlan(data, kid, date).itemsOn(date);
    for (const it of actual) if (it.done && !plannedKeys.has(key(it.bookId, it.seq))) items.push({ ...it, extra: true });
    const plannedN = planned.length, doneN = items.filter((x) => !x.extra && x.done).length;
    return { items, planned: plannedN, done: doneN, stamp: plannedN > 0 && doneN === plannedN };
  }

  // 그 주(월~일) 도장 수
  function weekStamps(data, kid, anyDate, today) {
    const mon = mondayOf(anyDate);
    let n = 0;
    for (let i = 0; i < 7; i++) { const d = addDays(mon, i); if (d <= today && dayResult(data, kid, d).stamp) n++; }
    return n;
  }

  // 요일별 기본 시간표: 진행 중인 교재의 요일별 분 (주간 계획 × 회차당분)
  function weeklyMinutes(data, kid) {
    return (data.books || []).filter((b) => b.kid === kid && statusOf(b) === '진행').map((b) => ({ book: b, mins: weekOf(b).map((n) => n * (Number(b.min) || 0)) }));
  }

  /* ===== 시작 데이터 (인수인계 md·xlsx 기준) ===== */
  function makeSeed() {
    const W = (days) => Object.fromEntries(DAY_KEYS.map((k) => [k, days.includes(k) ? 1 : 0]));
    const MWF = ['mon', 'wed', 'fri'], TT = ['tue', 'thu'], WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri'];
    const START = '2026-12-07';
    const book = (id, subject, title, track, order, type, days, min, daily = '') =>
      ({ id, kid: '우빈', subject, title, track, order, type, ...W(days), min, daily, start: order === 1 ? START : '', status: '진행', memo: '' });
    const books = [
      book('b1', '영어', '영어 단어', '영어 단어', 1, '매일형', WEEKDAYS, 30, '약 25개'),
      book('b2', '영어', '영어 독해', '영어 독해', 1, '진도형', MWF, 15),
      book('b3', '수학', '5-1 수학', '수학 월수금', 1, '진도형', MWF, 60),
      book('b4', '수학', '4학년 수학', '수학 화목', 1, '진도형', TT, 60),
      book('b5', '수학', '전략 이룸 60제', '수학 화목', 2, '진도형', TT, 60),
      book('b6', '수학', '경시 대비 평가', '수학 화목', 3, '진도형', TT, 60),
      book('b7', '수학', '4-2 하기 쌘 연산', '쌘 연산', 1, '매일형', WEEKDAYS, 30, '1장'),
    ];
    const seqList = (n, fn) => Array.from({ length: n }, (_, i) => ({ seq: i + 1, min: '', ...fn(i + 1) }));
    const units = {
      b2: seqList(80, (n) => { const ch = Math.ceil(n / 4), k = ((n - 1) % 4) + 1; return { chapter: `${ch}단원`, text: `${ch}단원 ${k}/4` }; }),
      b3: seqList(16, (n) => ({ chapter: '', text: `남은 진도 ${n}/16` })),
      b4: seqList(8, (n) => ({ chapter: '', text: `섹션 ${n}` })),
      b5: seqList(2, (n) => ({ chapter: '', text: `${n}/2회` })),
      b6: seqList(1, () => ({ chapter: '', text: '평가 1회' })),
    };
    const rest = [
      ['2026-12-25', '성탄절'], ['2027-01-01', '신정'], ['2027-02-08', '설 연휴'], ['2027-02-09', '설 대체공휴일'],
      ['2027-03-01', '삼일절'], ['2027-05-03', '노동절 대체공휴일'], ['2027-05-05', '어린이날'], ['2027-05-13', '부처님오신날'],
    ].map(([date, name]) => ({ date, name, kid: '', bookId: '' }));
    const kids = [{ kid: '우빈', name: '이우빈', color: '#2f6fd6' }];
    return { kids, books, units, rest, done: [] };
  }

  const api = { pad, addDays, daysBetween, dow, mondayOf, maxDate, DAY_KEYS, DAY_NAMES, weekOf, isDaily, statusOf, restOn, buildPlan, dayResult, weekStamps, weeklyMinutes, makeSeed };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Plan = api;
})(this);
