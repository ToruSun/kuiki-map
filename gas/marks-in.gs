/* =========================================================
   marks-in.gs  印の一覧（尊重・注意・訪問しない・外国語）のスプレッドシートからの取り込みの口

   ・会衆の取り込み用スプレッドシートの Apps Script が、印の一覧のシートを読み、決まった形で送る（action: 'mk_sync'）
   ・鍵は、外の一覧（gaibu.gs）と同じ「取り込みの鍵」（gbKeyOk_）。鍵でできるのは取り込みだけ
   ・サーバーは届いた行をシート「marks_in」に置くだけ（id＝元~行の印）。場所を調べる・家につなぐ・印を入れるのは
     区域係の画面（shirushi.js）がする（サーバーは地番の地図を持たないため。外の一覧と同じ分担）
   ・一覧から消えた行は gone: true（「一覧にない」）。届いた行の中身が変わったら ch（変わった日時）を付けなおす
   ・送るのは、住所・部屋・区域番号・種類・言語・メモ・緯度経度だけ。名前・電話番号は送らない（送る側で読まない）

   送る形：{ key, src: '元（英数字12字まで）', label: '一覧の名前', dry: true で確かめだけ,
             rows: [{ k: '行の印（英数字・._- 40字まで。なければ住所＋部屋＋種類から作る）', kind: 'dnc'|'cau'|'skip'|'lang'|'',
                      addr, room, no, lang, memo, lat, lng }] }
   返事：{ ok, n: { rows, add, upd, gone, same, rej } }
   区域係の画面から：mk_list（届いた一覧と行）・mk_src_del（その一覧をやめる：届いた行を消す。入れた印はそのまま。画面が先に外す）
   ========================================================= */
const MK_SHEET = 'marks_in';
const MK_KINDS = ['dnc', 'cau', 'skip', 'lang', ''];
const MK_MAX_ROWS = 3000;

function mkRead_() { return readCol_(MK_SHEET); }
function mkWrite_(map, ups, uid) {
  if (!ups.length) return;
  const sh = dataSheet_(MK_SHEET), now = new Date(), appends = [], put = [];
  ups.forEach(function (p) {
    const row = [p[0], JSON.stringify(p[1]), now, uid];
    const cur = map.get(p[0]);
    if (cur && cur.row > 0) put.push([cur.row, row]);
    else appends.push(row);
    map.set(p[0], { row: cur ? cur.row : -1, data: p[1], at: now, by: uid });
  });
  writeRowsAt_(sh, put);
  if (appends.length) sh.getRange(sh.getLastRow() + 1, 1, appends.length, 4).setValues(appends);
}

function mkNum_(v) { const n = Number(v); return v !== null && v !== '' && v !== undefined && isFinite(n) ? Math.round(n * 1e6) / 1e6 : null; }
function mkClean_(r) {
  if (!r || typeof r !== 'object') return null;
  const o = {
    kind: MK_KINDS.indexOf(String(r.kind || '')) >= 0 ? String(r.kind || '') : '',
    addr: str_(r.addr, 120), room: str_(r.room, 20), no: str_(r.no, 20),
    lang: str_(r.lang, 30), memo: str_(r.memo, 80).replace(/[\r\n]+/g, ' ')
  };
  const la = mkNum_(r.lat), ln = mkNum_(r.lng);
  if (la !== null && ln !== null && Math.abs(la) <= 90 && Math.abs(ln) <= 180 && (la || ln)) { o.lat = la; o.lng = ln; }
  if (!o.addr && o.lat === undefined) return null; // 場所の手がかりがない行は受けない
  let k = String(r.k || '');
  if (!GB_K_RE.test(k)) k = 'h' + gbH_([o.addr, o.room, o.kind, o.lat, o.lng].join('|'), 16);
  o.k = k;
  return o;
}
const mkSame_ = (a, b) => ['kind', 'addr', 'room', 'no', 'lang', 'memo', 'lat', 'lng'].every(function (f) { return String(a[f] === undefined ? '' : a[f]) === String(b[f] === undefined ? '' : b[f]); });

function mkSync_(req) {
  if (typeof gbKeyOk_ !== 'function' || !gbKeyOk_(req.key)) return { ok: false, error: 'auth' };
  const src = String(req.src || '');
  if (!GB_SRC_RE.test(src) || !Array.isArray(req.rows)) return { ok: false, error: 'bad_request' };
  if (req.rows.length > MK_MAX_ROWS) return { ok: false, error: 'too_many' };
  const label = str_(req.label, 40).replace(/[<>"'&]/g, '');
  const dry = req.dry === true;
  const rows = [], seen = {};
  let rej = 0;
  req.rows.forEach(function (r) { const c = mkClean_(r); if (!c) { rej++; return; } if (seen[c.k]) return; seen[c.k] = true; rows.push(c); });
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return { ok: false, error: 'busy' };
  try {
    const m = mkRead_(), nowIso = nowIso_(), ups = [], n = { rows: rows.length, add: 0, upd: 0, gone: 0, same: 0, rej: rej };
    rows.forEach(function (r) {
      const id = src + '~' + r.k, cur = m.get(id), old = cur && cur.data;
      if (old && !old.gone && mkSame_(old, r)) { n.same++; return; } // 同じ行は書きなおさない（ch はそのまま）
      if (old) n.upd++; else n.add++;
      ups.push([id, Object.assign({ src: src }, r, { at: nowIso, ch: nowIso })]);
    });
    m.forEach(function (x, id) {
      if (id.indexOf(src + '~') !== 0 || !x.data || seen[String(x.data.k)]) return;
      if (!x.data.gone) { n.gone++; ups.push([id, Object.assign({}, x.data, { gone: true, ch: nowIso })]); }
    });
    if (dry) return { ok: true, dry: true, n: n };
    mkWrite_(m, ups, 'imp');
    props_().setProperty('MK_SRC_' + src, JSON.stringify({ label: label, at: nowIso, n: rows.length }));
    return { ok: true, n: n };
  } finally { lock.releaseLock(); }
}

function mkApi_(user, req) {
  if (user.role !== 'admin') return { ok: false, error: 'admin' };
  if (req.action === 'mk_list') {
    const m = mkRead_(), rows = [], srcs = [], sp = props_().getProperties();
    m.forEach(function (x, id) { if (x.data && typeof x.data === 'object') rows.push(Object.assign({ id: id }, x.data)); });
    Object.keys(sp).forEach(function (k) {
      if (k.indexOf('MK_SRC_') !== 0) return;
      const v = parseJson_(sp[k], null) || {};
      srcs.push({ src: k.slice(7), label: v.label || '', at: v.at || '', n: v.n || 0 });
    });
    const keyAt = sp[GB_KEY_AT] || '';
    return { ok: true, rows: rows, srcs: srcs, key: { has: !!sp[GB_KEY_PROP], at: keyAt } };
  }
  if (req.action === 'mk_src_del') {
    const src = String(req.src || '');
    if (!GB_SRC_RE.test(src)) return { ok: false, error: 'bad_request' };
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(25000)) return { ok: false, error: 'busy' };
    try {
      const m = mkRead_(), del = [];
      m.forEach(function (x, id) { if (id.indexOf(src + '~') === 0 && x.row > 0) del.push(x.row); });
      if (del.length) deleteRowsFast_(dataSheet_(MK_SHEET), del);
      props_().deleteProperty('MK_SRC_' + src);
      return { ok: true, n: del.length };
    } finally { lock.releaseLock(); }
  }
  return { ok: false, error: 'unknown_action' };
}
