/* =========================================================
   tanomu.js  フォルダごと渡す（司会をたのむ。監督・司会者・区域係）
   ・自分のフォルダの［渡す］。フォルダの中の自分のカードを、司会する人（監督・司会者）に渡す。見た目と操作はカードの［渡す］（watasu.js）とそろえる
     - 今日だけ：1人に、今日の終わりまで
     - 日をえらぶ：日と人の行をいくつでも並べる。日はカレンダーで、1日だけか範囲をえらぶ。書いてある日だけ使え、間の日は持ち主が持つ
       集まりの予定の日（5週間分・1日だけ）と司会者は、はじめから入れておく。予定が無いときは「今日〜」の範囲。期限のない「返すまで」は、返し忘れのもとになるので作らない
   ・渡しているあいだは「○○さんに渡しています ›」の札（askChipsHtml）。押すと、返却してもらう・いつまで・次の人を変える
     中のカードには同じ札を出さない（askInFol。app.js の leadChipHtml が見る）
   ・データは区域の asks（人・始まり・終わり）。しくみは app.js の leadStart・leadAt とサーバーの leadAt_ の説明を見る
     次の人の日が来たら、返していなくても自動で移る。日の終わりに持ち主にもどる
   ・グループ奉仕用の区域は、同じグループの監督・司会者にだけ渡せる（app.js の leadMay）。全体の集まりの区域がまざったフォルダは、
     ほかのグループの人には全体の集まりの分だけを渡す（can・skipTxt）
   ・付箋（folder.js）はメモ書きのまま。日と結びつけない
   ========================================================= */
(function () {
  const now = () => Date.now(), today = () => jstYmd(now());
  const dayMs = d => Date.parse(`${d}T00:00:00+09:00`), endMs = d => dayMs(d) + DAY - 1;
  const WD = '日月火水木金土';
  const full = d => `${mdOf(d)}（${WD[new Date(`${d}T00:00:00Z`).getUTCDay()]}）`;
  const fr = a => Date.parse(a.from), un = a => Date.parse(a.until);
  /* その分を使える日：「12/28（月）から1/3（日）まで」。1日だけなら「1/3（日）」 */
  const span = a => { const p = jstYmd(fr(a)), q = jstYmd(un(a)); return p === q ? full(p) : `${full(p)}から${full(q)}まで`; };
  const nos = ts => ts.slice().sort(byNo).map(t => t.no).join('・');
  const fol = id => (D().folders || []).find(f => f && f.id === id && f.by === me().id) || null;
  const own = f => (f.cards || []).map(terrById).filter(t => t && t.holder === me().id && t.group && !t.dummy).sort(byNo);
  const tag = f => (window.folTag ? folTag(f) : 'フォルダ');
  /* ts の中に、司会できる区域が1枚でもある人 */
  const people = ts => D().users.filter(u => !u.inactive && u.id !== me().id && canGroupUser(u) && ts.some(t => leadMay(t, u))).sort(byKana);
  /* ts のうち、その人に渡せる区域 */
  const can = (ts, id) => { const u = userById(id); return ts.filter(t => leadMay(t, u)); };
  const skipTxt = (ts, id) => { const ok = can(ts, id), no = ts.filter(t => !ok.includes(t)); return no.length ? `区域${esc(nos(no))}は${esc(no[0].group)}グループ用なので、${esc(uname(id))}さんには渡しません。渡すのは、区域${esc(nos(ok))}だけです。` : ''; };
  const opts = (ts, sel, first) => (first ? `<option value="">${first}</option>` : '') + people(ts).map(u => `<option value="${esc(u.id)}"${u.id === sel ? ' selected' : ''}>${esc(u.name)}さん</option>`).join('');

  window.askCan = f => !!f && !f.lf && canGroupTerr() && D().settings.groupOn !== 0 && own(f).length > 0;

  /* 同じときにたのんだ区域を1つにまとめる：[{ a（中身）, ts（区域） }]。test で、どれを数えるか */
  function groups(ts, test) {
    const m = new Map();
    ts.forEach(t => (Array.isArray(t.asks) ? t.asks : []).forEach(a => {
      if (!a || a.h !== t.holder || !test(a, t)) return;
      if (!m.has(a.id)) m.set(a.id, { a, ts: [] });
      m.get(a.id).ts.push(t);
    }));
    return [...m.values()].sort((p, q) => fr(p.a) - fr(q.a));
  }
  const curG = ts => groups(ts, (a, t) => { const l = leadBase(t); return !!l && l.ask && l.id === a.id; });
  const nextG = ts => groups(ts, a => !a.x && fr(a) > now());
  /* 司会の人が返した先の日の分。同じ日を、もうほかの人にたのんでいれば出さない */
  const backG = ts => { const nx = new Set(nextG(ts).map(g => jstYmd(fr(g.a)))); return groups(ts, a => a.x && a.xb === 'l' && fr(a) > now()).filter(g => !nx.has(jstYmd(fr(g.a)))); };
  window.askLive = ts => groups(ts.filter(t => t.holder === me().id), a => !a.x && un(a) > now());

  /* ---------- 書きこみ（commit の中で呼ぶ） ---------- */
  const add = (ts, u, from, until, id) => ts.forEach(t => {
    const a = { id, uid: u, h: t.holder, from: new Date(from).toISOString(), until: new Date(until).toISOString(), at: new Date().toISOString(), by: me().id };
    if (from <= now() + 1000) a.now = 1; // 今すぐ（端末の時計が進んでいても、サーバーが今の時刻にそろえる）
    t.asks = (Array.isArray(t.asks) ? t.asks : []).concat([a]);
  });
  const stop = (ts, test) => ts.forEach(t => {
    if (!Array.isArray(t.asks)) return;
    const x = new Date().toISOString();
    t.asks = t.asks.map(a => (!a.x && un(a) > now() && test(a) ? Object.assign({}, a, { x, xb: 'h' }) : a));
  });
  const newId = () => 'ak' + uid();
  const isDay = (a, d) => jstYmd(fr(a)) === d && jstYmd(un(a)) === d;
  // フォルダに入れた区域には、フォルダと同じ予定を付ける。出した区域からは外す（今つかっている分も返却してもらう。
  // 残すと、フォルダを返却してもらったあとも、その1枚だけが渡したままになる）。出して入れ直したときは、外した分をもどす
  window.askMove = (t, f, into) => {
    if (!t || t.holder !== me().id || !t.group) return;
    if (!into) { stop([t], () => true); return; }
    window.askLive(own(f).filter(x => x.id !== t.id)).forEach(g => {
      if (!can([t], g.a.uid).length) return;
      if ((t.asks || []).some(a => a.id === g.a.id)) { t.asks = t.asks.map(a => { if (a.id !== g.a.id || !a.x || a.xb === 'l') return a; const o = Object.assign({}, a); delete o.x; delete o.xb; return o; }); return; }
      add([t], g.a.uid, fr(g.a), un(g.a), g.a.id);
    });
  };
  window.askDrop = cs => stop(cs.filter(t => t.holder === me().id), () => true);
  async function fresh() { if (LIVE) { try { await refresh(true); } catch (e) { /* 通信できなくても続ける（サーバーで確かめる） */ } } }

  /* ---------- フォルダごと渡す ----------
     ［今日だけ］と［日をえらぶ］。［日をえらぶ］は、日と人の行をいくつでも並べる。
     行の日は、1日だけか範囲（a〜b）。書いてある日だけ使える。行と行の間の日は、持ち主が持つ。人をえらんでいない行は、渡さない。
     渡してある分も同じ行で出し、変えた所だけを asks に書きなおす */
  let st = null; // { id（フォルダ）, k（'day'・'date'）, who（今日だけの人）, rows: [{ k, a（はじめの日）, b（終わりの日）, who }], open（カレンダーを出している行）, half（はじめの日だけ押したところ）, m（出している月）, sig（開いたときの、渡してある分）, dirty }
  const next = (d, n) => jstYmd(dayMs(d) + n * DAY);
  const maxDay = () => jstYmd(now() + 190 * DAY);
  let rowNo = 0;
  const mk = (a, b, who) => ({ k: 'r' + (++rowNo), a, b, who: who || '' });
  /* 渡してある分（これからの分も）を、日の順に：[{ g, d0, d1 }]。d1 は、次の人に移る前の日まで */
  function lives(ts) {
    const t0 = today(), cur = curG(ts).sort((a, b) => b.ts.length - a.ts.length).slice(0, 1);
    const a = cur.concat(nextG(ts)).map(g => ({ g, d0: fr(g.a) <= now() ? t0 : jstYmd(fr(g.a)), d1: jstYmd(un(g.a)) }));
    a.forEach((x, i) => { const y = a[i + 1]; if (y && y.d0 <= x.d1) x.d1 = next(y.d0, -1); });
    return a.filter(x => x.d1 >= x.d0);
  }
  const sigOf = ts => JSON.stringify(ts.map(t => [t.id, (t.asks || []).filter(a => a && !a.x && un(a) > now()).map(a => a.id)]));
  function guess(ts, d, ss) { // 予定の司会者の名前から
    if (groups(ts, a => jstYmd(un(a)) === d).length) return ''; // 一度渡した日（取りやめた・返された）は、自動では入れない
    const z = x => String(x || '').replace(/[\s　]+/g, '').replace(/(さん|兄弟)$/, '');
    const s = ss.find(s => !s.group && s.host); if (!s) return '';
    const u = people(ts).filter(u => z(u.name) === z(s.host)); return u.length === 1 ? u[0].id : '';
  }
  /* 集まりの予定の日：日 → 予定 */
  function schedDays(ts) {
    const all = ts.every(isAllUse), some = ts.some(isAllUse), by = new Map();
    (D().schedules || []).filter(s => s && s.date >= today() && ((!s.group && some) || (s.group === me().group && !all)))
      .sort((a, b) => ((a.time || '') < (b.time || '') ? -1 : 1)).forEach(s => { if (!by.has(s.date)) by.set(s.date, []); by.get(s.date).push(s); });
    return by;
  }
  function firstRows(ts) {
    const rows = lives(ts).map(x => mk(x.d0, x.d1, x.g.a.uid)), had = rows.length > 0, end = next(today(), 35);
    // 集まりの予定の日（5週間分）。司会者の名前を入れるのは、まだだれにも渡していないときだけ（渡した分と見まちがえないように）
    schedDays(ts).forEach((ss, d) => { if (d <= end && !rows.some(r => r.who && r.a <= d && d <= r.b)) rows.push(mk(d, d, had ? '' : guess(ts, d, ss))); });
    return rows.length ? rows.sort(byDay) : [mk(today(), next(today(), 7))]; // 予定が無いときは、はじめから今日〜の範囲
  }
  const byDay = (x, y) => (x.a < y.a ? -1 : x.a > y.a ? 1 : 0);
  /* 行 → 渡す分：[{ who, d0, d1 }] */
  const segs = rows => rows.filter(r => r.who).sort(byDay).map(r => ({ who: r.who, d0: r.a, d1: r.b }));
  const hitOf = sg => sg.find((x, i) => i && sg[i - 1].d1 >= x.d0); // 日が重なっている分
  const badOf = sg => sg.some(x => x.d0 < today() || x.d1 > maxDay());
  /* 今との違い：put（新しく書く分）・keep（そのままの分の id）・off（なくなる・変わる分）・lv（渡してある分） */
  function diff(ts) {
    const lv = lives(ts), sg = segs(st.rows), put = [], keep = new Set();
    sg.forEach(s => {
      const x = lv.find(x => x.g.a.uid === s.who && x.d0 === s.d0 && x.d1 === s.d1 && can(ts, s.who).every(t => x.g.ts.includes(t)));
      // もとの期限がもっと先で、次の人に移るので短く見えていた分は、次の人がいなくなったら書きなおす（そのままだと延びてしまう）
      const long = x && jstYmd(un(x.g.a)) > s.d1 && !sg.some(y => y.d0 === next(s.d1, 1));
      if (x && !long) keep.add(x.g.a.id); else put.push(s);
    });
    return { put, keep, off: lv.filter(x => !keep.has(x.g.a.id)), lv };
  }
  const changed = x => x.put.length > 0 || x.off.length > 0;
  const sub = f => `「${esc(tag(f))}」のフォルダ・区域${own(f).length}枚`;
  const warn = s => `<div class="notice warn">${s}</div>`;

  window.askOpen = id => {
    const f = fol(id); if (!askCan(f)) return;
    const ts = own(f);
    if (!people(ts).length) { toast(ts.some(isAllUse) ? '渡せる人（ほかの監督・司会者）がいません' : '渡せる人（同じグループの監督・司会者）がいません'); return; }
    st = { id, k: 'date', who: '', rows: firstRows(ts), open: '', half: false, m: '', sig: sigOf(ts), dirty: false };
    draw();
  };
  function draw() {
    const f = fol(st.id); if (!f || !own(f).length) { closeSheet(); return; }
    const ts = own(f), day = st.k === 'day';
    setSheet(headHtml(null, 'フォルダごと司会者に渡す', sub(f)) + `
      <p class="hint hint-must">集まりの司会をする人に、中の区域カードをまとめて渡します。伝道者に渡すときは、カードの［渡す］を使います。</p>
      <p class="q">いつ</p>
      <div class="seg askseg" role="group" aria-label="いつ">${[['day', '今日だけ'], ['date', '日をえらぶ']].map(([k, l]) => `<button type="button" data-askk="${k}" aria-pressed="${st.k === k}">${l}</button>`).join('')}</div>
      ${day ? dayHtml(ts) : rowsHtml(ts)}
      <div id="askWarn"></div>
      <div class="hsavebar"><button type="button" class="btn primary block" id="askOk"></button></div>
      <button type="button" class="btn block" data-close>やめる</button>`);
    $$('[data-askk]', $('#sheet')).forEach(b => { b.onclick = () => { if (st.k === b.dataset.askk) return; st.k = b.dataset.askk; sheetKeep = true; draw(); }; });
    if (day) wireDay(ts); else wireRows(ts);
    guard();
  }

  /* 今日だけ */
  const dayHtml = ts => { const us = people(ts); return `<p class="hint hint-must">今日の終わりに、あなたにもどります。</p>
      <p class="q">司会する人</p>
      ${us.length > 8 ? `<label class="field"><span>名前でさがす</span><input type="text" id="askQ" placeholder="${yomiOn() ? '名前の一部（ひらがなでも）' : '名前の一部を入れる'}" autocomplete="off"></label>` : ''}
      <div id="askList">${us.map(x => `<label class="check" data-name="${esc(x.name)}"${yomiAttr(x)}><input type="radio" name="askU" value="${esc(x.id)}"${x.id === st.who ? ' checked' : ''}>${esc(x.name)}</label>`).join('')}</div>`; };
  function wireDay(ts) {
    const b = $('#askOk');
    const paint = () => {
      const oth = st.who ? [...new Set(curG(ts).filter(g => g.a.uid !== st.who).map(g => uname(g.a.uid) + 'さん'))] : [], sk = st.who ? skipTxt(ts, st.who) : '';
      b.disabled = !st.who; b.textContent = st.who ? `${uname(st.who)}さんに今日だけ渡す` : '司会する人をえらんでください';
      $('#askWarn').innerHTML = (sk ? warn(sk) : '') + (oth.length ? warn(`今は${esc(oth.join('・'))}に渡しています。渡すと、${esc(uname(st.who))}さんに移ります。`) : '');
    };
    paint();
    $$('[name="askU"]', $('#sheet')).forEach(x => { x.onchange = () => { st.who = x.value; paint(); }; });
    if ($('#askQ')) $('#askQ').oninput = e => filterNames($$('#askList [data-name]'), e.target.value.trim());
    b.onclick = async () => {
      if (b.disabled) return;
      b.disabled = true; await fresh();
      const f = fol(st.id), who = st.who, cs = f ? can(own(f), who) : [];
      closeSheet();
      if (!cs.length) { toast('このフォルダに、あなたのカードがありません'); return; }
      commit(`「${tag(f)}」のフォルダ（${cs.length}枚）を${uname(who)}さんに渡しました`, () => add(cs, who, now(), endMs(today()), newId()));
    };
  }

  /* 日をえらぶ */
  const short = (a, b) => (a === b ? mdOf(a) : `${mdOf(a)}〜${mdOf(b)}`);
  const rowTxt = r => (r.a === today() ? (r.a === r.b ? '今日だけ' : `今日〜${mdOf(r.b)}`) : r.a === r.b ? full(r.a) : short(r.a, r.b));
  const takenBy = (r, d) => st.rows.find(x => x !== r && x.who && x.a <= d && d <= x.b); // ほかの人に渡す日
  const rowsHtml = ts => `<p class="hint hint-must">書いてある日に使えます。前もって渡したいときは、日を押して範囲をえらびます。</p>
      <div id="askRows">${st.rows.map(r => `<div class="askrow"><div class="askline">
        <button type="button" class="askdate" data-askd="${r.k}" aria-expanded="${st.open === r.k}">${rowTxt(r)}</button>
        <select data-askw="${r.k}" aria-label="${rowTxt(r)}に司会する人">${opts(ts, r.who, '人をえらぶ')}</select>
        <button type="button" class="askx" data-askdel="${r.k}" aria-label="${rowTxt(r)}の行を消す">×</button></div>${st.open === r.k ? calHtml(ts, r) : ''}</div>`).join('')}</div>
      <button type="button" class="btn block baddfl" id="askAdd">＋ 日を足す</button>`;
  /* 1回押すとその日だけ、つづけて後の日を押すとその日まで */
  function calHtml(ts, r) {
    const [y, m] = st.m.split('-').map(Number), n = new Date(Date.UTC(y, m, 0)).getUTCDate(), sch = schedDays(ts), t0 = today(), mx = maxDay();
    const cells = Array.from({ length: n }, (_, i) => {
      const d = `${st.m}-${String(i + 1).padStart(2, '0')}`, inn = d >= r.a && d <= r.b, tk = takenBy(r, d);
      const cls = [inn ? 'in' : '', d === r.a ? 'a' : '', d === r.b ? 'b' : '', tk ? 'tk' : '', sch.has(d) ? 'mt' : ''].filter(Boolean).join(' ');
      return `<button type="button" class="${cls}" data-askcal="${d}" aria-pressed="${inn}" aria-label="${full(d)}${sch.has(d) ? '・集まりの日' : ''}${tk ? `・${esc(uname(tk.who))}さん` : ''}"${d < t0 || d > mx || tk ? ' disabled' : ''}>${i + 1}</button>`;
    }).join('');
    return `<div class="askcal"><div class="askcalh"><button type="button" data-askm="-1" aria-label="前の月"${st.m <= t0.slice(0, 7) ? ' disabled' : ''}>‹</button><b>${y}年${m}月</b><button type="button" data-askm="1" aria-label="次の月"${st.m >= mx.slice(0, 7) ? ' disabled' : ''}>›</button></div>
        <div class="askcalg askcalw">${[...WD].map(w => `<span>${w}</span>`).join('')}</div>
        <div class="askcalg">${'<span></span>'.repeat(new Date(Date.UTC(y, m - 1, 1)).getUTCDay())}${cells}</div>
        <p class="hint hint-must">● 集まりの日　灰色はほかの人の日</p>
        <p>${st.half ? '何日か渡すときは、終わりの日も押します。' : 'はじめの日を押します。'}</p>
        <button type="button" class="btn block" id="askCalOk">${r.a === r.b ? `${r.a === t0 ? '今日' : mdOf(r.a)}だけ` : `${r.a === t0 ? '今日' : mdOf(r.a)}から${mdOf(r.b)}まで`}にする</button></div>`;
  }
  function wireRows(ts) {
    const S = $('#sheet'), row = k => st.rows.find(r => r.k === k), again = () => { sheetKeep = true; draw(); };
    $$('[data-askd]', S).forEach(b => { b.onclick = () => { const r = row(b.dataset.askd); if (st.open === r.k) st.open = ''; else Object.assign(st, { open: r.k, half: false, m: r.a.slice(0, 7) }); again(); }; });
    $$('[data-askw]', S).forEach(s => { s.onchange = () => { row(s.dataset.askw).who = s.value; st.dirty = true; if (st.open) again(); else paintRows(ts); }; });
    $$('[data-askdel]', S).forEach(b => { b.onclick = () => { st.rows = st.rows.filter(r => r.k !== b.dataset.askdel); if (st.open === b.dataset.askdel) st.open = ''; st.dirty = true; again(); }; });
    $$('[data-askm]', S).forEach(b => { b.onclick = () => { const [y, m] = st.m.split('-').map(Number); st.m = new Date(Date.UTC(y, m - 1 + Number(b.dataset.askm), 1)).toISOString().slice(0, 7); again(); }; });
    $$('[data-askcal]', S).forEach(b => { b.onclick = () => {
      const r = row(st.open), d = b.dataset.askcal;
      let to = st.half && d > r.a; // 間にほかの人の日があるときは、はじめの日からえらび直し
      for (let x = r.a; to && x < d; x = next(x, 1)) if (takenBy(r, x)) to = false;
      if (to) r.b = d; else r.a = r.b = d;
      st.half = !to; st.dirty = true; again();
    }; });
    if ($('#askCalOk')) $('#askCalOk').onclick = () => { st.open = ''; st.rows.sort(byDay); again(); };
    $('#askAdd').onclick = () => {
      const d = next(st.rows.map(r => r.b).sort().pop() || today(), 7); if (d > maxDay()) { toast('半年先までの日をえらべます'); return; }
      const r = mk(d, d); st.rows.sort(byDay).push(r); st.open = ''; st.dirty = true; again();
      const x = $(`[data-askd="${r.k}"]`); if (x) x.scrollIntoView({ block: 'center' });
    };
    $('#askOk').onclick = save;
    paintRows(ts);
  }
  function paintRows(ts) {
    const sg = segs(st.rows), x = diff(ts), b = $('#askOk'), hit = hitOf(sg), bad = badOf(sg), p = x.put[0];
    b.disabled = !!hit || bad || !changed(x);
    b.textContent = hit ? '日が重なっています' : bad ? '日をえらんでください' : !changed(x) ? (x.lv.length && !(st.dirty && st.rows.some(r => !r.who)) ? '変えた所はありません' : '司会する人をえらんでください')
      : x.lv.length ? 'この内容に変える' : x.put.length > 1 ? `${x.put.length}回分を渡す`
        : `${uname(p.who)}さんに${p.d0 === today() ? (p.d1 === p.d0 ? '今日だけ' : `${mdOf(p.d1)}まで`) : p.d0 === p.d1 ? `${mdOf(p.d0)}だけ` : short(p.d0, p.d1)}渡す`;
    const c = x.lv.find(l => fr(l.g.a) <= now()), s0 = sg.find(s => s.d0 === today()), w = s0 ? s0.who : '';
    $('#askWarn').innerHTML = (hit ? warn(`${mdOf(hit.d0)}は、ほかの人の日と重なっています。どちらかの日を変えてください。`) : '') +
      (c && c.g.a.uid !== w ? warn(`今は${esc(uname(c.g.a.uid))}さんに渡しています。変えると、${w ? `${esc(uname(w))}さんに移ります` : 'あなたにもどります'}。`) : '') +
      [...new Set(x.put.map(q => skipTxt(ts, q.who)).filter(Boolean))].map(warn).join('');
  }
  /* 変えただけで、まだ送っていないときは、閉じる前に確かめる */
  function guard() {
    sheetGuard = async () => {
      const f = fol(st.id);
      if (st.dirty && f && changed(diff(own(f))) && !await ask('', { title: 'まだ渡していません', body: 'えらんだ内容は、まだ送っていません。閉じると、なくなります。', ok: '渡さずに閉じる', cancel: '画面にもどる' })) return;
      closeSheet();
    };
    $$('[data-close]', $('#sheet')).forEach(b => { b.onclick = sheetGuard; });
  }
  async function save() {
    const b = $('#askOk'); if (b.disabled) return;
    b.disabled = true; await fresh();
    const f = fol(st.id); if (!f || !own(f).length) { closeSheet(); toast('このフォルダに、あなたのカードがありません'); return; }
    const ts = own(f);
    // 開いているあいだに、返された・ほかの端末で変えた
    if (sigOf(ts) !== st.sig) { toast('このフォルダの状態が変わりました。もう一度見てください'); askOpen(st.id); return; }
    const x = diff(ts); if (!changed(x) || hitOf(segs(st.rows)) || badOf(segs(st.rows))) { draw(); return; }
    const t0 = today(), p0 = x.put.find(s => s.d0 === t0), took = p0 ? can(ts, p0.who) : [], curOff = x.off.some(l => fr(l.g.a) <= now());
    closeSheet();
    commit(x.lv.length ? `「${tag(f)}」のフォルダを渡す予定を変えました` : x.put.length > 1 ? `「${tag(f)}」のフォルダを${x.put.length}回分渡しました` : `「${tag(f)}」のフォルダを${uname(x.put[0].who)}さんに渡しました`, () => {
      stop(ts, a => fr(a) > now() && !x.keep.has(a.id)); // これからの分
      // 今使っている分：ほかの人（期限だけなら同じ人）に今日から渡すカードは、新しい分に自然に移る。移らないカードは返却してもらう
      if (curOff) stop(ts.filter(t => !took.includes(t)), a => fr(a) <= now());
      x.put.forEach(s => add(can(ts, s.who), s.who, s.d0 === t0 ? now() : dayMs(s.d0), endMs(s.d1), newId()));
    });
  }

  /* 「渡しています」の札を押したとき（カードの札と同じ形。watasu.js の openInfo） */
  function openNow(fid, aid) {
    const f = fol(fid), g = f && curG(own(f)).find(x => x.a.id === aid); if (!g) return;
    const a = g.a, l = Object.assign({ ask: true }, a), nm = uname(a.uid);
    setSheet(headHtml(null, 'フォルダは渡しています', `「${esc(tag(f))}」・区域${g.ts.length}枚`) + `
      <dl class="passdl"><dt>使う人</dt><dd>${esc(nm)}さん</dd><dt>いつまで</dt><dd>${leadLong(l) ? `${full(jstYmd(un(a)))}まで` : '今日だけ'}</dd><dt>渡した人</dt><dd>${esc(uname(a.by || a.h))}さん（${mdOf(jstYmd(fr(a)))}）</dd><dt>返却先</dt><dd>${esc(uname(a.h))}さん</dd></dl>
      <button type="button" class="btn primary block" id="askEnd">返却してもらう</button>
      <button type="button" class="btn block" id="askEd">いつまで・次の人を変える</button>
      <button type="button" class="btn block" data-close>閉じる</button>`);
    $('#askEd').onclick = () => askOpen(fid);
    $('#askEnd').onclick = async () => {
      if (!await ask('', { title: `${nm}さんから返却してもらいますか？`, body: `${nm}さんは、区域${nos(g.ts)}を使えなくなります。入れた記録は、そのまま残ります。`, ok: '返却してもらう', danger: false })) return;
      const k = fol(fid), h = k && curG(own(k)).find(x => x.a.id === aid); closeSheet(); if (!h) return;
      commit(`${nm}さんから${h.ts.length}枚を返却してもらいました`, () => h.ts.forEach(t => leadEnd(t, leadBase(t), true)));
    };
  }

  /* ---------- 持ち主のフォルダの札（カードの「渡しています」と同じ形） ---------- */
  // フォルダの一部だけを渡しているとき。期限の文とは行を分ける（つなげると「その区域だけがもどる」と読める）
  const partTxt = (g, ts, l) => (g.ts.length < ts.length ? `${l}のは、${ts.length}枚のうち区域${esc(nos(g.ts))}だけです。` : '');
  const chip = (attr, txt, ...ps) => `<div class="leadline"><button type="button" class="leadchip one" ${attr}><span>${txt}</span><span aria-hidden="true">›</span></button>${ps.filter(Boolean).map(p => `<p class="muted">${p}</p>`).join('')}</div>`;
  window.askChipsHtml = f => {
    if (!f || f.lf) return '';
    const ts = own(f), cur = curG(ts), nx = nextG(ts), bk = backG(ts), d = g => jstYmd(fr(g.a));
    const later = g => `data-asklater="${esc(f.id)}"`;
    // 今渡しているあいだは、札は「渡しています」の1つだけ。次の人は、その下に小さい文字で出す（自動で移るときは、その文でわかるので「次は」は出さない）。簡単モードでは、次の人・そのあとの人を出さない
    const auto = g => nx.length > 0 && fr(nx[0].a) <= un(g.a);
    const after = nx.length > 1 ? `そのあと ${nx.slice(1, 4).map(n => `${short(d(n), jstYmd(un(n.a)))} ${esc(uname(n.a.uid))}さん`).join('・')}${nx.length > 4 ? ` など${nx.length - 1}回` : ''}` : '';
    const below = nx.length && !isSimple() ? [cur.some(auto) ? '' : `次は ${span(nx[0].a)} ${esc(uname(nx[0].a.uid))}さん`, partTxt(nx[0], ts, '次に渡す'), after] : [];
    return cur.map((g, i) => { const l = Object.assign({ ask: true }, g.a); return chip(`data-asknow="${esc(g.a.id)}" data-askf="${esc(f.id)}"`, `<b>${esc(uname(g.a.uid))}さん</b>に渡しています`, partTxt(g, ts, '渡している'), auto(g) ? `${full(d(nx[0]))}に、自動で${esc(uname(nx[0].a.uid))}さんに移ります。` : `${leadLong(l) ? full(jstYmd(un(g.a))) : '今日'}の終わりに、自動であなたにもどります。`, ...(i === cur.length - 1 ? below : [])); }).join('') +
      (cur.length ? [] : nx.slice(0, 1)).map(g => chip(later(g), `${full(d(g))}${jstYmd(un(g.a)) === d(g) ? 'に' : 'から'}、<b>${esc(uname(g.a.uid))}さん</b>に渡します`, partTxt(g, ts, '渡す') || after)).join('') +
      bk.map(g => chip(later(g), `${span(g.a)}の分を、<b>${esc(uname(g.a.uid))}さん</b>が返しました`, 'ほかの人に渡すときは、ここを押します')).join('');
  };
  /* 持ち主のフォルダの札に出している分か（中のカードには、同じ札をくり返さない） */
  window.askInFol = (t, l) => !!l && !!l.ask && !!t && t.holder === me().id && (D().folders || []).some(f => f && f.by === me().id && !f.lf && (f.cards || []).includes(t.id));
  /* フォルダの［渡す］を出すか：渡していない自分のカードがあるとき */
  window.askGive = f => askCan(f) && own(f).some(t => { return !leadBase(t); });

  /* ---------- 司会する人：先の日のフォルダ・終わりの説明・知らせ ---------- */
  const mineG = test => groups(D().territories.filter(t => t.holder && t.holder !== me().id && t.group), (a, t) => a.uid === me().id && test(a, t));
  window.askWait = () => (D().settings.groupOn === 0 ? [] : mineG(a => !a.x && fr(a) > now()));
  const srcTag = g => { const f = (D().folders || []).find(f => f && f.by === g.a.h && g.ts.some(t => (f.cards || []).includes(t.id))); return f ? `「${esc(tag(f))}」のフォルダ` : ''; };
  window.askWaitHtml = () => askWait().map(g => { const d = jstYmd(fr(g.a));
    return `<section class="fol">${folHeadHtml('', null, jstYmd(un(g.a)) === d ? full(d) : `${full(d)}から`, `${uname(g.a.h)}さんのフォルダ・次の司会`, g.ts)}
      <div class="folbody"><div class="folacts"><button type="button" class="btn" data-askret="${esc(g.a.id)}">返す</button></div><p class="leadnos">${g.ts.slice().sort(byNo).map(t => `<span class="stamp xs${noCls(t.no)} grp">${esc(t.no)}</span>`).join('')}</p><p class="muted">使えるのは、${span(g.a)}${jstYmd(un(g.a)) === d ? 'だけ' : ''}です。${mdOf(d)}になると、ここに区域カードが出ます。</p></div></section>`; }).join('');
  window.askEndNote = cs => { const l = leadOf(cs[0]); return l && l.ask ? `<p class="muted">返さなくても、${leadLong(l) ? mdOf(jstYmd(un(l))) : '今日'}の終わりに自動で${esc(uname(l.h))}さんにもどります。</p>` : ''; };

  const SEEN = () => 'kuiki_askseen_' + me().id;
  const seen = () => { try { return new Set(JSON.parse(keepGet(SEEN()) || '[]')); } catch (e) { return new Set(); } };
  window.askNoticeHtml = () => {
    if (D().settings.groupOn === 0) return '';
    const sn = seen(), out = [];
    const note = (key, body) => { if (!sn.has(key)) out.push(`<div class="notice info">${body}<span class="actions"><button type="button" class="btn small" data-askseen="${esc(key)}">わかりました</button></span></div>`); };
    const recent = a => now() - Math.max(Date.parse(a.x) || 0, 0) < 14 * DAY;
    if (canGroupTerr()) {
      mineG(a => !a.x && un(a) > now()).forEach(g => {
        const a = g.a, d = jstYmd(fr(a)), who = esc(uname(a.h)), where = `${srcTag(g)}　区域${esc(nos(g.ts))}`;
        if (fr(a) > now()) { note(a.id + ':n', `<b>${who}さんから司会をたのまれました。</b><br>${span(a)}　${where}`); return; }
        const l = g.ts.map(t => leadStart(t, now(), true)).filter(l => l && l.id !== a.id);
        if (l.length === g.ts.length) { if (l[0].uid !== me().id) note(a.id + ':m', `<b>${srcTag(g) || `区域${esc(nos(g.ts))}`}は、${esc(uname(l[0].uid))}さんに移りました。</b><br>返す操作はいりません。`); return; }
        // ほかの司会者が、1日だけ代わっている
        const ov = g.ts.map(t => ({ t, l: leadOf(t) })).filter(x => x.l && !x.l.ask && x.l.uid !== me().id);
        if (ov.length) {
          const us = [...new Set(ov.map(x => uname(x.l.uid) + 'さん'))], end = jstYmd(un(a)) === today();
          note(a.id + ':o' + today() + ov.length, `<b>今日は、${esc(us.join('・'))}が区域${esc(nos(ov.map(x => x.t)))}の司会を代わっています。</b><br>${end ? '返す操作はいりません。' : `明日から、また使えます（${full(jstYmd(un(a)))}まで）。`}`);
          if (ov.length === g.ts.length) return;
        }
        // 期限だけが変わったとき（同じ人に、続けて渡した形になる）
        const chg = g.ts.every(t => (t.asks || []).some(b => b && b.id !== a.id && b.uid === a.uid && b.h === a.h && !b.x && fr(b) < fr(a) && un(b) > fr(a)));
        note(a.id + ':g', `<b>${chg ? `${who}さんが、使える期限を変えました。` : `${who}さんからフォルダが届きました。`}</b><br>${where}<br>使えるのは${leadLong(Object.assign({ ask: true }, a)) ? full(jstYmd(un(a))) + 'まで' : '今日だけ'}です。`);
      });
      mineG(a => a.x && a.xb === 'h' && recent(a) && un(a) > now()).forEach(g => {
        const a = g.a, d = jstYmd(fr(a)), before = Date.parse(a.x) < fr(a);
        // 日が重なる分をもう一度たのまれているとき（日を少し変えた）は、取りやめの知らせは出さない
        if (before && mineG(b => !b.x && b.h === a.h && fr(b) <= un(a) && un(b) >= fr(a)).length) return;
        note(a.id + ':x', before ? `<b>${span(a)}の司会は、取りやめになりました。</b><br>${esc(uname(a.h))}さんのカード　区域${esc(nos(g.ts))}` : `<b>${esc(uname(a.h))}さんに、区域${esc(nos(g.ts))}がもどりました。</b><br>司会は終わりです。`);
      });
    }
    groups(D().territories.filter(t => t.holder === me().id), a => a.x && a.xb === 'l' && recent(a)).forEach(g => {
      const a = g.a, d = jstYmd(fr(a));
      if (Date.parse(a.x) < fr(a)) { if (fr(a) > now()) note(a.id + ':l' + g.ts.length, `<b>${esc(uname(a.uid))}さんが、${span(a)}の司会を返しました。</b><br>区域${esc(nos(g.ts))}。ほかの人に渡すときは、フォルダの札を押します。`); }
      else note(a.id + ':l' + g.ts.length, `<b>${esc(uname(a.uid))}さんが、区域${esc(nos(g.ts))}を返しました。</b>`);
    });
    return out.join('');
  };

  document.addEventListener('click', async e => {
    const q = s => e.target.closest && e.target.closest(s);
    let x;
    if ((x = q('[data-askgive]'))) askOpen(x.dataset.askgive);
    else if ((x = q('[data-asknow]'))) openNow(x.dataset.askf, x.dataset.asknow);
    else if ((x = q('[data-asklater]'))) askOpen(x.dataset.asklater);
    else if ((x = q('[data-askseen]'))) { keepSet(SEEN(), JSON.stringify([...seen(), x.dataset.askseen].slice(-300))); renderCards(); }
    else if ((x = q('[data-askret]'))) {
      const id = x.dataset.askret, pick = () => askWait().find(g => g.a.id === id), g = pick(); if (!g) return;
      const d = span(g.a), nm = uname(g.a.h);
      if (!await ask('', { title: `${d}の司会を${nm}さんに返しますか？`, body: `${nm}さんに知らせます。`, ok: '返す', danger: false })) return;
      const h = pick(); if (!h) return;
      commit(`${d}の司会を${nm}さんに返しました`, () => h.ts.forEach(t => leadEnd(t, Object.assign({ ask: true }, h.a), false)));
    }
  });
})();
