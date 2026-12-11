/* =========================================================
   名札：同じパソコンの同じ Chrome で、使う人を切りかえる（区域係向け）
   ・名札1＝ふだんの自分（アドレスに ?u= なし・?u=1）。名札2〜9＝テストの人など（?u=2 …）
   ・名札ごとに、招待リンクの合いことば・送っていない記録・メモ・端末の保存（IndexedDB）を分けて持つ（app.js の SLOT・slotSpace）
   ・名札の番号はこのブラウザの中の置き場所の番号だけ。サーバーには送らない。
     ほかの人が番号を知っても、その人のブラウザの名札は空なので、何も見えない
   ・切りかえを出すのは、区域係として使っている名札と、名札2〜9で開いているときだけ（ふつうの伝道者の画面は今までどおり）
   ========================================================= */
window.Nafuda = (function () {
  const MAX = 9;
  const NAME_KEY = 'kuiki_slot_name';
  const keyOf = (n, k) => { const p = slotSpace(n > 1 ? String(n) : ''); return (p ? p + '::' : '') + k; };
  const get = (n, k) => { try { return localStorage.getItem(keyOf(n, k)); } catch (e) { return null; } };
  const cur = () => Number(SLOT || 1);
  const used = n => n === 1 || !!(get(n, 'kuiki_token') || get(n, 'kuiki_join') || get(n, 'kuiki_pending'));
  const can = () => LIVE && !RENSHU && (!!SLOT || isAdmin());

  function list() {
    const a = [];
    for (let n = 1; n <= MAX; n++) if (used(n)) a.push({ n, name: get(n, NAME_KEY) || '' });
    return a;
  }
  function free() {
    for (let n = 2; n <= MAX; n++) if (!used(n)) return n;
    return 0;
  }
  const href = n => location.pathname + '?u=' + n;

  function open() {
    const rows = list().map(s => {
      const nm = s.name ? esc(s.name) : '<span class="muted">（まだ開いていません）</span>';
      return s.n === cur()
        ? `<div class="notice info"><b>名札${s.n}</b>　${nm}　<span class="muted">今の画面</span></div>`
        : `<a class="btn block" href="${href(s.n)}" style="text-align:left">名札${s.n}　${nm}</a>`;
    }).join('');
    const f = free();
    setSheet(headHtml(null, '使う人を切りかえる', 'このパソコンのこのブラウザの中だけの切りかえです') + rows +
      (f ? `<a class="btn block" href="${href(f)}" target="_blank" rel="noopener" style="margin-top:12px">＋ 新しい名札（名札${f}）を新しいタブで開く</a>` +
        '<p class="muted">新しい名札では、その人（テストの人など）の招待リンクを貼りつけます。</p>'
        : '<p class="muted">名札は9つまでです。使わない名札は、その名札で開いて「この端末から消す」を押すと空きます。</p>') +
      '<div class="notice info" style="margin-top:12px">名札ごとに、送っていない記録やメモを別々に持つので、切りかえても消えたり混ざったりしません。' +
      'Ctrl キーを押しながら名札を押すと、新しいタブで並べて開けます。' +
      '席を離れるときは、Windows キー＋L で画面をロックしてください。</div>' +
      '<button class="btn block" data-close>閉じる</button>');
  }

  function init() {
    if (!can()) return;
    lsSet(NAME_KEY, me().name + (isAdmin() ? '（区域係）' : '')); // 一覧に出す名前（このブラウザの中だけ）
    const w = $('#whoName');
    if (w) {
      if (SLOT) w.textContent = `${me().name}さん・名札${SLOT}`;
      w.style.cursor = 'pointer'; w.title = '使う人を切りかえる（名札）';
      w.setAttribute('role', 'button'); w.tabIndex = 0;
      w.onclick = e => { e.preventDefault(); open(); };
      w.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
    }
    const lt = $('#liveTools');
    if (lt && !$('#btnSlot')) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn small'; b.id = 'btnSlot'; b.textContent = '使う人を切りかえる（名札）';
      b.onclick = open;
      lt.insertBefore(b, lt.querySelector('.muted'));
    }
  }
  return { init, open };
})();
// このファイルが読みこまれる前に app.js の読みこみが終わっていたとき（端末に残したデータからすぐ開いたときなど）は、ここで始める
try { if (typeof Store !== 'undefined' && Store.data && !$('#liveTools').hidden) Nafuda.init(); } catch (e) { /* 何もしない */ }
