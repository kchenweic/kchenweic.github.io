// ============================================================
//  規則示範（人機對戰開局時可用）：自動擺出接近終盤的局面，逐步示範重要規則並附字幕
//  示範期間由示範腳本操作黑白雙方（電腦不自己思考），結束後照常結算；再戰一局就回到一般人機對戰
// ============================================================
const DEMO_POS = ['.XXO.O.O.', 'XXXXOOOOO', '.X.X.OO.O', 'XXXX.O.OO', '.X.X.OOOO', 'XXXXXOO.O', 'XXOOXOOOO', 'X.XOXXOOO', '.XX.XXO.X'];
const COORD = s => (9 - +s.slice(1)) * 9 + 'ABCDEFGHJ'.indexOf(s[0]);
let demoCap = null;   // 畫面上的示範字幕 { title, desc, t0 }
let demoMarks = [];   // 棋盤上的標記：{ p, kind: 'lib' 氣／'x' 禁止／'ring' 重點, col }
let demoLabels = [];  // 棋串旁的文字（例如「4 氣」）：{ p, str, col }
function markGroupLibs(p, col = '120,255,200', label = true) {
  const g = E.groupAt(S.board, p);
  for (const l of g.libs) demoMarks.push({ p: l, kind: 'lib', col });
  for (const st of g.stones) demoMarks.push({ p: st, kind: 'ring', col });
  if (label) demoLabels.push({ p, str: `${g.libs.size} 氣`, col, pts: [...g.libs, ...g.stones] });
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
function setCap(title, desc) { demoCap = { title, desc, t0: clock() }; }
function drawDemoCap(t) {
  if (!demoCap || !S.demoRun) return;
  const a = Math.min(1, (t - demoCap.t0) / 250), y = H - 92 - ($('scorePanel').hidden ? 0 : 150);   // 示範時下方工具列隱藏，說明框放在原本工具列的位置；確認死活時往上移
  ctx.save(); ctx.globalAlpha = a;
  const w = Math.min(W * .86, 760), h = 78;
  ctx.fillStyle = 'rgba(15,6,22,.82)'; ctx.fillRect(W / 2 - w / 2, y, w, h);
  ctx.strokeStyle = 'rgba(255,214,140,.9)'; ctx.lineWidth = 2; ctx.strokeRect(W / 2 - w / 2, y, w, h);
  text('【規則示範】' + demoCap.title, W / 2, y + 25, Math.min(28, W * .045), '#ffe29a');
  text(demoCap.desc, W / 2, y + 57, Math.min(19, W * .033), '#ffffff', { font: UI, weight: 'normal' });
  ctx.restore();
}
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
  S.demoRun = true; S.busy = true; aiPre = null; updateUI(); demoUIOn();
  banner('規則示範', [255, 230, 170], 1600, 60, '自動擺出接近終盤的局面，逐步示範重要規則');
  // 0) 基本觀念：交叉點、氣、角與邊、斜角不相連、棋串共用氣
  const put = (s, c = BLACK) => { const p = COORD(s); S.board[p] = c; S.anim.set(p, { kind: 'drop', t0: clock(), dur: 420, h: 160, axis: randAxis(), spins: 1 }); SFX.land(c); return p; };
  S.busy = false; updateUI(); S.busy = true;
  setCap('落子在交叉點', '棋子下在線與線的交叉點上，不是格子裡'); put('E5'); await wait(2200); if (!alive()) return;
  setCap('氣', '棋子上下左右相鄰的空點：天元一子有 4 氣'); markGroupLibs(COORD('E5')); await wait(3000); if (!alive()) return;
  clearMarks(); put('A1'); put('E1'); await wait(500);
  setCap('邊和角的氣比較少', '角上一子只有 2 氣，邊上一子 3 氣'); markGroupLibs(COORD('A1')); markGroupLibs(COORD('E1'), '255,220,120'); await wait(3000); if (!alive()) return;
  clearMarks(); put('F4'); await wait(500);
  setCap('斜角不相連', 'E5 和 F4 只有斜對角，各是一串，各算各的氣'); markGroupLibs(COORD('E5')); markGroupLibs(COORD('F4'), '255,220,120'); await wait(3200); if (!alive()) return;
  clearMarks(); put('E4'); await wait(500);
  setCap('棋串共用氣', 'E4 把三顆連成一串，整串共用氣，同一空點只算一次'); markGroupLibs(COORD('E4')); await wait(3400); if (!alive()) return;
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
  setCap('規則提示', '平常對局，棋盤直接標出「叫吃」「提」「禁」；滑鼠移到那格看完整說明');
  demoHint = { pt: -1 }; await wait(2600); if (!alive()) { demoHint = null; return; }
  demoHint = { pt: COORD('D1') }; await wait(2800); demoHint = null; if (!alive()) return;
  // 2) 逐步示範
  const STEPS = [
    ['叫吃', '白三子 C3、D3、D2 只剩 D1 一口氣（紅圈）', { look: 'D1' }],
    ['提子', '黑下 D1，一手讓整串沒氣，三子一起提走', { mv: 'D1' }],
    ['禁著點', '白下 A9：自己沒氣又提不到子，不能下', { tryMv: 'A9' }],
    ['收官', '白補中間的公共點 E5', { mv: 'E5' }],
    ['能提子就能下', '黑 E9 看似被包圍，但白 D9 只剩 E9 一口氣，下去就能提掉', { mv: 'E9', pre: 'D9' }],
    ['打劫', '白不能在 D9 立即提回（禁止全局同形）', { tryMv: 'D9' }],
    ['找劫材', '白先在別處下一手（H7）', { mv: 'H7' }],
    ['多子也是禁著點', '黑 J1 只剩 H1 一口氣；下 H1 後兩子一起沒氣，不能下', { tryMv: 'H1', pre: 'J1' }],
    ['在別處下一手', '黑下 E7', { mv: 'E7' }],
    ['隔手可提回', '黑 E9 只剩 D9 一口氣；雙方各下一手後，白可以提回', { mv: 'D9', pre: 'E9' }],
    ['虛著', '黑這一手選擇不下', { pass: 1 }],
    ['虛著後仍可落子', '白 E9 消劫，連續虛著重新計算', { mv: 'E9' }],
    ['雙方連續虛著', '黑、白連續虛著，對局結束，進入確認死活', { pass: 2 }],
  ];
  for (const [title, desc, act] of STEPS) {
    if (!alive()) return;
    await untilIdle(gid); setCap(title, desc); if (act.pre) markGroupLibs(COORD(act.pre), '255,120,120'); await wait(act.pre ? 2200 : 1300); if (!alive()) return;
    if (act.pre && !act.tryMv) clearMarks();
    if (act.look) { markGroupLibs(COORD('C3'), '255,120,120'); await wait(2600); clearMarks(); }
    else if (act.tryMv) { if (!act.pre) clearMarks(); demoMarks.push({ p: COORD(act.tryMv), kind: 'x' }); await playMove(COORD(act.tryMv), S.toPlay); await wait(1900); clearMarks(); }
    else if (act.mv) { const mp = COORD(act.mv); await playMove(mp, S.toPlay); demoMarks.push({ p: mp, kind: 'ring', col: '255,230,120' }); await untilIdle(gid); await wait(900); clearMarks(); }
    else if (act.pass) { for (let i = 0; i < act.pass; i++) { await untilIdle(gid); doPass(S.toPlay); await wait(1500); } }
  }
  // 3) 確認死活 → 爭議 → 以實戰解決
  while (alive() && S.phase !== 'scoring') await wait(80);
  while (alive() && $('scorePanel').hidden) await wait(80);
  if (!alive()) return;
  const J1 = COORD('J1');
  S.dead = new Set([J1]); demoMarks.push({ p: J1, kind: 'dead' });
  setCap('確認死活', '白方主張：右下角黑 J1 是死棋（紅圈）'); await wait(2800); if (!alive()) return;
  setCap('死活爭議', '有爭議時，由主張死棋的一方（白）先下，以實戰解決'); await wait(2200); if (!alive()) return;
  clearMarks(); resumePlay(WHITE); await wait(1400);
  await untilIdle(gid); setCap('以實戰解決', '白下 H1，真的提走黑 J1'); await wait(900);
  demoMarks.push({ p: J1, kind: 'ring', col: '255,120,120' }); await playMove(COORD('H1'), WHITE); clearMarks(); demoMarks.push({ p: COORD('H1'), kind: 'ring', col: '255,230,120' }); await untilIdle(gid); await wait(900); clearMarks();
  setCap('再次雙方虛著', '再次確認死活，這次沒有死子'); await wait(1000);
  for (let i = 0; i < 2; i++) { await untilIdle(gid); doPass(S.toPlay); await wait(1500); }
  while (alive() && $('scorePanel').hidden) await wait(80);
  if (!alive()) return;
  S.dead = new Set();
  // 4) 數子
  setCap('數子法', '活棋＋自己圍住的空點各 1 子；共用空點各得一半；提子不另計分'); await wait(2400); if (!alive()) return;
  confirmScore();
  await wait(SC.DONE + 600); if (!alive()) return;
  setCap('九路黑 43 子勝', '黑 42.5 子，差 0.5 子未達門檻，白勝');
  await wait(4500);
  if (alive()) { demoCap = null; }
}
$('btnDemo').onclick = runDemo;
