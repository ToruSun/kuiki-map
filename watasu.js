/* =========================================================
   watasu.js  グループの人に区域を渡す（監督・司会者）
   ・入口：集まりで使う区域のカードの［渡す］。いちばん上の「いつまで」をえらぶ
     - 今日だけ：app.js の openHelpers（今日回る人 t.helpers。何人でも・ほかのグループの人も）
     - この日まで：ここの openPass（t.pass。同じグループの1人）。グループ奉仕用の区域だけ
     - 期限のない「返すまで」は、返し忘れのもとになるので作らない
   ・担当者から区域を預かっている司会者も渡せる（app.js の canPass）。期限は、自分が預かっている日より後でもよい
   ・自分・担当者にも、ほかの人と同じように渡せる。カードは、渡した側（集まりで使う区域）と使う側（渡された区域）の2か所に出る。知らせも同じに出す
   ・返却先は、渡した人。渡した人の預かりが終わっている（期限・先に返した・次の司会に移った）ときは担当者（passBack）。
     返すと t.pass の1件が終わるだけで、カードはそのとき預かっている人の手もとに出る（データに返却先は持たない）
   ・データと決まりは app.js の passOf の説明と、サーバー（gas/Code.gs）の passAt_・passNext_ を見る
   ========================================================= */
(function () {
  const now = () => Date.now(), today = () => jstYmd(now());
  const endMs = d => Date.parse(`${d}T00:00:00+09:00`) + DAY - 1;
  const full = d => `${mdOf(d)}（${'日月火水木金土'[new Date(`${d}T00:00:00Z`).getUTCDay()]}）`;
  const day = a => full(jstYmd(Date.parse(a.until)));
  const san = id => `${esc(uname(id))}さん`;
  async function fresh() { if (LIVE) { try { await refresh(true); } catch (e) { /* 通信できなくても続ける（サーバーで確かめる） */ } } }

  /* 返却先：渡した人が、その時刻（ms。ふつうは今）にその区域を預かっていれば、渡した人。そうでなければ担当者 */
  // ほかの司会者が1日だけ代わっているあいだも、期限つきで預かっている人は預かっているとみる
  const leadBy = (t, id, ms) => [leadAt(t, ms), leadAt(t, ms, true)].find(l => l && l.uid === id) || null;
  const passBack = (t, a, ms) => (a.by !== t.holder && leadBy(t, a.by, ms || now()) ? a.by : t.holder);
  /* 渡した人の預かりが、期限より先に終わるとき、返却先が担当者に変わる日（変わらなければ ''） */
  function backSwitch(t, a) {
    if (passBack(t, a) === t.holder) return '';
    const end = Date.parse(a.until);
    const at = [Date.parse(leadBy(t, a.by, now()).until) + 1].concat(asksOf(t).filter(b => !b.x && Date.parse(b.from) > now()).map(b => Date.parse(b.from)))
      .filter(ms => ms < end && passBack(t, a, ms) === t.holder).sort((p, q) => p - q)[0];
    return at ? jstYmd(at) : '';
  }
  /* 期限の終わりにもどる人 */
  const endBack = (t, a) => { const b = passBack(t, a, Date.parse(a.until)); return b === me().id ? 'あなた' : san(b); };
  /* 預かっている司会者がカードを返すとき：渡している区域があれば知らせる（渡した分は続き、返却先は担当者になる） */
  window.passLeadNote = ts => {
    // 1日だけ代わっていた区域は、期限つきで預かっている人にもどる
    const bk = ts.filter(t => leadToNow(t) !== t.holder), bn = [...new Set(bk.map(t => uname(leadToNow(t)) + 'さん'))];
    const under = bk.length ? `区域${bk.map(t => t.no).join('・')}は、期限まで預かっている${bn.join('・')}の手もとにもどります。` : '';
    const xs = ts.filter(t => { const a = passOf(t); return a && passBack(t, a) === me().id; });
    return under + xs.map(t => `区域${t.no}は${uname(passOf(t).uid)}さんに渡しています。${uname(passOf(t).uid)}さんは${passEndTxt(passOf(t))}そのまま使えて、返却先は${uname(t.holder)}さんになります。`).join('');
  };

  /* 「1/12（火）まで」 */
  window.passEndTxt = a => `${day(a)}まで`;
  /* 渡された人のカードの、名前の下の行 */
  window.passWho = t => { const a = passOf(t), sw = backSwitch(t, a); return `<span class="leadtag">${passEndTxt(a)}</span><br>返却先 ${san(passBack(t, a))}${sw ? `<br>${mdOf(sw)}からの返却先 ${san(t.holder)}` : ''}`; };
  /* 担当者・預かっている司会者のカードの札 */
  window.passChipHtml = (t, a) => `<div class="leadline"><button type="button" class="leadchip" data-passinfo="${esc(t.id)}"><span>渡しています</span><b>${san(a.uid)}</b><span aria-hidden="true">›</span></button><p class="muted">${day(a)}の終わりに、${endBack(t, a)}にもどります</p></div>`;

  /* ---------- 渡す画面 ---------- */
  window.passSegHtml = k => `<p class="q">いつまで</p><div class="seg askseg" role="group" aria-label="いつまで">${[['day', '今日だけ'], ['date', 'この日まで']].map(([v, l]) => `<button type="button" data-passk="${v}" aria-pressed="${v === k}">${l}</button>`).join('')}</div>`;
  window.passSegWire = (tid, who) => $$('[data-passk]', $('#sheet')).forEach(b => {
    b.onclick = () => { if (b.getAttribute('aria-pressed') === 'true') return; const w = who(); if (b.dataset.passk === 'day') openHelpers(tid); else openPass(tid, { who: w }); };
  });
  /* s：{ who, d（この日まで）, edit（渡してある分の期限を変える。その pass の id） } */
  function openPass(tid, s) {
    const t = terrById(tid); if (!canPass(t)) return;
    const cur = passOf(t); if (s.edit ? !cur || cur.id !== s.edit : cur) { closeSheet(); return; }
    if (!s.d) s.d = jstYmd(now() + 7 * DAY);
    const min = jstYmd(now() + DAY), max = jstYmd(now() + 190 * DAY);
    const us = s.edit ? [] : groupMembers(t.group).slice().sort(byKana); // 自分・担当者も、ほかの人と同じにえらべる
    if (!s.edit && !us.some(u => u.id === s.who)) s.who = '';
    const okDay = s.d >= min && s.d <= max;
    const until = okDay ? new Date(endMs(s.d)).toISOString() : '';
    const to = okDay ? endBack(t, { by: s.edit ? cur.by : me().id, until }) : '';
    const info = okDay ? `${full(s.d)}の終わりに、${to}にもどります。` : '明日から半年先までの日をえらんでください。';
    setSheet(headHtml(t, s.edit ? 'いつまでかを変える' : `区域${esc(t.no)}を渡す`, s.edit ? san(s.who) : esc(t.name)) + `
      ${s.edit ? '' : passSegHtml('date')}
      <label class="field"><span>この日まで</span><input type="date" id="passD" min="${min}" max="${max}" value="${esc(s.d)}"></label>
      <p class="hint hint-must">${info}</p>
      ${s.edit ? '' : `<p class="q">渡す人（${esc(t.group)}グループの1人）</p>
      <p class="hint hint-must">長い間渡すことができるのは同じグループの人だけです。</p>
      ${us.length > 8 ? `<label class="field"><span>名前でさがす</span><input type="text" id="passQ" placeholder="${yomiOn() ? '名前の一部（ひらがなでも）' : '名前の一部を入れる'}" autocomplete="off"></label>` : ''}
      <div id="passList">${us.map(u => `<label class="check" data-name="${esc(u.name)}"${yomiAttr(u)}><input type="radio" name="passU" value="${esc(u.id)}"${u.id === s.who ? ' checked' : ''}>${esc(u.name)}</label>`).join('') || '<p class="muted">このグループに、渡せる人がいません。</p>'}</div>`}
      <div class="hsavebar"><button type="button" class="btn primary block" id="passOk"></button></div>
      <button type="button" class="btn block" data-close>やめる</button>`);
    const S = $('#sheet'), ok = $('#passOk');
    const paint = () => {
      ok.disabled = !s.who || !okDay;
      ok.textContent = !s.who ? '渡す人をえらんでください' : !okDay ? '日をえらんでください' : s.edit ? `${mdOf(s.d)}までに変える` : `${uname(s.who)}さんに${mdOf(s.d)}まで渡す`;
    };
    paint();
    if (!s.edit) passSegWire(tid, () => s.who);
    $('#passD').onchange = e => { s.d = e.target.value; if (!s.d) s.d = ' '; sheetKeep = true; openPass(tid, s); };
    if ($('#passQ')) $('#passQ').oninput = e => filterNames($$('#passList [data-name]'), e.target.value.trim());
    $$('[name="passU"]', S).forEach(r => { r.onchange = () => { s.who = r.value; paint(); }; });
    ok.onclick = async () => {
      if (ok.disabled) return;
      ok.disabled = true;
      await fresh();
      const x = terrById(tid), c = passOf(x), nm = uname(s.who);
      if (!canPass(x) || (s.edit ? !c || c.id !== s.edit : c)) { closeSheet(); toast(c && !s.edit ? `区域${x.no}は、もう${uname(c.uid)}さんに渡しています` : 'この区域の状態が変わりました。もう一度カードを見てください'); return; }
      closeSheet();
      if (s.edit) { commit(`${nm}さんの区域${x.no}を、${passEndTxt({ until })}に変えました`, () => { x.pass = x.pass.map(a => (a.id === c.id ? Object.assign({}, a, { until }) : a)); }); return; }
      const at = new Date().toISOString();
      commit(`区域${x.no}を${nm}さんに渡しました（${passEndTxt({ until })}）`, () => { x.pass = (Array.isArray(x.pass) ? x.pass : []).concat([{ id: 'ps' + uid(), uid: s.who, h: x.holder, from: at, until, by: me().id, at }]); });
    };
  }
  /* 渡された人が加えた「一緒に回る人」（返すと一緒に外れる） */
  const added = (t, a) => helpersOf(t).filter(h => passAdded(t, a, h));
  const addedTxt = (t, a) => { const hs = added(t, a); return hs.length ? `一緒に回る人（${hs.map(h => uname(h.uid) + 'さん').join('・')}）も、一緒に外れます。` : ''; };
  const end = (t, id, xb) => { const c = t.pass.find(a => a.id === id), out = c ? added(t, c) : []; if (out.length) t.helpers = helpersOf(t).filter(h => !out.includes(h)); t.pass = t.pass.map(a => (a.id === id ? Object.assign({}, a, { x: new Date().toISOString(), xb }) : a)); };

  /* 札を押したとき */
  function openInfo(tid) {
    const t = terrById(tid), a = passOf(t); if (!a || !(canLead(t) || canPass(t))) return;
    const can = canPass(t), bk = passBack(t, a);
    setSheet(headHtml(t, `区域${esc(t.no)}は渡しています`, esc(t.name)) + `
      <dl class="passdl"><dt>使う人</dt><dd>${san(a.uid)}</dd><dt>いつまで</dt><dd>${passEndTxt(a)}</dd><dt>渡した人</dt><dd>${san(a.by)}（${mdOf(jstYmd(Date.parse(a.at)))}）</dd><dt>返却先</dt><dd>${san(passBack(t, a))}</dd></dl>
      <p class="hint hint-must">渡しているあいだ、この区域は［司会をはじめる］に出ません。</p>
      ${can ? '<button type="button" class="btn primary block" id="passBack">返却してもらう</button><button type="button" class="btn block" id="passEd">いつまでかを変える</button>' : ''}
      <button type="button" class="btn block" data-close>閉じる</button>`);
    if (!can) return;
    $('#passEd').onclick = () => openPass(tid, { edit: a.id, who: a.uid, d: jstYmd(Date.parse(a.until)) });
    $('#passBack').onclick = async () => {
      const nm = uname(a.uid);
      if (!await ask('', { title: `${nm}さんから返却してもらいますか？`, body: `${nm}さんは、区域${t.no}を使えなくなります。${bk === me().id ? '' : `カードは、今預かっている${uname(bk)}さんの手もとにもどります。`}${addedTxt(t, a)}入れた記録は、そのまま残ります。`, ok: '返却してもらう', danger: false })) return;
      const x = terrById(tid), c = passOf(x); closeSheet(); if (!c || c.id !== a.id) return;
      commit(`${nm}さんから区域${x.no}を返却してもらいました`, () => end(x, c.id, 'h'));
    };
  }
  /* 渡された人が返す */
  async function giveBack(tid) {
    const t = terrById(tid); if (!isPassee(t)) return;
    const back = passBack(t, passOf(t)), nm = uname(back), id = passOf(t).id;
    if (!await ask('', { title: `区域${t.no}を返しますか？`, body: `${nm}さんの手もとにもどります。区域係には返しません。${addedTxt(t, passOf(t))}入れた記録は、そのまま残ります。`, ok: `${nm}さんに返す`, danger: false })) return;
    const x = terrById(tid), c = passOf(x); if (!c || c.id !== id) return;
    if (passBack(x, c) !== back) { giveBack(tid); return; } // 確かめているあいだに、返却先が変わった
    commit(`区域${x.no}を${nm}さんに返しました`, () => end(x, c.id, 'u'));
  }

  /* ---------- 知らせ（このスマホに覚える） ---------- */
  const SEEN = () => 'kuiki_passseen_' + me().id;
  const seen = () => { try { return new Set(JSON.parse(keepGet(SEEN()) || '[]')); } catch (e) { return new Set(); } };
  window.passNoticeHtml = () => {
    if (D().settings.groupOn === 0) return '';
    const sn = seen(), out = [], my = me().id;
    const note = (key, body) => { if (!sn.has(key)) out.push(`<div class="notice info">${body}<span class="actions"><button type="button" class="btn small" data-passseen="${esc(key)}">わかりました</button></span></div>`); };
    // 同じ区域を何度も渡して返したときは、いちばん新しい分だけを知らせる（消しても、同じ文の前の知らせがまた出ていた）
    const old = (t, a) => t.pass.some(b => b && b !== a && b.h === a.h && b.uid === a.uid && b.xb === a.xb && Date.parse(b.x) > Date.parse(a.x));
    D().territories.forEach(t => (t.holder && Array.isArray(t.pass) ? t.pass : []).forEach(a => {
      if (!a || a.h !== t.holder || (a.x && old(t, a))) return;
      const live = passOf(t), on = !!live && live.id === a.id, no = `区域${esc(t.no)}`;
      if (a.uid === my) {
        if (on) note(a.id + ':g', `<b>${san(a.by)}から、${no}が届きました。</b><br>${day(a)}まで使えます。<br>返却先は${san(passBack(t, a))}です。`);
        if (on && a.by !== t.holder && passBack(t, a) === t.holder && sn.has(a.id + ':g')) note(a.id + ':b', `<b>${no}の返却先が、${san(t.holder)}に変わりました。</b><br>${day(a)}まで、そのまま使えます。`);
        else if (a.xb === 'h' && !live && now() - Date.parse(a.x) < 14 * DAY) note(a.id + ':x', `<b>${no}は、${san(passBack(t, a, Date.parse(a.x)))}にもどりました。</b><br>返す操作はいりません。`);
      }
      // 返した知らせは、カードがもどった人だけに出す（自分に渡した分を自分で返したときも）。担当者には、預かっている司会者が渡した・返してもらったことを知らせない（カードの札で見られる）
      if (a.xb !== 'u' || now() - Date.parse(a.x) >= 14 * DAY || passBack(t, a, Date.parse(a.x)) !== my) return;
      const s = terrStats(t, Date.parse(a.from)); note(a.id + ':u', `<b>${san(a.uid)}が、${no}を返しました。</b><br>${a.by === my ? '' : `${san(a.by)}が渡していた区域です。<br>`}渡してから訪問した家・部屋 ${s.visited} / ${s.n}`);
    }));
    return out.join('');
  };

  document.addEventListener('click', e => {
    const q = s => e.target.closest && e.target.closest(s);
    let x;
    if ((x = q('[data-passinfo]'))) openInfo(x.dataset.passinfo);
    else if ((x = q('[data-passret]'))) giveBack(x.dataset.passret);
    else if ((x = q('[data-passseen]'))) { keepSet(SEEN(), JSON.stringify([...seen(), x.dataset.passseen].slice(-300))); renderAll(true); }
  });
})();
