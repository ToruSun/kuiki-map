// 使い方：サイトを http://localhost:8765 で開いた状態で  node tools/douga-test.mjs [ポート]
// 使い方の動画を組み込むときの弊害を直す（独立監査の指摘）。
//  DG-1 動画が1本も ready でないあいだは、入口が何も出ない
//  DG-2 「ヘルプ」：どのタブ・どの表示でも、同じ6本を同じ順・同じ形で出す。地図だけ印の見かたの行がつく
//  DG-3 設定（歯車）には動画の入口を置かない
//  DG-4 画面を開いても、動画のお知らせの帯は出ない（「取り消す」を上書きしない）
//  DG-5 音のない動画には「音を出す」を出さない
//  DG-6 一覧が空の人（スペイン語など）には、入口を出さない。再訪問の動画は「使う」にする前でも出る
//  DG-7 一覧・再生の画面に、地図の出典と「電波のある所で」
//  DG-28 動画の一覧は、はじめは「使い方の動画（6本）」の1行にたたんでおき、押すと開く
//  DG-8 練習モードでは入口を出さない／画面のエラーがない
import { chromium } from 'playwright';
import fs from 'node:fs';
const port = process.argv[2] || '8765';
const CFG = "window.KUIKI_CONFIG={apiUrl:'',lang:'ja',homeView:[36.06,140.12],homeZoom:16,ageData:true};";
const b = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let ng = 0, all = 0;
const ok = (c, name, got) => { all++; if (!c) ng++; console.log((c ? 'OK  ' : 'NG  ') + name + (c ? '' : `  → ${JSON.stringify(got)}`)); };
const errs = [];
async function open(query = '', vp = { width: 390, height: 800 }) {
  const ctx = await b.newContext({ viewport: vp, timezoneId: 'Asia/Tokyo', locale: 'ja-JP', serviceWorkers: 'block' });
  const pg = await ctx.newPage();
  pg.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 400)));
  await pg.route('**/*', r => /gsi\.go\.jp|tile\.openstreetmap|fonts\.g|script\.google|open-meteo|\/douga\//.test(r.request().url()) ? r.abort() : r.continue());
  await pg.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: CFG }));
  await pg.goto(`http://localhost:${port}/index.html${query}`);
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && window.DOUGA);
  await pg.waitForTimeout(1200);
  await pg.evaluate(() => { document.querySelectorAll('.splash,#splash,#hello').forEach(e => e.remove()); const n = document.getElementById('news'); if (n) n.hidden = true; try { closeSheet(); } catch (e) { /* なし */ } });
  return { ctx, pg };
}
const KINDS = ['record', 'fix', 'apt', 'take', 'map', 'follow'], HAVE = KINDS.map(k => k + '-simple'), HAVED = KINDS.map(k => k + '-detail'); // 表示ごとに、その表示の画面で撮った6本
const setReady = (pg, on) => pg.evaluate(([ids, on]) => DOUGA.list.forEach(v => { v.ready = on && ids.includes(v.id); }), [[...HAVE, ...HAVED], on]);
const ui = (pg, o) => pg.evaluate(o => { Object.assign(UI, o); uiSave(); applyUi(); updateTabs(); }, o);
const openLegend = pg => pg.evaluate(() => { closeSheet(); showView('map'); toggleLegend(false); document.querySelector('#legendBtn').click(); });
const settingsFirst = pg => pg.evaluate(() => {
  closeSheet(); openUiSheet();
  const t = document.querySelector('#sheet #sheetTitle'), n = t && t.nextElementSibling;
  return { rows: document.querySelectorAll('#sheet [data-dg-list]').length, first: !!n && n.hasAttribute('data-dg-list') };
});
const listIds = pg => pg.evaluate(() => [...document.querySelectorAll('#sheet [data-dg-play]')].map(x => x.dataset.dgPlay));

{
  const { ctx, pg } = await open();
  await ui(pg, { mode: 'simple', guide: 'on', fFollow: 'off' });
  await setReady(pg, false);
  await openLegend(pg);
  ok(await pg.evaluate(() => !document.querySelector('#legend').hidden && document.querySelector('#sheet').hidden), 'DG-1a ready でないと、地図では印の見かたがすぐ開く');
  ok((await settingsFirst(pg)).rows === 0, 'DG-1b ready でないと設定に行がない');
  await pg.evaluate(() => { closeSheet(); showView('home'); });
  ok(await pg.evaluate(() => !document.querySelector('#homeDouga .dg-card')), 'DG-1c ready でないとホームの枠がない');

  await setReady(pg, true);
  await openLegend(pg);
  const ids = await listIds(pg);
  ok(JSON.stringify(ids) === JSON.stringify(HAVE), 'DG-2b 一覧（6本）', ids);
  ok(await pg.evaluate(() => document.querySelector('#legend').hidden), 'DG-2c 地図でも、ほかのタブと同じ一覧の画面');
  ok(await pg.evaluate(() => !document.querySelector('#sheet .dg-fold').open), 'DG-28a はじめは1行にたたまれている');
  await pg.click('#sheet .dg-fold>summary');
  const marks = await pg.evaluate(() => [...document.querySelectorAll('#sheet .dg-row[data-dg-play]')].map(r => { const m = r.querySelector('.dg-thumb .dg-mark'); return m ? Math.round(m.getBoundingClientRect().width) : 0; }));
  ok(marks.length === 6 && marks.every(w => w >= 28), 'DG-15 一覧の画像それぞれに再生マーク', marks);
  const note = await pg.evaluate(() => document.querySelector('#sheet').textContent);
  ok(/電波のある所/.test(note) && /OpenStreetMap/.test(note), 'DG-7a 一覧に電波と出典', note.slice(0, 200));

  // DG-21 圏外・読み込みの失敗でも「閉じる」が残る（独立監査 H-1）
  await pg.evaluate(() => { document.querySelector('#dougaPop [data-dg-pop-close]')?.click(); dougaPlay('record-simple'); document.querySelector('#dougaPop video').dispatchEvent(new Event('error')); });
  const zE = await pg.evaluate(() => ({ msg: !!document.querySelector('#dougaPop .dg-msg'), close: document.querySelector('#dougaPop [data-dg-pop-close]').checkVisibility(), snd: !!document.querySelector('#dougaPop .dg-ov') }));
  ok(zE.msg && zE.close && !zE.snd, 'DG-21 見られないときも「閉じる」が残る', zE);
  await pg.click('#dougaPop [data-dg-pop-close]');
  ok(await pg.evaluate(() => document.querySelector('#dougaPop').hidden), 'DG-21b その「閉じる」で閉じる');
  // DG-22 見終わったあとに再生すると、幕が消える（M-2）
  ok(await pg.evaluate(() => { dougaPlay('record-simple'); const v = document.querySelector('#dougaPop video'), e = document.querySelector('#dougaPop .dg-end'); v.dispatchEvent(new Event('ended')); const a = !e.hidden; v.dispatchEvent(new Event('play')); const r = a && e.hidden; document.querySelector('#dougaPop [data-dg-pop-close]').click(); return r; }), 'DG-22 もう一度再生すると「もう一度／次」の幕が消える');
  // DG-23 家を追加・範囲を分ける間も、作業の帯からヘルプが開く（M-3）
  for (const m of ['add', 'part']) {
    await pg.evaluate(m => { closeSheet(); showView('map'); setMode(m); }, m);
    await pg.click(`#${m}Bar [data-maphelp]`); await pg.click('#sheet [data-dg-marks]');
    ok(await pg.evaluate(() => mode) === m, `DG-23 ${m} の作業は続いたまま`);
    const z = await pg.evaluate(() => { const c = document.querySelector('#legendClose'), r = c.getBoundingClientRect(); return !document.querySelector('#legend').hidden && c.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); });
    ok(z, `DG-23 ${m} の間もヘルプが開いて閉じられる`);
    await pg.click('#legendClose');
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/${m}-bar.png` });
    await pg.evaluate(() => setMode('normal'));
  }
  // DG-19 地図の「印の見かた」の行 → 印の説明。もう一度ヘルプを押すと一覧に戻る
  await openLegend(pg); await pg.click('#sheet [data-dg-marks]');
  ok(await pg.evaluate(() => document.querySelector('#sheet').hidden && !document.querySelector('#legend').hidden && document.querySelector('#legend').textContent.trim().length > 20), 'DG-19a 行を押すと印の説明と「目印を出す」が出る');
  await pg.click('#legendBtn');
  ok(await pg.evaluate(() => !document.querySelector('#sheet').hidden && document.querySelector('#legend').hidden), 'DG-19b もう一度「ヘルプ」で一覧');
  // DG-27 すべてのタブ × かんたん・くわしい × 文字の大きさで、同じ形
  const who = await pg.evaluate(() => { const o = {}, keep = D().currentUser; for (const u of D().users) { D().currentUser = u.id; const k = isAdmin() ? '区域係' : (u.leader || u.role === 'leader' || (window.isLeader && isLeader())) ? '司会者' : '伝道者'; if (!o[k]) o[k] = u.id; } D().currentUser = keep; return o; });
  ok(who['区域係'] && who['伝道者'], 'DG-27 役割の見本がそろう', who);
  for (const [role, uid] of Object.entries(who)) for (const mode of ['simple', 'detail']) for (const size of ['normal', 'xlarge']) {
    await pg.evaluate(uid => { closeSheet(); D().currentUser = uid; Store.save(); uiLoad(); }, uid);
    await ui(pg, { mode, size, fFollow: 'on' }); await setReady(pg, true); await pg.evaluate(() => renderAll());
    const tabs = await pg.evaluate(() => [...document.querySelectorAll('#tabs button[data-view]')].filter(b => !b.hidden && b.getClientRects().length).map(b => b.dataset.view));
    const v = [];
    for (const t of tabs) {
      await pg.evaluate(t => { closeSheet(); showView(t); }, t); await pg.click('#legendBtn');
      v.push([t, await pg.evaluate(() => { const h = document.querySelector('#sheet').cloneNode(true), m = h.querySelector('[data-dg-marks]'); if (m) m.remove(); const f = document.querySelector('#sheet .dg-fold'), vis = () => [...document.querySelectorAll('#sheet [data-dg-play]')].filter(e => e.checkVisibility()).length, c0 = vis(); f.querySelector('summary').click(); const c1 = vis(); h.querySelector('.dg-fold').removeAttribute('open'); return { html: h.innerHTML, marks: !!m, c: [c0, c1] }; })]);
    }
    ok(tabs.length >= 3 && v.every(([t, x]) => x.html === v[0][1].html && x.c.join() === (t === 'map' ? '0,6' : '6,0') && x.marks === (t === 'map')) && (await listIds(pg)).join() === (mode === 'detail' ? HAVED : HAVE).join(), `DG-27 [${role}・${mode}・${size}] ${tabs.join('・')}：同じ6本。地図だけ、印の行があり、動画ははじめ1行にたたむ`, v.map(([t, x]) => [t, x.marks, x.c, x.html.length]));
  }
  await ui(pg, { mode: 'simple', size: 'normal' }); await pg.evaluate(() => { closeSheet(); showView('map'); });
  const s = await settingsFirst(pg); ok(s.rows === 0, 'DG-3a かんたん：設定には動画の入口を置かない', s);
  await ui(pg, { mode: 'detail' });
  const d = await settingsFirst(pg); ok(d.rows === 0, 'DG-3b くわしく：設定には動画の入口を置かない', d);
  await openLegend(pg);
  const det = await listIds(pg);
  ok(det.join() === HAVED.join() && !/かんたん表示/.test(await pg.textContent('#sheet')), 'DG-6a くわしい表示では、くわしい表示の画面の6本', det);
  await ui(pg, { mode: 'simple' });
  await pg.evaluate(() => { closeSheet(); window.__toasts = []; const t = document.querySelector('#toast'); new MutationObserver(() => window.__toasts.push(t.textContent)).observe(t, { childList: true, subtree: true }); });
  await pg.evaluate(() => { showView('cards'); }); await pg.waitForTimeout(1800);
  await pg.evaluate(() => { showView('map'); const t = D().territories.find(x => D().houses.some(h => h.terr === x.id)) || D().territories[0]; if (t) selectTerr(t.id, { toast: false }); }); await pg.waitForTimeout(2500);
  const toasts = await pg.evaluate(() => window.__toasts.filter(x => /動画/.test(x)));
  ok(!toasts.length, 'DG-4 動画のお知らせの帯は出ない', toasts);

  await pg.route('**/douga/*.mp4', () => { /* 返事をしない：読み込みの失敗と競争しないように */ });
  await pg.evaluate(() => { DOUGA.list.find(v => v.id === 'record-simple').audio = false; dougaPlay('record-simple'); });
  ok(await pg.evaluate(() => !document.querySelector('#dougaPop [data-dg-snd]')), 'DG-5a 音のない動画に「音を出す」がない');
  ok(await pg.evaluate(() => /OpenStreetMap/.test(document.querySelector('#dougaPop').textContent)), 'DG-7b 再生の画面に出典');
  await pg.evaluate(() => { document.querySelector('#dougaPop [data-dg-pop-close]').click(); DOUGA.list.find(v => v.id === 'record-simple').audio = true; dougaPlay('record-simple'); });
  ok(await pg.evaluate(() => !!document.querySelector('#dougaPop [data-dg-snd]')), 'DG-5b 音のある動画には「声を出す」が出る');
  ok(await pg.evaluate(() => document.querySelector('#dougaPop video').muted), 'DG-5c はじめは音なし（訪問先でいきなり鳴らない）');
  await pg.click('#dougaPop [data-dg-snd]');
  ok(await pg.evaluate(() => !document.querySelector('#dougaPop video').muted && /消す/.test(document.querySelector('#dougaPop [data-dg-snd]').textContent)), 'DG-5d 押すと声が出る');
  await pg.evaluate(() => { document.querySelector('#dougaPop [data-dg-pop-close]').click(); dougaPlay('record-simple'); });
  ok(await pg.evaluate(() => document.querySelector('#dougaPop video').muted), 'DG-5e 次に開いたときも、はじめは音なし');
  await pg.evaluate(() => document.querySelector('#dougaPop [data-dg-pop-close]').click());
  for (const m of ['simple', 'detail']) for (const guide of ['auto', 'on']) { // 動画の入口は「ヘルプ」だけ
    await ui(pg, { mode: m, guide });
    const hc = await pg.evaluate(() => { showView('home'); dougaHomeCard(); return document.querySelector('#homeDouga').innerHTML; });
    ok(hc === '', `DG-17 ホームに動画や練習の枠を出さない（${m}・${guide}）`, hc);
  }
  ok(await pg.evaluate(() => { dougaOpenList('map'); return !/練習/.test(document.querySelector('#sheet').textContent); }), 'DG-18 動画の一覧に練習のボタンがない');
  await ctx.close();
}
for (const [vp, q] of [[{ width: 320, height: 568 }, 'とても小さいスマホ'], [{ width: 390, height: 700 }, 'スマホ'], [{ width: 1366, height: 650 }, 'パソコン']]) {
  const { ctx, pg } = await open('', vp);
  await pg.route('**/douga/*.jpg', r => r.fulfill({ path: new URL('../douga/' + r.request().url().split('/').pop(), import.meta.url).pathname, contentType: 'image/jpeg' }));
  await pg.route('**/douga/*.mp4', () => { /* 返事をしない：読み込み中の大きさ（表紙の縦長）で測る */ });
  await setReady(pg, true);
  await ui(pg, { mode: 'simple' });
  await pg.evaluate(() => dougaPlay('record-simple'));
  await pg.waitForTimeout(800);
  await pg.evaluate(() => { const v = document.querySelector('#dougaPop video'); if (v) v.style.height = '2000px'; }); // 縦長の動画（720x960）が上限いっぱいになった形で測る
  const r = await pg.evaluate(() => ({ video: !!document.querySelector('#dougaPop video'), b: document.querySelector('#dougaPop [data-dg-pop-close]').getBoundingClientRect().bottom, h: innerHeight }));
  ok(r.video && r.b <= r.h, `DG-9 [${q}] 再生の画面の「閉じる」が送らずに押せる`, r);
  if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/play-${vp.width}.png` });
  await ctx.close();
}
{
  const { ctx, pg } = await open('?lang=es');
  await setReady(pg, true);
  await ui(pg, { mode: 'simple', guide: 'on' });
  await openLegend(pg);
  ok(await pg.evaluate(() => !document.querySelector('#legend').hidden && document.querySelector('#sheet').hidden), 'DG-6b スペイン語：地図では印の見かたがすぐ開く');
  ok((await settingsFirst(pg)).rows === 0, 'DG-6c スペイン語：設定に行がない');
  await ctx.close();
}
{
  const { ctx, pg } = await open('?renshu=1&m=simple');
  await setReady(pg, true);
  await openLegend(pg);
  ok(await pg.evaluate(() => !document.querySelector('#legend').hidden && document.querySelector('#sheet').hidden), 'DG-8a 練習モードでは動画を出さない');
  await ctx.close();
}
//  DG-10 「？」は上の帯（歯車の横）。地図では印の見かた、ほかのタブでは動画の一覧だけ
{
  const { ctx, pg } = await open('', { width: 320, height: 568 });
  await ui(pg, { mode: 'simple', size: 'xlarge' });
  await setReady(pg, false);
  const vis = v => pg.evaluate(v => { showView(v); const b = document.querySelector('#legendBtn'); return !b.hidden && b.getBoundingClientRect().width > 0; }, v);
  ok(await pg.evaluate(() => !!document.querySelector('header.top #legendBtn')), 'DG-10a 上の帯にある');
  ok(await vis('map'), 'DG-10b 地図には、動画がなくても出る');
  ok(!await vis('home') && !await vis('cards'), 'DG-10c 動画がなければ、ほかのタブには出ない');
  await setReady(pg, true);
  ok(await vis('home') && await vis('cards'), 'DG-10d 動画があれば、ほかのタブにも出る');
  await pg.click('#legendBtn');
  const l = await listIds(pg);
  ok(l.join() === HAVE.join(), 'DG-10e 区域カードでも同じ順', l);
  ok(await pg.evaluate(() => document.querySelector('#legend').hidden && !/印の見かた|この地図に出ている印/.test(document.querySelector('#sheet').textContent)), 'DG-10f 地図の印の内容は出さない');
  await pg.evaluate(() => closeSheet());
  await vis('map'); await pg.click('#legendBtn'); await pg.click('#sheet [data-dg-marks]'); await pg.waitForTimeout(200);
  const g = await pg.evaluate(() => { const r = document.querySelector('#legend'), b = document.querySelector('header.top').getBoundingClientRect(), c = r.getBoundingClientRect(); return { shown: !r.hidden, gap: c.top - b.bottom, bottom: c.bottom, h: innerHeight }; });
  ok(g.shown && g.gap >= 0 && g.bottom <= g.h, 'DG-10g 地図では、印の見かたが画面の中に開く', g);
  const hd = await pg.evaluate(() => { const q = document.querySelector('#legendBtn').getBoundingClientRect(), s = document.querySelector('#btnUi').getBoundingClientRect(); return { q: q.right, s: s.right, sl: s.left, w: innerWidth, qw: q.width, o: document.documentElement.scrollWidth }; });
  ok(hd.s <= hd.w && hd.q <= hd.sl && hd.qw >= 36 && hd.o <= hd.w, 'DG-10h 小さい画面・特大の文字でも上の帯に収まる', hd);
  if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/head-320.png` });
  ok(await pg.evaluate(() => { toggleLegend(false); setMode('draw'); const h = document.querySelector('#legendBtn').hidden; setMode('normal'); return h && !document.querySelector('#legendBtn').hidden; }), 'DG-10i 線を引くあいだは出ない');
  ok(await pg.evaluate(() => { showView('admin'); return currentView !== 'admin' || !document.querySelector('#legendBtn').hidden; }), 'DG-10j 係の画面にも出る');
  await ctx.close();
}
//  DG-24 小さい画面・文字とても大きくでも、印の行と動画の行が送らずに見える
for (const vp of [{ width: 320, height: 568 }, { width: 360, height: 640 }, { width: 390, height: 664 }]) {
  const { ctx, pg } = await open('', vp);
  await ui(pg, { mode: 'detail', size: 'xlarge' }); await setReady(pg, true); await openLegend(pg);
  const r = await pg.evaluate(() => [...document.querySelectorAll('#sheet .dg-row')].slice(0, 2).map(e => { const b = e.getBoundingClientRect(); return b.bottom <= innerHeight + 1 && b.right <= innerWidth; }));
  ok(r.length === 2 && r.every(Boolean), `DG-24 ${vp.width}x${vp.height} とても大きくで、印の行と動画の行が見える`, r);
  await ctx.close();
}
//  DG-25 再生・声・速さ・進み具合のバーは、ふつうの動画のように動画の上に重ねる
await Promise.all([{ width: 390, height: 664 }, { width: 320, height: 568 }, { width: 667, height: 331 }].map(async vp => {
  const ctx = await b.newContext({ viewport: vp, hasTouch: true, timezoneId: 'Asia/Tokyo', locale: 'ja-JP', serviceWorkers: 'block' });
  const pg = await ctx.newPage(), n = `${vp.width}x${vp.height}`;
  pg.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 400)));
  await pg.route('**/*', r => /gsi\.go\.jp|tile\.openstreetmap|fonts\.g|script\.google|open-meteo/.test(r.request().url()) ? r.abort() : r.continue());
  await pg.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: CFG }));
  const fs = await import('node:fs'); // 簡単なサーバーは途中からの読み出し（Range）ができないので、GitHub Pages と同じ返事をここで作る
  await pg.route('**/douga/*.mp4', r => { const f = fs.readFileSync(new URL('../douga/' + r.request().url().split('/').pop(), import.meta.url)), m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || 'bytes=0-'), from = +m[1], to = m[2] ? +m[2] : f.length - 1; r.fulfill({ status: 206, headers: { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${to}/${f.length}` }, body: f.subarray(from, to + 1) }); });
  await pg.goto(`http://localhost:${port}/index.html`);
  await pg.waitForFunction(() => typeof Store !== 'undefined' && Store.data && window.DOUGA); await pg.waitForTimeout(1200);
  await pg.evaluate(() => { document.querySelectorAll('#splash,#hello,#news').forEach(e => { e.hidden = true; e.style.display = 'none'; }); });
  await ui(pg, { mode: 'simple' });
  await pg.evaluate(() => dougaPlay('record-simple'));
  const on = () => pg.evaluate(() => document.querySelector('#dougaPop .dg-ov').classList.contains('on'));
  const cur = () => pg.evaluate(() => document.querySelector('#dougaPop video').currentTime);
  if (!await pg.waitForFunction(() => document.querySelector('#dougaPop video').currentTime > .3, null, { timeout: 8000 }).then(() => true, () => false)) { ok(false, `DG-25 ${n} 動画が再生できない（H.264 のブラウザが要る）`); await ctx.close(); return; }
  const g = await pg.evaluate(() => { const st = document.querySelector('#dougaPop .dg-stage').getBoundingClientRect(), R = [...document.querySelectorAll('#dougaPop .dg-ov button,#dougaPop .dg-track,#dougaPop .dg-time')].map(e => e.getBoundingClientRect()); const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; return { n: R.length, inside: R.every(r => r.left >= st.left && r.right <= st.right && r.top >= st.top && r.bottom <= st.bottom), over: R.some((a, i) => R.some((b, j) => i < j && hit(a, b))), close: document.querySelector('#dougaPop [data-dg-pop-close]').getBoundingClientRect().bottom <= innerHeight, others: document.querySelectorAll('#dougaPop>.dg-ctl,#dougaPop>.dg-snd').length }; });
  ok(g.n === 5 && g.inside && !g.over && g.close && !g.others, `DG-25a ${n} 操作と時間が動画の中に収まり、重ならない`, g);
  await pg.tap('#dougaPop [data-dg-pp]'); await pg.waitForTimeout(4600);
  ok(await on() && await pg.evaluate(() => document.querySelector('#dougaPop video').paused && document.querySelector('[data-dg-pp]').getAttribute('aria-label') === '再生'), `DG-25b ${n} 止めると、操作は出たまま`);
  const sk = await pg.locator('#dougaPop .dg-seek').boundingBox();
  await pg.touchscreen.tap(sk.x + sk.width * .5, sk.y + sk.height / 2); await pg.waitForTimeout(400);
  const c = await cur(); ok(c > 20 && c < 31, `DG-25c ${n} バーを押した所に動く`, c);
  ok(/^0:2\d \/ 0:4\d$/.test(await pg.textContent('#dougaPop .dg-time')), `DG-25d ${n} 時間の表示`, await pg.textContent('#dougaPop .dg-time'));
  await pg.tap('#dougaPop [data-dg-pp]'); await pg.waitForTimeout(4600);
  ok(!await on() && await cur() > c + 2, `DG-25e ${n} 再生中は、少したつと消える`);
  const v = await pg.locator('#dougaPop video').boundingBox();
  await pg.touchscreen.tap(v.x + v.width / 2, v.y + v.height / 2); await pg.waitForTimeout(100);
  ok(await on() && !await pg.evaluate(() => document.querySelector('#dougaPop video').paused), `DG-25f ${n} 動画を押すと出るだけ（止まらない）`);
  // DG-26 なぞる：元の場所で離す・途中で中断・終わりまで行って戻す（独立監査 H-1・M-2）
  const X = f => sk.x + 12 + (sk.width - 24) * f, Y = sk.y + sk.height / 2, st = () => pg.evaluate(() => ({ t: document.querySelector('#dougaPop video').currentTime, txt: document.querySelector('#dougaPop .dg-time').textContent, p: document.querySelector('#dougaPop video').paused, end: !document.querySelector('#dougaPop .dg-end').hidden }));
  await pg.mouse.move(X(.4), Y); await pg.mouse.down(); await pg.mouse.move(X(1), Y, { steps: 4 }); await pg.waitForTimeout(500);
  const e1 = await st(); await pg.mouse.move(X(.4), Y, { steps: 4 }); await pg.waitForTimeout(300); await pg.mouse.up(); await pg.waitForTimeout(1500);
  const e2 = await st(); ok(!e1.end && !e2.end && !e2.p && e2.t > 20.5 && e2.t < 24 && e2.txt.startsWith('0:2'), `DG-26a ${n} 終わりまでなぞって戻しても、続きが見られる`, { e1, e2 });
  await pg.mouse.move(X(.5), Y); await pg.mouse.down();
  await pg.evaluate(() => { const t = document.querySelector('#dougaPop .dg-track'); for (let i = 0; i < 20; i++) t.dispatchEvent(new PointerEvent('pointercancel', { pointerId: i, bubbles: true })); });
  await pg.waitForTimeout(1500); const e3 = await st(); await pg.mouse.up(); ok(!e3.p && [0, .5].some(d => e3.txt.startsWith('0:' + Math.floor(e3.t - d))), /* 時間の表示は約0.25秒ごとに変わるので、秒の変わり目の遅れは許す */ `DG-26b ${n} 途中で中断されても、時間が止まらない`, e3);
  await pg.mouse.move(X(1), Y); await pg.mouse.down(); await pg.waitForTimeout(300); await pg.mouse.up(); await pg.waitForTimeout(500);
  ok((await st()).end && await pg.evaluate(() => document.querySelector('#dougaPop .dg-ov').inert), `DG-26c ${n} 終わりで離すと「もう一度／次」が出る`, await st());
  await pg.click('#dougaPop [data-dg-again]'); await pg.waitForTimeout(800);
  await pg.focus('#dougaPop .dg-seek'); const k0 = await cur(); await pg.keyboard.press('ArrowRight'); await pg.waitForTimeout(200); const k1 = await cur();
  ok(k1 - k0 > 4.5 && k1 - k0 < 6.5, `DG-26d ${n} 矢印キーで5秒進む`, [k0, k1]);
  await ctx.close();
}));
//  DG-11 「未送信」の札と更新ボタンが同時に出ても、上の帯がはみ出さない（監査 High）
for (const q of ['', '?lang=es']) for (const w of [320, 360, 390]) for (const real of [true, false]) {
  const { ctx, pg } = await open(q, { width: w, height: 700 });
  await ui(pg, { mode: 'simple' });
  await setReady(pg, true);
  const r = await pg.evaluate(real => {
    showView('map');
    const $ = s => document.querySelector(s);
    if (real) { $('#modePill').hidden = true; $('#whoSel').hidden = true; $('#whoLabel').textContent = ''; $('#whoName').hidden = false; $('#whoName').textContent = '見本 はな子さん'; }
    const s = $('#syncState'); s.hidden = false; s.textContent = '未送信12件'; $('#btnUpd').hidden = false;
    const g = $('#btnUi').getBoundingClientRect(), b = $('#legendBtn').getBoundingClientRect();
    return { gear: Math.round(g.right), qw: Math.round(b.width), who: Math.round((real ? $('#whoName') : $('#whoSel')).getBoundingClientRect().width), w: innerWidth, sw: document.documentElement.scrollWidth };
  }, real);
  // 使う人の名前は、本番の形（名前の表示）で 360px 以上なら読める幅を残す
  ok(r.gear <= r.w && r.sw <= r.w && r.qw >= 40 && (real || r.who >= 44), `DG-11 [${q ? 'es' : 'ja'} ${w}px ${real ? '本番の形' : '試作版'}] 上の帯がはみ出さない`, r);
  await ctx.close();
}
//  DG-12 「？」を開いたまま別のタブに移っても、押されたままの色が残らない
{
  const { ctx, pg } = await open();
  await setReady(pg, true);
  await openLegend(pg); await pg.click('#sheet [data-dg-marks]');
  ok(await pg.evaluate(() => { showView('cards'); return document.querySelector('#legendBtn').getAttribute('aria-expanded') === 'false'; }), 'DG-12a 別のタブでは押されたままにしない');
  ok(await pg.evaluate(() => { showView('map'); return document.querySelector('#legendBtn').getAttribute('aria-expanded') === String(!document.querySelector('#legend').hidden); }), 'DG-12b 地図に戻ると、開いているパネルと合う');
  await ctx.close();
}
//  DG-13 印だけの「？」は分かりにくい → 丸に「？」の印と「ヘルプ」の文字
for (const [q, word] of [['', 'ヘルプ'], ['?lang=es', 'Ayuda']]) {
  const { ctx, pg } = await open(q);
  await pg.waitForTimeout(600);
  await pg.evaluate(() => showView('map')); await pg.waitForTimeout(200); // 訳は少しあとで入る
  const r = await pg.evaluate(() => { const b = document.querySelector('#legendBtn'), t = b.querySelector('.qlbl'); return { svg: !!b.querySelector('svg circle'), text: t ? t.textContent.trim() : '', size: t ? parseFloat(getComputedStyle(t).fontSize) : 0, label: b.getAttribute('aria-label') || '' }; });
  ok(r.svg && r.text === word && r.size >= 11 && r.label.includes(word), `DG-13 丸の印と「${word}」の文字`, r);
  await ctx.close();
}
//  DG-16 公開する形：置いた動画と表紙が本当にあり、設定を変えなくても一覧に6本出る
{
  const { ctx, pg } = await open();
  const v = await pg.evaluate(() => DOUGA.list.filter(x => x.ready).map(x => ({ file: x.file.ja, poster: x.poster, audio: x.audio, sec: x.sec })));
  const missing = v.flatMap(x => [x.file, x.poster]).filter(f => !fs.existsSync(new URL('../douga/' + f, import.meta.url)));
  ok(v.length === 12 && !missing.length, 'DG-16 動画（6本×2つの表示）と表紙がある', { n: v.length, missing });
  const { execFileSync } = await import('node:child_process');
  const info = v.map(x => { try { const o = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', new URL('../douga/' + x.file, import.meta.url).pathname])); return { f: x.file, a: o.streams.some(t => t.codec_type === 'audio'), want: !!x.audio, d: Math.abs(Number(o.format.duration) - x.sec) }; } catch (e) { return null; } });
  if (info.every(Boolean)) ok(info.every(x => x.a === x.want && x.d < 1), 'DG-20 声が入っていて、秒数が合う', info); else console.log('--  DG-20 ffprobe がないので飛ばした');
  await ctx.close();
}
ok(!errs.length, 'DG-8b 画面のエラーがない', errs);
await b.close();
console.log(`${all - ng}/${all}`); process.exit(ng ? 1 : 0);
