/* =========================================================
   warifuri.js  区域カードを配る（監督・司会者。奉仕を始めるときに使う。今日の割りふり）
   ・順に進む：配る区域をえらぶ → 今日来た人をえらぶ → 組の作り方をえらぶ → 組をつくる → 組ごと地図に置く →［これで配る］
   ・組の作り方は2つ（使いくらべて、どちらかに決める予定）：'nazo'＝名前を指でなぞってつなぐ（1人ずつ押してもよい）・'seki'＝組の数を決めて席をうめる（車で分けるときなど）
   ・組（gs）と、どの区域に置いたかは、［これで配る］を押すまで下書き。このスマホの中だけに覚え、とちゅうで閉じても、今日のあいだは続きから
   ・［これで配る］で、区域の「今日回る人」（t.helpers）に、変わった分だけを1回で入れる・外す（give）。組そのものは、サーバーに送らない
   ・下書きのあいだに届いた変更（QRで加わった人など）は、下書きにも入れる（sync）
   ・入口は1つ：区域カードの「集まりで使う区域」の見出しの下の［司会をはじめる］（配ったあとも名前は変えず、下の小さい文字だけ変える）。いつも、配る区域をえらぶ（openPick。まとまりは folder.js の folWfSets）から始める
   ・カードやフォルダの［渡す］は、前もって渡すとき（tanomu.js・watasu.js）と、1枚だけ今日回る人をえらぶとき（openHelpers）
   ・地図の帯の×でいつでもやめられる。下書きは残る（配ってはいない）
   ・画面は飛ばさない。もう一度開いたときは、前にえらんだ区域と人にチェックが付いていて、［次へ］を押すだけで進める（人は今日だけ・配る区域のまとまりごと）
   ・地図のタップ（onTerrTap）と、区域の帯（tgPeekOk）は、割りふりのあいだだけ、ここで受け取る
   ========================================================= */
(function () {
  const KEY = () => 'kuiki_wf_' + me().id;
  const today = () => ymd(new Date());
  let on = false, layer = null;

  /* 割りふる区域：自分が担当者か今日の司会の、集まりで使う区域。フォルダ（付箋）をえらんでいるときは、そのフォルダの区域だけ */
  let only = null; // null＝全部・Set＝この区域だけ
  const allTerrs = () => D().territories.filter(t => t.group && !t.dummy && canLead(t) && !passOf(t)).sort(byNo);
  const terrs = () => allTerrs().filter(t => !only || only.has(t.id));
  window.wfOk = () => !!(typeof canGroupTerr === 'function' && canGroupTerr() && D().settings.groupOn !== 0 && allTerrs().length);

  /* 前にえらんだもの（このスマホだけ）：d＝えらんだ日・sel＝配る区域（前の日の分も、はじめのチェックに使う）・
     s＝今日来た人と組の下書き [{ t:区域, u:人, x:名簿にない人, g:組, b:下書きを始めたときの、区域に入っている人, w:組の作り方 }]。人は今日だけ。朝の集まりと午後の集まりの人がまざらないように、配る区域のまとまりごとに覚える */
  function memo() {
    let o = null;
    try { o = JSON.parse(keepGet(KEY()) || 'null'); } catch (e) { /* こわれていたら、はじめから */ }
    const td = !!o && o.d === today();
    return { today: td, sel: o && Array.isArray(o.sel) ? o.sel : [], s: td && Array.isArray(o.s) ? o.s : [] };
  }
  const saveMemo = m => keepSet(KEY(), JSON.stringify({ d: today(), sel: m.sel, s: m.s }));
  /* 今えらんでいる区域と、いちばん多く重なるまとまり（無ければ -1） */
  function poolAt(m) {
    let at = -1, best = 0;
    m.s.forEach((x, i) => { const n = x.t.filter(id => only && only.has(id)).length; if (n > best) { best = n; at = i; } });
    return at;
  }
  const rec = () => { const m = memo(), i = poolAt(m); return i < 0 ? {} : m.s[i]; };
  const pool = () => rec().u || [];
  function saveRec(patch) {
    const m = memo(), i = poolAt(m), x = Object.assign({}, i < 0 ? {} : m.s[i], patch, { t: [...only] });
    if (i < 0) m.s.push(x); else m.s[i] = x;
    saveMemo(m);
  }

  /* ---------- 組の下書き ----------
     gs：[{ id, m:[人], t:置いた区域（null＝まだ） }]。どの組にも入っていない来た人（free）は、1人のまま区域に置ける。
     base：下書きのもとになった、区域ごとの今日回る人 { 区域: [人] }。［これで配る］では、ここからの差だけを送る */
  let gs = [], base = {}, pick = null, ask2 = null, pvId = 0;
  /* 名簿にない人（訪問した人など）：組をつくる画面で名前を入れて加えた人 [{ id:'~…', name }]。
     このスマホの中だけに、今日まで覚える（覚え書きの x）。サーバーには送らない（区域に入れるのは名簿の人だけ） */
  let guests = [];
  const guest = u => guests.find(x => x.id === u);
  const who = u => guest(u) || userById(u);
  const nm = u => { const x = guest(u); return x ? x.name : uname(u); };
  const guestSig = () => JSON.stringify(gs.filter(g => g.t).flatMap(g => g.m.filter(guest).map(u => u + '@' + g.t)).sort()); // 名簿にない人を、どの区域に置いたか
  const nowMap = () => { const o = {}; terrs().forEach(t => { o[t.id] = helpersOf(t).map(h => h.uid); }); return o; };
  const sig = o => JSON.stringify(Object.keys(o).sort().map(k => [k, o[k].slice().sort()]));
  const nid = () => ++pvId;
  const inGroup = () => new Set(gs.flatMap(g => g.m));
  const free = () => { const a = inGroup(); return pool().filter(u => !a.has(u) && who(u)).sort((x, y) => byKana(who(x), who(y))); };
  const store = () => saveRec({ g: gs.map(g => ({ m: g.m, t: g.t })), b: base });
  const tidy = () => { gs = gs.filter(g => g.m.length); };
  /* 覚えている下書きを読む。前に閉じたあとで区域の人が変わっていたら、組の形だけを生かして、区域は今のとおりにする */
  function load() {
    const x = rec(), saved = Array.isArray(x.g) ? x.g : [], cur = nowMap(), out = [];
    guests = Array.isArray(x.x) ? x.x : [];
    if (saved.length && x.b && sig(x.b) === sig(cur)) saved.forEach(g => out.push({ id: nid(), m: g.m.filter(u => who(u)), t: g.t && only.has(g.t) ? g.t : null }));
    else {
      const left = {}; Object.keys(cur).forEach(k => { left[k] = cur[k].slice(); });
      const placed = new Set(Object.values(cur).flat());
      saved.forEach(g => {
        let gu = g.m.filter(u => guest(u)); // 名簿にない人は、同じ組の人が入っている区域に付ける
        if (g.t && only.has(g.t) && gu.length === g.m.length) { out.push({ id: nid(), m: gu, t: g.t }); return; }
        Object.keys(left).forEach(k => {
          const m = g.m.filter(u => left[k].includes(u));
          if (m.length) { out.push({ id: nid(), m: m.concat(gu), t: k }); gu = []; left[k] = left[k].filter(u => !m.includes(u)); }
        });
        const w = g.m.filter(u => (guest(u) ? gu.includes(u) : !placed.has(u) && userById(u)));
        if (w.length > 1) out.push({ id: nid(), m: w, t: null });
      });
      Object.keys(left).forEach(k => { if (left[k].length) out.push({ id: nid(), m: left[k], t: k }); });
    }
    gs = out; base = cur; pick = ask2 = null; tidy();
  }
  /* 下書きのあいだに、ほかの所で変わった分を取りこむ */
  function sync() {
    const cur = nowMap(); let ch = false;
    Object.keys(cur).forEach(k => {
      const b = base[k] || [];
      cur[k].filter(u => !b.includes(u)).forEach(u => { ch = true; if (!gs.some(g => g.t === k && g.m.includes(u))) gs.push({ id: nid(), m: [u], t: k }); });
      b.filter(u => !cur[k].includes(u)).forEach(u => { ch = true; gs.forEach(g => { if (g.t === k) g.m = g.m.filter(x => x !== u); }); });
    });
    if (ch || sig(cur) !== sig(base)) { base = cur; tidy(); store(); }
  }
  const wantMap = () => { const o = {}; terrs().forEach(t => { o[t.id] = [...new Set(gs.filter(g => g.t === t.id).flatMap(g => g.m.filter(u => !guest(u))))]; }); return o; }; // 名簿の人だけ
  const dirty = () => sig(wantMap()) !== sig(base) || guestSig() !== (rec().xs || '[]');

  /* ---------- どの区域を配るか ----------
     フォルダはまとめて1行、フォルダに入れていない区域は1枚ずつ1行。いくつでもえらべる。1つだけのときも出す（いつも同じ画面から始める）。
     はじめのチェック：今日えらんだ物 → 配っているとちゅうの物 → 今日の付箋のフォルダ → 前の日にえらんだ物 → フォルダが無ければ全部 */
  function openPick() {
    only = null;
    const all = allTerrs(), ok = new Set(all.map(t => t.id)), started = s => s.ids.some(id => helpersOf(terrById(id)).length);
    const fs = (window.folWfSets ? folWfSets() : []).map(s => Object.assign({}, s, { ids: s.ids.filter(id => ok.has(id)) })).filter(s => s.ids.length);
    if (!all.length) { toast('配る区域がありません'); return; }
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
    $('#wfGo').onclick = () => { const v = ids(); if (!v.length) return; saveMemo({ sel: v, s: memo().s }); only = new Set(v); closeSheet(); load(); openList(false); };
  }

  /* ---------- 今日来た人をえらぶ ---------- */
  function openList(fromMap) {
    const cur = new Set(pool().concat([...inGroup()]));
    const asg = new Set(gs.filter(g => g.t).flatMap(g => g.m)), gname = myGroup();
    const cand = D().users.filter(u => !u.inactive).sort(byKana); // 自分も、ほかの人と同じにえらべる
    const row = u => `<label class="check" data-name="${esc(u.name)}"${yomiAttr(u)}><input type="checkbox" data-wfu="${esc(u.id)}"${cur.has(u.id) ? ' checked' : ''}${asg.has(u.id) ? ' data-asg="1"' : ''}${gname && u.group === gname ? ' data-ing="1"' : ''}>${esc(u.name)}</label>`;
    const mine = gname ? cand.filter(u => u.group === gname) : [];
    const others = cand.filter(u => !gname || u.group !== gname);
    const gns = groupsAll().filter(g => g !== gname && others.some(u => u.group === g));
    const none = others.filter(u => !u.group || !gns.includes(u.group));
    const blk = (label, us) => `<div data-hg><div class="hgrp hsub"><b>${label}（${us.length}人）</b></div>${us.map(row).join('')}</div>`;
    const othersHtml = gns.length ? gns.map(g => blk(`${esc(g)}グループ`, others.filter(u => u.group === g))).join('') + (none.length ? blk('グループなし', none) : '') : others.map(row).join('');
    setSheet(headHtml(null, '今日来た人をえらぶ', fromMap ? 'あとから来た人・抜けていた人を加えます' : '次の画面で、組に分けます') + `
      <label class="field"><span>名前でさがす</span><input type="text" id="wfQ" placeholder="${yomiOn() ? '名前の一部（ひらがなでも）' : '名前の一部を入れる'}" autocomplete="off"></label>
      <div id="wfList">
        ${guests.length ? `<div data-hg><div class="hgrp"><b>名簿にない人（${guests.length}人）</b></div>${guests.map(row).join('')}</div>` : ''}
        ${mine.length ? `<div class="hgrp"><b>${esc(gname)}グループ（${mine.length}人）</b><button type="button" class="btn small" id="wfAll">全員えらぶ</button></div>${mine.map(row).join('')}` : ''}
        ${others.length ? (mine.length ? `<details class="hother"><summary class="hgrp"><b>ほかの人（${others.length}人）</b></summary>${othersHtml}</details>` : othersHtml) : ''}
      </div>
      <p class="hint">えらんだ人は、このスマホの中だけに覚えておきます（今日まで）。もう組や区域に入れた人は、チェックを外すと、そこからも外れます。</p>
      <div class="hsavebar"><button class="btn primary block" id="wfNext">${fromMap ? '地図にもどる' : '次へ：組に分ける'}</button></div>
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
      onCount(); // プログラムで付けたチェックでは change が出ないので、ここで数え直す
    };
    const onCount = () => { const n = $$('#wfList input:checked').length; $('#wfNext').disabled = !n; $('#wfNext').textContent = (fromMap ? '地図にもどる' : '次へ：組に分ける') + (n ? `（${n}人）` : ''); if ($('#wfAll')) $('#wfAll').textContent = $$('#wfList input[data-ing]').every(b => b.checked) ? 'えらぶのをやめる' : '全員えらぶ'; };
    $('#wfList').onchange = onCount; onCount();
    $('#wfNext').onclick = () => {
      const ids = $$('#wfList input:checked').map(x => x.dataset.wfu), has = new Set(ids);
      if (!ids.length) return;
      gs.forEach(g => { g.m = g.m.filter(u => has.has(u) || !who(u) || who(u).inactive); }); tidy();
      guests = guests.filter(x => has.has(x.id));
      saveRec({ u: ids, x: guests }); store();
      if (fromMap) { closeSheet(); paint(); } else openHow();
    };
    $$('[data-close]', S).forEach(b => { b.onclick = () => { closeSheet(); if (fromMap) paint(); }; });
  }

  /* ---------- 組の作り方をえらぶ ---------- */
  function openHow() {
    const w = rec().w, n = pool().length;
    const b = (k, t, d) => `<button type="button" class="btn block twoline wfhow${w === k ? ' on' : ''}" data-wfhow="${k}"><b>${t}</b><small>${d}</small></button>`;
    setSheet(headHtml(null, '組の作り方をえらぶ', `今日来た人は${n}人です。先に組を作って、次に区域を決めます`) +
      b('nazo', '指でなぞってつなぐ', '一緒に回る人の名前を、続けてなぞります。1人ずつ押してもえらべます') +
      b('seki', '席をうめる', '組の数（車の台数など）を決めて、名前を順に入れます') +
      `${gs.length ? '' : '<button type="button" class="btn block" id="wfSkip">組を作らずに、地図へ</button>'}
      <button type="button" class="btn block" id="wfBackL">もどる：今日来た人</button>`);
    $$('#sheet [data-wfhow]').forEach(x => { x.onclick = () => { saveRec({ w: x.dataset.wfhow }); openKumi(); }; });
    if ($('#wfSkip')) $('#wfSkip').onclick = () => { closeSheet(); startMap(); };
    $('#wfBackL').onclick = () => openList(false);
  }

  /* ---------- 組をつくる（なぞる・席をうめる） ---------- */
  const terrTag = g => (g.t && terrById(g.t) ? `<span class="wfgt">区域${esc(terrById(g.t).no)}</span>` : '');
  const memBtn = (g, u, mv) => `<button type="button" class="wfmem${mv ? ' mv' : ''}"${mv ? ` data-wfdrag="${esc(u)}" data-g="${g.id}"` : ''} data-wfout="${g.id}" data-u="${esc(u)}" aria-label="${esc(nm(u))}さんを組から外す">${esc(nm(u))} ×</button>`;
  let kSel = [], at = null, extra = null; // えらんでいる人・次に座る組・席を1つ足した組（席をうめる）
  function openKumi() {
    const seki = rec().w === 'seki';
    kSel = []; at = null; extra = null; tidy();
    if (seki && !gs.length) { const n = Math.max(1, Math.round(pool().length / 2.5)); for (let i = 0; i < n; i++) gs.push({ id: nid(), m: [], t: null }); }
    setSheet(headHtml(null, seki ? '席をうめる' : '指でなぞってつなぐ', seki ? '名前を押すと、オレンジの席に入ります。長めに押すと、好きな組へ動かせます' : '名前をなぞって、一緒に回る人をつなぎます。1人ずつ押してもえらべます') +
      `<div class="wfadd" id="wfAddD"><label class="field"><span>名前で加える</span><input type="text" id="wfAddQ" maxlength="30" placeholder="${yomiOn() ? '名前の一部（ひらがなでも）' : '名前の一部を入れる'}" autocomplete="off" enterkeyhint="done"></label><div id="wfAddL" hidden></div></div>
      <div id="wfK" class="wfgrid"></div>
      <div class="hsavebar">${seki ? '' : '<div class="wfrow"><button type="button" class="btn" id="wfTie"></button></div>'}
      <button type="button" class="btn primary block" id="wfToMap"></button></div>
      <button type="button" class="btn block" id="wfBackH">もどる：組の作り方</button>`);
    const draw = seki ? drawSeki : drawNazo;
    bindAdd(draw);
    if ($('#wfTie')) $('#wfTie').onclick = () => { if (kSel.length > 1) tie(kSel); };
    $('#wfToMap').onclick = () => { tidy(); store(); closeSheet(); startMap(); };
    $('#wfBackH').onclick = () => { tidy(); store(); openHow(); };
    draw();
    if (!seki) traceOn($('#wfK'));
  }
  /* 名前で加える：入力欄を押すと、今日来た人に入っていない人が全員、名前の順に出る（全体の奉仕もあるので、グループに分けない）。
     名前の一部を入れると、しぼりこむ。押すと今日来た人に加わり、続けてえらべる。入力欄の外を押すと閉じる */
  function bindAdd(draw) {
    const w = $('#wfAddD'), q = $('#wfAddQ'), l = $('#wfAddL');
    const rest = () => { const inn = new Set(pool().concat([...inGroup()])); return D().users.filter(u => !u.inactive && !inn.has(u.id)).sort(byKana); };
    const add = id => {
      saveRec({ u: [...new Set(pool().concat([id]))], x: guests }); store();
      q.value = ''; show(); draw(); toast(`${nm(id)}さんを加えました`);
      tap = false; q.focus({ preventScroll: true }); // 続けてえらべるように、入力欄にもどる
    };
    function show() {
      const v = q.value.trim(), r = rest(), hits = v ? r.filter(u => nameHit(u.name, u.yomi, v)) : r;
      l.innerHTML = !r.length ? '<p class="wfnote">名簿の人は、全員入っています</p>' : !hits.length ? '<p class="wfnote">その名前の人はいません</p>' :
        hits.map(u => `<button type="button" class="btn" data-wfadd="${esc(u.id)}"><b>${esc(u.name)}</b>${u.group ? `<small>${esc(u.group)}グループ</small>` : ''}</button>`).join('');
      $$('[data-wfadd]', l).forEach(b => { b.onclick = () => add(b.dataset.wfadd); });
    }
    const open = () => { show(); l.hidden = false; };
    const close = () => { l.hidden = true; };
    let tap = false; // 一覧の名前を押しているあいだ（押すと入力欄から外れるスマホもあるので、そのときは閉じない）
    q.onfocus = open; q.onclick = open;
    q.oninput = open;
    q.onblur = () => setTimeout(() => { if (!tap && document.activeElement !== q) close(); }, 250); // 入力欄から外れたら閉じる（キーボードの［完了］も）
    l.onpointerdown = e => { tap = true; if (e.pointerType !== 'mouse' || e.button === 0) e.preventDefault(); }; // 名前を押しても入力欄から外れない（キーボードが閉じない）
    const up = () => setTimeout(() => { if (!tap) return; tap = false; if (document.activeElement !== q) close(); }, 300);
    l.onpointerup = up; l.onpointercancel = up;
    const out = e => { if (!w.isConnected) { document.removeEventListener('pointerdown', out); return; } if (!w.contains(e.target)) { close(); q.blur(); } };
    document.addEventListener('pointerdown', out);
    q.onkeydown = e => {
      if (e.key === 'Escape') { close(); q.blur(); return; }
      if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      const b = $$('[data-wfadd]', l); if (q.value.trim() && b.length === 1) add(b[0].dataset.wfadd); else q.blur(); // 候補が1人なら、確定のキーでその人。ほかは閉じる
    };
    show();
  }
  function foot() {
    const n = gs.filter(g => g.m.length).length, f = free().length;
    $('#wfToMap').textContent = `次へ：区域へ（${n}組${f ? `・あと${f}人` : ''}）`;
  }
  function bindOut(draw) {
    $$('#wfK [data-wfout]').forEach(b => { b.onclick = e => {
      e.stopPropagation(); if (justDragged()) return;
      const g = gs.find(x => x.id === +b.dataset.wfout); if (!g) return;
      g.m = g.m.filter(u => u !== b.dataset.u); if (rec().w !== 'seki') tidy(); else at = g.id;
      store(); draw();
    }; });
  }

  /* なぞる：名前から名前へなぞる → 指を離すと組。通りすぎるだけの人は入れず、少し止まった人と、離した所の人を入れる。できた組の上で離すと、はじめに押した1人だけがその組に入る（通り道の人は入れない）。
     1人ずつ押したときは［○人で組にする］。なぞって1つもどると、行きすぎた人が外れる */
  const tie = u => { gs.push({ id: nid(), m: u.slice(), t: null }); kSel = []; store(); drawNazo(); };
  const joinG = (id, us) => { const g = gs.find(x => x.id === id); if (!g) return; g.m = [...new Set(g.m.concat(us))]; kSel = []; store(); drawNazo(); };
  function drawNazo() {
    const f = free(), g = gs.filter(x => x.m.length), el = $('#wfK'); if (!el) return;
    kSel = kSel.filter(u => f.includes(u));
    el.innerHTML = `<b class="wfh2">まだ決まっていない人（${f.length}人）</b>
      ${f.length ? `<div class="wfnames">${f.map(u => `<button type="button" class="wfname${kSel.includes(u) ? ' on' : ''}" data-wfn="${esc(u)}" aria-pressed="${kSel.includes(u)}">${esc(nm(u))}</button>`).join('')}</div>` : '<p class="wfok">全員の組が決まりました</p>'}
      <b class="wfh2">できた組（${g.length}組）</b>
      ${g.length ? g.map(x => `<div class="wfkumi" data-wfg="${x.id}">${terrTag(x)}${x.m.map(u => memBtn(x, u)).join('')}${kSel.length ? `<button type="button" class="wfmem add" data-wfjoin="${x.id}">＋ ここへ</button>` : ''}</div>`).join('') : '<p class="wfempty">名前の上で少し止めると入ります。指を離すと組になって、ここに並びます</p>'}
      <svg class="wfline" aria-hidden="true"><polyline fill="none"/></svg>`;
    $$('[data-wfn]', el).forEach(b => { b.onclick = () => { if (justDragged()) return; const u = b.dataset.wfn; kSel = kSel.includes(u) ? kSel.filter(x => x !== u) : kSel.concat([u]); drawNazo(); }; });
    $$('[data-wfjoin]', el).forEach(b => { b.onclick = () => joinG(+b.dataset.wfjoin, kSel); });
    bindOut(drawNazo);
    $('#wfTie').disabled = kSel.length < 2;
    $('#wfTie').textContent = kSel.length > 1 ? `${kSel.length}人で組にする` : '組にする';
    foot();
  }
  let dragT = 0; // なぞった・動かしたすぐあとの「押した」は数えない
  const justDragged = () => Date.now() - dragT < 350;
  function traceOn(el) {
    let tr = null; // { us:[なぞった人], x, y（最後の名前に入ったときの指の場所） }
    const chip = u => $$('[data-wfn]', el).find(b => b.dataset.wfn === u);
    const mid = b => { let x = b.offsetWidth / 2, y = b.offsetHeight / 2; for (let n = b; n && n !== el; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return [x, y]; };
    const under = e => { const n = document.elementFromPoint(e.clientX, e.clientY); return n && el.contains(n) ? n : null; };
    const clear = () => { const l = $('.wfline polyline', el); if (l) l.setAttribute('points', ''); $$('.wfname.tr', el).forEach(b => b.classList.remove('tr')); $$('.wfkumi.hit', el).forEach(b => b.classList.remove('hit')); };
    const STAY = 160; // この長さ（ミリ秒）だけ名前の上にいたら、組に入れる（離れた人へなぞるとき、通り道の人を入れない）
    const hit = u => {
      const i = tr.us.indexOf(u);
      if (i < 0) { tr.us.push(u); chip(u).classList.add('tr'); }
      else if (i === tr.us.length - 2) chip(tr.us.pop()).classList.remove('tr');
      else return;
      tr.x = tr.cx; tr.y = tr.cy;
    };
    const line = () => {
      const z = parseFloat(getComputedStyle($('#sheet')).zoom) || 1, ps = tr.us.map(u => mid(chip(u))), p = ps[ps.length - 1];
      $('.wfline polyline', el).setAttribute('points', ps.concat([[p[0] + (tr.cx - tr.x) / z, p[1] + (tr.cy - tr.y) / z]]).map(q => q.map(Math.round).join(',')).join(' '));
    };
    el.addEventListener('pointerdown', e => {
      const b = e.target.closest('[data-wfn]');
      if (tr || !b || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (b.releasePointerCapture && b.hasPointerCapture && b.hasPointerCapture(e.pointerId)) b.releasePointerCapture(e.pointerId);
      tr = { id: e.pointerId, us: [b.dataset.wfn], x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, over: b.dataset.wfn, tm: 0 };
    });
    const move = e => {
      if (!tr || e.pointerId !== tr.id) return;
      if (!el.isConnected) { off(); return; }
      if (!tr.moved && Math.hypot(e.clientX - tr.sx, e.clientY - tr.sy) < 10) return;
      if (!tr.moved) { tr.moved = true; chip(tr.us[0]).classList.add('tr'); }
      const n = under(e), b = n && n.closest('[data-wfn]'), k = n && n.closest('[data-wfg]');
      const u = b ? b.dataset.wfn : null;
      tr.cx = e.clientX; tr.cy = e.clientY;
      if (u !== tr.over) { tr.over = u; clearTimeout(tr.tm); if (u) tr.tm = setTimeout(() => { if (tr && tr.over === u) { hit(u); line(); } }, STAY); }
      $$('.wfkumi', el).forEach(x => x.classList.toggle('hit', x === k));
      line();
      // 画面の端に来たら、少しずつ送る（名前が多くて、できた組が下に隠れているとき）
      const s = $('#sheet'), r = s.getBoundingClientRect(), hb = $('.hsavebar', s).getBoundingClientRect();
      if (e.clientY > hb.top - 24) s.scrollTop += 10; else if (e.clientY < r.top + 40) s.scrollTop -= 10;
    };
    const end = e => {
      if (!tr || e.pointerId !== tr.id) return;
      const t = tr, n = under(e), k = n && n.closest('[data-wfg]'), b = n && n.closest('[data-wfn]');
      if (t.moved && b && e.type === 'pointerup') { t.cx = e.clientX; t.cy = e.clientY; hit(b.dataset.wfn); } // 指を離した所の人は、止まっていなくても入れる
      off();
      if (!t.moved || e.type === 'pointercancel') return;
      dragT = Date.now();
      if (k) joinG(+k.dataset.wfg, [t.us[0]]); else if (t.us.length > 1) tie(t.us);
    };
    function off() { if (tr) clearTimeout(tr.tm); tr = null; clear(); if (!el.isConnected) ['pointermove', 'pointerup', 'pointercancel'].forEach((n, i) => document.removeEventListener(n, i ? end : move)); }
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
    // 画面が変わったら、見張りを片づける
    new MutationObserver((_, ob) => { if (!el.isConnected) { ob.disconnect(); off(); } }).observe($('#sheetBody'), { childList: true });
  }

  /* 席をうめる：残りの人数分の席を、人の少ない組から順に置く。満席の組を押すと、席が1つ増える（ほかの組の席が減る） */
  function seats() {
    const n = {}; gs.forEach(g => { n[g.id] = g.m.length; });
    let r = free().length;
    if (r && extra !== null && n[extra] !== undefined) { n[extra]++; r--; }
    while (r-- > 0) { const g = gs.reduce((a, b) => (n[b.id] < n[a.id] ? b : a)); n[g.id]++; }
    return n;
  }
  function drawSeki() {
    const el = $('#wfK'); if (!el || (drag && press && press.seki)) return; // 名前を動かしているあいだは描き直さない
    if (!gs.length) gs.push({ id: nid(), m: [], t: null });
    const f = free(), n = seats(), open = g => n[g.id] > g.m.length;
    let c = gs.find(g => g.id === at && open(g));
    if (!c) c = gs.find(open) || null;
    at = c ? c.id : null;
    el.innerHTML = `<div class="wfcnt"><b>${pool().length}人を、何組に？</b><button type="button" class="btn" id="wfLess" aria-label="組をへらす"${gs.length < 2 ? ' disabled' : ''}>−</button><b class="wfnum">${gs.length}組</b><button type="button" class="btn" id="wfMore" aria-label="組をふやす"${gs.length >= pool().length ? ' disabled' : ''}>＋</button></div>
      <div class="wfseats">${gs.map((g, i) => `<div class="wfseat${g.id === at ? ' on' : ''}" data-wfat="${g.id}"><button type="button" class="wfseath" data-wfat="${g.id}" aria-pressed="${g.id === at}">${i + 1}組目（${g.m.length}人）</button>${terrTag(g)}${g.m.map(u => memBtn(g, u, true)).join('')}${Array.from({ length: n[g.id] - g.m.length }, (_, k) => `<span class="wfvac${g.id === at && !k ? ' nx' : ''}">${g.id === at && !k ? '次はここ' : '空き'}</span>`).join('')}</div>`).join('')}</div>
      <div class="wfpool"><b class="wfh2">まだ決まっていない人（${f.length}人）</b>
      ${f.length ? `<div class="wfnames">${f.map(u => `<button type="button" class="wfname mv" data-wfn="${esc(u)}" data-wfdrag="${esc(u)}">${esc(nm(u))}</button>`).join('')}</div>` : '<p class="wfok">全員が座りました</p>'}</div>`;
    $$('[data-wfn]', el).forEach(b => { b.onclick = () => { if (justDragged()) return; const g = gs.find(x => x.id === at); if (!g) return; g.m.push(b.dataset.wfn); if (extra === g.id) extra = null; if (seats()[g.id] <= g.m.length) { const i = gs.indexOf(g), m = seats(), nx = gs.slice(i + 1).concat(gs.slice(0, i)).find(x => m[x.id] > x.m.length); at = nx ? nx.id : null; } store(); drawSeki(); }; });
    $$('[data-wfat]', el).forEach(b => { b.onclick = e => { e.stopPropagation(); if (justDragged()) return; const g = gs.find(x => x.id === +b.dataset.wfat); if (!g || !free().length) return; at = g.id; extra = open(g) ? null : g.id; drawSeki(); }; });
    $('#wfMore').onclick = () => { gs.push({ id: nid(), m: [], t: null }); extra = null; store(); drawSeki(); };
    $('#wfLess').onclick = () => { const i = gs.map((g, k) => [g.m.length, -k, k]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0][2]; gs.splice(i, 1); extra = null; store(); drawSeki(); }; // いちばん人の少ない組をなくす（入っていた人は、下にもどる）
    bindOut(drawSeki);
    foot();
  }

  /* ---------- 組ごと地図に置く ---------- */
  function startMap() {
    if (window.folStop) folStop(); // 区域をフォルダに入れているとちゅうなら、やめる（folder.js）
    if (window.mtStop) mtStop(); // 地図でまとめてえらんでいるとちゅうなら、やめる（matome.js）
    if (typeof firstMapShow !== 'undefined') firstMapShow = false; // 初めて地図を開くときの「全部の区域を映す」（app.js）はせず、配る区域に合わせる
    showView('map');
    if (typeof hidePartPeek === 'function') hidePartPeek();
    on = true; pick = ask2 = null; document.body.classList.add('wfon');
    const pts = terrs().filter(t => okPoly(t.polygon)).flatMap(t => t.polygon);
    sync(); paint();
    // 帯の高さを測って、帯の上に全部の区域が入るようにする
    const fit = () => { if (!on || !map || !pts.length) return; map.invalidateSize({ pan: false }); map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [40, 80], paddingBottomRight: [40, ($('#wfTray') || {}).offsetHeight + 24 || 330], animate: false }); };
    fit(); setTimeout(fit, 80); // 地図の大きさが決まってから、もう一度
  }
  function stop() {
    on = false; pick = ask2 = null; only = null; document.body.classList.remove('wfon');
    if (drag) dragEnd();
    if (layer) { layer.remove(); layer = null; }
    const el = $('#wfTray'); if (el) el.hidden = true;
  }
  window.wfStop = () => { if (on) stop(); };
  function counts(t) {
    let n = 0, apt = 0;
    housesOf(t.id).forEach(h => { const u = unitsIn(h, t).length; n += u; if (u > 1) apt++; });
    return `${n}軒${apt ? `・集${apt}` : ''}`;
  }
  const gname2 = g => g.m.map(u => esc(nm(u))).join('・');
  const byId = id => gs.find(g => g.id === id);
  /* 区域の中の組。押したまま動かすと、組ごと動く。組を押してえらぶと、名前を1人ずつ動かせる */
  const inTerr = t => gs.filter(g => g.t === t.id).map(g => { const one = pick === g.id; return `<span class="wfpl${one ? ' on' : ' gd'}" data-wfpl="${g.id}"${one ? '' : ` data-wfgd="${g.id}" data-g="${g.id}"`}>${g.m.map(u => `<span class="wfpn"${one ? ` data-wfdrag="${esc(u)}" data-g="${g.id}"` : ''}>${esc(nm(u))}</span>`).join('')}</span>`; }).join('');
  function paint() {
    if (!on || !map || drag) return; // 名前を動かしているあいだは描き直さない（指を離したあとに描く）
    if (!map.getPane('wfPane')) { map.createPane('wfPane'); map.getPane('wfPane').style.zIndex = 670; } // 区域の番号（labelPane）より上
    if (!layer) layer = L.layerGroup().addTo(map); else layer.clearLayers();
    terrs().forEach(t => {
      if (!okPoly(t.polygon)) return;
      const html = `<div class="wfl${pick !== null ? ' can' : ''}" data-wft="${esc(t.id)}"><b>区域${esc(t.no)}</b> <small>${counts(t)}</small>
        <span class="wfns">${inTerr(t) || '<small>まだだれも</small>'}</span></div>`;
      const m = L.marker(center(t.polygon), { icon: L.divIcon({ className: 'wflabel', html, iconSize: [0, 0] }), keyboard: false, pane: 'wfPane' }).addTo(layer);
      m.on('click', ev => {
        L.DomEvent.stop(ev); if (justDragged()) return;
        const b = ev.originalEvent && ev.originalEvent.target.closest && ev.originalEvent.target.closest('[data-wfpl]');
        tapTerr(t.id, b ? +b.dataset.wfpl : null);
      });
      const el = m.getElement(); if (el) $$('[data-wfdrag], [data-wfgd]', el).forEach(b => L.DomEvent.on(b, 'mousedown touchstart', L.DomEvent.stopPropagation)); // 名前を動かすとき、地図は動かさない
    });
    tray();
    if ($('#wfRows')) drawList();
  }
  /* 区域を押した：何もえらんでいなければ、そこの組をえらぶ。えらんでいれば、そこへ置く（ほかの組がいたら聞く） */
  function tapTerr(tid, gid) {
    if (ask2) return;
    const here = gs.filter(g => g.t === tid), p = byId(pick);
    if (!p) { const g = byId(gid) || here[0]; if (g) { pick = g.id; paint(); } else toast('先に、下の組を押してください'); return; }
    if (p.t === tid) { pick = gid && gid !== pick ? gid : null; paint(); return; }
    if (here.length) { ask2 = tid; paint(); return; }
    p.t = tid; done1();
  }
  function done1() { pick = ask2 = null; dropSolo(); store(); paint(); }
  /* まだ置いていない1人だけの組は、「1人」にもどす（ほかの組に入れられるように） */
  function dropSolo() { gs = gs.filter(g => g.m.length && (g.t || g.m.length > 1)); }
  function pickFree(u) { const g = { id: nid(), m: [u], t: null }; dropSolo(); gs.push(g); pick = g.id; ask2 = null; paint(); }
  /* 帯（地図の下）と、一覧の下に、同じ操作を出す */
  function ctlHtml() {
    const p = byId(pick);
    if (ask2 && p) {
      const t = terrById(ask2);
      return `<div class="pp-t"><b class="wfh">区域${esc(t.no)}には、${gs.filter(g => g.t === ask2).map(gname2).join('／')}がいます</b></div>
        <div class="pp-b"><button type="button" class="btn primary" data-wfa="swap">入れかえる</button><button type="button" class="btn" data-wfa="both">一緒に</button><button type="button" class="btn" data-wfa="un">やめる</button></div>`;
    }
    const wait = gs.filter(g => !g.t && g.m.length > 1), f = free().concat(p && !p.t && p.m.length === 1 ? p.m : []).sort((x, y) => byKana(who(x), who(y))), any = wait.length + f.length;
    const help = p ? `${gname2(p)}を入れる区域を押してください${p.t ? '。区域から外すときは、この帯を押します' : ''}` : any ? '組を押してから、区域を押します' : '動かす組を押してから、行き先の区域を押します';
    const n = gs.filter(g => g.t).length;
    return `<div class="pp-t"><small>${help}${p ? '' : '<br>1人だけのときは、名前を押したまま動かします'}</small></div>
      ${any ? `<div class="tpnames">${wait.map(g => `<button type="button" class="tpname wfgr${pick === g.id ? ' on' : ''}" data-wfpick="${g.id}" data-g="${g.id}" aria-pressed="${pick === g.id}">${gname2(g)}</button>`).join('')}${f.map(u => { const s = !!p && !p.t && p.m.length === 1 && p.m[0] === u; return `<button type="button" class="tpname wfw${s ? ' on' : ''}" data-wffree="${esc(u)}" data-wfdrag="${esc(u)}" aria-pressed="${s}">${esc(nm(u))}</button>`; }).join('')}</div>` : ''}
      <div class="pp-b"><button type="button" class="btn" data-wfa="kumi">組を直す</button><button type="button" class="btn" data-wfa="came">来た人</button><button type="button" class="btn" data-wfa="view"></button></div>
      <div class="pp-b"><button type="button" class="btn primary" data-wfa="give"${dirty() ? '' : ' disabled'}>${dirty() ? `これで配る（${n}組）` : n ? '配ってあります' : 'まだ区域に入れていません'}</button></div>`;
  }
  const ACT = {
    swap() { const p = byId(pick), to = ask2, from = p.t; gs.forEach(g => { if (g.t === to) g.t = from; }); p.t = to; done1(); },
    both() { byId(pick).t = ask2; done1(); },
    un() { pick = ask2 = null; dropSolo(); paint(); },
    off() { byId(pick).t = null; done1(); },
    kumi() { pick = null; dropSolo(); store(); if (rec().w) openKumi(); else openHow(); }, // 前の画面（なぞる・席をうめる）にもどる。組の作り方をえらんでいなければ、えらぶ画面
    came() { pick = null; openList(true); },
    view() { if ($('#wfRows')) closeSheet(); else openRows(); },
    give() { give(); }
  };
  function bindCtl(el, label) {
    el.onclick = e => { // 区域に入れた組をえらんでいるとき、帯（ボタンと名前のほかの所）を押すと、区域から外す
      const p = byId(pick);
      if (!p || !p.t || ask2 || justDragged() || e.target.closest('button, [data-wfpick], [data-wffree], #wfClose')) return;
      ACT.off();
    };
    $$('[data-wfa]', el).forEach(b => { b.onclick = () => ACT[b.dataset.wfa](); if (b.dataset.wfa === 'view') b.textContent = label; });
    $$('[data-wfpick]', el).forEach(b => { b.onclick = () => { if (justDragged()) return; const id = +b.dataset.wfpick; pick = pick === id ? null : id; dropSolo(); paint(); }; });
    $$('[data-wffree]', el).forEach(b => { b.onclick = () => { if (justDragged()) return; if (b.getAttribute('aria-pressed') === 'true') { pick = null; dropSolo(); paint(); } else pickFree(b.dataset.wffree); }; });
  }
  function tray() {
    let el = $('#wfTray');
    if (!el) {
      el = document.createElement('div');
      el.id = 'wfTray'; el.className = 'partpeek tp wftray'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', '区域カードを配る');
      const pp = $('#partPeek'); pp.parentNode.insertBefore(el, pp);
    }
    el.innerHTML = '<button type="button" class="wfx" id="wfClose" aria-label="閉じる">×</button><div class="pp-t"><b>区域カードを配る</b></div>' + ctlHtml();
    el.hidden = currentView !== 'map';
    bindCtl(el, '一覧');
    $('#wfClose').onclick = () => {
      const d = dirty(); pick = null; dropSolo(); store(); stop();
      if (d) toast('まだ配っていません。［司会をはじめる］から、続きができます');
      if (typeof renderTerrs === 'function') renderTerrs();
    };
  }
  /* 一覧：地図と同じことを、区域の並びでする */
  function openRows() { setSheet(headHtml(null, '区域カードを配る', '') + '<div id="wfRows"></div>'); drawList(); }
  function drawList() {
    const el = $('#wfRows'); if (!el) return;
    el.innerHTML = terrs().map(t => `<div class="wfrw${pick !== null ? ' can' : ''}" data-wft="${esc(t.id)}"><button type="button" class="wfrb" data-wfrow="${esc(t.id)}"><span class="stamp xs${noCls(t.no)} grp">${esc(t.no)}</span><span>${esc(t.name || '')}<small>${counts(t)}</small></span></button><span class="wfns">${inTerr(t) || '<small>まだだれも</small>'}</span></div>`).join('') +
      `<div class="hsavebar partpeek tp wfctl">${ctlHtml()}</div>`;
    $$('[data-wft]', el).forEach(b => { b.onclick = e => { if (justDragged()) return; const g = e.target.closest('[data-wfpl]'); tapTerr(b.dataset.wft, g ? +g.dataset.wfpl : null); }; });
    bindCtl($('.wfctl', el), '地図');
  }

  /* ---------- 名前・組を、押したまま動かす ----------
     1人の名前（[data-wfdrag]）は1人だけ、下の組の札（[data-wfpick]）と区域の中の組（[data-wfgd]・えらんでいない組）は組ごと動く。区域・下の組・下の帯の上で離す */
  /* 席をうめる画面では、画面の上下の送りとぶつからないよう、指のときは少し長く押す（HOLD）と持ち上がる。組の上か「まだ決まっていない人」で離す */
  let drag = null;
  const HOLD = 220;
  const dragEnd = () => { if (drag && drag.el) drag.el.remove(); $$('.wfover').forEach(x => x.classList.remove('wfover')); drag = null; };
  let press = null;
  const unpress = () => { if (press) { clearTimeout(press.tm); clearInterval(press.sc); } press = null; };
  function dropAt(e) {
    const n = document.elementFromPoint(e.clientX, e.clientY); if (!n) return null;
    if (press && press.seki) {
      const k = n.closest('.wfseat'), f = n.closest('.wfpool');
      return k ? { el: k, g: +k.dataset.wfat } : f ? { el: f, free: true } : null;
    }
    const g = n.closest('[data-wfpick]'), t = n.closest('[data-wft]');
    if (g) return { el: g, g: +g.dataset.wfpick };
    if (t) return { el: t, t: t.dataset.wft };
    if (n.closest('#wfTray, .wfctl')) return { el: n.closest('#wfTray, .wfctl'), free: true };
    if (n.closest('#sheet') || !n.closest('.leaflet-container')) return null;
    const p = map.mouseEventToLatLng(e), x = terrs().find(q => okPoly(q.polygon) && inPoly(p.lat, p.lng, q.polygon));
    return x ? { t: x.id, el: $$('.wfl').find(q => q.dataset.wft === x.id) } : null;
  }
  document.addEventListener('pointerdown', e => {
    if (press || !e.target.closest || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const b = e.target.closest('[data-wfdrag], [data-wfpick], [data-wfgd]'); if (!b) return;
    const seki = !!b.closest('#wfK'); if (!seki && (!on || ask2)) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, u: b.dataset.wfdrag || null, g: b.dataset.g ? +b.dataset.g : null, txt: b.dataset.wfgd && byId(+b.dataset.wfgd) ? byId(+b.dataset.wfgd).m.map(nm).join('・') : b.textContent.replace(/ ×$/, ''), seki };
    if (seki && e.pointerType !== 'mouse') press.tm = setTimeout(() => { if (press) raise(press.x, press.y); }, HOLD);
  });
  function raise(x, y) {
    const el = document.createElement('div'); el.className = 'wfghost'; el.textContent = press.txt; document.body.appendChild(el);
    drag = { el }; press.cx = x; press.cy = y;
    follow();
    // 組と名前が離れているとき：画面の端に持っていくと、少しずつ送る
    if (press.seki) press.sc = setInterval(() => {
      const s = $('#sheet'), hb = $('.hsavebar', s); if (!press || !hb) return;
      if (press.cy > hb.getBoundingClientRect().top - 20) s.scrollTop += 8; else if (press.cy < s.getBoundingClientRect().top + 50) s.scrollTop -= 8; else return;
      follow();
    }, 16);
  }
  function follow() {
    const x = press.cx, y = press.cy;
    drag.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-130%)`;
    const d = dropAt({ clientX: x, clientY: y });
    $$('.wfover').forEach(q => q.classList.remove('wfover')); if (d && d.el) d.el.classList.add('wfover');
  }
  // 持ち上げたあとは、画面を送らない
  document.addEventListener('touchmove', e => { if (drag && press && press.seki && e.cancelable) e.preventDefault(); }, { passive: false });
  document.addEventListener('pointermove', e => {
    if (!press || e.pointerId !== press.id) return;
    if (!drag) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 10) return;
      if (press.tm) { unpress(); return; } // 持ち上がる前に動いた＝画面を送っている
      raise(e.clientX, e.clientY);
    }
    press.cx = e.clientX; press.cy = e.clientY; follow();
  });
  const lift = e => {
    if (!press || e.pointerId !== press.id) return;
    const p = press, was = !!drag, d = was && e.type === 'pointerup' ? dropAt(e) : null;
    unpress(); if (!was) return;
    dragEnd(); dragT = Date.now();
    if (p.seki) { if (d) moveSeat(p, d); else drawSeki(); return; }
    if (on && d) moveTo(p, d); else if (on) paint();
  };
  document.addEventListener('pointerup', lift); document.addEventListener('pointercancel', lift);
  function moveSeat(p, d) {
    const from = byId(p.g), to = d.g ? byId(d.g) : null;
    if (from !== to && !(d.free && !from)) {
      if (from) from.m = from.m.filter(u => u !== p.u);
      if (to && !to.m.includes(p.u)) to.m.push(p.u);
      extra = null; store();
    }
    drawSeki();
  }
  function moveTo(p, d) {
    const from = byId(p.g);
    if (!p.u) { // 組ごと
      const t = d.t || (d.g && byId(d.g) ? byId(d.g).t : null);
      if (from && d.free && from.t) { from.t = null; done1(); return; } // 下の帯で離すと、区域から外す
      if (!from || !t) { paint(); return; }
      pick = from.id; ask2 = null; tapTerr(t); return;
    }
    if ((from && (d.g === from.id || (d.t && d.t === from.t))) || (d.free && !from)) { paint(); return; }
    if (from) from.m = from.m.filter(u => u !== p.u);
    const here = d.t ? gs.filter(g => g.t === d.t && g.m.length) : [];
    const to = d.g ? byId(d.g) : here.length === 1 ? here[0] : null; // 区域に組が1つなら、その組に加わる
    if (to) { if (!to.m.includes(p.u)) to.m.push(p.u); } else if (d.t) gs.push({ id: nid(), m: [p.u], t: d.t });
    done1();
  }

  /* ［これで配る］：下書きを始めたときからの差だけを、1回で送る */
  async function give() {
    sync();
    const want = wantMap(), ch = [];
    terrs().forEach(t => {
      const add = want[t.id].filter(u => !base[t.id].includes(u)), del = base[t.id].filter(u => !want[t.id].includes(u));
      if (add.length || del.length) ch.push({ t, add, del });
    });
    if (!dirty()) return;
    const over = ch.find(c => want[c.t.id].length > 40);
    if (over) { toast(`区域${over.t.no}は、40人までです`); return; }
    const inPart = c => (canSplit(c.t) ? partsOf(c.t).filter(p => (p.uids || []).some(u => c.del.includes(u))) : []);
    const ps = ch.filter(c => inPart(c).length);
    if (ps.length && !await ask('', { title: '回る範囲を渡してある人を外しますか？',
      body: ps.map(c => `区域${c.t.no}：${c.del.filter(u => inPart(c).some(p => p.uids.includes(u))).map(u => `${uname(u)}さん`).join('・')}`).join(' ／ ') + '。渡した範囲からも外します。外す前の記録は、そのまま残ります。', ok: '外して配る' })) return;
    if (!on) return; // 確かめているあいだに、ほかの画面に移った
    const at0 = new Date().toISOString(), out = terrs().map(t => ({ t, g: gs.filter(g => g.t === t.id) })).filter(x => x.g.length);
    base = want; store(); saveRec({ xs: guestSig() });
    const gn = [...new Set(out.flatMap(x => x.g.flatMap(g => g.m.filter(guest))))].map(nm);
    stop();
    if (ch.length) commit(out.length ? '区域カードを配りました' : '区域カードから外しました', () => {
      ch.forEach(c => {
        const gone = new Set(c.del), has = new Set(helpersOf(c.t).map(h => h.uid));
        const pt = inPart(c);
        c.t.helpers = helpersOf(c.t).filter(h => !gone.has(h.uid)).concat(c.add.filter(u => !has.has(u)).map(uid => ({ uid, until: endOfToday(), by: me().id, at: at0 })));
        pt.forEach(p => { p.uids = p.uids.filter(u => !gone.has(u)); });
      });
    });
    if (!out.length) return;
    setSheet(headHtml(null, '区域カードを配りました', 'このまま読み上げられます') +
      out.map(x => `<div class="wfsaid"><b>区域${esc(x.t.no)}</b> ${esc(x.t.name || '')}<br><b class="wfsn">${x.g.map(gname2).join('／')}</b></div>`).join('') +
      (gn.length ? `<p class="wfnote">名簿にない人（${gn.map(esc).join('・')}）のスマホには届きません。一緒に回る人の区域カードを見てもらってください。</p>` : '') +
      '<p class="hint">直すときも、［司会をはじめる］を押します。</p><button type="button" class="btn primary block" data-close>閉じる</button>');
  }

  /* 割りふりのあいだは、区域のタップをここで受け取る（区域の帯は出さない） */
  const _tap = window.onTerrTap;
  window.onTerrTap = function (t, e, keep) {
    if (on && t && terrs().some(x => x.id === t.id)) { if (!drag && !justDragged()) tapTerr(t.id); return; }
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
  if (_rt) window.renderTerrs = function () { const r = _rt.apply(this, arguments); if (on) { sync(); paint(); } return r; };

  /* 今日、このスマホで配った区域があるか。カードの［渡す］で1枚だけ今日回る人を決めた分は入れない */
  function gaveToday() {
    const m = memo();
    return m.today && allTerrs().some(t => m.sel.includes(t.id) && helpersOf(t).length);
  }
  /* 今日の司会を、ほかの人に全部渡してあるときの、その人たち（1枚でも自分が司会なら空） */
  function otherLeads() {
    const ls = allTerrs().map(t => leadOf(t));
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
