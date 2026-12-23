/* =========================================================
   一緒に回る人を、地図からえらぶ・QR（または4けたの番号）で渡す（サーバーは gas/issho.gs）
   ・区域の担当者（今日の司会・渡された人）が、自分の区域の中の家のない所を押す → 下の帯（回る範囲の帯と同じ #partPeek）
     帯：一緒に回る人の名前（×で外す・dropHelper）・［＋ 加える］（openHelpers）・［QRで渡す］・グループの区域は［範囲を分ける］
   ・QRで渡す：サーバーが10分だけ使える合いことば（QR）と4けたの番号を作る。見せているあいだは、早めに最新を取りに行く（tgWatch）
   ・受け取る人：区域カードの画面の［QRで受け取る］（かんたんモードでは出さない） → アプリの中のカメラで読み取る（または番号）
     → サーバーが「一緒に回る人」に加える → その区域の地図をすぐ開く
   ・ふつうのカメラで読み取って ?g= のリンクから開いたときも、同じように受け取る（app.js の readToken → tgPending）
   帯の出し入れ（terrPeek）・地図のタップは app.js（onTerrTap・hidePartPeek・partFocus）
   ========================================================= */
(function () {
  const JSQR = 'vendor/jsqr-1.4.0/jsQR.js';
  const TG_RE = /^[0-9a-f]{24}$/;
  const tgWord = t => (t && t.group && !isPassee(t) ? '今日回る人' : '一緒に回る人');

  /* 帯を出してよい区域か（自分が今、人を加えられる区域＝app.js の canAdd で、「一緒に回る」を使う設定） */
  window.tgPeekOk = t => !!t && mode === 'normal' && !focusCard && D().settings.groupOn !== 0 && canAdd(t);

  window.showTerrPeek = function (t) {
    const el = $('#partPeek'); if (!el || !t) return;
    partPeek = null;
    terrPeek = t.id;
    if (terrCard) { terrCard = null; terrFlashOff(); } // 押した区域のカード（app.js の showTerrCard）と入れかえる
    const hs = helpersOf(t);
    el.classList.remove('tc'); el.classList.add('tp');
    // 名前をそのまま並べる（×で外す・［＋ 加える］で足す）。範囲を分けるのも、この帯から
    el.innerHTML = `<div class="pp-t"><b>区域${esc(t.no)}　${esc(t.name || '')}</b><small>${tgWord(t)}（${hs.length}人・今日まで）</small></div>
      <button type="button" class="tc-x" id="tpClose" aria-label="えらぶのをやめる">✕</button>
      <div class="tpnames">${hs.map(h => `<button type="button" class="tpname" data-tpdel="${esc(h.uid)}" aria-label="${esc(uname(h.uid))}さんを外す">${esc(uname(h.uid))}さん <span aria-hidden="true">×</span></button>`).join('')}<button type="button" class="tpname add" id="tpPeople">＋ 加える</button></div>
      <div class="pp-b"><button type="button" class="btn" id="tpQr">QRで渡す</button>${t.group && canSplit(t) ? '<button type="button" class="btn" id="tpParts">範囲を分ける</button>' : ''}</div>`;
    el.hidden = false;
    $('#tpClose').onclick = () => clearTerrSel(); // ✕：帯を閉じて、えらんでいる区域もやめる（app.js）
    $('#tpPeople').onclick = () => openHelpers(t.id);
    $('#tpQr').onclick = () => openTgQr(t.id);
    if ($('#tpParts')) $('#tpParts').onclick = () => { hidePartPeek(); startPartSplit(t.id); };
    $$('[data-tpdel]', el).forEach(b => { b.onclick = async () => { if (await dropHelper(t.id, b.dataset.tpdel)) repaintPeek(); }; });
    renderTerrs(); renderHouses();
  };
  /* 届いた変更で人が変わったら、帯の名前も直す */
  function repaintPeek() {
    if (!terrPeek) return;
    const t = terrById(terrPeek), el = $('#partPeek');
    if (!t || !canAdd(t)) { hidePartPeek(); return; }
    if (el && !el.hidden) window.showTerrPeek(t);
  }

  /* ---------- QRで渡す（担当者・今日の司会） ---------- */
  let tg = null, tgTimer = null; // tg：{ tid, token, code, exp, seen（もう加わっている人） }
  const qrUrl = token => location.origin + location.pathname + '?g=' + token;
  async function issue(tid) {
    if (!LIVE) return { token: '0'.repeat(24), code: '0000', exp: Date.now() + 600000, demo: true }; // 練習モード：見た目だけ
    return api('tg_issue', { tid });
  }
  async function openTgQr(tid) {
    const t = terrById(tid);
    if (!t || !canAdd(t)) return;
    setSheet(headHtml(t, 'QRで渡す', esc(t.name || '')) + '<p class="muted">QRを用意しています…</p><button class="btn block" data-close>閉じる</button>');
    let g;
    try { g = await issue(tid); }
    catch (e) {
      const why = e.code === 'not_yours' ? 'この区域の担当者（今日の司会）だけが渡せます。'
        : e.code === 'off' ? '今は「一緒に回る」を使わない設定です。'
        : e.code === 'unknown_action' ? 'サーバーがまだ新しくなっていません。少し待ってから、もう一度押してください。'
        : '電波の良い所で、もう一度押してください。';
      setSheet(headHtml(t, 'QRで渡す', '') + `<div class="notice warn">QRを作れませんでした。<br>${why}</div><button class="btn block" id="tgOther">人を名前でえらぶ</button><button class="btn block" data-close>閉じる</button>`);
      $('#tgOther').onclick = () => openHelpers(tid);
      return;
    }
    tg = { tid, token: g.token, code: g.code, exp: Number(g.exp) || Date.now() + 600000, demo: !!g.demo, seen: new Set(helpersOf(t).map(h => h.uid)) };
    setSheet(headHtml(t, 'QRで渡す', esc(t.name || '')) + `
      <div class="qrbox"><canvas id="tgCv" aria-label="一緒に回る人を加えるQRコード"></canvas></div>
      <p class="tgcode">番号 <b>${esc(tg.code)}</b></p>
      <p class="hint tgleft" id="tgLeft"></p>
      <p class="hint">相手の区域マップの［QRで受け取る］を押してから、読み取ってもらいます（カメラのアプリで読み取ると、ブラウザが開いてしまい受け取れないことがあります）。カメラで読めないときは、この番号を入れてもらいます。<br>読み取った人は、今日の終わりまで${tgWord(t)}になります。続けて何人にも見せられます。</p>
      ${tg.demo ? '<div class="notice info">練習モードのQRです（読み取っても加わりません）。</div>' : ''}
      <div id="tgWho"></div>
      <button class="btn block" id="tgPeople">人を変える</button>
      <button class="btn block" data-close>閉じる</button>`);
    try { QR.draw($('#tgCv'), qrUrl(tg.token), 7); }
    catch (e) { $('#tgCv').parentNode.innerHTML = '<p class="muted">QRを作れませんでした。番号を入れてもらってください。</p>'; }
    $('#tgPeople').onclick = () => openHelpers(tid);
    tgWatch = true; nextPollAt = 0; // 見せているあいだは、読み取った人がすぐ分かるように早めに取りに行く
    paintWho();
    clearInterval(tgTimer);
    tgTimer = setInterval(tick, 1000);
    tick();
  }
  function tick() {
    const left = $('#tgLeft');
    if (!tg || !left) { clearInterval(tgTimer); tgTimer = null; tgWatch = false; return; }
    const s = Math.round((tg.exp - Date.now()) / 1000);
    if (s <= 45 && !tg.renew) { // もうすぐ使えなくなる：新しいQRに取りかえる
      tg.renew = true;
      issue(tg.tid).then(g => {
        if (!tg || !$('#tgCv')) return;
        Object.assign(tg, { token: g.token, code: g.code, exp: Number(g.exp) || Date.now() + 600000, renew: false });
        try { QR.draw($('#tgCv'), qrUrl(tg.token), 7); } catch (e) { /* 番号だけで */ }
        const b = $('.tgcode b'); if (b) b.textContent = tg.code;
      }).catch(() => { if (tg) tg.renew = false; });
    }
    left.textContent = s > 60 ? `あと${Math.ceil(s / 60)}分使えます` : s > 0 ? `あと${s}秒で新しいQRになります` : '新しいQRを用意しています…';
  }
  function paintWho() {
    const box = $('#tgWho'); if (!box || !tg) return;
    const t = terrById(tg.tid), hs = helpersOf(t);
    box.innerHTML = `<p class="q">${tgWord(t)}（${hs.length}人）</p>` + (hs.length
      ? `<p>${hs.map(h => `<span class="${tg.fresh && tg.fresh.has(h.uid) ? 'tgnew' : ''}">${esc(uname(h.uid))}さん</span>`).join('・')}</p>`
      : '<p class="muted">まだだれも読み取っていません。</p>');
  }
  /* 届いた変更（app.js の applyInbox から）：QRを見せていれば、加わった人を知らせる */
  window.tgOnInbox = function () {
    repaintPeek();
    if (!tg || !$('#tgCv')) return;
    const t = terrById(tg.tid); if (!t) return;
    const add = helpersOf(t).filter(h => !tg.seen.has(h.uid));
    if (add.length) {
      add.forEach(h => tg.seen.add(h.uid));
      tg.fresh = new Set(add.map(h => h.uid));
      toast(`${add.map(h => uname(h.uid) + 'さん').join('・')}が加わりました`);
      try { navigator.vibrate && navigator.vibrate(80); } catch (e) { /* 使えない機種 */ }
    }
    paintWho();
  };
  /* 画面を閉じたとき（app.js の closeSheet から） */
  window.tgStop = function () {
    tg = null; clearInterval(tgTimer); tgTimer = null;
    stopCam();
  };

  /* ---------- QRで受け取る ---------- */
  let cam = null; // { stream, loop, det }
  function stopCam() {
    if (!cam) return;
    clearTimeout(cam.loop);
    try { cam.stream.getTracks().forEach(x => x.stop()); } catch (e) { /* もう止まっている */ }
    cam = null;
  }
  window.tgTakeHtml = function () {
    if (!D().settings || D().settings.groupOn === 0 || isSimple()) return ''; // 区域カードの画面だけに出す。かんたんモードでは出さない
    return `<div class="tgtake"><button type="button" class="btn primary" data-tgtake>QRで受け取る</button><small>一緒に回る人がQRを見せたら、ここを押して読み取ります。</small></div>`;
  };
  async function openTgTake() {
    if (D().settings.groupOn === 0) { toast('今は「一緒に回る」は使えない設定です'); return; }
    setSheet(headHtml(null, 'QRで受け取る', '一緒に回る人のQRを読み取ります') + `
      <div class="tgcam"><video id="tgVid" playsinline muted autoplay></video><div class="tgframe" aria-hidden="true"></div></div>
      <p class="hint tgmsg" id="tgMsg">担当者のスマホのQRを、わくに入れてください</p>
      <button class="btn block" id="tgByCode">番号で受け取る</button>
      <button class="btn block" data-close>やめる</button>`);
    $('#tgByCode').onclick = openCode;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { openCode('このスマホでは、アプリの中のカメラが使えません。番号を入れてください。'); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); }
    catch (e) { openCode('カメラが使えませんでした（カメラの使用を許可していないかもしれません）。番号を入れてください。'); return; }
    const v = $('#tgVid');
    if (!v) { stream.getTracks().forEach(x => x.stop()); return; } // 待つあいだに閉じた
    stopCam();
    cam = { stream, loop: null, det: null };
    v.srcObject = stream;
    try { await v.play(); } catch (e) { /* autoplay で動く */ }
    try { if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) cam.det = new BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { cam.det = null; }
    if (!cam) return;
    if (!cam.det && !window.jsQR) { try { await loadScript(JSQR); } catch (e) { stopCam(); openCode('読み取りの準備ができませんでした。番号を入れてください。'); return; } }
    scan();
  }
  const cv = document.createElement('canvas');
  async function scan() {
    if (!cam) return;
    const v = $('#tgVid');
    if (!v) { stopCam(); return; }
    let text = '';
    try {
      if (v.readyState >= 2 && v.videoWidth) {
        if (cam.det) { const r = await cam.det.detect(v); if (r && r[0]) text = r[0].rawValue || ''; }
        else if (window.jsQR) {
          const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
          cv.width = Math.round(v.videoWidth * k); cv.height = Math.round(v.videoHeight * k);
          const x = cv.getContext('2d', { willReadFrequently: true });
          x.drawImage(v, 0, 0, cv.width, cv.height);
          const r = jsQR(x.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, { inversionAttempts: 'dontInvert' });
          if (r) text = r.data || '';
        }
      }
    } catch (e) { /* 次の絵で */ }
    if (!cam) return;
    if (text) {
      const token = tokenOf(text);
      if (token) { stopCam(); take({ gt: token }); return; }
      const m = $('#tgMsg'); if (m) m.textContent = 'このQRは、一緒に回る人のQRではありません。担当者の［QRで渡す］のQRを読み取ってください。';
    }
    cam.loop = setTimeout(scan, 180);
  }
  function tokenOf(text) {
    try { const u = new URL(String(text)); if (u.origin !== location.origin) return ''; const g = u.searchParams.get('g') || ''; return TG_RE.test(g) ? g : ''; }
    catch (e) { return ''; }
  }
  function openCode(note) {
    stopCam();
    setSheet(headHtml(null, '番号で受け取る', '') + `
      ${typeof note === 'string' && note ? `<div class="notice info">${esc(note)}</div>` : ''}
      <p>担当者のQRの下にある、4けたの番号を入れてください。</p>
      <input type="text" id="tgNum" class="tgnum" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="one-time-code" aria-label="4けたの番号">
      <button class="btn primary block" id="tgGo">受け取る</button>
      <button class="btn block" id="tgCam">QRを読み取る</button>
      <button class="btn block" data-close>やめる</button>`);
    const inp = $('#tgNum');
    inp.oninput = () => { inp.value = inp.value.replace(/[^0-9０-９]/g, '').replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).slice(0, 4); if (inp.value.length === 4) $('#tgGo').focus(); };
    $('#tgGo').onclick = () => { if (!/^\d{4}$/.test(inp.value)) { toast('4けたの番号を入れてください'); return; } take({ code: inp.value }); };
    $('#tgCam').onclick = openTgTake;
    setTimeout(() => inp.focus(), 50);
  }
  function takeFail(msg, again) {
    setSheet(headHtml(null, 'QRで受け取る', '') + `<div class="notice warn"><b>${esc(msg[0])}</b><br>${esc(msg[1])}</div>
      ${again ? '<button class="btn primary block" id="tgAgain">もう一度読み取る</button><button class="btn block" id="tgAgainCode">番号で受け取る</button>' : ''}
      <button class="btn block" data-close>閉じる</button>`);
    if (again) { $('#tgAgain').onclick = openTgTake; $('#tgAgainCode').onclick = () => openCode(); }
  }
  async function take(arg) {
    if (!LIVE) { closeSheet(); toast('練習モードでは受け取れません'); return; }
    setSheet(headHtml(null, 'QRで受け取る', '') + '<p class="muted">受け取っています…</p>');
    let j;
    // QRの合いことばは gt で送る（token はログインの合いことば。上書きすると、サーバーが「登録なし」と返してしまう）
    try { j = await api('tg_take', arg); }
    catch (e) {
      const c = e.code;
      if (c === 'expired') return takeFail(['このQR（番号）は使えなくなりました', 'QRは10分で使えなくなります。担当者に、もう一度［QRで渡す］を押してもらってください。'], true);
      if (c === 'slow') return takeFail(['番号のまちがいが続いたので、少し止めています', '10分ほど待ってから、QRを読み取ってください。'], false);
      if (c === 'full') return takeFail(['この区域には、もう加えられません', '1つの区域に加えられる人数をこえています。担当者に相談してください。'], false);
      if (c === 'off') return takeFail(['今は「一緒に回る」を使わない設定です', '区域係に相談してください。'], false);
      if (c === 'unknown_action') return takeFail(['サーバーがまだ新しくなっていません', '少し待ってから、もう一度読み取ってください。'], true);
      return takeFail(['受け取れませんでした', '電波の良い所で、もう一度読み取ってください。'], true);
    }
    closeSheet();
    try { await refresh(true); } catch (e) { /* 地図は今の手元のデータで開く。次の問い合わせで届く */ }
    const t = terrById(j.tid);
    if (!t) { toast('受け取りました。地図に出ないときは、少し待ってから区域カードを開いてください'); return; }
    const a = todayAsgs().find(x => x.t.id === t.id); // ホームの「たのまれました」は、もう見たことにする（地図を開いたので）
    if (a) { asgMarkSeen(a.keys); if (seenParts) a.keys.forEach(k => seenParts.add(k)); }
    openTerr(t.id);
    toast(j.self ? `区域${t.no}は、あなたの区域です`
      : j.already ? `区域${t.no}を、もう一緒に回っています（今日まで）`
      : `${uname(j.by)}さんの区域${t.no}を、今日一緒に回ります（今日まで）`);
  }

  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-tgtake]');
    if (b) { e.preventDefault(); openTgTake(); }
  });

  /* ?g= のリンクから開いたとき（app.js のはじめの読み込みのあとに呼ぶ） */
  window.tgBoot = function () {
    if (tgPending && TG_RE.test(tgPending)) { const g = tgPending; tgPending = ''; setTimeout(() => take({ gt: g }), 800); }
    tgPending = '';
  };
})();
