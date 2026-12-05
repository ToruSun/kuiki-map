/* =========================================================
   aptcheck.js  集合住宅の照らし合わせ（★の一覧）  ※区域係だけ・何も書きかえない

   区域地図の★（集合住宅の印）などの位置の一覧を読み、今の集合住宅（type: 'apt'）と合っているかを見る。
   入口：係の画面 ＞ 区域の線・取り込み・書き出し ＞「集合住宅の照らし合わせ（★の一覧）」
   ・読むもの：エクセル・CSV（緯度・経度の列。区域番号の列があれば出す）／マイマップの KML/KMZ（ピン）
   ・1つの★ごとに：
       合っている   … ★から MATCH_M m 以内に集合住宅がある
       家のまま     … 集合住宅は無いが、HOUSE_M m 以内に家（集合住宅でない）がある（集合住宅にする候補）
       印が無い     … 近くに家も集合住宅も無い
   ・★の無い集合住宅：★のある区域の中の集合住宅で、MATCH_M m 以内に★が無いもの
   ・一覧の行をタップすると、地図の帯で★と家を見せる（家を見る・次の件）。データはどこにも保存しない（この画面だけ）

   index.html：shirushi.js の次に <script src="aptcheck.js"></script>
   ========================================================= */
(function () {
  'use strict';
  if (typeof D !== 'function' || typeof setSheet !== 'function') return;
  const MATCH_M = 25, HOUSE_M = 15;
  const nfkc = s => String(s == null ? '' : s).normalize('NFKC').trim();
  let R = null; // { file, stars: [{ i, lat, lng, no, st, h, d }], lone: [h], tab }

  function open() {
    if (!isAdmin()) { toast('区域係だけが使えます'); return; }
    if (R) { list(); return; }
    setSheet(headHtml(null, '集合住宅の照らし合わせ', '★の一覧') + `
      <p class="hint">区域地図の★など、集合住宅の場所の一覧（緯度・経度）を読み、今の集合住宅と合っているかを見ます。<b>アプリの中は何も変えません。</b></p>
      <ul class="hint" style="margin:0 0 8px 18px;padding:0">
        <li>エクセル・CSV：「緯度」「経度」の列（「区域番号」の列があれば、それも出します）</li>
        <li>マイマップの KML/KMZ：ピンの位置</li></ul>
      <label class="btn primary block" style="text-align:center">ファイルをえらぶ<input type="file" id="acFile" accept=".xlsx,.xls,.csv,.kml,.kmz" hidden></label>
      <button type="button" class="btn block" data-close>やめる</button>`);
    $('#acFile').onchange = e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) read(f); };
  }

  async function read(f) {
    toast('ファイルを読んでいます…');
    let pts = [];
    try {
      if (/\.km[lz]$/i.test(f.name)) pts = await readKml(f);
      else pts = await readTable(f);
    } catch (e) { console.error(e); infoSheet('ファイルを読み込めませんでした', 'エクセル（.xlsx）・CSV・KML/KMZ のファイルを選んでください。'); return; }
    if (!pts.length) { infoSheet('位置が見つかりませんでした', '「緯度」「経度」の列か、ピンのあるファイルを選んでください。'); return; }
    R = { file: f.name, stars: pts, tab: 'house' };
    judge();
    list();
  }
  async function readTable(f) {
    await loadScript(LIB.xlsx);
    const isText = /\.csv$/i.test(f.name);
    let wb;
    if (isText) {
      const buf = await f.arrayBuffer();
      let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { t = new TextDecoder('shift_jis').decode(buf); }
      wb = window.XLSX.read(t.replace(/^﻿/, ''), { type: 'string', raw: true });
    } else wb = window.XLSX.read(await f.arrayBuffer(), { type: 'array' });
    const out = [];
    wb.SheetNames.forEach(n => {
      const rows = window.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' });
      const hi = rows.slice(0, 10).findIndex(r => r.some(c => /^(緯度|lat)$/i.test(nfkc(c))));
      if (hi < 0) return;
      const head = rows[hi].map(nfkc);
      const ci = re => head.findIndex(h => re.test(h));
      const la = ci(/^(緯度|lat|latitude)$/i), ln = ci(/^(経度|lng|lon|longitude)$/i), no = ci(/^(区域|区域番号|番号)$/);
      if (la < 0 || ln < 0) return;
      rows.slice(hi + 1).forEach((r, j) => {
        const lat = Number(r[la]), lng = Number(r[ln]);
        if (isFinite(lat) && isFinite(lng) && lat && lng) out.push({ i: out.length + 1, lat, lng, no: no >= 0 ? nfkc(r[no]) : '' });
      });
    });
    return out;
  }
  async function readKml(f) {
    const head = new Uint8Array(await f.slice(0, 2).arrayBuffer());
    let text;
    if (head[0] === 0x50 && head[1] === 0x4B) {
      await loadScript(LIB.zip);
      const zip = await window.JSZip.loadAsync(f);
      const k = zip.file('doc.kml') || zip.file(/\.kml$/i)[0];
      text = await k.async('string');
    } else text = await f.text();
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    const out = [];
    for (const pm of doc.getElementsByTagNameNS('*', 'Placemark')) {
      const ce = pm.getElementsByTagNameNS('*', 'Point')[0] && pm.getElementsByTagNameNS('*', 'coordinates')[0];
      if (!ce) continue;
      const [lng, lat] = ce.textContent.trim().split(/[\s,]+/).map(Number);
      const nm = [...pm.children].find(c => c.localName === 'name');
      const no = nm ? (/(\d+\s*-\s*\d+)/.exec(nfkc(nm.textContent)) || [])[1] || '' : '';
      if (isFinite(lat) && isFinite(lng)) out.push({ i: out.length + 1, lat, lng, no });
    }
    return out;
  }

  /* 照らし合わせる（家を直したあと、もう一度呼べる） */
  function judge() {
    const near = window.kyohiApi.houseGrid();
    const used = new Set();
    R.stars.forEach(s => {
      const c = near(s.lat, s.lng, MATCH_M);
      const a = c.find(([h]) => h.type === 'apt');
      if (a) { Object.assign(s, { st: 'ok', h: a[0], d: a[1] }); used.add(a[0].id); return; }
      const h = c.find(([x, d]) => x.type !== 'apt' && d <= HOUSE_M);
      if (h) { Object.assign(s, { st: 'house', h: h[0], d: h[1] }); return; }
      Object.assign(s, { st: 'none', h: c[0] ? c[0][0] : null, d: c[0] ? c[0][1] : null });
    });
    const terrs = new Set(R.stars.map(s => terrOf(s.lat, s.lng)).filter(Boolean));
    R.lone = D().houses.filter(h => h && h.type === 'apt' && !used.has(h.id) && terrs.has(h.terrId || terrOf(h.lat, h.lng))
      && !R.stars.some(s => distM([s.lat, s.lng], [h.lat, h.lng]) <= MATCH_M));
  }

  const TABS = [['house', '家のまま'], ['none', '印が無い'], ['lone', '★の無い集合住宅'], ['ok', '合っている']];
  function items(t) { return t === 'lone' ? R.lone.map(h => ({ lone: 1, h })) : R.stars.filter(s => s.st === t); }
  function list(tab) {
    if (tab) R.tab = tab;
    const cnt = t => items(t).length, cur = items(R.tab);
    const tName = h => { const t = h && terrById(h.terrId); return t ? '区域' + t.no : ''; };
    setSheet(headHtml(null, '集合住宅の照らし合わせ', esc(R.file)) + `
      <div class="sr-sum">
        <div><b class="n">${R.stars.length}</b><span style="flex:1">★（一覧の位置）</span></div>
        <div><b class="n">${cnt('ok')}</b><span style="flex:1">合っている（${MATCH_M}m 以内に集合住宅）</span></div>
        <div><b class="n">${cnt('house')}</b><span style="flex:1">家のまま（集合住宅にしていない）</span></div>
        <div><b class="n">${cnt('none')}</b><span style="flex:1">近くに家の印が無い</span></div>
        <div><b class="n">${cnt('lone')}</b><span style="flex:1">★の無い集合住宅（★のある区域の中）</span></div>
      </div>
      <div class="sr-tabs">${TABS.map(([k, t]) => `<button type="button" data-actab="${k}" aria-pressed="${R.tab === k}">${t} ${cnt(k)}</button>`).join('')}</div>
      ${cur.slice(0, 300).map((x, j) => x.lone
        ? `<button type="button" class="sr-row" data-aci="${j}"><span class="kb" style="background:#1d3a5a">集</span><span class="tx"><b data-notr>${esc(x.h.label || '集合住宅')}</b><small>${tName(x.h)}・近くに★が無い</small></span></button>`
        : `<button type="button" class="sr-row${x.st === 'ok' ? '' : ' warn'}" data-aci="${j}"><span class="kb" style="background:#1d3a5a">★</span><span class="tx"><b>${x.no ? '★ ' + esc(x.no) : '★ ' + x.i}${x.h ? `　<span data-notr>${esc(x.h.label || (x.h.type === 'apt' ? '集合住宅' : '家'))}</span>` : ''}</b><small>${x.st === 'ok' ? `集合住宅まで ${Math.round(x.d)}m` : x.st === 'house' ? `家まで ${Math.round(x.d)}m（集合住宅ではない）` : x.h ? `いちばん近い家 ${Math.round(x.d)}m` : `${MATCH_M}m 以内に家が無い`}${tName(x.h) ? '・' + tName(x.h) : ''}</small></span></button>`).join('') || '<div class="empty">ありません</div>'}
      ${cur.length > 300 ? `<p class="muted">ほか ${cur.length - 300}件</p>` : ''}
      <p class="hint">「家のまま」は、家の画面の「編集」で種別を集合住宅にできます。「印が無い」は、地図の「＋ 家」で置けます。直したら「もう一度照らし合わせる」。この結果はどこにも保存しません。</p>
      <button type="button" class="btn block" id="acRe">もう一度照らし合わせる</button>
      <button type="button" class="btn block" id="acNew">別のファイルを読む</button>
      <button type="button" class="btn block" data-close>閉じる</button>`);
    $$('[data-actab]').forEach(b => b.onclick = () => { sheetKeep = true; list(b.dataset.actab); });
    $$('[data-aci]').forEach(b => b.onclick = () => show(cur, Number(b.dataset.aci)));
    $('#acRe').onclick = () => { judge(); sheetKeep = true; list(); toast('照らし合わせました'); };
    $('#acNew').onclick = () => { R = null; open(); };
  }

  /* 地図の帯 */
  let bar = null, layer = null;
  function off() { if (bar) { bar.remove(); bar = null; } if (layer) { try { map.removeLayer(layer); } catch (e) { /* そのまま */ } layer = null; } }
  function show(seq, i) {
    const x = seq[i]; if (!x) { off(); list(); return; }
    off(); closeSheet(); showView('map');
    layer = L.layerGroup();
    const pts = [];
    if (!x.lone) { L.circleMarker([x.lat, x.lng], { radius: 14, color: '#C2410C', weight: 3, dashArray: '5 4', fillColor: '#C2410C', fillOpacity: .18 }).bindTooltip('★', { permanent: true, direction: 'top', offset: [0, -10], opacity: 1 }).addTo(layer); pts.push([x.lat, x.lng]); }
    if (x.h) { L.circleMarker([x.h.lat, x.h.lng], { radius: 22, color: '#1d3a5a', weight: 5, fillOpacity: 0 }).addTo(layer); pts.push([x.h.lat, x.h.lng]); }
    layer.addTo(map);
    const go = () => { try { map.invalidateSize(); if (pts.length > 1) map.fitBounds(pts, { maxZoom: 19, padding: [60, 60] }); else map.setView(pts[0], 19); } catch (e) { /* そのまま */ } };
    setTimeout(go, 200); setTimeout(go, 700);
    const txt = x.lone ? '集合住宅の近くに★がありません' : x.st === 'ok' ? '集合住宅と合っています' : x.st === 'house' ? '★の所の家が、集合住宅になっていません' : '★の近くに家の印がありません';
    bar = document.createElement('div');
    bar.className = 'gb-mapbar';
    bar.innerHTML = `<button type="button" class="x" data-a="x" aria-label="閉じる">×</button>
      <p class="t"><b>${txt}</b> <small>${i + 1} / ${seq.length}</small>${x.h ? `<br><span data-notr>${esc(x.h.label || (x.h.type === 'apt' ? '集合住宅' : '家'))}</span>` : ''}</p>
      <div class="acts">
        ${x.h ? '<button type="button" class="btn primary" data-a="open">家を見る</button>' : ''}
        <button type="button" class="btn" data-a="list">一覧へ</button>
        ${i < seq.length - 1 ? '<button type="button" class="btn" data-a="next">次の件</button>' : ''}
      </div>`;
    document.getElementById('map').parentElement.appendChild(bar);
    bar.onclick = e => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === 'x') off();
      else if (a.dataset.a === 'list') { off(); judge(); list(); }
      else if (a.dataset.a === 'next') show(seq, i + 1);
      else if (a.dataset.a === 'open') { off(); goTo(x.h.id); }
    };
  }

  window.aptCheck = { open };
})();
