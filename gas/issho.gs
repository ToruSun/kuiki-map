/* =========================================================
   一緒に回る人を QR（または4けたの番号）で渡す
   ・tg_issue：区域の担当者（または今日の司会）が、10分だけ使える合いことばと番号を作る
   ・tg_take ：読み取った人が送る。サーバーがその区域の「一緒に回る人」に加える
     （担当者が自分で加えたのと同じ形にするため、担当者（司会）として applyChanges_ を通す）
   合いことばはキャッシュにだけ置く（シートに残さない）。番号は当てずっぽうを防ぐため、まちがいの回数を数える
   ========================================================= */
const TG_TTL = 600;        // 合いことばを使える秒数（10分）
const TG_MISS_MAX = 8;     // 1人が10分のうちにまちがえてよい回数

function tgApi_(user, req) {
  if (req.action === 'tg_issue') return tgIssue_(user, req);
  if (req.action === 'tg_take') return tgTake_(user, req);
  return { ok: false, error: 'unknown_action' };
}

/* その人が、この区域の一緒に回る人を変えてよいか（Code.gs の helpersMay_。渡しているあいだは渡された人・司会を預けているあいだは預かっている司会者） */
function tgCanGive_(settings, user, t) {
  if (!t || !t.holder || !Number(settings.groupOn)) return false;
  return helpersMay_({ settings: settings, me: user.id }, t);
}

function tgIssue_(user, req) {
  const settings = getSettings_();
  if (!Number(settings.groupOn)) return { ok: false, error: 'off' };
  const tid = String(req.tid || '');
  const row = readCol_('territories').get(tid);
  if (!row || !tgCanGive_(settings, user, row.data)) return { ok: false, error: 'not_yours' };
  const c = CacheService.getScriptCache();
  // 同じ人が同じ区域でもう一度開いたときは、まだ使える合いことばをそのまま出す（見せている途中で番号が変わらないように）
  const ik = 'tgi_' + user.id + '_' + tid;
  const prev = c.get(ik);
  if (prev) {
    try {
      const g = JSON.parse(c.get('tgt_' + prev) || 'null');
      if (g && g.exp - Date.now() > 90000) return { ok: true, token: prev, code: g.code, exp: g.exp };
    } catch (e) { /* 作り直す */ }
  }
  const token = newToken_().slice(0, 24);
  let code = '';
  for (let i = 0; i < 30 && !code; i++) {
    const k = String(Math.floor(Math.random() * 10000) + 10000).slice(1);
    if (!c.get('tgc_' + k)) code = k;
  }
  if (!code) return { ok: false, error: 'busy' };
  const exp = Date.now() + TG_TTL * 1000;
  const g = { tid: tid, by: user.id, code: code, exp: exp };
  c.putAll({ ['tgt_' + token]: JSON.stringify(g), ['tgc_' + code]: token, [ik]: token }, TG_TTL);
  return { ok: true, token: token, code: code, exp: exp };
}

function tgTake_(user, req) {
  const c = CacheService.getScriptCache();
  const mk = 'tgf_' + user.id;
  const miss = Number(c.get(mk) || 0);
  if (miss >= TG_MISS_MAX) return { ok: false, error: 'slow' };
  const fail = function (why) { c.put(mk, String(miss + 1), TG_TTL); return { ok: false, error: why }; };
  let token = /^[0-9a-f]{24}$/.test(String(req.gt || '')) ? String(req.gt) : ''; // req.token はログインの合いことば（QRの合いことばは gt）
  if (!token && /^\d{4}$/.test(String(req.code || ''))) token = c.get('tgc_' + req.code) || '';
  if (!token) return fail('expired');
  let g = null;
  try { g = JSON.parse(c.get('tgt_' + token) || 'null'); } catch (e) { g = null; }
  if (!g || !(g.exp > Date.now())) return fail('expired');
  const settings = getSettings_();
  if (!Number(settings.groupOn)) return { ok: false, error: 'off' };
  const giver = usersAll_().filter(function (u) { return u.id === g.by && u.active; })[0];
  if (!giver) return { ok: false, error: 'expired' };
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return { ok: false, error: 'busy' };
  try {
    const row = readCol_('territories').get(g.tid);
    const t = row && row.data;
    if (!t || !tgCanGive_(settings, giver, t)) return { ok: false, error: 'expired' };
    if (t.holder === user.id) return { ok: true, tid: g.tid, by: g.by, self: 1 };
    const now = Date.now();
    const cur = (Array.isArray(t.helpers) ? t.helpers : []).filter(function (h) { return h && Date.parse(h.until) > now; });
    if (cur.some(function (h) { return h.uid === user.id; })) return { ok: true, tid: g.tid, by: g.by, already: 1 };
    const max = t.group ? 40 : (Number(settings.groupMax) || 4);
    if (cur.length >= max) return { ok: false, error: 'full', max: max };
    const nt = Object.assign({}, t, { helpers: cur.concat([{ uid: user.id, until: jstDayEnd_(now), by: g.by, at: new Date(now).toISOString() }]) });
    const res = applyChanges_(giver, { territories: { up: [nt] } }, { outNow: true });
    if (res.rejected && res.rejected.length) return { ok: false, error: 'rejected' };
    return { ok: true, tid: g.tid, by: g.by, seq: seqInfo_().seq };
  } finally {
    lock.releaseLock();
  }
}
