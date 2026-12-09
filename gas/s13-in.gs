/* =========================================================
   s13-in.gs  区域割り当ての記録（S-13）を、外の表から取り込む口

   ・会衆の区域記録のスプレッドシートの Apps Script が、表を読み、決まった形で送る（action: 's13_sync'）
     表の形（見出し・名前の書き方・枚数・メモなど）を読み分けるのは送る側だけ。ここは決まった形だけを受ける
   ・鍵は、外の一覧（gaibu.gs）と同じ「取り込みの鍵」（gbKeyOk_）。鍵でできるのは取り込みだけ
   ・届いた記録は、そのまま S-13 の紙の記録（s13 の kind:'a'）として入れる。区域係の画面での確かめはしない
     （区域係のスマホが、いつもの紙の記録と同じように、前回回り終えた日・紙の記録で貸出中を区域に書く）
   ・区域番号：その番号を親番号（t.pno。無ければ番号の「-」より前）に持つ枝番があれば、枝番すべてに入れる。
     なければ同じ番号の区域に入れる。番号は全角・横棒の種類・頭の0をそろえてくらべる
     だれでも回れる区域（S-13 に出ない）と、仮の区域（dummy）には入れない
   ・同じ元（src）から前に入れた記録のうち、今回届かなかったものは消す（表が正）
   ・今回の記録が入る区域の、手で転記した紙の記録（kind:'a'。取り込みでないもの）は消す（表で上書き）。
     アプリの貸し出し・返却の記録と、前回完了した日付（kind:'p'）は変えない
   ・グループ奉仕の名前でも、アプリの担当には渡さない（紙の記録として入れるだけ）

   送る形：{ key, src: '元（英数字12字まで）', label: '表の名前', dry: true で確かめだけ,
             rows: [{ k: '行の印（英数字・._- 40字まで。なければ番号＋名前＋割当日付から作る）',
                      no: '区域番号', name: '名前（30字まで）', a: '割当日付 YYYY-MM-DD', c: '完了日付 YYYY-MM-DD か空' }] }
   返事：{ ok, n: { rows, recs, terrs, add, upd, same, del, manual, rej, miss: [区域番号…] } }
     recs：枝番に分けたあとの記録の数・terrs：記録が入る区域の数・manual：上書きで消す手の転記の数
     miss：アプリに無い区域番号（50件まで）
   ========================================================= */
const S13IN_MAX_ROWS = 4000;

/* 区域番号をそろえる：全角→半角・いろいろな横棒→「-」・空白なし・数字の頭の0なし（「０１－２」→「1-2」） */
function s13InNo_(v) {
  return String(v == null ? '' : v).normalize('NFKC').replace(/[ー―‐−–—－]/g, '-').replace(/\s+/g, '')
    .replace(/\d+/g, function (d) { return String(Number(d)); }).slice(0, 20);
}
function s13InDay_(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : ''; }
function s13InPre_(src) { return 'x' + src + '.'; } // 取り込んだ記録の id の頭（手の転記は 's'＋番号）

function s13Sync_(req) {
  if (typeof gbKeyOk_ !== 'function' || !gbKeyOk_(req.key)) return { ok: false, error: 'auth' };
  const src = String(req.src || '');
  if (!GB_SRC_RE.test(src) || !Array.isArray(req.rows)) return { ok: false, error: 'bad_request' };
  if (req.rows.length > S13IN_MAX_ROWS) return { ok: false, error: 'too_many' };
  const label = str_(req.label, 40).replace(/[<>"'&]/g, '');
  const dry = req.dry === true;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return { ok: false, error: 'busy' };
  try {
    // 区域番号 → 区域（枝番があれば枝番すべて）
    const byNo = {}, byP = {};
    readCol_('territories').forEach(function (x) {
      const t = x.data;
      if (!t || !t.id || t.dummy || (t.special && t.special.open)) return;
      // 親番号：t.pno。無い枝番の区域（取り込み方によって付かない）は、番号の「-」より前
      const no = s13InNo_(t.no), p = s13InNo_(t.pno) || (no.indexOf('-') > 0 ? no.slice(0, no.indexOf('-')) : '');
      if (no) (byNo[no] = byNo[no] || []).push(t);
      if (p) (byP[p] = byP[p] || []).push(t);
    });
    const want = new Map(), covered = {}, miss = {}, seenK = {}, pre = s13InPre_(src);
    const n = { rows: 0, recs: 0, terrs: 0, add: 0, upd: 0, same: 0, del: 0, manual: 0, rej: 0, miss: [] };
    req.rows.forEach(function (r) {
      if (!r || typeof r !== 'object') { n.rej++; return; }
      const no = s13InNo_(r.no), name = str_(r.name, 30).replace(/[\r\n\t]+/g, ' ').trim();
      const a = s13InDay_(r.a), c = s13InDay_(r.c);
      if (!no || !name || !a || (c && c < a)) { n.rej++; return; }
      let k = String(r.k || '');
      if (!GB_K_RE.test(k)) k = gbH_([no, name, a].join('|'), 16);
      if (seenK[k]) return;
      seenK[k] = true;
      n.rows++;
      const ts = byP[no] || byNo[no];
      if (!ts) { miss[no] = true; return; }
      ts.forEach(function (t) {
        covered[t.id] = true;
        const id = pre + gbH_(k + '|' + t.id, 16);
        want.set(id, { id: id, kind: 'a', terrId: String(t.id), name: name, a: a, c: c, src: src });
      });
    });
    n.recs = want.size;
    n.terrs = Object.keys(covered).length;
    n.miss = Object.keys(miss).slice(0, 50);
    const cur = readCol_('s13'), ups = [], dels = [], nowIso = nowIso_();
    want.forEach(function (d, id) {
      const o = cur.get(id), od = o && o.data;
      if (od && od.kind === 'a' && od.terrId === d.terrId && od.name === d.name && od.a === d.a && (od.c || '') === d.c && od.src === src) { n.same++; return; }
      if (od) n.upd++; else n.add++;
      ups.push([id, Object.assign({}, d, { at: nowIso, by: 'imp' })]);
    });
    cur.forEach(function (x, id) {
      const d = x.data;
      if (!d) return;
      if (id.indexOf(pre) === 0) { if (!want.has(id)) { dels.push(id); n.del++; } return; }
      if (id.charAt(0) === 'x' || d.src) return; // ほかの元から取り込んだ記録はそのまま
      if (d.kind === 'a' && covered[String(d.terrId)]) { dels.push(id); n.manual++; } // 手で転記した紙の記録：表で上書き
    });
    if (dry) return { ok: true, dry: true, n: n };
    writeCol_('s13', cur, ups, dels, 'imp');
    props_().setProperty('S13_SRC_' + src, JSON.stringify({ label: label, at: nowIso, n: n.rows, recs: n.recs }));
    return { ok: true, n: n };
  } finally {
    lock.releaseLock();
  }
}
