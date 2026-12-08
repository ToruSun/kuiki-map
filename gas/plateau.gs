/* =========================================================
   PLATEAU（国土交通省の3D都市モデル）の建物から「仮の家」を取り込む・仮の印の種類を直す

   ・建物は、GitHub Actions「PLATEAU の建物」が作った plateau/buildings.json（公開ページ）から読む
     （中身：建物の中心・広さ・用途・地上階数・外形の四角。名前は入っていない）
   ・PLATEAU が無い市町村の区域には、何もしない
   ・取り込むと、はじめに「仮の印の種類を直す」を行い、そのあと「無い建物を仮の家として足す」を行う

   仮の印の種類を直す（まだ確かめていない仮の印だけ。仮のまま直す）
   ・建物の外形の中にある印が1つだけで、建物の用途がはっきりしているときだけ直す
   ・「集」なのに、建物が住宅（店舗・作業所の併用も） → 家の印に。名前や部屋番号のある「集」はそのまま
   ・家の印なのに、建物が共同住宅（店舗併用も）で2階以上 → 「集」に（1階建ての共同住宅は長屋のことがあるので、そのまま）
   ・尊重などの印がある家、外の一覧と結んだ家は直さない

   無い建物を仮の家として足す
   ・共同住宅（店舗併用も）は「集」、住宅・併用住宅・用途が不明の建物は家の印
   ・店・工場・学校など住まいでない建物、壁の無い建物（車庫など）、小さい建物は入れない
   ・建物の外形の中か、8m 以内に印があれば入れない（同じ建物の印を2つ作らない）

   出典：国土交通省 Project PLATEAU 3D都市モデル（市町村名と年度はデータの中。CC BY 4.0）
   ========================================================= */

const PL_STATE = 'PLATEAU_STATE';
const PL_HOUSE_USES = ['住宅', '店舗等併用住宅', '作業所併用住宅'];
const PL_UNKNOWN_USES = ['不明', ''];
const PL_CELL = 0.001; // 建物をさがすための区切り（約100m）

/* ---------- メニュー（本体の onOpen に入っています） ----------
    .addItem('PLATEAU から「仮の家」を取り込む（仮の印の種類も直す）', 'importPlateau')
    .addItem('PLATEAU の取り込みの進み具合', 'importPlateauStatus')
   ------------------------------------------------------------ */

/** 公開ページの plateau/buildings.json を読む */
function plBuildings_() {
  const base = props_().getProperty('PAGES_URL');
  if (!base) return { list: null, note: '公開ページのURLが設定されていません。メニューの「② 公開ページのURLを設定」を先に行ってください。' };
  const url = String(base).replace(/[?#].*$/, '').replace(/[^\/]*$/, '') + 'plateau/buildings.json';
  try {
    const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { 'Cache-Control': 'no-cache' } });
    if (res.getResponseCode() !== 200) return { list: null, note: url + ' が読めません（番号 ' + res.getResponseCode() + '）。GitHub の「Actions」→「PLATEAU の建物」→「Run workflow」で作ってください。' };
    const j = JSON.parse(res.getContentText());
    const uses = j.uses || [], apt = {};
    (j.apt || []).forEach(function (k) { apt[k] = true; });
    const list = (j.b || []).map(function (r) {
      const u = String(uses[r[3]] || '');
      return { lat: Number(r[0]), lng: Number(r[1]), area: r[2] == null ? null : Number(r[2]), use: u, apt: !!apt[r[3]], st: Number(r[4]) || 0, hw: Number(r[5]) || 0, hh: Number(r[6]) || 0 };
    }).filter(function (b) { return isFinite(b.lat) && isFinite(b.lng); });
    return { list: list, at: j.at || '', license: j.license || '', src: j.src || [], note: list.length ? '' : 'PLATEAU の建物がありません（会衆の市町村に、まだ PLATEAU のデータが無いかもしれません）。' };
  } catch (e) {
    return { list: null, note: url + ' が読めません：' + (e && e.message ? e.message : String(e)).slice(0, 120) };
  }
}

/** 建物の種類：apt（集）・house（家）・unknown（用途不明）・other（住まいでない） */
function plKind_(b) {
  if (b.apt) return 'apt';
  if (PL_HOUSE_USES.indexOf(b.use) >= 0) return 'house';
  if (PL_UNKNOWN_USES.indexOf(b.use) >= 0) return 'unknown';
  return 'other';
}

/** 点がその建物の外形の四角に入るか（1m のゆとり） */
function plInside_(b, lat, lng) {
  const dy = Math.abs(lat - b.lat) * 111320, dx = Math.abs(lng - b.lng) * 111320 * Math.cos(b.lat * Math.PI / 180);
  return dx <= b.hw + 1 && dy <= b.hh + 1;
}

/** 建物を区切りごとに並べる（外形の四角が重なる区切り全部に入れる） */
function plIndex_(list) {
  const idx = {};
  list.forEach(function (b, i) {
    const dLat = (b.hh + 1) / 111320, dLng = (b.hw + 1) / (111320 * Math.cos(b.lat * Math.PI / 180));
    const y0 = Math.floor((b.lat - dLat) / PL_CELL), y1 = Math.floor((b.lat + dLat) / PL_CELL);
    const x0 = Math.floor((b.lng - dLng) / PL_CELL), x1 = Math.floor((b.lng + dLng) / PL_CELL);
    if ((y1 - y0 + 1) * (x1 - x0 + 1) > 400) return; // 大きすぎる建物（ふつうは無い）は使わない
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) (idx[y + ':' + x] = idx[y + ':' + x] || []).push(i);
  });
  return idx;
}
/** 点を外形に含む建物（中心の近い順） */
function plAt_(list, idx, lat, lng) {
  const a = idx[Math.floor(lat / PL_CELL) + ':' + Math.floor(lng / PL_CELL)] || [];
  return a.map(function (i) { return list[i]; }).filter(function (b) { return plInside_(b, lat, lng); })
    .sort(function (p, q) { return plDist_(p, lat, lng) - plDist_(q, lat, lng); });
}
function plDist_(b, lat, lng) {
  const dy = (lat - b.lat) * 111320, dx = (lng - b.lng) * 111320 * Math.cos(lat * Math.PI / 180);
  return Math.sqrt(dx * dx + dy * dy);
}

/* ---------- 取り込み（始める） ---------- */
function importPlateau() {
  const ui = SpreadsheetApp.getUi();
  const running = plState_();
  if (running && !running.done) {
    const go = ui.alert('取り込みは進行中です', '前の取り込みが、まだ途中です（' + running.off + '／' + running.total + '）。\n\n「はい」＝やめて、新しく始める\n「いいえ」＝そのまま続ける（進み具合を見る）', ui.ButtonSet.YES_NO_CANCEL);
    if (go === ui.Button.CANCEL || go === ui.Button.CLOSE) return;
    if (go === ui.Button.NO) { importPlateauStatus(); return; }
    plStop_();
  }
  let ts = terrBounds_();
  if (!ts.length) { ui.alert('区域の線がありません。先に区域を作ってください。'); return; }
  const ask = ui.prompt('どの区域に入れますか',
    '区域番号を入れると、その区域だけに入れます（例：1）。\nいくつかまとめてなら「1,2,5」のように区切ってください。\n空欄のままOKを押すと、すべての区域に入れます。\n\nPLATEAU のデータが無い市町村の区域には、何もしません。',
    ui.ButtonSet.OK_CANCEL);
  if (ask.getSelectedButton() !== ui.Button.OK) return;
  const want = ask.getResponseText().trim();
  let ids = null;
  if (want) {
    const set = {};
    want.replace(/[、，]/g, ',').split(',').forEach(function (x) { const v = x.trim(); if (v) set[v] = true; });
    ts = ts.filter(function (t) { return set[t.no]; });
    if (!ts.length) { ui.alert('その番号の区域が見つかりませんでした。'); return; }
    ids = ts.map(function (t) { return t.id; });
  }
  const ask2 = ui.prompt('小さい建物をよける', '何㎡より小さい建物を入れないかを決めます（物置などをよけるため）。\nふつうは 30 くらいです。0 にすると、すべて入れます。', ui.ButtonSet.OK_CANCEL);
  if (ask2.getSelectedButton() !== ui.Button.OK) return;
  const minArea = Math.max(0, Number(ask2.getResponseText().trim() || 30) || 0);
  const add = ui.alert('印の無い建物も入れますか', '「はい」＝仮の印の種類を直し、印の無い建物も仮の家・仮の「集」として入れる\n「いいえ」＝仮の印の種類を直すだけ', ui.ButtonSet.YES_NO_CANCEL);
  if (add === ui.Button.CANCEL || add === ui.Button.CLOSE) return;
  const addNew = add === ui.Button.YES;
  const got = plBuildings_();
  if (!got.list || !got.list.length) { ui.alert('建物のデータが読めませんでした', got.note, ui.ButtonSet.OK); return; }
  const srcText = (got.src || []).map(function (s) { return s.city + '（' + s.year + '年度）'; }).join('、');
  if (ui.alert('取り込みを始めます',
    '建物のデータ：' + got.list.length + '件（PLATEAU：' + srcText + '）\n' +
    '入れる区域：' + (want ? '区域 ' + ts.map(function (t) { return t.no; }).join('・') : 'すべて（' + ts.length + '区域）') + '\n' +
    '入れない大きさ：' + (minArea ? minArea + '㎡より小さい建物' : 'なし') + '\n\n' +
    'はじめに、まだ確かめていない仮の印のうち、建物の用途とはっきり合わないもの（家なのに「集」・「集」なのに家）を、仮のまま直します。\n' +
    (addNew ? 'そのあと、印の無い建物を仮の家・仮の「集」として入れます。\n' : '印の無い建物は入れません。\n') + '\nOKを押すと始まります。', ui.ButtonSet.OK_CANCEL) !== ui.Button.OK) return;
  plSave_({ off: 0, total: got.list.length, made: got.at, ids: ids, minArea: minArea, addNew: addNew, fixDone: false,
    toHouse: 0, toApt: 0, fixUnclear: 0, addApt: 0, addHouse: 0, skipped: 0, small: 0, other: 0, note: '', at: new Date().toISOString(), done: false });
  plRun_();
  const st = plState_();
  if (!st) return;
  if (st.done) ui.alert('取り込みが終わりました', plSummary_(st, got.license), ui.ButtonSet.OK);
  else {
    plEnsureTrigger_();
    ui.alert('途中まで入りました', plSummary_(st, got.license) + '\n\n残りは5分ごとに自動で続きます。\nしばらくしてから、メニューの「PLATEAU の取り込みの進み具合」で確認してください。', ui.ButtonSet.OK);
  }
}

/** 進み具合を見る（メニュー） */
function importPlateauStatus() {
  const ui = SpreadsheetApp.getUi();
  const st = plState_();
  if (!st) { ui.alert('PLATEAU の取り込みは行われていません。'); return; }
  if (st.done) { ui.alert('PLATEAU の取り込みの進み具合', plSummary_(st, ''), ui.ButtonSet.OK); return; }
  if (ui.alert('PLATEAU の取り込みの進み具合', plSummary_(st, '') + '\n\n5分ごとに自動で続いています。\n「はい」を押すと、ここで取り込みをやめます。', ui.ButtonSet.YES_NO) === ui.Button.YES) {
    plStop_(); ui.alert('取り込みをやめました。すでに入った仮の家と、直した印は残っています。');
  }
}

function plSummary_(st, license) {
  return '進み具合：' + st.off + '／' + st.total + '件の建物' + (st.done ? '（終わりました）' : '') +
    '\n\n仮の印を直したもの：' +
    '\n　「集」→ 家の印：' + st.toHouse + '件' +
    '\n　家の印 →「集」：' + st.toApt + '件' +
    (st.fixUnclear ? '\n　用途がはっきりしないので、そのままにしたもの：' + st.fixUnclear + '件' : '') +
    '\n\n入れた仮の印：「集」' + st.addApt + '件・家 ' + st.addHouse + '件' +
    '\n入れなかったもの（すでに印がある）：' + st.skipped + '件' +
    (st.small ? '\n小さすぎて入れなかった建物：' + st.small + '件' : '') +
    (st.other ? '\n住まいでないので入れなかった建物（店・工場・学校など）：' + st.other + '件' : '') +
    (st.note ? '\n\nさいごのエラー：\n' + st.note : '') +
    '\n\n' + (license || '出典：国土交通省 Project PLATEAU 3D都市モデル（CC BY 4.0）');
}

/* ---------- 続き（5分ごとの自動実行から呼ばれる） ---------- */
function importPlateauResume() {
  const st = plState_();
  if (!st || st.done) { plRemoveTrigger_(); return; }
  plRun_();
  const after = plState_();
  if (!after || after.done) plRemoveTrigger_();
}

function plRun_() {
  const st = plState_();
  if (!st || st.done) return;
  const ts = terrBounds_().filter(function (t) { return !st.ids || st.ids.indexOf(t.id) >= 0; });
  const got = plBuildings_();
  if (!got.list) { st.note = got.note; st.done = true; plSave_(st); return; }
  if (!ts.length) { st.done = true; plSave_(st); return; }
  const list = got.list, idx = plIndex_(list);
  if (!st.fixDone) {
    plFix_(st, ts, list, idx);
    st.fixDone = true;
    if (st.addNew === false) { st.off = list.length; st.done = true; st.at = new Date().toISOString(); }
    plSave_(st);
    if (st.done) return;
  }
  // すでにある印（仮も、確かめた家も）の位置
  const grid = {};
  readCol_('houses').forEach(function (x) {
    const d = x.data;
    if (!d || !isFinite(Number(d.lat))) return;
    const k = gridKey_(Number(d.lat), Number(d.lng));
    (grid[k] = grid[k] || []).push([Number(d.lat), Number(d.lng)]);
  });
  const t0 = Date.now(), now = new Date(), nowIso = now.toISOString(), rows = [];
  while (st.off < list.length && Date.now() - t0 < RUN_MS) {
    const b = list[st.off++];
    const kind = plKind_(b);
    if (kind === 'other') { st.other++; continue; }
    if (st.minArea && b.area != null && b.area < st.minArea) { st.small++; continue; }
    const tid = terrOfPoint_(ts, b.lat, b.lng);
    if (!tid) continue; // 区域の外は数えない
    if (nearExisting_(grid, b.lat, b.lng) || plHasMark_(grid, b)) { st.skipped++; continue; }
    const k = gridKey_(b.lat, b.lng);
    (grid[k] = grid[k] || []).push([b.lat, b.lng]);
    const id = 'h' + Utilities.getUuid().replace(/-/g, '').slice(0, 12);
    const isApt = kind === 'apt';
    rows.push([id, JSON.stringify({ id: id, terrId: tid, type: isApt ? 'apt' : 'house', lat: Math.round(b.lat * 1e6) / 1e6, lng: Math.round(b.lng * 1e6) / 1e6,
      label: '', units: [], prov: true, createdAt: nowIso, createdBy: 'import' }), now, 'import']);
    if (isApt) st.addApt++; else st.addHouse++;
  }
  if (rows.length) writeProvRows_(rows);
  if (st.off >= list.length) st.done = true;
  st.at = new Date().toISOString();
  plSave_(st);
}

/** 建物の外形の四角の中に、もう印があるか */
function plHasMark_(grid, b) {
  const dLat = (b.hh + 1) / 111320, dLng = (b.hw + 1) / (111320 * Math.cos(b.lat * Math.PI / 180));
  const y0 = Math.round((b.lat - dLat) * 9000), y1 = Math.round((b.lat + dLat) * 9000);
  const x0 = Math.round((b.lng - dLng) * 9000), x1 = Math.round((b.lng + dLng) * 9000);
  if ((y1 - y0 + 1) * (x1 - x0 + 1) > 900) return true; // 大きすぎる建物は、念のため入れない
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const arr = grid[y + ':' + x];
    if (arr && arr.some(function (p) { return plInside_(b, p[0], p[1]); })) return true;
  }
  return false;
}

/** まだ確かめていない仮の印の種類を、建物の用途に合わせる（仮のまま） */
function plFix_(st, ts, list, idx) {
  const lock = LockService.getScriptLock();
  lock.waitLock(60000);
  try {
    const map = readCol_('houses');
    const keep = {}; // 直さない家：尊重などの印・外国語・外の一覧と結んだ家
    readCol_('dnc').forEach(function (x, id) { keep[String(id).split('|')[0]] = true; });
    readCol_('langs').forEach(function (x, id) { keep[String(id).split('|')[0]] = true; });
    if (typeof gbRead_ === 'function') {
      try { gbRead_().forEach(function (x) { if (x && x.data && x.data.hid) keep[String(x.data.hid)] = true; }); } catch (e) { console.warn(e); }
    }
    // 建物ごとの印の数（1つの建物に印がいくつもあるときは、どれが正しいか分からないので直さない）
    const marks = new Map(), at = {};
    map.forEach(function (x, id) {
      const d = x.data;
      if (!d || !isFinite(Number(d.lat))) return;
      const bs = plAt_(list, idx, Number(d.lat), Number(d.lng));
      if (!bs.length) return;
      at[id] = bs;
      marks.set(bs[0], (marks.get(bs[0]) || 0) + 1);
    });
    const ups = [];
    map.forEach(function (x, id) {
      const d = x.data;
      if (!d || !d.prov || keep[id] || !at[id]) return;
      if (st.ids && st.ids.indexOf(d.terrId) < 0) return;
      if (!terrOfPoint_(ts, Number(d.lat), Number(d.lng))) return;
      const bs = at[id], b = bs[0];
      const kind = plKind_(b);
      // 重なった外形の建物が、ちがう種類なら決めない
      if (bs.slice(1).some(function (o) { return plKind_(o) !== kind; })) { if (plWouldFix_(d, kind, b)) st.fixUnclear++; return; }
      if (!plWouldFix_(d, kind, b)) return;
      if (marks.get(b) !== 1) { st.fixUnclear++; return; }
      const nd = Object.assign({}, d);
      if (d.type === 'apt') { nd.type = 'house'; delete nd.units; st.toHouse++; }
      else { nd.type = 'apt'; nd.units = []; st.toApt++; }
      ups.push([id, nd]);
    });
    if (ups.length) writeCol_('houses', map, ups, [], 'import');
  } finally { lock.releaseLock(); }
}

/** この仮の印を直すことになるか（はっきりしているときだけ） */
function plWouldFix_(d, kind, b) {
  if (d.type === 'apt') {
    const hasRooms = Array.isArray(d.units) && d.units.length > 0;
    return kind === 'house' && !hasRooms && !String(d.label || '').trim();
  }
  return kind === 'apt' && b.st >= 2;
}

/* ---------- 途中経過と、自動で続きを行う仕かけ ---------- */
function plState_() {
  const v = props_().getProperty(PL_STATE);
  if (!v) return null;
  try { return JSON.parse(v); } catch (e) { return null; }
}
function plSave_(st) { props_().setProperty(PL_STATE, JSON.stringify(st)); }
function plStop_() { props_().deleteProperty(PL_STATE); plRemoveTrigger_(); }
function plEnsureTrigger_() {
  const has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'importPlateauResume'; });
  if (!has) ScriptApp.newTrigger('importPlateauResume').timeBased().everyMinutes(5).create();
}
function plRemoveTrigger_() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'importPlateauResume') ScriptApp.deleteTrigger(t);
  });
}
