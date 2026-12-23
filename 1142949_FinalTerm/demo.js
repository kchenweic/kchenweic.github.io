// ============================================================
//  規則示範（人機對戰開局時可用）：自動擺出接近終盤的局面，逐步示範重要規則並附字幕
//  示範期間由示範腳本操作黑白雙方（電腦不自己思考），結束後照常結算；再戰一局就回到一般人機對戰
// ============================================================
const DEMO_POS = ['.XXO.O.O.', 'XXXXOOOOO', '.X.X.OO.O', 'XXXX.O.OO', '.X.X.OOOO', 'XXXXXOO.O', 'XXOOXOOOO', 'X.XOXXOOO', '.XX.XXO.X'];
const COORD = s => (9 - +s.slice(1)) * 9 + 'ABCDEFGHJ'.indexOf(s[0]);
let demoCap = null;   // 畫面上的示範字幕 { title, desc, t0 }
let demoMarks = [];   // 棋盤上的標記：{ p, kind: 'lib' 氣／'x' 禁止／'ring' 重點, col }
let demoLabels = [];  // 棋串旁的文字（例如「4 氣」）：{ p, str, col }
function markGroupLibs(p, col = '120,255,200', label = true, labelStr) {
  const g = E.groupAt(S.board, p);
  for (const l of g.libs) demoMarks.push({ p: l, kind: 'lib', col });
  for (const st of g.stones) demoMarks.push({ p: st, kind: 'ring', col });
  if (label) demoLabels.push({ p, str: labelStr || `${g.libs.size} 氣`, col, pts: [...g.libs, ...g.stones] });
  return g;
}
function clearMarks() { demoMarks = []; demoLabels = []; }
function drawDemoMarks(t) {
  if (!demoMarks.length && !demoLabels.length) return;
  const pulse = .65 + .35 * Math.sin(t * .008), s = Math.max(.85, lastScale || 1);
  const c0 = PP(40, 2), cy = PP(49, 2), cx = PP(41, 2), ry = clamp(Math.abs(cy.y - c0.y) / Math.max(1, Math.abs(cx.x - c0.x)), .35, 1);   // 依目前鏡頭算出圓圈要壓扁多少
  ctx.save();
  for (const m of demoMarks) {
    const q = PP(m.p, m.kind === 'ring' ? STONE_T + 2 : 2), r = 22 * s;
    if (m.kind === 'lib') {
      ctx.globalCompositeOperation = 'lighter'; glow(q.x, q.y, r * 2.2, m.col.split(',').map(Number), .8 * pulse); ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = `rgba(${m.col},${.35 + .2 * pulse})`; ctx.beginPath(); ctx.ellipse(q.x, q.y, r * 1.0, r * 1.0 * ry, 0, 0, 7); ctx.fill();   // 實心半透明圓：一眼看出哪些點是氣
      ctx.strokeStyle = `rgba(${m.col},${.7 + .3 * pulse})`; ctx.lineWidth = 5 * s; ctx.stroke();
      text('氣', q.x, q.y - r * .05, Math.round(24 * s), '#ffffff', { lw: 5, stroke: `rgba(0,60,40,.95)` });
    } else if (m.kind === 'x') {
      ctx.globalCompositeOperation = 'lighter'; glow(q.x, q.y, r * 2, [255, 60, 60], .5 * pulse); ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = `rgba(255,70,70,${pulse})`; ctx.lineWidth = 9 * s; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(q.x - r, q.y - r * .6); ctx.lineTo(q.x + r, q.y + r * .6); ctx.moveTo(q.x + r, q.y - r * .6); ctx.lineTo(q.x - r, q.y + r * .6); ctx.stroke();
      text('不能下', q.x, q.y + r * 1.5, Math.round(22 * s), '#ff8080', { lw: 6, stroke: 'rgba(40,0,0,.95)' });
    } else if (m.kind === 'dead') {
      ctx.globalCompositeOperation = 'lighter'; glow(q.x, q.y, r * 2, [255, 80, 80], .45 * pulse); ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = `rgba(255,90,90,${.6 + .4 * pulse})`; ctx.lineWidth = 4 * s; ctx.beginPath(); ctx.ellipse(q.x, q.y, r * 1.15, r * 1.15 * ry, 0, 0, 7); ctx.stroke();
      text('死子？', q.x, q.y - r * 1.5, Math.round(24 * s), '#ff9090', { lw: 6, stroke: 'rgba(40,0,0,.95)' });
    } else if (m.kind === 'terr') {   // 數子法：每個空點標出歸屬（藍＝黑地、粉＝白地、金＝共用）
      ctx.fillStyle = `rgba(${m.col},${.55 + .25 * pulse})`; ctx.beginPath(); ctx.ellipse(q.x, q.y, r * .62, r * .62 * ry, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2; ctx.stroke();
      if (m.str) text(m.str, q.x, q.y, Math.round(22 * s), '#ffffff', { lw: 5, stroke: 'rgba(60,40,0,.95)' });
    } else if (m.kind === 'tag') {   // 重點標記：彩色光圈＋上方文字（例如「公共點」「將被提走」「劫」）
      const c = m.col.split(',').map(Number);
      ctx.globalCompositeOperation = 'lighter'; glow(q.x, q.y, r * 2.2, c, .6 * pulse); ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = `rgba(${m.col},${.75 + .25 * pulse})`; ctx.lineWidth = 6 * s; ctx.beginPath(); ctx.ellipse(q.x, q.y, r * 1.15, r * 1.15 * ry, 0, 0, 7); ctx.stroke();
      if (m.fill) { ctx.fillStyle = `rgba(${m.col},${.35 + .2 * pulse})`; ctx.fill(); }
      if (m.str) text(m.str, q.x, q.y - r * 1.75 - (m.up || 0) * s, Math.round(26 * s), `rgb(${m.col})`, { lw: 6, stroke: 'rgba(0,0,0,.92)' });
    } else {
      ctx.strokeStyle = `rgba(${m.col},${.5 + .5 * pulse})`; ctx.lineWidth = 3 * s; ctx.beginPath(); ctx.ellipse(q.x, q.y, r * 1.05, r * 1.05 * ry, 0, 0, 7); ctx.stroke();
    }
  }
  for (const L of demoLabels) {   // 總數標籤放在整組標記的最上方，不壓到「氣」圈
    const q = PP(L.p, STONE_T + 40); let top = q.y; for (const pt of (L.pts || [])) top = Math.min(top, PP(pt, STONE_T).y);
    text(L.str, q.x, top - 34 * s, Math.round(28 * s), '#ffffff', { lw: 6, stroke: 'rgba(0,40,30,.95)' });
  }
  ctx.restore();
}
// 規則分類顏色：每條規則的說明框左邊有同色標籤，棋盤標記也用同一個顏色，一眼看出是哪一類
const CAT = {
  基本: { col: '110,240,190', name: '基本' }, 提示: { col: '255,214,140', name: '提示' }, 吃子: { col: '255,150,80', name: '吃子' },
  禁止: { col: '255,80,100', name: '禁止' }, 打劫: { col: '190,140,255', name: '打劫' }, 終局: { col: '110,180,255', name: '終局' }, 計分: { col: '255,220,100', name: '計分' },
};
const DEMO_TOTAL = 25; let demoNo = 0;
function setCap(title, desc, cat) { if (cat) demoNo++; demoCap = { title, desc, cat: cat && CAT[cat], no: cat ? demoNo : 0, t0: clock() }; }
function drawDemoCap(t) {
  if (!demoCap || !S.demoRun) { hideCapEl(); return; }
  const a = Math.min(1, (t - demoCap.t0) / 250); let y = H - 112;
  if (S.phase === 'end') {   // 結算畫面：說明框放在最下方按鈕的上面，不蓋住成績單
    const eb = $('endBtns'), cr = cv.getBoundingClientRect();
    const bt = eb.hidden ? H * .853 : (eb.getBoundingClientRect().top - cr.top) * H / Math.max(1, cr.height);
    y = bt - Math.min(104 * uiScale(), H * .14) - 10;
  } else if (!$('scorePanel').hidden) {   // 確認死活時：說明框放在計分面板正上方，不重疊
    const pr = $('scorePanel').getBoundingClientRect(), cr = cv.getBoundingClientRect();
    y = (pr.top - cr.top) * H / Math.max(1, cr.height) - Math.min(104 * uiScale(), H * .14) - 10;
  }   // 示範時下方工具列隱藏，說明框放在原本工具列的位置；確認死活時往上移
  // 說明框用網頁文字（DOM）顯示，不畫在畫布上：字是螢幕原生解析度，不會因畫布解析度上限而模糊
  const w = Math.min(W * .94, 1040 * uiScale()), h = Math.min(104 * uiScale(), H * .14), y2 = Math.min(y, H - h - 6), x0 = W / 2 - w / 2;
  const el = capEl(), cr = cv.getBoundingClientRect(), k = cr.width / Math.max(1, W);
  el.style.left = (cr.left + x0 * k) + 'px'; el.style.top = (cr.top + y2 * k) + 'px';
  el.style.width = (w * k) + 'px'; el.style.height = (h * k) + 'px'; el.style.fontSize = Math.min(h * k / 104 * 16, w * k / 1040 * 16 * 1.7) + 'px';   // 手機窄螢幕：字跟著寬度縮小，不會擠出框外
  el.style.display = 'flex';
  if (el._cap !== demoCap) {   // 換內容時才重建，並播放淡入
    el._cap = demoCap; const col = demoCap.cat ? demoCap.cat.col : '255,214,140';
    el.style.borderColor = `rgb(${col})`;
    el.innerHTML = (demoCap.cat ? `<div class="dc-badge" style="background:rgb(${col})"><b>${demoCap.cat.name}</b><span>規則 ${demoCap.no}/${DEMO_TOTAL}</span></div>` : '')
      + `<div class="dc-body"><div class="dc-title" style="color:rgb(${col})">${demoCap.title}</div><div class="dc-desc">${demoCap.desc}</div></div>`;
    el.classList.remove('dc-in'); void el.offsetWidth; el.classList.add('dc-in');
  }
}
let _capEl = null;
function capEl() {
  if (_capEl) return _capEl;
  const st = document.createElement('style');
  st.textContent = `
#demoCapBox { position: fixed; z-index: 15; pointer-events: none; display: none; box-sizing: border-box;
  background: rgba(12,5,20,.92); border: 3px solid; font-family: ${UI}; color: #fff; overflow: hidden; }
#demoCapBox.dc-in { animation: dcIn .25s ease-out; }
@keyframes dcIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
#demoCapBox .dc-badge { flex: 0 0 auto; min-width: 15%; padding: 0 .7em; box-sizing: border-box; white-space: nowrap; display: flex; flex-direction: column; align-items: center; justify-content: center; color: #160812; }
#demoCapBox .dc-badge b { font-size: 2.1em; font-weight: 900; line-height: 1.1; letter-spacing: .05em; }
#demoCapBox .dc-badge span { font-size: 1.05em; font-weight: 700; margin-top: .2em; }
#demoCapBox .dc-body { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 0 1em; text-align: center; }
#demoCapBox .dc-title { font-size: 2.15em; font-weight: 900; line-height: 1.2; letter-spacing: .04em; text-shadow: 0 2px 0 #000, 0 0 2px #000; }
#demoCapBox .dc-desc { font-size: 1.32em; font-weight: 700; line-height: 1.35; margin-top: .25em; }`;
  document.head.appendChild(st);
  _capEl = document.createElement('div'); _capEl.id = 'demoCapBox'; document.body.appendChild(_capEl);
  return _capEl;
}
function hideCapEl() { if (_capEl) { _capEl.style.display = 'none'; _capEl._cap = null; } }
const _drawToastDemo = drawToast;
// 示範期間：鏡頭固定成清楚的斜俯視、隱藏下方工具列（讓棋盤完整露出）；示範結束或重新開局時還原
let demoUI = null;
const DEMO_CAM = { play: { pitch: 42, zoom: 1, panY: -30 }, score: { pitch: 42, zoom: .8, panY: -100 } };   // 接近正上方俯視：最遠那排也看得清楚；確認死活時棋盤縮小上移，避開計分面板
function demoCamStep() {
  const T = DEMO_CAM[$('scorePanel').hidden ? 'play' : 'score'];
  cam.yaw += (0 - cam.yaw) * .08; cam.panX += (0 - cam.panX) * .08;
  for (const k of ['pitch', 'zoom', 'panY']) cam[k] += (T[k] - cam[k]) * .08;
}
function demoUIOn() {
  if (demoUI) return; demoUI = { orbit: orbitMode };
  orbitMode = 'off';
  $('actionBar').style.visibility = 'hidden';
}
function demoUIOff() { if (!demoUI) return; orbitMode = demoUI.orbit; demoUI = null; $('actionBar').style.visibility = ''; }
drawToast = function (t) {
  if (!S.demoRun && demoUI) demoUIOff();
  if (S.demoRun && S.phase === 'end' && !demoCap && demoUI) demoUIOff();
  if (S.demoRun && demoUI) demoCamStep();
  if (S.demoRun) drawDemoMarks(t); _drawToastDemo(t); drawDemoCap(t);
};

const untilIdle = async gid => { while (S.busy && gid === gameId) await wait(60); };
async function runDemo() {
  if (!(S.phase === 'play' && S.moveNo === 0 && S.toPlay === BLACK && !S.busy && !S.demoRun)) return;
  const gid = gameId, alive = () => gid === gameId;
  S.demoRun = true; S.busy = true; aiPre = null; demoNo = 0; updateUI(); demoUIOn();
  banner('規則示範', [255, 230, 170], 1600, 60, '自動擺出接近終盤的局面，逐步示範重要規則');
  // 0) 基本觀念：交叉點、氣、角與邊、斜角不相連、棋串共用氣
  const put = (s, c = BLACK) => { const p = COORD(s); S.board[p] = c; S.anim.set(p, { kind: 'drop', t0: clock(), dur: 420, h: 160, axis: randAxis(), spins: 1 }); SFX.land(c); return p; };
  S.busy = false; updateUI(); S.busy = true;
  setCap('落子在交叉點', '棋子下在線與線的交叉點上，不是格子裡', '基本'); put('E5'); demoMarks.push({ p: COORD('E5'), kind: 'tag', col: CAT.基本.col, str: '交叉點' }); await wait(3000); if (!alive()) return;
  clearMarks(); setCap('氣', '棋子上下左右相鄰的空點：天元一子有 4 氣', '基本'); markGroupLibs(COORD('E5')); await wait(3600); if (!alive()) return;
  clearMarks(); put('A1'); put('E1'); await wait(500);
  setCap('邊和角的氣比較少', '角上一子只有 2 氣，邊上一子 3 氣', '基本'); markGroupLibs(COORD('A1')); markGroupLibs(COORD('E1'), '255,220,120'); await wait(3000); if (!alive()) return;
  clearMarks(); put('F4'); await wait(500);
  setCap('斜角不相連', 'E5 和 F4 只有斜對角，各是一串，各算各的氣', '基本'); markGroupLibs(COORD('E5')); markGroupLibs(COORD('F4'), '255,220,120'); await wait(3200); if (!alive()) return;
  clearMarks(); put('E4'); await wait(500);
  setCap('棋串共用氣', 'E4 把三顆連成一串，整串共用氣，同一空點只算一次', '基本'); markGroupLibs(COORD('E4')); await wait(3400); if (!alive()) return;
  clearMarks(); S.board.fill(0); S.anim.clear && S.anim.clear(); SFX.whoosh && SFX.whoosh(); await wait(400);
  setCap('示範盤面', '接下來：棋盤快下滿、雙方短兵相接的實戰局面');
  // 1) 快速擺子
  const bl = [], wh = [];
  DEMO_POS.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === 'X') bl.push(r * 9 + c); else if (ch === 'O') wh.push(r * 9 + c); }));
  const order = []; while (bl.length || wh.length) { if (bl.length) order.push([bl.shift(), BLACK]); if (wh.length) order.push([wh.shift(), WHITE]); }
  for (let i = 0; i < order.length; i++) {
    const [p, c] = order[i]; S.board[p] = c;
    S.anim.set(p, { kind: 'drop', t0: clock(), dur: 280, h: 110, axis: randAxis(), spins: 1 });
    if (i % 3 === 0) SFX.tick(i);
    await wait(40); if (!alive()) return;
  }
  await wait(500); if (!alive()) return;
  const k = E.posKey(S.board, BLACK);
  S.history = new Set([k]); S.keys = [k]; S.toPlay = BLACK; S.lastMove = -1; S.ko = -1; S.koShow = -1; S.passes = 0;
  refreshAtari(); S.est = estimate(); S.busy = false; updateUI();
  // 規則提示：平常對局時棋盤會直接標出叫吃・提・禁，滑鼠移到那一格看完整說明（這裡模擬滑鼠停在 D1）
  setCap('規則提示', '平常對局，棋盤直接標出「叫吃」「提」「禁」；滑鼠移到那格看完整說明', '提示');
  demoHint = { pt: -1 }; await wait(3200); if (!alive()) { demoHint = null; return; }
  demoHint = { pt: COORD('D1') }; await wait(3200); demoHint = null; if (!alive()) return;
  // 2) 逐步示範：每一步 = 說明框出現 → 棋盤上標出重點 → 實際下（或試著下）→ 停一下讓人看清楚結果
  const C = CAT;
  const STEPS = [
    ['叫吃', '白三子 C3、D3、D2 只剩 D1 一口氣，再被下 D1 就會被提走', '吃子', { look: 'C3', lab: '叫吃・剩 1 氣' }],
    ['提子', '黑下 D1：三子沒有氣，一起提走（提掉的點標「提」）', '吃子', { mv: 'D1', cap: 1 }],
    ['禁著點', '白下 A9：自己 0 氣、又提不到黑子，所以不能下', '禁止', { tryMv: 'A9', tag: '下了 0 氣' }],
    ['收官', '白補中間的公共點 E5', '終局', { mv: 'E5', tag: '公共點' }],
    ['能提子就能下', 'E9 四周被包圍，但下去能提掉只剩 1 氣的白 D9，所以可以下', '吃子', { mv: 'E9', pre: 'D9', tag: '下這裡', cap: 1 }],
    ['打劫', '白不能立刻在 D9 提回：會回到上一手的局面（禁止全局同形）', '打劫', { tryMv: 'D9', tag: '劫・不能立刻提回', tagCol: C.打劫.col }],
    ['找劫材', '白先在別處 H7 下一手（劫材）', '打劫', { mv: 'H7', tag: '劫材', tagCol: C.打劫.col }],
    ['多子也是禁著點', '黑下 H1：連同 J1 兩子都 0 氣，又提不到子，所以不能下', '禁止', { tryMv: 'H1', pre: 'J1', tag: '兩子 0 氣' }],
    ['在別處下一手', '黑下 E7，沒有去消劫', '打劫', { mv: 'E7', tag: '別處', tagCol: C.打劫.col }],
    ['隔手可提回', '雙方各下過一手，現在白可以在 D9 提回劫', '打劫', { mv: 'D9', pre: 'E9', tag: '現在可以提', tagCol: C.打劫.col, cap: 1 }],
    ['虛著', '黑這一手選擇不下（PASS）', '終局', { pass: 1 }],
    ['虛著後仍可落子', '白 E9 把劫消掉；有人落子，連續虛著重新計算', '終局', { mv: 'E9', tag: '消劫' }],
    ['雙方連續虛著', '黑、白連續虛著 → 對局結束，進入確認死活', '終局', { pass: 2 }],
  ];
  for (const [title, desc, cat, act] of STEPS) {
    if (!alive()) return;
    await untilIdle(gid); clearMarks(); setCap(title, desc, cat);
    const col = C[cat].col, tcol = act.tagCol || col;
    if (act.pre) markGroupLibs(COORD(act.pre), '255,120,120', true, '剩 1 氣');
    await wait(act.pre ? 2600 : 1800); if (!alive()) return;
    if (act.look) { markGroupLibs(COORD(act.look), '255,120,120', true, act.lab); await wait(3400); }
    else if (act.tryMv) {
      const p = COORD(act.tryMv);
      demoMarks.push({ p, kind: 'x' }); if (act.tag) demoMarks.push({ p, kind: 'tag', col: tcol, str: act.tag, up: 10 });
      await wait(900); await playMove(p, S.toPlay); await wait(2600);
    }
    else if (act.mv) {
      const p = COORD(act.mv), r = E.tryPlay(S.board, p, S.toPlay, S.history), caps = r.ok ? r.captured : [];
      if (act.pre) clearMarks();
      if (act.tag) demoMarks.push({ p, kind: 'tag', col: tcol, str: act.tag });
      if (act.cap && caps.length) { for (const q of caps) demoMarks.push({ p: q, kind: 'tag', col: C.吃子.col }); demoLabels.push({ p: caps[0], str: '會被提走', col: C.吃子.col, pts: caps }); }
      if (act.tag || act.cap) await wait(1600);
      clearMarks(); await playMove(p, S.toPlay);
      demoMarks.push({ p, kind: 'ring', col: '255,230,120' });
      if (act.cap) for (const q of caps) demoMarks.push({ p: q, kind: 'tag', col: C.吃子.col, str: '提', fill: 1 });
      await untilIdle(gid); await wait(act.cap ? 2000 : 1400);
    }
    else if (act.pass) {
      for (let i = 0; i < act.pass; i++) {
        await untilIdle(gid); const who = S.toPlay;
        demoMarks.push({ p: 40, kind: 'tag', col: C.終局.col, str: `${who === BLACK ? '黑' : '白'}：虛著（PASS）`, up: 40 + i * 0 });
        doPass(who); await wait(1800); clearMarks();
      }
    }
    clearMarks();
  }
  // 3) 確認死活 → 爭議 → 以實戰解決
  while (alive() && S.phase !== 'scoring') await wait(80);
  while (alive() && $('scorePanel').hidden) await wait(80);
  if (!alive()) return;
  const J1 = COORD('J1');
  S.dead = new Set([J1]); demoMarks.push({ p: J1, kind: 'dead' });
  setCap('確認死活', '白方主張：右下角黑 J1 是死棋（紅圈）', '終局'); await wait(3200); if (!alive()) return;
  setCap('死活爭議', '黑不同意 → 依棋協第 21 條，由主張死棋的一方（白）先下，以實戰解決', '終局'); await wait(3200); if (!alive()) return;
  clearMarks(); resumePlay(WHITE); await wait(1400);
  await untilIdle(gid); setCap('以實戰解決', '白下 H1，真的把黑 J1 提走', '終局');
  demoMarks.push({ p: COORD('H1'), kind: 'tag', col: C.終局.col, str: '白下這裡' }); demoMarks.push({ p: J1, kind: 'tag', col: C.吃子.col, str: '會被提走', up: 0 });
  await wait(1800); clearMarks(); await playMove(COORD('H1'), WHITE);
  demoMarks.push({ p: COORD('H1'), kind: 'ring', col: '255,230,120' }); demoMarks.push({ p: J1, kind: 'tag', col: C.吃子.col, str: '提', fill: 1 });
  await untilIdle(gid); await wait(1800); clearMarks();
  setCap('再次雙方虛著', '再次確認死活，這次雙方同意沒有死子', '終局'); await wait(1200);
  for (let i = 0; i < 2; i++) { await untilIdle(gid); doPass(S.toPlay); await wait(1600); }
  while (alive() && $('scorePanel').hidden) await wait(80);
  if (!alive()) return;
  S.dead = new Set();
  // 4) 數子
  setCap('數子法', '藍點＝黑地、粉點＝白地、金色½＝共用空點各得一半；活棋＋地各算 1 子', '計分');
  { const sc = E.score(S.board, S.dead);
    for (let p = 0; p < 81; p++) if (!S.board[p]) demoMarks.push({ p, kind: 'terr', col: sc.owner[p] === BLACK ? '80,160,255' : sc.owner[p] === WHITE ? '255,120,180' : '255,200,60', str: sc.owner[p] ? '' : '½' }); }
  await wait(4200); clearMarks(); if (!alive()) return;
  confirmScore();
  await wait(SC.DONE + 800); if (!alive()) return;
  setCap('九路黑 43 子勝', '黑 42.5 子，差 0.5 子沒達到 43 子門檻 → 白勝', '計分');
  await wait(5000);
  if (alive()) { demoCap = null; }
}
$('btnDemo').onclick = runDemo;
