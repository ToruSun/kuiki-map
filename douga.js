/* =========================================================
   使い方の動画（douga.js）
   ・動画を足すときは、douga フォルダに mp4 と表紙の jpg を入れ、下の list に足して ready を true にします。作り方は tools/douga-seisaku/README.md。
   ・mode：'simple'（かんたん）／'detail'（くわしく）／'all'（両方）。どちらの人にも、同じ題名・同じ順で出るように、組でそろえます。
   ・入口は、上の帯の「ヘルプ」だけです（設定・ホームには置きません）。
   ・audio：声が入っている動画だけ true にします（はじめは音なし。動画の上の「声の説明を聞く」で声が出ます）。
   ・need：その機能を使う人だけに出す（'reco'＝おすすめ）
   ・file に es が無い動画は、スペイン語の画面では出ません。
   ・動画が1本も ready でないときは、「ヘルプ」は地図の印の見かただけになります。
   ・見た記録は、本人の端末の中だけに残ります（サーバー・係の画面には送りません）。
   ========================================================= */
var DOUGA = {
  base: 'douga/',
  // 練習モードは、リンク（index.html?renshu=1）で開けます
  list: [
    { id: 'record-simple', mode: 'simple', sec: 48, t: { ja: '家を記録する（会えた・留守・尊重）' }, file: { ja: 'record-simple-ja.mp4' }, poster: 'record-simple.jpg', ready: true, audio: true },
    { id: 'fix-simple', mode: 'simple', sec: 67, t: { ja: 'まちがえた記録を直す' }, file: { ja: 'fix-simple-ja.mp4' }, poster: 'fix-simple.jpg', ready: true, audio: true },
    { id: 'apt-simple', mode: 'simple', sec: 41, t: { ja: 'アパートを記録する' }, file: { ja: 'apt-simple-ja.mp4' }, poster: 'apt-simple.jpg', ready: true, audio: true },
    { id: 'take-simple', mode: 'simple', sec: 62, t: { ja: '区域カードを受け取る・返す' }, file: { ja: 'take-simple-ja.mp4' }, poster: 'take-simple.jpg', ready: true, audio: true },
    { id: 'map-simple', mode: 'simple', sec: 55, t: { ja: '地図の見かた' }, file: { ja: 'map-simple-ja.mp4' }, poster: 'map-simple.jpg', ready: true, audio: true },
    { id: 'follow-simple', mode: 'simple', sec: 57, t: { ja: '再訪問を使う' }, file: { ja: 'follow-simple-ja.mp4' }, poster: 'follow-simple.jpg', ready: true, audio: true },
    { id: 'record-detail', mode: 'detail', sec: 45, t: { ja: '家を記録する（会えた・留守・尊重）' }, file: { ja: 'record-detail-ja.mp4' }, poster: 'record-detail.jpg', ready: true, audio: true },
    { id: 'fix-detail', mode: 'detail', sec: 67, t: { ja: 'まちがえた記録を直す' }, file: { ja: 'fix-detail-ja.mp4' }, poster: 'fix-detail.jpg', ready: true, audio: true },
    { id: 'apt-detail', mode: 'detail', sec: 41, t: { ja: 'アパートを記録する' }, file: { ja: 'apt-detail-ja.mp4' }, poster: 'apt-detail.jpg', ready: true, audio: true },
    { id: 'take-detail', mode: 'detail', sec: 61, t: { ja: '区域カードを受け取る・返す' }, file: { ja: 'take-detail-ja.mp4' }, poster: 'take-detail.jpg', ready: true, audio: true },
    { id: 'map-detail', mode: 'detail', sec: 61, t: { ja: '地図の見かた' }, file: { ja: 'map-detail-ja.mp4' }, poster: 'map-detail.jpg', ready: true, audio: true },
    { id: 'follow-detail', mode: 'detail', sec: 57, t: { ja: '再訪問を使う' }, file: { ja: 'follow-detail-ja.mp4' }, poster: 'follow-detail.jpg', ready: true, audio: true }
  ],
  ui: {
    ja: { title: '使い方の動画',
      pause: '止める', play: '再生', slow: 'ゆっくり', sound: '声の説明を聞く', mute: '声を消す', seek: '動画の位置', close: '閉じる',
      again: 'もう一度', next: '次', offline: '電波のある所で、もう一度押してください', seen: '見ました', sec: '秒', min: '分',
      help: 'ヘルプ', listNote: '短い使い方の動画です（字幕・声つき）。電波のある所で見られます。', vids: '動画で使い方を見る', vidsSub: '本', marks: '印の見かた', marksSub: '区域のようすと、丸や色の意味', credit: '地図：© OpenStreetMap contributors　声：VOICEVOX:WhiteCUL',
      tryTitle: 'やってみること', tryDone: '練習はおしまいです。本番に戻りましょう', exit: '練習をやめる',
      steps: ['区域カードを開く', '家の丸を押して「会えた」', '別の家で「留守」', 'アパートの部屋を記録', '区域を返す'] },
    es: { title: 'Videos de ayuda',
      pause: 'Pausar', play: 'Reproducir', slow: 'Lento', sound: 'Con voz', mute: 'Sin voz', seek: 'Posición del video', close: 'Cerrar',
      again: 'Otra vez', next: 'Siguiente', offline: 'Vuelva a intentarlo donde haya señal', seen: 'Visto', sec: ' s', min: ' min',
      help: 'Ayuda', vids: 'Videos de ayuda', vidsSub: ' videos', marks: 'Significado de las marcas', marksSub: 'Estado del territorio, círculos y colores', listNote: 'Los videos tienen subtítulos, para entenderlos sin sonido. Se necesita señal.', credit: 'Mapa: © OpenStreetMap contributors  Voz: VOICEVOX:WhiteCUL',
      tryTitle: 'Qué probar', tryDone: 'La práctica terminó. Volvamos al uso real', exit: 'Salir de la práctica',
      steps: ['Abrir una tarjeta de territorio', 'Tocar el círculo de una casa y elegir «Encontré»', 'En otra casa, elegir «Ausente»', 'Registrar un apartamento', 'Devolver el territorio'] }
  }
};
window.DOUGA = DOUGA;

(function () {
  'use strict';

  /* ---------- 小さな道具 ---------- */
  var lang = function () { return window.KI && KI.lang === 'es' ? 'es' : 'ja'; };
  var T = function (k) { var u = DOUGA.ui[lang()] || {}; return u[k] != null && u[k] !== '' ? u[k] : DOUGA.ui.ja[k]; };
  var escH = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var q = function (s, r) { return (r || document).querySelector(s); };
  var ready = function () { return typeof Store !== 'undefined' && Store.data && typeof UI !== 'undefined'; };
  var simple = function () { return typeof isSimple === 'function' ? isSimple() : true; };
  var isPractice = function () { return /[?&]renshu=1(&|$)/.test(location.search); };
  var today = function () { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
  var secText = function (s) { return (s >= 60 ? Math.floor(s / 60) + T('min') : '') + (s % 60 || s < 60 ? s % 60 + T('sec') : ''); };
  var KEY = 'kuiki_douga';
  /* 練習モード：練習を始めた時刻（開くたびに保存場所が空になるので、そのつど入れ直す） */
  if (isPractice() && typeof lsGet === 'function' && !lsGet('renshu_t0')) lsSet('renshu_t0', String(Date.now()));

  /* ---------- 見た記録（この端末の中だけ） ---------- */
  var st = null;
  function load() {
    if (st) return st;
    var o = {};
    try { o = JSON.parse((typeof lsGet === 'function' && lsGet(KEY)) || '{}') || {}; } catch (e) { o = {}; }
    st = { seen: o.seen || {}, card: o.card || null };
    return st;
  }
  function save() { try { if (typeof lsSet === 'function') lsSet(KEY, JSON.stringify(st)); } catch (e) { /* 何もしない */ } }

  /* ---------- 表示に使う動画の一覧 ---------- */
  function usable(v) {
    if (!v.ready) return false;
    if (!(v.file && v.file[lang()])) return false;
    var m = simple() ? 'simple' : 'detail';
    if (v.mode !== 'all' && v.mode !== m) return false;
    if (v.need === 'reco') { var tb = q('#tabReco'); return typeof recoOn === 'function' && recoOn() && !!tb && !tb.hidden; }
    return true;
  }
  function list() {
    if (!ready()) return [];
    return DOUGA.list.filter(usable);
  }
  function byId(id) { return list().filter(function (v) { return v.id === id; })[0] || null; }
  function titleOf(v) { return (v.t && (v.t[lang()] || v.t.ja)) || ''; }

  /* ---------- 見た目 ---------- */
  var css = document.createElement('style');
  css.textContent =
    '#homeDouga:empty{display:none}' +
    '.dg-card{margin:10px 0 14px;padding:14px;background:var(--terr-soft,#E5F2EE);border:2px solid var(--line,#C8D2CD);border-radius:16px}' +
    '.dg-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}' +
    '.dg-head b{font-size:19px;color:var(--ink,#17324D)}' +
    '.dg-x{position:relative;width:24px;height:24px;min-height:0;padding:0;border:0;border-radius:50%;background:#0000001a;color:var(--ink,#17324D);font:700 18px/24px system-ui,sans-serif;cursor:pointer;flex:none}' +
    '.dg-x::before{content:"";position:absolute;inset:-10px}' +
    '.dg-card .btn{margin-top:8px}' +
    '.dg-big{min-height:60px;font-size:20px}' +
    '.dg-note{margin:6px 0 0;font-size:14px;color:var(--ink2,#4A5F73);text-align:center}' +
    '.dg-credit{margin:6px 0 0;font-size:13px;color:var(--ink2,#4A5F73);text-align:center}' +
    '.dg-list{display:flex;flex-direction:column;gap:8px;margin:10px 0}' +
    '.dg-row{display:flex;align-items:center;gap:12px;width:100%;min-height:72px;padding:8px;border:2px solid var(--line,#C8D2CD);border-radius:12px;background:var(--paper,#fff);color:var(--ink,#17324D);text-align:left;font:inherit;cursor:pointer}' +
    '.dg-row:active{background:var(--terr-soft,#E5F2EE)}' +
    '.dg-row img,.dg-row .dg-noimg{width:96px;height:54px;border-radius:8px;object-fit:cover;background:#17324D22;flex:none}' +
    '.dg-row span{display:flex;flex-direction:column;gap:2px;font-size:18px;line-height:1.35}' +
    '.dg-row .dg-thumb{position:relative;flex:none;width:96px;height:54px}' +
    '.dg-thumb img,.dg-thumb .dg-noimg{display:block}' +
    '.dg-row .dg-mark{position:absolute;left:50%;top:50%;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:#000000b3;border:2px solid #fff;box-sizing:border-box}' +
    '.dg-mark::after{content:"";position:absolute;left:11px;top:8px;border-style:solid;border-width:7px 0 7px 12px;border-color:transparent transparent transparent #fff}' +
    '.dg-row.dg-marks .dg-thumb{display:flex;flex-direction:row;align-items:center;justify-content:center;gap:10px;background:var(--terr-soft,#E5F2EE);border-radius:8px}' +
    '.dg-marks .pin{flex:none;margin:0}' +
    '.dg-fold>summary{list-style:none;box-sizing:border-box}.dg-fold>summary::-webkit-details-marker{display:none}' +
    '.dg-row .dg-vic,.dg-row.dg-marks .dg-thumb,.dg-row.dg-iken .dg-thumb{width:clamp(44px,calc(420px - 275px*var(--z,1)),96px)}.dg-row span{min-width:0;overflow-wrap:anywhere}.dg-row .dg-kb{word-break:keep-all}' + // とても大きい文字では絵を細くして、題名が1文字ずつ折れないように
    '.dg-row.dg-iken .dg-thumb{display:flex;flex-direction:row;align-items:center;justify-content:center}.dg-row .dg-vic,.dg-row.dg-iken .dg-thumb{background:var(--terr-soft,#E5F2EE);border-radius:8px}' +
    '.dg-fold .dg-chev{flex:none;margin:0 10px 0 auto;width:11px;height:11px;border:solid var(--ink,#17324D);border-width:0 3px 3px 0;transform:translateY(-3px) rotate(45deg)}' +
    '.dg-fold[open] .dg-chev{transform:translateY(3px) rotate(225deg)}' +
    '.dg-fold>.muted{margin:10px 0 0}' +
    '.dg-row small{font-size:14px;color:var(--ink2,#4A5F73)}' +
    '.dg-steps{margin:0 0 4px;padding:0;list-style:none;font-size:18px;line-height:1.5}' +
    '.dg-steps li{display:flex;gap:10px;align-items:flex-start;padding:5px 0;color:var(--ink,#17324D)}' +
    '.dg-steps li i{flex:none;width:26px;height:26px;border:2px solid var(--ink2,#4A5F73);border-radius:50%;background:#fff;font:700 16px/22px system-ui,sans-serif;text-align:center;font-style:normal;color:#fff}' +
    '.dg-steps li.done i{background:#1B7F3B;border-color:#1B7F3B}' +
    '.dg-steps li.done span{color:var(--ink2,#4A5F73)}' +
    '#dougaBack{position:fixed;inset:0;background:#00000099;z-index:2599}' +
    '#dougaPop{position:fixed;left:0;right:0;bottom:0;z-index:2600;background:var(--paper,#fff);border-radius:20px 20px 0 0;max-height:94vh;max-height:94dvh;overflow:auto;' +
      'padding:12px 16px calc(20px + env(safe-area-inset-bottom));box-shadow:0 -6px 20px #0003;color:var(--ink,#17324D);overscroll-behavior:contain}' +
    '#dougaPop.snap{transition:transform .2s ease}' +
    '@media (min-width:760px){#dougaPop{left:calc(50% - 320px);right:auto;width:640px;bottom:16px;border-radius:20px}}' +
    '#dougaPop h2{font-size:21px;line-height:1.4;margin:2px 0 10px}' +
    '#dougaPop .dg-stage{position:relative;background:#000;border-radius:12px;overflow:hidden;display:flex;justify-content:center}' +
    '#dougaPop video{display:block;width:100%;max-height:60vh;max-height:max(160px,min(66dvh,100dvh - 264px));background:#000;object-fit:contain}' +
    '@media (max-height:420px){#dougaPop video{height:max(170px,100dvh - 200px);max-height:none}}' +
    /* 動画の上に重ねる操作（ふつうの動画と同じ：まん中に再生、下にバー・声・速さ）。再生中は少したつと消え、動画を押すとまた出る */
    '#dougaPop .dg-ov{position:absolute;inset:0;display:flex;flex-direction:column;color:#fff;background:linear-gradient(to top,#000000d9 0,#00000080 84px,#0000 132px);opacity:0;pointer-events:none;transition:opacity .2s}' +
    '#dougaPop .dg-ov.on{opacity:1}#dougaPop .dg-ov.on button,#dougaPop .dg-ov.on .dg-track{pointer-events:auto}' +
    '#dougaPop .dg-mid{flex:1;min-height:0;display:grid;place-items:center}' +
    '#dougaPop .dg-ov button{border:0;margin:0;color:#fff;font:700 17px/1.2 system-ui,sans-serif;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
    '#dougaPop .dg-ov svg{display:block;fill:currentColor}' +
    '#dougaPop .dg-pp{width:72px;height:72px;min-height:0;padding:0;border-radius:50%;background:#000000a6;display:grid;place-items:center}' +
    '#dougaPop .dg-pp svg{width:40px;height:40px}' +
    '@media (max-height:420px){#dougaPop .dg-pp{width:56px;height:56px}}' +
    '#dougaPop .dg-bar{padding:0 10px 6px}' +
    '#dougaPop .dg-track{padding:6px 0;cursor:pointer;touch-action:none}' + /* 高さ44px。どこを押しても、その位置に動く */
    '#dougaPop .dg-seek{pointer-events:none;-webkit-appearance:none;appearance:none;display:block;width:100%;height:32px;margin:0;padding:0;background:transparent;--p:0%}' +
    '#dougaPop .dg-seek::-webkit-slider-runnable-track{height:6px;border-radius:3px;background:linear-gradient(to right,#fff var(--p),#ffffff40 var(--p))}' +
    '#dougaPop .dg-seek::-moz-range-track{height:6px;border-radius:3px;background:linear-gradient(to right,#fff var(--p),#ffffff40 var(--p))}' +
    '#dougaPop .dg-seek::-webkit-slider-thumb{-webkit-appearance:none;width:24px;height:24px;margin-top:-9px;border:0;border-radius:50%;background:#fff}' +
    '#dougaPop .dg-seek::-moz-range-thumb{width:24px;height:24px;border:0;border-radius:50%;background:#fff}' +
    '#dougaPop .dg-brow{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:6px}' +
    '#dougaPop .dg-time{flex:1 0 auto;font:700 16px/1.2 system-ui,sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap}' +
    '#dougaPop .dg-tool{display:flex;align-items:center;gap:5px;min-height:44px;padding:0 10px;border-radius:22px;border:2px solid #fff!important;background:#000000a6!important;white-space:nowrap}' +
    '@media (max-width:379px){#dougaPop .dg-ov .dg-tool{font-size:14px;padding:0 6px;gap:3px}#dougaPop .dg-tool svg{width:18px;height:18px}#dougaPop .dg-time{font-size:14px}#dougaPop .dg-brow{gap:4px}}' +
    '#dougaPop .dg-tool svg{width:22px;height:22px}' +
    '#dougaPop .dg-tool.lit{background:#fff!important;color:#17324D}' +
    '#dougaPop .dg-ov button:focus-visible,#dougaPop .dg-seek:focus-visible{outline:3px solid #FFD54A;outline-offset:2px}' +
    '#dougaPop .dg-end{position:absolute;inset:0;z-index:2;display:flex;flex-direction:column;justify-content:center;gap:10px;padding:16px;background:#000000b3}' +
    '#dougaPop .dg-end[hidden]{display:none}' +
    '#dougaPop .dg-msg{padding:28px 16px;color:#fff;font-size:20px;line-height:1.6;text-align:center}' +
    '#dougaPop .btn{margin-top:8px}';
  document.head.appendChild(css);

  /* ---------- 練習モード：「やってみること」（練習の中のデータを見て ✓ を付ける） ---------- */
  function practiceDone() {
    var me0 = typeof me === 'function' ? me() : null, d = typeof D === 'function' ? D() : null;
    if (!me0 || !d) return [false, false, false, false, false];
    /* 練習を始めたあとに、自分がやったことだけを数える（試作データに入っている記録は数えない） */
    var t0 = Number(typeof lsGet === 'function' && lsGet('renshu_t0')) || 0;
    var since = function (x) { var t = typeof x === 'number' ? x : new Date(x).getTime(); return isFinite(t) && t >= t0; };
    var mine = (d.visits || []).filter(function (v) { return v.by === me0.id && since(v.at); });
    return [
      !!(typeof lsGet === 'function' && lsGet('renshu_cards')),
      mine.some(function (v) { return v.result === 'met' && !v.unit; }),
      mine.some(function (v) { return v.result === 'away' && !v.unit; }),
      mine.some(function (v) { return !!v.unit; }),
      (d.returns || []).some(function (r) { return r.by === me0.id && since(r.at); })
    ];
  }
  function practiceCard() {
    var ui0 = DOUGA.ui[lang()] || DOUGA.ui.ja;
    var done = practiceDone(), all = done.every(Boolean), steps = ui0.steps || DOUGA.ui.ja.steps;
    var li = steps.map(function (t, i) { return '<li class="' + (done[i] ? 'done' : '') + '"><i aria-hidden="true">' + (done[i] ? '✓' : '') + '</i><span>' + (i + 1) + '. ' + escH(t) + '</span></li>'; }).join('');
    return '<div class="dg-card" role="region" aria-label="' + escH(T('tryTitle')) + '" data-notr>' +
      '<div class="dg-head"><b>' + escH(all ? T('tryDone') : T('tryTitle')) + '</b></div>' +
      (all ? '' : '<ol class="dg-steps">' + li + '</ol>') +
      (all ? '<button type="button" class="btn primary block dg-big" data-dg-exit>' + escH(T('exit')) + '</button>' : '') + '</div>';
  }
  /* ---------- ホーム：練習モードのときだけ「やってみること」を出す（ふだんは何も出さない） ---------- */
  window.dougaHomeCard = function () {
    var box = q('#homeDouga'); if (!box) return;
    box.innerHTML = ready() && isPractice() ? practiceCard() : '';
  };

  /* ---------- 設定（歯車）の「使い方の動画」と一覧 ---------- */
  // 設定（歯車）には入口を置かない。入口は「ヘルプ」だけ
  window.dougaHasVideos = function () { return ready() && !isPractice() && list().length > 0; };
  /* どのタブから開いても、同じ動画を同じ順で出す。map：地図から開いたとき（'map'／区域を選んでいれば 'terr'）は、いちばん上に印の見かたの行 */
  function openList(map) {
    var L = list(); if (!L.length || typeof setSheet !== 'function') return;
    load();
    var rows = L.map(function (v) {
      var img = '<span class="dg-thumb">' + (v.poster ? '<img src="' + escH(DOUGA.base + v.poster) + '" alt="" loading="lazy" width="96" height="54">' : '<span class="dg-noimg"></span>') +
        '<span class="dg-mark" aria-hidden="true"></span></span>';
      return '<button type="button" class="dg-row" data-dg-play="' + escH(v.id) + '">' + img +
        '<span><b>' + escH(titleOf(v)) + '</b><small>' + escH(secText(v.sec)) + (st.seen[v.id] ? '　✓' + escH(T('seen')) : '') + '</small></span></button>';
    }).join('');
    var marks = map ? '<button type="button" class="dg-row dg-marks" data-dg-marks><span class="dg-thumb" aria-hidden="true"><i class="pin st-met done">会<u>✓</u></i></span>' +
      '<span><b>' + escH(T('marks')) + '</b><small>' + escH(T('marksSub')) + '</small></span></button>' : '';
    setSheet('<h2 id="sheetTitle">' + escH(T('help')) + '</h2>' +
      // 地図では、はじめは1行にたたんでおき、押すと動画の一覧が開く。ほかのタブでは開いておく
      '<div class="dg-list" data-notr>' + marks + '<details class="dg-fold"' + (map ? '' : ' open') + '><summary class="dg-row"><span class="dg-thumb dg-vic" aria-hidden="true"><span class="dg-mark"></span></span>' +
      '<span><b class="dg-kb">' + escH(T('vids')).replace('の', 'の<wbr>') + '</b><small>' + escH(L.length + T('vidsSub')) + '</small></span><i class="dg-chev" aria-hidden="true"></i></summary>' +
      '<p class="muted">' + escH(T('listNote')) + '</p><div class="dg-list">' + rows + '</div></details>' +
      '</div>' +
      '<button type="button" class="btn block" data-close>' + escH(T('close')) + '</button>' +
      (L.length ? '<p class="dg-credit" data-notr>' + escH(T('credit')) + '</p>' : ''));
  }

  /* ---------- 再生の画面（#dougaPop） ---------- */
  var pop = null, back = null, cur = null, vid = null, rate = 1, lastFocus = null;
  /* 動画の上の操作（.dg-ov）：止まっている間は出したまま。再生中は少したつと消える */
  var ovTimer = 0, seeking = false;
  var ICON = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>',
    on: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 5V4L7 9zM16.5 12A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>',
    off: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 5V4L7 9zM21.6 9.4 20.2 8l-2.4 2.4L15.4 8 14 9.4l2.4 2.6-2.4 2.4 1.4 1.4 2.4-2.4 2.4 2.4 1.4-1.4-2.4-2.4z"/></svg>'
  };
  function mmss(s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function showOv(ms) {
    var ov = pop && q('.dg-ov', pop); if (!ov) return;
    ov.classList.add('on'); clearTimeout(ovTimer);
    ovTimer = setTimeout(function () { hideOv(); }, ms || 4000);
  }
  function hideOv(force) { // force＝動画を押して隠した（止めている間も、下の画面をよく見られるように）
    clearTimeout(ovTimer);
    var ov = pop && q('.dg-ov', pop); if (!ov || !vid || seeking) return;
    if (force === true) { ov.classList.remove('on'); return; }
    if (vid.paused) return;
    var a = document.activeElement; // キーボードで操作している間は消さない
    try { if (a && ov.contains(a) && a.matches(':focus-visible')) return; } catch (e) { /* 古いブラウザ */ }
    ov.classList.remove('on');
  }
  function refreshTime(say) {
    var sk = pop && q('.dg-seek', pop); if (!sk || !vid) return;
    var d = isFinite(vid.duration) && vid.duration > 0 ? vid.duration : (cur ? cur.sec : 1);
    sk.max = d; if (!seeking) sk.value = vid.currentTime;
    var t = Number(sk.value);
    sk.style.setProperty('--p', (t / d * 100).toFixed(2) + '%');
    if (say) sk.setAttribute('aria-valuetext', mmss(t) + ' / ' + mmss(d)); // 再生中に時間を読み上げ続けないように、操作した時だけ
    q('.dg-time', pop).textContent = mmss(t) + ' / ' + mmss(d);
  }
  /* バーを指でなぞる・押す。iPhone の標準のバーは丸をつかまないと動かないので、指の位置から自分で決める */
  var wasPlaying = false;
  function endShown(on) {
    var en = pop && q('.dg-end', pop), ov = pop && q('.dg-ov', pop);
    if (en) en.hidden = !on;
    if (ov) ov.inert = !!on; // 幕の下の操作は、キーボードや読み上げでも押せないように
  }
  function finish() {
    if (!cur) return;
    st.seen[cur.id] = today(); save();
    endShown(true);
    if (q('#homeDouga') && typeof dougaHomeCard === 'function') dougaHomeCard();
  }
  function seekTo(t) {
    var sk = pop && q('.dg-seek', pop); if (!sk || !vid) return;
    sk.value = Math.max(0, Math.min(Number(sk.max), t)); vid.currentTime = Number(sk.value);
    refreshTime(true); showOv();
  }
  function seekAt(x) {
    var sk = q('.dg-seek', pop), r = sk.getBoundingClientRect(), w = 12; // w＝丸の半分
    seekTo(Math.max(0, Math.min(1, (x - r.left - w) / Math.max(1, r.width - w * 2))) * Number(sk.max));
  }
  function endSeek() {
    if (!seeking) return;
    seeking = false;
    if (!vid) return;
    if (vid.ended) { finish(); return; }
    if (wasPlaying && vid.paused) togglePlay(); // いちど終わりまでなぞって戻したとき
    refreshTime(); showOv();
  }
  function stopVideo() {
    clearTimeout(ovTimer); seeking = false;
    if (vid) { try { vid.pause(); vid.removeAttribute('src'); vid.load(); } catch (e) { /* 何もしない */ } }
    vid = null;
  }
  function closePop() {
    if (!pop || pop.hidden) return;
    stopVideo();
    pop.hidden = true; back.hidden = true; pop.style.transform = ''; pop.innerHTML = ''; cur = null;
    if (lastFocus && document.contains(lastFocus)) { try { lastFocus.focus({ preventScroll: true }); } catch (e) { /* 何もしない */ } }
  }
  function build() {
    back = document.createElement('div'); back.id = 'dougaBack'; back.hidden = true; back.setAttribute('data-notr', '');
    pop = document.createElement('div'); pop.id = 'dougaPop'; pop.hidden = true;
    pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-modal', 'true'); pop.setAttribute('aria-labelledby', 'dougaTitle'); pop.setAttribute('data-notr', '');
    document.body.appendChild(back); document.body.appendChild(pop);
    back.addEventListener('click', closePop);
    /* 下にスワイプで閉じる（90px） */
    var y0 = null, dy = 0;
    pop.addEventListener('touchstart', function (e) {
      if (pop.scrollTop > 0 || e.touches.length !== 1 || e.target.closest('.dg-track')) { y0 = null; return; }
      y0 = e.touches[0].clientY; dy = 0; pop.classList.remove('snap');
    }, { passive: true });
    pop.addEventListener('touchmove', function (e) {
      if (y0 == null) return;
      dy = e.touches[0].clientY - y0;
      if (dy > 0) pop.style.transform = 'translateY(' + dy + 'px)';
    }, { passive: true });
    pop.addEventListener('touchend', function () {
      if (y0 == null) return; y0 = null;
      if (dy > 90) { closePop(); return; }
      pop.classList.add('snap'); pop.style.transform = '';
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && pop && !pop.hidden) { e.stopPropagation(); closePop(); } }, true);
    document.addEventListener('visibilitychange', function () { if (document.hidden && vid) { try { vid.pause(); } catch (e) { /* 何もしない */ } } });
    var ptr = ''; pop.addEventListener('pointerdown', function (e) { ptr = e.pointerType; }, true);
    pop.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) { if (e.target.closest('video')) { var ov = q('.dg-ov', pop); if (ptr === 'mouse') { togglePlay(); showOv(); } else if (ov && ov.classList.contains('on')) hideOv(true); else showOv(); } return; }
      if (b.closest('.dg-ov')) showOv();
      if (b.hasAttribute('data-dg-pop-close')) closePop();
      else if (b.hasAttribute('data-dg-pp')) togglePlay();
      else if (b.hasAttribute('data-dg-slow')) { rate = rate === 1 ? 0.75 : 1; if (vid) vid.playbackRate = rate; refreshCtl(); }
      else if (b.hasAttribute('data-dg-snd')) { if (vid) { vid.muted = !vid.muted; if (!vid.muted && (vid.ended || vid.currentTime < 12)) vid.currentTime = 0; if (!vid.muted && vid.paused) togglePlay(); } refreshCtl(); }
      else if (b.hasAttribute('data-dg-again')) { var id = cur && cur.id; if (id) play(id); }
      else if (b.hasAttribute('data-dg-next')) { play(b.getAttribute('data-dg-next')); }
    });
    pop.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse' && e.target.closest('.dg-stage')) showOv(); });
    pop.addEventListener('focusin', function (e) { if (e.target.closest('.dg-ov')) showOv(); });
    pop.addEventListener('focusout', function (e) { var ov = q('.dg-ov', pop); if (ov && ov.classList.contains('on') && e.target.closest && e.target.closest('.dg-ov')) showOv(); });
    var pid = null;
    pop.addEventListener('pointerdown', function (e) {
      var tr = e.target.closest('.dg-track'); if (!tr || !vid || e.button > 0 || pid !== null) return;
      e.preventDefault(); pid = e.pointerId; seeking = true; wasPlaying = !vid.paused;
      try { tr.setPointerCapture(pid); } catch (err) { /* 何もしない */ }
      seekAt(e.clientX);
    });
    pop.addEventListener('pointermove', function (e) { if (seeking && e.pointerId === pid) seekAt(e.clientX); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { document.addEventListener(n, function (e) { if (e.pointerId === pid) { pid = null; endSeek(); } }); });
    pop.addEventListener('input', function (e) { if (vid && e.target.classList.contains('dg-seek')) seekTo(Number(e.target.value)); }); // キーボード・読み上げ
    pop.addEventListener('keydown', function (e) { // 矢印は5秒ずつ
      if (!vid || !e.target.classList.contains('dg-seek')) return;
      var d = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key]; if (!d) return;
      e.preventDefault(); seekTo(vid.currentTime + d);
    });
  }
  function togglePlay() {
    if (!vid) return;
    if (vid.paused) { var p = vid.play(); if (p && p.catch) p.catch(function () { /* 何もしない */ }); } else vid.pause();
  }
  function refreshCtl() {
    if (!pop || !vid) return;
    var pp = q('[data-dg-pp]', pop), sl = q('[data-dg-slow]', pop), sn = q('[data-dg-snd]', pop);
    if (pp) { pp.innerHTML = vid.paused ? ICON.play : ICON.pause; pp.setAttribute('aria-label', vid.paused ? T('play') : T('pause')); }
    if (sl) { sl.textContent = T('slow'); sl.setAttribute('aria-pressed', rate === 1 ? 'false' : 'true'); sl.classList.toggle('lit', rate !== 1); }
    if (sn) { sn.innerHTML = (vid.muted ? ICON.off : ICON.on) + '<span>' + escH(vid.muted ? T('sound') : T('mute')) + '</span>'; sn.classList.toggle('lit', vid.muted); }
    refreshTime(vid.paused);
    if (vid.paused) showOv();
  }
  function showError() {
    var stage = q('.dg-stage', pop); if (!stage) return;
    stopVideo();
    stage.innerHTML = '<div class="dg-msg">' + escH(T('offline')) + '</div>'; // 動画の上の操作も消える。「閉じる」は下に必ず残る
  }
  function play(id) {
    load();
    var v = byId(id); if (!v) return;
    if (!pop) build();
    stopVideo();
    if (pop.hidden) lastFocus = document.activeElement;
    cur = v; rate = 1;
    var L = list(), i = L.indexOf(v), nx = L[i + 1] || null;
    pop.innerHTML = '<span class="grab" aria-hidden="true"></span>' +
      '<h2 id="dougaTitle" tabindex="-1">' + escH(titleOf(v)) + '　' + escH(secText(v.sec)) + '</h2>' +
      '<div class="dg-stage"><video playsinline muted preload="metadata"' + (v.poster ? ' poster="' + escH(DOUGA.base + v.poster) + '"' : '') + '></video>' +
        '<div class="dg-ov on"><div class="dg-mid"><button type="button" class="dg-pp" data-dg-pp></button></div>' +
          '<div class="dg-bar"><div class="dg-track"><input type="range" class="dg-seek" min="0" step="0.1" value="0" aria-label="' + escH(T('seek')) + '"></div>' +
          '<div class="dg-brow"><span class="dg-time"></span><button type="button" class="dg-tool" data-dg-slow></button>' +
          (v.audio ? '<button type="button" class="dg-tool" data-dg-snd></button>' : '') + '</div></div></div>' +
        '<div class="dg-end" hidden><button type="button" class="btn block" data-dg-again>' + escH(T('again')) + '</button>' +
        (nx ? '<button type="button" class="btn primary block" data-dg-next="' + escH(nx.id) + '">' + escH(T('next')) + '：' + escH(titleOf(nx)) + ' ▶</button>' : '') + '</div></div>' +
      '<button type="button" class="btn block" data-dg-pop-close>' + escH(T('close')) + '</button>' +
      '<p class="dg-credit">' + escH(T('credit')) + '</p>';
    pop.style.transform = '';
    pop.hidden = false; back.hidden = false; pop.scrollTop = 0;
    var h = q('h2', pop); if (h) h.focus({ preventScroll: true });
    if (navigator.onLine === false) { showError(); return; }
    vid = q('video', pop);
    vid.muted = true; // どの動画も、いつも音なしで始める（訪問先でいきなり音が出ないように）
    var first = true; // はじめの1回だけ、「声を出す」に気づけるように長めに出す
    vid.addEventListener('play', function () { endShown(false); refreshCtl(); showOv(first && vid && vid.muted ? 7000 : 4000); first = false; }); // 見終わったあとの幕を残さない
    vid.addEventListener('pause', refreshCtl); vid.addEventListener('volumechange', refreshCtl);
    vid.addEventListener('timeupdate', refreshTime); vid.addEventListener('loadedmetadata', refreshTime);
    vid.addEventListener('error', showError);
    vid.addEventListener('ended', function () { if (!seeking) finish(); }); // なぞっている間は、指を離すまで終わりにしない
    vid.src = DOUGA.base + v.file[lang()];
    var mine = vid, p = vid.play();
    if (p && p.catch) p.catch(function (err) {
      if (vid !== mine) return; // もう閉じた・次の動画に移った
      if (err && err.name === 'NotAllowedError') { vid.muted = true; var p2 = vid.play(); if (p2 && p2.catch) p2.catch(function () { /* 何もしない */ }); return; }
      if (err && err.name === 'AbortError') return;
      showError();
    });
    refreshCtl();
  }
  window.dougaPlay = play;
  window.dougaOpenList = openList;

  /* ---------- ボタンの受け口（画面が描き直されても効くように、まとめて受ける） ---------- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-dg-marks],[data-dg-play],[data-dg-exit]');
    if (!b) return;
    e.preventDefault();
    load();
    if (b.hasAttribute('data-dg-marks')) { closeSheet(); toggleLegend(true); var x = q('#legendClose'); if (x && e.detail === 0) x.focus(); }
    else if (b.hasAttribute('data-dg-play')) play(b.getAttribute('data-dg-play'));
    else if (b.hasAttribute('data-dg-exit')) { if (typeof renshuExit === 'function') renshuExit(); }
  });

  /* ---------- 練習モード：開いた画面のしるし（既存の関数を包む） ---------- */
  if (isPractice() && typeof window.showView === 'function' && !window.showView.__dg) {
    var sv = window.showView;
    window.showView = function () {
      var r = sv.apply(this, arguments);
      try {
        var n = typeof currentView === 'string' ? currentView : arguments[0];
        if (n === 'cards' && typeof lsSet === 'function') lsSet('renshu_cards', '1'); // 練習：「区域カードを開く」のしるし
      } catch (e) { /* 何もしない */ }
      return r;
    };
    window.showView.__dg = 1;
  }
  /* アプリが使える状態になったら、「ヘルプ」のボタンを出す（最長60秒待つ） */
  var tries = 0, wait = setInterval(function () {
    if (ready()) { clearInterval(wait); load(); if (typeof updateHelpBtn === 'function') updateHelpBtn(); if (typeof dougaHomeCard === 'function' && typeof currentView === 'string' && currentView === 'home') dougaHomeCard(); }
    else if (++tries > 60) clearInterval(wait);
  }, 1000);
})();
