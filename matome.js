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
   ========================================================= */
(function () {
  let on = false, sel = [], last = null, parent = null, layer = null, opt = { G: false, use: 'grp' };
  const SIMPLE = () => typeof isSimple === 'function' && isSimple();
  const MANY = 30; // 地図に入っているえらべる区域がこれより多いときは、親の番号の札にする

  /* えらべる区域：区域をもらうの一覧と同じ（freeTerrs）から、申し込みのある区域と、線のない区域をのぞく */
  function cands() {
    const asked = new Set(D().requests.filter(r => !r.type && r.status === 'pending' && r.terrId).map(r => r.terrId));
    const askOk = canAsk(opt.G);
    return freeTerrs().filter(t => okPoly(t.polygon) && !asked.has(t.id) && (askOk || (isFree(t) && selfRoom() > 0)));
  }
  const room = () => Math.max(0, holdMax(opt.G) - heldOf(opt.G) - pendingOf(opt.G).length);
  // 自分で受け取れる残りの枚数（個人の区域は「自分で受け取れる枚数」も見る）
  const selfRoom = () => (opt.G ? room() : Math.max(0, Math.min(room(), D().settings.selfTakeMax - heldOf(false))));
  const pKey = t => String(t.pno || t.no);
  const daysSince = t => { const l = lastBackOf(t); return l ? (Date.now() - Date.parse(l)) / DAY : Infinity; };
  const tier = t => { const d = daysSince(t); return d > 300 ? 3 : d > 150 ? 2 : 1; };
  const due = t => { const d = window.schDueInfo ? schDueInfo(t) : null; return d && d.left != null && d.left <= (window.schPinDays || 60) ? d : null; };
  function stateTxt(t) {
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
    opt = { G: !!(o && o.G && canGroupTerr()), use: (o && o.use) === 'all' ? 'all' : 'grp' };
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
      <div class="pp-t"><b class="wfh">${opt.G ? '集まりで使う区域' : '個人の区域'}をえらぶ</b><small>区域を押すとえらび、もう一度押すと外します。えらべる区域だけを出しています。</small></div>
      ${info}
      <div class="pp-t"><b class="wfh">えらんだ区域（${n}）<span class="mtroom${n >= r ? ' full' : ''}">${n >= r ? 'これ以上はえらべません' : `あと${r - n}枚えらべます`}</span></b></div>
      ${nos.length ? `<div class="tpnames">${nos.map(t => `<button type="button" class="tpname" data-mtx="${esc(t.id)}" aria-label="区域${esc(t.no)}を外す">${esc(t.no)} ×</button>`).join('')}</div>` : ''}
      <div class="pp-b"><button type="button" class="btn" id="mtBack">一覧にもどる</button><button type="button" class="btn primary" id="mtGo"${n ? '' : ' disabled'}>決める（${n}）</button></div>`;
    el.hidden = false;
    $('#mtClose').onclick = () => { stop(); showView('cards'); renderCards(); };
    $('#mtBack').onclick = () => { const o = opt; stop(); showView('cards'); renderCards(); reqForGroup = o.G; reqUse = o.use; window.openRequestSheet(); };
    $('#mtGo').onclick = confirmSheet;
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
.reqrow{display:flex;align-items:center;gap:8px;border-top:1px solid var(--line);padding-top:8px;margin-top:8px}.reqrow .btn{margin-left:auto}`;
  document.head.appendChild(css);
})();
