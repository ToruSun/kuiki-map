/* =========================================================
   fairu.js  集まりごとのファイル（付箋）
   ・紙の区域カードをクリアファイルに分けて、付箋（何月何日の何時の集まり）を付けておくのと同じ
   ・区域カードの画面の「集まりで使う区域」を、ファイルごとに縦に並べる（押すとひらく）。どのファイルにも入れていないカードは、たたまずにいつものカードのまま上に並べる
   ・どのファイルに入れたかは、区域の fai＝{ id, d（日）, t（時刻・朝など）, n（名前・場所） }。持っている人だけが書ける（サーバーは gas/Code.gs の cleanFai_）
     返却・受け取りで消える。カードの入っていないファイル（作ったばかり）は、このスマホの中に覚えておく
   ・1枚のカードは1つのファイルだけ。ほかのファイルで使うときは、先にそのファイルから出す
   ・区域を入れる・出す：地図で区域を押す（ほかのファイルの区域は灰色）／リスト（番号順で親番号ごとに「まとめて入れる」・しばらく回っていない順）
   ・ファイルの［人を割りふる］で、そのファイルの区域だけを「今日の割りふり」（warifuri.js）に出す
   ・新しいファイルは、どのファイルにも入っていないカードがあるときだけ作れる
   ・終わった集まりのファイルも、カードを入れたまま残す（ゆくゆくはファイルごと借りる・返す）
   ========================================================= */
(function () {
  const LK = () => 'kuiki_fai_' + me().id;
  const OK = () => 'kuiki_faiopen_' + me().id;
  const today = () => ymd(new Date());
  const WD = '日月火水木金土';
  const TIMES = ['朝', '昼', '午後', '夜'];
  const TSORT = { 朝: '08:00', 昼: '12:00', 午後: '14:00', 夜: '19:00' };

  const mine = () => D().territories.filter(t => t.group && !t.dummy && t.holder === me().id).sort(byNo);
  function local() { try { const a = JSON.parse(lsGet(LK()) || '[]'); return Array.isArray(a) ? a.filter(f => f && f.id) : []; } catch (e) { return []; } }
  const saveLocal = a => lsSet(LK(), JSON.stringify(a.slice(-60)));
  const clean = f => ({ id: String(f.id), d: /^\d{4}-\d{2}-\d{2}$/.test(String(f.d || '')) ? String(f.d) : '', t: String(f.t || '').slice(0, 10), n: String(f.n || '').slice(0, 40) });
  /* ファイルの一覧：このスマホで作ったもの＋カードに付いているもの（カードの方が新しい） */
  function files() {
    const m = new Map();
    local().forEach(f => m.set(f.id, clean(f)));
    mine().forEach(t => { if (t.fai && t.fai.id) m.set(String(t.fai.id), clean(t.fai)); });
    const key = f => (f.d || '9999-99-99') + ' ' + (TSORT[f.t] || f.t || '99');
    const up = [...m.values()].filter(f => !ended(f)).sort((a, b) => (key(a) < key(b) ? -1 : 1));
    const old = [...m.values()].filter(ended).sort((a, b) => (key(a) < key(b) ? 1 : -1));
    return up.concat(old);
  }
  const byId = id => files().find(f => f.id === id) || null;
  const cardsOf = id => mine().filter(t => t.fai && String(t.fai.id) === String(id));
  const ended = f => !!(f.d && f.d < today());
  function dayTxt(d) {
    if (!d) return '';
    if (d === today()) return '今日';
    const tm = new Date(); tm.setDate(tm.getDate() + 1);
    if (d === ymd(tm)) return '明日';
    const [, m, dd] = d.split('-').map(Number), w = new Date(d + 'T00:00:00').getDay();
    return `${m}/${dd}（${WD[w]}）`;
  }
  function fullDay(d) { if (!d) return ''; const [, m, dd] = d.split('-').map(Number); return `${m}/${dd}（${WD[new Date(d + 'T00:00:00').getDay()]}）`; }
  const tagTxt = f => [dayTxt(f.d), f.t].filter(Boolean).join(' ') || f.n || 'ファイル';
  const subTxt = f => [f.d && dayTxt(f.d) !== fullDay(f.d) ? fullDay(f.d) : '', f.n, ended(f) ? '終わった集まり' : ''].filter(Boolean).join('・');

  window.faiIdsOf = t => { if (!t || !t.fai || !t.fai.id || t.holder !== me().id) return null; const ids = cardsOf(t.fai.id).map(x => x.id); return ids.length ? ids : null; };
  window.faiHas = () => files().length > 0;

  /* ---------- 区域カードの画面 ---------- */
  function openSet() { try { return new Set(JSON.parse(lsGet(OK()) || '[]')); } catch (e) { return new Set(); } }
  function toggleOpen(id) {
    const s = openSet(), k = id + '@' + today();
    if (s.has(k)) s.delete(k); else s.add(k);
    lsSet(OK(), JSON.stringify([...s].filter(x => x.endsWith('@' + today()))));
    renderCards();
  }
  const isOpen = (id, def) => { const s = openSet(); return s.has(id + '@' + today()) ? !def : def; };
  window.faiSectionHtml = function (gC) {
    const fs = files();
    if (!fs.length) return gC.map(t => cardHtml(t, true)).join('') + (gC.length ? '<button class="btn block wideadd" data-faiadd>＋ 集まりごとのファイル（付箋）を作る</button>' : '');
    const firstUp = fs.find(f => !ended(f));
    const sec = (id, tag, sub, cards, opt) => {
      const open = isOpen(id, !!opt.def);
      return `<section class="fai${opt.cls || ''}">
        <button type="button" class="faihead" data-faitog="${esc(id)}" aria-expanded="${open}"><span class="faitag">${esc(tag)}</span><span class="faisub">${esc(sub)}</span><b>${cards.length}枚</b><span class="faiarr" aria-hidden="true">${open ? '▴' : '▾'}</span></button>
        ${open ? `<div class="faibody">${cards.map(t => cardHtml(t, true)).join('') || `<p class="muted">${opt.empty}</p>`}${opt.acts || ''}</div>` : ''}
      </section>`;
    };
    const html = fs.map(f => {
      const cs = cardsOf(f.id), end = ended(f);
      const acts = `<div class="faiacts"><button type="button" class="btn" data-faipick="${esc(f.id)}">区域を入れる・出す</button>${!end && cs.length ? `<button type="button" class="btn primary" data-faiwf="${esc(f.id)}">人を割りふる</button>` : ''}<button type="button" class="btn faimore" data-faimenu="${esc(f.id)}" aria-label="このファイルのそのほか">…</button></div>`;
      return sec(f.id, tagTxt(f), subTxt(f), cs, { def: firstUp && f.id === firstUp.id, cls: end ? ' end' : f.d === today() ? ' hot' : '', acts, empty: 'まだカードがありません。［区域を入れる・出す］から入れます。' });
    }).join('');
    // ファイルに入れていないカードは、たたまずに、いつものカードのまま上に並べる（自分で入れていないカードが隠れないように）
    const rest = gC.filter(t => !t.fai || !fs.some(f => f.id === String(t.fai.id)));
    // 新しいファイルは、まだどのファイルにも入っていないカードがあるときだけ作れる
    return (rest.length ? rest.map(t => cardHtml(t, true)).join('') : '') +
      `<h3 class="faih">集まりごとのファイル</h3>` + html +
      (rest.length ? '<button class="btn block wideadd" data-faiadd>＋ 新しいファイル（付箋）</button>'
        : '<p class="hint">集まりで使う区域のカードは、どれもファイルに入っています。新しいファイルを作るときは、先にファイルから区域を出します（［区域を入れる・出す］）。</p>');
  };
  // ファイルがあるときは、ファイルごとの［人を割りふる］を使う（見出しの下の［今日の割りふり］は出さない）
  const _wfBtn = window.wfBtnHtml;
  if (_wfBtn) window.wfBtnHtml = () => (files().some(f => !ended(f) && cardsOf(f.id).length) ? '' : _wfBtn());

  /* ---------- 付箋を書く（作る・書きかえる） ---------- */
  function openEdit(id) {
    const cur = id ? byId(id) : null;
    if (!cur && !mine().some(t => !t.fai || !byId(String(t.fai.id)))) { toast('ファイルに入れられる区域がありません（どのカードもファイルに入っています）'); return; }
    const ed = cur ? Object.assign({}, cur) : { id: 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), d: today(), t: '', n: '' };
    const tm = new Date(); tm.setDate(tm.getDate() + 1); const tmr = ymd(tm);
    const sch = (D().schedules || []).filter(s => s && s.date >= today() && (!s.group || s.group === myGroup()))
      .sort((a, b) => ((a.date + (a.time || '')) < (b.date + (b.time || '')) ? -1 : 1)).slice(0, 6);
    const draw = () => {
      setSheet(headHtml(null, cur ? '付箋を書きかえる' : '新しいファイル', '集まりで使う区域カードをまとめるファイルです') + `
        <div class="faiprev"><span class="faitag">${esc(tagTxt(ed))}</span><small>${esc(subTxt(ed) || '付箋はこう見えます')}</small></div>
        ${sch.length ? `<p class="q">カレンダーの予定から作る</p>${sch.map((s, i) => `<button type="button" class="btn block faisch" data-faisch="${i}"><span><b>${esc(fullDay(s.date))} ${esc(s.time || '')}</b><small>${esc(schedGroupName(s.group))}${s.place ? '・' + esc(s.place) : ''}</small></span></button>`).join('')}` : ''}
        <p class="q">日</p>
        <div class="faichips">${[['今日', today()], ['明日', tmr]].map(([l, v]) => `<button type="button" class="btn${ed.d === v ? ' primary' : ''}" data-faid="${v}">${l}</button>`).join('')}<label class="faidate"><input type="date" id="faiD" aria-label="日をえらぶ" value="${esc(ed.d)}"></label></div>
        <p class="q">時刻（決めなくてもよい）</p>
        <div class="faichips">${TIMES.map(x => `<button type="button" class="btn${ed.t === x ? ' primary' : ''}" data-fait="${x}">${x}</button>`).join('')}<label class="faidate"><input type="time" id="faiT" aria-label="時刻" value="${/^\d\d:\d\d$/.test(ed.t) ? esc(ed.t) : ''}"></label></div>
        <label class="field"><span>名前・場所（なくてもよい）</span><input type="text" id="faiN" maxlength="40" value="${esc(ed.n)}" placeholder="例：公民館の前"></label>
        <div class="hsavebar"><button class="btn primary block" id="faiSave">${cur ? '書きかえる' : '作って区域を入れる'}</button></div>
        <button class="btn block" data-close>やめる</button>`);
      $$('[data-faisch]').forEach(b => { b.onclick = () => { const s = sch[Number(b.dataset.faisch)]; ed.d = s.date; ed.t = s.time || ''; ed.n = (s.place || '').slice(0, 40); draw(); }; });
      $$('[data-faid]').forEach(b => { b.onclick = () => { ed.d = b.dataset.faid; draw(); }; });
      $$('[data-fait]').forEach(b => { b.onclick = () => { ed.t = ed.t === b.dataset.fait ? '' : b.dataset.fait; draw(); }; });
      $('#faiD').onchange = e => { ed.d = e.target.value || ''; draw(); };
      $('#faiT').onchange = e => { ed.t = e.target.value || ''; draw(); };
      $('#faiN').oninput = e => { ed.n = e.target.value; $('.faiprev small').textContent = subTxt(ed) || '付箋はこう見えます'; };
      $('#faiSave').onclick = () => {
        ed.n = $('#faiN').value.trim();
        const f = clean(ed);
        saveLocal(local().filter(x => x.id !== f.id).concat([f]));
        const cs = cardsOf(f.id);
        if (cs.length) commit('付箋を書きかえました', () => { cs.forEach(t => { t.fai = Object.assign({}, f); }); });
        closeSheet();
        if (cur) { renderCards(); toast('付箋を書きかえました'); } else startPick(f.id);
      };
    };
    draw();
  }

  /* ---------- ［…］：付箋を書きかえる・ファイルを消す ---------- */
  function openMenu(id) {
    const f = byId(id); if (!f) return;
    setSheet(headHtml(null, `「${esc(tagTxt(f))}」のファイル`, esc(subTxt(f))) + `
      <button class="btn block" id="faiEd">付箋を書きかえる（日・時刻・名前）</button>
      <button class="btn block danger" id="faiDel">このファイルを消す</button>
      <button class="btn block" data-close>閉じる</button>`);
    $('#faiEd').onclick = () => openEdit(id);
    $('#faiDel').onclick = () => del(id);
  }
  async function del(id) {
    const f = byId(id); if (!f) return;
    const cs = cardsOf(id);
    const ok = await ask('', cs.length
      ? { title: `「${tagTxt(f)}」のファイルを消しますか？`, body: `中のカード${cs.length}枚（区域${cs.map(t => t.no).join('・')}）は、あなたの手もとに残り、ファイルの外（いつものカードの並び）にもどります。だれにも返しません。`, ok: 'ファイルを消す（カードは残す）' }
      : { title: `「${tagTxt(f)}」のファイルを消しますか？`, body: '付箋だけがなくなります。', ok: '消す' });
    if (!ok) return;
    saveLocal(local().filter(x => x.id !== id));
    if (cs.length) commit(`「${tagTxt(f)}」のファイルを消しました`, () => { cs.forEach(t => { t.fai = null; }); });
    else toast(`「${tagTxt(f)}」のファイルを消しました`);
    closeSheet(); renderCards();
  }

  /* ---------- 区域を入れる・出す（地図） ---------- */
  let pick = null, layer = null; // pick＝ファイルの id
  function put(t, f) {
    const inF = t.fai && String(t.fai.id) === f.id;
    if (!inF && t.fai && t.fai.id) {
      const o = byId(String(t.fai.id));
      toast(`区域${t.no}は「${o ? tagTxt(o) : 'ほかのファイル'}」に入っています。先にそのファイルから出してください`);
      return;
    }
    commit(inF ? `区域${t.no}をファイルから出しました` : `区域${t.no}を「${tagTxt(f)}」に入れました`, () => { t.fai = inF ? null : Object.assign({}, f); });
  }
  function startPick(id) {
    const f = byId(id); if (!f) return;
    if (window.wfStop) wfStop();
    pick = id;
    showView('map');
    if (typeof hidePartPeek === 'function') hidePartPeek();
    const pts = mine().filter(t => okPoly(t.polygon)).flatMap(t => t.polygon);
    if (map && pts.length) map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [16, 60], paddingBottomRight: [16, 260] });
    paint();
  }
  function stopPick() {
    pick = null;
    if (layer) { layer.remove(); layer = null; }
    const el = $('#faiTray'); if (el) el.hidden = true;
  }
  window.faiStop = stopPick;
  function paint() {
    const f = pick && byId(pick);
    if (!f || !map) { if (pick && !f) stopPick(); return; }
    if (!map.getPane('wfPane')) { map.createPane('wfPane'); map.getPane('wfPane').style.zIndex = 670; }
    if (!layer) layer = L.layerGroup().addTo(map); else layer.clearLayers();
    mine().forEach(t => {
      if (!okPoly(t.polygon)) return;
      const inF = t.fai && String(t.fai.id) === f.id, other = !inF && t.fai && t.fai.id ? byId(String(t.fai.id)) : null;
      const st = inF ? '✓ このファイル' : t.fai && t.fai.id ? `${other ? tagTxt(other) : 'ほか'}のファイル` : '入れられる';
      const html = `<div class="wfl faipk${inF ? ' in' : other || (t.fai && t.fai.id) ? ' oth' : ''}"><b>区域${esc(t.no)}</b> <small>${esc(t.name || '')}</small><small class="wfc">${esc(st)}</small></div>`;
      L.marker(center(t.polygon), { icon: L.divIcon({ className: 'wflabel', html, iconSize: [0, 0] }), keyboard: false, pane: 'wfPane' })
        .on('click', ev => { L.DomEvent.stop(ev); put(t, f); }).addTo(layer);
    });
    let el = $('#faiTray');
    if (!el) {
      el = document.createElement('div');
      el.id = 'faiTray'; el.className = 'partpeek tp wftray'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', '区域をファイルに入れる');
      const pp = $('#partPeek'); pp.parentNode.insertBefore(el, pp);
    }
    el.innerHTML = `<button type="button" class="wfx" id="faiClose" aria-label="閉じる">×</button><div class="pp-t"><b><span class="faitag sm">${esc(tagTxt(f))}</span> に入れる区域</b><small>区域を押すと入ります（緑）。もう一度押すと出ます。ほかのファイルの区域（灰色）は、先にそのファイルから出してください。</small><small><b class="wfh">このファイル：${cardsOf(f.id).length}枚</b></small></div>
      <div class="pp-b"><button type="button" class="btn" id="faiList">リストでえらぶ</button><button type="button" class="btn primary" id="faiDone">決める</button></div>`;
    el.hidden = false;
    $('#faiList').onclick = () => openList(f.id);
    $('#faiDone').onclick = $('#faiClose').onclick = () => { stopPick(); showView('cards'); renderCards(); };
  }

  /* ---------- 区域を入れる・出す（リスト） ---------- */
  let listSort = 'no';
  function openList(id) {
    const f = byId(id); if (!f) return;
    const ts = mine();
    const since = t => { const b = typeof lastBackOf === 'function' ? lastBackOf(t) : ''; return b ? Math.floor((Date.now() - Date.parse(b)) / DAY) : null; };
    const row = t => {
      const inF = t.fai && String(t.fai.id) === f.id, oth = !inF && t.fai && t.fai.id, o = oth ? byId(String(t.fai.id)) : null, d = since(t);
      return `<label class="check faichk"><input type="checkbox" data-faiin="${esc(t.id)}"${inF ? ' checked' : ''}${oth ? ' disabled' : ''}><span><b>区域${esc(t.no)}</b> ${esc(t.name || '')}<small>${d == null ? '前回の返却：記録なし' : `前回の返却：${d}日前`}${oth ? `・「${esc(o ? tagTxt(o) : 'ほか')}」のファイル` : ''}</small></span></label>`;
    };
    let body;
    if (listSort === 'idle') body = ts.slice().sort((a, b) => (since(b) == null ? 1e9 : since(b)) - (since(a) == null ? 1e9 : since(a))).map(row).join('');
    else {
      const ps = [...new Set(ts.map(t => t.pno || ''))];
      body = ps.filter(Boolean).map(p => { const g = ts.filter(t => t.pno === p); return `<div class="hgrp"><b>区域${esc(p)}（枝番 ${g.length}つ）</b><button type="button" class="btn small" data-faiall="${esc(p)}">まとめて入れる</button></div>${g.map(row).join('')}`; }).join('') +
        (ts.some(t => !t.pno) ? (ps.some(Boolean) ? '<div class="hgrp hsub"><b>枝番のない区域</b></div>' : '') + ts.filter(t => !t.pno).map(row).join('') : '');
    }
    setSheet(headHtml(null, `「${esc(tagTxt(f))}」に入れる区域`, 'チェックすると入り、外すと出ます') + `
      <div class="faichips"><span class="muted">並び：</span><button type="button" class="btn small${listSort === 'no' ? ' primary' : ''}" data-faisort="no">番号順（親ごと）</button><button type="button" class="btn small${listSort === 'idle' ? ' primary' : ''}" data-faisort="idle">しばらく回っていない順</button></div>
      <div id="faiRows">${body || '<p class="muted">集まりで使う区域のカードがありません。</p>'}</div>
      <div class="hsavebar"><button class="btn primary block" id="faiOk">決める（${cardsOf(f.id).length}枚）</button></div>`);
    $$('[data-faisort]').forEach(b => { b.onclick = () => { listSort = b.dataset.faisort; openList(id); }; });
    $$('[data-faiin]').forEach(b => { b.onchange = () => { const t = terrById(b.dataset.faiin); if (t) put(t, f); openList(id); }; });
    $$('[data-faiall]').forEach(b => {
      b.onclick = () => {
        const g = ts.filter(t => t.pno === b.dataset.faiall && !t.fai);
        if (!g.length) { toast('入れられる区域がありません'); return; }
        commit(`${g.length}枚を「${tagTxt(f)}」に入れました`, () => { g.forEach(t => { t.fai = Object.assign({}, f); }); });
        openList(id);
      };
    });
    $('#faiOk').onclick = () => { closeSheet(); if (pick) paint(); else renderCards(); };
  }

  /* ---------- つなぎ ---------- */
  document.addEventListener('click', e => {
    const q = s => e.target.closest && e.target.closest(s);
    let x;
    if ((x = q('[data-faitog]'))) toggleOpen(x.dataset.faitog);
    else if ((x = q('[data-faiadd]'))) openEdit(null);
    else if ((x = q('[data-faipick]'))) startPick(x.dataset.faipick);
    else if ((x = q('[data-faimenu]'))) openMenu(x.dataset.faimenu);
    else if ((x = q('[data-faiwf]'))) { const ids = cardsOf(x.dataset.faiwf).map(t => t.id); if (ids.length && window.wfOpen) wfOpen(ids); }
  });
  const _tap = window.onTerrTap;
  window.onTerrTap = function (t) {
    if (pick && t && t.holder === me().id && t.group) { const f = byId(pick); if (f) { put(t, f); return; } }
    return _tap.apply(this, arguments);
  };
  const _peek = window.tgPeekOk;
  if (_peek) window.tgPeekOk = t => !pick && _peek(t);
  const _show = window.showView;
  window.showView = function (name) {
    const r = _show.apply(this, arguments);
    const el = $('#faiTray'); if (el) el.hidden = !pick || name !== 'map';
    return r;
  };
  const _rt = window.renderTerrs;
  if (_rt) window.renderTerrs = function () { const r = _rt.apply(this, arguments); if (pick) paint(); return r; };
})();
