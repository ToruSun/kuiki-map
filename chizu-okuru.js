/* =========================================================
   区域マップ：区域カードの「印刷・送る」（chizu-okuru.js）
   ・区域カード（自分の区域・一緒に回る区域・司会する区域）から、その区域の地図を
     紙にして、印刷する／PDF・画像にしてLINEなどで送る。だれでも使える
   ・紙面は係の S-12 と同じ部品（s12Prep・s12FrontHtml・s12BackHtml）を使う
   ・用紙と地図の種類は、区域係が設定で決める（下の PAPERS・mapKind）
     A4 1枚：上に地図（A5の表）、下に集合住宅の部屋（A5の裏）
     A4 地図を大きく・A5 地図だけ：集合住宅があれば、2枚目に部屋の一覧
   ・フォルダの［印刷］（folder.js）は、中のカードを番号順に、同じ紙でまとめて作る（openFolderSend）。
     スマホで多いときは、止まらないように何回かに分ける
   ・PDF は外の部品を使わず、紙面を画像（JPEG）にして、PDF の形に包むだけ（軽い・通信しない）
   ・app.js のあとに読む
   ========================================================= */
(function () {
  'use strict';
  const NOTE = '区域の奉仕のためだけに使ってください。回り終えたら、送ったPDFや印刷した紙は消して（捨てて）ください。';
  const A4W = 595.28, A4H = 841.89; // PDF の1ページ（ポイント）
  let busy = false;
  /* 用紙と地図は、区域係が設定（設定タブ「区域カードの印刷」・chizu.js）で決める（D().settings.msPaper・msMap）
     msPaper：0＝A4 1枚（上に地図・下に集合住宅）／1＝A4 地図を大きく（集合住宅は2枚目）／2＝A5 地図だけ（集合住宅は2枚目）
     msMap：0＝見やすい地図／1＝地名の多い地図／2＝OSM */
  const PAPERS = [
    { name: 'A4', page: 'A4 portrait', w: A4W, h: A4H },
    { name: 'A4', page: 'A4 portrait', w: A4W, h: A4H },
    { name: 'A5', page: 'A5 landscape', w: A4W, h: 419.53 }
  ];
  const setNum = (k, n) => { const v = Number(((Store.data && D().settings) || {})[k]); return Number.isInteger(v) && v >= 0 && v < n ? v : 0; };
  const paperNo = () => setNum('msPaper', PAPERS.length);
  const mapKind = () => ['pale', 'std', 'osm'][setNum('msMap', 3)];
  const hasApts = (t, p) => housesOf(t.id).some(h => h.type === 'apt' && (!p || h.units.some(u => partHas(p, h, u, partsOf(t)))));
  const pagesText = (t, pt) => { const p = paperNo(), n = p && hasApts(t, pt) ? 2 : 1; return `${PAPERS[p].name}・${n}ページ`; };

  /* その区域を印刷・送ってよい人：担当・今日一緒に回る人・今日の司会・区域係 */
  function canSend(t) {
    if (!t) return false;
    if (isAdmin()) return true;
    const uid = me().id;
    return t.holder === uid || helpersOf(t).some(h => h.uid === uid) || isLead(t) || (uid === me().id && isPassee(t));
  }
  const fileName = (t, ext, n, p) => `区域${String(t.no).replace(/[\\/:*?"<>|\s]/g, '')}_${p ? '範囲の' : ''}地図${n ? '_' + n : ''}.${ext}`;
  /* スマホでは、紙面を「画像」にして共有の画面に出す（区域係の印刷と同じ）。
     PDF だと iPhone の共有の画面に LINE が出ないことがあるため。画像なら LINE も「プリント」も出る（2026.13.126） */
  const canShareImg = () => isMobile() && typeof File !== 'undefined' && !!navigator.canShare &&
    (() => { try { return navigator.canShare({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] }); } catch (e) { return false; } })();
  const isAndroid = () => /Android/.test(navigator.userAgent);

  /* 作った画像は、この画面を開いているあいだ10分だけ取っておく（同じ日のうち）。
     2回目からは、押したその場で共有の画面を出せる（作り直す待ちがない） */
  const IMG = new Map(), KEEP = 10 * 60 * 1000;
  const imgKey = (t, p) => t.id + (p ? '|' + p.id : '');
  const cachedImg = (t, p) => { const c = IMG.get(imgKey(t, p)); return c && c.day === ymd(new Date()) && Date.now() - c.at < KEEP && c.key === paperNo() + ':' + mapKind() ? c.file : null; }; // 設定を変えたら作り直す

  function openMapSend(id) {
    const t = terrById(id);
    if (!canSend(t)) { toast('この区域の地図は、印刷・送ることができません'); return; }
    const share = canShareImg();
    /* 回る範囲を分けて渡された人：はじめは「渡された範囲だけ」の紙。区域全体にも切りかえられる */
    const mp = typeof myPart === 'function' ? myPart(t) : null;
    // スマホ：間の画面を出さずに、すぐ共有の画面へ（2026.13.127）。範囲があるときは、範囲か全体かをえらぶ画面を出す
    if (share && !mp) { goShare(jobOf(t)); return; }
    let usePart = !!mp;
    const draw = () => {
      const p = usePart ? mp : null;
      setSheet(`<h2>区域${esc(t.no)}の地図</h2>
      <p class="muted">${esc(t.name || '')}</p>
      ${mp ? `<div class="seg" role="group" style="display:flex;gap:6px;margin:8px 0">
        <button type="button" class="btn${usePart ? ' primary' : ''}" style="flex:1" id="msPart" aria-pressed="${usePart}">渡された範囲だけ</button>
        <button type="button" class="btn${usePart ? '' : ' primary'}" style="flex:1" id="msWhole" aria-pressed="${!usePart}">区域全体</button></div>` : ''}
      <p>${p ? '渡された範囲に合わせて拡大し、範囲の家の印に青い輪を付けた地図（区域のほかの家は薄い点）' : '区域の線・家・尊重の印が入った地図'}を、${PAPERS[paperNo()].name}の紙${paperNo() && hasApts(t, p) ? '2枚' : '1枚'}にします。</p>
      ${hasApts(t, p) ? (paperNo() ? `<p>2枚目に、${p ? '範囲の' : ''}集合住宅の部屋の一覧が入ります。</p>` : `<p>下半分に、${p ? '範囲の' : ''}集合住宅の部屋の一覧が入ります。</p>`) : ''}
      ${share ? '<button type="button" class="btn primary block" id="msImg">共有する（LINE・印刷など）</button>' : '<button type="button" class="btn primary block" id="msPdf">PDFを保存する</button>'}
      ${!share || isAndroid() ? '<button type="button" class="btn block" id="msPrint" style="margin-top:10px">印刷する</button>' : ''}
      <p class="hint">${NOTE}</p>
      <button type="button" class="btn block" data-close>閉じる</button>`);
      if ($('#msPart')) $('#msPart').onclick = () => { usePart = true; draw(); };
      if ($('#msWhole')) $('#msWhole').onclick = () => { usePart = false; draw(); };
      if ($('#msImg')) $('#msImg').onclick = () => goShare(jobOf(t, p));
      if ($('#msPdf')) $('#msPdf').onclick = () => run(jobOf(t, p), 'pdf');
      if ($('#msPrint')) $('#msPrint').onclick = () => run(jobOf(t, p), 'print');
    };
    draw();
  }

  /* 印刷・送る仕事：区域（と渡された範囲）の並び。区域カードは1つ、フォルダはいくつか */
  const jobOf = (t, p) => ({ list: [{ t, p: p || null }], what: `区域${t.no}の${p ? '範囲の' : ''}地図`, pages: pagesText(t, p), pdf: fileName(t, 'pdf', 0, p) });
  const pageCnt = x => (paperNo() && hasApts(x.t, x.p) ? 2 : 1);
  function jobMany(list) {
    if (list.length === 1) return jobOf(list[0].t, list[0].p);
    const a = list[0].t.no, b = list[list.length - 1].t.no, safe = n => String(n).replace(/[\\/:*?"<>|\s]/g, '');
    return { list, what: `区域${a}〜${b}の地図`, pages: `${PAPERS[paperNo()].name}・${list.reduce((n, x) => n + pageCnt(x), 0)}ページ`, pdf: `区域${safe(a)}から${safe(b)}_地図.pdf` };
  }
  /* 取っておいた画像が全部あれば、押したその場で共有の画面を出す */
  function goShare(job) {
    const fs = job.list.map(x => cachedImg(x.t, x.p));
    if (fs.every(Boolean)) shareNow(job, fs.flat()); else run(job, 'img');
  }
  /* スマホで一度に作る分：S12_MOBILE_MAX 区域まで。Android の共有は一度に10枚までなので、紙の枚数でも分ける */
  function chunks(list) {
    if (!isMobile()) return [list];
    const maxP = isAndroid() ? 10 : 16, out = [];
    let cur = [], n = 0;
    list.forEach(x => {
      const k = pageCnt(x);
      if (cur.length && (cur.length >= S12_MOBILE_MAX || n + k > maxP)) { out.push(cur); cur = []; n = 0; }
      cur.push(x); n += k;
    });
    if (cur.length) out.push(cur);
    return out;
  }
  /* フォルダの［印刷］：中のカードを番号順にまとめて。範囲を分けて渡された区域は、渡された範囲だけ */
  function openFolderSend(ids, tag) {
    const list = ids.map(terrById).filter(canSend).sort(byNo).map(t => ({ t, p: typeof myPart === 'function' ? myPart(t) : null }));
    if (!list.length) { toast('印刷できる区域カードがありません'); return; }
    const share = canShareImg(), jobs = chunks(list).map(jobMany);
    if (share && jobs.length === 1) { goShare(jobs[0]); return; } // 区域カードの［印刷］と同じく、間の画面を出さない
    const pr = !share || isAndroid(), many = jobs.length > 1;
    setSheet(`<h2>フォルダの地図を印刷</h2>
      <p class="muted">${esc(tag)}・${list.length}枚</p>
      <p>中の区域カードを番号順に、1区域ずつ${PAPERS[paperNo()].name}の紙にします。</p>
      ${many ? '<p>枚数が多いので、何回かに分けて印刷します。上から順に押してください。</p>' : ''}
      ${jobs.map((j, i) => `${many ? `<p class="q">${esc(j.what)}（${esc(j.pages)}）</p>` : ''}
        <button type="button" class="btn primary block" data-msgo="${i}">${share ? '共有する（LINE・印刷など）' : 'PDFを保存する'}</button>
        ${pr ? `<button type="button" class="btn block" data-mspr="${i}" style="margin-top:10px">印刷する</button>` : ''}`).join('')}
      <p class="hint">${NOTE}</p>
      <button type="button" class="btn block" data-close>閉じる</button>`);
    $$('[data-msgo]').forEach(b => { b.onclick = () => { const j = jobs[Number(b.dataset.msgo)]; if (share) goShare(j); else run(j, 'pdf'); }; });
    $$('[data-mspr]').forEach(b => { b.onclick = () => run(jobs[Number(b.dataset.mspr)], 'print'); });
  }

  /* 1区域の紙面（A4たて1枚）を作る。上半分に地図、下半分に集合住宅の部屋の一覧（2026.13.128）。
     真ん中で折って使えるように、いつもちょうど半分ずつ（係の S-12 の A5 と同じ大きさ）。真ん中の左右に折り目の印 */
  async function pageHtml(t, part) {
    const byT = new Map([[t.id, housesOf(t.id)]]); // 家の索引を使う（3万件を全部は見ない）
    const pn = paperNo(), paper = PAPERS[pn];
    let kind = mapKind();
    if (kind === 'osm' && navigator.onLine === false) kind = 'pale'; // OSM は電波のあるときだけ
    if (typeof window.s12MapKind === 'function') window.s12MapKind(kind); // 地図の種類（chizu.js）
    const key = pn + ':' + mapKind();
    const now = new Date(), stamp = `${now.getFullYear()}/${now.getMonth() + 1}/${now.getDate()}`;
    if (pn === 0) { // A4 1枚：上に地図（A5の表）、下に集合住宅（A5の裏）
      const S = S12_SIZE.a5;
      const c = s12Prep(t, S, byT, part);
      if (typeof s12Names === 'function') await s12Names([c]);
      const { tileUrl, bad } = await s12Load([c]);
      // A4 1枚では、部屋の一覧は同じ面の下にある（S-12 の「裏面」「表の地図」を言いかえる）
      const front = s12FrontHtml(c, tileUrl, stamp, NOTE).replace('集合住宅（番号は裏面）', '集合住宅（番号は下の一覧）');
      const fit = s12FitBacks([c], S, 'a5'); // 下半分に入りきらないときだけ、文字を小さくする
      const back = s12BackHtml(c, S, fit.size.get(t.id) || S.font).replace('集合住宅（番号は表の地図）', '集合住宅（番号は上の地図）');
      const marks = '<i class="cm h l"></i><i class="cm h r"></i>';
      return { html: `<div class="s12sheet a5 kmsend">${front}${back}${marks}</div>`, bad, over: fit.over.length > 0, paper, key };
    }
    // A4 地図を大きく（縦横は区域の形で決める）・A5 地図だけ：集合住宅があれば2枚目に部屋の一覧
    const S = pn === 1 ? S12_SIZE.a4 : S12_SIZE.a5;
    const c = s12Prep(t, S, byT, part);
    if (typeof s12Names === 'function') await s12Names([c]);
    const { tileUrl, bad } = await s12Load([c]);
    const cls = pn === 1 ? 'a4 a4' + (c.o || 'P') : 'a5';
    const two = c.apts.length > 0;
    const front = s12FrontHtml(c, tileUrl, stamp, NOTE).replace('集合住宅（番号は裏面）', two ? '集合住宅（番号は2枚目）' : '集合住宅');
    let back = '', over = false;
    if (two) {
      const fit = s12FitBacks([c], c.S, cls);
      over = fit.over.length > 0;
      back = s12BackHtml(c, c.S, fit.size.get(t.id) || S.font).replace('集合住宅（番号は表の地図）', '集合住宅（番号は1枚目の地図）');
    }
    // 横の区域は、A4縦の紙にまわして入れる（S-12 と同じ）。2枚目もおもてと同じ向き（片面で読むため）
    const sheet = h => pn === 1 ? `<div class="s12sheet a4 a4${c.o || 'P'}">${c.o === 'L' ? `<div class="s12rot f">${h}</div>` : h}</div>` : `<div class="s12sheet a5 a5one">${h}</div>`;
    return { html: `${sheet(front)}${two ? sheet(back) : ''}`, bad, over, paper, key };
  }


  async function run(job, how) {
    if (busy) return;
    busy = true;
    try {
      const n = job.list.length, img = how === 'img', doc = h => `<div class="s12doc">${h}</div>`;
      const htmls = [], jpgs = [], files = [], over = [];
      let bad = 0, paper = PAPERS[paperNo()];
      // 1区域ずつ、紙面を作っては画像にする（まとめて作ると、スマホの記憶が足りなくなるため）
      for (let i = 0; i < n; i++) {
        const { t, p: part } = job.list[i];
        const old = img ? cachedImg(t, part) : null;
        if (old) { files.push(...old); continue; }
        const p = await pageHtml(t, part);
        paper = p.paper; bad += p.bad;
        if (p.over) over.push(t.no);
        if (how === 'print') { htmls.push(p.html); continue; }
        showBlocking(img ? '地図を画像にしています…' : 'PDFを作っています…', n > 1 ? `${i + 1} / ${n}枚` : '少しお待ちください。', true);
        let js, tm;
        try { js = await Promise.race([jpegFromHtml(doc(p.html)), new Promise((ok, ng) => { tm = setTimeout(() => ng(new Error('timeout')), 45000); })]); } finally { clearTimeout(tm); hideBlocking(); } // 画像にする処理が止まっても、待つ画面が消えるように
        if (img) {
          const fs = js.map((jpg, k) => new File([jpg], fileName(t, 'jpg', js.length > 1 ? k + 1 : 0, part), { type: 'image/jpeg' }));
          if (!p.bad) IMG.set(imgKey(t, part), { file: fs, at: Date.now(), day: ymd(new Date()), key: p.key }); // 地図が欠けた画像は取っておかない
          files.push(...fs);
        } else jpgs.push(...js);
      }
      if (how === 'print') printDoc(doc(htmls.join('')), false, `@page{size:${paper.page};margin:0}`);
      else if (img) shareNow(job, files);
      else ready(job, [new File([pdfOfJpegs(jpgs, paper)], job.pdf, { type: 'application/pdf' })]);
      const warn = [];
      if (bad) warn.push(`地図の画像${bad}枚を受け取れませんでした。電波のよい所で、もう一度ためしてください`);
      if (over.length) warn.push((n > 1 ? `区域${over.join('・')}は、` : '') + '集合住宅の部屋が多く、全部は入りきりませんでした');
      if (warn.length) setTimeout(() => toast(warn.join('。')), how === 'print' ? 3800 : 600);
    } catch (e) {
      hideBlocking();
      toast(how === 'pdf' ? 'PDFを作れませんでした。「印刷する」から、印刷の画面で「PDFとして保存」をえらんでください' : '印刷の準備がうまくいきませんでした。もう一度ためしてください');
    } finally { busy = false; }
  }

  /* すぐ共有の画面を出す。画像を作るのに時間がかかり、ブラウザに「押したその場ではない」と止められたときだけ、
     「共有する」ボタンの画面を出す。共有の画面を閉じただけのときは何もしない（Android は「印刷する」を選べる画面を出す） */
  function shareNow(job, files) {
    let p;
    try { p = navigator.share({ files }); } catch (e) { ready(job, files); return; }
    p.then(() => {}, e => {
      if (e && e.name === 'AbortError') { if (isAndroid()) ready(job, files); return; }
      ready(job, files);
    });
  }

  /* できた画像・PDFを共有する・保存する。共有の画面は、押したその場で出す必要があるので、ボタンを1つはさむ */
  function ready(job, files) {
    const img = files[0].type === 'image/jpeg';
    const share = img && navigator.canShare && navigator.canShare({ files });
    let el = $('#printReady');
    if (!el) { el = document.createElement('div'); el.id = 'printReady'; document.body.appendChild(el); }
    el.innerHTML = `<div class="blockbox" role="dialog" aria-modal="true" aria-labelledby="msTitle"><h2 id="msTitle">準備ができました</h2>
      <p>${esc(job.what)}（${esc(job.pages)}）</p>
      <p>${share ? '「共有する」を押すと、共有の画面が出ます。LINE で送るときは「LINE」、印刷するときは「プリント」をえらんでください。' : '「保存する」を押すと、PDFが保存されます。'}</p>
      <button type="button" class="btn primary block" id="msGo">${share ? '共有する' : '保存する'}</button>
      ${share && isAndroid() ? '<button type="button" class="btn block" id="msPr">印刷する</button>' : ''}
      <button type="button" class="btn block" id="msNo">閉じる</button></div>`;
    el.hidden = false;
    const close = () => { el.hidden = true; };
    $('#msNo').onclick = close;
    if ($('#msPr')) $('#msPr').onclick = () => { close(); run(job, 'print'); };
    $('#msGo').onclick = () => {
      if (share) {
        // 共有の画面を閉じただけ（AbortError）のときは、この画面を残して、もう一度押せるようにする
        navigator.share({ files }).then(close, e => { if (!e || e.name !== 'AbortError') { files.forEach(save); close(); } });
      } else { files.forEach(save); close(); }
    };
    const h = el.querySelector('h2'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }
  function save(file) {
    const u = URL.createObjectURL(file), a = document.createElement('a');
    a.href = u; a.download = file.name; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000);
  }

  /* 紙面を画像（JPEG のバイト列）にする */
  async function jpegFromHtml(html) {
    const host = document.createElement('div');
    host.className = 'pdoc';
    host.style.cssText = 'position:fixed;left:-99999px;top:0;background:#fff';
    host.innerHTML = html;
    document.body.appendChild(host);
    try {
      for (const x of Array.from(host.querySelectorAll('image'))) {
        const u = x.getAttribute('href') || x.getAttribute('xlink:href'), d = await imgToData(u);
        x.setAttribute('href', d); if (x.hasAttribute('xlink:href')) x.setAttribute('xlink:href', d);
      }
      const out = [];
      for (const el of Array.from(host.querySelectorAll('.s12sheet'))) {
        const w = Math.ceil(el.offsetWidth), h = Math.ceil(el.offsetHeight);
        out.push(new Uint8Array(await (await pageJpeg(el, w, h)).arrayBuffer()));
      }
      return out;
    } finally { host.remove(); }
  }
  function pdfOfJpegs(jpgs, paper) {
    const imgs = jpgs.map(jpg => { const sz = jpegSize(jpg); if (!sz) throw new Error('jpeg'); return { jpg, w: sz.w, h: sz.h }; });
    return pdfOfJpeg(imgs, paper.w, paper.h);
  }
  /* JPEG の幅・高さを読む（SOF の印） */
  function jpegSize(b) {
    if (b[0] !== 0xFF || b[1] !== 0xD8) return null;
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xFF) { i++; continue; }
      const m = b[i + 1], len = (b[i + 2] << 8) | b[i + 3];
      if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] };
      i += 2 + len;
    }
    return null;
  }
  /* JPEG を1ページに1枚ずつ入れた PDF（ページの大きさ pw×ph ポイント。文字は入れない・ASCII だけで書く） */
  function pdfOfJpeg(imgs, pw, ph) {
    const enc = s => new TextEncoder().encode(s);
    const n = imgs.length, pageNo = i => 3 + i * 3; // ページ・画像・中身の順に3つずつ
    const content = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
    const objs = [
      enc('<< /Type /Catalog /Pages 2 0 R >>'),
      enc(`<< /Type /Pages /Kids [${imgs.map((x, i) => pageNo(i) + ' 0 R').join(' ')}] /Count ${n} >>`)
    ];
    imgs.forEach((x, i) => {
      const pg = pageNo(i);
      objs.push(enc(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${pg + 1} 0 R >> >> /Contents ${pg + 2} 0 R >>`));
      objs.push([enc(`<< /Type /XObject /Subtype /Image /Width ${x.w} /Height ${x.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${x.jpg.length} >>\nstream\n`), x.jpg, enc('\nendstream')]);
      objs.push(enc(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
    });
    const parts = [enc('%PDF-1.4\n')];
    let pos = parts[0].length;
    const offs = [];
    objs.forEach((o, i) => {
      offs.push(pos);
      const chunk = [enc(`${i + 1} 0 obj\n`)].concat(Array.isArray(o) ? o : [o], [enc('\nendobj\n')]);
      chunk.forEach(c => { parts.push(c); pos += c.length; });
    });
    const xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') +
      `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF\n`;
    parts.push(enc(xref));
    return new Blob(parts, { type: 'application/pdf' });
  }

  window.openMapSend = openMapSend;
  window.openFolderSend = openFolderSend;
  window.mapSendOk = canSend; // フォルダに［印刷］を出すか（folder.js）
  window.kmPdfOfJpeg = pdfOfJpeg; // 試験用
})();
