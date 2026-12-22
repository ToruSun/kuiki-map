/* =========================================================
   tanomu.js  司会をたのむ（フォルダごと。監督・司会者・区域係）
   ・自分のフォルダの［…］→［司会をたのむ］。フォルダの中の自分のカードに、司会する人を決めておく
     - 今すぐわたす：今日だけ／日をえらぶ／返してもらうまで
     - 日を決めてたのむ：カレンダーの予定の日ごと（予定にない日も足せる）。使えるのはその日だけ
   ・データは区域の asks（人・始まり・終わり）。しくみは app.js の leadStart・leadAt とサーバーの leadAt_ の説明を見る
     次の人の日が来たら、返していなくても自動で移る。日の終わりに持ち主にもどる
   ・付箋（folder.js）はメモ書きのまま。日と結びつけない
   ========================================================= */
(function () {
  const now = () => Date.now(), today = () => jstYmd(now());
  const dayMs = d => Date.parse(`${d}T00:00:00+09:00`), endMs = d => dayMs(d) + DAY - 1;
  const WD = '日月火水木金土';
  const full = d => `${mdOf(d)}（${WD[new Date(`${d}T00:00:00Z`).getUTCDay()]}）`;
  const fr = a => Date.parse(a.from), un = a => Date.parse(a.until);
  const nos = ts => ts.slice().sort(byNo).map(t => t.no).join('・');
  const fol = id => (D().folders || []).find(f => f && f.id === id && f.by === me().id) || null;
  const own = f => (f.cards || []).map(terrById).filter(t => t && t.holder === me().id && t.group && !t.dummy).sort(byNo);
  const tag = f => (window.folTag ? folTag(f) : 'フォルダ');
  const people = () => D().users.filter(u => !u.inactive && u.id !== me().id && canGroupUser(u)).sort(byKana);
  const opts = (sel, first) => (first ? `<option value="">${first}</option>` : '') + people().map(u => `<option value="${esc(u.id)}"${u.id === sel ? ' selected' : ''}>${esc(u.name)}さん</option>`).join('');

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
    window.askLive(own(f).filter(x => x.id !== t.id)).forEach(g => { if (!(t.asks || []).some(a => a.id === g.a.id)) add([t], g.a.uid, fr(g.a), un(g.a), g.a.id); });
  };
  window.askDrop = cs => stop(cs.filter(t => t.holder === me().id), () => true);
  async function fresh() { if (LIVE) { try { await refresh(true); } catch (e) { /* 通信できなくても続ける（サーバーで確かめる） */ } } }

  /* ---------- 司会をたのむ ---------- */
  let st = null; // { id（フォルダ）, m（'2027-01'）, pick: {日: 人}, plus: [足した日], del: [× で消した、たのんである日], dirty（まだ送っていない変更がある）, ima, ad }
  const addM = (m, n) => { const [y, x] = m.split('-').map(Number); return new Date(Date.UTC(y, x - 1 + n, 1)).toISOString().slice(0, 7); };
  function dayRows(f, m) {
    const ts = own(f), all = ts.length && ts.every(isAllUse), some = ts.some(isAllUse), by = new Map();
    const put = (d, s) => { if (d >= today() && d.slice(0, 7) === m) { if (!by.has(d)) by.set(d, []); if (s) by.get(d).push(s); } };
    (D().schedules || []).filter(s => s && s.date && ((!s.group && some) || (s.group === me().group && !all))).forEach(s => put(s.date, s));
    nextG(ts).concat(backG(ts), curG(ts)).forEach(g => { const d = jstYmd(fr(g.a)); if (isDay(g.a, d)) put(d); });
    st.plus.forEach(d => put(d));
    return [...by.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([d, ss]) => ({ d, ss: ss.sort((a, b) => ((a.time || '') < (b.time || '') ? -1 : 1)) }));
  }
  const nowAsk = (ts, d) => { const g = groups(ts, a => !a.x && isDay(a, d) && un(a) > now())[0]; return g ? g.a.uid : ''; };
  function guess(f, r) { // 予定の司会者の名前から
    const ts = own(f);
    if (groups(ts, a => isDay(a, r.d)).length) return ''; // 一度たのんだ日（取りやめた・返された）は、自動では入れない
    const z = x => String(x || '').replace(/[\s　]+/g, '').replace(/(さん|兄弟)$/, '');
    const s = r.ss.find(s => !s.group && s.host); if (!s) return '';
    const u = people().filter(u => z(u.name) === z(s.host)); return u.length === 1 ? u[0].id : '';
  }
  const diff = (f, days) => {
    const ts = own(f), put = [], off = [];
    days.forEach(d => { if (!(d in st.pick)) return; const o = nowAsk(ts, d), n = st.pick[d]; if (n === o) return; if (n) put.push(d); else off.push(d); });
    return { put, off };
  };
  const okTxt = x => [x.put.length ? `${x.put.length}日分をたのむ` : '', x.off.length ? `${x.off.length}日分を取りやめる` : ''].filter(Boolean).join('・') || '司会する人をえらんでください';
  function paintOk(f, days) { const b = $('#askOk'); if (!b) return; const x = diff(f, days); b.textContent = okTxt(x); b.disabled = !x.put.length && !x.off.length;
    const h = $('#askNone'); if (h) h.hidden = !st.plus.some(d => !st.pick[d]) || b.disabled; }
  const sub = f => `「${esc(tag(f))}」のフォルダ・区域${own(f).length}枚`;
  const row = (r, f) => {
    const b = groups(own(f), a => a.x && a.xb === 'l' && isDay(a, r.d))[0];
    // たのんである日を × で消したとき：一覧に残し、［たのむ］を押すまで取り消せる
    if (st.del.includes(r.d)) return `<div class="askrow off" data-askrow="${r.d}"><div><b>${full(r.d)}</b><small>${esc(uname(nowAsk(own(f), r.d)))}さん：取りやめます</small></div><button type="button" class="btn small" data-askundel="${r.d}">もどす</button></div>`;
    const x = !r.ss.length && (st.plus.includes(r.d) || nowAsk(own(f), r.d)); // カレンダーの予定の日は消せない（「たのまない」をえらぶ）
    return `<div class="askrow" data-askrow="${r.d}"><div><b>${full(r.d)}</b>${r.ss.length ? `<small>${[...new Set(r.ss.map(s => s.time).filter(Boolean))].map(esc).join('・')}</small>` : ''}${b && !st.pick[r.d] ? `<small>${esc(uname(b.a.uid))}さんが返しました</small>` : ''}</div>
      <select data-askday="${r.d}" aria-label="${full(r.d)}に司会する人">${opts(st.pick[r.d], x && !st.pick[r.d] ? '人をえらぶ' : 'たのまない')}</select>${x ? `<button type="button" class="askx" data-askdel="${r.d}" aria-label="${full(r.d)}を消す">×</button>` : ''}</div>`;
  };
  function wireRows(f) { $$('[data-askday]', $('#sheet')).forEach(s => { s.onchange = () => { st.pick[s.dataset.askday] = s.value; st.dirty = true; guard(); paintOk(f, Object.keys(st.pick)); }; });
    $$('[data-askdel]', $('#sheet')).forEach(b => { b.onclick = () => { const d = b.dataset.askdel; st.plus = st.plus.filter(x => x !== d); if (nowAsk(own(f), d)) { st.del.push(d); st.pick[d] = ''; } else delete st.pick[d]; st.dirty = true; sheetKeep = true; draw(); }; });
    $$('[data-askundel]', $('#sheet')).forEach(b => { b.onclick = () => { const d = b.dataset.askundel; st.del = st.del.filter(x => x !== d); delete st.pick[d]; sheetKeep = true; draw(); }; }); }
  window.askOpen = id => {
    const f = fol(id); if (!askCan(f)) return;
    if (!people().length) { toast('司会をたのめる人（ほかの監督・司会者）がいません'); return; }
    st = { id, m: today().slice(0, 7), pick: {}, plus: [], del: [], dirty: false };
    // 今月に日がなければ、日のある次の月から
    for (let i = 0; i < 4 && !dayRows(f, st.m).length; i++) st.m = i === 3 ? today().slice(0, 7) : addM(st.m, 1);
    draw();
  };
  function draw() {
    const f = fol(st.id); if (!f) { closeSheet(); return; }
    const ts = own(f), rows = dayRows(f, st.m), m0 = today().slice(0, 7);
    rows.forEach(r => { if (!(r.d in st.pick)) st.pick[r.d] = nowAsk(ts, r.d) || guess(f, r); });
    const mn = m => `${Number(m.slice(5))}月`;
    setSheet(headHtml(null, '司会をたのむ', sub(f)) + `
      <button type="button" class="btn block twoline askmenu" id="askIma"><b>今すぐわたす ›</b><small>今日から使ってもらう</small></button>
      <p class="q">日を決めてたのむ</p>
      <p class="hint">その日だけ、えらんだ人の区域カードの画面に、このフォルダが出ます。</p>
      <p class="askm"><b>${mn(st.m)}の予定</b></p>
      ${rows.map(r => row(r, f)).join('') || '<p class="muted">この月の集まりの予定はありません。下の［日を足す］で日を入れられます。</p>'}
      ${rows.some(r => r.ss.some(s => s.host && !s.group)) ? '<p class="hint">カレンダーの予定に司会者の名前があれば、はじめから入っています。</p>' : ''}
      <div class="asknav"><button type="button" class="btn" data-askm="-1"${st.m <= m0 ? ' disabled' : ''}>‹ ${mn(addM(st.m, -1))}</button><button type="button" class="btn" data-askm="1"${st.m >= addM(m0, 5) ? ' disabled' : ''}>${mn(addM(st.m, 1))} ›</button></div>
      <button type="button" class="btn block baddfl" id="askAdd">＋ 予定にない日を足す</button>
      <p class="hint" id="askNone" hidden>人をえらんでいない日は、たのみません。</p>
      <div class="hsavebar"><button type="button" class="btn primary block" id="askOk"></button></div>
      <button type="button" class="btn block" data-close>やめる</button>`);
    wireRows(f); guard(); paintOk(f, Object.keys(st.pick));
    $('#askIma').onclick = () => { st.ima = { who: '', k: 'back', d: jstYmd(now() + DAY) }; drawIma(); };
    $('#askAdd').onclick = () => { const d = rows.length ? jstYmd(dayMs(rows[rows.length - 1].d) + 7 * DAY) : st.m === m0 ? today() : st.m + '-01'; st.ad = { d, rep: 0, until: schedMonthEnd(d) }; drawAdd(); };
    $$('[data-askm]', $('#sheet')).forEach(b => { b.onclick = () => { st.m = addM(st.m, Number(b.dataset.askm)); sheetKeep = true; draw(); }; });
    $('#askOk').onclick = () => save(Object.keys(st.pick));
  }
  /* 予定にない日を足す：一覧に日を足すだけ（まだたのまない）。たのむのは、もとの画面の［○日分をたのむ］で1回にまとめる */
  function drawAdd() {
    const f = fol(st.id); if (!f) { closeSheet(); return; }
    const a = st.ad, max = jstYmd(now() + 190 * DAY);
    const all = schedRepeatDates(a.d, a.rep, a.until).dates.filter(d => d >= today() && d <= max);
    const has = new Set(all.filter(d => !st.del.includes(d) && dayRows(f, d.slice(0, 7)).some(r => r.d === d))), days = all.filter(d => !has.has(d));
    setSheet(headHtml(null, '日を足す', sub(f)) + `
      <label class="field"><span>${a.rep ? 'はじめの日' : '日にち'}</span><input type="date" id="askD" min="${today()}" max="${max}" value="${esc(a.d)}"></label>
      <div class="field"><span>くり返し</span><div class="seg askseg" role="group" aria-label="くり返し">${[[0, 'しない'], [7, '毎週'], [14, '2週ごと']].map(([n, l]) => `<button type="button" data-askrep="${n}" aria-pressed="${a.rep === n}">${l}</button>`).join('')}</div></div>
      ${a.rep ? `<label class="field"><span>いつまで</span><input type="date" id="askU" min="${today()}" max="${max}" value="${esc(a.until)}"></label>` : ''}
      <p class="hint">${!all.length ? '今日から半年先までの日を入れてください。' : `${days.length ? `足す日：${days.map(full).join('、')}` : ''}${has.size ? `${days.length ? '<br>' : ''}もう一覧にある日：${[...has].map(full).join('、')}` : ''}`}</p>
      <p class="hint">司会する人は、前の画面でえらびます。</p>
      <div class="hsavebar"><button type="button" class="btn primary block" id="askPut"${days.length ? '' : ' disabled'}>${days.length > 1 ? `${days.length}日分を足す` : 'この日を足す'}</button></div>
      <button type="button" class="btn block" id="askBack">もどる</button>`);
    guard();
    $('#askD').onchange = e => { a.d = e.target.value; if (a.d && a.until < a.d) a.until = schedMonthEnd(a.d); sheetKeep = true; drawAdd(); };
    if ($('#askU')) $('#askU').onchange = e => { a.until = e.target.value; sheetKeep = true; drawAdd(); };
    $$('[data-askrep]', $('#sheet')).forEach(b => { b.onclick = () => { a.rep = Number(b.dataset.askrep); sheetKeep = true; drawAdd(); }; });
    $('#askBack').onclick = draw;
    $('#askPut').onclick = () => {
      days.forEach(d => { if (st.del.includes(d)) { st.del = st.del.filter(x => x !== d); delete st.pick[d]; } else st.pick[d] = ''; if (!st.plus.includes(d)) st.plus.push(d); });
      st.m = days[0].slice(0, 7); st.dirty = true; draw();
      const r = $(`[data-askrow="${days[0]}"]`); if (r) r.scrollIntoView({ block: 'center' });
    };
  }
  /* えらんだだけで、まだたのんでいないときは、閉じる前に確かめる */
  function guard() {
    if (!st.dirty) return;
    sheetGuard = async () => {
      const f = fol(st.id), x = f ? diff(f, Object.keys(st.pick)) : null;
      if (x && (x.put.length || x.off.length) && !await ask('', { title: 'まだたのんでいません', body: 'えらんだ内容は、まだ送っていません。閉じると、なくなります。', ok: 'たのまずに閉じる', cancel: '画面にもどる' })) return;
      closeSheet();
    };
    $$('[data-close]', $('#sheet')).forEach(b => { b.onclick = sheetGuard; });
  }
  async function save(days) {
    await fresh();
    const f = fol(st.id); if (!f || !own(f).length) { closeSheet(); toast('このフォルダに、あなたのカードがありません'); return; }
    const ts = own(f), x = diff(f, days); if (!x.put.length && !x.off.length) return;
    const p = Object.assign({}, st.pick);
    closeSheet();
    commit([x.put.length ? `${x.put.length}日分の司会をたのみました` : '', x.off.length ? `${x.off.length}日分を取りやめました` : ''].filter(Boolean).join('・'), () => {
      x.put.concat(x.off).forEach(d => stop(ts, a => isDay(a, d)));
      x.put.forEach(d => add(ts, p[d], d === today() ? now() + 1 : dayMs(d), endMs(d), newId()));
    });
  }

  /* 今すぐわたす */
  function drawIma() {
    const f = fol(st.id); if (!f) { closeSheet(); return; }
    const s = st.ima, ts = own(f), u = s.who ? userById(s.who) : null;
    const until = s.k === 'day' ? endMs(today()) : s.k === 'date' ? (s.d >= today() ? endMs(s.d) : 0) : Date.parse('2099-12-31T00:00:00Z');
    const cur = curG(ts), hit = until ? nextG(ts).find(g => fr(g.a) <= until) : null;
    const info = s.k === 'day' ? '今日の終わりに、自動であなたにもどります。' : s.k === 'date' ? (until ? `${full(s.d)}の終わりに、自動であなたにもどります。` : '今日より後の日をえらんでください。') : 'わたした人が返すか、あなたが返却してもらうまで使えます。';
    setSheet(headHtml(null, '今すぐわたす', sub(f)) + `
      <label class="field"><span>わたす人</span><select class="big" id="askWho">${opts(s.who, '人をえらんでください')}</select></label>
      <p class="q">いつまで</p>
      ${[['day', '今日だけ'], ['date', '日をえらぶ'], ['back', '返してもらうまで']].map(([k, l]) => `<button type="button" class="btn block${s.k === k ? ' primary' : ''}" data-askk="${k}" aria-pressed="${s.k === k}">${l}</button>${k === 'date' && s.k === k ? `<label class="field"><span>この日まで</span><input type="date" id="askD" min="${today()}" max="${jstYmd(now() + 190 * DAY)}" value="${esc(s.d)}"></label>` : ''}`).join('')}
      <p class="hint">${info}</p>
      ${cur.length && u && cur.some(g => g.a.uid !== u.id) ? `<div class="notice warn">今は${esc([...new Set(cur.map(g => uname(g.a.uid) + 'さん'))].join('・'))}が司会です。わたすと、${esc(u.name)}さんに移ります。</div>` : ''}
      ${hit ? `<div class="notice warn">${full(jstYmd(fr(hit.a)))}は${esc(uname(hit.a.uid))}さんにたのんでいます。その日になると、${esc(uname(hit.a.uid))}さんに移ります。</div>` : ''}
      <div class="hsavebar"><button type="button" class="btn primary block" id="askOk"${u && until ? '' : ' disabled'}>${u ? `${esc(u.name)}さんに今すぐわたす` : 'わたす人をえらんでください'}</button></div>
      <button type="button" class="btn block" id="askBack">もどる</button>`);
    guard();
    $('#askWho').onchange = e => { s.who = e.target.value; sheetKeep = true; drawIma(); };
    $$('[data-askk]', $('#sheet')).forEach(b => { b.onclick = () => { s.k = b.dataset.askk; sheetKeep = true; drawIma(); }; });
    if ($('#askD')) $('#askD').onchange = e => { s.d = e.target.value; sheetKeep = true; drawIma(); };
    $('#askBack').onclick = draw;
    $('#askOk').onclick = async () => {
      await fresh();
      const g = fol(st.id), cs = g ? own(g) : []; if (!cs.length) { closeSheet(); toast('このフォルダに、あなたのカードがありません'); return; }
      closeSheet();
      commit(`「${tag(g)}」のフォルダ（${cs.length}枚）を${u.name}さんにわたしました`, () => add(cs, u.id, now(), until, newId()));
      if (st.dirty) { const y = diff(g, Object.keys(st.pick)); if (y.put.length || y.off.length) draw(); } // 日を決めてたのむほうに、まだ送っていない分があれば、画面にもどる
    };
  }

  /* 日を押したとき：人を変える・たのまない */
  function openDay(fid, d) {
    const f = fol(fid); if (!f) return;
    const ts = own(f), o = nowAsk(ts, d), b = o ? null : backG(ts).find(g => jstYmd(fr(g.a)) === d);
    setSheet(headHtml(null, `${full(d)}の司会`, o ? `今は${esc(uname(o))}さんにたのんでいます` : b ? `${esc(uname(b.a.uid))}さんが返しました` : '') + `
      <label class="field"><span>司会する人</span><select class="big" id="askWho">${opts(o, o ? '' : '人をえらんでください')}</select></label>
      ${o ? '<p class="hint">変えると、前の人と新しい人の両方に知らせます。</p>' : ''}
      <button type="button" class="btn primary block" id="askOk" disabled>この人にたのむ</button>
      ${o ? `<button type="button" class="btn danger block" id="askOff">${mdOf(d)}はだれにもたのまない</button>` : ''}
      <button type="button" class="btn block" data-close>閉じる</button>`);
    $('#askWho').onchange = e => { $('#askOk').disabled = !e.target.value || e.target.value === o; };
    const go = async who => {
      await fresh();
      const g = fol(fid), cs = g ? own(g) : []; closeSheet(); if (!cs.length) return;
      commit(who ? `${full(d)}の司会を${uname(who)}さんにたのみました` : `${full(d)}の司会を取りやめました`, () => {
        stop(cs, a => isDay(a, d));
        if (who) add(cs, who, d === today() ? now() + 1 : dayMs(d), endMs(d), newId());
      });
    };
    $('#askOk').onclick = () => go($('#askWho').value);
    if ($('#askOff')) $('#askOff').onclick = () => go('');
  }

  /* ---------- 持ち主のフォルダの中：今の司会・司会の予定 ---------- */
  const partTxt = (g, ts) => (g.ts.length < ts.length ? `<small>区域${esc(nos(g.ts))}だけ</small>` : '');
  window.askBoxHtml = f => {
    if (!f || f.lf) return '';
    const ts = own(f), cur = curG(ts), nx = nextG(ts).map(g => ({ g })).concat(backG(ts).map(g => ({ g, back: true }))).sort((a, b) => fr(a.g.a) - fr(b.g.a));
    if (!cur.length && !nx.length) return '';
    return `<div class="askbox">${cur.length ? `<b class="askh">今の司会</b>${cur.map(g => `<div class="asknow"><b>${esc(uname(g.a.uid))}さん</b><span>${leadEndTxt(Object.assign({ ask: true }, g.a))}</span></div>${partTxt(g, ts)}<button type="button" class="btn block" data-askend="${esc(g.a.id)}" data-askf="${esc(f.id)}">返却してもらう</button>`).join('')}` : ''}
      ${nx.length ? `<b class="askh">司会の予定</b>${nx.map(({ g, back }) => { const d = jstYmd(fr(g.a)); return `<button type="button" class="askline${back ? ' back' : ''}" data-askline="${d}" data-askf="${esc(f.id)}"><span>${full(d)}</span><b>${esc(uname(g.a.uid))}さん${back ? 'が返しました' : ''}${partTxt(g, ts)}</b><i aria-hidden="true">›</i></button>`; }).join('')}` : ''}
      <button type="button" class="btn block" data-askmore="${esc(f.id)}">日を足す</button></div>`;
  };
  window.askSub = f => {
    if (!f || f.lf) return '';
    const ts = own(f), c = curG(ts)[0], n = nextG(ts)[0];
    return c ? `今の司会 ${uname(c.a.uid)}さん` : n ? `次の司会 ${full(jstYmd(fr(n.a)))} ${uname(n.a.uid)}さん` : '';
  };

  /* ---------- 司会する人：先の日のフォルダ・終わりの説明・知らせ ---------- */
  const mineG = test => groups(D().territories.filter(t => t.holder && t.holder !== me().id && t.group), (a, t) => a.uid === me().id && test(a, t));
  window.askWait = () => (D().settings.groupOn === 0 ? [] : mineG(a => !a.x && fr(a) > now()));
  const srcTag = g => { const f = (D().folders || []).find(f => f && f.by === g.a.h && g.ts.some(t => (f.cards || []).includes(t.id))); return f ? `「${esc(tag(f))}」のフォルダ` : ''; };
  window.askWaitHtml = () => askWait().map(g => { const d = jstYmd(fr(g.a));
    return `<section class="fol"><div class="folhead"><span class="foltag">${full(d)}</span><span class="folsub">${esc(uname(g.a.h))}さんのフォルダ・${mdOf(d)}の司会</span><b>${g.ts.length}枚</b></div>
      <div class="folbody"><p class="leadnos">${g.ts.slice().sort(byNo).map(t => `<span class="stamp xs${noCls(t.no)} grp">${esc(t.no)}</span>`).join('')}</p><p class="muted">使えるのは${full(d)}だけです。その日になると、ここに区域カードが出ます。</p>
      <button type="button" class="btn block folret" data-askret="${esc(g.a.id)}">フォルダごと返す（${g.ts.length}枚）</button></div></section>`; }).join('');
  window.askEndNote = cs => { const l = leadOf(cs[0]); return l && l.ask && !leadOpen(l) ? `<p class="muted">返さなくても、${leadLong(l) ? mdOf(jstYmd(un(l))) : '今日'}の終わりに自動で${esc(uname(l.h))}さんにもどります。</p>` : ''; };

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
        if (fr(a) > now()) { note(a.id + ':n', `<b>${who}さんから司会をたのまれました。</b><br>${full(d)}　${where}`); return; }
        const l = g.ts.map(t => leadStart(t, now())).filter(l => l && l.id !== a.id);
        if (l.length === g.ts.length) { if (l[0].uid !== me().id) note(a.id + ':m', `<b>${srcTag(g) || `区域${esc(nos(g.ts))}`}は、${esc(uname(l[0].uid))}さんに移りました。</b><br>返す操作はいりません。`); return; }
        note(a.id + ':g', `<b>${who}さんからフォルダが届きました。</b><br>${where}<br>${leadOpen(a) ? '今から司会に使えます。返すまで使えます。' : `使えるのは${leadLong(Object.assign({ ask: true }, a)) ? full(jstYmd(un(a))) + 'まで' : '今日だけ'}です。`}`);
      });
      mineG(a => a.x && a.xb === 'h' && recent(a) && un(a) > now()).forEach(g => {
        const a = g.a, d = jstYmd(fr(a)), before = Date.parse(a.x) < fr(a);
        // 同じ日をもう一度たのまれているときは、取りやめの知らせは出さない
        if (before && mineG(b => !b.x && jstYmd(fr(b)) === d).length) return;
        note(a.id + ':x', before ? `<b>${full(d)}の司会は、取りやめになりました。</b><br>${esc(uname(a.h))}さんのカード　区域${esc(nos(g.ts))}` : `<b>${esc(uname(a.h))}さんに、区域${esc(nos(g.ts))}がもどりました。</b><br>司会は終わりです。`);
      });
    }
    groups(D().territories.filter(t => t.holder === me().id), a => a.x && a.xb === 'l' && recent(a)).forEach(g => {
      const a = g.a, d = jstYmd(fr(a));
      if (Date.parse(a.x) < fr(a)) { if (fr(a) > now()) note(a.id + ':l' + g.ts.length, `<b>${esc(uname(a.uid))}さんが、${full(d)}の司会を返しました。</b><br>区域${esc(nos(g.ts))}。ほかの人にたのむときは、フォルダの「司会の予定」の日を押します。`); }
      else note(a.id + ':l' + g.ts.length, `<b>${esc(uname(a.uid))}さんが、区域${esc(nos(g.ts))}を返しました。</b>`);
    });
    return out.join('');
  };

  document.addEventListener('click', async e => {
    const q = s => e.target.closest && e.target.closest(s);
    let x;
    if ((x = q('[data-askline]'))) openDay(x.dataset.askf, x.dataset.askline);
    else if ((x = q('[data-askmore]'))) askOpen(x.dataset.askmore);
    else if ((x = q('[data-askseen]'))) { lsSet(SEEN(), JSON.stringify([...seen(), x.dataset.askseen].slice(-300))); renderCards(); }
    else if ((x = q('[data-askend]'))) {
      const f = fol(x.dataset.askf), id = x.dataset.askend; if (!f) return;
      const pick = () => curG(own(f)).find(g => g.a.id === id), g = pick(); if (!g) return;
      const nm = uname(g.a.uid);
      if (!await ask('', { title: `${nm}さんから返却してもらいますか？`, body: `区域${nos(g.ts)}で、${nm}さんの司会は終わります。`, ok: '返却してもらう', danger: false })) return;
      const h = pick(); if (!h) return;
      commit(`${nm}さんから${h.ts.length}枚を返却してもらいました`, () => h.ts.forEach(t => leadEnd(t, leadOf(t), true)));
    } else if ((x = q('[data-askret]'))) {
      const id = x.dataset.askret, pick = () => askWait().find(g => g.a.id === id), g = pick(); if (!g) return;
      const d = full(jstYmd(fr(g.a))), nm = uname(g.a.h);
      if (!await ask('', { title: `${d}の司会を${nm}さんに返しますか？`, body: `${nm}さんに知らせます。`, ok: '返す', danger: false })) return;
      const h = pick(); if (!h) return;
      commit(`${d}の司会を${nm}さんに返しました`, () => h.ts.forEach(t => leadEnd(t, Object.assign({ ask: true }, h.a), false)));
    }
  });
})();
