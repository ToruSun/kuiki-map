/* =========================================================
   kyohi.js  係の画面の「尊重」

   ・入口：係の画面 ＞ 区域 ＞［一覧］［状況］［尊重］［期限の地図］の「尊重」
   ・一覧：区域ごとにたたんで出す（「区域12　尊重5件」の行を押すと開く）。上に「すべて／要確認」と検索
           奉仕者が訪問で記録した尊重も、係が取り込んだ・追加した尊重も、同じ一覧に入る
           1件を押すと、くわしい画面（地図で見る・家をえらび直す・住所を直す・外す）
   ・取り込み：
       エクセル … 住所の列だけを読む（見出し「住所」など。見出しがなければ、住所らしいセルをさがす）。
                   区域番号の列か、シート名が区域番号なら、その区域にする。なければ地図の区域の線で決める。
                   住所の文字だけを国土地理院の住所検索に送り、場所を調べる。
       マイマップ … KML／KMZ のピン（場所が正確）。えらんだレイヤーのピンだけ。
                   ピンの名前・説明は、住所の形のときだけ残す（人の名前などは残さない）
       どちらも、近くに家の印が1軒だけなら、その家に自動でつなぐ（「自動」の目印。あとで確かめる）。
       迷うときは「場所だけの尊重」として地図に赤い点線の印を出し、係が地図で家をタップしてつなぐ
   ・係の追加：「＋ 地図でえらぶ」（家をタップ → 尊重。続けてえらべる。家の印がない所は、その場所に印を置く）
               「＋ 住所で追加」（住所を入れる → その場所の地図で家をタップ）
   ・要確認（自動でつないだ・場所だけ・場所が分からない）は「地図で順に確かめる」で、地図の上で1件ずつ片づけられる
   ・データ：D().dnc（キーは「家id|部屋」か「pin:…」。値の形は index.html の dncDrop の上の説明）
   ・奉仕者の画面：場所だけの尊重も地図に赤い点線の印で出る（押すと「このあたりに尊重の家があります」と住所）

   index.html：<script src="naoshi.js"></script> の次に <script src="kyohi.js"></script>
   ========================================================= */
(function () {
  'use strict';
  /* 尊重・注意の印だけを変える保存は、家（2〜3万件）を比べない速い保存にする（改善案B2。印・受け持ち・区域などは今までどおり全部を比べる） */
  const cmI = (msg, fn, onUndo) => (typeof commitIn === 'function' ? commitIn([], msg, fn, onUndo) : commit(msg, fn, onUndo));
  if (typeof Store === 'undefined' || typeof D !== 'function' || typeof isPinKey !== 'function') return;

  if (typeof CHANGELOG !== 'undefined' && !CHANGELOG.some(c => c.v === '2026.13.15')) {
    CHANGELOG.unshift({ v: '2026.13.15', items: [
      ['尊', 'アパートの一覧の備考にある部屋ごとの尊重（例：603尊）を、尊重の一覧に入れられるようになりました。建物の画面にも「尊重の部屋」と出ます']
    ] });
  }
  if (typeof CHANGELOG !== 'undefined' && !CHANGELOG.some(c => c.v === '2026.13.14')) {
    CHANGELOG.unshift({ v: '2026.13.14', items: [
      ['集', 'アパートの一覧（CSV）を、見出しの名前がちがう形（区域番号・建物タイプ・TRUE/FALSE）でも読めるようになりました']
    ] });
  }
  if (typeof CHANGELOG !== 'undefined' && !CHANGELOG.some(c => c.v === '2026.13.13')) {
    CHANGELOG.unshift({ v: '2026.13.13', items: [
      ['地', '古い一覧の住所（今はない地番・合併前の市町村名）でも、場所を調べられるようになりました']
    ] });
  }
  if (typeof CHANGELOG !== 'undefined' && !CHANGELOG.some(c => c.v === '2026.13.12')) {
    CHANGELOG.unshift({ v: '2026.13.12', items: [
      ['集', 'アパートの登録（取り込み）も、法務省の地番の地図で住所の土地を調べ、その土地の中の家に重ねるようになりました']
    ] });
  }
  if (typeof CHANGELOG !== 'undefined' && !CHANGELOG.some(c => c.v === '2026.13.11')) {
    CHANGELOG.unshift({ v: '2026.13.11', items: [
      ['地', '区域係が住所から尊重の家をさがすとき、地番の地図（法務省）がある市町村では土地まで調べるようになりました（より正確になりました）']
    ] });
  }
  if (typeof CHANGELOG !== 'undefined' && !CHANGELOG.some(c => c.v === '2026.13.10')) {
    CHANGELOG.unshift({ v: '2026.13.10', items: [
      ['尊', '区域係の画面の「区域」に「尊重」の一覧ができました（エクセルの住所・マイマップのピンから取り込めます）'],
      ['尊', '家の印とまだつながっていない尊重も、地図に赤い点線の印で出るようになりました']
    ] });
  }

  /* ---------- 見た目 ---------- */
  const css = document.createElement('style');
  css.textContent = `
  .dnc-sum{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:2px 0 10px}
  .dnc-sum button{min-height:64px;border-radius:12px;border:2px solid var(--line);background:#fff;font:inherit;color:var(--ink);display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.2;padding:4px}
  .dnc-sum button b{font-size:24px}
  .dnc-sum button span{font-size:14px;font-weight:700}
  .dnc-sum button[aria-pressed="true"]{border-color:var(--brand-ink);background:var(--terr-soft);box-shadow:inset 0 0 0 1px var(--brand-ink)}
  .dnc-sum button.chk b{color:var(--draw)}
  .dnc-sum button.chk.zero b{color:var(--ink2)}
  .dnc-add{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .dnc-add .btn{white-space:normal;line-height:1.2;padding:0 8px}
  .dnc-imp{margin:10px 0 4px;border:1px solid var(--line);border-radius:12px;background:#fff;padding:0 12px}
  .dnc-imp summary{min-height:48px;display:flex;align-items:center;font-weight:700;cursor:pointer}
  .dnc-imp .row{margin:4px 0 10px}
  .dnc-imp .btn{white-space:normal;line-height:1.2}
  .dnc-q{width:100%;min-height:50px;font-size:17px;border:2px solid var(--line);border-radius:12px;padding:0 12px;margin:10px 0 4px;background:#fff;color:var(--ink)}
  .dnc-review{width:100%;margin:6px 0 2px;border-color:var(--draw);color:var(--draw);background:#FFF7F2}
  .dncg{border:1px solid var(--line);border-radius:12px;background:#fff;margin:8px 0;overflow:hidden}
  .dncg>summary{list-style:none;display:flex;align-items:center;gap:10px;padding:8px 10px;min-height:62px;cursor:pointer}
  .dncg>summary::-webkit-details-marker{display:none}
  .dncg>summary .stamp{width:44px;height:44px;font-size:19px}
  .dncg>summary .nm{flex:1;min-width:0;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .dncg>summary .cnt{font-weight:700;white-space:nowrap}
  .dncg>summary .ck{background:#FFF1E8;color:var(--draw);border-radius:99px;padding:2px 8px;font-size:13px;font-weight:700;white-space:nowrap}
  .dncg>summary::after{content:'›';font-size:28px;line-height:1;color:var(--ink2);transition:transform .15s}
  .dncg[open]>summary::after{transform:rotate(90deg)}
  .dncg[open]>summary{border-bottom:1px solid var(--line);background:#F7FAF9}
  .dncrow{display:flex;align-items:center;gap:10px;width:100%;border:0;border-bottom:1px solid #E6ECE9;background:#fff;font:inherit;color:inherit;text-align:left;padding:10px;min-height:64px;cursor:pointer}
  .dncrow:last-child{border-bottom:0}
  .dncrow:active{background:var(--terr-soft)}
  .dncrow .pin{flex:none;width:30px;height:30px;font-size:14px;border-width:2px}
  .dncrow .tx{flex:1;min-width:0;line-height:1.35}
  .dncrow .tx b{display:block;font-size:16px;word-break:break-all}
  .dncrow .tx small{display:block;color:var(--ink2);font-size:13px}
  .dncrow .chev{font-size:26px;color:var(--ink2)}
  .dtag{display:inline-block;border-radius:6px;padding:0 6px;margin-right:4px;font-size:12px;font-weight:700;line-height:1.6}
  .dtag.auto{background:#FFF4D6;color:#6B4200}
  .dtag.pin{background:#FFF1E8;color:var(--draw)}
  .dtag.nopos{background:#FDECEC;color:#8B1A1A}
  .dnc-none{text-align:center;color:var(--ink2);padding:24px 8px}
  .pin.st-dnc.sm{width:26px;height:26px;font-size:13px;border-width:2px;box-shadow:0 0 0 1.5px var(--ref),0 1px 2px #0005}
  .pin.dncpin{border-style:dashed;border-color:#fff;box-shadow:0 0 0 2px var(--ref),0 1px 3px #0006}
  .pin.dncpin.appx{opacity:.85}
  .pin.dncpin.cur{box-shadow:0 0 0 4px var(--draw),0 1px 3px #0006}
  .dnchead{display:flex;gap:12px;align-items:flex-start;margin:6px 0 10px}
  .dnchead .pin{flex:none}
  .dnchead b{font-size:19px;word-break:break-all;display:block}
  .dnchead small{color:var(--ink2)}
  .dncmeta{margin:6px 0 10px;color:var(--ink2);font-size:15px}
  .dncmemo{background:#F1F3F5;border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin:0 0 12px}
  .dncmemo p{margin:4px 0;font-size:18px;font-weight:700}
  .dncmemo small{color:var(--ink2);font-size:14px}
  .dncbar p{margin:0;line-height:1.45}
  .dncbar .addr{font-size:17px;word-break:break-all}
  .dncbar .row .btn{flex:1 1 auto}
  .dncbar .prog{float:right;font-size:13px;color:var(--ink2);font-weight:700}
  .dncfold{margin:8px 0}
  .dncfold summary{cursor:pointer;color:var(--ink2);min-height:40px;display:flex;align-items:center}
  .dncfold ul{margin:4px 0;padding-left:20px;max-height:40vh;overflow:auto}
  .dnc-flist label.check{display:flex;gap:10px;align-items:center;min-height:52px;border-bottom:1px solid #E6ECE9}
  .dnc-unit{display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:8px;margin:10px 0}
  .dnc-unit button{min-height:56px;border-radius:12px;border:2px solid var(--ink);background:#fff;font:inherit;font-weight:700;color:var(--ink)}
  .dnc-sel{width:100%;min-height:50px;font-size:17px;border:2px solid var(--line);border-radius:12px;padding:0 10px;background:#fff;color:var(--ink)}
  .dnc-unit button:disabled{border-color:var(--ref);background:var(--ref-bg);color:#8B1A1A}
  .dx-cols{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  @media (max-width:420px){.dx-cols{grid-template-columns:1fr}}
  .dx-sample{margin:2px 0 6px;font-size:14px;word-break:break-all}
  .dx-tools{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0}
  .dx-tools .btn{flex:1 1 auto;white-space:normal;line-height:1.2}
  .dx-cnt{margin:8px 0 4px;font-size:15px}
  .dx-list{border:1px solid var(--line);border-radius:12px;background:#fff;padding:0 10px;margin:6px 0 10px}
  .dx-row{display:flex;gap:12px;align-items:flex-start;padding:10px 2px;border-bottom:1px solid #E6ECE9;min-height:56px;cursor:pointer}
  .dx-row:last-child{border-bottom:0}
  .dx-row input{flex:none;width:26px;height:26px;margin:2px 0 0;accent-color:var(--brand-ink)}
  .dx-row .tx{flex:1;min-width:0;line-height:1.35}
  .dx-row .tx b{display:block;font-size:16px;word-break:break-all}
  .dx-row .tx small{display:block;color:var(--ink2);font-size:13px;word-break:break-all}
  .dx-row.off{opacity:.55;cursor:default}
  .dx-more{margin:8px 0}
  .dx-mode{border:1px solid var(--line);border-radius:12px;background:#fff;padding:4px 12px 8px;margin:10px 0}
  .dx-mode legend{font-weight:700;padding:0 4px}
  .dx-mode label.check{align-items:flex-start;padding:8px 0;border-bottom:1px solid #E6ECE9}
  .dx-mode label.check:last-child{border-bottom:0}
  .dx-mode input{flex:none;width:24px;height:24px;margin-top:2px;accent-color:var(--brand-ink)}
  .dx-mode b{display:block}
  .dx-mode small{display:block;color:var(--ink2);font-size:14px;line-height:1.4}
  .dx-foot{position:sticky;bottom:0;background:var(--paper);padding:6px 0 2px;box-shadow:0 -8px 10px -8px #0002}
  `;
  document.head.appendChild(css);

  const SRC = { xl: 'エクセル', kml: 'マイマップ', adm: '係が追加' };
  const now = () => new Date().toISOString();
  const ui = { q: '', filter: 'all', open: new Set(), mode: 'dnc' };

  /* =========================================================
     一覧のもとになるデータ
     ========================================================= */
  function refusedAt(k) {
    let at = '';
    visitsOf(k).forEach(v => { if (v.result === 'refused' && v.at > at) at = v.at; });
    return at;
  }
  function entryOf(k) {
    const raw = D().dnc[k];
    if (raw === undefined || isSkipV(raw)) return null; // 訪問しないは、尊重の一覧に入れない（下の「訪問しない」の一覧）
    const v = raw && typeof raw === 'object' ? raw : {};
    if (isPinKey(k)) {
      const has = v.lat != null && isFinite(v.lat);
      const tid = dncTerrOf(v);
      return { k, v, h: null, unit: '', tid, no: v.no || '', lat: has ? v.lat : null, lng: has ? v.lng : null, state: v.room ? 'room' : has ? 'pin' : 'nopos', at: v.at || '' };
    }
    const [hid, unit] = parseKey(k), h = houseById(hid);
    if (!h) return null; // 家がもう無い（ほかの端末で消えた）
    return { k, v, h, unit, tid: h.terrId || null, no: '', lat: h.lat, lng: h.lng, state: v.auto ? 'auto' : 'ok', at: v.at || refusedAt(k) };
  }
  function allEntries() {
    const out = [];
    for (const k in D().dnc) { const e = entryOf(k); if (e) out.push(e); }
    return out;
  }
  const isCheck = e => e.state !== 'ok' && e.state !== 'room'; // アパートの部屋ごとの尊重は、家とつながなくてよい
  function placeName(e) {
    if (!e.h) return '';
    const h = e.h;
    if (h.type === 'apt') return `${h.label || (h.units.length > 1 ? '集合住宅' : '建物')}　${e.unit ? unitTitle(h, e.unit) : '（建物ごと・部屋が決まっていません）'}`.trim();
    return h.label || '一戸建て';
  }
  const roomLab = r => (/\d$/.test(r) ? r + '号室' : r);
  const titleOf = e => (e.v.a || placeName(e) || '（住所の記録なし）') + (e.v.room && !(e.v.a && memoRoom(e.v.a) === normRoom(e.v.room)) ? '　' + roomLab(String(e.v.room)) : ''); // 部屋番号も出す（住所のメモの終わりと同じ番号なら出さない）
  function srcText(e) {
    const s = SRC[e.v.s] || '訪問で記録';
    return e.at ? `${s}・${fmtDay(e.at)}` : s;
  }
  function stateTag(e) {
    if (e.state === 'auto') return '<span class="dtag auto">自動でつないだ</span>';
    if (e.state === 'room') return '<span class="dtag pin">アパートの部屋</span>';
    if (e.state === 'pin') return `<span class="dtag pin">${e.v.appx ? '場所はだいたい' : '家とつながっていない'}</span>`;
    if (e.state === 'nopos') return '<span class="dtag nopos">場所が分からない</span>';
    return '';
  }
  const sortEntries = list => list.sort((a, b) => (a.v.a || placeName(a)).localeCompare(b.v.a || placeName(b), 'ja', { numeric: true }));
  /* 区域ごとにまとめる（区域番号の順。区域の分からないものは最後） */
  function groupsOf(list) {
    const g = new Map();
    list.forEach(e => {
      const key = e.tid ? 't:' + e.tid : e.no ? 'n:' + e.no : 'x';
      if (!g.has(key)) g.set(key, []);
      g.get(key).push(e);
    });
    const arr = [...g.entries()].map(([key, es]) => {
      const t = key.startsWith('t:') ? terrById(key.slice(2)) : null;
      const no = t ? t.no : key.startsWith('n:') ? key.slice(2) : '';
      return { key, t, no, name: t ? t.name : no ? '（この番号の区域の線がありません）' : '区域が分からない尊重', es: sortEntries(es) };
    });
    return arr.sort((a, b) => (a.no ? 0 : 1) - (b.no ? 0 : 1) || cmpNo(a.no, b.no));
  }
  /* 「地図で順に確かめる」の順番
     ・「とばす」を押した件は、この端末が覚えておき、次から最後に回す（「集」ができるまで待つ印などで、毎回止まらないように）
     ・near：家の画面から片づけたあとの「次へ」は、その場所から近い順 */
  const SKIP_KEY = 'kuiki_dnc_rv_skip';
  const skipped = () => { try { return new Set(JSON.parse(lsGet(SKIP_KEY) || '[]')); } catch (e) { return new Set(); } };
  const skipSave = st => { const live = [...st].filter(k => { const e = entryOf(k); return e && isCheck(e); }); lsSet(SKIP_KEY, JSON.stringify(live.slice(-500))); };
  function skipMark(k, on) { const st = skipped(); if (on) st.add(k); else st.delete(k); skipSave(st); }
  const reviewList = near => {
    let out = [];
    groupsOf(allEntries().filter(isCheck)).forEach(g => g.es.forEach(e => out.push(e)));
    if (near) out = out.map(e => [e, e.lat != null ? distM([e.lat, e.lng], near) : 1e9]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
    const sk = skipped();
    return out.filter(e => !sk.has(e.k)).concat(out.filter(e => sk.has(e.k))).map(e => e.k);
  };
  /* 家の画面などで1件片づけたあと：「次へ」で、その近くから順に確かめる（押さなければ何もしない） */
  function offerNext(near, done) {
    setTimeout(() => {
      if (pick) return; // 順に確かめている途中なら出さない
      const keys = reviewList(near).filter(k => k !== done);
      if (!keys.length || skipped().has(keys[0])) return; // 残りが、とばした件だけ
      toast(`確かめました。要確認の尊重は、あと${keys.length}件です`, null, { label: '次へ', fn: () => startReview(keys, 0) });
    }, 1900);
  }

  /* =========================================================
     係の画面 ＞ 区域 ＞ 尊重
     ========================================================= */
  function renderDncAdmin() {
    const box = $('#adDnc');
    if (!box || !isAdmin()) return;
    // 上の切りかえ：尊重／注意（！）（chui.js）
    // 訪問しない（区域係が付ける・理由なし）：新しいサーバーか、もう付いている印があるときだけ出す
    const skN = skipEntries().length, showSk = capSkip() || skN > 0;
    if (ui.mode === 'skip' && !showSk) ui.mode = 'dnc';
    // 外国語の家（gaikokugo.js）：新しいサーバーか、もう付いている家があるときだけ
    const lgN = window.langCount ? window.langCount() : 0, showLg = !!window.renderLangAdmin && (capLang() || lgN > 0);
    if (ui.mode === 'lang' && !showLg) ui.mode = 'dnc';
    const nSeg = 2 + (showSk ? 1 : 0) + (showLg ? 1 : 0);
    const seg = window.renderChuiAdmin ? `<div class="ch-seg${nSeg === 4 ? ' four' : nSeg === 3 ? ' three' : ''}" role="group" aria-label="尊重・注意・訪問しない・外国語の切りかえ">
        <button type="button" data-dncmode="dnc" aria-pressed="${ui.mode === 'dnc'}"><i class="pin st-dnc">尊</i>尊重 ${dncRefN()}</button>
        <button type="button" data-dncmode="warn" aria-pressed="${ui.mode === 'warn'}"><i class="pin st-cau">！</i>注意（！） ${window.chuiCount()}</button>
        ${showSk ? `<button type="button" data-dncmode="skip" aria-pressed="${ui.mode === 'skip'}"><i class="pin st-skip">ー</i>訪問しない（ー） ${skN}</button>` : ''}
        ${showLg ? `<button type="button" data-dncmode="lang" aria-pressed="${ui.mode === 'lang'}"><i class="pin st-new">外</i>外国語 ${lgN}</button>` : ''}</div>` : '';
    const bindSeg = () => $$('[data-dncmode]', box).forEach(b => b.onclick = () => { ui.mode = b.dataset.dncmode; renderDncAdmin(); });
    if (ui.mode === 'warn' && window.renderChuiAdmin) { box.innerHTML = seg; bindSeg(); window.renderChuiAdmin(box); return; }
    if (ui.mode === 'skip') { box.innerHTML = seg; bindSeg(); renderSkipList(box); return; }
    if (ui.mode === 'lang' && showLg) { box.innerHTML = seg; bindSeg(); window.renderLangAdmin(box); return; }
    const all = allEntries(), nCheck = all.filter(isCheck).length;
    if (ui.filter === 'check' && !nCheck) ui.filter = 'all';
    const q = ui.q.trim().normalize('NFKC').toLowerCase();
    let list = ui.filter === 'check' ? all.filter(isCheck) : all;
    const gs = groupsOf(list);
    let shown = gs;
    if (q) {
      shown = gs.map(g => {
        const hitG = String(g.no).toLowerCase() === q || String(g.name).normalize('NFKC').toLowerCase().includes(q);
        const es = hitG ? g.es : g.es.filter(e => (titleOf(e) + ' ' + placeName(e)).normalize('NFKC').toLowerCase().includes(q));
        return Object.assign({}, g, { es });
      }).filter(g => g.es.length);
    }
    const autoOpen = !!q || ui.filter === 'check' || shown.length === 1;
    const keepFocus = document.activeElement && document.activeElement.id === 'dncQ';
    box.innerHTML = seg + `
      <h2 class="sec">尊重の家</h2>
      <div class="dnc-sum" role="group" aria-label="しぼりこみ">
        <button type="button" data-dncf="all" aria-pressed="${ui.filter === 'all'}"><b>${all.length}</b><span>すべて</span></button>
        <button type="button" data-dncf="check" class="chk${nCheck ? '' : ' zero'}" aria-pressed="${ui.filter === 'check'}"${nCheck ? '' : ' disabled'}><b>${nCheck}</b><span>要確認（家とつなぐ）</span></button>
      </div>
      ${nCheck ? `<button type="button" class="btn block dnc-review" id="dncReview">地図で順に確かめる（${nCheck}件）</button>` : ''}
      <div class="dnc-add">
        <button type="button" class="btn primary" id="dncAddMap">＋ 地図でえらぶ</button>
        <button type="button" class="btn" id="dncAddAddr">＋ 住所で追加</button>
      </div>
      <details class="dnc-imp"${all.length ? '' : ' open'}><summary>エクセル・CSV・マイマップから取り込む</summary>
        <div class="row">
          <label class="btn">エクセル・CSV（住所の一覧）<input type="file" id="dncXl" accept=".xlsx,.xls,.csv,.tsv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden></label>
          <!-- iPhoneでは accept に .kml を書くとファイルを選べないことがあるため、あえて指定しない -->
          <label class="btn">マイマップ（ピン）<input type="file" id="dncKml" multiple hidden></label>
        </div>
        <p class="hint">エクセル・CSVは、ファイルを選ぶと<b>取り込む行をえらぶ画面</b>が出ます。使うのは<b>住所の列と区域番号の列だけ</b>で、名前などほかの列は保存しません。<br>
          マイマップは「KML/KMZにエクスポート」したファイル（いくつでも）を選びます。ピンを尊重・注意に分けて、確かめてから入れます（区域の線は変えません）。<br>
          今ある尊重を残して足すか、入れなおすかを、取り込む前にえらべます。</p>
      </details>
      ${all.length ? `<input type="search" class="dnc-q" id="dncQ" placeholder="住所・区域番号でさがす" value="${esc(ui.q)}" aria-label="住所・区域番号でさがす">` : ''}
      <div id="dncGroups">${!all.length
        ? '<p class="dnc-none">尊重の家はまだありません。<br>奉仕者が「尊重」と記録すると、ここに入ります。</p>'
        : !shown.length ? '<p class="dnc-none">見つかりませんでした</p>'
        : shown.map(g => groupHtml(g, autoOpen || ui.open.has(g.key))).join('')}</div>`;
    if (keepFocus) { const i = $('#dncQ'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
    bindAdmin(box);
    bindSeg();
  }
  function groupHtml(g, open) {
    const ck = g.es.filter(isCheck).length;
    const stamp = g.no ? `<span class="stamp sm${noCls(g.no)}">${esc(g.no)}</span>` : '<span class="stamp sm">？</span>';
    return `<details class="dncg" data-g="${esc(g.key)}"${open ? ' open' : ''}><summary>${stamp}<span class="nm" data-notr>${esc(g.name)}</span>
      ${ck ? `<span class="ck">要確認${ck}</span>` : ''}<span class="cnt">${g.es.length}件</span></summary>
      ${open ? rowsHtml(g.es) : ''}</details>`;
  }
  const rowsHtml = es => es.map(e => `<button type="button" class="dncrow" data-dk="${esc(e.k)}">
      <i class="pin st-dnc${isPinKey(e.k) ? ' dncpin' : ''}">尊</i>
      <span class="tx"><b data-notr>${esc(titleOf(e))}</b><small>${stateTag(e)}${e.v.a && e.h ? `<span data-notr>${esc(placeName(e))}</span>・` : ''}${esc(srcText(e))}</small></span>
      <span class="chev" aria-hidden="true">›</span></button>`).join('');

  function bindAdmin(box) {
    $$('[data-dncf]', box).forEach(b => b.onclick = () => { ui.filter = b.dataset.dncf; renderDncAdmin(); });
    const qi = $('#dncQ');
    if (qi) {
      let tm = null;
      qi.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { ui.q = qi.value; renderDncAdmin(); }, 250); };
    }
    $$('.dncg', box).forEach(d => d.addEventListener('toggle', () => {
      const key = d.dataset.g;
      if (d.open) {
        ui.open.add(key);
        if (!d.querySelector('.dncrow')) { // 開いたときに中身を作る（たくさんあっても軽いように）
          const g = groupsOf(ui.filter === 'check' ? allEntries().filter(isCheck) : allEntries()).find(x => x.key === key);
          if (g) { d.insertAdjacentHTML('beforeend', rowsHtml(g.es)); bindRows(d); }
        }
      } else ui.open.delete(key);
    }));
    bindRows(box);
    const on = (id, f) => { const el = $('#' + id); if (el) el.onclick = f; };
    on('dncAddMap', () => startAdd({}));
    on('dncAddAddr', openAddrSheet);
    on('dncReview', () => startReview(reviewList(), 0));
    const xl = $('#dncXl'); if (xl) xl.onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) readXl(f); };
    const km = $('#dncKml'); if (km) km.onchange = e => {
      const fs = [...e.target.files]; e.target.value = '';
      if (!fs.length) return;
      if (window.kmlKoushinStart) window.kmlKoushinStart(fs, 'pins'); else readKml(fs[0]); // 尊重・注意だけ（kml-koushin.js）
    };
  }
  function bindRows(root) { $$('[data-dk]', root).forEach(b => b.onclick = () => openDetail(b.dataset.dk)); }

  /* ---------- 訪問しない：区域ごとの一覧・1件の画面 ---------- */
  function skipEntries() {
    const out = [];
    for (const k in D().dnc) {
      if (!isSkipV(D().dnc[k]) || isPinKey(k)) continue;
      const [hid, unit] = parseKey(k), h = houseById(hid);
      if (h && (unit ? h.units.includes(unit) : h.type !== 'apt')) out.push({ k, v: D().dnc[k], h, unit, tid: h.terrId || null, lat: h.lat, lng: h.lng }); // もうない部屋の印は出さない
    }
    return out;
  }
  function renderSkipList(box) {
    const g = new Map();
    skipEntries().forEach(e => { const key = e.tid || 'x'; (g.get(key) || g.set(key, []).get(key)).push(e); });
    const gs = [...g.entries()].map(([key, es]) => { const t = key !== 'x' ? terrById(key) : null; return { key, t, no: t ? t.no : '', es: es.sort((a, b) => placeName(a).localeCompare(placeName(b), 'ja', { numeric: true })) }; })
      .sort((a, b) => (a.no ? 0 : 1) - (b.no ? 0 : 1) || cmpNo(a.no, b.no));
    box.insertAdjacentHTML('beforeend', `
      <h2 class="sec">訪問しない家</h2>
      <p class="hint">理由を書かない印です。地図に灰色の「ー」が出て、だれも訪問しません（区域の数にも入りません）。<br>付けるときは、家の画面の「この家を編集」（部屋は「この部屋の編集」）の「この家の印」で「訪問しない」をえらびます。</p>
      ${capSkip() ? `<label class="btn block">住所の一覧から入れる（エクセル・CSV・PDF）<input type="file" id="skXl" accept=".xlsx,.xls,.csv,.tsv,.txt,.pdf,text/csv,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden></label>
      <p class="hint">緊急連絡先の一覧などから、住所の列だけを使います（氏名・電話番号は読み込みません）。1軒ずつ地図で確かめてから付けます。</p>` : ''}
      ${!gs.length ? '<p class="dnc-none">訪問しない家はまだありません。</p>' : gs.map(x => `<details class="dncg"${gs.length === 1 || ui.open.has('sk:' + x.key) ? ' open' : ''} data-skg="${esc(x.key)}"><summary>${x.no ? `<span class="stamp sm${noCls(x.no)}">${esc(x.no)}</span>` : '<span class="stamp sm">？</span>'}
          <span class="nm" data-notr>${x.t ? esc(x.t.name) : '区域の線の外'}</span><span class="cnt">${x.es.length}件</span></summary>
          ${x.es.map(e => `<button type="button" class="dncrow" data-skk="${esc(e.k)}"><i class="pin st-skip">ー</i><span class="tx"><b data-notr>${esc(placeName(e))}</b><small><span>係が設定</span>${e.v.at ? '・' + fmtDay(e.v.at) : ''}</small></span><span class="chev" aria-hidden="true">›</span></button>`).join('')}</details>`).join('')}`);
    $$('[data-skg]', box).forEach(d => d.addEventListener('toggle', () => { const key = 'sk:' + d.dataset.skg; if (d.open) ui.open.add(key); else ui.open.delete(key); }));
    $$('[data-skk]', box).forEach(b => b.onclick = () => openSkipDetail(b.dataset.skk));
    const sx = $('#skXl'); if (sx) sx.onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) readXl(f, { skip: true }); };
  }
  function openSkipDetail(k) {
    const e = skipEntries().find(x => x.k === k);
    if (!e) { toast('この印は、もうありません'); renderDncAdmin(); return; }
    const t = e.tid ? terrById(e.tid) : null;
    setSheet(headHtml(t, '訪問しない家', t ? esc(t.name) : '') + `
      <div class="dnchead"><i class="pin st-skip">ー</i><div><b data-notr>${esc(placeName(e))}</b><small><span>係が設定</span>${e.v.at ? '・' + fmtDay(e.v.at) : ''}</small></div></div>
      <p class="hint">理由は記録していません。地図では灰色の「ー」で、だれも訪問しません。</p>
      ${e.lat != null ? '<button type="button" class="btn block" id="skMap">地図で見る</button>' : ''}
      <button type="button" class="btn block" id="skDnc"><i class="pin st-dnc" style="width:24px;height:24px;font-size:12px;display:inline-grid;vertical-align:-6px;margin-right:6px">尊</i>尊重に変える</button>
      <button type="button" class="btn block danger" id="skDel">訪問しない印を外す</button>
      <button type="button" class="btn block" data-close>閉じる</button>`);
    const on = (id, f) => { const el = $('#' + id); if (el) el.onclick = f; };
    on('skMap', () => { closeSheet(); showOnMap(e); });
    on('skDnc', async () => {
      if (!await ask('尊重に変えますか？', { title: '尊重に変えますか？', body: '地図の「ー」が「尊」になります。訪問しないことは変わりません。', ok: '尊重に変える' })) return;
      closeSheet();
      cmI('尊重に変えました', () => { if (!isSkipV(D().dnc[k])) return; D().dnc[k] = { s: 'adm', at: now(), lat: e.h.lat, lng: e.h.lng }; });
      renderDncAdmin();
    });
    on('skDel', async () => {
      if (!await ask('訪問しない印を外しますか？', { title: '訪問しない印を外しますか？', body: 'この家は、ふつうに訪ねる家にもどります。まちがえたときは、お知らせの「取り消す」でもどせます。', ok: '外す' })) return;
      closeSheet();
      cmI('訪問しない印を外しました', () => { if (isSkipV(D().dnc[k])) delete D().dnc[k]; });
      renderDncAdmin();
    });
  }
  window.openSkipDetail = openSkipDetail;

  /* ---------- 1件のくわしい画面 ---------- */
  function openDetail(k) {
    const e = entryOf(k);
    if (!e) { toast('この尊重は、もうありません'); renderDncAdmin(); return; }
    const t = e.tid ? terrById(e.tid) : null;
    const note = e.state === 'auto'
      ? `<div class="notice warn"><b>住所から、近くの家に自動でつなぎました。</b><br>地図で、この家で合っているか確かめてください。
          <div class="actions"><button class="btn small primary" id="ddOk">合っている</button><button class="btn small" id="ddPick">ちがう家をえらぶ</button></div></div>`
      : e.state === 'pin'
        ? `<div class="notice warn"><b>まだ家の印とつながっていません。</b><br>地図には${e.v.appx ? '住所から調べた<b>だいたいの場所</b>' : 'この場所'}に、赤い点線の尊重の印を出しています。
          <div class="actions"><button class="btn small primary" id="ddPick">地図で家をえらぶ</button></div></div>`
        : e.state === 'nopos'
          ? `<div class="notice warn"><b>住所から場所が分かりませんでした。</b><br>地図には出ていません。地図で家をえらんでください。
            <div class="actions"><button class="btn small primary" id="ddPick">地図で家をえらぶ</button></div></div>`
          : e.state === 'room' ? (() => { const bh = e.v.h ? houseById(e.v.h) : null; return bh
        ? `<div class="notice"><b><span data-notr>${esc(bh.label || '集合住宅')}</span> の <span data-notr>${esc(roomLab(String(e.v.room)))}</span> として記録しています。</b><br>建物にまだこの部屋が無いので、建物のそばに印を出しています。建物の画面にも「尊重の部屋」として出ます。<br>建物にこの部屋を入れると、その部屋の尊重になり、この印は消えます。</div><button type="button" class="btn block" id="ddPick">ちがう建物・部屋をえらぶ</button>`
        : '<p class="hint">アパートの部屋ごとの尊重です（建物のそばに印を出しています）。建物の画面にも「尊重の部屋」として出ます。</p><button type="button" class="btn block" id="ddPick">地図で建物をえらぶ</button>'; })()
          : '';
    setSheet(headHtml(t, '尊重の家', t ? esc(t.name) : e.no ? `区域${esc(e.no)}` : '') + `
      <div class="dnchead"><i class="pin st-dnc${isPinKey(k) ? ' dncpin' : ''}">尊</i><div><b data-notr>${esc(titleOf(e))}</b>${e.v.a && e.h ? `<small data-notr>${esc(placeName(e))}</small>` : ''}</div></div>
      ${note}
      ${window.dncDateOf ? (() => { const x = window.dncDateOf(k); return `<p class="dncmeta">登録日：${x ? `${esc(window.fmtRegDay(x.d))}${x.from !== 'set' ? `（${{ text: '元の文から', visit: '訪問の記録から', adm: '印を付けた日' }[x.from] || ''}）` : ''}` : 'まだありません'}　<button type="button" class="btn small" id="ddDate">登録日を直す</button></p>`; })() : ''}
      <p class="dncmeta">登録：${esc(srcText(e))}</p>
      ${e.v.o || e.v.m ? `<div class="notice dncmemo"><b>マイマップのピン（元の文）</b><p data-notr>${esc(e.v.o || e.v.m)}</p>
        ${e.v.room ? `<small>この印の部屋：<b data-notr>${esc(roomLab(String(e.v.room)))}</b>（元の文と合っているか確かめてください）</small><br>` : ''}
        <small>時間や曜日だけ控える家（例：夕方は訪問しない）なら、下の「注意（！）に変える」を押してください。</small></div>` : ''}
      <label class="field"><span>住所（メモ）</span><input type="text" id="ddA" maxlength="120" value="${esc(e.v.a || '')}" placeholder="例：${esc(CFG_AREA.addrEx)}"></label>
      <button type="button" class="btn block" id="ddSaveA" hidden>住所を保存する</button>
      ${e.lat != null ? '<button type="button" class="btn block" id="ddMap">地図で見る</button>' : ''}
      ${e.state === 'ok' ? '<button type="button" class="btn block" id="ddPick">ちがう家につなぎ直す</button>' : ''}
      <button type="button" class="btn block" id="ddCau"><i class="pin st-cau" style="width:24px;height:24px;font-size:13px;display:inline-grid;vertical-align:-6px;margin-right:6px">！</i>注意（！）に変える</button>
      <button type="button" class="btn block danger" id="ddDel">尊重を外す</button>
      <button type="button" class="btn block" data-close>閉じる</button>`);
    const ai = $('#ddA'), sv = $('#ddSaveA');
    ai.oninput = () => { sv.hidden = ai.value.trim() === (e.v.a || ''); };
    sv.onclick = () => {
      const a = ai.value.trim().slice(0, 120);
      cmI(a ? '住所を保存しました' : '住所を消しました', () => {
        const cur = D().dnc[k]; if (cur === undefined) return;
        const o = cur && typeof cur === 'object' ? Object.assign({}, cur) : {};
        if (a) o.a = a; else delete o.a;
        D().dnc[k] = Object.keys(o).length ? o : true;
      });
      openDetail(k);
    };
    const on = (id, f) => { const el = $('#' + id); if (el) el.onclick = f; };
    on('ddOk', () => { confirmAuto(k); closeSheet(); });
    on('ddPick', () => startReview([k], 0));
    on('ddMap', () => { closeSheet(); showOnMap(e); });
    on('ddDate', () => window.openDncDate(k, () => openDetail(k)));
    on('ddCau', async () => {
      if (!await ask('注意（！）に変えますか？', { title: '注意（！）に変えますか？', body: '「尊」が「！」になり、訪ねてよい家になります。注意の文は、その家を訪ねる人みんなが見ます。次の画面で文を確かめてください。', ok: '注意に変える' })) return;
      closeSheet();
      let nk = k;
      cmI('注意（！）に変えました', () => {
        const v = D().dnc[k]; if (v === undefined) return;
        const o = typeof v === 'object' && v ? v : {};
        const cm = D().caution || (D().caution = {});
        delete D().dnc[k];
        const c = { s: o.s === 'kml' ? 'kml' : 'adm', at: new Date().toISOString() };
        if (o.m) c.n = String(o.m).slice(0, 80);
        if (isPinKey(k)) { // 場所だけの尊重は、場所だけの注意にする
          ['lat', 'lng', 't', 'room', 'h'].forEach(f => { if (o[f] != null && o[f] !== '') c[f] = o[f]; });
          c.p = 1; nk = 'pin:' + uid();
        }
        cm[nk] = c;
      });
      if (window.openChuiDetail) window.openChuiDetail(nk); else renderDncAdmin();
    });
    on('ddDel', async () => {
      if (!await ask('この家の尊重を外しますか？', { title: 'この家の尊重を外しますか？', body: '地図の尊重の印も消えます。訪問の記録は残ります。まちがえたときは、お知らせの「取り消す」でもどせます。', ok: '外す' })) return;
      closeSheet();
      cmI('尊重を外しました', () => { delete D().dnc[k]; });
    });
  }
  function confirmAuto(k) {
    cmI('この家で確かめました', () => {
      const cur = D().dnc[k];
      if (cur && typeof cur === 'object') { const o = Object.assign({}, cur); delete o.auto; D().dnc[k] = o; }
    });
  }

  /* =========================================================
     地図
     ========================================================= */
  let pinLayer = null, flashLayer = null;
  function renderDncPins() {
    if (typeof map === 'undefined' || !map) return;
    if (!pinLayer) pinLayer = L.layerGroup().addTo(map);
    pinLayer.clearLayers();
    if ((mode === 'draw' && typeof drawTap !== 'undefined' && drawTap === 'line') || mode === 'sen' || mode === 'tok') return;
    if (map.getZoom() < 14) return;
    const b = map.getBounds().pad(0.2), cur = pick && pick.cur;
    /* 見やすさ（2026.13.29）：尊重は区域を回るときに要るものなので、
       ・区域がたくさん入る遠い表示では出さない（区域の数が DNC_FAR より多いとき）
       ・1つの区域が画面に入る少し手前（区域 DNC_FAR〜DNC_NEAR 個ぶん）は、小さな赤い点
       ・1つの区域が画面に収まるくらい（DNC_NEAR 個ぶん以下）からは、小さめの「尊」の印。アパートの部屋の尊重は建物の「集」の横の小さな尊 */
    const DNC_NEAR = 3, DNC_FAR = 8;
    const n = pick ? 0 : typeof terrsOnScreen === 'function' ? terrsOnScreen({ noOpen: true }) : (map.getZoom() >= 17 ? 0 : map.getZoom() >= 16 ? 5 : 99);
    if (n > DNC_FAR) return;
    if (n > DNC_NEAR) {
      const rd = (typeof dotRenderer !== 'undefined' && dotRenderer) || L.canvas({ padding: 0.3 });
      const seen = new Set();
      const dot = (lat, lng, id, sk) => {
        if (lat == null || !isFinite(lat) || !b.contains([lat, lng]) || seen.has(id)) return;
        seen.add(id);
        L.circleMarker([lat, lng], { renderer: rd, interactive: false, radius: 3.5, weight: 1, color: '#fff', fillColor: sk ? '#6B7280' : '#B91C1C', fillOpacity: 0.9, opacity: 0.9 }).addTo(pinLayer); // 訪問しないは灰色
      };
      const housesShown = typeof iconFade === 'function' && iconFade() > 0.05; // 家の印が出ているときは、家につながった尊重は家の印で分かる
      for (const k in D().dnc) {
        const v = D().dnc[k];
        if (isPinKey(k)) {
          if (!v || typeof v !== 'object') continue;
          const h = v.h ? houseById(v.h) : null;
          if (h) { if (!housesShown) dot(h.lat, h.lng, h.id); continue; }
          dot(v.lat, v.lng, k);
        } else if (!housesShown) {
          const h = houseById(parseKey(k)[0]);
          if (h) dot(h.lat, h.lng, h.id, isSkipV(v)); // 同じ家に尊重の部屋があれば、先に見た印の色（seen）
        }
      }
      return;
    }
    dncPins().forEach(([k, v]) => {
      if (!b.contains([v.lat, v.lng])) return;
      if (v.room && v.h && cur !== k && houseById(v.h)) return; // 建物の印（集）に小さな尊が出ている
      const m = L.marker([v.lat, v.lng], {
        icon: L.divIcon({ className: '', html: `<div class="pin st-dnc dncpin sm${v.appx ? ' appx' : ''}${cur === k ? ' cur' : ''}">尊</div>`, iconSize: [26, 26], iconAnchor: [13, 13] }),
        title: '尊重', zIndexOffset: 500, keyboard: false
      });
      m.on('click', e => { if (typeof moveTap === 'function' && moveTap(e)) return; pinTap(k); }); // 家の場所を直しているときは、その場所に動かす
      m.addTo(pinLayer);
    });
  }
  function pinTap(k) {
    if (pick) {
      if (pick.kind === 'review' && pick.cur === k) { toast('この印の家を、地図の家の印からタップしてください'); return; }
      toast('ここには、もう尊重の印があります');
      return;
    }
    if (isAdmin()) { openDetail(k); return; }
    const v = D().dnc[k] || {}, t = dncTerrOf(v) ? terrById(dncTerrOf(v)) : null;
    setSheet(headHtml(t, '尊重の家', '') + `
      <div class="notice refnote"><b>このあたりに、訪問を断られた家があります。</b><br>訪問しないでください。</div>
      ${v.a ? `<p>住所：<b data-notr>${esc(v.a)}</b></p>` : ''}
      ${v.room ? `<p>部屋：<b data-notr>${esc(roomLab(String(v.room)))}</b></p>` : ''}
      <p class="hint">${v.appx ? '住所から調べた、だいたいの場所に印を出しています。' : '地図の家の印とまだつながっていないため、この印で知らせています。'}</p>
      <button type="button" class="btn primary block" data-close>わかりました</button>`);
  }
  function flashAt(lat, lng) {
    if (!map) return;
    if (flashLayer) map.removeLayer(flashLayer);
    flashLayer = L.circleMarker([lat, lng], { radius: 26, color: '#C2410C', weight: 4, fill: false, interactive: false }).addTo(map);
    const fl = flashLayer;
    setTimeout(() => { if (flashLayer === fl) { map.removeLayer(fl); flashLayer = null; } }, 5000);
  }
  function goMap(lat, lng, z) {
    showView('map');
    setTimeout(() => { if (lat != null) map.setView([lat, lng], z || 19); }, 120); // 地図を初めて開いたとき、全体に合わせる動きのあとで
  }
  function showOnMap(e) {
    goMap(e.lat, e.lng, 19);
    setTimeout(() => flashAt(e.lat, e.lng), 200);
  }

  /* ---------- 地図でえらぶ（追加・つなぐ・順に確かめる） ----------
     pick = { kind: 'add', a?（住所で追加のとき）, n（追加した数） }
          | { kind: 'review', keys, i, cur（今のキー）, done（片づけた数） } */
  let pick = null, bar = null, ring = null;
  function barEl() {
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'modebar dncbar';
      bar.id = 'dncBar';
      $('#view-map').appendChild(bar);
      bar.addEventListener('click', e => { const b = e.target.closest('[data-dncb]'); if (b) barAct(b.dataset.dncb); });
    }
    return bar;
  }
  function setBar(html) { const b = barEl(); b.innerHTML = html; b.hidden = false; }
  function setRing(lat, lng, r) {
    if (ring) { map.removeLayer(ring); ring = null; }
    if (lat == null) return;
    ring = r ? L.circle([lat, lng], { radius: r, color: '#C2410C', weight: 3, dashArray: '6 6', fill: true, fillOpacity: 0.06, interactive: false }).addTo(map)
      : L.circleMarker([lat, lng], { radius: 26, color: '#C2410C', weight: 4, fill: false, interactive: false }).addTo(map);
  }
  function pickOn() {
    if (mode !== 'normal') setMode('normal');
    document.body.classList.add('focusmode');
    $('#mapTools').hidden = true;
    setTimeout(() => map && map.invalidateSize(), 30);
  }
  function dncPickEnd(silent) {
    if (!pick) return;
    const onEnd = pick.onEnd; // 取り込んだ印の一覧（shirushi.js）から始めたときは、そこへもどる
    pick = null;
    if (bar) bar.hidden = true;
    if (ring && map) { map.removeLayer(ring); ring = null; }
    if (mode === 'normal') { document.body.classList.remove('focusmode'); $('#mapTools').hidden = false; }
    if (map) { setTimeout(() => map.invalidateSize(), 30); renderDncPins(); }
    if (!silent) { if (onEnd) { showView('map'); onEnd(); } else { showView('admin'); setAdPane('dnc'); renderAdmin(); } }
  }

  /* 追加：家をタップ → 尊重。家の印がない所は、その場所に印を置く */
  function startAdd(o) {
    closeSheet();
    pick = { kind: 'add', a: o.a || '', n: 0, one: !!o.a, parcel: !!(o.polys && o.polys.length) };
    showView('map');
    pickOn();
    paintAddBar();
    if (o.lat != null) setTimeout(() => {
      if (o.polys && o.polys.length) { setParcels(o.polys); map.fitBounds(ring.getBounds(), { maxZoom: 19, paddingTopLeft: [20, 220], paddingBottomRight: [20, 40] }); }
      else { map.setView([o.lat, o.lng], o.appx ? 17 : 18); setRing(o.lat, o.lng, o.appx ? 60 : 0); }
    }, 120);
  }
  /* 地番の土地の形を、オレンジの点線で出す（住所の土地がひと目で分かるように） */
  function setParcels(polys) {
    if (ring) { map.removeLayer(ring); ring = null; }
    ring = L.featureGroup(polys.filter(r => r.length >= 3).map(r => L.polygon(r, { color: '#C2410C', weight: 3, dashArray: '6 5', fillOpacity: 0.08, interactive: false }))).addTo(map);
  }
  function paintAddBar() {
    setBar(`<p>${pick.a ? `<span class="addr" data-notr><b>${esc(pick.a)}</b></span><br>` : ''}${pick.parcel
      ? '<b>点線で囲んだ土地（住所の地番）の、尊重の家をタップしてください。</b><br><small class="muted">家の印がない所は、その場所をタップすると印だけ置けます。</small>'
      : '<b>尊重にする家をタップしてください。</b><br><small class="muted">アパートは、そのあと部屋をえらびます。家の印がない所は、その場所をタップすると印だけ置けます。</small>'}</p>
      <div class="row">${pick.n ? `<span class="muted">${pick.n}件 追加しました</span>` : ''}<button type="button" class="btn small primary" data-dncb="end">${pick.n ? 'おわって一覧へ' : 'やめる'}</button></div>`);
  }

  /* 順に確かめる：自動でつないだ家・場所だけの印・場所が分からないものを、1件ずつ */
  function startReview(keys, i, onEnd) {
    closeSheet();
    pick = { kind: 'review', keys: keys.slice(), i: i || 0, done: 0, cur: null, onEnd: onEnd || null };
    showView('map');
    pickOn();
    setTimeout(reviewShow, 120);
  }
  function reviewShow() {
    if (!pick || pick.kind !== 'review') return;
    while (pick.i < pick.keys.length) { // 消えた・もう片づいたものはとばす
      const e = entryOf(pick.keys[pick.i]);
      if (e && isCheck(e)) break;
      if (e && pick.keys.length === 1) break; // 1件だけ（つなぎ直し）のときは、片づいていても出す
      pick.i++;
    }
    if (pick.i >= pick.keys.length) {
      pick.cur = null; setRing(null);
      renderDncPins();
      setBar(`<p><b>✓ ${pick.done ? `${pick.done}件を確かめました。` : ''}${pick.keys.length > 1 ? '確かめる尊重は、もうありません。' : ''}</b></p>
        <div class="row"><button type="button" class="btn small primary" data-dncb="end">一覧にもどる</button><button type="button" class="btn small" data-dncb="stay">地図を見る</button></div>`);
      return;
    }
    const e = entryOf(pick.keys[pick.i]);
    pick.cur = e.k;
    const left = pick.keys.length - pick.i, prog = pick.keys.length > 1 ? `<span class="prog">あと${left}件</span>` : '';
    const t = e.tid ? terrById(e.tid) : null, where = t ? `区域${esc(t.no)}　` : e.no ? `区域${esc(e.no)}　` : '';
    // 次の件が別の区域なら、その区域をえらぶ（区域をえらんでいると、その区域の家の印しか出ないため）
    const tid = e.tid || (e.lat != null ? terrOf(e.lat, e.lng) : null);
    if (tid && typeof selectTerr === 'function' && typeof selTerrId === 'function' && selTerrId() !== tid) selectTerr(tid);
    let msg, btns;
    if (e.state === 'auto') {
      msg = '<b>この家で合っていますか？</b><br><small class="muted">ちがうときは、正しい家の印をタップしてください。</small>';
      btns = '<button type="button" class="btn small primary" data-dncb="ok">合っている</button>';
      setRing(e.lat, e.lng, 0);
      map.setView([e.lat, e.lng], 19);
    } else if (e.state === 'pin' || ((e.state === 'ok' || e.state === 'room') && pick.keys.length === 1)) { // 1件だけ（つなぎ直し）：部屋番号だけの尊重も、元の場所から
      msg = '<b>尊重の家の印をタップしてください。</b><br><small class="muted">' + (e.state === 'pin' && e.v.appx ? '点線の円は、住所から調べただいたいの場所です。' : '') + '家の印がないときは、その場所をタップすると印を動かせます。</small>';
      btns = '';
      setRing(e.lat, e.lng, e.v.appx ? 60 : 0);
      map.setView([e.lat, e.lng], e.v.appx ? 17 : 19);
    } else { // 場所が分からない
      msg = '<b>地図を動かして、尊重の家の印をタップしてください。</b><br><small class="muted">家の印がないときは、その場所をタップすると印を置けます。</small>';
      btns = '';
      setRing(null);
      if (t && okPoly(t.polygon)) fitTerr(t.id);
    }
    renderDncPins();
    setBar(`<p>${prog}<small class="muted">${where}</small><span class="addr" data-notr><b>${esc(titleOf(e))}</b></span><br>${msg}</p>
      <div class="row">${btns}${pick.keys.length > 1 ? '<button type="button" class="btn small" data-dncb="skip">とばす</button>' : ''}<button type="button" class="btn small" data-dncb="end">${pick.keys.length > 1 ? 'おわる' : 'やめる'}</button></div>`);
  }
  function reviewNext(didOne) {
    if (!pick) return;
    if (didOne && pick.cur) skipMark(pick.cur, false);
    if (didOne) pick.done++;
    pick.i++;
    reviewShow();
  }
  function barAct(a) {
    if (!pick) { if (bar) bar.hidden = true; return; }
    if (pick.kind === 'skipimp') { skBar(a); return; }
    if (a === 'end') { dncPickEnd(false); return; }
    if (a === 'stay') { dncPickEnd(true); return; }
    if (a === 'skip') { if (pick.cur && pick.keys.length > 1) skipMark(pick.cur, true); reviewNext(false); return; } // 次からは最後に回す
    if (a === 'ok' && pick.cur) { confirmAuto(pick.cur); reviewNext(true); }
  }

  /* 家をタップしたとき（index.html の onHouseTap から） */
  function dncPickHouse(id) {
    if (!pick) return false;
    const h = houseById(id); if (!h) return true;
    if (h.type === 'apt' && pick.kind === 'skipimp' && !h.units.length) { toast('部屋のない建物です。建物の編集で部屋を入れてから、えらんでください'); return true; }
    if (h.type === 'apt') { chooseUnit(h); return true; }
    applyHouse(h, '');
    return true;
  }
  /* 建物の名前がまだ無い「集」に尊重の部屋を記録するとき：住所のメモの、部屋番号より前を建物の名前の案にする。
     住所らしい前の部分は外す。人の名前らしい（様・さん・方）・名前らしい部分が無いときは空（係が見て入れる） */
  let bldName = null; // { hid, name }：chooseUnit で係が決めた名前（記録の保存と一緒に入れる）
  function guessBldName(a) {
    let t = nfkc(a).replace(/\s+/g, ' ').trim();
    if (!t) return '';
    t = t.replace(/[\s　]*[0-9][0-9A-Za-z]*(?:-[0-9A-Za-z]+)?\s*号室?\s*$/, '').trim();
    if (!t || /様|さん|方$|氏/.test(t)) return '';
    if (/[都道府県市区町村]|丁目|番地|[0-9]-[0-9]/.test(t)) { // 住所が前に付いている：最後の番地のあとを名前にする
      const m = t.match(/^.*(?:[0-9]+(?:丁目|番地|番|号)?|[0-9]+(?:-[0-9]+)+)[\s　,、・]*(.*)$/);
      t = m ? m[1].trim() : '';
      if (/[都道府県市区町村]|丁目|番地/.test(t)) t = t.split(' ').pop();
    }
    t = t.replace(/^[\s　,、・\-]+|[\s　,、・\-]+$/g, '');
    if (t.length < 2 || t.length > 30 || /^[0-9\-]+$/.test(t)) return '';
    return t;
  }
  /* 建物（h）の尊重を保存する：係が決めた建物の名前があれば、同じ保存で入れる（名前の無い建物だけ） */
  function cmB(h, msg, fn) {
    const nm = bldName && bldName.hid === h.id ? bldName.name : '';
    bldName = null;
    const go = () => { fn(); if (nm && !h.label) h.label = nm; };
    const m2 = nm && !h.label ? `${msg}。建物の名前を「${nm}」にしました` : msg;
    return typeof commitIn === 'function' ? commitIn([h.id], m2, go) : commit(m2, go);
  }
  function chooseUnit(h) {
    const skip = pick && pick.kind === 'skipimp', none = !h.units.length;
    const keepW = !!(pick && pick.kind === 'review' && pick.cur === K(h.id, '')); // 建物ごと尊重（一戸建てだったときの印）から部屋をえらぶとき
    const cv = pick && pick.cur ? D().dnc[pick.cur] : null;
    const guess = (cv && typeof cv === 'object' && (cv.room || memoRoom(cv.a))) || (pick && memoRoom(pick.a)) || '';
    bldName = null;
    const nm0 = !skip && !h.label ? guessBldName((cv && typeof cv === 'object' && cv.a) || (pick && pick.a) || '') : null;
    const nameF = nm0 === null ? '' : `<label class="field"><span>建物の名前（まだ入っていません）</span><input type="text" id="duName" maxlength="30" value="${esc(nm0)}" placeholder="例：〇〇ハイツ"><small>住所のメモから入れています。ちがうときは直すか、空にしてください。住んでいる人の名前は書かないでください。</small></label>`;
    const wait = skip ? '' : `<div class="notice dncwait"><b>${none ? 'この建物には、まだ部屋が入っていません。' : '部屋がまだ無い番号のときは'}</b><br>部屋番号を入れて記録しておくと、あとで建物にその部屋を入れたとき、その部屋の尊重になります。
        <label class="field"><span>部屋番号</span><input type="text" id="duRoom" maxlength="20" inputmode="text" value="${esc(guess)}" placeholder="例：202"></label>
        <button type="button" class="btn primary block" id="duWait">この部屋番号で記録する</button></div>`;
    setSheet(headHtml(terrById(h.terrId), esc(h.label || '集合住宅'), skip ? '訪問しない部屋をえらんでください' : '尊重の部屋をえらんでください') + `
      ${keepW ? '<div class="notice">この建物は「建物ごと尊重」になっています（一戸建てだったときの印など）。どの部屋の尊重かをえらんでください。</div>' : ''}
      ${none ? '' : `<div class="dnc-unit">${h.units.map(u => `<button type="button" data-du="${esc(u)}"${D().dnc[K(h.id, u)] && !(pick && pick.cur === K(h.id, u)) ? ' disabled' : ''}>${esc(uName(h, u))}</button>`).join('')}</div>
      <p class="hint">赤い部屋は、もう尊重になっています。</p>`}
      ${nameF}
      ${wait}
      ${keepW ? '<button type="button" class="btn block" id="duKeep">建物ごと尊重のままにする</button>' : ''}
      <button type="button" class="btn block" data-close>やめる</button>`);
    if (keepW) $('#duKeep').onclick = () => { closeSheet(); reviewNext(false); };
    const takeName = () => { const el = $('#duName'); const v = el ? el.value.replace(/\s+/g, ' ').trim().slice(0, 30) : ''; bldName = v ? { hid: h.id, name: v } : null; };
    $$('[data-du]', $('#sheet')).forEach(b => b.onclick = () => { takeName(); closeSheet(); applyHouse(h, b.dataset.du); });
    const wb = $('#duWait');
    if (wb) wb.onclick = () => {
      const r = normRoom($('#duRoom').value).slice(0, 20);
      if (!r) { toast('部屋番号を入れてください'); return; }
      takeName();
      closeSheet();
      const u = roomUnit(h, r);
      if (u) applyHouse(h, u); else applyRoomWait(h, r);
    };
  }
  /* 部屋待ちの尊重（部屋がまだ無い集合住宅の部屋）：場所だけの尊重に room・h を付けて、建物のそばに置く。
     部屋が入ったら promoteRooms（この端末）・サーバーの dncRoomPromote_ が、普通の尊重（家id|部屋）に移す */
  function applyRoomWait(h, room) {
    const name = `${h.label || (bldName && bldName.hid === h.id && bldName.name) || '集合住宅'} ${roomLab(room)}`;
    const dup = Object.keys(D().dnc).find(k => { const v = D().dnc[k]; return isPinKey(k) && v && v.h === h.id && normRoom(v.room) === room && k !== (pick && pick.cur); });
    const put = (base, key) => {
      const o = Object.assign({}, base);
      ['auto', 'appx', 'no', 'dk', 'cid'].forEach(f => delete o[f]);
      Object.assign(o, { p: 1, room, h: h.id, lat: r6(h.lat), lng: r6(h.lng) });
      if (h.terrId) o.t = h.terrId; else delete o.t;
      D().dnc[key] = o;
    };
    if (pick.kind === 'review') {
      const from = pick.cur;
      if (!from || !D().dnc[from]) { reviewNext(false); return; }
      cmB(h, `${name}として記録しました（部屋を入れると、その部屋の尊重になります）`, () => {
        const v = D().dnc[from], o = v && typeof v === 'object' ? v : {};
        if (dup) { const d = D().dnc[dup]; if (d && typeof d === 'object' && !d.a && o.a) d.a = o.a; delete D().dnc[from]; return; } // 同じ部屋の印がもうある
        if (isPinKey(from)) put(o, from); else { delete D().dnc[from]; put(o, 'pin:' + uid()); }
      });
      reviewNext(true);
      return;
    }
    if (dup) { toast('この部屋は、もう尊重として記録しています'); return; }
    askAddr(`${esc(name)}を尊重にしますか？`, pick.a, '尊重にする', a => {
      cmB(h, `${name}として記録しました（部屋を入れると、その部屋の尊重になります）`, () => put(Object.assign({ s: 'adm', at: now() }, a ? { a } : {}), 'pin:' + uid()));
      afterAdd();
    }, terrById(h.terrId), 'この建物には、まだこの部屋がありません。建物のそばに印を置き、建物の画面に「尊重の部屋」として出します。');
  }
  function applyHouse(h, unit) {
    const k = K(h.id, unit), name = h.type === 'apt' ? `${h.label || (bldName && bldName.hid === h.id && bldName.name) || '集合住宅'} ${unitTitle(h, unit)}` : (h.label || 'この家');
    if (pick.kind === 'skipimp') { if (pick.it) skDo(h, unit); return; }
    if (pick.kind === 'review') {
      const from = pick.cur;
      if (!from || !D().dnc[from]) { reviewNext(false); return; }
      if (from === k) { if (D().dnc[k].auto) confirmAuto(k); reviewNext(true); return; }
      if (dncSkip(k)) { // 訪問しないの家・部屋：尊重には変えない（理由になりうるメモを持ちこまない・監査 HS-A6）
        cmI('この家は「訪問しない」の家なので、尊重の印は入れずに外しました', () => { delete D().dnc[from]; });
        reviewNext(true);
        return;
      }
      cmB(h, `${name}を尊重の家にしました`, () => moveTo(from, h, unit));
      reviewNext(true);
      return;
    }
    // 追加
    if (D().dnc[k]) { toast(isSkipV(D().dnc[k]) ? 'この家は「訪問しない」の家です。尊重にするときは「訪問しない」の一覧から変えてください' : 'この家は、もう尊重になっています'); return; }
    askAddr(`${esc(name)}を尊重にしますか？`, pick.a, '尊重にする', a => {
      cmB(h, `${name}を尊重にしました`, () => {
        D().dnc[k] = Object.assign({ s: 'adm', at: now(), lat: r6(h.lat), lng: r6(h.lng) }, a ? { a } : {});
        delete D().follows[k]; delete D().released[k];
      });
      afterAdd();
    }, terrById(h.terrId));
  }
  /* 尊重を、ほかの家（部屋）に移す。移す先にもう尊重があれば、住所などをまぜる */
  /* 部屋待ちの尊重を、部屋の入った建物の、その部屋の尊重に移す（commit・commitIn が保存の前に呼ぶ）。
     どの端末でも移す（電波のない所で部屋を入れても、すぐにその部屋が尊重に見えるように）。サーバーの dncRoomPromote_ も、送られてきた尊重より先に同じように移す */
  function promoteRooms() {
    const m = D().dnc || {};
    let n = 0;
    Object.keys(m).forEach(k => {
      const v = m[k];
      if (!isPinKey(k) || !v || typeof v !== 'object' || !v.room || !v.h || isSkipV(v)) return;
      const h = houseById(v.h);
      if (!h || h.type !== 'apt') return;
      const u = roomUnit(h, v.room);
      if (!u) return;
      if (isSkipV(m[K(h.id, u)])) { delete m[k]; n++; return; } // 訪問しないの部屋：そのまま（場所だけの尊重だけ消す）
      moveTo(k, h, u); n++;
    });
    // 部屋待ちの外国語（家id|~部屋番号）：その部屋に移す（中身はそのまま。その部屋にもう印があれば、部屋待ちのほうを消すだけ）
    const lg = D().langs || {};
    Object.keys(lg).forEach(k => {
      const i = k.indexOf('|');
      if (i <= 0 || k.charAt(i + 1) !== LANG_WAIT) return;
      const h = houseById(k.slice(0, i));
      if (!h || h.type !== 'apt') return;
      const u = roomUnit(h, k.slice(i + 2));
      if (!u) return;
      if (!lg[K(h.id, u)]) lg[K(h.id, u)] = lg[k];
      delete lg[k]; n++;
    });
    return n;
  }
  window.dncRoomPromote = promoteRooms;
  /* 部屋待ちの外国語：建物の画面に「外国語の部屋：202号室（スペイン語）」 */
  function langWaitRooms(h) {
    const out = [], lg = D().langs || {}, pre = h.id + '|' + LANG_WAIT;
    for (const k in lg) { const v = lg[k]; if (k.indexOf(pre) === 0 && v && v.l) out.push({ k, room: k.slice(pre.length), l: v.l }); }
    return out.sort((a, b) => a.room.localeCompare(b.room, 'ja', { numeric: true }));
  }
  window.langWaitRooms = h => (h && h.type === 'apt' ? langWaitRooms(h) : []);
  window.langWaitNote = h => { // 訪問する言語と、係の設定で訪問しない言語に分けて、目立つように出す
    if (!h || h.type !== 'apt') return '';
    const w = langWaitRooms(h);
    if (!w.length) return '';
    const lab = r => (/^[0-9\-]+$/.test(r) && /\d$/.test(r) ? r + '号室' : r);
    const nm = l => (typeof langName === 'function' ? langName(l) : '');
    const no = x => (typeof langNo === 'function' ? langNo(x.k) : false);
    const line = x => `<li style="margin:2px 0"><b style="font-size:1.1em">${esc(lab(x.room))}</b>${nm(x.l) ? `　<span style="background:#AD1457;color:#fff;border-radius:4px;padding:0 6px;font-weight:bold">${esc(nm(x.l))}</span>` : ''}</li>`;
    const go = w.filter(x => !no(x)), skip = w.filter(no);
    const adm = isAdmin() ? '<br><small>建物にまだこの部屋がありません。部屋番号を入れると、その部屋の外国語の印になります。</small>' : '';
    let out = '';
    if (go.length) out += `<div class="notice" style="border:2px solid #AD1457;border-left-width:8px;background:#FCE4EC;color:#4A0E25">
      <b style="font-size:1.1em">外国語の部屋があります</b><ul data-notr style="margin:4px 0 4px 1.2em;padding:0">${go.map(line).join('')}</ul>
      <span>${go.length > 1 ? 'それぞれの言語' : esc(nm(go[0].l) || 'その言語')}の準備をしてから訪ねてください。</span>${adm}</div>`;
    if (skip.length) out += `<div class="notice skipnote"><b>外国語の部屋（訪問しない）</b><ul data-notr style="margin:4px 0 4px 1.2em;padding:0">${skip.map(line).join('')}</ul>
      <span>区域係の設定で、この言語の部屋は区域カードでは訪問しません。</span>${go.length ? '' : adm}</div>`;
    return out;
  };
  window.dncWaitHas = h => { if (wholeDnc(h)) return true; const m = D().dnc || {}; for (const k in m) { const v = m[k]; if (isPinKey(k) && v && v.room && v.h === h.id && !isSkipV(v)) return true; } return false; }; // 建物の印（集）の小さな「尊」
  function moveTo(from, h, unit) {
    const src = D().dnc[from], k = K(h.id, unit);
    const o = src && typeof src === 'object' ? Object.assign({}, src) : {};
    PIN_ONLY.forEach(x => delete o[x]); // 場所だけの印のための項目は、家につないだら残さない
    o.lat = r6(h.lat); o.lng = r6(h.lng);
    const cur = D().dnc[k];
    D().dnc[k] = cur && typeof cur === 'object' && !isSkipV(cur) ? Object.assign({}, o, cur, { a: cur.a || o.a }) : (Object.keys(o).length ? o : true); // 訪問しないの家に移したら、尊重にする
    if (D().dnc[k] && typeof D().dnc[k] === 'object') PIN_ONLY.forEach(x => delete D().dnc[k][x]);
    if (from !== k) delete D().dnc[from];
    delete D().follows[k]; delete D().released[k];
  }

  /* 家のない場所をタップしたとき（index.html の地図のタップから） */
  function dncPickClick(ll) {
    if (!pick) return false;
    if (pick.kind === 'skipimp') { toast('訪問しないは、家の印にだけ付けられます。家の印をタップしてください'); return true; }
    if (pick.kind === 'review' && !pick.cur) return true;
    if (map.getZoom() < 17) { map.setView(ll, 18); toast('拡大しました。尊重の家の印をタップしてください'); return true; }
    const terr = terrOf(ll.lat, ll.lng), lat = Math.round(ll.lat * 1e6) / 1e6, lng = Math.round(ll.lng * 1e6) / 1e6;
    if (pick.kind === 'review') {
      const from = pick.cur, cv = D().dnc[from], isPin = isPinKey(from), move = isPin && cv && cv.lat != null;
      const q = move ? '尊重の印を、ここに動かしますか？' : 'ここに、尊重の印を置きますか？';
      ask(q, { title: q, body: '家の印がない場所です。家の印があるときは、家の印をタップしてください。', ok: move ? 'ここに動かす' : 'ここに置く', danger: false }).then(yes => {
        if (!yes || !pick) return;
        cmI('尊重の印の場所を決めました', () => {
          const src = D().dnc[from]; if (src === undefined) return;
          const o = Object.assign({}, src && typeof src === 'object' ? src : {}, { p: 1, lat, lng });
          delete o.appx; delete o.auto; delete o.no;
          if (terr) o.t = terr; else delete o.t;
          if (isPin) D().dnc[from] = o; else { delete D().dnc[from]; D().dnc['pin:' + uid()] = o; }
        });
        reviewNext(true);
      });
      return true;
    }
    askAddr('ここに尊重の印を置きますか？', pick.a, 'ここに置く', a => {
      cmI('尊重の印を置きました', () => {
        D().dnc['pin:' + uid()] = Object.assign({ p: 1, s: 'adm', at: now(), lat, lng }, terr ? { t: terr } : {}, a ? { a } : {});
      });
      afterAdd();
    }, terr ? terrById(terr) : null, '家の印がない場所です。家の印があるときは、家の印をタップしてください。');
    return true;
  }
  function afterAdd() {
    if (!pick) return;
    pick.n++;
    if (pick.one) { dncPickEnd(true); toast('尊重を追加しました。一覧は「係の画面」＞「区域」＞「尊重」で見られます'); return; }
    pick.a = ''; pick.parcel = false;
    if (ring) { map.removeLayer(ring); ring = null; }
    paintAddBar();
  }
  /* 追加の確認：住所（メモ）を入れられる */
  function askAddr(title, a, okLabel, done, t, note) {
    setSheet(headHtml(t || null, title, '') + `
      ${note ? `<p class="hint">${note}</p>` : ''}
      <label class="field"><span>住所（メモ・入れなくてもよい）</span><input type="text" id="dkA" maxlength="120" value="${esc(a || '')}" placeholder="例：${esc(CFG_AREA.addrEx)}"></label>
      <p class="hint">名前は入れないでください。</p>
      <button type="button" class="btn primary block" id="dkOk">${okLabel}</button>
      <button type="button" class="btn block" data-close>やめる</button>`);
    $('#dkOk').onclick = () => { const v = $('#dkA').value.trim().slice(0, 120); closeSheet(); done(v); };
  }

  /* ---------- 住所で追加 ---------- */
  function openAddrSheet() {
    setSheet(headHtml(null, '住所で尊重を追加', '') + `
      <label class="field"><span>住所</span><input type="text" id="daA" maxlength="120" placeholder="例：${esc(CFG_AREA.addrEx)}" autocomplete="off"></label>
      <p class="hint">住所の場所の地図を出します。尊重の家の印をタップしてください。<br>地番の地図（この端末の中で調べます）で見つからないときだけ、住所の文字を国土地理院の住所検索に送ります。</p>
      <button type="button" class="btn primary block" id="daGo">地図で家をえらぶ</button>
      <button type="button" class="btn block" id="daOnly" style="white-space:normal;line-height:1.3">住所だけ登録する<br><small>（あとで地図で家とつなぐ）</small></button>
      <button type="button" class="btn block" data-close>やめる</button>`);
    const inp = $('#daA');
    const go = async onlyAddr => {
      const a = inp.value.trim().slice(0, 120);
      if (!a) { toast('住所を入れてください'); inp.focus(); return; }
      const e = parseAddr(a, defMuni([]));
      let pos = null, cb = null;
      if (e) {
        toast('場所を調べています…');
        cb = await chibanFind(e).catch(() => null);
        if (cb) { pos = Object.assign({}, cb.pos); if (!cb.pos.exact) pos.good = false; }
        else { try { const g = await xlGeocode([e.q], () => {}); pos = xlPick(e, g.get(e.q)); } catch (err) { pos = null; } }
        const tt = $('#toast'); if (tt && !tt.querySelector('button')) tt.hidden = true;
      }
      if (onlyAddr) {
        const terr = pos ? terrOf(pos.lat, pos.lng) : null;
        closeSheet();
        cmI('尊重の住所を登録しました', () => {
          D().dnc['pin:' + uid()] = Object.assign({ p: 1, s: 'adm', at: now(), a }, pos ? { lat: r6(pos.lat), lng: r6(pos.lng) } : {}, pos && !pos.good ? { appx: 1 } : {}, terr ? { t: terr } : {});
        });
        renderDncAdmin();
        return;
      }
      if (!pos) toast('住所から場所が分かりませんでした。地図を動かして、家をさがしてください');
      startAdd(Object.assign({ a }, pos ? { lat: pos.lat, lng: pos.lng, appx: !pos.good } : {}, cb ? { polys: cb.polys } : {}));
    };
    $('#daGo').onclick = () => go(false);
    $('#daOnly').onclick = () => go(true);
    setTimeout(() => inp.focus(), 200);
  }

  /* =========================================================
     住所の読み取り（index.html のエクセル取り込みの部品を使う）
     ========================================================= */
  const r6 = n => Math.round(n * 1e6) / 1e6;
  const BLD_RE = /[ァ-ヶー]|ハイツ|荘|マンション|アパート|コーポ|団地|住宅|ビル|棟|寮|レジデンス|ハウス|メゾン|パレス|ヴィラ|コート/;
  /* 住所らしい文字か（数字と漢字がある。名前には数字がない） */
  const looksAddr = c => !!c && /\d/.test(c) && /[一-鿿]/.test(c) && c.length <= 120 && !/^\d{4}[-/年]/.test(c);
  function parseAddr(raw, muni) {
    let s = xlNorm(raw).replace(/^〒?\s*\d{3}-?\d{4}\s*/, '');
    let p = xlParseJa(s), noMuni = false;
    if (!p && muni) { p = xlParseJa(muni + stripPref(s)); noMuni = !!p; }
    if (!p || !p.nums.length) return null;
    const tail = xlSplitTail(p.rest);
    const label = tail.label && BLD_RE.test(tail.label) ? tail.label : ''; // 建物の名前だけ残す（人の名前は残さない）
    const a = `${p.muni}${p.town}${p.nums.join('-')}${label ? ' ' + label : ''}${tail.unit ? ' ' + tail.unit : ''}`;
    return { q: addrQ(p), muni: p.muni, town: p.town, nums: p.nums, unit: tail.unit, a: a.slice(0, 120), noMuni, raw: s };
  }

  /* =========================================================
     地番の地図（法務省の登記所備付地図を加工した表。chiban/ に置く。作り方は tools/moj-chiban.py）
     ・住所の「字高安123番地」→ 字高安の地番123の土地 → その土地の中の家、と調べる（国土地理院より正確）
     ・表はこの端末に読み込んで調べるので、住所の文字を外に送らない。表にない住所だけ、国土地理院に聞く
     ・住居表示の住所（〇丁目〇番〇号）は地番とちがうので使わない
     ========================================================= */
  const CB = { list: undefined, idx: {}, aza: {}, old: {} };
  const cbJson = path => fetch('chiban/' + path).then(r => { if (!r.ok) throw new Error('http ' + r.status); return r.json(); });
  async function cbIndex(muni) {
    if (CB.list === undefined) { try { CB.list = await cbJson('index.json'); } catch (e) { CB.list = null; } }
    const m = CB.list && CB.list.munis && CB.list.munis[muni];
    if (!m) return null;
    if (!CB.idx[m.code]) CB.idx[m.code] = cbJson(m.code + '/index.json').catch(() => null);
    return CB.idx[m.code];
  }
  function cbAza(code, f) {
    const key = code + '/' + f;
    if (!CB.aza[key]) {
      CB.aza[key] = cbJson(key + '.json').then(j => {
        const m = new Map();
        (j.p || []).forEach(e => {
          const cy = e[1], cx = e[2], ring = [];
          for (let i = 3; i + 1 < e.length; i += 2) ring.push([(cy + e[i]) / 1e6, (cx + e[i + 1]) / 1e6]);
          const x = { lat: cy / 1e6, lng: cx / 1e6, ring };
          (m.get(e[0]) || m.set(e[0], []).get(e[0])).push(x);
        });
        return m;
      }).catch(() => null);
    }
    return CB.aza[key];
  }
  /* 古い地番の表（chiban/<コード>/old/）：今の地図にない地番（合わさった・番号が変わった・分かれる前の番号）。年は y */
  function cbOldAza(code, f) {
    const key = code + '/old/' + f;
    if (!CB.old[key]) {
      CB.old[key] = cbJson(key + '.json').then(j => {
        const m = new Map();
        (j.p || []).forEach((e, i) => {
          const cy = e[1], cx = e[2], ring = [];
          for (let k = 3; k + 1 < e.length; k += 2) ring.push([(cy + e[k]) / 1e6, (cx + e[k + 1]) / 1e6]);
          (m.get(e[0]) || m.set(e[0], []).get(e[0])).push({ lat: cy / 1e6, lng: cx / 1e6, ring, y: (j.y || [])[i] || 0 });
        });
        return m;
      }).catch(() => null);
    }
    return CB.old[key];
  }
  /* 住所 → 地番の土地（見つからないときは null）。exact：地番がそのまま合った・old：古い地番の地図で見つかった（その年） */
  async function chibanFind(e) {
    if (!e || !e.nums || !e.nums.length) return null;
    const raw = String(e.raw || e.a || '');
    if (/\d\s*号/.test(raw) && !/番地/.test(raw)) return null; // 住居表示（〇番〇号）は地番ではない
    // 丁目のある住所は住居表示のことが多く、「3丁目5-10」の形では地番か住居番号か分からない。
    // 「番地」と書いてあるときだけ地番の地図を使い、ほかは国土地理院の住所検索（住居表示に対応）にまかせる。
    // 丁目があっても地番の地域（住居表示をしていない市町村）は、config.js の chomeChiban: true で地番の地図を使う
    const chomeChiban = !!(window.KUIKI_CONFIG && window.KUIKI_CONFIG.chomeChiban);
    if (!chomeChiban && /丁目/.test(raw + (e.town || '')) && !/番地/.test(raw)) return null;
    const idx = await cbIndex(e.muni);
    if (!idx || !idx.azas) return null;
    CB.src = '「登記所備付地図データ」（法務省）をAIGIDがGeoJSONに変換したもの（CC BY 4.0）を加工して作成'; // 出典は決まった形（データの中の、市町村名や時点の入った文は使わない）
    let town = String(e.town || '').normalize('NFKC').replace(/^(大字|字)/, ''), nums = e.nums.slice();
    if (/丁目/.test(raw) && idx.azas[town + nums[0] + '丁目']) { town = town + nums[0] + '丁目'; nums = nums.slice(1); }
    const a = idx.azas[town];
    if (!a || !nums.length) return null;
    const m = await cbAza(idx.code, a.f);
    if (!m) return null;
    const want = nums.slice(0, 2).join('-');
    let ps = m.get(want), exact = true;
    if (!ps && idx.old && idx.old[town]) { // 今の地図にない番号：古い地番の地図で、その土地があった場所をさがす
      const om = await cbOldAza(idx.code, idx.old[town].f);
      const ops = om && om.get(want);
      if (ops && ops.length) return { pos: { lat: ops[0].lat, lng: ops[0].lng, good: true, chiban: true, exact: true, old: ops[0].y || 1 }, polys: ops.map(x => x.ring), src: idx.src, asof: idx.asof };
    }
    if (!ps && nums.length >= 2) { ps = m.get(nums[0]); exact = false; } // 地図のあとに分かれた土地：もとの地番
    if (!ps && nums.length === 1) { // 「123番地」だが、地図では 123-1・123-2…に分かれている
      const kids = [];
      m.forEach((v, k) => { if (k.startsWith(nums[0] + '-')) kids.push(...v); });
      if (kids.length) { ps = kids; exact = false; }
    }
    if (!ps || !ps.length) return null;
    return { pos: { lat: ps[0].lat, lng: ps[0].lng, good: true, chiban: true, exact }, polys: ps.map(x => x.ring), src: idx.src, asof: idx.asof };
  }
  window.chibanFind = chibanFind; // index.html のエクセル取り込みでも使う
  window.chibanAddr = raw => parseAddr(raw, defMuni([])); // 住所の文字 → chibanFind に渡す形（外の一覧の位置・gaibu.js）
  /* 場所 → 地番の住所（外国語の家の一覧・gaikokugo.js）。端末の中だけで調べる。
     names：その区域の字の名前（t.aza の n）。そこから探し、なければその市町村の字を全部見る */
  const inRing = (lat, lng, r) => {
    let c = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const a = r[i], b = r[j];
      if ((a[0] > lat) !== (b[0] > lat) && lng < (b[1] - a[1]) * (lat - a[0]) / (b[0] - a[0]) + a[1]) c = !c;
    }
    return c;
  };
  async function chibanAt(lat, lng, names) {
    if (!isFinite(lat) || !isFinite(lng)) return '';
    if (CB.list === undefined) { try { CB.list = await cbJson('index.json'); } catch (e) { CB.list = null; } }
    const munis = Object.keys((CB.list && CB.list.munis) || {});
    for (const muni of munis) {
      const idx = await cbIndex(muni);
      if (!idx || !idx.azas) continue;
      const want = (names || []).map(n => String(n || '').normalize('NFKC').replace(/^(大字|字)/, '')).filter(n => idx.azas[n]);
      const order = want.concat(Object.keys(idx.azas).filter(n => !want.includes(n)));
      for (const town of order) {
        const m = await cbAza(idx.code, idx.azas[town].f);
        if (!m) continue;
        for (const [no, ps] of m) for (const x of ps) if (x.ring.length > 2 && inRing(lat, lng, x.ring)) return `${muni}${/丁目$/.test(town) ? '' : '字'}${town}${no}`;
      }
    }
    return '';
  }
  window.chibanAt = chibanAt;
  /* 土地の中にある家 */
  function housesIn(near, cb) {
    const out = [];
    near(cb.pos.lat, cb.pos.lng, 150).forEach(([h, d]) => { if (cb.polys.some(r => r.length >= 3 && inPoly(h.lat, h.lng, r))) out.push([h, d]); });
    return out;
  }
  function defMuni(list) {
    const cnt = {};
    list.forEach(e => { if (e && !e.noMuni) cnt[e.muni] = (cnt[e.muni] || 0) + 1; });
    const best = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
    return best || lsGet('kuiki_dnc_muni') || CFG_AREA.muni;
  }
  const addrKey = a => stripPref(xlNorm(a)).replace(/[\s字]/g, '');
  function haveAddr() {
    const s = new Set();
    for (const k in D().dnc) { const v = D().dnc[k]; if (v && v.a) s.add(addrKey(v.a)); }
    return s;
  }

  /* 近くの家をさがす（家が多くても速いように、地図をます目に分けておく） */
  function houseGrid() {
    const g = new Map(), cell = (la, ln) => Math.round(la * 2000) + ':' + Math.round(ln * 2000);
    D().houses.forEach(h => { const k = cell(h.lat, h.lng); (g.get(k) || g.set(k, []).get(k)).push(h); });
    return (la, ln, r) => {
      const cy = Math.round(la * 2000), cx = Math.round(ln * 2000), out = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        (g.get((cy + dy) + ':' + (cx + dx)) || []).forEach(h => { const d = xlDist([h.lat, h.lng], [la, ln]); if (d <= r) out.push([h, d]); });
      }
      return out.sort((a, b) => a[1] - b[1]);
    };
  }
  const LANG_WAIT = '~'; // 部屋待ちの外国語のキーの印（家id|~202。サーバーの LANG_WAIT と同じ）
  window.LANG_WAIT = LANG_WAIT;
  window.roomUnitOf = (h, room) => roomUnit(h, room);
  window.normRoomNo = r => normRoom(r);
  const PIN_ONLY = ['p', 'room', 'h', 't', 'appx', 'auto', 'no', 'cid', 'dk'];
  const nfkc = x => { try { return String(x == null ? '' : x).normalize('NFKC'); } catch (e) { return String(x == null ? '' : x); } };
  const normRoom = r => nfkc(r).replace(/\s+/g, '').replace(/号室?$/, '');
  const memoRoom = a => { const mm = nfkc(a).replace(/\s+/g, '').match(/([0-9][0-9A-Za-z]*(?:-[0-9A-Za-z]+)?)号室?$/); return mm ? mm[1] : ''; };
  const roomUnit = (h, room) => { const r = normRoom(room); return (r && h && h.units && h.units.find(u => normRoom(u) === r || normRoom(uName(h, u)) === r)) || ''; };
  const unitMatch = (h, unit) => h.units.find(u => u === unit || uName(h, u) === unit || String(uName(h, u)).replace(/号室?$/, '') === unit);

  /* 1件の行き先を決める：家につなぐ（自動）／場所だけ／場所が分からない */
  function placeOne(near, pos, unit, exact, cb) {
    if (cb) { // 地番の土地が分かったとき：土地の中の家だけを見る
      const inside = housesIn(near, cb);
      if (unit) {
        const apt = inside.find(([h]) => h.type === 'apt' && unitMatch(h, unit));
        if (apt) return { kind: 'house', h: apt[0], unit: unitMatch(apt[0], unit), cb: 1 };
      }
      const hs = inside.filter(([h]) => h.type !== 'apt');
      if (hs.length === 1 && !inside.some(([h]) => h.type === 'apt')) return { kind: 'house', h: hs[0][0], unit: '', cb: 1 };
      return { kind: 'pin', cb: 1 };
    }
    if (!pos) return { kind: 'nopos' };
    if (unit) {
      const apt = near(pos.lat, pos.lng, exact ? 15 : 30).find(([h]) => h.type === 'apt' && unitMatch(h, unit));
      if (apt && (exact || pos.good)) return { kind: 'house', h: apt[0], unit: unitMatch(apt[0], unit) };
    }
    if (exact || pos.good) {
      const hs = near(pos.lat, pos.lng, exact ? 10 : 15).filter(([h]) => h.type !== 'apt');
      if (hs.length === 1 || (hs.length > 1 && hs[0][1] <= 4 && hs[1][1] > (exact ? 9 : 14))) return { kind: 'house', h: hs[0][0], unit: '' };
    }
    return { kind: 'pin' };
  }

  /* =========================================================
     エクセル・CSVの取り込み（2026.13.16）
     ① ファイルを読む（CSVは文字コードを見分ける：UTF-8でなければ、エクセルで保存した Shift_JIS として読む）
     ② 取り込む行をえらぶ：住所の列・区域番号の列をえらび、文字でしぼりこんで、行ごとにチェック
        （ほかの列は、えらびやすいように画面に出すだけ。保存も送信もしない）
     ③ 同じ住所の尊重がすでにあるとき：「上書きしない（新しい住所だけ足す）」か「上書きする」をえらぶ
        上書きしても、地図で確かめて家とつないだ尊重・訪問で記録した尊重は、家とのつながりを残し、住所の書き方だけ新しくする
     ========================================================= */
  const HEAD_A = /^(住所|所在地|住所1|住所１|address|direcci[oó]n ?1?)$/i;
  const HEAD_A2 = /住所|所在地|address|direcci[oó]n/i; // 「尊重の住所」など、見出しに住所をふくむ列
  const HEAD_N = /^(区域|区域番号|区域no\.?|区域NO|番号|no\.?|territorio|zona)$/i;
  const MODE_KEY = 'kuiki_dnc_mode';
  const MAX_ROWS = 20000;   // 1つのファイルで読む行の上限（それ以上は読まない）
  const PAGE = 150;          // 行をえらぶ画面に一度に出す行の数（多くても軽いように）
  const getMode = () => (lsGet(MODE_KEY) === 'over' ? 'over' : 'add');
  const colName = i => { let s = '', n = i + 1; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  /* 家につながっていて、自動でつないだものではない尊重（係が地図で確かめた・訪問で記録した）。上書きでも家とのつながりは消さない */
  const isFirm = (k, v) => !isPinKey(k) && !(v && typeof v === 'object' && v.auto);
  /* 住所 → 今ある尊重のキー（アパートの部屋ごとの尊重は、建物の住所と同じことがあるので入れない） */
  function addrIndex() {
    const m = new Map(), d = D().dnc;
    for (const k in d) {
      const v = d[k];
      if (!v || typeof v !== 'object' || !v.a || v.room) continue;
      const key = addrKey(v.a);
      (m.get(key) || m.set(key, []).get(key)).push(k);
    }
    return m;
  }
  function modeHtml(mode) {
    return `<fieldset class="dx-mode"><legend>すでに同じ尊重があるとき</legend>
      <label class="check"><input type="radio" name="dxMode" value="add"${mode === 'add' ? ' checked' : ''}><span><b>上書きしない</b><small>今ある尊重はそのまま。新しいものだけを足します</small></span></label>
      <label class="check"><input type="radio" name="dxMode" value="over"${mode === 'over' ? ' checked' : ''}><span><b>上書きする</b><small>新しい一覧の内容（住所の書き方・区域・場所）で入れかえます。地図で確かめて家とつないだ尊重は、家とのつながりを残します</small></span></label>
    </fieldset>`;
  }
  function bindMode(root, onChange) {
    $$('input[name="dxMode"]', root).forEach(x => x.onchange = () => { if (x.checked) { lsSet(MODE_KEY, x.value); if (onChange) onChange(x.value); } });
  }

  async function fileText(file) {
    const buf = await file.arrayBuffer();
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^﻿/, ''); }
    catch (e) { return new TextDecoder('shift_jis').decode(buf); } // エクセルで「CSV」として保存したファイル
  }
  /* PDFの文字片（x, y, 幅, 高さ）→ 表の行（セルの配列）。純粋な関数（試験で直接呼ぶ）
     1. y が近い文字片を1行にする 2. 行の中で、x のすき間が大きい所でセルに分ける
     3. セルのはじまりの x を全部のページで集め、近いものを同じ列にそろえる（空のセルは ''）
     折り返された住所は、つなげない（推測しない） */
  function pdfRowsFromItems(items) {
    const its = (items || []).filter(i => i && String(i.s).trim() && isFinite(i.x) && isFinite(i.y))
      .map(i => ({ s: String(i.s), x: i.x, y: i.y, w: i.w > 0 ? i.w : String(i.s).length * (i.h > 0 ? i.h : 10), h: i.h > 0 ? i.h : 10, pg: i.pg || 0 }));
    its.sort((a, b) => a.pg - b.pg || b.y - a.y || a.x - b.x);
    const lines = [];
    its.forEach(it => {
      const L = lines[lines.length - 1];
      if (L && L.pg === it.pg && Math.abs(L.y - it.y) <= Math.max(2, L.h * 0.5)) L.its.push(it);
      else lines.push({ pg: it.pg, y: it.y, h: it.h, its: [it] });
    });
    // 列のはじまり：多くの行で同じ x からはじまる文字片（列の間が狭くても、ここでセルを分ける）
    const st = [];
    lines.forEach(L => L.its.forEach(it => st.push(it.x)));
    st.sort((a, b) => a - b);
    const grp = [];
    st.forEach(x => { const g = grp[grp.length - 1]; if (g && x - g.last <= 3) { g.n++; g.last = x; g.sum += x; } else grp.push({ n: 1, last: x, sum: x }); });
    const need = Math.max(3, Math.ceil(lines.length * 0.4));
    const colStart = grp.filter(g => g.n >= need).map(g => g.sum / g.n);
    const atCol = x => colStart.some(c => Math.abs(c - x) <= 3);
    const rows = lines.map(L => {
      L.its.sort((a, b) => a.x - b.x);
      const cells = [];
      L.its.forEach(it => {
        const c = cells[cells.length - 1]; // 列のはじまりからはじまる文字（数字だけのものはのぞく）は、前の文字とくっついていても別のセルにする
        if (c && !(atCol(it.x) && !/^[\d０-９\-ー‐－\s]+$/.test(it.s)) && it.x - c.end <= Math.max(5, it.h * 1.2)) { c.s += it.x - c.end > it.h * 0.3 ? ' ' + it.s : it.s; c.end = it.x + it.w; }
        else cells.push({ s: it.s, x: it.x, end: it.x + it.w });
      });
      return cells;
    });
    const xs = [];
    rows.forEach(r => r.forEach(c => xs.push(c.x)));
    xs.sort((a, b) => a - b);
    const cols = [];
    xs.forEach(x => { if (!cols.length || x - cols[cols.length - 1] > 8) cols.push(x); });
    const compact = cols.length > 40; // 列が多すぎるときは、そろえずにつめる
    return rows.map(r => {
      if (compact) return r.map(c => c.s.trim());
      const out = [];
      r.forEach(c => {
        let j = 0; while (j + 1 < cols.length && cols[j + 1] <= c.x + 4) j++;
        out[j] = out[j] ? out[j] + ' ' + c.s.trim() : c.s.trim();
      });
      for (let j = 0; j < out.length; j++) if (out[j] === undefined) out[j] = '';
      return out;
    });
  }
  /* 住所のあとに電話番号が続いていたら、そこから先は捨てる（訪問しないモード） */
  /* 訪問しないで画面に出す住所は、町名・番地・部屋だけ（建物名やその後ろの文字は持たない） */
  const skShort = e => `${e.muni}${e.town}${e.nums.join('-')}${/^[0-9０-９\-ー]{1,8}(号室?)?$/.test(e.unit || '') ? ' ' + e.unit.replace(/号室?$/, '') + '号室' : ''}`;
  const skCutRaw = t => String(t || '').replace(/\(?(?:098\d?\)?[-ー‐－ ]?\d{3,4}[-ー‐－ ]\d{4}|0[5789]0\)?[-ー‐－ ]?\d{4}[-ー‐－ ]\d{4}|0120[-ー‐－ ]\d{2,3}[-ー‐－ ]\d{3,4}).*$/, '').trim(); // 電話の形（番地の「1098-12-345」は切らない）
  const PDF_MAX_PAGES = 100;
  async function readPdfRows(file) {
    await loadScript(LIB.pdf);
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = LIB.pdfWorker;
    const doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise; // CVE-2024-4367 の回避策（点検①S4）
    const items = [];
    let pages = 0, cut = false;
    try {
      cut = doc.numPages > PDF_MAX_PAGES;
      for (let p = 1; p <= Math.min(doc.numPages, PDF_MAX_PAGES); p++) {
        const page = await doc.getPage(p);
        const tc = await page.getTextContent();
        tc.items.forEach(i => { if (i.str && i.str.trim()) items.push({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: i.height || Math.abs(i.transform[3]) || 10, pg: p }); });
        pages++;
      }
    } finally { try { doc.destroy(); } catch (e) { /* 何もしない */ } }
    return { rows: pdfRowsFromItems(items), pages, cut, chars: items.length };
  }
  /* opts.skip：「訪問しない」を入れるための読み取り（住所以外の列は使わない・見せない） */
  async function readXl(file, opts) {
    opts = opts || {};
    const sheets = [];
    let cut = false;
    const addSheet = (n, data0, state) => {
      if (state.total >= MAX_ROWS) { cut = true; return; }
      let data = data0.filter(r => Array.isArray(r) && r.some(c => xlNorm(c)));
      if (!data.length) return;
      const tm = /^\s*\(([^)]+)\)/.exec(n), sno = normNo(tm ? tm[1] : n);
      const sheetNo = NO_RE.test(sno) && D().territories.some(t => t.no === sno) ? sno : '';
      const top = data.slice(0, 10).map(r => r.map(xlNorm));
      let hi = top.findIndex(r => r.some(c => HEAD_A.test(c)));
      if (hi < 0) hi = top.findIndex(r => r.some(c => HEAD_A2.test(c) && !looksAddr(c)));
      // 見出しの名前に「住所」がなくても、1行目が文字だけで、下の行に住所がある形なら、1行目を見出しにする
      if (hi < 0 && !state.skip && top.length > 1 && !top[0].some(looksAddr) && top[0].every(c => !c || !/^\d+$/.test(c)) && top.slice(1, 6).some(r => r.some(looksAddr))) hi = 0;
      const head = hi >= 0 ? top[hi] : [];
      let rows = data.slice(hi + 1);
      if (state.pdf && head.length) { const hs = head.join('|'); rows = rows.filter(r => r.map(xlNorm).join('|') !== hs); } // ページごとにくり返される見出し行
      if (state.total + rows.length > MAX_ROWS) { rows = rows.slice(0, MAX_ROWS - state.total); cut = true; }
      state.total += rows.length;
      sheets.push({ name: n, sheetNo, head, rows: rows.map(r => r.map(xlNorm)) });
    };
    try {
      toast('ファイルを読んでいます…');
      const isPdf = /\.pdf$/i.test(file.name || '') || file.type === 'application/pdf';
      if (isPdf) {
        if (!opts.skip) { infoSheet('PDFは、ここでは読めません', 'エクセル（.xlsx）かCSVのファイルを選んでください。'); return; }
        const r = await readPdfRows(file);
        if (!r.chars) { infoSheet('PDFの文字が読めませんでした', 'このPDFは、写真（画像）のようです。文字を選べるPDFか、エクセル・CSVのファイルを選んでください。'); return; }
        if (r.cut) toast(`ページが多いので、はじめの ${PDF_MAX_PAGES}ページだけを読みました`);
        addSheet('PDF', r.rows, { total: 0, pdf: true, skip: !!opts.skip });
      } else {
        await loadScript(LIB.xlsx);
        const isText = /\.(csv|tsv|txt)$/i.test(file.name || '') || /^text\//.test(file.type || '');
        // CSVは文字のまま読む（「01」「53-1」の区域番号が数字や日付に変わらないように）
        const wb = isText
          ? window.XLSX.read(await fileText(file), { type: 'string', raw: true })
          : window.XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
        const state = { total: 0, skip: !!opts.skip };
        wb.SheetNames.forEach(n => addSheet(n, window.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' }), state));
      }
    } catch (e) {
      infoSheet('ファイルを読み込めませんでした', opts.skip ? 'エクセル（.xlsx）・CSV・PDF（文字を選べるもの）のファイルを選んでください。はじめて使うときは、インターネットにつながっている必要があります。' : 'エクセル（.xlsx）かCSVのファイルを選んでください。はじめて使うときは、インターネットにつながっている必要があります。');
      return;
    }
    const rows = [];
    sheets.forEach((s, si) => s.rows.forEach(cells => rows.push({ si, cells })));
    if (!rows.length) {
      infoSheet('住所が見つかりませんでした', 'ファイルの中に、読める行がありませんでした。<br>「住所」という見出しの列に、住所を入れてください（例：' + esc(CFG_AREA.addrEx) + '）。');
      return;
    }
    if (cut) toast(`行が多いので、はじめの ${MAX_ROWS.toLocaleString()}行だけを読みました`);
    pickRows({ sheets, rows, fileName: file.name || '', skip: !!opts.skip });
  }

  /* ---------- 取り込む行をえらぶ ---------- */
  function pickRows(S) {
    const SK = !!S.skip; // 「訪問しない」を入れるモード：住所の列だけを使い、ほかの列は見せない・検索に使わない
    const width = Math.min(40, S.rows.reduce((m, r) => Math.max(m, r.cells.length), 0));
    const head0 = (S.sheets.find(s => s.head.length) || { head: [] }).head;
    const findCol = re => head0.findIndex(h => re.test(h));
    let ai = findCol(HEAD_A); if (ai < 0) ai = head0.findIndex(h => HEAD_A2.test(h));
    const ni = findCol(HEAD_N);
    const st = {
      a: ai >= 0 ? { i: ai, name: head0[ai] } : { i: -1 },   // i: -1 は「住所らしいセルを自動でさがす」
      n: ni >= 0 ? { i: ni, name: head0[ni] } : { i: -1 },   // i: -1 は「なし（シート名か地図の線で決める）」
      q: '', limit: PAGE, mode: getMode(), sel: new Set(), note: ''
    };
    // 列の場所はシートごとにちがうことがあるので、見出しの名前で合わせる（名前がないときは左からの位置）
    const colOf = (s, ch) => { if (ch.i < 0) return -1; if (ch.name && s.head.length) { const j = s.head.indexOf(ch.name); if (j >= 0) return j; } return ch.i; };
    const colLabel = i => `${colName(i)}列${head0[i] ? `「${head0[i]}」` : ''}`;
    const sampleOf = i => { const r = S.rows.find(x => x.cells[i]); return r ? r.cells[i] : ''; };

    function compute() {
      const probe = [];
      S.rows.forEach(r => {
        const s = S.sheets[r.si], ac = colOf(s, st.a), nc = colOf(s, st.n);
        r.ac = ac >= 0 ? ac : r.cells.findIndex(looksAddr);
        r.raw = r.ac >= 0 ? (SK ? skCutRaw(r.cells[r.ac]) : r.cells[r.ac]) || '' : '';
        r.nc = nc;
        const no = nc >= 0 ? normNo(r.cells[nc]) : s.sheetNo;
        r.no = NO_RE.test(no) ? no : '';
        const p = r.raw ? parseAddr(r.raw, '') : null; if (p) probe.push(p);
        if (!SK && r.txt === undefined) r.txt = r.cells.join(' ').normalize('NFKC').toLowerCase();
      });
      const muni = defMuni(probe), have = addrIndex();
      S.muni = muni;
      S.rows.forEach(r => {
        const e = r.raw ? parseAddr(r.raw, muni) : null;
        r.ok = !!e; r.a = e ? (SK ? skShort(e) : e.a) : '';
        r.have = !SK && !!(e && have.has(addrKey(e.a)));
        if (SK) r.txt = r.a.normalize('NFKC').toLowerCase(); // 検索も住所の文字だけ
      });
    }
    /* はじめのえらび方：住所以外の列に「尊」をふくむ行と、ふくまない行がまざっていれば、「尊」の行だけをえらんでおく */
    function firstSelect() {
      st.sel.clear();
      if (SK) { S.rows.forEach((r, i) => { if (r.ok) st.sel.add(i); }); st.note = ''; return; }
      const okRows = S.rows.map((r, i) => [r, i]).filter(([r]) => r.ok);
      const hit = okRows.filter(([r]) => r.cells.some((c, j) => j !== r.ac && /拒/.test(c)));
      if (hit.length && hit.length < okRows.length) {
        st.q = '拒';
        hit.forEach(([, i]) => st.sel.add(i));
        st.note = `「拒」と書かれた行だけを、先にえらんでおきました（${hit.length}行）。ちがうときは、しぼりこみの文字を消して、えらび直してください。`;
      } else {
        okRows.forEach(([, i]) => st.sel.add(i));
        st.note = '';
      }
    }
    const shownIdx = () => {
      const q = st.q.trim().normalize('NFKC').toLowerCase(), out = [];
      S.rows.forEach((r, i) => { if (SK && !r.ok) return; if (!q || r.txt.includes(q)) out.push(i); }); // 訪問しないモードは、住所が読めた行だけを出す
      return out;
    };
    const tagsOf = r => SK ? '' : !r.ok ? '<span class="dtag nopos">住所が読めません</span>'
      : r.have ? (st.mode === 'over' ? '<span class="dtag auto">登録ずみ → 上書き</span>' : '<span class="dtag pin">登録ずみ → 入れない</span>') : '';
    function rowHtml(r, i) {
      const others = SK ? '' : r.cells.filter((c, j) => c && j !== r.ac && j !== r.nc).join('・'); // 住所と区域番号は上に出すので、ほかの列だけ（訪問しないモードでは出さない）
      const sh = S.sheets.length > 1 ? `<span data-notr>${esc(S.sheets[r.si].name)}</span>・` : '';
      return `<label class="dx-row${r.ok ? '' : ' off'}"><input type="checkbox" data-xr="${i}"${st.sel.has(i) && r.ok ? ' checked' : ''}${r.ok ? '' : ' disabled'}>
        <span class="tx"><b data-notr>${esc(r.ok ? r.a : r.raw || '（住所の列が空です）')}</b>
        <small>${tagsOf(r)}${!SK && r.no ? `区域${esc(r.no)}・` : ''}${SK ? '' : sh}<span data-notr>${esc(others.length > 70 ? others.slice(0, 70) + '…' : others)}</span></small></span></label>`;
    }
    const counts = () => {
      let n = 0, nNew = 0, nHave = 0;
      st.sel.forEach(i => { const r = S.rows[i]; if (!r.ok) return; n++; if (r.have) nHave++; else nNew++; });
      return { n, nNew, nHave, go: st.mode === 'over' ? n : nNew };
    };
    function paintList() {
      const idx = shownIdx(), list = $('#dxList');
      if (!list) return;
      list.innerHTML = idx.length
        ? idx.slice(0, st.limit).map(i => rowHtml(S.rows[i], i)).join('') +
          (idx.length > st.limit ? `<button type="button" class="btn block dx-more" id="dxMore">さらに表示（のこり ${idx.length - st.limit}行）</button>` : '')
        : '<p class="dnc-none">この文字をふくむ行はありません</p>';
      $$('[data-xr]', list).forEach(x => x.onchange = () => { const i = Number(x.dataset.xr); if (x.checked) st.sel.add(i); else st.sel.delete(i); paintCount(); });
      const more = $('#dxMore'); if (more) more.onclick = () => { st.limit += PAGE; paintList(); };
      paintCount(idx.length);
    }
    function paintCount(nShown) {
      const c = counts(), el = $('#dxCnt'), go = $('#dxNext');
      if (nShown === undefined) nShown = shownIdx().length;
      if (el) el.innerHTML = SK ? `えらんだ住所 ${c.n}件（表示中 ${nShown}件／住所が読めた ${S.rows.filter(r => r.ok).length}件）${S.rows.some(r => !r.ok) ? `<br><small class="muted">住所のない行 ${S.rows.filter(r => !r.ok).length}行は使いません</small>` : ''}` : `えらんだ行 <b>${c.n}</b>（表示中 ${nShown}行／ぜんぶ ${S.rows.length}行）` +
        (c.nHave ? `<br>うち登録ずみの住所 ${c.nHave}件は、${st.mode === 'over' ? '<b>上書きします</b>' : '<b>入れません</b>'}` : '');
      if (go) { go.disabled = !c.go; go.textContent = c.go ? `えらんだ ${c.go}件で次へ` : (c.n ? '新しく入れる住所がありません' : '行をえらんでください'); }
    }
    function paint() {
      const opts = [];
      for (let i = 0; i < width; i++) opts.push(i);
      setSheet(headHtml(null, SK ? '訪問しない家の住所をえらぶ' : '取り込む行をえらぶ', esc(S.fileName)) + `
        ${SK ? '<p class="hint">使うのは住所の列だけです。氏名や電話番号などのほかの列は、画面に出さず、保存も送信もしません。住所の文字も、この端末の中だけで使い、保存しません。</p>' : '<p class="hint">住所の列と区域番号の列だけを使います。ほかの列は、えらびやすいように画面に出すだけで、<b>保存も送信もしません</b>。</p>'}
        <div class="dx-cols">
          <label class="field"><span>住所の列</span><select class="dnc-sel" id="dxA">
            <option value="-1"${st.a.i < 0 ? ' selected' : ''}>自動（住所らしいセル）</option>
            ${opts.map(i => `<option value="${i}"${st.a.i === i ? ' selected' : ''}>${esc(colLabel(i))}</option>`).join('')}</select></label>
          ${SK ? '' : `<label class="field"><span>区域番号の列</span><select class="dnc-sel" id="dxN">
            <option value="-1"${st.n.i < 0 ? ' selected' : ''}>${S.sheets.some(s => s.sheetNo) ? 'なし（シート名で決める）' : 'なし（地図の区域の線で決める）'}</option>
            ${opts.map(i => `<option value="${i}"${st.n.i === i ? ' selected' : ''}>${esc(colLabel(i))}</option>`).join('')}</select></label>`}
        </div>
        ${st.a.i >= 0 && sampleOf(st.a.i) ? `<p class="muted dx-sample">住所の列の例：<span data-notr>${esc(sampleOf(st.a.i).slice(0, 60))}</span></p>` : ''}
        ${st.note ? `<div class="notice info">${esc(st.note)}</div>` : ''}
        ${SK && !S.rows.some(r => r.ok) ? '<div class="notice warn"><b>住所が読めませんでした。</b><br>「住所の列」をえらび直してください。PDFで読めないときは、エクセルかCSVのファイルでためしてください。</div>' : ''}
        <input type="search" class="dnc-q" id="dxQ" placeholder="${SK ? '住所の文字でしぼりこむ（例：' + esc(String(CFG_AREA.addrEx).replace(/^.*?[市町村]/, '').replace(/^(大字|字)/, '').replace(/[\d\-丁目番地号].*$/, '') || '町名') + '）' : 'この文字をふくむ行だけ表示（例：尊重）'}" value="${esc(st.q)}" aria-label="しぼりこむ文字">
        <div class="dx-tools">
          <button type="button" class="btn small" id="dxAll">表示中をすべてえらぶ</button>
          <button type="button" class="btn small" id="dxNone">表示中を外す</button>
          <button type="button" class="btn small" id="dxOnly">表示中の行だけにする</button>
        </div>
        <p class="dx-cnt" id="dxCnt"></p>
        <div class="dx-list" id="dxList"></div>
        ${SK ? '' : modeHtml(st.mode)}
        <div class="dx-foot">
          <button type="button" class="btn primary block" id="dxNext">次へ</button>
          <button type="button" class="btn block" data-close>やめる</button>
        </div>`);
      const setCol = (key, v) => { const i = Number(v); st[key] = i >= 0 ? { i, name: head0[i] || '' } : { i: -1 }; };
      $('#dxA').onchange = e => { setCol('a', e.target.value); compute(); firstSelect(); st.limit = PAGE; sheetKeep = true; paint(); };
      if ($('#dxN')) $('#dxN').onchange = e => { setCol('n', e.target.value); compute(); paintList(); };
      let tm = null;
      $('#dxQ').oninput = e => { clearTimeout(tm); tm = setTimeout(() => { st.q = e.target.value; st.limit = PAGE; paintList(); }, 250); };
      $('#dxAll').onclick = () => { shownIdx().forEach(i => { if (S.rows[i].ok) st.sel.add(i); }); paintList(); };
      $('#dxNone').onclick = () => { shownIdx().forEach(i => st.sel.delete(i)); paintList(); };
      $('#dxOnly').onclick = () => { const s = new Set(shownIdx()); [...st.sel].forEach(i => { if (!s.has(i)) st.sel.delete(i); }); paintList(); };
      if (!SK) bindMode($('#sheet'), m => { st.mode = m; paintList(); });
      $('#dxNext').onclick = () => {
        const pick = [];
        S.rows.forEach((r, i) => { if (st.sel.has(i) && r.ok && (SK || st.mode === 'over' || !r.have)) pick.push({ raw: r.raw, no: SK ? '' : r.no }); });
        if (!pick.length) return;
        if (SK) { // 住所以外の中身は、ここで捨てる（あとの画面には住所の文字だけを渡す）
          const fn = S.fileName, mu = S.muni;
          S.rows.forEach(r => { r.cells = []; r.txt = ''; r.raw = ''; r.a = ''; }); S.sheets.forEach(x => { x.rows = []; x.head = []; });
          skConfirm(pick, fn, mu);
          return;
        }
        xlConfirm(pick, S.fileName, S.muni, st.mode);
      };
      paintList();
    }
    compute(); firstSelect(); paint();
  }

  function xlPrepare(rows, muni, mode) {
    const have = addrIndex(), seen = new Set(), ok = [], bad = [];
    let dup = 0, exist = 0;
    rows.forEach(r => {
      const e = parseAddr(r.raw, muni);
      if (!e) { bad.push(r.raw); return; }
      const key = addrKey(e.a);
      if (have.has(key)) { exist++; if (mode !== 'over') return; }
      if (seen.has(key)) { dup++; return; }
      seen.add(key);
      ok.push(Object.assign(e, { no: r.no }));
    });
    return { ok, bad, dup, exist };
  }
  function xlConfirm(rows, fileName, muniSel, mode) {
    mode = mode === 'over' ? 'over' : 'add';
    const probe = rows.map(r => parseAddr(r.raw, '')).filter(Boolean);
    const muni = muniSel || defMuni(probe);
    const P = xlPrepare(rows, muni, mode), noMuni = P.ok.filter(e => e.noMuni).length;
    const withNo = P.ok.filter(e => e.no).length;
    setSheet(headHtml(null, 'エクセル・CSVから尊重の住所を取り込む', esc(fileName)) + `
      <div class="notice info">取り込む住所は <b>${P.ok.length}件</b> です。${withNo ? `<br>（うち区域番号つき ${withNo}件）` : ''}
        ${P.exist ? (mode === 'over' ? `<br>すでに登録されている住所 ${P.exist}件は、<b>新しい内容で上書きします</b>。` : `<br>すでに登録されている住所 ${P.exist}件は入れません。`) : ''}${P.dup ? `<br>同じ住所の重なり ${P.dup}件は1件にまとめます。` : ''}</div>
      <p class="hint">「場所を調べる」を押すと、まず<b>地番の地図</b>（法務省の地図をもとにした表。この端末の中で調べます）で土地を調べます。見つからない住所だけ、住所の文字を国土地理院の住所検索に送ります。</p>
      ${noMuni ? `<label class="field"><span>市町村が書いていない住所（${noMuni}件）の市町村</span><select id="dxMuni" class="dnc-sel">${XL_MUNI_LIST.slice().sort().map(m => `<option${m === muni ? ' selected' : ''}>${m}</option>`).join('')}</select></label>` : ''}
      ${P.bad.length ? `<details class="dncfold"><summary>読めなかった住所（${P.bad.length}件）</summary><p class="hint">番地のない住所などです。「＋ 住所で追加」で1件ずつ入れられます。</p><ul>${P.bad.slice(0, 200).map(x => `<li data-notr>${esc(x)}</li>`).join('')}</ul></details>` : ''}
      <button type="button" class="btn primary block" id="dxGo"${P.ok.length ? '' : ' disabled'}>場所を調べる（${P.ok.length}件）</button>
      <button type="button" class="btn block" data-close>やめる</button>`);
    const ms = $('#dxMuni');
    if (ms) ms.onchange = () => { lsSet('kuiki_dnc_muni', ms.value); xlConfirm(rows, fileName, ms.value, mode); };
    $('#dxGo').onclick = () => xlLocateAll(P.ok, fileName, mode);
  }
  async function xlLocateAll(list, fileName, mode, opts) {
    opts = opts || {};
    setSheet(headHtml(null, '住所から場所を調べています', esc(fileName)) + `<p class="hint">住所 ${list.length}件。しばらくお待ちください（この画面を閉じないでください）。</p>
      <div class="bar"><i id="dxBar" style="width:0%"></i></div><p class="muted" id="dxCnt">地番の地図で調べています…</p>`);
    const cbs = new Map();
    for (const e of list) { const r = await chibanFind(e).catch(() => null); if (r) cbs.set(e, r); } // 同じ字の表は1回だけ読む
    const unfound = list.filter(e => !cbs.has(e));
    if (opts.skip && unfound.length && opts.geo === undefined) { // 訪問しない：住所の文字を外に送るかどうかは、そのつど係がえらぶ
      setSheet(headHtml(null, '見つからない住所があります', esc(fileName)) + `
        <div class="notice info">端末の地図（地番の地図）で場所が分かったのは ${list.length - unfound.length}件。のこり ${unfound.length}件は分かりませんでした。</div>
        <p class="hint">国土地理院の住所検索に、住所の文字だけを送って調べることもできます（氏名など、ほかのものは送りません）。通信の状態によっては、この会衆のサーバーを通して送ります。送らないときは、この ${unfound.length}件は地図に付けられません。</p>
        <button type="button" class="btn primary block" id="skGeoYes">住所の文字を送って調べる</button>
        <button type="button" class="btn block" id="skGeoNo">送らない</button>
        <button type="button" class="btn block" data-close>やめる</button>`);
      $('#skGeoYes').onclick = () => xlLocateAll(list, fileName, mode, { skip: true, geo: true });
      $('#skGeoNo').onclick = () => xlLocateAll(list, fileName, mode, { skip: true, geo: false });
      return;
    }
    const qs = opts.skip && !opts.geo ? [] : Array.from(new Set(unfound.map(e => e.q)));
    let geo = new Map();
    if (qs.length) {
      const cnt = $('#dxCnt'); if (cnt) cnt.textContent = `国土地理院で調べています 0 / ${qs.length}`;
      try {
        geo = await xlGeocode(qs, n => { const b = $('#dxBar'), c = $('#dxCnt'); if (b) b.style.width = Math.round(n / qs.length * 100) + '%'; if (c) c.textContent = `国土地理院で調べています ${n} / ${qs.length}`; });
      } catch (e) {
        infoSheet('場所を調べられませんでした', 'インターネットの接続を確かめて、もう一度ためしてください。');
        return;
      }
    }
    const near = houseGrid(), plan = [], seenPos = [];
    list.forEach(e => {
      const cb = cbs.get(e);
      const pos = cb ? cb.pos : xlPick(e, geo.get(e.q));
      const t = e.no ? D().territories.find(x => x.no === e.no) : null;
      const pl = placeOne(near, pos, e.unit, false, cb);
      const cbOld = !!(cb && cb.pos.old);
      if (cb && !cb.pos.exact) pos.good = false; // 地番が分かれていたときは「だいたいの場所」
      const item = { e, pos, tid: t ? t.id : pos ? terrOf(pos.lat, pos.lng) : null, pl, cbOld };
      if (pl.kind === 'pin') { // 同じ場所に重なる印は、少しずつずらす（丁目までしか分からなかったときなど）
        const p = [pos.lat, pos.lng], k = seenPos.filter(x => xlDist(x, p) < 4).length;
        seenPos.push(p);
        if (k) { const r = 9 * Math.sqrt(k), ang = k * 2.4; item.lat = pos.lat + r * Math.sin(ang) / 110540; item.lng = pos.lng + r * Math.cos(ang) / (111320 * Math.cos(pos.lat * Math.PI / 180)); }
      }
      plan.push(item);
    });
    if (opts.skip) { skStart(plan, fileName); return; }
    showPlan(plan, 'xl', fileName, mode);
  }

  /* =========================================================
     住所の一覧から「訪問しない」を入れる（設計書 docs/superpowers/specs/2026-11-05-jusho-ichiran-shinai-design.md）
     ・住所の列だけを使う（ほかの列は見せない・検索しない・保存しない・送らない）。住所の文字も、この端末のメモリの中だけ
     ・全件を地図で1軒ずつ確かめる（自動では付けない）。家につながらないものは入れない
     ・すでに印（尊重・訪問しない・注意）がある家は変えない。書くのは { q:1, s:'adm', at, lat, lng } だけ
     ========================================================= */
  function skConfirm(rows, fileName, muniSel) {
    const probe = rows.map(r => parseAddr(r.raw, '')).filter(Boolean);
    const muni = muniSel || defMuni(probe);
    const P = xlPrepare(rows, muni, 'over');
    P.ok.forEach(e => { e.a = skShort(e); });
    // 住所を保存しないので、登録ずみの尊重の住所でも除かない（家の印の有無はあとで見る）
    const noMuni = P.ok.filter(e => e.noMuni).length;
    setSheet(headHtml(null, '住所から場所を調べる', esc(fileName)) + `
      <div class="notice info">調べる住所は ${P.ok.length}件です。${P.dup ? `<br>同じ住所の重なり ${P.dup}件は1件にまとめます。` : ''}</div>
      <p class="hint">まずこの端末の中の地番の地図で土地を調べます（住所の文字は外に送りません）。分からない住所があったときだけ、国土地理院に送るかどうかをおたずねします。</p>
      ${noMuni ? `<label class="field"><span>市町村が書いていない住所（${noMuni}件）の市町村</span><select id="dxMuni" class="dnc-sel">${XL_MUNI_LIST.slice().sort().map(m => `<option${m === muni ? ' selected' : ''}>${m}</option>`).join('')}</select></label>` : ''}
      ${P.bad.length ? `<details class="dncfold"><summary>読めなかった住所（${P.bad.length}件）</summary><p class="hint">番地のない住所などです。これは入れません。</p><ul>${P.bad.slice(0, 200).map(x => `<li data-notr>${esc(x)}</li>`).join('')}</ul></details>` : ''}
      <button type="button" class="btn primary block" id="dxGo"${P.ok.length ? '' : ' disabled'}>場所を調べる（${P.ok.length}件）</button>
      <button type="button" class="btn block" data-close>やめる</button>`);
    const ms = $('#dxMuni');
    if (ms) ms.onchange = () => { lsSet('kuiki_dnc_muni', ms.value); skConfirm(rows, fileName, ms.value); };
    $('#dxGo').onclick = () => xlLocateAll(P.ok, fileName, 'over', { skip: true });
  }
  const skCaution = k => !!((D().caution || {})[k]);
  function skStart(plan, fileName) {
    const seen = new Set(), items = [], away = [];
    let have = 0, watch = 0;
    plan.forEach(p => {
      if (p.pl.kind !== 'house') { away.push(p.e.a); return; }
      const k = K(p.pl.h.id, p.pl.unit);
      if (seen.has(k)) return;
      seen.add(k);
      if (D().dnc[k] !== undefined || skCaution(k)) { have++; return; }
      if ((D().follows || {})[k]) { watch++; return; } // 見守り中（再訪問）の家は、一括では変えない
      const weak = p.cbOld ? '今の地図にない古い地番で見つけた場所です。' : (p.pos && p.pos.good === false) ? 'だいたいの場所です。' : '';
      items.push({ a: p.e.a, h: p.pl.h, unit: p.pl.unit, k, weak });
    });
    setSheet(headHtml(null, '訪問しない家を、地図で確かめる', esc(fileName)) + `
      <div class="tiles"><div class="tile"><b>${items.length}</b><span>地図で確かめる</span></div>
        <div class="tile"><b>${away.length}</b><span>家につながらない</span></div>
        ${have ? `<div class="tile"><b>${have}</b><span>すでに印がある</span></div>` : ''}
        ${watch ? `<div class="tile"><b>${watch}</b><span>見守り中の家</span></div>` : ''}</div>
      <p class="hint">1軒ずつ、地図の上で「この家で合っていますか？」とおたずねします。「合っている」を押した家だけに「訪問しない」が付きます。自動では付けません。</p>
      ${have ? '<p class="hint">すでに尊重・訪問しない・注意の印がある家は、変えません。</p>' : ''}
      ${watch ? '<p class="hint">見守り中（再訪問）の家は、記録を消さないために入れません。必要なら家の画面から1軒ずつ付けてください。</p>' : ''}
      ${away.length ? `<details class="dncfold"><summary>家につながらなかった住所（${away.length}件）</summary><p class="hint">この住所は入れません。地図で家を開いて、「この家の印」から1軒ずつ付けられます。</p><ul>${away.slice(0, 300).map(x => `<li data-notr>${esc(x)}</li>`).join('')}</ul></details>` : ''}
      <button type="button" class="btn primary block" id="skMapGo"${items.length ? '' : ' disabled'}>地図で確かめはじめる（${items.length}件）</button>
      <button type="button" class="btn block" data-close>やめる</button>`);
    const go = $('#skMapGo');
    if (go) go.onclick = () => {
      closeSheet();
      pick = { kind: 'skipimp', items, i: 0, done: 0, skipped: 0, have, away: away.length, it: null, cur: null };
      showView('map');
      pickOn();
      setTimeout(skShow, 120);
    };
  }
  function skShow() {
    if (!pick || pick.kind !== 'skipimp') return;
    while (pick.i < pick.items.length) { // 消えた家・もう印が付いた家はとばす
      const it = pick.items[pick.i];
      if (houseById(it.h.id) && D().dnc[it.k] === undefined && !skCaution(it.k) && !(D().follows || {})[it.k]) break;
      pick.i++;
    }
    if (pick.i >= pick.items.length) {
      pick.it = null; setRing(null); renderDncPins();
      setBar(`<p><b>✓ 確かめ終わりました。</b>${pick.done ? `<br>${pick.done}軒に「訪問しない」を付けました。` : ''}</p>
        <div class="row"><button type="button" class="btn small primary" data-dncb="end">おわる</button></div>`);
      return;
    }
    const it = pick.items[pick.i];
    pick.it = it;
    const left = pick.items.length - pick.i, h = houseById(it.h.id) || it.h;
    pick.at = Date.now(); // 押しまちがい（ダブルタップ）を防ぐ：出してすぐのボタンは受けない
    const what = h.type === 'apt' ? '部屋' : '家', room = h.type === 'apt' ? `<span class="muted" data-notr>${esc(h.label || '集合住宅')} ${esc(unitTitle(h, it.unit))}</span><br>` : '';
    setRing(h.lat, h.lng, 0);
    map.setView([h.lat, h.lng], 19);
    renderDncPins();
    setBar(`<p><span class="prog">あと${left}件</span><span class="addr" data-notr><b>${esc(it.a)}</b></span><br>${room}<b>この${what}で合っていますか？</b><br>${it.weak ? `<small class="warn">${it.weak}地図で、よく確かめてください。</small><br>` : ''}<small class="muted">ちがうときは、正しい家の印をタップしてください。</small></p>
      <div class="row"><button type="button" class="btn small primary" data-dncb="ok">合っている</button><button type="button" class="btn small" data-dncb="skip">とばす</button><button type="button" class="btn small" data-dncb="end">おわる</button></div>`);
  }
  /* 訪問しないを付ける（家・部屋）。付けたら次へ */
  function skDo(h0, unit) {
    const h = houseById(h0.id) || h0;
    const k = K(h.id, unit || '');
    if (D().dnc[k] !== undefined || skCaution(k)) { toast('この家（部屋）には、もう印があります'); return; }
    if ((D().follows || {})[k]) { toast('この家は見守り中（再訪問）なので、一括では付けません。家の画面から付けてください'); return; }
    const name = h.type === 'apt' ? `${h.label || '集合住宅'} ${unitTitle(h, unit)}` : (h.label || 'この家');
    cmI(`${name}を「訪問しない」にしました`, () => {
      if (D().dnc[k] !== undefined) return;
      D().dnc[k] = { q: 1, s: 'adm', at: now(), lat: r6(h.lat), lng: r6(h.lng) };
      delete D().follows[k]; delete D().released[k];
    });
    pick.done++; pick.i++;
    skShow();
  }
  function skBar(a) {
    if (a === 'end') { skFinish(); return; }
    if ((a === 'ok' || a === 'skip') && pick.at && Date.now() - pick.at < 600) return; // 出してすぐは受けない（ダブルタップで次の家に付かないように）
    if (a === 'skip') { pick.skipped++; pick.i++; skShow(); return; }
    if (a === 'ok' && pick.it) skDo(pick.it.h, pick.it.unit);
  }
  function skFinish() {
    const P = pick;
    dncPickEnd(true);          // pick を空にする（住所の文字もここで捨てる）
    ui.mode = 'skip';
    showView('admin'); setAdPane('dnc'); renderAdmin();
    setSheet(headHtml(null, '取り込みを終わりました', '') + `
      <div class="tiles"><div class="tile"><b>${P ? P.done : 0}</b><span>訪問しないを付けた</span></div>
        <div class="tile"><b>${P ? P.skipped : 0}</b><span>とばした</span></div></div>
      <div class="notice info"><b>住所の一覧のファイルは、この端末から消してください。</b><br>アプリには、住所も氏名も保存していません。「訪問しない」の印だけが残っています。</div>
      <button type="button" class="btn primary block" data-close>閉じる</button>`);
  }

  const cbSrc = () => '出典：' + (CB.src || '「登記所備付地図データ」（法務省）をAIGIDがGeoJSONに変換したもの（CC BY 4.0）を加工して作成');
  /* 上書きの対象：エクセルは同じ住所の尊重、マイマップはピンのすぐそば（3m）の尊重（kmlPlan で p.replace に入れる） */
  function overTargets(p, idx) {
    if (p.replace) return p.replace.filter(k => D().dnc[k] !== undefined);
    if (!p.e.a || !idx) return [];
    return (idx.get(addrKey(p.e.a)) || []).filter(k => D().dnc[k] !== undefined);
  }
  /* 取り込む前の確認（エクセル・マイマップ共通） */
  function showPlan(plan, src, fileName, mode) {
    const over = mode === 'over', idx = over ? addrIndex() : null;
    const nOver = over ? plan.filter(p => overTargets(p, idx).length).length : 0;
    const nH = plan.filter(p => p.pl.kind === 'house' && !D().dnc[K(p.pl.h.id, p.pl.unit)]).length;
    const nSame = plan.filter(p => p.pl.kind === 'house' && D().dnc[K(p.pl.h.id, p.pl.unit)]).length;
    const nPin = plan.filter(p => p.pl.kind === 'pin').length, nNo = plan.filter(p => p.pl.kind === 'nopos').length;
    const byT = new Map();
    plan.forEach(p => { const t = p.tid ? terrById(p.tid) : null, key = t ? t.no : p.e.no || '？'; byT.set(key, (byT.get(key) || 0) + 1); });
    setSheet(headHtml(null, '取り込む内容の確認', esc(fileName)) + `
      <div class="tiles"><div class="tile"><b>${nH}</b><span>家に自動でつなぐ</span></div>
        <div class="tile"><b>${nPin}</b><span>地図に印だけ置く</span></div>
        ${nNo ? `<div class="tile alert"><b>${nNo}</b><span>場所が分からない</span></div>` : ''}</div>
      ${nOver ? `<div class="notice warn"><b>上書き：${nOver}件</b><br>すでにある同じ尊重を、新しい内容で入れかえます。地図で確かめて家とつないだ尊重・訪問で記録した尊重は、家とのつながりを残し、住所の書き方だけ新しくします。</div>` : ''}
      ${nSame ? `<p class="hint">すでに尊重になっている家 ${nSame}件は、${over ? '新しい住所の書き方で上書きします' : '住所が空いているときだけ、住所を書き足します（ほかは変えません）'}。</p>` : ''}
      ${plan.some(p => p.pl.cb) ? `<p class="hint">${plan.filter(p => p.pl.cb).length}件は、地番の地図で土地まで分かりました（その土地の中に家が1軒だけなら、その家につなぎます）。${plan.some(p => p.cbOld) ? `<br>うち<b>${plan.filter(p => p.cbOld).length}件</b>は今の地図にない古い地番で、前の年の地図で、その土地があった場所を見つけました。` : ''}</p>` : ''}
      ${nNo ? `<p class="hint">「場所が分からない」${nNo}件も一覧には入ります（地図には出ません）。あとで地図で家をえらんでください。</p>` : ''}
      <p class="hint">「自動でつなぐ」は、近くに家の印が1軒だけあったものです。印だけのもの・場所が分からないものと一緒に「要確認」に入るので、あとで「地図で順に確かめる」で片づけられます。<br>
        どれも、取り込んだときから地図に尊重の印が出ます（場所が分からないものをのぞく）。取り込んだすぐあとなら、下に出る「取り消す」で元にもどせます。</p>
      <details class="dncfold"><summary>区域ごとの件数</summary><ul>${[...byT.entries()].sort((a, b) => (a[0] === '？') - (b[0] === '？') || cmpNo(a[0], b[0])).map(([no, n]) => `<li>${no === '？' ? '区域が分からない' : '区域' + esc(no)}：${n}件</li>`).join('')}</ul></details>
      <button type="button" class="btn primary block" id="dpGo"${plan.length ? '' : ' disabled'}>尊重 ${plan.length}件を取り込む</button>
      ${plan.some(p => p.pl.cb) ? `<p class="hint dnc-src">地番の場所は、${esc(cbSrc())}</p>` : ''}
      <button type="button" class="btn block" data-close>やめる</button>`);
    $('#dpGo').onclick = () => commitPlan(plan, src, mode);
  }
  function commitPlan(plan, src, mode) {
    const at = now(), over = mode === 'over';
    const idx0 = over ? addrIndex() : null, nOver = over ? plan.filter(p => overTargets(p, idx0).length).length : 0; // 先に数える（あとでお知らせを出すと「取り消す」が消えるため）
    closeSheet();
    commit(`尊重 ${plan.length}件を取り込みました${nOver ? `（うち上書き ${nOver}件）` : ''}`, () => {
      const idx = over ? addrIndex() : null;
      plan.forEach(p => {
        const base = Object.assign({ s: src, at }, p.e.a ? { a: p.e.a } : {});
        if (over) {
          const olds = overTargets(p, idx);
          if (olds.length) {
            const firm = olds.filter(k => isFirm(k, D().dnc[k]));
            olds.forEach(k => { if (!firm.includes(k)) delete D().dnc[k]; });
            if (firm.length) { // 家とのつながりは残し、住所の書き方だけ新しくする
              if (base.a) firm.forEach(k => { const cur = D().dnc[k]; D().dnc[k] = Object.assign({}, cur && typeof cur === 'object' ? cur : {}, { a: base.a }); });
              return;
            }
          }
        }
        if (p.pl.kind === 'house') {
          const h = p.pl.h, k = K(h.id, p.pl.unit), cur = D().dnc[k];
          if (isSkipV(cur)) return; // 訪問しないの家は、取り込みで変えない（訪問しないことは同じ）
          if (cur) {
            if (over) {
              if (isFirm(k, cur)) { if (base.a) D().dnc[k] = Object.assign({}, cur && typeof cur === 'object' ? cur : {}, { a: base.a }); }
              else D().dnc[k] = Object.assign(base, { lat: r6(h.lat), lng: r6(h.lng), auto: 1 });
              return;
            }
            if (typeof cur === 'object') { if (!cur.a && base.a) D().dnc[k] = Object.assign({}, cur, { a: base.a }); } else D().dnc[k] = Object.assign(base, { lat: r6(h.lat), lng: r6(h.lng) });
            return;
          }
          D().dnc[k] = Object.assign(base, { lat: r6(h.lat), lng: r6(h.lng), auto: 1 });
          delete D().follows[k]; delete D().released[k];
          return;
        }
        const o = Object.assign(base, { p: 1 });
        if (p.pos) { o.lat = r6(p.lat != null ? p.lat : p.pos.lat); o.lng = r6(p.lng != null ? p.lng : p.pos.lng); if (!p.pos.good) o.appx = 1; }
        if (p.tid) o.t = p.tid; else if (p.e.no) o.no = p.e.no;
        D().dnc['pin:' + uid()] = o;
      });
    });
    ui.filter = 'check'; ui.q = '';
    showView('admin'); setAdPane('dnc'); renderAdmin();
  }

  /* =========================================================
     マイマップ（KML／KMZ）のピンの取り込み
     ========================================================= */
  async function readKml(file) {
    let pins = [];
    try {
      const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
      let text;
      if (head[0] === 0x50 && head[1] === 0x4B) {
        toast('KMZファイルを開いています…');
        await loadScript(LIB.zip);
        const zip = await window.JSZip.loadAsync(file);
        const f = zip.file('doc.kml') || zip.file(/\.kml$/i)[0];
        if (!f) throw new Error('nokml');
        text = await f.async('string');
      } else text = await file.text();
      const doc = new DOMParser().parseFromString(text, 'application/xml');
      if (doc.getElementsByTagName('parsererror').length) throw new Error('xml');
      const nameOf = el => { const n = [...el.children].find(c => c.localName === 'name'); return n ? n.textContent.trim() : ''; };
      for (const pm of doc.getElementsByTagNameNS('*', 'Placemark')) {
        if (pm.getElementsByTagNameNS('*', 'Polygon').length || pm.getElementsByTagNameNS('*', 'LineString').length) continue;
        const pt = pm.getElementsByTagNameNS('*', 'Point')[0]; if (!pt) continue;
        const ce = pt.getElementsByTagNameNS('*', 'coordinates')[0]; if (!ce) continue;
        const [ln, la] = ce.textContent.trim().split(/[\s,]+/).map(Number);
        if (!isFinite(la) || !isFinite(ln)) continue;
        let fo = pm.parentElement, folder = '';
        while (fo && !folder) { if (fo.localName === 'Folder' || fo.localName === 'Document') folder = nameOf(fo); fo = fo.parentElement; }
        const de = [...pm.children].find(c => c.localName === 'description');
        const desc = de ? de.textContent.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() : '';
        pins.push({ lat: la, lng: ln, folder: folder || '（名前のないレイヤー）', texts: [nameOf(pm), desc] });
      }
    } catch (e) {
      infoSheet('ファイルを読み込めませんでした', 'マイマップで「KML/KMZにエクスポート」したファイルを選んでください。書き出すときは「ネットワーク リンク」のチェックを外してください。');
      return;
    }
    if (!pins.length) { infoSheet('ピンが見つかりませんでした', 'このファイルには、ピン（地点）が入っていません。尊重の家のピンがあるマイマップを書き出してください。'); return; }
    kmlConfirm(pins, file.name || '');
  }
  function kmlConfirm(pins, fileName) {
    const fs = new Map();
    pins.forEach(p => fs.set(p.folder, (fs.get(p.folder) || 0) + 1));
    const names = [...fs.keys()], hit = names.filter(n => /拒/.test(n));
    const use = new Set(hit.length ? hit : names);
    let mode = getMode();
    const paint = () => {
      const n = pins.filter(p => use.has(p.folder)).length;
      setSheet(headHtml(null, 'マイマップから尊重のピンを取り込む', esc(fileName)) + `
        <p class="q">尊重の家のピンが入っているレイヤーをえらんでください</p>
        <div class="dnc-flist">${names.map((f, i) => `<label class="check"><input type="checkbox" data-kf="${i}"${use.has(f) ? ' checked' : ''}><span><b data-notr>${esc(f)}</b>　ピン ${fs.get(f)}本</span></label>`).join('')}</div>
        ${!hit.length ? '<div class="notice warn">「尊重」という名前のレイヤーがありませんでした。尊重の家ではないピンがまざっていないか、確かめてからえらんでください。</div>' : ''}
        <p class="hint">ピンの場所をそのまま使います。ピンの名前・説明は、住所の形のときだけ住所として残します（人の名前などは残しません）。「同じ尊重」は、ピンのすぐそば（3m以内）にある尊重の印のことです。</p>
        ${modeHtml(mode)}
        <button type="button" class="btn primary block" id="dkGo"${n ? '' : ' disabled'}>${n}本のピンを調べる</button>
        <button type="button" class="btn block" data-close>やめる</button>`);
      $$('[data-kf]', $('#sheet')).forEach(x => x.onchange = () => { const f = names[Number(x.dataset.kf)]; if (x.checked) use.add(f); else use.delete(f); sheetKeep = true; paint(); });
      bindMode($('#sheet'), m => { mode = m; });
      $('#dkGo').onclick = () => kmlPlan(pins.filter(p => use.has(p.folder)), fileName, mode);
    };
    paint();
  }
  function kmlPlan(pins, fileName, mode) {
    const over = mode === 'over', near = houseGrid(), muni = defMuni([]);
    const old = allEntries().filter(e => e.lat != null).map(e => ({ k: e.k, p: [e.lat, e.lng], room: e.state === 'room' }));
    const plan = [], taken = [];
    let skip = 0;
    pins.forEach(p => {
      const pt = [p.lat, p.lng];
      if (taken.some(x => xlDist(x, pt) < 3)) { skip++; return; } // 同じファイルの中で重なるピン
      const hits = old.filter(x => xlDist(x.p, pt) < 3);
      // 上書きしない：すでに尊重の印がある場所は入れない／上書きする：その印を入れかえる（アパートの部屋ごとの尊重には手をふれない）
      if (hits.length && (!over || hits.some(x => x.room))) { skip++; return; }
      taken.push(pt);
      const parsed = p.texts.map(tx => (looksAddr(xlNorm(tx)) ? parseAddr(tx, muni) : null)).find(Boolean);
      const pos = { lat: p.lat, lng: p.lng, good: true };
      const pl = placeOne(near, pos, parsed ? parsed.unit : '', true);
      const item = { e: { a: parsed ? parsed.a : '' }, pos, tid: terrOf(p.lat, p.lng), pl };
      if (over) item.replace = hits.map(x => x.k);
      plan.push(item);
    });
    if (!plan.length) { infoSheet('取り込むピンはありません', `えらんだピン ${pins.length}本は、どれも、すでに尊重の印がある場所でした。`); return; }
    if (skip) toast(over ? `重なるピン・アパートの部屋の尊重のそばのピン ${skip}本は入れません` : `すでに尊重の印がある場所のピン ${skip}本は入れません`);
    showPlan(plan, 'kml', fileName, mode);
  }

  /* ---------- 地図の「印の見かた」に、場所だけの尊重を足す ---------- */
  const lg = document.querySelector('#legend .legendgrid');
  if (lg && !lg.querySelector('.dncpin')) {
    const ref = [...lg.children].find(x => x.querySelector('.st-dnc'));
    const sp = document.createElement('span');
    sp.innerHTML = '<i class="pin st-dnc dncpin">尊</i>尊重（家の印とまだつながっていない。このあたりの家）';
    if (ref) ref.after(sp); else lg.appendChild(sp);
  }

  window.kyohiApi = { houseGrid, placeOne, unitMatch: (h, u) => unitMatch(h, u), looksAddr: t => looksAddr(xlNorm(t)), readXl: (f, o) => readXl(f, o), pdfRowsFromItems, skCutRaw,
    // 印の取り込み（shirushi.js）：列をえらんだあとの行を、今までの尊重・訪問しないの画面にそのまま渡す
    parseAddr: (raw, muni) => parseAddr(raw, muni), defMuni: list => defMuni(list), xlConfirm: (rows, fn, mu, mode) => xlConfirm(rows, fn, mu, mode),
    skConfirm: (rows, fn, mu) => skConfirm(rows, fn, mu), kmlPlan: (pins, fn, mode) => kmlPlan(pins, fn, mode), getMode: () => getMode(),
    // 取り込んだ印の一覧（shirushi.js）の尊重：家とつながっていない・自動でつないだ尊重を、地図で直す／くわしい画面を開く
    dncState: k => { const e = entryOf(k); return e ? e.state : ''; }, dncConfirm: k => confirmAuto(k), dncReview: (keys, onEnd) => startReview(keys, 0, onEnd), dncDetail: k => openDetail(k) }; // kml-koushin.js・torikomi.js・shirushi.js で使う
  window.chibanSrc = () => cbSrc(); // apt-import.js の出典の表示に使う
  /* 建物の画面に出す「尊重の部屋」（備考から取り込んだ、部屋ごとの尊重）。index.html の banNotice から呼ぶ */
  /* 建物の「尊重の部屋」：部屋待ちの尊重（場所だけの尊重に room・h）と、部屋を消したあとも残っている尊重の部屋。S-12 の印刷でも使う */
  function dncWaitRooms(h) {
    if (!h || h.type !== 'apt') return [];
    const rooms = [], m = D().dnc || {};
    for (const k in m) {
      const v = m[k];
      if (!v || isSkipV(v)) continue;
      if (isPinKey(k)) { if (v.room && ((v.h && v.h === h.id) || (v.cid && h.cid && v.cid === h.cid)) && !roomUnit(h, v.room) && !rooms.includes(String(v.room))) rooms.push(String(v.room)); }
      else if (k.indexOf(h.id + '|') === 0) { const u = k.slice(h.id.length + 1); if (u && !h.units.includes(u) && !rooms.includes(u)) rooms.push(u); }
    }
    return rooms.sort((a, b) => a.localeCompare(b, 'ja', { numeric: true }));
  }
  window.dncWaitRooms = h => dncWaitRooms(h).map(r => (/^[0-9\-]+$/.test(r) && /\d$/.test(r) ? r + '号室' : r));
  /* 集合住宅に、部屋の決まっていない尊重（家id|）が残っているか。一戸建ての尊重の家を集合住宅に変えたときなど。
     部屋の画面・部屋の印には出ないので、建物の画面と建物の印（集）に出し、区域係が部屋をえらべるようにする */
  const wholeDnc = h => !!(h && h.type === 'apt' && D().dnc && D().dnc[K(h.id, '')] && !isSkipV(D().dnc[K(h.id, '')]));
  window.dncWholeHas = wholeDnc;
  function wholeNote(h) {
    if (!wholeDnc(h)) return '';
    return `<div class="notice refnote"><b>建物ごと尊重：</b>この建物には、部屋の決まっていない尊重の印があります（一戸建てだったときの印など）。訪ねる前に区域係に確かめてください。${isAdmin() ? `<br><small>どの部屋の尊重かを決めると、その部屋の印になります。部屋がまだ無いときは、部屋番号だけ記録しておけます。</small>
      <div class="actions"><button type="button" class="btn small primary" data-dncn="room" data-k="${esc(K(h.id, ''))}" data-h="${esc(h.id)}">尊重の部屋をえらぶ</button></div>` : ''}</div>`;
  }
  window.dncPickRoom = hid => { // 建物ごと尊重の部屋をえらぶ（apt-wizard.js：一戸建てを集合住宅に変えたあと）
    const h = houseById(hid), k = K(hid, '');
    if (!h || !wholeDnc(h) || !isAdmin()) return false;
    startReview([k], 0, () => { if (typeof openBuilding === 'function' && houseById(hid)) openBuilding(hid); });
    pick.cur = k;
    chooseUnit(h);
    return true;
  };
  function dncRoomNote(h) {
    if (!h || h.type !== 'apt') return '';
    const rooms = [], keys = {}, m = D().dnc || {}; // keys：部屋番号 → その尊重のキー（区域係が部屋・建物をえらび直す）
    for (const k in m) {
      const v = m[k];
      if (v && v.room && ((v.h && v.h === h.id) || (v.cid && h.cid && v.cid === h.cid)) && !rooms.includes(v.room)) { rooms.push(v.room); keys[v.room] = k; }
      else if (k.indexOf(h.id + '|') === 0 && v && !isSkipV(v)) { const u = k.slice(h.id.length + 1); if (u && !h.units.includes(u) && !rooms.includes(u)) { rooms.push(u); keys[u] = k; } } // 部屋を消した（取り消した）あとも残っている尊重
    }
    const whole = wholeNote(h);
    if (!rooms.length) return whole;
    rooms.sort((a, b) => a.localeCompare(b, 'ja', { numeric: true }));
    const lab = r => (/^[0-9\-]+$/.test(r) && /\d$/.test(r) ? r + '号室' : r);
    const fix = !isAdmin() ? '' : rooms.map(r => keys[r] ? `<div class="actions">${rooms.length > 1 ? `<span data-notr>${esc(lab(r))}：</span>` : ''}<button type="button" class="btn small" data-dncn="here" data-k="${esc(keys[r])}" data-h="${esc(h.id)}">部屋番号をえらび直す</button><button type="button" class="btn small" data-dncn="pick" data-k="${esc(keys[r])}">ちがう建物をえらぶ</button></div>` : '').join('');
    return whole + `<div class="notice refnote"><b>尊重の部屋：</b><span data-notr>${rooms.map(r => esc(lab(r))).join('・')}</span><br>この部屋は訪問しないでください。${isAdmin() && rooms.some(r => !roomUnit(h, r)) ? '<br><small>まだ無い部屋は、建物にその部屋番号を入れると、その部屋の尊重になります。</small>' : ''}${fix}</div>`;
  }
  window.dncRoomNote = dncRoomNote;
  /* 家・建物の画面に出す「要確認の尊重」（区域係だけ）。app.js の家の画面・建物の画面から呼ぶ
     ・この家（部屋）の尊重が「自動でつないだ」まま → 合っている／ちがう家をえらぶ
     ・この家のそば（DNC_NEAR_M m 以内）に、まだ家の印とつながっていない尊重（場所だけの印）がある → この家につなぐ／地図で家をえらぶ */
  const DNC_NEAR_M = 30;
  function nearPins(h) {
    const out = [], m = D().dnc || {};
    for (const k in m) {
      if (!isPinKey(k)) continue;
      const e = entryOf(k);
      if (e && e.state === 'pin' && distM([e.lat, e.lng], [h.lat, h.lng]) <= DNC_NEAR_M) out.push(e);
    }
    return out.sort((a, b) => distM([a.lat, a.lng], [h.lat, h.lng]) - distM([b.lat, b.lng], [h.lat, h.lng]));
  }
  function dncCheckNotice(h, unit) {
    if (!h || typeof isAdmin !== 'function' || !isAdmin()) return '';
    let out = '';
    const k = K(h.id, unit || ''), v = D().dnc[k];
    if (v && typeof v === 'object' && v.auto && !isSkipV(v)) {
      out += `<div class="notice warn" data-dncn-box="auto"><b>住所から、近くの家に自動でつなぎました。</b><br>地図で、この${unit ? '部屋' : '家'}で合っているか確かめてください。
        <div class="actions"><button type="button" class="btn small primary" data-dncn="ok" data-k="${esc(k)}">合っている</button><button type="button" class="btn small" data-dncn="pick" data-k="${esc(k)}">ちがう家をえらぶ</button></div></div>`;
    }
    if (!unit) {
      const ps = nearPins(h);
      if (ps.length) {
        const one = ps.length === 1;
        out += `<div class="notice warn" data-dncn-box="pin"><b>${one ? 'そばに、' : `そばに ${ps.length}件、`}まだ家の印とつながっていない尊重があります。</b><br>地図の赤い点線の尊重の印です（この${h.type === 'apt' ? '建物' : '家'}から ${Math.round(distM([ps[0].lat, ps[0].lng], [h.lat, h.lng]))}m${one ? '' : ' ほか'}）。${ps[0].v.a ? `<br><small>住所：<span data-notr>${esc(ps[0].v.a)}</span></small>` : ''}
          <div class="actions">${one && !D().dnc[k] ? `<button type="button" class="btn small primary" data-dncn="here" data-k="${esc(ps[0].k)}" data-h="${esc(h.id)}">この${h.type === 'apt' ? '建物の部屋' : '家'}につなぐ</button>` : ''}<button type="button" class="btn small" data-dncn="pickall" data-k="${esc(ps.map(e => e.k).join('\n'))}">地図で家をえらぶ</button></div></div>`;
      }
    }
    return out;
  }
  window.dncCheckNotice = dncCheckNotice;
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-dncn]'); if (!b) return;
    const act = b.dataset.dncn, k = b.dataset.k;
    if (act === 'ok') { // 合っている：その場でお知らせを消す
      const e0 = entryOf(k);
      confirmAuto(k);
      const box = b.closest('[data-dncn-box]'); if (box) box.remove();
      if (e0 && e0.lat != null) offerNext([e0.lat, e0.lng], k);
      return;
    }
    if (act === 'pick') { const e0 = entryOf(k); startReview([k], 0, () => { if (e0 && e0.lat != null) offerNext([e0.lat, e0.lng], k); }); return; }
    if (act === 'pickall') { startReview(k.split('\n'), 0); return; }
    if (act === 'room') { closeSheet(); window.dncPickRoom(b.dataset.h); return; } // 建物ごと尊重の部屋をえらぶ
    if (act === 'here') { // 家：この家につなぐ。集合住宅：部屋をえらんでつなぐ
      const h = houseById(b.dataset.h); if (!h || !D().dnc[k]) return;
      if (h.type === 'apt') { startReview([k], 0, () => offerNext([h.lat, h.lng], k)); pick.cur = k; dncPickHouse(h.id); return; }
      const to = K(h.id, '');
      closeSheet();
      if (dncSkip(to)) { toast('この家は「訪問しない」の家です。尊重の印はつなげません'); return; }
      cmI(`${h.label || 'この家'}を尊重の家にしました`, () => moveTo(k, h, ''));
      renderDncPins();
      offerNext([h.lat, h.lng], k);
    }
  });
  window.renderDncAdmin = renderDncAdmin;
  window.renderDncPins = renderDncPins;
  window.dncPickHouse = dncPickHouse;
  window.dncPickClick = dncPickClick;
  window.dncPickEnd = dncPickEnd;
  if (typeof currentView !== 'undefined' && currentView === 'map' && typeof map !== 'undefined' && map) renderDncPins();
})();
