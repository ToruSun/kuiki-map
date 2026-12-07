/* =========================================================
   tags.js  建物のタグ（区域係の画面）

   ・タグを作る・名前を変える・消すのは、この画面だけ（区域係）。名前は D().settings.htags（[{ id, name }]）
   ・建物に付ける・外すのは、建物の画面（区域係と「家と尊重の管理」の人）と、集合住宅の一覧のまとめて（区域係）
   ・特別区域の条件（special.tags）にえらべる。タグは「かつ」（えらんだタグが全部付いている建物だけ）
   ・タグを消すと、建物（地図の家・外の一覧の建物）からも外れる。特別区域で使っていれば、入る建物の数が
     どう変わるかを先に見せて、確かめてから消す（特別区域の条件には残り、その区域には建物が入らなくなる）

   入り口：係の画面の「区域」タブの上のボタン「建物のタグ」（集合住宅の一覧のとなり）・window.openTagAdmin
   index.html：tokubetsu.js のあとに <script src="tags.js"></script>
   ========================================================= */
(function () {
  'use strict';
  if (typeof D !== 'function' || typeof setSheet !== 'function' || typeof tagList !== 'function') return;

  const css = document.createElement('style');
  css.textContent = `
.tgadm{border:2px solid var(--line);border-radius:12px;padding:10px 12px;margin:8px 0}
.tgadm .tgname{display:inline-flex;align-items:center;gap:6px;font-weight:700;font-size:17px}
.tgadm .tgname svg{width:18px;height:18px}
.tgadm .muted{display:block;font-size:14px;margin:4px 0 8px}
.tgadm .row{display:flex;flex-wrap:wrap;gap:8px}
.tgadm .row .btn{flex:1 1 auto}
`;
  document.head.appendChild(css);

  const newId = () => { for (;;) { const id = 'g' + Math.random().toString(36).slice(2, 8); if (!tagList().some(x => x.id === id)) return id; } };
  const cleanName = v => String(v || '').replace(/[<>"'&|]/g, '').trim().slice(0, 20);
  const mapCount = id => D().houses.filter(h => tagsOf(h).includes(id)).length;
  /* そのタグを条件に使っている特別区域（カードの組は1つにまとめる） */
  function usedBy(id) {
    const seen = new Set(), out = [];
    D().territories.forEach(t => {
      if (!isSpecial(t) || !spLines(spOf(t)).some(L => (L.tags || []).includes(id))) return; // 2行目からの条件（special.alt）も
      const g = spOf(t).grp, key = g || t.id;
      if (seen.has(key)) return;
      seen.add(key);
      const cards = g ? D().territories.filter(x => spOf(x).grp === g) : [t];
      out.push({ t, cards, n: cards.reduce((a, x) => a + housesOf(x.id).length, 0) });
    });
    return out;
  }
  const spLabel = u => `${u.cards.length > 1 ? String(u.t.no).split('-')[0] : u.t.no}（${spOf(u.t).gn || u.t.name}）`;

  function open() {
    if (!isAdmin()) return;
    const tags = tagList();
    const gb = window.gaibu || {};
    const rows = tags.map(x => {
      const nm = mapCount(x.id), nb = gb.tagCountB ? gb.tagCountB(x.id) : null, us = usedBy(x.id);
      const cnt = nm || nb ? `地図に ${nm}棟${nb ? `・地図にまだ無い ${nb}棟` : ''}` : 'まだどの建物にも付けていません';
      return `<div class="tgadm"><span class="tgname">${tagSvg()}${esc(x.name)}</span>
        <span class="muted">${cnt}　／　${us.length ? '使っている特別区域：' + us.map(spLabel).map(esc).join('、') : '特別区域では使っていません'}</span>
        <label class="check" style="margin:0 0 8px"><input type="checkbox" data-tgpub="${esc(x.id)}"${x.pub === true ? ' checked' : ''}>建物の画面に出す</label>
        <div class="row"><button type="button" class="btn small" data-tgren="${esc(x.id)}">名前を変える</button><button type="button" class="btn small" data-tglist="${esc(x.id)}">一覧で見る</button><button type="button" class="btn small danger" data-tgdel="${esc(x.id)}">消す</button></div></div>`;
    }).join('');
    setSheet(headHtml(null, '建物のタグ', '区域係の画面') + `
      <p class="hint">建物に付ける名札です。建物の画面や、集合住宅の一覧で付けます。特別区域をつくるとき「このタグの付いた建物だけ」にしぼれます。</p>
      <p class="q">今あるタグ</p>
      ${rows || '<div class="empty">まだありません</div>'}
      ${tags.length ? '<p class="hint">「建物の画面に出す」にしたタグは、だれの建物の画面にも出ます。だれでも回れる建物をさがす画面でも、しぼるのに使えます。</p>' : ''}
      <p class="q">新しく作る</p>
      <label class="field"><input type="text" id="tgNew" maxlength="20" placeholder="例：だれでも回れるアパート" aria-label="タグの名前"></label>
      <button type="button" class="btn primary block" id="tgAdd">作る</button>
      <p class="hint">建物に付ける・外すのは、区域係と「家と尊重の管理」を任された人が、建物の画面でできます。</p>
      <button type="button" class="btn block" data-close>閉じる</button>`);
    const S = $('#sheet');
    $('#tgAdd', S).onclick = () => {
      const name = cleanName($('#tgNew', S).value);
      if (!name) { toast('タグの名前を入れてください'); return; }
      if (tagList().some(x => x.name === name)) { toast('同じ名前のタグがあります'); return; }
      if (tagList().length >= 30) { toast('タグは30個までです'); return; }
      commit(`タグ「${name}」を作りました`, () => { D().settings.htags = tagList().concat({ id: newId(), name }); });
      sheetKeep = true; open();
    };
    $$('[data-tgren]', S).forEach(b => b.onclick = () => rename(b.dataset.tgren));
    $$('[data-tgpub]', S).forEach(b => b.onchange = () => {
      const id = b.dataset.tgpub, on = b.checked, x = tagList().find(y => y.id === id); if (!x) return;
      commit(`タグ「${x.name}」を建物の画面に${on ? '出す' : '出さない'}ようにしました`, () => {
        D().settings.htags = tagList().map(y => { if (y.id !== id) return y; const o = { id: y.id, name: y.name }; if (on) o.pub = true; return o; });
      });
      sheetKeep = true; const top = S.scrollTop; open(); const S2 = $('#sheet'); if (S2) S2.scrollTop = top;
    });
    $$('[data-tglist]', S).forEach(b => b.onclick = () => { if (gb.openWithTag) gb.openWithTag(b.dataset.tglist); });
    $$('[data-tgdel]', S).forEach(b => b.onclick = () => del(b.dataset.tgdel));
    // 外の一覧の数は、読んでいなければ読んでから出し直す
    if (gb.tagCountB && gb.load && tags.length && gb.tagCountB(tags[0].id) === null) gb.load().then(() => { if ($('#tgAdd')) { sheetKeep = true; open(); } }).catch(() => 0);
  }

  function rename(id) {
    const x = tagList().find(y => y.id === id); if (!x) return;
    setSheet(headHtml(null, 'タグの名前を変える', esc(x.name)) + `
      <label class="field"><span>名前</span><input type="text" id="tgName" maxlength="20" value="${esc(x.name)}"></label>
      <p class="hint">付けている建物と、特別区域の条件は、そのままです。</p>
      <button type="button" class="btn primary block" id="tgSave">保存する</button>
      <button type="button" class="btn block" id="tgBack">やめる</button>`);
    const S = $('#sheet');
    $('#tgBack', S).onclick = open;
    $('#tgSave', S).onclick = () => {
      const name = cleanName($('#tgName', S).value);
      if (!name) { toast('タグの名前を入れてください'); return; }
      if (name === x.name) { open(); return; }
      if (tagList().some(y => y.id !== id && y.name === name)) { toast('同じ名前のタグがあります'); return; }
      commit(`タグの名前を「${name}」にしました`, () => { D().settings.htags = tagList().map(y => (y.id === id ? Object.assign({}, y, { name }) : y)); });
      open();
    };
  }

  async function del(id) {
    const x = tagList().find(y => y.id === id); if (!x) return;
    const nm = mapCount(id), us = usedBy(id);
    const gb = window.gaibu || {};
    if (gb.load) { toast('確かめています…'); try { await gb.load(); } catch (e) { /* 読めなくても続ける */ } }
    const nb = gb.tagCountB ? gb.tagCountB(id) : null;
    const msg = `タグ「${x.name}」を消します。` +
      (nm || nb ? `付けている建物（地図に ${nm}棟${nb ? `・地図にまだ無い ${nb}棟` : ''}）からも外れます。` : '') +
      (us.length ? us.map(u => `特別区域 ${spLabel(u)} の条件に使っています。消すと、この区域に入る建物が ${u.n}棟 → 0棟 になります。`).join('') : '');
    if (!await ask(msg + 'よろしいですか？', { title: 'タグを消しますか？', body: msg, ok: '消す' })) return;
    if (gb.tagDropB) { // 外の一覧の建物から先に外す（できなかったら、タグは消さない）
      const n = await gb.tagDropB(id);
      if (n === null) { toast('外の一覧の建物から外せませんでした。もう一度ためしてください'); return; }
    }
    commit(`タグ「${x.name}」を消しました`, () => {
      D().houses.forEach(h => { if (tagsOf(h).includes(id)) h.tg = tagsOf(h).filter(y => y !== id); });
      D().settings.htags = tagList().filter(y => y.id !== id);
    });
    sheetKeep = true; open();
  }

  window.openTagAdmin = open;
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#adTags')) open(); });
})();
