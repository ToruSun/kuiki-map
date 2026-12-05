/* =========================================================
   gaikokugo-imp.js  外国語の家の取り込み（区域係だけ）

   ・入口：区域係の画面 ＞ 区域 ＞ 家の印 ＞「外国語」の「一覧から取り込む」
   ・読めるもの：KML/KMZ のピン、エクセル・CSV（緯度・経度の列があるもの）
     住所だけの一覧（緯度・経度がない）は、まだ読めない（場所を調べるしくみは、尊重の取り込みと一緒にまとめる予定）
   ・流れ：読む → 言語の書き方をそろえる → 近くの家につなぐ → 確かめて入れる
       ・部屋番号があれば、40m 以内の集合住宅のその部屋に
       ・部屋番号がなければ、25m 以内のいちばん近い一戸建てに
       ・近くに家がなければ、その場所に仮の家を置く（えらべる）
       ・つないだ印は「未確認」（u:1）。外国語の画面の一覧で1件ずつ「これでよい」にする
   ・取り込みの番号（s：imp-月日＋a,b…）を全部の印に付ける。外国語の画面で、その取り込みの分だけ取り消せる
     （確かめずみの印・記録のある家は残す）
   ・元の書きこみ（a）は区域係だけが見る（サーバーが係以外に渡さない）。名前・電話番号の列は読まない

   index.html：gaikokugo.js の次に <script src="gaikokugo-imp.js"></script>
   ========================================================= */
(function () {
  'use strict';
  if (typeof Store === 'undefined' || typeof D !== 'function' || typeof LANGS === 'undefined') return;

  const APT_M = 40, HOUSE_M = 25;

  /* 言語の書き方をそろえる表（日本語の名前・英語・ふつうの書き方 → LANGS のコード） */
  const ALIAS = {
    en: ['英語', '英', 'english', 'en', 'eng'],
    zh: ['中国語', '中国', '中', '北京語', '広東語', 'chinese', 'mandarin', 'zh'],
    ne: ['ネパール語', 'ネパール', 'nepali', 'ne'],
    es: ['スペイン語', 'スペイン', 'spanish', 'español', 'espanol', 'es'],
    ko: ['韓国語', '韓国', '朝鮮語', 'ハングル', 'korean', 'ko'],
    tl: ['タガログ語', 'タガログ', 'フィリピン語', 'tagalog', 'filipino', 'tl'],
    sgn: ['手話', '日本手話', 'sign language', 'sgn'],
    vi: ['ベトナム語', 'ベトナム', 'vietnamese', 'vi'],
    pt: ['ポルトガル語', 'ポルトガル', 'ブラジル', 'portuguese', 'português', 'pt'],
    si: ['シンハラ語', 'シンハラ', 'シンハリ', 'sinhala', 'sinhalese', 'si'],
    ta: ['タミル語', 'タミル', 'tamil', 'ta'],
    hi: ['ヒンディー語', 'ヒンディ語', 'ヒンディー', 'hindi', 'hi'],
    km: ['クメール語', 'クメール', 'カンボジア語', 'khmer', 'km'],
    id: ['インドネシア語', 'インドネシア', 'indonesian', 'id'],
    my: ['ミャンマー語', 'ビルマ語', 'ミャンマー', 'burmese', 'myanmar', 'my']
  };
  const ALIAS_LIST = [];
  Object.keys(ALIAS).forEach(c => { if (LANG_IDX[c] !== undefined) ALIAS[c].forEach(w => ALIAS_LIST.push([w.toLowerCase(), c])); });
  ALIAS_LIST.sort((a, b) => b[0].length - a[0].length); // 長い書き方から先に見る（「中国語」を「中」より先に）
  const nfkc = s => String(s == null ? '' : s).normalize('NFKC').trim();
  /* セルの値（言語の列）：全体が書き方の表のどれかか */
  function langOfCell(s) {
    const t = nfkc(s).toLowerCase(); if (!t) return '';
    const hit = ALIAS_LIST.find(([w]) => w === t);
    return hit ? hit[1] : null; // null＝書いてあるが分からない
  }
  /* 文の中の言語（KML のピンの名前・説明）：「〇〇語」と、書き方の表の長い名前（2文字以上・英字は3文字以上）を探す */
  function langInText(s) {
    const t = nfkc(s).toLowerCase(); if (!t) return { code: '', word: '' };
    const hit = ALIAS_LIST.find(([w]) => (/^[a-z]+$/.test(w) ? w.length >= 4 && new RegExp('\\b' + w + '\\b').test(t) : w.length >= 2 && t.includes(w)));
    if (hit) return { code: hit[1], word: hit[0] };
    const m = /([ァ-ヶー]{2,}語|手話)/.exec(nfkc(s));
    return m ? { code: null, word: m[1] } : { code: '', word: '' };
  }
  const ROOM_RE = /(?<![\d.／/])(\d{1,2}\s*-\s*\d{3,4}|\d{3,4})\s*号室?(?![\d])/;
  const ROOM_CELL = /^\s*(\d{1,2}\s*-\s*\d{3,4}|\d{1,4}[A-Za-z]?)\s*(号室|号)?\s*$/;
  function roomOf(s, cell) {
    const t = nfkc(s); if (!t) return '';
    const m = (cell ? ROOM_CELL : ROOM_RE).exec(t);
    return m ? m[1].replace(/\s/g, '') : '';
  }
  function dateOf(s) {
    if (s instanceof Date && !isNaN(s)) return s.toISOString().slice(0, 10);
    const m = /((?:19|20)\d\d)\s*[年./／-]\s*(\d{1,2})(?:\s*[月./／-]\s*(\d{1,2}))?/.exec(nfkc(s));
    if (!m) return '';
    return `${m[1]}-${String(m[2]).padStart(2, '0')}` + (m[3] ? `-${String(m[3]).padStart(2, '0')}` : '');
  }

  /* ---------- 読む ---------- */
  async function readKml(file) {
    const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    let text;
    if (head[0] === 0x50 && head[1] === 0x4B) {
      await loadScript(LIB.zip);
      const zip = await window.JSZip.loadAsync(file);
      const f = zip.file('doc.kml') || zip.file(/\.kml$/i)[0];
      if (!f) throw new Error('KMZ の中に KML がありません');
      text = await f.async('string');
    } else text = await file.text();
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    const rows = [];
    Array.from(doc.getElementsByTagName('Placemark')).forEach((pm, i) => {
      const pt = pm.getElementsByTagName('Point')[0]; if (!pt) return;
      const co = ((pt.getElementsByTagName('coordinates')[0] || {}).textContent || '').trim().split(/[\s,]+/);
      const lng = Number(co[0]), lat = Number(co[1]);
      const nm = ((pm.getElementsByTagName('name')[0] || {}).textContent || '').trim();
      const ds = ((pm.getElementsByTagName('description')[0] || {}).textContent || '').replace(/<[^>]*>/g, ' ').trim();
      let fol = pm.parentNode, folder = '';
      while (fol && fol.nodeName !== 'Folder' && fol.nodeName !== 'Document') fol = fol.parentNode;
      if (fol) { const n = Array.from(fol.childNodes).find(c => c.nodeName === 'name'); folder = n ? n.textContent.trim() : ''; }
      const all = [nm && !ds.includes(nm) ? nm : '', ds].filter(Boolean).join(' ／ ');
      const lg = langInText(all);
      rows.push({ i: i + 1, lat, lng, code: lg.code, word: lg.word, room: roomOf(ds) || roomOf(nm), date: dateOf(all), a: all.slice(0, 200), folder });
    });
    return rows;
  }
  const HEAD = {
    lat: /^(緯度|lat|latitude|y)$/i, lng: /^(経度|lng|lon|long|longitude|x)$/i,
    lang: /言語|言葉|ことば|language|lang/i, room: /部屋|号室|room/i, date: /登録日|日付|登録|date/i,
    a: /書きこみ|書き込み|元の文|元の住所|住所|メモ|備考|address|memo|note/i, bld: /建物/i, no: /区域番号|区域/
  };
  async function readSheet(file) {
    await loadScript(LIB.xlsx);
    const isCsv = /\.(csv|tsv|txt)$/i.test(file.name || '');
    const wb = isCsv ? window.XLSX.read(await file.text(), { type: 'string', raw: true }) : window.XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    const names = wb.SheetNames.slice().sort((a, b) => (/外国/.test(b) ? 1 : 0) - (/外国/.test(a) ? 1 : 0)); // 「外国語」のシートを先に
    for (const n of names) {
      const data = window.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' });
      const hi = data.slice(0, 10).findIndex(r => r.some(c => HEAD.lat.test(nfkc(c))) && r.some(c => HEAD.lng.test(nfkc(c))));
      if (hi < 0) continue;
      const hd = data[hi].map(nfkc), col = {};
      // 名前・電話番号の列は使わない（読まない）
      const pick = (re, not) => hd.findIndex((c, i) => re.test(c) && !/名前|氏名|電話|tel/i.test(c) && !(not || []).includes(i));
      col.lat = hd.findIndex(c => HEAD.lat.test(c)); col.lng = hd.findIndex(c => HEAD.lng.test(c));
      col.lang = hd.findIndex(c => HEAD.lang.test(c) && !/コード|code/i.test(c));
      col.code = hd.findIndex(c => HEAD.lang.test(c) && /コード|code/i.test(c));
      col.room = pick(HEAD.room); col.date = pick(HEAD.date); col.bld = pick(HEAD.bld);
      col.a = pick(HEAD.a, [col.bld]); col.no = hd.findIndex(c => HEAD.no.test(c));
      const rows = [];
      data.slice(hi + 1).forEach((r, j) => {
        const lat = Number(r[col.lat]), lng = Number(r[col.lng]);
        if (!r.some(c => nfkc(c))) return;
        const raw = col.lang >= 0 ? nfkc(r[col.lang]) : '';
        let code = col.code >= 0 ? langOfCell(r[col.code]) : '';
        if (!code) code = raw ? langOfCell(raw) : '';
        if (code === null && raw) { const t = langInText(raw); code = t.code === '' ? null : t.code; }
        const bld = col.bld >= 0 ? nfkc(r[col.bld]) : '', memo = col.a >= 0 ? nfkc(r[col.a]) : '';
        const room = col.room >= 0 ? roomOf(r[col.room], true) : '';
        rows.push({ i: hi + j + 2, lat, lng, code: code || (raw ? null : ''), word: raw, room, date: col.date >= 0 ? dateOf(r[col.date]) : '',
          a: [bld, room ? room + '号室' : '', memo].filter(Boolean).join(' ／ ').slice(0, 200), no: col.no >= 0 ? nfkc(r[col.no]) : '' });
      });
      return { rows, sheet: n };
    }
    return { rows: [], sheet: '' };
  }

  /* ---------- 家につなぐ ---------- */
  function plan(rows, opt) {
    const hs = D().houses.filter(h => isFinite(h.lat) && isFinite(h.lng) && h.lat != null);
    const used = new Set();
    rows.forEach(r => {
      r.st = ''; r.key = ''; r.h = null; r.m = null; r.why = '';
      const code = r.code || opt.map[r.word] || '';
      r.l = code;
      if (!isFinite(r.lat) || !isFinite(r.lng) || !r.lat) { r.st = 'skip'; r.why = '緯度・経度がない'; return; }
      if (!code) { r.st = 'skip'; r.why = r.word ? `言語「${r.word}」をえらんでいない` : '言語が書いていない'; return; }
      let best = null;
      for (const h of hs) {
        const m = distM([r.lat, r.lng], [h.lat, h.lng]);
        if (r.room) {
          if (h.type !== 'apt' || m > APT_M) continue;
          const u = h.units.find(x => String(x) === r.room || String(uName(h, x)) === r.room);
          const sc = m - (u ? 1000 : 0);
          if (!best || sc < best.sc) best = { h, m, u, sc };
        } else if (h.type !== 'apt' && m <= HOUSE_M && (!best || m < best.m)) best = { h, m };
      }
      if (r.room && best && !best.u) { r.st = 'skip'; r.why = `近くの集合住宅に${r.room}号室がない`; r.h = best.h; return; }
      if (!best) {
        if (r.room) { r.st = 'skip'; r.why = `${APT_M}m 以内に集合住宅がない`; return; }
        if (!opt.prov) { r.st = 'skip'; r.why = `${HOUSE_M}m 以内に家がない`; return; }
        r.st = 'prov'; return;
      }
      const key = K(best.h.id, best.u || '');
      if (used.has(key)) { r.st = 'skip'; r.why = 'ほかの行と同じ家'; return; }
      const cur = langV(key);
      if (cur && cur.l && !opt.over) { r.st = 'skip'; r.why = cur.l === code ? 'もう同じ言語の印がある' : `もう${langName(cur.l)}の印がある（上書きしない）`; used.add(key); return; }
      used.add(key);
      Object.assign(r, { st: 'link', key, h: best.h, m: best.m, u: best.u || '' });
    });
    return rows;
  }

  function newImpId() {
    const d = new Date(), p = `imp-${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const have = new Set(Object.values(D().langs || {}).map(v => v && v.s).filter(Boolean));
    for (let i = 0; i < 26; i++) { const id = p + String.fromCharCode(97 + i); if (!have.has(id)) return id; }
    return p + uid().slice(-3);
  }
  const NAMES_KEY = 'kuiki-lgimp-names';
  const namesOf = () => { try { return JSON.parse(localStorage.getItem(NAMES_KEY) || '{}') || {}; } catch (e) { return {}; } };
  function nameSet(id, v) { try { const m = namesOf(); m[id] = v; localStorage.setItem(NAMES_KEY, JSON.stringify(m)); } catch (e) { /* この端末に控えられないだけ */ } }

  /* ---------- 画面 ---------- */
  window.openLangImport = function () {
    if (!isAdmin()) { toast('区域係だけが取り込めます'); return; }
    setSheet(headHtml(null, '外国語の家を取り込む', '') + `
      <p>外国語を話す家の一覧（ファイル）から、外国語の印をまとめて付けます。</p>
      <ul class="hint">
        <li>読めるもの：<b>KML・KMZ</b>（ピン）、<b>エクセル・CSV</b>（「緯度」「経度」の列がある表）</li>
        <li>言語・部屋・登録日・建物名・メモの列を使います。名前・電話番号の列は読みません</li>
        <li>住所だけの一覧（緯度・経度がない）は、まだ読めません</li>
        <li>つないだ印は「未確認」になります。あとで1件ずつ確かめます</li>
      </ul>
      <label class="btn primary block" style="text-align:center">ファイルをえらぶ<input type="file" id="lgiFile" accept=".kml,.kmz,.xlsx,.xls,.csv,.tsv" hidden></label>
      <button type="button" class="btn block" data-close>やめる</button>`);
    $('#lgiFile').onchange = async e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      toast('読んでいます…');
      try {
        let rows, sheet = '';
        if (/\.km[lz]$/i.test(f.name)) rows = await readKml(f);
        else ({ rows, sheet } = await readSheet(f));
        if (!rows.length) { infoSheet('読める行がありませんでした', /\.km[lz]$/i.test(f.name) ? 'ピン（点）が見つかりませんでした。' : '「緯度」「経度」の列のある表が見つかりませんでした。'); return; }
        const fold = new Set(rows.map(r => r.folder).filter(Boolean));
        review({ rows, file: f.name, sheet, warnRef: [...fold].some(n => /尊重|拒否/.test(n)) });
      } catch (err) {
        console.error(err);
        infoSheet('読めませんでした', esc(err && err.message ? err.message : String(err)));
      }
    };
  };

  function review(ctx) {
    const opt = ctx.opt || (ctx.opt = { prov: true, over: false, map: {} });
    const rows = plan(ctx.rows, opt);
    const unk = [...new Set(ctx.rows.filter(r => r.code === null && r.word).map(r => r.word))];
    const n = { link: 0, prov: 0, skip: 0 }; rows.forEach(r => n[r.st]++);
    const byL = {}; rows.filter(r => r.st !== 'skip').forEach(r => { byL[r.l] = (byL[r.l] || 0) + 1; });
    const why = {}; rows.filter(r => r.st === 'skip').forEach(r => { why[r.why] = (why[r.why] || 0) + 1; });
    setSheet(headHtml(null, '外国語の家を取り込む', esc(ctx.file) + (ctx.sheet ? '（' + esc(ctx.sheet) + '）' : '')) + `
      ${ctx.warnRef ? '<div class="notice"><b>「尊重」のフォルダがあります。</b>外国語の一覧か、ファイルをもう一度確かめてください。</div>' : ''}
      ${unk.length ? `<p class="q">言語の書き方をそろえる</p><p class="hint">区域マップの言語に合わない書き方です。どの言語にするかえらんでください（えらばない行は入れません）。</p>
        ${unk.map(w => `<label class="field"><span>${esc(w)}</span><select data-lgmap="${esc(w)}"><option value="">入れない</option>${LANGS.map(([l, nm]) => `<option value="${l}"${opt.map[w] === l ? ' selected' : ''}>${esc(nm)}</option>`).join('')}</select></label>`).join('')}` : ''}
      <p class="q">入れる印</p>
      <ul class="lgi-sum">
        <li>近くの家・部屋につなぐ（未確認）：<b>${n.link}件</b></li>
        <li>近くに家がないので、仮の家を置く（未確認）：<b>${n.prov}件</b></li>
        <li>入れない：<b>${n.skip}件</b>${Object.keys(why).length ? `<br><small class="muted">${Object.entries(why).map(([k, v]) => `${esc(k)} ${v}`).join('・')}</small>` : ''}</li>
      </ul>
      ${Object.keys(byL).length ? `<p class="hint">${Object.entries(byL).map(([l, c]) => `${esc(langName(l))} ${c}`).join('・')}</p>` : ''}
      <label class="check"><input type="checkbox" id="lgiProv"${opt.prov ? ' checked' : ''}> 近く（${HOUSE_M}m）に家がない場所には、仮の家を置く</label>
      <label class="check"><input type="checkbox" id="lgiOver"${opt.over ? ' checked' : ''}> もう外国語の印がある家も、上書きする</label>
      <p class="hint">部屋番号のある行は、${APT_M}m 以内の集合住宅のその部屋につなぎます。入れたあとは「外国語」の一覧の「未確認」を1件ずつ確かめてください。取り込みの番号ごとに、あとから取り消せます（確かめずみの印は残ります）。</p>
      <button type="button" class="btn primary block" id="lgiGo"${n.link + n.prov ? '' : ' disabled'}>${n.link + n.prov}件を入れる</button>
      <button type="button" class="btn block" data-close>やめる</button>`);
    $$('[data-lgmap]').forEach(s => s.onchange = () => { if (s.value) opt.map[s.dataset.lgmap] = s.value; else delete opt.map[s.dataset.lgmap]; review(ctx); });
    $('#lgiProv').onchange = e => { opt.prov = e.target.checked; review(ctx); };
    $('#lgiOver').onchange = e => { opt.over = e.target.checked; review(ctx); };
    $('#lgiGo').onclick = () => commitImport(ctx, rows);
  }

  function commitImport(ctx, rows) {
    const id = newImpId(), at = new Date().toISOString();
    const go = rows.filter(r => r.st === 'link' || r.st === 'prov');
    const hids = [...new Set(go.filter(r => r.h).map(r => r.h.id))];
    let nProv = 0;
    closeSheet();
    commitIn(hids, `外国語の印を${go.length}件入れました（${id}）`, () => {
      go.forEach(r => {
        let key = r.key;
        if (r.st === 'prov') {
          const h = { id: 'h' + uid(), terrId: terrOf(r.lat, r.lng), type: 'house', lat: r.lat, lng: r.lng, label: '', units: [], prov: true, imp: true, createdAt: at, createdBy: me().id };
          D().houses.push(h); key = K(h.id, ''); nProv++;
        }
        const v = { l: r.l, at, s: id, u: 1 };
        const a = [r.a, r.date && !dateOf(r.a) ? '登録 ' + r.date : ''].filter(Boolean).join(' ／ ').slice(0, 200);
        if (a) v.a = a;
        D().langs[key] = v;
      });
    });
    nameSet(id, { file: ctx.file, at, n: go.length });
    if (nProv) setTimeout(() => toast(`仮の家を${nProv}軒置きました。地図で確かめてください`), 2600);
  }

  /* ---------- 取り込みの一覧・取り消し・確かめ ---------- */
  window.langImports = function () {
    const m = D().langs || {}, g = {};
    for (const k in m) {
      const v = m[k]; if (!v || !v.s) continue;
      const x = g[v.s] || (g[v.s] = { id: v.s, n: 0, u: 0 });
      x.n++; if (v.u) x.u++;
    }
    const nm = namesOf();
    return Object.values(g).map(x => Object.assign(x, nm[x.id] || {})).sort((a, b) => String(b.id).localeCompare(String(a.id)));
  };
  window.langUnconfirmed = function () {
    const m = D().langs || {}, out = [];
    for (const k in m) if (m[k] && m[k].u) out.push(k);
    return out;
  };
  window.langConfirm = function (k) {
    const v = langV(k); if (!v || !v.u) return;
    const [hid] = parseKey(k);
    commitIn([hid], '確かめました', () => { const o = Object.assign({}, v); delete o.u; D().langs[k] = o; });
  };
  window.undoLangImport = function (id) {
    const m = D().langs || {}, keys = Object.keys(m).filter(k => m[k] && m[k].s === id);
    const drop = keys.filter(k => m[k].u), keep = keys.length - drop.length;
    const hids = [...new Set(drop.map(k => parseKey(k)[0]))];
    const provs = () => hids.map(houseById).filter(h => h && h.prov && h.imp && !houseHasRec(h) && !Object.keys(D().langs || {}).some(k => parseKey(k)[0] === h.id));
    setSheet(headHtml(null, 'この取り込みを取り消しますか', esc(id)) + `
      <ul><li>未確認の印 <b>${drop.length}件</b>を外します</li>
      ${keep ? `<li><b>確かめずみの ${keep}件は残します</b></li>` : ''}
      <li>この取り込みで置いた仮の家のうち、記録や印のない家は消します</li></ul>
      <button type="button" class="btn danger block" id="lgiUndo"${drop.length ? '' : ' disabled'}>取り消す</button>
      <button type="button" class="btn block" data-close>やめる</button>`);
    $('#lgiUndo').onclick = () => {
      closeSheet();
      commitIn(hids, `${id} の取り込みを取り消しました（${drop.length}件）`, () => { drop.forEach(k => { delete D().langs[k]; }); });
      // 印のなくなった仮の家は、仮の家を消すのと同じやり方で消す（サーバーにも消したことを送る）
      const ps = provs();
      ps.forEach(h => { const copy = clone(h); deleteHouseData(h.id); Store.pushHouse(copy, true); });
      if (ps.length) { buildIndex(); renderHouses(); }
    };
  };
})();
