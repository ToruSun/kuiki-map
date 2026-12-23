/* =========================================================
   matome.js  地図でいくつも区域をえらんで、まとめて受け取る・係に頼む
   ・入口は「区域をもらう」の上の［リスト｜地図でえらぶ］（schedule.js の openRequestSheet）。リストでえらんだ区域（reqSel）を引きつぎ、もどるときも返す。リストの［決める］は mtConfirm（地図を開かずに同じ確かめの画面）
   ・地図はフォルダの［区域を入れる・出す］（folder.js）と同じ形：区域の札・下の帯・［一覧にもどる］［決める］
   ・札を出すのは、えらべる区域だけ（freeTerrs）。貸出中・ほかの人が申し込み中・自分が申し込み中の区域は出さない
     （ほかの人の申し込みは、サーバーが区域と状態だけを送る：gas/Code.gs の mask_）
   ・区域が多いので、地図に入っているえらべる区域が多いときは、親の番号ごとの札（えらべる枝番の数・急ぎの赤い点）にする。
     親の札を押すと、下の帯に［近づいて見る］［○枚ともえらぶ］
   ・色は「返却からの日数」だけ（長いほど濃い）。年1回の期限が近い区域は、札に「急ぎ」
   ・えらべるのは、持てる枚数 −（今の枚数＋申し込み中）まで。係に申し込めない（件数の上限）ときは、自分で受け取れる区域だけ
   ・［決める］：自分で受け取れる区域と係に頼む区域に分けて見せ、1回で両方する。
     係に頼む区域は、同じまとめ番号（bt）の申し込みにする（係の「今日の対応」で1つのかたまり。上限の件数では1件）
   ・申し込むときは、フォルダはえらばない（受け取ってから、いつものようにフォルダに入れる）
   ・区域係：区域の一覧の［地図でまとめて貸し出す］（#adLendMany）。同じ地図でえらび、1人に貸し出す。
     区域の一覧の□でえらんだときは、地図を開かずに同じ［貸し出す］の画面（mtLendIds）。
     貸し出す人のえらび方はカルテの［貸し出す］と同じ。付箋は、いつもの「新しいフォルダ」の画面（folder.js の folNote）をそのまま開き、
     書くか、集まりで使う区域を2枚以上なら、相手のフォルダ（fr:'k' 区域係から）に入れて届ける
   ========================================================= */
(function () {
  let fromList = false; // ［決める］の画面を、リスト（schedule.js の openRequestSheet）から開いた
  let on = false, sel = [], last = null, parent = null, layer = null, opt = { G: false, use: 'grp' };
  let lend = { uid: '', use: '', note: null }; // 区域係の貸し出し：相手・使い方（p 個人・grp グループ奉仕・all 全体の集まり。監督・司会者は '' でえらぶまで貸し出せない）・付箋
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
  // 親の番号：t.pno がなければ、番号の「-」より前（5-1 → 5）
  const pKey = t => String(t.pno || (/^[^-]+-/.test(String(t.no)) ? String(t.no).split('-')[0] : t.no));
  const daysSince = t => { const l = lastBackOf(t); return l ? (Date.now() - Date.parse(l)) / DAY : Infinity; };
  // 色の段（だれでも回れる区域と同じ緑）：返却から 〜m1か月・m1〜m2・m2〜m3・m3か月〜（記録なしもいちばん濃い）。
  // 区切りの月は会衆の区域のようすから自動で決める（app.js の backCuts）
  const tier = t => { const d = daysSince(t), c = backCuts(); return d > c[2] * 30 ? 3 : d > c[1] * 30 ? 2 : d > c[0] * 30 ? 1 : 0; };
  const NG = '#FFFFFF'; // えらべない区域の塗り（白っぽく薄くする）
  const EDGE = ['#C3C8CF', '#9ED8C3', '#3FA583', '#0A4F3E']; // 枝番の境の線（段ごとに、塗りより少し濃い同じ色）
  const PAL = ['#E4E7EB', '#BDEBDA', '#5DC4A0', '#0F6E56'], BD = ['#9CA3AF', '#2E9E7E', '#2E9E7E', '#0B5544'], FG = ['#374151', '#04342C', '#04342C', '#FFFFFF'];
  const tierTxt = () => { const [a, b, c] = backCuts(); return [`〜${a}か月`, `${a}〜${b}`, `${b}〜${c}`, `${c}か月〜`]; };
  let stars = new Set(); // おすすめ順の上から3つ（★）
  const due = t => { const d = window.schDueInfo ? schDueInfo(t) : null; return d && d.left != null && d.left <= (window.schPinDays || 60) ? d : null; };
  function stateTxt(t) {
    if (opt.lend && askedAll().has(t.id)) return '申し込みあり';
    const d = due(t);
    if (d) return d.left < 0 ? '期限を過ぎています' : `期限まで${d.left}日`;
    const l = lastBackOf(t);
    if (!l) return '返却の記録なし';
    const m = Math.floor(daysSince(t) / 30);
    return m >= 1 ? `返却から${m}か月` : '最近返却';
  }
  // 札の下の短い字（「4か月」「記録なし」）
  function shortTxt(t) {
    if (!lastBackOf(t)) return '記録なし';
    const m = Math.floor(daysSince(t) / 30);
    return m >= 1 ? `${m}か月` : '最近';
  }
  const colStyle = (k, on, urgent) => on ? 'background:#17324D;color:#fff;border-color:#17324D'
    : `background:${PAL[k]};color:${FG[k]};border-color:${urgent ? '#C2410C' : BD[k]}`;
  const nameOf = t => { const n = String(t.name || '').trim(); return n && n !== '区域' && n !== String(t.no) && n !== '区域' + t.no ? n : ''; };

  function start(o) {
    if (window.folStop) folStop();
    if (window.wfStop) wfStop();
    opt = { G: !!(o && o.G && canGroupTerr()), use: (o && o.use) === 'all' ? 'all' : 'grp', lend: !!(o && o.lend && isAdmin()) };
    if (opt.lend) lend = { uid: '', use: '', note: null };
    if (!room()) { toast(`${opt.G ? '集まりで使う区域' : '個人の区域'}は${holdMax(opt.G)}枚までです（申し込み中もふくみます）`); return; }
    closeSheet();
    const keep = !opt.lend && o && Array.isArray(o.sel) ? o.sel : []; // リストでえらんでいた区域（schedule.js の reqSel）を引きつぐ
    on = true; fromList = false; last = null; parent = null;
    const ok = new Set(cands().map(t => t.id));
    sel = keep.filter(id => ok.has(id)).slice(0, room());
    stars = new Set();
    if (!opt.lend && window.schScoreList) { try { schScoreList(cands(), opt.G && opt.use !== 'all' && window.GC && GC.has(myGroup()) ? myGroup() : null).slice(0, 3).forEach(x => stars.add(x.t.id)); } catch (e) { /* ★は出さない */ } }
    document.body.classList.add('mtpick'); // ふだんの区域番号の札を消す
    if (window.repaintTerrLabels) repaintTerrLabels(); // 親番号ごとの塗り分けを消す（返却からの日数の色だけにする）
    showView('map');
    if (typeof hidePartPeek === 'function') hidePartPeek();
    const pts = cands().flatMap(t => t.polygon);
    if (map && pts.length) map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [16, 60], paddingBottomRight: [16, 300] });
    if (map && !map._mtHook) { map._mtHook = true; map.on('moveend zoomend', () => { if (on) paint(); }); }
    paint();
  }
  function stop() {
    on = false; infoOpen = false; sel = []; parent = null;
    if (layer) { layer.remove(); layer = null; }
    const el = $('#mtTray'); if (el) el.hidden = true;
    document.body.classList.remove('mtpick');
    if (window.repaintTerrLabels) repaintTerrLabels();
  }
  window.mtStart = start;
  /* 係の区域一覧でえらんだ区域を貸し出す（schedule.js）：地図を開かずに、同じ［貸し出す］の画面を出す。back（えらんだ区域）で一覧にもどる */
  let admBack = null;
  window.mtLendIds = function (ids, back) {
    if (!isAdmin()) return;
    if (on) stop();
    opt = { G: false, use: 'grp', lend: true };
    lend = { uid: '', use: '', note: null };
    sel = (ids || []).slice(); admBack = back || null;
    lendSheet();
  };
  /* リストでえらんだ区域の［決める］：地図を開かずに、同じ確かめの画面を出す（もどるとリストへ） */
  window.mtConfirm = function (o) {
    if (on) stop();
    opt = { G: !!(o && o.G && canGroupTerr()), use: (o && o.use) === 'all' ? 'all' : 'grp', lend: false };
    sel = ((o && o.ids) || []).filter(id => { const t = terrById(id); return t && !t.holder; });
    fromList = true;
    confirmSheet();
  };
  const toList = () => { if (window.reqSelSet) reqSelSet(sel); reqForGroup = opt.G; reqUse = opt.use; fromList = false; window.openRequestSheet(); };
  window.mtStop = () => { if (on) stop(); };
  // 地図を押したとき（app.js の map の click）：その場所の区域を見る。えらべる区域・えらんだ区域を先に、親の残りの部分は後に
  window.mtTapAt = ll => {
    if (!on || !ll) return;
    const hits = polyTerrs().filter(t => inPoly(ll.lat, ll.lng, t.polygon));
    if (!hits.length) { if (last || parent) { last = null; parent = null; paint(); } return; } // 区域のない所：見ていない状態にもどす
    const ok = new Set(cands().map(t => t.id).concat(sel));
    hits.sort((a, b) => (ok.has(b.id) ? 1 : 0) - (ok.has(a.id) ? 1 : 0) || (a.rest ? 1 : 0) - (b.rest ? 1 : 0));
    look(hits[0]);
  };
  // 家の印を押したとき（app.js の onHouseTap）：その家のある区域を見る
  window.mtLookHouse = h => {
    if (!on || !h) return;
    const t = terrById(h.terrId) || polyTerrs().find(x => inPoly(h.lat, h.lng, x.polygon));
    if (t) look(t);
  };

  function toggle(t) {
    const i = sel.indexOf(t.id);
    if (i >= 0) sel.splice(i, 1);
    else if (sel.length >= room()) { toast(`えらべるのは${room()}枚までです`); return; }
    else sel.push(t.id);
    last = t.id; parent = null;
    paint();
  }
  // 区域を押したとき：えらばずに、下の帯の「見ている区域」に出す（えらぶのは、そこの［えらぶ］）。
  // 押すたびにえらぶと、枚数いっぱいのとき、ほかの区域のようすを見られなかった
  // 同じ区域をもう一度押すと、見ていない状態にもどす（点線と「見ている区域」を消す。えらんだ区域は外さない）
  function look(t) { last = last === t.id && !parent ? null : t.id; parent = null; paint(); }

  function paint() {
    if (!on || !map) return;
    if (!map.getPane('wfPane')) { map.createPane('wfPane'); map.getPane('wfPane').style.zIndex = 670; }
    if (!layer) layer = L.layerGroup().addTo(map); else layer.clearLayers();
    const cs = cands(), cIds = new Set(cs.map(t => t.id));
    const list = cs.concat(sel.map(terrById).filter(t => t && !cIds.has(t.id)));
    const full = sel.length >= room();
    // 線は地図に見えている所の区域だけ描く（区域が多いと、動かすたびに全部を描き直して重かった）
    const vb = map.getBounds().pad(0.2), seen1 = t => { try { return vb.intersects(L.latLngBounds(t.polygon)); } catch (e) { return true; } };
    // えらべない区域（使用中など）：薄い灰色で塗るだけ（ふだんの区域の線は消しているので、ここで描く）
    const lIds = new Set(list.map(t => t.id));
    // 白っぽく薄くして「えらべない」と分かるように。タップしても、ふだんの区域のタップにはしない
    polyTerrs().filter(t => !lIds.has(t.id) && seen1(t)).forEach(t => L.polygon(t.polygon, { color: '#B8BEC7', weight: 1, opacity: 0.6, fillColor: NG, fillOpacity: 0.65, bubblingMouseEvents: false })
      .on('click', ev => { L.DomEvent.stop(ev); look(t); }).addTo(layer)); // 下の帯に、その区域のようすと［くわしく］を出す
    // えらべる区域：返却からの日数を塗りの濃さで。境は塗りと同じ色の少し濃い細い線（白い線は濃い段だけ目立っていた。期限が近い区域はオレンジ、えらんだ区域は紺の太い線）
    list.filter(seen1).forEach(t => {
      const on1 = sel.includes(t.id), k = tier(t), d = due(t);
      L.polygon(t.polygon, { color: on1 ? '#17324D' : d ? '#C2410C' : EDGE[k], weight: on1 ? 5 : d ? 2.5 : 1, opacity: on1 || d ? 1 : 0.7, fillColor: PAL[k], fillOpacity: 0.7, bubblingMouseEvents: false })
        .on('click', ev => { L.DomEvent.stop(ev); look(t); }).addTo(layer);
    });
    // 見ている区域（えらんではいない）：えらべない区域（使用中など）も、いちばん上に紺の点線で囲む
    const lt = last && !sel.includes(last) ? terrById(last) : null;
    const dash = t => L.polygon(t.polygon, { color: '#17324D', weight: 3.5, opacity: 1, dashArray: '7 5', fill: false, interactive: false }).addTo(layer);
    if (lt && okPoly(lt.polygon)) dash(lt);
    // 親番号の丸を押したとき：その中のえらべる区域（まだえらんでいないもの）を、同じ紺の点線で囲む
    if (parent) list.filter(t => pKey(t) === parent && !sel.includes(t.id) && seen1(t)).forEach(dash);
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
        if (!room1(pc, 58, 58)) return;
        const n = ts.filter(t => !sel.includes(t.id)).length, s = ts.filter(t => sel.includes(t.id)).length;
        const kk = Math.max.apply(null, ts.map(tier)), dd = ts.some(due);
        // 親の番号の丸：色＝中でいちばん長く回っていない枝番、下＝えらべる数（えらんだ数）
        const html = `<div class="mtc${parent === k ? ' cur' : ''}" style="${colStyle(kk, false, dd)}"><b>${esc(k)}</b><small>${s ? `✓${s}` : `${n}区域`}</small>${dd ? '<i class="mtdue">急</i>' : ''}${ts.some(t => stars.has(t.id)) ? '<i class="mtstar">★</i>' : ''}</div>`;
        L.marker(pc, { icon: L.divIcon({ className: 'wflabel', html, iconSize: [0, 0] }), keyboard: false, pane: 'wfPane' })
          .on('click', ev => { L.DomEvent.stop(ev); parent = parent === k ? null : k; last = null; paint(); }).addTo(layer); // もう一度押すと、見ていない状態に
      });
    } else {
      inView.slice().sort((a, b) => (sel.includes(b.id) ? 1 : 0) - (sel.includes(a.id) ? 1 : 0)).forEach(t => {
        const on1 = sel.includes(t.id), d = due(t), st = on1 ? '✓ えらんだ' : stateTxt(t);
        const pc = center(t.polygon);
        // 色の札（番号と「4か月」）。重なるときは出さない（近づくと出る）
        if (!room1(pc, 70, 50)) return;
        const html = `<div class="mtk${!on1 && full ? ' dim' : ''}" style="${colStyle(tier(t), on1, !!d)}"><b>${on1 ? '✓' : ''}${esc(t.no)}</b><small>${on1 ? 'えらんだ' : esc(shortTxt(t))}</small>${!on1 && d ? '<i class="mtdue">急</i>' : ''}${!on1 && stars.has(t.id) ? '<i class="mtstar">★</i>' : ''}</div>`;
        L.marker(pc, { icon: L.divIcon({ className: 'wflabel', html, iconSize: [0, 0] }), keyboard: false, pane: 'wfPane' })
          .on('click', ev => { L.DomEvent.stop(ev); look(t); }).addTo(layer);
      });
    }
    tray(list);
  }

  /* 色の見本（下の帯のいちばん上にいつも出す。地図の上のボタンと重ならないように） */
  const legendHtml = () => { const TX = tierTxt(); return `<div class="mtlegend" aria-label="色の見本"><span class="mtlg"><b>返却から</b>${[3, 2, 1, 0].map(k => `<span><i style="${colStyle(k, false, false)}"></i>${TX[k]}</span>`).join('')}<span><i style="background:#F4F5F7;border-color:#B8BEC7"></i>えらべない</span></span>
      <span class="mtlg"><span><i class="mtdue sm">急</i>年1回の期限が近い</span>${stars.size ? '<span><i class="mtstar sm">★</i>おすすめ</span>' : ''}</span></div>`; };
  /* 区域のくわしい情報（今ある画面を使う）：区域係は区域のカルテ（KM.openKarte）、伝道者は「この区域のようす」（kangaeru.js の openTerrInfo）。
     どちらも、かんたん・くわしいの表示に合わせて出し分ける。閉じると、えらんでいる途中の地図にもどる */
  const karteOk = () => isAdmin() && window.KM && KM.openKarte && !(typeof lkLocked === 'function' && lkLocked());
  const infoOk = t => !!t && (karteOk() || !!window.openTerrInfo);
  // その画面のボタンのうち、見るだけのもの（閉じる・期間の切りかえ・地域のようす・下の表へ・カルテを開く）は、そのまま使う。
  // ほかのボタン（地図で見る・S-12・調整・貸し出す・予定に入れる など）は、ふだんの地図にもどることと、あとで続きからえらべることを確かめてから、
  // まとめてえらぶのを終えて動かす（やめれば、そのまま）
  // （まとめてえらぶあいだは、ふだんの区域のタップを止めているので、そのまま進むと、ほかの区域をえらべなくなっていた）。
  // えらんでいた区域は「区域をもらう」のリストに残す
  const VIEW_ONLY = '[data-close],[data-kper],[data-kgper],[data-kgtried],[data-prof],#kgiKarte,summary';
  let infoOpen = false, infoHook = null;
  function hookInfo() {
    const S = $('#sheet'); if (!S) return;
    infoOpen = true;
    if (infoHook) return;
    S.addEventListener('click', async e => {
      if (!infoOpen || !on) return;
      const b = e.target.closest && e.target.closest('button, a, [role="button"]');
      if (!b || !S.contains(b) || b.closest(VIEW_ONLY) || b.matches('.icon-btn')) return;
      // ボタンの動きを止めて、先に確かめる。［進む］なら、まとめてえらぶを終えてから、もう一度そのボタンを押す
      e.preventDefault(); e.stopImmediatePropagation();
      const o = opt, keep = sel.slice(), n = keep.length, lbl = String(b.textContent || '').trim().slice(0, 20);
      const go = await ask(`「${lbl}」を使うと、まとめてえらぶ地図を終えて、ふだんの地図にもどります。` +
        (o.lend ? (n ? `えらんでいた${n}区域は外れます。` : '') : n ? `えらんでいた${n}区域は「区域をもらう」のリストに残るので、あとで続きからえらべます。` : 'あとで「区域をもらう」から、また地図でえらべます。') +
        'よろしいですか？', { title: 'ふだんの地図にもどりますか？', ok: '進む', danger: false });
      if (!go || !infoOpen || !on) return;
      infoOpen = false;
      stop();
      if (!o.lend && window.reqSelSet) reqSelSet(keep);
      if (document.contains(b)) b.click();
    }, true); // ボタンの動きより先に確かめる
    // 画面を閉じたら終わり（カルテを開く のように、閉じてすぐ開き直すときは続ける）
    infoHook = new MutationObserver(() => { if (S.hidden) setTimeout(() => { if (S.hidden) infoOpen = false; }, 0); });
    infoHook.observe(S, { attributes: true, attributeFilter: ['hidden'] });
  }
  function openInfo(t) {
    if (!t) return;
    if (karteOk()) KM.openKarte(t.id);
    else if (window.openTerrInfo) window.openTerrInfo(t.id);
    hookInfo();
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
        <div class="pp-b"><button type="button" class="btn" id="mtZoom">近づいて見る</button>${can ? `<button type="button" class="btn primary" id="mtAll">${can === rest.length ? `${can}枚とも` : `${can}枚`}えらぶ</button>` : ''}</div></div>`;
    } else if (last) {
      const t = terrById(last);
      // えらべない区域（使用中など）も、タップするとここに出す。［くわしく］：区域係はカルテ、伝道者は「この区域のようす」
      const can1 = sel.includes(t && t.id) || list.some(x => x.id === (t && t.id));
      const st = !t ? '' : can1 ? stateTxt(t) : isLent(t) ? `使用中${t.lentAt ? '・' + fmtDay(t.lentAt) + 'から' : ''}（えらべません）` : askedAll().has(t.id) ? '申し込みあり（えらべません）' : 'えらべません';
      // 見ている区域のボタン：えらんだ区域は［外す］、空きがあれば［えらぶ］、1枚までで1枚えらんでいれば［これに入れかえる］、
      // いっぱいなら押せない［えらぶ］と「外すと、えらべます」
      let act = '', hint = '';
      if (t && can1) {
        if (sel.includes(t.id)) act = '<button type="button" class="btn small" id="mtPick" data-do="off">外す</button>';
        else if (sel.length < r) act = '<button type="button" class="btn small primary" id="mtPick" data-do="on">えらぶ</button>';
        else if (r === 1 && sel.length === 1) act = '<button type="button" class="btn small primary" id="mtPick" data-do="swap">これに入れかえる</button>';
        else { act = '<button type="button" class="btn small" disabled>えらぶ</button>'; hint = `<p class="hint">${r}枚までです。えらんだ区域を外すと、えらべます</p>`; }
      }
      if (t) info = `<div class="mtlook"><p class="mtlookh">見ている区域</p><div class="mtinfo2"><p><b>${esc(t.no)}</b>${nameOf(t) ? '　' + esc(nameOf(t)) : ''}　${esc(st)}${can1 && stars.has(t.id) ? '・★おすすめ' : ''}${sel.includes(t.id) ? '（えらんでいます）' : ''}</p>${infoOk(t) ? '<button type="button" class="btn small" id="mtInfo">くわしく</button>' : ''}${act}</div>${hint}</div>`;
    }
    const nos = sel.map(terrById).filter(Boolean).sort(byNo);
    el.innerHTML = `<button type="button" class="wfx" id="mtClose" aria-label="閉じる">×</button>
      <div class="pp-t"><b class="wfh">${opt.lend ? '貸し出す区域' : opt.G ? '集まりで使う区域' : '個人の区域'}をえらぶ</b><small>区域を押すと、ようすが出ます。［えらぶ］でえらびます</small></div>
      ${legendHtml()}
      ${info}
      <div class="pp-t"><b class="wfh">えらんだ区域（${n}）<span class="mtroom${n >= r ? ' full' : ''}">${n >= r ? 'これ以上はえらべません' : `あと${r - n}枚えらべます`}</span></b></div>
      ${nos.length ? `<div class="tpnames">${nos.map(t => `<button type="button" class="tpname" data-mtx="${esc(t.id)}" aria-label="区域${esc(t.no)}を外す">${esc(t.no)} ×</button>`).join('')}</div>` : ''}
      <div class="pp-b"><button type="button" class="btn" id="mtBack">${opt.lend ? 'やめる' : '一覧にもどる'}</button><button type="button" class="btn primary" id="mtGo"${n ? '' : ' disabled'}>決める（${n}）</button></div>`;
    el.hidden = false;
    const leave = () => { const o = opt; stop(); if (o.lend) { showView('admin'); return; } showView('cards'); renderCards(); };
    $('#mtClose').onclick = leave;
    $('#mtBack').onclick = () => { const o = opt, keep = sel.slice(); leave(); if (!o.lend) { if (window.reqSelSet) reqSelSet(keep); reqForGroup = o.G; reqUse = o.use; window.openRequestSheet(); } };
    $('#mtGo').onclick = () => (opt.lend ? lendSheet() : confirmSheet());
    if ($('#mtInfo')) $('#mtInfo').onclick = () => openInfo(terrById(last));
    if ($('#mtPick')) $('#mtPick').onclick = () => {
      const t = terrById(last), d = $('#mtPick').dataset.do; if (!t) return;
      if (d === 'swap') { sel = [t.id]; paint(); } else toggle(t);
    };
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
    if (!take.length && !ask.length) { toast('えらんだ区域は、もう貸し出されています'); sel = []; if (fromList) { toList(); return; } paint(); return; }
    const tk = new Set(take.map(t => t.id));
    const row = t => `<div class="mtrow"><span class="mtk sq" style="${colStyle(tier(t), false, !!due(t))}"><b>${esc(t.no)}</b></span><div><b>区域${esc(t.no)}</b>${S1 || !nameOf(t) ? '' : `<small>${esc(nameOf(t))}</small>`}<small>${esc(stateTxt(t))}</small></div>${take.length && ask.length ? `<span class="mttag${tk.has(t.id) ? ' take' : ''}">${tk.has(t.id) ? 'すぐ受け取る' : '係に頼む'}</span>` : ''}<button type="button" class="btn small" data-mtdrop="${esc(t.id)}" aria-label="区域${esc(t.no)}を外す">外す</button></div>`;
    const all = take.concat(ask).sort(byNo); // 番号の順（抜けがないか確かめやすい）
    const ALL = G && opt.use === 'all';
    const goTxt = take.length && ask.length ? `${take.length}区域を受け取って、${ask.length}区域を係に頼む` : take.length ? `${take.length}区域を受け取る` : '係に頼む';
    setSheet(headHtml(null, S1 ? `この${take.length + ask.length}区域をもらいます` : `えらんだ${take.length + ask.length}区域`,
        `持てるのは${holdMax(G)}枚まで（今 ${heldOf(G)}枚${pendingOf(G).length ? `・申し込み中 ${pendingOf(G).length}枚` : ''}）`) + `
      <p class="hint">番号の順に並べています。${take.length && ask.length ? '' : take.length ? 'どれもすぐ受け取れます。' : 'どれも係に頼みます。'}</p>
      ${all.map(row).join('')}
      ${ask.length ? '<p class="hint">「係に頼む」区域は、係が決めた区域から届きます。一部だけ届くこともあります。</p>' : ''}
      ${G && !S1 ? `<p class="q">使う集まり</p><div class="seg" role="group" aria-label="使う集まり"><button type="button" data-mtuse="grp" aria-pressed="${!ALL}">${esc(myGroup())}グループ奉仕</button><button type="button" data-mtuse="all" aria-pressed="${ALL}">全体の集まり</button></div>` : ''}
      ${ask.length && !S1 ? '<label class="field"><span>係へのひとこと（なくてもよい）</span><input type="text" id="mtMsg" maxlength="60" autocomplete="off"></label>' : ''}
      <button class="btn block primary" id="mtOk">${goTxt}</button>
      <button class="btn block" id="mtMap">${fromList ? 'リストにもどる' : '地図にもどる'}</button>`);
    const S = $('#sheet');
    $$('[data-mtdrop]', S).forEach(b => { b.onclick = () => { sel = sel.filter(x => x !== b.dataset.mtdrop); if (fromList) { if (sel.length) confirmSheet(); else toList(); return; } paint(); if (sel.length) confirmSheet(); else closeSheet(); }; });
    $$('[data-mtuse]', S).forEach(b => { b.onclick = () => { opt.use = b.dataset.mtuse === 'all' ? 'all' : 'grp'; confirmSheet(); }; });
    $('#mtMap').onclick = () => { if (fromList) { toList(); return; } closeSheet(); paint(); };
    $('#mtOk').onclick = () => go($('#mtMsg') ? $('#mtMsg').value.trim().slice(0, 60) : '');
  }
  function go(msg) {
    const { take, ask } = split(), G = opt.G;
    if (ask.length && !canAsk(G)) { toast(`${G ? 'グループ用' : '個人'}の申し込みは、${reqLimit(G)}件までです。係の返事を待ってください`); return; }
    if (take.length + ask.length > room()) { toast(`${G ? '集まりで使う区域' : '個人の区域'}は${holdMax(G)}枚までです（申し込み中もふくみます）`); return; }
    reqForGroup = G; reqUse = opt.use; // applyTake（app.js）が使う
    const nos = ts => ts.map(t => t.no).join('・');
    const label = [take.length ? `区域${nos(take)}を受け取りました` : '', ask.length ? `区域${nos(ask)}を係に申し込みました` : ''].filter(Boolean).join('。');
    closeSheet(); stop(); fromList = false; showView('cards');
    if (window.reqSelSet) reqSelSet([]);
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
    const ts = sel.map(terrById).filter(t => t && !t.holder).sort(byNo); // 番号の順
    if (!ts.length) { toast('えらんだ区域は、もう貸し出されています'); sel = []; paint(); return; }
    const users = D().users.filter(u => !u.inactive).slice().sort(byKana); // 休んでいる人は出さない（カルテの［貸し出す］と同じ）
    const lead = users.filter(canGroupUser), others = users.filter(u => !canGroupUser(u));
    const u = lend.uid ? userById(lend.uid) : null, gOk = !!u && canGroupUser(u);
    if (!gOk) { lend.use = 'p'; lend.note = null; }
    // 今の枚数：監督・司会者は、個人の区域と集まりで使う区域を分けて出す（持てる枚数が別々のため）
    const opt1 = x => `<option value="${esc(x.id)}"${x.id === lend.uid ? ' selected' : ''}>${esc(x.name)}（${canGroupUser(x) ? `個人 ${heldKind(x.id, false)}枚・集まり ${heldKind(x.id, true)}枚` : `今 ${heldCount(x.id)}枚`}）</option>`;
    const useOk = !!u && (!gOk || !!lend.use);
    const capLine = g => `${g ? '集まりで使う区域' : '個人の区域'}：今 ${heldKind(u.id, g)}枚（${holdMax(g)}枚まで）`;
    const row = t => `<div class="mtrow"><span class="mtk sq" style="${colStyle(tier(t), false, !!due(t))}"><b>${esc(t.no)}</b></span><div><b>区域${esc(t.no)}</b>${nameOf(t) ? `<small>${esc(nameOf(t))}</small>` : ''}<small>${esc(stateTxt(t))}</small></div><button type="button" class="btn small" data-mtdrop="${esc(t.id)}" aria-label="区域${esc(t.no)}を外す">外す</button></div>`;
    const useBtn = (k, label) => `<button type="button" data-mtluse="${k}" aria-pressed="${lend.use === k}">${label}</button>`;
    const n = lend.note, useTxt = () => useName({ group: u.group, use: lend.use === 'all' ? 'all' : '' }); // 付箋にはじめから書いておく、何用か
    // 2枚以上は、いつもフォルダに入る（書かなければ、付箋は何用かだけ）。1枚は、付箋を書いたときだけフォルダに入る
    const many = ts.length > 1, nv = n || (many && gOk && lend.use && lend.use !== 'p' ? { id: '', d: '', t: '', n: useTxt(), cards: [] } : null);
    setSheet(headHtml(null, `えらんだ${ts.length}区域を貸し出す`, '') + `
      ${ts.map(row).join('')}
      <label class="field"><span>貸し出す人</span><select id="mtWho" class="big"><option value="">人をえらんでください</option>${lead.length ? `<optgroup label="監督・司会者">${lead.map(opt1).join('')}</optgroup>` : ''}<optgroup label="ほかの人">${others.map(opt1).join('')}</optgroup></select></label>
      ${u ? `<p class="hint">${capLine(false)}${gOk ? `<br>${capLine(true)}` : ''}</p>` : ''}
      ${gOk ? `<p class="q">使い方（${esc(u.group)}グループ）${lend.use ? '' : '：えらんでください'}</p><div class="seg mtuse" role="group" aria-label="使い方">${useBtn('p', '個人')}${useBtn('grp', 'グループ奉仕')}${useBtn('all', '全体の集まり')}</div>
        ${lend.use && lend.use !== 'p' ? `<p class="q">付箋${many ? '' : '（なくてもよい）'}</p>
          <div class="mtnote">${nv ? `<span class="foltag">${esc(window.folTag ? folTag(nv) : '')}</span>` : '<small>付箋なし</small>'}
            <button type="button" class="btn small" id="mtNote">${nv ? '書きかえる' : '書く'} ›</button>${n && !many ? '<button type="button" class="btn small" id="mtNoteX">はずす</button>' : ''}</div>
          <p class="hint">${esc(u.name)}さんの区域カードの画面に、${many ? 'この付箋のフォルダに入って届きます。' : 'ふつうのカードで届きます。付箋を書くと、フォルダに入って届きます。'}</p>` : ''}` : ''}
      <button class="btn block primary" id="mtLend"${useOk ? '' : ' disabled'}>${useOk ? `${esc(u.name)}さんに${ts.length}区域を貸し出す` : u ? '使い方をえらぶと貸し出せます' : '貸し出す'}</button>
      <button class="btn block" id="mtMap">${on ? '地図にもどる' : '一覧にもどる'}</button>`);
    const S = $('#sheet');
    $('#mtWho').onchange = e => { lend.uid = e.target.value; lend.use = ''; lend.note = null; sheetKeep = true; lendSheet(); }; // 人を変えたら、使い方はえらび直す
    $$('[data-mtluse]', S).forEach(b => { b.onclick = () => { const was = useTxt(); lend.use = b.dataset.mtluse; if (lend.use === 'p') lend.note = null; else if (n && n.n && (n.n === was || n.n.startsWith(was + '・'))) lend.note = Object.assign({}, n, { n: (useTxt() + n.n.slice(was.length)).slice(0, 40) }); // 使い方を変えたら、付箋の「何用か」も
      sheetKeep = true; lendSheet(); }; });
    $$('[data-mtdrop]', S).forEach(b => { b.onclick = () => { sel = sel.filter(x => x !== b.dataset.mtdrop); paint(); if (sel.length) { sheetKeep = true; lendSheet(); } else { closeSheet(); if (!on && admBack) admBack([]); } }; });
    if ($('#mtNote')) $('#mtNote').onclick = () => { const y = S.scrollTop; if (window.folNote) folNote({ group: u.group, init: nv, use: useTxt(), onSave: f => { lend.note = f.d || f.t || f.n ? f : null; lendSheet(); $('#sheet').scrollTop = y; }, onCancel: () => { lendSheet(); $('#sheet').scrollTop = y; } }); }; // 付箋の画面から、見ていた位置にもどる
    if ($('#mtNoteX')) $('#mtNoteX').onclick = () => { lend.note = null; sheetKeep = true; lendSheet(); };
    $('#mtMap').onclick = () => { closeSheet(); if (on) paint(); else if (admBack) admBack(sel.slice()); };
    $('#mtLend').onclick = () => doLend(ts);
  }
  async function doLend(ts) {
    const u = userById(lend.uid); if (!u) return;
    if (canGroupUser(u) && !lend.use) { toast('使い方をえらんでください'); return; }
    const g = canGroupUser(u) && lend.use !== 'p' ? u.group : null;
    const note = g ? lend.note : null;
    if (!await askOverHold(u, ts.length, !!g)) return; // 持てる枚数を超えるときは確かめる（やめたら、この画面のまま）
    closeSheet(); stop(); showView('admin'); admBack = null;
    commitIn([], `区域${ts.map(t => t.no).join('・')}を${u.name}さんに貸し出しました${note ? `（フォルダ「${window.folTag ? folTag(note) : ''}」）` : ''}`, () => {
      const now = new Date().toISOString();
      ts.forEach(t => {
        if (t.holder) return;
        t.holder = u.id; t.lentAt = now; t.helpers = []; t.firstDoneAt = null; t.firstDonePct = null; delete t.firstLow; delete t.recLess; t.awayPoolAt = null; t.poolRetId = null;
        t.group = g;
        if (g && lend.use === 'all') t.use = 'all'; else delete t.use;
        // その人がこの区域を申し込んでいたら、貸し出したことにする（「今日の対応」から消える・本人に「届きました」）
        D().requests.forEach(r => { if (!r.type && r.status === 'pending' && r.by === u.id && r.terrId === t.id) Object.assign(r, { status: 'approved', decidedAt: now, decidedBy: me().id, seen: false }); });
      });
      // 付箋を書いたとき、または集まりで使う区域を2枚以上貸し出したときは、相手のフォルダに入れて届ける（付箋なしなら、何用か。schedule.js の kakariFolderAdd）
      const cards = ts.filter(t => t.holder === u.id).map(t => t.id);
      if (g && cards.length && (note || cards.length > 1) && window.kakariFolderAdd) kakariFolderAdd(u.id, window.folNewId ? folNewId() : 'fo' + uid(), cards, false, note);
    });
  }
  // 区域係の画面の［地図でまとめて貸し出す］
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#adLendMany')) start({ lend: true }); });
  // 地図でえらんでいるあいだは、区域の中を押しても、えらぶ・外す（札が出ていない区域も）
  const _tap = window.onTerrTap;
  if (_tap) window.onTerrTap = function (t) {
    if (on && (sel.includes(t.id) || cands().some(x => x.id === t.id))) { look(t); return; }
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
.mtdtag{display:inline-block;background:#C2410C;color:#fff;border-radius:5px;padding:0 4px;font-size:11px;font-weight:700;margin-right:3px}
.mtbox{flex:1 1 100%;border:3px solid var(--terr);border-radius:12px;padding:8px 10px;display:flex;flex-direction:column;gap:6px}
.mtbox small{color:var(--ink2)}
.mtinfo{flex:1 1 100%;margin:0;background:var(--bg,#F4F1E8);border-radius:10px;padding:4px 10px;font-size:13px}
.mtinfo2{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.mtinfo2 p{margin:0;flex:1 1 140px}
.mtlook{flex:1 1 100%;border:2px dashed #17324D;border-radius:10px;padding:4px 10px 6px;background:#fff;font-size:13px}.mtlook .hint{margin:4px 0 0}
.mtlookh{margin:0 0 2px;font-size:11px;font-weight:700;color:#17324D}
.mtroom{font-weight:700;font-size:13px;color:var(--ink2);margin-left:8px}.mtroom.full{color:#C2410C}
.mtrow{display:flex;gap:10px;align-items:center;background:#fff;border:2px solid var(--line);border-radius:12px;padding:8px 10px;margin-bottom:6px}
.mtrow>div{flex:1;min-width:0;display:flex;flex-direction:column}.mtrow small{color:var(--ink2)}
.mtseg{margin-bottom:10px}
body.mtpick .terr-label{display:none}
body.mtpick path.terr-base{display:none}
body.mtpick .leaflet-tile-pane{filter:grayscale(.8) opacity(.6)}
.mtk,.mtc{position:relative;transform:translate(-50%,-50%);border:3px solid;font-family:inherit;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.05;box-shadow:0 0 0 3px rgba(255,255,255,.8),0 1px 4px #0006;cursor:pointer;pointer-events:auto;box-sizing:border-box;white-space:nowrap}
.mtk{min-width:58px;min-height:44px;border-radius:14px;padding:3px 7px}.mtk b{font-size:16px}.mtk small{font-size:11px;font-weight:700;margin-top:2px}
.mtk.dim{opacity:.45}
.mtk.sq{transform:none;min-width:52px;min-height:44px;box-shadow:none;cursor:default;flex:none}.mtk.sq b{font-size:15px}
.mtc{width:52px;height:52px;border-radius:50%}.mtc b{font-size:17px}.mtc small{font-size:10px;font-weight:700}
.mtc.cur{outline:4px solid #17324D;outline-offset:3px}
.mtdue{position:absolute;top:-9px;right:-9px;min-width:20px;height:20px;border-radius:10px;background:#C2410C;color:#fff;font-size:11px;font-style:normal;font-weight:700;display:grid;place-items:center;border:2px solid #fff;box-sizing:border-box}
.mtstar{position:absolute;top:-9px;left:-9px;width:20px;height:20px;border-radius:50%;background:#F5B700;color:#3A2A00;font-size:12px;font-style:normal;display:grid;place-items:center;border:2px solid #fff;box-sizing:border-box}
.mtdue.sm,.mtstar.sm{position:static;display:inline-grid;margin-right:3px;vertical-align:middle;border:0}
.mtlegend{flex:1 1 100%;display:flex;flex-direction:column;gap:2px;font-size:12px;background:var(--bg,#F4F1E8);border-radius:10px;padding:6px 8px}
.mtlg{display:flex;align-items:center;gap:4px 8px;flex-wrap:wrap}.mtlg>span{display:inline-flex;align-items:center;gap:3px}
.mtlg i:not(.mtdue):not(.mtstar){width:22px;height:14px;border-radius:4px;border:2px solid;display:inline-block}
.mttag{font-size:11px;font-weight:700;border-radius:6px;padding:1px 6px;background:#F3F4F6;color:#374151;white-space:nowrap}.mttag.take{background:#E3F2FD;color:#0D47A1}
#mtLend{white-space:normal}
.mtnote{display:flex;align-items:center;gap:8px;flex-wrap:wrap;background:#fff;border:2px solid var(--line);border-radius:12px;padding:8px 10px}.mtnote .btn{margin-left:auto}
.reqrow{display:flex;align-items:center;gap:8px;border-top:1px solid var(--line);padding-top:8px;margin-top:8px}.reqrow .btn{margin-left:auto}`;
  document.head.appendChild(css);
})();
