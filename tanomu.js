/* =========================================================
   tanomu.js  フォルダを渡す（司会をたのむ。監督・司会者・区域係）
   ・自分のフォルダの［渡す］。フォルダの中の自分のカードを、司会する人（監督・司会者）に渡す。見た目と操作はカードの［渡す］（watasu.js）とそろえる
     - フォルダを渡す（drawIma）：今日だけ／日をえらぶ（期限のない「返すまで」は、返し忘れのもとになるので作らない）
     - 先の日に渡す（draw）：カレンダーの予定の日ごと（予定にない日も足せる）。使えるのはその日だけ
   ・渡しているあいだは「渡しています ○○さん ›」の札（askChipsHtml）。押すと、返却してもらう・いつまでかを変える・先の日に渡す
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
    const u = people(ts).filter(u => z(u.name) === z(s.host)); return u.length === 1 ? u[0].id : '';
  }
  const diff = (f, days) => {
    const ts = own(f), put = [], off = [];
    days.forEach(d => { if (!(d in st.pick)) return; const o = nowAsk(ts, d), n = st.pick[d]; if (n === o) return; if (n) put.push(d); else off.push(d); });
    return { put, off };
  };
  const okTxt = x => [x.put.length ? `${x.put.length}日分を渡す` : '', x.off.length ? `${x.off.length}日分を取りやめる` : ''].filter(Boolean).join('・') || '渡す人をえらんでください';
  function paintOk(f, days) { const b = $('#askOk'); if (!b) return; const x = diff(f, days); b.textContent = okTxt(x); b.disabled = !x.put.length && !x.off.length;
    const h = $('#askNone'); if (h) h.hidden = !st.plus.some(d => !st.pick[d]) || b.disabled;
    const k = $('#askSkip'); if (k) k.innerHTML = [...new Set(x.put.map(d => skipTxt(own(f), st.pick[d])).filter(Boolean))].map(s => `<div class="notice warn">${s}</div>`).join(''); }
  const sub = f => `「${esc(tag(f))}」のフォルダ・区域${own(f).length}枚`;
  const row = (r, f) => {
    const b = groups(own(f), a => a.x && a.xb === 'l' && isDay(a, r.d))[0];
    // たのんである日を × で消したとき：一覧に残し、［○日分を取りやめる］を押すまで取り消せる
    if (st.del.includes(r.d)) return `<div class="askrow off" data-askrow="${r.d}"><div><b>${full(r.d)}</b><small>${esc(uname(nowAsk(own(f), r.d)))}さん：取りやめます</small></div><button type="button" class="btn small" data-askundel="${r.d}">もどす</button></div>`;
    const x = !r.ss.length && (st.plus.includes(r.d) || nowAsk(own(f), r.d)); // カレンダーの予定の日は消せない（「渡さない」をえらぶ）
    return `<div class="askrow" data-askrow="${r.d}"><div><b>${full(r.d)}</b>${r.ss.length ? `<small>${[...new Set(r.ss.map(s => s.time).filter(Boolean))].map(esc).join('・')}</small>` : ''}${b && !st.pick[r.d] ? `<small>${esc(uname(b.a.uid))}さんが返しました</small>` : ''}</div>
      <select data-askday="${r.d}" aria-label="${full(r.d)}に渡す人">${opts(own(f), st.pick[r.d], x && !st.pick[r.d] ? '人をえらぶ' : '渡さない')}</select>${x ? `<button type="button" class="askx" data-askdel="${r.d}" aria-label="${full(r.d)}を消す">×</button>` : ''}</div>`;
  };
  function wireRows(f) { $$('[data-askday]', $('#sheet')).forEach(s => { s.onchange = () => { st.pick[s.dataset.askday] = s.value; st.dirty = true; guard(); paintOk(f, Object.keys(st.pick)); }; });
    $$('[data-askdel]', $('#sheet')).forEach(b => { b.onclick = () => { const d = b.dataset.askdel; st.plus = st.plus.filter(x => x !== d); if (nowAsk(own(f), d)) { st.del.push(d); st.pick[d] = ''; } else delete st.pick[d]; st.dirty = true; sheetKeep = true; draw(); }; });
    $$('[data-askundel]', $('#sheet')).forEach(b => { b.onclick = () => { const d = b.dataset.askundel; st.del = st.del.filter(x => x !== d); delete st.pick[d]; sheetKeep = true; draw(); }; }); }
  // later：［先の日に渡す］から始める。m：はじめに出す月
  window.askOpen = (id, later, m) => {
    const f = fol(id); if (!askCan(f)) return;
    if (!people(own(f)).length) { toast(own(f).some(isAllUse) ? '渡せる人（ほかの監督・司会者）がいません' : '渡せる人（同じグループの監督・司会者）がいません'); return; }
    st = { id, m: m || today().slice(0, 7), pick: {}, plus: [], del: [], dirty: false, back: !later, ima: { who: '', k: 'date', d: jstYmd(now() + 7 * DAY) } };
    if (later) openLater(m); else drawIma();
  };
  function openLater(m) {
    const f = fol(st.id); if (!f) { closeSheet(); return; }
    // 今月に日がなければ、日のある次の月から
    if (!m) for (let i = 0; i < 4 && !dayRows(f, st.m).length; i++) st.m = i === 3 ? today().slice(0, 7) : addM(st.m, 1);
    draw();
  }
  function draw() {
    const f = fol(st.id); if (!f) { closeSheet(); return; }
    const ts = own(f), rows = dayRows(f, st.m), m0 = today().slice(0, 7);
    rows.forEach(r => { if (!(r.d in st.pick)) st.pick[r.d] = nowAsk(ts, r.d) || guess(f, r); });
    const mn = m => `${Number(m.slice(5))}月`;
    setSheet(headHtml(null, '先の日に渡す', sub(f)) + `
      <p class="hint hint-must">その日だけ、えらんだ人の区域カードの画面に、このフォルダが出ます。</p>
      <p class="askm"><b>${mn(st.m)}の予定</b></p>
      ${rows.map(r => row(r, f)).join('') || '<p class="muted">この月の集まりの予定はありません。下の［日を足す］で日を入れられます。</p>'}
      ${rows.some(r => r.ss.some(s => s.host && !s.group)) ? '<p class="hint">カレンダーの予定に司会者の名前があれば、はじめから入っています。</p>' : ''}
      <div class="asknav"><button type="button" class="btn" data-askm="-1"${st.m <= m0 ? ' disabled' : ''}>‹ ${mn(addM(st.m, -1))}</button><button type="button" class="btn" data-askm="1"${st.m >= addM(m0, 5) ? ' disabled' : ''}>${mn(addM(st.m, 1))} ›</button></div>
      <button type="button" class="btn block baddfl" id="askAdd">＋ 予定にない日を足す</button>
      <p class="hint" id="askNone" hidden>人をえらんでいない日は、渡しません。</p>
      <div id="askSkip"></div>
      <div class="hsavebar"><button type="button" class="btn primary block" id="askOk"></button></div>
      ${st.back ? '<button type="button" class="btn block" id="askBack">もどる</button>' : '<button type="button" class="btn block" data-close>やめる</button>'}`);
    wireRows(f); guard(); paintOk(f, Object.keys(st.pick));
    if ($('#askBack')) $('#askBack').onclick = drawIma;
    $('#askAdd').onclick = () => { const d = rows.length ? jstYmd(dayMs(rows[rows.length - 1].d) + 7 * DAY) : st.m === m0 ? today() : st.m + '-01'; st.ad = { d, rep: 0, until: schedMonthEnd(d) }; drawAdd(); };
    $$('[data-askm]', $('#sheet')).forEach(b => { b.onclick = () => { st.m = addM(st.m, Number(b.dataset.askm)); sheetKeep = true; draw(); }; });
    $('#askOk').onclick = () => save(Object.keys(st.pick));
  }
  /* 予定にない日を足す：一覧に日を足すだけ（まだ渡さない）。渡すのは、もとの画面の［○日分を渡す］で1回にまとめる */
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
      <p class="hint">渡す人は、前の画面でえらびます。</p>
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
      if (x && (x.put.length || x.off.length) && !await ask('', { title: 'まだ渡していません', body: 'えらんだ内容は、まだ送っていません。閉じると、なくなります。', ok: '渡さずに閉じる', cancel: '画面にもどる' })) return;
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
    commit([x.put.length ? `${x.put.length}日分を渡すことにしました` : '', x.off.length ? `${x.off.length}日分を取りやめました` : ''].filter(Boolean).join('・'), () => {
      x.put.concat(x.off).forEach(d => stop(ts, a => isDay(a, d)));
      x.put.forEach(d => add(can(ts, p[d]), p[d], d === today() ? now() + 1 : dayMs(d), endMs(d), newId()));
    });
  }

  /* フォルダを渡す（カードの［渡す］と同じ形）。s.edit：渡してある分（asks の id）の「いつまで」を変える。
     変えるときは、同じ人に新しく渡す形で書く（あとから始まった分だけが効くので、前の分は自然に終わる。サーバーの決まりは変えない） */
  function drawIma() {
    const f = fol(st.id); if (!f) { closeSheet(); return; }
    const s = st.ima, all = own(f), ed = s.edit ? curG(all).find(g => g.a.id === s.edit) : null;
    if (s.edit && !ed) { closeSheet(); return; }
    const ts = ed ? ed.ts : all, us = people(ts), u = us.find(x => x.id === s.who) || null, min = jstYmd(now() + DAY), max = jstYmd(now() + 190 * DAY);
    const until = s.k === 'day' ? endMs(today()) : s.d >= min && s.d <= max ? endMs(s.d) : 0;
    const cur = ed ? [] : curG(ts), hit = until ? nextG(ts).find(g => fr(g.a) <= until) : null;
    const info = s.k === 'day' ? '今日の終わりに、あなたにもどります。' : until ? `${full(s.d)}の終わりに、あなたにもどります。` : '明日から半年先までの日をえらんでください。';
    setSheet(headHtml(null, ed ? 'いつまでかを変える' : 'フォルダを渡す', ed ? `${esc(uname(s.who))}さん` : sub(f)) + `
      <p class="q">いつまで</p>
      <div class="seg askseg" role="group" aria-label="いつまで">${[['day', '今日だけ'], ['date', '日をえらぶ']].map(([k, l]) => `<button type="button" data-askk="${k}" aria-pressed="${s.k === k}">${l}</button>`).join('')}</div>
      ${s.k === 'date' ? `<label class="field"><span>この日まで</span><input type="date" id="askD" min="${min}" max="${max}" value="${esc(s.d)}"></label>` : ''}
      <p class="hint hint-must">${info}</p>
      ${ed ? '' : `<p class="q">渡す人（${ts.some(isAllUse) ? '' : `${esc(ts[0].group)}グループの`}司会する人・1人）</p>
      ${us.length > 8 ? `<label class="field"><span>名前でさがす</span><input type="text" id="askQ" placeholder="${yomiOn() ? '名前の一部（ひらがなでも）' : '名前の一部を入れる'}" autocomplete="off"></label>` : ''}
      <div id="askList">${us.map(x => `<label class="check" data-name="${esc(x.name)}"${yomiAttr(x)}><input type="radio" name="askU" value="${esc(x.id)}"${x.id === s.who ? ' checked' : ''}>${esc(x.name)}</label>`).join('')}</div>`}
      <div id="askWarn"></div>
      <div class="hsavebar"><button type="button" class="btn primary block" id="askOk"></button></div>
      ${ed ? '' : '<button type="button" class="btn block twoline askmenu" id="askLater"><b>先の日に渡す ›</b><small>集まりの日ごとに、渡す人を決めておく</small></button>'}
      <button type="button" class="btn block" data-close>やめる</button>`);
    guard();
    const nm = () => uname(s.who);
    const paint = () => {
      const b = $('#askOk'); b.disabled = !s.who || !until;
      b.textContent = !s.who ? '渡す人をえらんでください' : !until ? '日をえらんでください' : ed ? (s.k === 'day' ? '今日だけに変える' : `${mdOf(s.d)}までに変える`) : `${nm()}さんに${s.k === 'day' ? '今日だけ' : mdOf(s.d) + 'まで'}渡す`;
      const oth = s.who ? [...new Set(cur.filter(g => g.a.uid !== s.who).map(g => uname(g.a.uid) + 'さん'))] : [];
      const sk = s.who && !ed ? skipTxt(ts, s.who) : '';
      $('#askWarn').innerHTML = (sk ? `<div class="notice warn">${sk}</div>` : '') + (oth.length ? `<div class="notice warn">今は${esc(oth.join('・'))}に渡しています。渡すと、${esc(nm())}さんに移ります。</div>` : '') +
        (hit ? `<div class="notice warn">${full(jstYmd(fr(hit.a)))}は${esc(uname(hit.a.uid))}さんに渡すことになっています。その日になると、${esc(uname(hit.a.uid))}さんに移ります。</div>` : '');
    };
    if (ed) s.who = ed.a.uid; else if (!u) s.who = '';
    paint();
    $$('[name="askU"]', $('#sheet')).forEach(x => { x.onchange = () => { s.who = x.value; paint(); }; });
    if ($('#askQ')) $('#askQ').oninput = e => filterNames($$('#askList [data-name]'), e.target.value.trim());
    $$('[data-askk]', $('#sheet')).forEach(b => { b.onclick = () => { s.k = b.dataset.askk; sheetKeep = true; drawIma(); }; });
    if ($('#askD')) $('#askD').onchange = e => { s.d = e.target.value; sheetKeep = true; drawIma(); };
    if ($('#askLater')) $('#askLater').onclick = () => openLater();
    $('#askOk').onclick = async () => {
      if ($('#askOk').disabled) return;
      $('#askOk').disabled = true;
      await fresh();
      const g = fol(st.id), e = s.edit && g ? curG(own(g)).find(x => x.a.id === s.edit) : null, cs = can(s.edit ? (e ? e.ts : []) : g ? own(g) : [], s.who);
      if (!cs.length) { closeSheet(); toast(s.edit ? 'このフォルダの状態が変わりました。もう一度見てください' : 'このフォルダに、あなたのカードがありません'); return; }
      const n = nm(); closeSheet();
      commit(s.edit ? `${n}さんの期限を、${s.k === 'day' ? '今日だけ' : full(s.d) + 'まで'}に変えました` : `「${tag(g)}」のフォルダ（${cs.length}枚）を${n}さんに渡しました`, () => add(cs, s.who, now(), until, newId()));
      if (st.dirty) { const y = diff(g, Object.keys(st.pick)); if (y.put.length || y.off.length) draw(); } // 先の日のほうに、まだ送っていない分があれば、画面にもどる
    };
  }

  /* 「渡しています」の札を押したとき（カードの札と同じ形。watasu.js の openInfo） */
  function openNow(fid, aid) {
    const f = fol(fid), g = f && curG(own(f)).find(x => x.a.id === aid); if (!g) return;
    const a = g.a, l = Object.assign({ ask: true }, a), nm = uname(a.uid);
    setSheet(headHtml(null, 'フォルダは渡しています', `「${esc(tag(f))}」・区域${g.ts.length}枚`) + `
      <dl class="passdl"><dt>使う人</dt><dd>${esc(nm)}さん</dd><dt>いつまで</dt><dd>${leadLong(l) ? `${full(jstYmd(un(a)))}まで` : '今日だけ'}</dd><dt>渡した人</dt><dd>${esc(uname(a.by || a.h))}さん（${mdOf(jstYmd(fr(a)))}）</dd><dt>返却先</dt><dd>${esc(uname(a.h))}さん</dd></dl>
      <button type="button" class="btn primary block" id="askEnd">返却してもらう</button>
      <button type="button" class="btn block" id="askEd">いつまでかを変える</button>
      <button type="button" class="btn block" id="askLater">先の日に渡す</button>
      <button type="button" class="btn block" data-close>閉じる</button>`);
    $('#askLater').onclick = () => askOpen(fid, true);
    $('#askEd').onclick = () => { askOpen(fid); if (!st || st.id !== fid) return; st.ima = { edit: aid, who: a.uid, k: leadLong(l) ? 'date' : 'day', d: leadLong(l) ? jstYmd(un(a)) : jstYmd(now() + 7 * DAY) }; drawIma(); };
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
    const days = [...new Set(nx.map(d))], later = g => `data-asklater="${esc(f.id)}" data-askm0="${d(g).slice(0, 7)}"`;
    return cur.map(g => { const l = Object.assign({ ask: true }, g.a); return chip(`data-asknow="${esc(g.a.id)}" data-askf="${esc(f.id)}"`, '渡しています', `${esc(uname(g.a.uid))}さん`, partTxt(g, ts) + (nx.length && fr(nx[0].a) <= un(g.a) ? `${full(d(nx[0]))}に${esc(uname(nx[0].a.uid))}さんに移ります` : `${leadLong(l) ? full(jstYmd(un(g.a))) : '今日'}の終わりに、あなたにもどります`)); }).join('') +
      nx.slice(0, 1).map(g => chip(later(g), `${full(d(g))}に渡します`, `${esc(uname(g.a.uid))}さん`, partTxt(g, ts).replace(/・$/, '') || (days.length > 1 ? `ほかに ${days.slice(1, 4).map(full).join('・')}${days.length > 4 ? ` など${days.length - 1}日` : ''}` : ''))).join('') +
      bk.map(g => chip(later(g), full(d(g)), `${esc(uname(g.a.uid))}さんが返しました`, 'ほかの人に渡すときは、ここを押します')).join('');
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
    return `<section class="fol">${folHeadHtml('', null, full(d), `${uname(g.a.h)}さんのフォルダ・${mdOf(d)}の司会`, g.ts)}
      <div class="folbody"><div class="folacts"><button type="button" class="btn" data-askret="${esc(g.a.id)}">返す</button></div><p class="leadnos">${g.ts.slice().sort(byNo).map(t => `<span class="stamp xs${noCls(t.no)} grp">${esc(t.no)}</span>`).join('')}</p><p class="muted">使えるのは${full(d)}だけです。その日になると、ここに区域カードが出ます。</p></div></section>`; }).join('');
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
        if (fr(a) > now()) { note(a.id + ':n', `<b>${who}さんから司会をたのまれました。</b><br>${full(d)}　${where}`); return; }
        const l = g.ts.map(t => leadStart(t, now())).filter(l => l && l.id !== a.id);
        if (l.length === g.ts.length) { if (l[0].uid !== me().id) note(a.id + ':m', `<b>${srcTag(g) || `区域${esc(nos(g.ts))}`}は、${esc(uname(l[0].uid))}さんに移りました。</b><br>返す操作はいりません。`); return; }
        // 期限だけが変わったとき（同じ人に、続けて渡した形になる）
        const chg = g.ts.every(t => (t.asks || []).some(b => b && b.id !== a.id && b.uid === a.uid && b.h === a.h && !b.x && fr(b) < fr(a) && un(b) > fr(a)));
        note(a.id + ':g', `<b>${chg ? `${who}さんが、使える期限を変えました。` : `${who}さんからフォルダが届きました。`}</b><br>${where}<br>使えるのは${leadLong(Object.assign({ ask: true }, a)) ? full(jstYmd(un(a))) + 'まで' : '今日だけ'}です。`);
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
      if (Date.parse(a.x) < fr(a)) { if (fr(a) > now()) note(a.id + ':l' + g.ts.length, `<b>${esc(uname(a.uid))}さんが、${full(d)}の司会を返しました。</b><br>区域${esc(nos(g.ts))}。ほかの人に渡すときは、フォルダの札を押します。`); }
      else note(a.id + ':l' + g.ts.length, `<b>${esc(uname(a.uid))}さんが、区域${esc(nos(g.ts))}を返しました。</b>`);
    });
    return out.join('');
  };

  document.addEventListener('click', async e => {
    const q = s => e.target.closest && e.target.closest(s);
    let x;
    if ((x = q('[data-askgive]'))) askOpen(x.dataset.askgive);
    else if ((x = q('[data-asknow]'))) openNow(x.dataset.askf, x.dataset.asknow);
    else if ((x = q('[data-asklater]'))) askOpen(x.dataset.asklater, true, x.dataset.askm0);
    else if ((x = q('[data-askseen]'))) { lsSet(SEEN(), JSON.stringify([...seen(), x.dataset.askseen].slice(-300))); renderCards(); }
    else if ((x = q('[data-askret]'))) {
      const id = x.dataset.askret, pick = () => askWait().find(g => g.a.id === id), g = pick(); if (!g) return;
      const d = full(jstYmd(fr(g.a))), nm = uname(g.a.h);
      if (!await ask('', { title: `${d}の司会を${nm}さんに返しますか？`, body: `${nm}さんに知らせます。`, ok: '返す', danger: false })) return;
      const h = pick(); if (!h) return;
      commit(`${d}の司会を${nm}さんに返しました`, () => h.ts.forEach(t => leadEnd(t, Object.assign({ ask: true }, h.a), false)));
    }
  });
})();
