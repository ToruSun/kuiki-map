/* =========================================================
   gaibu.gs  外の一覧からの取り込みの口

   会衆が別に使っている一覧（アパート・オートロックの訪問の記録など）を、移行のあいだ、何度でもアプリに入れるための口。
   一覧の形は会衆ごとにちがうので、本体は形を知らない。会衆の外のプログラム（区域係が用意する Apps Script）が一覧を読み、
   決まった形（建物・部屋・訪問の日付）にして送る。

   ・送るときは「取り込みの鍵」を使う（区域係の画面で作る。サーバーには照合値だけを置く）。鍵でできるのは、この取り込みだけ
   ・送られた建物とアプリの家の結びつきは、区域係が画面で決める（gb_list・gb_link）。結びついた建物の記録だけを入れる
   ・入れる記録：記録した人は「取り込み」（by: 'imp'）、印 src: 'imp'。id は 元・建物・部屋・日 から決まる（何回送っても同じ id）
     送られるたびに、その建物の取り込みの記録を、送られた内容に合わせる（足す・直す・消す）。アプリで入れた記録には手をふれない
     結んでいない建物（外した・取り込まない）の、前に入れた記録は消す。結び直せば、また入る
     同じ家・同じ部屋・同じ日（日本時間）に、アプリで入れた記録があれば、取り込みの分は入れない（二重にしない）
   ・部屋：アパートにない部屋を足す（部屋は消さない）。「1階」などの階の枠しかないアパートは、記録のない枠を部屋番号に置きかえる
     結びつけた家がアパートでなければ、アパートにする（仮の家の印は外す）
   ・オートロック：送られた建物が lock なら、アパートに印をつける（外さない）
   ・家の名前：一覧の名前を付けるのは、確定した結びつき・新しく置いたとき・係が選んで結んだとき。そのとき家に gbn（一覧から付けた名前）を残す。
     画面は「名前が同じ」を比べるとき、一覧から付けた名前（gb_list の named）は数えない（自分で付けた名前で自分に合うのを防ぐ）
   ・データ：シート「gaibu」（id＝元~建物。同期の記録 journal には乗せない。係の画面だけが gb_list で読む）
       { src, k, label, name, addr, lat, lng, lock, n: 部屋数, rooms: 部屋番号, nv: 記録数, hid: 家id, tmp: 仮で結んだ, skip, gone, at: 最後に届いた日時, res: 最後の結果,
         laddr: 一覧のリンクに入っていた住所（位置が入っていないリンクのとき。画面が住所で位置を調べるのに使う）,
         fix: { lat, lng, from: 'chiban'（地番の地図）|'addr'（住所で番地まで合った）|'hand'（係が地図で置いた・数字で入れた） },
         ed: { name, addr }（係が直した名前・住所。取り込みでは変えない。gb_edit）,
         same: ほかの行の id（地図にまだ無い建物どうしを「同じ建物」とまとめた。画面は same の行を、相手と一緒に結ぶ。gb_same）,
         tg: 建物のタグ（id の配列。gb_tag・gb_add。取り込みでは変えない。地図の家に結んだら家へ移す） }
       lat・lng は一覧から届いた位置（取り込みのたびに入れかわる）。fix は画面で直した位置で、取り込みでは変えない（gb_pos）

   送る形（action: 'gb_sync'。token の代わりに key）：
     { key, src: '元（英数字12字まで）', label: '一覧の名前', dry: true で確かめだけ, bid: '一覧のスプレッドシートの ID（あれば。建物の k が g＋シートの番号なら、画面がそのシートを開ける）',
       blds: [{ k: '建物（英数字・._- 40字まで）', name, addr, laddr: '一覧のリンクに入っていた住所', lat, lng, lock,
                rooms: [{ r: '101', v: [['2024-05-01', 'm' または 'a', 一覧にその日付を書いた時刻（ISO。その日のうちに書いたときだけ・なくてもよい）], …] }] }] }
     時刻のある記録は、その時刻・印 src: 'impt' で入れる（画面は時間帯に数える）。時刻のない記録は今までどおり正午・src: 'imp'
   1棟だけ（action: 'gb_push'。シートを書きかえたとき）：{ key, src, label, bid, bld: blds の1つ, hook }。返事は gb_sync と同じ（ほかの建物は変えない）
   アプリ → 一覧のシート：下の gbOutAdd_（結んだ家にアプリで入れた日付を、取り込み用プログラムのウェブアプリに書いてもらう）
   一覧が正：一覧に書けたアプリの記録（行の aw）の日付が、あとで一覧から消されたら、取り込みのときにアプリの記録も消す
   返事：{ ok, n: { blds, linked, wait, skip, add, upd, del, same, dup, rej }, blds: [{ k, st, add, upd, del, dup }] }
     st：linked（入れた）・new（まだ結びついていない）・skip（取り込まない）・nohouse（結んだ家がもうない）
   ========================================================= */
const GB_SHEET = 'gaibu';
const GB_USER = 'imp';                 // 取り込みの記録の「記録した人」（名簿にはいない。画面は「取り込み」と出す）
const GB_SRC = 'imp';                  // 取り込みの記録の印
const GB_SRC_T = 'impt';               // 取り込みの記録で、一覧に日付を書いた時刻が分かるもの（その時刻で入れる。画面は時間帯に数える）
function gbImpSrc_(s) { s = String(s || ''); return s === GB_SRC || s === GB_SRC_T; }
const GB_KEY_PROP = 'GB_KEY_HASH', GB_KEY_AT = 'GB_KEY_AT';
const GB_SRC_RE = /^[A-Za-z0-9_\-]{1,12}$/;
const GB_K_RE = /^[\w.\-]{1,40}$/;
// 一覧から消えた日付のうち、訪問日がこの日数より前のものは「整理」とみて、アプリの記録を残す（一覧の整理は2か月より前の日付だけを消す）。
// これより新しい日付が消えたときは「書きまちがいの直し」とみて、アプリからも消す（一覧が正）
const GB_KEEP_DAYS = 30;
const GB_MAX_BLD = 200, GB_MAX_ROOMS = 300, GB_MAX_VIS = 60;
const GB_FRAME_RE = /^(\d{1,2}階|\?|？)$/;   // 階の枠（apt-import.js が作る）
const GB_BK_MS = 3600000;              // まとめて直す前のバックアップ：この時間以内にあれば、作らない
const GB_TE = 'te';                    // 区域係が手で登録した集合住宅の元（取り込みでは送れない。一覧にない にならない）

function gbH_(s, n) { return hash_(s).replace(/[^A-Za-z0-9]/g, '').slice(0, n); }
/* 一覧のもとのシートの印（家の gs）：'スプレッドシートのID:シートの番号'。一覧の ID が分からない・k が g＋番号でないときは ''
   家に付けるので、伝道者の画面にも届く（「くわしく」の表示で、続けて入力の画面からシートを開く） */
function gbSheetRef_(src, k, bid) {
  if (!/^g\d+$/.test(String(k || ''))) return '';
  if (bid === undefined) { const v = parseJson_(props_().getProperty('GB_SRC_' + src), null); bid = v && v.bid; }
  return /^[A-Za-z0-9_-]{25,80}$/.test(String(bid || '')) ? String(bid) + ':' + String(k).slice(1) : '';
}
function gbPre_(src, k) { return 'imp.' + src + '.' + gbH_('k|' + k, 6) + '.'; }
function gbVid_(src, k, r, d) { return gbPre_(src, k) + gbH_(r + '|' + d, 10); }
function gbDay_(iso) { const t = Date.parse(iso); return isFinite(t) ? Utilities.formatDate(new Date(t), 'Asia/Tokyo', 'yyyy-MM-dd') : ''; }

/* ---------- 鍵 ---------- */
function gbKeyOk_(key) {
  const h = props_().getProperty(GB_KEY_PROP);
  if (!h || typeof key !== 'string' || key.length < 20 || key.length > 100) return false;
  return hash_('gb|' + key) === h;
}

/* ---------- シート ---------- */
function gbRead_() { return readCol_(GB_SHEET); } // id / data / 更新日時 / 更新した人（journal には書かない）
function gbWrite_(map, ups, uid) {
  if (!ups.length) return;
  const sh = dataSheet_(GB_SHEET), now = new Date(), appends = [], put = [];
  ups.forEach(function (p) {
    const row = [p[0], JSON.stringify(p[1]), now, uid];
    const cur = map.get(p[0]);
    if (cur && cur.row > 0) put.push([cur.row, row]);
    else appends.push(row);
    map.set(p[0], { row: cur ? cur.row : -1, data: p[1], at: now, by: uid });
  });
  writeRowsAt_(sh, put); // 多いときはまとめて1回で書く
  if (appends.length) sh.getRange(sh.getLastRow() + 1, 1, appends.length, 4).setValues(appends);
}

/* ---------- 受け取った建物をそろえる ---------- */
function gbNum_(v) { const n = Number(v); return v !== null && v !== '' && isFinite(n) ? Math.round(n * 1e6) / 1e6 : null; }
function gbClean_(b) {
  if (!b || typeof b !== 'object' || !GB_K_RE.test(String(b.k || ''))) return null;
  const lat = gbNum_(b.lat), lng = gbNum_(b.lng);
  const pos = lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  const maxT = Date.now() + DAY_MS, seenR = {};
  const rooms = [];
  (Array.isArray(b.rooms) ? b.rooms : []).slice(0, GB_MAX_ROOMS).forEach(function (x) {
    const r = str_(x && x.r, 12).trim();
    if (!r || UNIT_BAD_RE.test(r) || seenR[r]) return;
    seenR[r] = true;
    const byDay = {};
    // 多すぎるときは新しいほうを残す（古い日付から落とす）
    (Array.isArray(x.v) ? x.v : []).slice(-GB_MAX_VIS * 4).forEach(function (p) {
      if (!Array.isArray(p)) return;
      const d = String(p[0] || ''), res = p[1] === 'm' ? 'm' : p[1] === 'a' ? 'a' : '';
      if (!res || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
      const t = Date.parse(d + 'T03:00:00Z');
      if (!isFinite(t) || t < Date.UTC(2000, 0, 1) || t > maxT || gbDay_(new Date(t).toISOString()) !== d) return;
      // 3つめ：一覧にその日付を書いた時刻（取り込み用プログラムが、書いたその日のうちに見つけたときだけ送る）。同じ日（日本時間）で、先の時刻でないものだけ
      let tm = '';
      const ti = Date.parse(String(p[2] || ''));
      if (p[2] && isFinite(ti) && ti <= Date.now() + 10 * 60000 && gbDay_(new Date(ti).toISOString()) === d) tm = new Date(ti).toISOString();
      // 同じ日の「会えた」と「留守」は両方入れる（欄ごとに1件。時刻も欄ごと）
      const o = byDay[d + '|' + res];
      if (!o) byDay[d + '|' + res] = { d: d, res: res, tm: tm };
      else if (!o.tm && tm) o.tm = tm;
    });
    const room = { r: r };
    // x：一覧にある日付を欄ごとに（'日|m'・'日|a'。同じ日に両方あっても両方）。一覧が正の確かめに使う（gbSyncCore_ の aw）
    if (Array.isArray(x.x)) {
      room.x = x.x.map(String).filter(function (c) { return /^\d{4}-\d{2}-\d{2}\|[ma]$/.test(c); }).sort().slice(-GB_MAX_VIS * 2);
      // 前の版の取り込み用プログラムは、同じ日の2つめの欄を v に入れない：x から足す（時刻は分からない）
      room.x.forEach(function (c) {
        const ps = c.split('|');
        if (!byDay[c] && (byDay[ps[0] + '|m'] || byDay[ps[0] + '|a'])) byDay[c] = { d: ps[0], res: ps[1], tm: '' };
      });
    }
    room.v = Object.keys(byDay).sort().slice(-GB_MAX_VIS).map(function (k) { const y = byDay[k]; return y.tm ? [y.d, y.res, y.tm] : [y.d, y.res]; });
    rooms.push(room);
  });
  return {
    k: String(b.k), name: str_(b.name, 40).replace(/[<>"'&]/g, ''), addr: str_(b.addr, 80).replace(/[<>"'&]/g, ''),
    laddr: str_(b.laddr, 120).replace(/[<>"'&]/g, ''),
    lat: pos ? lat : null, lng: pos ? lng : null, lock: b.lock === true, rooms: rooms
  };
}

/* 部屋の並び：数字の部屋は数の順 */
function gbRoomCmp_(a, b) {
  const x = /^\d+$/.test(a) ? Number(a) : NaN, y = /^\d+$/.test(b) ? Number(b) : NaN;
  if (isFinite(x) && isFinite(y)) return x - y;
  if (isFinite(x)) return -1;
  if (isFinite(y)) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}
/* アパートの部屋に、送られた部屋を足す。階の枠だけのときは、記録のない枠を部屋番号に置きかえる */
function gbUnits_(cur, rooms, recUnits) {
  cur = (cur || []).map(String);
  const want = rooms.slice().sort(gbRoomCmp_);
  if (!want.length) return cur;
  const onlyFrames = cur.length > 0 && cur.every(function (u) { return GB_FRAME_RE.test(u); });
  const base = onlyFrames ? cur.filter(function (u) { return recUnits[u]; }) : cur;
  const have = {};
  base.forEach(function (u) { have[u] = true; });
  const out = base.concat(want.filter(function (u) { return !have[u]; }));
  const seen = {};
  return out.filter(function (u) { if (seen[u]) return false; seen[u] = true; return true; }).slice(0, 300);
}

/* ---------- 受け付け：外のプログラムから ---------- */
function gbSync_(req) {
  if (!gbKeyOk_(req.key)) return { ok: false, error: 'auth' };
  const src = String(req.src || '');
  if (!GB_SRC_RE.test(src) || src === GB_TE || !Array.isArray(req.blds)) return { ok: false, error: 'bad_request' };
  if (req.blds.length > GB_MAX_BLD) return { ok: false, error: 'too_many' };
  const label = str_(req.label, 40).replace(/[<>"'&]/g, '');
  const dry = req.dry === true;
  const blds = [], seenK = {};
  req.blds.forEach(function (b) { const c = gbClean_(b); if (c && !seenK[c.k]) { seenK[c.k] = true; blds.push(c); } });

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return { ok: false, error: 'busy' };
  const bid = /^[A-Za-z0-9_-]{25,80}$/.test(String(req.bid || '')) ? String(req.bid) : ''; // 一覧のスプレッドシートの ID（画面から元のシートを開くため。古い取り込み用プログラムは送らない）
  // 問い合わせ先（取り込み用プログラムのウェブアプリ）と合言葉：画面の「取り込む」で、1棟だけをその場で聞くため（gbPull_）
  if (!dry) gbHookSave_(src, req.hook);
  try { return gbSyncCore_(src, label, blds, dry, bid); } finally { lock.releaseLock(); }
}
function gbHookSave_(src, hk) {
  hk = hk || {};
  if (/^https:\/\/[^\s"'<>]{10,300}$/.test(String(hk.url || '')) && /^[A-Za-z0-9_-]{24,80}$/.test(String(hk.sec || '')))
    props_().setProperty('GB_HOOK_' + src, JSON.stringify({ url: String(hk.url), sec: String(hk.sec) }));
}

/* ---------- 一覧のシートを書きかえたとき：その1棟だけ（action: 'gb_push'） ----------
   取り込み用プログラムが、シートの編集のたびに { key, src, label, bid, bld: 送る形の1棟, hook } を送る。
   その建物だけを取り込む（gbSyncCore_ の part。ほかの建物に「一覧にない」を付けない） */
function gbPush_(req) {
  const t0 = Date.now();
  if (!gbKeyOk_(req.key)) return { ok: false, error: 'auth' };
  const src = String(req.src || '');
  if (!GB_SRC_RE.test(src) || src === GB_TE) return { ok: false, error: 'bad_request' };
  const b = gbClean_(req.bld);
  if (!b) return { ok: false, error: 'bad_request' };
  const label = str_(req.label, 40).replace(/[<>"'&]/g, '');
  const bid = /^[A-Za-z0-9_-]{25,80}$/.test(String(req.bid || '')) ? String(req.bid) : '';
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return { ok: false, error: 'busy' };
  const t1 = Date.now();
  gbHookSave_(src, req.hook);
  let res;
  try { res = gbSyncCore_(src, label, [b], false, bid, 'push'); } finally { lock.releaseLock(); }
  if (res && res.ok) res.ms = { wait: t1 - t0, run: Date.now() - t1 }; // かかった時間（取り込み用プログラムが「最後の結果」に出す。速くするための目安）
  return res;
}

/* part：その建物だけの取り込み（gbPull_）。送られなかった建物に「一覧にない」を付けず、届いた一覧の数も変えない */
function gbSyncCore_(src, label, blds, dry, bid, part) {
  const T = { t: Date.now() }, lap = function (k) { const n = Date.now(); T[k] = (T[k] || 0) + n - T.t; T.t = n; }; // かかった時間（返事の ms.p）
  const sbid = bid || (parseJson_(props_().getProperty('GB_SRC_' + src), null) || {}).bid || ''; // 一覧の ID（今回送られなければ、前に届いた値）
  const gm = gbRead_();
  lap('gb');
  const nowIso = nowIso_();
  const ctx = { cols: {}, hcache: new Map() };
  // 結びついた家（多いときは家のシートを1回で読む。1軒ずつ探すと、建物の多い一覧で何十秒もかかる）
  prefetchHouses_(ctx, blds.map(function (b) { const x = gm.get(src + '~' + b.k); return x && x.data && !x.data.skip && x.data.hid ? String(x.data.hid) : ''; }).filter(Boolean));
  const linked = []; // { b, row, hid, hd }
  const out = [];
  blds.forEach(function (b) {
    const id = src + '~' + b.k, cur = gm.get(id), d = cur && cur.data ? cur.data : {};
    const o = { k: b.k, st: 'new', add: 0, upd: 0, del: 0, dup: 0, adel: 0 };
    if (d.skip) o.st = 'skip';
    else if (d.hid) {
      const hd = houseData_(ctx, d.hid);
      if (!hd) o.st = 'nohouse';
      else { o.st = 'linked'; linked.push({ b: b, hid: String(d.hid), hd: hd, o: o, ename: d.ed && d.ed.name ? d.ed.name : '', tmp: !!d.tmp }); }
    }
    out.push(o);
  });
  // 結んでいない（外した・取り込まない）建物の、前に入れた記録は消す（記録は、結んだ家にだけ入る）
  const skipKs = {};
  out.forEach(function (o) { if (o.st === 'skip' || o.st === 'new') skipKs[gbPre_(src, o.k)] = o; });

  // 訪問記録を1回だけ読む：この元の取り込みの記録と、結びついた家のアプリの記録（二重にしないため）
  const hids = {};
  linked.forEach(function (x) { hids[x.hid] = true; });
  const pre = 'imp.' + src + '.';
  const mine = {};       // id → { data }（この元の取り込みの記録）
  const appDay = {};     // 家|部屋|日|結果（m・a・refused）→ true（アプリで入れた記録。同じ日・同じ結果の一覧の記録は入れない）
  const appVis = {};     // 家|部屋|日 → [{ id, result }]（アプリで入れた記録。一覧から消された日付の記録を消すため）
  const recUnits = {};   // 家 → { 部屋: true }（記録のある部屋）
  const vsh = dataSheet_('visits'), vn = vsh.getLastRow();
  const scan = function (r) {
      const id = String(r[0]), s = String(r[1]);
      const isMine = id.indexOf(pre) === 0;
      const m = s.match(/"houseId":"([^"]+)"/);
      const hid = m ? m[1] : '';
      if (!isMine && !hids[hid]) return;
      const v = parseJson_(s, null);
      if (!v) return;
      if (isMine) { mine[id] = v; return; }
      if (String(v.houseId) !== hid) return;
      const u = String(v.unit || '');
      (recUnits[hid] || (recUnits[hid] = {}))[u] = true;
      if (!gbImpSrc_(v.src)) {
        const ak = hid + '|' + u + '|' + gbDay_(v.at);
        appDay[ak + '|' + (v.result === 'met' ? 'm' : v.result === 'away' ? 'a' : v.result)] = id; // 家|部屋|日|結果 → アプリの記録の id
        (appVis[ak] || (appVis[ak] = [])).push({ id: id, result: v.result });
      }
  };
  lap('house');
  if (vn >= 2) {
    // その建物だけの取り込み（part）：会衆全体の記録は読まず、この建物の取り込みの記録と、結んだ家の記録の行だけを探して読む
    const few = part ? gbVisitRows_(vsh, vn, blds.map(function (b) { return gbPre_(src, b.k); }), Object.keys(hids)) : null;
    if (few) few.forEach(scan);
    else vsh.getRange(2, 1, vn - 1, 2).getValues().forEach(scan);
  }

  lap('vis');
  const vups = [], vdels = [], hups = [], awNew = {}; // awNew：建物（k）→ 一覧に載っているアプリの記録の印（変わったものだけ）
  let same = 0;
  linked.forEach(function (x) {
    const b = x.b, hid = x.hid, hd = x.hd, o = x.o, bp = gbPre_(src, b.k);
    const want = {};
    // 一覧が正：アプリで入れて一覧に書けた記録（aw：'部屋|日|m または a'。gbOutSend_ が付ける）が、一覧から消されていたら、アプリの記録も消す
    // （会えた・留守だけ。尊重は一覧に書かないので消さない）。まだ一覧に書けていない記録は aw に無いので、消さない。
    // 一覧は同じ日の「会えた」と「訪問した」を1件にまとめて送るので、欄ごとの有無は部屋の x（'日|m'・'日|a'）で見る（古い取り込み用プログラムは x を送らない：日だけで見る）。
    // 消したアプリの記録（gone：家|部屋|日|結果）と同じ日・同じ結果の一覧の記録は、この取り込みで入れる
    const gone = {};
    // 会えた日付は1つだけ残して、新しい日付に書きかえる使い方：その部屋の会えた日付に、消えた日付より新しいものがあれば
    // 「書きかえ（新しい訪問）」とみて、前の会えたの記録は消さない（アプリが書きかえたときも同じ）
    const metNew = {};
    b.rooms.forEach(function (rm) {
      rm.v.forEach(function (p) { if (p[1] === 'm' && (!metNew[rm.r] || p[0] > metNew[rm.r])) metNew[rm.r] = p[0]; });
    });
    const metKept = function (room, day) { return !!metNew[room] && metNew[room] > day; };
    const row = gm.get(src + '~' + b.k), aw0 = row && row.data && Array.isArray(row.data.aw) ? row.data.aw : [];
    if (aw0.length) {
      const inDay = {}, inCell = {}, hasX = {}, old = gbDay_(new Date(Date.now() - 800 * DAY_MS).toISOString()), keep0 = gbDay_(new Date(Date.now() - GB_KEEP_DAYS * DAY_MS).toISOString());
      b.rooms.forEach(function (rm) {
        rm.v.forEach(function (p) { inDay[rm.r + '|' + p[0]] = true; });
        if (rm.x) { hasX[rm.r] = true; rm.x.forEach(function (c) { inCell[rm.r + '|' + c] = true; }); }
      });
      const code = function (r) { return r === 'met' ? 'm' : r === 'away' ? 'a' : ''; };
      const inSheet = function (room, day, c) { return hasX[room] ? !!inCell[room + '|' + day + '|' + c] : !!inDay[room + '|' + day]; };
      awNew[b.k] = aw0.filter(function (k) {
        const ps = String(k).split('|'), room = ps[0], day = ps[1], res = ps[2] || ''; // res の無い印（前の版）は、記録の結果で見る
        const list = (appVis[hid + '|' + room + '|' + day] || []).filter(function (a) { return code(a.result) && (!res || code(a.result) === res); });
        let keep = false;
        if (day < keep0 && !inSheet(room, day, res || 'm') && !inSheet(room, day, res || 'a')) return false; // 整理で消えた古い日付：アプリの記録は残し、印だけ外す
        if (res === 'm' && !inSheet(room, day, 'm') && metKept(room, day)) return false; // 会えた日付を新しい日付に書きかえた：前の記録は残し、印だけ外す
        list.forEach(function (a) {
          if (inSheet(room, day, code(a.result))) { keep = true; return; }
          o.adel++; vdels.push(a.id); gone[hid + '|' + room + '|' + day + '|' + code(a.result)] = true;
        });
        if (!list.length) keep = res ? inSheet(room, day, res) : !!inDay[room + '|' + day];
        return keep && day >= old; // 古すぎる印は捨てる（記録は消さない）
      });
    }
    b.rooms.forEach(function (rm) {
      rm.v.forEach(function (p) {
        // 一覧が正：同じ部屋・同じ日・同じ結果のアプリの記録があるときだけ、一覧の分は入れない（二重にしない）。結果がちがえば一覧の分も入れる
        // 尊重（refused）のアプリの記録がある日は、一覧の分を入れない（尊重は一覧に書かない・区域係が別に扱う）
        const dk = hid + '|' + rm.r + '|' + p[0];
        if ((appDay[dk + '|' + p[1]] && !gone[dk + '|' + p[1]]) || appDay[dk + '|refused']) {
          o.dup++;
          // どの部屋が重なったか（取り込み用プログラムが「最後の結果」に出す。アプリに見えない記録が重なっていないか確かめるため）
          if ((o.dupr || (o.dupr = [])).length < 10) o.dupr.push(rm.r + (p[1] === 'm' ? '会えた' : '留守') + (appDay[dk + '|refused'] ? '・尊重' : '') + '（' + String(appDay[dk + '|refused'] || appDay[dk + '|' + p[1]]).slice(-6) + '）');
          return;
        }
        // 記録の id：その日の1件め（会えたがあれば会えた）は日だけで（前からの id）、同じ日の2つめ（留守）は日と結果で
        const id = p[1] === 'a' && rm.v.some(function (q) { return q[0] === p[0] && q[1] === 'm'; }) ? gbVid_(src, b.k, rm.r, p[0] + '|a') : gbVid_(src, b.k, rm.r, p[0]);
        // 時刻が分かる（一覧に書いた時刻）ときはその時刻で、分からないときは今までどおり正午（画面は時間帯に数えない）
        want[id] = { id: id, houseId: hid, unit: rm.r, result: p[1] === 'm' ? 'met' : 'away', at: p[2] ? p[2] : p[0] + 'T03:00:00.000Z', by: GB_USER, src: p[2] ? GB_SRC_T : GB_SRC };
      });
    });
    Object.keys(want).forEach(function (id) {
      const w = want[id], c = mine[id];
      if (hd.terrId) w.t = String(hd.terrId);
      if (!c) { o.add++; vups.push(w); return; }
      if (String(c.houseId) === w.houseId && String(c.unit || '') === w.unit && c.result === w.result && c.at === w.at && String(c.src || '') === w.src && String(c.t || '') === String(w.t || '') && !c.oc) { same++; return; }
      o.upd++; vups.push(w);
    });
    const keepDay = gbDay_(new Date(Date.now() - GB_KEEP_DAYS * DAY_MS).toISOString());
    Object.keys(mine).forEach(function (id) {
      if (id.indexOf(bp) !== 0 || want[id]) return;
      if (gbDay_(String(mine[id].at || '')) < keepDay) return;
      if (mine[id].result === 'met' && metKept(String(mine[id].unit), gbDay_(String(mine[id].at || '')))) return; // 会えた日付を書きかえた：前の会えたは残す // 整理で一覧から消えた古い日付：アプリには訪問の記録として残す（GB_KEEP_DAYS）
      o.del++; vdels.push(id);
    });
    // 家：部屋・オートロック・アパートにする
    const units = gbUnits_(hd.units, b.rooms.map(function (rm) { return rm.r; }), recUnits[hid] || {});
    const nh = Object.assign({}, hd, { type: 'apt', units: units });
    if (b.lock) nh.lock = true;
    delete nh.prov;
    const ename = x.ename || b.name;
    if (!hd.label && ename && !x.tmp) { nh.label = ename; nh.gbn = str_(ename, 40); } // 仮のあいだは、家に名前を付けない
    const gref = gbSheetRef_(src, b.k, sbid);
    if (gref && !x.tmp) nh.gs = gref; // もとのシートの印（仮のあいだは付けない）
    if (stable_(nh) !== stable_(hd)) hups.push(Object.assign({ id: hid }, nh));
  });
  Object.keys(mine).forEach(function (id) {
    Object.keys(skipKs).forEach(function (p) { if (id.indexOf(p) === 0) { skipKs[p].del++; vdels.push(id); } });
  });

  lap('plan');
  let rej = 0, why = {};
  if (!dry && (vups.length || vdels.length || hups.length)) {
    // 直す記録：サーバーは、少し前に書いた記録を「送り直し」として飛ばすので、その覚えを消してから送る
    // 新しく入れる記録も消す：前に書いた記録が消されたあと（6時間のうち）に入れ直すと、覚えのせいで黙って飛ばされていた
    const updIds = vups.map(function (w) { return 'vi_' + w.id; });
    if (updIds.length) { try { CacheService.getScriptCache().removeAll(updIds); } catch (e) { /* 消せなければ次の取り込みで直る */ } }
    const user = { id: GB_USER, role: 'admin', name: '取り込み', active: true };
    const res = applyChanges_(user, { houses: hups.length ? { up: hups } : undefined, visits: { up: vups, del: vdels } }, { re: true, gb: true });
    rej = (res.rejected || []).length;
    (res.rejected || []).forEach(function (x) { const w = String(x.c || '') + ':' + String(x.why || ''); why[w] = (why[w] || 0) + 1; });
    if (rej) console.warn('外の一覧の取り込みで、入れられなかったもの：' + rej + '件 ' + JSON.stringify(why));
  }

  lap('apply');
  // 建物の一覧を書く（結びつき・取り込まない は残す）
  if (!dry) {
    const ups = [], here = {};
    blds.forEach(function (b, i) {
      const id = src + '~' + b.k, cur = gm.get(id), d = cur && cur.data ? cur.data : {};
      here[id] = true;
      const nv = b.rooms.reduce(function (a, rm) { return a + rm.v.length; }, 0);
      const o = out[i];
      ups.push([id, {
        src: src, k: b.k, label: label, name: b.name, addr: b.addr, laddr: b.laddr, lat: b.lat, lng: b.lng, lock: b.lock,
        n: b.rooms.length, rooms: b.rooms.map(function (rm) { return rm.r; }), nv: nv, hid: d.hid || '', tmp: !!d.tmp, skip: !!d.skip, at: nowIso, fix: d.fix || null, ed: d.ed || null, same: d.same || '',
        tg: Array.isArray(d.tg) && d.tg.length ? d.tg : undefined, // 建物のタグ（取り込みでは変えない）
        aw: awNew[b.k] ? (awNew[b.k].length ? awNew[b.k] : undefined) : (Array.isArray(d.aw) && d.aw.length ? d.aw : undefined), // アプリの記録のうち一覧に書けたもの（'部屋|日'）
        res: { st: o.st, add: o.add, upd: o.upd, del: o.del, dup: o.dup }
      }]);
    });
    if (!part) gm.forEach(function (x, id) { // 一覧からなくなった建物
      if (id.indexOf(src + '~') === 0 && !here[id] && x.data && !x.data.gone) ups.push([id, Object.assign({}, x.data, { gone: true })]);
    });
    gbWrite_(gm, ups, GB_USER);
    const sp = props_();
    const old = parseJson_(sp.getProperty('GB_SRC_' + src), null) || {};
    if (!part) sp.setProperty('GB_SRC_' + src, JSON.stringify({ label: label, at: nowIso, n: blds.length, bid: bid || old.bid || '' }));
  }

  const n = { blds: blds.length, linked: 0, wait: 0, skip: 0, add: 0, upd: 0, del: 0, same: same, dup: 0, rej: rej, adel: 0 };
  out.forEach(function (o) {
    if (o.st === 'linked') n.linked++; else if (o.st === 'skip') n.skip++; else n.wait++;
    n.add += o.add; n.upd += o.upd; n.del += o.del; n.dup += o.dup; n.adel += o.adel;
  });
  lap('write');
  const ret = { ok: true, dry: dry, n: n, blds: out, p: { gb: T.gb, house: T.house, vis: T.vis, plan: T.plan, apply: T.apply, write: T.write } };
  if (rej) ret.why = why;
  // その建物だけの取り込み（gb_pull）：書いたあと、この建物の取り込みの記録がシートに何件あるかを数えて返す（記録が画面に出ないときに調べるため）。
  // シートを書いたときの送信（push）は数えない（ロックの中で記録のシートをもう一度探すので、数秒かかる）
  if (part && part !== 'push' && !dry) {
    try {
      const vn2 = vsh.getLastRow(), hidOf = {};
      linked.forEach(function (x) { hidOf[gbPre_(src, x.b.k)] = x.hid; });
      const rows = vn2 >= 2 ? gbVisitRows_(vsh, vn2, Object.keys(hidOf), []) : [];
      let have = 0, other = 0;
      (rows || []).forEach(function (r) {
        const id = String(r[0]), p = Object.keys(hidOf).filter(function (q) { return id.indexOf(q) === 0; })[0];
        if (!p) return;
        const v = parseJson_(String(r[1]), null);
        if (v && String(v.houseId) === hidOf[p]) have++; else other++;
      });
      ret.have = have; if (other) ret.other = other;
    } catch (e) { console.warn('取り込んだ記録を数えられませんでした：' + e); }
  }
  return ret;
}

/* ---------- 区域係の画面から ---------- */
function gbApi_(user, req) {
  if (req.action === 'gb_pull') return gbPull_(user, req); // だれでも（続けて入力の画面の「取り込む」）
  // gb_near・gb_tmp_link もだれでも（下の gbNear_・gbTmpLink_）。ほかは区域係だけ
  if (req.action === 'gb_near') { // だれでも（アパートの登録の「候補を見る」）
    if (!rateOk_('gb_near')) return { ok: false, error: 'slow' };
    return gbNear_(user, req);
  }
  if (req.action === 'gb_tmp_link') { // だれでも（「候補を見る」でえらんだ建物を、登録したアパートに仮で結ぶ）
    if (!rateOk_('gb_tmp_link')) return { ok: false, error: 'slow' };
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(25000)) return { ok: false, error: 'busy' };
    try { return gbTmpLink_(user, req); } finally { lock.releaseLock(); }
  }
  if (user.role !== 'admin') return { ok: false, error: 'admin' };
  const a = req.action;
  if (a === 'gb_list') return gbList_();
  if (a === 'gb_key') {
    const key = newToken_();
    props_().setProperty(GB_KEY_PROP, hash_('gb|' + key));
    props_().setProperty(GB_KEY_AT, nowIso_());
    gbOpsLog_(user, '鍵を作り直した');
    return { ok: true, key: key };
  }
  if (a === 'gb_key_del') {
    props_().deleteProperty(GB_KEY_PROP);
    props_().deleteProperty(GB_KEY_AT);
    gbOpsLog_(user, '鍵を止めた');
    return { ok: true };
  }
  if (a === 'gb_edit') {
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(25000)) return { ok: false, error: 'busy' };
    try { return gbEdit_(user, req.items); } finally { lock.releaseLock(); }
  }
  if (a === 'gb_same') {
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(25000)) return { ok: false, error: 'busy' };
    try { return gbSame_(user, req.items); } finally { lock.releaseLock(); }
  }
  if (a === 'gb_pos') {
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(25000)) return { ok: false, error: 'busy' };
    try { return gbPos_(user, req.items); } finally { lock.releaseLock(); }
  }
  if (a === 'gb_bk') { // 集合住宅の一覧で、まとめて空にする・消す前のバックアップ（GB_BK_MS 以内にあれば作らない）
    const last = Date.parse(props_().getProperty('BACKUP_LAST') || '');
    if (isFinite(last) && Date.now() - last < GB_BK_MS) return { ok: true, made: false };
    try { makeBackup_('まとめて直す前'); return { ok: true, made: true }; }
    catch (e) { return { ok: false, error: 'backup', msg: str_((e && e.message) || e, 120) }; }
  }
  if (a === 'gb_src_del') { // 届いた一覧をやめる（取り込み用のスプレッドシートから外した一覧の、建物と取り込んだ記録を消す）
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(25000)) return { ok: false, error: 'busy' };
    try { return gbSrcDel_(user, req.src, !!req.dry); } finally { lock.releaseLock(); }
  }
  if (a === 'gb_add' || a === 'gb_del') {
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(25000)) return { ok: false, error: 'busy' };
    try { return a === 'gb_add' ? gbAdd_(user, req.item) : Array.isArray(req.ids) ? gbDelMany_(user, req.ids) : gbDel_(user, req.id); } finally { lock.releaseLock(); }
  }
  if (a === 'gb_tag') { // 選んだ建物に、タグをまとめて付ける・外す（1回で）
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(25000)) return { ok: false, error: 'busy' };
    try { return gbTag_(user, req.ids, req.tag, req.on === true); } finally { lock.releaseLock(); }
  }
  if (a === 'gb_link') {
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(25000)) return { ok: false, error: 'busy' };
    try { return gbLink_(user, req.items); } finally { lock.releaseLock(); }
  }
  return { ok: false, error: 'unknown_action' };
}

/* 鍵を作った・止めたことを、設定の変更履歴（operations）に1行残す（鍵そのものは残さない） */
function gbOpsLog_(user, what) {
  try {
    const sh = opsSheet_(), first = Math.max(2, sh.getLastRow() + 1);
    if (first > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 50);
    sh.getRange(first, 1, 1, 5).setValues([[Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm'), user.name || user.id, '外の一覧の取り込みの鍵', '', what]]);
  } catch (e) { /* 残せなくても止めない */ }
}

function gbList_() {
  const gm = gbRead_(), sp = props_().getProperties(), blds = [], srcs = [];
  gm.forEach(function (x, id) { if (x.data && typeof x.data === 'object') blds.push(Object.assign({ id: id }, x.data)); });
  return gbListOut_(sp, blds, srcs);
}
/* 一覧から付けた名前の家：gbn（一覧から付けた名前）と今の名前が同じ家。
   gbn を残す前に付いた名前は、外の一覧から作った家（id が hg）・最後に取り込み（imp）が直した家のうち、名前が一覧の建物名と同じもの */
function gbNamed_(blds) {
  const names = {}, out = [];
  const nz = function (t) { return String(t || '').normalize('NFKC').toLowerCase().replace(/[\s・･\-ー―‐－〜~()（）]/g, ''); };
  blds.forEach(function (b) { [b.name, b.ed && b.ed.name].forEach(function (n) { if (n) names[nz(n)] = true; }); });
  const sh = dataSheet_('houses'), n = sh.getLastRow();
  if (n < 2) return out;
  sh.getRange(2, 1, n - 1, 4).getValues().forEach(function (r) {
    const id = String(r[0] || ''), s = String(r[1] || '');
    const cand = s.indexOf('"gbn"') >= 0 || id.indexOf('hg') === 0 || String(r[3]) === GB_USER;
    if (!cand) return;
    const h = parseJson_(s, null);
    if (!h || !h.label) return;
    if ((h.gbn && nz(h.gbn) === nz(h.label)) || (!h.gbn && names[nz(h.label)])) out.push(id);
  });
  return out;
}
function gbListOut_(sp, blds, srcs) {
  Object.keys(sp).forEach(function (k) {
    if (k.indexOf('GB_SRC_') !== 0) return;
    const v = parseJson_(sp[k], null);
    if (v) srcs.push(Object.assign({ src: k.slice(7) }, v));
  });
  let named = [];
  try { named = gbNamed_(blds); } catch (e) { console.warn('一覧から付けた名前を確かめられませんでした：' + e); }
  return { ok: true, key: { has: !!sp[GB_KEY_PROP], at: sp[GB_KEY_AT] || '' }, srcs: srcs, blds: blds, named: named };
}

/* items: [{ id: '元~建物', hid: '家id' または '', skip: true|false, make: true（建物の場所に新しいアパートを置く）, terrId, tmp: true（仮で結ぶ。あとで係が確かめる）,
             apply: true（係が選んで結んだ：家の名前・部屋・オートロックを、すぐ一覧の建物に合わせる）,
             nm: true（仮から確定するとき、家にちがう名前があっても一覧の名前に変える。名前が空の家には nm が無くても付ける） }]（まとめて送れる）
   make：家はサーバーで作る（画面で作ると、サーバーに届くまで結べないため）。区域は画面が場所から決めて送る */
function gbLink_(user, items) {
  if (!Array.isArray(items) || !items.length || items.length > 300) return { ok: false, error: 'bad_request' };
  const gm = gbRead_(), ups = [], bad = [], made = [], mk = [], madeIds = {}, prev = {};
  const terrs = readCol_('territories');
  // 結ぶ先の家があるか：多いときは、家の番号の列を1回だけ読む（1軒ずつ探すと、100軒で何十秒もかかる）
  let hidSet = null;
  const want = items.filter(function (it) { return it && it.hid && !it.make; });
  if (want.length > 3) {
    hidSet = {};
    const hsh = dataSheet_('houses'), hn = hsh.getLastRow();
    if (hn >= 2) hsh.getRange(2, 1, hn - 1, 1).getValues().forEach(function (r) { if (r[0] !== '') hidSet[String(r[0])] = true; });
  }
  const hasHouse = function (hid) { return hidSet ? !!hidSet[hid] : !!findRow_('houses', hid); };
  items.forEach(function (it) { const x = gm.get(String(it && it.id || '')); if (x && x.data) prev[String(it.id)] = x.data; });
  items.forEach(function (it) {
    const id = String(it && it.id || ''), cur = gm.get(id);
    if (!cur || !cur.data) { bad.push(id); return; }
    let hid = String(it.hid || '');
    if (it.make) {
      const b = Object.assign({}, cur.data, cur.data.fix && cur.data.fix.lat != null ? { lat: cur.data.fix.lat, lng: cur.data.fix.lng } : {}); // 直した位置があれば、そこに置く
      if (b.lat == null || b.lng == null || !isFinite(Number(b.lat)) || !isFinite(Number(b.lng))) { bad.push(id); return; }
      const tid = it.terrId && terrs.get(String(it.terrId)) ? String(it.terrId) : null;
      hid = 'hg' + gbH_(id + '|' + nowIso_(), 12);
      const h = { id: hid, terrId: tid, type: 'apt', lat: Number(b.lat), lng: Number(b.lng), label: str_(b.ed && b.ed.name ? b.ed.name : b.name, 40), units: [], createdAt: nowIso_(), createdBy: user.id };
      if (b.lock) h.lock = true;
      const btg = cleanTg_(b.tg); if (btg.length) h.tg = btg; // 建物のタグは、新しく置いた家へ移す
      if (h.label) h.gbn = h.label; // 一覧から付けた名前
      if (!it.tmp) { const gref = gbSheetRef_(b.src, b.k); if (gref) h.gs = gref; } // もとのシートの印
      if (b.src === GB_TE) gbTeHouse_(h, b); // 手で登録した集合住宅：登録した部屋・エレベーター・メモ・立ち入りも
      else h.units = gbUnits_([], gbRooms_(b), {}); // 一覧の部屋も、取り込みを待たずに入れる（記録は次の取り込みで入る）
      mk.push(h);
      made.push(hid);
      madeIds[id] = hid;
    } else if (hid && (!ID_RE.test(hid) || !hasHouse(hid))) { bad.push(id); return; }
    const nhid = it.skip ? '' : hid;
    // 結ぶ家が変わったら、一覧に載ったアプリの記録の印（aw）は前の家のものなので外す
    ups.push([id, Object.assign({}, cur.data, { hid: nhid, skip: !!it.skip, tmp: !!(it.tmp && hid && !it.skip) }, String(cur.data.hid || '') !== String(nhid || '') ? { aw: undefined } : {})]);
  });
  if (mk.length) {
    const res = applyChanges_(user, { houses: { up: mk } }, { srv: true }); // srv：もとのシートの印（gs）を付けてよい
    const no = {};
    (res.rejected || []).forEach(function (x) { if (x.c === 'houses') no[String(x.id)] = true; });
    if (Object.keys(no).length) {
      for (let i = ups.length - 1; i >= 0; i--) if (no[ups[i][1].hid]) { bad.push(ups[i][0]); ups.splice(i, 1); }
    }
  }
  gbWrite_(gm, ups, user.id);
  // apply：家の名前・部屋・オートロックを、すぐ一覧の建物に合わせる（取り込みを待たない）
  const hu = [], ctx = { cols: {}, hcache: new Map() };
  prefetchHouses_(ctx, items.filter(function (it) { return it && it.hid && !it.skip && !it.make; }).map(function (it) { return String(it.hid); })); // 多いときは1回で読む
  items.forEach(function (it) {
    // 手で登録した集合住宅は取り込みが無いので、仮から確定したときにも合わせる（取り込みの建物は、次の取り込みで合う）
    if (it && !it.apply && !it.skip && !it.make && !it.tmp && it.hid && prev[String(it.id)] && prev[String(it.id)].src === GB_TE &&
        prev[String(it.id)].tmp && prev[String(it.id)].hid === String(it.hid)) it = Object.assign({}, it, { apply: true });
    if (!it || !it.apply || it.skip || it.make || it.tmp || !it.hid) return;
    const x = gm.get(String(it.id)), b = x && x.data;
    if (!b || b.hid !== String(it.hid)) return;
    const hd = houseData_(ctx, b.hid);
    if (!hd) return;
    const nh = gbFit_(hd, b);
    if (stable_(nh) !== stable_(hd)) hu.push(nh);
  });
  // 結んだだけ（仮・確定）のときも、部屋はすぐ一覧に合わせて足す（取り込みのときと同じ足し方。名前は変えない。記録は次の取り込みで入る）
  const huId = {};
  hu.forEach(function (h) { huId[h.id] = true; });
  items.forEach(function (it) {
    if (!it || it.skip || it.make || !it.hid || huId[String(it.hid)]) return;
    const x = gm.get(String(it.id)), b = x && x.data;
    if (!b || b.hid !== String(it.hid) || b.src === GB_TE) return; // 手で登録した建物は、確定のときに合わせる（apply）
    const rooms = gbRooms_(b);
    if (!rooms.length) return;
    const hd = houseData_(ctx, b.hid);
    if (!hd) return;
    const frames = (hd.units || []).length > 0 && (hd.units || []).every(function (u) { return GB_FRAME_RE.test(String(u)); });
    const nh = Object.assign({}, hd, { type: 'apt', units: gbUnits_(hd.units, rooms, frames ? gbAppUnits_(hd.id) : {}) });
    if (b.lock) nh.lock = true;
    delete nh.prov;
    if (stable_(nh) !== stable_(hd)) { hu.push(nh); huId[nh.id] = true; }
  });
  // 仮から確定したとき（これでよい）：家の名前が空なら、一覧の名前を付ける（取り込みを待たない）。
  // nm：家にちがう名前があっても、一覧の名前に変える（画面で係に聞いて選ばれたとき）
  const named = {};
  items.forEach(function (it) {
    if (!it || it.apply || it.skip || it.make || it.tmp || !it.hid) return;
    const id = String(it.id), p = prev[id];
    if (!p || !p.tmp || p.hid !== String(it.hid) || p.src === GB_TE || named[p.hid]) return;
    const x = gm.get(id), b = x && x.data;
    if (!b || b.hid !== p.hid) return;
    const name = str_(b.ed && b.ed.name ? b.ed.name : b.name, 40);
    if (!name) return;
    let nh = null;
    hu.forEach(function (h) { if (h.id === b.hid) nh = h; });
    const hd = nh || houseData_(ctx, b.hid);
    if (!hd || (hd.label && !it.nm) || (hd.label === name && hd.gbn === name)) return;
    named[b.hid] = true;
    if (nh) { nh.label = name; nh.gbn = name; }
    else { hu.push(Object.assign({}, hd, { label: name, gbn: name })); huId[b.hid] = true; }
  });
  // もとのシートの印（gs）：確定して結んだ家に付け、結びを外した・ほかへ移した前の家からは外す（その建物の印のときだけ）
  const huGet = function (hid) {
    for (let i = 0; i < hu.length; i++) if (hu[i].id === hid) return { h: hu[i], fresh: false };
    const hd = houseData_(ctx, hid);
    return hd ? { h: Object.assign({}, hd), fresh: true } : null;
  };
  const huPut = function (g) { if (g.fresh) { hu.push(g.h); huId[g.h.id] = true; g.fresh = false; } };
  items.forEach(function (it) {
    if (!it) return;
    const id = String(it.id), x = gm.get(id), b = x && x.data, p = prev[id];
    if (!b || madeIds[id]) return;
    const gref = gbSheetRef_(b.src, b.k);
    if (!gref) return;
    if (p && p.hid && p.hid !== b.hid) { const g = huGet(p.hid); if (g && g.h.gs === gref) { delete g.h.gs; huPut(g); } }
    if (b.hid && !b.tmp && !b.skip) { const g = huGet(b.hid); if (g && g.h.gs !== gref) { g.h.gs = gref; huPut(g); } }
  });
  // 建物のタグ：結んだ家へ移す（家のタグに足す）。移したら一覧の建物からは外す（家でタグを外したあと、結び直しでもどらないように）
  const tgMove = [];
  items.forEach(function (it) {
    if (!it) return;
    const id = String(it.id), x = gm.get(id), b = x && x.data;
    if (!b || !b.hid || b.skip) return;
    const btg = cleanTg_(b.tg);
    if (!btg.length) return;
    if (madeIds[id]) { tgMove.push({ id: id, hid: b.hid }); return; } // 新しく置いた家には、作るときに入れた
    const g = huGet(b.hid);
    if (!g) return;
    const htg = cleanTg_(g.h.tg), add = btg.filter(function (t) { return htg.indexOf(t) < 0; });
    if (add.length) { g.h.tg = htg.concat(add); huPut(g); }
    tgMove.push({ id: id, hid: b.hid });
  });
  let applied = 0, rejH = {};
  if (hu.length) {
    const res = applyChanges_(user, { houses: { up: hu } }, { srv: true }); // srv：もとのシートの印（gs）を付け外ししてよい
    (res.rejected || []).forEach(function (x) { if (x.c === 'houses') rejH[String(x.id)] = true; });
    applied = hu.length - Object.keys(rejH).length;
  }
  const tgUps = [];
  tgMove.forEach(function (m) {
    if (rejH[m.hid]) return;
    const x = gm.get(m.id);
    if (x && x.data) tgUps.push([m.id, Object.assign({}, x.data, { tg: undefined })]);
  });
  gbWrite_(gm, tgUps, user.id);
  return { ok: true, n: ups.length, bad: bad, made: made, madeIds: madeIds, applied: applied };
}

/* 建物のタグをまとめて付ける・外す。ids は一覧の建物の id（1回に GB_DEL_MAX まで）。タグを消したときの片づけにも使う */
function gbTag_(user, ids, tag, on) {
  tag = String(tag || '');
  if (!Array.isArray(ids) || !ids.length || ids.length > GB_DEL_MAX || !HTAG_ID_RE.test(tag)) return { ok: false, error: 'bad_request' };
  const gm = gbRead_(), ups = [], seen = {};
  let bad = 0;
  ids.forEach(function (x) {
    const id = String(x || ''), cur = gm.get(id);
    if (seen[id]) return;
    seen[id] = true;
    if (!cur || !cur.data) { bad++; return; }
    const tg = cleanTg_(cur.data.tg), has = tg.indexOf(tag) >= 0;
    if (on === has) return;
    const nt = on ? tg.concat([tag]) : tg.filter(function (y) { return y !== tag; });
    ups.push([id, Object.assign({}, cur.data, { tg: nt.length ? nt : undefined })]);
  });
  gbWrite_(gm, ups, user.id);
  return { ok: true, n: ups.length, bad: bad };
}

/* 一覧の建物の位置を直す。items: [{ id, lat, lng, from: 'chiban'|'addr'|'hand' }] または [{ id, clear: true }]（一覧の位置にもどす）
   取り込みでは変えない。新しく置くときは、この位置に置く */
function gbPos_(user, items) {
  if (!Array.isArray(items) || !items.length || items.length > 300) return { ok: false, error: 'bad_request' };
  const gm = gbRead_(), ups = [], bad = [];
  items.forEach(function (it) {
    const id = String(it && it.id || ''), cur = gm.get(id);
    if (!cur || !cur.data) { bad.push(id); return; }
    if (it.clear) { ups.push([id, Object.assign({}, cur.data, { fix: null })]); return; }
    const lat = gbNum_(it.lat), lng = gbNum_(it.lng), from = ['chiban', 'addr', 'hand'].indexOf(it.from) >= 0 ? it.from : '';
    if (lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180 || !from) { bad.push(id); return; }
    ups.push([id, Object.assign({}, cur.data, { fix: { lat: lat, lng: lng, from: from, at: nowIso_() } })]);
  });
  gbWrite_(gm, ups, user.id);
  return { ok: true, n: ups.length, bad: bad };
}

/* 地図にまだ無い建物どうしを「同じ建物」とまとめる・分ける。items: [{ id, same: 相手の id（'' で分ける） }]
   相手が、さらにほかの行と同じなら、そのもとの行にまとめる（つながりを1段にする） */
function gbSame_(user, items) {
  if (!Array.isArray(items) || !items.length || items.length > 300) return { ok: false, error: 'bad_request' };
  const gm = gbRead_(), ups = [], bad = [];
  items.forEach(function (it) {
    const id = String(it && it.id || ''), cur = gm.get(id);
    let to = String(it && it.same || '');
    if (!cur || !cur.data) { bad.push(id); return; }
    if (to) {
      const t = gm.get(to);
      if (!t || !t.data) { bad.push(id); return; }
      if (t.data.same) to = String(t.data.same);
      if (to === id) { bad.push(id); return; }
    }
    ups.push([id, Object.assign({}, cur.data, { same: to })]);
    if (to) gm.forEach(function (x, oid) { if (x.data && x.data.same === id) ups.push([oid, Object.assign({}, x.data, { same: to })]); }); // この行にまとめていた行も、もとの行へ
  });
  gbWrite_(gm, ups, user.id);
  return { ok: true, n: ups.length, bad: bad };
}

/* 一覧の建物の名前・住所を直す（取り込みでは変えない）。items: [{ id, name, addr }]（'' は一覧のとおり）
   住所を変えたときは、住所から調べた位置（地番の地図・国土地理院）を消す（画面が新しい住所で調べ直す）。係が置いた位置は残す */
function gbEdit_(user, items) {
  if (!Array.isArray(items) || !items.length || items.length > 300) return { ok: false, error: 'bad_request' };
  const gm = gbRead_(), ups = [], bad = [];
  items.forEach(function (it) {
    const id = String(it && it.id || ''), cur = gm.get(id);
    if (!cur || !cur.data) { bad.push(id); return; }
    const name = str_(it.name, 40).replace(/[<>"'&]/g, '').trim(), addr = str_(it.addr, 80).replace(/[<>"'&]/g, '').trim();
    const old = cur.data.ed || {};
    const d = Object.assign({}, cur.data, { ed: name || addr ? { name: name, addr: addr } : null });
    if ((old.addr || '') !== addr && d.fix && d.fix.from !== 'hand') d.fix = null;
    ups.push([id, d]);
  });
  gbWrite_(gm, ups, user.id);
  return { ok: true, n: ups.length, bad: bad };
}

/* 家を一覧の建物に合わせる：名前・アパート・オートロック・部屋。
   部屋は一覧の部屋にそろえ、アプリで入れた記録のある部屋だけは残す（取り込みの記録だけの部屋は、ちがう建物の分かもしれないので残さない） */
function gbFit_(hd, b) {
  const nh = Object.assign({}, hd, { type: 'apt' });
  const name = b.ed && b.ed.name ? b.ed.name : b.name; // 係が直した名前を先に
  if (name) { nh.label = str_(name, 40); nh.gbn = nh.label; }
  if (b.lock) nh.lock = true;
  delete nh.prov;
  const rooms = Array.isArray(b.rooms) ? b.rooms.map(String).filter(function (r) { return r && !UNIT_BAD_RE.test(r); }) : [];
  if (b.src === GB_TE) { // 手で登録した集合住宅：家にまだ無いものだけ入れる。階の枠だけの登録は、部屋のある家の部屋を変えない
    if (b.ac && !nh.ac) nh.ac = b.ac;
    if (b.bn && !nh.bn) nh.bn = b.bn;
    if (b.ban && !nh.ban) nh.ban = b.ban;
    if (b.fl && (hd.units || []).some(function (u) { return !GB_FRAME_RE.test(String(u)); })) return nh;
  }
  if (rooms.length) {
    const app = gbAppUnits_(hd.id), have = {};
    const out = rooms.slice().sort(gbRoomCmp_);
    out.forEach(function (u) { have[u] = true; });
    (hd.units || []).forEach(function (u) { u = String(u); if (!have[u] && app[u]) { have[u] = true; out.push(u); } });
    nh.units = out.slice(0, 300);
  }
  return nh;
}
/* アプリで入れた記録（取り込みでないもの）のある部屋 */
function gbAppUnits_(hid) {
  const out = {};
  try {
    const sh = dataSheet_('visits'), n = sh.getLastRow();
    if (n < 2) return out;
    readFound_(sh, 2, sh.getRange(2, 2, n - 1, 1).createTextFinder('"houseId":"' + hid + '"').matchCase(true).findAll().slice(0, 3000)).forEach(function (val) {
      const v = parseJson_(val, null);
      if (v && String(v.houseId) === hid && !gbImpSrc_(v.src)) out[String(v.unit || '')] = true;
    });
  } catch (e) { console.warn('部屋の記録を確かめられませんでした：' + e); }
  return out;
}

/* ---------- 手で登録する集合住宅（区域係） ----------
   行：te~<id>。{ src: 'te', k, label: '手で登録', name, addr, rooms: 部屋（または「1階」などの階の枠）, fl: 階の枠だけ, n, nv: 0,
         lock, ac: エレベーター（ev・no・st）, bn: 建物のメモ, ban: 立ち入り（no・letter）, hid, tmp, skip, fix, same, at }
   地図に置く（gb_link の make）と、登録した内容で家ができる。今ある家に結ぶと、家の名前・部屋・オートロックを合わせる */
function gbTeClean_(it) {
  if (!it || typeof it !== 'object') return null;
  const name = str_(it.name, 40).replace(/[<>"'&]/g, '').trim(), addr = str_(it.addr, 80).replace(/[<>"'&]/g, '').trim();
  if (!addr) return null;
  const seen = {}, rooms = [];
  (Array.isArray(it.rooms) ? it.rooms : []).slice(0, 300).forEach(function (r) {
    r = str_(r, 12).trim();
    if (r && !UNIT_BAD_RE.test(r) && !seen[r]) { seen[r] = true; rooms.push(r); }
  });
  if (!rooms.length) return null;
  return {
    name: name, addr: addr, rooms: rooms, n: rooms.length, fl: rooms.every(function (r) { return GB_FRAME_RE.test(r); }),
    lock: it.lock === true, ac: ['ev', 'no', 'st'].indexOf(it.ac) >= 0 ? it.ac : '', bn: bldNote_(it.bn),
    ban: it.ban === 'no' || it.ban === 'letter' ? it.ban : ''
  };
}
/* item: { id: 直すときの行の id（無ければ新しく）, name, addr, rooms, lock, ac, bn, ban, lat, lng（無くてよい） } */
function gbAdd_(user, item) {
  const c = gbTeClean_(item);
  if (!c) return { ok: false, error: 'bad_request' };
  const gm = gbRead_();
  let id = String(item.id || ''), cur = id ? gm.get(id) : null;
  if (id && (!cur || !cur.data || cur.data.src !== GB_TE)) return { ok: false, error: 'bad_request' };
  const d = cur ? cur.data : {};
  if (!cur) {
    const k = gbH_('te|' + user.id + '|' + c.name + '|' + c.addr + '|' + nowIso_() + '|' + Math.random(), 10);
    id = GB_TE + '~' + k;
    d.k = k;
  }
  const lat = gbNum_(item.lat), lng = gbNum_(item.lng);
  let fix = d.fix || null;
  if (lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) fix = { lat: lat, lng: lng, from: 'hand', at: nowIso_() };
  else if (cur && (d.addr || '') !== c.addr && fix && fix.from !== 'hand') fix = null; // 住所を変えたら、住所から調べた位置は調べ直す
  const tg = Array.isArray(item.tg) ? cleanTg_(item.tg) : cleanTg_(d.tg); // 建物のタグ（送られてこなければ今のまま）
  const row = Object.assign({ src: GB_TE, k: d.k, label: '手で登録', lat: null, lng: null, nv: 0, hid: d.hid || '', tmp: !!d.tmp, skip: !!d.skip,
    same: d.same || '', by: d.by || user.id }, c, { fix: fix, ed: null, at: nowIso_(), tg: tg.length ? tg : undefined });
  gbWrite_(gm, [[id, row]], user.id);
  return { ok: true, id: id, bld: Object.assign({ id: id }, row) };
}
/* 手で登録した行・一覧にない行を消す（地図の家は消さない）。この行に「同じ建物」とまとめていた行は分ける
   取り込みの行は、一覧にまだある建物を消しても次の取り込みでまた届くので、一覧にない行だけ */
function gbDel_(user, id) {
  const r = gbDelMany_(user, [id]);
  if (!r.ok) return r;
  return r.n ? { ok: true } : { ok: false, error: r.why[String(id || '')] || 'bad_request' };
}
/* まとめて消す（集合住宅の一覧の「選んで消す」）。ids は 1回に GB_DEL_MAX まで。
   消せない行（取り込みの行で一覧にまだある・結んだまま）は bad に入れて、ほかは消す */
const GB_DEL_MAX = 1000;
function gbDelMany_(user, ids) {
  if (!Array.isArray(ids) || !ids.length || ids.length > GB_DEL_MAX) return { ok: false, error: 'bad_request' };
  const gm = gbRead_(), del = {}, rows = [], bad = [], why = {};
  ids.forEach(function (x) {
    const id = String(x || ''), cur = gm.get(id);
    if (del[id]) return;
    if (!cur || !cur.data || !(cur.data.src === GB_TE || cur.data.gone) || !(cur.row > 0)) { bad.push(id); why[id] = 'bad_request'; return; }
    // 一覧にない行で、地図の家に結んだままのものは消さない（取り込んだ記録が、だれにも消されずに残るため。先に外す）
    if (cur.data.src !== GB_TE && cur.data.hid && findRow_('houses', String(cur.data.hid))) { bad.push(id); why[id] = 'linked'; return; }
    del[id] = true;
    rows.push(cur.row);
  });
  if (!rows.length) return { ok: true, n: 0, bad: bad, why: why };
  // この行に「同じ建物」とまとめていた、消さない行は分ける
  const ups = [];
  gm.forEach(function (x, oid) { if (!del[oid] && x.data && x.data.same && del[x.data.same]) ups.push([oid, Object.assign({}, x.data, { same: '' })]); });
  gbWrite_(gm, ups, user.id);
  deleteRowsFast_(dataSheet_(GB_SHEET), rows);
  return { ok: true, n: rows.length, bad: bad, why: why };
}
/* 届いた一覧をやめる。取り込み用のスプレッドシートから一覧を外しても、その一覧はもう届かないので、
   「一覧にない」の印も、取り込んだ記録の片づけも起きない。それを区域係が画面から行う。
   ・その一覧の建物の行（シート gaibu の src~…）を消す。「同じ建物」とまとめていたほかの行は分ける
   ・その一覧から取り込んだ訪問の記録（id が imp.<src>.…）を消す。アプリで入れた記録は残す
   ・地図の家は消さない（一覧から置いた家は、集合住宅の一覧の条件でしぼって消せる）
   dry のときは、数えるだけ。もう一度取り込めば、はじめから入り直す */
function gbSrcDel_(user, src, dry) {
  src = String(src || '');
  if (!GB_SRC_RE.test(src) || src === GB_TE) return { ok: false, error: 'bad_request' };
  const gm = gbRead_(), rows = [], del = {};
  let linked = 0;
  gm.forEach(function (x, id) {
    if (id.indexOf(src + '~') !== 0 || !(x.row > 0)) return;
    rows.push(x.row); del[id] = true;
    if (x.data && x.data.hid) linked++;
  });
  const pre = 'imp.' + src + '.', vids = [];
  const vsh = dataSheet_('visits'), vn = vsh.getLastRow();
  if (vn >= 2) vsh.getRange(2, 1, vn - 1, 1).getValues().forEach(function (r) { const id = String(r[0]); if (id.indexOf(pre) === 0) vids.push(id); });
  const n = { blds: rows.length, linked: linked, vis: vids.length };
  if (dry) return { ok: true, dry: true, n: n };
  if (vids.length) { // 記録を先に消す（途中で止まっても、もう一度押せば残りが消える）
    const res = applyChanges_({ id: GB_USER, role: 'admin', name: '取り込み', active: true }, { visits: { del: vids } }, { re: true, gb: true });
    n.rej = (res.rejected || []).length;
  }
  const ups = [];
  gm.forEach(function (x, oid) { if (!del[oid] && x.data && x.data.same && del[x.data.same]) ups.push([oid, Object.assign({}, x.data, { same: '' })]); });
  gbWrite_(gm, ups, user.id);
  if (rows.length) deleteRowsFast_(dataSheet_(GB_SHEET), rows);
  props_().deleteProperty('GB_SRC_' + src);
  props_().deleteProperty('GB_HOOK_' + src);
  return { ok: true, n: n };
}

/* ---------- アパートの登録の「候補を見る」（だれでも。apt-wizard.js） ----------
   集合住宅の一覧の「一覧の建物を切り替える」と同じ並び：近い順（q があれば名前でしぼる。遠くても出す）。
   伝道者には id・建物名・部屋・オートロック・位置・結んだ家（hid・仮）だけを返す（住所・一覧の名前・記録の数は返さない。
   伝道者の端末に住所を置かない）。q は建物名だけでさがす。取り込まない・まとめた行（same）は返さない。
   区域係には、切り替える画面と同じく一覧の名前（label）・住所も返し、q は住所・一覧の名前でもさがす。
   一覧にない（gone）は、だれにも返さない */
const GB_NEAR_MAX = 40;
function gbPosOf_(d) {
  const f = d && d.fix;
  const lat = f && f.lat != null ? Number(f.lat) : d && d.lat != null ? Number(d.lat) : NaN;
  const lng = f && f.lat != null ? Number(f.lng) : d && d.lng != null ? Number(d.lng) : NaN;
  return isFinite(lat) && isFinite(lng) && (lat || lng) ? { lat: lat, lng: lng } : null;
}
function gbDistM_(a, b) {
  const rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const x = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 6371000 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}
function gbOpen_(d) { return !!d && !d.hid && !d.skip && !d.gone && !d.same; }
function gbNorm_(t) { return String(t || '').normalize('NFKC').toLowerCase().replace(/[\s・･\-ー―‐－〜~()（）]/g, ''); }
function gbNear_(user, req) {
  const lat = gbNum_(req.lat), lng = gbNum_(req.lng);
  if (lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180) return { ok: false, error: 'bad_request' };
  const adm = user.role === 'admin', q = gbNorm_(str_(req.q, 40));
  const me = { lat: lat, lng: lng }, out = [];
  gbRead_().forEach(function (x, id) {
    const d = x.data;
    if (!d || d.gone || (!adm && (d.skip || d.same))) return;
    const name = str_(d.ed && d.ed.name ? d.ed.name : d.name, 40), addr = str_(d.ed && d.ed.addr ? d.ed.addr : d.addr, 80);
    if (q && gbNorm_(name).indexOf(q) < 0 && gbNorm_(d.name).indexOf(q) < 0 &&
        !(adm && (gbNorm_(addr).indexOf(q) >= 0 || gbNorm_(d.label).indexOf(q) >= 0))) return;
    const p = gbPosOf_(d);
    const o = { id: id, name: name, n: gbRooms_(d).length, rooms: gbRooms_(d), lock: d.lock === true,
      lat: p ? Math.round(p.lat * 1e5) / 1e5 : null, lng: p ? Math.round(p.lng * 1e5) / 1e5 : null, m: p ? Math.round(gbDistM_(me, p)) : null,
      hid: d.hid || '', tmp: !!(d.hid && d.tmp) };
    if (adm) { o.label = str_(d.label || d.src, 40); o.addr = addr; o.skip = !!d.skip; o.same = d.same || ''; }
    out.push(o);
  });
  out.sort(function (a, b) { return (a.m == null ? Infinity : a.m) - (b.m == null ? Infinity : b.m); });
  return { ok: true, blds: out.slice(0, GB_NEAR_MAX) };
}
/* えらんだ一覧の建物を、その場で登録したアパートに結ぶ。req: { id: 一覧の行, hid: 家, fix: 区域係が確定で結ぶ, re: 区域係が、ほかの家から結び直す }
   伝道者：「仮で結ぶ」。家の名前は変えない（仮のあいだは今の決まりと同じ）。区域係が集合住宅の一覧の「仮」で確かめる。
   区域係（fix）：切り替える画面と同じく確定で結び、家の名前・部屋・オートロックを一覧に合わせる（gb_link の apply）。
   返事の error：nohouse（家がまだサーバーに無い。送り終えてから、もう一度）・taken（ほかの家に結んだ）・closed（取り込まない・一覧にない・まとめた行・行が無い）・notapt */
function gbTmpLink_(user, req) {
  const id = String(req.id || ''), hid = String(req.hid || '');
  if (!id || !ID_RE.test(hid)) return { ok: false, error: 'bad_request' };
  const adm = user.role === 'admin' && req.fix === true;
  const gm = gbRead_(), cur = gm.get(id), d = cur && cur.data;
  if (!d) return { ok: false, error: 'closed' };
  if (d.hid && d.hid !== hid && !(adm && req.re === true)) return { ok: false, error: 'taken' }; // 区域係は re で結び直せる（切り替える画面と同じ）
  if (d.hid === hid) { if (!adm || !d.tmp) return { ok: true, same: true }; } // 区域係が、仮で結んだ建物を確定にするときだけ続ける
  else if (d.gone || (!adm && !gbOpen_(d))) return { ok: false, error: 'closed' };
  const hd = houseData_({ cols: {}, hcache: new Map() }, hid);
  if (!hd) return { ok: false, error: 'nohouse' };
  if (hd.type !== 'apt') return { ok: false, error: 'notapt' };
  if (adm) {
    const r = gbLink_(user, [{ id: id, hid: hid, apply: true }]);
    return r.ok && !(r.bad || []).length ? { ok: true, fix: true } : { ok: false, error: 'closed' };
  }
  gbWrite_(gm, [[id, Object.assign({}, d, { hid: hid, tmp: true, skip: false })]], user.id);
  return { ok: true };
}

/* 一覧の建物の部屋番号（家に入れてよいものだけ） */
function gbRooms_(b) {
  return (Array.isArray(b && b.rooms) ? b.rooms : []).map(String).filter(function (r) { return r && !UNIT_BAD_RE.test(r); }).slice(0, 300);
}
/* 新しく置く家に、手で登録した内容を入れる */
function gbTeHouse_(h, b) {
  h.units = (Array.isArray(b.rooms) ? b.rooms : []).map(String).filter(function (r) { return r && !UNIT_BAD_RE.test(r); }).slice(0, 300);
  if (['ev', 'no', 'st'].indexOf(b.ac) >= 0) h.ac = b.ac;
  const bn = bldNote_(b.bn); if (bn) h.bn = bn;
  if (b.ban === 'no' || b.ban === 'letter') h.ban = b.ban;
}

/* 訪問記録のシートから、id が pres のどれかで始まる行と、houseId が hids のどれかの行だけを読む（[id, data] の配列）。
   シートの検索（TextFinder）で行を探し、近い行はまとめて1回で読む。多すぎるときは null（全部を読むほうが速い） */
function gbVisitRows_(vsh, vn, pres, hids) {
  const rows = {};
  try {
    const add = function (rs) { rs.forEach(function (r) { rows[r.getRow()] = true; }); };
    pres.forEach(function (p) { add(vsh.getRange(2, 1, vn - 1, 1).createTextFinder(p).matchCase(true).findAll()); });
    hids.forEach(function (h) { add(vsh.getRange(2, 2, vn - 1, 1).createTextFinder('"houseId":"' + h + '"').matchCase(true).findAll()); });
  } catch (e) { console.warn('訪問記録の検索ができませんでした（全部を読みます）：' + e); return null; }
  const ns = Object.keys(rows).map(Number).sort(function (a, b) { return a - b; });
  if (ns.length > 3000) return null;
  const blocks = []; // [はじめの行, 終わりの行]。20行より近い行は、あいだも一緒に読む（読む回数を減らす）
  ns.forEach(function (n) { const l = blocks[blocks.length - 1]; if (l && n - l[1] <= 20) l[1] = n; else blocks.push([n, n]); });
  if (blocks.length > 60) return null;
  const out = [];
  blocks.forEach(function (b) { vsh.getRange(b[0], 1, b[1] - b[0] + 1, 2).getValues().forEach(function (r) { out.push(r); }); });
  return out;
}

/* その家に結んだ外の一覧の建物（取り込まない・手で登録は除く）。一覧の建物の表は読まず、検索で行を探す */
function gbLinkedOf_(hid) {
  const sh = dataSheet_(GB_SHEET), n = sh.getLastRow(), out = [];
  if (n < 2) return out;
  let rs = [];
  try { rs = sh.getRange(2, 2, n - 1, 1).createTextFinder('"hid":"' + hid + '"').matchCase(true).findAll(); }
  catch (e) { gbRead_().forEach(function (x) { const d = x.data; if (d && d.hid === hid && !d.skip && d.src !== GB_TE) out.push(d); }); return out; }
  rs.forEach(function (r) { const d = parseJson_(r.getValue(), null); if (d && d.hid === hid && !d.skip && d.src !== GB_TE) out.push(d); });
  return out;
}

/* ---------- その場で1棟だけ取り込む（続けて入力の画面の「取り込む」。だれでも） ----------
   取り込み用プログラムが gb_sync で届けた問い合わせ先（GB_HOOK_<src>：{ url, sec }）に、{ sec, src, k } を送って
   その建物の今の内容を聞く。返事は { ok: true, bld: 送る形の blds の1つ }。届いた1棟を、その建物だけ取り込む（part）。
   本体は一覧の形を知らない（問い合わせ先が、いつもの送る形で返す） */
function gbPull_(user, req) {
  const hid = String(req.hid || '');
  if (!ID_RE.test(hid)) return { ok: false, error: 'bad_request' };
  try { // 同じ家は20秒に1回
    const c = CacheService.getScriptCache(), ck = 'gbpull_' + hid;
    if (c.get(ck)) return { ok: false, error: 'slow' };
    c.put(ck, '1', 20);
  } catch (e) { /* 一時保存が使えないときは、止めない */ }
  if (!rateOk_('gb_pull')) return { ok: false, error: 'slow' };
  const list = [];
  gbLinkedOf_(hid).forEach(function (d) { list.push(d); });
  if (!list.length) return { ok: false, error: 'nolink' };
  const n = { add: 0, upd: 0, del: 0, rej: 0, have: 0, other: 0 }, rw = {};
  let done = 0, why = '';
  list.forEach(function (d) {
    const hk = parseJson_(props_().getProperty('GB_HOOK_' + d.src), null);
    if (!hk || !hk.url || !hk.sec) { why = why || 'nohook'; return; }
    let j = null;
    try {
      const r = UrlFetchApp.fetch(hk.url, { method: 'post', contentType: 'text/plain;charset=utf-8', payload: JSON.stringify({ sec: hk.sec, src: d.src, k: d.k }), muteHttpExceptions: true, followRedirects: true });
      j = parseJson_(r.getContentText(), null);
      if (!j) console.warn('取り込みの問い合わせ先の返事が読めませんでした（' + r.getResponseCode() + '）');
    } catch (e) { console.warn('取り込みの問い合わせ先に届きませんでした：' + e); }
    if (!j || !j.ok || !j.bld) { why = (j && j.error === 'auth') ? 'hookauth' : 'hookfail'; return; }
    const b = gbClean_(j.bld);
    if (!b || b.k !== d.k) { why = 'hookfail'; return; }
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(25000)) { why = 'busy'; return; }
    let res;
    try { res = gbSyncCore_(d.src, String(d.label || ''), [b], false, '', true); } finally { lock.releaseLock(); }
    done++;
    if (res && res.n) { n.add += res.n.add; n.upd += res.n.upd; n.del += res.n.del; n.rej += res.n.rej || 0; }
    if (res) { n.have += res.have || 0; n.other += res.other || 0; Object.keys(res.why || {}).forEach(function (k) { rw[k] = (rw[k] || 0) + res.why[k]; }); }
  });
  if (!done) return { ok: false, error: why || 'hookfail' };
  return { ok: true, n: n, why: rw, part: done < list.length };
}

/* ---------- アプリで入れた記録を、外の一覧のシートへ書く ----------
   区域係が確定して結んだ家（gs の付いた家）に、アプリで「会えた」「留守」を入れた・消したとき、
   取り込み用プログラムのウェブアプリ（GB_HOOK_<src>）に { sec, op: 'put', src, items: [{ op: 'put'|'del', k, r: 部屋, d: 日付, res: 'm'|'a' }] } を送り、もとのシートの部屋の行に日付を書いてもらう。
   ・送るのは日付と会えた／留守だけ（だれが・時刻・年代などは送らない）。尊重は書かない
   ・順番待ち（スクリプトのプロパティ GB_OUTQ_…）に入れ、画面からの送信なら、ロックを外したあとにその場で、一覧ごとに1回でまとめて送る（数秒）。
     画面は送信の返事を待たずに使えるので、もたつかない。ほかの書きこみ・書けなかったときは、1回きりの時計のきっかけ（gbOutRun）で。届かなかったもの（ウェブアプリが古い・問い合わせ先がまだ無い も）は10回まで、2分ほどあとにもう一度
   ・消したとき：取り込み用プログラムは、自分がアプリから書いた日付だけを消す（人が書いた日付は消さない）
   ・取り込みの記録（imp・impt）は書かない（もともと一覧にあるもの） */
const GB_OUT_KICK = 'GB_OUT_KICK', GB_OUT_PRE = 'GB_OUTQ_', GB_OUT_TRIES = 10;
/* 取り込みの記録を、画面の「直す」で取り消してよいか：結んだ家（gs）の、GB_KEEP_DAYS 以内の記録ならだれでも（区域係はいつでも）。
   一覧のシートの日付は、gbOutAdd_ が消す（人が書いた日付でも：f） */
function gbImpCanFix_(ctx, v) {
  const hd = houseData_(ctx, String(v.houseId || ''));
  if (!hd || !hd.gs) return !!ctx.admin;
  if (!ctx.admin && gbDay_(String(v.at || '')) < gbDay_(new Date(Date.now() - GB_KEEP_DAYS * DAY_MS).toISOString())) return false;
  if (typeof fixLogAdd_ === 'function') fixLogAdd_(ctx, v); // だれが・いつ直したか（直しの記録）
  return true;
}
function gbOutRes_(r) { return r === 'met' ? 'm' : r === 'away' ? 'a' : ''; }
function gbOutKey_(v) { return v ? [String(v.houseId), String(v.unit || ''), gbDay_(v.at), gbOutRes_(v.result)].join('|') : ''; }
function gbOutAdd_(ctx, list) {
  const items = [];
  if (list.length > 3) { // 家をまとめて1回で読む（消した記録の家は、まだ読んでいないことがある）
    const ids = {};
    list.forEach(function (x) { [x.old, x.now].forEach(function (v) { if (v && v.houseId) ids[String(v.houseId)] = true; }); });
    prefetchHouses_(ctx, Object.keys(ids));
  }
  // 確定して結んだ家だけ（仮のあいだは書かない）。家の gs（'一覧のID:シートの番号'）を一緒に入れる（書く先のシートは、これで決まる）
  const isImp = function (v) { return !!v && (gbImpSrc_(v.src) || v.by === GB_USER); };
  // imp：取り込みの記録も（画面の「直す」で消したとき。一覧のシートの、人が書いた日付も消す）
  const gsOf = function (v, imp) {
    if (!v || (!imp && isImp(v)) || !gbOutRes_(v.result) || !v.unit) return '';
    const hd = houseData_(ctx, String(v.houseId || ''));
    return hd && /^[A-Za-z0-9_-]{25,80}:\d+$/.test(String(hd.gs || '')) ? String(hd.gs) : '';
  };
  list.forEach(function (x) {
    const a = x.old, b = x.now;
    if (a && b && gbOutKey_(a) === gbOutKey_(b)) return; // 年代・関心などを直しただけ
    const ga = gsOf(a, !b), gb = gsOf(b);
    if (ga) items.push(Object.assign({ op: 'del', hid: String(a.houseId), gs: ga, u: String(a.unit), d: gbDay_(a.at), res: gbOutRes_(a.result), id: String(a.id || '') }, isImp(a) ? { f: 1 } : {}));
    if (gb) items.push({ op: 'put', hid: String(b.houseId), gs: gb, u: String(b.unit), d: gbDay_(b.at), res: gbOutRes_(b.result), t: String(b.at || ''), id: String(b.id || '') });
  });
  if (!items.length) return false;
  gbOutQueue_(items);
  // 画面からの送信（sync）は、ロックを外したあとにその場で書く（Code.gs）。ほかの書きこみは、時計のきっかけで
  if (!ctx.outNow) gbOutKick_(1000);
  return true;
}
function gbOutQueue_(items) {
  const sp = props_();
  for (let i = 0; i < items.length; i += 80) // プロパティ1つは 9KB まで
    sp.setProperty(GB_OUT_PRE + Date.now() + '_' + Math.random().toString(36).slice(2, 6) + '_' + i, JSON.stringify(items.slice(i, i + 80)));
}
function gbOutKick_(ms) {
  const sp = props_(), at = Number(sp.getProperty(GB_OUT_KICK) || 0);
  if (at && Date.now() - at < 5 * 60000) return; // もう予約してある
  sp.setProperty(GB_OUT_KICK, String(Date.now()));
  try { ScriptApp.newTrigger('gbOutRun').timeBased().after(ms || 1000).create(); }
  catch (e) { sp.deleteProperty(GB_OUT_KICK); console.warn('一覧のシートへ書くのを予約できませんでした：' + e); }
}
/* 時計のきっかけで呼ばれる（関数の名前を変えない）。now：画面からの送信のあと、その場で呼ぶとき（時計のきっかけは消さない） */
function gbOutRun(now) {
  const sp = props_();
  if (now !== true) {
    ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'gbOutRun') ScriptApp.deleteTrigger(t); });
    sp.deleteProperty(GB_OUT_KICK);
  }
  const all = sp.getProperties();
  let items = [];
  Object.keys(all).filter(function (k) { return k.indexOf(GB_OUT_PRE) === 0; }).sort().forEach(function (k) {
    items = items.concat(parseJson_(all[k], []) || []);
    sp.deleteProperty(k); // ほかの送信が同じものを同時に書いても、取り込み用プログラムは同じ日付を2回は書かない
  });
  if (!items.length) return;
  try { gbOutSend_(items); }
  catch (e) { console.warn('一覧のシートへ書く途中で止まりました：' + e); gbOutQueue_(items); gbOutKick_(120000); }
}
function gbOutSend_(items) {
  const sp = props_();
  items = gbOutFresh_(items);
  if (!items.length) return;
  // 家 → 結んだ一覧の建物（その部屋がある建物を先に）
  const memo = {}, bySrc = {}, again = [], marks = [], again2 = {};
  let sent = 0, miss = 0, err = '';
  // 問い合わせ先（取り込み用プログラムのウェブアプリ）：結んだ一覧の建物の元（src）のもの。無ければ、届いているどれか（同じプログラムなら同じ）
  let anyHook = '';
  Object.keys(sp.getProperties()).some(function (k) { if (k.indexOf('GB_HOOK_') === 0) { anyHook = k.slice(8); return true; } return false; });
  items.forEach(function (it) {
    const bs = memo[it.hid] || (memo[it.hid] = gbLinkedOf_(it.hid).filter(function (d) { return !d.tmp; }));
    const d = bs.filter(function (x) { return (x.rooms || []).map(String).indexOf(it.u) >= 0; })[0] || bs[0];
    const m = /^([A-Za-z0-9_-]{25,80}):(\d+)$/.exec(String(it.gs || ''));
    if (!d && !m) return; // もう結んでいない
    // 書く先：家の gs（一覧のID・シートの番号）。古い順番待ち（gs なし）は、結んだ建物の k
    const x = m ? { op: it.op, b: m[1], k: 'g' + m[2], r: it.u, d: it.d, res: it.res } : { op: it.op, k: d.k, r: it.u, d: it.d, res: it.res };
    if (it.op === 'put' && it.t) x.t = it.t;
    if (it.op === 'del' && it.f) x.f = 1; // 人が書いた日付でも消す（取り込みの記録を画面で取り消したとき） // アプリで押した時刻（取り込み用プログラムが時刻の控えに入れる）
    const src = d && sp.getProperty('GB_HOOK_' + d.src) ? d.src : anyHook;
    (bySrc[src] || (bySrc[src] = [])).push({ it: it, x: x, row: d ? d.src + '~' + d.k : '' }); // row：一覧の建物の行（書けた印 aw を付ける）
  });
  const nw = []; // 一覧に書けなかったアプリの記録の id（画面に「一覧に書けていません」）
  const retry = function (list) { list.forEach(function (y) {
    if ((y.it.n || 0) + 1 < GB_OUT_TRIES) again.push(Object.assign({}, y.it, { n: (y.it.n || 0) + 1 }));
    else if (y.it.op === 'put' && y.it.id) nw.push(y.it.id);
  }); };
  Object.keys(bySrc).forEach(function (src) {
    const list = bySrc[src];
    const hk = parseJson_(sp.getProperty('GB_HOOK_' + src), null);
    if (!hk || !hk.url || !hk.sec) { err = 'nohook'; retry(list); return; } // 問い合わせ先がまだ届いていない：届くまで（取り込み用プログラムの「今すぐ取り込む」）もう一度
    let j = null;
    try {
      const r = UrlFetchApp.fetch(hk.url, { method: 'post', contentType: 'text/plain;charset=utf-8', payload: JSON.stringify({ sec: hk.sec, op: 'put', src: src, items: list.map(function (y) { return y.x; }) }), muteHttpExceptions: true, followRedirects: true });
      j = parseJson_(r.getContentText(), null);
    } catch (e) { console.warn('一覧のシートへ書く問い合わせが届きませんでした：' + e); }
    if (j && j.ok) {
      sent += Number(j.done) || 0; miss += Number(j.miss) || 0;
      // 一覧に載った（書いた・もう書いてあった）記録に印を付ける。消したものは印を外す。
      // 取り込み用プログラムが1件ずつの結果（st）を返さないとき（古い版）は、書けなかったものが無いときだけ
      list.forEach(function (y, i) {
        const st = Array.isArray(j.st) ? j.st[i] : (Number(j.miss) ? '' : (y.x.op === 'del' ? 'del' : 'w'));
        if (!y.row) return;
        const key = y.x.r + '|' + y.x.d + '|' + y.x.res;
        if (y.x.op === 'del') marks.push({ row: y.row, key: key, on: false });
        else if (st === 'w' || st === 'have') marks.push({ row: y.row, key: key, on: true });
        // 一覧にもう同じ日付があった（手で書いた分）・消す日付が手で書いた分だった：その建物を読み直し、
        // 取り込みの記録とアプリの記録が二重にならないように・一覧に残った日付がアプリからも消えないように
        if (st === 'have' || st === 'none') again2[y.row] = true;
        if (Array.isArray(j.st) && st === '' && y.x.op === 'put' && y.it.id) nw.push(y.it.id); // 部屋の行が無いなどで書けなかった
      });
      return;
    }
    // 古い取り込み用プログラム（ウェブアプリの新バージョンのデプロイがまだ）・合言葉ちがいも、直されたあとに書けるように、もう一度
    err = j && j.error === 'auth' ? 'hookauth' : j && j.error === 'unknown' ? 'oldhook' : 'hookfail';
    retry(list);
  });
  if (marks.length) gbAwMark_(marks);
  if (nw.length) { try { gbMarkUnwritten_(nw); } catch (e) { console.warn('書けなかった印を付けられませんでした：' + e); } }
  Object.keys(again2).forEach(function (row) { try { gbRepull_(row); } catch (e) { console.warn('一覧の建物を読み直せませんでした：' + e); } });
  sp.setProperty('GB_OUT_LAST', JSON.stringify({ at: nowIso_(), n: items.length, done: sent, miss: miss, err: err, again: again.length }));
  if (err) console.warn('一覧のシートへ書けなかったもの：' + err + '（もう一度送る ' + again.length + '件）');
  if (again.length) { gbOutQueue_(again); gbOutKick_(120000); }
}

/* 順番待ちの古い項目を落とす（やり直しのあいだに、記録が消された・直された）：
   put は、その記録がまだあって同じ部屋・日・結果のときだけ。del は、同じ id の記録がまた入っていないときだけ。
   同じ記録の put と del が両方あれば、あとのほうだけ（順番待ちの並び） */
function gbOutFresh_(items) {
  const ids = {};
  items.forEach(function (it) { if (it && it.id) ids[it.id] = true; });
  const list = Object.keys(ids);
  if (!list.length) return items;
  const cur = {};
  try {
    const sh = dataSheet_('visits'), n = sh.getLastRow();
    if (n >= 2) list.slice(0, 100).forEach(function (id) {
      const c = sh.getRange(2, 1, n - 1, 1).createTextFinder(id).matchCase(true).matchEntireCell(true).findNext();
      cur[id] = c ? parseJson_(sh.getRange(c.getRow(), 2).getValue(), null) : null;
    });
    else list.forEach(function (id) { cur[id] = null; });
  } catch (e) { console.warn('順番待ちの記録を確かめられませんでした（そのまま送ります）：' + e); return items; }
  const lastOf = {};
  items.forEach(function (it, i) { if (it && it.id) lastOf[it.id] = i; });
  return items.filter(function (it, i) {
    if (!it || !it.id || !(it.id in cur)) return true; // 前の版の順番待ち（id なし）・確かめていないもの
    if (lastOf[it.id] !== i && it.op === 'put') return false; // あとで消した
    const v = cur[it.id];
    if (it.op === 'put') return !!v && String(v.unit || '') === String(it.u) && gbDay_(v.at) === it.d && gbOutRes_(v.result) === it.res;
    return !v; // del：もう一度入っていたら消さない
  });
}

/* 一覧のシートに書けなかったアプリの記録に、印 nw を付ける（画面の記録の一覧に「一覧に書けていません」） */
function gbMarkUnwritten_(ids) {
  const sh = dataSheet_('visits'), n = sh.getLastRow(), ups = [];
  if (n < 2) return;
  ids.slice(0, 50).forEach(function (id) {
    const c = sh.getRange(2, 1, n - 1, 1).createTextFinder(id).matchCase(true).matchEntireCell(true).findNext();
    if (!c) return;
    const v = parseJson_(sh.getRange(c.getRow(), 2).getValue(), null);
    if (v && !v.nw) ups.push(Object.assign({}, v, { nw: 1 }));
  });
  if (!ups.length) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try { applyChanges_({ id: GB_USER, role: 'admin', name: '取り込み', active: true }, { visits: { up: ups } }, { re: true, gb: true }); } finally { lock.releaseLock(); }
}

/* 一覧の建物（row：'src~k'）を、取り込み用プログラムに問い合わせて読み直す（その建物だけの取り込み） */
function gbRepull_(row) {
  const i = row.indexOf('~'), src = row.slice(0, i), k = row.slice(i + 1);
  const hk = parseJson_(props_().getProperty('GB_HOOK_' + src), null);
  if (!hk || !hk.url || !hk.sec) return;
  const cur = gbRead_().get(row);
  const r = UrlFetchApp.fetch(hk.url, { method: 'post', contentType: 'text/plain;charset=utf-8', payload: JSON.stringify({ sec: hk.sec, src: src, k: k }), muteHttpExceptions: true, followRedirects: true });
  const j = parseJson_(r.getContentText(), null);
  if (!j || !j.ok || !j.bld) return;
  const b = gbClean_(j.bld);
  if (!b || b.k !== k) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try { gbSyncCore_(src, String((cur && cur.data && cur.data.label) || ''), [b], false, '', true); } finally { lock.releaseLock(); }
}

/* アプリの記録のうち、一覧に載ったもの（aw：'部屋|日|m または a'。前の版は '部屋|日'）を、一覧の建物の行に付け外しする。
   取り込み（gbSyncCore_）は、一覧から消された日付のうち aw にあるものだけ、アプリの記録も消す */
function gbAwMark_(marks) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) { console.warn('一覧に載った印を付けられませんでした（混んでいた）'); return; }
  try {
    const gm = gbRead_(), ups = [], by = {};
    marks.forEach(function (m) { (by[m.row] || (by[m.row] = [])).push(m); });
    Object.keys(by).forEach(function (id) {
      const cur = gm.get(id);
      if (!cur || !cur.data) return;
      const set = {};
      (Array.isArray(cur.data.aw) ? cur.data.aw : []).forEach(function (k) { set[k] = true; });
      by[id].forEach(function (m) { if (m.on) set[m.key] = true; else delete set[m.key]; });
      const aw = Object.keys(set).sort().slice(-3000);
      ups.push([id, Object.assign({}, cur.data, { aw: aw.length ? aw : undefined })]);
    });
    gbWrite_(gm, ups, GB_USER);
  } finally { lock.releaseLock(); }
}
