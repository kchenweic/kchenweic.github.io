// ============================================================
//  棋盤三款（可在上方「棋盤」切換）：
//   makie  夏祭蒔繪盤：黑朱漆框＋金色蒔繪（花火、青海波、金魚）＋榧木盤心＋金具，邊框金光流轉、四角燈籠
//   water  金魚水鏡盤：朱漆框＋水面盤心，金魚在格線下面游，水波光影閃動
//   kaya   榧木盤：原本的木頭棋盤
// ============================================================
let boardStyle = 'makie';
try { const v = localStorage.getItem('ft3_board'); if (v) boardStyle = v; } catch (e) { }
const INSET = .6;   // 盤心比格線多出去的範圍（格）
function styleM() { return boardStyle === 'kaya' ? .8 : 1.3; }
function gseigaiha(g, x0, y0, w, h, r, color, lw) {
  g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip(); g.strokeStyle = color; g.lineWidth = lw;
  for (let row = 0; row * r * .5 < h + r; row++) for (let i = -1; i * r * 2 < w + r * 2; i++) {
    const x = x0 + i * r * 2 + (row % 2) * r, y = y0 + row * r * .5;
    for (let k = 3; k >= 1; k--) { g.beginPath(); g.arc(x, y + r, r * k / 3, Math.PI, 0); g.stroke(); }
  }
  g.restore();
}
function gfirework(g, x, y, r, color) {
  g.strokeStyle = color; g.fillStyle = color; g.lineCap = 'round';
  for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; g.lineWidth = r * .03; g.beginPath(); g.moveTo(x + Math.cos(a) * r * .2, y + Math.sin(a) * r * .2); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.stroke(); g.beginPath(); g.arc(x + Math.cos(a) * r * 1.06, y + Math.sin(a) * r * 1.06, r * .04, 0, 7); g.fill(); }
}
function makeStyleTop(style) {
  const N = fxQ === 2 ? 2048 : 1400, c = makeCanvas(N, N), g = c.getContext('2d');
  const BM = styleM(), S = 8 + BM * 2, f = v => (v + BM) / S * N;   // 格座標 → 貼圖像素
  const i0 = f(-INSET), i1 = f(8 + INSET);
  // 框：漆
  const lac = g.createRadialGradient(N * .4, N * .35, N * .1, N / 2, N / 2, N * .75);
  if (style === 'makie') { lac.addColorStop(0, '#3a0a0e'); lac.addColorStop(1, '#0c0204'); }
  else if (style === 'raden') { lac.addColorStop(0, '#141a3a'); lac.addColorStop(1, '#02030a'); }
  else { lac.addColorStop(0, '#c8302a'); lac.addColorStop(1, '#6a0c0a'); }
  g.fillStyle = lac; g.fillRect(0, 0, N, N);
  // 框上的蒔繪
  g.save(); g.beginPath(); g.rect(0, 0, N, N); g.rect(i0 - 6, i0 - 6, i1 - i0 + 12, i1 - i0 + 12); g.clip('evenodd');
  gseigaiha(g, 0, 0, N, N, N * .03, style === 'makie' ? 'rgba(212,170,80,.35)' : 'rgba(255,215,140,.35)', N * .0025);
  PRNG = 77;
  const band = i0;
  for (let k = 0; k < 4; k++) for (let j = 0; j < 4; j++) {
    const along = (j + .5) / 4 * N, across = band * .5; let x, y;
    if (k === 0) { x = along; y = across; } else if (k === 1) { x = N - across; y = along; } else if (k === 2) { x = N - along; y = N - across; } else { x = across; y = N - along; }
    if (style === 'raden') { const pg = g.createLinearGradient(x - band * .4, y - band * .4, x + band * .4, y + band * .4); pg.addColorStop(0, '#fff6ff'); pg.addColorStop(.35, '#a8f0ff'); pg.addColorStop(.65, '#ffb8e8'); pg.addColorStop(1, '#e8ffd8'); g.fillStyle = pg; sakuraPath(g, x, y, band * .36, j); g.fill(); g.fillStyle = 'rgba(255,255,255,.5)'; sakuraPath(g, x + band * .5, y - band * .2, band * .16, k); g.fill(); }
    else if ((j + k) % 2) gfirework(g, x, y, band * .36, 'rgba(255,214,120,.95)');
    else { g.fillStyle = 'rgba(255,190,90,.95)'; goldfishShape(g, x, y, band * .38, (k * Math.PI / 2) + (j % 2 ? .3 : -.3), 1, 'rgba(120,60,10,.8)'); }
  }
  g.restore();
  // 盤心
  if (style === 'makie' || style === 'raden') {
    if (!SPR.wood) SPR.wood = makeBoardWood(fxQ === 2 ? 1536 : 1024);
    g.drawImage(SPR.wood, i0, i0, i1 - i0, i1 - i0);
    if (style === 'raden') { g.fillStyle = 'rgba(30,14,40,.55)'; g.fillRect(i0, i0, i1 - i0, i1 - i0); PRNG = 31; for (let i = 0; i < 22; i++) { const x = i0 + prnd() * (i1 - i0), y = i0 + prnd() * (i1 - i0), r = N * (.008 + prnd() * .012); const pg = g.createLinearGradient(x - r, y - r, x + r, y + r); pg.addColorStop(0, 'rgba(255,240,255,.55)'); pg.addColorStop(1, 'rgba(160,230,255,.55)'); g.fillStyle = pg; sakuraPath(g, x, y, r, prnd() * 6); g.fill(); } }
  } else { // 水面
    const wg = g.createLinearGradient(i0, i0, i1, i1); wg.addColorStop(0, '#0f5a7a'); wg.addColorStop(.5, '#0a3d62'); wg.addColorStop(1, '#06243e');
    g.fillStyle = wg; g.fillRect(i0, i0, i1 - i0, i1 - i0);
    g.save(); g.beginPath(); g.rect(i0, i0, i1 - i0, i1 - i0); g.clip();
    PRNG = 5; g.strokeStyle = 'rgba(160,230,255,.16)'; g.lineWidth = N * .003;
    for (let i = 0; i < 140; i++) { const x = i0 + prnd() * (i1 - i0), y = i0 + prnd() * (i1 - i0), r = N * (.01 + prnd() * .03); g.beginPath(); g.ellipse(x, y, r, r * .6, prnd() * 3, 0, Math.PI * (1 + prnd())); g.stroke(); }
    for (let i = 0; i < 5; i++) { // 蓮葉
      const x = i0 + prnd() * (i1 - i0), y = i0 + prnd() * (i1 - i0), r = N * (.03 + prnd() * .02);
      g.fillStyle = 'rgba(40,120,60,.55)'; g.beginPath(); g.moveTo(x, y); g.arc(x, y, r, .3, Math.PI * 2 - .3); g.closePath(); g.fill();
    }
    g.restore();
  }
  // 金色雙框線＋四角金具
  g.strokeStyle = '#ffd77a'; g.lineWidth = N * .006; g.strokeRect(i0, i0, i1 - i0, i1 - i0);
  g.strokeStyle = 'rgba(255,215,120,.7)'; g.lineWidth = N * .002; g.strokeRect(i0 - N * .01, i0 - N * .01, i1 - i0 + N * .02, i1 - i0 + N * .02);
  g.strokeStyle = '#ffd77a'; g.lineWidth = N * .004; g.strokeRect(N * .012, N * .012, N * .976, N * .976);
  const cl = N * .07;
  for (const [x, y, sx, sy] of [[0, 0, 1, 1], [N, 0, -1, 1], [N, N, -1, -1], [0, N, 1, -1]]) {
    const gg = g.createLinearGradient(x, y, x + sx * cl, y + sy * cl); gg.addColorStop(0, '#fff0b0'); gg.addColorStop(1, '#a87420');
    g.fillStyle = gg; g.beginPath(); g.moveTo(x, y); g.lineTo(x + sx * cl, y); g.lineTo(x + sx * cl, y + sy * cl * .3); g.lineTo(x + sx * cl * .3, y + sy * cl * .3); g.lineTo(x + sx * cl * .3, y + sy * cl); g.lineTo(x, y + sy * cl); g.closePath(); g.fill();
    g.fillStyle = '#5a3a08'; g.beginPath(); g.arc(x + sx * cl * .16, y + sy * cl * .16, N * .006, 0, 7); g.fill();
  }
  return c;
}
function makeStyleSide(style) {
  const c = makeCanvas(1024, 96), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 96);
  if (style === 'makie') { gr.addColorStop(0, '#3a080c'); gr.addColorStop(1, '#0a0203'); }
  else if (style === 'raden') { gr.addColorStop(0, '#1a2048'); gr.addColorStop(1, '#03040c'); } else { gr.addColorStop(0, '#b02822'); gr.addColorStop(1, '#4a0806'); }
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 96);
  gseigaiha(g, 0, 14, 1024, 68, 18, 'rgba(255,210,120,.6)', 2);
  g.fillStyle = '#ffd77a'; g.fillRect(0, 0, 1024, 6); g.fillRect(0, 86, 1024, 4); g.fillStyle = 'rgba(255,230,150,.6)'; g.fillRect(0, 10, 1024, 2);
  return c;
}
function styleSprites() {
  const key = boardStyle + fxQ;
  if (SPR.styleKey === key) return;
  SPR.styleKey = key;
  if (boardStyle === 'kaya') { SPR.top = null; SPR.side = null; return; }
  SPR.top = makeStyleTop(boardStyle); SPR.side = makeStyleSide(boardStyle);
}
// 每幀即時的棋盤動態（畫在快取的棋盤上面、棋子下面）
function drawBoardLive(t) {
  if (boardStyle === 'kaya') return;
  const BM = styleM(), lo = -BM, hi = 8 + BM;
  if (boardStyle === 'water') { // 金魚在格線下游
    const gf = goldfishSprite();
    for (let i = 0; i < 6; i++) {
      const a = t * .00025 * (i % 2 ? 1 : -1) + i * 1.05, rr = 1.6 + (i % 3) * 1.1;
      const r = 4 + Math.sin(a) * rr, c = 4 + Math.cos(a) * rr * 1.2, r2 = 4 + Math.sin(a + .02) * rr, c2 = 4 + Math.cos(a + .02) * rr * 1.2;
      const p = P(r, c, -3), p2 = P(r2, c2, -3), ang = Math.atan2(p2.y - p.y, p2.x - p.x), s = 34 * lastScale;
      ctx.globalAlpha = .82; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang); ctx.scale(1, .55 + .45 * Math.abs(cosB)); ctx.drawImage(gf, -s, -s * .38, s * 2, s * .75); ctx.restore();
    }
    ctx.globalAlpha = .55; drawGridLines('rgba(255,225,150,1)'); ctx.globalAlpha = 1;
    // 水面閃光
    ADD(); for (let i = 0; i < 8; i++) { const r = 4 + Math.sin(t * .0007 + i * 2.1) * 4.2, c = 4 + Math.cos(t * .0009 + i * 1.3) * 4.2; const q = P(r, c, 1); glow(q.x, q.y, 22 * lastScale, [180, 240, 255], .35 + .25 * Math.sin(t * .004 + i)); } NORM();
  }
  // 邊框金光流轉
  ADD();
  const per = (hi - lo) * 4, u = (t * .0012) % 1 * per;
  for (let k = 0; k < 2; k++) {
    let d = (u + k * per / 2) % per, r, c; const side = Math.floor(d / (hi - lo)), off = d % (hi - lo);
    if (side === 0) { r = lo; c = lo + off; } else if (side === 1) { r = lo + off; c = hi; } else if (side === 2) { r = hi; c = hi - off; } else { r = hi - off; c = lo; }
    const q = P(r, c, 1); glow(q.x, q.y, 46 * lastScale, [255, 210, 110], .8); glow(q.x, q.y, 12 * lastScale, [255, 255, 230], 1);
  }
  // 四角燈籠光
  for (const [r, c] of [[lo, lo], [lo, hi], [hi, hi], [hi, lo]]) { const q = P(r, c, 30); glow(q.x, q.y, 70 * lastScale, [255, 130, 60], .35 + .15 * Math.sin(t * .003 + r + c)); }
  NORM();
}
function drawGridLines(col) {
  const lw = clamp(1.25 * lastScale, .8, 3.2);
  ctx.strokeStyle = col; ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    ctx.lineWidth = (i === 0 || i === 8) ? lw * 1.8 : lw;
    let a = P(i, 0), b = P(i, 8); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    a = P(0, i); b = P(8, i); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  for (const [r, c] of [[2, 2], [2, 6], [6, 2], [6, 6], [4, 4]]) { const p = P(r, c), rr = 4.5 * lastScale; ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(p.x, p.y, rr, rr * Math.abs(cosB), 0, 0, 7); ctx.fill(); }
}

// ---------- 對局中棋盤自動變化（每 10 手換一款，換的時候棋盤轉一圈＋閃光） ----------
const BOARD_CYCLE = ['makie', 'water', 'raden'], BOARD_NAME = { makie: '夏祭蒔繪盤', water: '金魚水鏡盤', raden: '夜櫻螺鈿盤', kaya: '榧木盤' };
let autoBoard = true;
function changeBoard(next) {
  next = next || BOARD_CYCLE[(BOARD_CYCLE.indexOf(boardStyle) + 1) % BOARD_CYCLE.length];
  FX.spin = { t0: clock(), ms: 1300 }; SFX.fx('seal'); FX.shake = 16;
  setTimeout(() => { boardStyle = next; SPR.styleKey = null; boardVals = null; const sel = document.getElementById('boardSel'); if (sel) sel.value = next; FX.flash = .5; FX.flashRGB = [255, 230, 170]; impactFrame(90, [255, 230, 170]); banner('棋盤變化', [255, 220, 150], 1500, 70, BOARD_NAME[next]); }, 620);
}
// ---------- 鏡頭環繞模式：關／擺動（左右慢慢擺）／360（一直繞圈） ----------
let orbitMode = 'sway';
function updateOrbit(t, dt) {
  if (drag || pinch || S.phase !== 'play' || FX.big) return;
  if (orbitMode === 'sway') { const target = -18 + Math.sin(t * .00028) * 32; cam.yaw += (target - cam.yaw) * .01; }
  else if (orbitMode === '360') cam.yaw += dt * .012;
}
