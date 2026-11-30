/* =========================================================
   daredemo.js  だれでも回れる特別区域

   ・区域係が特別区域を作るときに「だれでも回れる」をえらぶ（tokubetsu.js）。受け取る・返すはない。カードに分けない
       special.open … だれでも回れる区域の印（true）
       special.ids  … 入れる建物（区域係が地図で入れる・外す）
       special.cuts … 色の区切りの日数（小さい順に1〜4つ。段の数は cuts の数＋1。はじめは 60・120・180）
   ・だれでも地図で押せて、記録できる（「あなたの区域カードではありません」の確認を出さない）
   ・止めること（寝かせる日数の決まり）はしない。前回からの日数・会えた／留守・時間帯を色と字で見せ、回る人が判断する
       色は前回からの日数だけを表す。久しぶりほど濃く、最近ほど灰色。今日訪ねた部屋は灰色＋✓
       「久しぶり」＝いちばん濃い段（いちばん長い区切りより後と、記録なし）。地図の数字はその部屋の数
   ・時間帯は 平日・土曜・日曜（祝日は日曜）× 朝・昼・午後・夕方・夜 の15通り。取り込んだ記録は時刻がないので時間帯に数えない
   ・押さえ（今行く・予定に入れる）は使わない。おすすめの部屋は、えらんで見せるだけ（数は回る人が変えられる。このスマホだけ）
   ・S-13 の表には出さない（app.js の s13Rows）。区域係の画面で、建物ごとの様子を見る
   ・見せるのは日付・会えた／留守・時間帯だけ。だれが訪ねたか・メモは出さない

   index.html：tokubetsu.js のあとに <script src="daredemo.js"></script>
   ========================================================= */
(function () {
  'use strict';
  if (typeof Store === 'undefined' || typeof D !== 'function' || typeof setSheet !== 'function') return;

  const CUT0 = [60, 120, 180], MIN_STEPS = 2, MAX_STEPS = 5, MAX_DAYS = 3650;
  const N_KEY = 'kuiki_ds_n', ORG_KEY = 'kuiki_ds_org', TAB_KEY = 'kuiki_ds_tab', SORT_KEY = 'kuiki_ds_sort';
  /* 段の色（灰色 → いちばん濃い）。段の数ごとに決めておく。文字は背景に合わせる */
  const PAL = {
    2: ['#E4E7EB', '#0F6E56'],
    3: ['#E4E7EB', '#7FD1B5', '#0F6E56'],
    4: ['#E4E7EB', '#BDEBDA', '#5DC4A0', '#0F6E56'],
    5: ['#E4E7EB', '#D2F2E6', '#99DEC6', '#45B992', '#0F6E56']
  };
  const TODAY_BG = '#F3F4F6';
  const fgOf = (bg, top) => (top ? '#FFFFFF' : bg === PAL[2][0] ? '#374151' : '#04342C');
  const bdOf = (bg, top) => (top ? '#0B5544' : bg === PAL[2][0] ? '#9CA3AF' : '#2E9E7E');

  /* ---------- 区域 ---------- */
  const isOpen = t => !!t && isSpecial(t) && spOf(t).open === true;
  const isLive = t => isOpen(t) && lendMode(t) !== 'stop';
  const areas = () => D().territories.filter(isLive);
  function cutsOf(t) {
    const a = Array.isArray(spOf(t).cuts) ? spOf(t).cuts.map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= MAX_DAYS) : [];
    const u = Array.from(new Set(a)).sort((x, y) => x - y).slice(0, MAX_STEPS - 1);
    return u.length ? u : CUT0.slice();
  }
  /* その部屋を回る、だれでも回れる区域（ふつうの区域カードから外した特別区域の索引 spCoverIndex を使う） */
  function areaOf(h, u) {
    if (!h) return null;
    const a = spCoverIndex().get(h.id);
    return a ? a.find(t => isLive(t) && spMatch(h, u || '', t)) || null : null;
  }
  const areaOfHouse = h => (h ? targets(h).map(u => areaOf(h, u)).find(Boolean) || null : null);
  const unitsOf = (h, t) => specialTargets(h, t);
  /* 何かの部屋が、だれでも回れる区域に入っているか（記録の確認を出さないかどうか） */
  function keysOpen(keys) {
    return (keys || []).some(k => {
      const i = String(k).indexOf('|'), h = houseById(String(k).slice(0, i));
      return !!areaOf(h, String(k).slice(i + 1));
    });
  }
  /* だれでも回れる区域の建物（重なりなし） */
  function allHouses() {
    const seen = new Set(), out = [];
    areas().forEach(t => housesOf(t.id).forEach(h => { if (!seen.has(h.id) && !banNo(h)) { seen.add(h.id); out.push({ h, t }); } }));
    return out;
  }

  /* ---------- 日数・段 ---------- */
  const day0 = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };
  const daysAgo = iso => Math.max(0, Math.round((day0(Date.now()) - day0(Date.parse(iso))) / DAY));
  const stepsOf = t => cutsOf(t).length + 1;
  /* 段：0（いちばん最近）〜 top（久しぶり）。今日は -1 */
  function tierOf(t, days) {
    const c = cutsOf(t);
    if (days == null) return c.length;
    if (days <= 0) return -1;
    return c.filter(x => days > x).length;
  }
  const colorOf = (t, tier) => {
    if (tier < 0) return { bg: TODAY_BG, fg: '#6B7280', bd: '#D1D5DB' };
    const n = stepsOf(t), p = PAL[n] || PAL[4], bg = p[Math.min(tier, n - 1)], top = tier >= n - 1;
    return { bg, fg: fgOf(bg, top), bd: bdOf(bg, top) };
  };
  const styleOf = c => `background:${c.bg};color:${c.fg};border-color:${c.bd}`;
  /* 段の名前（凡例）：例「記録なし・181日以上」「121〜180日」「1〜60日」 */
  function tierLabels(t) {
    const c = cutsOf(t), a = [];
    for (let i = 0; i <= c.length; i++) {
      const lo = i ? c[i - 1] + 1 : 1, hi = c[i];
      a.push(i === c.length ? `記録なし・${lo}日以上` : `${lo}〜${hi}日`);
    }
    return a;
  }
  function legendHtml(t) {
    const L = tierLabels(t);
    const sw = (c, label) => `<span class="dslg"><i style="${styleOf(c)}"></i>${esc(label)}</span>`;
    return `<div class="dslegend" aria-label="色の見本">${L.map((l, i) => i).reverse().map(i => sw(colorOf(t, i), L[i])).join('')}${sw(colorOf(t, -1), '今日 ✓')}</div>`;
  }

  /* ---------- 時間帯（15通り） ---------- */
  const SLC = ['平日', '土曜', '日曜'];
  function slot15(d) {
    const w = d.getDay(), col = w === 0 || (typeof holidayOf === 'function' && holidayOf(ymd(d))) ? 2 : w === 6 ? 1 : 0;
    return col * 5 + Math.max(0, BANDS.indexOf(bandOf(d)));
  }
  const slotName = i => SLC[Math.floor(i / 5)] + BANDS[i % 5];
  let slotSel = -1; // -1：今。えらんだ時間帯は、画面を開いているあいだだけ
  const curSlot = () => (slotSel >= 0 ? slotSel : slot15(new Date()));
  function triedMask(k) {
    let m = 0;
    for (const v of visitsOf(k)) if (!noSlotVisit(v)) m |= 1 << slot15(new Date(v.at));
    return m;
  }
  const bitN = m => { let n = 0; while (m) { n += m & 1; m >>>= 1; } return n; };

  /* ---------- 部屋・建物の様子 ---------- */
  function roomInfo(h, u, t) {
    const k = K(h.id, u);
    if (dncAt(k)) return { k, u, off: skipAt(k) ? 'skip' : 'dnc' };
    const last = visitsOf(k)[0] || null; // 新しい順
    const days = last ? daysAgo(last.at) : null;
    const tier = tierOf(t, days), mask = triedMask(k);
    return { k, u, last, days, tier, top: tier === cutsOf(t).length, today: tier < 0, mask, untried: !(mask & (1 << curSlot())) };
  }
  function bldInfo(h, t) {
    t = t || areaOfHouse(h);
    if (!t) return null;
    const rooms = unitsOf(h, t).map(u => roomInfo(h, u, t)), live = rooms.filter(r => !r.off);
    let maxTier = null, lastAt = '', top = 0, today = false, untried = 0, mask = 0;
    rooms.forEach(r => { if (r.last && r.last.at > lastAt) lastAt = r.last.at; });
    live.forEach(r => {
      if (maxTier === null || r.tier > maxTier) maxTier = r.tier;
      if (r.top) top++;
      if (r.today) today = true;
      else if (r.untried) untried++;
      mask |= r.mask;
    });
    return { t, h, rooms, live, n: live.length, top, maxTier: maxTier === null ? -1 : maxTier, lastAt, today, untried, mask };
  }
  /* おすすめの部屋の順：久しぶりの段が上 → 今の時間帯にまだ試していない → 前回から長い → 部屋の順 */
  function rankRooms(b) {
    const order = new Map(b.h.units ? b.h.units.map((u, i) => [u, i]) : []);
    return b.live.filter(r => !r.today).sort((x, y) => (y.tier - x.tier) || ((y.untried ? 1 : 0) - (x.untried ? 1 : 0))
      || ((y.days == null ? 1e9 : y.days) - (x.days == null ? 1e9 : x.days)) || ((order.get(x.u) || 0) - (order.get(y.u) || 0)));
  }
  const sugN = () => { const v = Number(lsGet(N_KEY)); return v >= 1 && v <= 30 ? v : 4; };
  const sugSet = b => new Set(rankRooms(b).slice(0, sugN()).map(r => r.u));
  const agoTxt = d => (d == null ? '記録なし' : d <= 0 ? '今日' : `${d}日前`);

  /* ---------- 地図の印（app.js の houseIcon・dotStyle から） ---------- */
  function pinOf(h) {
    const b = bldInfo(h);
    if (!b || !b.n) return null;
    const c = colorOf(b.t, b.maxTier);
    const allToday = b.live.every(r => r.today);
    return {
      bg: c.bg, style: styleOf(c), allToday,
      badge: b.top && !allToday ? `<i class="dsn">${b.top}</i>` : '',
      tag: `<span class="dsd">${esc(b.lastAt ? agoTxt(daysAgo(b.lastAt)) : "記録なし")}</span>`,
      ok: b.today ? '<b class="dsok" title="今日だれかが訪ねました">✓</b>' : '',
      glyph: h.type === 'apt' ? '集' : (b.live[0] && b.live[0].last ? (UST_GLYPH[b.live[0].last.result] || '') : '')
    };
  }

  /* ---------- 広い範囲を見ているとき ----------
     ・ふつうの家の印が消える広さでも、だれでも回れる建物は色の点で出す（app.js の renderHouses から）。
       少し拡大すると（FAR_NUM_Z 以上）、久しぶりの部屋の数も出す。押すと、その建物の近くまで拡大する
     ・区域番号の札に、その区域にある「だれでも回れる建物」の色と、久しぶりの部屋の合計を付ける（schedule.js の paintDueMap から） */
  const FAR_NUM_Z = 14;
  let AGG = null;
  /* 区域ごとのまとめ（区域番号の札に使う）。地図を動かすたびに作り直さないよう、記録・区域が変わったときだけ作る */
  function terrAgg() {
    const sig = [D().visits.length, D().territories.length, D().houses.length, new Date().toDateString(), areas().map(t => t.id + ':' + cutsOf(t).join(',') + ':' + (spOf(t).ids || []).length).join('|')].join('#');
    if (AGG && AGG.sig === sig) return AGG.map;
    const map = new Map();
    allHouses().forEach(({ h, t }) => {
      const b = bldInfo(h, t);
      if (!b || !b.n || !h.terrId) return;
      const rel = b.maxTier < 0 ? -1 : b.maxTier / Math.max(1, stepsOf(t) - 1); // 区域ごとに段の数がちがっても比べられるように
      let a = map.get(h.terrId);
      if (!a) map.set(h.terrId, a = { top: 0, rel: -2, c: null, n: 0 });
      a.top += b.top; a.n++;
      if (rel > a.rel) { a.rel = rel; a.c = colorOf(t, b.maxTier); }
    });
    AGG = { sig, map };
    return map;
  }
  function terrBadge(t) {
    const a = t ? terrAgg().get(t.id) : null;
    if (!a || !a.c) return null;
    return { html: `<i class="dsb" style="${styleOf(a.c)}" title="だれでも回れる建物（久しぶりの部屋 ${a.top}）">${a.top || ''}</i>`, w: a.top ? 14 + 8 * String(a.top).length : 16 };
  }
  function renderFar(layer, bounds, vis, sel) {
    if (!areas().length) return;
    const z = map.getZoom(), num = z >= FAR_NUM_Z;
    allHouses().forEach(({ h, t }) => {
      if (!bounds.contains([h.lat, h.lng]) || (vis && !vis(h.lat, h.lng))) return;
      if (sel && !houseInTerr(h, sel)) return;
      const b = bldInfo(h, t);
      if (!b || !b.n) return;
      const c = colorOf(t, b.maxTier);
      const go = () => { if (typeof onHouseTap === 'function') onHouseTap(h.id); };
      if (num && b.top) {
        L.marker([h.lat, h.lng], { icon: L.divIcon({ className: '', html: `<div class="ds-far" style="${styleOf(c)}">${b.top}</div>`, iconSize: [26, 26], iconAnchor: [13, 13] }), keyboard: false, title: h.label || '', zIndexOffset: 500 })
          .on('click', go).addTo(layer);
      } else {
        L.circleMarker([h.lat, h.lng], { renderer: typeof dotRenderer !== 'undefined' ? dotRenderer : undefined, radius: 7, fillColor: c.bg, fillOpacity: 1, color: c.bd, weight: 2, bubblingMouseEvents: false })
          .on('click', go).addTo(layer);
      }
    });
  }

  /* ---------- 続けて入力（app.js の openAptSeq から） ---------- */
  let inSeq = false;
  function seqCtx(h) {
    const t = areaOfHouse(h);
    if (!t) return null;
    const b = bldInfo(h, t), sug = sugSet(b), info = new Map(b.rooms.map(r => [r.u, r]));
    const rank = rankRooms(b).map(r => r.u);
    return {
      t, b,
      head: `久しぶりの部屋 ${b.top} / ${b.n}`,
      chip(u, i, cur, doneToday, baseHtml) {
        const r = info.get(u);
        if (!r || r.off) return baseHtml; // 区域に入っていない部屋・拒否・訪問しない部屋は、今の印のまま
        const c = colorOf(t, r.tier), st = r.today ? '' : r.untried ? '<span class="dsst" aria-hidden="true">☆</span>' : '';
        const res = r.last && (r.last.result === 'met' || r.last.result === 'away') ? `<span class="dsr ${r.last.result}" aria-hidden="true">${UST_GLYPH[r.last.result]}</span>` : '';
        const label = `${unitTitle(h, u)}（${agoTxt(r.days)}${r.last ? '・' + RESULT_LABEL[r.last.result] : ''}${sug.has(u) ? '・おすすめ' : ''}${st ? '・この時間帯はまだ' : ''}）へ`;
        return `<button class="uchip ds${cur ? ' cur' : ''}${doneToday ? ' donec' : ''}${sug.has(u) ? ' dssug' : ''}" style="${styleOf(c)}" data-jump="${i}" aria-label="${esc(label)}">${res}${st}<span class="dsu">${esc(uName(h, u))}</span><small>${esc(r.today ? '今日' : agoTxt(r.days))}</small></button>`;
      },
      lastLine(u) {
        const r = info.get(u);
        if (!r || r.off) return '';
        const v = r.last;
        const head = v ? `前回：${fmtDate(v.at)}（${agoTxt(r.days)}）・${RESULT_LABEL[v.result]}・${noSlotVisit(v) ? '時間帯なし（取り込み）' : slotName(slot15(new Date(v.at)))}` : 'まだ記録のない部屋です';
        const tried = [], not = [];
        for (let i = 0; i < 15; i++) (r.mask & (1 << i) ? tried : not).push(slotName(i));
        const sl = !tried.length ? '' : !not.length ? 'どの時間帯も訪ねたことがあります'
          : not.length <= 7 ? `まだ訪ねていない時間帯：${not.join('・')}` : `訪ねたことのある時間帯：${tried.join('・')}（15のうち${tried.length}）`;
        return `<p class="dslast"><b>${esc(head)}</b>${sl ? `<br><span class="muted">${esc(sl)}</span>` : ''}</p>`;
      },
      barHtml() {
        return `<div class="dsbar">${legendHtml(t)}
          <div class="dsrow1"><span>☆＝今の時間帯（${esc(slotName(curSlot()))}）にまだ訪ねていない　太い枠＝おすすめ</span>
          <div class="stepper" role="group" aria-label="おすすめの部屋の数"><button type="button" data-dsn="-1" aria-label="おすすめの部屋を減らす">−</button><output>${sugN()}部屋</output><button type="button" data-dsn="1" aria-label="おすすめの部屋を増やす">＋</button></div></div></div>`;
      },
      bind(S, again) { $$('[data-dsn]', S).forEach(x => x.onclick = () => { lsSet(N_KEY, String(Math.max(1, Math.min(30, sugN() + Number(x.dataset.dsn))))); again(); }); },
      /* はじめの部屋・記録したあとの部屋：おすすめの部屋（今日まだ）→ 部屋の順で今日まだの部屋 */
      firstIdx(units, ok) { const u = rank.find(x => ok(x) && sug.has(x)); return u ? units.indexOf(u) : -1; },
      nextIdx(units, from, ok) {
        // 「とばして次へ」のときは、今の部屋より後のおすすめへ（同じ部屋にもどらないように）
        const cur = units[from - 1], ci = rank.indexOf(cur);
        const u = rank.slice(ci + 1).find(x => sug.has(x) && ok(x) && x !== cur);
        if (u) return units.indexOf(u);
        for (let i = from; i < units.length; i++) if (ok(units[i])) return i;
        for (let i = 0; i < from; i++) if (ok(units[i])) return i;
        return units.length;
      }
    };
  }

  /* ---------- 家の記録の画面のお知らせ（tokubetsu.js の spNotice から） ---------- */
  function notice(h, unit) {
    const u = unit || '';
    const t = areaOf(h, u);
    if (!t) return null;
    if (h.type === 'apt' && (!unit || inSeq)) return ''; // 続けて入力の画面は、自分で前回の行を出す
    const r = roomInfo(h, u, t);
    if (r.off) return '';
    const v = r.last;
    return `<div class="notice dsnote"><b>だれでも回れる区域 ${esc(t.no)}（${esc(t.name)}）です。</b><br>${v ? `前回：${esc(fmtDate(v.at))}（${esc(agoTxt(r.days))}）・${esc(RESULT_LABEL[v.result])}${noSlotVisit(v) ? '' : '・' + esc(slotName(slot15(new Date(v.at))))}` : 'まだ記録がありません。'}</div>`;
  }

  /* ---------- だれでも回れる建物の画面 ---------- */
  const tabNow = () => (lsGet(TAB_KEY) === 'self' ? 'self' : 'reco');
  const orgNow = () => (lsGet(ORG_KEY) === 'hall' || !myPos ? 'hall' : 'pos');
  function hallPos() { const c = window.KUIKI_CONFIG && window.KUIKI_CONFIG.hall; return Array.isArray(c) && c.length === 2 && isFinite(c[0]) && isFinite(c[1]) ? [Number(c[0]), Number(c[1])] : null; }
  const originPos = () => (orgNow() === 'pos' && myPos ? myPos : hallPos());
  let q = '', shown = 10;
  function listAll() {
    const o = originPos();
    return allHouses().map(({ h, t }) => { const b = bldInfo(h, t); return b && b.n ? Object.assign(b, { dist: o ? distM(o, [h.lat, h.lng]) : null }) : null; }).filter(Boolean);
  }
  /* 提案の順：今の時間帯にまだの部屋と久しぶりの部屋が多い → 前回からが長い → 近い */
  const recoScore = b => b.top * 2 + b.untried;
  const byReco = (a, b) => (recoScore(b) - recoScore(a)) || ((a.lastAt || '') < (b.lastAt || '') ? -1 : (a.lastAt || '') > (b.lastAt || '') ? 1 : 0) || ((a.dist == null ? 1e12 : a.dist) - (b.dist == null ? 1e12 : b.dist));
  const SORTS = {
    long: (a, b) => ((a.lastAt || '') < (b.lastAt || '') ? -1 : (a.lastAt || '') > (b.lastAt || '') ? 1 : 0),
    near: (a, b) => (a.dist == null ? 1e12 : a.dist) - (b.dist == null ? 1e12 : b.dist),
    name: (a, b) => String(a.h.label || '').localeCompare(String(b.h.label || ''), 'ja', { numeric: true })
  };
  const sortNow = () => (SORTS[lsGet(SORT_KEY)] ? lsGet(SORT_KEY) : 'long');
  const normQ = s => normNo(String(s || '')).toLowerCase();
  function matchQ(b) {
    if (!q) return true;
    const nq = normQ(q), nt = b.h.terrId ? terrById(b.h.terrId) : null;
    return normQ(b.h.label).includes(nq) || (!!nt && normNo(nt.no).toLowerCase() === nq) || (!!nt && normNo(nt.no).toLowerCase().startsWith(nq + '-'));
  }
  function rowHtml(b, reco) {
    const h = b.h, c = colorOf(b.t, b.maxTier), nt = h.terrId ? terrById(h.terrId) : null;
    const name = h.label || (h.type === 'apt' ? '集合住宅' : '家');
    const sub = [`久しぶり ${b.top} / ${b.n}`, `前回 ${b.lastAt ? agoTxt(daysAgo(b.lastAt)) : '記録なし'}`];
    if (reco && b.untried) sub.push(`${slotName(curSlot())}にまだ ${b.untried}部屋`);
    if (b.dist != null) sub.push(`${orgNow() === 'pos' ? 'ここから' : '会館から'}約${fmtDist(b.dist)}`);
    return `<article class="dsitem">
      <span class="dspin${h.type === 'apt' ? '' : ' r'}" style="${styleOf(c)}">${h.type === 'apt' ? '集' : ''}${b.today ? '<b class="dsok">✓</b>' : ''}</span>
      <div class="dsitxt"><b>${esc(name)}</b>${nt ? ` <span class="muted">区域${esc(nt.no)}</span>` : ''}<p class="muted">${esc(sub.join('・'))}</p></div>
      <div class="dsibtn"><button type="button" class="btn small primary" data-dsgo="${esc(h.id)}">開く</button><button type="button" class="btn small" data-dsmap="${esc(h.id)}">地図</button></div></article>`;
  }
  function selfListHtml(all) {
    const list = all.filter(matchQ).sort(SORTS[sortNow()]);
    return `${list.length ? list.slice(0, shown).map(b => rowHtml(b, false)).join('') : '<p class="muted">合う建物がありません。</p>'}
      ${list.length > shown ? `<button class="btn block" id="dsMore">もっと見る（あと${list.length - shown}件）</button>` : ''}`;
  }
  function bindRows(S, again) {
    if ($('#dsMore', S)) $('#dsMore', S).onclick = () => { shown += 20; again(); };
    $$('[data-dsgo]', S).forEach(x => x.onclick = () => openHouse(x.dataset.dsgo));
    $$('[data-dsmap]', S).forEach(x => x.onclick = () => { closeSheet(); goTo(x.dataset.dsmap); });
  }
  function openList(tab) {
    if (tab) lsSet(TAB_KEY, tab);
    const T = tabNow(), all = listAll(), t0 = areas()[0];
    if (!all.length) {
      setSheet(headHtml(null, 'だれでも回れる建物', '') + '<p class="notice">今は、だれでも回れる建物がありません。</p><button class="btn block" data-close>閉じる</button>');
      return;
    }
    let body = '';
    if (T === 'reco') {
      const list = all.sort(byReco);
      const opts = Array.from({ length: 15 }, (_, i) => `<option value="${i}"${slotSel === i ? ' selected' : ''}>${slotName(i)}</option>`).join('');
      body = `<div class="dsctl"><label>いつ <select id="dsSlot"><option value="-1"${slotSel < 0 ? ' selected' : ''}>今（${slotName(slot15(new Date()))}）</option>${opts}</select></label>
          <div class="seg" role="group" aria-label="近さの起点"><button type="button" data-dsorg="pos" aria-pressed="${orgNow() === 'pos'}">今いる場所</button><button type="button" data-dsorg="hall" aria-pressed="${orgNow() === 'hall'}">会館</button></div></div>
        <p class="hint">今の時間帯にまだ訪ねていない部屋と、久しぶりの部屋が多い建物を先に出しています。開くと、おすすめの部屋に太い枠が付きます（えらぶだけです。ほかの人も回れます）。</p>
        ${list.slice(0, shown).map(b => rowHtml(b, true)).join('')}
        ${list.length > shown ? `<button class="btn block" id="dsMore">もっと見る（あと${list.length - shown}件）</button>` : ''}`;
    } else {
      const s = sortNow();
      body = `<label class="field">建物の名前・区域番号でさがす <input type="search" id="dsQ" value="${esc(q)}" placeholder="例：コーポ・53" autocomplete="off"></label>
        <div class="seg" role="group" aria-label="並べ方">${[['long', '前回から長い順'], ['near', '近い順'], ['name', '名前順']].map(([k, l]) => `<button type="button" data-dssort="${k}" aria-pressed="${s === k}">${l}</button>`).join('')}</div>
        <div id="dsList">${selfListHtml(all)}</div>`;
    }
    setSheet(headHtml(null, 'だれでも回れる建物', `カードを受け取らずに回れます（${all.length}件）`) + `
      <div class="seg dstabs" role="group" aria-label="えらび方"><button type="button" data-dstab="reco" aria-pressed="${T === 'reco'}">アプリの提案</button><button type="button" data-dstab="self" aria-pressed="${T === 'self'}">自分でえらぶ</button></div>
      ${t0 ? legendHtml(t0) : ''}
      ${body}
      <p class="hint">色は前回からの日数です（久しぶりほど濃い）。だれが訪ねたかは出しません。</p>
      <button class="btn block" data-close>閉じる</button>`);
    const S = $('#sheet');
    const again = () => { sheetKeep = true; const y = S.scrollTop; openList(); S.scrollTop = y; };
    $$('[data-dstab]', S).forEach(x => x.onclick = () => { shown = 10; openList(x.dataset.dstab); });
    $$('[data-dsorg]', S).forEach(x => x.onclick = () => {
      lsSet(ORG_KEY, x.dataset.dsorg);
      if (x.dataset.dsorg === 'pos' && !myPos) { locate(() => { if ($('[data-dstab]')) again(); }); return; }
      again();
    });
    $$('[data-dssort]', S).forEach(x => x.onclick = () => {
      lsSet(SORT_KEY, x.dataset.dssort);
      if (x.dataset.dssort === 'near' && !myPos) { lsSet(ORG_KEY, 'pos'); locate(() => { if ($('[data-dstab]')) again(); }); }
      again();
    });
    if ($('#dsSlot', S)) $('#dsSlot', S).onchange = e => { slotSel = Number(e.target.value); again(); };
    if ($('#dsQ', S)) {
      const inp = $('#dsQ', S);
      // 打つたびに一覧だけを作り直す（入力欄はそのまま。スマホのキーボードが閉じないように）
      inp.oninput = () => { q = inp.value.trim(); shown = 10; const box = $('#dsList', S); if (box) { box.innerHTML = selfListHtml(all); bindRows(box, again); } };
    }
    bindRows(S, again);
  }
  function openHouse(hid) {
    const h = houseById(hid); if (!h) return;
    if (h.type === 'apt') { if (h.units.length) openAptSeq(hid); else openBuilding(hid); }
    else openTarget(hid, '', false);
  }

  /* ---------- 入り口：区域カードのタブ・おすすめタブ ---------- */
  const CSS = document.createElement('style');
  CSS.textContent = `
.pin.ds{border-width:2.5px}
.pin.apt.ds i.dsn,.pin.ds i.dsn{background:#04342C;color:#fff}
.pin .dsd{position:absolute;right:calc(100% + 3px);top:50%;transform:translateY(-50%);font-style:normal;font-size:11px;font-weight:700;line-height:1.4;background:#fff;color:#374151;border:1.5px solid #9CA3AF;border-radius:8px;padding:0 4px;white-space:nowrap}
.pin .dsok,.dspin .dsok{position:absolute;right:-8px;bottom:-8px;width:18px;height:18px;border-radius:99px;background:var(--ok);color:#fff;font-size:11px;display:grid;place-items:center;border:2px solid #fff}
.uchip.ds{display:inline-flex;flex-direction:column;align-items:center;justify-content:center;min-height:54px;line-height:1.15;padding:2px 6px}
.uchip.ds small{font-size:11px;font-weight:700}
.uchip.ds .dsr{position:absolute;left:-6px;top:-8px;width:18px;height:18px;border-radius:99px;font-size:10px;display:grid;place-items:center;color:#fff;border:2px solid #fff}
.uchip.ds .dsr.met{background:var(--met)}.uchip.ds .dsr.away{background:var(--away);color:#1F1A00}
.uchip.ds .dsst{position:absolute;right:3px;top:0;font-size:12px;color:#854F0B}
.uchip.ds.dssug{box-shadow:0 0 0 3px #3C3489}
.uchip.ds.donec{background-image:none}
.dsbar{margin:8px 0}
.dslegend{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:14px;margin:6px 0}
.dslg{display:inline-flex;align-items:center;gap:5px}
.dslg i{display:inline-block;width:18px;height:18px;border-radius:5px;border:2px solid}
.dsrow1{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;font-size:14px;color:var(--ink2)}
.dsrow1 .stepper{margin-left:auto}
.dslast{margin:4px 0;font-size:16px;line-height:1.5}
.dsnote{background:#E6F6F0;border-left:5px solid #0F6E56}
.dsitem{display:flex;align-items:center;gap:10px;border-bottom:1px solid var(--line);padding:10px 0}
.dspin{position:relative;flex:none;width:38px;height:38px;border-radius:8px;border:2.5px solid;display:grid;place-items:center;font-weight:700}
.dspin.r{border-radius:50%}
.dsitxt{flex:1;min-width:0}.dsitxt p{margin:2px 0 0;font-size:14px}
.dsibtn{display:flex;flex-direction:column;gap:6px}
.dsctl{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}
.dsctl select{min-height:46px;border-radius:10px;border:2px solid var(--ink);padding:0 8px;background:#fff;font-size:16px}
.dstabs{margin:6px 0 4px}
.dsentry{margin:14px 0}
.terr-label .dsb{display:inline-grid;place-items:center;min-width:18px;height:18px;margin-left:4px;padding:0 4px;border-radius:99px;border:2px solid;font-style:normal;font-size:11px;font-weight:700;line-height:1;vertical-align:middle;box-sizing:border-box}
.ds-far{width:26px;height:26px;border-radius:50%;border:2.5px solid;display:grid;place-items:center;font-size:12px;font-weight:700;box-shadow:0 1px 3px #0006}
.dscut{display:flex;align-items:center;gap:8px;margin:6px 0;flex-wrap:wrap}
.dscut input{width:6em;min-height:44px;font-size:17px}
.dsmon td,.dsmon th{padding:6px 4px;font-size:14px;text-align:left;border-bottom:1px solid var(--line)}
.dsmon{width:100%;border-collapse:collapse}
.ds-mpt{width:24px;height:24px;border-radius:50%;border:3px solid #9CA3AF;background:#fff;box-shadow:0 1px 3px #0006;display:grid;place-items:center;color:#fff;font-size:13px;font-weight:700}
.ds-mpt.in{background:#0F6E56;border-color:#fff}
.ds-mpt.oth{border-style:dashed;background:#F3F4F6}
`;
  document.head.appendChild(CSS);

  const _renderCards = window.renderCards;
  window.renderCards = function () {
    const r = _renderCards.apply(this, arguments);
    try {
      let box = document.getElementById('dsEntry');
      const ra = document.getElementById('reqArea');
      if (!box && ra) { box = document.createElement('div'); box.id = 'dsEntry'; ra.after(box); }
      if (box) {
        const n = areas().length ? allHouses().length : 0;
        box.innerHTML = n ? `<div class="dsentry"><button class="btn block wideadd twoline" data-dsopen="self"><b>だれでも回れる建物</b><small>カードを受け取らずに回れます（${n}件）</small></button></div>` : '';
      }
    } catch (e) { console.error(e); }
    return r;
  };
  const _renderReco = window.renderRecoView;
  if (typeof _renderReco === 'function') {
    window.renderRecoView = function () {
      const r = _renderReco.apply(this, arguments);
      try {
        const body = document.querySelector('#recoPane .kgbody');
        if (body && areas().length) {
          const list = listAll().sort(byReco).slice(0, 3);
          if (list.length) {
            body.insertAdjacentHTML('afterbegin', `<section class="dsreco"><h2 class="sec">だれでも回れる建物</h2>
              ${list.map(b => rowHtml(b, true)).join('')}
              <button class="btn block" data-dsopen="reco">もっと見る</button></section>`);
          }
        }
      } catch (e) { console.error(e); }
      return r;
    };
  }
  document.addEventListener('click', e => {
    const o = e.target.closest('[data-dsopen]');
    if (o) { shown = 10; openList(o.dataset.dsopen); return; }
    if (e.target.closest('#sheet')) return; // 画面の中のボタンは openList が受ける
    const g = e.target.closest('[data-dsgo]'); if (g) { openHouse(g.dataset.dsgo); return; }
    const m = e.target.closest('[data-dsmap]'); if (m) goTo(m.dataset.dsmap);
  });

  /* ---------- 区域係：だれでも回れる区域の画面 ---------- */
  function matchHouses(sp) {
    const t = { special: sp, lentAt: '' };
    return D().houses.filter(h => h.terrId && !banNo(h) && targets(h).some(u => spMatch(h, u, t)));
  }
  /* ほかの（止めていない）特別区域に入っている家 */
  const inOther = (h, t) => D().territories.some(x => x.id !== t.id && isSpecial(x) && lendMode(x) !== 'stop' && inSpecial(h, x));
  const hull = ids => { const pts = ids.map(id => houseById(id)).filter(Boolean).map(h => [h.lat, h.lng]); return pts.length ? xlHull(pts, 40) : []; };
  function orphansOf(t) {
    const ids = new Set((spOf(t).ids || []).map(String));
    return matchHouses(Object.assign({}, spOf(t), { ids: undefined })).filter(h => !ids.has(h.id) && !inOther(h, t));
  }
  let cutsDraft = null;
  function openAdmin(tid) {
    const t = terrById(tid); if (!t || !isAdmin()) return;
    const back = () => { sheetKeep = true; openAdmin(tid); };
    if (!cutsDraft || cutsDraft.tid !== tid) cutsDraft = { tid, cuts: cutsOf(t) };
    const cuts = cutsDraft.cuts, changed = cuts.join(',') !== cutsOf(t).join(',');
    const prev = { special: Object.assign({}, spOf(t), { cuts }) };
    const hs = housesOf(tid).filter(h => !banNo(h)), nU = hs.reduce((a, h) => a + unitsOf(h, t).length, 0);
    const orph = orphansOf(t), stop = lendMode(t) === 'stop';
    const mon = hs.map(h => bldInfo(h, t)).filter(b => b && b.n).sort(SORTS.long);
    const monRow = b => { const nt = b.h.terrId ? terrById(b.h.terrId) : null; return `<tr><td><b>${esc(b.h.label || (b.h.type === 'apt' ? '集合住宅' : '家'))}</b>${nt ? `<br><span class="muted">区域${esc(nt.no)}</span>` : ''}</td><td>${esc(b.lastAt ? agoTxt(daysAgo(b.lastAt)) : '記録なし')}</td><td>${b.top} / ${b.n}</td><td>${bitN(b.mask)} / 15</td></tr>`; };
    setSheet(headHtml(t, `だれでも回れる区域：${esc(t.name)}`, `${hs.length}件・部屋 ${nU}・${esc(specialKindsText(t))}`) + `
      ${stop ? '<div class="notice warn"><b>今は止めています。</b>家は、ふつうの区域カードで回っています。</div>' : ''}
      <p class="hint">受け取る・返すはありません。だれでも地図で押して記録できます。S-13 の表には出ません。ふつうの区域カードでは、この家を訪ねる家に数えません。</p>
      <p class="q">色の区切り（前回からの日数）</p>
      <div class="dscut"><span>段の数</span><div class="stepper" role="group" aria-label="段の数"><button type="button" data-dsstep="-1" aria-label="段を減らす">−</button><output>${cuts.length + 1}段</output><button type="button" data-dsstep="1" aria-label="段を増やす">＋</button></div><span class="muted">（「今日」の段は別）</span></div>
      ${cuts.map((c, i) => `<div class="dscut"><span>区切り${i + 1}</span><input type="number" inputmode="numeric" min="1" max="${MAX_DAYS}" value="${c}" data-dscut="${i}" aria-label="区切り${i + 1}の日数"><span>日</span></div>`).join('')}
      ${legendHtml(prev)}
      <p class="hint">いちばん濃い段が「久しぶり」です。地図の数字は、その部屋の数です。止めることはしません（見せ方の区切りだけ）。</p>
      ${changed ? '<button class="btn primary block" id="dsCutSave">色の区切りを保存する</button>' : ''}
      <p class="q">建物</p>
      ${orph.length ? `<div class="notice warn">条件に合うのに、入っていない建物が ${orph.length}件あります（あとから登録した建物など）。<span class="actions"><button class="btn small primary" id="dsOrphAdd">全部入れる</button></span></div>` : ''}
      <button class="btn block primary" id="dsMapEdit">地図で建物を入れる・外す</button>
      <p class="q">建物ごとの様子（前回から長い順）</p>
      ${mon.length ? `<table class="dsmon"><thead><tr><th>建物</th><th>前回</th><th>久しぶり</th><th>時間帯</th></tr></thead><tbody>${mon.slice(0, 60).map(monRow).join('')}</tbody></table>${mon.length > 60 ? `<p class="muted">ほか ${mon.length - 60}件</p>` : ''}
        <p class="hint">「時間帯」は、これまでに訪ねたことのある時間帯の数です（15通り）。</p>` : '<p class="muted">まだ建物がありません。</p>'}
      <details class="tk-more"><summary>止める・消す</summary>
        ${stop ? '<button class="btn block primary" id="dsLend" data-v="auto">再開する</button>' : '<p class="hint">しばらく使わないときは「止める」にします。家はふつうの区域カードにもどります。訪問の記録は消えません。</p><button class="btn block" id="dsLend" data-v="stop">止める</button>'}
        <button class="btn danger block" id="dsDel">この区域を消す</button></details>
      <button class="btn block" data-close>閉じる</button>`);
    const S = $('#sheet');
    const readCuts = () => $$('[data-dscut]', S).map(x => Math.round(Number(x.value)));
    $$('[data-dsstep]', S).forEach(x => x.onclick = () => {
      const c = readCuts(), d = Number(x.dataset.dsstep);
      if (d > 0 && c.length + 1 < MAX_STEPS) c.push(Math.min(MAX_DAYS, (c[c.length - 1] || 30) + 60));
      else if (d < 0 && c.length + 1 > MIN_STEPS) c.pop();
      else { toast(`段の数は${MIN_STEPS}〜${MAX_STEPS}です`); return; }
      cutsDraft.cuts = c; back();
    });
    $$('[data-dscut]', S).forEach(x => x.onchange = () => {
      const c = readCuts();
      if (c.some(n => !Number.isInteger(n) || n < 1 || n > MAX_DAYS)) { toast(`日数は1〜${MAX_DAYS}で入れてください`); back(); return; }
      for (let i = 1; i < c.length; i++) if (c[i] <= c[i - 1]) { toast('区切りは、上から小さい順に入れてください'); cutsDraft.cuts = c; back(); return; }
      cutsDraft.cuts = c; back();
    });
    if ($('#dsCutSave', S)) $('#dsCutSave', S).onclick = () => {
      const c = cutsDraft.cuts;
      for (let i = 1; i < c.length; i++) if (c[i] <= c[i - 1]) { toast('区切りは、上から小さい順に入れてください'); return; }
      commit('色の区切りを保存しました', () => { const x = terrById(tid); if (x) x.special = Object.assign({}, x.special, { cuts: c.slice() }); });
      cutsDraft = null; back();
    };
    if ($('#dsOrphAdd', S)) $('#dsOrphAdd', S).onclick = () => {
      commit(`建物を ${orph.length}件入れました`, () => {
        const x = terrById(tid); if (!x) return;
        const ids = (x.special.ids || []).concat(orph.map(h => h.id));
        x.special = Object.assign({}, x.special, { ids }); x.polygon = hull(ids);
      });
      back();
    };
    $('#dsMapEdit').onclick = () => startEdit(tid);
    $('#dsLend').onclick = () => {
      const v = $('#dsLend').dataset.v;
      commit(v === 'stop' ? `だれでも回れる区域「${t.name}」を止めました` : `だれでも回れる区域「${t.name}」を再開しました`, () => { const x = terrById(tid); if (x) { x.lend = v; delete x.free; } });
      back();
    };
    $('#dsDel').onclick = async () => {
      if (!await ask(`だれでも回れる区域「${t.name}」を消します。家と訪問の記録は消えません。この家は、ふつうの区域カードの「訪ねる家」にもどります。しばらく使わないだけなら「止める」を使ってください。`)) return;
      closeSheet();
      commit(`だれでも回れる区域「${t.name}」を消しました`, () => deleteTerrData(tid, false));
    };
  }

  /* 地図で建物を入れる・外す（mode 'tok' を借りる。tokubetsu.js の分け方と同じく、家の印は出さずにこの印だけ） */
  let E = null, lay = null;
  function ensureBar() {
    if ($('#dsBar')) return;
    const bar = document.createElement('div');
    bar.className = 'modebar senbar tokbar'; bar.id = 'dsBar'; bar.hidden = true;
    bar.innerHTML = '<div class="barhead"><p><b id="dsBarTitle"></b></p><button class="foldbtn" id="dsBarEnd">やめる</button></div><div id="dsBarBody"></div>';
    const d = $('#drawBar');
    d.parentNode.insertBefore(bar, d.nextSibling);
    $('#dsBarEnd').onclick = () => endEdit(true);
    bar.addEventListener('click', e => {
      const b = e.target.closest('[data-dse]'); if (!b) return;
      if (b.dataset.dse === 'ok') saveEdit();
      else if (b.dataset.dse === 'all') { E.cand.forEach(h => { if (!h.oth) E.ids.add(h.h.id); }); paintEdit(); }
    });
  }
  function startEdit(tid) {
    const t = terrById(tid); if (!t) return;
    const ids = new Set((spOf(t).ids || []).map(String));
    const cand = matchHouses(Object.assign({}, spOf(t), { ids: undefined })).map(h => ({ h, oth: !ids.has(h.id) && inOther(h, t) }));
    ids.forEach(id => { if (!cand.some(c => c.h.id === id)) { const h = houseById(id); if (h) cand.push({ h, oth: false }); } });
    E = { tid, ids, cand, n0: ids.size };
    closeSheet(); ensureBar();
    try { firstMapShow = false; zoomHintShown = true; } catch (e) { /* 何もしない */ }
    showView('map');
    if (!lay) lay = L.layerGroup().addTo(map);
    setMode('tok');
    $('#dsBar').hidden = false;
    paintEdit();
    const b = L.latLngBounds(cand.map(c => [c.h.lat, c.h.lng]));
    setTimeout(() => { map.invalidateSize(); if (b.isValid()) map.fitBounds(b, { paddingTopLeft: [16, ($('#dsBar').offsetHeight || 0) + 20], paddingBottomRight: [16, 30], maxZoom: 17 }); }, 80);
  }
  function paintEdit() {
    if (!E) return;
    const t = terrById(E.tid);
    $('#dsBarTitle').textContent = `だれでも回れる区域：${t ? t.name : ''}`;
    $('#dsBarBody').innerHTML = `<div class="tkrow"><span class="tkstat">入れる建物 ${E.ids.size}件</span></div>
      <p class="senhint">印を押すと、入れる（緑）・外す（白）が切りかわります。点線は、ほかの特別区域に入っている建物です。</p>
      <div class="tkrow"><button type="button" class="btn small primary" data-dse="ok">保存する</button><button type="button" class="btn small" data-dse="all">条件に合う建物を全部入れる</button></div>`;
    lay.clearLayers();
    E.cand.forEach(c => {
      const on = E.ids.has(c.h.id);
      const m = L.marker([c.h.lat, c.h.lng], { icon: L.divIcon({ className: '', html: `<div class="ds-mpt${on ? ' in' : ''}${c.oth ? ' oth' : ''}">${on ? '✓' : ''}</div>`, iconSize: [24, 24], iconAnchor: [12, 12] }), keyboard: false, zIndexOffset: on ? 2000 : 1000, title: c.h.label || '' });
      m.on('click', () => {
        if (c.oth && !on) { toast('ほかの特別区域に入っている建物です。先にそちらから外してください'); return; }
        if (on) E.ids.delete(c.h.id); else E.ids.add(c.h.id);
        paintEdit();
      });
      m.addTo(lay);
    });
  }
  function saveEdit() {
    if (!E) return;
    const tid = E.tid, ids = [...E.ids];
    if (!ids.length) { toast('建物が1件もありません。消すときは「止める・消す」から'); return; }
    endEdit(false);
    commit(`だれでも回れる区域の建物を ${ids.length}件にしました`, () => { const x = terrById(tid); if (x) { x.special = Object.assign({}, x.special, { ids }); x.polygon = hull(ids); } });
    showView('admin');
    setTimeout(() => openAdmin(tid), 60);
  }
  function endEdit(toAdmin) {
    const tid = E && E.tid;
    if (lay) lay.clearLayers();
    if ($('#dsBar')) $('#dsBar').hidden = true;
    E = null;
    if (mode === 'tok') setMode('normal');
    if (toAdmin) { showView('admin'); if (tid) setTimeout(() => openAdmin(tid), 60); }
  }
  if (window.tokubetsu) {
    const _onMode = window.tokubetsu.onMode;
    window.tokubetsu.onMode = function (m) {
      if (m !== 'tok' && E) { if (lay) lay.clearLayers(); if ($('#dsBar')) $('#dsBar').hidden = true; E = null; }
      return _onMode.apply(this, arguments);
    };
  }

  /* 区域係が作るとき（tokubetsu.js から） */
  function create(o) {
    const id = 't' + uid();
    const sp = Object.assign({}, o.sp, { open: true, excl: true, ids: o.ids.slice(), cuts: CUT0.slice() });
    delete sp.unmet; delete sp.grp; delete sp.gn; delete sp.by;
    commit(`だれでも回れる区域 ${o.no}（${o.name}）をつくりました`, () => {
      D().territories.push({ id, no: o.no, name: o.name, polygon: hull(o.ids), special: sp, holder: null, lentAt: null, lend: 'auto' });
    });
    showView('admin');
    setTimeout(() => openAdmin(id), 60);
  }

  window.DS = {
    isOpen, isLive, areas, areaOf, areaOfHouse, keysOpen, pinOf, notice, renderFar, terrBadge, cutsOf, tierOf, create, openAdmin, openList, orphansOf,
    seq: h => seqCtx(h),
    seqOn(v) { inSeq = !!v; }
  };
})();
