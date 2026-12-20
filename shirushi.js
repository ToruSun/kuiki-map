/* =========================================================
   shirushi.js  印だけの取り込み（尊重・注意・訪問しない・外国語）

   方針：プロジェクトのメモ「方針：印の取り込みを1つにまとめる」。区域係だけ
   ・入口：係の画面 ＞ 区域 ＞「編集」＞「印だけ」／ 係の画面の「外国語」の「一覧から取り込む」（種類を外国語にして開く）
   ・5つの段階：1 読む（ファイル／スプレッドシート）→ 2 列と種類 → 3 場所を調べる → 4 家につなぐ → 5 確かめて入れる
   ・種類ごとの行き先（下の KIND）：
       尊重      … 今までの尊重の取り込み（kyohi.js の xlConfirm・kmlPlan、マイマップは kml-koushin.js）にそのまま渡す
       訪問しない … 今までの「訪問しない」の取り込み（kyohi.js の skConfirm。全件を地図で確かめる）にそのまま渡す
       注意・外国語 … ここで場所を調べ、家につなぎ、入れる（下の engine）
     → 今ある3つの取り込みの動き（自動でつなぐ・場所だけの印・上書き・注意の目印・控え）は変えない
   ・注意・外国語の印：取り込みの番号（imp-月日a…／スプレッドシートは sy-元）と「未確認」を付ける
       外国語 langs の値 { l, at, a: 元の書きこみ, s: 番号, u: 1（未確認）, p: [緯度, 経度]（元の位置） }
       注意 caution の値 { n, s: 'adm', at, im: 番号, ck: 1（未確認）, … }（家が無いときは「場所だけの注意」p: 1）
       どれも区域係だけが番号・未確認・元の書きこみを見る（サーバーが係以外に配らない）
   ・家が無い場所：外国語は仮の家（prov・imp）を置ける。注意は場所だけの印
   ・つながらなかった行（家をえらぶ・場所がだいたい・場所が分からない・家が無い）は、この端末に控え、
     「取り込んだ印」の一覧（タブ：全部・まだ・家が無い・仮（未確認）・一覧にない・履歴）から、あとで片づける
   ・確かめ方：集合住宅の一覧と同じ、地図の帯（これでよい・ほかを選ぶ・部屋・一覧へ・次の件）
   ・スプレッドシート：外の一覧と同じ取り込みの鍵で、印の一覧のスプレッドシート（Apps Script「区域マップへ印を送る」）が送る（mk_sync・gas/marks-in.gs）
   ・名前・電話番号の列は読まない（えらべない）

   index.html：gaikokugo.js の次に <script src="shirushi.js"></script>
   ========================================================= */
(function () {
  'use strict';
  if (typeof Store === 'undefined' || typeof D !== 'function' || typeof setSheet !== 'function' || typeof LANGS === 'undefined') return;

  const css = document.createElement('style');
  css.textContent = `
.sr-steps{display:flex;gap:4px;margin:4px 0 12px;font-size:12px}
.sr-steps span{flex:1;text-align:center;background:#EEF2F0;color:var(--ink2);border-radius:6px;padding:5px 0}
.sr-steps span.on{background:var(--brand-ink);color:#fff;font-weight:700}
.sr-src{display:flex;gap:10px;align-items:flex-start;border:2px solid var(--line);border-radius:12px;padding:10px;margin:6px 0;background:#fff}
.sr-src.on{border-color:var(--brand-ink);background:#F5F8FC}
.sr-src input{width:22px;height:22px;margin:2px 0 0;flex:none}
.sr-src small{display:block;color:var(--ink2);line-height:1.4}
.sr-box{background:#fff;border:2px solid var(--line);border-radius:12px;padding:8px 12px;margin:8px 0}
.sr-box>b{display:block;font-size:15px;margin-bottom:4px}
.sr-cm{display:grid;grid-template-columns:76px 1fr;gap:6px;align-items:center;margin:4px 0}
.sr-cm select,.sr-lr select{min-height:40px;border:2px solid var(--line);border-radius:8px;background:#fff;font:inherit;font-size:15px;padding:0 6px;width:100%}
.sr-chips{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 4px 28px}
.sr-chip{min-height:40px;border:2px solid var(--line);border-radius:20px;background:#fff;padding:0 12px;font:inherit;font-size:15px;color:var(--ink)}
.sr-chip[aria-pressed="true"]{border-color:var(--brand-ink);background:#E3ECF6;font-weight:700}
.sr-lr{display:grid;grid-template-columns:1fr 18px 1fr;gap:6px;align-items:center;padding:5px 0;border-top:1px solid #E3E8E6;font-size:15px}
.sr-lr:first-of-type{border-top:0}
.sr-lr .bad{color:#9A5B12;font-weight:700}
.sr-sum{background:#fff;border:2px solid var(--line);border-radius:12px;padding:2px 12px;margin:8px 0}
.sr-sum div{display:flex;align-items:center;gap:10px;padding:9px 0;border-top:1px solid #E3E8E6;font-size:15px;line-height:1.35}
.sr-sum div:first-child{border-top:0}
.sr-sum b.n{font-size:19px;min-width:44px;text-align:right}
.sr-tag{flex:none;font-size:12px;font-weight:700;border-radius:8px;padding:2px 8px;background:#EEF1F5;color:var(--ink2)}
.sr-tag.u{background:#FFF4E5;color:#9A5B12}.sr-tag.x{background:#FDECEC;color:#B3261E}
.sr-no{display:flex;justify-content:space-between;align-items:center;background:#F5F8FC;border:2px solid var(--brand-ink);border-radius:12px;padding:10px 12px;margin:8px 0;gap:8px}
.sr-no code{font:700 15px ui-monospace,monospace;background:#fff;border:1px solid var(--line);border-radius:6px;padding:2px 8px}
.sr-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}
.sr-tabs button{min-height:42px;border:2px solid var(--line);border-radius:21px;background:#fff;padding:0 12px;font:inherit;font-size:15px;color:var(--ink)}
.sr-tabs button[aria-pressed="true"]{border-color:var(--brand-ink);background:#E3ECF6;font-weight:700}
.sr-row{display:flex;gap:10px;align-items:center;min-height:58px;border:2px solid var(--line);border-radius:12px;background:#fff;padding:8px 10px;margin:6px 0;width:100%;text-align:left;font:inherit;color:var(--ink)}
.sr-row .kb{flex:none;width:28px;height:28px;border-radius:7px;display:grid;place-items:center;color:#fff;font-weight:900;font-size:14px;background:#AD1457}
.sr-row .kb.cau{background:#E8590C}.sr-row .kb.dnc{background:#C62828}.sr-row .kb.skip{background:#6B7280}
.sr-row .tx{flex:1;min-width:0;line-height:1.35}
.sr-row .tx b{display:block;font-size:15px;word-break:break-all}
.sr-row .tx small{display:block;font-size:13px;color:var(--ink2)}
.sr-row.warn{border-color:#E8AE00;background:#FFFBEF}
.sr-cross{position:absolute;left:50%;top:50%;width:44px;height:44px;margin:-22px 0 0 -22px;z-index:650;pointer-events:none}
.sr-cross:before,.sr-cross:after{content:'';position:absolute;background:#C2410C}
.sr-cross:before{left:21px;top:0;width:3px;height:44px}.sr-cross:after{top:21px;left:0;height:3px;width:44px}
`;
  document.head.appendChild(css);

  /* ---------- 種類の表（種類を足すときは、ここに1行足す） ---------- */
  const KIND = {
    dnc: { name: '尊重', ic: '尊', route: 'kyohi', none: '場所だけの印', keep: '住所のメモ' },
    cau: { name: '注意', ic: '！', route: 'engine', none: '場所だけの印', keep: '注意の文' },
    skip: { name: '訪問しない', ic: 'ー', route: 'kyohi', none: '入れない（地図で1件ずつ確かめる）', keep: '理由は残さない' },
    lang: { name: '外国語', ic: '外', route: 'engine', none: '仮の家を置く', keep: '言語・元の書きこみ' }
  };
  const KORDER = ['dnc', 'cau', 'skip', 'lang'];
  const HOUSE_M = 25, APT_M = 40;

  /* ---------- 言語の書き方をそろえる表 ---------- */
  const ALIAS = {
    en: ['英語', '英', 'english', 'en', 'eng'], zh: ['中国語', '中国', '中', '北京語', '広東語', 'chinese', 'mandarin', 'zh'],
    ne: ['ネパール語', 'ネパール', 'nepali', 'ne'], es: ['スペイン語', 'スペイン', 'spanish', 'español', 'espanol', 'es'],
    ko: ['韓国語', '韓国', '朝鮮語', 'ハングル', 'korean', 'ko'], tl: ['タガログ語', 'タガログ', 'フィリピン語', 'tagalog', 'filipino', 'tl'],
    sgn: ['手話', '日本手話', 'sign language', 'sgn'], vi: ['ベトナム語', 'ベトナム', 'vietnamese', 'vi'],
    pt: ['ポルトガル語', 'ポルトガル', 'ブラジル', 'portuguese', 'português', 'pt'], si: ['シンハラ語', 'シンハラ', 'シンハリ', 'sinhala', 'sinhalese', 'si'],
    ta: ['タミル語', 'タミル', 'tamil', 'ta'], hi: ['ヒンディー語', 'ヒンディ語', 'ヒンディー', 'hindi', 'hi'],
    km: ['クメール語', 'クメール', 'カンボジア語', 'khmer', 'km'], id: ['インドネシア語', 'インドネシア', 'indonesian', 'id'],
    my: ['ミャンマー語', 'ビルマ語', 'ミャンマー', 'burmese', 'myanmar', 'my']
  };
  const ALIAS_LIST = [];
  Object.keys(ALIAS).forEach(c => { if (LANG_IDX[c] !== undefined) ALIAS[c].forEach(w => ALIAS_LIST.push([w.toLowerCase(), c])); });
  ALIAS_LIST.sort((a, b) => b[0].length - a[0].length);
  const nfkc = s => String(s == null ? '' : s).normalize('NFKC').trim();
  function langOfCell(s) {
    const t = nfkc(s).toLowerCase(); if (!t) return '';
    const hit = ALIAS_LIST.find(([w]) => w === t);
    return hit ? hit[1] : null;
  }
  function langInText(s) {
    const t = nfkc(s).toLowerCase(); if (!t) return { code: '', word: '' };
    const hit = ALIAS_LIST.find(([w]) => (/^[a-z ]+$/.test(w) ? w.length >= 4 && new RegExp('\\b' + w + '\\b').test(t) : w.length >= 2 && t.includes(w)));
    if (hit) return { code: hit[1], word: hit[0] };
    const m = /([ァ-ヶー]{2,}語|手話)/.exec(nfkc(s));
    return m ? { code: null, word: m[1] } : { code: '', word: '' };
  }
  const ROOM_RE = /(?<![\d.／/])(\d{1,2}\s*-\s*\d{3,4}|\d{3,4})\s*号室?(?![\d])/;
  const ROOM_CELL = /^\s*(\d{1,2}\s*-\s*\d{3,4}|\d{1,4}[A-Za-z]?)\s*(号室|号)?\s*$/;
  const roomOf = (s, cell) => { const t = nfkc(s); if (!t) return ''; const m = (cell ? ROOM_CELL : ROOM_RE).exec(t); return m ? m[1].replace(/\s/g, '') : ''; };
  function dateOf(s) {
    if (s instanceof Date && !isNaN(s)) return s.toISOString().slice(0, 10);
    const m = /((?:19|20)\d\d)\s*[年./／-]\s*(\d{1,2})(?:\s*[月./／-]\s*(\d{1,2}))?/.exec(nfkc(s));
    return m ? `${m[1]}-${String(m[2]).padStart(2, '0')}` + (m[3] ? `-${String(m[3]).padStart(2, '0')}` : '') : '';
  }
  /* シートの名前 → 種類（「外国語」「尊重」「拒否」「注意」「訪問しない」のシート） */
  function kindOfSheet(n) { const t = nfkc(n); return /外国|言語/.test(t) ? 'lang' : /尊重|拒/.test(t) ? 'dnc' : /訪問しない/.test(t) ? 'skip' : /注意/.test(t) ? 'cau' : ''; }
  /* 種類の列の値 → 種類 */
  function kindOfCell(s) {
    const t = nfkc(s);
    if (!t) return '';
    if (/拒|尊重|断|NG|ＮＧ|お断/i.test(t)) return 'dnc';
    if (/訪問しない|訪問不要|除外|対象外|スキップ/.test(t)) return 'skip';
    if (/注意|！|!/.test(t)) return 'cau';
    if (/外国|語$|手話/.test(t) || langOfCell(t)) return 'lang';
    return null;
  }

  /* ---------- 控え（この端末）：取り込みの記録・つながらなかった行 ---------- */
  const IMPS_KEY = 'kuiki_mk_imps', PEND_KEY = 'kuiki_mk_pend', SYNC_KEY = 'kuiki_mk_sync';
  const ldJ = (k, d) => { try { return JSON.parse(lsGet(k) || '') || d; } catch (e) { return d; } };
  const svJ = (k, v) => lsSet(k, JSON.stringify(v));
  const C = () => D().caution || (D().caution = {});
  const askB = (msg, o) => ask(msg, Object.assign({ body: msg }, o)); // 見出しを決めたときも、文を出す

  /* 今ある取り込みの番号（印から数える。控えにない番号も出す） */
  function imports() {
    const g = {};
    const add = (id, kind, u) => { const x = g[id] || (g[id] = { id, n: 0, u: 0, kinds: {} }); x.n++; if (u) x.u++; x.kinds[kind] = 1; };
    const L = D().langs || {}; for (const k in L) { const v = L[k]; if (v && v.s) add(v.s, 'lang', v.u); }
    const Cs = C(); for (const k in Cs) { const v = Cs[k]; if (v && v.im) add(v.im, 'cau', v.ck); }
    const meta = ldJ(IMPS_KEY, {}), pend = ldJ(PEND_KEY, {});
    Object.keys(pend).forEach(id => { if (!g[id] && (pend[id] || []).length) g[id] = { id, n: 0, u: 0, kinds: {} }; });
    const out = Object.values(g).map(x => Object.assign(x, meta[x.id] || {}, { pend: (pend[x.id] || []).length }));
    return out.concat(dncImports()).sort((a, b) => String(b.at || b.id).localeCompare(String(a.at || a.id)));
  }
  /* 尊重の取り込み：今までの取り込み（エクセル・CSV＝s:'xl'、マイマップ＝s:'kml'）は、1回の取り込みの尊重に同じ時刻（at）を付ける。
     その「元と時刻」ごとに、1回の取り込みとして履歴に出す（訪問しない・係が手で付けた尊重は入れない） */
  const DNC_SRC = { kml: '尊重（マイマップ）', xl: '尊重（エクセル・CSV）' };
  function dncImports() {
    const g = {}, dn = D().dnc || {};
    for (const k in dn) {
      const v = dn[k];
      if (!v || typeof v !== 'object' || isSkipV(v) || !DNC_SRC[v.s] || !v.at) continue;
      const id = `dnc-${v.s}-${v.at}`;
      const x = g[id] || (g[id] = { id, dnc: 1, src: v.s, at: v.at, n: 0, u: 0, pend: 0, kinds: { dnc: 1 }, keys: [] });
      x.n++; x.keys.push(k);
    }
    return Object.values(g);
  }
  function newImpId() {
    const d = new Date(), p = `imp-${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const have = new Set(imports().map(x => x.id));
    for (let i = 0; i < 26; i++) { const id = p + String.fromCharCode(97 + i); if (!have.has(id)) return id; }
    return p + uid().slice(-3);
  }
  /* 未確認の印：[{ kind, k }] */
  function unconfirmed(filter) {
    const out = [], L = D().langs || {}, Cs = C();
    for (const k in L) { const v = L[k]; if (v && v.u && (!filter || v.s === filter)) out.push({ kind: 'lang', k, s: v.s }); }
    for (const k in Cs) { const v = Cs[k]; if (v && v.ck && (!filter || v.im === filter)) out.push({ kind: 'cau', k, s: v.im }); }
    return out;
  }

  /* =========================================================
     1 読む
     ========================================================= */
  const S = { src: 'file', kind: '', rest: null };
  const steps = n => `<div class="sr-steps">${['1 読む', '2 列', '3 場所', '4 家', '5 入れる'].map((t, i) => `<span class="${i + 1 === n ? 'on' : ''}">${t}</span>`).join('')}</div>`;

  function open(o) {
    if (!isAdmin()) { toast('区域係だけが使えます'); return; }
    o = o || {};
    if (o.kind !== undefined) S.kind = o.kind;
    const rest = S.rest && S.rest.groups && S.rest.groups.length ? S.rest : null;
    setSheet(headHtml(null, '印だけの取り込み', '尊重・注意・訪問しない・外国語') + steps(1) + `
      ${rest ? `<div class="notice info"><b>続き</b>：${esc(rest.file)} の ${rest.groups.map(g => `${KIND[g.kind].name} ${g.rows.length}件`).join('・')} がまだです。
        <div class="row" style="margin-top:6px">${rest.groups.map((g, i) => `<button type="button" class="btn small" data-srrest="${i}">${KIND[g.kind].name}を入れる</button>`).join('')}</div></div>` : ''}
      ${S.kind ? `<p class="hint">種類：<b>${KIND[S.kind].name}</b>（次の画面で変えられます）</p>` : ''}
      <p class="q">どこから読みますか</p>
      <label class="sr-src${S.src === 'file' ? ' on' : ''}"><input type="radio" name="srSrc" value="file"${S.src === 'file' ? ' checked' : ''}>
        <span><b>ファイル</b><small>エクセル・CSV・PDF の表、マイマップの KML/KMZ。1回だけ取り込みます</small></span></label>
      <label class="sr-src${S.src === 'sheet' ? ' on' : ''}"><input type="radio" name="srSrc" value="sheet"${S.src === 'sheet' ? ' checked' : ''}>
        <span><b>Google スプレッドシート</b><small>くり返し取り込みます。集合住宅の外の一覧と同じ「取り込みの鍵」で、印の一覧のスプレッドシートが送ります（毎晩自動にもできます）</small></span></label>
      ${S.src === 'file'
        ? `<label class="btn primary block" style="text-align:center">ファイルをえらぶ<input type="file" id="srFile" accept=".xlsx,.xls,.csv,.tsv,.txt,.pdf,.kml,.kmz,text/csv,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden></label>`
        : '<button type="button" class="btn primary block" id="srSync">届いた一覧を見る</button>'}
      <p class="hint">名前・電話番号の列は読みません。1ファイル 20,000行まで。</p>
      <button type="button" class="btn block" id="srList">取り込んだ印の一覧${unconfirmed().length ? `（未確認 ${unconfirmed().length}件）` : ''}</button>
      <button type="button" class="btn block" data-close>やめる</button>`);
    $$('input[name="srSrc"]').forEach(r => r.onchange = () => { S.src = r.value; sheetKeep = true; open(); });
    $$('[data-srrest]').forEach(b => b.onclick = () => runGroup(rest, Number(b.dataset.srrest)));
    $('#srList').onclick = () => openList('all');
    const sy = $('#srSync'); if (sy) sy.onclick = () => openSync();
    const fi = $('#srFile');
    if (fi) fi.onchange = e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) readFile(f); };
  }

  async function readFile(f) {
    const nm = f.name || '';
    if (/\.pdf$/i.test(nm) || f.type === 'application/pdf') {
      if (S.kind && S.kind !== 'skip') { infoSheet('PDFは「訪問しない」の一覧だけ読めます', '尊重・注意・外国語は、エクセル・CSV・KML のファイルにしてください。'); return; }
      closeSheet(); window.kyohiApi.readXl(f, { skip: true }); return; // PDF は今までの「訪問しない」の取り込み（文字を表にする）
    }
    toast('ファイルを読んでいます…');
    try {
      if (/\.km[lz]$/i.test(nm)) { const pins = await readKml(f); if (!pins.length) { infoSheet('ピンが見つかりませんでした', 'このファイルには、ピン（地点）が入っていません。'); return; } step2Kml({ file: f, pins }); return; }
      const sheets = await readTable(f);
      if (!sheets.length) { infoSheet('読める行がありませんでした', 'ファイルの中に、読める表がありませんでした。'); return; }
      step2({ file: f, sheets, si: 0 });
    } catch (err) {
      console.error(err);
      infoSheet('ファイルを読み込めませんでした', 'エクセル（.xlsx）・CSV・KML/KMZ のファイルを選んでください。はじめて使うときは、インターネットにつながっている必要があります。');
    }
  }
  async function fileText(file) {
    const buf = await file.arrayBuffer();
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^﻿/, ''); }
    catch (e) { return new TextDecoder('shift_jis').decode(buf); }
  }
  async function readTable(file) {
    await loadScript(LIB.xlsx);
    const isText = /\.(csv|tsv|txt)$/i.test(file.name || '') || /^text\//.test(file.type || '');
    const wb = isText ? window.XLSX.read(await fileText(file), { type: 'string', raw: true }) : window.XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    const out = [];
    let total = 0;
    wb.SheetNames.forEach(n => {
      if (total >= 20000) return;
      let data = window.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' }).filter(r => Array.isArray(r) && r.some(c => nfkc(c)));
      if (!data.length) return;
      const top = data.slice(0, 10).map(r => r.map(c => nfkc(c)));
      let hi = top.findIndex(r => r.filter(c => HEADS.some(h => h.re.test(c))).length >= 2);
      if (hi < 0) hi = top.findIndex(r => r.some(c => HEADS.some(h => h.re.test(c))));
      if (hi < 0 && top[0].every(c => !c || !/^\d+([.,]\d+)?$/.test(c))) hi = 0;
      const head = hi >= 0 ? data[hi].map(c => nfkc(c)) : [];
      let rows = data.slice(hi + 1);
      if (total + rows.length > 20000) rows = rows.slice(0, 20000 - total);
      total += rows.length;
      const score = head.filter(c => HEADS.some(h => h.re.test(c))).length;
      out.push({ name: n, head, rows, score, kind: kindOfSheet(n) });
    });
    // 見出しのあるシートを先に（「説明」などの表紙は後ろ）。種類をえらんで開いたときは、その種類の名前のシートを先に
    out.sort((a, b) => ((b.kind === S.kind && S.kind ? 100 : 0) + Math.min(b.score, 3)) - ((a.kind === S.kind && S.kind ? 100 : 0) + Math.min(a.score, 3)));
    return out;
  }
  async function readKml(file) {
    const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    let text;
    if (head[0] === 0x50 && head[1] === 0x4B) {
      await loadScript(LIB.zip);
      const zip = await window.JSZip.loadAsync(file);
      const f = zip.file('doc.kml') || zip.file(/\.kml$/i)[0];
      if (!f) throw new Error('nokml');
      text = await f.async('string');
    } else text = await file.text();
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('xml');
    const nameOf = el => { const n = [...el.children].find(c => c.localName === 'name'); return n ? n.textContent.trim() : ''; };
    const pins = [];
    for (const pm of doc.getElementsByTagNameNS('*', 'Placemark')) {
      const pt = pm.getElementsByTagNameNS('*', 'Point')[0]; if (!pt) continue;
      const ce = pt.getElementsByTagNameNS('*', 'coordinates')[0]; if (!ce) continue;
      const [ln, la] = ce.textContent.trim().split(/[\s,]+/).map(Number);
      if (!isFinite(la) || !isFinite(ln)) continue;
      let fo = pm.parentElement, folder = '';
      while (fo && !folder) { if (fo.localName === 'Folder' || fo.localName === 'Document') folder = nameOf(fo); fo = fo.parentElement; }
      const de = [...pm.children].find(c => c.localName === 'description');
      const desc = de ? de.textContent.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() : '';
      pins.push({ lat: la, lng: ln, name: nameOf(pm), desc, folder });
    }
    return pins;
  }

  /* =========================================================
     2 列と種類をえらぶ（表）
     ========================================================= */
  const HEADS = [
    { k: 'addr', t: '住所', re: /住所|所在地|address|direcci/i },
    { k: 'lat', t: '緯度', re: /^(緯度|lat|latitude)$/i },
    { k: 'lng', t: '経度', re: /^(経度|lng|lon|long|longitude)$/i },
    { k: 'room', t: '部屋', re: /部屋|号室|room/i },
    { k: 'no', t: '区域番号', re: /^(区域|区域番号|区域no\.?|番号|no\.?)$/i },
    { k: 'kind', t: '種類', re: /種類|種別|区分|kind|type/i },
    { k: 'lang', t: '言語', re: /言語|言葉|ことば|language/i },
    { k: 'date', t: '登録日', re: /登録日|日付|^登録$|date/i },
    { k: 'memo', t: 'メモ', re: /メモ|備考|注意|内容|書きこみ|書き込み|元の文|note|memo/i }
  ];
  const NG_COL = /名前|氏名|名称?$|電話|tel|携帯|メール|mail/i; // 名前・電話番号の列（えらべない）
  function guessCols(head) {
    const c = {}, used = new Set();
    HEADS.forEach(h => {
      const i = head.findIndex((x, j) => !used.has(j) && h.re.test(x) && !NG_COL.test(x) && !(h.k === 'lang' && /コード|code/i.test(x)) && !(h.k === 'addr' && /元の/.test(x)));
      c[h.k] = i; if (i >= 0) used.add(i);
    });
    if (c.addr < 0) c.addr = head.findIndex((x, j) => !used.has(j) && /建物/.test(x) === false && /地図の書きこみ|書きこみ/.test(x) && false);
    return c;
  }
  function step2(ctx) {
    const sh = ctx.sheets[ctx.si];
    if (!ctx.cols) {
      ctx.cols = guessCols(sh.head);
      const named = ctx.sheets.filter(x => x.kind && x.score >= 2);
      ctx.mode = ctx.cols.kind >= 0 ? 'col' : named.length >= 2 && !S.kind ? 'sheet' : 'one';
      ctx.one = S.kind || sh.kind || (ctx.cols.lang >= 0 ? 'lang' : '');
      ctx.kmap = ctx.kmap || {}; ctx.lmap = ctx.lmap || {};
    }
    const c = ctx.cols, head = sh.head, rows = sh.rows;
    const colName = i => `${String.fromCharCode(65 + (i % 26))}${i >= 26 ? Math.floor(i / 26) : ''}${head[i] ? '「' + head[i] + '」' : ''}`;
    const opts = (cur) => '<option value="-1">なし</option>' + head.map((h, i) => NG_COL.test(h) ? '' : `<option value="${i}"${cur === i ? ' selected' : ''}>${esc(colName(i))}</option>`).join('')
      + (head.length ? '' : Array.from({ length: Math.min(30, rows.reduce((m, r) => Math.max(m, r.length), 0)) }, (_, i) => `<option value="${i}"${cur === i ? ' selected' : ''}>${String.fromCharCode(65 + i)}列</option>`).join(''));
    // 種類の列の値
    const kvals = c.kind >= 0 ? [...new Set(rows.map(r => nfkc(r[c.kind])).filter(Boolean))].slice(0, 40) : [];
    kvals.forEach(v => { if (ctx.kmap[v] === undefined) { const g = kindOfCell(v); ctx.kmap[v] = g || ''; } });
    const rowsOut = collect(ctx);
    const langRows = rowsOut.filter(r => r.kind === 'lang');
    const words = [...new Set(langRows.filter(r => r.l === null && r.word).map(r => r.word))];
    const known = [...new Set(langRows.filter(r => r.l && r.word).map(r => r.word + '→' + r.l))].slice(0, 6);
    const byK = {}; rowsOut.forEach(r => { if (r.kind) byK[r.kind] = (byK[r.kind] || 0) + 1; });
    const noPos = rowsOut.filter(r => r.kind && !r.addr && !isFinite(r.lat)).length;
    const n = rowsOut.filter(r => r.kind && (r.kind !== 'lang' || r.l)).length;
    setSheet(headHtml(null, '印だけ ― 列と種類', esc(ctx.file.name)) + steps(2) + `
      ${ctx.sheets.length > 1 ? `<label class="field"><span>シート</span><select id="srSi">${ctx.sheets.map((s, i) => `<option value="${i}"${i === ctx.si ? ' selected' : ''}>${esc(s.name)}（${s.rows.length}行）</option>`).join('')}</select></label>` : `<p class="muted">${rows.length}行</p>`}
      <div class="sr-box"><b>列をえらぶ</b>
        ${HEADS.map(h => `<div class="sr-cm"><span>${h.t}</span><select data-srcol="${h.k}" aria-label="${h.t}の列">${opts(c[h.k])}</select></div>`).join('')}
        <small class="muted">住所か、緯度・経度のどちらかが要ります。名前・電話番号の列はえらべません（読みません）</small></div>
      <div class="sr-box"><b>種類の決め方</b>
        <label class="check"><input type="radio" name="srMode" value="one"${ctx.mode === 'one' ? ' checked' : ''}> ファイル全部を1つの種類</label>
        ${ctx.mode === 'one' ? `<div class="sr-chips">${KORDER.map(k => `<button type="button" class="sr-chip" data-srone="${k}" aria-pressed="${ctx.one === k}">${KIND[k].name}</button>`).join('')}</div>` : ''}
        <label class="check"><input type="radio" name="srMode" value="col"${ctx.mode === 'col' ? ' checked' : ''}${c.kind >= 0 ? '' : ' disabled'}> 種類の列で決める${c.kind >= 0 ? '' : '（種類の列をえらぶと使えます）'}</label>
        ${ctx.mode === 'col' && kvals.length ? kvals.map(v => `<div class="sr-lr"><span>${esc(v)}</span><span aria-hidden="true">→</span><select data-srkv="${esc(v)}"><option value="">入れない</option>${KORDER.map(k => `<option value="${k}"${ctx.kmap[v] === k ? ' selected' : ''}>${KIND[k].name}</option>`).join('')}</select></div>`).join('') : ''}
        ${ctx.sheets.filter(x => x.kind && x.score >= 2).length >= 2 ? `<label class="check"><input type="radio" name="srMode" value="sheet"${ctx.mode === 'sheet' ? ' checked' : ''}> シートの名前で決める（${ctx.sheets.filter(x => x.kind && x.score >= 2).map(x => `${esc(x.name)}→${KIND[x.kind].name}`).join('・')}。どのシートも見出しから列を決めます）</label>` : ''}
        <label class="check"><input type="radio" name="srMode" value="guess"${ctx.mode === 'guess' ? ' checked' : ''}> 文から推測（メモの文から、尊重・注意・外国語を決める）</label>
      </div>
      ${langRows.length ? `<div class="sr-box"><b>言語の書き方をそろえる</b>
        ${known.map(x => { const [w, l] = x.split('→'); return `<div class="sr-lr"><span>${esc(w)}</span><span aria-hidden="true">→</span><span><b class="sr-tag" style="background:#AD1457;color:#fff">${esc(LANGS[LANG_IDX[l]][2])}</b> ${esc(langName(l))}</span></div>`; }).join('')}
        ${words.map(w => `<div class="sr-lr"><span class="bad">${esc(w)}</span><span aria-hidden="true">→</span><select data-srlw="${esc(w)}"><option value="">入れない</option>${LANGS.map(([l, nm]) => `<option value="${l}"${ctx.lmap[w] === l ? ' selected' : ''}>${esc(nm)}</option>`).join('')}</select></div>`).join('')}
        ${!words.length && !known.length ? '<small class="muted">言語の書かれた行がありません（言語の列をえらんでください）</small>' : ''}</div>` : ''}
      <p class="hint">${KORDER.filter(k => byK[k]).map(k => `${KIND[k].name} ${byK[k]}件`).join('・') || '入れる行がありません'}${noPos ? `<br>住所も緯度・経度もない行 ${noPos}件は入れません` : ''}${rowsOut.filter(r => r.kind === 'lang' && !r.l && !r.word).length ? `<br>言語の書いていない外国語の行 ${rowsOut.filter(r => r.kind === 'lang' && !r.l && !r.word).length}件は入れません（家の画面から、手で言語をえらべます）` : ''}</p>
      <div class="row"><button type="button" class="btn" id="srBack">もどる</button><button type="button" class="btn primary" id="srNext"${n ? '' : ' disabled'} style="flex:2">場所を調べる</button></div>`);
    const redo = () => { sheetKeep = true; step2(ctx); };
    const si = $('#srSi'); if (si) si.onchange = () => { ctx.si = Number(si.value); ctx.cols = null; redo(); };
    $$('[data-srcol]').forEach(s => s.onchange = () => { c[s.dataset.srcol] = Number(s.value); if (s.dataset.srcol === 'kind' && c.kind >= 0) ctx.mode = 'col'; redo(); });
    $$('input[name="srMode"]').forEach(r => r.onchange = () => { ctx.mode = r.value; redo(); });
    $$('[data-srone]').forEach(b => b.onclick = () => { ctx.one = b.dataset.srone; redo(); });
    $$('[data-srkv]').forEach(s => s.onchange = () => { ctx.kmap[s.dataset.srkv] = s.value; redo(); });
    $$('[data-srlw]').forEach(s => s.onchange = () => { if (s.value) ctx.lmap[s.dataset.srlw] = s.value; else delete ctx.lmap[s.dataset.srlw]; redo(); });
    $('#srBack').onclick = () => open();
    $('#srNext').onclick = () => route(ctx, collect(ctx).filter(r => r.kind && (r.addr || isFinite(r.lat)) && (r.kind !== 'lang' || r.l)));
  }
  /* 表の行 → 取り込む行 { i, kind, addr, lat, lng, room, no, l, word, memo } */
  function collect(ctx) {
    if (ctx.mode === 'sheet') return ctx.sheets.filter(x => x.kind && x.score >= 2).reduce((a, x) => a.concat(collectSheet(ctx, x, x === ctx.sheets[ctx.si] ? ctx.cols : guessCols(x.head), x.kind)), []);
    return collectSheet(ctx, ctx.sheets[ctx.si], ctx.cols, '');
  }
  function collectSheet(ctx, sh, c, fixed) {
    const cell = (r, k) => (c[k] >= 0 ? r[c[k]] : '');
    return sh.rows.map((r, j) => {
      const addr = nfkc(cell(r, 'addr')), memo = nfkc(cell(r, 'memo')).slice(0, 200), kv = nfkc(cell(r, 'kind')), lw = nfkc(cell(r, 'lang'));
      const lat = Number(cell(r, 'lat')), lng = Number(cell(r, 'lng'));
      let kind = '';
      if (fixed) kind = fixed;
      else if (ctx.mode === 'one') kind = ctx.one;
      else if (ctx.mode === 'col') kind = ctx.kmap[kv] || '';
      else { // 文から推測
        const t = [kv, lw, memo].join(' ');
        const lg = langInText(t);
        if (lw || lg.word) kind = 'lang';
        else { const g = window.kmlKindOf ? window.kmlKindOf(t) : ''; kind = g === 'warn' ? 'cau' : g === 'dnc' ? 'dnc' : ''; }
      }
      let l = '', word = '';
      if (kind === 'lang') {
        const src = lw || (ctx.mode === 'col' ? kv : '') || memo;
        const cellHit = lw ? langOfCell(lw) : null;
        if (cellHit) { l = cellHit; word = lw; }
        else { const t = langInText(src); l = t.code; word = t.word || lw; }
        if (!l && word && ctx.lmap[word]) l = ctx.lmap[word];
        if (l === '') l = null;
        if (!word && !l) l = '';
      }
      const room = c.room >= 0 ? roomOf(cell(r, 'room'), true) : roomOf(memo);
      return { i: j + 2, kind, addr, lat: isFinite(lat) && lat && c.lat >= 0 ? lat : NaN, lng: isFinite(lng) && lng && c.lng >= 0 ? lng : NaN, room, no: nfkc(cell(r, 'no')), l, word, memo, date: dateOf(cell(r, 'date')) || dateOf(memo) };
    });
  }

  /* 2 列と種類（マイマップのピン） */
  function step2Kml(ctx) {
    if (!ctx.mode) {
      const fk = [...new Set(ctx.pins.map(p => kindOfSheet(p.folder)))];
      const langFile = fk.length === 1 && fk[0] === 'lang'; // レイヤーが外国語だけ
      ctx.mode = S.kind === 'lang' || S.kind === 'cau' || langFile ? 'one' : 'color';
      ctx.one = S.kind === 'lang' || S.kind === 'cau' ? S.kind : 'lang'; ctx.lmap = {};
    }
    const rows = ctx.pins.map((p, j) => {
      const all = [p.name && !p.desc.includes(p.name) ? p.name : '', p.desc].filter(Boolean).join(' ／ ');
      const lg = langInText(all);
      let l = lg.code; if (l === null && ctx.lmap[lg.word]) l = ctx.lmap[lg.word];
      return { i: j + 1, kind: ctx.one, addr: '', lat: p.lat, lng: p.lng, room: roomOf(p.desc) || roomOf(p.name), no: '', l, word: lg.word, memo: all.slice(0, 200), date: dateOf(all), folder: p.folder };
    });
    const words = ctx.one === 'lang' ? [...new Set(rows.filter(r => r.l === null && r.word).map(r => r.word))] : [];
    const folders = [...new Set(ctx.pins.map(p => p.folder).filter(Boolean))];
    const ref = folders.some(n => /尊重|拒/.test(n));
    setSheet(headHtml(null, '印だけ ― 種類（マイマップ）', esc(ctx.file.name)) + steps(2) + `
      <p class="muted">ピン ${ctx.pins.length}本${folders.length ? `（レイヤー：${folders.map(esc).join('・')}）` : ''}</p>
      <div class="sr-box"><b>種類の決め方</b>
        <label class="check"><input type="radio" name="srMode" value="color"${ctx.mode === 'color' ? ' checked' : ''}> ピンの色・フォルダで決める（尊重・注意。今までのマイマップの取り込み）</label>
        <label class="check"><input type="radio" name="srMode" value="guess"${ctx.mode === 'guess' ? ' checked' : ''}> 文から推測（尊重・注意。今までのマイマップの取り込み）</label>
        <label class="check"><input type="radio" name="srMode" value="one"${ctx.mode === 'one' ? ' checked' : ''}> ファイル全部を1つの種類</label>
        ${ctx.mode === 'one' ? `<div class="sr-chips">${['lang', 'cau'].map(k => `<button type="button" class="sr-chip" data-srone="${k}" aria-pressed="${ctx.one === k}">${KIND[k].name}</button>`).join('')}</div>` : ''}
      </div>
      ${ctx.mode === 'one' && ctx.one === 'lang' && ref ? '<div class="notice warn">「尊重」のレイヤーがあります。外国語の一覧か、もう一度確かめてください。</div>' : ''}
      ${words.length ? `<div class="sr-box"><b>言語の書き方をそろえる</b>${words.map(w => `<div class="sr-lr"><span class="bad">${esc(w)}</span><span aria-hidden="true">→</span><select data-srlw="${esc(w)}"><option value="">入れない</option>${LANGS.map(([l, nm]) => `<option value="${l}"${ctx.lmap[w] === l ? ' selected' : ''}>${esc(nm)}</option>`).join('')}</select></div>`).join('')}</div>` : ''}
      <div class="row"><button type="button" class="btn" id="srBack">もどる</button><button type="button" class="btn primary" id="srNext" style="flex:2">場所を調べる</button></div>`);
    const redo = () => { sheetKeep = true; step2Kml(ctx); };
    $$('input[name="srMode"]').forEach(r => r.onchange = () => { ctx.mode = r.value; redo(); });
    $$('[data-srone]').forEach(b => b.onclick = () => { ctx.one = b.dataset.srone; redo(); });
    $$('[data-srlw]').forEach(s => s.onchange = () => { if (s.value) ctx.lmap[s.dataset.srlw] = s.value; else delete ctx.lmap[s.dataset.srlw]; redo(); });
    $('#srBack').onclick = () => open();
    $('#srNext').onclick = () => {
      if (ctx.mode !== 'one') { closeSheet(); window.kmlKoushinStart([ctx.file], 'pins'); return; } // 尊重・注意：今までのマイマップの取り込み
      route({ file: ctx.file }, rows.filter(r => r.kind !== 'lang' || r.l));
    };
  }

  /* ---------- 種類ごとに行き先へ ---------- */
  function route(ctx, rows) {
    const fileName = ctx.file ? ctx.file.name || '' : ctx.label || '';
    const groups = KORDER.map(k => ({ kind: k, rows: rows.filter(r => r.kind === k) })).filter(g => g.rows.length);
    if (!groups.length) { toast('入れる行がありません'); return; }
    const eng = groups.filter(g => KIND[g.kind].route === 'engine'), ky = groups.filter(g => KIND[g.kind].route === 'kyohi');
    S.rest = ky.length ? { file: fileName, groups: ky } : null;
    if (eng.length) { engine(eng.reduce((a, g) => a.concat(g.rows), []), { file: fileName, sync: ctx.sync || null }); return; }
    runGroup(S.rest, 0);
  }
  /* 尊重・訪問しない：今までの取り込みの画面へ（列はえらび終わっているので、行をそのまま渡す） */
  function runGroup(rest, i) {
    const g = rest.groups[i]; if (!g) return;
    rest.groups.splice(i, 1);
    if (!rest.groups.length) S.rest = null;
    const api = window.kyohiApi;
    if (g.kind === 'skip') {
      const rs = g.rows.filter(r => r.addr).map(r => ({ raw: r.addr + (r.room && !r.addr.includes(r.room) ? ' ' + r.room : '') }));
      if (!rs.length) { infoSheet('訪問しないは、住所の一覧だけ読めます', '緯度・経度だけの行は、訪問しないには入れられません。'); return; }
      api.skConfirm(rs, rest.file, '');
      return;
    }
    const withAddr = g.rows.filter(r => r.addr), withPos = g.rows.filter(r => !r.addr && isFinite(r.lat));
    if (withAddr.length) {
      if (withPos.length) rest.groups.unshift({ kind: 'dnc', rows: withPos }), S.rest = rest;
      api.xlConfirm(withAddr.map(r => ({ raw: r.addr + (r.room && !r.addr.includes(r.room) ? ' ' + r.room : ''), no: r.no })), rest.file, '', api.getMode());
      return;
    }
    const jd = d => { const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(d || ''); return m ? `${m[1]}年${Number(m[2])}月${m[3] ? Number(m[3]) + '日' : ''}` : ''; }; // 日付は「2023年1月1日」の形で（「2023-01-01」は部屋番号と読まれる）
    api.kmlPlan(withPos.map(r => ({ lat: r.lat, lng: r.lng, folder: '', texts: [[r.memo, r.date && !dateOf(r.memo) ? jd(r.date) : ''].filter(Boolean).join(' ')] })), rest.file, api.getMode());
  }

  /* =========================================================
     3〜5 注意・外国語：場所を調べる → 家につなぐ → 確かめて入れる
     ========================================================= */
  async function engine(rows, ctx) {
    const api = window.kyohiApi;
    setSheet(headHtml(null, '場所を調べています', esc(ctx.file)) + steps(3) + `<p class="hint">${rows.length}件。しばらくお待ちください（この画面を閉じないでください）。</p><div class="bar"><i id="srBar" style="width:0%"></i></div><p class="muted" id="srCnt"></p>`);
    const probe = rows.filter(r => r.addr && !isFinite(r.lat)).map(r => api.parseAddr(r.addr, '')).filter(Boolean);
    const muni = api.defMuni(probe);
    let i = 0;
    for (const r of rows) {
      i++;
      if (i % 20 === 0) { const b = $('#srBar'); if (b) b.style.width = Math.round(i / rows.length * 100) + '%'; }
      if (r.pos !== undefined) continue;
      if (isFinite(r.lat) && isFinite(r.lng)) { r.pos = { lat: r.lat, lng: r.lng, good: true, exact: true, from: 'pin' }; continue; }
      const e = r.addr ? api.parseAddr(r.addr, muni) : null;
      if (!e) { r.pos = null; r.why = '住所が読めない'; continue; }
      r.e = e;
      if (!r.room && e.unit) r.room = String(e.unit).replace(/号室?$/, '');
      const cb = await window.chibanFind(e).catch(() => null);
      if (cb) { r.cb = cb; r.pos = Object.assign({}, cb.pos, { good: !!cb.pos.exact, from: 'chiban' }); }
    }
    const unfound = rows.filter(r => r.pos === undefined && r.e);
    if (unfound.length && ctx.geo === undefined) {
      setSheet(headHtml(null, '見つからない住所があります', esc(ctx.file)) + steps(3) + `
        <div class="notice info">端末の地図（地番の地図）で場所が分かったのは ${rows.filter(r => r.pos).length}件。のこり ${unfound.length}件は分かりませんでした。</div>
        <p class="hint">国土地理院の住所検索に、住所の文字だけを送って調べることもできます（ほかのものは送りません）。通信の状態によっては、この会衆のサーバーを通して送ります。送らないときは、この ${unfound.length}件は「場所が分からない」になります。</p>
        <button type="button" class="btn primary block" id="srGeoY">住所の文字を送って調べる</button>
        <button type="button" class="btn block" id="srGeoN">送らない</button>
        <button type="button" class="btn block" data-close>やめる</button>`);
      $('#srGeoY').onclick = () => { ctx.geo = true; engine(rows, ctx); };
      $('#srGeoN').onclick = () => { ctx.geo = false; engine(rows, ctx); };
      return;
    }
    if (unfound.length && ctx.geo) {
      const qs = [...new Set(unfound.map(r => r.e.q))];
      let geo = new Map();
      try { geo = await xlGeocode(qs, n => { const c = $('#srCnt'); if (c) c.textContent = `国土地理院で調べています ${n} / ${qs.length}`; }); }
      catch (e) { infoSheet('場所を調べられませんでした', 'インターネットの接続を確かめて、もう一度ためしてください。'); return; }
      unfound.forEach(r => { const p = xlPick(r.e, geo.get(r.e.q)); r.pos = p ? Object.assign(p, { from: 'gsi' }) : null; });
    }
    rows.forEach(r => { if (r.pos === undefined) { r.pos = null; r.why = r.why || '場所が分からない'; } });
    ctx.rows = rows;
    if (!ctx.opt) ctx.opt = { over: false, prov: true };
    review(ctx);
  }

  /* 4 家につなぐ（1行） */
  function linkOne(r, near, used, opt) {
    r.st = ''; r.h = null; r.u = ''; r.key = ''; r.m = null;
    if (!r.pos) { r.st = 'nopos'; return; }
    const pos = r.pos;
    let h = null, unit = '';
    if (r.cb) { // 地番の土地が分かった：土地の中の家だけ
      const pl = window.kyohiApi.placeOne(near, pos, r.room, false, r.cb);
      if (pl.kind === 'house') { h = pl.h; unit = pl.unit || ''; }
    } else if (pos.exact || pos.good) {
      const R = pos.exact ? 1 : 0.6; // 住所検索の位置は、ピンより近い家だけ
      const cand = near(pos.lat, pos.lng, APT_M);
      if (r.room) {
        const a = cand.find(([x, d]) => x.type === 'apt' && d <= APT_M * R && window.kyohiApi.unitMatch(x, r.room));
        const apts = a ? [] : cand.filter(([x, d]) => x.type === 'apt' && d <= APT_M * R);
        if (a) { h = a[0]; unit = window.kyohiApi.unitMatch(a[0], r.room); }
        else if (r.kind === 'lang' && apts.length === 1 && waitKey(r.room)) { h = apts[0][0]; unit = waitKey(r.room); } // 外国語：近くの集合住宅が1つで、その部屋がまだ無い → 部屋待ち（家id|~202）。部屋が入ったら移る
        else if (apts.length) { r.st = 'pick'; r.why = `近くの集合住宅に${r.room}号室がない`; return; }
      } else {
        const hs = cand.filter(([x, d]) => x.type !== 'apt' && d <= HOUSE_M * R);
        if (hs.length === 1 || (hs.length > 1 && ((hs[0][1] <= 6 && hs[1][1] > hs[0][1] + 6) || (pos.exact && hs[0][1] <= 2 && hs[1][1] >= 4)))) h = hs[0][0]; // ピンが家の真上（2m 以内）なら、その家
        else if (hs.length > 1) { r.st = 'pick'; r.why = '近くに家が2軒以上'; return; }
        else if (cand.some(([x, d]) => x.type === 'apt' && d <= 15)) { r.st = 'pick'; r.why = '集合住宅のそば（部屋が分からない）'; return; }
      }
    } else { r.st = 'appx'; r.why = '場所が「だいたい」'; return; }
    if (!h) {
      if (r.cb && near(pos.lat, pos.lng, 30).length) { r.st = 'pick'; r.why = '土地の中に家が2軒以上か、ない'; return; }
      if (r.room && r.kind === 'lang') { r.st = 'nohouse'; r.why = '近くに集合住宅がない'; return; }
      r.st = 'nohouse'; r.why = '近くに家がない'; return;
    }
    const key = K(h.id, unit);
    if (used.has(r.kind + key)) { r.st = 'dup'; r.why = 'ほかの行と同じ家'; return; }
    used.add(r.kind + key);
    const cur = r.kind === 'lang' ? langV(key) : C()[key];
    if (cur && !opt.over) { r.st = 'exist'; r.why = r.kind === 'lang' ? `もう${cur.l ? langName(cur.l) : '外国語'}の印がある` : 'もう注意の印がある'; return; }
    Object.assign(r, { st: 'link', h, u: unit, key, m: distM([pos.lat, pos.lng], [h.lat, h.lng]) });
  }

  /* 5 確かめて入れる */
  function review(ctx) {
    const near = window.kyohiApi.houseGrid(), used = new Set(), opt = ctx.opt;
    ctx.rows.forEach(r => linkOne(r, near, used, opt));
    const R = ctx.rows, cnt = st => R.filter(r => r.st === st).length;
    const nL = R.filter(r => r.st === 'link' && !r.u).length, nU = R.filter(r => r.st === 'link' && r.u).length;
    const nPick = cnt('pick') + cnt('appx'), nNo = R.filter(r => r.st === 'nohouse').length, nPos = cnt('nopos'), nEx = cnt('exist'), nDup = cnt('dup');
    const nLangNo = R.filter(r => r.st === 'nohouse' && r.kind === 'lang').length, nCauNo = nNo - nLangNo;
    const goN = nL + nU + (opt.prov ? nLangNo : 0) + nCauNo;
    const nLeft = nPick + nPos + (opt.prov ? 0 : nLangNo);
    const kinds = [...new Set(R.map(r => r.kind))];
    if (!ctx.id) ctx.id = ctx.sync ? 'sy-' + ctx.sync : newImpId();
    setSheet(headHtml(null, '印だけ ― 確かめて入れる', esc(ctx.file)) + steps(5) + `
      <div class="row" style="gap:6px;flex-wrap:wrap">${kinds.map(k => `<span class="sr-tag" style="background:${k === 'lang' ? '#AD1457' : '#E8590C'};color:#fff">${KIND[k].name}</span>`).join('')}</div>
      <div class="sr-sum">
        <div><b class="n">${nL}</b><span style="flex:1">近くに家が1軒だけ。自動でつなぐ</span><span class="sr-tag u">未確認</span></div>
        <div><b class="n">${nU}</b><span style="flex:1">集合住宅の部屋につなぐ（${APT_M}m 以内）${(() => { const w = R.filter(r => r.st === 'link' && String(r.u).charAt(0) === '~').length; return w ? `<small class="muted" style="display:block">うち${w}件は、まだ部屋の無い番号（建物に部屋番号を入れると、その部屋に移ります）</small>` : ''; })()}</span><span class="sr-tag u">未確認</span></div>
        <div><b class="n">${nPick}</b><span style="flex:1">近くに2軒以上・場所が「だいたい」。係がえらぶ</span><span class="sr-tag">まだ</span></div>
        <div><b class="n">${nNo}</b><span style="flex:1">家が無い。${nLangNo || !nCauNo ? (opt.prov ? '外国語は仮の家を置く' : '外国語は一覧に残す') : ''}${(nLangNo || !nCauNo) && (nCauNo || kinds.includes('cau')) ? '・' : ''}${nCauNo || kinds.includes('cau') ? '注意は場所だけの印' : ''}</span><span class="sr-tag">家が無い</span></div>
        <div><b class="n">${nPos}</b><span style="flex:1">場所が分からない。入れずに残す</span><span class="sr-tag x">分からない</span></div>
      </div>
      ${nEx || nDup ? `<p class="hint">${nEx ? `もう印がある家 ${nEx}件は${opt.over ? '上書きします' : '入れません'}。` : ''}${nDup ? `同じ家に2行 ${nDup}件は1件だけ入れます。` : ''}</p>` : ''}
      <div class="sr-box"><b>同じ家に、もう印があるとき</b>
        <div class="sr-chips" style="margin-left:0"><button type="button" class="sr-chip" data-srov="0" aria-pressed="${!opt.over}">上書きしない</button><button type="button" class="sr-chip" data-srov="1" aria-pressed="${!!opt.over}">上書きする</button></div>
        <small class="muted">照らし合わせは「家｜部屋」で。確かめずみの印も、上書きすると「未確認」にもどります</small></div>
      ${nLangNo ? `<label class="check"><input type="checkbox" id="srProv"${opt.prov ? ' checked' : ''}> 家が無い外国語の行は、その場所に仮の家を置く（近くに家が無いとき）</label>` : ''}
      <div class="sr-no"><b>取り込みの番号</b><code data-notr>${esc(ctx.id)}</code></div>
      <p class="hint">入れる印の全部に、この番号を付けます。あとで、この取り込みの分だけ取り消せます（確かめずみの印は残ります）。「まだ」「分からない」の行は、この端末の「取り込んだ印」の一覧に残ります。元の書きこみは区域係だけに見えます。</p>
      <div class="row"><button type="button" class="btn" data-close>やめる</button><button type="button" class="btn primary" id="srGo" style="flex:2"${goN || nLeft ? '' : ' disabled'}>${goN ? `${goN}件を入れる` : '一覧に残す'}${goN && nLeft ? `（${nLeft}件は一覧に残す）` : ''}</button></div>`);
    $$('[data-srov]').forEach(b => b.onclick = () => { opt.over = b.dataset.srov === '1'; sheetKeep = true; review(ctx); });
    const pv = $('#srProv'); if (pv) pv.onchange = () => { opt.prov = pv.checked; sheetKeep = true; review(ctx); };
    $('#srGo').onclick = () => commitRows(ctx);
  }

  /* 入れる：印を書き、つながらなかった行を控える */
  function markVal(r, id, at) {
    if (r.kind === 'lang') {
      const v = { l: r.l, at, s: id, u: 1 };
      const a = [r.addr, r.memo && r.memo !== r.addr ? r.memo : '', r.date && !dateOf(r.memo) ? '登録 ' + r.date : ''].filter(Boolean).join(' ／ ').slice(0, 200);
      if (a) v.a = a;
      if (r.pos) v.p = [Math.round(r.pos.lat * 1e6) / 1e6, Math.round(r.pos.lng * 1e6) / 1e6];
      return v;
    }
    const n = String(r.memo || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 80);
    const v = { s: 'adm', at, im: id, ck: 1 };
    if (n) v.n = n;
    return v;
  }
  function commitRows(ctx) {
    const at = new Date().toISOString(), id = ctx.id, opt = ctx.opt;
    const go = ctx.rows.filter(r => r.st === 'link' || (r.st === 'nohouse' && (r.kind === 'cau' || opt.prov)));
    const left = ctx.rows.filter(r => !go.includes(r) && ['pick', 'appx', 'nopos', 'nohouse'].includes(r.st));
    const hids = [...new Set(go.filter(r => r.h).map(r => r.h.id))];
    let nProv = 0;
    const sens = go.filter(r => r.kind === 'cau' && window.kmlSensitive && window.kmlSensitive(r.memo)).length;
    closeSheet();
    commitIn(hids, `印を${go.length}件入れました（${id}）`, () => {
      go.forEach(r => {
        const v = markVal(r, id, at);
        if (r.kind === 'lang') {
          let key = r.key;
          if (r.st === 'nohouse') {
            const h = { id: 'h' + uid(), terrId: terrOf(r.pos.lat, r.pos.lng), type: 'house', lat: r.pos.lat, lng: r.pos.lng, label: '', units: [], prov: true, imp: true, createdAt: at, createdBy: me().id };
            D().houses.push(h); key = K(h.id, ''); nProv++;
          }
          D().langs[key] = v;
          return;
        }
        // 注意
        if (r.st === 'link' && r.h.type === 'apt' && r.u) { // 部屋ごとの注意は「場所だけの注意」に room・h（chui.js と同じ形）
          D().caution['pin:' + uid()] = Object.assign(v, { p: 1, lat: r.h.lat, lng: r.h.lng, room: String(uName(r.h, r.u)), h: r.h.id, t: r.h.terrId || terrOf(r.h.lat, r.h.lng) || undefined });
          return;
        }
        if (r.st === 'link') { D().caution[r.key] = v; delete D().caution[r.key].p; return; }
        const t = terrOf(r.pos.lat, r.pos.lng);
        D().caution['pin:' + uid()] = Object.assign(v, { p: 1, lat: Math.round(r.pos.lat * 1e6) / 1e6, lng: Math.round(r.pos.lng * 1e6) / 1e6 }, t ? { t } : {});
      });
    });
    // 控え（この端末）
    const meta = ldJ(IMPS_KEY, {}); meta[id] = { file: ctx.file, at, n: go.length, kinds: [...new Set(ctx.rows.map(r => r.kind))] }; svJ(IMPS_KEY, meta);
    const pend = ldJ(PEND_KEY, {});
    pend[id] = (ctx.sync ? (pend[id] || []).filter(p => !left.some(r => r.k && r.k === p.k)) : []).concat(left.map(r => ({
      kind: r.kind, st: r.st, why: r.why || '', l: r.l || '', room: r.room || '', addr: r.addr || '', memo: r.memo || '', date: r.date || '', k: r.k || '',
      lat: r.pos ? r.pos.lat : null, lng: r.pos ? r.pos.lng : null, appx: r.pos && !r.pos.good && !r.pos.exact ? 1 : 0
    })));
    if (!pend[id].length) delete pend[id];
    svJ(PEND_KEY, pend);
    if (ctx.sync) { const sm = ldJ(SYNC_KEY, {}); const m = sm[ctx.sync] || {}; go.forEach(r => { if (r.k) m[r.k] = { at: r.ch || at }; }); sm[ctx.sync] = m; svJ(SYNC_KEY, sm); }
    setTimeout(() => {
      const tail = [nProv ? `仮の家 ${nProv}軒` : '', left.length ? `まだ ${left.length}件` : '', sens ? `病気・家庭の事情らしい注意 ${sens}件（文を確かめてください）` : ''].filter(Boolean).join('・');
      if (tail) toast(tail + '。「取り込んだ印」の一覧で片づけられます');
    }, 2600);
    if (S.rest && S.rest.groups.length) setTimeout(() => open(), 400); // 尊重・訪問しないの続きがあるとき
  }

  /* =========================================================
     取り込んだ印の一覧（タブ：全部・まだ・家が無い・仮（未確認）・一覧にない・履歴）
     ========================================================= */
  const LS = { tab: 'all', imp: '', on: false, top: null };

  /* ---------- 地図の上の「← 取り込んだ印の一覧」（集合住宅の一覧の「← 集合住宅の一覧」と同じ）----------
     一覧を開くと出す準備をし（LS.on）、一覧が見えていないあいだ地図の画面に出す。× で出さなくする。
     もどると、前に見ていたタブ・しぼり・スクロールから開く。地図の帯（確かめ・家をえらぶ）のあいだは出さない（帯に「一覧へ」がある） */
  const listShown = () => { const el = document.getElementById('sheet'); return !!(el && !el.hidden && el.querySelector('#srNew')); };
  const keepTop = () => { if (listShown()) LS.top = document.getElementById('sheet').scrollTop; };
  let backBtn = null;
  function paintBack() {
    const show = LS.on && typeof isAdmin === 'function' && isAdmin() && typeof currentView !== 'undefined' && currentView === 'map' && !bar && !listShown() &&
      !(document.body.classList.contains('gbwide') && document.body.classList.contains('sheet-open'));
    if (!show) { if (backBtn) backBtn.hidden = true; return; }
    if (!backBtn) {
      backBtn = document.createElement('div');
      backBtn.style.cssText = 'position:fixed;z-index:2050;display:flex;align-items:stretch;border-radius:24px;overflow:hidden;box-shadow:0 4px 14px #0005;background:var(--brand);zoom:var(--z,1)';
      backBtn.innerHTML = '<button type="button" data-srl="go" style="min-height:48px;border:0;background:transparent;color:#fff;font:inherit;font-size:16px;font-weight:700;padding:0 6px 0 16px;cursor:pointer">← 取り込んだ印の一覧</button>' +
        '<button type="button" data-srl="x" aria-label="このボタンを消す" style="min-width:44px;min-height:48px;border:0;background:transparent;color:#fff;font-size:20px;cursor:pointer">×</button>';
      backBtn.onclick = e => {
        const a = e.target.closest('[data-srl]'); if (!a) return;
        if (a.dataset.srl === 'x') { LS.on = false; paintBack(); return; }
        const t = LS.top; openList();
        if (t != null) setTimeout(() => { const el = document.getElementById('sheet'); if (el) el.scrollTop = t; }, 50);
      };
      document.body.appendChild(backBtn);
    }
    const m = document.getElementById('map'), r = m ? m.getBoundingClientRect() : null;
    const S0 = document.getElementById('sheet'), open1 = document.body.classList.contains('sheet-open') && S0 && !S0.hidden;
    // 「← 集合住宅の一覧」が出ているときは、その下に出す
    const gb = [...document.querySelectorAll('[data-gbl="go"]')].map(b => b.parentElement).find(x => x && !x.hidden && x.offsetParent !== null);
    const top0 = (r ? r.top : 60) + 64 + (gb ? 58 : 0);
    let top = top0;
    if (open1) { // 下から出た画面があるときは、その画面のすぐ上に。地図がほとんど見えないときは出さない
      const sr = S0.getBoundingClientRect(), w = innerWidth;
      const side = sr.left > 330 || w - sr.right > 330;
      if (!side) {
        top = Math.min(top0, sr.top - 48 - 12 - (gb ? 58 : 0));
        if (top < (r ? r.top : 60) + 8) { backBtn.hidden = true; return; }
      }
    }
    backBtn.style.top = Math.round(top) + 'px';
    backBtn.style.right = Math.round(r ? Math.max(10, innerWidth - r.right + 10) : 10) + 'px';
    backBtn.hidden = false;
  }
  const paintSoon = () => setTimeout(() => { try { paintBack(); } catch (e) { /* 見た目だけ */ } }, 30);
  { // 画面の出し入れ・タブの切りかえのたびに、出すか決め直す
    const s0 = window.setSheet, c0 = window.closeSheet, v0 = window.showView;
    window.setSheet = function () { keepTop(); const r = s0.apply(this, arguments); paintSoon(); return r; };
    window.closeSheet = function () { keepTop(); const r = c0.apply(this, arguments); paintSoon(); return r; };
    if (typeof v0 === 'function') window.showView = function () { keepTop(); const r = v0.apply(this, arguments); paintSoon(); return r; };
    window.addEventListener('resize', paintSoon);
    const S1 = document.getElementById('sheet');
    if (S1 && typeof ResizeObserver === 'function') new ResizeObserver(paintSoon).observe(S1);
    if (S1) S1.addEventListener('transitionend', paintSoon);
  }
  function listItems() {
    const pend = ldJ(PEND_KEY, {}), out = [];
    unconfirmed(LS.imp).forEach(x => out.push(Object.assign({ t: 'tmp' }, x)));
    Object.keys(pend).forEach(id => { if (LS.imp && id !== LS.imp) return; (pend[id] || []).forEach((p, j) => out.push(Object.assign({ t: p.st === 'nohouse' ? 'nohouse' : 'wait', s: id, j }, p))); });
    goneItems().forEach(x => { if (!LS.imp || x.s === LS.imp) out.push(x); });
    // 尊重の取り込み（タブ「尊重」。取り込みでしぼったときは「全部」にも）
    dncImports().forEach(d => { if (LS.imp && LS.imp !== d.id) return; d.keys.forEach(k => out.push({ t: 'dnc', kind: 'dnc', k, s: d.id, src: d.src, at: d.at })); });
    return out;
  }
  let SYNC = null; // mk_list の返事（スプレッドシートの一覧を開いたとき）
  function goneItems() {
    if (!SYNC) return [];
    const out = [];
    (SYNC.rows || []).filter(r => r.gone).forEach(r => {
      const id = 'sy-' + r.src;
      const L = D().langs || {}, Cs = C();
      const keys = Object.keys(L).filter(k => L[k] && L[k].s === id && String(L[k].a || '').indexOf(r.addr || '\u0000') === 0)
        .concat(Object.keys(Cs).filter(k => Cs[k] && Cs[k].im === id && Cs[k].n === r.memo));
      if (keys.length) out.push({ t: 'gone', s: id, kind: r.kind || 'lang', addr: r.addr, memo: r.memo, keys });
    });
    return out;
  }
  function dncInfo(k) {
    const v = (D().dnc || {})[k]; if (!v) return null;
    let h = null, u = '';
    if (k.indexOf('|') > 0) { const pk = parseKey(k); h = houseById(pk[0]); u = pk[1] || ''; }
    const pos = h ? [h.lat, h.lng] : (isFinite(v.lat) ? [v.lat, v.lng] : null);
    const t = h && h.terrId ? terrById(h.terrId) : v.t ? terrById(v.t) : (pos ? terrById(terrOf(pos[0], pos[1])) : null);
    return { v, h, u, pos, t };
  }
  function itemTitle(x) {
    if (x.t === 'dnc') {
      const I = dncInfo(x.k) || {};
      return { a: (I.h && I.h.label) || (I.v && I.v.a) || (I.h ? '家' : '場所だけの尊重'), sub: `${I.t ? '区域' + I.t.no + '・' : ''}${I.u && I.h ? uName(I.h, I.u) + '号室・' : ''}${I.h ? '' : '家とつながっていない・'}${DNC_SRC[x.src]} ${fmtDay(x.at)}` };
    }
    if (x.t === 'tmp') {
      const v = x.kind === 'lang' ? langV(x.k) : C()[x.k];
      const [hid, u] = x.kind === 'lang' || x.k.indexOf('|') > 0 ? parseKey(x.k) : [v && v.h, v && v.room];
      const h = hid ? houseById(hid) : null, t = h && h.terrId ? terrById(h.terrId) : (v && v.t ? terrById(v.t) : null);
      return { a: (v && (v.a || v.n)) || (h ? h.label || '家' : '場所だけ'), sub: `${t ? '区域' + t.no + '・' : ''}${u ? u + '号室・' : ''}${x.s || ''}`, l: x.kind === 'lang' && v ? v.l : '' };
    }
    return { a: x.addr || x.memo || '（住所なし）', sub: `${x.why || ''}${x.s ? '・' + x.s : ''}`, l: x.l };
  }
  function openList(tab) {
    if (tab) LS.tab = tab;
    LS.on = true;
    const items = listItems(), imps = imports();
    const cnt = t => items.filter(x => x.t === t).length;
    const dncSel = /^dnc-/.test(LS.imp);
    const allItems = dncSel ? items : items.filter(x => x.t !== 'dnc'); // 尊重は数が多いので、「全部」には、尊重の取り込みでしぼったときだけ入れる
    const tabs = [['all', '全部', allItems.length], ['wait', 'まだ', cnt('wait')], ['nohouse', '家が無い', cnt('nohouse')], ['tmp', '仮（未確認）', cnt('tmp')], ['gone', '一覧にない', cnt('gone')], ['dnc', '尊重', cnt('dnc')], ['hist', '履歴', imps.length]];
    const shown = LS.tab === 'all' ? allItems : items.filter(x => x.t === LS.tab);
    const nPut = items.filter(x => (x.t === 'nohouse' || x.t === 'wait') && x.lat != null && !x.appx).length;
    const body = LS.tab === 'hist' ? histHtml(imps) : `
      ${LS.tab === 'dnc' || dncSel ? `<p class="hint">取り込みで入った尊重です（手で付けた尊重・訪問しないは出ません）。行をタップすると地図で場所を見られます。その回をまとめて外すときは「履歴」から。</p>` : `<div class="sr-box" style="border-color:var(--brand-ink)">
        <button type="button" class="btn primary block" id="srPutAll"${nPut ? '' : ' disabled'}>残りを全部、仮に置く（${nPut}件）</button>
        <small class="muted">近くに家があればつなぐ（仮の家 ${HOUSE_M}m・集合住宅 ${APT_M}m）。無ければ外国語は仮の家を置き、注意は場所だけの印にする。1つの家に1行だけ。場所が「だいたい」の行は置かずに残す。</small>
        <button type="button" class="btn block" id="srUnAll"${cnt('tmp') ? '' : ' disabled'}>仮をまとめて外す（未確認 ${cnt('tmp')}件）</button>
        ${cnt('tmp') ? `<button type="button" class="btn block" id="srSeq">未確認を地図で順に確かめる</button>` : ''}
      </div>`}
      ${shown.slice(0, 300).map((x, i) => { const tt = itemTitle(x); const kb = x.kind === 'dnc' ? '尊' : x.kind === 'lang' ? (tt.l && LANG_IDX[tt.l] !== undefined ? LANGS[LANG_IDX[tt.l]][2] : '外') : KIND[x.kind] ? KIND[x.kind].ic : '？';
        return `<button type="button" class="sr-row${x.appx || x.t === 'gone' ? ' warn' : ''}" data-sri="${i}"><span class="kb ${x.kind}">${esc(kb)}</span><span class="tx"><b data-notr>${esc(tt.a)}</b><small>${esc(tt.sub)}</small></span><span class="sr-tag${x.t === 'tmp' ? ' u' : x.t === 'gone' ? ' x' : ''}">${{ tmp: '未確認', wait: 'まだ', nohouse: '家が無い', gone: '一覧にない', dnc: '尊重' }[x.t]}</span></button>`; }).join('') || '<div class="empty">ありません</div>'}
      ${shown.length > 300 ? `<p class="muted">ほか ${shown.length - 300}件</p>` : ''}`;
    setSheet(headHtml(null, '取り込んだ印', '尊重・注意・外国語') + `
      <div class="sr-tabs">${tabs.map(([k, t, n]) => `<button type="button" data-srtab="${k}" aria-pressed="${LS.tab === k}">${t}${n ? ' ' + n : ''}</button>`).join('')}</div>
      ${imps.length && LS.tab !== 'hist' ? `<select id="srImp" aria-label="取り込みでしぼる" style="width:100%;min-height:44px;border:2px solid var(--line);border-radius:10px;margin-bottom:6px"><option value="">全部の取り込み</option>${imps.map(x => `<option value="${esc(x.id)}"${LS.imp === x.id ? ' selected' : ''}>${x.dnc ? `${DNC_SRC[x.src]}　${esc(fmtDay(x.at))}　${x.n}件` : esc(x.id) + (x.file ? '　' + esc(x.file) : '')}</option>`).join('')}</select>` : ''}
      ${body}
      <button type="button" class="btn block" id="srNew">新しく取り込む</button>
      <button type="button" class="btn block" data-close>閉じる</button>`);
    $$('[data-srtab]').forEach(b => b.onclick = () => { LS.tab = b.dataset.srtab; sheetKeep = true; openList(); });
    const si = $('#srImp'); if (si) si.onchange = () => { LS.imp = si.value; sheetKeep = true; openList(); };
    $('#srNew').onclick = () => open();
    $$('[data-sri]').forEach(b => b.onclick = () => { const x = shown[Number(b.dataset.sri)]; itemSheet(x, x && x.t === 'dnc' ? shown.filter(y => y.t === 'dnc') : null); });
    const pa = $('#srPutAll'); if (pa) pa.onclick = () => putAll(items.filter(x => (x.t === 'nohouse' || x.t === 'wait') && x.lat != null && !x.appx));
    const ua = $('#srUnAll'); if (ua) ua.onclick = () => unAll(LS.imp);
    const sq = $('#srSeq'); if (sq) sq.onclick = () => { const seq = items.filter(x => x.t === 'tmp'); check(seq, 0); };
    $$('[data-srundo]').forEach(b => b.onclick = () => undoImport(b.dataset.srundo));
    $$('[data-srstop]').forEach(b => b.onclick = () => stopSync(b.dataset.srstop));
  }
  function histHtml(imps) {
    const srcs = SYNC ? SYNC.srcs || [] : [];
    return `${imps.map(x => x.dnc ? `<div class="sr-box"><div class="row" style="justify-content:space-between;align-items:center"><b>${DNC_SRC[x.src]}</b><span class="muted">${fmtDay(x.at)} ${esc(String(new Date(x.at).toTimeString()).slice(0, 5))}</span></div>
      <p style="margin:4px 0">${x.n}件</p>
      <div class="row"><button type="button" class="btn small danger" data-srundo="${esc(x.id)}">取り消す</button></div></div>` : `<div class="sr-box"><div class="row" style="justify-content:space-between;align-items:center"><b data-notr>${esc(x.id)}</b><span class="muted">${x.at ? fmtDay(x.at) : ''}</span></div>
      <small class="muted">${Object.keys(x.kinds || {}).concat(x.kinds && Array.isArray(x.kinds) ? x.kinds : []).filter((v, i, a) => KIND[v] && a.indexOf(v) === i).map(k => KIND[k].name).join('・')}${x.file ? '・' + esc(x.file) : ''}</small>
      <p style="margin:4px 0">${x.n}件（未確認 ${x.u}${x.pend ? `・まだ ${x.pend}` : ''}）</p>
      <div class="row">${x.u || x.pend ? `<button type="button" class="btn small danger" data-srundo="${esc(x.id)}">取り消す</button>` : '<span class="muted">全部確かめずみ</span>'}
      ${/^sy-/.test(x.id) && srcs.some(s => 'sy-' + s.src === x.id) ? `<button type="button" class="btn small" data-srstop="${esc(x.id.slice(3))}">一覧をやめる</button>` : ''}</div></div>`).join('') || '<div class="empty">まだ取り込んでいません</div>'}
      <p class="hint">手で付けた印・訪問で記録した印（尊重・訪問しないも）は、取り消しで消えません。取り込みのファイル名は、この端末の控えです。</p>`;
  }

  /* 1件（まだ・家が無い・一覧にない） */
  function itemSheet(x, seq) {
    if (!x) return;
    if (x.t === 'dnc') { const sq = seq || [x]; dncBar(sq, Math.max(0, sq.indexOf(x))); return; }
    if (x.t === 'tmp') { check([x], 0); return; }
    const tt = itemTitle(x);
    setSheet(headHtml(null, x.t === 'gone' ? '一覧にない' : x.t === 'nohouse' ? '家が無い' : 'まだ', KIND[x.kind] ? KIND[x.kind].name : '') + `
      <p><b data-notr>${esc(tt.a)}</b></p>
      <p class="muted">${esc(tt.sub)}${x.l ? '・' + esc(langName(x.l)) : ''}${x.room ? '・' + esc(x.room) + '号室' : ''}</p>
      ${x.t === 'gone' ? `<p class="hint">スプレッドシートの一覧から消えた行です。この行から入れた印 ${x.keys.length}件${x.keys.some(k => (x.kind === 'lang' ? (langV(k) || {}).u : (C()[k] || {}).ck)) ? '' : '（確かめずみ）'}を外せます。</p>
        <button type="button" class="btn danger block" id="srGoneDel">印を外す</button>` : `
      ${x.lat != null ? '<button type="button" class="btn primary block" id="srPick">地図で家をえらぶ</button>' : ''}
      ${x.lat != null && !x.appx ? '<button type="button" class="btn block" id="srPut">仮に置く（近くの家か、仮の家）</button>' : ''}
      ${x.lat == null ? '<p class="hint">場所が分かりません。家の画面から、手で印を付けてください。</p>' : ''}
      <button type="button" class="btn block" id="srDrop">一覧から外す（入れない）</button>`}
      <button type="button" class="btn block" id="srBackL">一覧へ</button>`);
    $('#srBackL').onclick = () => openList();
    const gd = $('#srGoneDel'); if (gd) gd.onclick = () => { commitIn(x.keys.filter(k => k.indexOf('|') > 0).map(k => parseKey(k)[0]), '一覧にない行の印を外しました', () => x.keys.forEach(k => { if (x.kind === 'lang') delete D().langs[k]; else delete D().caution[k]; })); openList(); };
    const pk = $('#srPick'); if (pk) pk.onclick = () => pickOnMap({ lat: x.lat, lng: x.lng }, h => placePending(x, h));
    const pt = $('#srPut'); if (pt) pt.onclick = () => putAll([x]);
    const dr = $('#srDrop'); if (dr) dr.onclick = () => { dropPending(x); toast('一覧から外しました'); openList(); };
  }
  function dropPending(x) {
    const pend = ldJ(PEND_KEY, {}), a = pend[x.s] || [];
    a.splice(x.j, 1);
    if (a.length) pend[x.s] = a; else delete pend[x.s];
    svJ(PEND_KEY, pend);
  }
  /* まだの行を、えらんだ家（h、無ければ x の場所に仮の家）に入れる */
  function placePending(x, h, unit) {
    const at = new Date().toISOString();
    const r = { kind: x.kind, l: x.l, addr: x.addr, memo: x.memo, date: x.date, pos: { lat: x.lat, lng: x.lng } };
    if (h && h.type === 'apt' && !unit && x.kind === 'lang') { chooseUnit(h, x.room, u => placePending(x, h, u), true); return; }
    dropPending(x);
    commitIn(h ? [h.id] : [], '入れました', () => {
      const v = markVal(r, x.s, at);
      if (x.kind === 'lang') {
        let hh = h;
        if (!hh) { hh = { id: 'h' + uid(), terrId: terrOf(x.lat, x.lng), type: 'house', lat: x.lat, lng: x.lng, label: '', units: [], prov: true, imp: true, createdAt: at, createdBy: me().id }; D().houses.push(hh); }
        D().langs[K(hh.id, unit || '')] = v;
      } else if (h && !(h.type === 'apt' && unit)) D().caution[K(h.id, '')] = v;
      else D().caution['pin:' + uid()] = Object.assign(v, { p: 1, lat: h ? h.lat : x.lat, lng: h ? h.lng : x.lng }, h ? { room: String(uName(h, unit)), h: h.id } : {}, { t: terrOf(x.lat, x.lng) || undefined });
    });
    openList();
  }
  /* 残りを全部、仮に置く */
  function putAll(list) {
    const near = window.kyohiApi.houseGrid(), used = new Set(), at = new Date().toISOString();
    const L = D().langs || {}, Cs = C();
    let nLink = 0, nProv = 0, nPin = 0;
    const hids = new Set(), done = [];
    const plan = list.map(x => {
      const cand = near(x.lat, x.lng, APT_M);
      let h = null, u = '';
      if (x.room) {
        const a = cand.find(([y]) => y.type === 'apt' && window.kyohiApi.unitMatch(y, x.room));
        if (a) { h = a[0]; u = window.kyohiApi.unitMatch(a[0], x.room); }
        else if (x.kind === 'lang') { const ap = cand.filter(([y]) => y.type === 'apt'); if (ap.length === 1 && waitKey(x.room)) { h = ap[0][0]; u = waitKey(x.room); } } // 部屋待ち
      }
      if (!h) { const hs = cand.filter(([y, d]) => y.type !== 'apt' && d <= HOUSE_M); if (hs.length) h = hs[0][0]; }
      if (h) { const key = x.kind + K(h.id, u); if (used.has(key) || (x.kind === 'lang' ? L[K(h.id, u)] : Cs[K(h.id, u)])) h = null; else used.add(key); }
      return { x, h, u };
    });
    plan.forEach(p => { if (p.h) hids.add(p.h.id); });
    commitIn([...hids], '残りを仮に置きました', () => {
      plan.forEach(({ x, h, u }) => {
        const v = markVal({ kind: x.kind, l: x.l, addr: x.addr, memo: x.memo, date: x.date, pos: { lat: x.lat, lng: x.lng } }, x.s, at);
        if (x.kind === 'lang') {
          if (!x.l) return;
          let hh = h;
          if (!hh) { hh = { id: 'h' + uid(), terrId: terrOf(x.lat, x.lng), type: 'house', lat: x.lat, lng: x.lng, label: '', units: [], prov: true, imp: true, createdAt: at, createdBy: me().id }; D().houses.push(hh); nProv++; } else nLink++;
          D().langs[K(hh.id, u)] = v;
        } else if (h && !(h.type === 'apt' && u)) { D().caution[K(h.id, '')] = v; nLink++; }
        else { D().caution['pin:' + uid()] = Object.assign(v, { p: 1, lat: h ? h.lat : x.lat, lng: h ? h.lng : x.lng }, h ? { room: String(uName(h, u)), h: h.id } : {}, { t: terrOf(x.lat, x.lng) || undefined }); if (h) nLink++; else nPin++; }
        done.push(x);
      });
    });
    const pend = ldJ(PEND_KEY, {});
    done.forEach(x => { if (pend[x.s]) pend[x.s][x.j] = null; });
    Object.keys(pend).forEach(id => { pend[id] = (pend[id] || []).filter(Boolean); if (!pend[id].length) delete pend[id]; });
    svJ(PEND_KEY, pend);
    setTimeout(() => toast(`つないだ ${nLink}件・仮の家 ${nProv}軒・場所だけの印 ${nPin}件（どれも未確認）`), 2600);
    openList();
  }
  /* 仮をまとめて外す（未確認の印と、そのために置いた仮の家。確かめずみは残す） */
  async function unAll(imp) {
    const us = unconfirmed(imp);
    if (!us.length) return;
    if (!await askB(`未確認の印 ${us.length}件を外します。確かめずみの印は残します。記録や印のない仮の家（取り込みで置いたもの）も消します。`, { title: '仮をまとめて外しますか', ok: '外す' })) return;
    removeMarks(us, `仮の印を ${us.length}件外しました`);
    openList();
  }
  function removeMarks(us, msg) {
    const hids = [...new Set(us.map(x => (x.k.indexOf('|') > 0 ? parseKey(x.k)[0] : (C()[x.k] || {}).h)).filter(Boolean))];
    commitIn(hids, msg, () => us.forEach(x => { if (x.kind === 'lang') delete D().langs[x.k]; else delete D().caution[x.k]; }));
    const ps = hids.map(houseById).filter(h => h && h.prov && h.imp && !houseHasRec(h) && !Object.keys(D().langs || {}).some(k => parseKey(k)[0] === h.id));
    ps.forEach(h => { const copy = clone(h); deleteHouseData(h.id); Store.pushHouse(copy, true); });
    if (ps.length) { buildIndex(); renderHouses(); }
  }
  async function undoImport(id) {
    const dx = dncImports().find(x => x.id === id);
    if (dx) { // 尊重の取り込み：その回の尊重を外す
      if (!await askB(`この取り込みで入れた尊重 ${dx.n}件を外します。区域係が手で付けた尊重・訪問しない・ほかの回の取り込みは残します。取り込んだときに外れた再訪問の印は、もどりません。`, { title: `${DNC_SRC[dx.src]}（${fmtDay(dx.at)}）を取り消しますか`, ok: '取り消す', danger: true })) return;
      const hids = [...new Set(dx.keys.filter(k => k.indexOf('|') > 0).map(k => parseKey(k)[0]))];
      commitIn(hids, `尊重の取り込みを取り消しました（${dx.n}件）`, () => dx.keys.forEach(k => { delete D().dnc[k]; }));
      openList('hist');
      return;
    }
    const us = unconfirmed(id), all = imports().find(x => x.id === id) || { n: 0, pend: 0 };
    const keep = all.n - us.length;
    if (!await askB(`未確認の印 ${us.length}件を外します。${keep ? `確かめずみの ${keep}件は残します。` : ''}${all.pend ? `まだの ${all.pend}件も一覧から外します。` : ''}記録のない仮の家（この取り込みで置いたもの）も消します。`, { title: `${id} の取り込みを取り消しますか`, ok: '取り消す' })) return;
    if (us.length) removeMarks(us, `${id} の取り込みを取り消しました（${us.length}件）`);
    const pend = ldJ(PEND_KEY, {}); delete pend[id]; svJ(PEND_KEY, pend);
    if (!us.length) toast('取り消しました');
    openList('hist');
  }

  /* =========================================================
     地図の帯で確かめる（集合住宅の一覧と同じ形）
     ========================================================= */
  let bar = null, layer = null, cross = null;
  function mapOff() {
    tapPickOff();
    if (bar) { bar.remove(); bar = null; }
    paintSoon(); // 帯を閉じたら「← 取り込んだ印の一覧」を出し直す
    if (cross) { cross.remove(); cross = null; }
    if (layer && typeof map !== 'undefined') { try { map.removeLayer(layer); } catch (e) { /* そのまま */ } }
    layer = null;
  }
  function info(x) {
    const v = x.kind === 'lang' ? langV(x.k) : C()[x.k];
    if (!v) return null;
    let h = null, u = '';
    if (x.k.indexOf('|') > 0) { [h, u] = parseKey(x.k); h = houseById(h); } else if (v.h) { h = houseById(v.h); u = v.room || ''; }
    const p = Array.isArray(v.p) ? v.p : (v.p && v.lat != null ? [v.lat, v.lng] : null);
    return { v, h, u, p };
  }
  function check(seq, i) {
    const x = seq[i];
    if (!x) { mapOff(); toast('未確認は、ここまでです'); openList(); return; }
    const I = info(x);
    if (!I) { check(seq, i + 1); return; }
    if (typeof L === 'undefined' || typeof map === 'undefined') return;
    mapOff(); closeSheet(); showView('map');
    layer = L.layerGroup();
    if (I.p) L.circleMarker(I.p, { radius: 14, color: '#C2410C', weight: 3, dashArray: '5 4', fillColor: '#C2410C', fillOpacity: .18 }).bindTooltip('元の位置', { permanent: true, direction: 'top', offset: [0, -10], opacity: 1 }).addTo(layer);
    if (I.h) L.circleMarker([I.h.lat, I.h.lng], { radius: 22, color: '#1d3a5a', weight: 5, fillOpacity: 0 }).bindTooltip('つないだ家', { permanent: true, direction: 'bottom', offset: [0, 14], opacity: 1 }).addTo(layer);
    if (I.p && I.h) L.polyline([I.p, [I.h.lat, I.h.lng]], { color: '#C2410C', weight: 3, dashArray: '6 5' }).addTo(layer);
    layer.addTo(map);
    const pts = [I.p, I.h ? [I.h.lat, I.h.lng] : null].filter(Boolean);
    const go = () => { try { map.invalidateSize(); if (pts.length > 1) map.fitBounds(pts, { maxZoom: 19, padding: [60, 60] }); else if (pts.length) map.setView(pts[0], 19); } catch (e) { /* そのまま */ } };
    setTimeout(go, 200); setTimeout(go, 700);
    const m = I.p && I.h ? Math.round(distM(I.p, [I.h.lat, I.h.lng])) : null;
    const kindTxt = x.kind === 'lang' ? langName(I.v.l) : '注意';
    bar = document.createElement('div');
    bar.className = 'gb-mapbar';
    bar.innerHTML = `<button type="button" class="x" data-a="x" aria-label="閉じる">×</button>
      <p class="t"><span class="sr-tag" style="background:${x.kind === 'lang' ? '#AD1457' : '#E8590C'};color:#fff">${esc(kindTxt)}</span> <span class="sr-tag u">未確認</span> <small>${i + 1} / ${seq.length}</small><br>
        <b data-notr>${esc(I.v.a || I.v.n || (I.h && I.h.label) || '（書きこみなし）')}</b>${I.u ? `　${esc(String(uName(I.h, I.u)))}号室` : ''}<br>
        <small>${m != null ? `元の位置から ${m}m の家に、自動でつなぎました` : I.h ? '自動でつないだ家です' : '場所だけの印です'}・${esc(x.s || '')}</small></p>
      <div class="acts">
        <button type="button" class="btn primary" data-a="ok" style="flex-basis:100%">これでよい</button>
        <button type="button" class="btn" data-a="other">ほかを選ぶ</button>
        ${I.h && I.h.type === 'apt' && x.kind === 'lang' ? '<button type="button" class="btn" data-a="room">部屋</button>' : ''}
        <button type="button" class="btn" data-a="list">一覧へ</button>
        ${i < seq.length - 1 ? '<button type="button" class="btn" data-a="next">次の件</button>' : ''}
      </div>`;
    document.getElementById('map').parentElement.appendChild(bar);
    bar.onclick = e => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      const act = a.dataset.a;
      if (act === 'x') { mapOff(); return; }
      if (act === 'list') { mapOff(); openList(); return; }
      if (act === 'next') { check(seq, i + 1); return; }
      if (act === 'ok') { confirmMark(x); toast('次の件です'); setTimeout(() => check(seq, i + 1), 300); return; }
      if (act === 'room') { chooseUnit(I.h, I.u, u => { moveMark(x, I.h, u); setTimeout(() => check(seq, i), 300); }, x.kind === 'lang'); return; }
      if (act === 'other') pickOnMap(I.p ? { lat: I.p[0], lng: I.p[1] } : I.h, h => { moveMark(x, h); setTimeout(() => check(seq, i), 300); }, () => check(seq, i));
    };
  }
  /* 取り込んだ尊重を地図の帯で見る（家を見る・外す・一覧へ・次の件） */
  function dncBar(seq, i) {
    const x = seq[i];
    if (!x) { mapOff(); openList(); return; }
    const I = dncInfo(x.k);
    if (!I || !I.pos) { dncBar(seq, i + 1); return; }
    if (typeof L === 'undefined' || typeof map === 'undefined') return;
    mapOff(); closeSheet(); showView('map');
    layer = L.layerGroup();
    L.circleMarker(I.pos, { radius: 22, color: '#C62828', weight: 5, fillOpacity: 0 }).addTo(layer);
    layer.addTo(map);
    const go = () => { try { map.invalidateSize(); map.setView(I.pos, 19); } catch (e) { /* そのまま */ } };
    setTimeout(go, 200); setTimeout(go, 700);
    const tt = itemTitle(x);
    bar = document.createElement('div');
    bar.className = 'gb-mapbar';
    bar.innerHTML = `<button type="button" class="x" data-a="x" aria-label="閉じる">×</button>
      <p class="t"><span class="sr-tag" style="background:#C62828;color:#fff">尊重</span> <small>${i + 1} / ${seq.length}</small><br><b data-notr>${esc(tt.a)}</b><br><small>${esc(tt.sub)}</small></p>
      <div class="acts">
        ${I.h ? '<button type="button" class="btn" data-a="open">家を見る</button>' : ''}
        <button type="button" class="btn danger" data-a="del">この尊重を外す</button>
        <button type="button" class="btn" data-a="list">一覧へ</button>
        ${i < seq.length - 1 ? '<button type="button" class="btn primary" data-a="next">次の件</button>' : ''}
      </div>`;
    document.getElementById('map').parentElement.appendChild(bar);
    bar.onclick = async e => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      const act = a.dataset.a;
      if (act === 'x') { mapOff(); return; }
      if (act === 'list') { mapOff(); openList(); return; }
      if (act === 'next') { dncBar(seq, i + 1); return; }
      if (act === 'open') { mapOff(); goTo(I.h.id); return; }
      if (act === 'del') {
        if (!await askB('この家の尊重の印を外します。', { title: 'この尊重を外しますか', ok: '外す', danger: true })) return;
        commitIn(I.h ? [I.h.id] : [], '尊重を外しました', () => { delete D().dnc[x.k]; });
        seq.splice(i, 1);
        dncBar(seq, i);
      }
    };
  }
  function confirmMark(x) {
    const hid = x.k.indexOf('|') > 0 ? parseKey(x.k)[0] : null;
    commitIn(hid ? [hid] : [], '確かめました', () => {
      if (x.kind === 'lang') { const o = Object.assign({}, D().langs[x.k]); delete o.u; D().langs[x.k] = o; }
      else { const o = Object.assign({}, D().caution[x.k]); delete o.ck; D().caution[x.k] = o; }
    });
  }
  /* 印を別の家へ（h が無ければ、えらんだ場所に仮の家）。動かした印は確かめずみ */
  function moveMark(x, h, unit) {
    const I = info(x); if (!I) return;
    if (h && h.type === 'apt' && unit === undefined && x.kind === 'lang') { chooseUnit(h, x.room || '', u => moveMark(x, h, u), true); return; }
    const old = I.h, at = new Date().toISOString();
    commitIn([old && old.id, h && h.id].filter(Boolean), '家をえらび直しました', () => {
      const v = Object.assign({}, I.v, { at }); delete v.u; delete v.ck;
      if (x.kind === 'lang') { delete D().langs[x.k]; D().langs[K(h.id, unit || '')] = v; x.k = K(h.id, unit || ''); }
      else {
        delete D().caution[x.k];
        if (h.type === 'apt' && unit) { const k = 'pin:' + uid(); D().caution[k] = Object.assign(v, { p: 1, lat: h.lat, lng: h.lng, room: String(uName(h, unit)), h: h.id }); x.k = k; }
        else { delete v.p; delete v.room; delete v.h; D().caution[K(h.id, '')] = v; x.k = K(h.id, ''); }
      }
    });
    if (old && old.prov && old.imp && old.id !== (h && h.id)) setTimeout(() => {
      const o = houseById(old.id);
      if (o && !houseHasRec(o) && !Object.keys(D().langs || {}).some(k => parseKey(k)[0] === o.id)) { const copy = clone(o); deleteHouseData(o.id); Store.pushHouse(copy, true); buildIndex(); renderHouses(); }
    }, 200);
  }
  /* 部屋待ちの外国語のキーの部屋（~202）。番号が無ければ空 */
  const waitKey = room => { const r = window.normRoomNo ? window.normRoomNo(room) : String(room || '').trim(); return r ? (window.LANG_WAIT || '~') + r.slice(0, 20) : ''; };
  /* wait：外国語のとき、まだ部屋の無い番号でも入れられる（部屋待ち。done('~202')） */
  function chooseUnit(h, cur, done, wait) {
    const us = (h.units || []).slice();
    if (!us.length && !wait) { done(''); return; }
    const cur0 = String(cur || '').replace(/^~/, '');
    setSheet(headHtml(null, '部屋をえらぶ', esc(h.label || '集合住宅')) + `
      ${!us.length ? '<p class="notice">この建物には、まだ部屋が入っていません。</p>' : ''}
      ${wait ? `<div class="notice"><b>部屋がまだ無い番号のときは</b><br>部屋番号を入れて記録しておくと、あとで建物にその部屋を入れたとき、その部屋の外国語の印になります。
        <label class="field"><span>部屋番号</span><input type="text" id="sruRoom" maxlength="20" value="${esc(cur0)}" placeholder="例：202"></label>
        <button type="button" class="btn primary block" id="sruWait">この部屋番号で記録する</button></div>` : ''}
      <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px">${us.map(u => `<button type="button" class="btn${String(u) === String(cur) ? ' primary' : ''}" data-sru="${esc(u)}">${esc(String(uName(h, u)))}</button>`).join('')}</div>
      <button type="button" class="btn block" data-close>やめる</button>`);
    $$('[data-sru]').forEach(b => b.onclick = () => { closeSheet(); done(b.dataset.sru); });
    const wb = $('#sruWait');
    if (wb) wb.onclick = () => {
      const v = $('#sruRoom').value, u = window.roomUnitOf ? window.roomUnitOf(h, v) : '', k = waitKey(v);
      if (!k) { toast('部屋番号を入れてください'); return; }
      closeSheet(); done(u || k);
    };
  }
  /* 地図で家・建物をえらぶ。done(h)。家の印をタップしてえらぶ（尊重のつなぎ直しと同じ。app.js の onHouseTap から srPickHouse）。
     印が無い所は「印が無い所にする」で十字にして、その場所（外国語は仮の家を置く・注意は場所だけの印） */
  let tapPick = null; // { done, back }：家の印のタップを待っている
  function tapPickOff() {
    if (!tapPick) return;
    tapPick = null;
    document.body.classList.remove('focusmode');
    const mt = document.getElementById('mapTools'); if (mt) mt.hidden = false;
    setTimeout(() => { try { map.invalidateSize(); } catch (e) { /* そのまま */ } }, 30);
  }
  window.srPickHouse = id => {
    if (!tapPick) return false;
    const h = houseById(id); if (!h) return true;
    const d = tapPick.done;
    mapOff();
    d(h);
    return true;
  };
  function pickOnMap(at, done, back) {
    if (typeof L === 'undefined' || typeof map === 'undefined') return;
    mapOff(); closeSheet(); showView('map');
    if (mode !== 'normal' && typeof setMode === 'function') setMode('normal');
    const tid = at && at.lat != null && typeof terrOf === 'function' ? terrOf(at.lat, at.lng) : null; // その区域の家の印を出す
    if (tid && typeof selectTerr === 'function' && typeof selTerrId === 'function' && selTerrId() !== tid) selectTerr(tid);
    document.body.classList.add('focusmode');
    const mt = document.getElementById('mapTools'); if (mt) mt.hidden = true;
    tapPick = { done, back };
    if (at && at.lat != null) {
      layer = L.layerGroup([L.circleMarker([at.lat, at.lng], { radius: 14, color: '#C2410C', weight: 3, dashArray: '5 4', fillColor: '#C2410C', fillOpacity: .18, interactive: false })]).addTo(map);
    }
    const go = () => { try { map.invalidateSize(); if (at && at.lat != null) map.setView([at.lat, at.lng], 19); } catch (e) { /* そのまま */ } };
    setTimeout(go, 200); setTimeout(go, 700);
    const host = document.getElementById('map').parentElement;
    bar = document.createElement('div'); bar.className = 'gb-mapbar';
    bar.innerHTML = `<button type="button" class="x" data-a="x" aria-label="やめる">×</button>
      <p class="t"><b>つなぐ家・建物の印をタップしてください</b><br><small>オレンジの点線は元の位置です。集合住宅は、そのあと部屋をえらびます。</small></p>
      <div class="acts"><button type="button" class="btn" data-a="cross">印が無い所にする</button><button type="button" class="btn" data-a="x">もどる</button></div>`;
    host.appendChild(bar);
    bar.onclick = e => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === 'x') { mapOff(); if (back) back(); else openList(); return; }
      if (a.dataset.a === 'cross') crossPick(done, back);
    };
  }
  /* 十字で場所をえらぶ（家の印が無い所）。十字の下に家の印があれば、その家 */
  function crossPick(done, back) {
    const c0 = map.getCenter();
    mapOff();
    try { map.setView(c0, Math.max(map.getZoom(), 19)); } catch (e) { /* そのまま */ }
    const host = document.getElementById('map').parentElement;
    cross = document.createElement('div'); cross.className = 'sr-cross'; host.appendChild(cross);
    bar = document.createElement('div'); bar.className = 'gb-mapbar';
    bar.innerHTML = `<button type="button" class="x" data-a="x" aria-label="やめる">×</button>
      <p class="t"><b>場所をえらぶ</b><br>地図を動かして、十字の真ん中を合わせてください。<br><small>外国語はそこに仮の家を置きます・注意は場所だけの印にします。</small></p>
      <div class="acts"><button type="button" class="btn primary" data-a="set">ここにする</button><button type="button" class="btn" data-a="x">もどる</button></div>`;
    host.appendChild(bar);
    bar.onclick = async e => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === 'x') { mapOff(); if (back) back(); else openList(); return; }
      const c = map.getCenter(), cp = map.latLngToContainerPoint(c);
      let best = null, bd = 26;
      D().houses.forEach(h => {
        if (!h || h.lat == null || distM([c.lat, c.lng], [h.lat, h.lng]) > 60) return;
        const p = map.latLngToContainerPoint([h.lat, h.lng]), d = Math.hypot(p.x - cp.x, p.y - cp.y);
        if (d <= bd) { bd = d; best = h; }
      });
      if (!best && !await askB('十字の下に家の印がありません。この場所にしますか？', { title: 'ここにしますか', ok: 'ここにする' })) return;
      mapOff();
      if (!best) {
        const at2 = new Date().toISOString();
        const h = { id: 'h' + uid(), terrId: terrOf(c.lat, c.lng), type: 'house', lat: Math.round(c.lat * 1e6) / 1e6, lng: Math.round(c.lng * 1e6) / 1e6, label: '', units: [], prov: true, imp: true, createdAt: at2, createdBy: me().id };
        commitIn([], '仮の家を置きました', () => { D().houses.push(h); });
        done(h);
        return;
      }
      done(best);
    };
  }

  /* =========================================================
     スプレッドシート（取り込み用のスプレッドシートが mk_sync で送った一覧）
     ========================================================= */
  async function openSync() {
    if (!LIVE) { infoSheet('練習・試作モードでは使えません', 'スプレッドシートからの取り込みは、本番のサーバーにつながっているときだけ使えます。'); return; }
    toast('届いた一覧を読んでいます…');
    try { const r = await api('mk_list', {}, { timeout: 60000 }); SYNC = r; }
    catch (e) { infoSheet('読めませんでした', e && e.code === 'unknown_action' ? 'サーバーがまだ新しくなっていません。' : 'インターネットの接続を確かめて、もう一度ためしてください。'); return; }
    const srcs = SYNC.srcs || [], rows = SYNC.rows || [], sm = ldJ(SYNC_KEY, {});
    setSheet(headHtml(null, 'スプレッドシートから取り込む', '印の一覧') + steps(1) + `
      ${SYNC.key && SYNC.key.has ? '' : '<div class="notice warn">取り込みの鍵がまだありません。区域係の画面 ＞ 集合住宅 ＞「外の一覧とつなぐ」で鍵を作り、取り込み用のスプレッドシートに入れてください（外の一覧と同じ鍵です）。</div>'}
      ${srcs.length ? srcs.map(s => { const rs = rows.filter(r => r.src === s.src), m = sm[s.src] || {};
        const nNew = rs.filter(r => !r.gone && !(m[r.k] && m[r.k].at >= (r.ch || r.at))).length, nGone = rs.filter(r => r.gone).length;
        return `<div class="sr-box"><b data-notr>${esc(s.label || s.src)}</b><small class="muted">最後に届いた日：${s.at ? fmtDay(s.at) : '―'}・${rs.filter(r => !r.gone).length}行${nGone ? `・一覧にない ${nGone}` : ''}</small>
          <p style="margin:4px 0">まだ入れていない・変わった行：<b>${nNew}件</b></p>
          <div class="row"><button type="button" class="btn small primary" data-srsy="${esc(s.src)}"${nNew ? '' : ' disabled'}>取り込む</button><button type="button" class="btn small" data-srstop="${esc(s.src)}">一覧をやめる</button></div></div>`; }).join('')
        : '<div class="empty">まだ届いていません</div>'}
      <details class="dncfold"><summary>取り込み用のスプレッドシートの用意</summary>
        <p class="hint">印の一覧のスプレッドシートに、送るための Apps Script（「区域マップへ印を送る」）を貼ります。メニュー「確かめる（送らない）／今すぐ送る／毎晩自動で送る」で送ります。見出しの名前（住所・部屋・区域番号・種類・言語・メモ・緯度・経度）で列を見つけます。送るのは住所・部屋・区域番号・種類・言語・メモ・緯度経度だけです（名前・電話番号は送りません）。</p></details>
      <button type="button" class="btn block" id="srBackS">もどる</button>`);
    $('#srBackS').onclick = () => open();
    $$('[data-srsy]').forEach(b => b.onclick = () => syncRun(b.dataset.srsy));
    $$('[data-srstop]').forEach(b => b.onclick = () => stopSync(b.dataset.srstop));
  }
  function syncRun(src) {
    const s = (SYNC.srcs || []).find(x => x.src === src) || { src };
    const m = ldJ(SYNC_KEY, {})[src] || {};
    const rows = (SYNC.rows || []).filter(r => r.src === src && !r.gone && !(m[r.k] && m[r.k].at >= (r.ch || r.at))).map((r, j) => {
      const lg = r.lang ? (langOfCell(r.lang) || langInText(r.lang).code) : '';
      return { i: j + 1, k: r.k, ch: r.ch || r.at, kind: r.kind || '', addr: r.addr || '', lat: r.lat != null ? r.lat : NaN, lng: r.lng != null ? r.lng : NaN, room: r.room || '', no: r.no || '', l: lg || (r.lang ? null : ''), word: r.lang || '', memo: r.memo || '', date: dateOf(r.memo) };
    });
    const noKind = rows.filter(r => !r.kind).length;
    if (noKind) { // 種類の書いていない行：1つの種類にする
      setSheet(headHtml(null, '種類の書いていない行', esc(s.label || src)) + `<p>種類の書いていない行が ${noKind}件あります。どの種類にしますか。</p>
        <div class="sr-chips" style="margin-left:0">${KORDER.map(k => `<button type="button" class="sr-chip" data-srnk="${k}">${KIND[k].name}</button>`).join('')}</div>
        <button type="button" class="btn block" data-srnk="">その行は入れない</button>`);
      $$('[data-srnk]').forEach(b => b.onclick = () => { rows.forEach(r => { if (!r.kind) r.kind = b.dataset.srnk; }); go(); });
      return;
    }
    go();
    function go() {
      const unk = [...new Set(rows.filter(r => r.kind === 'lang' && r.l === null).map(r => r.word))];
      if (unk.length) { // 言語の書き方をそろえる
        const lm = {};
        setSheet(headHtml(null, '言語の書き方をそろえる', esc(s.label || src)) + `<div class="sr-box">${unk.map(w => `<div class="sr-lr"><span class="bad">${esc(w)}</span><span>→</span><select data-srlw="${esc(w)}"><option value="">入れない</option>${LANGS.map(([l, nm]) => `<option value="${l}">${esc(nm)}</option>`).join('')}</select></div>`).join('')}</div>
          <button type="button" class="btn primary block" id="srLwGo">次へ</button>`);
        $$('[data-srlw]').forEach(x => x.onchange = () => { lm[x.dataset.srlw] = x.value; });
        $('#srLwGo').onclick = () => { rows.forEach(r => { if (r.kind === 'lang' && r.l === null) r.l = lm[r.word] || ''; }); route({ label: s.label || src, sync: src }, rows.filter(r => r.kind && (r.kind !== 'lang' || r.l))); };
        return;
      }
      route({ label: s.label || src, sync: src }, rows.filter(r => r.kind && (r.kind !== 'lang' || r.l)));
    }
  }
  async function stopSync(src) {
    if (!await askB('この一覧の、届いた行を消します。入れた印はそのまま残ります（いらない印は「取り込んだ印」の一覧の履歴から取り消せます）。取り込み用のスプレッドシートからも、この一覧を外してください。', { title: 'この一覧をやめますか', ok: 'やめる' })) return;
    try { await api('mk_src_del', { src }, { timeout: 60000 }); } catch (e) { toast('やめられませんでした'); return; }
    const sm = ldJ(SYNC_KEY, {}); delete sm[src]; svJ(SYNC_KEY, sm);
    toast('一覧をやめました');
    openSync();
  }

  /* =========================================================
     外への口（torikomi.js・gaikokugo.js）
     ========================================================= */
  /* =========================================================
     家・建物の画面に出す「確かめていない結びつき」（区域係だけ）：外国語（u）・注意（ck）・部屋の尊重（自動でつないだ）
     window.provMarkNotice(h, unit, ctx)　ctx：'house'（家・部屋の画面）・'seq'（続けて入力）・'bld'（建物の編集）
     ・今の家（部屋）の印：何を・どこから・元の書きこみ と「合っている／ちがう家（部屋）をえらぶ／言語を直す／印を外す」
     ・集合住宅：ほかに確かめていない部屋があれば1行にまとめ、「全部合っている」
     尊重の自動でつないだ家（部屋）のお知らせは kyohi.js（dncCheckNotice）が出す
     ========================================================= */
  function provMarksOf(h) {
    const out = [], L = D().langs || {}, Cs = C(), dn = D().dnc || {};
    const units = [''].concat(h.units || []);
    units.forEach(u => {
      const k = K(h.id, u);
      if (L[k] && L[k].u) out.push({ kind: 'lang', k, unit: u, s: L[k].s });
      if (Cs[k] && Cs[k].ck) out.push({ kind: 'cau', k, unit: u, s: Cs[k].im });
      if (u && dn[k] && typeof dn[k] === 'object' && dn[k].auto && !isSkipV(dn[k])) out.push({ kind: 'dnc', k, unit: u });
    });
    for (const k in Cs) { // 部屋ごとの注意（場所だけの注意に h・room）
      const v = Cs[k];
      if (!v || !v.ck || k.indexOf('|') > 0 || v.h !== h.id) continue;
      out.push({ kind: 'cau', k, unit: (h.units || []).find(x => String(uName(h, x)) === String(v.room || '')) || '', s: v.im, pin: 1 });
    }
    return out;
  }
  const PV_KIND = { lang: '外国語', cau: '注意', dnc: '尊重' };
  function provOne(h, x, ctx) {
    const I = x.kind === 'dnc' ? null : info(x); if (x.kind !== 'dnc' && !I) return '';
    const v = I ? I.v : null, apt = h.type === 'apt', where = x.unit ? `${esc(String(uName(h, x.unit)))}号室の` : '';
    const what = x.kind === 'lang' ? `外国語（${esc(langName(v.l))}）` : '注意';
    const m = I && I.p && I.h ? Math.round(distM(I.p, [I.h.lat, I.h.lng])) : null;
    const sub = [m != null ? `元の位置から ${m}m の${apt ? '建物' : '家'}につないでいます` : '',
      v && v.a ? `元の書きこみ：「<span data-notr>${esc(v.a)}</span>」` : '', v && v.n ? `注意の文：「<span data-notr>${esc(v.n)}</span>」` : '', x.s ? esc(x.s) : ''].filter(Boolean).join('<br>');
    const d = `data-k="${esc(x.k)}" data-kind="${x.kind}" data-h="${esc(h.id)}" data-u="${esc(x.unit)}" data-ctx="${ctx}"`;
    return `<div class="notice warn" data-pvbox><b>${where}${what}の印を、取り込みで自動でつなぎました。</b> <span class="sr-tag u">未確認</span>${sub ? `<br><small>${sub}</small>` : ''}
      <div class="actions"><button type="button" class="btn small primary" data-pv="ok" ${d}>合っている</button>
      <button type="button" class="btn small" data-pv="other" ${d}>${apt ? 'ちがう部屋をえらぶ' : 'ちがう家をえらぶ'}</button>
      ${apt ? `<button type="button" class="btn small" data-pv="otherb" ${d}>ちがう建物をえらぶ</button>` : ''}
      ${x.kind === 'lang' ? `<button type="button" class="btn small" data-pv="lang" ${d}>言語を直す</button>` : ''}
      ${apt ? '' : `<button type="button" class="btn small" data-pv="del" ${d}>印を外す</button>`}</div></div>`;
  }
  function provMarkNotice(h, unit, ctx) {
    if (!h || typeof isAdmin !== 'function' || !isAdmin()) return '';
    const all = provMarksOf(h); if (!all.length) return '';
    const cur = all.filter(x => x.kind !== 'dnc' && (x.unit || '') === (unit || ''));
    const rest = all.filter(x => (x.unit || '') !== (unit || ''));
    let out = cur.map(x => provOne(h, x, ctx || 'house')).join('');
    if (h.type === 'apt' && rest.length) {
      const lab = x => `${esc(String(x.unit ? uName(h, x.unit) : '建物'))}（${x.kind === 'lang' ? esc(langName((D().langs[x.k] || {}).l)) : PV_KIND[x.kind]}）`;
      out += `<div class="notice warn" data-pvbox><span>${cur.length ? 'ほかにも' : ''}確かめていない部屋：<span data-notr>${rest.map(lab).join('・')}</span></span>
        <div class="actions"><button type="button" class="btn small" data-pv="allok" data-h="${esc(h.id)}" data-u="${esc(unit || '')}" data-ctx="${ctx || 'house'}">${rest.length > 1 ? '全部合っている' : '合っている'}</button></div>
        <small class="muted">部屋のボタンの「？」の部屋です。部屋をえらぶと、その部屋のくわしいお知らせが出ます。</small></div>`;
    }
    return out;
  }
  window.provMarkNotice = provMarkNotice;
  function provReopen(hid, unit, ctx) {
    setTimeout(() => {
      const h = houseById(hid);
      if (!h) { closeSheet(); return; }
      if (ctx === 'seq' && typeof openAptSeq === 'function') openAptSeq(hid, unit || undefined);
      else if (ctx === 'bld' && typeof openBuilding === 'function') openBuilding(hid);
      else if (typeof openTarget === 'function') openTarget(hid, unit || '');
    }, 120);
  }
  function langSheet(cur, done) {
    setSheet(headHtml(null, '言語を直す', '') + `<div class="sr-chips" style="margin-left:0">${LANGS.map(([l, nm]) => `<button type="button" class="sr-chip" data-pvl="${l}" aria-pressed="${l === cur}">${esc(nm)}</button>`).join('')}</div>
      <button type="button" class="btn block" data-close>やめる</button>`);
    $$('[data-pvl]').forEach(b => b.onclick = () => done(b.dataset.pvl));
  }
  document.addEventListener('click', async ev => {
    const b = ev.target.closest && ev.target.closest('[data-pv]'); if (!b) return;
    let act = b.dataset.pv; const h = houseById(b.dataset.h), unit = b.dataset.u || '', ctx = b.dataset.ctx || 'house';
    if (!h) return;
    if (act === 'allok') {
      const list = provMarksOf(h).filter(x => (x.unit || '') !== unit); // 今の部屋より外（今の部屋は、上のお知らせで）
      if (!list.length) return;
      commitIn([h.id], `${list.length}件を確かめました`, () => list.forEach(x => {
        if (x.kind === 'lang') { const o = Object.assign({}, D().langs[x.k]); delete o.u; D().langs[x.k] = o; }
        else if (x.kind === 'cau') { const o = Object.assign({}, D().caution[x.k]); delete o.ck; D().caution[x.k] = o; }
        else { const o = Object.assign({}, D().dnc[x.k]); delete o.auto; D().dnc[x.k] = o; }
      }));
      provReopen(h.id, unit, ctx);
      return;
    }
    const x = { kind: b.dataset.kind, k: b.dataset.k };
    if (act === 'ok') { confirmMark(x); provReopen(h.id, unit, ctx); return; }
    if (act === 'del') {
      if (!await askB(`この${PV_KIND[x.kind]}の印を外します。`, { title: '印を外しますか', ok: '外す', danger: true })) return;
      removeMarks([x], '印を外しました');
      provReopen(h.id, unit, ctx);
      return;
    }
    if (act === 'lang') {
      langSheet((D().langs[x.k] || {}).l, l => {
        commitIn([h.id], `言語を${langName(l)}に直しました`, () => { const o = Object.assign({}, D().langs[x.k], { l }); delete o.u; D().langs[x.k] = o; });
        provReopen(h.id, unit, ctx);
      });
      return;
    }
    if (act === 'other') {
      if (h.type === 'apt' && ((h.units || []).length || x.kind === 'lang')) { chooseUnit(h, unit, u => { moveMark(x, h, u); provReopen(h.id, u, ctx); }, x.kind === 'lang'); return; }
      act = 'otherb';
    }
    if (act === 'otherb') { // 地図で別の家・建物をえらぶ（集合住宅なら、続けて部屋をえらぶ）
      const I = info(x);
      pickOnMap(I && I.p ? { lat: I.p[0], lng: I.p[1] } : h, nh => {
        if (nh && nh.type === 'apt' && x.kind !== 'lang' && (nh.units || []).length) chooseUnit(nh, '', u => moveMark(x, nh, u));
        else moveMark(x, nh);
      }, () => provReopen(h.id, unit, ctx));
    }
  });

  window.shirushi = { open, openList, imports, unconfirmed, check };
  // gaikokugo.js（外国語の画面）が使う名前
  window.openLangImport = () => open({ kind: 'lang' });
  window.langImports = () => imports().filter(x => x.kinds && (x.kinds.lang || (Array.isArray(x.kinds) && x.kinds.includes('lang'))));
  window.langUnconfirmed = () => unconfirmed().filter(x => x.kind === 'lang').map(x => x.k);
  window.langConfirm = k => confirmMark({ kind: 'lang', k });
  window.undoLangImport = id => undoImport(id);
  window.langCheck = keys => check(keys.map(k => ({ kind: 'lang', k, s: (langV(k) || {}).s })), 0);
})();
