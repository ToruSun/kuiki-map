/* =========================================================
   tokubetsu.js  特別区域を、決めた件数ずつのカードに分ける

   ・コンビニ・オートロックなどの特別区域は、全域で集めると1枚に入る件数が多くなりすぎる。
     計画的に続けて回れるよう、となり合う家を「1枚あたり○件」ずつのカードに自動で分ける
     （コンビニは10件・オートロックは12件がはじめの値）。作る人は、地図で分け方と件数を見ながら、
     件数を変えたり、家をタップして別のカードに移したりできる
   ・分けたカードは、それぞれが1つの特別区域（区域番号「S1-1」「S1-2」…）。受け取り・返却・S-13 はふつうの区域と同じ
       special.ids … そのカードで回る家（線ではなく家で決める。となりのカードと重ならない）
       special.grp … 同じ条件から分けたカードの組の印　special.gn … 組の名前（例：コンビニ）
   ・特別区域で回る家は、ふつうの区域カードには「訪ねる家」として出さない（special.excl。はじめは外す）。
     係の画面の区域の一覧で、組ごとに「ふつうのカードから：外す／外さない」を切りかえられる
   ・カードに入っていない家（あとから登録した店など）は、組の画面で「近いカードに入れる」

   index.html：kyoukai.js のあとに <script src="tokubetsu.js"></script>
   ========================================================= */
(function () {
  'use strict';
  if (typeof Store === 'undefined' || typeof D !== 'function' || typeof setSheet !== 'function') return;

  const PAL = ['#C2410C', '#1D4ED8', '#047857', '#7C3AED', '#B45309', '#BE185D', '#0E7490', '#4D7C0F'];
  /* カードの分け方（sp.by）：'bld' 建物（家）の数・'room' 部屋の数。作る人がえらぶ
     はじめは、集合住宅だけなら部屋の数（建物ごとに部屋の数がちがうため。1枚40部屋くらい）。
     オートロックは住民への配慮から、1回に訪ねる建物を少なくしたいので建物の数（1枚4件まで）。ほかは建物の数（10件まで） */
  const evOnly = sp => (sp.ev === 'y' || sp.ev === 'n') && !sp.apt && !sp.lock && !(sp.kinds || []).length;
  const defBy = sp => ((sp.apt || evOnly(sp)) && !sp.lock ? 'room' : 'bld');
  const byRoom = sp => !!sp && (sp.by ? sp.by === 'room' : defBy(sp) === 'room');
  const sizeDef = sp => (byRoom(sp) ? 40 : sp.lock && !sp.apt && !(sp.kinds || []).length ? 4 : 10);
  const MIN_SIZE = 1, MAX_SIZE = 60, MAX_ROOM = 150, ROOM_STEP = 5;
  /* 分け方の切りかえ（集合住宅が入っているときだけ出す） */
  const bySeg = (room, attr) => `<div class="seg tk-by" role="group" aria-label="カードの分け方"><button type="button" ${attr}="bld" aria-pressed="${!room}">建物の数で分ける</button><button type="button" ${attr}="room" aria-pressed="${room}">部屋の数で分ける</button></div>`;
  const sizeMax = sp => (byRoom(sp) ? MAX_ROOM : MAX_SIZE);
  const sizeStep = sp => (byRoom(sp) ? ROOM_STEP : 1);
  const unitWord = sp => (byRoom(sp) ? '部屋' : '件');

  const css = document.createElement('style');
  css.textContent = `
.tk-count{background:#EEF3F8;border-radius:12px;padding:10px 12px;margin:10px 0;font-size:16px;line-height:1.5}
.tk-count b{font-size:20px}
.tk-size{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:8px 0}
.tk-size .stepper output{min-width:4.5em}
.spgrp{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;background:#F4EEFA;border:2px solid #CDB6E3;border-radius:12px;padding:8px 10px;margin:14px 0 6px}
.spgrp .stamp{background:#6A1B9A;border-color:#6A1B9A;color:#fff}
.spgrp b{font-size:16px}
.spgrp .muted{font-size:14px}
.spgrp .spx{display:flex;align-items:center;gap:6px;flex-wrap:wrap;width:100%}
.spgrp .spx > span{font-size:14px}
.spgrp .seg button{min-height:40px;padding:0 12px;font-size:15px}
.spgrp .btn.small{margin-left:auto}
.trow1 .spmeta{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;font-size:14px;color:var(--ink2);font-weight:400}
.spnew{display:flex;align-items:center;flex-wrap:wrap;gap:4px 12px;width:100%;margin:6px 0;padding:10px 12px;border:2px dashed #CDB6E3;border-radius:12px;background:#FBF8FE;color:#4A148C;font:inherit;text-align:left;min-height:56px}
.spnew .stamp{background:#6A1B9A;border-color:#6A1B9A;color:#fff}
.spnew b{font-size:16px}.spnew small{font-size:14px;color:var(--ink2)}
.spnote{background:#F4EEFA;border-left:5px solid #6A1B9A}
.tokbar .tkchips{display:flex;gap:6px;overflow-x:auto;padding:4px 0;-webkit-overflow-scrolling:touch}
.tokbar .tkchip{flex:none;min-height:42px;border-radius:21px;border:3px solid var(--line);background:#fff;padding:0 12px;font-size:15px;font-weight:700;white-space:nowrap}
.tokbar .tkchip[aria-pressed=true]{background:#FFF7E6;box-shadow:0 0 0 2px #111 inset}
.tokbar .tkstat{font-weight:700;font-size:17px}
.tokbar .tkrow{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px;align-items:center}
.tokbar .tkrow .btn{flex:1 1 auto}
.tokbar .stepper{gap:6px;margin-left:auto}
.tokbar .stepper button{width:46px;height:44px;font-size:24px}
.tokbar .stepper output.wide{min-width:5.2em;font-size:18px}
.tokbar .senhint{margin:4px 0 0;font-size:14px}
.tok-pt{width:22px;height:22px;border-radius:50%;border:2px solid #fff;color:#fff;font-weight:700;font-size:12px;display:grid;place-items:center;box-shadow:0 1px 4px #0006}
.tok-pt.sel{width:28px;height:28px;font-size:14px;outline:3px solid #111}
.tok-lbl span{display:inline-block;transform:translate(-50%,-50%);background:#fff;border:2px solid;border-radius:10px;padding:1px 8px;font-weight:700;font-size:14px;white-space:nowrap;box-shadow:0 1px 3px #0004}
`;
  document.head.appendChild(css);

  /* ---------- 集める・分ける（画面がなくても動く） ---------- */
  const fakeT = sp => ({ special: sp, lentAt: '' });
  const unitsOf = (h, sp) => targets(h).filter(u => spMatch(h, u, fakeT(sp)));
  /* 条件に合う家（区域の外の家はのぞく） */
  function matchHouses(sp) {
    const t = fakeT(sp);
    return D().houses.filter(h => h.terrId && rangeOk(sp, h) && targets(h).some(u => spMatch(h, u, t)));
  }

  /* ---------- 回る範囲（ふつうの区域でえらぶ） ----------
     special.rng … ふつうの区域の id の一覧。条件に合う家のうち、この区域に入っている家だけを集める（無ければ会衆の全体）。
     家は名指し（special.ids）で決めるので、範囲は「集めるとき」だけに使う（サーバーは変えない） */
  const rngOf = sp => (sp && Array.isArray(sp.rng) && sp.rng.length ? sp.rng.map(String) : null);
  function rangeOk(sp, h) { const r = rngOf(sp); return !r || r.includes(String(h.terrId)); }
  window.spRangeOk = rangeOk;
  const normTerrs = () => D().territories.filter(t => !isSpecial(t) && !t.dummy);
  const intNo = no => (/^\d+$/.test(String(no)) ? Number(no) : null);
  const parentNo = t => String(t.pno || String(t.no).split('-')[0]);
  /* 「1-20, 31, 5」→ 区域の id。ある区域番号そのもの（5-1 など）が先。数字の a-b は親の番号の範囲。数字だけなら枝番もふくむ */
  function parseRange(text) {
    const ts = normTerrs(), ids = new Set(), bad = [];
    String(text || '').replace(/[，、]/g, ',').split(/[,\s]+/).map(x => normNo(x)).filter(Boolean).forEach(tok => {
      const exact = ts.filter(t => normNo(t.no) === tok);
      const kids = ts.filter(t => parentNo(t) === tok && normNo(t.no) !== tok);
      if (exact.length || kids.length) { exact.concat(kids).forEach(t => ids.add(t.id)); return; }
      const m = tok.match(/^(\d+)-(\d+)$/);
      if (m) {
        const a = Math.min(Number(m[1]), Number(m[2])), b = Math.max(Number(m[1]), Number(m[2]));
        const hit = ts.filter(t => { const n = intNo(parentNo(t)); return n !== null && n >= a && n <= b; });
        if (hit.length) { hit.forEach(t => ids.add(t.id)); return; }
      }
      bad.push(tok);
    });
    return { ids: [...ids], bad };
  }
  /* 区域の id の一覧 → 「1-20, 31, 5-1」。親の番号の枝番が全部入っていれば、親の番号でまとめる（入れたときの書き方に近くなるように）。
     まとめた親の番号が3つ以上続けば「a-b」（区域の無い番号はとばして続いているとみなす。parseRange の a-b と同じ区域になる） */
  function rangeText(rng) {
    if (!rng || !rng.length) return '会衆の全体';
    const sel = new Set(rng.map(String)), byP = new Map();
    normTerrs().forEach(t => { const pn = parentNo(t); if (!byP.has(pn)) byP.set(pn, []); byP.get(pn).push(t); });
    const ps = [...byP.keys()].sort(cmpNo);
    const items = []; // { txt, full, n }
    ps.forEach(pn => {
      const ms = byP.get(pn).slice().sort(byNo), on = ms.filter(t => sel.has(t.id));
      if (!on.length) { items.push(null); return; }
      if (on.length === ms.length) items.push({ txt: pn, full: true, n: intNo(pn) });
      else { items.push(null); on.forEach(t => items.push({ txt: String(t.no), full: false, n: null })); items.push(null); }
    });
    const parts = [];
    let run = [];
    const flush = () => {
      if (run.length >= 3) parts.push(`${run[0].txt}-${run[run.length - 1].txt}`);
      else run.forEach(x => parts.push(x.txt));
      run = [];
    };
    items.forEach(x => {
      if (x && x.full && x.n !== null) { run.push(x); return; }
      flush();
      if (x) parts.push(x.txt);
    });
    flush();
    const n = rng.filter(id => terrById(id)).length;
    return parts.join(', ') + `（${n}区域）`;
  }
  window.spRangeText = sp => rangeText(rngOf(sp));
  /* 回る範囲をえらぶ画面。done(rng)：rng は区域の id の一覧（空＝全体） */
  let RG = null;
  function openRange(cur, title, done, back) {
    if (!RG || RG.done !== done) RG = { sel: new Set((cur || []).map(String)), done, back, title, text: null, from: currentView, peek: false };
    const ts = [...RG.sel].map(id => terrById(id)).filter(Boolean);
    const txt = RG.text !== null ? RG.text : rangeText([...RG.sel]).replace(/（\d+区域）$/, '').replace('会衆の全体', '');
    setSheet(headHtml(null, '回る範囲', esc(title || '')) + `
      <p class="hint">条件に合う家のうち、えらんだ区域に入っている家だけを集めます。えらばないときは、会衆の全体です。</p>
      <label class="field">区域番号 <input type="text" id="rgText" value="${esc(txt)}" placeholder="例：1-20, 31, 35" autocomplete="off" inputmode="text"><small class="hint">「1-20」は1〜20番。「5」と入れると、5-1・5-2 などの枝番も入ります。</small></label>
      <button class="btn block" id="rgApply">この番号にする</button>
      <button class="btn block primary" id="rgMap">地図で区域を押してえらぶ</button>
      <button class="btn block" id="rgPeek">${RG.peek ? '地図を閉じる（もとの画面へ）' : '地図で区域番号を見る（この画面はそのまま）'}</button>
      <div class="tk-count"><b>${ts.length ? `えらんだ区域：${ts.length}` : '会衆の全体'}</b>${ts.length ? `<br><span class="muted">${esc(rangeText([...RG.sel]))}</span>` : ''}</div>
      <button class="btn primary block" id="rgOk">この範囲にする</button>
      ${ts.length ? '<button class="btn block" id="rgAll">全体にもどす（範囲を決めない）</button>' : ''}
      <button class="btn block" id="rgBack">やめる</button>`);
    const S = $('#sheet');
    // この画面は、外側をさわっても閉じない（うしろの地図を動かして区域番号を調べられるように）。暗いおおいも出さない
    $('#backdrop').hidden = true;
    document.body.classList.toggle('rgpeek', !!RG.peek);
    const finish = () => { // 閉じる・決める・やめる：地図を見ていたら、もとの画面にもどす
      const o = RG; document.body.classList.remove('rgpeek');
      if (o && o.peek) { if (mode === 'tok' && !o.onMap) setMode('normal'); showView(o.from || 'admin'); }
      return o;
    };
    $$('[data-close]', S).forEach(b => { b.onclick = () => { finish(); RG = null; closeSheet(); }; });
    const again = () => { sheetKeep = true; openRange(null, RG.title, RG.done, RG.back); };
    $('#rgPeek', S).onclick = () => {
      RG.peek = !RG.peek;
      if (RG.peek) {
        try { firstMapShow = false; } catch (e) { /* 何もしない */ }
        showView('map'); setMode('tok'); // 家の印は出さない（押しても家の画面が開かないように）。区域の線と番号だけ
        const pts = normTerrs().filter(t => okPoly(t.polygon)).flatMap(t => t.polygon);
        setTimeout(() => { // 下の画面に隠れない所に、全部の区域が入るように
          map.invalidateSize();
          const sh = $('#sheet'), hb = sh && !sh.hidden ? sh.offsetHeight : 0;
          if (pts.length) map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [16, 16], paddingBottomRight: [16, hb + 16] });
        }, 120);
      } else { if (mode === 'tok') setMode('normal'); showView(RG.from || 'admin'); }
      again();
    };
    const apply = () => {
      const v = $('#rgText', S).value; RG.text = v;
      const r = parseRange(v);
      if (r.bad.length) { toast(`見つからない区域番号があります：${r.bad.slice(0, 5).join('、')}`); return false; }
      RG.sel = new Set(r.ids); RG.text = null; return true;
    };
    $('#rgApply', S).onclick = () => { if (apply()) again(); };
    $('#rgMap', S).onclick = () => { const v = $('#rgText', S).value.trim(); if (v && !apply()) return; document.body.classList.remove('rgpeek'); RG.peek = false; startRangeMap(); };
    $('#rgOk', S).onclick = () => {
      const v = $('#rgText', S).value.trim(), cur0 = rangeText([...RG.sel]).replace(/（\d+区域）$/, '').replace('会衆の全体', '');
      if (v !== cur0 && !apply()) return;
      const o = finish(); RG = null; o.done([...o.sel]);
    };
    if ($('#rgAll', S)) $('#rgAll', S).onclick = () => { RG.sel = new Set(); RG.text = ''; again(); };
    $('#rgBack', S).onclick = () => { const b = finish().back; RG = null; if (b) b(); else closeSheet(); };
  }
  let rgLay = null;
  function startRangeMap() {
    if (!RG) return;
    closeSheet();
    if (!$('#rgBar')) {
      const bar = document.createElement('div');
      bar.className = 'modebar senbar tokbar'; bar.id = 'rgBar'; bar.hidden = true;
      bar.innerHTML = '<div class="barhead"><p><b>回る範囲：区域を押してえらぶ</b></p><button class="foldbtn" id="rgEnd">やめる</button></div><div id="rgBody"></div>';
      const d = $('#drawBar'); d.parentNode.insertBefore(bar, d.nextSibling);
      $('#rgEnd').onclick = () => endRangeMap(false);
      bar.addEventListener('click', e => { if (e.target.closest('[data-rg="ok"]')) endRangeMap(true); else if (e.target.closest('[data-rg="clear"]')) { RG.sel.clear(); paintRangeMap(); } });
    }
    try { firstMapShow = false; zoomHintShown = true; } catch (e) { /* 何もしない */ }
    showView('map');
    if (!rgLay) rgLay = L.layerGroup().addTo(map);
    setMode('tok');
    RG.onMap = true;
    $('#rgBar').hidden = false;
    paintRangeMap();
    const pts = normTerrs().filter(t => okPoly(t.polygon)).flatMap(t => t.polygon);
    setTimeout(() => { map.invalidateSize(); if (pts.length) map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [16, ($('#rgBar').offsetHeight || 0) + 20], paddingBottomRight: [16, 30] }); }, 80);
  }
  function paintRangeMap() {
    if (!RG || !rgLay) return;
    $('#rgBody').innerHTML = `<div class="tkrow"><span class="tkstat">えらんだ区域 ${RG.sel.size}</span></div>
      <p class="senhint">区域を押すと、入れる（色つき）・外す が切りかわります。</p>
      <div class="tkrow"><button type="button" class="btn small primary" data-rg="ok">これでよい</button><button type="button" class="btn small" data-rg="clear">全部外す</button></div>`;
    rgLay.clearLayers();
    normTerrs().filter(t => okPoly(t.polygon)).forEach(t => {
      const on = RG.sel.has(t.id), col = on ? '#6A1B9A' : '#7C8A85';
      L.polygon(t.polygon, { color: col, weight: on ? 3 : 1.5, fillColor: col, fillOpacity: on ? 0.35 : 0.05, bubblingMouseEvents: false })
        .on('click', () => { if (on) RG.sel.delete(t.id); else RG.sel.add(t.id); paintRangeMap(); }).addTo(rgLay);
    });
  }
  function endRangeMap(keep) {
    if (rgLay) rgLay.clearLayers();
    if ($('#rgBar')) $('#rgBar').hidden = true;
    if (RG) RG.onMap = false;
    if (mode === 'tok') setMode('normal');
    showView((RG && RG.from) || 'admin');
    if (RG) { RG.text = null; const o = RG; if (!keep) { RG = null; if (o.back) setTimeout(o.back, 60); return; } setTimeout(() => openRange(null, o.title, o.done, o.back), 60); }
  }
  /* 範囲を変えたとき：範囲の外に出る建物を外し（確かめてから）、範囲に入った条件に合う建物を入れる。cards は同じ組のカード */
  async function applyRange(cards, rng, after) {
    const sp0 = Object.assign({}, spOf(cards[0]), { rng: rng.length ? rng : undefined, ids: undefined });
    const inR = h => !rng.length || rng.includes(String(h.terrId));
    const own = new Set(cards.map(t => t.id));
    const others = D().territories.filter(t => isSpecial(t) && lendMode(t) !== 'stop' && !own.has(t.id));
    const cur = new Set(cards.flatMap(t => housesOf(t.id).map(h => h.id)));
    const lentIds = new Set(cards.filter(t => t.holder).flatMap(t => housesOf(t.id).map(h => h.id)));
    const out = [...cur].map(id => HID.get(id)).filter(h => h && !inR(h) && !lentIds.has(h.id));
    const add = matchHouses(sp0).filter(h => !cur.has(h.id) && !others.some(t => inSpecial(h, t)));
    if (out.length && !await ask(`範囲の外になる建物が ${out.length}件あります。この特別区域から外します（家と訪問の記録は消えません。ふつうの区域カードで回る家にもどります）。よろしいですか？${lentIds.size ? '\n貸出中のカードの建物は、返されるまでそのままです。' : ''}`, { ok: '外す' })) { if (after) after(); return; }
    const outIds = new Set(out.map(h => h.id));
    commit(`回る範囲を「${rangeText(rng)}」にしました${out.length ? `（外した建物 ${out.length}件）` : ''}${add.length ? `（入れた建物 ${add.length}件）` : ''}`, () => {
      const xs = cards.map(t => terrById(t.id)).filter(Boolean);
      xs.forEach(x => {
        const sp = Object.assign({}, x.special);
        if (rng.length) sp.rng = rng.slice(); else delete sp.rng;
        if (!Array.isArray(sp.ids) || !sp.ids.length) sp.ids = housesOf(x.id).map(h => h.id); // 線で集めていたカードも、家の名指しにする
        if (!x.holder) sp.ids = sp.ids.filter(id => !outIds.has(String(id)));
        x.special = sp;
      });
      // 入れる建物：いちばん近い（貸出中でない）カードへ
      const free = xs.filter(x => !x.holder);
      add.forEach(h => {
        let best = null, bd = Infinity;
        free.forEach(x => { const hs = (x.special.ids || []).map(id => HID.get(id)).filter(Boolean); const c = hs.length ? [hs.reduce((a, q) => a + q.lat, 0) / hs.length, hs.reduce((a, q) => a + q.lng, 0) / hs.length] : center(x.polygon); const d = distM(c, [h.lat, h.lng]); if (d < bd) { bd = d; best = x; } });
        if (best) best.special.ids = best.special.ids.concat(h.id);
      });
      xs.forEach(x => { if (x.special.ids && x.special.ids.length) x.polygon = hullOf(x.special.ids); });
    });
    if (after) after();
  }
  window.spRange = { open: openRange, apply: applyRange, text: rangeText, of: rngOf, busy: () => !!document.querySelector('#sheet:not([hidden]) #rgText') };
  const rgCss = document.createElement('style');
  rgCss.textContent = 'body.rgpeek #sheet:has(#rgText){max-height:46vh;max-height:46dvh}'; // 地図で区域番号を見ているあいだは、画面を低くして地図を見せる
  document.head.appendChild(rgCss);
  // 下にスワイプして閉じたときも、地図を見ていたら元にもどす
  const _closeSheet = window.closeSheet;
  window.closeSheet = function () {
    const busy = window.spRange.busy(), o = RG;
    const r = _closeSheet.apply(this, arguments);
    if (busy && o && !o.onMap) {
      document.body.classList.remove('rgpeek');
      if (o.peek) { if (mode === 'tok') setMode('normal'); showView(o.from || 'admin'); }
      RG = null;
    }
    return r;
  };
  /* 緯度経度をメートルの平面に（この範囲では十分な近似） */
  function proj(hs, wf) {
    if (!hs.length) return [];
    const la0 = hs.reduce((s, h) => s + h.lat, 0) / hs.length, k = Math.cos(la0 * Math.PI / 180);
    return hs.map(h => ({ id: h.id, x: h.lng * 111320 * k, y: h.lat * 110540, w: wf ? Math.max(1, wf(h)) : 1 }));
  }
  /* となり合う家を size 件ずつ（1枚あたり size 件まで）に分ける。
     ①端の家から近い順に集める ②2つのカードの家を入れかえて、まとまりがよくなるなら入れかえる（件数は変わらない） */
  function cluster(P, size) {
    const N = P.length;
    if (!N) return [];
    if (P.some(p => p.w > 1)) return clusterW(P, size);
    const n = Math.max(1, Math.ceil(N / Math.max(1, size)));
    const base = Math.floor(N / n), extra = N % n;
    const cap = g => base + (g < extra ? 1 : 0);
    const left = new Set(P.map((_, i) => i)), groups = [];
    const d2 = (a, x, y) => (a.x - x) * (a.x - x) + (a.y - y) * (a.y - y);
    for (let g = 0; g < n && left.size; g++) {
      let cx = 0, cy = 0;
      left.forEach(i => { cx += P[i].x; cy += P[i].y; });
      cx /= left.size; cy /= left.size;
      let seed = -1, far = -1;
      left.forEach(i => { const d = d2(P[i], cx, cy); if (d > far) { far = d; seed = i; } });
      const grp = [seed]; left.delete(seed);
      let gx = P[seed].x, gy = P[seed].y;
      while (grp.length < cap(g) && left.size) {
        let pick = -1, bd = Infinity;
        left.forEach(i => { const d = d2(P[i], gx, gy); if (d < bd) { bd = d; pick = i; } });
        grp.push(pick); left.delete(pick);
        gx += (P[pick].x - gx) / grp.length; gy += (P[pick].y - gy) / grp.length;
      }
      groups.push(grp);
    }
    if (left.size) groups[groups.length - 1].push(...left);
    // 入れかえてまとまりをよくする（時間の上限つき）
    const cent = g => { let x = 0, y = 0; g.forEach(i => { x += P[i].x; y += P[i].y; }); return { x: x / g.length, y: y / g.length }; };
    const t0 = Date.now();
    for (let it = 0; it < 40 && Date.now() - t0 < 600; it++) {
      let moved = false;
      const C = groups.map(cent);
      for (let a = 0; a < groups.length; a++) {
        for (let b = a + 1; b < groups.length; b++) {
          const ga = groups[a], gb = groups[b];
          for (let ia = 0; ia < ga.length; ia++) {
            for (let ib = 0; ib < gb.length; ib++) {
              const i = ga[ia], j = gb[ib];
              const cur = d2(P[i], C[a].x, C[a].y) + d2(P[j], C[b].x, C[b].y);
              const sw = d2(P[i], C[b].x, C[b].y) + d2(P[j], C[a].x, C[a].y);
              if (sw + 1 < cur) { ga[ia] = j; gb[ib] = i; C[a] = cent(ga); C[b] = cent(gb); moved = true; }
            }
          }
        }
      }
      if (!moved) break;
    }
    // 北から南へ、同じくらいの高さなら西から東へ、番号を付ける（およそ1km ごとの帯）
    const C = groups.map(cent);
    return groups.map((g, i) => ({ g, c: C[i] })).sort((a, b) => Math.round(-a.c.y / 1000) - Math.round(-b.c.y / 1000) || a.c.x - b.c.x).map(x => x.g.map(i => P[i].id));
  }
  /* 部屋の数（重み）で分ける：1枚あたり size 部屋くらいになるよう、近い建物から集める。
     部屋の多い建物は、それだけで1枚になることがある。入れかえは、部屋の数が同じ建物どうしだけ（合計を変えない） */
  function clusterW(P, size) {
    const W = P.reduce((a, p) => a + p.w, 0);
    const n = Math.max(1, Math.ceil(W / Math.max(1, size))), target = W / n;
    const left = new Set(P.map((_, i) => i)), groups = [];
    const d2 = (a, x, y) => (a.x - x) * (a.x - x) + (a.y - y) * (a.y - y);
    while (left.size) {
      let cx = 0, cy = 0;
      left.forEach(i => { cx += P[i].x; cy += P[i].y; });
      cx /= left.size; cy /= left.size;
      let seed = -1, far = -1;
      left.forEach(i => { const d = d2(P[i], cx, cy); if (d > far) { far = d; seed = i; } });
      const grp = [seed]; left.delete(seed);
      let sum = P[seed].w, gx = P[seed].x, gy = P[seed].y;
      while (sum < target && left.size) {
        let pick = -1, bd = Infinity;
        left.forEach(i => { const d = d2(P[i], gx, gy); if (d < bd) { bd = d; pick = i; } });
        if (sum + P[pick].w > Math.max(target * 1.15, size)) break; // 入れると大きくなりすぎる
        grp.push(pick); left.delete(pick); sum += P[pick].w;
        gx += (P[pick].x - gx) / grp.length; gy += (P[pick].y - gy) / grp.length;
      }
      groups.push(grp);
    }
    // 小さすぎるカード（目安の3分の1未満）は、いちばん近いカードにまとめる（大きくなりすぎない範囲で）
    const cent = g => { let x = 0, y = 0; g.forEach(i => { x += P[i].x; y += P[i].y; }); return { x: x / g.length, y: y / g.length }; };
    const wsum = g => g.reduce((a, i) => a + P[i].w, 0);
    for (let k = groups.length - 1; k >= 0 && groups.length > 1; k--) {
      const g = groups[k]; if (wsum(g) >= target / 3) continue;
      const c = cent(g);
      let best = -1, bd = Infinity;
      groups.forEach((o, j) => { if (j === k || wsum(o) + wsum(g) > size * 1.25) return; const cc = cent(o); const d = (cc.x - c.x) ** 2 + (cc.y - c.y) ** 2; if (d < bd) { bd = d; best = j; } });
      if (best >= 0) { groups[best].push(...g); groups.splice(k, 1); }
    }
    const t0 = Date.now();
    for (let it = 0; it < 30 && Date.now() - t0 < 600; it++) {
      let moved = false;
      const C = groups.map(cent);
      for (let a = 0; a < groups.length; a++) {
        for (let b = a + 1; b < groups.length; b++) {
          const ga = groups[a], gb = groups[b];
          for (let ia = 0; ia < ga.length; ia++) {
            for (let ib = 0; ib < gb.length; ib++) {
              const i = ga[ia], j = gb[ib];
              if (P[i].w !== P[j].w) continue;
              const cur = d2(P[i], C[a].x, C[a].y) + d2(P[j], C[b].x, C[b].y);
              const sw = d2(P[i], C[b].x, C[b].y) + d2(P[j], C[a].x, C[a].y);
              if (sw + 1 < cur) { ga[ia] = j; gb[ib] = i; C[a] = cent(ga); C[b] = cent(gb); moved = true; }
            }
          }
        }
      }
      if (!moved) break;
    }
    const C = groups.map(cent);
    return groups.map((g, i) => ({ g, c: C[i] })).sort((a, b) => Math.round(-a.c.y / 1000) - Math.round(-b.c.y / 1000) || a.c.x - b.c.x).map(x => x.g.map(i => P[i].id));
  }
  window.TokubetsuCore = { cluster, proj };

  /* ---------- 組（同じ条件から分けたカード） ---------- */
  const grpOf = t => (spOf(t).grp || '');
  const cardsOfGrp = g => D().territories.filter(t => isSpecial(t) && grpOf(t) === g).sort(byNo);
  const grpName = t => spOf(t).gn || t.name || specialKindsText(t);
  const nextPrefix = () => { for (let i = 1; i < 100; i++) { const p = 'S' + i; if (!D().territories.some(x => x.no === p || String(x.no).startsWith(p + '-'))) return p; } return 'S' + Date.now().toString(36).slice(-3); };
  const prefixOf = cards => { const m = cards.length ? String(cards[0].no).match(/^(.*)-\d+$/) : null; return m ? m[1] : (cards[0] ? cards[0].no : nextPrefix()); };
  const unitsCount = (ids, sp) => ids.reduce((a, id) => { const h = HID.get(id); return a + (h ? unitsOf(h, sp).length : 0); }, 0);
  const sizeLine = gs => { const c = new Map(); gs.forEach(g => c.set(g.length, (c.get(g.length) || 0) + 1)); return [...c.entries()].sort((a, b) => b[0] - a[0]).map(([k, n]) => `${k}件${n > 1 ? `×${n}` : ''}`).join('・'); };

  /* ---------- 特別区域をつくる・直す（係の画面の「特別区域をつくる」と、区域の一覧の「条件を変える」） ---------- */
  const _openSpecialSheet = window.openSpecialSheet;
  /* ほかの特別区域にも入っている家（例：集合住宅をえらぶと、オートロックの特別区域の建物も入る）。同じ家を2つのカードで訪ねないように */
  const otherSp = () => D().territories.filter(t => isSpecial(t) && lendMode(t) !== 'stop'); // 止めている（貸出中止の）特別区域の家は、重なりに数えない
  const overlapOf = hs => { const os = otherSp(); return os.length ? hs.filter(h => os.some(t => inSpecial(h, t))) : []; };
  const F = { noDup: true, name: '', autoName: '', prefix: '', kinds: [], tags: [], lock: false, unmet: false, apt: false, ev: '', by: '', excl: true, size: 10, sizeSet: false, open: false, rng: [] };
  const spFromF = () => { const sp = spPickData(F); sp.by = F.by || defBy(sp); if (F.rng && F.rng.length) sp.rng = F.rng.slice(); return sp; };
  function openCreate(reset) {
    if (!isAdmin()) return;
    if (reset) Object.assign(F, { noDup: true, name: '', autoName: '', prefix: nextPrefix(), kinds: [], tags: [], lock: false, unmet: false, apt: false, ev: '', by: '', excl: true, size: 10, sizeSet: false, open: false, rng: [] });
    const OPEN = !!window.DS && F.open; // だれでも回れる区域（daredemo.js）：カードに分けない・受け取らない
    const sp = spFromF();
    const ok = spPickOk(F);
    if (!F.sizeSet) F.size = sizeDef(sp);
    F.size = Math.max(MIN_SIZE, Math.min(F.size, sizeMax(sp)));
    const all0 = ok ? matchHouses(sp) : [], dup = overlapOf(all0), dupIds = new Set(dup.map(h => h.id));
    const hs = F.noDup && dup.length ? all0.filter(h => !dupIds.has(h.id)) : all0, nU = hs.reduce((a, h) => a + unitsOf(h, sp).length, 0);
    const room = byRoom(sp), hasApt = hs.some(h => h.type === 'apt');
    const nC = hs.length ? Math.ceil((room ? nU : hs.length) / F.size) : 0; // 部屋で分けるときは、およその枚数
    setSheet(headHtml(null, '特別区域をつくる', 'コンビニ・オートロックなどを集めたカード') + `
      <p class="hint">えらんだ種別の家だけを全域から集めて、となり合う家を、決めた数ずつのカードに分けます。分け方は、次の画面の地図で確かめられます。</p>
      <label class="field">名前 <input type="text" id="spName" maxlength="20" value="${esc(F.name)}" placeholder="例：コンビニ・オートロック"></label>
      <label class="field">${OPEN ? '区域番号' : '区域番号のはじめ'} <input type="text" id="spNo" maxlength="8" value="${esc(F.prefix)}" autocomplete="off"><small class="hint">${OPEN ? `区域番号は「${esc(F.prefix || 'S1')}」になります` : `カードの番号は「${esc(F.prefix || 'S1')}-1」「${esc(F.prefix || 'S1')}-2」…になります`}</small></label>
      ${window.DS ? `<label class="check"><input type="checkbox" id="spOpen"${OPEN ? ' checked' : ''}>だれでも回れる区域にする（受け取らない・カードに分けない）</label>
      <p class="hint">オートロックやえらんだ集合住宅を、いろいろな人が、いろいろな時間に少しずつ回れるようにします。前に訪ねてからどれくらいたったかが、色で分かります。S-13 には出ません。</p>` : ''}
      ${spPickHtml(F)}
      <p class="q">回る範囲</p>
      <div class="tkrow spx"><span>${esc(rangeText(F.rng))}</span><button type="button" class="btn small" id="spRng">変える</button></div>
      ${dup.length ? `<div class="notice warn">ほかの特別区域にも入っている家が ${dup.length}件あります。<label class="check"><input type="checkbox" id="spNoDup"${F.noDup ? ' checked' : ''}>その家は入れない（同じ家を2つのカードで訪ねないように）</label></div>` : ''}
      <div class="tk-count">${ok ? `<b>${nU !== hs.length ? `合う家：${hs.length}件（部屋をふくめ ${nU}）` : `合う家：${hs.length}件`}</b>` : '種別かタグをえらぶと、合う家の数が出ます'}</div>
      ${ok && hs.length && !OPEN ? `${hasApt ? bySeg(room, 'data-tkby') + `<p class="hint">${room ? '部屋の数で分けると、部屋の多い建物は1枚に1棟だけになることがあります。' : '建物の数で分けると、1回に訪ねる建物の数をおさえられます（オートロックなど、住民への配慮が必要なとき）。'}</p>` : ''}
        <div class="tk-size"><span>1枚あたり</span><div class="stepper"><button type="button" data-tksz="-1" aria-label="${unitWord(sp)}の数を減らす">−</button><output class="wide">${F.size}${unitWord(sp)}${room ? 'くらい' : 'まで'}</output><button type="button" data-tksz="1" aria-label="${unitWord(sp)}の数を増やす">＋</button></div>
        <b>→ ${room ? '約' : ''}${nC}枚</b></div>` : ''}
      ${OPEN ? `${F.unmet ? '<p class="hint">だれでも回れる区域では「一度も会えていない家だけ」は使いません（会えた部屋も、前に訪ねてからの時間で見せるため）。</p>' : ''}
      <p class="hint">この家は、ふつうの区域カードから外します（2回訪ねないように）。建物は、次の画面の地図で入れたり外したりできます。</p>
      <button class="btn primary block" id="spOpenGo"${ok && hs.length ? '' : ' disabled'}>だれでも回れる区域をつくる</button>` : `
      <label class="check"><input type="checkbox" id="spExcl"${F.excl && !F.unmet ? ' checked' : ''}${F.unmet ? ' disabled' : ''}>この家を、ふつうの区域カードから外す（2回訪ねないように）</label>
      ${F.unmet ? '<p class="hint">「一度も会えていない家だけ」の特別区域は、ふつうの区域カードからは外しません（会えると対象が変わるため）。</p>' : ''}
      <button class="btn primary block" id="spGo"${ok && hs.length ? '' : ' disabled'}>地図で分け方を見る</button>
      <button class="btn block" id="spOne"${ok && hs.length ? '' : ' disabled'}>分けずに1枚のカードにする</button>`}
      <button class="btn block" data-close>やめる</button>`);
    const S = $('#sheet');
    const keep = () => { F.name = $('#spName').value.trim(); F.prefix = normNo($('#spNo').value); const ex = $('#spExcl'); if (ex && !ex.disabled) F.excl = ex.checked; };
    spPickBind(S, F, () => {
      keep();
      if (!F.apt && !F.lock) F.by = ''; // 集合住宅がなくなったら、分け方もはじめにもどす
      if (!F.by) F.sizeSet = false;     // 分け方を自分でえらんでいなければ、種別に合う大きさにもどす
      const auto = specialKindsText({ special: spPickData(F) });
      if (!F.name || F.name === F.autoName) { F.name = auto.slice(0, 20); F.autoName = F.name; }
      sheetKeep = true; openCreate();
    });
    if ($('#spNoDup', S)) $('#spNoDup', S).onchange = e => { keep(); F.noDup = e.target.checked; sheetKeep = true; openCreate(); };
    $$('[data-tkby]', S).forEach(b => b.onclick = () => { keep(); if (F.by === b.dataset.tkby || (!F.by && defBy(spFromF()) === b.dataset.tkby)) return; F.by = b.dataset.tkby; F.sizeSet = false; sheetKeep = true; openCreate(); });
    $$('[data-tksz]', S).forEach(b => b.onclick = () => { keep(); const sp0 = spFromF(); F.size = Math.max(MIN_SIZE, Math.min(sizeMax(sp0), F.size + Number(b.dataset.tksz) * sizeStep(sp0))); F.sizeSet = true; sheetKeep = true; openCreate(); });
    const check = () => {
      keep();
      if (!F.prefix || !NO_RE.test(F.prefix)) { toast('区域番号のはじめは、英数字で入れてください（例：S1）'); return false; }
      if (D().territories.some(x => x.no === F.prefix || String(x.no).startsWith(F.prefix + '-'))) { toast(`「${F.prefix}」ではじまる区域が、もうあります`); return false; }
      return true;
    };
    $('#spRng', S).onclick = () => { keep(); openRange(F.rng, '特別区域をつくる', r => { F.rng = r; openCreate(); }, () => openCreate()); };
    if ($('#spOpen', S)) $('#spOpen', S).onchange = e => { keep(); F.open = e.target.checked; sheetKeep = true; openCreate(); };
    if ($('#spOpenGo', S)) $('#spOpenGo', S).onclick = () => {
      if (!check()) return;
      const sp2 = Object.assign(spFromF(), { excl: true });
      delete sp2.unmet;
      const ids = pickIds(sp2);
      if (!ids.length) { toast('入れられる建物がありません'); return; }
      closeSheet();
      window.DS.create({ sp: sp2, ids, no: F.prefix, name: (F.name || specialKindsText({ special: sp2 })).slice(0, 30) });
    };
    if ($('#spGo', S)) $('#spGo', S).onclick = () => {
      if (!check()) return;
      const sp2 = Object.assign(spFromF(), { excl: F.unmet ? false : F.excl });
      startSplit({ sp: sp2, name: F.name || specialKindsText({ special: sp2 }), prefix: F.prefix, size: F.size, hs: pickIds(sp2), back: () => openCreate() });
    };
    if ($('#spOne', S)) $('#spOne', S).onclick = () => {
      if (!check()) return;
      const sp2 = Object.assign(spFromF(), { excl: F.unmet ? false : F.excl });
      const name = (F.name || specialKindsText({ special: sp2 })).slice(0, 30), no = F.prefix;
      const pts = polyTerrs().flatMap(x => x.polygon.map(v => [v[0], v[1], 1]));
      const all = pts.length ? pts : D().houses.map(h => [h.lat, h.lng]);
      closeSheet();
      // ほかの特別区域の家をのぞくときは、家を名指しした1枚のカードにする（線では分けられないため）
      const ids = pickIds(sp2), hasDup = ids.length !== matchHouses(sp2).length || !!rngOf(sp2); // 範囲を決めたときも、家を名指しする
      commit(`特別区域 ${no}（${name}）をつくりました`, () => {
        if (hasDup) D().territories.push({ id: 't' + uid(), no, name, polygon: hullOf(ids), special: Object.assign({}, sp2, { ids }), holder: null, lentAt: null, lend: 'auto' });
        else D().territories.push({ id: 't' + uid(), no, name, polygon: xlHull(all, 120), special: sp2, holder: null, lentAt: null, lend: 'auto' });
      });
    };
    function pickIds(sp2) {
      const all = matchHouses(sp2);
      if (!F.noDup) return all.map(h => h.id);
      const d = new Set(overlapOf(all).map(h => h.id));
      return all.filter(h => !d.has(h.id)).map(h => h.id);
    }
  }

  /* 組（または分けていない特別区域）の画面 */
  /* 特別区域の名前と番号を、まとめて変える。カードに分けたものは、番号の頭（S1-2 の S1）と見出しの名前を全部のカードで変える。
     カードの名前が「見出しの名前 番号のうしろ」のままなら、それも新しい名前に合わせる（自分で直した名前はそのまま） */
  function openGroupName(tid, back) {
    const t0 = terrById(tid); if (!t0 || !isAdmin()) return;
    const g = grpOf(t0), cards = g ? cardsOfGrp(g) : [t0];
    const oldName = grpName(t0), oldPre = g ? prefixOf(cards) : String(t0.no);
    setSheet(headHtml(null, '名前と番号を変える', `特別区域 ${esc(oldPre)}：${esc(oldName)}`) + `
      <label class="field"><span>名前</span><input type="text" id="tgnName" maxlength="20" value="${esc(oldName)}" placeholder="例：コンビニ・オートロック"></label>
      <label class="field"><span>${g ? '区域番号のはじめ' : '区域番号'}</span><input type="text" id="tgnNo" maxlength="8" value="${esc(oldPre)}" autocomplete="off">
        <small class="hint" id="tgnHint"></small></label>
      <p class="hint">${g ? `${cards.length}枚のカードの番号と名前を、まとめて変えます。` : ''}区域の線・家・訪問の記録・S-13 の記録は変わりません。貸し出し中のカードも、新しい番号になります。直したあとの「取り消す」で戻せます。</p>
      <button class="btn primary block" id="tgnSave">保存する</button>
      <button class="btn block" id="tgnBack">やめる</button>`);
    const S = $('#sheet');
    const sufOf = t => { const s = String(t.no); return s.indexOf(oldPre + '-') === 0 ? s.slice(oldPre.length + 1) : s.split('-').pop(); };
    const plan = (pre) => cards.map(t => ({ t, no: g ? `${pre}-${sufOf(t)}` : pre }));
    const hint = () => {
      const pre = normNo($('#tgnNo', S).value);
      $('#tgnHint', S).textContent = g ? `カードの番号は「${plan(pre || oldPre).slice(0, 3).map(x => x.no).join('」「')}」${cards.length > 3 ? '…' : ''}になります` : '';
    };
    hint();
    $('#tgnNo', S).oninput = hint;
    $('#tgnBack', S).onclick = back;
    $('#tgnSave', S).onclick = () => {
      const name = $('#tgnName', S).value.trim().slice(0, 20), pre = normNo($('#tgnNo', S).value);
      if (!name) { toast('名前を入れてください'); return; }
      if (!(g ? /^[0-9A-Za-z]+$/ : NO_RE).test(pre)) { toast(g ? '番号のはじめは、英数字だけで入れてください（例：S1）' : '区域番号は「S1」「53-1」のように入力してください'); return; }
      const pl = plan(pre), own = new Set(cards.map(t => t.id));
      const clash = pl.find(x => D().territories.some(t => !own.has(t.id) && String(t.no) === x.no));
      if (clash) { toast(`区域${clash.no}はすでにあります。ほかの番号にしてください`); return; }
      if (new Set(pl.map(x => x.no)).size < pl.length) { toast('カードの番号が重なります。ほかの番号にしてください'); return; }
      if (name === oldName && pre === oldPre) { back(); return; }
      commit(`特別区域「${name}」の名前と番号を変えました`, () => {
        pl.forEach(x => {
          const t = terrById(x.t.id); if (!t) return;
          const suf = g ? sufOf(t) : '';
          if (g) {
            if (!t.name || t.name === `${oldName} ${suf}` || t.name === `${oldName} ${String(t.no).split('-').pop()}`) t.name = `${name} ${suf}`;
            t.special = Object.assign({}, t.special, { gn: name });
          } else {
            t.name = name;
            if (t.special && t.special.gn) t.special = Object.assign({}, t.special, { gn: name });
          }
          t.no = x.no;
        });
      });
      back();
    };
  }
  /* 集める種別・タグを変える（カードに分けたもの・分けていないもの・だれでも回れる区域で共通）。
     一覧（special.ids）を持つ区域は、一覧はそのまま：合わなくなった家は区域に出なくなり、新しく合う家は区域の画面の「入っていない家」から入れる */
  const PICK_KEYS = ['kinds', 'apt', 'lock', 'ev', 'unmet', 'tags'];
  const condInfo = (t, data, open) => {
    const s = Object.assign({}, spOf(t)); PICK_KEYS.forEach(k => delete s[k]); Object.assign(s, data);
    if (open) delete s.unmet;
    return Object.assign({}, t, { special: s });
  };
  const countIn = t => { const ids = spIds(t); return (ids ? [...ids].map(id => houseById(id)).filter(Boolean) : D().houses).filter(h => inSpecial(h, t)).length; };
  function openCond(tids, back, st) {
    const cards = tids.map(terrById).filter(Boolean); if (!cards.length || !isAdmin()) return;
    const t0 = cards[0], sp0 = spOf(t0), open = !!(window.DS && window.DS.isOpen(t0));
    if (!st) {
      st = { kinds: (sp0.kinds || []).slice(), apt: !!sp0.apt, lock: !!sp0.lock, ev: sp0.ev || '', unmet: !!sp0.unmet, tags: (sp0.tags || []).slice() };
      if ((sp0.ev === 'y' || sp0.ev === 'n') && !sp0.apt && !sp0.lock && !st.kinds.length) st.apt = true; // エレベーターだけの古い形
    }
    const ok = spPickOk(st), data = spPickData(st);
    const next = cards.map(t => condInfo(t, data, open));
    const before = cards.reduce((a, t) => a + countIn(t), 0), after = ok ? next.reduce((a, t) => a + countIn(t), 0) : 0;
    const named = cards.some(t => spIds(t));
    const inIds = new Set(cards.flatMap(t => (spIds(t) ? [...spIds(t)] : [])));
    const own = new Set(cards.map(t => t.id)), others = otherSp().filter(t => !own.has(t.id));
    const sp1 = Object.assign({}, next[0].special); delete sp1.ids;
    const fresh = ok && named ? matchHouses(sp1).filter(h => !inIds.has(h.id) && !banNo(h) && !others.some(t => inSpecial(h, t))).length : 0;
    const lent = cards.filter(t => t.holder);
    setSheet(headHtml(null, '集める種別・タグを変える', `${open ? 'だれでも回れる区域' : '特別区域'} ${esc(open || cards.length === 1 ? t0.no : prefixOf(cards))}：${esc(open ? t0.name : grpName(t0))}`) + `
      ${spPickHtml(st)}
      ${open && st.unmet ? '<p class="hint">だれでも回れる区域では「一度も会えていない家だけ」は使いません（保存しても入りません）。</p>' : ''}
      ${!open && st.unmet && !sp0.unmet ? '<p class="hint">「一度も会えていない家だけ」にすると、この家はふつうの区域カードからは外しません。</p>' : ''}
      ${!open && !st.unmet && sp0.unmet ? '<p class="hint">この家を、ふつうの区域カードから外します（2回訪ねないように）。あとで「外さない」にもできます。</p>' : ''}
      <div class="tk-count">${ok ? `<b>${cards.length > 1 ? `${cards.length}枚で ` : ''}今 ${before}件 → ${after}件</b>` : '種別かタグを1つ以上えらんでください'}</div>
      ${ok && named ? `<p class="hint">${open ? '建物の一覧' : 'カードの一覧'}はそのままです。合わなくなった家は、区域に出なくなります。${fresh ? `新しく合う家が ${fresh}件あります。保存したあと、前の画面の「入っていない家」から入れられます。` : ''}</p>` : ''}
      ${lent.length ? `<p class="hint">貸出中のカード（${lent.map(t => esc(t.no)).join('・')}）にも、すぐ反映されます。</p>` : ''}
      <p class="hint">名前は変わりません。変えるときは「名前と番号」から。直したあとの「取り消す」で戻せます。</p>
      <button class="btn primary block" id="spcSave"${ok ? '' : ' disabled'}>保存する</button>
      <button class="btn block" id="spcBack">やめる</button>`);
    const S = $('#sheet');
    spPickBind(S, st, () => { sheetKeep = true; openCond(tids, back, st); });
    $('#spcBack', S).onclick = back;
    $('#spcSave', S).onclick = () => {
      if (!spPickOk(st)) { toast('集める種別かタグを1つ以上えらんでください'); return; }
      const d = spPickData(st);
      commit(`${open ? 'だれでも回れる区域' : '特別区域'}「${open ? t0.name : grpName(t0)}」の集める種別・タグを変えました`, () => cards.forEach(t => {
        const x = terrById(t.id); if (!x) return;
        const was = !!spOf(x).unmet, s = condInfo(x, d, open).special;
        if (!open && s.unmet) s.excl = false;
        else if (!open && was && !s.unmet) s.excl = true;
        x.special = s;
      }));
      back();
    };
  }
  window.spCond = { open: openCond };
  function openGroup(tid) {
    const t0 = terrById(tid); if (!t0 || !isAdmin()) return;
    if (window.DS && window.DS.isOpen(t0)) { window.DS.openAdmin(tid); return; } // だれでも回れる区域（daredemo.js）
    const g = grpOf(t0), cards = g ? cardsOfGrp(g) : [t0], sp = spOf(t0);
    const back = () => openGroup(tid);
    const inCards = new Set(cards.flatMap(t => (spIds(t) ? [...spIds(t)] : [])));
    const own = new Set(cards.map(t => t.id)), others = otherSp().filter(t => !own.has(t.id));
    const notOther = h => !others.some(t => inSpecial(h, t)); // ほかの特別区域の家は、この組に入れない
    const orphan = g || spIds(t0) ? matchHouses(sp).filter(h => !inCards.has(h.id) && notOther(h)) : [];
    const stale = cards.map(t => ({ t, ids: spStaleIds(t) })).filter(x => x.ids.length), nStale = stale.reduce((a, x) => a + x.ids.length, 0);
    const excl = spExcludes(t0) || (sp.excl !== false && !sp.unmet);
    const allStop = cards.every(t => lendMode(t) === 'stop');
    setSheet(headHtml(null, `特別区域 ${esc(g ? prefixOf(cards) : t0.no)}：${esc(grpName(t0))}`, `${cards.length}枚・種別：${esc(specialKindsText(t0))}`) + `
      <p class="q">ふつうの区域カードから</p>
      ${sp.unmet ? '<p class="hint">「一度も会えていない家」の特別区域は、ふつうの区域カードから外しません。</p>' : `<div class="seg" role="group" aria-label="ふつうの区域カードから外すか">
        <button type="button" data-tgx="1" aria-pressed="${excl}">外す（2回訪ねない）</button><button type="button" data-tgx="0" aria-pressed="${!excl}">外さない</button></div>
        <p class="hint">「外す」にすると、この家は、ふつうの区域カードの地図に「特」の印で薄く出て、訪ねる家に数えません。貸出中止にしたカードの家は、ふつうの区域カードにもどります。</p>`}
      <p class="q">集める種別・タグ</p>
      <div class="tkrow spx"><span>${esc(specialKindsText(t0))}</span><button type="button" class="btn small" id="tgCond">変える</button></div>
      <p class="q">回る範囲</p>
      <div class="tkrow spx"><span>${esc(rangeText(rngOf(sp)))}</span><button type="button" class="btn small" id="tgRng">変える</button></div>
      ${typeof spMarkRow === 'function' ? spMarkRow(t0, 'tgMark') : ''}
      <p class="q">名前と番号</p>
      <div class="tkrow spx"><span>${esc(grpName(t0))}・${g ? `${esc(prefixOf(cards))}-1〜` : esc(t0.no)}</span><button type="button" class="btn small" id="tgName">変える</button></div>
      <p class="q">カード</p>
      ${cards.map(t => { const n = housesOf(t.id).length, u = housesOf(t.id).reduce((a, h) => a + specialTargets(h, t).length, 0); return `<div class="tlrow"><span class="stamp sm${noCls(t.no)}">${esc(t.no)}</span><div>
        <p><b>${n}件</b>${u !== n ? `（部屋 ${u}）` : ''}${typeof evTag === 'function' ? evTag(t) : ''}</p><p class="muted">${t.holder ? `貸出中：${esc(uname(t.holder))}さん` : lendMode(t) === 'stop' ? '貸出中止' : '空いています'}</p></div>
        <div class="btns"><button type="button" class="btn small" data-tgmap="${esc(t.id)}">地図</button>${window.KM && window.KM.openKarte ? `<button type="button" class="btn small primary" data-tgkarte="${esc(t.id)}">カルテ</button>` : ''}</div></div>`; }).join('')}
      ${orphan.length ? `<div class="notice warn">どのカードにも入っていない家が ${orphan.length}件あります（あとから登録した店など）。<div class="actions"><button type="button" class="btn small primary" id="tgOrphan">近いカードに入れる</button></div></div>` : ''}
      ${nStale ? `<div class="notice warn">カードの一覧に入っているのに、条件に合わなくなった家が ${nStale}件あります（種別やタグが変わった家など。カードには出ていません）。<div class="actions"><button type="button" class="btn small primary" id="tgStaleDel">全部外す</button></div></div>` : ''}
      ${g ? `<button class="btn block primary" id="tgSplit">地図で分け直す（件数を変える・家を移す）</button>` : `<button class="btn block primary" id="tgSplit">件数で分ける（地図で分け方を見る）</button>`}
      <details class="tk-more"><summary>止める・消す</summary>
        ${allStop ? `<p class="hint">今は貸出中止です。家は、ふつうの区域カードで回っています。</p><button class="btn block primary" id="tgLend" data-v="auto">貸出を再開する</button>`
          : `<p class="hint"><b>しばらく使わないだけなら、消さずに「貸出中止」にしてください。</b>家はふつうの区域カードにもどり、カードとS-13の記録は残ります。あとで再開できます。</p><button class="btn block" id="tgLend" data-v="stop">貸出中止にする（あとで再開できる）</button>`}
        <p class="hint">消すのは、作り方をまちがえたときや、もう使わないときです。家と訪問の記録は消えません。</p>
        <button class="btn danger block" id="tgDel">${g ? `この特別区域の${cards.length}枚を全部消す` : 'この特別区域を消す'}</button></details>
      <button class="btn block" data-close>閉じる</button>`);
    const S = $('#sheet');
    $$('[data-tgx]', S).forEach(b => b.onclick = () => setExcl(cards, b.dataset.tgx === '1', back));
    $$('[data-tgmap]', S).forEach(b => b.onclick = () => { closeSheet(); openTerr(b.dataset.tgmap); });
    $$('[data-tgkarte]', S).forEach(b => b.onclick = () => window.KM.openKarte(b.dataset.tgkarte, back));
    $('#tgRng', S).onclick = () => openRange(rngOf(sp), `特別区域 ${g ? prefixOf(cards) : t0.no}`, r => applyRange(cards, r, back), back);
    $('#tgName', S).onclick = () => openGroupName(tid, back);
    if ($('#tgMark', S)) $('#tgMark', S).onclick = () => spMarkEdit(cards.map(t => t.id), back);
    if ($('#tgOrphan')) $('#tgOrphan').onclick = () => addOrphans(cards, orphan, back);
    if ($('#tgStaleDel')) $('#tgStaleDel').onclick = () => {
      // 外すと家が1件もなくなるカードは、そのままにする（家の無いカードは、条件だけで全域の家を集めてしまうため）
      const ok = stale.filter(x => (spOf(x.t).ids || []).length > x.ids.length), keep = stale.length - ok.length;
      if (!ok.length) { toast('外すとカードの家が1件もなくなります。分け直すか、止める・消すから'); return; }
      const n = ok.reduce((a, x) => a + x.ids.length, 0);
      commit(`条件に合わなくなった家を ${n}件、カードの一覧から外しました${keep ? `（家が無くなる ${keep}枚はそのまま）` : ''}`, () => ok.forEach(x0 => {
        const x = terrById(x0.t.id); if (!x) return;
        const del = new Set(x0.ids), ids = (x.special.ids || []).map(String).filter(id => !del.has(id));
        x.special = Object.assign({}, x.special, { ids }); x.polygon = hullOf(ids);
      }));
      back();
    };
    $('#tgCond', S).onclick = () => openCond(cards.map(t => t.id), back);
    $('#tgSplit').onclick = () => {
      const lentIds = new Set(cards.filter(t => t.holder).flatMap(t => housesOf(t.id).map(h => h.id)));
      const hs = matchHouses(sp).filter(h => !lentIds.has(h.id) && (inCards.has(h.id) || notOther(h))).map(h => h.id);
      if (!hs.length) { toast('分け直せる家がありません（貸出中のカードの家は動かせません）'); return; }
      const free = cards.filter(t => !t.holder);
      const room = byRoom(sp), tot = room ? hs.reduce((a, id) => { const h = HID.get(id); return a + (h ? unitsOf(h, sp).length : 0); }, 0) : hs.length;
      const size = g ? Math.max(MIN_SIZE, Math.min(sizeMax(sp), Math.round(tot / Math.max(1, free.length)))) : sizeDef(sp);
      startSplit({ sp: Object.assign({}, sp), name: grpName(t0), prefix: g ? prefixOf(cards) : t0.no, size, hs, edit: { g, cards, single: g ? null : t0 }, back });
    };
    $('#tgLend').onclick = () => {
      const v = $('#tgLend').dataset.v;
      commit(v === 'stop' ? `特別区域「${grpName(t0)}」を貸出中止にしました` : `特別区域「${grpName(t0)}」の貸出を再開しました`,
        () => cards.forEach(t => { const x = terrById(t.id); if (x) { x.lend = v; delete x.free; } }));
      back();
    };
    $('#tgDel').onclick = async () => {
      const lent = cards.filter(t => t.holder);
      const msg = delImpact(cards);
      if (!await ask(`特別区域「${grpName(t0)}」の${cards.length}枚を消します。しばらく使わないだけなら、消さずに「貸出中止にする」を使ってください。${lent.length ? `\n貸出中のカード（${lent.map(t => t.no).join('・')}）の貸し出しも終わります。` : ''}${msg}\n家と訪問の記録は消えません。よろしいですか？`, { ok: '消す' })) return;
      closeSheet();
      commit(`特別区域「${grpName(t0)}」を消しました`, () => cards.forEach(t => deleteTerrData(t.id, false)));
    };
  }
  /* 消したときの影響（確認画面に出す）：ふつうのカードにもどる家・貸出中のふつうのカード・S-13 */
  function delImpact(cards) {
    const a = [];
    const back = cards.filter(t => spExcludes(t)), hs = new Set(back.flatMap(t => housesOf(t.id).map(h => h.id)));
    if (hs.size) {
      const lentNorm = new Set();
      D().houses.forEach(h => { if (hs.has(h.id) && h.terrId) { const n = terrById(h.terrId); if (n && n.holder && !isSpecial(n)) lentNorm.add(n.no); } });
      a.push(`\nこの家 ${hs.size}件は、すぐにふつうの区域カードで「訪ねる家」にもどります。`);
      if (lentNorm.size) a.push(`\n貸出中のふつうのカード（${[...lentNorm].sort(cmpNo).slice(0, 8).join('・')}${lentNorm.size > 8 ? ' ほか' : ''}）で訪ねる家が増え、回った割合が下がります（返却のとき「途中の返却」になることがあります）。`);
    }
    a.push('\nこのカードの貸出の記録は、S-13の表から消えます（毎週ドライブに保存したPDFには残ります）。');
    return a.join('');
  }
  function setExcl(cards, on, after) {
    commit(on ? '特別区域の家を、ふつうの区域カードから外しました' : '特別区域の家を、ふつうの区域カードでも回るようにしました', () => {
      cards.forEach(t => { const x = terrById(t.id); if (x) x.special = Object.assign({}, x.special, { excl: on }); });
    });
    if (after) after();
  }
  function addOrphans(cards, orphan, after) {
    const free = cards.filter(t => spIds(t));
    if (!free.length) return;
    const cen = new Map(free.map(t => { const hs = housesOf(t.id); return [t.id, hs.length ? [hs.reduce((s, h) => s + h.lat, 0) / hs.length, hs.reduce((s, h) => s + h.lng, 0) / hs.length] : center(t.polygon)]; }));
    commit(`カードに入っていなかった家 ${orphan.length}件を、近いカードに入れました`, () => {
      orphan.forEach(h => {
        let best = null, bd = Infinity;
        free.forEach(t => { const d = distM(cen.get(t.id), [h.lat, h.lng]); if (d < bd) { bd = d; best = t; } });
        if (!best) return;
        const x = terrById(best.id);
        const ids = (x.special.ids || []).concat(h.id);
        x.special = Object.assign({}, x.special, { ids });
        x.polygon = hullOf(ids);
      });
    });
    if (after) after();
  }
  const hullOf = ids => { const pts = ids.map(id => HID.get(id)).filter(Boolean).map(h => [h.lat, h.lng]); return pts.length ? xlHull(pts, 40) : []; };

  window.openSpecialSheet = function (tid) {
    if (!tid) { openCreate(true); return; }
    const t = terrById(tid);
    if (!t || !isSpecial(t)) { _openSpecialSheet(tid); return; }
    openGroup(tid);
  };

  /* ---------- 地図で分け方を見る（mode 'tok'） ---------- */
  let P = null, lay = null;
  function ensureBar() {
    if ($('#tokBar')) return;
    const bar = document.createElement('div');
    bar.className = 'modebar senbar tokbar'; bar.id = 'tokBar'; bar.hidden = true;
    bar.innerHTML = '<div class="barhead"><p><b id="tokTitle"></b></p><button class="foldbtn" id="tokEnd">やめる</button></div><div id="tokBody"></div>';
    const d = $('#drawBar');
    d.parentNode.insertBefore(bar, d.nextSibling);
    $('#tokEnd').onclick = () => finish(true);
    bar.addEventListener('click', e => {
      const b = e.target.closest('[data-tok]'); if (!b) return;
      act(b.dataset.tok, b.dataset);
    });
  }
  function startSplit(o) {
    const hs = o.hs.map(id => HID.get(id)).filter(Boolean);
    if (!o.sp.by) o.sp.by = defBy(o.sp);
    P = Object.assign({}, o, { groups: cluster(proj(hs, wfOf(o.sp)), o.size), sel: 0, hasApt: hs.some(h => h.type === 'apt') });
    closeSheet();
    ensureBar();
    try { firstMapShow = false; zoomHintShown = true; } catch (e) { /* 何もしない */ }
    showView('map');
    if (!lay) lay = L.layerGroup().addTo(map);
    setMode('tok');
    $('#tokBar').hidden = false;
    paint();
    const b = L.latLngBounds(hs.map(h => [h.lat, h.lng]));
    setTimeout(() => { map.invalidateSize(); if (b.isValid()) map.fitBounds(b, { paddingTopLeft: [16, ($('#tokBar').offsetHeight || 0) + 20], paddingBottomRight: [16, 30], maxZoom: 17 }); }, 80);
  }
  function regroup() {
    const hs = P.groups.flat().map(id => HID.get(id)).filter(Boolean);
    P.groups = cluster(proj(hs, wfOf(P.sp)), P.size);
    P.sel = Math.min(P.sel, P.groups.length - 1);
    paint();
  }
  const wfOf = sp => (byRoom(sp) ? h => unitsOf(h, sp).length : null);
  /* カードの大きさ：集合住宅は部屋の数、ほかは家の件数 */
  const gCount = g => (byRoom(P.sp) ? g.reduce((a, id) => { const h = HID.get(id); return a + (h ? unitsOf(h, P.sp).length : 0); }, 0) : g.length);
  function paint() { paintBar(); paintMap(); }
  function paintBar() {
    const gs = P.groups, n = gs.reduce((a, g) => a + gCount(g), 0), uw = unitWord(P.sp);
    $('#tokTitle').textContent = `特別区域：${P.name}`;
    $('#tokBody').innerHTML = `
      <div class="tkrow"><span class="tkstat">${n}${uw} → ${gs.length}枚</span><div class="stepper" role="group" aria-label="1枚あたりの${uw}の数"><button type="button" data-tok="size" data-d="-1" aria-label="1枚あたりの${uw}の数を減らす">−</button><output class="wide">${P.size}${uw}${byRoom(P.sp) ? 'くらい' : 'まで'}</output><button type="button" data-tok="size" data-d="1" aria-label="1枚あたりの${uw}の数を増やす">＋</button></div></div>
      ${P.hasApt ? bySeg(byRoom(P.sp), 'data-tok="by" data-v') : ''}
      <div class="tkchips" role="group" aria-label="カード">${gs.map((g, i) => `<button type="button" class="tkchip" data-tok="sel" data-i="${i}" aria-pressed="${i === P.sel}" style="border-color:${PAL[i % PAL.length]}">${esc(P.prefix)}-${i + 1}（${gCount(g)}）</button>`).join('')}</div>
      <p class="senhint">印をタップすると ${esc(P.prefix)}-${P.sel + 1} に移します。カードを押すと、そこを見せます。（　）は${byRoom(P.sp) ? '部屋の数' : '件数'}です。</p>
      <div class="tkrow"><button type="button" class="btn small primary" data-tok="ok">この分け方でつくる</button><button type="button" class="btn small" data-tok="back">条件にもどる</button></div>`;
  }
  const lbl = (ll, text, col) => L.marker(ll, { icon: L.divIcon({ className: 'tok-lbl', html: `<span style="border-color:${col};color:${col}">${esc(text)}</span>`, iconSize: [0, 0] }), interactive: false, keyboard: false, pane: 'labelPane' });
  function paintMap() {
    if (!lay) return;
    lay.clearLayers();
    P.groups.forEach((g, gi) => {
      const col = PAL[gi % PAL.length], on = gi === P.sel;
      const hs = g.map(id => HID.get(id)).filter(Boolean);
      if (!hs.length) return;
      if (hs.length >= 2) L.polygon(xlHull(hs.map(h => [h.lat, h.lng]), 25), { color: col, weight: on ? 5 : 3, dashArray: on ? null : '6 5', fillColor: col, fillOpacity: on ? 0.16 : 0.05, interactive: false }).addTo(lay);
      const c = [hs.reduce((s, h) => s + h.lat, 0) / hs.length, hs.reduce((s, h) => s + h.lng, 0) / hs.length];
      lbl(c, `${P.prefix}-${gi + 1}（${gCount(g)}）`, col).addTo(lay);
      hs.forEach(h => {
        const m = L.marker([h.lat, h.lng], { icon: L.divIcon({ className: '', html: `<div class="tok-pt${on ? ' sel' : ''}" style="background:${col}">${gi + 1}</div>`, iconSize: [on ? 28 : 22, on ? 28 : 22], iconAnchor: [on ? 14 : 11, on ? 14 : 11] }), keyboard: false, zIndexOffset: on ? 2000 : 1000, title: h.label || '' });
        m.on('click', () => moveTo(h.id));
        m.addTo(lay);
      });
    });
  }
  function moveTo(hid) {
    const from = P.groups.findIndex(g => g.includes(hid)), to = P.sel;
    if (from < 0 || from === to) { if (from >= 0) toast(`すでに ${P.prefix}-${to + 1} に入っています`); return; }
    if (P.groups[from].length <= 1) { toast('カードの家が1件だけのときは移せません'); return; }
    P.groups[from] = P.groups[from].filter(x => x !== hid);
    P.groups[to].push(hid);
    paint();
    const uw = unitWord(P.sp);
    toast(`${P.prefix}-${to + 1} に移しました（${P.prefix}-${to + 1}：${gCount(P.groups[to])}${uw}・${P.prefix}-${from + 1}：${gCount(P.groups[from])}${uw}）`);
  }
  function act(k, ds) {
    if (k === 'by') { if (ds.v === P.sp.by) return; P.sp = Object.assign({}, P.sp, { by: ds.v }); P.size = sizeDef(P.sp); regroup(); return; }
    if (k === 'size') { P.size = Math.max(MIN_SIZE, Math.min(sizeMax(P.sp), P.size + Number(ds.d) * sizeStep(P.sp))); regroup(); return; }
    if (k === 'sel') {
      P.sel = Number(ds.i); paint();
      const hs = P.groups[P.sel].map(id => HID.get(id)).filter(Boolean);
      if (hs.length) { const b = L.latLngBounds(hs.map(h => [h.lat, h.lng])); map.fitBounds(b, { paddingTopLeft: [16, ($('#tokBar').offsetHeight || 0) + 30], paddingBottomRight: [16, 40], maxZoom: 18 }); }
      return;
    }
    if (k === 'back') { const b = P.back; finish(false); if (b) b(); return; }
    if (k === 'ok') { save(); return; }
  }
  function finish(toAdmin) {
    if (lay) lay.clearLayers();
    if ($('#tokBar')) $('#tokBar').hidden = true;
    if (mode === 'tok') setMode('normal');
    P = null;
    if (toAdmin) { showView('admin'); }
  }
  async function save() {
    const o = P; if (!o) return;
    const gs = o.groups.filter(g => g.length);
    const e = o.edit;
    if (e && e.g) {
      const free = e.cards.filter(t => !t.holder);
      const drop = free.slice(gs.length);
      if (drop.length && !await ask(`カードが${free.length}枚から${gs.length}枚になります。使わなくなるカード（${drop.map(t => t.no).join('・')}）は消えます（家と記録は、ふつうの区域に残ります。そのカードのS-13の行は消えます）。よろしいですか？`, { ok: '分け直す' })) return;
    }
    const grp = e && e.g ? e.g : 'g' + uid();
    const used = new Set(D().territories.map(t => String(t.no)));
    let idx = 0;
    const nextNo = () => { let no; do { idx++; no = `${o.prefix}-${idx}`; } while (used.has(no)); used.add(no); return no; };
    const name = (o.name || specialKindsText({ special: o.sp })).slice(0, 20);
    const finishMsg = e ? `特別区域「${name}」を${gs.length}枚に分け直しました` : `特別区域「${name}」を${gs.length}枚のカードにしました`;
    finish(false);
    commit(finishMsg, () => {
      const base = Object.assign({}, o.sp, { grp, gn: name });
      delete base.ids;
      const reuse = e && e.g ? e.cards.filter(t => !t.holder).map(t => terrById(t.id)).filter(Boolean) : [];
      gs.forEach((ids, i) => {
        const sp = Object.assign({}, base, { ids: ids.slice() });
        const r = reuse[i];
        if (r) { r.special = sp; r.polygon = hullOf(ids); r.name = `${name} ${String(r.no).split('-').pop()}`; return; }
        const no = nextNo();
        D().territories.push({ id: 't' + uid(), no, name: `${name} ${no.split('-').pop()}`, polygon: hullOf(ids), special: sp, holder: null, lentAt: null, lend: 'auto' });
      });
      reuse.slice(gs.length).forEach(t => deleteTerrData(t.id, false));
      if (e && e.single && terrById(e.single.id) && !e.single.holder) deleteTerrData(e.single.id, false); // 分けていなかった特別区域は、分けたカードに置きかえる
      if (e && e.g) e.cards.filter(t => t.holder).forEach(t => { const x = terrById(t.id); if (x) x.special = Object.assign({}, x.special, { gn: name, excl: base.excl }); });
    });
    showView('admin');
    // できたカードの組の画面を見せる（「外す／外さない」と、カードごとの件数を確かめられる）
    setTimeout(() => { const c = D().territories.find(t => spOf(t).grp === grp); if (c) openGroup(c.id); }, 60);
  }
  function onMode(m) {
    if (m !== 'tok' && P) { if (lay) lay.clearLayers(); if ($('#tokBar')) $('#tokBar').hidden = true; P = null; }
    if (m !== 'tok' && RG && RG.onMap && !RG.peek) { if (rgLay) rgLay.clearLayers(); if ($('#rgBar')) $('#rgBar').hidden = true; RG = null; }
  }

  /* ---------- 係の画面「区域」の一覧：特別区域の組の見出し（外す／外さないの切りかえ） ---------- */
  function paintGroupHeads() {
    const list = document.getElementById('adTerrs');
    if (!list) return;
    const seen = new Set();
    $$('.trow1', list).forEach(row => { // 一覧の1区域1行（改善案A4）
      const t = row.dataset.tid ? terrById(row.dataset.tid) : null;
      if (!t || !isSpecial(t)) return;
      const key = grpOf(t) || t.id;
      if (seen.has(key)) return;
      seen.add(key);
      const prev = row.previousElementSibling;
      if (prev && prev.classList.contains('spgrp')) return;
      const cards = grpOf(t) ? cardsOfGrp(grpOf(t)) : [t], sp = spOf(t);
      const n = cards.reduce((a, x) => a + housesOf(x.id).length, 0), ex = sp.excl !== false && !sp.unmet;
      if (window.DS && window.DS.isOpen(t)) {
        // だれでも回れる区域（daredemo.js）：カードに分けないので、組の帯は出さない（行と同じものが2回出ないように）。
        // 件数・種別と「入っていない建物」の知らせは、行の名前の下に出す。行を押すと設定の画面
        if (row.dataset.spdone) return;
        row.dataset.spdone = '1';
        const orph = window.DS.orphansOf(t).length, stale = spStaleIds(t).length, b = row.querySelector('.tl-n b');
        if (b) b.insertAdjacentHTML('afterend', `<span class="spmeta">${n}件・${esc(specialKindsText(t))}${lendMode(t) === 'stop' ? '・止めている' : ''}${orph ? `<span class="tag-warn">条件に合うのに入っていない建物が ${orph}件あります</span>` : ''}${stale ? `<span class="tag-warn">条件に合わなくなった建物が ${stale}件あります</span>` : ''}</span>`);
        return;
      }
      row.insertAdjacentHTML('beforebegin', `<div class="spgrp"><span class="stamp sm">特</span><b>特別区域：${esc(grpName(t))}</b>
        <span class="muted">${cards.length}枚・${n}件・${esc(specialKindsText(t))}</span>
        <button type="button" class="btn small" data-spg="${esc(t.id)}">設定</button>
        ${sp.unmet ? '' : `<div class="spx"><span>ふつうの区域カードから</span><div class="seg" role="group" aria-label="ふつうの区域カードから外すか">
          <button type="button" data-spx="${esc(t.id)}" data-v="1" aria-pressed="${ex}">外す</button><button type="button" data-spx="${esc(t.id)}" data-v="0" aria-pressed="${!ex}">外さない</button></div></div>`}</div>`);
    });
    // 一覧の特別区域の最後に「＋ 特別区域をつくる」の行（特別区域が無いときは一覧の最後）。さがす・絞り込みでの出し方は schedule.js の applyFind
    if (!document.getElementById('spNewRow')) {
      const sps = $$('.trow1', list).filter(r => { const x = r.dataset.tid ? terrById(r.dataset.tid) : null; return x && isSpecial(x); });
      const html = '<button type="button" class="spnew" id="spNewRow"><span class="stamp sm">＋</span><b>特別区域をつくる</b><small>オートロック・集合住宅・コンビニなどを集める</small></button>';
      if (sps.length) sps[sps.length - 1].insertAdjacentHTML('afterend', html);
      else { const tl = list.querySelector('.tlist') || list; tl.insertAdjacentHTML('beforeend', html); }
    }
    if (!list.dataset.spbound) {
      list.dataset.spbound = '1';
      list.addEventListener('click', e => {
        if (e.target.closest('#spNewRow')) { openCreate(true); return; }
        const g = e.target.closest('[data-spg]'); if (g) { openGroup(g.dataset.spg); return; }
        const x = e.target.closest('[data-spx]'); if (!x) return;
        const t = terrById(x.dataset.spx); if (!t) return;
        const on = x.dataset.v === '1';
        if ((spOf(t).excl !== false) === on) return;
        setExcl(grpOf(t) ? cardsOfGrp(grpOf(t)) : [t], on);
      });
    }
  }
  const _renderAdmin = window.renderAdmin;
  window.renderAdmin = function () {
    const r = _renderAdmin.apply(this, arguments);
    try { if (isAdmin() && adPane === 'terr') paintGroupHeads(); } catch (e) { console.error(e); }
    return r;
  };

  /* ---------- 家の記録の画面：特別区域で回る家のお知らせ ---------- */
  window.spNotice = function (h, unit) {
    if (!h) return '';
    const u = unit || '';
    if (window.DS) { const n = window.DS.notice(h, unit); if (n !== null) return n; } // だれでも回れる区域（daredemo.js）
    if (h.type === 'apt' && !unit) return '';
    const t = coverOf(h, u);
    if (!t || myTerr(t)) return '';
    if (typeof spBanner === 'function') return ''; // 画面のいちばん上の帯（app.js の spBanner）で知らせる
    const w = unit ? '部屋' : '家';
    return `<div class="notice spnote"><b>特別区域 ${esc(t.no)}（${esc(grpName(t))}）で回る${w}です。</b>ふつうの区域カードでは、訪ねなくてよい${w}です。</div>`;
  };

  // 記録の画面（くわしい・かんたん・二世帯・アパートの続けて入力）は、どれも注意（！）のお知らせを出す。そのすぐ下に続けて出す
  const _chui = window.chuiNotice;
  if (typeof _chui === 'function') window.chuiNotice = (h, u) => _chui(h, u) + window.spNotice(h, u);

  window.tokubetsu = { click: () => {}, onMode, open: openGroup, create: () => openCreate(true), active: () => typeof mode !== 'undefined' && mode === 'tok' };
})();
