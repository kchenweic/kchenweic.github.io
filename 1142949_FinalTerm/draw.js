// ============================================================
//  畫面：祭典背景（視差）、人物立繪、立體榧木棋盤、有厚度的棋子、提示
// ============================================================
const IMG = {};
function loadImg(key, src) { const im = new Image(); im.onload = () => { IMG[key] = im; bgDirty = true; }; im.src = src; }
['river', 'shrine', 'festival_clean', 'goldfish'].forEach(k => loadImg(k, `assets/${k}.jpg`));
['kanon_idle', 'kanon_talk', 'kanon_smile', 'kanon_play', 'toma_idle', 'toma_talk', 'toma_smile', 'toma_play', 'dragon', 'fox'].forEach(k => loadImg(k, `assets/${k}.webp`));

// ---------- 貼圖三角形（透視下分格貼圖，不會有縫） ----------
function texTri(tex, s0, s1, s2, d0, d1, d2) {
  const cx = (d0.x + d1.x + d2.x) / 3, cy = (d0.y + d1.y + d2.y) / 3, ex = p => ({ x: p.x + (p.x - cx) * .02 + Math.sign(p.x - cx) * .5, y: p.y + (p.y - cy) * .02 + Math.sign(p.y - cy) * .5 });
  const a = ex(d0), b = ex(d1), c = ex(d2);
  ctx.save(); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.closePath(); ctx.clip();
  const ux = s1[0] - s0[0], uy = s1[1] - s0[1], vx = s2[0] - s0[0], vy = s2[1] - s0[1], det = ux * vy - vx * uy;
  const X1 = d1.x - d0.x, Y1 = d1.y - d0.y, X2 = d2.x - d0.x, Y2 = d2.y - d0.y;
  const A = (X1 * vy - X2 * uy) / det, Bb = (Y1 * vy - Y2 * uy) / det, C = (X2 * ux - X1 * vx) / det, D = (Y2 * ux - Y1 * vx) / det;
  ctx.setTransform(dpr * A, dpr * Bb, dpr * C, dpr * D, dpr * (d0.x - A * s0[0] - C * s0[1]), dpr * (d0.y - Bb * s0[0] - D * s0[1]));
  ctx.drawImage(tex, 0, 0); ctx.restore();
}
function texQuad(tex, fn, nu, nv) {
  const tw = tex.width, th = tex.height, pts = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pts.push(fn(i / nu, j / nv));
  const at = (i, j) => pts[j * (nu + 1) + i];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const s00 = [i / nu * tw, j / nv * th], s10 = [(i + 1) / nu * tw, j / nv * th], s01 = [i / nu * tw, (j + 1) / nv * th], s11 = [(i + 1) / nu * tw, (j + 1) / nv * th];
    texTri(tex, s00, s10, s01, at(i, j), at(i + 1, j), at(i, j + 1));
    texTri(tex, s11, s01, s10, at(i + 1, j + 1), at(i, j + 1), at(i + 1, j));
  }
}
function poly(pts) { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); }

// ---------- 背景：場景圖放大 8% 留視差空間，大小改變時重烘一次 ----------
let bgScene = 'shrine', bgCache = null, bgKey = '';
const BGZ = 1.08;
function bakeBg() {
  const im = IMG[bgScene]; const key = bgScene + W + 'x' + H + (im ? 1 : 0);
  if (key === bgKey && !bgDirty) return; bgKey = key; bgDirty = false;
  const w = Math.round(W * BGZ * dpr), h = Math.round(H * BGZ * dpr);
  bgCache = makeCanvas(w, h); const g = bgCache.getContext('2d');
  if (im) { const s = Math.max(w / im.width, h / im.height); g.drawImage(im, (w - im.width * s) / 2, (h - im.height * s) / 2, im.width * s, im.height * s); }
  else { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1a1550'); gr.addColorStop(1, '#4a1a30'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  // 讓中央棋盤區稍暗、四角暗角，棋盤更突出
  const v = g.createRadialGradient(w / 2, h * .55, h * .2, w / 2, h * .55, h * .95);
  v.addColorStop(0, 'rgba(10,6,20,.25)'); v.addColorStop(1, 'rgba(5,2,12,.62)');
  g.fillStyle = v; g.fillRect(0, 0, w, h);
}
const fireflies = [];
const CINE = { bz: 1, by: 1, chars: 1 };
function drawBackground(t) {
  bakeBg();
  const ox = -cam.breathYaw / 3.4 * W * .025 - (cam.yaw % 360) * 0, oy = cam.breathPitch / 2.2 * H * .012;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (CINE.bz !== 1 || CINE.by !== 1) { // 開場運鏡：放大、從天空往下搖
    const bw = bgCache.width * CINE.bz, bh = bgCache.height * CINE.bz, cx = -(bw - W * dpr) / 2, top = lerp(0, -(bh - H * dpr) / 2, CINE.by), bot = -(bh - H * dpr) / 2;
    ctx.drawImage(bgCache, cx + ox * dpr, (CINE.by < 1 ? top : bot) + oy * dpr, bw, bh);
  } else ctx.drawImage(bgCache, -(bgCache.width - W * dpr) / 2 + ox * dpr, -(bgCache.height - H * dpr) / 2 + oy * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // 螢火蟲／燈籠飄光
  if (fxQ > 0) {
    if (fireflies.length < (fxQ === 2 ? 46 : 22)) fireflies.push({ x: rand() * W, y: H * (.35 + rand() * .65), vx: (rand() - .5) * .3, vy: -.1 - rand() * .35, ph: rand() * 7, r: 2 + rand() * 3, c: rand() < .7 ? [255, 200, 110] : [255, 150, 190] });
    ctx.globalCompositeOperation = 'lighter';
    for (let i = fireflies.length - 1; i >= 0; i--) {
      const f = fireflies[i]; f.x += f.vx + Math.sin(t * .001 + f.ph) * .25; f.y += f.vy;
      if (f.y < -20) { fireflies.splice(i, 1); continue; }
      glow(f.x + ox * 1.6, f.y, f.r * 4, f.c, .35 + .3 * Math.sin(t * .004 + f.ph));
    }
    ctx.globalCompositeOperation = 'source-over';
  }
}

// ---------- 人物立繪：待機／說話／微笑／落子，換姿勢時淡入淡出；呼吸＋視差 ----------
const CH = { b: { pose: 'idle', prev: 'idle', t0: 0, until: 0, talk: 0, hit: 0 }, w: { pose: 'idle', prev: 'idle', t0: 0, until: 0, talk: 0, hit: 0 } };
function setPose(who, pose, ms = 1600) {
  const c = CH[who]; if (c.pose !== pose) { c.prev = c.pose; c.pose = pose; c.t0 = clock(); }
  c.until = ms ? clock() + ms : 0;
}
// 下方工具列的上緣（人物要站在它上面，下棋的手才不會被擋住）
let barTop = 0, barT = 0;
function getBarTop() {
  const now = performance.now();
  if (now - barT > 500) { barT = now; try { const el = document.getElementById('actionBar'), hud = document.getElementById('hud'); const r = el && el.getBoundingClientRect(); barTop = (r && r.height > 0 && !(hud && hud.classList.contains('hide'))) ? r.top : 0; } catch (e) { barTop = 0; } }
  return barTop > 0 ? barTop : H;
}
function charRect(who) {
  const portrait = H > W * 1.1, bottom = Math.min(H, getBarTop() + 6);
  const h = portrait ? H * .36 : Math.min(H * .86, W * .5, bottom * .97), w = h * 600 / 887;
  const x = who === 'b' ? (portrait ? -w * .12 : W * .135 - w / 2) : (portrait ? W - w * .88 : W * .865 - w / 2);
  return { x, y: bottom - h, w, h };
}
function drawCharacters(t) {
  const portrait = H > W * 1.1;
  for (const who of ['b', 'w']) {
    const c = CH[who];
    if (c.until && t > c.until && c.pose !== 'idle') setPose(who, 'idle', 0);
    const name = who === 'b' ? 'kanon' : 'toma', r = charRect(who);
    const my = S.phase === 'play' && S.toPlay === (who === 'b' ? BLACK : WHITE);
    const breath = Math.sin(t * .0021 + (who === 'b' ? 0 : 1.7));
    const bob = c.talk > t ? Math.abs(Math.sin(t * .02)) * 4 : 0;
    const hit = c.hit > t ? (c.hit - t) / 400 : 0;
    const px = -cam.breathYaw * 2.2 * (who === 'b' ? 1 : 1), dx = (who === 'b' ? -1 : 1) * hit * 30;
    const x = r.x + px + dx, y = r.y - bob + breath * 2, sy = 1 + breath * .006;
    // 輪到誰：身後的光
    if (my && fxQ > 0) { ctx.globalCompositeOperation = 'lighter'; glow(r.x + r.w / 2, r.y + r.h * .35, r.w * .7, who === 'b' ? [255, 190, 90] : [140, 200, 255], .35 + .12 * Math.sin(t * .004)); ctx.globalCompositeOperation = 'source-over'; }
    const k = clamp((t - c.t0) / 220, 0, 1);
    const draw = (pose, a) => { const im = IMG[name + '_' + pose] || IMG[name + '_idle']; if (!im || a <= 0) return; ctx.globalAlpha = a * (portrait ? .92 : 1); ctx.drawImage(im, x, y + r.h * (1 - sy), r.w, r.h * sy); };
    if (k < 1) draw(c.prev, 1 - k);
    draw(c.pose, k);
    ctx.globalAlpha = 1;
    if (!my && S.phase === 'play') { /* 沒輪到的人略暗 */ ctx.globalAlpha = .18; ctx.fillStyle = '#05030f'; ctx.globalCompositeOperation = 'source-atop'; ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
  }
}
function speak(who, ms = 1800) { CH[who].talk = clock() + ms; setPose(who, 'talk', ms + 300); }

// ============================================================
//  榧木棋盤：厚盤身（木紋側面＋金漆邊）、四隻碁盤足、地面陰影、格線、星位、座標
// ============================================================
const BOARD_M = .8, BOARD_T = 58;
function makeSideWood() {
  const c = makeCanvas(1024, 96), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 96); gr.addColorStop(0, '#d9953f'); gr.addColorStop(.5, '#b8712a'); gr.addColorStop(1, '#7a4014');
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 96);
  PRNG = 99; for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(${prnd() < .6 ? '90,40,10' : '255,220,160'},${.08 + prnd() * .15})`; g.lineWidth = 1 + prnd() * 2; const y = prnd() * 96; g.beginPath(); for (let x = 0; x <= 1024; x += 32) g.lineTo(x, y + Math.sin(x * .01 + i) * 3); g.stroke(); }
  g.fillStyle = '#ffd77a'; g.fillRect(0, 0, 1024, 5); g.fillStyle = 'rgba(255,215,120,.5)'; g.fillRect(0, 9, 1024, 2);
  g.fillStyle = 'rgba(40,15,0,.5)'; g.fillRect(0, 90, 1024, 6);
  return c;
}
function makeBoardWood(N) { // 高解析榧木柾目
  const c = makeCanvas(N, N), g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, N, N); bg.addColorStop(0, '#eab668'); bg.addColorStop(.5, '#f7d18c'); bg.addColorStop(1, '#e3a956');
  g.fillStyle = bg; g.fillRect(0, 0, N, N);
  PRNG = 4242;
  for (let i = 0; i < 420; i++) {
    const x = prnd() * N, w = N * (.0008 + prnd() * .0035), a = .04 + prnd() * .14;
    g.strokeStyle = `rgba(${prnd() < .72 ? '150,85,28' : '255,238,200'},${a})`; g.lineWidth = w;
    g.beginPath(); for (let y = 0; y <= N; y += N / 48) { const xx = x + Math.sin(y / N * 5 + i * .7) * N * .005 + Math.sin(y / N * 23 + i) * N * .0012; y ? g.lineTo(xx, y) : g.moveTo(xx, y); } g.stroke();
  }
  const sh = g.createRadialGradient(N * .35, N * .3, 0, N * .5, N * .5, N * .8); sh.addColorStop(0, 'rgba(255,250,220,.18)'); sh.addColorStop(1, 'rgba(120,60,10,.12)');
  g.fillStyle = sh; g.fillRect(0, 0, N, N);
  return c;
}
function drawLeg(r, c) {
  const prof = [[0, .3], [.08, .34], [.25, .42], [.45, .46], [.65, .4], [.82, .3], [.92, .24], [1, .26]];
  const top = -BOARD_T, len = 44;
  const g0 = P(r, c, top);
  const rr0 = CELL * lastScale;
  for (let i = 0; i < prof.length; i++) {
    const [f, w] = prof[i], q = P(r, c, top - f * len), rad = w * rr0 * .55;
    const gr = ctx.createLinearGradient(q.x - rad, 0, q.x + rad, 0); if (boardStyle === 'kaya') { gr.addColorStop(0, '#4a1f07'); gr.addColorStop(.4, '#c27a33'); gr.addColorStop(.7, '#8a4a18'); gr.addColorStop(1, '#341203'); } else { const red = boardStyle === 'water'; gr.addColorStop(0, red ? '#4a0604' : '#0a0203'); gr.addColorStop(.4, red ? '#d03a2a' : '#5a1218'); gr.addColorStop(.75, i === 0 || i === prof.length - 1 ? '#ffd77a' : (red ? '#8a1410' : '#2a0608')); gr.addColorStop(1, red ? '#300402' : '#050102'); }
    ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(q.x, q.y, rad, rad * Math.abs(cosB), 0, 0, 7); ctx.fill();
  }
  return g0;
}
function drawBoardRaw(t) {
  if (!SPR.wood) { SPR.wood = makeBoardWood(fxQ === 2 ? 1536 : 1024); SPR.sideWood = makeSideWood(); }
  styleSprites();
  const BOARD_M = styleM(), lo = -BOARD_M, hi = 8 + BOARD_M, C = [[lo, lo], [lo, hi], [hi, hi], [hi, lo]];
  const center = depthOf(4, 4, 0);
  // 地面陰影＋暖光
  const fl = P(4.3, 4.3, -BOARD_T - 46), fr = (hi - lo) * CELL * lastScale * .78;
  ctx.globalAlpha = .55; ctx.fillStyle = '#0a0308'; ctx.beginPath(); ctx.ellipse(fl.x, fl.y, fr, fr * Math.abs(cosB) * .9, 0, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
  // 盤腳（只畫在盤身下面，盤身會蓋住上半）
  const legs = [[.5, .5], [.5, 7.5], [7.5, .5], [7.5, 7.5]].sort((a, b) => depthOf(a[0], a[1]) - depthOf(b[0], b[1]));
  if (cosB > .05) for (const [r, c] of legs) drawLeg(r, c);
  // 盤身側面（朝鏡頭的兩面）
  for (let k = 0; k < 4; k++) {
    const a = C[k], b = C[(k + 1) % 4];
    if (depthOf((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0) <= center) continue;
    texQuad(SPR.side || SPR.sideWood, (u, v) => P(lerp(a[0], b[0], u), lerp(a[1], b[1], u), -BOARD_T * v), fxQ > 0 ? 4 : 2, 1);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // 依朝向的明暗
    const pa = P(a[0], a[1]), pb = P(b[0], b[1]), qa = P(a[0], a[1], -BOARD_T), qb = P(b[0], b[1], -BOARD_T);
    const nrm = [b[1] - a[1], -(b[0] - a[0])]; const l = (nrm[0] * -.5 + nrm[1] * -.45) / Math.hypot(...nrm);
    poly([pa, pb, qb, qa]); ctx.fillStyle = l > 0 ? `rgba(255,240,200,${l * .12})` : `rgba(0,0,0,${-l * .35})`; ctx.fill();
  }
  // 盤面
  texQuad(SPR.top || SPR.wood, (u, v) => P(lerp(lo, hi, v), lerp(lo, hi, u)), fxQ === 2 ? 8 : fxQ ? 6 : 4, fxQ === 2 ? 8 : fxQ ? 6 : 4);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // 金漆邊
  poly(C.map(c => P(c[0], c[1]))); ctx.strokeStyle = 'rgba(255,220,130,.95)'; ctx.lineWidth = clamp(3 * lastScale, 1.5, 6); ctx.stroke();
  const m2 = .12; poly([[lo + m2, lo + m2], [lo + m2, hi - m2], [hi - m2, hi - m2], [hi - m2, lo + m2]].map(c => P(c[0], c[1]))); ctx.strokeStyle = 'rgba(160,80,20,.45)'; ctx.lineWidth = 1; ctx.stroke();
  // 地的提燈預覽（計分階段）在格線下
  if (S.phase === 'scoring') drawTerritoryPreview();
  // 格線（墨色，邊線較粗）
  drawGridLines(boardStyle === 'water' || boardStyle === 'raden' ? 'rgba(255,225,150,.95)' : 'rgba(48,22,6,.92)');
  // 座標
  if (lastScale > .55) {
    const fs = Math.round(clamp(13 * lastScale, 9, 22));
    for (let i = 0; i < 9; i++) {
      const fc = boardStyle === 'kaya' ? 'rgba(90,40,10,.9)' : '#ffe2a0', off = boardStyle === 'kaya' ? .52 : .95;
      let p = P(8 + off, i); text(COLS[i], p.x, p.y, fs, fc, { font: UI, stroke: false });
      p = P(i, -off); text(String(9 - i), p.x, p.y, fs, fc, { font: UI, stroke: false });
    }
  }
}

// ---------- 棋子（含落下翻轉、升空翻滾） ----------
const DROP_MS = 640, LAND_AT = .78;
function stoneState(p, t) { // 回傳 {lift, B, scale, squash} 或 null（靜止）
  const a = S.anim.get(p); if (!a) return null;
  const k = clamp((t - a.t0) / a.dur, 0, 1);
  if (k >= 1) { S.anim.delete(p); return null; }
  if (a.kind === 'drop') {
    if (k < LAND_AT) { // 從高空翻 1.5 圈落下
      const u = k / LAND_AT, lift = a.h * (1 - u * u), th = (1 - easeOut3(u)) * Math.PI * a.spins;
      return { lift, B: rotBasis(REST, a.axis, th), scale: 1 + .25 * (1 - u), squash: 1 };
    }
    const u = (k - LAND_AT) / (1 - LAND_AT); // 落地彈一下（像硬幣）
    return { lift: Math.abs(Math.sin(u * Math.PI)) * 10 * (1 - u), B: rotBasis(REST, a.axis, Math.sin(u * Math.PI * 2) * .12 * (1 - u)), scale: 1, squash: u < .2 ? 1 - .3 * (1 - u / .2) : 1 };
  }
  return null;
}
function drawStones(t) {
  const list = [];
  for (let p = 0; p < 81; p++) if (S.board[p] && !S.hidden.has(p)) list.push({ p, r: (p / 9) | 0, c: p % 9, color: S.board[p] });
  for (const g of S.ghosts) list.push(g);
  for (const it of list) it.d = depthOf(it.r, it.c, it.lift || 0) + (it.lift || 0) * .01;
  list.sort((a, b) => a.d - b.d);
  const dimDead = S.phase === 'scoring' || S.phase === 'scorefx';
  for (const it of list) {
    if (it.ghost) { drawGhostStone(it, t); continue; }
    const st = stoneState(it.p, t);
    const alpha = dimDead && S.dead.has(it.p) ? .45 : 1;
    if (st) drawStone3D(it.r, it.c, it.color, st.B, st.lift, st.scale, alpha, { squash: st.squash });
    else drawStone3D(it.r, it.c, it.color, REST, 0, 1, alpha);
  }
}
function drawGhostStone(g, t) { // 被提的子：翻起、旋轉衝上天
  const k = clamp((t - g.t0) / g.dur, 0, 1);
  if (k <= 0) { drawStone3D(g.r, g.c, g.color, REST, 0, 1, 1); return; }
  const lift = easeIn3(k) * g.h + Math.sin(k * Math.PI) * 30;
  const B = rotBasis(REST, g.axis, k * Math.PI * g.spins);
  drawStone3D(g.r, g.c, g.color, B, lift, 1 + k * .35, k > .85 ? (1 - k) / .15 : 1, { noShadow: k > .5 });
  // 尾焰
  if (fxQ > 0) { const q = P(g.r, g.c, lift); ctx.globalCompositeOperation = 'lighter'; glow(q.x, q.y + 20 * lastScale, 40 * lastScale * k, g.color === BLACK ? [120, 160, 255] : [255, 150, 200], .7 * k); ctx.globalCompositeOperation = 'source-over'; }
}

// ---------- 提示 ----------
function ring(row, col, z, r, color, lw) { const c = P(row, col, z), rr = r * CELL * lastScale; ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.beginPath(); ctx.ellipse(c.x, c.y, rr, rr * Math.abs(cosB), 0, 0, 7); ctx.stroke(); }
function drawLastMove(t) {
  if (S.lastMove < 0 || S.anim.has(S.lastMove) || S.hidden.has(S.lastMove) || !S.board[S.lastMove]) return;
  const [r, c] = RC(S.lastMove), k = .5 + .5 * Math.sin(t * .006);
  ctx.globalCompositeOperation = 'lighter';
  ring(r, c, STONE_T + 3, .52 + k * .06, S.board[S.lastMove] === BLACK ? `rgba(255,210,120,${.5 + k * .4})` : `rgba(255,120,170,${.5 + k * .4})`, 2.5);
  ctx.globalCompositeOperation = 'source-over';
}
function drawAtari(t) {
  if (!S.atari.size || S.phase !== 'play') return;
  const k = .5 + .5 * Math.sin(t * .012);
  ctx.globalCompositeOperation = 'lighter';
  for (const p of S.atari) { if (S.anim.has(p)) continue; const q = PP(p, STONE_T); glow(q.x, q.y, 42 * lastScale * (1 + k * .3), [255, 40, 60], .35 + .35 * k); }
  ctx.globalCompositeOperation = 'source-over';
}
function drawLiberties(p, t) {
  const g = E.groupAt(S.board, p); if (!g.color) return;
  ctx.globalCompositeOperation = 'lighter';
  for (const l of g.libs) { const q = PP(l, 2), k = .7 + .3 * Math.sin(t * .008 + l); glow(q.x, q.y, 20 * lastScale * k, g.libs.size === 1 ? [255, 70, 90] : [255, 200, 110], .95); glow(q.x, q.y, 6 * lastScale, [255, 255, 230], 1); }
  ctx.globalCompositeOperation = 'source-over';
  let bx = 0, by = 1e9; for (const s of g.stones) { const q = PP(s, STONE_T); if (q.y < by) { by = q.y; bx = q.x; } }
  const n = g.libs.size; text(`氣 ${n}`, bx, by - 34 * lastScale, Math.round(clamp(17 * lastScale, 14, 28)), n === 1 ? '#ff9ab0' : '#ffe6a8');
}
function drawDeadMarks() {
  for (const p of S.dead) {
    const q = PP(p, STONE_T + 4), r = 11 * lastScale;
    ctx.strokeStyle = '#ff3a5a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(q.x - r, q.y - r * cosB); ctx.lineTo(q.x + r, q.y + r * cosB); ctx.moveTo(q.x + r, q.y - r * cosB); ctx.lineTo(q.x - r, q.y + r * cosB); ctx.stroke();
  }
}
let terrCache = { key: '', owner: null };
function drawTerritoryPreview() {
  const key = S.board.join('') + [...S.dead].join(',');
  if (terrCache.key !== key) terrCache = { key, owner: E.score(S.board, [...S.dead]).owner };
  const own = terrCache.owner;
  ctx.globalCompositeOperation = 'lighter';
  for (let p = 0; p < 81; p++) {
    if (!own[p] || (S.board[p] && !S.dead.has(p))) continue;
    const q = PP(p, 1); glow(q.x, q.y, 18 * lastScale, own[p] === BLACK ? [90, 130, 255] : [255, 140, 190], .8);
  }
  ctx.globalCompositeOperation = 'source-over';
}
function drawKoMark(t) {
  if (S.koShow < 0 || S.phase !== 'play') return;
  const q = PP(S.koShow, 2), r = 20 * lastScale, a = t * .003;
  ctx.globalCompositeOperation = 'lighter'; glow(q.x, q.y, r * 2, [255, 200, 110], .55); ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = 'rgba(255,220,140,.95)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(q.x, q.y, r, r * cosB, 0, a, a + 4.6); ctx.stroke();
  text('劫', q.x, q.y - r * 1.3, Math.round(18 * clamp(lastScale, .9, 1.8)), '#ffd88a');
}

// ---------- 棋盤快取：鏡頭幾乎沒動時直接貼上一張畫好的棋盤（呼吸、視差都很慢，大部分幀都不用重畫） ----------
let boardCache = null, boardVals = null;
function drawBoard(t) {
  const v = [cam.yaw + cam.yawExtra + cam.breathYaw + cam.introYaw, cam.pitch + cam.pitchExtra + cam.breathPitch, (cam.zoom + cam.zoomExtra) * cam.introZoom, cam.panX, cam.panY + cam.introRise];
  const key = boardStyle + W + 'x' + H + ':' + dpr + ':' + fxQ + ':' + (S.phase === 'scoring' ? S.board.join('') + [...S.dead].join(',') : '');
  let need = !boardVals || boardVals.key !== key || !boardCache || boardCache.width !== cv.width || boardCache.height !== cv.height;
  if (!need) { const o = boardVals.v; need = Math.abs(v[0] - o[0]) > .12 || Math.abs(v[1] - o[1]) > .12 || Math.abs(v[2] / o[2] - 1) > .0025 || Math.abs(v[3] - o[3]) > .6 || Math.abs(v[4] - o[4]) > .6; }
  const sx = cam.shakeX, sy = cam.shakeY;
  if (need) {
    if (!boardCache || boardCache.width !== cv.width || boardCache.height !== cv.height) boardCache = makeCanvas(cv.width, cv.height);
    const prev = ctx; ctx = boardCache.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, boardCache.width, boardCache.height); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cam.shakeX = cam.shakeY = 0; camTrig();
    drawBoardRaw(t);
    ctx = prev; cam.shakeX = sx; cam.shakeY = sy; camTrig();
    boardVals = { v, key };
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(boardCache, sx * dpr, sy * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
