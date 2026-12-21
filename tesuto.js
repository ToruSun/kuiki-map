/* =========================================================
   テストの記録をまとめて消す（区域係の画面の「設定 › 保守」）
   使い始める前に、ためしに入れた訪問記録・貸し出し・返却の記録などを、会衆の全員の分から消す。
   区域の線・家・尊重などの印・決まりは残す。伝道者の削除は、ふだんは消さない（印を付けたときだけ）。
   サーバーは gas/kuiki-maintenance.gs の wipeTest_（消す前にスプレッドシートを丸ごとバックアップする）
   ========================================================= */
(function () {
  const KINDS = [
    { k: 'visits', on: true, title: '訪問記録', sub: '会った・留守・断られた・関心' },
    { k: 'lend', on: true, title: '区域カードの貸し出しと返却', sub: '今の貸し出しを外し、返却の記録と「回り終えた日」もなくします。全部の区域が「まだ回っていない」にもどります' },
    { k: 'cards', on: true, title: '留守宅カード・申し込み・予定', sub: 'おすすめの家の押さえも' },
    { k: 'follows', on: true, title: '再訪問の受け持ちと印', sub: '' },
    { k: 's13', on: false, title: 'S-13 の紙の記録', sub: '区域記録の表から取り込んだもの。本物の紙の記録を取り込んだときは、印を外したままにしてください' }
  ];
  let W = null; // えらんでいる内容（開くたびに作り直す）

  // 外の一覧から同期した記録（gaibu.gs。src が imp・impt）。ふだんは残す（シートの整理で消えた古い記録は、アプリにしか無く、消すと戻らない）
  const isSync = v => !!v && (v.src === 'imp' || v.src === 'impt' || v.by === 'imp');
  const fresh = () => ({ kinds: Object.fromEntries(KINDS.map(x => [x.k, x.on])), syncDel: false, pub: false, mode: 'all', pick: new Set(), text: '' });
  const nf = n => Number(n || 0).toLocaleString('ja-JP');
  // 消せる人：伝道者と、「使うのをやめる」にした人（区域係だった人も）。使っている区域係と自分は消さない（サーバーの wipeTest_ と同じ）
  const pubs = () => D().users.filter(u => (u.role !== 'admin' || u.inactive) && u.id !== me().id);
  function counts() {
    const d = D();
    const len = a => (Array.isArray(a) ? a.length : 0);
    const keys = o => (o && typeof o === 'object' ? Object.keys(o).length : 0);
    const vs = Array.isArray(d.visits) ? d.visits : [], old = Date.now() - 30 * 864e5;
    const sync = vs.filter(isSync);
    return {
      visits: vs.length,
      visitsSync: sync.length,
      visitsSyncOld: sync.filter(v => Date.parse(v.at) < old).length, // 30日より前（シートの整理で消えていれば、消すと戻らない。目安）
      visitsApp: vs.length - sync.length,
      lent: d.territories.filter(t => t.holder).length,
      returns: len(d.returns),
      cards: len(d.awayCards) + len(d.requests) + len(d.holds) + len(d.schedules),
      follows: keys(d.follows) + keys(d.released),
      s13: len(d.s13)
    };
  }
  const kindCount = (k, c) => k === 'visits' ? (c.visitsSync ? `アプリで入れた記録 ${nf(c.visitsApp)}件・外の一覧から同期した記録 ${nf(c.visitsSync)}件` : `${nf(c.visits)}件`)
    : k === 'lend' ? `貸出中 ${nf(c.lent)}区域・返却 ${nf(c.returns)}件`
    : `${nf(c[k])}件`;
  const targets = () => (!W.pub ? [] : W.mode === 'all' ? pubs() : pubs().filter(u => W.pick.has(u.id)));

  function renderWipe() {
    const el = document.getElementById('adWipe'); if (!el) return;
    if (!isAdmin()) { el.innerHTML = ''; return; }
    el.innerHTML = `<div class="setrow"><span>テストの記録をまとめて消す<br><small class="hint">使い始める前に、ためしに入れた訪問記録・貸し出し・返却の記録などを全部消します。区域の線・家・尊重の印・決まりは残ります。${LIVE ? '消す前にスプレッドシートを自動でバックアップします。' : ''}</small></span>
      <div class="actions"><button type="button" class="btn small danger" data-wipe>消すものをえらぶ…</button></div></div>`;
    const b = el.querySelector('[data-wipe]');
    if (b) b.onclick = () => { W = fresh(); openPick(); };
  }

  function openPick(keep) {
    if (!isAdmin()) return;
    const c = counts();
    const row = x => `<label class="check" style="align-items:flex-start;min-height:0;padding:8px 0"><input type="checkbox" data-wk="${x.k}"${W.kinds[x.k] ? ' checked' : ''} style="flex:none;margin-top:2px">
      <span><b>${x.title}</b><br><small class="hint" style="margin-top:2px">${x.sub ? x.sub + '。' : ''}${kindCount(x.k, c)}</small></span></label>${x.k === 'visits' && W.kinds.visits && c.visitsSync ? syncRow(c) : ''}`;
    const syncRow = c => `<label class="check" style="align-items:flex-start;min-height:0;padding:4px 0 8px 36px"><input type="checkbox" data-wsync${W.syncDel ? ' checked' : ''} style="flex:none;margin-top:2px">
      <span><b>外の一覧から同期した記録も消す</b><br><small class="hint" style="margin-top:2px">ふだんは外したまま（残します）。同期した記録 ${nf(c.visitsSync)}件${c.visitsSyncOld ? `（うち30日より前 ${nf(c.visitsSyncOld)}件。シートの整理で消えた分は、消すと戻りません）` : ''}。一覧にまだある日付は、次の取り込みで入れ直されます</small></span></label>`;
    const vc = new Map();
    D().visits.forEach(v => vc.set(v.by, (vc.get(v.by) || 0) + 1));
    const nInact = pubs().filter(u => u.inactive).length;
    const ps = pubs().slice().sort((a, b) => (a.inactive ? 1 : 0) - (b.inactive ? 1 : 0) || String(a.yomi || a.name).localeCompare(String(b.yomi || b.name), 'ja'));
    const people = W.pub ? `<div class="setrow" style="display:block;border-color:var(--danger)">
        <label class="check"><input type="radio" name="wpm" data-wm="all"${W.mode === 'all' ? ' checked' : ''}><span>区域係のほかは全員<br><small class="hint" style="margin-top:2px">使っている区域係（あなたも）は残ります。${nf(ps.length)}人${nInact ? `（うち、使うのをやめた人 ${nf(nInact)}人）` : ''}</small></span></label>
        <label class="check"><input type="radio" name="wpm" data-wm="pick"${W.mode === 'pick' ? ' checked' : ''}>えらんだ人だけ</label>
        ${W.mode === 'pick' ? `<div style="padding-left:36px">${ps.length ? ps.map(u => `<label class="check" style="min-height:44px"><input type="checkbox" data-wu="${esc(u.id)}"${W.pick.has(u.id) ? ' checked' : ''}><span>${esc(u.name)} <small class="muted">${u.inactive ? '使うのをやめた人・' : ''}記録 ${nf(vc.get(u.id))}件</small></span></label>`).join('') : '<p class="muted">消せる伝道者はいません</p>'}</div>` : ''}
        <p class="hint">グループ・奉仕の曜日もいっしょに消えます。この人のスマホは、次に開いたときに使えなくなり、招待からやり直しです。</p>
      </div>` : '';
    const any = KINDS.some(x => W.kinds[x.k]) || targets().length;
    if (keep) sheetKeep = true;
    setSheet(headHtml(null, 'テストの記録を消す', '') + `
      <p>消すものに印を付けてください。会衆の全員の分が消えます。</p>
      <h3 class="sub">記録（ふつうは全部）</h3>
      ${KINDS.map(row).join('')}
      <p class="hint" style="background:var(--terr-soft);border-radius:12px;padding:10px 12px"><b>残るもの</b>：区域の線・家と集合住宅・尊重／注意／外国語の印・建物のタグ・区域の決まり・地図の設定・書き出しの履歴</p>
      <h3 class="sub">ほかにも消す（ふだんは消さない）</h3>
      <label class="check" style="align-items:flex-start;min-height:0;padding:8px 0"><input type="checkbox" data-wpub${W.pub ? ' checked' : ''} style="flex:none;margin-top:2px">
        <span><b>伝道者を削除する</b><br><small class="hint" style="margin-top:2px">テストで登録した人や、「使うのをやめる」にした人を、スプレッドシートの users からも消します</small></span></label>
      ${people}
      <button class="btn block danger" id="wpNext"${any ? '' : ' disabled'}>次へ（まだ消えません）</button>
      <button class="btn block" data-close>やめる</button>`);
    const s = document.getElementById('sheet');
    s.querySelectorAll('[data-wk]').forEach(i => { i.onchange = () => { W.kinds[i.dataset.wk] = i.checked; openPick(true); }; });
    const sy = s.querySelector('[data-wsync]'); if (sy) sy.onchange = () => { W.syncDel = sy.checked; openPick(true); };
    const p = s.querySelector('[data-wpub]'); if (p) p.onchange = () => { W.pub = p.checked; openPick(true); };
    s.querySelectorAll('[data-wm]').forEach(i => { i.onchange = () => { W.mode = i.dataset.wm; openPick(true); }; });
    s.querySelectorAll('[data-wu]').forEach(i => { i.onchange = () => { if (i.checked) W.pick.add(i.dataset.wu); else W.pick.delete(i.dataset.wu); openPick(true); }; });
    document.getElementById('wpNext').onclick = openConfirm;
  }

  function summary(n) {
    const li = [];
    if (n.visits != null) li.push(`訪問記録 ${nf(n.visits)}件${n.visitsKept ? `（外の一覧から同期した記録 ${nf(n.visitsKept)}件は残します）` : ''}`);
    if (n.lent != null || n.returns != null) li.push(`貸し出し ${nf(n.lent)}区域・返却の記録 ${nf(n.returns)}件・回り終えた日`);
    if (n.cards != null) li.push(`留守宅カード・申し込み・予定 ${nf(n.cards)}件`);
    if (n.follows != null) li.push(`再訪問の受け持ちと印 ${nf(n.follows)}件`);
    if (n.s13 != null) li.push(`S-13 の紙の記録 ${nf(n.s13)}件`);
    if (n.users != null) li.push(`伝道者 ${nf(n.users)}人`);
    return li;
  }
  function planned() {
    const c = counts(), n = {};
    if (W.kinds.visits) { const all = W.syncDel || !c.visitsSync; n.visits = all ? c.visits : c.visitsApp; if (!all) n.visitsKept = c.visitsSync; }
    if (W.kinds.lend) { n.lent = c.lent; n.returns = c.returns; }
    if (W.kinds.cards) n.cards = c.cards;
    if (W.kinds.follows) n.follows = c.follows;
    if (W.kinds.s13) n.s13 = c.s13;
    if (W.pub) n.users = targets().length;
    return n;
  }

  function openConfirm() {
    if (W.pub && W.mode === 'pick' && !targets().length) { toast('消す人をえらんでください'); return; }
    const li = summary(planned());
    if (W.pub && W.mode === 'all' && li.length) li[li.length - 1] += '（区域係のほかは全員）';
    setSheet(headHtml(null, '最後の確かめ', '') + `
      <div class="setrow" style="display:block;background:var(--ref-bg);border-color:var(--danger)">
        <b style="color:var(--danger)">次のものを、会衆の全員の分から消します。</b>
        <ul style="margin:8px 0 0;padding-left:20px">${li.map(x => `<li>${x}</li>`).join('')}</ul>
        ${W.kinds.s13 ? '' : '<p class="hint">S-13 の紙の記録は残します。</p>'}
      </div>
      ${LIVE ? `<div class="setrow" style="display:block;font-size:15px;line-height:1.6">
        <div><b>① 先にバックアップ</b>：スプレッドシートを丸ごとバックアップしてから消します。バックアップに失敗したときは、何も消しません。</div>
        <div><b>② もどしたいとき</b>：スプレッドシートのメニュー「バックアップから戻す」で、消す前の記録にもどせます。</div>
        <div><b>③ ほかの人のスマホ</b>：次に開いたとき、または通信したときに、同じように消えます。</div>
        <div><b>④ 履歴</b>：だれがいつ消したかだけを「設定の変更履歴」に残します（中身は残しません）。</div>
      </div>` : '<p class="hint">試作モードなので、このスマホの中だけで消します。</p>'}
      <label for="wpText">まちがえて押さないように、下の箱に <b>「消す」</b> と入れてください。</label>
      <input id="wpText" type="text" autocomplete="off" style="width:100%;box-sizing:border-box;min-height:52px;font-size:18px;margin:8px 0">
      <button class="btn block danger" id="wpGo" disabled>${LIVE ? 'バックアップして消す' : '消す'}</button>
      <button class="btn block" id="wpBack">もどる</button>`);
    const t = document.getElementById('wpText'), go = document.getElementById('wpGo');
    t.oninput = () => { go.disabled = t.value.trim() !== '消す'; };
    document.getElementById('wpBack').onclick = () => openPick();
    go.onclick = () => run(t.value.trim());
  }

  let running = false;
  async function run(word) {
    if (running || word !== '消す' || !isAdmin()) return;
    // 同期した記録を残すときは visitsApp で送る（古いサーバーは知らない種類を無視するので、同期した記録まで消すことはない）
    const kinds = KINDS.filter(x => W.kinds[x.k]).map(x => x.k === 'visits' && !W.syncDel ? 'visitsApp' : x.k);
    const users = !W.pub ? null : W.mode === 'all' ? 'all' : targets().map(u => u.id);
    if (!LIVE) { const n = planned(); wipeLocal(kinds, users); done(n, ''); return; }
    running = true;
    const go = document.getElementById('wpGo');
    if (go) { go.disabled = true; go.textContent = 'バックアップして消しています…（1分ほど）'; }
    try {
      // このスマホの送れていない変更を先に送る（消したあとに、古い記録を送り直さないように）
      if (Store.queue.length) { await flush(true); }
      if (Store.queue.length) { toast('送れていない変更があります。電波のよい所で、送り終えてからもう一度押してください'); openConfirm(); return; }
      const j = await api('wipe_test', { kinds, users, confirm: word }, { timeout: 330000 });
      Store.needFull = true;
      try { await reloadAll(false); } catch (e) { /* 次に開いたときに読み直す */ }
      done(j.n || {}, j.backup || '');
    } catch (e) {
      const c = e && e.code;
      if (e && e.retry && c !== 'busy') { Store.needFull = true; reloadAll(false).catch(() => {}); } // 返事が届かなかっただけで、消し終えているかもしれない
      toast(c === 'unknown_action' || c === 'nothing' ? 'サーバーがまだ古い版です。少し待ってから、もう一度押してください'
        : c === 'backup' ? 'バックアップが作れなかったので、何も消していません。もう一度押してください'
        : c === 'busy' ? 'ほかの保存と重なりました。少し待ってから、もう一度押してください'
        : '消せませんでした。もう一度押してください（バックアップができていれば、途中まで消えていても、そこから戻せます）');
      openConfirm();
    } finally { running = false; }
  }

  /* 試作モード：このスマホの中だけで消す（サーバーの wipeTest_ と同じ項目） */
  const LEND_KEYS = ['group', 'use', 'lead', 'leadOff', 'firstDoneAt', 'firstDonePct', 'recLess', 'poolRetId', 'awayPoolAt',
    'completedAt', 'completedPct', 'returnedAt', 'roundFrom', 'lastRoundFrom', 'lastLentAt', 'lastFirstAt', 'selfTakenAt', 'selfSeen',
    'selfSeenBy', 'selfSeenAt', 'firstLow', 'paperHand', 'unLend', 'extStop'];
  const PAPER_KEYS = ['paperLentAt', 'paperDone'];
  function wipeLocal(kinds, users) {
    const d = D(), has = k => kinds.includes(k);
    const unLend = (t, paper) => { LEND_KEYS.forEach(k => delete t[k]); if (paper) PAPER_KEYS.forEach(k => delete t[k]); t.holder = null; t.lentAt = null; t.helpers = []; t.parts = []; };
    if (has('visits')) d.visits = [];
    else if (has('visitsApp')) d.visits = (d.visits || []).filter(isSync);
    if (has('lend')) { d.returns = []; d.territories.forEach(t => unLend(t, has('s13'))); }
    if (has('cards')) { d.awayCards = []; d.requests = []; d.holds = []; d.schedules = []; }
    if (has('follows')) { d.follows = {}; d.released = {}; }
    if (has('s13')) { d.s13 = []; d.territories.forEach(t => PAPER_KEYS.forEach(k => delete t[k])); }
    if (users) {
      const gone = new Set((users === 'all' ? pubs() : pubs().filter(u => users.includes(u.id))).map(u => u.id));
      if (!has('lend')) d.territories.forEach(t => { if (gone.has(t.holder)) unLend(t, false); });
      if (!has('cards')) {
        d.requests = (d.requests || []).filter(r => !gone.has(r.by));
        d.holds = (d.holds || []).filter(r => !gone.has(r.by));
        const now = new Date().toISOString();
        (d.awayCards || []).forEach(c => { if (gone.has(c.by) && !c.endedAt) c.endedAt = now; });
      }
      if (!has('follows')) Object.keys(d.follows || {}).forEach(k => { if (gone.has(d.follows[k] && d.follows[k].by)) delete d.follows[k]; });
      d.users = d.users.filter(u => !gone.has(u.id));
    }
    Store.save(); renderAll();
  }

  function done(n, backup) {
    const li = summary(n);
    setSheet(headHtml(null, '消し終わりました', '') + `
      <div class="setrow" style="display:block;font-size:16px;line-height:1.7">${li.length ? li.join('<br>') : '消すものはありませんでした'}</div>
      ${backup ? `<p class="hint" style="background:var(--terr-soft);border-radius:12px;padding:10px 12px">バックアップ：「区域マップ_バックアップ」に、消す前の分を作りました（${esc(backup)}）。もどすときは、スプレッドシートのメニュー「バックアップから戻す」。</p>` : ''}
      ${n.users ? '<p class="hint">伝道者を消したので、本番で使う人には、人のタブから招待を送ってください。</p>' : ''}
      <button class="btn block primary" data-close>設定にもどる</button>`);
    W = null;
  }

  window.renderWipe = renderWipe;
})();
