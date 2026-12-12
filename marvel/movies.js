/* 우빈이의 마블 노트 — 영화 목록 (DOM 없음, Node에서도 읽을 수 있음)
 *
 * 영화 한 줄: [id, 제목, 나온 달(yyyy-MM, 미국 개봉 기준), 묶음, 작은 묶음, 주인공, 악당, 표시]
 *   id     : 시트에 저장되는 번호. 한 번 정하면 바꾸지 않는다.
 *   주인공 : 퀴즈 "주인공 맞히기"에 쓴다. 팀 영화는 빈칸.
 *   악당   : 퀴즈 "악당 맞히기"에 쓴다. 모르면 빈칸.
 *   표시   : 빈칸으로 여러 개. 'drama' = 드라마, 'anim' = 애니메이션 시리즈, 'adult' = 청소년 관람불가,
 *            'yyyy-MM-dd' = 아직 개봉 전(한국에서 그 날 개봉 예정), 'yyyy' = 그 해 개봉 예정, 날짜 모름
 *            (날짜 모르는 영화는 나온 달을 그 해 12월로 적어 두고, 날짜가 나오면 고친다)
 * 같은 묶음 안에서는 나온 순서대로 적는다(= 보는 순서).
 */
(function (root) {
  const GROUPS = [
    { key: 'mcu', name: '어벤져스 세계', emoji: '🛡️', note: '아이언맨부터 이어지는 이야기예요. 드라마와 애니메이션도 있어요. 위에서부터 차례로 보면 돼요.' },
    { key: 'xmen', name: '엑스맨', emoji: '🧬', note: '돌연변이 히어로들 이야기예요. 울버린도 여기 있어요.' },
    { key: 'deadpool', name: '데드풀', emoji: '⚔️', note: '데드풀 영화를 모았어요. 세 편 모두 청소년 관람불가예요.' },
    { key: 'spider', name: '스파이더맨', emoji: '🕷️', note: '톰 홀랜드 스파이더맨은 "어벤져스 세계"에도 똑같이 있어요. 한 곳에서 체크하면 두 곳 다 체크돼요.',
      // 다른 묶음의 영화를 여기에도 보여 준다 (같은 영화라 기록도 하나)
      extra: { after: 'amazing-spider-man-2', sub: '톰 홀랜드 스파이더맨', ids: ['homecoming', 'far-from-home', 'no-way-home', 'brand-new-day'] } },
    { key: 'venom', name: '베놈과 친구들', emoji: '🖤', note: '스파이더맨 주변 인물들이 주인공인 영화예요.' },
    { key: 'ff', name: '판타스틱 4', emoji: '4️⃣', note: '2025년 새 판타스틱 4는 어벤져스 세계와도 이어지는 이야기예요.' },
    { key: 'etc', name: '그 밖의 옛날 마블 영화', emoji: '📼', note: '어벤져스 세계보다 먼저 나온 영화가 많아요.' },
  ];

  const M = [
    // 어벤져스 세계
    ['iron-man', '아이언맨', '2008-05', 'mcu', '페이즈 1', '아이언맨', '아이언 몽거'],
    ['incredible-hulk', '인크레더블 헐크', '2008-06', 'mcu', '페이즈 1', '헐크', '어보미네이션'],
    ['iron-man-2', '아이언맨 2', '2010-05', 'mcu', '페이즈 1', '아이언맨', '위플래시'],
    ['thor', '토르: 천둥의 신', '2011-05', 'mcu', '페이즈 1', '토르', '로키'],
    ['first-avenger', '퍼스트 어벤져', '2011-07', 'mcu', '페이즈 1', '캡틴 아메리카', '레드 스컬'],
    ['avengers', '어벤져스', '2012-05', 'mcu', '페이즈 1', '', '로키'],
    ['iron-man-3', '아이언맨 3', '2013-05', 'mcu', '페이즈 2', '아이언맨', '알드리치 킬리언'],
    ['thor-dark-world', '토르: 다크 월드', '2013-11', 'mcu', '페이즈 2', '토르', '말레키스'],
    ['winter-soldier', '캡틴 아메리카: 윈터 솔져', '2014-04', 'mcu', '페이즈 2', '캡틴 아메리카', ''],
    ['guardians', '가디언즈 오브 갤럭시', '2014-08', 'mcu', '페이즈 2', '스타로드', '로난'],
    ['agent-carter', '에이전트 카터', '2015-01', 'mcu', '페이즈 2', '페기 카터', '', 'drama'],
    ['age-of-ultron', '어벤져스: 에이지 오브 울트론', '2015-05', 'mcu', '페이즈 2', '', '울트론'],
    ['ant-man', '앤트맨', '2015-07', 'mcu', '페이즈 2', '앤트맨', '옐로우재킷'],
    ['civil-war', '캡틴 아메리카: 시빌 워', '2016-05', 'mcu', '페이즈 3', '캡틴 아메리카', '제모'],
    ['doctor-strange', '닥터 스트레인지', '2016-11', 'mcu', '페이즈 3', '닥터 스트레인지', '케실리우스'],
    ['guardians-2', '가디언즈 오브 갤럭시 Vol. 2', '2017-05', 'mcu', '페이즈 3', '스타로드', '에고'],
    ['homecoming', '스파이더맨: 홈커밍', '2017-07', 'mcu', '페이즈 3', '스파이더맨', '벌처'],
    ['ragnarok', '토르: 라그나로크', '2017-11', 'mcu', '페이즈 3', '토르', '헬라'],
    ['black-panther', '블랙 팬서', '2018-02', 'mcu', '페이즈 3', '블랙 팬서', '킬몽거'],
    ['infinity-war', '어벤져스: 인피니티 워', '2018-04', 'mcu', '페이즈 3', '', '타노스'],
    ['ant-man-wasp', '앤트맨과 와스프', '2018-07', 'mcu', '페이즈 3', '앤트맨', '고스트'],
    ['captain-marvel', '캡틴 마블', '2019-03', 'mcu', '페이즈 3', '캡틴 마블', ''],
    ['endgame', '어벤져스: 엔드게임', '2019-04', 'mcu', '페이즈 3', '', '타노스'],
    ['far-from-home', '스파이더맨: 파 프롬 홈', '2019-07', 'mcu', '페이즈 3', '스파이더맨', '미스테리오'],
    ['falcon-winter-soldier', '팔콘과 윈터 솔져', '2021-03', 'mcu', '페이즈 4', '팔콘', '', 'drama'],
    ['loki-1', '로키 시즌 1', '2021-06', 'mcu', '페이즈 4', '로키', '', 'drama'],
    ['black-widow', '블랙 위도우', '2021-07', 'mcu', '페이즈 4', '블랙 위도우', '태스크마스터'],
    ['shang-chi', '샹치와 텐 링즈의 전설', '2021-09', 'mcu', '페이즈 4', '샹치', ''],
    ['eternals', '이터널스', '2021-11', 'mcu', '페이즈 4', '', ''],
    ['no-way-home', '스파이더맨: 노 웨이 홈', '2021-12', 'mcu', '페이즈 4', '스파이더맨', ''],
    ['moon-knight', '문나이트', '2022-03', 'mcu', '페이즈 4', '문나이트', '', 'drama'],
    ['multiverse-of-madness', '닥터 스트레인지: 대혼돈의 멀티버스', '2022-05', 'mcu', '페이즈 4', '닥터 스트레인지', '스칼렛 위치'],
    ['ms-marvel', '미즈 마블', '2022-06', 'mcu', '페이즈 4', '미즈 마블', '', 'drama'],
    ['love-and-thunder', '토르: 러브 앤 썬더', '2022-07', 'mcu', '페이즈 4', '토르', '고르'],
    ['i-am-groot-1', '나는 그루트다 시즌 1', '2022-08', 'mcu', '페이즈 4', '그루트', '', 'anim'],
    ['she-hulk', '변호사 쉬헐크', '2022-08', 'mcu', '페이즈 4', '쉬헐크', '', 'drama'],
    ['wakanda-forever', '블랙 팬서: 와칸다 포에버', '2022-11', 'mcu', '페이즈 4', '', '네이머'],
    ['guardians-holiday', '가디언즈 오브 갤럭시 홀리데이 스페셜', '2022-11', 'mcu', '페이즈 4', '', '', 'drama'],
    ['quantumania', '앤트맨과 와스프: 퀀텀매니아', '2023-02', 'mcu', '페이즈 5', '앤트맨', '정복자 캉'],
    ['guardians-3', '가디언즈 오브 갤럭시: Volume 3', '2023-05', 'mcu', '페이즈 5', '스타로드', '하이 에볼루셔너리'],
    ['i-am-groot-2', '나는 그루트다 시즌 2', '2023-09', 'mcu', '페이즈 5', '그루트', '', 'anim'],
    ['loki-2', '로키 시즌 2', '2023-10', 'mcu', '페이즈 5', '로키', '', 'drama'],
    ['the-marvels', '더 마블스', '2023-11', 'mcu', '페이즈 5', '캡틴 마블', ''],
    ['brave-new-world', '캡틴 아메리카: 브레이브 뉴 월드', '2025-02', 'mcu', '페이즈 5', '캡틴 아메리카', '레드 헐크'],
    ['thunderbolts', '썬더볼츠*', '2025-05', 'mcu', '페이즈 5', '', ''],
    ['eyes-of-wakanda', '아이즈 오브 와칸다', '2025-08', 'mcu', '페이즈 5', '', '', 'anim'],
    ['brand-new-day', '스파이더맨: 브랜드 뉴 데이', '2026-07', 'mcu', '페이즈 6', '스파이더맨', ''],
    ['doomsday', '어벤져스: 둠스데이', '2026-12', 'mcu', '페이즈 6', '', '닥터 둠', '2026-12-16'],
    ['secret-wars', '어벤져스: 시크릿 워즈', '2027-12', 'mcu', '페이즈 6', '', '', '2027-12-17'],
    ['black-panther-3', '블랙 팬서 3', '2028-12', 'mcu', '앞으로 나올 영화', '블랙 팬서', '', '2028'],

    // 엑스맨
    ['x-men', '엑스맨', '2000-07', 'xmen', '', '', '매그니토'],
    ['x2', '엑스맨 2', '2003-05', 'xmen', '', '', ''],
    ['last-stand', '엑스맨: 최후의 전쟁', '2006-05', 'xmen', '', '', ''],
    ['origins-wolverine', '엑스맨 탄생: 울버린', '2009-05', 'xmen', '', '울버린', ''],
    ['first-class', '엑스맨: 퍼스트 클래스', '2011-06', 'xmen', '', '', '세바스찬 쇼'],
    ['the-wolverine', '더 울버린', '2013-07', 'xmen', '', '울버린', ''],
    ['days-of-future-past', '엑스맨: 데이즈 오브 퓨처 패스트', '2014-05', 'xmen', '', '', ''],
    ['apocalypse', '엑스맨: 아포칼립스', '2016-05', 'xmen', '', '', '아포칼립스'],
    ['logan', '로건', '2017-03', 'xmen', '', '울버린', '', 'adult'],
    ['dark-phoenix', '엑스맨: 다크 피닉스', '2019-06', 'xmen', '', '', ''],
    ['new-mutants', '뉴 뮤턴트', '2020-08', 'xmen', '', '', ''],

    // 데드풀
    ['deadpool', '데드풀', '2016-02', 'deadpool', '', '데드풀', '', 'adult'],
    ['deadpool-2', '데드풀 2', '2018-05', 'deadpool', '', '데드풀', '', 'adult'],
    ['deadpool-wolverine', '데드풀과 울버린', '2024-07', 'deadpool', '', '', '카산드라 노바', 'adult'],

    // 스파이더맨
    ['spider-man', '스파이더맨', '2002-05', 'spider', '토비 맥과이어 스파이더맨', '스파이더맨', '그린 고블린'],
    ['spider-man-2', '스파이더맨 2', '2004-06', 'spider', '토비 맥과이어 스파이더맨', '스파이더맨', '닥터 옥토퍼스'],
    ['spider-man-3', '스파이더맨 3', '2007-05', 'spider', '토비 맥과이어 스파이더맨', '스파이더맨', ''],
    ['amazing-spider-man', '어메이징 스파이더맨', '2012-07', 'spider', '앤드류 가필드 스파이더맨', '스파이더맨', '리저드'],
    ['amazing-spider-man-2', '어메이징 스파이더맨 2', '2014-05', 'spider', '앤드류 가필드 스파이더맨', '스파이더맨', '일렉트로'],
    ['into-the-spider-verse', '스파이더맨: 뉴 유니버스', '2018-12', 'spider', '애니메이션', '스파이더맨', ''],
    ['across-the-spider-verse', '스파이더맨: 어크로스 더 유니버스', '2023-06', 'spider', '애니메이션', '스파이더맨', ''],
    ['beyond-the-spider-verse', '스파이더맨: 비욘드 더 유니버스', '2027-06', 'spider', '애니메이션', '스파이더맨', '', '2027'],

    // 베놈과 친구들
    ['venom', '베놈', '2018-10', 'venom', '', '베놈', '라이엇'],
    ['venom-2', '베놈 2: 렛 데어 비 카니지', '2021-10', 'venom', '', '베놈', '카니지'],
    ['morbius', '모비우스', '2022-04', 'venom', '', '모비우스', ''],
    ['madame-web', '마담 웹', '2024-02', 'venom', '', '마담 웹', ''],
    ['venom-last-dance', '베놈: 라스트 댄스', '2024-10', 'venom', '', '베놈', ''],
    ['kraven', '크레이븐 더 헌터', '2024-12', 'venom', '', '크레이븐', ''],

    // 판타스틱 4
    ['fantastic-four-2005', '판타스틱 4', '2005-07', 'ff', '옛날 판타스틱 4', '', '닥터 둠'],
    ['rise-of-silver-surfer', '판타스틱 4: 실버 서퍼의 위협', '2007-06', 'ff', '옛날 판타스틱 4', '', ''],
    ['fantastic-four-2015', '판타스틱 포', '2015-08', 'ff', '옛날 판타스틱 4', '', '닥터 둠'],
    ['fantastic-four-first-steps', '판타스틱 4: 새로운 출발', '2025-07', 'ff', '새 판타스틱 4', '', '갤럭투스'],

    // 그 밖의 옛날 마블 영화
    ['blade', '블레이드', '1998-08', 'etc', '', '블레이드', '', 'adult'],
    ['blade-2', '블레이드 2', '2002-03', 'etc', '', '블레이드', '', 'adult'],
    ['daredevil', '데어데블', '2003-02', 'etc', '', '데어데블', ''],
    ['hulk-2003', '헐크', '2003-06', 'etc', '', '헐크', ''],
    ['punisher', '퍼니셔', '2004-04', 'etc', '', '퍼니셔', '', 'adult'],
    ['blade-trinity', '블레이드 3', '2004-12', 'etc', '', '블레이드', '', 'adult'],
    ['elektra', '엘렉트라', '2005-01', 'etc', '', '엘렉트라', ''],
    ['ghost-rider', '고스트 라이더', '2007-02', 'etc', '', '고스트 라이더', ''],
    ['punisher-war-zone', '퍼니셔 2: 워 존', '2008-12', 'etc', '', '퍼니셔', '', 'adult'],
    ['ghost-rider-2', '고스트 라이더 2: 복수의 화신', '2012-02', 'etc', '', '고스트 라이더', ''],
  ];

  // 어벤져스 세계를 히어로별로 볼 때의 칸 (처음 나온 순서). 모든 어벤져스 세계 영화가 꼭 한 칸에 들어가야 한다
  const MCU_HEROES = [
    ['아이언맨', ['iron-man', 'iron-man-2', 'iron-man-3']],
    ['헐크', ['incredible-hulk', 'she-hulk']],
    ['토르', ['thor', 'thor-dark-world', 'ragnarok', 'love-and-thunder']],
    ['캡틴 아메리카', ['first-avenger', 'winter-soldier', 'agent-carter', 'civil-war', 'falcon-winter-soldier', 'brave-new-world']],
    ['어벤져스 팀', ['avengers', 'age-of-ultron', 'infinity-war', 'endgame', 'doomsday', 'secret-wars']],
    ['가디언즈 오브 갤럭시', ['guardians', 'guardians-2', 'i-am-groot-1', 'guardians-holiday', 'guardians-3', 'i-am-groot-2']],
    ['앤트맨', ['ant-man', 'ant-man-wasp', 'quantumania']],
    ['닥터 스트레인지', ['doctor-strange', 'multiverse-of-madness']],
    ['스파이더맨', ['homecoming', 'far-from-home', 'no-way-home', 'brand-new-day']],
    ['블랙 팬서', ['black-panther', 'wakanda-forever', 'eyes-of-wakanda', 'black-panther-3']],
    ['캡틴 마블', ['captain-marvel', 'ms-marvel', 'the-marvels']],
    ['로키', ['loki-1', 'loki-2']],
    ['블랙 위도우', ['black-widow']],
    ['샹치', ['shang-chi']],
    ['이터널스', ['eternals']],
    ['문나이트', ['moon-knight']],
    ['썬더볼츠*', ['thunderbolts']],
  ];

  const MOVIES = M.map(function (r, i) {
    const flags = String(r[7] || '').split(' ');
    const opens = flags.filter(function (f) { return /^\d{4}(-\d{2}-\d{2})?$/.test(f); })[0] || '';
    return {
      id: r[0], title: r[1], ym: r[2], year: Number(r[2].slice(0, 4)),
      group: r[3], sub: r[4], hero: r[5], villain: r[6],
      adult: flags.indexOf('adult') >= 0, opens: opens,
      kind: flags.indexOf('drama') >= 0 ? '드라마' : flags.indexOf('anim') >= 0 ? '애니메이션' : '영화',
      no: i,
    };
  });

  // 두 묶음에 보이는 영화 표시
  GROUPS.forEach(function (g) {
    if (g.extra) g.extra.ids.forEach(function (id) { MOVIES.filter(function (m) { return m.id === id; })[0].also = g.key; });
  });

  // 묶음에 보여 줄 영화들(보는 순서대로): [{ m, sub }]
  // byHero가 참이면 어벤져스 세계를 히어로별 칸으로 (칸 안에서는 나온 순서)
  function groupMovies(key, byHero) {
    if (key === 'mcu' && byHero) {
      const list = [];
      MCU_HEROES.forEach(function (h) {
        h[1].forEach(function (id) { list.push({ m: MOVIES.filter(function (x) { return x.id === id; })[0], sub: h[0] }); });
      });
      return list;
    }
    const g = GROUPS.filter(function (x) { return x.key === key; })[0];
    const out = [];
    MOVIES.forEach(function (m) {
      if (m.group !== key) return;
      out.push({ m: m, sub: m.sub });
      if (g.extra && m.id === g.extra.after) {
        g.extra.ids.forEach(function (id) { out.push({ m: MOVIES.filter(function (x) { return x.id === id; })[0], sub: g.extra.sub }); });
      }
    });
    return out;
  }

  // 오늘(yyyy-MM-dd) 기준으로 이미 나온 영화인지
  // 개봉 날짜를 모르는 영화(opens가 연도만)는 날짜를 적어 줄 때까지 '아직 안 나옴'
  function released(m, today) {
    if (/^\d{4}$/.test(m.opens)) return false;
    return m.opens ? today >= m.opens : m.ym <= today.slice(0, 7);
  }
  // 개봉 예정 글자: '2026년 12월 16일' 또는 '2028년'
  function opensText(m) {
    if (/^\d{4}$/.test(m.opens)) return m.opens + '년';
    const p = m.opens.split('-').map(Number);
    return p[0] + '년 ' + p[1] + '월 ' + p[2] + '일';
  }

  const api = { GROUPS: GROUPS, MOVIES: MOVIES, MCU_HEROES: MCU_HEROES, groupMovies: groupMovies, released: released, opensText: opensText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Movies = api;
})(this);
