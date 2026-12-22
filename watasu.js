/* =========================================================
   watasu.js  グループの人に区域を渡す（監督・司会者）
   ・入口：集まりで使う区域のカードの［渡す］。いちばん上の「いつまで」をえらぶ
     - 今日だけ：app.js の openHelpers（今日回る人 t.helpers。何人でも・ほかのグループの人も）
     - 日をえらぶ・返すまで：ここの openPass（t.pass。同じグループの1人）。グループ奉仕用の区域だけ
   ・返却先はいつも担当者。担当者から区域を預かっている司会者も、担当者の代わりに渡せる（app.js の canPass）
   ・データと決まりは app.js の passOf の説明と、サーバー（gas/Code.gs）の passAt_・passNext_ を見る
   ========================================================= */
(function () {
  const now = () => Date.now(), today = () => jstYmd(now());
  const endMs = d => Date.parse(`${d}T00:00:00+09:00`) + DAY - 1;
  const full = d => `${mdOf(d)}（${'日月火水木金土'[new Date(`${d}T00:00:00Z`).getUTCDay()]}）`;
  const OPEN = '2099-12-31T00:00:00.000Z';
  const day = a => full(jstYmd(Date.parse(a.until)));
  const san = id => `${esc(uname(id))}さん`;
  async function fresh() { if (LIVE) { try { await refresh(true); } catch (e) { /* 通信できなくても続ける（サーバーで確かめる） */ } } }

  /* 「1/12（火）まで」「返すまで」 */
  window.passEndTxt = a => (leadOpen(a) ? '返すまで' : `${day(a)}まで`);
  /* 渡された人のカードの、名前の下の行 */
  window.passWho = t => `<span class="leadtag">${passEndTxt(passOf(t))}</span><br>返却先 ${san(t.holder)}`;
  /* 担当者・預かっている司会者のカードの札 */
  window.passChipHtml = (t, a) => `<div class="leadline"><button type="button" class="leadchip" data-passinfo="${esc(t.id)}"><span>渡しています</span><b>${san(a.uid)}</b><span aria-hidden="true">›</span></button><p class="muted">${leadOpen(a) ? '返してもらうまで使えます' : `${day(a)}の終わりに、${t.holder === me().id ? 'あなた' : san(t.holder)}にもどります`}</p></div>`;

  /* ---------- 渡す画面 ---------- */
  window.passSegHtml = k => `<p class="q">いつまで</p><div class="seg askseg" role="group" aria-label="いつまで">${[['day', '今日だけ'], ['date', '日をえらぶ'], ['back', '返すまで']].map(([v, l]) => `<button type="button" data-passk="${v}" aria-pressed="${v === k}">${l}</button>`).join('')}</div>`;
  window.passSegWire = (tid, who) => $$('[data-passk]', $('#sheet')).forEach(b => {
    b.onclick = () => { if (b.getAttribute('aria-pressed') === 'true') return; const w = who(); if (b.dataset.passk === 'day') openHelpers(tid); else openPass(tid, { k: b.dataset.passk, who: w }); };
  });
  /* s：{ k（'date'・'back'）, who, d, edit（渡してある分の期限を変える。その pass の id） } */
  function openPass(tid, s) {
    const t = terrById(tid); if (!canPass(t)) return;
    const cur = passOf(t); if (s.edit ? !cur || cur.id !== s.edit : cur) { closeSheet(); return; }
    if (!s.d) s.d = jstYmd(now() + 7 * DAY);
    const min = jstYmd(now() + DAY), max = jstYmd(now() + 190 * DAY);
    const us = s.edit ? [] : groupMembers(t.group).filter(u => u.id !== me().id && u.id !== t.holder).sort(byKana);
    if (!s.edit && !us.some(u => u.id === s.who)) s.who = '';
    const okDay = s.k === 'back' || (s.d >= min && s.d <= max);
    const until = s.k === 'back' ? OPEN : okDay ? new Date(endMs(s.d)).toISOString() : '';
    const to = t.holder === me().id ? 'あなた' : san(t.holder);
    const info = s.k === 'back' ? `その人が返すまで使えます。返却先は${to}です。` : okDay ? `${full(s.d)}の終わりに、${to}にもどります。` : '明日から半年先までの日をえらんでください。';
    setSheet(headHtml(t, s.edit ? 'いつまでかを変える' : `区域${esc(t.no)}を渡す`, s.edit ? san(s.who) : esc(t.name)) + `
      ${s.edit ? `<div class="seg askseg" role="group" aria-label="いつまで">${[['date', '日をえらぶ'], ['back', '返すまで']].map(([v, l]) => `<button type="button" data-passe="${v}" aria-pressed="${v === s.k}">${l}</button>`).join('')}</div>` : passSegHtml(s.k)}
      ${s.k === 'date' ? `<label class="field"><span>この日まで</span><input type="date" id="passD" min="${min}" max="${max}" value="${esc(s.d)}"></label>` : ''}
      <p class="hint hint-must">${info}</p>
      ${s.edit ? '' : `<p class="q">渡す人（${esc(t.group)}グループの1人）</p>
      ${us.length > 8 ? `<label class="field"><span>名前でさがす</span><input type="text" id="passQ" placeholder="${yomiOn() ? '名前の一部（ひらがなでも）' : '名前の一部を入れる'}" autocomplete="off"></label>` : ''}
      <div id="passList">${us.map(u => `<label class="check" data-name="${esc(u.name)}"${yomiAttr(u)}><input type="radio" name="passU" value="${esc(u.id)}"${u.id === s.who ? ' checked' : ''}>${esc(u.name)}</label>`).join('') || '<p class="muted">このグループに、渡せる人がいません。</p>'}</div>`}
      <div class="hsavebar"><button type="button" class="btn primary block" id="passOk"></button></div>
      <button type="button" class="btn block" data-close>やめる</button>`);
    const S = $('#sheet'), ok = $('#passOk');
    const paint = () => {
      ok.disabled = !s.who || !okDay;
      ok.textContent = !s.who ? '渡す人をえらんでください' : !okDay ? '日をえらんでください' : s.edit ? (s.k === 'back' ? '返すまでに変える' : `${mdOf(s.d)}までに変える`) : `${uname(s.who)}さんに${s.k === 'back' ? '' : mdOf(s.d) + 'まで'}渡す`;
    };
    paint();
    if (s.edit) $$('[data-passe]', S).forEach(b => { b.onclick = () => { s.k = b.dataset.passe; sheetKeep = true; openPass(tid, s); }; });
    else passSegWire(tid, () => s.who);
    if ($('#passD')) $('#passD').onchange = e => { s.d = e.target.value; if (!s.d) s.d = ' '; sheetKeep = true; openPass(tid, s); };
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
  const end = (t, id, xb) => { t.pass = t.pass.map(a => (a.id === id ? Object.assign({}, a, { x: new Date().toISOString(), xb }) : a)); };

  /* 札を押したとき */
  function openInfo(tid) {
    const t = terrById(tid), a = passOf(t); if (!a || !(canLead(t) || canPass(t))) return;
    const can = canPass(t);
    setSheet(headHtml(t, `区域${esc(t.no)}は渡しています`, esc(t.name)) + `
      <dl class="passdl"><dt>使う人</dt><dd>${san(a.uid)}</dd><dt>いつまで</dt><dd>${passEndTxt(a)}</dd><dt>渡した人</dt><dd>${san(a.by)}（${mdOf(jstYmd(Date.parse(a.at)))}）</dd><dt>返却先</dt><dd>${san(t.holder)}</dd></dl>
      <p class="hint hint-must">渡しているあいだ、この区域は［人を割りふる］に出ません。</p>
      ${can ? '<button type="button" class="btn primary block" id="passBack">返却してもらう</button><button type="button" class="btn block" id="passEd">いつまでかを変える</button>' : ''}
      <button type="button" class="btn block" data-close>閉じる</button>`);
    if (!can) return;
    $('#passEd').onclick = () => openPass(tid, { edit: a.id, who: a.uid, k: leadOpen(a) ? 'back' : 'date', d: leadOpen(a) ? '' : jstYmd(Date.parse(a.until)) });
    $('#passBack').onclick = async () => {
      const nm = uname(a.uid);
      if (!await ask('', { title: `${nm}さんから返却してもらいますか？`, body: `${nm}さんは、区域${t.no}を使えなくなります。入れた記録は、そのまま残ります。`, ok: '返却してもらう', danger: false })) return;
      const x = terrById(tid), c = passOf(x); closeSheet(); if (!c || c.id !== a.id) return;
      commit(`${nm}さんから区域${x.no}を返却してもらいました`, () => end(x, c.id, 'h'));
    };
  }
  /* 渡された人が返す */
  async function giveBack(tid) {
    const t = terrById(tid); if (!isPassee(t)) return;
    const nm = uname(t.holder), id = passOf(t).id;
    if (!await ask('', { title: `区域${t.no}を返しますか？`, body: `${nm}さんの手もとにもどります。区域係には返しません。入れた記録は、そのまま残ります。`, ok: `${nm}さんに返す`, danger: false })) return;
    const x = terrById(tid), c = passOf(x); if (!c || c.id !== id) return;
    commit(`区域${x.no}を${nm}さんに返しました`, () => end(x, c.id, 'u'));
  }

  /* ---------- 知らせ（このスマホに覚える） ---------- */
  const SEEN = () => 'kuiki_passseen_' + me().id;
  const seen = () => { try { return new Set(JSON.parse(lsGet(SEEN()) || '[]')); } catch (e) { return new Set(); } };
  window.passNoticeHtml = () => {
    if (D().settings.groupOn === 0) return '';
    const sn = seen(), out = [], my = me().id;
    const note = (key, body) => { if (!sn.has(key)) out.push(`<div class="notice info">${body}<span class="actions"><button type="button" class="btn small" data-passseen="${esc(key)}">わかりました</button></span></div>`); };
    D().territories.forEach(t => (t.holder && Array.isArray(t.pass) ? t.pass : []).forEach(a => {
      if (!a || a.h !== t.holder) return;
      const live = passOf(t), on = !!live && live.id === a.id, no = `区域${esc(t.no)}`;
      if (a.uid === my) {
        if (on) note(a.id + ':g', `<b>${san(a.by)}から、${no}が届きました。</b><br>${leadOpen(a) ? '返すまで使えます。' : `${day(a)}まで使えます。`}<br>返却先は${san(t.holder)}です。`);
        else if (a.xb === 'h' && !live && now() - Date.parse(a.x) < 14 * DAY) note(a.id + ':x', `<b>${no}は、${san(t.holder)}にもどりました。</b><br>返す操作はいりません。`);
        return;
      }
      if (t.holder !== my && a.by !== my) return;
      if (on && a.by !== my) note(a.id + ':p', `<b>${san(a.by)}が、${no}を${san(a.uid)}に渡しました。</b><br>${leadOpen(a) ? '返すまで使えます。' : `${day(a)}まで使えます。`}`);
      if (a.xb === 'u' && now() - Date.parse(a.x) < 14 * DAY) { const s = terrStats(t, Date.parse(a.from)); note(a.id + ':u', `<b>${san(a.uid)}が、${no}を返しました。</b><br>渡してから訪問した家・部屋 ${s.visited} / ${s.n}`); }
    }));
    return out.join('');
  };

  document.addEventListener('click', e => {
    const q = s => e.target.closest && e.target.closest(s);
    let x;
    if ((x = q('[data-passinfo]'))) openInfo(x.dataset.passinfo);
    else if ((x = q('[data-passret]'))) giveBack(x.dataset.passret);
    else if ((x = q('[data-passseen]'))) { lsSet(SEEN(), JSON.stringify([...seen(), x.dataset.passseen].slice(-300))); renderAll(true); }
  });
})();
