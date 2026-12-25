/* =========================================================
   folder.js  集まりごとのフォルダ（付箋）
   ・紙の区域カードをクリアファイルにはさんで、付箋（何月何日の何時の集まり）を付けておくのと同じ
   ・フォルダは人ごとの持ち物（D().folders：{ id, by, at, d（日）, t（時刻・朝など）, n（名前・場所）, cards: [区域の id] }）。
     本人だけが作る・書きかえる・消す（サーバーは gas/Code.gs の ruleFolder_）。区域のデータには何も書かない
   ・はさめるのは、手もとにある集まりのカード：自分が持っているカードと、今日の司会で預かっているカード。
     返した・司会が終わったカードは、フォルダの中に出さない（紙でカードを返すとフォルダから出ていくのと同じ）
   ・1枚のカードは1つのフォルダだけ。ほかのフォルダで使うときは、先にそのフォルダから出す
   ・区域カードの画面の並び：フォルダ（押すとひらく）→ どのフォルダにも入れていないカード（いつものカードのまま）→［＋ 新しいフォルダ］。
     ボタンはカードと同じ考え：札（渡しています）→［渡す］［印刷］［返す］［…］。閉じていても、ひらいても、同じ所に出す。ひらくと、その下に中のカードが並ぶだけ
     見出しは付けず、フォルダの形（左上の耳「フォルダ」）と、閉じているときの中の区域番号で、区域がまとまっていることを見せる
   ・区域を入れる・出す：地図で区域を押す（ほかのフォルダの区域は灰色）／リスト（番号順で親番号ごとに「まとめて入れる」・しばらく回っていない順）。
     えらんでいるあいだは送らない（dr に控えるだけ）。地図・リストどちらの［決める］でも、1回でまとめて入れる・出す
   ・奉仕を始めるときに人を分けるのは、見出しの下の［司会をはじめる］（warifuri.js）。どのフォルダの区域を配るかは、そこでえらぶ（folWfSets）
   ・新しいフォルダは空でも作れる（付箋はメモ書き。日・時刻はなくてもよい）
   ・終わった集まりのフォルダも、カードを入れたまま残す（ゆくゆくはフォルダごと借りる・返す）
   ・前の版（区域に書いた fai・このスマホの kuiki_fai_）は、ひらいたときに folders に移して消す
   ・司会をフォルダごと受け取ると、司会の人の側にも同じ付箋のフォルダを作る（lf＝持ち主）。自分のフォルダと同じに使え、
     ちがうのは付箋の右横の「○○さんのフォルダ・今日の司会」と、［返す］が○○さんに返す（司会をやめる）になることだけ。司会が終わって空になると消える
   ========================================================= */
(function () {
  const OK = () => 'kuiki_folopen2_' + me().id;
  const today = () => ymd(new Date());
  const WD = '日月火水木金土';
  const TIMES = ['朝', '昼', '午後', '夜'];
  const TSORT = { 朝: '08:00', 昼: '12:00', 午後: '14:00', 夜: '19:00' };

  const fols = () => (D().folders || []).filter(f => f && f.by === me().id);
  /* 手もとにある集まりのカード：自分が持っている・今日の司会で預かっている */
  const inHand = t => !!(t && t.group && !t.dummy && (t.holder === me().id || isLead(t)));
  const hand = () => D().territories.filter(inHand).sort(byNo);
  const ended = f => !!(f.d && f.d < today());
  const key = f => (f.d || '9999-99-99') + ' ' + (TSORT[f.t] || f.t || '99'); // 付箋の日・時刻が近い順
  window.folKey = key;
  function sorted() {
    const up = fols().filter(f => !ended(f)).sort((a, b) => (key(a) < key(b) ? -1 : 1));
    const old = fols().filter(ended).sort((a, b) => (key(a) < key(b) ? 1 : -1));
    return up.concat(old);
  }
  /* 1枚のカードが入るフォルダは1つだけ（紙と同じ）。区域係に返したカードは前のフォルダに番号が残るので、もう一度貸し出されると
     前のフォルダと新しく届いたフォルダの両方に出ていた。あとから書いたフォルダ（at）を正しいとみて、前のフォルダからは抜く。
     返して空になったフォルダは消す（自分で作ったフォルダも）。作ったばかり・自分でカードを出して空にしたフォルダ（cards が空）と、
     預かった司会が終わっただけのフォルダ（カードは持ち主のところにある）は残す */
  function tidy() {
    if (!me() || !D().territories.length) return;
    const fs = fols(), last = new Map();
    fs.forEach(f => (f.cards || []).forEach(id => { if (!okIn(terrById(id), f)) return; const o = last.get(id); if (!o || String(f.at || '') >= String(o.at || '')) last.set(id, f); }));
    let ch = false;
    fs.forEach(f => {
      const had = f.cards || [], cards = had.filter(id => !last.has(id) || last.get(id) === f);
      // 返した・新しいフォルダに移った。フォルダが区域より先に届いたとき（区域はまだ手もとにない）に消さないよう、
      // 返した日時がフォルダより後か、フォルダを書いてから10分たっているときだけ、返したとみる
      const old = !(Date.now() - Date.parse(f.at) < 10 * 60000);
      const back = id => { const t = terrById(id); return last.has(id) || (t && !t.holder && String(t.returnedAt || '') > String(f.at || '')) || (old && (f.fr === 'k' || !t || !t.holder)); };
      if (had.length && !cards.some(id => last.has(id)) && had.some(back)) { dropFolder(f.id); ch = true; }
      else if (cards.length < had.length) { D().folders = D().folders.map(x => (x.id === f.id ? Object.assign({}, f, { cards }) : x)); ch = true; } // at は変えない（どちらが新しいかの目印）
    });
    if (ch) setTimeout(saveQuiet, 0);
  }
  const byId = id => fols().find(f => f.id === id) || null;
  /* 司会で受け取ったフォルダ（lf）の中の、自分が司会をする区域（先の日の分も） */
  const leadIn = (t, f) => { const l = t && f && f.lf ? leadSelf(t) : null; return !!l && l.uid === me().id && t.holder === f.lf; };
  const okIn = (t, f) => inHand(t) || leadIn(t, f);
  const cardsOf = f => (f.cards || []).map(id => terrById(id)).filter(t => okIn(t, f)).sort(byNo);
  const leadsOf = f => (f.lf ? cardsOf(f).filter(t => leadIn(t, f)) : []);
  const later = f => { const ls = leadsOf(f); return ls.length && ls.every(t => leadLater(leadSelf(t))) ? leadDay(leadSelf(ls[0])) : ''; };
  const folderOf = t => fols().find(f => (f.cards || []).includes(t.id)) || null;
  function dayTxt(d) {
    if (!d) return '';
    if (d === today()) return '今日';
    const tm = new Date(); tm.setDate(tm.getDate() + 1);
    if (d === ymd(tm)) return '明日';
    return fullDay(d);
  }
  function fullDay(d) { if (!d) return ''; const [, m, dd] = d.split('-').map(Number); return `${m}/${dd}（${WD[new Date(d + 'T00:00:00').getDay()]}）`; }
  // 付箋はメモ書き：日・時刻がなくてもよい。日・時刻・名前（何用か・場所）を、書いてある分だけ全部出す。何も書いていない区域係からのフォルダは「区域係から」
  const tagTxt = f => [dayTxt(f.d), f.t, f.n].filter(Boolean).join(' ') || (f.fr === 'k' ? '区域係から' : 'フォルダ');
  // 付箋の横の小さな字（名前は付箋に出るので、ここには出さない）
  const subTxt = f => (leadsOf(f).length ? `${uname(f.lf)}さんのフォルダ・${later(f) || '今日'}の司会` : '') || [f.d && dayTxt(f.d) !== fullDay(f.d) ? fullDay(f.d) : '', ended(f) ? '終わった集まり' : ''].filter(Boolean).join('・');
  const newId = () => 'fo' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const nowIso = () => new Date().toISOString();
  /* 書きかえは、いつも新しい物にして入れかえる（送る差分に入るように） */
  function setFolder(f) {
    const a = (D().folders || []).filter(x => x.id !== f.id);
    // 手もとにないカード（返した・司会が終わった）は、書きかえるときに抜く
    a.push(Object.assign({}, f, { by: me().id, at: nowIso(), cards: (f.cards || []).filter(id => okIn(terrById(id), f)) }));
    D().folders = a;
  }
  function dropFolder(id) { D().folders = (D().folders || []).filter(x => x.id !== id); }

  window.folNote = (ext) => openEdit(null, ext);
  window.folTag = f => tagTxt(f);
  window.folNewId = newId;
  // 司会をフォルダごと受け取ったとき（app.js の takeLeadFolder）：同じ付箋のフォルダを自分の側に作る。司会を書いたあとに呼ぶ
  window.folLeadCopy = (src, ids) => setFolder({ id: newId(), d: src.d || '', t: src.t || '', n: src.n || '', cards: ids.slice(), lo: ids.slice(), lf: src.by });
  window.folLeadIds = () => new Set(fols().filter(f => f.lf).flatMap(f => leadsOf(f).map(t => t.id)));
  window.folIdsOf = t => { const f = t && folderOf(t); if (!f) return null; const ids = cardsOf(f).map(x => x.id); return ids.length ? ids : null; };

  /* ---------- 前の版から移す（区域の fai・このスマホの kuiki_fai_） ---------- */
  let moved = false;
  function migrate() {
    if (moved || !me()) return;
    moved = true;
    const old = D().territories.filter(t => t.holder === me().id && t.fai && t.fai.id);
    let loc = [];
    try { loc = JSON.parse(lsGet('kuiki_fai_' + me().id) || '[]') || []; } catch (e) { loc = []; }
    if (!old.length && !loc.length) return;
    commit('フォルダを新しい形に移しました', () => {
      const m = new Map();
      loc.forEach(f => { if (f && f.id && !byId(String(f.id))) m.set(String(f.id), { id: String(f.id), d: f.d || '', t: f.t || '', n: f.n || '', cards: [] }); });
      old.forEach(t => {
        const id = String(t.fai.id);
        if (byId(id)) { const f = byId(id); if (!(f.cards || []).includes(t.id)) setFolder(Object.assign({}, f, { cards: (f.cards || []).concat([t.id]) })); }
        else { if (!m.has(id)) m.set(id, { id, d: t.fai.d || '', t: t.fai.t || '', n: t.fai.n || '', cards: [] }); m.get(id).cards.push(t.id); }
        t.fai = null;
      });
      m.forEach(f => setFolder(f));
    }, undefined, NO_UNDO);
    lsDel('kuiki_fai_' + me().id);
  }

  /* ---------- 区域カードの画面 ---------- */
  function openSet() { try { return new Set(JSON.parse(keepGet(OK()) || '[]')); } catch (e) { return new Set(); } }
  function toggleOpen(id) {
    const s = openSet(), k = id + '@' + today();
    if (s.has(k)) s.delete(k); else s.add(k);
    keepSet(OK(), JSON.stringify([...s].filter(x => x.endsWith('@' + today()))));
    renderCards();
  }
  const isOpen = id => openSet().has(id + '@' + today()); // はじめはどれも閉じておく（中の番号は閉じていても見える）。ひらいた物は、その日のあいだ覚える
  // 中のカードをまとめて印刷・送る（chizu-okuru.js）。地図を印刷できるカードがあるときだけ
  const printBtn = (cs, tag) => (window.openFolderSend && cs.some(mapSendOk) ? `<button type="button" class="btn" data-folprint="${esc(cs.map(t => t.id).join(','))}" data-foltagname="${esc(tag)}">印刷</button>` : '');
  const cardOf = t => (t.holder === me().id ? cardHtml(t, true) : cardHtml(t, false, true));
  /* フォルダの頭（tanomu.js の先の日のフォルダも同じ形）。open が null なら開け閉めなし。閉じているときは、中の区域番号を下に1行 */
  const ICO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2.5 3h8A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/></svg>';
  // 付箋と小さな字が1行に入りきらないときは、小さな字を下の行に出す（幅は、390px のスマホでのおよその字の数で見る）
  const wd = s => [...String(s)].reduce((n, c) => n + (c.charCodeAt(0) < 256 ? 0.6 : 1), 0);
  window.folHeadHtml = (id, open, tag, sub, ts) => {
    const low = !!sub && wd(tag) * 15 + wd(sub) * 13 > 218, small = `<span class="folsub${low ? ' low' : ''}">${esc(sub)}</span>`;
    const inn = `<span class="foltab">${ICO}<span>フォルダ</span></span><span class="foltag">${esc(tag)}</span>${low ? '<span class="folsub"></span>' : small}<b>${ts.length}枚</b>`, lowTxt = low ? small : '';
    if (open === null) return `<div class="folhead">${inn}${lowTxt}</div>`;
    return `<button type="button" class="folhead" data-foltog="${esc(id)}" aria-expanded="${open}">${inn}<span class="folarr" aria-hidden="true">›</span>${lowTxt}${!open && ts.length ? `<span class="folnos">区域 ${ts.map((t, i) => `<span>${esc(t.no)}${i < ts.length - 1 ? '・' : ''}</span>`).join('<wbr>')}</span>` : ''}</button>`;
  };
  // 手もとのカードが0枚でも、自分のフォルダ（空の物も）があれば出す（app.js の renderCards）。中が無くなった、司会で受け取ったフォルダは数えない
  window.folHas = () => { tidy(); return fols().some(f => !f.lf || cardsOf(f).length); };
  // tail：フォルダに入れられないカード（グループで回る留守宅カード）。［＋ 新しいフォルダ］の前に並べる
  window.folSectionHtml = function (gC, lC, tail) {
    if (!moved) setTimeout(migrate, 0);
    tidy();
    // 司会が終わって空になった、司会で受け取ったフォルダは消す
    const gone = fols().filter(f => f.lf && !cardsOf(f).length);
    if (gone.length) setTimeout(() => { if (fols().some(f => f.lf && !cardsOf(f).length)) { fols().filter(f => f.lf && !cardsOf(f).length).forEach(f => dropFolder(f.id)); saveQuiet(); } }, 0);
    const fs = sorted().filter(f => !gone.includes(f));
    const inAny = new Set(fs.flatMap(f => f.cards || []));
    const fromLF = new Set(fs.flatMap(f => (f.lf ? f.lo || [] : []))); // 司会で受け取ったフォルダから出したカードは、ふつうのカードの並びに（持ち主のフォルダの形では出さない）
    // 司会で預かったカードは、持ち主のフォルダに入っていれば、そのフォルダのまま出す（司会をフォルダごと受け取ったとき）。
    // 持ち主のフォルダは、サーバーが付箋と中の区域だけを送る（mask_）。司会が終われば、カードと一緒に消える
    const lF = (D().folders || []).filter(f => f && f.by !== me().id).map(f => ({ f, cs: lC.filter(t => !inAny.has(t.id) && !fromLF.has(t.id) && t.holder === f.by && (f.cards || []).includes(t.id)).sort(byNo) })).filter(x => x.cs.length);
    const inLF = new Set(lF.flatMap(x => x.cs.map(t => t.id)));
    // フォルダに入れていないカードは、いつものカードのまま上に並べる（今日の司会のカード → 自分のカード）
    const rest = lC.concat(gC).filter(t => !inAny.has(t.id) && !inLF.has(t.id));
    const cards = rest.map(cardOf).join('') + (tail || '');
    const add = '<button class="btn block wideadd" data-foladd>＋ 新しいフォルダ</button>';
    const lHtml = lF.map(({ f, cs }) => {
      const open = isOpen(f.id);
      return `<section class="fol hot">
        ${folHeadHtml(f.id, open, tagTxt(f), `${uname(f.by)}さんのフォルダ・${leadWord(leadOf(cs[0]))}`, cs)}
        <div class="folbody"><div class="folacts">${printBtn(cs, tagTxt(f))}<button type="button" class="btn" data-folleadids="${esc(cs.map(t => t.id).join(','))}">返す</button></div>${window.askEndNote ? askEndNote(cs) : ''}${open ? `<div class="folcards">${cs.map(cardOf).join('')}</div>` : ''}</div>
      </section>`;
    }).join('');
    const wHtml = window.askWaitHtml ? askWaitHtml() : ''; // たのまれた先の日の司会（tanomu.js）
    if (!fs.length) return lHtml + wHtml + cards + (rest.length || lHtml ? add : '');
    // 区域係から届いたフォルダの知らせ（「係から区域のカードが届きました」と同じ形）
    const got = fs.filter(f => f.fr === 'k' && !f.seen && cardsOf(f).length);
    const news = got.map(f => `<div class="notice info"><b>区域係から、フォルダが届きました。</b>${tagTxt(f) === '区域係から' ? '' : `「${esc(tagTxt(f))}」`}（区域${esc(cardsOf(f).map(t => t.no).join('・'))}）<span class="actions"><button class="btn small" data-folseen="${esc(f.id)}">わかりました</button></span></div>`).join('');
    const own = fs.map(f => {
      const cs = cardsOf(f), end = ended(f), open = isOpen(f.id);
      const mine = cs.filter(t => t.holder === me().id).length, ls = leadsOf(f), lat = later(f);
      // ［渡す］はまだ渡していないカードがあるときだけ。［返す］は、司会で受け取ったフォルダなら持ち主へ、自分のカードなら区域係へ（どちらも確かめてから）。
      // ［区域を入れる・出す］は［…］の中。ほかのボタンが無いとき（空のフォルダ）だけ、ここに出す
      const main = (window.askGive && askGive(f) ? `<button type="button" class="btn${cs.some(t => t.holder === me().id && notGiven(t)) ? ' primary' : ''}" data-askgive="${esc(f.id)}">渡す</button>` : '') + printBtn(cs, tagTxt(f)) +
        (ls.length ? `<button type="button" class="btn" data-folleadret="${esc(f.id)}">返す</button>` : mine ? `<button type="button" class="btn" data-folret="${esc(f.id)}">返す</button>` : '');
      const acts = `<div class="folacts">${main || `<button type="button" class="btn" data-folpick="${esc(f.id)}">区域を入れる・出す</button>`}<button type="button" class="btn folmore" data-folmenu="${esc(f.id)}" aria-label="このフォルダのそのほか">…</button></div>`;
      return `<section class="fol${end ? ' end' : f.d === today() ? ' hot' : ''}">
        ${folHeadHtml(f.id, open, tagTxt(f), subTxt(f), cs)}
        <div class="folbody">${window.askChipsHtml ? askChipsHtml(f) : ''}${acts}${!open ? '' : lat ? `<p class="leadnos">${cs.map(t => `<span class="stamp xs${noCls(t.no)} grp">${esc(t.no)}</span>`).join('')}</p><p class="muted">前もって受け取った司会です。使えるのは${esc(lat)}だけです。</p>` : cs.length ? `<div class="folcards">${cs.map(cardOf).join('')}</div>` : '<p class="muted">まだカードがありません。［区域を入れる・出す］から入れます。</p>'}</div>
      </section>`;
    }).join('');
    // 新しいフォルダは空でも作れる（区域は［区域を入れる・出す］でほかのフォルダから移せる）
    return news + lHtml + wHtml + own + cards + add;
  };
  /* ［司会をはじめる］でえらぶまとまり（warifuri.js）：終わっていない自分のフォルダと、今日の司会で預かっている、ほかの人のフォルダ */
  window.folWfSets = () => {
    const mine = sorted().filter(f => !ended(f)), inAny = new Set(mine.flatMap(f => f.cards || []));
    const oth = (D().folders || []).filter(f => f && f.by !== me().id).map(f => ({ d: f.d || '', tag: tagTxt(f), name: `${uname(f.by)}さんのフォルダ`, ids: (f.cards || []).filter(id => { const t = terrById(id); return t && !inAny.has(id) && t.holder === f.by && isLead(t); }) }));
    return mine.map(f => ({ d: f.d || '', tag: tagTxt(f), name: subTxt(f), ids: cardsOf(f).map(t => t.id) })).concat(oth);
  };

  /* ---------- 付箋を書く（作る・書きかえる） ---------- */
  // ext：区域係が貸し出すときに相手の付箋を書く（matome.js）。{ group（相手のグループ）, init（前に書いた付箋）, use（何用か。名前の欄にはじめから入れておく。消してもよい）, onSave(付箋) }。同じ画面をそのまま使う
  function openEdit(id, ext) {
    const cur = id ? byId(id) : null;
    const ed = cur ? Object.assign({}, cur) : ext && ext.init ? Object.assign({}, ext.init) : { id: newId(), d: ext ? today() : '', t: '', n: (ext && ext.use) || '', cards: [] };
    // 自分で作る新しいフォルダは、日をえらばずに開く（［今日］を自分で押せば、もう一度押して外せることにも気づける）
    if (cur && cur.fr === 'k' && !cur.d && !cur.t && !cur.n) ed.n = '区域係から'; // 前の版で付箋を空のまま届いたフォルダ：付箋に出ている字をそのまま入れておく
    const tm = new Date(); tm.setDate(tm.getDate() + 1); const tmr = ymd(tm);
    const grp = ext ? ext.group : myGroup();
    const sch = (D().schedules || []).filter(s => s && s.date >= today() && (!s.group || s.group === grp))
      .sort((a, b) => ((a.date + (a.time || '')) < (b.date + (b.time || '')) ? -1 : 1)).slice(0, 6);
    const draw = () => {
      setSheet(headHtml(null, cur || (ext && ext.init) ? '付箋を書きかえる' : ext ? '付箋を書く' : '新しいフォルダ', ext ? '貸し出す区域を、相手のこのフォルダに入れて届けます' : '集まりで使う区域カードをまとめるフォルダです') + `
        <div class="folprev"><span class="foltag">${esc(tagTxt(ed))}</span><small>${esc(subTxt(ed) || '付箋はこう見えます')}</small></div>
        ${sch.length ? `<p class="q">カレンダーの予定から作る</p>${sch.map((s, i) => `<button type="button" class="btn block folsch" data-folsch="${i}"><span><b>${esc(fullDay(s.date))} ${esc(s.time || '')}</b><small>${esc(schedGroupName(s.group))}${s.place ? '・' + esc(s.place) : ''}</small></span></button>`).join('')}` : ''}
        <p class="q">日</p>
        <div class="folchips">${[['今日', today()], ['明日', tmr]].map(([l, v]) => `<button type="button" class="btn${ed.d === v ? ' primary' : ''}" data-fold="${v}">${l}</button>`).join('')}<label class="foldate${ed.d ? '' : ' none'}" data-ph="日をえらぶ"><input type="date" id="folD" aria-label="日をえらぶ"></label></div>
        <p class="q">時刻（決めなくてもよい）</p>
        <div class="folchips">${TIMES.map(x => `<button type="button" class="btn${ed.t === x ? ' primary' : ''}" data-folt="${x}">${x}</button>`).join('')}<label class="foldate${/^\d\d:\d\d$/.test(ed.t) ? '' : ' none'}" data-ph="時刻を入れる"><input type="time" id="folT" aria-label="時刻"></label></div>
        <label class="field"><span>名前・場所（なくてもよい）</span><input type="text" id="folN" maxlength="40" value="${esc(ed.n)}" placeholder="例：公民館の前"></label>
        <div class="hsavebar"><button class="btn primary block" id="folSave">${ext && !ext.init ? '付箋をつける' : cur || ext ? '書きかえる' : '作って区域を入れる'}</button></div>
        <button class="btn block" ${ext && ext.onCancel ? 'id="folBack"' : 'data-close'}>やめる</button>`);
      if ($('#folBack')) $('#folBack').onclick = () => ext.onCancel(); // 貸し出す画面から開いたときは、その画面にもどる（matome.js）
      $$('[data-folsch]').forEach(b => { b.onclick = () => { const s = sch[Number(b.dataset.folsch)]; ed.d = s.date; ed.t = s.time || ''; ed.n = [ext && ext.use, s.place].filter(Boolean).join('・').slice(0, 40); draw(); }; });
      $$('[data-fold]').forEach(b => { b.onclick = () => { ed.d = ed.d === b.dataset.fold ? '' : b.dataset.fold; draw(); }; });
      $$('[data-folt]').forEach(b => { b.onclick = () => { ed.t = ed.t === b.dataset.folt ? '' : b.dataset.folt; draw(); }; });
      // 日・時刻は、HTML の value= ではなくここで入れる。iPhone の［リセット］は value= の値にもどすので、書いておくと空にもどらない（［今日］をえらんでいると今日にもどっていた）
      $('#folD').value = ed.d; $('#folT').value = /^\d\d:\d\d$/.test(ed.t) ? ed.t : '';
      // 日・時刻の欄は、画面を描き直さずに見た目だけ直す。iPhone は空の欄をひらいたとたんに今日・今の時刻を入れて知らせてくるので、描き直すと、えらぶ画面が閉じてしまう
      const mark = () => {
        $('.folprev .foltag').textContent = tagTxt(ed); $('.folprev small').textContent = subTxt(ed) || '付箋はこう見えます';
        $$('[data-fold]').forEach(b => b.classList.toggle('primary', b.dataset.fold === ed.d));
        $$('[data-folt]').forEach(b => b.classList.toggle('primary', b.dataset.folt === ed.t));
        ['#folD', '#folT'].forEach(q => $(q).parentElement.classList.toggle('none', !$(q).value));
      };
      $('#folD').onchange = e => { ed.d = e.target.value || ''; mark(); };
      $('#folT').onchange = e => { ed.t = e.target.value || ''; mark(); };
      $('#folN').oninput = e => { ed.n = e.target.value; $('.folprev .foltag').textContent = tagTxt(ed); };
      $('#folSave').onclick = () => {
        ed.n = $('#folN').value.trim().slice(0, 40);
        const f = Object.assign({}, cur || {}, { id: ed.id, d: /^\d{4}-\d{2}-\d{2}$/.test(ed.d || '') ? ed.d : '', t: String(ed.t || '').slice(0, 10), n: ed.n, cards: (cur && cur.cards) || [] }); // 書きかえても、区域係から（fr）・司会で受け取った（lf）の印は残す
        if (ext) { ext.onSave(f); return; }
        commit(cur ? '付箋を書きかえました' : `フォルダ「${tagTxt(f)}」を作りました`, () => setFolder(f));
        closeSheet();
        if (cur) renderCards(); else startPick(f.id);
      };
    };
    draw();
  }

  /* ---------- ［…］：付箋を書きかえる・フォルダを消す ---------- */
  function openMenu(id) {
    const f = byId(id); if (!f) return;
    setSheet(headHtml(null, `「${esc(tagTxt(f))}」のフォルダ`, esc(subTxt(f))) + `
      <button class="btn block" data-folpick="${esc(id)}">区域を入れる・出す</button>
      <button class="btn block" id="folEd">付箋を書きかえる（日・時刻・名前）</button>
      <button class="btn block danger" id="folDel">このフォルダを消す</button>
      <button class="btn block" data-close>閉じる</button>`);
    $('#folEd').onclick = () => openEdit(id);
    $('#folDel').onclick = () => del(id);
  }
  async function del(id) {
    const f = byId(id); if (!f) return;
    const cs = cardsOf(f);
    const ok = await ask('', cs.length
      ? { title: `「${tagTxt(f)}」のフォルダを消しますか？`, body: `中のカード${cs.length}枚（区域${cs.map(t => t.no).join('・')}）は、${f.lf ? '司会のまま' : 'あなたの手もとに残り、'}フォルダの外（いつものカードの並び）にもどります。だれにも返しません。${window.askLive && askLive(cs).length ? '渡している分は、あなたにもどります。' : ''}`, ok: 'フォルダを消す（カードは残す）' }
      : { title: `「${tagTxt(f)}」のフォルダを消しますか？`, body: '付箋だけがなくなります。', ok: '消す' });
    if (!ok) return;
    commit(`「${tagTxt(f)}」のフォルダを消しました`, () => { if (window.askDrop) askDrop(cs); dropFolder(id); });
    closeSheet(); renderCards();
  }

  /* ---------- 区域を入れる・出す（地図） ---------- */
  let pick = null, layer = null; // pick＝フォルダの id
  let dr = { add: new Set(), del: new Set() }; // まだ決めていない変更（入れる区域・出す区域）
  const drClear = () => { dr = { add: new Set(), del: new Set() }; };
  const inNow = (t, f) => ((f.cards || []).includes(t.id) ? !dr.del.has(t.id) : dr.add.has(t.id) && !folderOf(t));
  const addsOf = () => hand().filter(t => dr.add.has(t.id) && !folderOf(t));
  const delsOf = f => cardsOf(f).filter(t => dr.del.has(t.id));
  const cntOf = f => cardsOf(f).length - delsOf(f).length + addsOf().length;
  const dirty = () => { const f = pick && byId(pick); return !!f && !!(addsOf().length + delsOf(f).length); };
  /* えらぶ・もどす（送らない）。ほかのフォルダの区域はえらべない */
  function put(t, f) {
    if ((f.cards || []).includes(t.id)) { if (!dr.del.delete(t.id)) dr.del.add(t.id); }
    else {
      const o = folderOf(t);
      if (o) { toast(`区域${t.no}は「${tagTxt(o)}」に入っています。先にそのフォルダから出してください`); return; }
      if (!dr.add.delete(t.id)) dr.add.add(t.id);
    }
    paint();
  }
  /* ［決める］：えらんだ分を1回で入れる・出す */
  function decide() {
    const f = pick && byId(pick), ins = f ? addsOf() : [], outs = f ? delsOf(f) : [];
    stopPick(true); closeSheet(); showView('cards');
    if (!ins.length && !outs.length) { renderCards(); return; }
    const no = ts => (ts.length === 1 ? `区域${ts[0].no}` : `${ts.length}枚`), n = tagTxt(f);
    // 出す区域を今渡している人（出すと、その人からは返却になる）
    const from = [...new Set(outs.map(leadOf).filter(l => l && l.ask).map(l => `${uname(l.uid)}さん`))].join('・'), bk = from ? `（${from}からは返却してもらいました）` : '';
    commit(ins.length && outs.length ? `「${n}」に${no(ins)}を入れ、${no(outs)}を出しました${bk}` : ins.length ? `${no(ins)}を「${n}」に入れました` : `${no(outs)}を「${n}」から出しました${bk}`, () => {
      // たのんである司会：入れた区域にも同じ予定を付ける・出した区域からは外す（全部入れかえても予定が残るように、入れるほうが先）
      if (window.askMove) { ins.forEach(t => askMove(t, f, true)); outs.forEach(t => askMove(t, f, false)); }
      const out = new Set(outs.map(t => t.id));
      setFolder(Object.assign({}, f, { cards: (f.cards || []).filter(x => !out.has(x)).concat(ins.map(t => t.id)) }));
    });
    renderCards();
  }
  async function quitPick() {
    if (dirty() && !await ask('', { title: '決めずに閉じますか？', body: 'えらんだ区域は、フォルダに入れず・出さずに、もとのままにします。', ok: '決めずに閉じる' })) return;
    stopPick(true); showView('cards'); renderCards();
  }
  function startPick(id) {
    if (!byId(id)) return;
    if (window.wfStop) wfStop();
    if (window.mtStop) mtStop(); // 地図でまとめてえらんでいるとちゅうなら、やめる（matome.js）
    if (pick !== id) { stopPick(); pick = id; } // 同じフォルダなら、とちゅうの続きから
    showView('map');
    if (typeof hidePartPeek === 'function') hidePartPeek();
    const pts = hand().filter(t => okPoly(t.polygon)).flatMap(t => t.polygon);
    if (map && pts.length) map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [16, 60], paddingBottomRight: [16, 260] });
    paint();
  }
  function stopPick(quiet) {
    if (quiet !== true && dirty()) toast('フォルダの区域は、決める前にやめたので、もとのままです');
    pick = null; drClear();
    if (layer) { layer.remove(); layer = null; }
    const el = $('#folTray'); if (el) el.hidden = true;
  }
  window.folStop = stopPick;
  function paint() {
    const f = pick && byId(pick);
    if (!f || !map) { if (pick && !f) stopPick(); return; }
    if (!map.getPane('wfPane')) { map.createPane('wfPane'); map.getPane('wfPane').style.zIndex = 670; }
    if (!layer) layer = L.layerGroup().addTo(map); else layer.clearLayers();
    hand().forEach(t => {
      if (!okPoly(t.polygon)) return;
      const inF = inNow(t, f), oth = !(f.cards || []).includes(t.id) ? folderOf(t) : null;
      const st = inF ? '✓ このフォルダ' : oth ? `${tagTxt(oth)}のフォルダ` : isLead(t) ? '入れられる（今日の司会）' : '入れられる';
      const html = `<div class="wfl folpk${inF ? ' in' : oth ? ' oth' : ''}"><b>区域${esc(t.no)}</b> <small>${esc(t.name || '')}</small><small class="wfc">${esc(st)}</small></div>`;
      L.marker(center(t.polygon), { icon: L.divIcon({ className: 'wflabel', html, iconSize: [0, 0] }), keyboard: false, pane: 'wfPane' })
        .on('click', ev => { L.DomEvent.stop(ev); put(t, byId(pick) || f); }).addTo(layer);
    });
    let el = $('#folTray');
    if (!el) {
      el = document.createElement('div');
      el.id = 'folTray'; el.className = 'partpeek tp wftray'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', '区域をフォルダに入れる');
      const pp = $('#partPeek'); pp.parentNode.insertBefore(el, pp);
    }
    el.innerHTML = `<button type="button" class="wfx" id="folClose" aria-label="閉じる">×</button><div class="pp-t"><b><span class="foltag sm">${esc(tagTxt(f))}</span> に入れる区域</b><small>区域を押すと緑になります。もう一度押すともどります。［決める］を押すと、まとめて入れます・出します。ほかのフォルダの区域（灰色）は、先にそのフォルダから出してください。</small><small><b class="wfh">このフォルダ：${cntOf(f)}枚</b></small></div>
      <div class="pp-b"><button type="button" class="btn" id="folList">リストでえらぶ</button><button type="button" class="btn primary" id="folDone">決める</button></div>`;
    el.hidden = false;
    $('#folList').onclick = () => openList(f.id);
    $('#folDone').onclick = decide;
    $('#folClose').onclick = quitPick;
  }

  /* ---------- 区域を入れる・出す（リスト） ---------- */
  let listSort = 'no';
  function openList(id) {
    const f = byId(id); if (!f) return;
    const ts = hand();
    const since = t => { const b = typeof lastBackOf === 'function' ? lastBackOf(t) : ''; return b ? Math.floor((Date.now() - Date.parse(b)) / DAY) : null; };
    const row = t => {
      const inF = inNow(t, f), o = !(f.cards || []).includes(t.id) ? folderOf(t) : null, d = since(t);
      return `<label class="check folchk"><input type="checkbox" data-folin="${esc(t.id)}"${inF ? ' checked' : ''}${o ? ' disabled' : ''}><span><b>区域${esc(t.no)}</b> ${esc(t.name || '')}<small>${d == null ? '前回の返却：記録なし' : `前回の返却：${d}日前`}${isLead(t) ? '・今日の司会' : ''}${o ? `・「${esc(tagTxt(o))}」のフォルダ` : ''}</small></span></label>`;
    };
    let body;
    if (listSort === 'idle') body = ts.slice().sort((a, b) => (since(b) == null ? 1e9 : since(b)) - (since(a) == null ? 1e9 : since(a))).map(row).join('');
    else {
      const ps = [...new Set(ts.map(t => t.pno || ''))];
      body = ps.filter(Boolean).map(p => { const g = ts.filter(t => t.pno === p); return `<div class="hgrp"><b>区域${esc(p)}（枝番 ${g.length}枚）</b><button type="button" class="btn small" data-folall="${esc(p)}">まとめて入れる</button></div>${g.map(row).join('')}`; }).join('') +
        (ts.some(t => !t.pno) ? (ps.some(Boolean) ? '<div class="hgrp hsub"><b>枝番のない区域</b></div>' : '') + ts.filter(t => !t.pno).map(row).join('') : '');
    }
    setSheet(headHtml(null, `「${esc(tagTxt(f))}」に入れる区域`, 'チェックをつけると入り、消すと出ます。［決める］を押すと、まとめて変わります') + `
      <div class="folchips"><span class="muted">並び：</span><button type="button" class="btn small${listSort === 'no' ? ' primary' : ''}" data-folsort="no">番号順（親ごと）</button><button type="button" class="btn small${listSort === 'idle' ? ' primary' : ''}" data-folsort="idle">しばらく回っていない順</button></div>
      <div id="folRows">${body || '<p class="muted">集まりで使う区域のカードがありません。</p>'}</div>
      <div class="hsavebar"><button class="btn primary block" id="folOk">決める（${cntOf(f)}枚）</button></div>`);
    $$('[data-folsort]').forEach(b => { b.onclick = () => { listSort = b.dataset.folsort; openList(id); }; });
    // 画面は描き直さない（見ている位置が動かないように）。チェックと枚数だけを合わせる
    const sync = () => {
      const cur = byId(id); if (!cur) return;
      $$('[data-folin]').forEach(b => { const t = terrById(b.dataset.folin); if (t) b.checked = inNow(t, cur); });
      $('#folOk').textContent = `決める（${cntOf(cur)}枚）`;
    };
    $$('[data-folin]').forEach(b => { b.onchange = () => { const t = terrById(b.dataset.folin), cur = byId(id); if (t && cur) put(t, cur); sync(); }; });
    $$('[data-folall]').forEach(b => {
      b.onclick = () => {
        const cur = byId(id); if (!cur) return;
        const g = ts.filter(t => t.pno === b.dataset.folall && !inNow(t, cur) && (!folderOf(t) || (cur.cards || []).includes(t.id)));
        if (!g.length) { toast('入れられる区域がありません'); return; }
        g.forEach(t => put(t, cur));
        sync();
      };
    });
    $('#folOk').onclick = decide; // × で閉じると地図にもどる（えらんだ分は残る）
  }

  /* ---------- フォルダごと区域係に返す：いつもの［返す］の画面を、1枚ずつ続けて出す ---------- */
  function waitReturned(id) {
    return new Promise(res => {
      let shut = 0;
      const iv = setInterval(() => {
        const t = terrById(id);
        if (!t || t.holder !== me().id) { clearInterval(iv); res(true); return; }
        const busy = document.body.classList.contains('sheet-open') || ($('#askBox') && !$('#askBox').hidden);
        if (busy) { shut = 0; return; }
        if (!shut) shut = Date.now();
        else if (Date.now() - shut > 8000) { clearInterval(iv); res(false); } // 返さずに閉じた（最新を確かめるあいだの数秒は待つ）
      }, 300);
    });
  }
  // 前の版で受け取った司会（自分の側にフォルダがない）を、持ち主のフォルダのまま返す
  async function leadRetIds(ids) {
    const mine = () => ids.map(terrById).filter(t => { const l = t && leadOf(t); return l && l.uid === me().id; });
    const ts = mine(); if (!ts.length) return;
    const nm = leadBackName(ts);
    if (!await ask('', { title: `区域${ts.sort(byNo).map(t => t.no).join('・')}を${nm}さんに返しますか？`, body: `司会をやめます。${leadBackTxt(ts)}${window.passLeadNote ? passLeadNote(ts) : ''}`, ok: '返す', danger: false })) return;
    const now = mine(); if (!now.length) return;
    commit(`${now.length}枚を${leadBackName(now)}さんに返しました`, () => { now.forEach(t => leadEnd(t, leadOf(t), false)); });
  }
  /* フォルダごと返すときの知らせ。lo（もともと入っていた区域）と今の中身をくらべる。ふつうは何もない（''）
     back：これから返す区域。who：返す相手（「区域係」・「○○さん」）。lead：司会で受け取ったフォルダ */
  function retNotes(f, back, who, lead) {
    const nos = ts => '区域' + ts.sort(byNo).map(t => t.no).join('・');
    const inF = id => (f.cards || []).includes(id), bk = new Set(back.map(t => t.id));
    const own = lead ? uname(f.lf) + 'さん' : 'あなた';
    const out = [], gone = [], toK = [], moved = [], added = [], stay = [];
    if (Array.isArray(f.lo)) {
      f.lo.map(terrById).filter(Boolean).filter(t => !bk.has(t.id)).forEach(t => {
        const keep = lead ? leadIn(t, f) : t.holder === me().id;
        if (keep && !inF(t.id)) out.push(t); // 自分でフォルダから出した
        else if (keep) return;
        else if (lead ? t.holder === f.lf : false) gone.push(t); // 司会だけ先に返した・持ち主がもどした
        else if (!t.holder) toK.push(t);
        else moved.push(t);
      });
      back.filter(t => !f.lo.includes(t.id)).forEach(t => added.push(t));
    }
    cardsOf(f).filter(t => !bk.has(t.id)).forEach(t => stay.push(t));
    const a = [];
    if (added.length) a.push(`${nos(added)}は、あとから入れたカードです。一緒に${who}に返します。`);
    if (stay.length) a.push(`${nos(stay)}は、もともと${lead ? own + 'のフォルダに入っていなかった' : '区域係からのカードではない'}ので、このフォルダに残ります。`);
    if (out.length) a.push(`${nos(out)}は、このフォルダから出してあるので返しません（${lead ? '司会' : 'あなたのカード'}のままです）。`);
    if (gone.length) a.push(`${nos(gone)}は、もう${lead ? [...new Set(gone.map(t => uname((leadOf(t) || { uid: t.holder }).uid) + 'さん'))].join('・') : own}にもどっています。`);
    if (toK.length) a.push(`${nos(toK)}は、${lead ? own + 'が' : 'もう'}区域係に返し${lead ? 'ました' : 'てあります'}。`);
    if (moved.length) a.push(`${nos(moved)}は、担当が変わったので${lead ? '、司会も終わっています' : '、もう手もとにありません'}。`);
    return a.join('');
  }
  /* 返し方が全部同じなら、1枚ずつ聞かずに1つの画面でまとめて返す。返し方は1枚ずつの画面（openReturnSheet）と同じ決まり（returnPlan）：
     done＝回り終えた・pool＝残りの留守宅を留守宅カードに・partial＝途中・ph＝紙の区域カード（回り終えたかを本人に聞く） */
  function retOne(t) {
    const r = t && t.holder === me().id ? roundInfo(t.id, true) : null, p = r && returnPlan(r);
    if (!p) return null;
    return { t, r, p, kind: paperHandOf(t) && p.kind !== 'done' ? 'ph' : p.kind, sig: [t.holder, t.lentAt].join('|') };
  }
  function retSame(ids) {
    const xs = ids.map(id => retOne(terrById(id)));
    return xs.length > 1 && xs.every(x => x && x.kind === xs[0].kind) ? xs : null;
  }
  /* まとめて返す画面。戻り値：'done'（返した・やめた）・'each'（1枚ずつ） */
  function retSheet(f, xs, ahead) {
    return new Promise(res => {
      const n = xs.length, k = xs[0].kind, nos = ts => ts.map(t => t.no).join('・'), ts = xs.map(x => x.t), th = D().settings.donePct, ret = awayRetPct();
      const given = ts.filter(t => passOf(t) || leadAny(t)), who = [...new Set(given.map(t => uname((passOf(t) || leadAny(t)).uid)))];
      const none = k === 'partial' ? ts.filter(t => !terrVisitedSince(t, t.lentAt)) : [];
      const note = retNotes(f, ts.slice(), '区域係', false);
      const txt = { done: '全部、区域を回り終えています。返すと、今日が S-13 の完了した日付になります。',
        pool: `全部、1回目は回り終えています。留守宅の訪ね直しが目安（${ret}%）に届いていないので、残りの留守宅は留守宅カードにして返します。`,
        partial: `全部、途中の返却になります。回った家が、目安（${th}%）に届いていません。`,
        ph: '全部、紙の区域カード（S-13）から引き継いだ区域です。紙のカードで回り終えたかどうかを、えらんでください。' }[k];
      const pct = k === 'partial' || k === 'pool' ? `<p class="retlist">${xs.map(x => `<span>${esc(x.t.no)}<small>${k === 'pool' ? x.p.a.pct : x.r.pct1}%</small></span>`).join('')}</p>` : `<p class="muted">区域${esc(nos(ts))}</p>`;
      const go = k === 'ph'
        ? `<button type="button" class="btn primary block wrap" data-rb="1">${n}枚とも、回り終えたので返す（今日が完了した日付）</button><button type="button" class="btn block wrap" data-rb="0">${n}枚とも、まだ回っていない家がある（途中で返す）</button>`
        : `<button type="button" class="btn${k === 'partial' ? '' : ' primary'} block wrap" data-rb="${k === 'partial' ? 0 : 1}">${n}枚をまとめて${k === 'partial' ? '途中で' : ''}返す</button>`;
      let end = false;
      const fin = v => { if (end) return; end = true; clearInterval(iv); res(v); };
      setSheet(headHtml(null, `${n}枚を区域係に返します`, `「${esc(tagTxt(f))}」のフォルダ`) + `
        <p class="hint-strong">${txt}</p>${pct}
        ${none.length ? `<p class="muted">${none.length === n ? '全部、' : `区域${esc(nos(none))}は、`}訪問の記録がないので、S-13 には残りません。</p>` : ''}
        ${given.length ? `<div class="notice warn">区域${esc(nos(given))}は、${esc(who.join('さん・'))}さんに渡しています。返すと、${esc(who.join('さん・'))}さんは使えなくなります。</div>` : ''}
        ${note ? `<p class="muted">${esc(note)}</p>` : ''}
        ${k === 'partial' ? '<p class="hint hint-must">まだ回るときは「閉じる」を押して、続けて回ってください。</p>' : ''}
        ${go}
        <button type="button" class="btn block" data-rbeach>1枚ずつ確かめて返す</button>
        <button type="button" class="btn block" data-close>閉じる</button>`);
      const sh = $('#sheet'), mark = $('[data-rbeach]', sh);
      const iv = setInterval(() => { if (!mark.isConnected || sh.hidden) fin('done'); }, 300); // 閉じた・ほかの画面に変わった
      mark.onclick = () => { fin('each'); closeSheet(); };
      $$('[data-rb]', sh).forEach(b => { b.onclick = async () => {
        fin('done'); closeSheet();
        if (ahead) { toast(`${n}枚を返しています…`); await ahead; } // 画面を出しているあいだに受け取っている最新を待つ（ふつうは、もう届いている）
        retMany(xs, b.dataset.rb === '1');
      }; });
    });
  }
  function retMany(xs, done) {
    const now = xs.map(x => retOne(terrById(x.t.id)));
    if (now.some((y, i) => !y || y.kind !== xs[i].kind || y.sig !== xs[i].sig)) { toast('ほかの操作で区域の状態が変わったので、返却しませんでした。もう一度押してください'); return; }
    sendHoldAll = true; holdSend(60000);
    try {
      for (let i = 0; i < now.length; i += SEND_RET_MAX) { // 1回に送る数（app.js）ずつの変更にする
        const part = now.slice(i, i + SEND_RET_MAX);
        commitIn([], '', () => part.forEach(({ t, r }) => {
          if (roundTerr === t.id) roundTerr = null;
          if (xs[0].kind === 'pool') poolApply(t, r);
          else finishApply(t, done, undefined, undefined, !done && !paperHandOf(t) && !terrVisitedSince(t, t.lentAt), r, r.pct);
        }));
      }
      toast( // 返却は「取り消す」を出さない（ここで commitIn の知らせを置きかえる）
        `${now.length}枚を区域係に返しました`);
    } finally { setTimeout(releaseSend, 0); }
  }
  async function retAll(id) {
    const f = byId(id); if (!f) return;
    const mineIds = () => { const g = byId(id); return g ? cardsOf(g).filter(t => t.holder === me().id).map(t => t.id) : []; };
    let ids = mineIds();
    if (!ids.length) return;
    // はじめに1回だけ最新を受け取る（一緒に回った人の記録が届いてから数えるため）。受け取ったばかりなら要らない。
    // まとめて返す画面は、待たずに出して、見ているあいだに受け取る（返す前に retMany がもう一度確かめる）。1枚ずつのときは、待ってから数える。
    // あとは、返し終わるまで送らずにためる（app.js の holdSend）
    const need = LIVE && ids.length > 1 && navigator.onLine !== false && !Store.queue.length && !flushing && !dataFresh();
    const ahead = need ? Promise.race([refresh(true), wait(5000)]).catch(() => { /* 今のデータで続ける */ }) : null;
    let same = retSame(ids);
    if (!same && ahead) {
      toast('最新の状態を確かめています…');
      await ahead;
      ids = mineIds();
      if (!ids.length) return;
      same = retSame(ids);
    }
    if (same && await retSheet(f, same, ahead) === 'done') return;
    if (same && ahead) await ahead;
    if (!same && !await ask('', { title: `「${tagTxt(f)}」のカード${ids.length}枚を区域係に返しますか？`, body: retNotes(f, ids.map(terrById), '区域係', false) + '1枚ずつ、いつもの返す画面が続けて出ます。とちゅうで［閉じる］を押すと、そこで止まります。', ok: '返す', danger: false })) return;
    try {
      for (let i = 0; i < ids.length; i++) {
        const t = terrById(ids[i]); if (!t || t.holder !== me().id) continue;
        if (ids.length > 1) { sendHoldAll = true; holdSend(60000); }
        if (typeof askReturn === 'function') askReturn(t.id); else openReturnSheet(t.id);
        if (!await waitReturned(t.id)) return;
      }
    } finally { setTimeout(releaseSend, 0); } // 空になったフォルダを消す分（tidy）も、いっしょに送る
  }

  // 司会でフォルダごと受け取った区域を、フォルダごと持ち主に返す（司会だけをやめる。カードは持ち主のまま）。フォルダも消す
  async function leadRetAll(id) {
    const f = byId(id); if (!f || !f.lf) return;
    const ts = leadsOf(f); if (!ts.length) return;
    const nm = leadBackName(ts), lat = later(f);
    const note = retNotes(f, ts, nm + 'さん', true); // ふつうは何も言わない。もともとの中身とちがうときだけ知らせる
    if (!await ask('', { title: `「${tagTxt(f)}」のフォルダを${nm}さんに返しますか？`, body: `${note}${lat ? `${lat}の司会を取りやめます。` : '今日の司会をやめます。'}${leadBackTxt(ts)}${window.passLeadNote ? passLeadNote(ts) : ''}`, ok: '返す', danger: false })) return;
    const g = byId(id); if (!g) return;
    const now = leadsOf(g), rest = cardsOf(g).filter(t => !leadIn(t, g));
    commit(`「${tagTxt(g)}」のフォルダ（${now.length}枚）を${leadBackName(now)}さんに返しました`, () => {
      now.forEach(t => { t.lead = null; });
      if (rest.length) setFolder(Object.assign({}, g, { cards: rest.map(t => t.id) })); else dropFolder(id); // 自分のカードを入れていたら、フォルダは残す
    });
  }

  /* ---------- つなぎ ---------- */
  document.addEventListener('click', e => {
    const q = s => e.target.closest && e.target.closest(s);
    let x;
    if ((x = q('[data-foltog]'))) toggleOpen(x.dataset.foltog);
    else if ((x = q('[data-foladd]'))) openEdit(null);
    else if ((x = q('[data-folpick]'))) { closeSheet(); startPick(x.dataset.folpick); }
    else if ((x = q('[data-folmenu]'))) openMenu(x.dataset.folmenu);
    else if ((x = q('[data-folseen]'))) { const f = byId(x.dataset.folseen); if (f) { setFolder(Object.assign({}, f, { seen: true })); saveQuiet(); if (currentView === 'cards') renderCards(); else renderAll(true); } }
    else if ((x = q('[data-folprint]'))) openFolderSend(x.dataset.folprint.split(','), x.dataset.foltagname);
    else if ((x = q('[data-folret]'))) retAll(x.dataset.folret);
    else if ((x = q('[data-folleadret]'))) leadRetAll(x.dataset.folleadret);
    else if ((x = q('[data-folleadids]'))) leadRetIds(String(x.dataset.folleadids).split(','));
  });
  const _tap = window.onTerrTap;
  window.onTerrTap = function (t) {
    if (pick && inHand(t)) { const f = byId(pick); if (f) { put(t, f); return; } }
    return _tap.apply(this, arguments);
  };
  const _peek = window.tgPeekOk;
  if (_peek) window.tgPeekOk = t => !pick && _peek(t);
  const _show = window.showView;
  window.showView = function (name) {
    const r = _show.apply(this, arguments);
    const el = $('#folTray'), was = el && !el.hidden; if (el) el.hidden = !pick || name !== 'map';
    if (was && name !== 'map' && dirty()) toast('フォルダの区域は、まだ決めていません。地図にもどると、続きからえらべます');
    return r;
  };
  const _rt = window.renderTerrs;
  if (_rt) window.renderTerrs = function () { const r = _rt.apply(this, arguments); if (pick) paint(); return r; };
})();
