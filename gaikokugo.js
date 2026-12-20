/* =========================================================
   gaikokugo.js  外国語の家（GK）

   ・家の編集の種別「外国語」と言語（英語・中国語・ネパール語・スペイン語・韓国語・タガログ語・手話）
     データと判定は app.js（D().langs・LANGS・langNo・dncAt・kindChips・setLang）
   ・ここは区域係の画面 ＞ 区域 ＞ 家の印 の「外 外国語」：
       ① 言語ごとに「区域カードで訪問する／しない」（係の設定 langSkip）
       ② 言語ごと → 区域ごとの一覧（住所は地番の地図から・地図で見る）
       ③ 言語ごとの一覧を送る（外国語の会衆に知らせるとき。住所と地図のリンクだけ）
   ・言語は会衆の全員に見える（地図の言語の1文字・家の画面・印刷）。訪ねる前に、その言語の準備ができるように。
     一覧を送るときも、名前やメモは入れない（もともと持っていない）

   index.html：<script src="kyohi.js"></script> と chui.js の次に <script src="gaikokugo.js"></script>
   ========================================================= */
(function () {
  'use strict';
  if (typeof Store === 'undefined' || typeof D !== 'function' || typeof LANGS === 'undefined') return;

  if (typeof CHANGELOG !== 'undefined' && !CHANGELOG.some(c => c.v === '2026.13.132')) {
    CHANGELOG.unshift({ v: '2026.13.132', items: [
      ['外', '家の編集の「種別」に「外国語」を足しました。言葉が通じない家を訪ねたときに付けて、何語かをえらびます（英語・中国語・ネパール語・スペイン語・韓国語・タガログ語・手話）'],
      ['外', '地図では、外国語の家に「外」の印が出ます']
    ] });
  }

  const st = document.createElement('style');
  st.textContent = `
  .ch-seg.four{grid-template-columns:repeat(4,1fr)}
  .ch-seg.four button{flex-direction:column;gap:2px;font-size:14px;line-height:1.15;min-height:58px;padding:0 2px}
  /* 外国語の印：ほかの種別（会社の青・事業所の緑など）とまぎれない赤紫。白い字で頭文字（区域係）か「外」（見やすさの直し） */
  .kb.k-lang,.pin .kb.k-lang{background:#AD1457;color:#fff}
  .kb.k-lang .lg{font-style:normal;font-size:13px;font-weight:900;line-height:1;color:#fff}
  /* 部屋のボタンでは、角に出すと上の部屋の印に見えるので、尊・ー と同じく名前の前に並べる */
  .uchip .kb.k-lang{position:static;display:inline-grid;vertical-align:-3px;width:20px;height:20px;margin-right:3px;border-width:0;box-shadow:none}
  .uchip .kb.k-lang .lg{font-size:12px}
  .unit .kb.k-lang .lg{font-size:14px}
  .langpick{margin:6px 0 4px;padding:8px 10px;border:2px solid #AD145755;border-radius:12px;background:#FCE4EC66}
  .langpick .q{margin-top:0}
  .lgset{display:grid;gap:6px;margin:6px 0 12px}
  .lgset .row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border:1.5px solid var(--line);border-radius:12px;background:#fff}
  .lgset .row b{font-size:16px}
  .lgset .tg{display:flex;gap:4px}
  .lgset .tg button{min-height:44px;min-width:76px;border-radius:10px;border:2px solid var(--line);background:#fff;font:inherit;font-weight:700;color:var(--ink)}
  .lgset .tg button[aria-pressed="true"]{border-color:#00838F;background:#00838F;color:#fff}
  .lgset .tg button.no[aria-pressed="true"]{border-color:#6B7280;background:#6B7280}
  .lgrow .ad{display:block;color:var(--ink2);font-size:13px}
  `;
  document.head.appendChild(st);

  /* 外国語の家・部屋の一覧（区域係の端末だけ言語が分かる）。もうない家・部屋の印は出さない */
  function langEntries() {
    const out = [], m = D().langs || {};
    for (const k in m) {
      const v = m[k]; if (!v || !v.l || LANG_IDX[v.l] === undefined) continue;
      const [hid, unit] = parseKey(k), h = houseById(hid);
      const wait = !!h && h.type === 'apt' && String(unit).charAt(0) === (window.LANG_WAIT || '~') && unit.length > 1; // 部屋待ち（まだ部屋の無い番号）
      if (!h || (!wait && (unit ? !(h.type === 'apt' && h.units.includes(unit)) : h.type === 'apt'))) continue;
      out.push({ k, l: v.l, at: v.at, a: v.a || '', s: v.s || '', u: !!v.u, h, unit: wait ? '' : unit, wait: wait ? unit.slice(1) : '', tid: h.terrId || null });
    }
    return out;
  }
  window.langCount = () => langEntries().length;

  const nameOf = e => {
    const h = e.h;
    if (h.type === 'apt' && e.wait) return `${h.label || '集合住宅'}　${/\d$/.test(e.wait) ? e.wait + '号室' : e.wait}（まだ部屋が無い番号）`;
    if (h.type === 'apt') return `${h.label || '集合住宅'}　${unitTitle(h, e.unit)}`;
    return h.label || '一戸建て';
  };

  /* 住所（地番）：その家の場所が入る地番の土地を、地番の地図（chiban/）から探す。端末の中だけで調べる（住所を外に送らない） */
  const ADDR = new Map();
  async function addrOf(e) {
    if (ADDR.has(e.h.id)) return ADDR.get(e.h.id);
    const t = e.tid ? terrById(e.tid) : null;
    const names = typeof terrAza === 'function' ? terrAza(t).map(a => a.n) : [];
    let a = '';
    try { a = window.chibanAt ? (await window.chibanAt(e.h.lat, e.h.lng, names)) || '' : ''; } catch (err) { a = ''; }
    ADDR.set(e.h.id, a);
    return a;
  }
  const mapUrl = h => `https://www.google.com/maps?q=${Number(h.lat).toFixed(6)},${Number(h.lng).toFixed(6)}`;

  const ui = { open: new Set() };
  function skipBits() { return Number(D().settings.langSkip) || 0; }

  window.renderLangAdmin = function (box) {
    const es = langEntries();
    const byL = new Map(LANGS.map(([l]) => [l, []]));
    es.forEach(e => byL.get(e.l).push(e));
    const bits = skipBits();
    const unc = window.langUnconfirmed ? window.langUnconfirmed().filter(k => es.some(e => e.k === k)) : [];
    const imps = window.langImports ? window.langImports() : [];
    box.insertAdjacentHTML('beforeend', `
      <h2 class="sec">外国語の家</h2>
      <p class="hint">家の編集の「種別」で「外国語」をえらんだ家・部屋です。言語は会衆のみんなに見えます（地図では言語の1文字、家の画面では言語の名前）。</p>
      ${window.openLangImport ? '<button type="button" class="btn block" id="lgImp">一覧から取り込む（KML・エクセル）</button>' : ''}
      ${unc.length ? `<button type="button" class="btn primary block" id="lgUnc">未確認の ${unc.length}件を地図で順に確かめる</button>` : ''}
      ${window.shirushi ? '<button type="button" class="btn block" id="lgList">取り込んだ印の一覧（まだ・家が無い・履歴）</button>' : ''}
      ${imps.length ? `<p class="q">取り込み</p><div class="lgset">${imps.map(x => `<div class="row"><span><b data-notr>${esc(x.id)}</b><small class="muted">　${x.file ? esc(x.file) + '・' : ''}${x.n}件${x.u ? `（未確認 ${x.u}）` : '（全部確かめずみ）'}</small></span><span class="tg"><button type="button" data-lgundo="${esc(x.id)}"${x.u ? '' : ' disabled'}>取り消す</button></span></div>`).join('')}</div>` : ''}
      <p class="q">区域カードで訪問しますか</p>
      <p class="hint">「しない」にした言語の家は、地図で灰色の「ー」になり、区域カードの数・留守宅・おすすめから外れます。外国語の会衆が回るときに使います。変えるとすぐ全員に効き、もどせます。</p>
      <div class="lgset">${LANGS.map(([l, nm], i) => { const no = !!(bits & (1 << i)); return `<div class="row"><b>${esc(nm)}<small class="muted"> ${byL.get(l).length}件</small></b>
        <span class="tg" role="group" aria-label="${esc(nm)}の家を区域カードで訪問するか"><button type="button" data-lgset="${i}" data-v="0" aria-pressed="${!no}">訪問する</button><button type="button" class="no" data-lgset="${i}" data-v="1" aria-pressed="${no}">しない</button></span></div>`; }).join('')}</div>
      ${!es.length ? '<p class="dnc-none">外国語の家はまだありません。</p>' : LANGS.filter(([l]) => byL.get(l).length).map(([l, nm]) => {
        const list = byL.get(l).sort((a, b) => cmpNo((terrById(a.tid) || {}).no || '', (terrById(b.tid) || {}).no || '') || nameOf(a).localeCompare(nameOf(b), 'ja', { numeric: true }));
        return `<details class="dncg"${ui.open.has(l) ? ' open' : ''} data-lgg="${l}"><summary><span class="stamp sm">${esc(LANGS[LANG_IDX[l]][2])}</span><span class="nm">${esc(nm)}</span><span class="cnt">${list.length}件</span></summary>
          ${list.map(e => { const t = e.tid ? terrById(e.tid) : null; return `<button type="button" class="dncrow lgrow" data-lgk="${esc(e.k)}"><i class="pin st-new">${esc(LANGS[LANG_IDX[e.l]][2])}</i><span class="tx"><b data-notr>${t ? `区域${esc(t.no)}　` : ''}${esc(nameOf(e))}${e.u ? '　<small class="muted">（未確認）</small>' : ''}</b><small><span class="ad" data-lgad="${esc(e.h.id)}">住所を調べています…</span>${e.at ? fmtDay(e.at) : ''}</small></span><span class="chev" aria-hidden="true">›</span></button>`; }).join('')}
          <button type="button" class="btn block" data-lgsend="${l}">${esc(nm)}の一覧を送る（住所と地図）</button></details>`;
      }).join('')}`);
    $$('[data-lgset]', box).forEach(b => b.onclick = () => {
      const i = Number(b.dataset.lgset), on = b.dataset.v === '1', cur = skipBits();
      const v = on ? (cur | (1 << i)) : (cur & ~(1 << i));
      if (v === cur) return;
      D().settings.langSkip = v; Store.save(); renderAll();
      toast(`${LANGS[i][1]}の家を、区域カードで${on ? '訪問しない' : '訪問する'}ようにしました`);
    });
    $$('[data-lgg]', box).forEach(d => {
      const fill = () => $$('[data-lgad]', d).forEach(async sp => {
        const e = es.find(x => x.h.id === sp.dataset.lgad); if (!e) return;
        const a = await addrOf(e);
        sp.textContent = a || '住所は分かりません（地図で見てください）';
      });
      if (d.open) fill();
      d.addEventListener('toggle', () => { if (d.open) { ui.open.add(d.dataset.lgg); fill(); } else ui.open.delete(d.dataset.lgg); });
    });
    $$('[data-lgk]', box).forEach(b => b.onclick = () => openLangDetail(b.dataset.lgk));
    const imp = $('#lgImp', box); if (imp) imp.onclick = () => window.openLangImport();
    const ll = $('#lgList', box); if (ll) ll.onclick = () => window.shirushi.openList('all');
    const ub = $('#lgUnc', box); if (ub) ub.onclick = () => (window.langCheck ? window.langCheck(unc) : openLangDetail(unc[0], unc));
    $$('[data-lgundo]', box).forEach(b => b.onclick = () => window.undoLangImport(b.dataset.lgundo));
    $$('[data-lgsend]', box).forEach(b => b.onclick = () => sendList(b.dataset.lgsend));
  };

  function openLangDetail(k, seq) {
    const e = langEntries().find(x => x.k === k);
    if (!e) { toast('この印は、もうありません'); renderAll(); return; }
    const t = e.tid ? terrById(e.tid) : null;
    setSheet(headHtml(t, '外国語の' + (e.unit || e.wait ? '部屋' : '家'), t ? esc(t.name || '') : '') + `
      <p><b data-notr>${esc(nameOf(e))}</b></p>
      <p>言語：<b>${esc(langName(e.l))}</b>${e.at ? `<small class="muted">（${fmtDay(e.at)}）</small>` : ''}</p>
      ${e.s ? `<p>取り込み：<b data-notr>${esc(e.s)}</b>${e.u ? '　<b>未確認</b>（自動で近くの家につないだ印です）' : '　確かめずみ'}</p>` : ''}
      ${e.a ? `<p class="muted">元の書きこみ：<span data-notr>${esc(e.a)}</span></p>` : ''}
      <p class="muted" id="lgAd">住所を調べています…</p>
      ${seq ? `<p class="hint">未確認 ${seq.indexOf(k) + 1} / ${seq.length}件目。地図で、元の書きこみの家とつないだ家が同じか確かめてください。ちがうときは、家の画面で外国語の印を外し、正しい家に付けてください。</p>` : ''}
      ${e.u ? '<button type="button" class="btn primary block" id="lgOk">これでよい</button>' : ''}
      ${seq && seq.indexOf(k) < seq.length - 1 ? '<button type="button" class="btn block" id="lgNext">次の件へ（あとで確かめる）</button>' : ''}
      <button type="button" class="btn block" id="lgMap">地図で見る</button>
      ${e.wait ? '<div class="notice">建物にまだこの部屋がありません。建物に部屋番号を入れると、その部屋の外国語の印になります。</div><button type="button" class="btn block danger" id="lgDel">この印を外す</button>' : ''}
      <p class="hint">言語を変える・外すときは、家の画面の「この家を編集」（部屋は「この部屋の編集」）の種別で変えます。</p>
      <button type="button" class="btn block" data-close>閉じる</button>`);
    addrOf(e).then(a => { const el = $('#lgAd'); if (el) el.textContent = a ? '住所（地番）：' + a : '住所は分かりません'; });
    $('#lgMap').onclick = () => { closeSheet(); goTo(e.h.id, e.unit); };
    const dl = $('#lgDel'); if (dl) dl.onclick = async () => {
      if (!await ask('この外国語の印を外しますか？', { title: 'この外国語の印を外しますか？', body: 'まだ部屋の無い番号の印です。まちがえたときは、お知らせの「取り消す」でもどせます。', ok: '外す' })) return;
      closeSheet(); commitIn([e.h.id], '外国語の印を外しました', () => { delete D().langs[k]; });
    };
    const nextOf = () => (seq ? seq[seq.indexOf(k) + 1] : null);
    const ok = $('#lgOk'); if (ok) ok.onclick = () => { window.langConfirm(k); const nx = nextOf(); if (nx) setTimeout(() => openLangDetail(nx, seq), 300); else closeSheet(); };
    const nb = $('#lgNext'); if (nb) nb.onclick = () => openLangDetail(nextOf(), seq);
  }

  async function sendList(l) {
    const es = langEntries().filter(e => e.l === l);
    if (!es.length) return;
    toast('一覧を作っています…');
    const lines = [];
    for (const e of es) {
      const t = e.tid ? terrById(e.tid) : null, a = await addrOf(e);
      lines.push(`・${t ? '区域' + t.no + '　' : ''}${a || '住所不明'}${e.h.type === 'apt' ? '　' + (e.h.label || '集合住宅') + ' ' + (e.wait ? (/\d$/.test(e.wait) ? e.wait + '号室' : e.wait) : unitTitle(e.h, e.unit)) : ''}\n  ${mapUrl(e.h)}`);
    }
    const text = `${langName(l)}の家（${es.length}件）\n${lines.join('\n')}`;
    if (navigator.share) { navigator.share({ title: `${langName(l)}の家`, text }).catch(() => {}); return; }
    if (typeof copyText === 'function') { await copyText(text); toast('一覧をコピーしました。メールなどに貼りつけてください'); }
  }
})();
