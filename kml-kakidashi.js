/* =========================================================
   kml-kakidashi.js  区域の線を、Googleマップ用のファイル（KMZ・KML）に書き出す

   ・入口：係の画面 ＞ 区域 ＞「区域の線・取り込み・書き出し」＞「ファイルへ」＞［区域の線を書き出す（Googleマップ用）］
   ・えらべるもの：書き出す区域（すべて／えらぶ）・特別区域も入れる・ファイルの形（KMZ／KML）
   ・ファイルに入れるのは、区域の線・番号・名前だけ。家・尊重・注意・訪問の記録・貸し出し中の人は入れない。検証用の区域も入れない
   ・ファイルの中
       区域ごとに1つの線（Placemark・Polygon）。名前は番号（名前が「区域5」のままでないときは「5 本町」のように名前も）
       枝番（5-1・5-2…）は、親の番号ごとのフォルダ「区域5」に入れる。特別区域は「特別区域」のフォルダ
       色は区域マップの区域の色（緑）。特別区域はだいだい
   ・保存：スマホは共有の画面（「ファイル」に保存・ドライブ・AirDrop）、パソコンはそのままダウンロード
       iPhone は、押した直後でないと共有の画面が出ないので、ファイルは画面を描いたときに先に作っておく

   index.html：kml-koushin.js の次に <script src="kml-kakidashi.js"></script>
   ========================================================= */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;

  /* ---------- ファイルの中身（画面がなくても動く部分。ためしに動かすときは root.KmlKakidashi を使う） ---------- */
  const xmlEsc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const r6 = x => Math.round(Number(x) * 1e6) / 1e6;
  const STYLE = {
    terr: { line: 'ff667c0e', fill: '40667c0e' }, // #0E7C66（KML の色は aabbggrr）
    sp: { line: 'ff0051e6', fill: '400051e6' }     // #E65100
  };
  const parentNo = no => { const m = /^(.+?)-[^-]+$/.exec(String(no)); return m ? m[1] : ''; };
  const placeName = t => {
    const no = String(t.no), nm = String(t.name || '').trim();
    return !nm || nm === `区域${no}` || nm === no ? no : `${no} ${nm}`;
  };
  /* 輪を左回り（KML の外周の向き）にして、最初の点で閉じる。点は [緯度, 経度] */
  function ringText(poly) {
    const pts = poly.map(p => [r6(p[1]), r6(p[0])]).filter((p, i, a) => i === 0 || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]);
    if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
    let a = 0;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }
    if (a < 0) pts.reverse();
    pts.push(pts[0]);
    return pts.map(p => `${p[0]},${p[1]},0`).join(' ');
  }
  function placemark(t, style, ind) {
    return `${ind}<Placemark><name>${xmlEsc(placeName(t))}</name><styleUrl>#${style}</styleUrl>` +
      `<Polygon><outerBoundaryIs><LinearRing><coordinates>${ringText(t.polygon)}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>`;
  }
  /* terrs：{ no, name, polygon, sp }（sp＝特別区域）。cmp：番号の並べ方 */
  function buildKml(terrs, title, cmp) {
    cmp = cmp || ((a, b) => String(a).localeCompare(String(b), 'ja', { numeric: true }));
    const normal = terrs.filter(t => !t.sp), sp = terrs.filter(t => t.sp);
    // 枝番は親の番号ごとのフォルダに入れる。枝番の無い区域は、そのまま一番上に置く
    const items = [];
    const groups = {};
    normal.forEach(t => {
      const p = parentNo(t.no);
      if (p) {
        if (!groups[p]) { groups[p] = []; items.push({ key: p, group: groups[p] }); }
        groups[p].push(t);
      } else items.push({ key: String(t.no), t });
    });
    items.sort((a, b) => cmp(a.key, b.key));
    const out = [];
    out.push('<?xml version="1.0" encoding="UTF-8"?>');
    out.push('<kml xmlns="http://www.opengis.net/kml/2.2">');
    out.push(`<Document><name>${xmlEsc(title)}</name>`);
    Object.entries(STYLE).forEach(([k, s]) => out.push(`  <Style id="${k}"><LineStyle><color>${s.line}</color><width>3</width></LineStyle><PolyStyle><color>${s.fill}</color></PolyStyle></Style>`));
    items.forEach(it => {
      if (it.t) { out.push(placemark(it.t, 'terr', '  ')); return; }
      out.push(`  <Folder><name>${xmlEsc('区域' + it.key)}</name>`);
      it.group.sort((a, b) => cmp(a.no, b.no)).forEach(t => out.push(placemark(t, 'terr', '    ')));
      out.push('  </Folder>');
    });
    if (sp.length) {
      out.push(`  <Folder><name>特別区域</name>`);
      sp.sort((a, b) => cmp(a.no, b.no)).forEach(t => out.push(placemark(t, 'sp', '    ')));
      out.push('  </Folder>');
    }
    out.push('</Document>');
    out.push('</kml>');
    return out.join('\n') + '\n';
  }
  root.KmlKakidashi = { buildKml, placeName, parentNo, ringText };

  /* ---------- 画面 ---------- */
  if (typeof document === 'undefined' || typeof D !== 'function' || typeof setSheet !== 'function') return;

  const css = document.createElement('style');
  css.textContent = `
.kd-pick{margin:4px 0 10px}
.kd-pick .check{min-height:46px;font-size:16px;border-bottom:1px solid var(--line)}
.kd-pick small{font-size:13px}
.kd-steps{margin:0 0 10px;padding-left:22px;font-size:16px;line-height:1.55}
`;
  document.head.appendChild(css);

  const opt = { mode: 'all', sel: new Set(), q: '', sp: false, fmt: 'kmz' };
  let ready = null; // { key, file, n }：画面を描いたときに作っておくファイル
  let seq = 0;

  const pad2 = n => String(n).padStart(2, '0');
  const ymd = (d, sep) => `${d.getFullYear()}${sep}${pad2(d.getMonth() + 1)}${sep}${pad2(d.getDate())}`;
  const usable = t => t && !t.dummy && okPoly(t.polygon);
  const normals = () => D().territories.filter(t => usable(t) && !isSpecial(t)).sort(byNo);
  const specials = () => D().territories.filter(t => usable(t) && isSpecial(t)).sort(byNo);
  function chosen() {
    const ns = opt.mode === 'all' ? normals() : normals().filter(t => opt.sel.has(t.id));
    const ss = opt.sp ? specials() : [];
    return ns.map(t => ({ no: t.no, name: t.name, polygon: t.polygon, sp: false }))
      .concat(ss.map(t => ({ no: t.no, name: t.name, polygon: t.polygon, sp: true })));
  }
  const fileName = () => `区域の線_${ymd(new Date(), '')}.${opt.fmt}`;

  async function makeFile(terrs) {
    const kml = buildKml(terrs, `区域の線（${ymd(new Date(), '-')}）`, cmpNo);
    const name = fileName();
    if (opt.fmt === 'kml') return new File([kml], name, { type: 'application/vnd.google-earth.kml+xml' });
    await loadScript(LIB.zip);
    const zip = new window.JSZip();
    zip.file('doc.kml', kml);
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.google-earth.kmz' });
    return new File([blob], name, { type: 'application/vnd.google-earth.kmz' });
  }
  /* 今の設定のファイルを先に作る（作り終わったら、ボタンを押せるようにする） */
  function prepare() {
    const terrs = chosen(), my = ++seq;
    ready = null;
    paintGo(terrs.length);
    if (!terrs.length) return;
    makeFile(terrs).then(file => {
      if (my !== seq) return;
      ready = { file, n: terrs.length };
      paintGo(terrs.length);
    }, () => { if (my === seq) { const b = $('#kdGo'); if (b) b.textContent = 'ファイルを作れませんでした。もう一度開いてください'; } });
  }
  function paintGo(n) {
    const b = $('#kdGo'); if (!b) return;
    const fmt = opt.fmt.toUpperCase();
    if (!n) { b.disabled = true; b.textContent = '書き出す区域をえらんでください'; return; }
    b.disabled = !ready;
    b.textContent = ready ? `書き出す（${n}区域・${fmt}）` : 'ファイルを準備しています…';
  }

  function download(file) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 8000);
  }
  /* 押した直後に呼ぶ（iPhone は、ほかの await のあとでは共有の画面が出ない） */
  function save() {
    if (!ready) return;
    const { file, n } = ready;
    const done = () => toast(`区域の線を書き出しました（${n}区域）`);
    const canShare = isMobile() && navigator.canShare && (() => { try { return navigator.canShare({ files: [file] }); } catch (e) { return false; } })();
    if (!canShare) { closeSheet(); download(file); done(); return; }
    navigator.share({ files: [file] }) // 題名はつけない（題名だけの別ファイルができるため）
      .then(() => { closeSheet(); done(); },
        e => {
          if (e && e.name === 'AbortError') { toast('書き出しをやめました'); return; }
          closeSheet(); download(file); done();
        });
  }

  function open() {
    if (!isAdmin()) { toast('区域係だけが使えます'); return; }
    const ns = normals(), nSp = specials().length;
    const live = new Set(ns.map(t => t.id));
    [...opt.sel].forEach(id => { if (!live.has(id)) opt.sel.delete(id); });
    const q = opt.q.trim().normalize('NFKC');
    const shown = q ? ns.filter(t => String(t.no).normalize('NFKC').startsWith(q) || String(t.name || '').normalize('NFKC').includes(q)) : ns;
    const pick = opt.mode === 'pick';
    const seg = (key, v, label) => `<button type="button" data-kd${key}="${v}" aria-pressed="${opt[key === 'm' ? 'mode' : 'fmt'] === v}">${label}</button>`;
    setSheet(headHtml(null, '区域の線を書き出す', 'Googleマップ・Googleアース用') + `
      <p class="hint">区域の線と、番号・名前だけをファイルにします。</p>
      <p class="q">書き出す区域</p>
      <div class="seg" role="group" aria-label="書き出す区域">${seg('m', 'all', `すべて（${ns.length}）`)}${seg('m', 'pick', 'えらぶ')}</div>
      ${pick ? `
      <input type="search" id="kdQ" value="${esc(opt.q)}" placeholder="番号・名前でさがす" aria-label="区域をさがす" style="width:100%;min-height:50px;border-radius:12px;border:2px solid var(--ink2);padding:0 12px;font-size:17px;margin:10px 0 4px">
      <div class="row"><button type="button" class="btn small" id="kdAll">表示中をすべてえらぶ</button><button type="button" class="btn small" id="kdNone">すべて外す</button></div>
      <p class="muted">えらんだ区域：<b id="kdCnt">${opt.sel.size}</b> / ${ns.length}</p>
      <div class="kd-pick">${shown.map(t => `<label class="check"><input type="checkbox" data-kdt="${esc(t.id)}"${opt.sel.has(t.id) ? ' checked' : ''}><span><b>${esc(t.no)}</b> ${esc(t.name || '')}</span></label>`).join('') || '<p class="hint">当てはまる区域がありません</p>'}</div>` : ''}
      ${nSp ? `<label class="check"><input type="checkbox" id="kdSp"${opt.sp ? ' checked' : ''}>特別区域も入れる（${nSp}）</label>` : ''}
      <p class="q">ファイルの形</p>
      <div class="seg" role="group" aria-label="ファイルの形">${seg('f', 'kmz', 'KMZ（おすすめ）')}${seg('f', 'kml', 'KML')}</div>
      <p class="hint">どちらも中身は同じです。マイマップには KMZ がそのまま入ります。KML は、ほかの地図アプリ用です。</p>
      <div class="notice info">入るのは<b>区域の線・番号・名前</b>だけです。家・尊重・注意・訪問の記録・貸し出し中の人は入りません。</div>
      <details class="more"${pick ? '' : ' open'}><summary>Googleマイマップに入れるには</summary>
        <ol class="kd-steps">
          <li>パソコンで Googleマイマップを開き、［新しい地図を作成］</li>
          <li>［インポート］を押して、書き出したファイルをえらぶ</li>
          <li>スマホの Googleマップでは［保存済み］＞［マップ］に出ます</li>
        </ol>
        <p class="hint">マイマップを共有するときは、見せる人に気をつけてください。</p>
      </details>
      <div class="hsavebar">
        ${isMobile() ? '<p class="muted" style="padding-top:6px">共有の画面が出ます。「"ファイル"に保存」か Googleドライブをえらんでください。</p>' : ''}
        <button type="button" class="btn primary block" id="kdGo" disabled>ファイルを準備しています…</button>
        <button type="button" class="btn block" data-close>やめる</button>
      </div>`);
    const S = $('#sheet');
    const again = () => { sheetKeep = true; open(); };
    $$('[data-kdm]', S).forEach(b => b.onclick = () => { opt.mode = b.dataset.kdm; again(); });
    $$('[data-kdf]', S).forEach(b => b.onclick = () => { opt.fmt = b.dataset.kdf; again(); });
    const sp = $('#kdSp'); if (sp) sp.onchange = () => { opt.sp = sp.checked; prepare(); };
    if (pick) {
      const qi = $('#kdQ');
      let tm = null;
      qi.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { opt.q = qi.value; again(); const n = $('#kdQ'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 300); };
      const cnt = () => { const c = $('#kdCnt'); if (c) c.textContent = String(opt.sel.size); };
      $$('[data-kdt]', S).forEach(c => c.onchange = () => { if (c.checked) opt.sel.add(c.dataset.kdt); else opt.sel.delete(c.dataset.kdt); cnt(); prepare(); });
      $('#kdAll').onclick = () => { shown.forEach(t => opt.sel.add(t.id)); $$('[data-kdt]', S).forEach(x => { x.checked = true; }); cnt(); prepare(); };
      $('#kdNone').onclick = () => { opt.sel.clear(); $$('[data-kdt]', S).forEach(x => { x.checked = false; }); cnt(); prepare(); };
    }
    $('#kdGo').onclick = save;
    prepare();
  }

  root.kmlKakidashi = { open };
})();
