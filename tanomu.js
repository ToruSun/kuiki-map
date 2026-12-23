/* =========================================================
   tanomu.js  フォルダごと渡す（司会をたのむ。監督・司会者・区域係）
   ・自分のフォルダの［渡す］。フォルダの中の自分のカードを、司会する人（監督・司会者）に渡す。見た目と操作はカードの［渡す］（watasu.js）とそろえる
     - 今日だけ：1人に、今日の終わりまで
     - この日まで：日と人の行をいくつでも並べる。次の人は、前の人が終わった次の日から。「自分」の行のあいだは持ち主が持つ
       集まりの予定の日（5週間分）と司会者は、はじめから入れておく。期限のない「返すまで」は、返し忘れのもとになるので作らない
   ・渡しているあいだは「渡しています ○○さん ›」の札（askChipsHtml）。押すと、返却してもらう・いつまで・次の人を変える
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
  const curG = ts => groups(ts, (a, t) => { const l = leadOf(t); return !!l && l.ask && l.id === a.id; });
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
  // フォルダに入れた区域には、フォルダと同じ予定を付ける。出した区域からは、先の日の分を外す（今つかっている分はそのまま）
  window.askMove = (t, f, into) => {
    if (!t || t.holder !== me().id || !t.group) return;
    if (!into) { stop([t], a => fr(a) > now()); return; }
    window.askLive(own(f).filter(x => x.id !== t.id)).forEach(g => { if (can([t], g.a.uid).length && !(t.asks || []).some(a => a.id === g.a.id)) add([t], g.a.uid, fr(g.a), un(g.a), g.a.id); });
  };
  window.askDrop = cs => stop(cs.filter(t => t.holder === me().id), () => true);
  async function fresh() { if (LIVE) { try { await refresh(true); } catch (e) { /* 通信できなくても続ける（サーバーで確かめる） */ } } }

  /* ---------- フォルダごと渡す ----------
     ［今日だけ］と［この日まで］。［この日まで］は、日と人の行をいくつでも並べる。
     行の始まりは、前の行の日の次の日（はじめの行は今日）。人が「自分」の行のあいだは、持ち主が持つ。
     渡してある分も同じ行で出し、変えた所だけを asks に書きなおす */
  let st = null; // { id（フォルダ）, k（'day'・'date'）, who（今日だけの人）, rows: [{ k, d（この日まで）, who }], sig（開いたときの、渡してある分）, dirty }
  const next = (d, n) => jstYmd(dayMs(d) + n * DAY);
  const maxDay = () => jstYmd(now() + 190 * DAY);
  let rowNo = 0;
  const mk = (d, who) => ({ k: 'r' + (++rowNo), d, who: who || '' });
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
  function firstRows(ts) {
    const rows = []; let at = today(); // at：まだ決まっていない、はじめの日
    lives(ts).forEach(x => { if (x.d0 > at) rows.push(mk(next(x.d0, -1))); rows.push(mk(x.d1, x.g.a.uid)); at = next(x.d1, 1); });
    // 集まりの予定の日（5週間分）。渡してある分より後だけ。司会者の名前を入れるのは、まだだれにも渡していないときだけ（渡した分と見まちがえないように）
    const had = rows.length > 0;
    const all = ts.every(isAllUse), some = ts.some(isAllUse), end = next(today(), 35), by = new Map();
    (D().schedules || []).filter(s => s && s.date >= at && s.date <= end && ((!s.group && some) || (s.group === me().group && !all)))
      .sort((a, b) => ((a.time || '') < (b.time || '') ? -1 : 1)).forEach(s => { if (!by.has(s.date)) by.set(s.date, []); by.get(s.date).push(s); });
    [...by.keys()].sort().forEach(d => rows.push(mk(d, had ? '' : guess(ts, d, by.get(d)))));
    return rows.length ? rows : [mk(next(today(), 7))];
  }
  const okD = d => d >= today() && d <= maxDay();
  const sorted = rows => rows.filter(r => okD(r.d)).sort((a, b) => (a.d < b.d ? -1 : 1));
  /* 行 → 渡す分：[{ k, who, d0, d1 }]（「自分」の行もふくむ） */
  const segs = rows => { let at = today(); return sorted(rows).map(r => { const s = { k: r.k, who: r.who, d0: at, d1: r.d }; at = next(r.d, 1); return s; }); };
  const dupD = rows => { const ds = rows.map(r => r.d).filter(Boolean); return new Set(ds).size < ds.length; };
  /* 今との違い：put（新しく書く分）・keep（そのままの分の id）・off（なくなる・変わる分）・lv（渡してある分） */
  function diff(ts) {
    const lv = lives(ts), put = [], keep = new Set();
    segs(st.rows).filter(s => s.who).forEach(s => {
      const x = lv.find(x => x.g.a.uid === s.who && x.d0 === s.d0 && x.d1 === s.d1 && can(ts, s.who).every(t => x.g.ts.includes(t)));
      if (x) keep.add(x.g.a.id); else put.push(s);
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
    st = { id, k: 'date', who: '', rows: firstRows(ts), sig: sigOf(ts), dirty: false };
    draw();
  };
  function draw() {
    const f = fol(st.id); if (!f || !own(f).length) { closeSheet(); return; }
    const ts = own(f), day = st.k === 'day';
    setSheet(headHtml(null, 'フォルダごと渡す', sub(f)) + `
      <p class="q">いつまで</p>
      <div class="seg askseg" role="group" aria-label="いつまで">${[['day', '今日だけ'], ['date', 'この日まで']].map(([k, l]) => `<button type="button" data-askk="${k}" aria-pressed="${st.k === k}">${l}</button>`).join('')}</div>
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

  /* この日まで */
  const dTxt = r => (r.d ? `${full(r.d)}まで` : '日をえらぶ');
  const rowsHtml = ts => `<p class="hint hint-must">日を足すと、前の人が終わった次の日から、次の人に移ります。</p>
      <div id="askRows">${st.rows.map(r => `<div class="askrow" data-askrow="${r.k}"><div class="askline">
        <label class="askdate"><span>${dTxt(r)}</span><input type="date" data-askd="${r.k}" min="${today()}" max="${maxDay()}" aria-label="この日まで"></label>
        <select data-askw="${r.k}" aria-label="司会する人">${opts(ts, r.who, '自分')}</select>
        <button type="button" class="askx" data-askdel="${r.k}" aria-label="この行を消す">×</button></div><small></small></div>`).join('')}</div>
      <button type="button" class="btn block baddfl" id="askAdd">＋ 日を足す</button>`;
  function wireRows(ts) {
    const S = $('#sheet'), row = k => st.rows.find(r => r.k === k), touch = () => { st.dirty = true; paintRows(ts); };
    // 日は value= に書かず、あとから入れる。えらんでいるとちゅうの change では描き直さない（iPhone では、えらぶ画面が閉じてしまう）
    $$('[data-askd]', S).forEach(i => {
      const r = row(i.dataset.askd); i.value = r.d;
      i.onchange = () => { r.d = i.value; i.previousElementSibling.textContent = dTxt(r); touch(); };
      i.onclick = () => { if (i.showPicker && matchMedia('(pointer:fine)').matches) try { i.showPicker(); } catch (e) { /* 開けないときは、いつもの欄のまま */ } };
    });
    $$('[data-askw]', S).forEach(s => { s.onchange = () => { row(s.dataset.askw).who = s.value; touch(); }; });
    const redraw = () => { st.dirty = true; st.rows.sort((a, b) => ((a.d || '9') < (b.d || '9') ? -1 : 1)); sheetKeep = true; draw(); };
    $$('[data-askdel]', S).forEach(b => { b.onclick = () => { st.rows = st.rows.filter(r => r.k !== b.dataset.askdel); redraw(); }; });
    $('#askAdd').onclick = () => {
      const last = st.rows.map(r => r.d).filter(okD).sort().pop() || today(), d = next(last, 7), r = mk(d <= maxDay() ? d : '');
      st.rows.push(r); redraw();
      const x = $(`[data-askrow="${r.k}"]`); if (x) x.scrollIntoView({ block: 'center' });
    };
    $('#askOk').onclick = save;
    paintRows(ts);
  }
  function paintRows(ts) {
    const sg = segs(st.rows), dup = dupD(st.rows), x = diff(ts), b = $('#askOk'), bad = st.rows.some(r => r.who && !okD(r.d));
    st.rows.forEach(r => { const s = sg.find(s => s.k === r.k), e = $(`[data-askrow="${r.k}"] small`); if (e) e.textContent = !s ? '今日から半年先までの日をえらんでください' : s.d0 > s.d1 ? '' : s.d0 === s.d1 ? `${s.d0 === today() ? '今日' : mdOf(s.d0)}だけ` : `${s.d0 === today() ? '今日' : mdOf(s.d0)}から${mdOf(s.d1)}まで`; });
    b.disabled = dup || bad || !changed(x);
    b.textContent = dup ? '同じ日があります' : bad ? '日をえらんでください' : !changed(x) ? (x.lv.length ? '変えた所はありません' : '司会する人をえらんでください')
      : x.lv.length ? 'この内容に変える' : x.put.length > 1 ? `${x.put.length}回分を渡す` : `${uname(x.put[0].who)}さんに${mdOf(x.put[0].d1)}まで渡す`;
    const c = x.lv.find(l => fr(l.g.a) <= now()), s0 = sg[0], w = s0 ? s0.who : '';
    $('#askWarn').innerHTML = (dup ? warn('同じ日が2つあります。どちらかの日を変えてください。') : '') +
      (c && c.g.a.uid !== w ? warn(`今は${esc(uname(c.g.a.uid))}さんに渡しています。変えると、${w ? `${esc(uname(w))}さんに移ります` : 'あなたにもどります'}。`) : '') +
      [...new Set(x.put.map(p => skipTxt(ts, p.who)).filter(Boolean))].map(warn).join('');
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
    const x = diff(ts); if (!changed(x) || dupD(st.rows)) { draw(); return; }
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
      commit(`${nm}さんから${h.ts.length}枚を返却してもらいました`, () => h.ts.forEach(t => leadEnd(t, leadOf(t), true)));
    };
  }

  /* ---------- 持ち主のフォルダの札（カードの「渡しています」と同じ形） ---------- */
  const partTxt = (g, ts) => (g.ts.length < ts.length ? `区域${esc(nos(g.ts))}だけ・` : '');
  const chip = (attr, l, n, p) => `<div class="leadline"><button type="button" class="leadchip" ${attr}><span>${l}</span><b>${n}</b><span aria-hidden="true">›</span></button>${p ? `<p class="muted">${p}</p>` : ''}</div>`;
  window.askChipsHtml = f => {
    if (!f || f.lf) return '';
    const ts = own(f), cur = curG(ts), nx = nextG(ts), bk = backG(ts), d = g => jstYmd(fr(g.a));
    const later = g => `data-asklater="${esc(f.id)}"`;
    return cur.map(g => { const l = Object.assign({ ask: true }, g.a); return chip(`data-asknow="${esc(g.a.id)}" data-askf="${esc(f.id)}"`, '渡しています', `${esc(uname(g.a.uid))}さん`, partTxt(g, ts) + (nx.length && fr(nx[0].a) <= un(g.a) ? `${full(d(nx[0]))}に${esc(uname(nx[0].a.uid))}さんに移ります` : `${leadLong(l) ? full(jstYmd(un(g.a))) : '今日'}の終わりに、あなたにもどります`)); }).join('') +
      nx.slice(0, 1).map(g => chip(later(g), `${full(d(g))}から渡します`, `${esc(uname(g.a.uid))}さん`, partTxt(g, ts).replace(/・$/, '') || (nx.length > 1 ? `そのあと ${nx.slice(1, 4).map(n => `${mdOf(d(n))}から${esc(uname(n.a.uid))}さん`).join('・')}${nx.length > 4 ? ` など${nx.length - 1}回` : ''}` : ''))).join('') +
      bk.map(g => chip(later(g), span(g.a), `${esc(uname(g.a.uid))}さんが返しました`, 'ほかの人に渡すときは、ここを押します')).join('');
  };
  /* 持ち主のフォルダの札に出している分か（中のカードには、同じ札をくり返さない） */
  window.askInFol = (t, l) => !!l && !!l.ask && !!t && t.holder === me().id && (D().folders || []).some(f => f && f.by === me().id && !f.lf && (f.cards || []).includes(t.id));
  /* フォルダの［渡す］を出すか：渡していない自分のカードがあるとき */
  window.askGive = f => askCan(f) && own(f).some(t => { const l = leadOf(t); return !l || !l.ask; });

  /* ---------- 司会する人：先の日のフォルダ・終わりの説明・知らせ ---------- */
  const mineG = test => groups(D().territories.filter(t => t.holder && t.holder !== me().id && t.group), (a, t) => a.uid === me().id && test(a, t));
  window.askWait = () => (D().settings.groupOn === 0 ? [] : mineG(a => !a.x && fr(a) > now()));
  const srcTag = g => { const f = (D().folders || []).find(f => f && f.by === g.a.h && g.ts.some(t => (f.cards || []).includes(t.id))); return f ? `「${esc(tag(f))}」のフォルダ` : ''; };
  window.askWaitHtml = () => askWait().map(g => { const d = jstYmd(fr(g.a));
    return `<section class="fol">${folHeadHtml('', null, `${full(d)}から`, `${uname(g.a.h)}さんのフォルダ・次の司会`, g.ts)}
      <div class="folbody"><div class="folacts"><button type="button" class="btn" data-askret="${esc(g.a.id)}">返す</button></div><p class="leadnos">${g.ts.slice().sort(byNo).map(t => `<span class="stamp xs${noCls(t.no)} grp">${esc(t.no)}</span>`).join('')}</p><p class="muted">使えるのは、${span(g.a)}${jstYmd(un(g.a)) === d ? 'だけ' : ''}です。${mdOf(d)}になると、ここに区域カードが出ます。</p></div></section>`; }).join('');
  window.askEndNote = cs => { const l = leadOf(cs[0]); return l && l.ask ? `<p class="muted">返さなくても、${leadLong(l) ? mdOf(jstYmd(un(l))) : '今日'}の終わりに自動で${esc(uname(l.h))}さんにもどります。</p>` : ''; };

  const SEEN = () => 'kuiki_askseen_' + me().id;
  const seen = () => { try { return new Set(JSON.parse(lsGet(SEEN()) || '[]')); } catch (e) { return new Set(); } };
  window.askNoticeHtml = () => {
    if (D().settings.groupOn === 0) return '';
    const sn = seen(), out = [];
    const note = (key, body) => { if (!sn.has(key)) out.push(`<div class="notice info">${body}<span class="actions"><button type="button" class="btn small" data-askseen="${esc(key)}">わかりました</button></span></div>`); };
    const recent = a => now() - Math.max(Date.parse(a.x) || 0, 0) < 14 * DAY;
    if (canGroupTerr()) {
      mineG(a => !a.x && un(a) > now()).forEach(g => {
        const a = g.a, d = jstYmd(fr(a)), who = esc(uname(a.h)), where = `${srcTag(g)}　区域${esc(nos(g.ts))}`;
        if (fr(a) > now()) { note(a.id + ':n', `<b>${who}さんから司会をたのまれました。</b><br>${span(a)}　${where}`); return; }
        const l = g.ts.map(t => leadStart(t, now())).filter(l => l && l.id !== a.id);
        if (l.length === g.ts.length) { if (l[0].uid !== me().id) note(a.id + ':m', `<b>${srcTag(g) || `区域${esc(nos(g.ts))}`}は、${esc(uname(l[0].uid))}さんに移りました。</b><br>返す操作はいりません。`); return; }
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
    else if ((x = q('[data-askseen]'))) { lsSet(SEEN(), JSON.stringify([...seen(), x.dataset.askseen].slice(-300))); renderCards(); }
    else if ((x = q('[data-askret]'))) {
      const id = x.dataset.askret, pick = () => askWait().find(g => g.a.id === id), g = pick(); if (!g) return;
      const d = span(g.a), nm = uname(g.a.h);
      if (!await ask('', { title: `${d}の司会を${nm}さんに返しますか？`, body: `${nm}さんに知らせます。`, ok: '返す', danger: false })) return;
      const h = pick(); if (!h) return;
      commit(`${d}の司会を${nm}さんに返しました`, () => h.ts.forEach(t => leadEnd(t, Object.assign({ ask: true }, h.a), false)));
    }
  });
})();
