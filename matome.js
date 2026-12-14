/* =========================================================
   matome.js  地図でいくつも区域をえらんで、まとめて受け取る・係に頼む
   ・入口は「区域をもらう」の上の［リスト｜地図でまとめてえらぶ］（schedule.js の openRequestSheet）
   ・地図はフォルダの［区域を入れる・出す］（folder.js）と同じ形：区域の札・下の帯・［一覧にもどる］［決める］
   ・札を出すのは、えらべる区域だけ（freeTerrs）。貸出中・ほかの人が申し込み中・自分が申し込み中の区域は出さない
     （ほかの人の申し込みは、サーバーが区域と状態だけを送る：gas/Code.gs の mask_）
   ・区域が多いので、地図に入っているえらべる区域が多いときは、親の番号ごとの札（えらべる枝番の数・急ぎの赤い点）にする。
     親の札を押すと、下の帯に［近づいて見る］［○つともえらぶ］
   ・色は「返却からの日数」だけ（長いほど濃い）。年1回の期限が近い区域は、札に「急ぎ」
   ・えらべるのは、持てる枚数 −（今の枚数＋申し込み中）まで。係に申し込めない（件数の上限）ときは、自分で受け取れる区域だけ
   ・［決める］：自分で受け取れる区域と係に頼む区域に分けて見せ、1回で両方する。
     係に頼む区域は、同じまとめ番号（bt）の申し込みにする（係の「今日の対応」で1つのかたまり。上限の件数では1件）
   ・申し込むときは、フォルダはえらばない（受け取ってから、いつものようにフォルダに入れる）
   ・区域係：区域の一覧の［地図でまとめて貸し出す］（#adLendMany）。同じ地図でえらび、1人に貸し出す。
     貸し出す人のえらび方はカルテの［貸し出す］と同じ。付箋は、いつもの「新しいフォルダ」の画面（folder.js の folNote）をそのまま開き、
     書けば相手のフォルダ（fr:'k' 区域係から）に入れて届ける。書かなければ、いつものカード
   ========================================================= */
(function () {
  let on = false, sel = [], last = null, parent = null, layer = null, opt = { G: false, use: 'grp' };
  let lend = { uid: '', use: 'p', note: null }; // 区域係の貸し出し：相手・使い方（p 個人・grp グループ奉仕・all 全体の集まり）・付箋
  const SIMPLE = () => typeof isSimple === 'function' && isSimple();
  const MANY = 30; // 地図に入っているえらべる区域がこれより多いときは、親の番号の札にする

  /* えらべる区域：区域をもらうの一覧と同じ（freeTerrs）から、申し込みのある区域と、線のない区域をのぞく */
  const askedAll = () => new Set(D().requests.filter(r => !r.type && r.status === 'pending' && r.terrId).map(r => r.terrId));
  function cands() {
    if (opt.lend) return freeTerrs().filter(t => okPoly(t.polygon));
    const asked = new Set(D().requests.filter(r => !r.type && r.status === 'pending' && r.terrId).map(r => r.terrId));
    const askOk = canAsk(opt.G);
    return freeTerrs().filter(t => okPoly(t.polygon) && !asked.has(t.id) && (askOk || (isFree(t) && selfRoom() > 0)));
  }
  const room = () => (opt.lend ? 80 : Math.max(0, holdMax(opt.G) - heldOf(opt.G) - pendingOf(opt.G).length));
  // 自分で受け取れる残りの枚数（個人の区域は「自分で受け取れる枚数」も見る）
  const selfRoom = () => (opt.G ? room() : Math.max(0, Math.min(room(), D().settings.selfTakeMax - heldOf(false))));
  const pKey = t => String(t.pno || t.no);
  const daysSince = t => { const l = lastBackOf(t); return l ? (Date.now() - Date.parse(l)) / DAY : Infinity; };
  const tier = t => { const d = daysSince(t); return d > 300 ? 3 : d > 150 ? 2 : 1; };
  const due = t => { const d = window.schDueInfo ? schDueInfo(t) : null; return d && d.left != null && d.left <= (window.schPinDays || 60) ? d : null; };
  function stateTxt(t) {
    if (opt.lend && askedAll().has(t.id)) return '申し込みあり';
    const d = due(t);
    if (d) return SIMPLE() ? '急ぎ' : (d.left < 0 ? '年1回の期限を過ぎています' : `期限まで${d.left}日`);
    const l = lastBackOf(t);
    if (!l) return SIMPLE() ? 'ひさしぶり' : 'まだ返却の記録なし';
    const m = Math.floor(daysSince(t) / 30);
    return SIMPLE() ? (m >= 6 ? 'ひさしぶり' : '') : m >= 1 ? `返却から${m}か月` : '最近返却';
  }

  function start(o) {
    if (window.folStop) folStop();
    if (window.wfStop) wfStop();
    opt = { G: !!(o && o.G && canGroupTerr()), use: (o && o.use) === 'all' ? 'all' : 'grp', lend: !!(o && o.lend && isAdmin()) };
    if (opt.lend) lend = { uid: '', use: 'p', note: null };
    if (!room()) { toast(`${opt.G ? '集まりで使う区域' : '個人の区域'}は${holdMax(opt.G)}枚までです（申し込み中もふくみます）`); return; }
    closeSheet();
    on = true; sel = []; last = null; parent = null;
    showView('map');
    if (typeof hidePartPeek === 'function') hidePartPeek();
    const pts = cands().flatMap(t => t.polygon);
    if (map && pts.length) map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [16, 60], paddingBottomRight: [16, 300] });
    if (map && !map._mtHook) { map._mtHook = true; map.on('moveend zoomend', () => { if (on) paint(); }); }
    paint();
  }
  function stop() {
    on = false; sel = []; parent = null;
    if (layer) { layer.remove(); layer = null; }
    const el = $('#mtTray'); if (el) el.hidden = true;
  }
  window.mtStart = start;
  window.mtStop = () => { if (on) stop(); };

  function toggle(t) {
    const i = sel.indexOf(t.id);
    if (i >= 0) sel.splice(i, 1);
    else if (sel.length >= room()) { toast(`えらべるのは${room()}枚までです`); return; }
    else sel.push(t.id);
    last = t.id; parent = null;
    paint();
  }

  function paint() {
    if (!on || !map) return;
    if (!map.getPane('wfPane')) { map.createPane('wfPane'); map.getPane('wfPane').style.zIndex = 670; }
    if (!layer) layer = L.layerGroup().addTo(map); else layer.clearLayers();
    const cs = cands(), cIds = new Set(cs.map(t => t.id));
    const list = cs.concat(sel.map(terrById).filter(t => t && !cIds.has(t.id)));
    const full = sel.length >= room();
    const fill = { 1: 0.12, 2: 0.3, 3: 0.5 };
    list.forEach(t => {
      const on1 = sel.includes(t.id);
      L.polygon(t.polygon, { color: on1 ? '#17324D' : '#0E7C66', weight: on1 ? 5 : 2, fillColor: '#0E7C66', fillOpacity: fill[tier(t)], interactive: false }).addTo(layer);
    });
    const b = map.getBounds().pad(0.1);
    const inView = list.filter(t => b.contains(center(t.polygon)));
    // 札が重ならないように：画面の上で近すぎる札は出さない（近づくと出る）
    const placed = [];
    const room1 = (ll, w, h) => {
      const pt = map.latLngToContainerPoint(ll);
      if (placed.some(q => Math.abs(q.x - pt.x) < (q.w + w) / 2 && Math.abs(q.y - pt.y) < (q.h + h) / 2)) return false;
      placed.push({ x: pt.x, y: pt.y, w, h }); return true;
    };
    if (inView.length > MANY) {
      // 遠く：親の番号ごとの札（急ぎがある親・えらべる区域が多い親を先に置く）
      const g = new Map();
      inView.forEach(t => { const k = pKey(t); if (!g.has(k)) g.set(k, []); g.get(k).push(t); });
      const gs = Array.from(g.entries()).map(([k, ts]) => ({ k, ts, pr: (ts.some(due) ? 100 : 0) + ts.length + (ts.some(t => sel.includes(t.id)) ? 1000 : 0) }))
        .sort((a, b) => b.pr - a.pr);
      gs.forEach(({ k, ts }) => {
        const p0 = ts[0], pc = p0.pno && okPoly(p0.pp) ? center(p0.pp) : center(ts.flatMap(t => t.polygon));
        if (!room1(pc, 64, 50)) return;
        const n = ts.filter(t => !sel.includes(t.id)).length, s = ts.filter(t => sel.includes(t.id)).length;
        const html = `<div class="wfl mtp${parent === k ? ' can' : ''}${s ? ' in' : ''}"><b>${esc(k)}</b><small class="wfc">${s ? `✓${s}　` : ''}${n ? `えらべる${n}` : ''}</small>${ts.some(due) ? '<i class="mtdue" aria-label="急ぎあり"></i>' : ''}</div>`;
        L.marker(pc, { icon: L.divIcon({ className: 'wflabel', html, iconSize: [0, 0] }), keyboard: false, pane: 'wfPane' })
          .on('click', ev => { L.DomEvent.stop(ev); parent = k; last = null; paint(); }).addTo(layer);
      });
    } else {
      inView.slice().sort((a, b) => (sel.includes(b.id) ? 1 : 0) - (sel.includes(a.id) ? 1 : 0)).forEach(t => {
        const on1 = sel.includes(t.id), d = due(t), st = on1 ? '✓ えらんだ' : stateTxt(t);
        const pc = center(t.polygon);
        // 重なるときは番号だけの小さな札にする。それでも重なるときは出さない（近づくと出る）
        if (!room1(pc, 124, 56)) {
          if (!room1(pc, 56, 34)) return;
          const sm = `<div class="wfl mtp mts${on1 ? ' in' : ''}"><b>${on1 ? '✓' : ''}${esc(t.no)}</b>${!on1 && d ? '<i class="mtdue" aria-label="急ぎ"></i>' : ''}</div>`;
          L.marker(pc, { icon: L.divIcon({ className: 'wflabel', html: sm, iconSize: [0, 0] }), keyboard: false, pane: 'wfPane' })
            .on('click', ev => { L.DomEvent.stop(ev); toggle(t); }).addTo(layer);
          return;
        }
        const html = `<div class="wfl folpk mtl${on1 ? ' in' : ''}${!on1 && full ? ' oth' : ''}"><b>区域${esc(t.no)}</b>${SIMPLE() ? '' : ` <small>${esc(t.name || '')}</small>`}<small class="wfc">${!on1 && d && !SIMPLE() ? '<span class="mtdtag">急ぎ</span>' : ''}${esc(st)}</small></div>`;
        L.marker(pc, { icon: L.divIcon({ className: 'wflabel', html, iconSize: [0, 0] }), keyboard: false, pane: 'wfPane' })
          .on('click', ev => { L.DomEvent.stop(ev); toggle(t); }).addTo(layer);
      });
    }
    tray(list);
  }

  function tray(list) {
    let el = $('#mtTray');
    if (!el) {
      el = document.createElement('div');
      el.id = 'mtTray'; el.className = 'partpeek tp wftray'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', '区域をえらぶ');
      const pp = $('#partPeek'); pp.parentNode.insertBefore(el, pp);
    }
    const r = room(), n = sel.length;
    let info = '';
    if (parent) {
      const ts = list.filter(t => pKey(t) === parent), rest = ts.filter(t => !sel.includes(t.id));
      const can = Math.min(rest.length, r - n);
      info = `<div class="mtbox"><b>区域${esc(parent)}</b> <small>${ts.length}区域のうち、えらべる${rest.length}（${rest.map(t => esc(t.no)).join('・')}）</small>
        <div class="pp-b"><button type="button" class="btn" id="mtZoom">近づいて見る</button>${can ? `<button type="button" class="btn primary" id="mtAll">${can === rest.length ? `${can}つとも` : `${can}つ`}えらぶ</button>` : ''}</div></div>`;
    } else if (last) {
      const t = terrById(last);
      if (t) info = `<p class="mtinfo"><b>区域${esc(t.no)}</b>　${esc(t.name || '')}　${esc(stateTxt(t))}${sel.includes(t.id) ? '（えらびました）' : ''}</p>`;
    }
    const nos = sel.map(terrById).filter(Boolean);
    el.innerHTML = `<button type="button" class="wfx" id="mtClose" aria-label="閉じる">×</button>
      <div class="pp-t"><b class="wfh">${opt.lend ? '貸し出す区域' : opt.G ? '集まりで使う区域' : '個人の区域'}をえらぶ</b><small>区域を押すとえらび、もう一度押すと外します。${opt.lend ? '貸し出せる区域' : 'えらべる区域'}だけを出しています。</small></div>
      ${info}
      <div class="pp-t"><b class="wfh">えらんだ区域（${n}）<span class="mtroom${n >= r ? ' full' : ''}">${n >= r ? 'これ以上はえらべません' : `あと${r - n}枚えらべます`}</span></b></div>
      ${nos.length ? `<div class="tpnames">${nos.map(t => `<button type="button" class="tpname" data-mtx="${esc(t.id)}" aria-label="区域${esc(t.no)}を外す">${esc(t.no)} ×</button>`).join('')}</div>` : ''}
      <div class="pp-b"><button type="button" class="btn" id="mtBack">${opt.lend ? 'やめる' : '一覧にもどる'}</button><button type="button" class="btn primary" id="mtGo"${n ? '' : ' disabled'}>決める（${n}）</button></div>`;
    el.hidden = false;
    const leave = () => { const o = opt; stop(); if (o.lend) { showView('admin'); return; } showView('cards'); renderCards(); };
    $('#mtClose').onclick = leave;
    $('#mtBack').onclick = () => { const o = opt; leave(); if (!o.lend) { reqForGroup = o.G; reqUse = o.use; window.openRequestSheet(); } };
    $('#mtGo').onclick = () => (opt.lend ? lendSheet() : confirmSheet());
    $$('[data-mtx]', el).forEach(b => { b.onclick = () => { sel = sel.filter(x => x !== b.dataset.mtx); paint(); }; });
    if ($('#mtZoom')) $('#mtZoom').onclick = () => {
      const ts = list.filter(t => pKey(t) === parent), pts = ts.flatMap(t => t.polygon);
      parent = null;
      if (pts.length) map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [16, 60], paddingBottomRight: [16, 300], maxZoom: 17 });
      paint();
    };
    if ($('#mtAll')) $('#mtAll').onclick = () => {
      const rest = list.filter(t => pKey(t) === parent && !sel.includes(t.id));
      rest.slice(0, Math.max(0, room() - sel.length)).forEach(t => sel.push(t.id));
      parent = null; paint();
    };
  }

  /* ---------- 決める：受け取る区域と係に頼む区域を分けて見せる ---------- */
  function split() {
    const ts = sel.map(terrById).filter(t => t && !t.holder);
    let left = selfRoom();
    const take = [], ask = [];
    ts.forEach(t => { if (isFree(t) && left > 0) { take.push(t); left--; } else ask.push(t); });
    return { take, ask };
  }
  function confirmSheet() {
    const { take, ask } = split(), G = opt.G, S1 = SIMPLE();
    if (!take.length && !ask.length) { toast('えらんだ区域は、もう貸し出されています'); sel = []; paint(); return; }
    const row = t => `<div class="mtrow"><span class="stamp sm${noCls(t.no)}">${esc(t.no)}</span><div><b>区域${esc(t.no)}</b>${S1 || !t.name ? '' : `<small>${esc(t.name)}</small>`}<small>${esc(stateTxt(t))}</small></div><button type="button" class="btn small" data-mtdrop="${esc(t.id)}" aria-label="区域${esc(t.no)}を外す">外す</button></div>`;
    const ALL = G && opt.use === 'all';
    const goTxt = take.length && ask.length ? `${take.length}区域を受け取って、${ask.length}区域を係に頼む` : take.length ? `${take.length}区域を受け取る` : '係に頼む';
    setSheet(headHtml(null, S1 ? `この${take.length + ask.length}つの区域をもらいます` : `えらんだ${take.length + ask.length}区域`,
        `持てるのは${holdMax(G)}枚まで（今 ${heldOf(G)}枚${pendingOf(G).length ? `・申し込み中 ${pendingOf(G).length}枚` : ''}）`) + `
      ${take.length ? `<p class="q">すぐ受け取れる区域（${take.length}）</p>${take.map(row).join('')}` : ''}
      ${ask.length ? `<p class="q">係に頼む区域（${ask.length}）</p>${ask.map(row).join('')}<p class="hint">係が決めた区域から届きます。一部だけ届くこともあります。</p>` : ''}
      ${G && !S1 ? `<p class="q">使う集まり</p><div class="seg" role="group" aria-label="使う集まり"><button type="button" data-mtuse="grp" aria-pressed="${!ALL}">${esc(myGroup())}グループ奉仕</button><button type="button" data-mtuse="all" aria-pressed="${ALL}">全体の集まり</button></div>` : ''}
      ${ask.length && !S1 ? '<label class="field"><span>係へのひとこと（なくてもよい）</span><input type="text" id="mtMsg" maxlength="60" autocomplete="off"></label>' : ''}
      <button class="btn block primary" id="mtOk">${goTxt}</button>
      <button class="btn block" id="mtMap">地図にもどる</button>`);
    const S = $('#sheet');
    $$('[data-mtdrop]', S).forEach(b => { b.onclick = () => { sel = sel.filter(x => x !== b.dataset.mtdrop); paint(); if (sel.length) confirmSheet(); else closeSheet(); }; });
    $$('[data-mtuse]', S).forEach(b => { b.onclick = () => { opt.use = b.dataset.mtuse === 'all' ? 'all' : 'grp'; confirmSheet(); }; });
    $('#mtMap').onclick = () => { closeSheet(); paint(); };
    $('#mtOk').onclick = () => go($('#mtMsg') ? $('#mtMsg').value.trim().slice(0, 60) : '');
  }
  function go(msg) {
    const { take, ask } = split(), G = opt.G;
    if (ask.length && !canAsk(G)) { toast(`${G ? 'グループ用' : '個人'}の申し込みは、${reqLimit(G)}件までです。係の返事を待ってください`); return; }
    if (take.length + ask.length > room()) { toast(`${G ? '集まりで使う区域' : '個人の区域'}は${holdMax(G)}枚までです（申し込み中もふくみます）`); return; }
    reqForGroup = G; reqUse = opt.use; // applyTake（app.js）が使う
    const nos = ts => ts.map(t => t.no).join('・');
    const label = [take.length ? `区域${nos(take)}を受け取りました` : '', ask.length ? `区域${nos(ask)}を係に申し込みました` : ''].filter(Boolean).join('。');
    closeSheet(); stop(); showView('cards');
    commit(label, () => {
      take.forEach(t => applyTake(t));
      const now = new Date().toISOString(), bt = ask.length > 1 ? 'b' + uid() : '';
      ask.forEach(t => {
        const r = { id: 'r' + uid(), by: me().id, terrId: t.id, at: now, status: 'pending' };
        if (bt) r.bt = bt;
        if (msg) r.msg = msg;
        if (G) r.forGroup = myGroup();
        if (G && opt.use === 'all') r.use = 'all';
        D().requests.push(r);
      });
    }, null, take.length ? NO_UNDO : undefined);
    renderCards();
  }

  /* ---------- 区域係：えらんだ区域を1人に貸し出す ---------- */
  function lendSheet() {
    const ts = sel.map(terrById).filter(t => t && !t.holder);
    if (!ts.length) { toast('えらんだ区域は、もう貸し出されています'); sel = []; paint(); return; }
    const users = D().users.filter(u => !u.inactive).slice().sort(byKana); // 休んでいる人は出さない（カルテの［貸し出す］と同じ）
    const lead = users.filter(canGroupUser), others = users.filter(u => !canGroupUser(u));
    const u = lend.uid ? userById(lend.uid) : null, gOk = !!u && canGroupUser(u);
    if (!gOk) { lend.use = 'p'; lend.note = null; }
    const opt1 = x => `<option value="${esc(x.id)}"${x.id === lend.uid ? ' selected' : ''}>${esc(x.name)}（今 ${heldCount(x.id)}枚）</option>`;
    const row = t => `<div class="mtrow"><span class="stamp sm${noCls(t.no)}">${esc(t.no)}</span><div><b>区域${esc(t.no)}</b>${t.name ? `<small>${esc(t.name)}</small>` : ''}<small>${esc(stateTxt(t))}</small></div><button type="button" class="btn small" data-mtdrop="${esc(t.id)}" aria-label="区域${esc(t.no)}を外す">外す</button></div>`;
    const useBtn = (k, label) => `<button type="button" data-mtluse="${k}" aria-pressed="${lend.use === k}">${label}</button>`;
    const n = lend.note;
    setSheet(headHtml(null, `えらんだ${ts.length}区域を貸し出す`, '') + `
      ${ts.map(row).join('')}
      <label class="field"><span>貸し出す人</span><select id="mtWho"><option value="">人をえらんでください</option>${lead.length ? `<optgroup label="監督・司会者">${lead.map(opt1).join('')}</optgroup>` : ''}<optgroup label="ほかの人">${others.map(opt1).join('')}</optgroup></select></label>
      ${gOk ? `<p class="q">使い方（${esc(u.group)}グループ）</p><div class="seg mtuse" role="group" aria-label="使い方">${useBtn('p', '個人')}${useBtn('grp', 'グループ奉仕')}${useBtn('all', '全体の集まり')}</div>
        ${lend.use !== 'p' ? `<p class="q">付箋（なくてもよい）</p>
          <div class="mtnote">${n ? `<span class="foltag">${esc(window.folTag ? folTag(n) : '')}</span>${n.n ? `<small>${esc(n.n)}</small>` : ''}` : '<small>付箋なし（いつものカードとして届きます）</small>'}
            <button type="button" class="btn small" id="mtNote">${n ? '書きかえる' : '書く'} ›</button>${n ? '<button type="button" class="btn small" id="mtNoteX">はずす</button>' : ''}</div>
          <p class="hint">付箋を書くと、${esc(u.name)}さんの区域カードの画面に、そのフォルダに入って届きます。</p>` : ''}` : ''}
      <button class="btn block primary" id="mtLend"${u ? '' : ' disabled'}>${u ? `${esc(u.name)}さんに${ts.length}区域を貸し出す` : '貸し出す'}</button>
      <button class="btn block" id="mtMap">地図にもどる</button>`);
    const S = $('#sheet');
    $('#mtWho').onchange = e => { lend.uid = e.target.value; lendSheet(); };
    $$('[data-mtluse]', S).forEach(b => { b.onclick = () => { lend.use = b.dataset.mtluse; if (lend.use === 'p') lend.note = null; lendSheet(); }; });
    $$('[data-mtdrop]', S).forEach(b => { b.onclick = () => { sel = sel.filter(x => x !== b.dataset.mtdrop); paint(); if (sel.length) lendSheet(); else closeSheet(); }; });
    if ($('#mtNote')) $('#mtNote').onclick = () => window.folNote && folNote({ group: u.group, init: lend.note, onSave: f => { lend.note = f; lendSheet(); } });
    if ($('#mtNoteX')) $('#mtNoteX').onclick = () => { lend.note = null; lendSheet(); };
    $('#mtMap').onclick = () => { closeSheet(); paint(); };
    $('#mtLend').onclick = () => doLend(ts);
  }
  function doLend(ts) {
    const u = userById(lend.uid); if (!u) return;
    const g = canGroupUser(u) && lend.use !== 'p' ? u.group : null;
    const note = g ? lend.note : null;
    closeSheet(); stop(); showView('admin');
    commit(`区域${ts.map(t => t.no).join('・')}を${u.name}さんに貸し出しました${note ? `（フォルダ「${window.folTag ? folTag(note) : ''}」）` : ''}`, () => {
      const now = new Date().toISOString();
      ts.forEach(t => {
        if (t.holder) return;
        t.holder = u.id; t.lentAt = now; t.helpers = []; t.firstDoneAt = null; t.firstDonePct = null; delete t.firstLow; delete t.recLess; t.awayPoolAt = null; t.poolRetId = null;
        t.group = g;
        if (g && lend.use === 'all') t.use = 'all'; else delete t.use;
        // その人がこの区域を申し込んでいたら、貸し出したことにする（「今日の対応」から消える・本人に「届きました」）
        D().requests.forEach(r => { if (!r.type && r.status === 'pending' && r.by === u.id && r.terrId === t.id) Object.assign(r, { status: 'approved', decidedAt: now, decidedBy: me().id, seen: false }); });
      });
      if (note) {
        const cards = ts.filter(t => t.holder === u.id).map(t => t.id);
        if (cards.length) (D().folders || (D().folders = [])).push({ id: window.folNewId ? folNewId() : 'fo' + uid(), by: u.id, at: now, d: note.d || '', t: note.t || '', n: note.n || '', cards, fr: 'k' });
      }
    });
  }
  // 区域係の画面の［地図でまとめて貸し出す］
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#adLendMany')) start({ lend: true }); });
  // 地図でえらんでいるあいだは、区域の中を押しても、えらぶ・外す（札が出ていない区域も）
  const _tap = window.onTerrTap;
  if (_tap) window.onTerrTap = function (t) {
    if (on && cands().some(x => x.id === t.id)) { toggle(t); return; }
    return _tap.apply(this, arguments);
  };
  const _peek = window.tgPeekOk;
  if (_peek) window.tgPeekOk = t => !on && _peek(t);
  const _show = window.showView;
  window.showView = function (name) {
    const r = _show.apply(this, arguments);
    const el = $('#mtTray'); if (el) el.hidden = !on || name !== 'map';
    return r;
  };

  const css = document.createElement('style');
  css.textContent = `.wfl.mtp{min-width:56px;text-align:center;border-radius:22px;position:relative;white-space:nowrap;padding:4px 8px}
.wfl.mtp.mts{min-width:44px;min-height:30px;padding:2px 6px}.wfl.mtp.mts b{font-size:14px}
.wfl.mtp b{font-size:17px}.wfl.mtp.in{border-color:var(--terr);background:var(--terr-soft)}
.mtdue{position:absolute;top:-7px;right:-7px;width:16px;height:16px;border-radius:50%;background:#C2410C;border:2px solid #fff}
.mtdtag{display:inline-block;background:#C2410C;color:#fff;border-radius:5px;padding:0 4px;font-size:11px;font-weight:700;margin-right:3px}
.mtbox{flex:1 1 100%;border:3px solid var(--terr);border-radius:12px;padding:8px 10px;display:flex;flex-direction:column;gap:6px}
.mtbox small{color:var(--ink2)}
.mtinfo{flex:1 1 100%;margin:0;background:var(--bg,#F4F1E8);border-radius:10px;padding:6px 10px;font-size:14px}
.mtroom{font-weight:700;font-size:13px;color:var(--ink2);margin-left:8px}.mtroom.full{color:#C2410C}
.mtrow{display:flex;gap:10px;align-items:center;background:#fff;border:2px solid var(--line);border-radius:12px;padding:8px 10px;margin-bottom:6px}
.mtrow>div{flex:1;min-width:0;display:flex;flex-direction:column}.mtrow small{color:var(--ink2)}
.mtseg{margin-bottom:10px}
.mtnote{display:flex;align-items:center;gap:8px;flex-wrap:wrap;background:#fff;border:2px solid var(--line);border-radius:12px;padding:8px 10px}.mtnote .btn{margin-left:auto}
.reqrow{display:flex;align-items:center;gap:8px;border-top:1px solid var(--line);padding-top:8px;margin-top:8px}.reqrow .btn{margin-left:auto}`;
  document.head.appendChild(css);
})();
