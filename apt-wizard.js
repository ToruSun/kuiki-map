/* =========================================================
   apt-wizard.js  区域マップ：アパートの「候補えらび」と「階・部屋の入力」

   現場での流れ
     ① 家の画面の「アパートだった」→ 集合住宅の一覧の建物が近い順に出る（名前でさがすと遠くの建物も。「一覧の建物を切り替える」と同じ並び）
        → 1つえらぶと、建物名・階数・1階の有無・オートロック・エレベーター・立入禁止・備考が自動で入る
        → えらんだ候補は「使った」ことになり、次からは候補に出ない（残りだけが並ぶ）
     ② 同じ画面で、階の数と部屋の入れ方をえらぶ
        ・階だけ入れる      ：「1階・2階…」の枠だけ作る（部屋は訪問しながら）
        ・部屋番号まで入れる：書き方（101／2-1／2A／A-1／通し番号／自由）と部屋数をえらぶと、まとめて作れる
          頭・後ろにつける文字、4と9で終わる番号を飛ばす、もえらべる
          できた部屋は1つずつ「直す・消す」ができ、自由な書き方でも足せる
        ・エレベーター（まだ確かめていない／あり／なし）と建物のメモも、この画面で入れられる（2026.13.83）
          建物の編集と同じ項目・同じ書き方。メモは「建物のメモ」をひらいたときだけ出す
     ③ 登録すると、そのまま訪問の入力（openAptSeq）に進む。現場で全部入力して終えることもできる
   候補の置き場：外の一覧（集合住宅の一覧）。サーバーの gb_near で聞く（伝道者には住所・一覧の名前は届かない）
                 えらんで登録すると、その建物を登録したアパートに結ぶ（gb_tmp_link）。伝道者は「仮」で、区域係が集合住宅の一覧の「仮」で確かめる。
                 区域係は確定で結び、名前・部屋・オートロックを一覧に合わせる（切り替える画面と同じ）
                 古い候補（区域ごとの territory.cands）が残っている会衆では、しばらく一緒に出す。使った印は家の cid
   index.html の関数（setSheet・commit・houseById・visitsOf など）を使います。
   「この家を編集」でアパート・マンションをえらんだときも、この画面に進む（opt.fromAdd：種別・この家の印を受け取る）
   ========================================================= */
(function () {
  'use strict';
  const RADIUS = 600;      // 候補を探す範囲（m）
  const SHOW = 6;          // 最初に出す件数
  const MAX_FLOORS = 40;
  const FRAME = /^\d+階$/; // 「2階」のような階の枠

  /* ---------- 見た目（このファイルだけで完結） ---------- */
  const css = document.createElement('style');
  css.textContent = `
.aw-cand{display:block;width:100%;text-align:left;border:2px solid var(--line);background:#fff;border-radius:14px;padding:12px 14px;margin:0 0 10px;font:inherit;color:var(--ink);min-height:64px}
.aw-cand b{display:block;font-size:19px;line-height:1.35}
.aw-cand span{display:block;font-size:15px;color:var(--ink2);margin-top:2px}
.aw-cand:active{background:var(--terr-soft);border-color:var(--terr)}
.aw-tag{display:inline-block;font-size:13px;font-weight:700;border-radius:99px;padding:2px 10px;margin:4px 6px 0 0;background:var(--terr-soft);color:#0b3d32}
.aw-cand span.aw-tag{display:inline-block;margin-top:4px}
.aw-tag.ban{background:var(--ref-bg);color:var(--danger)}
.aw-tag.warn{background:var(--warn-bg);color:#6b4700}
.aw-from{display:flex;align-items:center;gap:8px;background:var(--terr-soft);border-radius:12px;padding:10px 12px;margin:0 0 12px;font-size:15px}
.aw-from b{flex:1}
.aw-from button{border:0;background:#fff;border-radius:99px;min-height:40px;padding:0 14px;font:inherit;font-weight:700;color:var(--ink)}
.aw-row{display:flex;align-items:center;gap:12px;margin:8px 0}
.aw-row>span{min-width:92px;font-weight:700}
.aw-seg{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 4px}
.aw-seg button{min-height:52px;padding:0 16px;border-radius:12px;border:2px solid var(--line);background:#fff;font:inherit;font-size:17px;font-weight:700;color:var(--ink)}
.aw-seg button.on{border-color:var(--terr);background:var(--terr-soft);color:#0b3d32}
.aw-chips{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}
.aw-chip{min-width:56px;min-height:48px;padding:0 12px;border-radius:12px;border:2px solid var(--ink2);background:#fff;font:inherit;font-size:18px;font-weight:700;color:var(--ink)}
.aw-chip.sel{border-color:var(--terr);background:var(--terr-soft)}
.aw-chip.rec{border-style:dashed}
.aw-fl{width:100%;font-size:14px;color:var(--ink2);margin:6px 0 0;font-weight:700}
.aw-edit{background:#F6F8F7;border-radius:12px;padding:10px 12px;margin:6px 0 10px}
.aw-edit .inline{display:flex;gap:8px;margin-top:6px}
.aw-edit input,.aw-add input{flex:1;min-width:0;min-height:48px;border-radius:10px;border:2px solid var(--ink2);padding:0 10px;font:inherit;font-size:18px}
.aw-add{display:flex;gap:8px;margin:8px 0}
.aw-bar{position:sticky;bottom:-1px;background:#fff;border-top:1px solid var(--line);padding:10px 0 6px;margin-top:14px;z-index:2}
.aw-bar p{margin:0 0 6px;font-size:15px;color:var(--ink2);text-align:center}
.aw-sep{margin-top:18px;border-top:1px solid var(--line);padding-top:12px}
.aw-prefix{width:110px;min-height:48px;border-radius:10px;border:2px solid var(--ink2);padding:0 10px;font:inherit;font-size:18px;text-align:center}
`;
  document.head.appendChild(css);

  /* ---------- 候補 ---------- */
  const usedCids = () => { const s = new Set(); D().houses.forEach(h => { if (h.cid) s.add(h.cid); }); return s; };
  function nearby(ll, tid) {
    const used = usedCids(), out = [];
    let left = 0;
    D().territories.forEach(t => {
      (t.cands || []).forEach(c => {
        if (used.has(c.i)) return;
        if (t.id === tid) left++;
        const d = distM([ll.lat, ll.lng], [c.la, c.ln]);
        if (d <= (c.p ? RADIUS * 2.5 : RADIUS)) out.push({ c, d, tid: t.id }); // 場所がだいたいの候補は、広めに探す
      });
    });
    out.sort((a, b) => a.d - b.d);
    return { list: out, left };
  }
  /* ---------- 外の一覧の建物（gaibu.gs の gb_near）----------
     集合住宅の一覧の「一覧の建物を切り替える」と同じ並び：近い順・名前でさがすと遠くの建物も出る。
     区域係には一覧の名前も出し、住所・一覧の名前でもさがせる。伝道者には一覧の名前・住所は届かない。
     5分のあいだ、同じあたり・同じことばは聞き直さない */
  const GB_TTL = 5 * 60000, NEAR_WARN = 40;
  const gbMemo = new Map(); // 場所と、さがすことば → { at, blds }
  let curS = null;          // いま開いている画面の状態（読み終えたとき、同じ画面なら描き直す）
  const gbKey = (ll, q) => `${ll.lat.toFixed(3)},${ll.lng.toFixed(3)}|${q || ''}`;
  const gbHit = (ll, q) => { const m = ll && gbMemo.get(gbKey(ll, q)); return m && Date.now() - m.at < GB_TTL ? m.blds : null; };
  function gbFetch(s) {
    if (!s.ll) { s.gbSt = 'none'; return; }
    const q = s.q || '', hit = gbHit(s.ll, q);
    if (hit) { s.gb = hit; s.gbSt = 'ok'; return; }
    s.gbSt = 'load';
    api('gb_near', Object.assign({ lat: s.ll.lat, lng: s.ll.lng }, q ? { q } : {}), { timeout: 25000 }).then(r => {
      if (!r || !Array.isArray(r.blds)) throw Object.assign(new Error('gb'), { code: 'bad' });
      gbMemo.set(gbKey(s.ll, q), { at: Date.now(), blds: r.blds });
      if ((s.q || '') !== q) return;
      s.gb = r.blds; s.gbSt = 'ok';
    }, e => {
      if ((s.q || '') !== q) return;
      const c = e && e.code;
      s.gbSt = c === 'admin' || c === 'unknown_action' ? 'none' : 'ng'; // 古いサーバー：古い候補だけ
    }).then(() => {
      if (curS !== s || s.step !== 'pick' || (s.q || '') !== q || !$('#awNew')) return;
      if (s.gbSt === 'none') paint(s, true); else gbPaint(s);
    });
  }
  const floorsOf = units => {
    let m = 0;
    (units || []).forEach(u => {
      let x = /^(\d+)階$/.exec(u);
      if (!x) x = /^\D*?(\d)\d{2}$/.exec(u) || /^\D*?(\d)-\d+$/.exec(u) || /^(\d)[A-Za-z]$/.exec(u);
      if (x) m = Math.max(m, +x[1]);
    });
    return m;
  };
  // 一覧の建物を、古い候補と同じ形にする（えらんだときの入れ方を同じにするため）
  function gbCand(b) {
    const rooms = (b.rooms || []).map(u => cleanUnit(String(u))).filter(Boolean).slice(0, 300);
    const c = { i: 'gb:' + b.id, gb: b.id, n: b.name || '', k: !!b.lock };
    if (rooms.length && rooms.every(u => FRAME.test(u))) { c.f = Math.min(MAX_FLOORS, floorsOf(rooms) || 1); c.g = rooms.includes('1階') ? 1 : 0; }
    else if (rooms.length) { c.r = rooms; const f = floorsOf(rooms); if (f) c.f = Math.min(MAX_FLOORS, f); }
    return c;
  }
  const fmtM = m => !isFinite(m) ? '場所不明' : m < 1000 ? `${Math.round(m)}m` : `${(m / 1000).toFixed(1)}km`;
  // 並べる行：近い順。結ぶのを待っている建物（この端末で登録したばかり）は出さない
  function gbRows(s) {
    const wait = new Set(tlGet().map(p => p.id));
    return (s.gb || []).filter(b => b.hid || !wait.has(b.id))
      .map(b => ({ b, m: s.ll && b.lat != null && b.lng != null ? distM([s.ll.lat, s.ll.lng], [b.lat, b.lng]) : Infinity }))
      .sort((x, y) => x.m - y.m);
  }
  // 結んでいる家の呼び方（集合住宅の一覧と同じ）：「ほかの「集」（区域12・ここから 40m）」
  function otherT(o, ll) {
    const t = o.terrId && terrById(o.terrId), m = ll && o.lat != null ? distM([ll.lat, ll.lng], [o.lat, o.lng]) : null;
    const more = [t ? `区域${t.no}` : '', m != null ? `ここから ${fmtM(m)}` : ''].filter(Boolean).join('・');
    return `ほかの${o.type === 'apt' ? '「集」' : '家'}${more ? `（${more}）` : ''}`;
  }
  function gbRowHtml(s, x) {
    const b = x.b, o = b.hid && houseById(b.hid), adm = isAdmin();
    const now = b.hid ? (o ? `→ ${esc(otherT(o, s.ll))}に結んでいます${b.tmp ? '（仮）' : ''}` : '→ もう地図にあります') : b.skip ? '取り込まない' : 'まだ結んでいません';
    const btn = b.hid ? (o ? `<button type="button" class="btn small" data-gbo="${esc(b.hid)}">その「集」を開く</button>` : '<button type="button" class="btn small" disabled>地図にあります</button>')
      : `<button type="button" class="btn small primary" data-gbw="${esc(b.id)}">これにする</button>`;
    return `<div class="gb-row gb-cand"><div class="hd"><span class="tx"><b>${esc(b.name || '（名前なし）')}</b>
        <small>${adm && b.label ? `${esc(b.label)}・` : ''}${b.n != null ? b.n : (b.rooms || []).length}部屋・${fmtM(x.m)}</small><small>${now}</small></span>${btn}</div></div>`;
  }
  // 一覧の建物の欄（さがす欄の下）。読み終えたときは、ここだけ描き直す（さがす欄の入力を消さない）
  function gbBox(s) {
    if (s.gbSt === 'none') return '';
    if (s.gbSt === 'load') return '<p class="hint">一覧の建物を読んでいます…</p>';
    if (s.gbSt === 'ng') return '<div class="notice">一覧の建物を読めませんでした。電波の良い所で、もう一度読んでください。<button type="button" class="btn small" id="awGbAgain" style="margin-top:6px">もう一度読む</button></div>';
    const rows = gbRows(s);
    const close = s.q ? 0 : rows.filter(x => !x.b.hid && !x.b.skip && x.m <= NEAR_WARN).length;
    return `${close ? `<div class="notice warn"><b>すぐ近く（${NEAR_WARN}m以内）に、地図にまだ無い建物が${close}棟あります。</b>同じ建物なら、下からえらんでください（同じ建物が地図に2つできないように）。</div>` : ''}
      ${rows.map(x => gbRowHtml(s, x)).join('') || `<div class="empty">${s.q ? '見つかりません' : 'ありません'}</div>`}`;
  }
  function gbPaint(s) { const el = $('#awGbBox'); if (el) { el.innerHTML = gbBox(s); gbBind(s); } }
  function gbBind(s) {
    const S = $('#sheet');
    $$('#awGbBox [data-gbw]', S).forEach(x => x.onclick = () => { const b = (s.gb || []).find(y => y.id === x.dataset.gbw); if (b) choose(s, gbCand(b)); });
    $$('#awGbBox [data-gbo]', S).forEach(x => x.onclick = () => { closeSheet(); openTarget(x.dataset.gbo, '', false); });
    const ag = $('#awGbAgain'); if (ag) ag.onclick = () => { gbFetch(s); gbPaint(s); };
  }
  // さがす欄：日本語入力の変換中は待つ（集合住宅の一覧と同じ）
  function bindSearch(input, onSearch) {
    let composing = false, tm = null;
    const go = () => { clearTimeout(tm); tm = setTimeout(() => onSearch(input.value), 350); };
    input.addEventListener('compositionstart', () => { composing = true; clearTimeout(tm); });
    input.addEventListener('compositionend', () => { composing = false; go(); });
    input.addEventListener('input', e => { if (composing || e.isComposing) return; go(); });
  }

  /* ---------- 仮で結ぶのを待つ（家がサーバーに届いてから gb_tmp_link。届く前は nohouse） ----------
     端末に { id: 一覧の行, hid: 家, n: 建物名, at, adm: 区域係（確定で結び、名前・部屋を一覧に合わせる） } を残し、送り終えたとき（gbAfterFlush）と、開いたときに送る。7日で止める */
  const TL_KEY = 'kuiki_gb_tl', TL_MS = 7 * 86400000;
  const tlGet = () => { try { const a = JSON.parse(localStorage.getItem(TL_KEY) || '[]'); return Array.isArray(a) ? a.filter(p => p && p.id && p.hid) : []; } catch (e) { return []; } };
  const tlSet = a => { try { if (a.length) localStorage.setItem(TL_KEY, JSON.stringify(a.slice(-30))); else localStorage.removeItem(TL_KEY); } catch (e) { /* 残せなくても止めない */ } };
  const tlDrop = p => tlSet(tlGet().filter(x => !(x.id === p.id && x.hid === p.hid)));
  const TL_LATER = ['nohouse', 'network', 'timeout', 'busy', 'slow', 'server', 'nonjson'];
  let tlBusy = false;
  async function tlRun() {
    if (tlBusy) return;
    const list = tlGet(), keep = list.filter(p => Date.now() - (p.at || 0) < TL_MS);
    if (keep.length !== list.length) tlSet(keep);
    if (!keep.length) return;
    if (typeof Store !== 'undefined' && Store.queue && Store.queue.length) return; // 家をまだ送っていない（送り終えたら、もう一度）
    tlBusy = true;
    try {
      for (const p of keep) {
        if (!houseById(p.hid)) { tlDrop(p); continue; } // 登録を取り消した
        let code = '';
        try { await api('gb_tmp_link', Object.assign({ id: p.id, hid: p.hid }, p.adm ? { fix: true } : {}), { timeout: 30000 }); } catch (e) { code = (e && e.code) || 'network'; }
        if (code && (TL_LATER.includes(code) || /^http/.test(code))) continue; // あとで、もう一度
        tlDrop(p);
        gbMemo.clear(); // 結んだので、次は読み直す
        if (code === 'taken') toast(`「${p.n || '建物'}」は、ほかの家に先に結ばれていました。区域係が確かめます`);
      }
    } finally { tlBusy = false; }
  }
  window.gbAfterFlush = () => { tlRun().catch(() => 0); };
  setTimeout(() => { tlRun().catch(() => 0); }, 15000);

  const candCount = (tid) => { const t = terrById(tid); if (!t || !t.cands) return 0; const u = usedCids(); return t.cands.filter(c => !u.has(c.i)).length; };
  const dTxt = d => d < 20 ? 'すぐ近く' : d < 1000 ? `約${Math.round(d / 10) * 10}m` : `約${(d / 1000).toFixed(1)}km`;
  const tags = c => `${c.gb ? '<span class="aw-tag">一覧の建物</span>' : ''}${c.r && c.r.length ? `<span class="aw-tag">部屋番号あり（${c.r.length}）</span>` : ''}${c.f ? `<span class="aw-tag">${c.f}階建て</span>` : '<span class="aw-tag warn">階数 不明</span>'}${c.g === 0 ? '<span class="aw-tag">1階に部屋なし</span>' : ''}${c.k ? '<span class="aw-tag">オートロック</span>' : ''}${c.b === 'no' ? '<span class="aw-tag ban">立入禁止</span>' : c.b === 'letter' ? '<span class="aw-tag ban">手紙のみ</span>' : ''}${c.ac === 'ev' ? '<span class="aw-tag">エレベーター</span>' : c.ac === 'st' ? '<span class="aw-tag">縦階段</span>' : c.ac === 'no' ? '<span class="aw-tag">エレベーターなし</span>' : ''}${c.p ? '<span class="aw-tag warn">場所はだいたい</span>' : ''}${c.m ? `<span style="font-size:14px;margin-top:4px">メモ：${esc(c.m.length > 40 ? c.m.slice(0, 40) + '…' : c.m)}</span>` : ''}`;

  /* ---------- 部屋の名前 ---------- */
  const FMTS = [['n3', '101', '階＋番号'], ['dash', '2-1', '階－番号'], ['alpha', '2A', '階＋英字'], ['bldg', 'A-1', '棟＋番号'], ['seq', '1・2・3', '通し番号'], ['free', '自由', '自分で入力']];
  const byFloor = fmt => fmt === 'n3' || fmt === 'dash' || fmt === 'alpha'; // 階ごとの部屋数で作る書き方
  function fmtUnit(fmt, fl, r, pre, suf) {
    const p = pre || '', q = suf || '';
    if (fmt === 'dash') return cleanUnit(`${p}${fl}-${r}${q}`);
    if (fmt === 'alpha') return cleanUnit(`${p}${fl}${r <= 26 ? String.fromCharCode(64 + r) : r}${q}`);
    return cleanUnit(`${p}${fl}${String(r).padStart(2, '0')}${q}`);
  }
  // 1からn個の番号。skip49 なら、4と9で終わる番号を飛ばす（英字の書き方には使わない）
  function nums(n, skip49) {
    const out = [];
    for (let r = 1; out.length < n && r < 400; r++) { if (skip49 && (r % 10 === 4 || r % 10 === 9)) continue; out.push(r); }
    return out;
  }
  const nextBldg = s => { const used = new Set(s.bldgs.map(b => b.name)); return [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find(c => !used.has(c)) || String(s.bldgs.length + 1); };
  const normNum = v => String(v || '').replace(/[０-９Ａ-Ｚａ-ｚ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/[ー－―‐−]/g, '-');
  const splitUnits = text => {
    const seen = new Set();
    return normNum(text).split(/[\s,、，・]+/).map(cleanUnit).filter(x => x && !seen.has(x) && seen.add(x));
  };
  const guessFloors = h => floorsOf(h.units) || 2;

  /* ---------- 状態から、できあがりの部屋を作る ---------- */
  function hasRec(s, u) {
    if (!s.h) return false;
    const k = K(s.h.id, u);
    return !!(visitsOf(k).length || D().dnc[k] || fol(k));
  }
  function gen(s) {
    const out = [];
    if (s.mode === 'room' && (s.fmt === 'seq' || s.fmt === 'bldg')) {
      const p = s.prefix || '', q = s.suf || '';
      if (s.fmt === 'seq') nums(s.seqN, s.skip49).forEach(r => out.push(cleanUnit(`${p}${r}${q}`)));
      else s.bldgs.forEach(b => nums(b.n, s.skip49).forEach(r => out.push(cleanUnit(`${p}${b.name || '?'}-${r}${q}`))));
      return out;
    }
    for (let i = 0; i < s.floors; i++) {
      const fl = i + 1;
      if (s.mode === 'floor') { if (fl === 1 && !s.g1) continue; out.push(`${fl}階`); continue; }
      const n = fl === 1 && !s.g1 ? 0 : (s.same ? s.cnt0 : (s.cnt[i] == null ? s.cnt0 : s.cnt[i]));
      if (s.fmt === 'free') continue;
      nums(n, s.skip49 && s.fmt !== 'alpha').forEach(r => out.push(fmtUnit(s.fmt, fl, r, s.prefix, s.suf)));
    }
    return out;
  }
  function finalUnits(s) {
    let list;
    if (s.mode === 'keep') list = s.ex.slice();
    else if (s.mode === 'floor') list = (s.edit ? s.ex.filter(u => !FRAME.test(u)) : []).concat(gen(s));
    else list = (s.edit ? s.ex.filter(u => hasRec(s, u)) : []).concat(gen(s));
    list = list.concat(s.extra).filter(u => !s.del.has(u));
    if (s.edit) s.ex.forEach(u => { if (hasRec(s, u) && !list.includes(u)) list.push(u); }); // 記録のある部屋は、かならず残す
    return [...new Set(list.filter(Boolean))].slice(0, 300);
  }
  // 階の枠に記録があるまま部屋を作ると、その枠は「（部屋不明）」の名前で残す（記録はなくならない）
  const unknownFrame = (s, u) => s.edit && s.mode === 'room' && FRAME.test(u) && hasRec(s, u);
  const labelOf = (s, u) => (s.ren[u] || (s.edit && s.h.ul && s.h.ul[u]) || (unknownFrame(s, u) ? u + '（部屋不明）' : u));
  const canDel = (s, u) => !hasRec(s, u) && (isAdmin() || !s.edit || !s.ex.includes(u) || FRAME.test(u));

  /* ---------- 建物のこと：エレベーターと建物のメモ（2026.13.83） ----------
     建物の編集（app.js openBuilding）と同じ項目・同じ文。部屋を入力する画面の上に出る */
  const AC_OPTS = [['', 'まだ確かめていない'], ['ev', 'あり'], ['no', 'なし（階段だけ）'], ['st', 'なし（縦階段：階段ごとに上り下り）']];
  const cleanMemo = v => String(v || '').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 200);
  function buildingMore(s) {
    return `<label class="field"><span>エレベーター</span><select id="awAc" class="big" aria-label="エレベーター">${AC_OPTS.map(o => `<option value="${o[0]}"${s.ac === o[0] ? ' selected' : ''}>${o[1]}</option>`).join('')}</select>
        <small class="hint">分かったら直してください。高齢の方が回る建物をえらぶときに使います。</small></label>
      <details class="more" id="awNoteBox"${s.noteOpen || s.bn ? ' open' : ''}><summary>建物のメモ</summary>
        <label class="field bnote"><textarea id="awNote" maxlength="200" rows="3" aria-label="建物のメモ" placeholder="例：1階は店、2階は駐車場。奥の階段からも入れる">${esc(s.bn)}</textarea></label>
        <p class="hint" style="margin-top:-6px">部屋を入力する画面の上に出ます。<b>住んでいる人の名前・国籍・年齢・病気などは書かないでください。</b></p></details>`;
  }

  /* ---------- 入り口 ---------- */
  function openWizard(hid, opt) {
    opt = opt || {};
    const h = hid ? houseById(hid) : null;
    if (hid && !h) return;
    const ll = h ? { lat: h.lat, lng: h.lng } : opt.ll;
    if (!ll && !opt.reg) return;
    const tid = h ? h.terrId : (opt.tid || (ll ? terrOf(ll.lat, ll.lng) : null));
    const edit = !!h && h.type === 'apt';
    if (h && !edit && !isAdmin() && (hasSkip(h) || hasLang(h))) { toast(`${hasSkip(h) ? '訪問しない' : '外国語'}の家の種類は、区域係だけが変えられます`); return; }
    const s = {
      h, hid, ll, tid, edit, step: edit ? 'form' : 'pick', cand: null, more: false,
      name: h ? (h.label || '') : '', floors: edit ? guessFloors(h) : 3, g1: true, lock: !!(h && h.lock), ban: (h && h.ban) || '',
      mode: edit ? 'keep' : 'floor', fmt: 'n3', prefix: '', cnt0: 4, same: true, cnt: [], ex: edit ? h.units.slice() : [],
      extra: [], del: new Set(), ren: {}, sel: null, freeText: '',
      ac: (h && h.ac) || '', bn: (h && h.bn) || '', noteOpen: false,
      suf: '', skip49: false, seqN: 6, bldgs: [{ name: 'A', n: 4 }, { name: 'B', n: 4 }],
      add: opt.fromAdd ? { kind: opt.kind || 'home', mk: opt.mk || null } : null // 「この家を編集」・家の追加から来た
    };
    s.ac0 = s.ac; s.bn0 = s.bn;
    if (edit) s.g1 = !h.units.length || h.units.some(u => u === '1階' || /^\D*?1\d{2}$/.test(u) || /^\D*?1-\d+$/.test(u) || /^1[A-Za-z]$/.test(u));
    if (edit && h.units.every(u => FRAME.test(u))) s.mode = 'room';
    if (opt.fromAdd) { s.step = 'form'; s.mode = 'room'; if (opt.label) s.name = opt.label; }
    if (opt.reg) regStart(s, opt.reg); // 部屋がまだ無い建物（取り込みで「集」になったもの・階の枠だけ）は、はじめから「部屋番号まで入れる」
    curS = s;
    if (s.step === 'pick') gbFetch(s); // 近くの一覧の建物を聞く（読み終えたら描き直す）
    paint(s);
  }

  /* ---------- 集合住宅の一覧に登録する（地図にはまだ置かない。gaibu.js） ----------
     reg：{ v: 今の登録（直すとき）{ name, addr, rooms, lock, ac, bn, ban }, onSave(登録の内容), onClose() }
     地図の家は作らない。できあがりの部屋（または階の枠）を onSave にわたす */
  function regStart(s, reg) {
    const v = reg.v || {};
    Object.assign(s, { reg, step: 'form', tid: null, name: v.name || '', addr: v.addr || '', lock: !!v.lock, ac: v.ac || '', bn: v.bn || '', ban: v.ban || '' });
    s.ac0 = s.ac; s.bn0 = s.bn;
    const rooms = Array.isArray(v.rooms) ? v.rooms.slice(0, 300) : [];
    if (!rooms.length) return;
    if (rooms.every(u => FRAME.test(u))) { // 階の枠だけ
      s.mode = 'floor'; s.floors = Math.max(1, ...rooms.map(u => parseInt(u, 10) || 1)); s.g1 = rooms.includes('1階');
      s.del = new Set(gen(s).filter(u => !rooms.includes(u)));
    } else { s.mode = 'room'; s.fmt = 'free'; s.extra = rooms; }
  }

  /* ---------- 画面 ---------- */
  function paint(s, keepScroll) {
    if (keepScroll) { try { sheetKeep = true; } catch (e) { /* なくてもよい */ } }
    s.step === 'pick' ? paintPick(s) : paintForm(s);
  }

  // えらんだ建物（一覧の建物・古い候補）の内容を、入力の画面に入れる
  function choose(s, c) {
    s.cand = c; s.name = c.n || s.name; if (c.f) s.floors = Math.min(MAX_FLOORS, c.f);
    s.g1 = c.g !== 0; s.lock = !!c.k; s.ban = c.b || ''; s.step = 'form';
    s.ac = c.ac || s.ac0;                                   // 一覧のエレベーター・縦階段
    if (c.m && !s.bn) { s.bn = cleanMemo(c.m); s.noteOpen = true; } // 一覧の備考を、建物のメモに（見えるようにひらく）
    if (c.r && c.r.length && !s.edit) { s.mode = 'room'; s.fmt = 'free'; s.extra = c.r.slice(0, 300); s.del = new Set(); } // 一覧の部屋・旧区域カードの部屋（apt-heya.js）
    paint(s);
  }

  function paintPick(s) {
    const t = terrById(s.tid), { list, left } = nearby(s.ll, s.tid); // 古い候補（残っている会衆だけ）
    const shown = s.more ? list.slice(0, 30) : list.slice(0, SHOW);
    const gbOn = s.gbSt !== 'none', adm = isAdmin();
    setSheet(headHtml(t, 'アパート・マンションをえらぶ', t ? `区域${esc(t.no)}　${esc(t.name)}` : '区域の線の外') + `
      ${gbOn ? `<p class="hint">この建物を、集合住宅の一覧から選んでください。近い順です。名前でさがすと、遠くの建物も出ます。${adm ? '選ぶと、一覧の建物に確定で結び、名前と部屋を一覧に合わせます。' : '選ぶと名前・部屋・オートロックが入り、一覧の建物に「仮」で結ばれます（区域係があとで確かめます）。'}</p>
      <input type="search" id="awGbQ" value="${esc(s.q || '')}" placeholder="${adm ? '建物名・住所・一覧の名前でさがす' : '建物名でさがす'}" aria-label="一覧の建物をさがす" style="width:100%;min-height:50px;border-radius:12px;border:2px solid var(--ink2);padding:0 12px;font-size:17px;margin:4px 0 8px">
      <div id="awGbBox">${gbBox(s)}</div>` : ''}
      ${list.length ? `<p class="q">${gbOn ? '古い候補' : 'この付近の建物（近い順）'}</p><p class="hint">えらぶと、名前・階数・オートロックが自動で入ります。使った建物は、次から出ません。</p>` : ''}
      ${shown.map(x => `<button class="aw-cand" data-ci="${esc(x.c.i)}"><b>${esc(x.c.n || '（名前なし）')}</b><span>${dTxt(x.d)}${x.tid !== s.tid ? '　別の区域' : ''}</span>${tags(x.c)}</button>`).join('')}
      ${list.length > shown.length ? `<button class="btn block" id="awMore">ほかの候補も見る（あと${list.length - shown.length}件）</button>` : ''}
      ${list.length || gbOn ? '' : `<p class="notice">この付近（${RADIUS}m）には、使える候補がありません。${left ? '' : '候補が入っていない区域です。'}</p>`}
      <button class="btn block" id="awNew">${gbOn ? '一覧にない建物（自分で入力する）' : '候補にない建物（自分で入力する）'}</button>
      <button class="btn block" id="awClose">やめる</button>`);
    const S = $('#sheet');
    $$('[data-ci]', S).forEach(b => b.onclick = () => { const f = list.find(x => x.c.i === b.dataset.ci); if (f) choose(s, f.c); });
    if ($('#awMore')) $('#awMore').onclick = () => { s.more = true; paint(s, true); };
    gbBind(s);
    const qi = $('#awGbQ');
    if (qi) bindSearch(qi, v => { const q = String(v || '').trim().slice(0, 40); if (q === (s.q || '')) return; s.q = q; gbFetch(s); gbPaint(s); });
    $('#awNew').onclick = () => { s.step = 'form'; paint(s); };
    $('#awClose').onclick = () => { closeSheet(); if (s.hid) openTarget(s.hid, '', false); };
  }

  function stepper(attr, v, lbl) {
    return `<div class="stepper"><button type="button" ${attr} data-d="-1" aria-label="${lbl}を減らす">−</button><output>${v}</output><button type="button" ${attr} data-d="1" aria-label="${lbl}を増やす">＋</button></div>`;
  }

  function paintForm(s) {
    const t = terrById(s.tid), us = finalUnits(s), edit = s.edit;
    const room = s.mode === 'room', keep = s.mode === 'keep';
    const chips = us.map(u => `<button class="aw-chip${s.sel === u ? ' sel' : ''}${hasRec(s, u) ? ' rec' : ''}" data-chip="${esc(u)}">${esc(labelOf(s, u))}</button>`).join('');
    let editor = '';
    if (s.sel && us.includes(s.sel)) {
      const u = s.sel, rec = hasRec(s, u);
      editor = `<div class="aw-edit"><b>「${esc(labelOf(s, u))}」を直す</b>${rec ? '<div class="hint">この部屋には記録があります。名前を直しても記録は残ります。</div>' : ''}
        <div class="inline"><input type="text" id="awRen" maxlength="12" value="${esc(labelOf(s, u))}" aria-label="部屋の名前"><button class="btn small primary" id="awRenOk">直す</button></div>
        <div class="inline">${canDel(s, u) ? '<button class="btn small danger" id="awDelOne">この部屋を消す</button>' : `<span class="hint">${rec ? '記録のある部屋は消せません。' : '消すには、区域係に相談してください。'}</span>`}<button class="btn small" id="awSelOff">とじる</button></div></div>`;
    }
    const perFloor = room && byFloor(s.fmt) && !s.same ? `<div class="floorlist">${Array.from({ length: s.floors }, (_, i) => {
      const dis = i === 0 && !s.g1;
      return `<div class="floorrow"><b>${i + 1}階</b>${dis ? '<span class="muted">部屋なし</span>' : stepper(`data-fc="${i}"`, s.cnt[i] == null ? s.cnt0 : s.cnt[i], `${i + 1}階の部屋`)}</div>`;
    }).join('')}</div>` : '';
    setSheet(headHtml(t, s.reg ? (s.reg.v ? '登録した集合住宅を直す' : '集合住宅を登録') : edit ? '部屋を入力する・直す' : 'アパート・マンションの登録', s.reg ? '集合住宅の一覧に入れます（地図にはまだ置きません）' : t ? `区域${esc(t.no)}　${esc(t.name)}` : '') + `
      ${s.reg ? '' : s.cand ? `<div class="aw-from"><b>${s.cand.gb ? '一覧の建物' : '候補'}：${esc(s.cand.n || '（名前なし）')}</b><button id="awBack">えらびなおす</button></div>` : (!edit && !s.cand ? '<div class="aw-from"><b>候補を使わず、自分で入力</b><button id="awBack">候補を見る</button></div>' : '')}
      ${s.cand && s.ban ? `<div class="notice refnote"><b>${s.ban === 'no' ? '立入禁止の建物です。' : '手紙のみの建物です。'}</b>${isAdmin() ? '' : '係の確認のあと、地図に注意が出ます。'}</div>` : ''}
      <label class="field"><span>建物名</span><input type="text" id="awName" maxlength="30" value="${esc(s.name)}" placeholder="例：〇〇ハイツ"><small class="hint">住んでいる人の名前は書かないでください。</small></label>
      ${s.reg ? `<label class="field"><span>住所（必ず）</span><input type="text" id="awAddr" maxlength="80" value="${esc(s.addr)}" placeholder="例：〇〇町1-2-3"><small class="hint">地図に置くとき、この住所で場所をさがします。</small></label>` : ''}
      <div class="aw-row"><span>階の数</span>${stepper('data-fl="1"', s.floors, '階')}</div>
      <label class="check locrow"><input type="checkbox" id="awG1"${s.g1 ? ' checked' : ''}>1階に部屋がある</label>
      <label class="check locrow"><input type="checkbox" id="awLock"${s.lock ? ' checked' : ''}>オートロックの建物</label>
      ${edit ? '' : buildingMore(s)}
      ${isAdmin() ? `<label class="field"><span>立ち入りについて</span><select id="awBan"><option value=""${!s.ban ? ' selected' : ''}>ふつう</option><option value="no"${s.ban === 'no' ? ' selected' : ''}>立入禁止</option><option value="letter"${s.ban === 'letter' ? ' selected' : ''}>手紙のみ</option></select></label>` : ''}

      <p class="q">部屋の入れ方</p>
      <div class="choices two">
        ${edit ? `<button class="choice${keep ? ' on' : ''}" data-mode="keep" aria-pressed="${keep}">いまの部屋を<br>直す</button>` : `<button class="choice${s.mode === 'floor' ? ' on' : ''}" data-mode="floor" aria-pressed="${s.mode === 'floor'}">階だけ入れる<br><small>部屋は回りながら</small></button>`}
        <button class="choice${room ? ' on' : ''}" data-mode="room" aria-pressed="${room}">部屋番号まで<br>入れる<small></small></button>
      </div>
      ${room ? `
        <p class="q">部屋番号の書き方</p>
        <div class="aw-seg">${FMTS.map(f => `<button data-fmt="${f[0]}" class="${s.fmt === f[0] ? 'on' : ''}" aria-pressed="${s.fmt === f[0]}">${f[1]}<small style="display:block;font-size:12px;font-weight:400">${f[2]}</small></button>`).join('')}</div>
        ${s.fmt === 'free' ? '' : `<p class="hint">例：${esc(gen(s).slice(0, 3).join('、'))}…</p>
        <div class="aw-row"><span>頭につける</span><input class="aw-prefix" id="awPre" maxlength="4" value="${esc(s.prefix)}" placeholder="なし" aria-label="頭につける文字">
          ${s.fmt === 'bldg' ? '' : `<div class="aw-seg" style="margin:0">${['A棟', 'B棟'].map(p => `<button data-pre="${p}" class="${s.prefix === p ? 'on' : ''}" style="min-height:44px">${p}</button>`).join('')}</div>`}</div>
        <div class="aw-row"><span>後ろにつける</span><input class="aw-prefix" id="awSuf" maxlength="4" value="${esc(s.suf)}" placeholder="なし" aria-label="後ろにつける文字"><span class="muted" style="font-weight:400">例：号</span></div>
        ${s.fmt === 'seq' ? `<div class="aw-row"><span>部屋の数</span>${stepper('data-sq="1"', s.seqN, '部屋')}</div>`
        : s.fmt === 'bldg' ? `<div class="aw-row"><span>棟の数</span>${stepper('data-nb="1"', s.bldgs.length, '棟')}</div>
          <div class="floorlist">${s.bldgs.map((b, i) => `<div class="floorrow"><input type="text" class="aw-prefix" data-bname="${i}" maxlength="4" value="${esc(b.name)}" aria-label="${i + 1}つめの棟の名前" style="width:72px">${stepper(`data-br="${i}"`, b.n, `${esc(b.name)}棟の部屋`)}<span class="muted">部屋</span></div>`).join('')}</div>
          <p class="hint">棟の名前は「A」「東」などに変えられます。</p>`
        : `<div class="aw-row"><span>1階の部屋数</span>${s.same ? stepper('data-c0="1"', s.cnt0, '部屋') : '<span class="muted">階ごとに設定</span>'}</div>
        <label class="check locrow"><input type="checkbox" id="awSame"${s.same ? '' : ' checked'}>階ごとに部屋の数がちがう</label>
        ${perFloor}`}
        ${s.fmt === 'alpha' ? '' : `<label class="check locrow"><input type="checkbox" id="awSkip"${s.skip49 ? ' checked' : ''}>4と9で終わる番号を使わない（104・109 など）</label>`}`}
        ${edit ? `<div class="notice warn">いまの部屋のうち、記録のあるものは残ります。記録のないものは、ここで作る部屋にかわります。</div>` : ''}` : ''}

      ${keep || room || s.mode === 'floor' ? `<p class="q">${room || keep ? '部屋の一覧（タップで直す・消す）' : 'できる階'}</p>
      <div class="aw-chips">${chips || '<span class="muted">まだありません</span>'}</div>${editor}
      ${s.mode === 'floor' ? '' : `<div class="aw-add"><input type="text" id="awAdd" placeholder="足す部屋（例：管理人室　305）" aria-label="部屋を足す" value="${esc(s.freeText)}"><button class="btn" id="awAddOk">足す</button></div>
      <p class="hint">空白で区切ると、まとめて足せます。全角や「ー」は自動でそろえます。</p>`}` : ''}

      <div class="aw-bar"><p>${s.floors}階建て・${us.length}${s.mode === 'floor' ? '個の枠' : '部屋'}</p>
        <button class="btn primary block" id="awSave"${us.length ? '' : ' disabled'}>${s.reg ? (s.reg.v ? '保存する' : '一覧に登録する') : edit ? '保存する' : '登録して、訪問の入力へ'}</button>
        <button class="btn block" id="awClose">やめる</button></div>`);
    bindForm(s);
  }

  function bindForm(s) {
    const S = $('#sheet'), again = () => paint(s, true);
    const nm = $('#awName'); if (nm) nm.oninput = () => { s.name = nm.value; };
    const ad = $('#awAddr'); if (ad) ad.oninput = () => { s.addr = ad.value; };
    $$('[data-fl]', S).forEach(b => b.onclick = () => { s.floors = Math.max(1, Math.min(MAX_FLOORS, s.floors + (+b.dataset.d))); again(); });
    $$('[data-c0]', S).forEach(b => b.onclick = () => { s.cnt0 = Math.max(1, Math.min(60, s.cnt0 + (+b.dataset.d))); again(); });
    $$('[data-fc]', S).forEach(b => b.onclick = () => { const i = +b.dataset.fc; s.cnt[i] = Math.max(0, Math.min(60, (s.cnt[i] == null ? s.cnt0 : s.cnt[i]) + (+b.dataset.d))); again(); });
    $$('[data-mode]', S).forEach(b => b.onclick = () => { s.mode = b.dataset.mode; s.sel = null; again(); });
    $$('[data-fmt]', S).forEach(b => b.onclick = () => { s.fmt = b.dataset.fmt; again(); });
    $$('[data-pre]', S).forEach(b => b.onclick = () => { s.prefix = s.prefix === b.dataset.pre ? '' : b.dataset.pre; again(); });
    const pre = $('#awPre'); if (pre) pre.onchange = () => { s.prefix = cleanUnit(normNum(pre.value)).slice(0, 4); again(); };
    const suf = $('#awSuf'); if (suf) suf.onchange = () => { s.suf = cleanUnit(normNum(suf.value)).slice(0, 4); again(); };
    const sk = $('#awSkip'); if (sk) sk.onchange = () => { s.skip49 = sk.checked; again(); };
    $$('[data-sq]', S).forEach(b => b.onclick = () => { s.seqN = Math.max(1, Math.min(300, s.seqN + (+b.dataset.d))); again(); });
    $$('[data-nb]', S).forEach(b => b.onclick = () => {
      if (+b.dataset.d > 0) { if (s.bldgs.length < 12) s.bldgs.push({ name: nextBldg(s), n: (s.bldgs[s.bldgs.length - 1] || { n: 4 }).n }); }
      else if (s.bldgs.length > 1) s.bldgs.pop();
      again();
    });
    $$('[data-br]', S).forEach(b => b.onclick = () => { const x = s.bldgs[+b.dataset.br]; if (x) { x.n = Math.max(1, Math.min(100, x.n + (+b.dataset.d))); again(); } });
    $$('[data-bname]', S).forEach(x => x.onchange = () => { const b = s.bldgs[+x.dataset.bname]; if (b) { b.name = cleanUnit(normNum(x.value)).slice(0, 4); again(); } });
    const g1 = $('#awG1'); if (g1) g1.onchange = () => { s.g1 = g1.checked; again(); };
    const lk = $('#awLock'); if (lk) lk.onchange = () => { s.lock = lk.checked; };
    const ac = $('#awAc'); if (ac) ac.onchange = () => { s.ac = ac.value; };
    const nt = $('#awNote'); if (nt) nt.oninput = () => { s.bn = nt.value; };
    const nd = $('#awNoteBox'); if (nd) nd.ontoggle = () => { s.noteOpen = nd.open; };
    const bn = $('#awBan'); if (bn) bn.onchange = () => { s.ban = bn.value; };
    const sm = $('#awSame'); if (sm) sm.onchange = () => {
      s.same = !sm.checked;
      if (!s.same) s.cnt = Array.from({ length: s.floors }, () => s.cnt0);
      again();
    };
    $$('[data-chip]', S).forEach(b => b.onclick = () => { s.sel = s.sel === b.dataset.chip ? null : b.dataset.chip; again(); });
    if ($('#awSelOff')) $('#awSelOff').onclick = () => { s.sel = null; again(); };
    if ($('#awRenOk')) $('#awRenOk').onclick = () => {
      const v = cleanUnit(normNum($('#awRen').value)); if (!v) { toast('部屋の名前を入れてください'); return; }
      const u = s.sel;
      if (v === u) delete s.ren[u]; else s.ren[u] = v;
      s.sel = null; again();
    };
    if ($('#awDelOne')) $('#awDelOne').onclick = () => {
      const u = s.sel;
      const i = s.extra.indexOf(u);
      if (i >= 0) s.extra.splice(i, 1); else s.del.add(u);
      delete s.ren[u]; s.sel = null; again();
    };
    const af = $('#awAdd');
    if (af) af.oninput = () => { s.freeText = af.value; };
    const addOk = () => {
      const add = splitUnits(s.freeText); if (!add.length) return;
      const cur = new Set(finalUnits(s));
      add.forEach(u => { s.del.delete(u); if (!cur.has(u)) { s.extra.push(u); cur.add(u); } });
      s.freeText = ''; again();
    };
    if ($('#awAddOk')) $('#awAddOk').onclick = addOk;
    if (af) af.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addOk(); } };
    if ($('#awBack')) $('#awBack').onclick = () => {
      if (s.cand && s.cand.r && !s.edit) { s.extra = []; s.mode = 'floor'; s.fmt = 'n3'; }
      if (s.cand && s.ac === (s.cand.ac || s.ac0)) s.ac = s.ac0;                       // 候補から入ったものは、えらびなおすと元にもどす
      if (s.cand && s.cand.m && s.bn === cleanMemo(s.cand.m)) { s.bn = s.bn0; s.noteOpen = false; }
      s.step = 'pick'; s.cand = null;
      if (s.gbSt !== 'ok' && s.gbSt !== 'load') gbFetch(s);
      paint(s);
    };
    if ($('#awClose')) $('#awClose').onclick = () => { if (s.reg) { s.reg.onClose ? s.reg.onClose() : closeSheet(); return; } closeSheet(); if (s.hid) (s.edit ? openBuilding : (id) => openTarget(id, '', false))(s.hid); };
    $('#awSave').onclick = () => save(s);
  }

  /* ---------- 登録 ---------- */
  async function save(s) {
    const us = finalUnits(s);
    if (!us.length) { toast('部屋（または階）を入れてください'); return; }
    const bn = cleanMemo(s.bn);
    if (bn && bn !== cleanMemo(s.bn0)) { // 建物の編集と同じ確かめ（apt-import.js の bldSens）
      const w = window.bldSens ? window.bldSens(bn) : [];
      if (w.length && !await ask(`メモに「${w.join('・')}」とあります。建物のメモは、みんなが見ます。住んでいる人のこと（名前・国籍・年齢・病気など）が入っていなければ、このまま保存してください。`, { title: 'このまま保存しますか？', body: `メモに「${w.join('・')}」とあります。建物のメモは、くわしい表示の人みんなが見ます。住んでいる人のこと（名前・国籍・年齢・病気など）が入っていなければ、このまま保存してください。`, ok: '保存する', danger: false })) return;
    }
    const label = String(s.name || '').trim().slice(0, 30);
    if (s.reg) { // 一覧に登録するだけ（地図の家は作らない）
      const addr = String(s.addr || '').trim();
      if (!addr) { toast('住所を入れてください'); const a = $('#awAddr'); if (a) a.focus(); return; }
      s.reg.onSave({ name: label, addr: addr.slice(0, 80), rooms: us, lock: !!s.lock, ac: s.ac || '', bn, ban: s.ban || '' });
      return;
    }
    const hid = s.hid || ('h' + uid());
    const lost = s.edit ? s.h.units.filter(u => !us.includes(u)).length : 0;
    closeSheet();
    (typeof commitIn === 'function' ? commitIn.bind(null, [hid]) : commit)(`${label || '建物'}を${s.edit ? '保存' : '登録'}しました（${us.length}${s.mode === 'floor' ? '個の枠' : '部屋'}）`, () => { // この建物だけを比べて送る（改善案B2）
      let h = s.h ? houseById(hid) : null;
      if (!h) {
        h = { id: hid, terrId: s.tid || null, type: 'apt', lat: s.ll.lat, lng: s.ll.lng, label, units: us, createdAt: new Date().toISOString(), createdBy: me().id };
        D().houses.push(h);
      } else { h.type = 'apt'; h.units = us; h.label = label; }
      if (s.lock) h.lock = true; else delete h.lock;
      if (isAdmin()) { if (s.ban) h.ban = s.ban; else delete h.ban; }
      else if (s.cand && s.cand.b) h.ban = s.cand.b; // 候補の立入禁止。サーバーも候補と照らして確かめる
      if (s.cand && !s.cand.gb) h.cid = s.cand.i; // 古い候補の使った印（一覧の建物は、仮で結ぶ）
      if (!s.edit) { // エレベーターと建物のメモ（一覧の値は、えらんだときに画面に入っている）。部屋を直す画面では、建物の編集で直す
        if (s.ac) h.ac = s.ac; else delete h.ac;
        if (bn) h.bn = bn; else delete h.bn;
      }
      if (!s.edit) { delete h.prov; delete h.uk; } // 確かめた建物なので「仮の家」ではなくなる
      if (s.add) { // 「この家を編集」・家の追加でえらんだ種別と、この家の印
        if (s.add.kind && s.add.kind !== 'home' && s.add.kind !== 'lang') h.kind = s.add.kind; else delete h.kind;
        if (s.add.mk && s.h && window.chuiMark) window.chuiMark.apply(h, '', s.add.mk);
      }
      if (!s.edit && s.h && typeof skipToUnits === 'function') skipToUnits(h); // 訪問しないの家なら、部屋ぜんぶを訪問しないに（監査 HS-A8）
      const ul = {};
      us.forEach(u => {
        const v = s.ren[u] || (h.ul && h.ul[u]) || (unknownFrame(s, u) ? u + '（部屋不明）' : '');
        if (v && v !== u) ul[u] = cleanUnit(v);
      });
      if (Object.keys(ul).length) h.ul = ul; else delete h.ul;
      if (h.uk) { Object.keys(h.uk).forEach(u => { if (!us.includes(u)) delete h.uk[u]; }); if (!Object.keys(h.uk).length) delete h.uk; }
    });
    if (s.cand && s.cand.gb && !s.edit) { // 一覧の建物：家がサーバーに届いたら、仮で結ぶ
      tlSet(tlGet().filter(p => p.id !== s.cand.gb).concat([Object.assign({ id: s.cand.gb, hid, n: label, at: Date.now() }, isAdmin() ? { adm: 1 } : {})]));
      setTimeout(() => { tlRun().catch(() => 0); }, 3000);
    }
    if (lost) toast(`部屋 ${lost}件が、置きかわりました。まちがえたら「取り消す」でもどせます`);
    if (s.add && !s.h) { addCount++; updateAddBar(); return; } // 地図で家を足しているとき：続けて足せるよう、画面は閉じたまま
    setTimeout(() => { if (s.edit) openBuilding(hid); else openAptSeq(hid); }, 300);
  }

  /* ---------- 家の画面・建物の画面から入るボタン ---------- */
  window.openAptWizard = openWizard;
  window.openConvertApt = hid => openWizard(hid);   // 「アパート・マンションに変える」も、この画面にする
  window.aptQuickHtml = h => {
    if (!h || h.type !== 'house') return '';
    const n = nearby({ lat: h.lat, lng: h.lng }, h.terrId).list.length;
    return `<p class="q">気づいたこと</p><button class="btn block" data-aptwiz="${esc(h.id)}">アパート・マンションだった<small style="display:block;font-weight:400">集合住宅の一覧から えらべます${n ? `（古い候補 ${n}件も）` : ''}</small></button>`;
  };
  window.aptRoomsHtml = h => {
    if (!h || h.type !== 'apt') return '';
    const frames = h.units.length && h.units.every(u => FRAME.test(u));
    return `<button class="btn ${frames ? 'primary ' : ''}block" data-aptedit="${esc(h.id)}">${frames || !h.units.length ? '部屋番号を入れる（階ごとにまとめて）' : '部屋を足す・直す・まとめて作る'}</button>`;
  };
  window.aptCandCount = candCount;
  window.aptNearby = nearby;
  window.aptCandHtml = x => `<button class="aw-cand" data-ci="${esc(x.c.i)}"><b>${esc(x.c.n || '（名前なし）')}</b><span>${dTxt(x.d)}</span>${tags(x.c)}</button>`;
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('[data-aptwiz]');
    if (a) { e.preventDefault(); openWizard(a.dataset.aptwiz); return; }
    const b = e.target.closest && e.target.closest('[data-aptedit]');
    if (b) { e.preventDefault(); openWizard(b.dataset.aptedit); }
  });
})();
