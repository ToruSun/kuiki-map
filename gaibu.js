/* =========================================================
   gaibu.js  区域係の「集合住宅の一覧」（もとは「外の一覧とつなぐ」）  ※区域係だけ

   集合住宅の一覧：地図の集合住宅（アパート）を全部と、地図にまだ無い建物（外の一覧から届いた建物）を1つの一覧にする。
     外の一覧の建物を地図のアパートに結ぶと、1行にまとまる。さがす・しぼる・同じらしい組をまとめる。一軒家は載せない

   会衆が別に使っている一覧（アパート・オートロックの訪問の記録など）を、移行のあいだ、何度でもアプリに入れるための画面。
   一覧を読んで送るのは、区域係が別に用意するプログラム（取り込み用のスプレッドシートの Apps Script）。サーバーの受け口は gas/gaibu.gs
   ・入口：係の画面 ＞ 区域 ＞ 切りかえの「集合住宅」（一覧はこのタブの中に描く。建物の画面などは下から出る画面）
   ・取り込みの鍵：作る（1回だけ表示）・止める。鍵は、外のプログラムのスクリプトのプロパティに入れる
   ・建物の結びつき：一覧の建物を、アプリのアパート（または家）に結ぶ。結んだ建物の記録だけが入る
       候補：場所の近い家（アパートを先に）と、名前が同じ家。「候補が1つの建物をまとめて結ぶ」もできる
       新しく置く：建物の場所に、新しいアパートを置いて結ぶ（サーバーで作る）
       取り込まない・外す：前に入れた記録も、次の取り込みで消える（記録は結んだ家にだけ入る）
       仮で結ぶ：残りを全部まとめて結ぶ（近くのアパート → 近くの仮の家 → なければ新しく置く）。あとで「仮」のタブで確かめる
   ・入れた記録は「取り込み」（記録した人）。一覧を直せば、次の取り込みでアプリの記録も直る

   ・家や「集」の画面（区域係だけ）：結んでいる一覧の建物を出し、これでよい・外す・ほかの一覧の建物を選んで結ぶ（window.gaibuNotice）
   ・名前が同じ：家の名前が人の付けた名前のときだけ数える（一覧から付けた名前は数えない）
   ・一覧の位置：直した位置（fix：地番の地図・係が地図で置いた）＞ 一覧から届いた位置（リンク・住所）。
       一覧から届いた位置でも、名前のちがう建物がほぼ同じ所にあるとき（リンクの写しまちがい・住所が町の代表点になったもの）は使わない
       使える位置がない建物は、住所（一覧のリンクに入っていた住所 → 一覧の住所）で位置を調べて覚える（gb_pos）：
       地番の地図（kyohi.js の chibanFind。法務省の地図）→ 国土地理院（app.js の xlGeocode。番地まで合ったときだけ）
   ・名前・住所・位置を直す：直した名前・住所（ed）は取り込みで変わらない。住所を直すと、その住所で位置を調べ直す。
       位置は緯度・経度の数字でも入れられる（係が置いた位置として覚える）
   ・位置を地図で直す：十字に建物を合わせて「ここにする」（Google マップの位置は写さない。見て確かめるだけ）
   ・Google マップで見る（iPhone は Google マップのアプリを直接呼ぶ。app.js の openGmapApp）：住所で Google マップの検索を開くだけ（位置は保存しない。Google の位置を Google 以外の地図に使うのは規約で認められていないため）
   ・Yahoo!マップで見る（iPhone は Yahoo!マップのアプリを直接呼ぶ。app.js の ymapAppUrl。パソコンはいつも同じタブで開き直す）：同じ住所で Yahoo!マップの検索を開くだけ（位置は保存しない）

   index.html：torikomi.js の次に <script src="gaibu.js"></script>
   ========================================================= */
(function () {
  'use strict';
  if (typeof Store === 'undefined' || typeof D !== 'function' || typeof setSheet !== 'function') return;

  const css = document.createElement('style');
  css.textContent = `
.gb-head{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
.gb-head .sec{margin-bottom:0}
.gb-cnt{font-size:14px;color:var(--ink2)}
.gb-acts{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 6px}
.gb-acts .btn{flex:1 1 auto;min-height:44px}
.gb-taglink{display:block;margin:4px 0 0 auto;min-height:44px;border:0;background:none;color:var(--brand-ink,#1d3a5a);font:inherit;font-size:14px;font-weight:700;text-decoration:underline;cursor:pointer;padding:0 4px}
.gb-row{display:flex;gap:10px;align-items:center;width:100%;min-height:58px;border:2px solid var(--line);border-radius:12px;background:#fff;padding:8px 12px;margin:6px 0;text-align:left;font:inherit;color:var(--ink);cursor:pointer}
.gb-row .tx{flex:1;min-width:0;line-height:1.35}
.gb-row .tx b{display:block;font-size:16px}
.gb-row .tx small{display:block;font-size:13px;color:var(--ink2)}
.gb-st{flex:none;font-size:13px;font-weight:700;border-radius:8px;padding:2px 8px;background:#EEF1F5;color:var(--ink2)}
.gb-st.ok{background:#E6F4EA;color:#1E7A3C}
.gb-st.wait{background:#FFF4E5;color:#9A5B12}
.gb-open{flex:1;min-width:0;background:none;border:0;padding:0;text-align:left;font:inherit;color:inherit;cursor:pointer;display:flex}
.gb-more{margin:8px 0;border:2px solid var(--line);border-radius:12px;padding:6px 12px;background:#fff}
.gb-more>summary{cursor:pointer;font-weight:700;min-height:40px;display:flex;align-items:center}
.gb-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}
.gb-tabs button{min-height:44px;border:2px solid var(--line);border-radius:22px;background:#fff;padding:0 14px;font:inherit;font-size:15px;cursor:pointer}
.gb-tabs button.on{border-color:var(--brand-ink);background:#E3ECF6;font-weight:700}
.gb-tagf{border:2px solid var(--line);border-radius:12px;padding:6px 10px 8px;margin:0 0 8px}
.gb-tagf > b{display:block;font-size:15px;margin:0 0 4px}
.gb-tagf .tgchip{min-height:40px}
.gb-key{width:100%;font:15px/1.4 ui-monospace,monospace;padding:10px;border:2px solid var(--brand-ink);border-radius:10px;background:#F5F8FC;word-break:break-all}
.gb-src{font-size:14px;color:var(--ink2);margin:2px 0}
.gb-row .tx small.gb-gap{color:var(--ink2)}
.gb-row .tx small.gb-gap.far{color:#9A5B12;font-weight:700}
.gb-thead{margin:14px 0 2px;font-size:16px}
.btn.gb-wrap{white-space:normal;height:auto;min-height:52px;line-height:1.35;padding-top:8px;padding-bottom:8px}
.gb-mapbar{position:absolute;left:10px;right:10px;bottom:22px;z-index:700;background:var(--paper);border:3px solid var(--brand-ink);border-radius:var(--r);padding:10px 12px;box-shadow:0 4px 14px #0005}
.gb-mapbar .t{font-size:15px;line-height:1.4;margin:0 36px 8px 0}
.gb-mapbar .t b{font-size:16px}
.gb-mapbar .acts{display:flex;flex-wrap:wrap;gap:6px}
.gb-mapbar .acts .btn{flex:1 1 auto;min-height:48px}
.gmwin{position:fixed;z-index:2002;right:12px;top:12px;width:var(--gmw,480px);height:min(62vh,560px);min-width:280px;min-height:220px;max-width:calc(100vw - 8px);max-height:calc(100vh - 8px);display:flex;flex-direction:column;background:var(--paper);border:3px solid var(--brand-ink);border-radius:14px;box-shadow:0 6px 22px #0006;overflow:hidden}
.gmwin[hidden]{display:none}
.gmw-head{display:flex;align-items:center;gap:6px;padding:6px 8px;background:#E3ECF6;cursor:move;user-select:none;touch-action:none}
.gmw-head .gmw-t{flex:1;min-width:0;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gmw-head .btn{min-height:34px;padding:0 10px;cursor:pointer}
.gmw-head .gmw-zo,.gmw-head .gmw-zi{min-width:38px;padding:0;font-size:20px;font-weight:700}
.gmwin iframe{flex:1;width:100%;border:0;background:#EEF1F5}
.gmw-q{display:flex;gap:6px;padding:6px 8px;background:#F3F6FA;border-bottom:1px solid #C9D3DF}
.gmw-q input{flex:1;min-width:0;min-height:34px;border-radius:8px;border:2px solid var(--ink2);padding:0 8px;font-size:15px}
.gmw-q .btn{min-height:34px;padding:0 12px;cursor:pointer}
.gmwin.big{left:12px !important;top:12px !important;right:auto;width:calc(100vw - 24px) !important;height:calc(100vh - 24px) !important}
.gmw-grip{position:absolute;right:0;bottom:0;width:26px;height:26px;cursor:nwse-resize;touch-action:none;background:linear-gradient(135deg,transparent 0 50%,var(--brand-ink) 50% 58%,transparent 58% 68%,var(--brand-ink) 68% 76%,transparent 76%);border-top-left-radius:6px}
.gmwin.big .gmw-grip{display:none}
.gmwin.drag iframe{pointer-events:none}
.gmw-cover{position:fixed;inset:0;z-index:2003;background:transparent;touch-action:none}
.gb-mapbar .x{position:absolute;top:6px;right:6px;width:40px;height:40px;border-radius:50%;border:2px solid var(--line);background:#fff;font-size:20px;line-height:1;cursor:pointer}
.gb-hn{margin:8px 0;padding:8px 12px}
.gb-hn[data-gbn-s]{padding:4px 12px}.gb-hn[data-gbn-s]>.gb-hrow:first-child{border-top:0}
.gb-hn>summary{cursor:pointer;font-weight:700;min-height:40px;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.gb-hrow{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:6px 0;border-top:1px solid var(--line)}
.gb-map{gap:4px}
.gb-map svg{width:18px;height:18px;flex:none}
.gb-btns{margin-left:auto;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px}
.gb-cand{flex-direction:column;align-items:stretch;gap:8px;cursor:default}
.gb-cand .hd{display:flex;gap:10px;align-items:center}
.gb-cand .hd .btn{flex:none}
.gb-seg{display:flex;width:100%;max-width:460px;margin:6px 0;border:1.5px solid var(--line);border-radius:10px;overflow:hidden;background:#fff}
.gb-seg>.btn.btn{flex:1 1 0;min-width:0;min-height:42px;margin:0;padding:0 6px;border:0;border-radius:0;font-size:14px;font-weight:600;color:var(--ink2);background:#fff;gap:4px}
.gb-seg>.btn.btn+.btn{border-left:1.5px solid var(--line)}
.gb-seg>.btn svg{width:16px;height:16px;flex:none}
.gb-mapbar .acts .gb-seg,.gb-hrow .gb-seg{flex:1 1 100%;margin:0}
.gb-mapbar .acts .gb-seg{max-width:none}
.gb-cand .gb-seg{margin:0}
.gb-hrow .tx{flex:1 1 180px;min-width:0;line-height:1.35}
.gb-hrow .tx small{display:block;font-size:13px;color:var(--ink2)}
a.btn{text-decoration:none;display:inline-flex;align-items:center;justify-content:center}
.gb-pin-h{background:var(--brand-ink,#1d3a5a);color:#fff;font-weight:700;border:0;border-radius:8px;padding:2px 8px;font-size:14px}
.gb-hl{animation:gbHl 1.2s ease-in-out infinite}
@keyframes gbHl{0%,100%{stroke-opacity:1;stroke-width:7px}50%{stroke-opacity:.35;stroke-width:12px}}
@media (prefers-reduced-motion:reduce){.gb-hl{animation:none}}
.gb-cross{position:absolute;left:50%;top:50%;width:44px;height:44px;margin:-22px 0 0 -22px;z-index:650;pointer-events:none}
.gb-cross::before,.gb-cross::after{content:'';position:absolute;background:#C0392B;box-shadow:0 0 0 2px #fff}
.gb-cross::before{left:20px;top:0;width:4px;height:44px}
.gb-cross::after{top:20px;left:0;height:4px;width:44px}
.gb-pin-o{background:#5b6776;color:#fff;font-weight:700;border:0;border-radius:8px;padding:2px 8px;font-size:14px}
.gb-pin-b{background:#9A5B12;color:#fff;font-weight:700;border:0;border-radius:8px;padding:2px 8px;font-size:14px}
/* パソコン：地図の下の欄は横に広げすぎない */
@media (min-width:900px){.gb-mapbar{right:auto;width:min(560px,calc(100% - 20px))}}
/* パソコン：集合住宅の一覧などの画面は、地図の上でも右に出す（係の画面と同じ。左の地図は見えたまま・さわれる） */
@media (min-width:1180px){
  body.gbwide.sheet-open #backdrop{background:transparent;pointer-events:none}
  body.gbwide #sheet{left:auto!important;right:20px;top:72px;bottom:20px!important;width:min(600px,44vw);max-height:none!important;border-radius:16px;box-shadow:0 6px 24px #0004}
}
`;
  document.head.appendChild(css);

  /* この画面（集合住宅の一覧など）を出すときは gbSheet。ほかの画面が出たら、右に出す印（gbwide）を外す */
  let gbMark = false;
  const _setSheet = window.setSheet;
  window.setSheet = function (html) { uiGen++; const r = _setSheet.apply(this, arguments); document.body.classList.toggle('gbwide', gbMark); gbMark = false; return r; };
  /* 画面が変わった回数（ほかの画面を開いた・閉じた・地図の帯を閉じた）。結ぶ返事を待つあいだに係が画面を閉じたり移ったりしたら、
     返事が来ても前の画面を開き直さない（お知らせの帯だけ出す） */
  let uiGen = 0;
  const _closeSheet = window.closeSheet;
  if (typeof _closeSheet === 'function') window.closeSheet = function () { uiGen++; return _closeSheet.apply(this, arguments); };
  const gbSheet = html => { gbMark = true; window.setSheet(html); };
  const st = { data: null, tab: 'wait', q: '' };

  /* ---------- 地図の上の「← 集合住宅の一覧」：一覧を閉じたり、ほかの家を開いたりしても、すぐ一覧にもどれる ----------
     一覧から地図へ行ったとき（家を開く・地図で見る・確認・位置を直す）だけ出す（st.on に、行った時刻）。一覧にもどる・× ・FROM_MS たつと出さない。
     「集合住宅」のタブを開いただけでは出さない（タブはよく開くので、地図を開くたびに出てじゃまになるため）。
     もどると、前に見ていた所（タブ・検索・スクロール）から開く */
  /* 一覧は、係の画面「区域」タブの切りかえ「集合住宅」（#adAptPane）に描く。建物の画面などは、今までどおり下から出る画面 */
  const PANE = () => document.getElementById('adAptPane');
  const SCR = () => document.getElementById('view-admin');
  const sheetUp = () => { const S = document.getElementById('sheet'); return !!(S && !S.hidden); };
  const onTab = () => typeof currentView !== 'undefined' && currentView === 'admin' && typeof adPane !== 'undefined' && adPane === 'apt';
  const listTop = () => { const v = SCR(); return v ? v.scrollTop : 0; };
  const listShown = () => onTab() && !sheetUp() && !!(PANE() && PANE().querySelector('#gbQ'));
  const keepTop = () => { if (listShown()) st.listTop = listTop(); };
  let backBtn = null;
  function paintBack() {
    const show = st.on && Date.now() - st.on < FROM_MS && typeof currentView !== 'undefined' && currentView === 'map' && !mapBar && !listShown() &&
      !(document.body.classList.contains('gbwide') && document.body.classList.contains('sheet-open'));
    if (!show) { if (backBtn) backBtn.hidden = true; return; }
    if (!backBtn) {
      backBtn = document.createElement('div');
      backBtn.style.cssText = 'position:fixed;z-index:2050;display:flex;align-items:stretch;border-radius:24px;overflow:hidden;box-shadow:0 4px 14px #0005;background:var(--brand);zoom:var(--z,1)';
      backBtn.innerHTML = '<button type="button" data-gbl="go" style="min-height:48px;border:0;background:transparent;color:#fff;font:inherit;font-size:16px;font-weight:700;padding:0 6px 0 16px;cursor:pointer">← 集合住宅の一覧</button>' +
        '<button type="button" data-gbl="x" aria-label="このボタンを消す" style="min-width:44px;min-height:48px;border:0;background:transparent;color:#fff;font-size:20px;cursor:pointer">×</button>';
      backBtn.onclick = e => {
        const a = e.target.closest('[data-gbl]'); if (!a) return;
        if (a.dataset.gbl === 'x') { st.on = 0; paintBack(); return; }
        st.from = null; st.restore = st.listTop != null ? st.listTop : null; open();
      };
      document.body.appendChild(backBtn);
    }
    const m = document.getElementById('map'), r = m ? m.getBoundingClientRect() : null;
    const S = document.getElementById('sheet'), open1 = document.body.classList.contains('sheet-open') && S && !S.hidden;
    const top0 = (r ? r.top : 60) + 64;
    let top = top0;
    if (open1) {
      // 下から出た画面があるときは、その画面のすぐ上の、地図が見えている所に出す。
      // 画面が高くて地図がほとんど見えない（スマホで大きく開いた）ときは、画面の見出しや × に重なるので出さない。
      // 集合住宅の一覧から開いた画面には「← 集合住宅の一覧にもどる」があり、閉じればまたここに出る
      const sr = S.getBoundingClientRect(), w = innerWidth;
      const side = sr.left > 330 || w - sr.right > 330; // パソコンで横に出た画面（地図の上は空いている）
      if (!side) {
        top = Math.min(top0, sr.top - 48 - 12);
        if (top < (r ? r.top : 60) + 8) { backBtn.hidden = true; return; }
      }
    }
    backBtn.style.top = Math.round(top) + 'px';
    backBtn.style.right = Math.round(r ? Math.max(10, innerWidth - r.right + 10) : 10) + 'px';
    backBtn.hidden = false;
  }
  const paintSoon = () => setTimeout(() => { try { paintBack(); } catch (e) { /* 見た目だけ */ } }, 0);
  { // 画面の出し入れ・タブの切りかえのたびに、出すか決め直す（一覧を離れる前に、見ていた所を覚える）
    const s0 = window.setSheet, c0 = window.closeSheet, v0 = window.showView;
    window.setSheet = function () { keepTop(); const r = s0.apply(this, arguments); paintSoon(); return r; };
    window.closeSheet = function () { keepTop(); const r = c0.apply(this, arguments); paintSoon(); return r; };
    if (typeof v0 === 'function') window.showView = function () { keepTop(); const r = v0.apply(this, arguments); paintSoon(); return r; };
    window.addEventListener('resize', paintSoon);
    // 画面を指で上下に動かしたときも、重ならない所に出し直す
    const S0 = document.getElementById('sheet');
    if (S0 && typeof ResizeObserver === 'function') new ResizeObserver(paintSoon).observe(S0);
    if (S0) S0.addEventListener('transitionend', paintSoon);
  }
  const norm = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[\s・･\-ー―‐－〜~()（）]/g, '');
  const dist = (a, b, c, d) => { const R = 6371000, r = Math.PI / 180, x = (d - b) * r * Math.cos((a + c) / 2 * r), y = (c - a) * r; return Math.sqrt(x * x + y * y) * R; };
  const hasPos = b => b && b.lat != null && b.lng != null && isFinite(b.lat) && isFinite(b.lng);
  /* 自動で結ぶ・決めるのに使ってよい位置か（あやしい位置は、画面には出すが、自動では使わない） */
  const autoPos = b => hasPos(b) && !b.sus;
  /* 係が地図で置いた（数字で入れた）位置。その家をねらって置いたので、すぐそばの家を、種類にかかわらずいちばん先にする */
  const HAND_NEAR_M = 10;
  const handPos = b => hasPos(b) && !!(b.fix && b.fix.lat != null && b.fix.from === 'hand');
  const day = iso => { const t = Date.parse(iso); if (!isFinite(t)) return ''; const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const stOf = b => b.skip ? 'skip' : b.gone ? 'gone' : b.hid ? (houseById(b.hid) ? (b.tmp ? 'tmp' : 'ok') : 'lost') : 'wait';
  const ST_LABEL = { ok: '結んだ', tmp: '仮', wait: 'まだ', skip: '取り込まない', gone: '一覧にない', lost: '家がない' };
  /* 検索欄：日本語を変換しているあいだは検索しない（確定してから）。描き直すのは結果だけで、検索欄はそのまま残す
     （欄ごと描き直すと、iPhone の日本語入力で1字しか入らなくなる） */
  function bindSearch(input, onSearch) {
    let composing = false, tm = null;
    const go = () => { clearTimeout(tm); tm = setTimeout(() => onSearch(input.value), 250); };
    input.addEventListener('compositionstart', () => { composing = true; clearTimeout(tm); });
    input.addEventListener('compositionend', () => { composing = false; go(); });
    input.addEventListener('input', e => { if (composing || e.isComposing) return; go(); });
  }
  const pullNow = () => { try { return typeof window.refresh === 'function' ? window.refresh(true) : null; } catch (e) { return null; } }; // app.js の「最新の変更を取りに行く」
  /* 家の名前が一覧の建物名（norm したもの nb）と同じか。一覧から付けた名前の家（gb_list の named・家の gbn）は数えない
     （仮で結んだときなどに一覧の名前が付いた家が、次に「名前が同じ」で選ばれてしまうのを防ぐ） */
  function sameName(nb, h) {
    if (!nb || !h || norm(h.label) !== nb) return false;
    if (h.gbn && norm(h.gbn) === norm(h.label)) return false;
    return !(st.data && Array.isArray(st.data.named) && st.data.named.includes(h.id));
  }
  const fmtM = m => !isFinite(m) ? '場所不明' : m < 1000 ? `${Math.round(m)}m` : `${(m / 1000).toFixed(1)}km`;
  /* Google マップの検索を開く（住所。住所に市町村がなければ、会衆の県・市をつける） */
  function mapQuery(b) {
    const A = typeof CFG_AREA !== 'undefined' ? CFG_AREA : null;
    let addr = String(b.addr || '').trim();
    if (A && addr && !A.names.concat([A.muni]).some(n => n && addr.includes(n))) addr = A.prefOf(A.muni) + A.muni + addr;
    if (!addr && b._pub && hasPos(b)) return `${b.lat},${b.lng}`; // 伝道者の画面の建物には住所が届かないので、位置で開く
    return addr || String(b.name || '').trim(); // 住所だけで検索する（建物名を前に付けると、うまく見つからない）。住所が無いときだけ建物名
  }
  function gmapUrl(b) {
    const q = mapQuery(b);
    return q ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q) : '';
  }
  /* Yahoo!マップの検索を開く（Google マップと同じ住所。見て確かめるだけで、位置は保存しない） */
  function ymapUrl(b) {
    const q = mapQuery(b);
    return q ? 'https://map.yahoo.co.jp/search?q=' + encodeURIComponent(q) : '';
  }
  /* 「Google マップ」と「Yahoo!マップ」のボタンを並べて出す。字が大きい画面でも収まるように、地図のピンの印＋短い名前にする
     （各社のロゴは使わない。読み上げ・長押しの説明には正しい名前） */
  const PIN_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>';
  const MAP_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M15 4 9 2 3 4v18l6-2 6 2 6-2V2zM10 4.4l4 1.3v13.9l-4-1.3zM5 5.4l3-1v13.9l-3 1zm11 14.2V5.7l3-1v13.9z"/></svg>';
  /* 一覧のもとのシート（取り込み用プログラムが一覧の ID を送っていて、建物の k が g＋シートの番号のとき）。
     iPhone・iPad ではスプレッドシートのアプリを直接呼ぶ（app.js）。Android はリンクのままでアプリが開く */
  const sheetUrl = b => {
    if (!b || !/^g\d+$/.test(String(b.k || ''))) return '';
    const x = ((st.data && st.data.srcs) || []).find(y => y.src === b.src);
    return x && /^[A-Za-z0-9_-]{25,80}$/.test(String(x.bid || '')) ? `https://docs.google.com/spreadsheets/d/${x.bid}/edit#gid=${String(b.k).slice(1)}` : '';
  };
  const mapLinks = b => {
    const g = gmapUrl(b), y = ymapUrl(b), sh = sheetUrl(b);
    return (sh ? `<a class="btn gb-map" href="${esc(sh)}" target="_blank" rel="noopener noreferrer" aria-label="一覧のシートを開く" title="一覧のシートを開く">一覧</a>` : '')
      + (g ? `<a class="btn gb-map" href="${esc(g)}" target="_blank" rel="noopener noreferrer" data-gmap="1" aria-label="Google マップで見る" title="Google マップで見る">${PIN_SVG}Google</a>` : '')
      + (y ? `<a class="btn gb-map" href="${esc(y)}" target="kuiki-ymap" data-ymap="1" aria-label="Yahoo!マップで見る" title="Yahoo!マップで見る">${PIN_SVG}Yahoo!</a>` : '');
  };
  /* 地図のボタンを、つながった細いボタン1本（.gb-seg）にまとめて出す。front は前に足すボタン（「地図」など） */
  const mapSeg = (b, front) => { const in_ = (front || '') + mapLinks(b); return in_ ? `<div class="gb-seg">${in_}</div>` : ''; };
  /* iPhone・iPad で Google マップのアプリを直接開くのは、app.js が画面のすべての Google マップのリンクでまとめて行う */
  /* パソコン：「Google」を押すたびに新しいタブが開くと手間なので、画面の右に小さな Google マップの窓を出し、
     次の建物を押したら同じ窓の中で切りかえる（Google の公式の埋め込み Maps Embed API。config.js の gmapEmbedKey が要る）。
     Google マップは、ほかのサイトから開いたタブを使い回せない（Google の設定）ため、タブではなく窓にする。
     窓は上の帯をつかんで動かせる。「別のタブ」で今までどおり Google マップのタブも開ける。Ctrl・Shift を押しながらは今までどおり。
     スマホ・タブレットと、鍵が無いときは今までどおり（タブ・アプリで開く）。
     Yahoo!マップは、いつも同じタブ（名前つきのタブ kuiki-ymap）で開き直す（Yahoo!はタブを使い回せる） */
  const EMBED_KEY = String((window.KUIKI_CONFIG && window.KUIKI_CONFIG.gmapEmbedKey) || '').trim();
  const useEmbed = () => !!EMBED_KEY && !(typeof isMobile === 'function' && isMobile()) && window.innerWidth >= 900;
  let gmWin = null;
  const GMW_LS = 'kuiki_gmw_size';
  /* 窓の地図：今の言葉（gmQ）にピンを立て、縮尺 gmZoom（はじめは建物が見分けられる17。−・＋で変えた縮尺は、次の建物でも使う）で開く */
  const GMW_ZMIN = 10, GMW_ZMAX = 21;
  let gmQ = '', gmZoom = 17;
  /* 窓を動かす・大きさを変えるあいだ、画面ぜんたいに透明な幕をかけ、マウスの動きを画面（window）で受ける。
     速く動かして指先が窓の外や地図（iframe・ほかのサイト）に入っても、そこで止まらないように */
  function gmDrag(cursor, mv, end) {
    const cover = document.createElement('div');
    cover.className = 'gmw-cover';
    cover.style.cursor = cursor;
    document.body.appendChild(cover);
    gmWin.classList.add('drag');
    let raf = 0, last = null;
    const onMove = ev => { last = ev; if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (last) mv(last); }); };
    const stop = () => {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      if (last) mv(last);
      window.removeEventListener('pointermove', onMove, true); window.removeEventListener('pointerup', stop, true);
      window.removeEventListener('pointercancel', stop, true); window.removeEventListener('blur', stop);
      cover.remove(); gmWin.classList.remove('drag');
      if (end) end();
    };
    window.addEventListener('pointermove', onMove, true); window.addEventListener('pointerup', stop, true);
    window.addEventListener('pointercancel', stop, true); window.addEventListener('blur', stop);
  }
  function gmLoad() {
    if (!gmWin || !gmQ) return;
    gmWin.querySelector('iframe').src = 'https://www.google.com/maps/embed/v1/place?key=' + encodeURIComponent(EMBED_KEY) + '&q=' + encodeURIComponent(gmQ) + '&zoom=' + gmZoom + '&language=ja&region=JP';
    gmWin.querySelector('.gmw-zo').disabled = gmZoom <= GMW_ZMIN;
    gmWin.querySelector('.gmw-zi').disabled = gmZoom >= GMW_ZMAX;
  }
  function gmapWin(q, web) {
    if (!gmWin) {
      gmWin = document.createElement('div');
      gmWin.className = 'gmwin';
      gmWin.setAttribute('role', 'dialog');
      gmWin.setAttribute('aria-label', 'Google マップ');
      gmWin.innerHTML = `<div class="gmw-head"><span class="gmw-t"></span><button type="button" class="btn small gmw-zo" aria-label="縮小">−</button><button type="button" class="btn small gmw-zi" aria-label="拡大">＋</button><button type="button" class="btn small gmw-big">大きく</button><a class="btn small gmw-tab" target="_blank" rel="noopener">別のタブ</a><button type="button" class="btn small gmw-x" aria-label="閉じる">×</button></div>
        <div class="gmw-q"><input type="search" enterkeyhint="search" placeholder="Google マップでさがす（建物名・住所）" aria-label="Google マップでさがす"><button type="button" class="btn small primary">さがす</button></div>
        <iframe title="Google マップ" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe><div class="gmw-grip" title="つかんで大きさを変える" aria-hidden="true"></div>`;
      document.body.appendChild(gmWin);
      gmWin.querySelector('.gmw-x').onclick = () => { gmWin.hidden = true; gmWin.querySelector('iframe').src = 'about:blank'; };
      // 窓の幅：区域マップの画面（真ん中の640px）の右の空きに合わせる（狭いときは 320px）。右下の角をつかんで大きさを変えられ、変えた大きさは次も使う
      const sz = () => gmWin.style.setProperty('--gmw', Math.max(320, Math.min(600, window.innerWidth - (window.innerWidth / 2 + 376) - 24)) + 'px');
      sz(); window.addEventListener('resize', sz);
      try { const v = JSON.parse(localStorage.getItem(GMW_LS) || 'null'); if (v && v.w >= 280 && v.h >= 220) { gmWin.style.width = Math.min(v.w, window.innerWidth - 8) + 'px'; gmWin.style.height = Math.min(v.h, window.innerHeight - 8) + 'px'; } } catch (e) { /* そのまま */ }
      // 右下の角（.gmw-grip）をつかんで、大きく・小さくする。つかんでいるあいだは地図（iframe）がマウスを取らないようにする
      // （ブラウザの resize だと、小さくする向きに動かしたとき指先が地図に入り、そこで止まってしまう）
      const grip = gmWin.querySelector('.gmw-grip');
      grip.addEventListener('pointerdown', e => {
        if (gmWin.classList.contains('big')) return;
        e.preventDefault();
        const r = gmWin.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY;
        gmWin.style.left = r.left + 'px'; gmWin.style.top = r.top + 'px'; gmWin.style.right = 'auto'; // 左上を止めて、右下だけを動かす
        gmDrag('nwse-resize', ev => {
          gmWin.style.width = Math.max(280, Math.min(window.innerWidth - r.left - 4, r.width + ev.clientX - x0)) + 'px';
          gmWin.style.height = Math.max(220, Math.min(window.innerHeight - r.top - 4, r.height + ev.clientY - y0)) + 'px';
        }, () => { try { localStorage.setItem(GMW_LS, JSON.stringify({ w: gmWin.offsetWidth, h: gmWin.offsetHeight })); } catch (x) { /* そのまま */ } });
      });
      // 「大きく」：画面いっぱいにする・もどす
      const bigB = gmWin.querySelector('.gmw-big');
      bigB.onclick = () => { const on = gmWin.classList.toggle('big'); bigB.textContent = on ? '小さく' : '大きく'; };
      // −・＋：ピンを真ん中にしたまま、縮尺だけを変えて開き直す（マウスで拡大すると真ん中がずれるため）
      gmWin.querySelector('.gmw-zo').onclick = () => { gmZoom = Math.max(GMW_ZMIN, gmZoom - 1); gmLoad(); };
      gmWin.querySelector('.gmw-zi').onclick = () => { gmZoom = Math.min(GMW_ZMAX, gmZoom + 1); gmLoad(); };
      // 同じ窓の中でさがす。いちばん合う1か所にピンを立てる（place。search だと広すぎたり、ピンが出なかったりする）
      const qi = gmWin.querySelector('.gmw-q input');
      const find = () => {
        const w = qi.value.trim(); if (!w) { qi.focus(); return; }
        gmQ = w;
        gmWin.querySelector('.gmw-t').textContent = w;
        gmWin.querySelector('.gmw-tab').href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(w);
        gmLoad();
      };
      gmWin.querySelector('.gmw-q .btn').onclick = find;
      qi.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); find(); } });
      // 上の帯をつかんで動かす
      const head = gmWin.querySelector('.gmw-head');
      head.addEventListener('pointerdown', e => {
        if (e.target.closest('a,button,input') || gmWin.classList.contains('big')) return;
        const r = gmWin.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
        e.preventDefault();
        gmDrag('move', ev => {
          gmWin.style.left = Math.max(0, Math.min(window.innerWidth - 80, ev.clientX - dx)) + 'px';
          gmWin.style.top = Math.max(0, Math.min(window.innerHeight - 40, ev.clientY - dy)) + 'px';
          gmWin.style.right = 'auto';
        });
      });
    }
    gmWin.querySelector('.gmw-t').textContent = q;
    gmWin.querySelector('.gmw-q input').value = q; // さがす欄にも入れておく（建物名を足して さがし直せる）
    gmWin.querySelector('.gmw-tab').href = web;
    gmQ = q;
    gmLoad();
    gmWin.hidden = false;
  }
  document.addEventListener('click', e => {
    const a = e.target && e.target.closest ? e.target.closest('a[data-gmap]') : null;
    if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || !useEmbed()) return;
    let q = '';
    try { q = new URL(a.href).searchParams.get('query') || ''; } catch (x) { q = ''; }
    if (!q) return;
    e.preventDefault();
    gmapWin(q, a.href);
  });
  const KARI_APT_M = 40, KARI_PROV_M = 25; // 仮で結ぶ：この距離までのアパート・仮の家に結ぶ（ふつうの家はアパートに変えない）

  /* 候補：場所の近い家（60m 以内。アパートを先に）と、名前が同じ家（場所が分からないとき・遠くても）。
     係が地図で置いた位置のときは、そのすぐそば（HAND_NEAR_M 以内）の家を、ふつうの家でもいちばん先に（近い順） */
  function candidates(b) {
    const out = [], seen = new Set(), nb = norm(b.name);
    D().houses.forEach(h => {
      if (!h || h.lat == null) return;
      const m = hasPos(b) ? dist(b.lat, b.lng, h.lat, h.lng) : Infinity;
      const same = sameName(nb, h);
      if (m <= 60 || (same && (m <= 1000 || !hasPos(b)))) { out.push({ h, m, same }); seen.add(h.id); }
    });
    const hand = handPos(b), nr = c => hand && c.m <= HAND_NEAR_M;
    out.sort((x, y) => (nr(y) - nr(x)) || (nr(x) && nr(y) ? x.m - y.m : 0) || (y.same - x.same) || ((y.h.type === 'apt') - (x.h.type === 'apt')) || (x.m - y.m));
    return out.slice(0, 8);
  }
  /* 迷わない候補：名前が同じ家が1つだけ（場所が分かるときは 150m 以内）、
     または 30m 以内にアパートが1つだけで、60m 以内にほかのアパートがない */
  function sureMatch(b) {
    const cs = candidates(b);
    const same = cs.filter(c => c.same && (!autoPos(b) || c.m <= 150));
    if (handPos(b)) { // 係が置いた位置：その家の上（3m 以内）に置いてあり、ほかの家が5m 以上はなれていれば、その家（名前が同じ家がほかにあっても、置いた所を信じる）
      const nr = cs.filter(c => c.m <= HAND_NEAR_M); // 近い順
      if (nr.length && nr[0].m <= 3 && (nr.length === 1 || nr[1].m - nr[0].m >= 5)) return nr[0].h;
      if (nr.length) return null;
    }
    if (same.length === 1) return same[0].h;
    if (same.length > 1 || !autoPos(b)) return null;
    const apts = cs.filter(c => c.h.type === 'apt' && c.m <= 60);
    if (apts.length === 1 && apts[0].m <= 30) return apts[0].h;
    return null;
  }

  /* 仮で結ぶ相手を決める（まとめて）
     ・使える位置がない建物（分からない・あやしい）は、まだ のまま
     ・ほかの一覧の建物を結んでいる家には結ばない。1つの家には1棟だけ（名前が同じ組 → 近い組の順に決める）
     ・近くのアパート（40m）→ 近くの仮の家（25m）。どちらもなく、近くに相手がとられた家もなければ、新しく置く
     ・係が地図で置いた位置で、すぐそば（HAND_NEAR_M）に家があるときは、いちばん近い家だけを見る（ふつうの家でも結ぶ：how 'hand'。アパートになる。
       その家がもうほかの一覧の建物に結ばれていれば、まだ のまま）
     返す：[{ b, h, how: 'apt'|'prov'|'hand'|'make'|'nopos'|'busy', m }] */
  function kariPlan(list) {
    const taken = new Set((st.data.blds || []).filter(x => x.hid && !x.skip && !x.gone).map(x => x.hid));
    const pairs = [], near = new Map();
    list.forEach(b => {
      if (!autoPos(b)) return;
      const nb = norm(b.name);
      if (handPos(b)) {
        let hs = D().houses.filter(h => h && h.lat != null && dist(b.lat, b.lng, h.lat, h.lng) <= HAND_NEAR_M);
        if (hs.length) {
          hs = [hs.reduce((a, h) => dist(b.lat, b.lng, h.lat, h.lng) < dist(b.lat, b.lng, a.lat, a.lng) ? h : a)]; // いちばん近い家
          near.set(b.id, true);
          hs.forEach(h => {
            if (taken.has(h.id)) return;
            pairs.push({ b, h, m: dist(b.lat, b.lng, h.lat, h.lng), how: h.type === 'apt' ? 'apt' : h.prov ? 'prov' : 'hand', same: sameName(nb, h), hand: true });
          });
          return;
        }
      }
      D().houses.forEach(h => {
        if (!h || h.lat == null) return;
        const isApt = h.type === 'apt', ok = isApt || (h.type !== 'apt' && h.prov);
        if (!ok) return;
        const m = dist(b.lat, b.lng, h.lat, h.lng);
        if (m > (isApt ? KARI_APT_M : KARI_PROV_M)) return;
        near.set(b.id, true);
        if (taken.has(h.id)) return;
        pairs.push({ b, h, m, how: isApt ? 'apt' : 'prov', same: sameName(nb, h) });
      });
    });
    pairs.sort((x, y) => (!!y.hand - !!x.hand) || (x.hand && y.hand ? x.m - y.m : 0) || (y.same - x.same) || ((x.how === 'apt' ? 0 : 1) - (y.how === 'apt' ? 0 : 1)) || (x.m - y.m));
    const got = new Map(), used = new Set();
    pairs.forEach(p => { if (!got.has(p.b.id) && !used.has(p.h.id)) { got.set(p.b.id, p); used.add(p.h.id); } });
    return list.map(b => got.get(b.id) || (!autoPos(b) ? { b, how: 'nopos' } : near.get(b.id) ? { b, how: 'busy' } : { b, h: null, how: 'make' }));
  }

  /* 位置をそろえる：b.lat・b.lng を「使ってよい位置」にする（一覧から届いた位置は b.llat・b.llng に残す）
     b.pf：chiban（地番の地図）・hand（係が置いた）・list（一覧から）・dup（ほかの建物と同じ所であやしい）・''（分からない） */
  const DUP_M = 8;
  function prep() {
    const bl = (st.data && st.data.blds) || [];
    bl.forEach(b => {
      if (!('llat' in b)) { b.llat = b.lat; b.llng = b.lng; }
      if (!('oname' in b)) { b.oname = b.name || ''; b.oaddr = b.addr || ''; } // 一覧の値
      b.name = (b.ed && b.ed.name) || b.oname; b.addr = (b.ed && b.ed.addr) || b.oaddr; // 係が直した値を先に
      b.dupPos = false; b.dupWith = []; b.sus = false; b.rough = false; // 同じ位置になった、名前のちがう建物（画面で見せる）・あやしい位置
    });
    const pts = bl.filter(b => b.llat != null && b.llng != null && isFinite(b.llat) && isFinite(b.llng));
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const a = pts[i], c = pts[j];
      if (Math.abs(a.llat - c.llat) > 0.0002 || Math.abs(a.llng - c.llng) > 0.0003) continue;
      if (dist(a.llat, a.llng, c.llat, c.llng) > DUP_M) continue;
      if ((norm(a.name) && norm(a.name) === norm(c.name)) || (norm(a.addr) && norm(a.addr) === norm(c.addr))) continue; // 同じ建物（2つの一覧に載っている）
      a.dupPos = c.dupPos = true;
      a.dupWith.push(c.id); c.dupWith.push(a.id);
    }
    bl.forEach(b => {
      if (b.fix && b.fix.lat != null) { b.lat = b.fix.lat; b.lng = b.fix.lng; b.pf = b.fix.from; }
      else if (b.llat != null) { b.lat = b.llat; b.lng = b.llng; b.pf = 'list'; b.sus = b.dupPos; } // あやしくても位置は出す（自動では使わない）
      else { b.lat = null; b.lng = null; b.pf = ''; }
    });
    // 地番の住所（丁目が無い。例：〇〇123-4）を国土地理院で調べた位置は、番地ごとの点ではなく、いくつもの番地で同じ点（数百mの幅）。
    // 画面には出すが、自動では使わない（同じ字の、20以上はなれた番地が同じ点になることがあった）
    bl.forEach(b => {
      if (b.pf !== 'addr') return;
      const as = [b.ed && b.ed.addr, b.laddr, b.addr].filter(Boolean).join(' ');
      if (!/丁目/.test(as)) { b.rough = true; b.sus = true; }
    });
    // 住所で調べた位置（国土地理院の番地の点）も、名前のちがう建物と同じ点なら使わない（番地の点に何棟も集まったとき）
    const snap = bl.filter(b => b.lat != null && isFinite(b.lat)).map(b => ({ b, lat: b.lat, lng: b.lng }));
    snap.filter(x => x.b.pf === 'addr').forEach(x => {
      const a = x.b;
      const hit = snap.filter(y => {
        const c = y.b;
        if (c === a || Math.abs(y.lat - x.lat) > 0.0002 || Math.abs(y.lng - x.lng) > 0.0003 || dist(x.lat, x.lng, y.lat, y.lng) > DUP_M) return false;
        return !((norm(a.name) && norm(a.name) === norm(c.name)) || (norm(a.addr) && norm(a.addr) === norm(c.addr)));
      });
      if (hit.length) {
        a.sus = true; // 位置は残す（画面・地図で確かめられるように）。自動では使わない
        hit.forEach(y => { if (!a.dupWith.includes(y.b.id)) a.dupWith.push(y.b.id); if (!y.b.dupWith.includes(a.id)) y.b.dupWith.push(a.id); });
      }
    });
  }
  const PF_LABEL = { chiban: '地番の地図で調べた位置', addr: '住所で調べた位置（国土地理院）', hand: '手で直した位置', list: '一覧のリンクの位置', dup: 'あやしい（名前のちがう建物と同じ位置）', '': '分かりません' };

  /* 使える位置がない建物の位置を、住所で調べて覚える（この端末から。結果は gb_pos でサーバーに覚えさせる）
     住所：一覧のリンクに入っていた住所（laddr）→ 一覧の住所（addr）
     調べ方：地番の地図（法務省）→ 国土地理院（番地まで合ったときだけ。町や丁目の代表点は使わない）
     一覧のリンクの位置がある建物は、地番の地図と 80m 以上はなれていれば b.far に残す（画面で知らせるだけ） */
  let cbRunning = null;
  /* 進み具合：一覧の画面・仮で結ぶの画面の #gbProg に出す */
  function setProg(t) {
    st.prog = t;
    const el = document.getElementById('gbProg');
    if (el) { el.textContent = t; el.hidden = !t; }
  }
  function chibanPass() {
    if (cbRunning) return cbRunning;
    if (typeof window.chibanFind !== 'function' || typeof window.chibanAddr !== 'function' || !st.data) return Promise.resolve(0);
    cbRunning = (async () => {
      // 調べるもの：位置を直していない建物と、地番の住所を国土地理院で調べた「おおよそ」の位置の建物（地番の地図で正確な位置にできるかもしれない）
      const roughFix = b => b.fix && b.fix.from === 'addr' && !/丁目/.test([b.ed && b.ed.addr, b.laddr, b.addr].filter(Boolean).join(' '));
      const todo = (st.data.blds || []).filter(b => !b.gone && !b.cbDone && (b.laddr || b.addr) && (!(b.fix && b.fix.lat != null) || roughFix(b)));
      if (!todo.length) return 0;
      const save = [], gsi = [], san = [];
      let found = 0;
      const flushSave = async () => { // 見つかった位置は、少しずつサーバーへ（途中で閉じても、そこまでは残る）
        const part = save.splice(0, save.length);
        if (!part.length) return;
        prep();
        try { await api('gb_pos', { items: part }, { timeout: 60000 }); } catch (e) { part.forEach(x => { const b = (st.data.blds || []).find(y => y.id === x.id); if (b) b.cbDone = false; }); }
      };
      const keep = (b, pos, from) => {
        b.fix = { lat: Math.round(pos.lat * 1e6) / 1e6, lng: Math.round(pos.lng * 1e6) / 1e6, from };
        save.push({ id: b.id, lat: b.fix.lat, lng: b.fix.lng, from });
        found++;
      };
      const tail = '（閉じてもかまいません。次に開いたとき、続きから調べます）';
      let i = 0;
      for (const b of todo) {
        setProg(`住所から位置を調べています… ${++i}／${todo.length}${found ? `・分かった ${found}棟` : ''}${tail}`);
        if (save.length >= 20) await flushSave();
        b.cbDone = true;
        const es = (b.ed && b.ed.addr ? [b.ed.addr] : [b.laddr, b.addr]).filter(Boolean).map(a => { try { return window.chibanAddr(a); } catch (e) { return null; } }).filter(Boolean);
        let r = null;
        for (const e of es) { try { r = await window.chibanFind(e); } catch (err) { r = null; } if (r && r.pos) break; }
        if (b.pf === 'list' && !b.sus) { if (r && r.pos) { const m = dist(b.lat, b.lng, r.pos.lat, r.pos.lng); if (m >= 80) b.far = Math.round(m); } continue; }
        if (r && r.pos) { keep(b, r.pos, 'chiban'); continue; }
        if (es.length) san.push({ b, es });
      }
      // 市町村の地番参考図（サーバーの中で地番を引く・区域係だけ）：法務省の地図に無い土地
      if (san.length) {
        const qs = [], who = [];
        const jukyo = e => { const raw = String(e.raw || e.a || ''); return /丁目/.test(raw + (e.town || '')) && !/番地/.test(raw); }; // 住居表示（○丁目○番○号）は地番ではない
        san.forEach((x, i) => x.es.forEach(e => { if (e && e.town && (e.nums || []).length && !jukyo(e)) { qs.push({ town: e.town, nums: e.nums.slice(0, 2), city: e.muni || '' }); who.push(i); } }));
        const got = new Array(san.length).fill(null);
        for (let i = 0; i < qs.length; i += 200) {
          setProg(`地番参考図で調べています… ${Math.min(i + 200, qs.length)}／${qs.length}${found ? `・分かった ${found}棟` : ''}${tail}`);
          let res = null;
          try { res = await api('tks_find', { qs: qs.slice(i, i + 200) }, { timeout: 120000 }); } catch (e) { res = null; } // 古いサーバー・地番参考図が無い会衆は、使わない
          if (!res || !Array.isArray(res.r) || res.none) break;
          res.r.forEach((p, k) => { const j = who[i + k]; if (p && p.lat != null && !got[j]) got[j] = p; });
        }
        san.forEach((x, i) => {
          if (got[i]) keep(x.b, got[i], 'chiban');
          else if (!(x.b.fix && x.b.fix.lat != null)) gsi.push(x); // おおよその位置がもうある建物は、国土地理院に聞き直さない
        });
      }
      // 国土地理院：まとめて聞き、番地まで合ったときだけ使う
      if (gsi.length && typeof xlGeocode === 'function' && typeof xlPick === 'function') {
        const qs = [...new Set(gsi.flatMap(x => x.es.map(e => e.q)).filter(Boolean))];
        let res = new Map();
        try { res = await xlGeocode(qs, d => setProg(`国土地理院に聞いています… ${d}／${qs.length}${found ? `・分かった ${found}棟` : ''}${tail}`)); } catch (e) { res = new Map(); }
        gsi.forEach(({ b, es }) => {
          for (const e of es) { const p = xlPick(e, res.get(e.q), { banchi: true }); if (p && p.good) { keep(b, p, 'addr'); break; } }
        });
      }
      await flushSave();
      return found;
    })().finally(() => { cbRunning = null; setProg(''); });
    return cbRunning;
  }

  async function load(quiet) {
    try {
      const d = await api('gb_list', {}, { timeout: 45000 });
      const old = new Map(((st.data && st.data.blds) || []).map(b => [b.id, b]));
      (d.blds || []).forEach(b => { const o = old.get(b.id); if (o) { if (o.cbDone) b.cbDone = true; if (o.far) b.far = o.far; } });
      st.raw = JSON.stringify(d); st.data = d; prep(); lastLoad = Date.now(); return true;
    }
    catch (e) {
      if (!quiet || !st.data) { st.data = null; toast(e && e.code === 'unknown_action' ? 'サーバーがまだ新しくなっていません' : '読み込めませんでした。あとでもう一度ためしてください'); }
      return false;
    }
  }
  /* うしろで読み直す。一覧の画面のままなら、変わったときだけ描き直す（見ていた所はそのまま） */
  async function refresh() {
    const before = st.raw;
    if (!await load(true)) return;
    if (st.raw === before) return;
    redrawIfShown();
  }

  /* 一覧の画面を開いたあと、地番の地図で位置を調べる。見つかったら知らせて描き直す */
  async function cbAfter() {
    const n = await chibanPass().catch(() => 0);
    if (n) { toast(`住所から、${n}棟の位置が分かりました`); redrawIfShown(); }
  }

  /* 一覧へ：係の画面 ＞ 区域 ＞「集合住宅」に切りかえる（下から出ている画面は閉じる）。前に読んだものをすぐ出し、うしろで読み直す */
  function open() {
    if (!isAdmin()) { toast('区域係だけが使えます'); return; }
    mapOff(); hlOff(); st.from = null; st.on = 0; st.enter = true;
    goTab();
  }
  function goTab() {
    if (sheetUp()) closeSheet();
    setAdPane('apt');
    if (currentView !== 'admin') showView('admin'); else renderAdmin(); // どちらも renderAdmin → paint
  }
  /* 見ていた所（st.restore）にもどす。タブを出した直後は大きさが決まっていないことがあるので、もう一度 */
  function restoreTop() {
    if (st.restore == null) return;
    const t = st.restore; st.restore = null;
    const v = SCR(); if (!v) return;
    v.scrollTop = t;
    requestAnimationFrame(() => { if (onTab() && Math.abs(v.scrollTop - t) > 2) v.scrollTop = t; });
  }
  const typing = () => { const a = document.activeElement, P = PANE(); return !!(a && P && P.contains(a) && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)); };
  /* 一覧が出ていれば、描き直す（見ていた所はそのまま。さがす欄に入力中は行だけ） */
  function redrawIfShown() {
    if (!onTab() || !PANE() || !PANE().querySelector('#gbQ')) return;
    if (typing()) { reRowsIfOpen(); return; }
    const t = listTop(); draw(); const v = SCR(); if (v) v.scrollTop = t;
  }
  let loading = null, lastLoad = 0;
  /* app.js の renderAdmin が、このタブを出すたびに呼ぶ（データが変わったときも）。読み直すのは、タブに来たときと1分ごとだけ */
  function paint() {
    const P = PANE();
    if (!P || !isAdmin()) return;
    st.on = 0; // 一覧にもどった：地図の「← 集合住宅の一覧」はもう出さない
    const enter = st.enter; st.enter = false;
    if (!st.data) {
      if (!P.querySelector('#gbLoad')) P.innerHTML = '<h2 class="sec">集合住宅</h2><p class="hint" id="gbLoad">読み込んでいます…</p>';
      if (!loading) loading = load().then(() => {
        loading = null;
        if (onTab()) { draw(); restoreTop(); }
        pendCheck().catch(() => 0); cbAfter();
      });
      return;
    }
    if (typing() && P.querySelector('#gbQ')) { reRowsIfOpen(); return; } // さがす欄に入力中・並びをえらんでいる最中は、こわさない
    // 同期のたびに呼ばれるので、一覧・家・タグが変わっていなければ描き直さない（スクロールの途中で動かないように）
    const same = !enter && st.restore == null && P.querySelector('#gbQ') && st.sig && sigNow().every((x, i) => x === st.sig[i]);
    if (!same) { draw(); restoreTop(); }
    if (!loading && (enter || Date.now() - lastLoad > 60000)) {
      lastLoad = Date.now();
      refresh().then(() => { pendCheck().catch(() => 0); return cbAfter(); });
    }
  }
  // 「集合住宅」のタブを押したとき：読み直す
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#adTerrSub [data-ap="apt"]')) { st.enter = true; hlOff(); } }, true);

  /* ---------- 集合住宅の一覧 ----------
     行：{ k: 'm'（地図の集合住宅）, h, links: 結んでいる外の一覧の建物 } ・ { k: 'r'（地図にまだ無い建物）, b, alias: 同じ建物とまとめた行 } */
  const LIST_MAX = 200;
  function uniRows() {
    const bl = (st.data && st.data.blds) || [];
    const byH = new Map();
    bl.forEach(b => { if (b.hid && !b.skip && houseById(b.hid)) { if (!byH.has(b.hid)) byH.set(b.hid, []); byH.get(b.hid).push(b); } });
    const rows = [];
    (D().houses || []).forEach(h => { if (h && (h.type === 'apt' || byH.has(h.id))) rows.push({ k: 'm', h, links: byH.get(h.id) || [] }); });
    bl.forEach(b => {
      if (b.hid && !b.skip && houseById(b.hid)) return; // 地図のアパートの行に入っている
      if (b.same && bl.some(x => x.id === b.same)) return; // まとめた相手の行に入っている
      rows.push({ k: 'r', b, alias: bl.filter(x => x.same === b.id) });
    });
    return rows;
  }
  const rowName = r => r.k === 'm' ? (r.h.label || '名前のない集合住宅') : (r.b.name || '（名前なし）');
  function rowSt(r) {
    if (r.k === 'm') return r.links.some(b => stOf(b) === 'tmp') ? 'tmp' : 'map';
    return stOf(r.b); // wait・skip・gone・lost
  }
  const U_LABEL = { map: '地図', tmp: '仮', wait: 'まだ', lost: '家がない', skip: '取り込まない', gone: '一覧にない' };
  const isTe = b => b && b.src === 'te'; // 区域係が手で登録した集合住宅（取り込みは無い）
  const roomsOf = b => b.fl ? `${b.n}階分` : `${b.n}部屋`;
  const subOf = b => isTe(b) ? `手で登録・${roomsOf(b)}` : `${b.label || b.src}・${b.n}部屋・記録${b.nv}件`;
  /* 空の集：名前も部屋も無い地図の集合住宅（仮の家を集合住宅にしたばかりのときと同じ。「空の集にもどす」でもこの形になる）。
     まだ登録していないのと同じなので、ふだんは一覧に出さない（「空の集も出す」で出す）。外の一覧と結んでいる集は、空でも出す */
  const isKara = h => !!h && h.type === 'apt' && !(h.units || []).length && !String(h.label || '').trim();
  const karaRow = r => r.k === 'm' && isKara(r.h) && !r.links.length;
  const KARA_LS = 'kuiki_gb_kara';
  const showKara = () => lsGet(KARA_LS) === '1';

  /* ---------- 並び：名前の順・位置の近い順・区域番号の順 ----------
     近い順：地図の真ん中にいちばん近い行から始めて、まだ並べていない行のうち いちばん近い行を次々につなぐ（となりの行が近い）。
     区域番号の順：区域ごとに分けて番号の順に。区域の中は、はしの行から近い順につなぐ。
       地図の集は家の区域。まだ地図に無い建物は、位置（リンクのピン・住所から調べた位置・手で直した位置）がどの区域の線の中かで決める
     続けて結んでいるあいだに順が入れかわらないよう、順は一覧を開いているあいだ覚えておく（st.rank）。
     あとから出てきた行（新しく置いた家など）は、同じ区域の いちばん近い行のすぐうしろに入れる。位置・区域の分からない行は最後（名前の順） */
  const ORDER_LS = 'kuiki_gb_order';
  const MOVING = { wait: 1, tmp: 1, lost: 1 }; // 移行中の建物（まだ・仮・家がない）
  const TAB_LS = 'kuiki_gb_tab', COND_LS = 'kuiki_gb_cond'; // 一覧のタブ・条件（次に開いたときも同じに）
  /* 建物のタグでしぼる：いくつでも選べて、選んだタグが全部付いている建物（かつ）。'-' は「どれにも入っていない」。
     上のタブ・条件と一緒にしぼる。次に開いたときも同じに（無くなったタグは外す） */
  const TAGF_LS = 'kuiki_gb_tagf';
  const rowTags = r => (r.k === 'm' ? tagsOf(r.h) : (Array.isArray(r.b.tg) ? r.b.tg : []));
  const tagF = () => { if (!Array.isArray(st.tagF)) st.tagF = String(lsGet(TAGF_LS) || '').split(',').filter(Boolean); return st.tagF; };
  function rowTagOk(r) {
    const f = tagF();
    if (!f.length) return true;
    const tg = rowTags(r);
    if (f.includes('-')) return !tg.length;
    return f.every(x => tg.includes(x));
  }
  const orderOf = () => { const v = lsGet(ORDER_LS); return v === 'near' || v === 'terr' ? v : 'name'; };
  function rowPos(r) {
    if (r.k === 'm') return r.h && r.h.lat != null && isFinite(r.h.lat) ? r.h : null;
    if (hasPos(r.b)) return r.b;
    const a = (r.alias || []).find(hasPos); if (a) return a;
    const h = r.b.hid && houseById(r.b.hid); // 家がない・取り込まないの行でも、結んでいた家の位置があれば
    return h && h.lat != null ? h : null;
  }
  /* 位置から区域を決める（区域の四角の範囲で先に絞る。並べ直すときに1回だけ作る） */
  let terrBox = null;
  function terrAt(p) {
    if (!p || typeof inPoly !== 'function' || typeof polyTerrs !== 'function') return null;
    if (!terrBox) terrBox = polyTerrs().map(t => ({ t, b: bboxOf(t.polygon) })).sort((a, b) => (a.t.rest ? 1 : 0) - (b.t.rest ? 1 : 0)); // 親の残りの部分は最後に見る
    for (const x of terrBox) {
      const b = x.b;
      if (p.lat < b[0] || p.lat > b[1] || p.lng < b[2] || p.lng > b[3]) continue;
      if (inPoly(p.lat, p.lng, x.t.polygon)) return x.t.id;
    }
    return null;
  }
  /* 行の区域：{ id, guess（位置から決めた）, rough（位置がおおよそ・あやしい） } */
  function rowTerr(r) {
    if (r.k === 'm') return r.h.terrId ? { id: r.h.terrId } : null;
    const h = r.b.hid && houseById(r.b.hid);
    if (h && h.terrId) return { id: h.terrId };
    const p = rowPos(r), id = terrAt(p);
    return id ? { id, guess: true, rough: !!(p && (p.rough || p.sus)) } : null;
  }
  const terrNo = id => { const t = id && terrById(id); return t ? String(t.no) : ''; };
  const XY_R = 6371000 * Math.PI / 180;
  const toXY = (p, c) => [(p.lng - c[1]) * XY_R * Math.cos(c[0] * Math.PI / 180), (p.lat - c[0]) * XY_R];
  /* 点をつなぐ：start から、まだつないでいない いちばん近い点を次々に（1000件ほどなら一瞬） */
  function chain(pts, start) {
    const left = pts.slice(), out = [];
    let cur = start;
    while (left.length) {
      let bj = 0, bd = Infinity;
      for (let j = 0; j < left.length; j++) { const dx = left[j].xy[0] - cur[0], dy = left[j].xy[1] - cur[1], d = dx * dx + dy * dy; if (d < bd) { bd = d; bj = j; } }
      const x = left.splice(bj, 1)[0];
      out.push(x); cur = x.xy;
    }
    return out;
  }
  function buildRank(rows, mode) {
    terrBox = null; // 区域の線が変わっていることがあるので作り直す
    let c = null;
    try { if (typeof map !== 'undefined' && map.getCenter) { const m = map.getCenter(); c = [m.lat, m.lng]; } } catch (e) { /* 地図が無い */ }
    const all = rows.map(r => ({ k: rkey(r), p: rowPos(r), t: mode === 'terr' ? rowTerr(r) : null }));
    const pts = all.filter(x => x.p);
    if (!c && pts.length) c = [pts[0].p.lat, pts[0].p.lng];
    pts.forEach(x => { x.xy = toXY(x.p, c); });
    const rank = new Map(), terr = new Map();
    let i = 0;
    if (mode === 'terr') {
      all.forEach(x => terr.set(x.k, x.t));
      const groups = new Map();
      all.forEach(x => { const no = x.t ? terrNo(x.t.id) : ''; if (!no) return; if (!groups.has(no)) groups.set(no, []); groups.get(no).push(x); });
      [...groups.keys()].sort((a, b) => a.localeCompare(b, 'ja', { numeric: true })).forEach(no => {
        const g = groups.get(no), gp = g.filter(x => x.xy);
        let start = [0, 0];
        if (gp.length) { // 区域のまん中からいちばん遠い点（はし）から始める
          const mx = gp.reduce((s, x) => s + x.xy[0], 0) / gp.length, my = gp.reduce((s, x) => s + x.xy[1], 0) / gp.length;
          const far = gp.reduce((a, x) => (Math.hypot(x.xy[0] - mx, x.xy[1] - my) > Math.hypot(a.xy[0] - mx, a.xy[1] - my) ? x : a));
          start = far.xy;
        }
        chain(gp, start).forEach(x => rank.set(x.k, i++));
        g.filter(x => !x.xy).forEach(x => rank.set(x.k, i++)); // 区域は分かるが位置の無い行（めったに無い）
      });
    } else chain(pts, [0, 0]).forEach(x => rank.set(x.k, i++));
    st.rank = { mode, map: rank, terr, c, pts: pts.filter(x => rank.has(x.k)).map(x => ({ k: x.k, xy: x.xy, no: x.t ? terrNo(x.t.id) : '' })) };
  }
  function rankOf(r) {
    const R = st.rank, k = rkey(r);
    if (R.map.has(k)) return R.map.get(k);
    const p = rowPos(r), t = R.mode === 'terr' ? rowTerr(r) : null, no = t ? terrNo(t.id) : '';
    if (R.mode === 'terr') R.terr.set(k, t);
    if (!p || (R.mode === 'terr' && !no)) { R.map.set(k, Infinity); return Infinity; }
    const xy = toXY(p, R.c);
    let bk = null, bd = Infinity;
    R.pts.forEach(x => { if (R.mode === 'terr' && x.no !== no) return; const d = Math.hypot(x.xy[0] - xy[0], x.xy[1] - xy[1]); if (d < bd) { bd = d; bk = x.k; } });
    const v = bk != null ? R.map.get(bk) + 0.5 : Infinity;
    R.map.set(k, v); if (bk != null) R.pts.push({ k, xy, no });
    return v;
  }
  function sortRows(rows) {
    const byName = (a, b) => rowName(a).localeCompare(rowName(b), 'ja');
    const mode = orderOf();
    if (mode === 'name') return rows.sort(byName);
    if (!st.rank || st.rank.mode !== mode) buildRank(uniRows(), mode);
    const rk = new Map(rows.map(r => [r, rankOf(r)]));
    return rows.sort((a, b) => (rk.get(a) - rk.get(b)) || byName(a, b));
  }
  function rowIn(r, tab) {
    if (karaRow(r) && !showKara()) return false;
    const s = rowSt(r);
    if (tab === 'all') return s !== 'skip';
    if (tab === 'map') return r.k === 'm';
    if (tab === 'reg') return r.k === 'r' && (s === 'wait' || s === 'lost');
    if (tab === 'tmp') return s === 'tmp';
    if (tab === 'ext') return r.k === 'r' ? !isTe(r.b) : r.links.some(b => !isTe(b));
    if (tab === 'te') return r.k === 'r' ? isTe(r.b) : r.links.some(isTe);
    if (tab === 'skip') return s === 'skip';
    if (tab === 'gone') return r.k === 'r' ? !!r.b.gone : r.links.some(b => b.gone);
    return true;
  }
  /* 条件で しぼる（タブ・検索と一緒に使う） */
  const NEAR_M = 10;
  function nearSet() { // ほかの地図の集合住宅と NEAR_M 以内に重なっている集合住宅
    const apts = (D().houses || []).filter(h => h && h.type === 'apt' && h.lat != null && isFinite(h.lat) && isFinite(h.lng));
    const key = apts.length + ':' + apts.reduce((a, h) => a + h.lat + h.lng, 0);
    if (st.nearK === key) return st.near;
    const out = new Set(), cell = new Map(), g = h => Math.floor(h.lat * 2000) + ':' + Math.floor(h.lng * 2000); // 約50m の升目
    apts.forEach(h => { const k = g(h); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(h); });
    apts.forEach(h => {
      const a = Math.floor(h.lat * 2000), b = Math.floor(h.lng * 2000);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) (cell.get((a + i) + ':' + (b + j)) || []).forEach(o => {
        if (o !== h && dist(h.lat, h.lng, o.lat, o.lng) <= NEAR_M) out.add(h.id);
      });
    });
    st.nearK = key; st.near = out;
    return out;
  }
  function condOpts() {
    const o = [['', '条件なし'], ['hgfree', '外の一覧から置いて、何も結んでいない集'], ['near', `ほかの集と重なっている（${NEAR_M}m 以内）`], ['norooms', '部屋が無い'], ['noname', '名前が無い']];
    const seen = new Set();
    (((st.data && st.data.blds) || [])).forEach(b => { if (b.src && b.src !== 'te' && !seen.has(b.src)) { seen.add(b.src); o.push(['src:' + b.src, `外の一覧「${b.label || b.src}」`]); } });
    return o;
  }
  function rowCond(r, c) {
    if (!c) return true;
    if (c === 'hgfree') return r.k === 'm' && String(r.h.id).indexOf('hg') === 0 && !r.links.length;
    if (c === 'near') return r.k === 'm' && nearSet().has(r.h.id);
    if (c === 'norooms') return r.k === 'm' ? !(r.h.units || []).length : !(r.b.n > 0);
    if (c === 'noname') return r.k === 'm' ? !String(r.h.label || '').trim() : !String(r.b.name || '').trim();
    if (c.indexOf('src:') === 0) { const sc = c.slice(4); return r.k === 'm' ? r.links.some(b => b.src === sc) : r.b.src === sc || r.alias.some(x => x.src === sc); }
    return true;
  }
  function rowHit(r, q) {
    if (!q) return true;
    const t = r.k === 'm'
      ? [r.h.label, r.h.terrId && terrById(r.h.terrId) ? terrById(r.h.terrId).no : '', ...r.links.map(b => b.name + ' ' + b.addr + ' ' + b.label)]
      : [r.b.name, r.b.addr, r.b.label, ...r.alias.map(x => x.name + ' ' + x.label)];
    return t.some(x => norm(x).includes(q));
  }

  /* 同じらしい組：地図にまだ無い建物と、地図のアパート（人が付けた名前が同じで 100m 以内。位置が分からなければ名前が同じものが1つだけ）、
     地図にまだ無い建物どうし（名前が同じで、100m 以内か住所が同じ） */
  function pairsOf() {
    const bl = (st.data && st.data.blds) || [];
    const regs = bl.filter(b => !b.skip && !b.gone && !b.same && !(b.hid && houseById(b.hid)));
    const apts = (D().houses || []).filter(h => h && h.type === 'apt' && h.lat != null);
    const out = [], usedB = new Set();
    regs.forEach(b => {
      const nb = norm(b.name); if (!nb) return;
      const ms = apts.filter(h => sameName(nb, h)).map(h => ({ h, m: hasPos(b) ? dist(b.lat, b.lng, h.lat, h.lng) : Infinity }));
      const near = ms.filter(x => x.m <= 100);
      if (near.length === 1) { out.push({ k: 'bm', b, h: near[0].h, m: near[0].m, sure: true }); usedB.add(b.id); }
      else if (!hasPos(b) && ms.length === 1) { out.push({ k: 'bm', b, h: ms[0].h, m: Infinity, sure: false }); usedB.add(b.id); }
    });
    for (let i = 0; i < regs.length; i++) for (let j = i + 1; j < regs.length; j++) {
      const a = regs[i], c = regs[j];
      if (usedB.has(a.id) || usedB.has(c.id) || a.src === c.src && a.k === c.k) continue;
      if (!norm(a.name) || norm(a.name) !== norm(c.name)) continue;
      const near = hasPos(a) && hasPos(c) && dist(a.lat, a.lng, c.lat, c.lng) <= 100;
      const sameAddr = norm(a.addr) && norm(a.addr) === norm(c.addr);
      if (!near && !sameAddr) continue;
      const [p, q] = hasPos(c) && !hasPos(a) ? [c, a] : [a, c]; // 位置の分かるほうを、もとの行に
      out.push({ k: 'bb', b: p, b2: q, sure: true });
      usedB.add(a.id); usedB.add(c.id);
    }
    return out;
  }

  /* 一覧にもどる：下から出ている画面を閉じ、「集合住宅」のタブを出して描き直す（st.restore があれば、その所へ） */
  function render() {
    hlOff(); // 一覧にもどったら、開いていた建物の印は消す
    if (!onTab() || sheetUp()) { goTab(); return; }
    draw(); restoreTop();
  }
  /* まとめて結ぶ・外すの数（「そのほか」の画面で使う） */
  function bulk() {
    const blds = (st.data && st.data.blds) || [];
    // 結ぶ相手のいない建物：まだ と、家がない（結んだ家が消えた。家を消したあとの「外す」が途中で止まったときなど）
    const wait = blds.filter(b => (stOf(b) === 'wait' || stOf(b) === 'lost') && !b.same);
    const nLost = wait.filter(b => stOf(b) === 'lost').length;
    const tmpB = blds.filter(b => stOf(b) === 'tmp');
    const sure = wait.map(b => ({ b, h: sureMatch(b) })).filter(x => x.h);
    return { wait, nLost, tmpB, sure };
  }
  // 一覧の中身を決めるもの（外の一覧・家の索引 HID は app.js の buildIndex で作り直される・タグ）
  const sigNow = () => [st.raw, typeof HID !== 'undefined' ? HID : null, (D().settings || {}).htags];
  /* 「集合住宅」のタブの中身（#adAptPane） */
  function draw() {
    const P = PANE(); if (!P) return;
    st.sig = sigNow();
    const d = st.data;
    if (!d) { P.innerHTML = '<h2 class="sec">集合住宅</h2><p class="hint">読み込めませんでした。少しして、もう一度「集合住宅」を押してください。</p>'; return; }
    const rows = uniRows();
    const cnt = { all: 0, map: 0, reg: 0, tmp: 0, ext: 0, te: 0, skip: 0, gone: 0 };
    const nKara = rows.filter(karaRow).length;
    rows.forEach(r => Object.keys(cnt).forEach(t => { if (rowIn(r, t)) cnt[t]++; }));
    const prs = pairsOf();
    /* タブと条件は、次にアプリを開いたときも同じにする（さがす言葉は残さない）。
       残したタブ・条件が今は無い（仮が0棟・やめた一覧 など）ときは「全部」「条件なし」にもどす */
    if (st.utab == null) { st.utab = lsGet(TAB_LS) || 'all'; st.cond = lsGet(COND_LS) || ''; }
    const tabOk = { all: 1, map: 1, reg: 1, ext: 1, tmp: cnt.tmp, te: cnt.te, skip: cnt.skip, gone: cnt.gone };
    if (!tabOk[st.utab]) st.utab = 'all';
    if (st.cond && !condOpts().some(([v]) => v === st.cond)) st.cond = '';
    lsSet(TAB_LS, st.utab); lsSet(COND_LS, st.cond || '');
    st.tagF = tagF().filter(x => x === '-' || tagList().some(y => y.id === x));
    lsSet(TAGF_LS, st.tagF.join(','));
    const tf = st.tagF;
    const tab = (k, t) => `<button type="button" data-gbt="${k}" class="${st.utab === k ? 'on' : ''}">${t}</button>`;
    P.innerHTML = `
      <div class="gb-head"><h2 class="sec">集合住宅</h2><span class="gb-cnt">${cnt.map}棟が地図に・${cnt.reg}棟がまだ</span></div>
      <div class="gb-acts"><button type="button" class="btn small" id="gbAdd">＋ 登録</button><button type="button" class="btn small${st.sel ? ' primary' : ''}" id="gbSelOn">${st.sel ? '選ぶのをやめる' : '選んで直す'}</button><button type="button" class="btn small" id="gbMore">⋯ そのほか</button></div>
      <p class="notice" id="gbProg"${st.prog ? '' : ' hidden'}>${esc(st.prog || '')}</p>
      ${prs.length ? `<button type="button" class="btn primary block" id="gbPairs">同じらしい組をまとめる（${prs.length}組）</button>` : ''}
      <input type="search" id="gbQ" value="${esc(st.q)}" placeholder="名前・住所・区域番号でさがす" aria-label="集合住宅をさがす" style="width:100%;min-height:50px;border-radius:12px;border:2px solid var(--ink2);padding:0 12px;font-size:17px;margin:4px 0 2px">
      <div class="gb-tabs">${tab('all', `全部 ${cnt.all}`)}${tab('map', `地図にある ${cnt.map}`)}${tab('reg', `地図にまだ無い ${cnt.reg}`)}${cnt.tmp ? tab('tmp', `仮 ${cnt.tmp}`) : ''}${tab('ext', `外の一覧から ${cnt.ext}`)}${cnt.te ? tab('te', `手で登録 ${cnt.te}`) : ''}${cnt.skip ? tab('skip', `取り込まない ${cnt.skip}`) : ''}${cnt.gone ? tab('gone', `一覧にない ${cnt.gone}`) : ''}</div>
      ${tagList().length ? `<div class="gb-tagf"><b>タグ</b><div class="tgpick"><button type="button" class="tgchip" data-gbtf="" aria-pressed="${!tf.length}"><span>すべて</span></button>${tagList().map(x => `<button type="button" class="tgchip" data-gbtf="${esc(x.id)}" aria-pressed="${tf.includes(x.id)}">${tagSvg()}<span>${esc(x.name)}</span></button>`).join('')}<button type="button" class="tgchip" data-gbtf="-" aria-pressed="${tf.includes('-')}"><span>どれにも入っていない</span></button></div><button type="button" class="gb-taglink" id="gbTagAdm">タグを作る・直す ›</button></div>` : ''}
      ${nKara ? `<label class="check" style="margin:2px 0 6px"><input type="checkbox" id="gbKara"${showKara() ? ' checked' : ''}>空の集も出す（${nKara}件。名前も部屋も無く、外の一覧とも結んでいない集）</label>` : ''}
      <div class="row" style="align-items:center;margin:0 0 8px;gap:8px"><select id="gbOrder" aria-label="並び" style="flex:1;min-height:48px;border-radius:12px;border:2px solid var(--line);padding:0 10px;font-size:16px;background:#fff">${[['name', '並び：名前の順'], ['near', '並び：位置の近い順（となりの行が近い）'], ['terr', '並び：区域番号の順（区域の中は近い順）']].map(([v, t]) => `<option value="${v}"${orderOf() === v ? ' selected' : ''}>${t}</option>`).join('')}</select>${orderOf() !== 'name' ? `<button type="button" class="btn small" id="gbReorder">${orderOf() === 'near' ? '地図の真ん中から<br>並べ直す' : '並べ直す'}</button>` : ''}</div>
      ${orderOf() === 'near' ? '<p class="hint" style="margin:0 0 8px">地図の真ん中に近い建物から始めて、近い建物を順につないでいます。結んでも順は変わりません。ほかの所から始めるときは、地図を動かしてから「並べ直す」を押してください。位置の分からない建物は最後です。</p>' : orderOf() === 'terr' ? '<p class="hint" style="margin:0 0 8px">区域番号の順です。区域の中は、はしの建物から近い順につないでいます。まだ地図に無い建物は、位置（リンクのピン・住所から調べた位置・手で直した位置）がどの区域の線の中かで決めています。結んでも順は変わりません。区域の線を直したあとは「並べ直す」を押してください。</p>' : ''}
      <select id="gbCond" aria-label="条件でしぼる" style="width:100%;min-height:48px;border-radius:12px;border:2px solid var(--line);padding:0 10px;font-size:16px;margin:0 0 8px;background:#fff">${condOpts().map(([v, t]) => `<option value="${esc(v)}"${(st.cond || '') === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
      <div id="gbSelBar">${selBar()}</div>
      <div id="gbRows">${listRows()}</div>`;
    const S = P;
    $$('[data-gbt]', S).forEach(x => x.onclick = () => { st.utab = x.dataset.gbt; st.restore = listTop(); render(); });
    $$('[data-gbtf]', S).forEach(x => x.onclick = () => {
      const v = x.dataset.gbtf;
      st.tagF = !v ? [] : v === '-' ? (tf.includes('-') ? [] : ['-']) : tagToggle(tf.filter(y => y !== '-'), v);
      lsSet(TAGF_LS, st.tagF.join(',')); st.restore = listTop(); render();
    });
    if ($('#gbTagAdm')) $('#gbTagAdm').onclick = () => { if (window.openTagAdmin) window.openTagAdmin(); }; // 「編集」の「建物のタグ」へのちかみち
    bindRows();
    const reRows = () => { const el = $('#gbRows'); if (el) { el.innerHTML = listRows(); bindRows(); } const sb = $('#gbSelBar'); if (sb) { sb.innerHTML = selBar(); bindSel(); } };
    bindSearch($('#gbQ'), v => { st.q = v; reRows(); });
    $('#gbCond').onchange = e => { st.cond = e.target.value; lsSet(COND_LS, st.cond); reRows(); };
    $('#gbOrder').onchange = e => { lsSet(ORDER_LS, e.target.value); st.rank = null; st.restore = listTop(); e.target.blur(); render(); };
    if ($('#gbReorder')) $('#gbReorder').onclick = () => { st.rank = null; st.restore = listTop(); render(); toast(orderOf() === 'near' ? '地図の真ん中から並べ直しました' : '並べ直しました'); };
    if ($('#gbKara')) $('#gbKara').onchange = e => { lsSet(KARA_LS, e.target.checked ? '1' : '0'); st.restore = listTop(); e.target.blur(); render(); };
    $('#gbSelOn').onclick = () => { st.sel = st.sel ? null : new Set(); st.restore = listTop(); render(); };
    bindSel();
    $('#gbAdd').onclick = () => { st.back = listTop(); regForm(null); };
    $('#gbMore').onclick = () => { st.back = listTop(); openMore(); };
    if ($('#gbPairs')) $('#gbPairs').onclick = () => { st.back = listTop(); confirmPairs(prs); };
  }

  /* 「⋯ そのほか」：めったに使わないもの（まとめて結ぶ・外す、外の一覧の取り込みの鍵・届いた一覧）。一覧の説明もここに */
  function openMore() {
    const d = st.data; if (!d) return;
    const { wait, nLost, tmpB, sure } = bulk();
    gbSheet(headHtml(null, '集合住宅：そのほか', '') + `
      <div id="gbMoreSheet"></div>
      <p class="hint">地図の集合住宅と、外の一覧（スプレッドシート）から届いた建物の一覧です。外の一覧の建物を地図の集合住宅に<b>結ぶ</b>と1行にまとまり、次の取り込みから記録が入ります。一軒家は載せません。</p>
      <h3 class="sub">まとめて結ぶ・外す</h3>
      ${sure.length ? `<button type="button" class="btn block" id="gbSure">候補が1つの建物をまとめて結ぶ（${sure.length}棟）</button>` : ''}
      ${wait.length ? `<button type="button" class="btn block" id="gbKari">まだ${nLost ? '・家がない' : ''}の ${wait.length}棟を全部、仮で結ぶ</button>` : ''}
      ${tmpB.length ? `<button type="button" class="btn block" id="gbKariOff">仮 ${tmpB.length}棟をまとめて外す</button>` : ''}
      ${!sure.length && !wait.length && !tmpB.length ? '<p class="hint">ありません</p>' : ''}
      <h3 class="sub">外の一覧の取り込み（鍵・届いた一覧）</h3>
      <p class="gb-src">取り込みの鍵：${d.key && d.key.has ? `あり（${esc(day(d.key.at))} に作成）` : 'まだありません'}</p>
      <div class="row"><button type="button" class="btn small" id="gbKey">${d.key && d.key.has ? '作り直す' : '鍵を作る'}</button>${d.key && d.key.has ? '<button type="button" class="btn small" id="gbKeyDel">止める</button>' : ''}</div>
      ${(d.srcs || []).length ? d.srcs.slice().sort((a, b) => String(a.label).localeCompare(String(b.label), 'ja')).map(x => `<div class="row" style="align-items:center;justify-content:space-between;margin:4px 0"><span class="gb-src">${esc(x.label || x.src)}：${x.n}棟・${esc(day(x.at))}</span><button type="button" class="btn small" data-srcdel="${esc(x.src)}">やめる</button></div>`).join('') + '<p class="hint">取り込み用のスプレッドシートから外した一覧は、もう届かないので、ここで「やめる」を押すと、その一覧の建物と取り込んだ記録が消えます。</p>' : '<p class="hint">まだ一覧が届いていません。取り込み用のスプレッドシートで「今すぐ取り込む」をためしてください。</p>'}
      <button type="button" class="btn block" id="gbMoreBack">← 集合住宅の一覧にもどる</button>`);
    const S = $('#sheet');
    $$('[data-srcdel]', S).forEach(x => x.onclick = () => {
      const sc = x.dataset.srcdel, it = ((st.data && st.data.srcs) || []).find(y => y.src === sc);
      srcDel(sc, (it && it.label) || sc);
    });
    $('#gbKey').onclick = makeKey;
    if ($('#gbKeyDel')) $('#gbKeyDel').onclick = async () => {
      if (!await ask('取り込みの鍵を止めます。取り込み用のプログラムからは送れなくなります（入れた記録は残ります）。よろしいですか？', { ok: '止める' })) return;
      try { await api('gb_key_del', {}, { timeout: 30000 }); toast('鍵を止めました'); } catch (e) { toast('止められませんでした'); }
      await load(); redrawIfShown(); openMore();
    };
    if ($('#gbSure')) $('#gbSure').onclick = () => confirmSure(sure);
    if ($('#gbKari')) $('#gbKari').onclick = () => confirmKari(wait);
    if ($('#gbKariOff')) $('#gbKariOff').onclick = () => kariOff(tmpB);
    $('#gbMoreBack').onclick = () => { st.restore = st.back; render(); };
  }

  /* 一覧の行（タブ・条件・検索で しぼる。名前の順か、位置の近い順。多すぎるときは先頭だけ）。選ぶときは、行にチェックを出す */
  const rkey = r => (r.k === 'm' ? 'm:' + r.h.id : 'r:' + r.b.id);
  const shownRows = () => sortRows(uniRows().filter(r => rowIn(r, st.utab || 'all') && rowCond(r, st.cond || '') && rowTagOk(r) && rowHit(r, norm(st.q))));
  function listRows() {
    const shown = shownRows(), mode = orderOf(), near = mode !== 'name', byT = mode === 'terr';
    let prev = null, prevNo = null;
    const html = shown.slice(0, LIST_MAX).map(r => {
      // 区域番号の順のときは、区域が変わる所に見出し。まだ地図に無い建物の区域は、位置から決めたもの
      const tr = byT ? (st.rank && st.rank.terr.get(rkey(r))) || null : null, no = tr ? terrNo(tr.id) : '';
      let headT = '';
      if (byT && no !== prevNo) { headT = `<h3 class="sub gb-thead">${no ? `区域${esc(no)}` : '区域が分からない建物（位置が無い・区域の線の外）'}</h3>`; prevNo = no; prev = null; }
      // 近い順・区域番号の順のときは、上の行からの道のりの目安（まっすぐの長さ）を出す。大きくとんだ所が分かる
      const p = near ? rowPos(r) : null, gap = p && prev && !(byT && !no) ? Math.round(dist(prev.lat, prev.lng, p.lat, p.lng)) : null;
      if (p) prev = p;
      const guessT = tr && tr.guess ? `<small class="gb-gap">区域${esc(no)}（位置から${tr.rough ? '・位置がおおよそなので、ちがうことがあります' : ''}）</small>` : '';
      const gapT = gap == null ? '' : `<small class="gb-gap${gap >= 300 ? ' far' : ''}">↑ 上から ${gap >= 1000 ? (gap / 1000).toFixed(1) + 'km' : gap + 'm'}</small>`;
      const s = rowSt(r), cls = s === 'map' ? 'ok' : (s === 'wait' || s === 'lost' || s === 'tmp') ? 'wait' : '';
      let tx, open, tail;
      if (r.k === 'm') {
        const h = r.h, t = h.terrId && terrById(h.terrId);
        const links = r.links.map(b => `${esc(b.name)}（${esc(b.label || b.src)}${stOf(b) === 'tmp' ? '・仮' : ''}）`).join('、');
        tx = `<b>${esc(rowName(r))}${h.lock ? '　🔒' : ''}</b>
          <small>${t ? `区域${esc(t.no)}・` : ''}${h.type === 'apt' ? (isKara(h) ? '空の集' : `${(h.units || []).length}部屋`) : h.prov ? '仮の家' : '家'}</small>
          ${links ? `<small>外の一覧：${links}</small>` : ''}${gapT}${tagBadges(tagsOf(h))}`;
        open = `data-um="${esc(h.id)}"`;
        // 仮で結んだ建物がある集は、「地図」のかわりに その建物の「確認」（地図で一覧の位置と結んだ家を並べて見て、これでよい・位置を直す）
        const tb = r.links.find(x => stOf(x) === 'tmp'), bz = busyIds();
        tail = r.links.some(x => bz.has(String(x.id))) ? '<span class="gb-st wait">処理中</span>' : tb ? `<button type="button" class="btn small" data-gbck="${esc(tb.id)}" aria-label="「${esc(tb.name || '')}」を地図で確認する">確認</button>`
          : `<button type="button" class="btn small" data-uz="${esc(h.id)}">地図</button>`;
      } else {
        const b = r.b;
        tx = `<b>${esc(rowName(r))}${b.lock ? '　🔒' : ''}</b>
        <small>${esc(subOf(b))}</small>
        <small>${esc(b.addr || '')}${r.alias.length ? `　＋同じ建物：${r.alias.map(x => esc(x.label || x.src)).join('、')}` : ''}</small>${guessT}${near && !p ? '<small class="gb-gap">位置が分かりません</small>' : gapT}${tagBadges(rowTags(r))}`;
        open = `data-gb="${esc(b.id)}"`;
        // まだ・仮・家がない（移行中の建物）だけ、行から すぐ「位置を地図で直す」を開ける。結び終わった建物・地図の集は、建物の画面から
        tail = busyIds().has(String(b.id)) ? '<span class="gb-st wait">処理中</span>' : MOVING[rowSt(r)] ? `<button type="button" class="btn small" data-gbfx="${esc(b.id)}" aria-label="位置を地図で直す">位置</button>` : '';
      }
      const label = `<span class="gb-st ${cls}">${U_LABEL[s] || ''}</span>`;
      if (st.sel) {
        const k = rkey(r);
        return headT + `<label class="gb-row"><input type="checkbox" data-sk="${esc(k)}"${st.sel.has(k) ? ' checked' : ''} style="width:24px;height:24px;flex:none"><span class="tx">${tx}</span>${label}</label>`;
      }
      return headT + `<div class="gb-row"><button type="button" class="gb-open" ${open}><span class="tx">${tx}</span></button>${tail}${label}</div>`;
    }).join('');
    return (html || '<div class="empty">ありません</div>') + (shown.length > LIST_MAX ? `<p class="hint">ほかに ${shown.length - LIST_MAX}棟あります。${st.sel ? '「表示中を全部選ぶ」で、見えていない分も選べます。' : 'さがして しぼってください。'}</p>` : '');
  }
  function bindRows() {
    const S = PANE();
    $$('#gbRows [data-sk]', S).forEach(x => x.onchange = () => {
      if (!st.sel) return;
      if (x.checked) st.sel.add(x.dataset.sk); else st.sel.delete(x.dataset.sk);
      const sb = $('#gbSelBar'); if (sb) { sb.innerHTML = selBar(); bindSel(); }
    });
    $$('#gbRows [data-gb]', S).forEach(x => x.onclick = () => { st.back = listTop(); openBld(x.dataset.gb); });
    $$('#gbRows [data-um]', S).forEach(x => x.onclick = () => { st.back = listTop(); openHouse(houseById(x.dataset.um)); });
    $$('#gbRows [data-uz]', S).forEach(x => x.onclick = () => { st.back = listTop(); peekHouse(houseById(x.dataset.uz)); });
    $$('#gbRows [data-gbck]', S).forEach(x => x.onclick = () => {
      const b = (st.data.blds || []).find(y => y.id === x.dataset.gbck), h = b && b.hid && houseById(b.hid); if (!b) return;
      st.back = listTop();
      const toList = () => { st.restore = st.back; render(); };
      if (h) showOnMap(b, h, true); else fixPos(b, toList, toList, toList); // 一覧の「確認」から：結び始めたら一覧にもどる（返事は待たない。行は「処理中」）
    });
    $$('#gbRows [data-gbfx]', S).forEach(x => x.onclick = () => {
      const b = (st.data.blds || []).find(y => y.id === x.dataset.gbfx); if (!b) return;
      st.back = listTop();
      const toList = () => { st.restore = st.back; render(); };
      fixPos(b, toList, toList, toList); // 結び始めたら一覧にもどる（返事は待たない。行は「処理中」）
    });
  }

  /* ---------- 選んで、まとめて空にする・消す（区域係） ----------
     地図の集：空の集にもどす（場所と区域だけ残し、名前・部屋・記録を消す。仮の家を集合住宅にしたばかりのときと同じ形）・地図から消す
       どちらも、家を消すときと同じく、尊重は場所だけの尊重として残る。結んでいた外の一覧の建物は「まだ」にもどす
     外の一覧の建物：手で登録・一覧にない は消す。ほかは消しても次の取り込みでまた届くので「取り込まない」にする */
  function selPick() {
    if (!st.sel) return null;
    const rows = uniRows().filter(r => st.sel.has(rkey(r)));
    st.sel = new Set(rows.map(rkey)); // もう無い行は外す
    const ms = rows.filter(r => r.k === 'm');
    return {
      rows, ms,
      kara: ms.filter(r => !(isKara(r.h) && !r.links.length)), // もう空で、何も結んでいない集は、そのまま
      house: ms.filter(r => r.h.type === 'apt'), // ふつうの家の印にもどせる集
      del: rows.filter(r => r.k === 'r' && (isTe(r.b) || r.b.gone)),
      skip: rows.filter(r => r.k === 'r' && !isTe(r.b) && !r.b.gone && !r.b.skip),
    };
  }
  function selBar() {
    const p = selPick();
    if (!p) return '';
    const shown = shownRows(), n = shown.length, sk = new Set(shown.map(rkey));
    const hid = p.rows.filter(r => !sk.has(rkey(r))).length; // 選んだまま、今のしぼり方では見えていない行
    return `<div class="gb-more" style="padding:10px 12px">
      <div class="row"><button type="button" class="btn small" id="gbSelAll">表示中の ${n}件を全部選ぶ</button>${p.rows.length ? '<button type="button" class="btn small" id="gbSelNone">選んだのを外す</button>' : ''}</div>
      <div style="font-size:15px;margin:8px 0">選んだもの：<b>${p.rows.length}件</b>${p.rows.length ? `（地図の集 ${p.ms.length}・外の一覧 ${p.rows.length - p.ms.length}）` : '。行を押して選んでください'}${hid ? `<br><b>このうち ${hid}件は、今のしぼり方では下に出ていません。</b>` : ''}</div>
      ${p.rows.length && tagList().length ? (() => {
        const sel = tagList().some(x => x.id === st.selTag) ? st.selTag : tagList()[0].id;
        st.selTag = sel;
        const nOn = p.rows.filter(r => !rowTags(r).includes(sel)).length, nOff = p.rows.filter(r => rowTags(r).includes(sel)).length;
        return `<div class="gb-tagf"><b>タグ</b>${tagChips([sel], 'data-gbst')}
        <div class="row" style="gap:8px;margin-top:6px"><button type="button" class="btn primary small" id="gbTagOn" style="flex:1"${nOn ? '' : ' disabled'}>${nOn}件に付ける</button><button type="button" class="btn small" id="gbTagOff" style="flex:1"${nOff ? '' : ' disabled'}>${nOff}件から外す</button></div></div>`;
      })() : ''}
      ${p.kara.length ? `<button type="button" class="btn primary block gb-wrap" id="gbDoKara">地図の集 ${p.kara.length}件を<br>空の集にもどす</button>` : ''}
      ${p.house.length ? `<button type="button" class="btn block gb-wrap" id="gbDoHouse">地図の集 ${p.house.length}件を<br>ふつうの家の印にもどす</button>` : ''}
      ${p.ms.length ? `<button type="button" class="btn block gb-wrap" id="gbDoDelH">地図の集 ${p.ms.length}件を<br>地図から消す</button>` : ''}
      ${p.del.length ? `<button type="button" class="btn block gb-wrap" id="gbDoDelB">外の一覧の建物 ${p.del.length}件を<br>消す（手で登録・一覧にない）</button>` : ''}
      ${p.skip.length ? `<button type="button" class="btn block gb-wrap" id="gbDoSkip">外の一覧の建物 ${p.skip.length}件を<br>「取り込まない」にする</button>` : ''}
    </div>`;
  }
  function bindSel() {
    const re = () => { const el = $('#gbRows'); if (el) { el.innerHTML = listRows(); bindRows(); } const sb = $('#gbSelBar'); if (sb) { sb.innerHTML = selBar(); bindSel(); } };
    const on = (id, f) => { const el = $('#' + id); if (el) el.onclick = f; };
    on('gbSelAll', () => { shownRows().forEach(r => st.sel.add(rkey(r))); re(); });
    on('gbSelNone', () => { st.sel.clear(); re(); });
    $$('#gbSelBar [data-gbst]').forEach(x => x.onclick = () => { st.selTag = x.dataset.gbst; re(); });
    on('gbTagOn', () => selTag(st.selTag, true));
    on('gbTagOff', () => selTag(st.selTag, false));
    on('gbDoKara', () => selHouses(selPick().kara, true));
    on('gbDoDelH', () => selHouses(selPick().ms, false));
    on('gbDoHouse', () => selToHouse(selPick().house));
    on('gbDoDelB', () => selDelB(selPick().del));
    on('gbDoSkip', () => selSkip(selPick().skip));
  }
  /* 選んだ建物に、タグをまとめて付ける・外す。確かめてから。地図の集は1回の保存、外の一覧の建物は1回の送信（gb_tag） */
  async function selTag(id, on) {
    const p = selPick(); if (!p || !id) return;
    const rows = p.rows.filter(r => rowTags(r).includes(id) !== on);
    if (!rows.length) return;
    const ms = rows.filter(r => r.k === 'm'), bs = rows.filter(r => r.k === 'r');
    const nm = tagName(id);
    if (!await ask(`${rows.length}件${on ? 'に' : 'から'}タグ「${nm}」を${on ? '付けます' : '外します'}。よろしいですか？`, { title: on ? 'タグを付けますか？' : 'タグを外しますか？', body: `${rows.length}件${on ? 'に' : 'から'}タグ「${nm}」を${on ? '付けます' : '外します'}。`, ok: on ? '付ける' : '外す', danger: false })) return;
    if (bs.length) {
      let r = null;
      try { r = await api('gb_tag', { ids: bs.map(x => x.b.id), tag: id, on }, { timeout: 60000 }); } catch (e) { r = e; }
      if (!r || !r.ok) {
        toast(r && (r.code === 'unknown_action' || r.error === 'unknown_action') ? 'サーバーがまだ新しくなっていません。少し待って、開き直してください' : r && (r.code === 'busy' || r.error === 'busy') ? 'サーバーが前の操作を続けています。少し待って、もう一度' : 'できませんでした。もう一度ためしてください');
        return; // 地図の集も変えない（半分だけ変わらないように）
      }
      bs.forEach(x => { const a = Array.isArray(x.b.tg) ? x.b.tg : []; x.b.tg = on ? a.concat(id) : a.filter(y => y !== id); });
    }
    if (ms.length) commitIn(ms.map(x => x.h.id), `${ms.length}件${on ? 'に' : 'から'}タグ「${nm}」を${on ? '付けました' : '外しました'}`, () => {
      ms.forEach(x => { const h = houseById(x.h.id); if (h) h.tg = on ? tagToggle(tagsOf(h).filter(y => y !== id), id) : tagsOf(h).filter(y => y !== id); });
    });
    else toast(`${bs.length}件${on ? 'に' : 'から'}タグ「${nm}」を${on ? '付けました' : '外しました'}`);
    st.sel = new Set(); // 終わったら選んだのを外す（ほかの「まとめて」と同じ。しぼり方を変えて続けても、前に選んだ建物がまざらないように）
    st.restore = listTop(); render();
  }
  /* タグを消すときの片づけ（tags.js）：外の一覧の建物からタグを外す。読んでいなければ読む。数か null（できなかった） */
  async function tagDropB(id) {
    if (!st.data) { try { await load(true); } catch (e) { return null; } }
    const bs = ((st.data && st.data.blds) || []).filter(b => Array.isArray(b.tg) && b.tg.includes(id));
    if (!bs.length) return 0;
    let r = null;
    try { r = await api('gb_tag', { ids: bs.map(b => b.id), tag: id, on: false }, { timeout: 60000 }); } catch (e) { r = null; }
    if (!r || !r.ok) return null;
    bs.forEach(b => { b.tg = b.tg.filter(y => y !== id); });
    return bs.length;
  }
  /* 外の一覧の建物で、そのタグが付いている数（読んでいなければ null） */
  const tagCountB = id => (st.data ? (st.data.blds || []).filter(b => !b.hid && !b.gone && Array.isArray(b.tg) && b.tg.includes(id)).length : null);
  /* 一覧を、そのタグでしぼって開く（tags.js の「一覧で見る」） */
  function openWithTag(id) { st.tagF = [id]; lsSet(TAGF_LS, id); st.utab = 'all'; lsSet(TAB_LS, 'all'); open(); }

  /* 届いた一覧をやめる：取り込み用のスプレッドシートから外した一覧の、建物と取り込んだ記録を消す（地図の家は残す） */
  async function srcDel(src, label) {
    let n;
    try { n = (await api('gb_src_del', { src, dry: true }, { timeout: 120000 })).n; }
    catch (e) { toast(e && (e.code === 'unknown_action' || e.code === 'bad_request') ? 'サーバーがまだ新しくなっていません。少し待って、開き直してください' : 'できませんでした。もう一度ためしてください'); return; }
    if (!await ask(`外の一覧「${label}」をやめます。` +
      `この一覧の建物 ${n.blds}件を、集合住宅の一覧から消します。` +
      (n.linked ? `そのうち ${n.linked}件は地図の集と結んでいます。地図の集は残ります（一覧から置いた集は、条件「外の一覧から置いて、何も結んでいない集」で消せます）。` : '') +
      `この一覧から取り込んだ訪問の記録 ${n.vis}件も消します。アプリで入れた記録は残ります。` +
      `取り込み用のスプレッドシートの「一覧」シートからも外してください（外さないと、次の取り込みでまた入ります）。` +
      `先にスプレッドシートをバックアップします。よろしいですか？`, { ok: 'やめる' })) return;
    if (!await selBackup()) return;
    toast('消しています…（記録が多いと、1〜2分かかります）');
    try {
      const r = await api('gb_src_del', { src }, { timeout: 300000 });
      toast(`「${label}」をやめました（建物 ${r.n.blds}件・記録 ${r.n.vis}件を消しました）`);
    } catch (e) {
      toast(e && e.code === 'busy' ? 'サーバーが前の操作を続けています。少し待って、もう一度' : 'できませんでした（途中まで消えたかもしれません）。もう一度押すと、残りを消します');
    }
    await load(true);
    redrawIfShown();
  }
  /* まとめて直す前に、スプレッドシートを丸ごとバックアップする（サーバーは、1時間以内にバックアップがあれば作らない） */
  async function selBackup() {
    toast('先に、スプレッドシートをバックアップしています…');
    try { await api('gb_bk', {}, { timeout: 180000 }); return true; }
    catch (e) {
      return ask('スプレッドシートのバックアップを作れませんでした。このまま続けますか？（直したあとの「取り消す」は使えます）', { ok: '続ける' });
    }
  }
  /* 結んでいた外の一覧の建物を外す・もとにもどす（取り消したとき） */
  async function gbItems(items) {
    let bad = 0;
    for (let i = 0; i < items.length; i += 300) { // サーバーは 1回に 300件まで
      try { const r = await api('gb_link', { items: items.slice(i, i + 300) }, { timeout: 180000 }); bad += (r.bad || []).length; }
      catch (e) { bad += Math.min(300, items.length - i); }
    }
    return bad;
  }
  async function selHouses(list, kara) {
    if (!list.length) return;
    const hids = new Set(list.map(r => r.h.id));
    const vis = (D().visits || []).filter(v => hids.has(v.houseId)).length;
    const dnc = Object.keys(D().dnc || {}).filter(k => hids.has(String(k).split('|')[0])).length;
    const links = [];
    list.forEach(r => r.links.forEach(b => links.push({ id: b.id, hid: '', back: { id: b.id, hid: b.hid, tmp: !!b.tmp } })));
    const what = kara ? `地図の集 ${list.length}件を、空の集にもどします。地図の「集」の印は残り、名前・部屋・オートロック・メモが消えます。`
      : `地図の集 ${list.length}件を、地図から消します。`;
    if (!await ask(`${what}
その建物の訪問の記録 ${vis}件も消えます。${dnc ? `尊重などの印 ${dnc}件は、場所だけの尊重として残ります（訪問しないの印は消えます）。` : ''}${links.length ? `結んでいた外の一覧の建物 ${links.length}件は「まだ」にもどります。` : ''}
先にスプレッドシートをバックアップします。よろしいですか？`, { ok: kara ? '空にする' : '消す' })) return;
    if (!await selBackup()) return;
    const now = new Date().toISOString();
    commit(kara ? `${list.length}件を空の集にもどしました` : `${list.length}件を地図から消しました`, () => {
      const add = [];
      list.forEach(r => {
        const h = houseById(r.h.id); if (!h || !kara || h.lat == null) return;
        add.push({ id: 'h' + uid(), terrId: h.terrId || null, type: 'apt', lat: h.lat, lng: h.lng, label: '', units: [], createdAt: now, createdBy: me().id });
      });
      // まとめて消す（記録も一緒に消える。尊重は場所だけの尊重にする・家を消すときと同じ）。サーバーへも1回の保存で送る
      if (typeof deleteHousesData === 'function') deleteHousesData(list.map(r => r.h.id));
      else list.forEach(r => deleteHouseData(r.h.id));
      add.forEach(h => D().houses.push(h));
    }, () => { if (links.length) gbItems(links.map(x => x.back)).then(() => load(true)); });
    st.sel = new Set();
    if (links.length) {
      const bad = await gbItems(links.map(x => ({ id: x.id, hid: '' })));
      if (bad) toast(`外の一覧の建物 ${bad}件を外せませんでした。あとで一覧で確かめてください`);
    }
    await load(true);
    redrawIfShown();
  }
  /* 選んだ地図の集を、ふつうの家の印にもどす（自動で集になった・空の集など） */
  async function selToHouse(list) {
    if (!list.length) return;
    const hids = list.map(r => r.h.id);
    const nl = list.reduce((a, r) => a + r.links.length, 0);
    if (!await ask('', { title: `地図の集 ${list.length}件を、ふつうの家の印にもどしますか？`, body: aptToHouseText(hids) + (nl ? `結んでいた外の一覧の建物 ${nl}件は「まだ」にもどります。` : '') + '先にスプレッドシートをバックアップします。もどしたあとの「取り消す」で戻せます。', ok: '家の印にもどす', danger: true })) return;
    if (!await selBackup()) return;
    st.sel = new Set();
    await toHouses(hids);
    redrawIfShown();
  }
  /* 集を、ふつうの家の印にもどす。結んでいる外の一覧の建物は外す（結んだままだと、次の取り込みでまた集合住宅になる）。
     集合住宅の画面のボタン（app.js）からも使う（window.gaibuToHouses） */
  async function toHouses(hids) {
    const set = new Set(hids.map(String));
    if (!st.data) await load(true);
    const links = ((st.data && st.data.blds) || []).filter(b => b.hid && set.has(String(b.hid)) && !b.skip)
      .map(b => ({ id: b.id, back: { id: b.id, hid: b.hid, tmp: !!b.tmp } }));
    const n = hids.length;
    commit(n > 1 ? `${n}件を、ふつうの家の印にもどしました` : 'ふつうの家の印にもどしました', () => aptToHouseData(hids),
      () => { if (links.length) gbItems(links.map(x => x.back)).then(() => load(true)); });
    if (!st.data) { toast('外の一覧との結びつきを確かめられませんでした。集合住宅の一覧で、外の一覧の建物が結ばれていないか確かめてください'); return; }
    if (!links.length) return;
    links.forEach(x => setBld(x.id, '', false, false));
    const bad = await gbItems(links.map(x => ({ id: x.id, hid: '' })));
    if (bad) toast(`外の一覧の建物 ${bad}件を外せませんでした。あとで一覧で確かめてください`);
    await load(true);
  }
  window.gaibuToHouses = hids => toHouses(hids);
  async function selDelB(list) {
    if (!list.length) return;
    if (!await ask(`外の一覧の建物 ${list.length}件（手で登録・一覧にない）を、集合住宅の一覧から消します。地図の家はそのままです。元にはもどせません。よろしいですか？`, { ok: '消す' })) return;
    let bad = 0, one = false;
    const why = {}; // 消せなかった理由ごとの件数
    const note = (w, n) => { why[w] = (why[w] || 0) + n; };
    const ids = list.map(r => r.b.id);
    toast('消しています…');
    for (let i = 0; i < ids.length && !one; i += 500) { // まとめて送る（サーバーは 1回に 1000件まで）
      const part = ids.slice(i, i + 500);
      try {
        const r = await api('gb_del', { ids: part }, { timeout: 120000 });
        bad += (r.bad || []).length;
        (r.bad || []).forEach(id => note((r.why && r.why[id]) || 'bad_request', 1));
      } catch (e) {
        if (e && e.code === 'bad_request' && i === 0) { one = true; break; } // 古いサーバーは ids を知らない
        bad += part.length; note((e && e.code) || 'net', part.length);
      }
    }
    if (one) { // 古いサーバー：1件ずつ
      for (let i = 0; i < ids.length; i++) {
        if (i % 10 === 0) toast(`消しています… ${i}／${ids.length}`);
        try { await api('gb_del', { id: ids[i] }, { timeout: 30000 }); } catch (e) { bad++; note((e && e.code) || 'net', 1); }
      }
    }
    const WHY = {
      linked: '地図の家に結んだままです。家を消したばかりなら、その送信が届くまで少し待って、もう一度',
      busy: 'サーバーが前の操作を続けています。少し待って、もう一度',
      bad_request: 'もう無いか、消せない建物です（一覧にまだある取り込みの建物は「取り込まない」にします）',
    };
    const whyText = Object.keys(why).map(w => `${why[w]}件：${WHY[w] || '通信できませんでした。もう一度'}`).join('。');
    toast(bad ? `${list.length - bad}件を消しました。消せなかった ${whyText}` : `${list.length}件を消しました`);
    st.sel = new Set();
    await load(true); render();
  }
  async function selSkip(list) {
    if (!list.length) return;
    if (!await ask(`外の一覧の建物 ${list.length}件を「取り込まない」にします。その建物から入れた記録は、次の取り込みで消えます。外の一覧から消しても次の取り込みでまた届くので、消すのではなく「取り込まない」にします。よろしいですか？`, { ok: '取り込まない' })) return;
    const items = [];
    list.forEach(r => [r.b].concat(r.alias).forEach(b => items.push({ id: b.id, hid: '', skip: true })));
    const bad = await gbItems(items);
    toast(bad ? `${items.length - bad}件を取り込まないにしました（${bad}件はできませんでした）` : `${items.length}件を取り込まないにしました`);
    st.sel = new Set();
    await load(true); render();
  }

  /* 地図の集合住宅を開く：地図で「集」を押したときと同じ画面（部屋があれば部屋ごとに入れる画面、なければ建物の画面）。
     区域の確認は出さない（係が確かめるために開くので）。うしろの地図をその建物へ動かし、開いた画面に「集合住宅の一覧にもどる」を出す */
  function openHouse(h) {
    if (!h) return;
    st.on = Date.now(); // 一覧から地図へ：地図の上に「← 集合住宅の一覧」を出す
    st.from = { hid: h.id, at: Date.now() };
    if (h.lat != null && typeof map !== 'undefined') {
      try { showView('map'); map.setView([h.lat, h.lng], Math.max(map.getZoom(), 18)); } catch (e) { /* 地図は動かなくてもよい */ }
    }
    if (h.type === 'apt') { if ((h.units || []).length) openAptSeq(h.id); else openBuilding(h.id); }
    else openTarget(h.id, '', false);
    hlShow(h);
  }
  /* 一覧から開いた建物に、うしろの地図で印（点滅する輪と名前）を付ける。
     ・下の画面が低くて地図が見えるときは、見えている部分の真ん中へ寄せる
     ・下の画面を閉じたら、建物を地図の真ん中にもどす。印は、地図をさわる・ほかの建物を開く・一覧にもどる・HL_MS たつと消す */
  const HL_MS = 3 * 60000;
  let hl = null, hlObs = null, hlTimer = null, hlTap = null;
  function hlOff() {
    if (hl && typeof map !== 'undefined') { try { map.removeLayer(hl); } catch (e) { /* そのまま */ } }
    hl = null;
    if (hlObs) { hlObs.disconnect(); hlObs = null; }
    clearTimeout(hlTimer); hlTimer = null;
    if (hlTap && typeof map !== 'undefined') { try { map.off('click', hlTap); } catch (e) { /* そのまま */ } }
    hlTap = null;
  }
  function hlShow(h) {
    hlOff();
    if (!h || h.lat == null || typeof L === 'undefined' || typeof map === 'undefined') return;
    const name = h.label || (h.type === 'apt' ? '名前のない集合住宅' : '名前のない家');
    hl = L.layerGroup([
      L.circleMarker([h.lat, h.lng], { radius: 28, color: '#E8590C', weight: 7, fill: false, className: 'gb-hl', interactive: false }),
      L.circleMarker([h.lat, h.lng], { radius: 28, opacity: 0, fillOpacity: 0, interactive: false })
        .bindTooltip(esc(name), { permanent: true, direction: 'top', offset: [0, -26], className: 'gb-pin-h', opacity: 1 }),
    ]).addTo(map);
    const fit = () => {
      try {
        const sheet = document.getElementById('sheet'), mel = document.getElementById('map');
        if (!sheet || !mel || !hl) return;
        map.invalidateSize();
        const mr = mel.getBoundingClientRect();
        const top = sheet.hidden ? mr.bottom : Math.min(mr.bottom, sheet.getBoundingClientRect().top);
        if (top - mr.top < 160) return; // 下の画面で地図がほとんど見えないときは、閉じたときのために真ん中のまま
        const want = (top - mr.top) / 2; // 見えている部分の真ん中
        const at = map.latLngToContainerPoint([h.lat, h.lng]);
        map.panBy([0, Math.round(at.y - want)], { animate: false });
      } catch (e) { /* 寄せられなくても、印は出ている */ }
    };
    setTimeout(fit, 350); // 下の画面が出そろってから
    const sheet = document.getElementById('sheet');
    if (sheet && typeof MutationObserver !== 'undefined') {
      hlObs = new MutationObserver(() => {
        if (!sheet.hidden || !hl) return;
        hlObs.disconnect(); hlObs = null;
        try { map.invalidateSize(); map.panTo([h.lat, h.lng]); } catch (e) { /* そのまま */ } // 閉じたら、建物を地図の真ん中に
        hlTap = () => hlOff();
        setTimeout(() => { if (hl && hlTap) map.on('click', hlTap); }, 400); // 閉じたときのタップで消えないように、少しあとから
      });
      hlObs.observe(sheet, { attributes: true, attributeFilter: ['hidden'] });
    }
    hlTimer = setTimeout(hlOff, HL_MS);
  }
  const FROM_MS = 30 * 60000; // 一覧から開いてこの時間のあいだは、その家の画面に「一覧にもどる」を出す
  const fromList = h => !!(st.from && st.from.hid === h.id && Date.now() - st.from.at < FROM_MS);

  /* 地図で見る（地図の集合住宅）：その建物に印をつけて寄せ、下に「建物を開く」「一覧へ」 */
  function peekHouse(h) {
    if (!h || typeof L === 'undefined' || typeof map === 'undefined' || h.lat == null) return;
    st.on = Date.now(); // 一覧から地図へ：地図の上に「← 集合住宅の一覧」を出す
    mapOff(); closeSheet(); showView('map');
    mapLayer = L.layerGroup();
    L.circleMarker([h.lat, h.lng], { radius: 20, color: '#1d3a5a', weight: 5, fillColor: '#5B8DEF', fillOpacity: .18 })
      .bindTooltip(esc(h.label || '名前のない集合住宅'), { permanent: true, direction: 'top', offset: [0, -14], className: 'gb-pin-h', opacity: 1 }).addTo(mapLayer);
    mapLayer.addTo(map);
    const go = () => { try { map.invalidateSize(); } catch (e) { /* そのまま */ } map.setView([h.lat, h.lng], 19); };
    setTimeout(go, 200); setTimeout(go, 700);
    mapBar = document.createElement('div');
    mapBar.className = 'gb-mapbar';
    mapBar.innerHTML = `<button type="button" class="x" data-a="x" aria-label="閉じる">×</button>
      <p class="t"><b>${esc(h.label || '名前のない集合住宅')}</b></p>
      <div class="acts"><button type="button" class="btn primary" data-a="open">建物を開く</button><button type="button" class="btn" data-a="list">一覧へ</button></div>`;
    document.getElementById('map').parentElement.appendChild(mapBar);
    mapBar.onclick = e => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === 'x') { mapOff(); return; }
      if (a.dataset.a === 'open') { mapOff(); openHouse(h); return; }
      if (a.dataset.a === 'list') { mapOff(); st.restore = st.back; open(); }
    };
  }

  /* 同じらしい組をまとめる：チェックした組を結ぶ（地図のアパート）・同じ建物にする（地図にまだ無いものどうし） */
  function confirmPairs(list) {
    gbSheet(headHtml(null, '同じらしい組をまとめる', `${list.length}組`) + `
      <p class="hint">名前が同じで近い組です（地図の集合住宅の名前は、人が付けたものだけで比べます）。ちがう組はチェックを外してください。</p>
      <div class="gb-tabs" style="margin-bottom:4px">
        <label class="check"><input type="radio" name="gbFit" value="keep" checked>地図の建物の名前・部屋のまま</label>
        <label class="check"><input type="radio" name="gbFit" value="fit">一覧の名前・部屋に合わせる</label>
      </div>
      <div>${list.map((x, i) => `<label class="tk-del"><input type="checkbox" data-gbpr="${i}"${x.sure ? ' checked' : ''}><span class="tx">
        <b>${esc(x.b.name)}</b><small>${esc(x.b.label || x.b.src)}</small>
        <small>${x.k === 'bm' ? `＝ 地図の「${esc(x.h.label)}」${isFinite(x.m) ? `（${fmtM(x.m)}）` : '（位置が分からないので、名前だけで選びました）'}` : `＝ ${esc(x.b2.label || x.b2.src)} の「${esc(x.b2.name)}」（地図にまだ無いものどうし）`}</small></span></label>`).join('')}</div>
      <button type="button" class="btn primary block" id="gbPrGo">チェックした組をまとめる</button>
      <button type="button" class="btn block" id="gbPrBack">もどる</button>`);
    $('#gbPrBack').onclick = () => render();
    $('#gbPrGo').onclick = async () => {
      const on = [...$$('[data-gbpr]', $('#sheet'))].filter(c => c.checked).map(c => list[+c.dataset.gbpr]);
      if (!on.length) return;
      const fit = ($('input[name="gbFit"]:checked') || {}).value === 'fit';
      const bm = on.filter(x => x.k === 'bm'), bb = on.filter(x => x.k === 'bb');
      $('#gbPrGo').disabled = true;
      if (bb.length) {
        try {
          await api('gb_same', { items: bb.map(x => ({ id: x.b2.id, same: x.b.id })) }, { timeout: 60000 });
          bb.forEach(x => { x.b2.same = x.b.id; });
        } catch (e) { toast(e && e.code === 'unknown_action' ? 'サーバーがまだ新しくなっていません' : 'まとめられませんでした'); }
      }
      if (bm.length) await link(bm.map(x => fit ? { id: x.b.id, hid: x.h.id, apply: true } : { id: x.b.id, hid: x.h.id }), `${on.length}組をまとめました`);
      else { toast(`${on.length}組をまとめました`); await load(true); render(); }
    };
  }

  async function makeKey() {
    const had = st.data && st.data.key && st.data.key.has;
    if (had && !await ask('鍵を作り直すと、今の鍵は使えなくなります。取り込み用のプログラムの鍵も入れ直してください。よろしいですか？', { ok: '作り直す' })) return;
    let key = '';
    try { key = (await api('gb_key', {}, { timeout: 30000 })).key; } catch (e) { toast('鍵を作れませんでした'); return; }
    gbSheet(headHtml(null, '取り込みの鍵', '') + `
      <p>取り込み用のスプレッドシートの「拡張機能 → Apps Script → プロジェクトの設定 → スクリプト プロパティ」に、
        プロパティ <b>KUIKI_KEY</b>、値に下の鍵を入れてください。</p>
      <div class="gb-key" id="gbKeyTxt">${esc(key)}</div>
      <div class="row"><button type="button" class="btn small" id="gbCopy">コピー</button></div>
      <div class="notice warn">この鍵は、この画面を閉じると二度と表示されません。チャット・メール・ファイルには貼らないでください。なくしたときは作り直します。</div>
      <button type="button" class="btn block" id="gbBack">もどる</button>`);
    $('#gbCopy').onclick = async () => { try { await navigator.clipboard.writeText(key); toast('コピーしました'); } catch (e) { toast('コピーできませんでした。長押しで選んでください'); } };
    $('#gbBack').onclick = async () => { key = ''; await load(); redrawIfShown(); openMore(); };
  }

  function confirmSure(list) {
    gbSheet(headHtml(null, 'まとめて結ぶ', `${list.length}棟`) + `
      <p class="hint">名前が同じか、すぐ近くにアパートが1つだけある建物です。ちがうものはチェックを外してください。</p>
      <div>${list.map((x, i) => `<label class="tk-del"><input type="checkbox" data-gbs="${i}" checked><span class="tx"><b>${esc(x.b.name)}</b>
        <small>→ ${esc(x.h.label || '名前のない家')}${hasPos(x.b) ? `（${Math.round(dist(x.b.lat, x.b.lng, x.h.lat, x.h.lng))}m）` : ''}${x.h.type !== 'apt' ? '・家（アパートになります）' : ''}</small></span></label>`).join('')}</div>
      <button type="button" class="btn primary block" id="gbSureGo">チェックした建物を結ぶ</button>
      <button type="button" class="btn block" id="gbSureBack">もどる</button>`);
    $('#gbSureBack').onclick = () => render();
    $('#gbSureGo').onclick = async () => {
      const items = [...$$('[data-gbs]', $('#sheet'))].filter(c => c.checked).map(c => list[+c.dataset.gbs]).map(x => ({ id: x.b.id, hid: x.h.id }));
      if (!items.length) return;
      await link(items, `${items.length}棟を結びました。次の取り込みで記録が入ります`);
    };
  }

  async function confirmKari(list) {
    gbSheet(headHtml(null, '全部、仮で結ぶ', `${list.length}棟`) + '<p class="notice" id="gbProg">住所から位置を調べています…</p><p class="hint">調べ終わると、結ぶ建物の数が出ます。</p>');
    await chibanPass().catch(() => 0);
    list = list.map(b => (st.data.blds || []).find(x => x.id === b.id) || b);
    const plan = kariPlan(list), go = plan.filter(x => x.how === 'apt' || x.how === 'prov' || x.how === 'hand' || x.how === 'make');
    const n = { apt: 0, prov: 0, hand: 0, make: 0, nopos: 0, busy: 0 };
    plan.forEach(x => { n[x.how]++; });
    gbSheet(headHtml(null, '全部、仮で結ぶ', `${list.length}棟`) + `
      <p>まだ結んでいない建物（結んだ家が消えた「家がない」の建物も）を、まとめて仮で結びます。次の取り込みで、地図に記録が出ます。</p>
      <ul>
        <li>近く（${KARI_APT_M}m 以内）のアパートに結ぶ：<b>${n.apt}棟</b>（名前が同じものを先に）</li>
        <li>近く（${KARI_PROV_M}m 以内）の仮の家に結ぶ（アパートになります）：<b>${n.prov}棟</b></li>
        ${n.hand ? `<li>地図で置いた位置のすぐそば（${HAND_NEAR_M}m 以内）の家に結ぶ（アパートになります）：<b>${n.hand}棟</b></li>` : ''}
        <li>建物の場所に新しいアパートを置いて結ぶ：<b>${n.make}棟</b></li>
        ${n.busy ? `<li>近くの家に、もうほかの一覧の建物が結ばれているので、まだ のまま：<b>${n.busy}棟</b></li>` : ''}
        ${n.nopos ? `<li>位置が分からない・あやしいので、まだ のまま：<b>${n.nopos}棟</b>（「位置を地図で直す」で置けます）</li>` : ''}
      </ul>
      <p class="hint">1つの家には1棟だけ結びます。あとで「仮」のタブで1棟ずつ確かめ、「これでよい」か、ほかの家に結び直してください。結び直すと、記録もそちらに移ります。ふつうの家（戸建て）は、アパートに変えません。</p>
      <button type="button" class="btn primary block" id="gbKariGo"${go.length ? '' : ' disabled'}>${go.length}棟を仮で結ぶ</button>
      <button type="button" class="btn block" id="gbKariBack">もどる</button>`);
    $('#gbKariBack').onclick = () => render();
    $('#gbKariGo').onclick = async () => {
      $('#gbKariGo').disabled = true;
      const items = go.map(x => x.h ? { id: x.b.id, hid: x.h.id, tmp: true }
        : { id: x.b.id, make: true, tmp: true, terrId: typeof terrOf === 'function' ? terrOf(x.b.lat, x.b.lng) : null });
      let ok = 0, bad = 0, made = 0, applied = 0;
      for (let i = 0; i < items.length; i += 100) {
        toast(`仮で結んでいます… ${i}／${items.length}（終わるまで、アプリを閉じずにお待ちください）`);
        const part = items.slice(i, i + 100);
        try {
          const r = await api('gb_link', { items: part }, { timeout: 120000 });
          ok += r.n || 0; bad += (r.bad || []).length; made += (r.made || []).length; applied += r.applied || 0;
          const bs = new Set((r.bad || []).map(String)), md = r.madeIds || {};
          part.forEach(it => { if (!bs.has(String(it.id))) setBld(it.id, it.make ? md[it.id] : it.hid, true, false); }); // 画面の中で書きかえる
        } catch (e) { bad += part.length; }
      }
      if (made || applied) { try { await pullNow(); } catch (e) { /* 次の読み込みで入る */ } } // 新しく置いた集・入れた部屋を1回だけ読みにいく
      toast(`${ok}棟を仮で結びました${bad ? `（${bad}棟は結べませんでした）` : ''}。次の取り込みで記録が入ります`);
      st.utab = 'tmp';
      if (bad) await load(); else prep(); // うまくいかなかった分があるときだけ、一覧を読み直す
      await linkAliases(); render();
    };
  }

  /* 仮で結んだ建物を、まとめて外す（まだ にもどす）。その建物から入れた記録は、次の取り込みで消える */
  async function kariOff(list) {
    if (!list.length) return;
    if (!await ask(`仮で結んだ ${list.length}棟を、まとめて外します（まだ にもどします）。その建物から入れた記録は、次の取り込みで消えます。「これでよい」を押した建物はそのままです。よろしいですか？`, { ok: '外す' })) return;
    list.forEach(b => Object.assign(b, { hid: '', tmp: false }));
    st.utab = 'reg'; render();
    let bad = 0;
    for (let i = 0; i < list.length; i += 100) {
      toast(`外しています… ${i}／${list.length}（終わるまで、アプリを閉じずにお待ちください）`);
      try { const r = await api('gb_link', { items: list.slice(i, i + 100).map(b => ({ id: b.id, hid: '' })) }, { timeout: 120000 }); bad += (r.bad || []).length; }
      catch (e) { bad += Math.min(100, list.length - i); }
    }
    toast(bad ? `${list.length - bad}棟を外しました（${bad}棟は外せませんでした）` : `${list.length}棟を外しました。記録は次の取り込みで消えます`);
    refresh();
  }

  /* 同じ建物とまとめた行（same）を、相手が結んだ家に結ぶ（仮で結ぶのあとなど） */
  async function linkAliases() {
    const bl = (st.data && st.data.blds) || [];
    const items = bl.filter(x => x.same && !x.skip).map(x => ({ x, p: bl.find(y => y.id === x.same) }))
      .filter(o => o.p && o.p.hid && houseById(o.p.hid) && o.x.hid !== o.p.hid).map(o => ({ id: o.x.id, hid: o.p.hid, tmp: !!o.p.tmp }));
    if (!items.length) return;
    try {
      const r = await api('gb_link', { items }, { timeout: 60000 });
      const bs = new Set((r.bad || []).map(String));
      items.forEach(it => { if (!bs.has(String(it.id))) setBld(it.id, it.hid, it.tmp, false); }); // 一覧は読み直さない
      if (r.applied) { try { await pullNow(); } catch (e) { /* 次の読み込みで入る */ } }
    } catch (e) { /* 次にまた */ }
  }

  /* 一覧の建物の結びを、画面の中で書きかえる（結んだあとに一覧を丸ごと読み直さない。gb_list はサーバーで全部を組み立てるので重い） */
  function setBld(id, hid, tmp, skip) {
    const b = ((st.data && st.data.blds) || []).find(x => x.id === id);
    if (b) Object.assign(b, { hid: skip ? '' : (hid || ''), skip: !!skip, tmp: !!(tmp && hid && !skip) });
  }
  /* ---------- 結んでいるあいだの帯：終わるまで消えない。終わったら緑になる ----------
     サーバーは、届いた結びを、画面を閉じても最後までする。閉じたときのために、送ったものを端末に残し（PEND）、
     次に一覧を読んだとき（アプリを開いて少しあと）に、終わったかを確かめて知らせる */
  const PEND = 'gbPend', PEND_WAIT = 5 * 60000; // 5分たっても結べていなければ、届かなかったとみなす
  const pendGet = () => { try { const a = JSON.parse(lsGet(PEND) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const pendSet = a => { if (a.length) lsSet(PEND, JSON.stringify(a)); else { try { localStorage.removeItem(nsKey(PEND)); } catch (e) { /* そのまま */ } } };
  const pendDel = key => pendSet(pendGet().filter(p => p.key !== key));
  let busyEl = null, busyTimer = null, busyHide = null;
  /* 上の小さな帯。指は下へ通す（帯の下の × やボタンをそのまま押せる）。結んでいるあいだは1行だけ。終わった・だめだったは、読み終わるころに消える */
  function busyBar(state, text) {
    clearInterval(busyTimer); busyTimer = null; clearTimeout(busyHide); busyHide = null;
    if (!busyEl) {
      busyEl = document.createElement('div');
      busyEl.setAttribute('role', 'status'); busyEl.setAttribute('aria-live', 'polite');
      busyEl.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:calc(6px + env(safe-area-inset-top));z-index:4650;max-width:min(560px,calc(100% - 16px));box-sizing:border-box;border-radius:20px;padding:6px 14px;font-size:15px;line-height:1.4;box-shadow:0 3px 10px #0004;pointer-events:none';
      document.body.appendChild(busyEl);
    }
    if (!state) { busyEl.hidden = true; return; }
    busyEl.hidden = false;
    const ok = state === 'ok', ng = state === 'ng', run = state === 'run';
    busyEl.style.background = ok ? '#1E7A3C' : ng ? '#9A2B1F' : 'var(--brand)';
    busyEl.style.color = '#fff';
    busyEl.style.whiteSpace = run ? 'nowrap' : 'normal';
    busyEl.style.overflow = 'hidden'; busyEl.style.textOverflow = 'ellipsis';
    const t0 = Date.now();
    const paint = () => {
      busyEl.textContent = run
        ? `${Math.round((Date.now() - t0) / 1000)}秒 ${text}…（閉じても続きます）` // 長い名前で切れても、秒は見えるように先に
        : `${ok ? '✓ ' : ''}${text}`;
    };
    paint();
    if (run) busyTimer = setInterval(paint, 1000);
    else { // 読み終わるころに消す（1文字0.15秒の目安。緑は4〜10秒・赤は8〜20秒）
      const big = document.body.classList.contains('big') ? 1.4 : 1, n = String(text).length * 150 * big;
      busyHide = setTimeout(() => { if (busyEl) busyEl.hidden = true; }, ok ? Math.min(10000, Math.max(4000, n)) : Math.min(20000, Math.max(8000, n)));
    }
  }
  /* 前に送った結びが、終わったかを確かめる（一覧 st.data を読んだあと） */
  let pendBusy = false;
  const inflight = new Set(); // この画面で、いま返事を待っている結び（ここでは確かめない）
  /* いまサーバーで結んでいる最中の建物（一覧では「処理中」にし、次の仮にも選ばない） */
  const busyIds = () => new Set(pendGet().filter(p => inflight.has(p.key)).map(p => String(p.id)));
  /* 一覧を開いていれば、行だけを描き直す（結び終わったとき「処理中」を外す） */
  function reRowsIfOpen() {
    const el = $('#gbRows'), v = SCR();
    if (!el || !v || !onTab()) return;
    const top = v.scrollTop;
    el.innerHTML = listRows(); bindRows(); v.scrollTop = top;
    const sb = $('#gbSelBar'); if (sb) { sb.innerHTML = selBar(); bindSel(); }
  }
  async function pendCheck() {
    const ps = pendGet().filter(p => !inflight.has(p.key));
    if (!ps.length || !st.data || pendBusy) return;
    pendBusy = true;
    try {
      const bl = st.data.blds || [], done = [], fail = [];
      let wait = false;
      ps.forEach(p => {
        const b = bl.find(x => x.id === p.id);
        if (b && (p.make ? !!b.hid : b.hid === p.hid)) done.push(Object.assign({ nid: b.hid }, p));
        else if (Date.now() - p.at > PEND_WAIT || !b) fail.push(p);
        else wait = true;
      });
      if (!done.length && !fail.length) { if (wait) setTimeout(() => load(true).then(pendCheck), 60000); return; }
      const gone = new Set(done.concat(fail).map(p => p.key));
      pendSet(pendGet().filter(p => !gone.has(p.key)));
      if (done.length) { try { await pullNow(); } catch (e) { /* 次の読み込みで入る */ } }
      const nm = a => a.map(p => `「${p.name}」`).join('');
      const ngT = fail.length ? `${nm(fail)}は、結べていませんでした。もう一度選んでください` : '';
      if (done.length) busyBar(fail.length ? 'ng' : 'ok', `前に選んだ${nm(done)}は、結び終わっていました。${ngT}`);
      else busyBar('ng', `前に選んだ${ngT}`);
      for (const p of done) if (p.was) { try { await dropOld(p.was, p.id, p.nid, 'plan' in p ? p.plan : undefined); } catch (e) { /* そのまま */ } }
      if (wait) setTimeout(() => load(true).then(pendCheck), 60000);
    } finally { pendBusy = false; }
  }
  /* 新しく置いた家が手元に届くまで、少し待って読み直す（最大5回・約8秒）。
     送信中・未送信の変更があると、app.js の読み込み（refresh）は何もせずに終わるので、1回では届かないことがある。
     届いたら地図の印を描き直す */
  async function waitHouses(ids) {
    const miss = () => ids.filter(id => id && !houseById(id));
    for (let i = 0; i < 5 && miss().length; i++) {
      await new Promise(r => setTimeout(r, 1600));
      try { await pullNow(); } catch (e) { /* 次をためす */ }
    }
    try { if (typeof renderHouses === 'function') renderHouses(); } catch (e) { /* そのまま */ }
    if (miss().length) { toast('新しく置いた「集」が、まだ地図に出ていません。少しすると出ます'); return; }
    // 区域をえらんでいると、地図にはその区域の家しか出ない。置いた「集」がその外なら、知らせて えらび直せるようにする
    const sel = typeof selTerrId === 'function' ? selTerrId() : null, h = houseById(ids[0]);
    if (!sel || !h || typeof houseInTerr !== 'function' || houseInTerr(h, sel) || typeof selectTerr !== 'function') return;
    const t = h.terrId ? terrById(h.terrId) : null;
    if (t) toast(`置いた「集」は区域${t.no}にあります。今えらんでいる区域の外なので、地図に出ていません`, null, { label: `区域${t.no}をえらぶ`, fn: () => selectTerr(t.id) });
    else toast('置いた「集」は、どの区域にも入っていません。今は区域をえらんでいるので、地図に出ていません', null, { label: '区域をえらぶのをやめる', fn: () => selectTerr(null) });
  }
  /* 結ぶ・外す。新しく置くとき以外は、手元の一覧をすぐ直して先へ進み、サーバーへはうしろで送る
     next：手元を直したあとにすること（なければ一覧の画面）。返事を待つあいだに係が画面を閉じたり移ったりしたときは、しない
     info.after：画面が変わっていてもすること（前の場所の印を消すか聞く など） */
  /* 仮を確定する前に：地図の家に、一覧とちがう名前がもう入っていれば聞く。
     返す：結ぶときに足すもの（{} か { nm: true }）・'un'（結びつきを外す）・null（やめる）。
     家の名前が空なら聞かない（サーバーが確定のときに一覧の名前を付ける） */
  async function okName(b) {
    const h = b && b.hid ? houseById(b.hid) : null, name = b ? (b.ed && b.ed.name ? b.ed.name : b.name) : '';
    if (!h || !h.label || !name || norm(h.label) === norm(name)) return {};
    const r = await ask('', { title: '家の名前が一覧とちがいます', body: `地図の家は「${h.label}」、一覧の建物は「${name}」です。確定すると、家の名前を一覧の名前に変えます。ちがう建物なら、結びつきを外してください。`,
      ok: '一覧の名前にして確定', cancel: '結びつきを外す', third: 'やめる', danger: false });
    return r === true ? { nm: true } : r === false ? 'un' : null;
  }

  async function link(items, msg, next, info) {
    const go = next || (() => { st.restore = st.back; render(); });
    // 同じ建物とまとめた行（same）も、一緒に結ぶ・外す。新しく置くときは、置いた家の id が分かってから
    const bl = (st.data && st.data.blds) || [], later = [];
    items = items.flatMap(it => {
      const al = bl.filter(x => x.same === it.id && x.id !== it.id);
      if (!al.length) return [it];
      if (it.make) { al.forEach(x => later.push({ from: it.id, id: x.id, tmp: !!it.tmp })); return [it]; }
      return [it].concat(al.map(x => Object.assign({}, it, { id: x.id, apply: false, nm: false })));
    });
    const setB = setBld;
    if (items.some(it => it.make || it.apply)) { // 新しく置く・家を一覧に合わせる：サーバーの返事を待って、家を読み直す
      const it0 = items[0], b0 = bl.find(x => x.id === it0.id) || {};
      const nm = (info && info.name) || b0.name || '一覧の建物';
      const pkey = `${it0.id}|${Date.now()}`;
      pendSet(pendGet().filter(p => p.id !== it0.id).concat([{ key: pkey, id: it0.id, hid: it0.hid || '', make: !!it0.make, name: nm, was: (info && info.was) || '', plan: info && info.was ? (info.plan || null) : undefined, at: Date.now() }]));
      inflight.add(pkey);
      busyBar('run', `「${nm}」を結んでいます`);
      const g0 = uiGen;
      // 返事を待たずに次の画面へ。このあとの next はしない（次の画面が地図を片づけずに開くと uiGen が変わらないので、moved では見分けられない）
      const started = !!(info && info.onStart);
      if (started) { try { info.onStart(); } catch (e) { /* そのまま */ } }
      let moved = false;
      try {
        const r = await api('gb_link', { items }, { timeout: 90000 });
        moved = uiGen !== g0;
        pendDel(pkey);
        const bad = new Set((r.bad || []).map(String)), md = r.madeIds || {};
        items.forEach(it => { if (!bad.has(String(it.id))) setB(it.id, it.make ? md[it.id] : it.hid, it.tmp, it.skip); });
        if (later.length) { // 同じ建物とまとめた行を、新しく置いた家にも結ぶ（めったに無い）
          const more = later.filter(x => md[x.from]).map(x => ({ id: x.id, hid: md[x.from], tmp: x.tmp }));
          if (more.length) {
            try {
              const r2 = await api('gb_link', { items: more }, { timeout: 60000 });
              const bad2 = new Set((r2.bad || []).map(String));
              more.forEach(m => { if (!bad2.has(String(m.id))) setB(m.id, m.hid, m.tmp, false); });
            } catch (e) { /* 次に一覧を開いたとき、結び直せる */ }
          }
        }
        if (r.applied || (r.made && r.made.length)) { try { await pullNow(); } catch (e) { /* 次の読み込みで入る */ } } // 家（名前・部屋・新しく置いた家）を1回だけ読みにいく
        if (r.made && r.made.length) await waitHouses(r.made); // 新しく置いた「集」が地図に出るまで待つ
        if (bad.has(String(it0.id))) busyBar('ng', `「${nm}」は結べませんでした。もう一度選んでください`);
        else busyBar('ok', bad.size ? `${r.n}棟を結びました（${bad.size}棟は結べませんでした）` : `終わりました。${msg}`);
        prep();
      } catch (e) {
        moved = uiGen !== g0;
        // 返事が来なかっただけで、サーバーでは結べていることがある：一覧を読み直して確かめる
        busyBar('run', `「${nm}」が結べたか確かめています`);
        await load(true); // 一覧を読み直して本当の状態にもどす
        const b1 = ((st.data && st.data.blds) || []).find(x => x.id === it0.id);
        if (b1 && (it0.make ? !!b1.hid : b1.hid === it0.hid)) {
          pendDel(pkey);
          try { await pullNow(); } catch (e2) { /* 次の読み込みで入る */ }
          if (it0.make && b1.hid) await waitHouses([b1.hid]);
          busyBar('ok', `終わりました。${msg}`);
        } else if (e && e.code === 'busy') { pendDel(pkey); busyBar('ng', 'サーバーがほかの操作を続けていて、結べませんでした。少し待って、もう一度選んでください'); }
        else { busyBar('ng', `「${nm}」は、まだ結べていません。サーバーで続いていることがあるので、1分ごとに確かめて、終わったらお知らせします`); setTimeout(() => load(true).then(pendCheck), 60000); }
      }
      inflight.delete(pkey);
      moved = moved || uiGen !== g0;
      reRowsIfOpen(); // 一覧を開いていれば「処理中」を外す
      if (!moved && !started) await go();
      if (info && info.after) await info.after();
      return;
    }
    items.forEach(it => setB(it.id, it.hid, it.tmp, it.skip));
    toast(msg);
    go();
    api('gb_link', { items }, { timeout: 60000 })
      .then(r => {
        if (r.bad && r.bad.length) { toast(`${r.bad.length}棟は結べませんでした`); refresh(); }
        else if (r.applied) pullNow(); // サーバーが家に部屋を入れた：すぐ読みにいく（次の自動の読み込みを待たない）
      })
      .catch(() => { toast('結べませんでした。あとでもう一度ためしてください'); refresh(); });
  }

  /* ---------- 地図で見る：結んだ家（または候補）と、一覧の位置に印をつけ、下に戻るボタンを出す ---------- */
  let mapLayer = null, mapBar = null;
  function mapOff() {
    if (mapLayer || mapBar) uiGen++;
    if (mapLayer) { try { map.removeLayer(mapLayer); } catch (e) { /* もう無い */ } mapLayer = null; }
    if (mapBar) { mapBar.remove(); mapBar = null; }
    if (cross) { cross.remove(); cross = null; }
    paintSoon();
  }
  /* 続けて確かめる次の仮：いま確かめた建物（の結んだ家）にいちばん近い仮。位置が分からないときは一覧の順 */
  function nextTmp(after) {
    const bl = st.data.blds || [], a = bl.find(x => x.id === after);
    const at = b => { if (!b) return null; const h = b.hid && houseById(b.hid); return h && h.lat != null ? h : hasPos(b) ? b : null; };
    const bz = busyIds(), p = at(a), ts = bl.filter(x => x.id !== after && stOf(x) === 'tmp' && !bz.has(String(x.id))); // 結んでいる最中の建物は選ばない
    if (!p) return ts[0];
    let best = null, bd = Infinity;
    ts.forEach(x => { const q = at(x), d = q ? dist(p.lat, p.lng, q.lat, q.lng) : Infinity; if (!best || d < bd) { best = x; bd = d; } });
    return best;
  }
  /* listMode：一覧の「確認」から来たとき。確定・結ぶ・十字で結ぶ・「集」を置く のあとは、建物の画面ではなく一覧にもどる（一覧での作業を続けられるように） */
  function showOnMap(b, h, listMode) {
    if (typeof L === 'undefined' || typeof map === 'undefined' || !h || h.lat == null) return;
    st.on = Date.now(); // 一覧から地図へ：地図の上に「← 集合住宅の一覧」を出す
    mapOff();
    if (document.getElementById('sheet') && !$('#sheet').hidden) closeSheet();
    showView('map');
    const isCur = b.hid === h.id, tmp = isCur && stOf(b) === 'tmp';
    const hp = [h.lat, h.lng], bp = hasPos(b) ? [b.lat, b.lng] : null;
    const m = bp ? Math.round(dist(b.lat, b.lng, h.lat, h.lng)) : null;
    const tip = (cls, t) => ({ permanent: true, direction: 'top', offset: [0, -14], className: cls, opacity: 1 });
    mapLayer = L.layerGroup();
    if (bp && m > 3) {
      L.polyline([bp, hp], { color: '#9A5B12', weight: 3, dashArray: '6 6', interactive: false }).addTo(mapLayer);
      L.circleMarker(bp, { radius: 10, color: '#9A5B12', weight: 3, dashArray: '4 4', fillColor: '#FFF4E5', fillOpacity: .7 })
        .bindTooltip('一覧の位置', tip('gb-pin-b')).addTo(mapLayer);
    }
    L.circleMarker(hp, { radius: 20, color: '#1d3a5a', weight: 5, fillColor: '#5B8DEF', fillOpacity: .18 })
      .bindTooltip(esc(isCur ? '結んだ家' : '候補') + '：' + esc(h.label || '名前のない家'), tip('gb-pin-h')).addTo(mapLayer);
    mapLayer.addTo(map);
    // 地図の画面に切りかえた直後は大きさが決まっていないので、少し待って寄せ、もう一度寄せ直す（下の帯にかくれないよう余白をとる）
    const fit = () => {
      try { map.invalidateSize(); } catch (e) { /* そのまま */ }
      if (bp && m > 15) map.fitBounds(L.latLngBounds([bp, hp]), { paddingTopLeft: [50, 150], paddingBottomRight: [50, 230], maxZoom: 19 });
      else map.setView(hp, 19);
    };
    setTimeout(fit, 200);
    setTimeout(fit, 700);
    const host = document.getElementById('map').parentElement;
    mapBar = document.createElement('div');
    mapBar.className = 'gb-mapbar';
    mapBar.innerHTML = `<button type="button" class="x" data-a="x" aria-label="閉じる">×</button>
      <p class="t">一覧：<b>${esc(b.name || '（名前なし）')}</b><br>${isCur ? `${tmp ? '仮で結んだ' : '結んだ'}：<b>${esc(linkedT(h, b))}</b>` : `候補：<b>${esc(h.label || '名前のない家')}</b>`}${m != null ? `（一覧の位置から ${m}m）` : ''}</p>
      <div class="acts">
        ${tmp ? '<button type="button" class="btn primary" data-a="ok">これでよい</button>' : ''}
        ${!isCur ? '<button type="button" class="btn primary" data-a="link">ここに結ぶ</button>' : ''}
        ${h.type === 'apt' && typeof openBuilding === 'function' ? '<button type="button" class="btn" data-a="room">部屋</button>' : ''}
        ${mapSeg(b)}
        <button type="button" class="btn" data-a="pos">位置を直す</button>
        <button type="button" class="btn" data-a="bld">ほかを選ぶ</button>
        <button type="button" class="btn" data-a="list">一覧へ</button>
      </div>`;
    host.appendChild(mapBar);
    mapBar.onclick = async e => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      const act = a.dataset.a;
      if (act === 'x') { mapOff(); return; }
      if (act === 'room') { openBuilding(h.id); return; }
      if (act === 'bld') { mapOff(); openBld(b.id); return; }
      const toList = () => { mapOff(); st.restore = st.back; open(); };
      // 一覧の「確認」から：終わったら（結ぶのは返事を待たずに）次の仮へ。仮がもう無ければ一覧へ
      const goNext = () => { const n = nextTmp(b.id), nh = n && houseById(n.hid); if (nh) showOnMap(n, nh, true); else toList(); };
      if (act === 'pos') { fixPos(b, () => showOnMap((st.data.blds || []).find(x => x.id === b.id) || b, h, listMode), listMode ? toList : undefined, listMode ? goNext : undefined); return; }
      if (act === 'list') { mapOff(); st.restore = st.back; open(); return; }
      if (act === 'ok') {
        const nm = await okName(b);
        if (!nm) return;
        const n = nextTmp(b.id);
        const after = () => { if (n && houseById(n.hid)) showOnMap(n, houseById(n.hid), listMode); else toList(); };
        if (nm === 'un') { await link([{ id: b.id, hid: '' }], n ? '結びつきを外しました。次の建物です' : '結びつきを外しました', after); return; }
        await link([Object.assign({ id: b.id, hid: b.hid }, isTe(b) ? { apply: true } : {}, nm)], n ? '仮を外しました。次の建物です' : '仮を外しました。仮の建物はもうありません', after, // 手で登録した建物は、ここで家を登録に合わせる（建物の画面の「これでよい」と同じ）
          listMode && isTe(b) ? { name: b.name, onStart: goNext } : undefined); // 手で登録した建物は返事を待つので、待たずに次へ
        return;
      }
      if (act === 'link') {
        if (h.type !== 'apt' && !await ask('この家はアパートではありません。結ぶと、次の取り込みでアパートになり、一覧の部屋が入ります。よろしいですか？', { ok: '結ぶ' })) return;
        await link([{ id: b.id, hid: h.id, apply: true }], '結んで確定しました。名前と部屋を一覧に合わせました（記録は次の取り込みで入ります）', () => showOnMap((st.data.blds || []).find(x => x.id === b.id) || b, h), listMode ? { name: b.name, onStart: goNext } : undefined); // 一覧から：返事を待たずに次の仮へ
      }
    };
  }

  /* 「あやしい」とき：同じ位置になった建物を出す（同じ建物なら「同じらしい組をまとめる」、ちがう建物なら位置を地図で直す） */
  function dupHtml(b) {
    if (!b.sus || !(b.dupWith || []).length) return '';
    const all = (st.data && st.data.blds) || [];
    const os = b.dupWith.map(id => all.find(x => x.id === id)).filter(Boolean);
    if (!os.length) return '';
    return `<div class="notice warn"><b>同じ位置になった建物（${os.length}棟）</b>
      <div style="font-size:14px;margin:4px 0">住所が同じ番地・同じ区画だと、国土地理院の位置が同じ点になり、見分けられません。</div>
      ${os.map(o => `<button type="button" class="btn small block gb-wrap" data-dupgo="${esc(o.id)}" style="margin:4px 0">${esc(o.name || '（名前なし）')}<br>${esc((o.label || o.src) + (o.addr || o.laddr ? '・' + (o.addr || o.laddr) : ''))}</button>`).join('')}
      <div style="font-size:14px;margin:4px 0">同じ建物（名前の書き方がちがうだけ）なら、一覧の「同じらしい組をまとめる」でまとめます。ちがう建物なら、それぞれ「位置を地図で直す」で置いてください。</div></div>`;
  }
  function openBld(id) {
    const b = (st.data.blds || []).find(x => x.id === id);
    if (!b) return;
    const s = stOf(b), cur = b.hid ? houseById(b.hid) : null;
    const cs = candidates(b).filter(c => !cur || c.h.id !== cur.id);
    const tOf = h => (h.terrId && terrById(h.terrId) ? `区域${terrById(h.terrId).no}・` : '');
    gbSheet(headHtml(null, esc(b.name || '（名前なし）'), esc(subOf(b))) + `
      <p class="gb-src">${esc(b.addr || '住所なし')}${b.lock ? '・オートロック' : ''}</p>
      ${mapSeg(b)}
      ${(() => {
        const bl = st.data.blds || [], p = b.same ? bl.find(x => x.id === b.same) : null, al = bl.filter(x => x.same === b.id);
        if (p) return `<div class="notice">「${esc(p.name)}」（${esc(p.label || p.src)}）と同じ建物としてまとめています。結ぶときは一緒に結ばれます。<button type="button" class="btn small" data-gbun="${esc(b.id)}">分ける</button></div>`;
        if (al.length) return `<div class="notice">同じ建物：${al.map(x => `${esc(x.name)}（${esc(x.label || x.src)}）<button type="button" class="btn small" data-gbun="${esc(x.id)}">分ける</button>`).join('　')}</div>`;
        return '';
      })()}
      ${b.ed ? `<p class="gb-src">直した値（一覧：${esc(b.oname || 'なし')}・${esc(b.oaddr || 'なし')}）</p>` : ''}
      ${b.laddr && norm(b.laddr) !== norm(b.addr) ? `<p class="gb-src">一覧のリンクの住所：${esc(b.laddr)}</p>` : ''}
      <p class="gb-src">位置：${esc(PF_LABEL[b.pf || ''])}${b.rough ? '<br><b>番地のおおよその位置です（国土地理院は、いくつもの番地で同じ点を使っています。数百mずれることがあります）。自動では結びません</b>' : b.sus ? '<br><b>あやしい（名前のちがう建物と同じ位置）ので、自動では結びません</b>' : ''}${b.far ? `<br><b>一覧の位置が、地番の地図の位置と ${b.far}m はなれています。</b>` : ''}</p>
      ${dupHtml(b)}
      <button type="button" class="btn${autoPos(b) && !b.far ? '' : ' primary'} block" id="gbFix">位置を地図で直す</button>
      ${isTe(b) ? `<p class="gb-src">部屋：${esc((b.rooms || []).slice(0, 12).join('・'))}${(b.rooms || []).length > 12 ? '…' : ''}${b.ac === 'ev' ? '・エレベーターあり' : ''}${b.ban === 'no' ? '・立入禁止' : b.ban === 'letter' ? '・手紙のみ' : ''}</p>
        <button type="button" class="btn block" id="gbReg">登録した内容（名前・住所・部屋など）を直す</button>` : ''}
      <button type="button" class="btn block" id="gbEdit">${isTe(b) ? '位置（緯度・経度）を直す' : '名前・住所・位置（緯度・経度）を直す'}</button>
      ${s === 'tmp' && cur ? `<div class="notice warn">仮で結んでいます：<b>${esc(linkedT(cur, b))}</b>。地図で確かめて、よければ「これでよい」を押してください。</div>
        <button type="button" class="btn primary block" id="gbOkTmp">これでよい（仮を外す）</button>
        <button type="button" class="btn block" data-gbmap="${esc(cur.id)}">結んだ家を地図で見る（一覧の位置と並べて）</button>` : ''}
      ${s === 'ok' && cur ? `<div class="notice">結んでいます：<b>${esc(linkedT(cur, b))}</b></div>
        <button type="button" class="btn block" data-gbmap="${esc(cur.id)}">結んだ家を地図で見る</button>` : ''}
      ${s === 'lost' ? '<div class="notice warn">結んだ家が、もうアプリにありません。結び直してください。</div>' : ''}
      ${s === 'skip' ? '<div class="notice">取り込まない建物です。</div>' : ''}
      ${s === 'gone' ? '<div class="notice">今の一覧にはありません（前に入れた記録は残っています）。</div>' : ''}
      ${b.res && b.res.dup ? `<p class="hint">アプリで入れた記録と同じ部屋・同じ日のもの ${b.res.dup}件は、入れていません。</p>` : ''}
      <h3 class="sub">${cur ? 'ほかの候補' : '候補'}</h3>
      <div>${cs.map(c => `<div class="gb-row" style="cursor:default"><span class="tx"><b>${esc(c.h.label || '名前のない家')}${c.same ? '　（名前が同じ）' : ''}</b>
        <small>${esc(tOf(c.h))}${c.h.type === 'apt' ? `アパート・${(c.h.units || []).length}部屋` : c.h.prov ? '仮の家' : '家'}${isFinite(c.m) ? `・${Math.round(c.m)}m` : ''}</small></span>
        <button type="button" class="btn small" data-gbmap="${esc(c.h.id)}">地図</button><button type="button" class="btn small primary" data-gbl="${esc(c.h.id)}">結ぶ</button></div>`).join('') || '<p class="hint">近くに家がありません。</p>'}</div>
      ${hasPos(b) ? '<button type="button" class="btn block" id="gbMake">この場所に新しいアパートを置いて結ぶ</button>' : ''}
      ${s !== 'skip' && !isTe(b) ? '<button type="button" class="btn block" id="gbSkip">この建物は取り込まない</button>' : ''}
      ${b.hid || b.skip ? `<button type="button" class="btn block" id="gbUnlink">${b.skip && !b.hid ? '取り込まないをやめる' : '結びつきを外す'}</button>` : ''}
      ${isTe(b) ? '<button type="button" class="btn danger block" id="gbDel">この登録を消す（地図の家は消えません）</button>' : ''}
      <button type="button" class="btn block" id="gbBack">もどる</button>`);
    const S = $('#sheet');
    $$('[data-gbl]', S).forEach(x => x.onclick = async () => {
      const h = houseById(x.dataset.gbl);
      if (h && h.type !== 'apt' && !await ask('この家はアパートではありません。結ぶと、次の取り込みでアパートになり、一覧の部屋が入ります。よろしいですか？', { ok: '結ぶ' })) return;
      await link([{ id: b.id, hid: x.dataset.gbl, apply: true }], isTe(b) ? '結んで確定しました。名前と部屋を登録に合わせました' : '結んで確定しました。名前と部屋を一覧に合わせました（記録は次の取り込みで入ります）');
    });
    $$('[data-gbmap]', S).forEach(x => x.onclick = () => showOnMap(b, houseById(x.dataset.gbmap)));
    $$('[data-dupgo]', S).forEach(x => x.onclick = () => openBld(x.dataset.dupgo)); // 同じ位置になった建物を開く
    if ($('#gbOkTmp')) $('#gbOkTmp').onclick = async () => {
      const nm = await okName(b);
      if (!nm) return;
      const n = nextTmp(b.id); // 続けて次の仮へ
      if (nm === 'un') { await link([{ id: b.id, hid: '' }], '結びつきを外しました', () => openBld(b.id)); return; }
      await link([Object.assign({ id: b.id, hid: b.hid }, isTe(b) ? { apply: true } : {}, nm)], n ? '仮を外しました。次の建物です' : '仮を外しました', n ? () => openBld(n.id) : null); // 手で登録した建物は取り込みが無いので、ここで家を登録に合わせる
    };
    if ($('#gbMake')) $('#gbMake').onclick = async () => {
      if (!await ask(`「${b.name}」の場所に、新しいアパートを置いて結びます。近くに同じ建物があるときは、そちらを結んでください。よろしいですか？`, { ok: '置いて結ぶ' })) return;
      await link([{ id: b.id, make: true, terrId: typeof terrOf === 'function' ? terrOf(b.lat, b.lng) : null }], isTe(b) ? '新しいアパートを置いて結びました。登録した部屋が入っています' : '新しいアパートを置いて結びました。次の取り込みで部屋と記録が入ります');
    };
    if ($('#gbSkip')) $('#gbSkip').onclick = async () => {
      if (b.hid && !await ask('この建物を取り込まないことにします。前に入れた記録は、次の取り込みで消えます（アプリで入れた記録は残ります）。よろしいですか？', { ok: '取り込まない' })) return;
      await link([{ id: b.id, skip: true }], '取り込まない建物にしました');
    };
    if ($('#gbUnlink')) $('#gbUnlink').onclick = async () => { // 説明はボタンに書かず、押したときに出す（ボタンが長くならないように）
      if (b.skip && !b.hid) { await link([{ id: b.id, hid: '' }], '取り込まないをやめました（まだ にもどしました）'); return; }
      if (isTe(b)) { await link([{ id: b.id, hid: '' }], '結びつきを外しました（地図の家はそのままです）'); return; }
      if (!await ask('', { title: '結びつきを外しますか？', body: '「まだ」にもどします。この建物から入れた記録は、次の取り込みで消えます（アプリで入れた記録は残ります）。地図の家はそのままです。', ok: '外す' })) return;
      await link([{ id: b.id, hid: '' }], '結びつきを外しました。入れた記録は、次の取り込みで消えます');
    };
    $('#gbFix').onclick = () => fixPos(b, () => openBld(b.id));
    $$('[data-gbun]', S).forEach(x => x.onclick = async () => {
      const t = (st.data.blds || []).find(y => y.id === x.dataset.gbun); if (!t) return;
      try { await api('gb_same', { items: [{ id: t.id, same: '' }] }, { timeout: 30000 }); t.same = ''; toast('分けました'); }
      catch (e) { toast('分けられませんでした'); }
      openBld(b.id);
    });
    $('#gbEdit').onclick = () => editBld(b);
    if ($('#gbReg')) $('#gbReg').onclick = () => regForm(b);
    if ($('#gbDel')) $('#gbDel').onclick = async () => {
      if (!await ask(`「${b.name || '（名前なし）'}」の登録を、集合住宅の一覧から消します。${b.hid && houseById(b.hid) ? '結んでいる地図の家は、そのまま残ります。' : ''}よろしいですか？`, { ok: '消す' })) return;
      try { await api('gb_del', { id: b.id }, { timeout: 30000 }); toast('消しました'); }
      catch (e) { toast('消せませんでした。あとでもう一度ためしてください'); return; }
      await load(true); st.restore = st.back; render();
    };
    lookupThen(b, () => { if ($('#gbEdit') && $('#sheet').dataset.gbBld === b.id) openBld(b.id); });
    $('#sheet').dataset.gbBld = b.id;
    $('#gbBack').onclick = () => { st.restore = st.back; render(); };
  }

  /* ---------- 手で登録する（区域係）：アプリで集合住宅を作るときと同じ画面（apt-wizard.js）で、地図には置かずに一覧へ ----------
     b：直すときの行（無ければ新しく） */
  function regForm(b) {
    if (!window.openAptWizard) { toast('この画面では登録できません。アプリを読み込み直してください'); return; }
    const back = () => b ? openBld(b.id) : (st.restore = st.back, render());
    const v = b ? { name: b.oname || b.name, addr: b.oaddr || b.addr, rooms: b.rooms || [], lock: !!b.lock, ac: b.ac || '', bn: b.bn || '', ban: b.ban || '', tg: Array.isArray(b.tg) ? b.tg.slice() : [] } : null;
    window.openAptWizard(null, { reg: {
      v,
      onClose: back,
      onSave: async item => {
        if (b) item.id = b.id;
        toast('登録しています…');
        let r;
        try { r = await api('gb_add', { item }, { timeout: 30000 }); } catch (e) { r = null; }
        if (!r || !r.ok) { toast('登録できませんでした。あとでもう一度ためしてください'); return; }
        await load(true);
        const nb = (st.data.blds || []).find(x => x.id === r.id);
        if (nb && b && (b.oaddr || b.addr) !== item.addr) nb.cbDone = false; // 新しい住所で位置を調べ直す
        toast(b ? '直しました' : '集合住宅の一覧に登録しました。地図に置くときは「位置」と「候補」を見てください');
        if (nb) openBld(nb.id); else back();
      }
    } });
  }

  /* 位置が無く、まだ住所から調べていない建物なら、調べてから then を呼ぶ */
  function lookupThen(b, then) {
    if (autoPos(b) || b.cbDone || !(b.laddr || b.addr)) return;
    chibanPass().then(n => { if (n && hasPos(b)) then(); }).catch(() => 0);
  }

  /* ---------- 名前・住所・位置（緯度・経度）を直す ---------- */
  /* 「35.123, 139.456」「35.123 139.456」などを読む。緯度・経度の欄に分けて入れてもよい */
  function readLatLng(a, b) {
    const t = (String(a || '') + ' ' + String(b || '')).normalize('NFKC').replace(/[、，]/g, ',');
    const ns = (t.match(/-?\d{1,3}(?:\.\d+)?/g) || []).map(Number);
    if (ns.length < 2) return null;
    let [lat, lng] = ns;
    if (lat > 90 && lng <= 90) [lat, lng] = [lng, lat]; // 経度・緯度の順で入れたとき
    if (!(lat >= 20 && lat <= 46 && lng >= 122 && lng <= 154)) return null; // 日本の中だけ
    return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
  }
  function editBld(b) {
    const fx = b.fix && b.fix.from === 'hand' ? b.fix : null;
    const r6 = x => Math.round(x * 1e6) / 1e6, curPos = hasPos(b) ? `${r6(b.lat)}, ${r6(b.lng)}` : ''; // 今使っている位置（どこから来た位置でも）
    const te = isTe(b); // 手で登録した建物の名前・住所は、登録した内容を直す画面で直す
    gbSheet(headHtml(null, te ? '位置を直す' : '名前・住所・位置を直す', esc(b.label || b.src)) + `
      ${te ? '' : `<p class="hint">仮で結ぶとき・候補をさがすときに使う値です。直した値は、取り込みのたびに一覧の値で上書きされません。空にすると一覧のとおりにもどります。訪問の記録には関係しません。</p>
      <label class="field"><span>名前</span><input type="text" id="gbEN" value="${esc(b.ed && b.ed.name || '')}" placeholder="${esc(b.oname || '（一覧に名前なし）')}" maxlength="40"></label>
      <p class="gb-src">一覧：${esc(b.oname || '（なし）')}</p>
      <label class="field"><span>住所</span><input type="text" id="gbEA" value="${esc(b.ed && b.ed.addr || '')}" placeholder="${esc(b.oaddr || '（一覧に住所なし）')}" maxlength="80"></label>
      <p class="gb-src">一覧：${esc(b.oaddr || '（なし）')}${b.laddr ? `　／　一覧のリンク：${esc(b.laddr)}` : ''}</p>`}
      <label class="field"><span>位置（緯度, 経度）</span><input type="text" id="gbEL" inputmode="decimal" value="${esc(curPos)}" placeholder="例：35.401234, 139.471234"></label>
      <p class="gb-src">今の位置：${esc(PF_LABEL[b.pf || ''])}。数字を変えて保存すると「手で直した位置」になります。${fx ? '空にして保存すると、手で直した位置を消し、自動の位置（リンクのピン・住所から調べた位置）にもどります。' : ''}</p>
      <p class="hint" id="gbEErr" hidden></p>
      <button type="button" class="btn primary block" id="gbESave">保存する</button>
      <button type="button" class="btn block" id="gbEMap">地図で位置を直す</button>
      ${(b.ed && !te) || fx ? `<button type="button" class="btn block" id="gbEReset">${te ? '手で入れた位置を消す' : '一覧のとおりにもどす'}</button>` : ''}
      <button type="button" class="btn block" id="gbEBack">もどる</button>`);
    const err = t => { const e = $('#gbEErr'); e.textContent = t; e.hidden = !t; };
    $('#sheet').dataset.gbBld = '';
    lookupThen(b, () => { // まだ調べていなければ、ここで住所から調べ、分かったら欄に入れる
      const el = $('#gbEL');
      if (el && !el.value && hasPos(b)) { el.value = `${Math.round(b.lat * 1e6) / 1e6}, ${Math.round(b.lng * 1e6) / 1e6}`; toast('住所から位置が分かりました'); }
    });
    $('#gbEBack').onclick = () => openBld(b.id);
    $('#gbEMap').onclick = () => fixPos(b, () => openBld(b.id));
    const save = async (name, addr, posText) => {
      let pos = null;
      if (posText && posText === curPos) posText = '__same__'; // 位置は変えていない
      if (posText && posText !== '__same__') { pos = readLatLng(posText); if (!pos) { err('緯度・経度が読めません。「35.401234, 139.471234」のように、緯度・経度の順に入れてください。'); return; } }
      const near = hasPos(b) ? b : b.llat != null ? { lat: b.llat, lng: b.llng } : null;
      if (pos && near && dist(pos.lat, pos.lng, near.lat, near.lng) > 3000
        && !await ask(`入れた位置は、今の位置から ${fmtM(dist(pos.lat, pos.lng, near.lat, near.lng))} はなれています。このままでよいですか？`, { ok: 'このまま保存' })) return;
      const addrChanged = (b.ed && b.ed.addr || '') !== addr;
      toast('保存しています…');
      try {
        const r = await api('gb_edit', { items: [{ id: b.id, name, addr }] }, { timeout: 30000 });
        if (r.bad && r.bad.length) throw new Error('bad');
        b.ed = name || addr ? { name, addr } : null;
        if (addrChanged && b.fix && b.fix.from !== 'hand') b.fix = null;
        if (pos) {
          await api('gb_pos', { items: [{ id: b.id, lat: pos.lat, lng: pos.lng, from: 'hand' }] }, { timeout: 30000 });
          b.fix = { lat: pos.lat, lng: pos.lng, from: 'hand' };
        } else if (fx && !posText) { // 欄を空にした：手で直した位置を消す
          await api('gb_pos', { items: [{ id: b.id, clear: true }] }, { timeout: 30000 });
          b.fix = null;
        }
      } catch (e) { toast(e && e.code === 'unknown_action' ? 'サーバーがまだ新しくなっていません' : '保存できませんでした。あとでもう一度ためしてください'); return; }
      b.cbDone = false; // 新しい住所で調べ直す
      prep();
      toast('保存しました');
      openBld(b.id);
      if (!hasPos(b)) chibanPass().then(n => { if (n && $('#gbFix')) openBld(b.id); });
    };
    const ed0 = b.ed || {}, val = (sel, d) => $(sel) ? $(sel).value.trim() : d;
    $('#gbESave').onclick = () => save(val('#gbEN', ed0.name || ''), val('#gbEA', ed0.addr || ''), $('#gbEL').value.trim());
    if ($('#gbEReset')) $('#gbEReset').onclick = async () => {
      if (!await ask(te ? '手で入れた位置を消し、住所から調べた位置にもどします。よろしいですか？' : '名前・住所・手で入れた位置を、一覧のとおりにもどします。よろしいですか？', { ok: 'もどす' })) return;
      save('', '', '');
    };
  }

  /* ---------- 位置を地図で直す：地図を動かして、建物を十字の真ん中に合わせ「ここにする」 ---------- */
  let cross = null, baseBefore = null;
  /* 十字の真下にある家（画面の上で ON_HOUSE_PX 以内。いちばん近い家）。なければ null */
  const ON_HOUSE_PX = 16;
  function houseUnderCross() {
    try {
      const c = map.getCenter(), cp = map.latLngToContainerPoint(c);
      let best = null, bd = ON_HOUSE_PX;
      D().houses.forEach(h => {
        if (!h || h.lat == null || dist(c.lat, c.lng, h.lat, h.lng) > 60) return; // 遠い家は先に外す（速く）
        const p = map.latLngToContainerPoint([h.lat, h.lng]), d = Math.hypot(p.x - cp.x, p.y - cp.y);
        if (d <= bd) { bd = d; best = h; }
      });
      return best;
    } catch (e) { return null; }
  }
  /* back：やめた・位置だけ直したときにもどる画面。after：十字で結んだ・「集」を置いたあとに開く画面（無ければ建物の画面）。
     onGo：あれば、結び始めたらすぐ（返事を待たずに）する（一覧の「確認」から：次の仮へ） */
  function fixPos(b, back, after, onGo) {
    if (typeof L === 'undefined' || typeof map === 'undefined') return;
    st.on = Date.now(); // 一覧から地図へ：地図の上に「← 集合住宅の一覧」を出す
    mapOff();
    closeSheet();
    showView('map');
    const hh = b.hid ? houseById(b.hid) : null;
    const start = hasPos(b) ? [b.lat, b.lng] : b.llat != null ? [b.llat, b.llng] : hh && hh.lat != null ? [hh.lat, hh.lng] : null;
    const go = () => { try { map.invalidateSize(); } catch (e) { /* そのまま */ } if (start) map.setView(start, 19); };
    setTimeout(go, 200);
    setTimeout(go, 700); // 地図に切りかえた直後は大きさが決まっていないので、寄せ直す
    const host = document.getElementById('map').parentElement;
    cross = document.createElement('div');
    cross.className = 'gb-cross';
    host.appendChild(cross);
    baseBefore = typeof baseName !== 'undefined' ? baseName : null;
    mapBar = document.createElement('div');
    mapBar.className = 'gb-mapbar';
    mapBar.innerHTML = `<button type="button" class="x" data-a="x" aria-label="やめる">×</button>
      <p class="t"><b>${esc(b.name || '（名前なし）')}</b> の位置<br>地図を動かして、建物を十字の真ん中に合わせてください。${b.skip ? '' : `<br><small>${isTe(b) ? '' : '家や「集」の印の真上に合わせると、その家に結べます。'}印が無い所なら、そこに「集」の印を置いて結べます。</small>`}</p>
      <div class="acts">
        <button type="button" class="btn primary" data-a="set">ここにする</button>
        ${typeof setBase === 'function' ? '<button type="button" class="btn" data-a="photo">写真／地図</button>' : ''}
        ${mapSeg(b)}
        ${b.fix && b.fix.from === 'hand' ? '<button type="button" class="btn" data-a="clear">手で直した位置を消す（自動の位置にもどす）</button>' : ''}
      </div>`;
    host.appendChild(mapBar);
    const done = () => { if (baseBefore && typeof setBase === 'function') setBase(baseBefore); mapOff(); back(); };
    mapBar.onclick = async e => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      const act = a.dataset.a;
      if (act === 'x') { done(); return; }
      if (act === 'photo') { setBase(baseName === 'photo' ? 'pale' : 'photo'); return; }
      if (act === 'clear') { // 手で直した位置だけを消し、自動の位置（リンクのピン・住所から調べた位置）を調べ直す
        b.fix = null; b.cbDone = false; prep();
        try { await api('gb_pos', { items: [{ id: b.id, clear: true }] }, { timeout: 30000 }); }
        catch (err) { toast('消せませんでした。あとでもう一度ためしてください'); done(); return; }
        toast(hasPos(b) ? '手で直した位置を消し、一覧のリンクの位置にもどしました' : '手で直した位置を消しました。住所から位置を調べ直します');
        done();
        if (!hasPos(b)) chibanPass().then(n => {
          toast(n ? '住所から位置が分かりました' : '住所からは位置が分かりませんでした');
          if (n && $('#gbFix')) openBld(b.id);
        });
        return;
      }
      if (act === 'set') {
        const c = map.getCenter(), lat = Math.round(c.lat * 1e6) / 1e6, lng = Math.round(c.lng * 1e6) / 1e6;
        const on = b.skip ? null : houseUnderCross(); // 家の印の真上に合わせたか（地図を閉じる前に調べる）
        const ask2 = on && on.id !== b.hid;
        // 家の印の真上なら、先に結ぶか聞く。「やめる」なら何も送らず、十字の画面のまま合わせ直せる
        let ans = false, mk = false;
        if (ask2) { ans = await linkOnFixAsk(b, on); if (ans === null) return; }
        else if (!on && !b.skip && makeOnFixWanted(b, lat, lng)) { mk = await makeOnFixAsk(b); if (mk === null) return; } // 印が無い所：そこに「集」を置くか聞く
        b.fix = { lat, lng, from: 'hand' }; prep();
        a.disabled = true;
        // 位置はうしろで送る（結ぶときは返事を待たない。サーバーは順番に1つずつ受けるので、結びと混ざらない）
        const sent = api('gb_pos', { items: [{ id: b.id, lat, lng, from: 'hand' }] }, { timeout: 30000 })
          .then(() => { if (!ans && !mk) toast('位置を直しました'); return true; })
          .catch(() => { toast(mk ? '位置を送れなかったので、印は置いていません。あとでもう一度ためしてください' : '位置を送れませんでした。あとでもう一度ためしてください'); return false; });
        // 結ぶ・置くときは、前の画面（「地図で見る」の一覧の位置と結んだ家の印）にもどさず、地図を片づけるだけにする。
        // もどすと、結び終わって次の画面を開いたあとも、古い印が地図に残る
        if (ans || mk) { if (baseBefore && typeof setBase === 'function') setBase(baseBefore); mapOff(); }
        else done();
        if (ans) await linkOnFix(b, on, after, onGo);
        else if (mk) { // 新しい印はサーバーが直した位置に置くので、位置が届いてから
          if (await sent) await makeOnFix(b, after, onGo);
          else if (after) after(); else openBld(b.id);
        }
      }
    };
  }
  /* 位置を家の印の真上に置いたとき：その家に結ぶか聞く。true＝結ぶ・false＝位置だけ直す・null＝やめる（十字にもどる） */
  function linkOnFixAsk(b, h) {
    const apt = h.type === 'apt', kind = apt ? 'アパート' : '家', name = h.label || `名前のない${kind}`;
    const other = (st.data.blds || []).find(x => x.id !== b.id && x.hid === h.id && !x.skip && !x.gone && x.same !== b.id && b.same !== x.id);
    const body = [
      b.hid ? '今結んでいる家からは外れます。' : '',
      apt ? '' : 'この家はアパートではありません。結ぶと、次の取り込みでアパートになり、一覧の部屋が入ります。',
      other ? `この${kind}には、ほかの一覧の「${other.name || '（名前なし）'}」も結ばれています。` : ''
    ].join('');
    return ask('', { title: `「${name}」（${kind}）に結びますか？`, body: body || '名前と部屋を一覧に合わせます。記録は次の取り込みで入ります。', ok: '結ぶ', cancel: '位置だけ直す', third: 'やめる', danger: false });
  }
  /* 十字の下に印が無いとき、そこに「集」を置くか聞くか。確定して結んでいる家がすぐそば（MAKE_NEAR_M 以内）なら、位置を少し直しただけなので聞かない。
     仮で結んでいるときは、結んだ家がちがうかもしれないので、近くてもいつも聞く */
  const MAKE_NEAR_M = 30;
  function makeOnFixWanted(b, lat, lng) {
    if (stOf(b) === 'tmp') return true;
    const h = b.hid ? houseById(b.hid) : null;
    return !(h && h.lat != null && dist(lat, lng, h.lat, h.lng) <= MAKE_NEAR_M);
  }
  /* 印の無い所に置いたとき：そこに新しい「集」を置いて結ぶか聞く。true＝置いて結ぶ・false＝位置だけ直す・null＝やめる（十字にもどる） */
  function makeOnFixAsk(b) {
    const h = b.hid ? houseById(b.hid) : null;
    const body = (h ? `今結んでいる「${h.label || (h.type === 'apt' ? '名前のないアパート' : '名前のない家')}」からは外れます（前の印をどうするかは、このあと聞きます）。` : '') +
      'ここに新しいアパート（「集」の印）を置いて結びます。近くに同じ建物の印があるときは「やめる」を押し、その印の真上に合わせ直してください。';
    return ask('', { title: 'ここに「集」の印を置きますか？', body, ok: '置いて結ぶ', cancel: '位置だけ直す', third: 'やめる', danger: false });
  }
  /* 直した位置に新しい「集」を置いて結ぶ（一覧の「この場所に新しいアパートを置いて結ぶ」と同じ） */
  async function makeOnFix(b, back, start) {
    const was = b.hid || '';
    const plan = was ? await oldPlan(was, b.id) : null; // 前の場所の印をどうするか、先に聞く
    const at = b.fix || b;
    await link([{ id: b.id, make: true, terrId: typeof terrOf === 'function' ? terrOf(at.lat, at.lng) : null }],
      isTe(b) ? '「集」の印を置いて結びました。登録した部屋が入っています' : '「集」の印を置いて結びました。次の取り込みで部屋と記録が入ります',
      () => { mapOff(); (back || (() => openBld(b.id)))(); }, { name: b.name, was, plan, onStart: start, after: () => { const nb = ((st.data && st.data.blds) || []).find(x => x.id === b.id); return dropOld(was, b.id, nb && nb.hid, plan); } });
  }
  /* 結ぶ（候補の「結ぶ」と同じ。名前と部屋を一覧に合わせる） */
  async function linkOnFix(b, h, back, start) {
    const was = b.hid && b.hid !== h.id ? b.hid : '';
    const plan = was ? await oldPlan(was, b.id) : null; // 前の場所の印をどうするか、先に聞く
    await link([{ id: b.id, hid: h.id, apply: true }], isTe(b) ? '結んで確定しました。名前と部屋を登録に合わせました' : '結んで確定しました。名前と部屋を一覧に合わせました（記録は次の取り込みで入ります）',
      () => { mapOff(); (back || (() => openBld(b.id)))(); }, { name: b.name, was, plan, onStart: start, after: () => dropOld(was, b.id, h.id, plan) }); // 地図の印を片づけてから
  }

  /* ---------- 家や「集」の画面（区域係だけ）：結んでいる一覧の建物 ---------- */
  let preloading = null;
  function preload() {
    if (preloading || st.data || typeof isAdmin !== 'function' || !isAdmin()) return;
    preloading = api('gb_list', {}, { timeout: 45000 }).then(d => { if (d && d.ok) { st.raw = JSON.stringify(d); st.data = d; prep(); if (typeof renderHouses === 'function') renderHouses(); chibanPass().catch(() => 0); pendCheck().catch(() => 0); } }) // 住所から位置を調べておく・前に送った結びが終わったか確かめる
      .catch(() => { /* 古いサーバー・練習モード */ }).finally(() => { preloading = null; });
  }
  setTimeout(() => { try { if (typeof LIVE !== 'undefined' && LIVE) preload(); } catch (e) { /* そのまま */ } }, 8000);
  const backTo = h => () => { if (!houseById(h.id)) { closeSheet(); return; } if (h.type === 'apt') openBuilding(h.id); else openTarget(h.id, '', false); };

  /* short：「続けて入力」・一戸建ての家の画面。確定だけなら出さない（切り替えは編集の画面で）。
     仮の建物は、一覧の名前を1行と［これでよい］［外す］［切り替える］・地図。2棟以上結んでいれば注意はいつも出す */
  function houseNotice(h, short) {
    if (!h || typeof isAdmin !== 'function' || !isAdmin()) return '';
    if (!st.data) { preload(); return ''; }
    const linked = (st.data.blds || []).filter(b => b.hid === h.id && !b.skip);
    if (short) {
      const tl = linked.filter(b => stOf(b) === 'tmp');
      if (!tl.length && linked.length < 2) return '';
      const trow = tl.map(b => `<div class="gb-hrow"><span class="tx"><span class="gb-st wait">仮</span> <b>${esc(b.name || '（名前なし）')}</b>
          <small>${esc(b.label || b.src)}${hasPos(b) && h.lat != null ? `・一覧の位置から${fmtM(dist(b.lat, b.lng, h.lat, h.lng))}` : ''}</small></span>
          <button type="button" class="btn small primary" data-gbn="ok" data-b="${esc(b.id)}">これでよい</button><button type="button" class="btn small" data-gbn="un" data-b="${esc(b.id)}">外す</button><button type="button" class="btn small" data-gbn="pick">切り替える</button>${mapSeg(b)}</div>`).join('');
      return `<div class="notice gb-hn" data-gbn-h="${esc(h.id)}" data-gbn-s="1">${trow}
        ${linked.length > 1 ? `<p class="hint">2つ以上の一覧の建物が結ばれています（${esc(linked.map(b => b.name || '（名前なし）').join('、'))}）。同じ建物でなければ、編集の画面で、ちがう方を外してください。</p>` : ''}</div>`;
    }
    const tmp = linked.some(b => stOf(b) === 'tmp');
    const rows = linked.map(b => `<div class="gb-hrow"><span class="tx"><b>${esc(b.name || '（名前なし）')}</b>${stOf(b) === 'tmp' ? ' <span class="gb-st wait">仮</span>' : ' <span class="gb-st ok">確定</span>'}
        <small>${esc(b.label || b.src)}・${b.n}部屋・記録${b.nv}件${b.gone ? '・今の一覧にない' : ''}${hasPos(b) && h.lat != null ? `・一覧の位置から${fmtM(dist(b.lat, b.lng, h.lat, h.lng))}` : ''}</small></span>
        ${stOf(b) === 'tmp' ? `<button type="button" class="btn small primary" data-gbn="ok" data-b="${esc(b.id)}">これでよい</button>` : ''}<button type="button" class="btn small" data-gbn="un" data-b="${esc(b.id)}">外す</button>${mapSeg(b)}</div>`).join('');
    const sum = linked.length ? `外の一覧：${esc(linked.map(b => b.name || '（名前なし）').join('、'))}${tmp ? ' <span class="gb-st wait">仮</span>' : ' <span class="gb-st ok">確定</span>'}` : '外の一覧：結んでいません';
    // 1行目の「切り替える」は、閉じたままでも押せる（押しても開け閉めしない）
    return `<details class="notice gb-hn" data-gbn-h="${esc(h.id)}"${tmp ? ' open' : ''}><summary><span style="flex:1 1 auto">${sum}</span>
        <button type="button" class="btn small" data-gbn="pick">${linked.length ? '切り替える' : '一覧の建物を選ぶ'}</button></summary>
      ${rows}
      ${linked.length > 1 ? '<p class="hint">2つ以上の一覧の建物が結ばれています。同じ建物でなければ、ちがう方を外してください。</p>' : ''}
      <small class="hint" style="display:block">区域係だけに出ます。</small></details>`;
  }
  // 地図の「？」（app.js の provBuild）：外の一覧と仮に結んだ建物。一覧を読んでいないときは空
  window.gaibuTmpHids = () => (st.data ? (st.data.blds || []).filter(b => b.hid && !b.skip && stOf(b) === 'tmp').map(b => b.hid) : []);
  window.gaibuNotice = (h, short) => (h && fromList(h) && typeof isAdmin === 'function' && isAdmin() ? '<button type="button" class="btn block" data-gbback="1">← 集合住宅の一覧にもどる</button>' : '') + houseNotice(h, short);

  document.addEventListener('click', e => {
    if (!e.target || !e.target.closest || !e.target.closest('[data-gbback]')) return;
    st.from = null; st.restore = st.back; open();
  });
  document.addEventListener('click', async e => {
    const a = e.target && e.target.closest ? e.target.closest('[data-gbn]') : null;
    if (!a) return;
    e.preventDefault(); // 1行目（summary）のボタンで、開け閉めしない
    const box = a.closest('[data-gbn-h]'), h = box && houseById(box.dataset.gbnH);
    if (!h || !st.data) return;
    const b = a.dataset.b ? (st.data.blds || []).find(x => x.id === a.dataset.b) : null;
    const repaint = () => {
      const el = document.querySelector(`[data-gbn-h="${CSS.escape(h.id)}"]`);
      if (el) { el.outerHTML = houseNotice(h, !!el.dataset.gbnS); const n = document.querySelector(`[data-gbn-h="${CSS.escape(h.id)}"]`); if (n && n.tagName === 'DETAILS') n.open = true; }
    };
    const act = a.dataset.gbn;
    if (act === 'ok' && b) {
      const nm = await okName(b);
      if (nm === 'un') await link([{ id: b.id, hid: '' }], '結びつきを外しました', repaint);
      else if (nm) await link([Object.assign({ id: b.id, hid: h.id }, isTe(b) ? { apply: true } : {}, nm)], '仮を外しました', repaint);
    }
    else if (act === 'un' && b) {
      if (!await ask(`「${b.name}」との結びつきを外します。この建物から入れた記録は、次の取り込みで消えます（アプリで入れた記録は残ります）。よろしいですか？`, { ok: '外す' })) return;
      await link([{ id: b.id, hid: '' }], '外しました', repaint);
    } else if (act === 'pick') pickFor(h, '');
  });

  /* この家の一覧の建物を切り替える（近い順・名前でさがせる）。
     選ぶと、その建物をこの家に結び、前に結んでいた建物は「まだ」にもどす（「今の建物も残す」なら残す） */
  function pickFor(h, q, keep) {
    const nw = h.nw, pub = !!(nw && nw.pub); // nw：アパートの登録から（まだ地図に無い集合住宅に選ぶ・apt-wizard.js）。pub：伝道者
    const cur = nw ? [] : (st.data.blds || []).filter(b => b.hid === h.id && !b.skip);
    gbSheet(headHtml(terrById(h.terrId), cur.length ? '一覧の建物を切り替える' : '一覧の建物を選ぶ', esc(h.label || (nw ? '登録する集合住宅' : '名前のない家'))) + `
      ${cur.length ? `<p class="gb-src">今：<b>${esc(cur.map(b => b.name || '（名前なし）').join('、'))}</b></p>` : ''}
      <p class="hint">この${h.type === 'apt' ? '集合住宅' : '家'}の、一覧の建物を選んでください。近い順です（名前が同じものを先に）。${pub ? '名前でさがすと、遠くの建物も出ます。' : ''}</p>
      ${cur.length ? `<label class="check"><input type="checkbox" id="gbKeep"${keep ? ' checked' : ''}>今の建物も残す（同じ建物が2つの一覧に載っているとき）</label>` : ''}
      <input type="search" id="gbPq" value="${esc(q)}" placeholder="${pub ? '建物名でさがす' : '建物名・住所・一覧の名前でさがす'}" aria-label="一覧の建物をさがす" style="width:100%;min-height:50px;border-radius:12px;border:2px solid var(--ink2);padding:0 12px;font-size:17px;margin:4px 0 8px">
      <div id="gbPRows">${pickRows(h, q)}</div>
      ${nw ? '<button type="button" class="btn block" id="gbPSelf">一覧にない建物（自分で入力する）</button>' : ''}
      <button type="button" class="btn block" id="gbPBack">もどる</button>`);
    const S = $('#sheet');
    $('#gbPBack').onclick = nw ? () => nw.onBack() : backTo(h);
    if ($('#gbPSelf')) $('#gbPSelf').onclick = () => nw.onSelf();
    const qi = $('#gbPq');
    const keepOn = () => !!($('#gbKeep') && $('#gbKeep').checked);
    const bind = () => {
      $$('#gbPRows [data-gbp]', S).forEach(x => x.onclick = () => { const b = srcB(h).find(y => y.id === x.dataset.gbp); if (nw) chooseNew(h, b); else chooseFor(h, b, keepOn()); });
      $$('#gbPRows [data-gbpm]', S).forEach(x => x.onclick = () => showCompare(h, srcB(h).find(y => y.id === x.dataset.gbpm), qi.value, keepOn()));
      const ag = $('#gbPAgain'); if (ag) ag.onclick = () => pubFind(h, qi.value);
    };
    bind();
    h.nw && (h.nw.repaint = () => { const el = $('#gbPRows'); if (el && $('#gbPq') === qi) { el.innerHTML = pickRows(h, qi.value); bind(); } });
    bindSearch(qi, v => { if (pub) { pubFind(h, v); return; } const el = $('#gbPRows'); if (el) { el.innerHTML = pickRows(h, v); bind(); } });
  }
  /* 選ぶ画面の建物：ふだんは集合住宅の一覧（gb_list）。伝道者は gb_near で聞いた分（住所・一覧の名前は届かない） */
  const srcB = h => (h.nw && h.nw.pub ? h.nw.blds : st.data && st.data.blds) || [];
  /* 伝道者：近くの建物・名前でさがした建物をサーバーに聞く（名前でさがすと遠くも出る） */
  async function pubFind(h, q) {
    const nw = h.nw, qq = String(q || '').trim().slice(0, 40), my = (nw.seq = (nw.seq || 0) + 1);
    nw.st = 'load'; if (nw.repaint) nw.repaint();
    try {
      const r = await api('gb_near', Object.assign({ lat: h.lat, lng: h.lng }, qq ? { q: qq } : {}), { timeout: 25000 });
      if (my !== nw.seq) return;
      nw.blds = (r.blds || []).map(b => Object.assign({ _pub: 1 }, b)); nw.st = 'ok';
    } catch (e) {
      if (my !== nw.seq) return;
      const c = e && e.code;
      if (c === 'admin' || c === 'unknown_action') { nw.onFail(); return; } // 古いサーバー
      nw.st = 'ng';
    }
    if (nw.repaint) nw.repaint();
  }
  /* アパートの登録から選んだ：入力の画面にもどす。ほかの家に結んだ建物は、区域係なら結び直すか聞く。伝道者は、その「集」を開くか聞く */
  async function chooseNew(h, b) {
    if (!b) return;
    const o = b.hid && houseById(b.hid);
    if (b.hid) {
      if (h.nw.pub || !o) {
        if (!o) { toast(`「${b.name || '建物'}」は、もう地図にあります`); return; }
        const msg = `「${b.name}」は、もう地図にあります（${otherHouseT(o, h)}）。同じ建物なら、新しく登録しないで、その「集」に入力してください。`;
        if (await ask(msg, { title: 'もう地図にある建物です', body: msg, ok: 'その「集」を開く', danger: false })) { mapOff(); closeSheet(); openHouseLike(o); }
        return;
      }
      if (!await ask(`「${b.name}」は、いま${otherHouseT(o, h)}に結んでいます。登録する集合住宅に結び直しますか？次の取り込みで、記録もこちらに移ります。`, { ok: '結び直す' })) return;
    }
    // 区域係が結び直すとき：前の家（まちがった場所に残る印）をどうするか、切り替える画面と同じく先に聞く（結べたあと、apt-wizard.js が dropOldAfter で行う）
    const plan = b.hid && o ? await oldPlan(b.hid, b.id) : null;
    mapOff();
    h.nw.onPick(b, !!b.hid, b.hid && o ? { was: b.hid, plan } : null);
  }
  /* 地図で家を押したときと同じ画面を開く（集合住宅は部屋の並ぶ入力の画面。部屋がまだ無ければ建物の画面） */
  function openHouseLike(o) {
    if (o.type === 'apt') { if ((o.units || []).length) openAptSeq(o.id); else openBuilding(o.id); }
    else openTarget(o.id, '', false);
  }
  /* アパートの登録（apt-wizard.js）から：まだ地図に無い集合住宅の、一覧の建物を選ぶ。
     opt：{ ll, name, terrId, onPick(建物, 結び直す), onBack(), onSelf()（自分で入力）, onFail()（使えない：古いサーバー・読めない） } */
  async function pickNew(opt) {
    const pub = !isAdmin();
    const h = { id: '', label: opt.name || '', lat: opt.ll.lat, lng: opt.ll.lng, terrId: opt.terrId || null, type: 'apt', nw: Object.assign({ pub }, opt) };
    if (pub) { h.nw.st = 'load'; pickFor(h, ''); pubFind(h, ''); return; }
    if (!st.data) {
      gbSheet(headHtml(terrById(h.terrId), '一覧の建物を選ぶ', '読み込み中…') + '<p class="hint">読み込んでいます…</p>');
      if (!await load()) { opt.onFail(); return; }
    }
    pickFor(h, '');
  }
  /* ほかの家の呼び方：名前は結んだ建物と同じになりがちで まぎらわしいので、名前は出さず「ほかの「集」（区域○・ここから○m）」 */
  function otherHouseT(o, h) {
    const t = o.terrId && terrById(o.terrId), m = h && h.lat != null && o.lat != null ? dist(h.lat, h.lng, o.lat, o.lng) : null;
    const more = [t ? `区域${t.no}` : '', m != null ? `ここから ${fmtM(m)}` : ''].filter(Boolean).join('・');
    return `ほかの${o.type === 'apt' ? '「集」' : '家'}${more ? `（${more}）` : ''}`;
  }
  /* 一覧の建物 b が結んでいる家の呼び方：「区域12の「集」」。家の名前は、建物の名前とちがうときだけ出す（同じ名前をくり返すと まぎらわしい） */
  function linkedT(o, b) {
    const t = o.terrId && terrById(o.terrId), kind = o.type === 'apt' ? '「集」' : '家';
    const nm = o.label && norm(o.label) !== norm(b.name) ? `（名前：${o.label}）` : '';
    return `${t ? `区域${t.no}の` : ''}${kind}${nm}`;
  }
  /* 選ぶ画面の行：近い順（名前が同じものを先に）。名前・住所・一覧の名前でしぼる */
  function pickRows(h, q) {
    const pub = !!(h.nw && h.nw.pub);
    if (pub && h.nw.st === 'load') return '<p class="hint">読み込んでいます…</p>';
    if (pub && h.nw.st === 'ng') return '<div class="notice">一覧の建物を読めませんでした。電波の良い所で、もう一度読んでください。<button type="button" class="btn small" id="gbPAgain" style="margin-top:6px">もう一度読む</button></div>';
    const nq = pub ? '' : norm(q), nh = norm(h.label); // 伝道者は、サーバーが名前でしぼった
    const rows = srcB(h).filter(b => !b.gone)
      .map(b => ({ b, m: hasPos(b) && h.lat != null ? dist(b.lat, b.lng, h.lat, h.lng) : Infinity, same: sameName(norm(b.name), h) }))
      .filter(x => !nq || norm(x.b.name).includes(nq) || norm(x.b.addr).includes(nq) || norm(x.b.label).includes(nq))
      .sort((x, y) => (y.same - x.same) || (x.m - y.m)).slice(0, 40);
    const here = h.type === 'apt' ? 'この「集」' : 'この家';
    const mine = b => !!h.id && b.hid === h.id; // まだ地図に無い集合住宅（アパートの登録）には、結んだ建物は無い
    const now = b => { const o = b.hid && b.hid !== h.id && houseById(b.hid); return mine(b) ? `${here}に結んでいます` : o ? `→ ${esc(otherHouseT(o, h))}に結んでいます${stOf(b) === 'tmp' ? '（仮）' : ''}` : b.hid ? (pub ? '→ もう地図にあります' : '→ 結んだ家がもうありません') : b.skip ? '取り込まない' : 'まだ結んでいません'; };
    return rows.map(x => `<div class="gb-row gb-cand"><div class="hd"><span class="tx"><b>${esc(x.b.name || '（名前なし）')}${x.same ? '　（名前が同じ）' : ''}</b>
        <small>${pub ? '' : `${esc(x.b.label || x.b.src)}・`}${x.b.n}部屋・${fmtM(x.m)}</small><small>${now(x.b)}</small></span>
        <button type="button" class="btn small primary" data-gbp="${esc(x.b.id)}"${mine(x.b) ? ' disabled' : ''}>${mine(x.b) ? '今の建物' : 'これにする'}</button></div>
        ${mapSeg(x.b, (hasPos(x.b) || (x.b.hid && x.b.hid !== h.id && houseById(x.b.hid))) ? `<button type="button" class="btn" data-gbpm="${esc(x.b.id)}">${MAP_SVG}地図</button>` : '')}</div>`).join('') || '<div class="empty">ありません</div>';
  }

  /* この家を、一覧の建物 b に切り替えて確定する。家の名前・部屋・オートロックは、すぐ一覧に合わせる（apply） */
  async function chooseFor(h, b, keep) {
    if (!b) return;
    const cur = (st.data.blds || []).filter(c => c.hid === h.id && !c.skip);
    if (b.hid && b.hid !== h.id && houseById(b.hid) && !await ask(`「${b.name}」は、いま${otherHouseT(houseById(b.hid), h)}に結んでいます。この${h.type === 'apt' ? '「集」' : '家'}に結び直しますか？次の取り込みで、記録もこちらに移ります。`, { ok: '結び直す' })) return;
    if (h.type !== 'apt' && !await ask('この家はアパートではありません。結ぶと、アパートになり、一覧の部屋が入ります。よろしいですか？', { ok: '結ぶ' })) return;
    const drop = keep ? [] : cur.filter(c => c.id !== b.id);
    const was = b.hid && b.hid !== h.id ? b.hid : ''; // 結び直す前の家（まちがった場所に残るので、どうするか先に聞く）
    const plan = was ? await oldPlan(was, b.id) : null;
    mapOff();
    await link([{ id: b.id, hid: h.id, apply: true }].concat(drop.map(c => ({ id: c.id, hid: '' }))),
      `「${b.name}」に${drop.length ? '切り替えて' : '結んで'}確定しました。名前と部屋を一覧に合わせました（記録は次の取り込みで入ります${drop.length ? '。前の建物の記録は消えます' : ''}）`,
      () => backTo(h)(), { name: b.name, was, plan, after: () => dropOld(was, b.id, h.id, plan) });
  }

  /* 結び直すとき、前の家（まちがった場所に残る印）をどうするか、結ぶ前に決める（答えは、結べたあとに使う）。
     前の家に、ほかの一覧の建物がまだ結ばれているときは、そのまま（null）。
     一覧から地図に置いた家（id が hg）で、アプリの記録・尊重・注意・再訪問が無ければ、聞かずに消す（失うものが無い）。
     それ以外は聞く：記録が無い → 印を消す／家の印にする。記録がある → 印を消す／残す
     返す値：null（何もしない）・'del'（印を消す）・'house'（ふつうの家の印にする）・'keep'（残す） */
  function oldInfo(oid, bid) {
    const o = oid && houseById(oid);
    if (!o || !st.data) return null;
    if ((st.data.blds || []).some(x => x.hid === oid && x.id !== bid && x.same !== bid && !x.skip)) return null; // ほかの一覧の建物がまだ結んでいる
    const apt = o.type === 'apt', kind = apt ? '集合住宅' : '家', name = o.label || `名前のない${kind}`;
    const c = typeof houseRecCounts === 'function' ? houseRecCounts(o) : { v: 0, dnc: 0, cau: 0, fol: 0, rel: 0 };
    const own = (D().visits || []).filter(v => v.houseId === oid && v.src !== 'imp' && v.by !== 'imp').length; // アプリで入れた記録
    const more = [own ? `アプリで入れた訪問の記録 ${own}件` : '', c.dnc ? `尊重 ${c.dnc}件（場所だけの印として残ります）` : '', c.cau ? `注意 ${c.cau}件` : '', c.fol + c.rel ? `再訪問の受け持ち ${c.fol + c.rel}件` : ''].filter(Boolean);
    return { o, apt, kind, name, more };
  }
  async function oldPlan(oid, bid) {
    const x = oldInfo(oid, bid);
    if (!x) return null;
    if (String(oid).indexOf('hg') === 0 && !x.more.length) return 'del';
    if (!x.more.length) {
      const body = `結び直すと、一覧の建物と記録は、新しく選んだ方に移ります。前の場所の「${x.name}」には、印（アイコン）だけが残ります。そこに建物が無いなら「印を消す」、ふつうの家があるなら「家の印にする」を選んでください。消したあとも「取り消す」で戻せます。`;
      return (await ask('', { title: '前の場所の印（アイコン）をどうしますか？', body, ok: '印を消す', cancel: '家の印にする', danger: true })) ? 'del' : (x.apt ? 'house' : 'keep');
    }
    const body = `結び直すと、一覧の建物と取り込みの記録は、新しく選んだ方に移ります。前の場所の「${x.name}」の印（アイコン）には、まだ次のものが残ります：${x.more.join('、')}。消すと、印ごとこれも消えます。残すときは、あとで家の画面から直してください。消したあとの「取り消す」で戻せます。`;
    return (await ask('', { title: '前の場所の印（アイコン）も消しますか？', body, ok: '印を消す', cancel: '残す', danger: true })) ? 'del' : 'keep';
  }
  /* 結べたあと、前の家に決めたことをする。plan が無い（前の版で選んで、アプリを閉じたあとに結び終わった など）ときは、ここで聞く */
  async function dropOld(oid, bid, nid, plan) {
    if (!oid || oid === nid || !st.data) return;
    const nb = (st.data.blds || []).find(x => x.id === bid);
    if (!nb || nb.hid !== nid) return; // 結べなかった
    if (plan === undefined) plan = await oldPlan(oid, bid);
    const x = oldInfo(oid, bid); // 結んでいるあいだに変わっていないか、もう一度見る
    // 前の家が入っていた特別区域・だれでも回れる区域には、結び直した家を入れる（記録も新しい方に移るため）。前の家を消す・家の印にするときは、前の家を外す
    const gone = !!x && (plan === 'del' || (plan === 'house' && x.apt && !x.more.length));
    const sp = typeof spSwapIds === 'function' && D().territories.some(t => t.special && Array.isArray(t.special.ids) && t.special.ids.map(String).includes(String(oid)));
    if (!gone && sp) commit('特別区域に入っていた前の建物の代わりに、結び直した建物を入れました', () => spSwapIds(oid, nid, false));
    if (!plan || plan === 'keep' || !x) return;
    if (plan === 'del') { commit(`前の場所に残っていた「${x.name}」の印を、地図から消しました`, () => { if (sp) spSwapIds(oid, nid, true); deleteHouseData(oid); }); return; }
    if (plan === 'house' && x.apt && !x.more.length) {
      commit('前の場所の印を、ふつうの家の印にしました', () => { if (sp) spSwapIds(oid, nid, true); aptToHouseData([oid]); }); // 集合住宅の名前・部屋・オートロックは今の方に移ったので、ここには残さない
    }
  }

  /* 選ぶ画面から地図で見る：この家・一覧の位置・その建物を今結んでいる家を並べて出す */
  function showCompare(h, b, q, keep) {
    if (!b || typeof L === 'undefined' || typeof map === 'undefined' || h.lat == null) return;
    mapOff();
    closeSheet();
    showView('map');
    const o = b.hid && b.hid !== h.id ? houseById(b.hid) : null;
    const here = h.nw ? '登録する場所' : 'この家', pub = !!(h.nw && h.nw.pub), mine = !!h.id && b.hid === h.id;
    const hp = [h.lat, h.lng], bp = hasPos(b) ? [b.lat, b.lng] : null, op = o && o.lat != null ? [o.lat, o.lng] : null;
    const tip = cls => ({ permanent: true, direction: 'top', offset: [0, -14], className: cls, opacity: 1 });
    mapLayer = L.layerGroup();
    if (bp) {
      L.polyline([bp, hp], { color: '#9A5B12', weight: 3, dashArray: '6 6', interactive: false }).addTo(mapLayer);
      L.circleMarker(bp, { radius: 10, color: '#9A5B12', weight: 3, dashArray: '4 4', fillColor: '#FFF4E5', fillOpacity: .7 }).bindTooltip('一覧の位置', tip('gb-pin-b')).addTo(mapLayer);
    }
    if (op) {
      if (bp) L.polyline([bp, op], { color: '#5b6776', weight: 3, dashArray: '2 6', interactive: false }).addTo(mapLayer);
      L.circleMarker(op, { radius: 16, color: '#5b6776', weight: 4, fillColor: '#EEF1F5', fillOpacity: .5 }).bindTooltip('今の結び先：' + esc(o.label || '名前のない家'), tip('gb-pin-o')).addTo(mapLayer);
    }
    L.circleMarker(hp, { radius: 20, color: '#1d3a5a', weight: 5, fillColor: '#5B8DEF', fillOpacity: .18 }).bindTooltip(here + '：' + esc(h.label || (h.nw ? '登録する集合住宅' : '名前のない家')), tip('gb-pin-h')).addTo(mapLayer);
    mapLayer.addTo(map);
    const pts = [hp].concat(bp ? [bp] : [], op ? [op] : []);
    const fit = () => {
      try { map.invalidateSize(); } catch (e) { /* そのまま */ }
      if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [50, 150], paddingBottomRight: [50, 250], maxZoom: 19 });
      else map.setView(hp, 19);
    };
    setTimeout(fit, 200);
    setTimeout(fit, 700);
    const host = document.getElementById('map').parentElement;
    mapBar = document.createElement('div');
    mapBar.className = 'gb-mapbar';
    mapBar.innerHTML = `<button type="button" class="x" data-a="x" aria-label="閉じる">×</button>
      <p class="t">一覧：<b>${esc(b.name || '（名前なし）')}</b>（${pub ? '' : `${esc(b.label || b.src)}・`}${b.n}部屋）${bp ? `<br>一覧の位置：${here}から ${fmtM(dist(b.lat, b.lng, h.lat, h.lng))}` : '<br>一覧の位置：分かりません'}
        <br>今の結び先：${mine ? '<b>この家</b>' : o ? `<b>${esc(o.label || '名前のない家')}</b>（${here}から ${fmtM(dist(o.lat, o.lng, h.lat, h.lng))}）${(b._pub ? b.tmp : stOf(b) === 'tmp') ? '・仮' : ''}` : b.hid ? 'もう地図にあります' : 'まだ結んでいません'}</p>
      <div class="acts">
        ${mine ? '' : `<button type="button" class="btn primary" data-a="go">${h.nw ? 'これにする' : 'この家に切り替える'}</button>`}
        ${mapSeg(b)}
        <button type="button" class="btn" data-a="back">選ぶ画面へ</button>
      </div>`;
    host.appendChild(mapBar);
    mapBar.onclick = async e => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === 'x') { mapOff(); return; }
      if (a.dataset.a === 'back') { mapOff(); pickFor(h, q, keep); return; }
      if (a.dataset.a === 'go') { if (h.nw) chooseNew(h, b); else chooseFor(h, b, keep); }
    };
  }

  /* アパートの登録で結び直したあと（家がサーバーに届いて結べたあと）：前の家に、選んでおいたことをする（切り替える画面の dropOld と同じ） */
  async function dropOldAfter(was, bid, nid, plan) {
    if (!was || !isAdmin()) return;
    if (!await load(true)) return;
    await dropOld(was, bid, nid, plan);
  }
  /* 名前の無い集合住宅（仮で結んだ・空の集から結んだ）に、結んだ外の一覧の建物の名前を返す（区域カードの印刷で使う）。
     一覧をまだ読んでいなければ、ここで静かに読む（読めなくても知らせない。印刷は「名前のない集合住宅」で続ける） */
  async function namesOf(hids) {
    const out = new Map();
    if (!hids || !hids.length || !isAdmin()) return out;
    if (!st.data) {
      try { const d = await api('gb_list', {}, { timeout: 20000 }); st.raw = JSON.stringify(d); st.data = d; prep(); } catch (e) { return out; }
    }
    const want = new Set(hids.map(String));
    ((st.data && st.data.blds) || []).forEach(b => {
      if (!b.hid || b.skip || b.gone || !want.has(String(b.hid)) || out.has(String(b.hid))) return;
      const n = String(b.name || '').trim(); if (n) out.set(String(b.hid), n);
    });
    return out;
  }
  window.gaibu = { open, paint, pickNew, dropOldAfter, openWithTag, tagCountB, tagDropB, namesOf, load: () => (st.data ? Promise.resolve() : load(true)) };
  // 入口：係の画面 ＞ 区域 ＞ 切りかえの「集合住宅」（app.js の renderAdmin が paint を呼ぶ）
})();
