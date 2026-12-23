/* =========================================================
   warifuri.js  区域カードを配る（監督・司会者。奉仕を始めるときに使う。今日の割りふり）
   ・① 今日来た人をえらぶ（名前の一覧）→ ② 地図で割りふる（名前を押してから区域を押す）
   ・割りふった人は、区域の「今日回る人」（t.helpers）になる。だれが来たか（来た人の一覧）は、このスマホの中だけ（今日まで）
   ・区域の札の中の「○○さん ×」を押すと外れて、下の「まだ決まっていない人」にもどる（回る範囲に入っている人は確かめる：dropHelper）
   ・入口は1つ：区域カードの「集まりで使う区域」の見出しの下の［司会をはじめる］（配ったあとも名前は変えず、下の小さい文字だけ変える）。いつも、配る区域をえらぶ（openPick。まとまりは folder.js の folWfSets）→ ① → ② の順に開く
   ・カードやフォルダの［渡す］は、前もって渡すとき（tanomu.js・watasu.js）と、1枚だけ今日回る人をえらぶとき（openHelpers）
   ・地図の帯の［閉じる］（右上の×）でいつでもやめられる。入れた・外した人は、そのまま残る
   ・画面は飛ばさない。もう一度開いたときは、前にえらんだ区域と人にチェックが付いていて、［次へ］を押すだけで進める（人は今日だけ・配る区域のまとまりごと）
   ・地図のタップ（onTerrTap）と、区域の帯（tgPeekOk）は、割りふりのあいだだけ、ここで受け取る
   ========================================================= */
(function () {
  const KEY = () => 'kuiki_wf_' + me().id;
  const today = () => ymd(new Date());
  let on = false, sel = null, layer = null, changed = false;

  /* 割りふる区域：自分が担当者か今日の司会の、集まりで使う区域。フォルダ（付箋）をえらんでいるときは、そのフォルダの区域だけ */
  let only = null; // null＝全部・Set＝この区域だけ
  const heldTerrs = () => D().territories.filter(t => t.group && !t.dummy && canLead(t) && !passOf(t)).sort(byNo);
  const allTerrs = () => heldTerrs().filter(canAdd); // 司会を預けている区域は、預かっている司会者だけが配る
  const terrs = () => allTerrs().filter(t => !only || only.has(t.id));
  window.wfOk = () => !!(typeof canGroupTerr === 'function' && canGroupTerr() && D().settings.groupOn !== 0 && heldTerrs().length);

  /* 前にえらんだもの（このスマホだけ）：d＝えらんだ日・sel＝配る区域（前の日の分も、はじめのチェックに使う）・
     s＝今日来た人 [{ t:区域, u:人 }]。人は今日だけ。朝の集まりと午後の集まりの人がまざらないように、配る区域のまとまりごとに覚える */
  function memo() {
    let o = null;
    try { o = JSON.parse(lsGet(KEY()) || 'null'); } catch (e) { /* こわれていたら、はじめから */ }
    const td = !!o && o.d === today();
    return { today: td, sel: o && Array.isArray(o.sel) ? o.sel : [], s: td && Array.isArray(o.s) ? o.s : [] };
  }
  const saveMemo = m => lsSet(KEY(), JSON.stringify({ d: today(), sel: m.sel, s: m.s }));
  /* 今えらんでいる区域と、いちばん多く重なるまとまり（無ければ -1） */
  function poolAt(m) {
    let at = -1, best = 0;
    m.s.forEach((x, i) => { const n = x.t.filter(id => only && only.has(id)).length; if (n > best) { best = n; at = i; } });
    return at;
  }
  const pool = () => { const m = memo(), i = poolAt(m); return i < 0 ? [] : m.s[i].u; };
  function savePool(ids) {
    const m = memo(), i = poolAt(m), x = { t: [...only], u: [...new Set(ids)] };
    if (i < 0) m.s.push(x); else m.s[i] = x;
    saveMemo(m);
  }
  const assignedAll = () => new Set(terrs().flatMap(t => helpersOf(t).map(h => h.uid)));
  const waiting = () => {
    const a = assignedAll();
    return pool().filter(u => !a.has(u) && userById(u)).sort((x, y) => byKana(userById(x), userById(y)));
  };

  /* ---------- どの区域を配るか ----------
     フォルダはまとめて1行、フォルダに入れていない区域は1枚ずつ1行。いくつでもえらべる。1つだけのときも出す（いつも同じ画面から始める）。
     はじめのチェック：今日えらんだ物 → 配っているとちゅうの物 → 今日の付箋のフォルダ → 前の日にえらんだ物 → フォルダが無ければ全部 */
  function openPick() {
    only = null;
    const all = allTerrs(), ok = new Set(all.map(t => t.id)), started = s => s.ids.some(id => helpersOf(terrById(id)).length);
    const fs = (window.folWfSets ? folWfSets() : []).map(s => Object.assign({}, s, { ids: s.ids.filter(id => ok.has(id)) })).filter(s => s.ids.length);
    if (!all.length) { const ol = otherLeads(); toast(ol.length ? `今は${ol.map(u => `${uname(u)}さん`).join('・')}が司会です。自分で司会をするときは、先に札を押して返却してもらってください` : '配る区域がありません'); return; }
    const inFol = new Set(fs.flatMap(s => s.ids)), rest = all.filter(t => !inFol.has(t.id)).map(t => ({ t, ids: [t.id] }));
    const sets = fs.concat(rest);
    const m = memo(), was = s => s.ids.some(id => m.sel.includes(id));
    const pre = [s => m.today && was(s), started, s => s.d === today(), was, () => !fs.length].find(f => sets.some(f)) || (() => false);
    const nos = ids => ids.map((id, i) => `<span>${esc(terrById(id).no)}${i < ids.length - 1 ? '・' : ''}</span>`).join('<wbr>');
    const st = s => (started(s) ? '<span class="wfst">配っています</span>' : '');
    const row = (s, i, top, sub) => `<label class="check wfset"><input type="checkbox" data-wfset="${i}"${pre(s) ? ' checked' : ''}><span class="wfsb"><span class="wfsh">${top}</span>${sub}</span></label>`;
    setSheet(headHtml(null, '司会をはじめる', '配る区域をえらびます') +
      fs.map((s, i) => row(s, i, `<span class="foltag">${esc(s.tag)}</span><b>${s.ids.length}枚</b>`, `${s.name || started(s) ? `<small>${esc(s.name)} ${st(s)}</small>` : ''}<small>区域 ${nos(s.ids)}</small>`)).join('') +
      rest.map((s, i) => row(s, fs.length + i, `<span class="stamp xs${noCls(s.t.no)} grp">${esc(s.t.no)}</span><span>${esc(s.t.name || '')}</span>`, started(s) ? `<small>${st(s)}</small>` : '')).join('') +
      `<div class="hsavebar"><button type="button" class="btn primary block" id="wfGo"></button></div>
      <button type="button" class="btn block" data-close>閉じる</button>`);
    const ids = () => $$('#sheet [data-wfset]:checked').flatMap(x => sets[x.dataset.wfset].ids);
    const upd = () => { const n = ids().length; $('#wfGo').disabled = !n; $('#wfGo').textContent = n ? `次へ（${n}枚）` : '配る区域をえらんでください'; };
    $$('#sheet [data-wfset]').forEach(x => { x.onchange = upd; }); upd();
    $('#wfGo').onclick = () => { const v = ids(); if (!v.length) return; saveMemo({ sel: v, s: memo().s }); only = new Set(v); closeSheet(); openList(false); };
  }

  /* ---------- ① 今日来た人をえらぶ ---------- */
  function openList(fromMap) {
    const cur = new Set(pool().concat([...assignedAll()]));
    const gname = myGroup();
    const cand = D().users.filter(u => !u.inactive).sort(byKana); // 自分も、ほかの人と同じにえらべる
    const row = u => `<label class="check" data-name="${esc(u.name)}"${yomiAttr(u)}><input type="checkbox" data-wfu="${esc(u.id)}"${cur.has(u.id) ? ' checked' : ''}${assignedAll().has(u.id) ? ' data-asg="1"' : ''}${gname && u.group === gname ? ' data-ing="1"' : ''}>${esc(u.name)}</label>`;
    const mine = gname ? cand.filter(u => u.group === gname) : [];
    const others = cand.filter(u => !gname || u.group !== gname);
    const gs = groupsAll().filter(g => g !== gname && others.some(u => u.group === g));
    const none = others.filter(u => !u.group || !gs.includes(u.group));
    const blk = (label, us) => `<div data-hg><div class="hgrp hsub"><b>${label}（${us.length}人）</b></div>${us.map(row).join('')}</div>`;
    const othersHtml = gs.length ? gs.map(g => blk(`${esc(g)}グループ`, others.filter(u => u.group === g))).join('') + (none.length ? blk('グループなし', none) : '') : others.map(row).join('');
    setSheet(headHtml(null, '今日来た人をえらぶ', fromMap ? 'あとから来た人・抜けていた人を加えます' : 'どの区域に行くかは、次の地図で決めます') + `
      <label class="field"><span>名前でさがす</span><input type="text" id="wfQ" placeholder="${yomiOn() ? '名前の一部（ひらがなでも）' : '名前の一部を入れる'}" autocomplete="off"></label>
      <div id="wfList">
        ${mine.length ? `<div class="hgrp"><b>${esc(gname)}グループ（${mine.length}人）</b><button type="button" class="btn small" id="wfAll">全員えらぶ</button></div>${mine.map(row).join('')}` : ''}
        ${others.length ? (mine.length ? `<details class="hother"><summary class="hgrp"><b>ほかの人（${others.length}人）</b></summary>${othersHtml}</details>` : othersHtml) : ''}
      </div>
      <p class="hint">えらんだ人は、このスマホの中だけに覚えておきます（今日まで）。もう区域に入れた人は、外すと区域からも外れます。</p>
      <div class="hsavebar"><button class="btn primary block" id="wfNext">${fromMap ? '地図にもどる' : '次へ：地図で配る'}</button></div>
      <button class="btn block" data-close>閉じる</button>`);
    const S = $('#sheet');
    $('#wfQ').oninput = e => {
      const q = e.target.value.trim();
      filterNames($$('#wfList [data-name]'), q);
      $$('#wfList [data-hg]').forEach(b => { b.hidden = !$$('[data-name]', b).some(l => !l.hidden); });
      if (q) $$('#wfList details').forEach(d => { d.open = true; });
    };
    if ($('#wfAll')) $('#wfAll').onclick = () => {
      const bs = $$('#wfList input[data-ing]'), all = bs.every(b => b.checked);
      bs.forEach(b => { if (!b.dataset.asg) b.checked = !all; });
      $('#wfAll').textContent = all ? '全員えらぶ' : 'えらぶのをやめる';
    };
    const onCount = () => { const n = $$('#wfList input:checked').length; $('#wfNext').textContent = (fromMap ? '地図にもどる' : '次へ：地図で配る') + (n ? `（${n}人）` : ''); };
    $('#wfList').onchange = onCount; onCount();
    $('#wfNext').onclick = async () => {
      const ids = $$('#wfList input:checked').map(x => x.dataset.wfu);
      // もう区域に入っている人のチェックを外したときは、区域からも外す
      for (const b of $$('#wfList input[data-asg]')) {
        if (b.checked) continue;
        const t = terrs().find(x => helpersOf(x).some(h => h.uid === b.dataset.wfu));
        if (t && !await dropHelper(t.id, b.dataset.wfu)) ids.push(b.dataset.wfu);
      }
      savePool(ids);
      closeSheet();
      startMap();
    };
    $$('[data-close]', S).forEach(b => { b.onclick = () => { closeSheet(); if (fromMap) paint(); }; });
  }

  /* ---------- ② 地図で割りふる ---------- */
  function startMap() {
    if (window.folStop) folStop(); // 区域をフォルダに入れているとちゅうなら、やめる（folder.js）
    if (window.mtStop) mtStop(); // 地図でまとめてえらんでいるとちゅうなら、やめる（matome.js）
    showView('map');
    if (typeof hidePartPeek === 'function') hidePartPeek();
    on = true; sel = null; changed = false;
    const pts = terrs().filter(t => okPoly(t.polygon)).flatMap(t => t.polygon);
    if (map && pts.length) map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [16, 60], paddingBottomRight: [16, 330] });
    paint();
  }
  function stop() {
    on = false; sel = null; only = null;
    if (layer) { layer.remove(); layer = null; }
    const el = $('#wfTray'); if (el) el.hidden = true;
  }
  window.wfStop = () => { if (on) stop(); };
  function counts(t) {
    let n = 0, apt = 0;
    housesOf(t.id).forEach(h => { const u = unitsIn(h, t).length; n += u; if (u > 1) apt++; });
    return `${n}軒${apt ? `・集${apt}` : ''}`;
  }
  function paint() {
    if (!on || !map) return;
    if (!map.getPane('wfPane')) { map.createPane('wfPane'); map.getPane('wfPane').style.zIndex = 670; } // 区域の番号（labelPane）より上
    if (!layer) layer = L.layerGroup().addTo(map); else layer.clearLayers();
    terrs().forEach(t => {
      if (!okPoly(t.polygon)) return;
      const hs = helpersOf(t);
      const html = `<div class="wfl${sel ? ' can' : ''}"><b>区域${esc(t.no)}</b> <small>${esc(t.name || '')}</small><small class="wfc">${counts(t)}</small>
        <span class="wfns">${hs.map(h => `<button type="button" class="wfn" data-wfdel="${esc(h.uid)}" aria-label="${esc(uname(h.uid))}さんを外す">${esc(uname(h.uid))}さん ×</button>`).join('') || '<small>まだだれも</small>'}</span></div>`;
      const m = L.marker(center(t.polygon), { icon: L.divIcon({ className: 'wflabel', html, iconSize: [0, 0] }), keyboard: false, pane: 'wfPane' }).addTo(layer);
      m.on('click', ev => {
        L.DomEvent.stop(ev);
        const b = ev.originalEvent && ev.originalEvent.target.closest && ev.originalEvent.target.closest('[data-wfdel]');
        if (b) drop(t, b.dataset.wfdel); else put(t);
      });
    });
    tray();
  }
  function tray() {
    let el = $('#wfTray');
    if (!el) {
      el = document.createElement('div');
      el.id = 'wfTray'; el.className = 'partpeek tp wftray'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', '区域カードを配る');
      const pp = $('#partPeek'); pp.parentNode.insertBefore(el, pp);
    }
    const w = waiting();
    el.innerHTML = `<button type="button" class="wfx" id="wfClose" aria-label="閉じる">×</button><div class="pp-t"><b>区域カードを配る</b><small>${sel ? `${esc(uname(sel))}さんを入れる区域を、地図で押してください` : '名前を押してから、区域を押します。区域の中の名前（×）を押すと、ここにもどります。'}</small></div>
      <div class="pp-t"><small><b class="wfh">まだ決まっていない人（${w.length}人）</b></small></div>
      <div class="tpnames">${w.map(u => `<button type="button" class="tpname wfw${sel === u ? ' on' : ''}" data-wfsel="${esc(u)}" aria-pressed="${sel === u}">${esc(uname(u))}さん</button>`).join('')}<button type="button" class="tpname add" id="wfAdd">＋ 人を加える</button></div>
      <div class="pp-b"><button type="button" class="btn" id="wfCame">来た人の一覧</button><button type="button" class="btn primary" id="wfDone">${!changed ? '閉じる' : w.length ? 'これで決める' : '全員決まりました'}</button></div>`;
    el.hidden = false;
    $$('[data-wfsel]', el).forEach(b => { b.onclick = () => { sel = sel === b.dataset.wfsel ? null : b.dataset.wfsel; paint(); }; });
    $('#wfAdd').onclick = () => openList(true);
    $('#wfCame').onclick = () => openList(true);
    const close = () => {
      const c = changed; stop();
      if (c) toast(gaveToday() ? '区域カードを配りました。直すときも［司会をはじめる］を押します' : '区域カードから外しました');
      if (typeof renderTerrs === 'function') renderTerrs();
    };
    $('#wfDone').onclick = close;
    $('#wfClose').onclick = close;
  }
  function put(t) {
    if (!sel) { toast('先に、下の名前を押してください'); return; }
    if (helpersOf(t).some(h => h.uid === sel)) { sel = null; paint(); return; }
    if (helpersOf(t).length >= 40) { toast('1つの区域に入れられるのは40人までです'); return; }
    const uid = sel, now = new Date().toISOString();
    commit(`${uname(uid)}さんを区域${t.no}に入れました`, () => {
      t.helpers = helpersOf(t).concat([{ uid, until: endOfToday(), by: me().id, at: now }]);
    });
    sel = null; changed = true; paint();
  }
  async function drop(t, uid) {
    if (!await dropHelper(t.id, uid)) return;
    changed = true;
    savePool(pool().concat([uid]));
    paint();
  }

  /* 割りふりのあいだは、区域のタップをここで受け取る（区域の帯は出さない） */
  const _tap = window.onTerrTap;
  window.onTerrTap = function (t, e, keep) {
    if (on && t && terrs().some(x => x.id === t.id)) { put(t); return; }
    return _tap.apply(this, arguments);
  };
  const _peek = window.tgPeekOk;
  if (_peek) window.tgPeekOk = t => !on && _peek(t);
  // 地図の外に出たら、割りふりの帯を隠す（もどったら出す）。届いた変更で名前を描き直す
  const _show = window.showView;
  window.showView = function (name) {
    const r = _show.apply(this, arguments);
    const el = $('#wfTray'); if (el) el.hidden = !on || name !== 'map';
    return r;
  };
  const _rt = window.renderTerrs;
  if (_rt) window.renderTerrs = function () { const r = _rt.apply(this, arguments); if (on) paint(); return r; };

  /* 今日、このスマホで配った区域があるか。カードの［渡す］で1枚だけ今日回る人を決めた分は入れない */
  function gaveToday() {
    const m = memo();
    return m.today && allTerrs().some(t => m.sel.includes(t.id) && helpersOf(t).length);
  }
  /* 今日の司会を、ほかの人に全部渡してあるときの、その人たち（1枚でも自分が司会なら空） */
  function otherLeads() {
    const ls = heldTerrs().map(t => leadOf(t));
    return ls.every(l => l && l.uid !== me().id) ? [...new Set(ls.map(l => l.uid))] : [];
  }
  /* 区域カードの画面の［司会をはじめる］（集まりの時間の前後は青くする）。
     配ったあとも、次の集まりの分はここから配る。ほかの人に司会を渡した日も、急に代わるときのために出しておく */
  window.wfBtnHtml = function () {
    if (!wfOk()) return '';
    const gave = gaveToday(), ol = otherLeads();
    const hot = !ol.length && typeof meetingNow === 'function' && meetingNow();
    const sub = ol.length ? `今日は${ol.map(u => `${esc(uname(u))}さん`).join('・')}が司会です` : gave ? '配った区域を直すときも、ここから' : '今日来た人に、区域カードを配ります';
    return `<button class="btn block twoline wfgo${hot ? ' primary' : ''}" data-wfopen><b>司会をはじめる</b><small>${sub}</small></button>`;
  };
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-wfopen]'); if (b) { e.preventDefault(); openPick(); } });
})();
