// ============================================================
//  規則示範（人機對戰開局時可用）：自動擺出接近終盤的局面，逐步示範重要規則並附字幕
//  示範期間由示範腳本操作黑白雙方（電腦不自己思考），結束後照常結算；再戰一局就回到一般人機對戰
// ============================================================
const DEMO_POS = ['.XXO.O.O.', 'XXXXOOOOO', '.X.X.OO.O', 'XXXX.O.OO', '.X.X.OOOO', 'XXXXXOO.O', 'XXOOXOOOO', 'X.XOXXOOO', '.XX.XXO.X'];
const COORD = s => (9 - +s.slice(1)) * 9 + 'ABCDEFGHJ'.indexOf(s[0]);
let demoCap = null;   // 畫面上的示範字幕 { title, desc, t0 }
function setCap(title, desc) { demoCap = { title, desc, t0: clock() }; }
function drawDemoCap(t) {
  if (!demoCap || !S.demoRun) return;
  const a = Math.min(1, (t - demoCap.t0) / 250), y = H - Math.max(118, H * .17) - 64 - ($('scorePanel').hidden ? 0 : 92);   // 確認死活時往上移，不擋住按鈕
  ctx.save(); ctx.globalAlpha = a;
  const w = Math.min(W * .86, 760), h = 78;
  ctx.fillStyle = 'rgba(15,6,22,.82)'; ctx.fillRect(W / 2 - w / 2, y, w, h);
  ctx.strokeStyle = 'rgba(255,214,140,.9)'; ctx.lineWidth = 2; ctx.strokeRect(W / 2 - w / 2, y, w, h);
  text('【規則示範】' + demoCap.title, W / 2, y + 25, Math.min(28, W * .045), '#ffe29a');
  text(demoCap.desc, W / 2, y + 57, Math.min(19, W * .033), '#ffffff', { font: UI, weight: 'normal' });
  ctx.restore();
}
const _drawToastDemo = drawToast;
drawToast = function (t) { _drawToastDemo(t); drawDemoCap(t); };

const untilIdle = async gid => { while (S.busy && gid === gameId) await wait(60); };
async function runDemo() {
  if (!(S.phase === 'play' && S.moveNo === 0 && S.toPlay === BLACK && !S.busy && !S.demoRun)) return;
  const gid = gameId, alive = () => gid === gameId;
  S.demoRun = true; S.busy = true; aiPre = null; updateUI();
  banner('規則示範', [255, 230, 170], 1600, 60, '自動擺出接近終盤的局面，逐步示範重要規則');
  setCap('示範盤面', '快速擺出棋盤快下滿、雙方短兵相接的局面');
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
  // 2) 逐步示範
  const STEPS = [
    ['叫吃', '白三子 C3、D3、D2 只剩 D1 一口氣', { look: 'D1' }],
    ['提子', '黑下 D1，一手讓整串沒氣，三子一起提走', { mv: 'D1' }],
    ['禁著點', '白下 A9：自己沒氣又提不到子，不能下', { tryMv: 'A9' }],
    ['收官', '白補中間的公共點 E5', { mv: 'E5' }],
    ['能提子就能下', '黑 E9 看似被包圍，但能提掉白 D9，所以可以下', { mv: 'E9' }],
    ['打劫', '白不能在 D9 立即提回（禁止全局同形）', { tryMv: 'D9' }],
    ['找劫材', '白先在別處下一手（H7）', { mv: 'H7' }],
    ['多子也是禁著點', '黑下 H1：J1、H1 兩子一起沒氣，也不能下', { tryMv: 'H1' }],
    ['在別處下一手', '黑下 E7', { mv: 'E7' }],
    ['隔手可提回', '雙方各下一手後，白 D9 可以提回劫', { mv: 'D9' }],
    ['虛著', '黑這一手選擇不下', { pass: 1 }],
    ['虛著後仍可落子', '白 E9 消劫，連續虛著重新計算', { mv: 'E9' }],
    ['雙方連續虛著', '黑、白連續虛著，對局結束，進入確認死活', { pass: 2 }],
  ];
  for (const [title, desc, act] of STEPS) {
    if (!alive()) return;
    await untilIdle(gid); setCap(title, desc); await wait(1300); if (!alive()) return;
    if (act.look) { showToast('只剩這一口氣', COORD(act.look)); await wait(1500); }
    else if (act.tryMv) { await playMove(COORD(act.tryMv), S.toPlay); await wait(1700); }
    else if (act.mv) { await playMove(COORD(act.mv), S.toPlay); await untilIdle(gid); await wait(350); }
    else if (act.pass) { for (let i = 0; i < act.pass; i++) { await untilIdle(gid); doPass(S.toPlay); await wait(1500); } }
  }
  // 3) 確認死活 → 爭議 → 以實戰解決
  while (alive() && S.phase !== 'scoring') await wait(80);
  while (alive() && $('scorePanel').hidden) await wait(80);
  if (!alive()) return;
  const J1 = COORD('J1');
  S.dead = new Set([J1]);
  setCap('確認死活', '白方主張：右下角黑 J1 是死棋（畫面上的記號）'); await wait(2600); if (!alive()) return;
  setCap('死活爭議', '有爭議時，由主張死棋的一方（白）先下，以實戰解決'); await wait(2200); if (!alive()) return;
  resumePlay(WHITE); await wait(1400);
  await untilIdle(gid); setCap('以實戰解決', '白下 H1，真的提走黑 J1'); await wait(900);
  await playMove(COORD('H1'), WHITE); await untilIdle(gid); await wait(350);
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
