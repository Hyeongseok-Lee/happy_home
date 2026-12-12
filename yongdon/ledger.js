/* 용돈기입장 계산 (화면 없음, Node 테스트 가능)
   기록 한 줄: { id, date: 'yyyy-MM-dd', kind: '시작'|'들어옴'|'나감', cat, item, amount, at }
   - '시작': 기입장을 시작한 날 가지고 있던 돈. 딱 하나만 있다.
   - '들어옴': 들어온 돈(+), '나감': 쓴 돈(−) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Ledger = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const CATS = {
    들어옴: ['용돈', '세뱃돈·명절', '선물·보너스', '환불', '기타'],
    나감: ['간식·음식', '장난감·수집품', '책·문구', '게임·앱', '기타'],
  };
  const KINDS = ['시작', '들어옴', '나감'];
  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s));
  const pad = (n) => String(n).padStart(2, '0');
  const nextYm = (ym) => { const [y, m] = ym.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`; };
  const prevYm = (ym) => { const [y, m] = ym.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`; };

  // 날짜 → 적은 순서로 정렬 (같은 날이면 먼저 적은 것이 먼저)
  const byTime = (a, b) => (a.date === b.date ? String(a.at).localeCompare(String(b.at)) : a.date.localeCompare(b.date));
  const startOf = (records) => records.find((r) => r.kind === '시작') || null;

  /* 달마다 들어온 돈·나간 돈·달 끝에 남은 돈, 나간 돈은 종류별로도.
     시작한 달부터 today가 있는 달까지 빠짐없이 만든다 (기록이 없는 달도). */
  function summarize(records, today) {
    const start = startOf(records);
    const res = { started: !!start, start, balance: 0, months: {}, order: [] };
    if (!start) return res;
    const rows = records.filter((r) => r.kind !== '시작' && r.date >= start.date && r.date <= today).sort(byTime);
    let bal = Number(start.amount) || 0, i = 0;
    const curYm = today.slice(0, 7);
    for (let ym = start.date.slice(0, 7); ym <= curYm; ym = nextYm(ym)) {
      const mo = { ym, begin: bal, in: 0, out: 0, end: 0, outByCat: {}, inByCat: {}, rows: [] };
      if (ym === start.date.slice(0, 7)) mo.startAmount = bal;
      while (i < rows.length && rows[i].date.slice(0, 7) === ym) {
        const r = rows[i++], amt = Number(r.amount) || 0;
        if (r.kind === '들어옴') { bal += amt; mo.in += amt; mo.inByCat[r.cat] = (mo.inByCat[r.cat] || 0) + amt; }
        else { bal -= amt; mo.out += amt; mo.outByCat[r.cat] = (mo.outByCat[r.cat] || 0) + amt; }
        mo.rows.push(r);
      }
      mo.end = bal;
      res.months[ym] = mo;
      res.order.push(ym);
    }
    res.balance = bal;
    return res;
  }

  /* 새 기록(또는 고친 기록)을 저장해도 되는지. 문제가 있으면 아이가 읽을 문장을, 없으면 null.
     editId: 고치는 중이면 그 기록 id (계산에서 원래 기록을 빼고 본다) */
  function check(records, row, today, editId) {
    const others = records.filter((r) => r.id !== editId);
    const start = startOf(others);
    if (KINDS.indexOf(row.kind) < 0) return '들어온 돈인지 쓴 돈인지 골라 줘.';
    if (!isDate(row.date)) return '날짜를 골라 줘.';
    if (row.date > today) return '오늘 이후 날짜는 적을 수 없어.';
    const amt = Number(row.amount);
    if (!Number.isInteger(amt) || amt < 0 || amt > 100000000) return '금액을 숫자로 적어 줘.';
    if (row.kind === '시작') {
      if (start) return '시작한 돈은 이미 적었어.';
      if (others.some((r) => r.date < row.date)) return '이미 적은 기록보다 늦은 날짜로는 시작할 수 없어.';
      return goesNegative(others.concat([{ ...row, amount: amt }]))
        ? '이 금액으로 바꾸면 가진 돈이 0원보다 적어지는 날이 생겨. 금액을 확인해 줘.' : null;
    }
    if (!start) return '먼저 지금 가진 돈을 적고 시작해 줘.';
    if (amt === 0) return '금액을 적어 줘.';
    if (CATS[row.kind].indexOf(row.cat) < 0) return '종류를 골라 줘.';
    if (!String(row.item || '').trim()) return row.kind === '나감' ? '무엇을 샀는지 적어 줘.' : '어디서 받은 돈인지 적어 줘.';
    if (row.date < start.date) return `기입장을 시작한 날(${showDate(start.date)})보다 앞선 날짜는 적을 수 없어.`;
    if (goesNegative(others.concat([{ ...row, amount: amt, at: row.at || '￿' }]))) {
      return row.kind === '나감'
        ? '가진 돈보다 많이 쓸 수 없어. 들어온 돈을 빠뜨리지 않았는지 확인해 줘.'
        : '이렇게 바꾸면 가진 돈이 0원보다 적어지는 날이 생겨. 다른 기록을 먼저 확인해 줘.';
    }
    return null;
  }

  // 기록을 날짜순으로 따라가면서 가진 돈이 한 번이라도 0원 밑으로 내려가는지
  function goesNegative(records) {
    const start = startOf(records);
    if (!start) return false;
    let bal = Number(start.amount) || 0;
    for (const r of records.filter((x) => x.kind !== '시작').sort(byTime)) {
      bal += r.kind === '들어옴' ? Number(r.amount) : -Number(r.amount);
      if (bal < 0) return true;
    }
    return false;
  }

  // 기록을 지워도 되는지. 시작 기록은 다른 기록이 있으면 못 지운다
  function checkRemove(records, id) {
    const r = records.find((x) => x.id === id);
    if (!r) return '이미 지워진 기록이야.';
    const rest = records.filter((x) => x.id !== id);
    if (r.kind === '시작') return rest.length ? '다른 기록이 있으면 시작한 돈은 지울 수 없어. 금액이 틀렸으면 고치기를 눌러 줘.' : null;
    return goesNegative(rest) ? '이 기록을 지우면 가진 돈이 0원보다 적어지는 날이 생겨. 쓴 돈 기록을 먼저 확인해 줘.' : null;
  }

  const showDate = (s) => { const [y, m, d] = s.split('-').map(Number); return `${y}년 ${m}월 ${d}일`; };

  return { CATS, KINDS, summarize, check, checkRemove, goesNegative, nextYm, prevYm, isDate };
});
