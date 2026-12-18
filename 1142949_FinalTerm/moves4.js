// ============================================================
//  落子奧義 第五批：使用者點名「太簡陋」的 10 招全部重做
//  千手怨靈、鬼火包圍、天雷落子、雷神之鎚、八咫神鏡、金魚大漩渦、血月降臨、萬發齊放、天空極光、鯉躍龍門
// ============================================================
const TAU = Math.PI * 2;
function setMove(name, def) { const i = MOVE_FX.findIndex(m => m.name === name); if (i >= 0) MOVE_FX[i] = def; else MOVE_FX.push(def); }
function boardRC(o) { return RC(o.p); }

// 會分岔的閃電
function branchBolt(x1, y1, x2, y2, seed, a, w, rgb, depth = 0) {
  const n = 12, pts = [[x1, y1]], len = Math.hypot(x2 - x1, y2 - y1), nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
  for (let k = 1; k < n; k++) { const u = k / n, off = (hsh(k, seed) - .5) * len * .22 * Math.sin(u * Math.PI); pts.push([lerp(x1, x2, u) + nx * off, lerp(y1, y2, u) + ny * off]); }
  pts.push([x2, y2]);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (const [lw, al, c] of [[w * 6, .18, rgb], [w * 2.4, .45, rgb], [w, 1, '255,255,255']]) { ctx.strokeStyle = `rgba(${c},${a * al})`; ctx.lineWidth = lw; ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); }
  if (depth < 2) for (let k = 2; k < n - 1; k += 3) if (hsh(k, seed + 9) > .45) { const [bx, by] = pts[k], ang = Math.atan2(y2 - y1, x2 - x1) + (hsh(k, seed + 3) - .5) * 1.8, bl = len * (.18 + hsh(k, seed + 4) * .25); branchBolt(bx, by, bx + Math.cos(ang) * bl, by + Math.sin(ang) * bl, seed * 7 + k, a * .8, w * .55, rgb, depth + 1); }
}

// ============================================================
// 1. 千手怨靈：上百隻蒼白鬼手從畫面四邊和棋盤底下伸出，抓住棋子後一握！
// ============================================================
function ghostArm(sx, sy, tx, ty, k, grab, seed, a, wd) {
  if (k <= 0) return;
  const ex = lerp(sx, tx, k), ey = lerp(sy, ty, k), dx = ex - sx, dy = ey - sy, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  const t = clock(), wob = Math.sin(t * .008 + seed) * L * .08, cx = (sx + ex) / 2 + nx * (L * .18 * (hsh(seed, 1) - .5) * 2 + wob), cy = (sy + ey) / 2 + ny * (L * .18 * (hsh(seed, 1) - .5) * 2 + wob);
  // 手臂：由粗到細的一段段
  const N = 16, pt = u => [(1 - u) * (1 - u) * sx + 2 * u * (1 - u) * cx + u * u * ex, (1 - u) * (1 - u) * sy + 2 * u * (1 - u) * cy + u * u * ey];
  ctx.lineCap = 'round';
  for (const [mul, col] of [[1.7, `rgba(80,255,140,${.28 * a})`], [1.25, `rgba(140,255,180,${.45 * a})`], [1, `rgba(4,8,6,${a})`]]) {
    ctx.strokeStyle = col;
    for (let i = 0; i < N; i++) { const [x0, y0] = pt(i / N), [x1, y1] = pt((i + 1) / N); ctx.lineWidth = wd * (1.6 - 1.0 * i / N) * mul; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
  }
  // 骨節
  ctx.strokeStyle = `rgba(90,200,120,${.35 * a})`; ctx.lineWidth = 1.5; for (let i = 3; i < N; i += 3) { const [x, y] = pt(i / N); ctx.beginPath(); ctx.arc(x, y, wd * .4, 0, 3); ctx.stroke(); }
  // 手掌＋五指（grab 0 張開 → 1 握緊）
  const [px, py] = pt(.94), ang = Math.atan2(ey - py, ex - px);
  ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang);
  const hs = wd * 2.3;
  ctx.fillStyle = `rgba(4,8,6,${a})`; ctx.strokeStyle = `rgba(140,255,180,${.7 * a})`; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 0, hs * .8, hs * .65, 0, 0, TAU); ctx.fill(); ctx.stroke();
  for (let f = 0; f < 5; f++) {
    const spread = (f - 2) * .5 * (1 - grab * .6) + (f === 0 ? -.5 : 0), l1 = hs * (f === 0 ? .7 : 1.05) * (1 - grab * .25), curl = grab * 1.3 + Math.sin(t * .02 + f + seed) * .12;
    ctx.save(); ctx.rotate(spread); ctx.translate(hs * .6, 0);
    for (let seg = 0; seg < 3; seg++) { ctx.lineWidth = hs * (.34 - seg * .07) + 5; ctx.strokeStyle = `rgba(140,255,180,${.6 * a})`; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(l1 * .45, 0); ctx.stroke(); ctx.lineWidth = hs * (.34 - seg * .07); ctx.strokeStyle = `rgba(4,8,6,${a})`; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(l1 * .45, 0); ctx.stroke(); ctx.translate(l1 * .45, 0); ctx.rotate(curl * .55); }
    ctx.fillStyle = `rgba(255,60,60,${a})`; ctx.beginPath(); ctx.arc(0, 0, hs * .06, 0, TAU); ctx.fill();   // 紅指甲
    ctx.restore();
  }
  ctx.restore();
}
setMove('千手怨靈', { name: '千手怨靈', snd: 'hands', cat: '恐', draw(e, o, q, sc) {
  const t = clock(), a = e > .9 ? (1 - e) / .1 : 1, grab = smooth(SW(e, .5, .62));
  // 燈光閃爍：忽明忽暗的墨綠黑幕
  const flick = (hsh((t / 45) | 0, 7) > .75 && e < .5) ? .2 : 0;
  ctx.fillStyle = `rgba(2,10,6,${(.7 + flick) * Math.min(1, e * 6) * a})`; ctx.fillRect(0, 0, W, H);
  FX.desat = Math.max(FX.desat || 0, .6 * a);
  ADD(); glow(q.x, q.y, 320 * sc, [90, 255, 150], .35 * a); NORM();
  if (!o.arms) {
    o.arms = []; const n = fxQ === 2 ? 12 : fxQ === 1 ? 10 : 7;
    for (let i = 0; i < n; i++) {
      const an = i / n * TAU + hsh(i, 2) * .3, far = Math.min(W, H) * (.32 + hsh(i, 6) * .3), rr = (200 + hsh(i, 3) * 140) * sc;
      o.arms.push({ sx: q.x + Math.cos(an) * far * 1.5, sy: q.y + Math.sin(an) * far * .75 + Math.min(W, H) * .12, dx: Math.cos(an) * rr, dy: Math.sin(an) * rr * .55, d: hsh(i, 4) * .22, w: (16 + hsh(i, 5) * 10) * Math.min(W, H) / 900, seed: i * 13 });
    }
  }
  // 背後怨靈臉
  if (e > .2 && e < .75) { const hm = SPR.hannyaPale || (SPR.hannyaPale = tinted(sprHannya(), '170,230,190')); for (let i = 0; i < 3; i++) { const k = hsh(i + ((t / 160) | 0), 11), x = W * (.15 + i * .35), y = H * (.25 + k * .2), s = Math.min(W, H) * (.25 + k * .1); ctx.globalAlpha = (.06 + .14 * hsh(i, (t / 80) | 0)) * a; ctx.drawImage(hm, x - s / 2, y - s / 2, s, s); } ctx.globalAlpha = 1; }
  // 地面裂洞（手從這裡伸出來）
  for (const A of o.arms) { const k = Math.min(1, (e - A.d) * 8); if (k <= 0) continue; ADD(); glow(A.sx, A.sy, A.w * 3, [80, 255, 140], .5 * a * k); NORM(); ctx.fillStyle = `rgba(0,0,0,${.9 * a * k})`; ctx.beginPath(); ctx.ellipse(A.sx, A.sy, A.w * 2 * k, A.w * .7 * k, 0, 0, TAU); ctx.fill(); }
  for (const A of o.arms) ghostArm(A.sx, A.sy, q.x + A.dx * (1 - grab * .35), q.y + A.dy * (1 - grab * .35), easeOutBack(clamp((e - A.d) / .32, 0, 1)), grab, A.seed, a, A.w);
  // 一握 → 紅眼睜開
  if (grab > .5) {
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); impactFrame(130, [255, 40, 40]); FX.shake = 46; FX.kick = .16; SFX.scream(); FX.tint = { c: '#ff6060', a: .5 }; for (let i = 0; i < 50; i++) { const an = rand() * TAU, v = 4 + rand() * 12; addP({ x: q.x, y: q.y, vx: Math.cos(an) * v, vy: Math.sin(an) * v, g: .1, drag: .95, life: 40, max: 40, col: [120, 255, 160], size: 3, trail: 2 }); } }
    const ey = H * .2, op = Math.min(1, SW(e, .6, .7));
    for (const s of [-1, 1]) { const x = W / 2 + s * W * .13; ADD(); glow(x, ey, 120, [255, 0, 0], a * op); NORM(); ctx.fillStyle = `rgba(255,40,30,${a * op})`; ctx.beginPath(); ctx.ellipse(x, ey, 70, 22 * op, s * .15, 0, TAU); ctx.fill(); ctx.fillStyle = `rgba(0,0,0,${a})`; ctx.beginPath(); ctx.ellipse(x, ey, 7, 20 * op, 0, 0, TAU); ctx.fill(); }
  }
} });

// ============================================================
// 2. 鬼火包圍：二十團藍白鬼火在棋盤上方立體繞圈、拖著尾巴越縮越緊，最後合體衝天成青色火柱
// ============================================================
function wispSprite() { return SPR.wisp || (SPR.wisp = tinted(sprFire(), '110,210,255')); }
setMove('鬼火包圍', { name: '鬼火包圍', snd: 'onibi', cat: '恐', draw(e, o, q, sc) {
  const t = clock(), a = e > .9 ? (1 - e) / .1 : 1, [r0, c0] = boardRC(o), conv = smooth(SW(e, .55, .75)), n = fxQ === 2 ? 22 : 14;
  ctx.fillStyle = `rgba(0,8,26,${.62 * Math.min(1, e * 5) * a})`; ctx.fillRect(0, 0, W, H);
  FX.desat = Math.max(FX.desat || 0, .4 * a);
  // 棋盤上的青色火環
  const ringR = lerp(4.2, .6, conv);
  ADD(); ctx.strokeStyle = `rgba(110,210,255,${.55 * a})`; ctx.lineWidth = 8 * sc; ctx.beginPath(); for (let i = 0; i <= 48; i++) { const an = i / 48 * TAU, p = P(r0 + Math.sin(an) * ringR, c0 + Math.cos(an) * ringR, 4); i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); } ctx.stroke(); NORM();
  const wsp = wispSprite();
  const pos = (i, ee) => { const an = i / n * TAU + ee * 9 * (1 + i % 3 * .2), rr = lerp(4.4 + Math.sin(i) * .6, .2, smooth(SW(ee, .55, .75))), z = 60 + Math.sin(ee * 12 + i) * 30 + (i % 3) * 30 + smooth(SW(ee, .55, .75)) * 120; return P(r0 + Math.sin(an) * rr, c0 + Math.cos(an) * rr, z); };
  for (let i = 0; i < n; i++) {
    ADD();
    for (let k = 7; k >= 1; k--) { const p = pos(i, Math.max(0, e - k * .012)); glow(p.x, p.y, (26 - k * 2.5) * sc, [80, 180, 255], .35 * a * (1 - k / 8)); }  // 尾巴
    const p = pos(i, e), s = (90 + Math.sin(t * .03 + i) * 16) * Math.min(W, H) / 900 * (1 + (i % 3) * .25);
    glow(p.x, p.y, s * 1.3, [100, 200, 255], .7 * a);
    ctx.globalAlpha = a; ctx.drawImage(wsp, p.x - s / 2, p.y - s * .8, s, s * 1.2); ctx.globalAlpha = 1;
    NORM();
    // 鬼火裡的小臉
    ctx.fillStyle = `rgba(0,30,70,${.35 * a})`; const fs = s * .06; ctx.beginPath(); ctx.arc(p.x - fs * 1.6, p.y - fs * .5, fs, 0, TAU); ctx.arc(p.x + fs * 1.6, p.y - fs * .5, fs, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(p.x, p.y + fs * 1.8, fs * 1.1, fs * 1.6 * (1 + Math.sin(t * .02 + i) * .3), 0, 0, TAU); ctx.fill();
  }
  // 合體 → 青色火柱
  if (e > .72) {
    const u = SW(e, .72, 1);
    if (!o.b) { o.b = 1; impactFrame(110, [120, 220, 255]); FX.shake = 40; FX.kick = .15; explosion(q.x, q.y, 1.6, '110,200,255'); SFX.hit('pillar'); }
    ADD(); const hh = H * 1.2 * easeOut3(Math.min(1, u * 3)), wd = 150 * sc * (1 - u * .5);
    const g = ctx.createLinearGradient(0, q.y, 0, q.y - hh); g.addColorStop(0, `rgba(240,255,255,${a})`); g.addColorStop(.3, `rgba(110,210,255,${.9 * a})`); g.addColorStop(1, 'rgba(40,80,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(q.x - wd, q.y); ctx.bezierCurveTo(q.x - wd * .4, q.y - hh * .5, q.x - wd * .7, q.y - hh * .8, q.x, q.y - hh); ctx.bezierCurveTo(q.x + wd * .7, q.y - hh * .8, q.x + wd * .4, q.y - hh * .5, q.x + wd, q.y); ctx.fill();
    for (let i = 0; i < 3; i++) ringE(q.x, q.y, u * Math.max(W, H) * (.4 + i * .25), .35, 18 * (1 - u) + 2, `rgba(130,220,255,${1 - u})`); NORM();
    if (rand() < .9) for (let i = 0; i < 3; i++) addSp({ img: wsp, x: q.x + (rand() - .5) * wd, y: q.y, vy: -10 - rand() * 12, vx: (rand() - .5) * 3, drag: .98, life: 40, s0: .7, s1: .1 });
  }
} });

// ============================================================
// 3. 天雷落子：暴風雨、整片天空分岔落雷，最後主雷劈中棋子，電流沿著棋盤格線爬滿整個盤面
// ============================================================
setMove('天雷落子', { name: '天雷落子', snd: 'thunder', cat: '緊', draw(e, o, q, sc) {
  const t = clock(), a = e > .9 ? (1 - e) / .1 : 1, hit = .4, [r0, c0] = boardRC(o);
  ctx.fillStyle = `rgba(4,6,18,${.72 * Math.min(1, e * 6) * a})`; ctx.fillRect(0, 0, W, H);
  // 雨
  ctx.strokeStyle = `rgba(170,190,230,${.35 * a})`; ctx.lineWidth = 1.5; ctx.beginPath(); for (let i = 0; i < 120; i++) { const x = (hsh(i, 1) * W * 1.3 + t * .9) % (W * 1.3) - W * .15, y = (hsh(i, 2) * H + t * 2.2) % H; ctx.moveTo(x, y); ctx.lineTo(x - 14, y + 40); } ctx.stroke();
  ADD();
  // 前段：天空四處分岔落雷，每一道都把畫面照亮
  const strikes = [.05, .14, .23, .31];
  for (let s = 0; s < strikes.length; s++) { const u = (e - strikes[s]) / .07; if (u < 0 || u > 1) continue; const x = W * hsh(s, 21); if (!o['s' + s]) { o['s' + s] = 1; FX.shake = Math.max(FX.shake, 10); SFX.thunder(); } ctx.fillStyle = `rgba(200,215,255,${.25 * (1 - u)})`; ctx.fillRect(0, 0, W, H); branchBolt(x, -10, x + (hsh(s, 22) - .5) * W * .3, H * (.5 + hsh(s, 23) * .3), 40 + s, 1 - u, 3, '150,180,255'); }
  if (e >= hit) {
    const u = SW(e, hit, 1), w = 1 - u;
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); impactFrame(150, [210, 225, 255]); FX.shake = 50; FX.kick = .18; FX.flash = .45; FX.flashRGB = [210, 225, 255]; screenCrack(q.x, q.y); }
    if (u < .45) branchBolt(q.x + (hsh((t / 60) | 0, 5) - .5) * 40, -20, q.x, q.y, 90 + ((t / 60) | 0), 1 - u * 2, 9, '170,200,255');
    glow(q.x, q.y, 150 * sc, [190, 215, 255], w * .7);
    // 電流沿格線爬：從落點往上下左右，再擴散到整個盤面
    const reach = easeOut3(Math.min(1, u * 1.6)) * 9;
    ctx.lineCap = 'round';
    for (let line = 0; line < 9; line++) for (const dir of [0, 1]) {
      const dist = dir ? Math.abs(line - c0) : Math.abs(line - r0), rem = reach - dist; if (rem <= 0) continue;
      const p0 = dir ? c0 : r0;
      for (const sg of [-1, 1]) {
        const len = Math.min(rem, 9), pts = [];
        for (let k = 0; k <= 12; k++) { const tt = p0 + sg * len * k / 12; if (tt < 0 || tt > 8) break; const jit = (hsh(k + line * 13 + dir * 99, (t / 50) | 0) - .5) * .12; const p = dir ? P(tt + jit, line, 3) : P(line, tt + jit, 3); pts.push(p); }
        if (pts.length < 2) continue;
        for (const [lw, al, c] of [[10, .25, '140,180,255'], [2.5, .95, '235,245,255']]) { ctx.strokeStyle = `rgba(${c},${al * w})`; ctx.lineWidth = lw * Math.min(1.6, lastScale); ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke(); }
      }
    }
    for (let i = 0; i < 3; i++) ringE(q.x, q.y, u * Math.max(W, H) * (.45 + i * .3), .35, 16 * w + 2, `rgba(180,210,255,${w})`);
    if (rand() < .8) addP({ x: q.x + (rand() - .5) * 300 * sc, y: q.y + (rand() - .5) * 160 * sc, vx: (rand() - .5) * 8, vy: -3 - rand() * 5, g: .2, drag: .95, life: 22, max: 22, col: [210, 230, 255], size: 2.5, trail: 2 });
  }
  NORM();
} });

// ============================================================
// 4. 雷神之鎚：雷雲漩渦裡，巨大的雷神木鎚帶著電光從天上掄下來，一鎚把整個畫面砸裂
// ============================================================
function drawHammer(cx, cy, ang, s, a, charge) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang); ctx.globalAlpha = a;
  // 柄（從鎚頭往上延伸）
  const hg = ctx.createLinearGradient(-14 * s, 0, 14 * s, 0); hg.addColorStop(0, '#3a1a08'); hg.addColorStop(.5, '#a8662a'); hg.addColorStop(1, '#3a1a08');
  ctx.fillStyle = hg; ctx.fillRect(-13 * s, -420 * s, 26 * s, 400 * s);
  for (let i = 0; i < 6; i++) { ctx.fillStyle = '#d8a840'; ctx.fillRect(-15 * s, (-400 + i * 22) * s, 30 * s, 6 * s); }   // 纏繩
  // 鎚頭：圓角大木鎚＋金箍＋巴紋
  const W2 = 170 * s, H2 = 100 * s;
  const bg = ctx.createLinearGradient(0, -H2, 0, H2); bg.addColorStop(0, '#c88a3a'); bg.addColorStop(.5, '#6a3410'); bg.addColorStop(1, '#2a1004');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.ellipse(-W2 * .78, 0, 30 * s, H2, 0, 0, TAU); ctx.fill(); ctx.fillRect(-W2 * .78, -H2, W2 * 1.56, H2 * 2); ctx.beginPath(); ctx.ellipse(W2 * .78, 0, 30 * s, H2, 0, 0, TAU); ctx.fill();
  const gb = ctx.createLinearGradient(0, -H2, 0, H2); gb.addColorStop(0, '#fff0a8'); gb.addColorStop(.5, '#c89020'); gb.addColorStop(1, '#5a3a08');
  for (const x of [-W2 * .6, W2 * .6]) { ctx.fillStyle = gb; ctx.fillRect(x - 12 * s, -H2 - 4 * s, 24 * s, H2 * 2 + 8 * s); }
  // 巴紋
  ctx.fillStyle = '#ffd86a'; ctx.beginPath(); ctx.arc(0, 0, 46 * s, 0, TAU); ctx.fill(); ctx.fillStyle = '#7a1010';
  for (let i = 0; i < 3; i++) { ctx.save(); ctx.rotate(i * TAU / 3); ctx.beginPath(); ctx.arc(0, -18 * s, 14 * s, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(14 * s, -18 * s); ctx.quadraticCurveTo(26 * s, 10 * s, 0, 34 * s); ctx.quadraticCurveTo(14 * s, 4 * s, -14 * s, -18 * s); ctx.fill(); ctx.restore(); }
  // 電光
  ADD(); glow(0, 0, 260 * s, [150, 190, 255], .6 * charge * a); for (let i = 0; i < 4; i++) { const an = hsh(i, (clock() / 70) | 0) * TAU; bolt(Math.cos(an) * W2, Math.sin(an) * H2, Math.cos(an) * W2 * 1.8, Math.sin(an) * H2 * 2.2, 70 + i + ((clock() / 70) | 0), charge * a, 2.5, '170,200,255'); } NORM();
  ctx.restore(); ctx.globalAlpha = 1;
}
setMove('雷神之鎚', { name: '雷神之鎚', snd: 'hammer', cat: '爆', draw(e, o, q, sc) {
  const hit = .45, t = clock(), dark = e < hit ? SW(e, 0, .15) : 1 - SW(e, .85, 1), s = Math.min(W, H) / 900 * 2.1;
  ctx.fillStyle = `rgba(4,6,20,${.8 * dark})`; ctx.fillRect(0, 0, W, H);
  // 雷雲漩渦
  ctx.save(); ctx.translate(W / 2, H * .05); ctx.scale(1, .32); for (let i = 0; i < 7; i++) { ctx.rotate(e * 2.4 + i); ctx.strokeStyle = `rgba(110,130,210,${.32 * dark})`; ctx.lineWidth = 50; ctx.beginPath(); ctx.arc(0, 0, 180 + i * 150, 0, 4.2); ctx.stroke(); } ctx.restore();
  // 雷神太鼓環
  const pivot = { x: q.x + W * .32, y: -H * .55 }, L = Math.hypot(q.x - pivot.x, q.y - pivot.y), base = Math.atan2(q.y - pivot.y, q.x - pivot.x);
  const sw = e < hit ? easeIn3(SW(e, .12, hit)) : 1, ang = base - (1 - sw) * 1.5;
  const hx = pivot.x + Math.cos(ang) * L, hy = pivot.y + Math.sin(ang) * L;
  if (e < hit) {
    ADD(); for (let k = 1; k <= 4; k++) { const a2 = ang - k * .06 * sw; ctx.strokeStyle = `rgba(170,200,255,${.18 * sw / k})`; ctx.lineWidth = 200 * s; ctx.beginPath(); ctx.arc(pivot.x, pivot.y, L, a2 - .05, a2); ctx.stroke(); } NORM();   // 揮動殘影
    const f = (t / 70) | 0; if (hsh(f, 3) > .5) branchBolt(W * hsh(f, 4), 0, W * hsh(f, 5), H * .4, f, .8, 2.5, '150,180,255');
    drawHammer(hx, hy, ang - Math.PI / 2, s, Math.min(1, e * 8), sw);
    if (e > .18) { ctx.globalAlpha = SW(e, .18, .24) * (1 - SW(e, .36, hit)); text('雷神', W * .22, H * .5, Math.min(170, W * .12), '#e8f0ff', { lw: 14, stroke: 'rgba(20,30,90,.95)' }); ctx.globalAlpha = 1; }
  } else {
    const u = SW(e, hit, 1), w = 1 - u;
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); impactFrame(180, [200, 220, 255]); FX.shake = 64; FX.kick = .24; FX.flash = .5; FX.flashRGB = [200, 220, 255]; screenCrack(q.x, q.y); explosion(q.x, q.y, 2, '170,200,255'); FX.chroma = 1; }
    drawHammer(hx, hy - Math.sin(Math.min(1, u * 4) * Math.PI) * 30 * s, ang - Math.PI / 2, s, w, w);
    ADD();
    for (let k = 0; k < 4; k++) branchBolt(q.x + (k - 1.5) * 30, -20, q.x, q.y, 50 + k + ((t / 50) | 0), w, k === 1 ? 14 : 6, '170,200,255');
    glow(q.x, q.y, 200 * sc * (1 + u), [200, 220, 255], w * .7);
    for (let k = 0; k < 12; k++) { const an = k / 12 * TAU + .2; branchBolt(q.x, q.y, q.x + Math.cos(an) * W * .55 * easeOut3(u), q.y + Math.sin(an) * H * .45 * easeOut3(u), 90 + k + ((t / 60) | 0), w * .85, 3, '170,200,255'); }
    for (let i = 0; i < 3; i++) ringE(q.x, q.y, u * Math.max(W, H) * (.5 + i * .3), .35, 22 * w + 2, `rgba(190,215,255,${w})`);
    NORM();
    if (u < .5) FX.shake = Math.max(FX.shake, 20);
  }
} });

// ============================================================
// 5. 八咫神鏡：浮雕青銅鏡旋轉降下（背面是立體浮雕、正面映出整個畫面），停下後放出六芒星結界與神光
// ============================================================
const PAL_BRONZE = { lo: [40, 22, 6], mid: [168, 112, 44], hi: [250, 214, 130], spec: [255, 246, 210] };
function mirrorBack() {
  if (SPR.mirrorBack) return SPR.mirrorBack;
  const N = 512, R = N / 2, hc = makeCanvas(N, N), g = hc.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.fillStyle = '#fff'; g.strokeStyle = '#fff';
  const ring = (r, w, v) => { g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = w; g.beginPath(); g.arc(R, R, r, 0, TAU); g.stroke(); };
  g.fillStyle = '#555'; g.beginPath(); g.arc(R, R, R * .97, 0, TAU); g.fill();
  ring(R * .93, 16, 255); ring(R * .78, 6, 230); ring(R * .52, 6, 230); ring(R * .2, 10, 255);
  g.fillStyle = '#ddd'; for (let i = 0; i < 32; i++) { const an = i / 32 * TAU; g.beginPath(); g.arc(R + Math.cos(an) * R * .855, R + Math.sin(an) * R * .855, 9, 0, TAU); g.fill(); }   // 連珠紋
  g.strokeStyle = '#eee'; g.lineWidth = 7; for (let i = 0; i < 8; i++) { const an = i / 8 * TAU; g.save(); g.translate(R + Math.cos(an) * R * .65, R + Math.sin(an) * R * .65); g.rotate(an); g.beginPath(); g.arc(0, 0, 22, Math.PI * .2, Math.PI * 1.8); g.stroke(); g.beginPath(); g.arc(-8, 0, 10, Math.PI * 1.1, Math.PI * 2.6); g.stroke(); g.restore(); }   // 雲紋
  for (let i = 0; i < 8; i++) { const an = i / 8 * TAU + .4; g.fillStyle = '#fff'; g.beginPath(); g.arc(R + Math.cos(an) * R * .36, R + Math.sin(an) * R * .36, 18, 0, TAU); g.fill(); }   // 乳釘
  g.fillStyle = '#fff'; g.beginPath(); g.arc(R, R, R * .12, 0, TAU); g.fill();   // 鈕
  g.font = `bold ${R * .13}px ${SEAL_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; '天照八咫鏡'.split('').forEach((ch, i) => { const an = -Math.PI / 2 + (i - 2) * .42; g.fillText(ch, R + Math.cos(an) * R * .65, R + Math.sin(an) * R * .65 + (i === 2 ? 0 : 0)); });
  const lit = bakeRelief(hc, PAL_BRONZE, { k: 4, blur: 2.2, aoBlur: 12 });
  const out = makeCanvas(N, N), og = out.getContext('2d'); og.beginPath(); og.arc(R, R, R - 1, 0, TAU); og.clip(); og.drawImage(lit, 0, 0);
  // 銅綠斑
  og.globalCompositeOperation = 'source-atop'; PRNG = 77; for (let i = 0; i < 18; i++) { og.fillStyle = `rgba(60,160,130,${.12 + prnd() * .15})`; og.beginPath(); og.arc(prnd() * N, prnd() * N, 10 + prnd() * 40, 0, TAU); og.fill(); }
  return SPR.mirrorBack = out;
}
function kagome(x, y, r, rot, rgb, a, sy = .45) {
  ctx.strokeStyle = `rgba(${rgb},${a})`; ctx.lineWidth = 4;
  for (const off of [0, Math.PI]) { ctx.beginPath(); for (let i = 0; i <= 3; i++) { const an = rot + off + i / 3 * TAU - Math.PI / 2; const px = x + Math.cos(an) * r, py = y + Math.sin(an) * r * sy; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.stroke(); }
  ctx.beginPath(); ctx.ellipse(x, y, r * 1.08, r * 1.08 * sy, 0, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.ellipse(x, y, r * 1.2, r * 1.2 * sy, 0, 0, TAU); ctx.stroke();
}
setMove('八咫神鏡', { name: '八咫神鏡', snd: 'mirror', cat: '華', draw(e, o, q, sc) {
  const t = clock(), a = e > .9 ? (1 - e) / .1 : 1, mr = Math.min(W, H) * .27, mx = W / 2;
  if (!o.snap) o.snap = grabSnap('mirror');
  ctx.fillStyle = `rgba(8,6,2,${.62 * Math.min(1, e * 6) * a})`; ctx.fillRect(0, 0, W, H);
  const land = smooth(Math.min(1, e / .38)), my = lerp(-mr * 1.3, H * .4, land), spin = (1 - land) * 5 * Math.PI, cs = Math.cos(spin);
  // 結界（地上的六芒星，投影在棋盤上）
  if (e > .32) { const u = SW(e, .32, .55); ADD(); kagome(q.x, q.y, 330 * sc * easeOutBack(u), t * .0006, '255,230,150', .9 * a); kagome(q.x, q.y, 190 * sc * easeOutBack(u), -t * .001, '255,250,220', .7 * a); glow(q.x, q.y, 140 * sc, [255, 220, 140], .35 * a); NORM(); }
  // 光柱：鏡 → 棋子
  if (e > .38) { const u = SW(e, .38, .55); ADD(); const g = ctx.createLinearGradient(mx, my, q.x, q.y); g.addColorStop(0, `rgba(255,250,230,${a})`); g.addColorStop(1, `rgba(255,220,140,${.6 * a})`); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(mx - mr * .55 * u, my); ctx.lineTo(q.x - 60 * sc * u, q.y); ctx.lineTo(q.x + 60 * sc * u, q.y); ctx.lineTo(mx + mr * .55 * u, my); ctx.fill(); NORM(); if (!o.b) { o.b = 1; SFX.hit(this && this.snd); impactFrame(90, [255, 245, 210]); FX.shake = 30; FX.kick = .12; FX.chroma = .7; } }
  // 後光（放射）
  ADD(); rays(mx, my, 60, mr * .9, Math.max(W, H) * .9, .025, `rgba(255,230,160,${.5 * a * land})`, t * .0002, 17); glow(mx, my, mr * 2.4, [255, 210, 120], .55 * a); NORM();
  // 紅白繩
  ctx.strokeStyle = `rgba(230,40,40,${a})`; ctx.lineWidth = 7; for (const s2 of [-1, 1]) { ctx.beginPath(); ctx.moveTo(mx + s2 * mr * .45 * Math.abs(cs), my - mr * .88); ctx.quadraticCurveTo(mx + s2 * mr * .25, my - mr * 1.5, mx + s2 * mr * .1, -10); ctx.stroke(); }
  // 鏡子本體（Y 軸旋轉：cos<0 看到背面浮雕）
  ctx.save(); ctx.translate(mx, my); ctx.scale(Math.max(.03, Math.abs(cs)), 1); ctx.globalAlpha = a;
  if (cs < 0 || land < .999 && Math.abs(cs) < .999 && hsh(0, 0) < 0) ctx.drawImage(mirrorBack(), -mr, -mr, mr * 2, mr * 2);
  else {
    ctx.drawImage(mirrorBack(), -mr, -mr, mr * 2, mr * 2);   // 外框沿用浮雕
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, mr * .74, 0, TAU); ctx.clip();
    ctx.scale(-1, 1); ctx.drawImage(o.snap, -mr * 1.9, -mr * 1.1, mr * 3.8, mr * 3.8 * cv.height / cv.width);   // 映出的畫面（左右相反）
    ctx.scale(-1, 1);
    const sh = ctx.createLinearGradient(-mr, -mr, mr, mr); const p = (t * .0008) % 1; sh.addColorStop(Math.max(0, p - .15), 'rgba(255,255,255,0)'); sh.addColorStop(p, 'rgba(255,255,255,.75)'); sh.addColorStop(Math.min(1, p + .15), 'rgba(255,255,255,0)');
    ctx.fillStyle = 'rgba(255,220,150,.35)'; ctx.fillRect(-mr, -mr, mr * 2, mr * 2); ctx.fillStyle = sh; ctx.fillRect(-mr, -mr, mr * 2, mr * 2);
    ctx.restore();
  }
  ctx.restore(); ctx.globalAlpha = 1;
  // 鏡頭光暈
  if (e > .38) { ADD(); for (const [k, r, col] of [[.25, 70, [255, 200, 120]], [.5, 34, [170, 220, 255]], [.75, 110, [255, 160, 210]], [1.1, 50, [255, 240, 200]]]) glow(lerp(mx, W - mx + 300, k), lerp(my, H - my * .2, k), r, col, .35 * a); NORM(); }
  // 光塵
  ADD(); for (let i = 0; i < 40; i++) { const u2 = (hsh(i, 1) + t * .00015) % 1; glow(lerp(mx, q.x, u2) + (hsh(i, 2) - .5) * 160, lerp(my, q.y, u2), 3 + hsh(i, 3) * 4, [255, 245, 210], a * land); } NORM();
  if (e > .8 && !o.c) { o.c = 1; FX.flash = .5; FX.flashRGB = [255, 250, 230]; FX.shake = 26; SFX.hit('bell'); }
  FX.bloomBoost = Math.max(FX.bloomBoost || 0, .8 * land);
} });

// ============================================================
// 6. 金魚大漩渦：水中漩渦的螺旋水流＋大金魚群沿螺旋繞圈＋中央水柱，最後整群往鏡頭爆衝
// ============================================================
setMove('金魚大漩渦', { name: '金魚大漩渦', snd: 'koi', cat: '華', draw(e, o, q, sc) {
  const t = clock(), a = e > .9 ? (1 - e) / .1 : 1, burst = smooth(SW(e, .68, 1)), gf = goldfishSprite(), cx = q.x, cy = q.y - 40 * sc;
  ctx.fillStyle = `rgba(0,26,60,${.6 * Math.min(1, e * 5) * a})`; ctx.fillRect(0, 0, W, H);
  // 水面光紋（caustics）
  ADD(); for (let i = 0; i < 26; i++) { const x = hsh(i, 1) * W, y = hsh(i, 2) * H * .6, r = 60 + hsh(i, 3) * 120; ctx.strokeStyle = `rgba(120,200,255,${.12 * a})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x + Math.sin(t * .002 + i) * 20, y, r, r * .3, Math.sin(i) * .5, 0, TAU); ctx.stroke(); } NORM();
  // 螺旋水流
  const spin = t * .004, Rmax = Math.max(W, H) * .6 * (1 - burst * .2);
  ADD(); ctx.lineCap = 'round';
  for (let arm = 0; arm < 7; arm++) {
    ctx.strokeStyle = `rgba(150,220,255,${.35 * a * (1 - burst)})`; ctx.lineWidth = 10 * sc;
    ctx.beginPath(); for (let k = 0; k <= 50; k++) { const u = k / 50, th = arm / 7 * TAU + spin + u * 5, rr = Rmax * Math.pow(1 - u, 1.4) * Math.min(1, e * 3); const x = cx + Math.cos(th) * rr, y = cy + Math.sin(th) * rr * .42 - u * H * .15; k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
  }
  // 中央水柱
  const ph = H * .75 * smooth(Math.min(1, e * 2.5)) * (1 - burst), pw = 90 * sc;
  const pg = ctx.createLinearGradient(cx - pw, 0, cx + pw, 0); pg.addColorStop(0, 'rgba(80,170,255,0)'); pg.addColorStop(.5, `rgba(210,240,255,${.65 * a})`); pg.addColorStop(1, 'rgba(80,170,255,0)'); ctx.fillStyle = pg; ctx.fillRect(cx - pw, cy - ph, pw * 2, ph);
  for (let i = 0; i < 8; i++) { const y = cy - ((t * .3 + i * 60) % Math.max(1, ph)); ctx.strokeStyle = `rgba(255,255,255,${.4 * a})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(cx, y, pw * .8, pw * .2, 0, 0, Math.PI); ctx.stroke(); }
  glow(cx, cy, 120 * sc, [120, 210, 255], .35 * a);
  NORM();
  // 泡泡
  ctx.strokeStyle = `rgba(220,245,255,${.7 * a})`; ctx.lineWidth = 1.5; for (let i = 0; i < 40; i++) { const x = hsh(i, 5) * W, y = H - ((t * (.1 + hsh(i, 6) * .2) + hsh(i, 7) * H) % H), r = 3 + hsh(i, 8) * 8; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); }
  // 金魚群（沿螺旋游，頭朝切線方向）
  const n = fxQ === 2 ? 18 : 11, gk = goldKoi();
  for (let i = 0; i < n; i++) {
    const u = hsh(i, 9), th = i / n * TAU * 3 + spin * (1.2 + u * .5), rr = (Rmax * .15 + Rmax * .55 * u) * Math.min(1, e * 2.5);
    let x = cx + Math.cos(th) * rr, y = cy + Math.sin(th) * rr * .42 - (1 - u) * H * .1, s = Math.min(W, H) / 1600 * (1 + (1 - u) * .8), rot = Math.atan2(Math.cos(th) * .42, -Math.sin(th));
    if (burst > 0) { const d = 1 + burst * 3; x = cx + (x - cx) * d; y = cy + (y - cy) * d - burst * 80; s *= 1 + burst * 2.5; }
    ADD(); glow(x, y, 120 * s * 1.6, [255, 170, 60], .3 * a * (1 - burst)); NORM();
    drawKoiBent(x, y, rot, s, t * .025 + i, a * (1 - burst * .8), gk);
  }
  ctx.globalAlpha = 1;
  if (burst > 0) {
    if (!o.b) { o.b = 1; impactFrame(100, [160, 225, 255]); FX.shake = 40; FX.kick = .16; FX.chroma = .8; SFX.hit('tsunami'); for (let i = 0; i < 140; i++) { const an = rand() * TAU, v = 6 + rand() * 20; addP({ x: cx, y: cy, vx: Math.cos(an) * v, vy: Math.sin(an) * v - 4, g: .35, drag: .97, life: 55, max: 55, col: rand() < .7 ? [170, 230, 255] : [255, 200, 90], size: 4, trail: 2 }); } }
    ADD(); for (let i = 0; i < 3; i++) ringE(cx, cy, burst * Math.max(W, H) * (.5 + i * .3), .5, 26 * (1 - burst) + 2, `rgba(190,235,255,${1 - burst})`); NORM();
  }
} });

// ============================================================
// 7. 血月降臨：巨大血月從地平線升起、天空染紅、蝙蝠群飛過、天上滴下血，最後月亮睜開一隻眼
// ============================================================
function bloodMoon(R) {
  const key = 'bmoon' + Math.round(R / 20); if (SPR[key]) return SPR[key];
  const N = Math.ceil(R * 2.4), c = makeCanvas(N, N), g = c.getContext('2d'), m = N / 2;
  const gr = g.createRadialGradient(m - R * .3, m - R * .3, R * .1, m, m, R); gr.addColorStop(0, '#ff6a50'); gr.addColorStop(.6, '#b8100a'); gr.addColorStop(1, '#3a0002');
  g.fillStyle = gr; g.beginPath(); g.arc(m, m, R, 0, TAU); g.fill();
  g.save(); g.beginPath(); g.arc(m, m, R, 0, TAU); g.clip(); PRNG = 5;
  for (let i = 0; i < 34; i++) { const x = m + (prnd() - .5) * R * 2, y = m + (prnd() - .5) * R * 2, r = R * (.03 + prnd() * .12); g.fillStyle = 'rgba(60,0,0,.35)'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,120,100,.25)'; g.lineWidth = 2; g.beginPath(); g.arc(x - 1, y - 1, r, 3.5, 5.8); g.stroke(); }
  g.restore();
  // 往下流的血
  g.fillStyle = '#7a0004'; for (let i = 0; i < 9; i++) { const an = Math.PI * (.2 + i * .07), x = m + Math.cos(an) * R * .98, y = m + Math.sin(an) * R * .98, l = R * (.1 + prnd() * .4); g.beginPath(); g.moveTo(x - 6, y - 4); g.lineTo(x - 3, y + l); g.arc(x, y + l, 5, Math.PI, 0, true); g.lineTo(x + 6, y - 4); g.fill(); }
  return SPR[key] = c;
}
function bat(x, y, s, flap, a) {
  ctx.fillStyle = `rgba(10,0,0,${a})`; const w = Math.sin(flap) * .8;
  ctx.beginPath(); ctx.moveTo(x, y); for (const sd of [-1, 1]) { ctx.moveTo(x, y); ctx.quadraticCurveTo(x + sd * s * .5, y - s * (.5 + w * .6), x + sd * s * 1.1, y - s * w * .5); ctx.quadraticCurveTo(x + sd * s * .8, y + s * .1, x + sd * s * .6, y + s * .05); ctx.quadraticCurveTo(x + sd * s * .4, y + s * .2, x, y + s * .15); }
  ctx.fill(); ctx.beginPath(); ctx.ellipse(x, y + s * .05, s * .14, s * .22, 0, 0, TAU); ctx.fill();
}
setMove('血月降臨', { name: '血月降臨', snd: 'bloodmoon', cat: '恐', draw(e, o, q, sc) {
  const t = clock(), a = e > .9 ? (1 - e) / .1 : 1, R = Math.min(W, H) * .27, rise = smooth(Math.min(1, e / .45));
  const sk = ctx.createLinearGradient(0, 0, 0, H); sk.addColorStop(0, `rgba(90,0,4,${.8 * a * rise})`); sk.addColorStop(1, `rgba(20,0,0,${.6 * a})`); ctx.fillStyle = sk; ctx.fillRect(0, 0, W, H);
  FX.tint = { c: '#ff7070', a: .45 * a };
  const mx = W / 2, my = lerp(H + R, H * .3, rise);
  ADD(); glow(mx, my, R * 3, [255, 30, 20], .7 * a); NORM();
  const im = bloodMoon(R), s = im.width / 2; ctx.globalAlpha = a; ctx.drawImage(im, mx - s, my - s); ctx.globalAlpha = 1;
  // 月亮睜眼
  if (e > .45) {
    const op = smooth(SW(e, .45, .58)), ew = R * .78, eh = R * .3 * op;
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); impactFrame(130, [255, 20, 20]); FX.shake = 40; FX.kick = .16; SFX.heartbeat(); setTimeout(() => SFX.heartbeat(), 380); FX.chroma = 1; }
    ctx.fillStyle = `rgba(20,0,0,${a})`; ctx.beginPath(); ctx.moveTo(mx - ew * 1.08, my); ctx.quadraticCurveTo(mx, my - eh * 2.3, mx + ew * 1.08, my); ctx.quadraticCurveTo(mx, my + eh * 2.3, mx - ew * 1.08, my); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.moveTo(mx - ew, my); ctx.quadraticCurveTo(mx, my - eh * 2, mx + ew, my); ctx.quadraticCurveTo(mx, my + eh * 2, mx - ew, my); ctx.clip();
    const ig = ctx.createRadialGradient(mx, my, 0, mx, my, R * .4); ig.addColorStop(0, '#fff2a0'); ig.addColorStop(.5, '#ffb020'); ig.addColorStop(1, '#a02000'); ctx.fillStyle = ig; ctx.fillRect(mx - ew, my - R, ew * 2, R * 2);
    const look = Math.sin(t * .004) * R * .12; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(mx + look, my, R * .06, R * .3, 0, 0, TAU); ctx.fill();
    ctx.restore();
    ADD(); glow(mx, my, R * .9, [255, 150, 40], .5 * a * op); NORM();
  }
  // 蝙蝠群
  if (!o.bats) { o.bats = []; for (let i = 0; i < (fxQ === 2 ? 34 : 20); i++) o.bats.push({ y: H * (.1 + rand() * .55), sp: .6 + rand() * .8, s: 14 + rand() * 30, ph: rand() * 7, d: rand() * .3, dir: rand() < .5 ? 1 : -1 }); }
  for (const B of o.bats) { const k = (e - B.d) * B.sp * 1.6; if (k < 0 || k > 1.2) continue; const x = B.dir > 0 ? lerp(-60, W + 60, k) : lerp(W + 60, -60, k); bat(x, B.y + Math.sin(k * 9 + B.ph) * 30, B.s * Math.min(W, H) / 800, t * .03 + B.ph, a); }
  // 天上滴血
  ctx.fillStyle = `rgba(120,0,6,${.95 * a})`;
  for (let i = 0; i < 16; i++) { const x = hsh(i, 31) * W, l = H * (.08 + hsh(i, 32) * .35) * smooth(clamp((e - hsh(i, 33) * .3) / .4, 0, 1)), w = 4 + hsh(i, 34) * 8; if (l <= 0) continue; ctx.beginPath(); ctx.moveTo(x - w, 0); ctx.lineTo(x - w * .4, l); ctx.arc(x, l, w * .9, Math.PI, 0, true); ctx.lineTo(x + w, 0); ctx.fill(); }
  if (e > .75 && !o.c) { o.c = 1; FX.flash = .5; FX.flashRGB = [255, 40, 30]; FX.shake = 30; SFX.hit('bell'); }
} });

// ============================================================
// 8. 萬發齊放：地平線一整排同時升空 → 第一波滿天齊爆 → 第二波巨大花火 → 金色垂柳花火簾幕從天而降
// ============================================================
setMove('萬發齊放', { name: '萬發齊放', snd: 'barrage', cat: '華', draw(e, o, q, sc) {
  const t = clock(), a = e > .92 ? (1 - e) / .08 : 1, n = fxQ === 2 ? 26 : 16;
  ctx.fillStyle = `rgba(0,0,14,${.6 * Math.min(1, e * 6) * a})`; ctx.fillRect(0, 0, W, H);
  ADD();
  const cols = ['255,90,110', '120,200,255', '255,210,90', '160,255,170', '255,140,230', '255,255,230'];
  // 第一波：一整排升空
  for (let i = 0; i < n; i++) {
    const x = W * (i + .5) / n, ty = H * (.12 + hsh(i, 1) * .35), lu = clamp(e / .22, 0, 1);
    if (lu < 1) { const y = lerp(H + 10, ty, easeOut3(lu)); ctx.strokeStyle = `rgba(255,220,160,.7)`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(i) * 4, y + 90); ctx.stroke(); glow(x, y, 16, [255, 230, 180], 1); }
    else fastBurst(x, ty, Math.min(W, H) * (.1 + hsh(i, 2) * .08), clamp((e - .22) / .4, 0, 1), cols[i % 6], 30, i);
  }
  if (e > .22 && !o.a) { o.a = 1; FX.shake = 24; FX.kick = .1; FX.flash = .3; FX.flashRGB = [255, 230, 200]; }
  // 第二波：五發巨型
  for (let i = 0; i < 5; i++) { const u = clamp((e - .42 - i * .03) / .45, 0, 1); if (u <= 0) continue; megaBurst(W * (.12 + i * .19), H * (.2 + (i % 2) * .15), Math.max(W, H) * .3, u, [[255, 200 - i * 20, 90 + i * 30], [255, 255, 230]], 56, 40 + i); }
  if (e > .42 && !o.b) { o.b = 1; SFX.hit(this && this.snd); impactFrame(90, [255, 230, 180]); FX.shake = 40; FX.kick = .16; FX.chroma = .7; }
  // 第三波：金色垂柳簾幕
  if (e > .62) {
    const u = SW(e, .62, 1);
    for (let i = 0; i < 46; i++) {
      const x0 = W * hsh(i, 50), y0 = H * (.05 + hsh(i, 51) * .15), len = H * (.35 + hsh(i, 52) * .45) * easeOut3(Math.min(1, u * 1.6)), sw2 = (hsh(i, 53) - .5) * 60;
      const g = ctx.createLinearGradient(x0, y0, x0 + sw2, y0 + len); g.addColorStop(0, 'rgba(255,240,180,0)'); g.addColorStop(.7, `rgba(255,200,90,${.8 * (1 - u * .5)})`); g.addColorStop(1, `rgba(255,250,220,${1 - u * .4})`);
      ctx.strokeStyle = g; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x0 + sw2 * .2, y0 + len * .3, x0 + sw2, y0 + len); ctx.stroke(); glow(x0 + sw2, y0 + len, 10, [255, 230, 150], 1 - u * .5);
    }
    if (!o.c) { o.c = 1; FX.shake = 30; SFX.hit('goldrain'); }
  }
  NORM();
  FX.bloomBoost = Math.max(FX.bloomBoost || 0, .7);
} });

// ============================================================
// 9. 天空極光：星空下三層極光簾幕（細密光束）飄動變色，最後整片極光捲成漩渦灌進棋子
// ============================================================
function auroraStrip(top, bot) {
  const key = 'aur' + top + bot; if (SPR[key]) return SPR[key];
  const c = makeCanvas(4, 256), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, `rgba(${top},0)`); gr.addColorStop(.55, `rgba(${top},.55)`); gr.addColorStop(.88, `rgba(${bot},.95)`); gr.addColorStop(1, `rgba(${bot},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256); return SPR[key] = c;
}
setMove('天空極光', { name: '天空極光', snd: 'aurora', cat: '華', draw(e, o, q, sc) {
  const t = clock(), a = e > .9 ? (1 - e) / .1 : 1, fall = smooth(SW(e, .6, .85));
  ctx.fillStyle = `rgba(0,6,24,${.7 * Math.min(1, e * 5) * a})`; ctx.fillRect(0, 0, W, H);
  ADD();
  for (let i = 0; i < 90; i++) glow(hsh(i, 1) * W, hsh(i, 2) * H * .7, 2 + hsh(i, 3) * 3, [220, 235, 255], a * (.4 + .6 * Math.abs(Math.sin(t * .003 + i))));
  const layers = [['170,80,255', '80,255,170', .12, 1], ['80,200,255', '150,255,120', .2, .8], ['255,90,200', '120,255,220', .07, .6]];
  const step = fxQ === 2 ? 4 : 7;
  layers.forEach(([top, bot, yb, amp], li) => {
    const strip = auroraStrip(top, bot), grow = smooth(Math.min(1, e * 2.5 - li * .15));
    for (let x = 0; x < W; x += step) {
      const u = x / W, base = H * (yb + .06 * Math.sin(u * 2.3 + t * .0012 + li * 2) + .03 * Math.sin(u * 7.1 - t * .002 + li) + .012 * Math.sin(u * 31 + t * .004)), hh = H * .42 * amp * (.6 + .25 * Math.sin(u * 9 + t * .003 + li) + .15 * Math.sin(u * 47 - t * .006)) * grow;
      const al = (.35 + .65 * Math.abs(Math.sin(u * 37 + t * .004 + li * 3))) * a * (1 - fall);
      if (al < .03) continue;
      ctx.globalAlpha = al; ctx.drawImage(strip, x, base, step + 1, hh);
    }
  });
  ctx.globalAlpha = 1;
  // 捲成漩渦灌進棋子
  if (fall > 0) {
    for (let k = 0; k < 6; k++) {
      ctx.strokeStyle = `rgba(${['120,255,190', '170,120,255', '120,220,255'][k % 3]},${.75 * a})`; ctx.lineWidth = 16 * sc * (1 - fall * .5); ctx.lineCap = 'round';
      ctx.beginPath(); for (let s = 0; s <= 60; s++) { const u = s / 60, rr = (1 - u) * Math.max(W, H) * .7 * (1 - fall * .6) + 10, th = k / 6 * TAU + u * 7 + t * .004; const x = q.x + Math.cos(th) * rr, y = lerp(H * .15, q.y, Math.pow(u, .7 + fall)) + Math.sin(th) * rr * .25; s ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
    }
    glow(q.x, q.y, 300 * sc * fall, [150, 255, 210], fall * a);
  }
  if (e > .84) { const u = SW(e, .84, 1); if (!o.b) { o.b = 1; SFX.hit(this && this.snd); impactFrame(100, [170, 255, 220]); FX.shake = 36; FX.kick = .14; FX.flash = .45; FX.flashRGB = [180, 255, 230]; FX.chroma = .8; } for (let i = 0; i < 3; i++) ringE(q.x, q.y, u * Math.max(W, H) * (.5 + i * .3), .4, 18 * (1 - u) + 2, `rgba(160,255,220,${1 - u})`); rays(q.x, q.y, 40, 40, Math.max(W, H), .03, `rgba(180,255,230,${.6 * (1 - u)})`, u, 5); }
  NORM();
  FX.bloomBoost = Math.max(FX.bloomBoost || 0, .6);
} });

// ============================================================
// 10. 鯉躍龍門：夜晚大瀑布＋金紅龍門，立體錦鯉擺尾逆流、躍成弧線穿過龍門，金光中化成金龍升天
// ============================================================
function koi2() {
  if (SPR.koi2) return SPR.koi2;
  const Wk = 600, Hk = 220, c = makeCanvas(Wk, Hk), g = c.getContext('2d'), cy = Hk / 2;
  const body = () => { g.beginPath(); g.moveTo(560, cy); g.bezierCurveTo(550, cy - 70, 420, cy - 88, 300, cy - 70); g.bezierCurveTo(200, cy - 55, 150, cy - 24, 120, cy - 10); g.lineTo(120, cy + 10); g.bezierCurveTo(150, cy + 24, 200, cy + 55, 300, cy + 70); g.bezierCurveTo(420, cy + 88, 550, cy + 70, 560, cy); g.closePath(); };
  // 尾鰭、胸鰭（半透明、有鰭條）
  const fin = (path, col) => { g.save(); path(); g.fillStyle = col; g.fill(); g.clip(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5; for (let i = -300; i < 300; i += 7) { g.beginPath(); g.moveTo(130, cy); g.lineTo(i < 0 ? 0 : 0, cy + i); g.stroke(); } g.restore(); };
  fin(() => { g.beginPath(); g.moveTo(140, cy); g.bezierCurveTo(80, cy - 40, 30, cy - 110, 2, cy - 100); g.bezierCurveTo(40, cy - 40, 40, cy + 40, 2, cy + 100); g.bezierCurveTo(30, cy + 110, 80, cy + 40, 140, cy); }, 'rgba(255,200,170,.65)');
  g.save(); g.translate(430, cy + 55); g.rotate(.7); g.fillStyle = 'rgba(255,230,210,.6)'; g.beginPath(); g.ellipse(0, 30, 22, 50, 0, 0, TAU); g.fill(); g.restore();
  g.save(); g.translate(330, cy - 65); g.rotate(-.3); g.fillStyle = 'rgba(255,220,200,.55)'; g.beginPath(); g.moveTo(-60, 10); g.quadraticCurveTo(0, -60, 70, 10); g.fill(); g.restore();   // 背鰭
  // 身體：珍珠白立體漸層
  const bg = g.createLinearGradient(0, cy - 80, 0, cy + 80); bg.addColorStop(0, '#f4ece6'); bg.addColorStop(.45, '#ffffff'); bg.addColorStop(1, '#c8bcb4');
  body(); g.fillStyle = bg; g.fill();
  g.save(); body(); g.clip();
  // 緋紅斑紋（紅白錦鯉）
  g.fillStyle = '#e2361a'; for (const [x, y, rx, ry, r] of [[480, cy - 30, 60, 40, .3], [360, cy - 10, 70, 52, -.2], [250, cy - 30, 50, 32, .4], [520, cy + 10, 30, 22, 0]]) { g.beginPath(); g.ellipse(x, y, rx, ry, r, 0, TAU); g.fill(); }
  // 鱗片
  g.strokeStyle = 'rgba(120,40,30,.28)'; g.lineWidth = 1.4; for (let x = 140; x < 540; x += 15) for (let y = cy - 80; y < cy + 80; y += 13) { g.beginPath(); g.arc(x + ((y / 13) % 2) * 7, y, 8, -1.3, 1.3); g.stroke(); }
  // 立體陰影＋高光
  const sh = g.createLinearGradient(0, cy - 80, 0, cy + 80); sh.addColorStop(0, 'rgba(255,255,255,.35)'); sh.addColorStop(.35, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(40,20,20,.45)'); g.fillStyle = sh; g.fillRect(0, 0, Wk, Hk);
  g.restore();
  g.fillStyle = '#120808'; g.beginPath(); g.arc(528, cy - 18, 7, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(530, cy - 20, 2.5, 0, TAU); g.fill();
  g.strokeStyle = '#d8b090'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(556, cy + 12); g.quadraticCurveTo(585, cy + 30, 590, cy + 60); g.stroke(); g.beginPath(); g.moveTo(552, cy + 16); g.quadraticCurveTo(570, cy + 40, 568, cy + 66); g.stroke();
  return SPR.koi2 = c;
}
function goldKoi() { if (SPR.goldKoi) return SPR.goldKoi; const k = koi2(), c = makeCanvas(k.width, k.height), g = c.getContext('2d'); g.drawImage(k, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = '#ffa030'; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'destination-in'; g.drawImage(k, 0, 0); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .25; g.drawImage(c, 0, 0); return SPR.goldKoi = c; }
// 依脊椎曲線把錦鯉切片畫出來（會擺尾）
function drawKoiBent(x, y, ang, s, phase, a, im = koi2()) {
  const N = 20, sw = im.width / N;
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.globalAlpha = a;
  for (let i = 0; i < N; i++) {
    const u = i / N, bend = Math.sin(phase - u * 3) * (1 - u) * (1 - u) * 60 * s, slope = Math.cos(phase - u * 3) * (1 - u) * .5;
    ctx.save(); ctx.translate((i * sw - im.width / 2) * s, bend); ctx.rotate(slope * .6); ctx.drawImage(im, i * sw, 0, sw + 1, im.height, 0, -im.height / 2 * s, (sw + 1) * s, im.height * s); ctx.restore();
  }
  ctx.restore(); ctx.globalAlpha = 1;
}
function dragonGate(x, y, s, a) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.globalAlpha = a;
  const red = ctx.createLinearGradient(0, -120, 0, 200); red.addColorStop(0, '#ff5a3a'); red.addColorStop(1, '#8a1008');
  ctx.fillStyle = red; ctx.fillRect(-150, -70, 26, 270); ctx.fillRect(124, -70, 26, 270);   // 柱
  for (const yy of [-90, -40]) { ctx.fillStyle = '#2a0a06'; ctx.beginPath(); ctx.moveTo(-200, yy); ctx.quadraticCurveTo(0, yy - 26, 200, yy); ctx.lineTo(186, yy + 16); ctx.quadraticCurveTo(0, yy - 6, -186, yy + 16); ctx.fill(); ctx.fillStyle = '#d8a840'; ctx.fillRect(-170, yy + 14, 340, 8); }   // 雙重屋簷
  const gb = ctx.createLinearGradient(0, -30, 0, 30); gb.addColorStop(0, '#fff0a8'); gb.addColorStop(1, '#b07818'); ctx.fillStyle = gb; ctx.fillRect(-50, -26, 100, 56); ctx.strokeStyle = '#5a2a08'; ctx.lineWidth = 4; ctx.strokeRect(-50, -26, 100, 56);
  ctx.font = `bold 38px ${SEAL_FONT}`; ctx.fillStyle = '#5a1008'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('龍門', 0, 3);
  ctx.restore(); ctx.globalAlpha = 1;
}
setMove('鯉躍龍門', { name: '鯉躍龍門', snd: 'koi', cat: '華', draw(e, o, q, sc) {
  const t = clock(), a = e > .9 ? (1 - e) / .1 : 1, gs = Math.min(W, H) / 560, gx = W / 2, gy = H * .3;
  ctx.fillStyle = `rgba(0,10,30,${.66 * Math.min(1, e * 6) * a})`; ctx.fillRect(0, 0, W, H);
  // 大瀑布：一條條水流＋霧
  const fx0 = W * .22, fw = W * .56;
  const wf = ctx.createLinearGradient(fx0, 0, fx0 + fw, 0); wf.addColorStop(0, 'rgba(40,110,200,0)'); wf.addColorStop(.2, `rgba(90,170,240,${.35 * a})`); wf.addColorStop(.5, `rgba(160,215,255,${.45 * a})`); wf.addColorStop(.8, `rgba(90,170,240,${.35 * a})`); wf.addColorStop(1, 'rgba(40,110,200,0)');
  ctx.fillStyle = wf; ctx.fillRect(fx0, gy, fw, H - gy);
  ADD(); ctx.lineCap = 'round';
  for (let i = 0; i < 70; i++) { const x = fx0 + fw * hsh(i, 1), sp = .5 + hsh(i, 2), y = gy + ((t * sp + hsh(i, 3) * H) % (H - gy)), l = 40 + hsh(i, 4) * 120; ctx.strokeStyle = `rgba(220,240,255,${(.25 + hsh(i, 5) * .4) * a})`; ctx.lineWidth = 1 + hsh(i, 6) * 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + l); ctx.stroke(); }
  for (let i = 0; i < 12; i++) glow(fx0 + fw * hsh(i, 7) + Math.sin(t * .002 + i) * 20, H - 20, 140, [190, 225, 255], .35 * a);
  NORM();
  dragonGate(gx, gy, gs, a);
  const jump = .62;
  if (e < jump) {
    // 錦鯉：先在瀑布底逆流擺尾，然後拋物線躍起穿門
    const k = smooth(SW(e, .12, jump)), sx = W * .5, sy = H * .9, x = lerp(sx, gx, k) + Math.sin(k * Math.PI) * W * .12, y = lerp(sy, gy + 60 * gs, k) - Math.sin(k * Math.PI) * H * .1;
    const dx = (gx - sx) + Math.cos(k * Math.PI) * W * .12 * Math.PI, dy = (gy - sy) - Math.cos(k * Math.PI) * H * .1 * Math.PI, ang = Math.atan2(dy, dx);
    const s = Math.min(W, H) / 1100 * (1.3 - k * .35);
    ADD(); glow(x, y, 200 * s * 2, [255, 170, 110], .45 * a); NORM();
    drawKoiBent(x, y, e < .12 ? -Math.PI / 2 : ang, s, t * .02, a);
    if (rand() < .9) for (let i = 0; i < 3; i++) addP({ x: x + (rand() - .5) * 60, y: y + 40, vx: (rand() - .5) * 6, vy: 2 + rand() * 4, g: .3, drag: .97, life: 30, max: 30, col: [210, 235, 255], size: 3, trail: 1.5 });
    if (e > .1 && !o.sp) { o.sp = 1; FX.shake = 14; for (let i = 0; i < 40; i++) addP({ x: sx + (rand() - .5) * 120, y: sy, vx: (rand() - .5) * 10, vy: -6 - rand() * 12, g: .4, drag: .98, life: 40, max: 40, col: [210, 235, 255], size: 4, trail: 1.5 }); }
  } else {
    // 穿門化龍：金光爆、金龍從門後衝上天
    const u = SW(e, jump, 1);
    if (!o.b) { o.b = 1; FX.flash = .65; FX.flashRGB = [255, 235, 170]; FX.shake = 40; FX.kick = .16; FX.chroma = .8; SFX.hit('dragon'); for (let i = 0; i < 100; i++) { const an = rand() * TAU, v = 5 + rand() * 16; addP({ x: gx, y: gy, vx: Math.cos(an) * v, vy: Math.sin(an) * v, g: .12, drag: .96, life: 50, max: 50, col: [255, 215, 120], size: 3.5, trail: 2 }); } }
    ADD(); glow(gx, gy, Math.max(W, H) * .55 * (1 - u * .4), [255, 215, 120], 1 - u * .6); rays(gx, gy, 50, 60, Math.max(W, H), .028, `rgba(255,225,150,${.6 * (1 - u)})`, u, 9); NORM();
    const im = IMG.dragon; if (im) {
      const h = H * 1.15, w = h * im.width / im.height, y = lerp(H * .5, -H * .12, smooth(u));
      ADD(); ctx.globalAlpha = .5 * (1 - SW(u, .75, 1)); ctx.drawImage(im, gx - w / 2 - 8, y - 8, w + 16, h + 16); NORM();   // 金色光暈描邊
      ctx.globalAlpha = Math.min(1, u * 3) * (1 - SW(u, .75, 1)); ctx.drawImage(im, gx - w / 2, y, w, h);
      ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = 'rgba(255,200,80,.35)'; ctx.fillRect(gx - w / 2, y, w, h); NORM(); ctx.globalAlpha = 1;
    }
    // 金雲
    for (let i = 0; i < 6; i++) { const x = W * (.1 + i * .16), y = H * (.75 + Math.sin(i) * .08) - u * 60; ctx.globalAlpha = .6 * (1 - u * .5) * a; ctx.fillStyle = '#ffd27a'; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(x + k * 34 - 50, y - (k % 2) * 16, 34, 0, TAU); ctx.fill(); } }
    ctx.globalAlpha = 1;
    if (u > .25 && u < .55) { ctx.globalAlpha = SW(u, .25, .32) * (1 - SW(u, .48, .55)); text('登龍', W / 2, H * .55, Math.min(170, W * .12), '#fff0c0', { lw: 14, stroke: 'rgba(120,40,0,.95)' }); ctx.globalAlpha = 1; }
  }
} });
