// ============================================================
//  落子奧義 第四批：依使用者回饋重做／升級 10 招
//   重做：隕石墜落、地裂熔光、八咫神鏡、鯉躍龍門
//   換成新招：金魚光環→金魚大漩渦、金色時雨→黃金流星暴雨、冰室風鈴→絕對零度、
//             鳳凰金羽→天照金翼、櫻花爆散→千本櫻吹雪、三連打上→昇龍連發花火
// ============================================================
// 共用的畫面快照（重複使用同一張畫布，不會每次都配置新的大圖而卡頓）
const SNAPS = {};
function grabSnap(key) { let c = SNAPS[key]; if (!c || c.width !== cv.width || c.height !== cv.height) c = SNAPS[key] = makeCanvas(cv.width, cv.height); const g = c.getContext('2d'); g.globalCompositeOperation = 'copy'; g.drawImage(cv, 0, 0); g.globalCompositeOperation = 'source-over'; return c; }
function swapMove(oldName, def) { const i = MOVE_FX.findIndex(m => m.name === oldName); if (i >= 0) MOVE_FX[i] = def; else MOVE_FX.push(def); }

// ---------- 畫面碎裂：把目前整個畫面切成三角碎片，往鏡頭方向飛散 ----------
function shatterScreen(cx, cy) {
  const w = cv.width, h = cv.height, snap = grabSnap('shatter');
  const pts = [], cols = 5, rows = 4;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const ed = i === 0 || j === 0 || i === cols || j === rows; pts.push([i / cols * w + (ed ? 0 : (rand() - .5) * w / cols * .6), j / rows * h + (ed ? 0 : (rand() - .5) * h / rows * .6)]); }
  const tris = [], at = (i, j) => pts[j * (cols + 1) + i];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { tris.push([at(i, j), at(i + 1, j), at(i, j + 1)]); tris.push([at(i + 1, j + 1), at(i, j + 1), at(i + 1, j)]); }
  FX.shards = { snap, t0: clock(), tris: tris.map(tr => { const mx = (tr[0][0] + tr[1][0] + tr[2][0]) / 3, my = (tr[0][1] + tr[1][1] + tr[2][1]) / 3, dx = mx - cx * dpr, dy = my - cy * dpr, d = Math.hypot(dx, dy) + 1; return { tr, mx, my, vx: dx / d * (6 + rand() * 10) * dpr, vy: dy / d * (6 + rand() * 10) * dpr - 4 * dpr, vr: (rand() - .5) * .25, sc: .02 + rand() * .03 }; }) };
}
function drawShards(t) {
  const S2 = FX.shards; if (!S2) return; const e = (t - S2.t0) / 1000; if (e >= 1) { FX.shards = null; return; }
  const f = e * 60;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1; ctx.fillStyle = `rgba(0,0,0,${.85 * (1 - e)})`; ctx.fillRect(0, 0, cv.width, cv.height);
  for (const s of S2.tris) {
    const ox = s.vx * f, oy = s.vy * f + .5 * .5 * dpr * f * f * .3, rot = s.vr * f, sc = 1 + s.sc * f;
    ctx.save(); ctx.translate(s.mx + ox, s.my + oy); ctx.rotate(rot); ctx.scale(sc, sc); ctx.translate(-s.mx, -s.my);
    ctx.beginPath(); ctx.moveTo(...s.tr[0]); ctx.lineTo(...s.tr[1]); ctx.lineTo(...s.tr[2]); ctx.closePath();
    ctx.globalAlpha = 1 - e * e; ctx.save(); ctx.clip(); { const xs = s.tr.map(p => p[0]), ys = s.tr.map(p => p[1]), bx = Math.max(0, Math.min(...xs) | 0), by = Math.max(0, Math.min(...ys) | 0), bw = Math.min(S2.snap.width - bx, (Math.max(...xs) | 0) - bx + 2), bh = Math.min(S2.snap.height - by, (Math.max(...ys) | 0) - by + 2); if (bw > 0 && bh > 0) ctx.drawImage(S2.snap, bx, by, bw, bh, bx, by, bw, bh); } ctx.restore();
    ctx.strokeStyle = 'rgba(220,240,255,.9)'; ctx.lineWidth = 2 * dpr; ctx.stroke(); ctx.restore();
  }
  ctx.restore(); ctx.globalAlpha = 1;
}

// ---------- 隕石墜落（重做） ----------
function rockSprite() {
  if (SPR.rock) return SPR.rock;
  const N = 256, c = makeCanvas(N, N), g = c.getContext('2d'); PRNG = 9;
  g.beginPath(); for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI * 2, r = N * (.38 + prnd() * .1); i ? g.lineTo(N / 2 + Math.cos(a) * r, N / 2 + Math.sin(a) * r) : g.moveTo(N / 2 + Math.cos(a) * r, N / 2 + Math.sin(a) * r); } g.closePath();
  const gr = g.createRadialGradient(N * .62, N * .62, N * .05, N / 2, N / 2, N * .48); gr.addColorStop(0, '#ffe8a0'); gr.addColorStop(.25, '#ff8a20'); gr.addColorStop(.5, '#6a2a10'); gr.addColorStop(1, '#1a0a06');
  g.fillStyle = gr; g.fill(); g.save(); g.clip();
  for (let i = 0; i < 26; i++) { const x = prnd() * N, y = prnd() * N, r = N * (.02 + prnd() * .06); g.fillStyle = `rgba(0,0,0,${.2 + prnd() * .3})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,140,40,.5)'; g.lineWidth = 2; g.stroke(); }
  g.restore(); return SPR.rock = c;
}
swapMove('隕石墜落', { name: '隕石墜落', snd: 'meteor', cat: '爆', draw(e, o, q, sc) {
  const hitE = .4;
  if (e < hitE) {
    const k = easeIn3(e / hitE), sx = W * 1.25, sy = -H * .35, x = lerp(sx, q.x, k), y = lerp(sy, q.y - 20 * sc, k), R = Math.min(W, H) * .11 * (1.8 - k * .8);
    // 天空燒紅＋落點陰影越來越大
    ctx.fillStyle = `rgba(120,20,0,${.45 * k})`; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = `rgba(0,0,0,${.6 * k})`; ctx.beginPath(); ctx.ellipse(q.x, q.y, R * 1.8 * k, R * .6 * k, 0, 0, 7); ctx.fill();
    // 電漿尾巴（多層）
    ADD();
    const dx = sx - x, dy = sy - y, dl = Math.hypot(dx, dy), nx = dx / dl, ny = dy / dl;
    for (let l = 0; l < 3; l++) { const len = Math.min(dl, H * (1.2 - l * .3)), wd = R * (1.3 - l * .35); const gr = ctx.createLinearGradient(x, y, x + nx * len, y + ny * len); gr.addColorStop(0, ['rgba(255,240,200,.95)', 'rgba(255,150,40,.8)', 'rgba(255,60,10,.6)'][l]); gr.addColorStop(1, 'rgba(255,60,0,0)'); ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(x - ny * wd, y + nx * wd); ctx.lineTo(x + nx * len, y + ny * len); ctx.lineTo(x + ny * wd, y - nx * wd); ctx.closePath(); ctx.fill(); }
    glow(x, y, R * 2.4, [255, 140, 40], .9); NORM();
    const rk = rockSprite(); ctx.save(); ctx.translate(x, y); ctx.rotate(e * 10); ctx.drawImage(rk, -R, -R, R * 2, R * 2); ctx.restore();
    for (let i = 0; i < 3; i++) addP({ x: x + (rand() - .5) * R, y: y + (rand() - .5) * R, vx: nx * (4 + rand() * 6) + (rand() - .5) * 3, vy: ny * (4 + rand() * 6), g: .05, drag: .95, life: 30, max: 30, col: [255, 160 + rand() * 80 | 0, 60], size: 3, trail: 4 });
    FX.shake = Math.max(FX.shake, 6 * k);
  } else {
    const u = SW(e, hitE, 1);
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); impactFrame(160, [255, 200, 120]); FX.shake = 50; FX.kick = .2; FX.flash = .35; FX.flashRGB = [255, 220, 160]; screenCrack(q.x, q.y); explosion(q.x, q.y, 2.2); for (let i = 0; i < 26; i++) addSp({ img: rockSprite(), x: q.x, y: q.y, vx: (rand() - .5) * 26, vy: -10 - rand() * 18, g: .7, drag: .99, life: 60, s0: .1 + rand() * .12, s1: .08, rot: rand() * 7, vr: (rand() - .5) * .4, add: false }); }
    // 白熱圓頂＋地面衝擊環
    ADD();
    const dome = Math.max(W, H) * .38 * easeOut3(Math.min(1, u * 2.5));
    const dg = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, dome); dg.addColorStop(0, `rgba(255,250,220,${.85 * (1 - u)})`); dg.addColorStop(.4, `rgba(255,170,70,${.6 * (1 - u)})`); dg.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = dg; ctx.beginPath(); ctx.ellipse(q.x, q.y, dome, dome * .75, 0, Math.PI, 0); ctx.fill();
    for (let i = 0; i < 3; i++) ringE(q.x, q.y, u * Math.max(W, H) * (.6 + i * .3), .3, 26 * (1 - u) + 2, `rgba(255,${200 - i * 40},120,${1 - u})`);
    rays(q.x, q.y, 50, 40, Math.max(W, H) * (.4 + u), .025, `rgba(255,220,150,${.6 * (1 - u)})`, u, 11);
    NORM();
    // 塵雲
    if (!SPR.smokeDark) SPR.smokeDark = [0, 1, 2, 3].map(i => tinted(sprSmoke(i), '120,90,110'));
    if (u < .5 && rand() < .7) addSp({ img: SPR.smokeDark[(rand() * 4) | 0], x: q.x + (rand() - .5) * 300, y: q.y, vx: (rand() - .5) * 8, vy: -2 - rand() * 3, drag: .97, life: 60, s0: 1.5, s1: 4, a0: .5, add: false });
    if (u > .25 && !o.c) { o.c = 1; FX.shake = 30; SFX.hit('quake'); }
  }
} });

// ---------- 地裂熔光（重做：大地翻覆） ----------
swapMove('地裂熔光', { name: '地裂熔光', snd: 'quake', cat: '爆', draw(e, o, q, sc) {
  const a = e < .85 ? 1 : (1 - e) / .15, t = clock();
  cam.introRise = Math.sin(e * 70) * 22 * (1 - e) + (e < .9 ? Math.sin(e * Math.PI) * -20 : 0);
  cam.yawExtra = Math.sin(e * 40) * 3 * (1 - e);
  // 熱浪暗紅底＋脈動
  ctx.fillStyle = `rgba(${60 + Math.sin(t * .02) * 20 | 0},8,0,${.55 * a})`; ctx.fillRect(0, 0, W, H);
  if (!o.cr) {
    o.cr = []; for (let k = 0; k < 11; k++) { const pts = [[q.x, q.y]]; let x = q.x, y = q.y, ang = k / 11 * Math.PI * 2 + rand() * .3; for (let j = 0; j < 12; j++) { ang += (rand() - .5) * .6; const l = Math.max(W, H) * .06 * (.6 + rand()); x += Math.cos(ang) * l; y += Math.sin(ang) * l * .65; pts.push([x, y]); } o.cr.push(pts); }
    o.rocks = []; for (let i = 0; i < 14; i++) o.rocks.push({ x: rand() * W, y: -100 - rand() * 400, v: 8 + rand() * 10, s: .1 + rand() * .2, r: rand() * 7 });
  }
  const grow = Math.min(1, e * 3.5);
  // 裂縫（寬、深、熔岩）
  for (const pts of o.cr) {
    const n = Math.max(2, Math.floor(pts.length * grow));
    const path = () => { ctx.beginPath(); pts.slice(0, n).forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); };
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    path(); ctx.strokeStyle = `rgba(0,0,0,${.9 * a})`; ctx.lineWidth = 30 * sc; ctx.stroke();
    ADD(); path(); ctx.strokeStyle = `rgba(255,70,0,${.5 * a})`; ctx.lineWidth = 46 * sc; ctx.stroke();
    path(); ctx.strokeStyle = `rgba(255,150,30,${.95 * a})`; ctx.lineWidth = 14 * sc; ctx.stroke();
    path(); ctx.strokeStyle = `rgba(255,250,210,${a})`; ctx.lineWidth = 4 * sc; ctx.stroke(); NORM();
  }
  // 岩漿噴泉（粒子＋光柱）
  if (e > .15 && e < .85) for (let k = 0; k < o.cr.length; k += 2) {
    const pt = o.cr[k][Math.min(o.cr[k].length - 1, 5)], hh = Math.sin(SW(e, .15, .85) * Math.PI) * H * .65;
    ADD(); const g = ctx.createLinearGradient(0, pt[1], 0, pt[1] - hh); g.addColorStop(0, `rgba(255,240,180,${a})`); g.addColorStop(.3, `rgba(255,120,20,${a})`); g.addColorStop(1, 'rgba(180,20,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(pt[0] - 40 * sc, pt[1]); ctx.quadraticCurveTo(pt[0], pt[1] - hh * 1.15, pt[0] + 40 * sc, pt[1]); ctx.fill(); glow(pt[0], pt[1], 90 * sc, [255, 120, 30], .7 * a); NORM();
    for (let i = 0; i < 2; i++) addP({ x: pt[0], y: pt[1] - hh * .9, vx: (rand() - .5) * 12, vy: -3 - rand() * 6, g: .45, drag: .99, life: 45, max: 45, col: [255, 120 + rand() * 100 | 0, 30], size: 5, trail: 2 });
  }
  // 天上落石
  if (e > .25) for (const r of o.rocks) { r.y += r.v; r.r += .1; const s = r.s * Math.min(W, H) / 256 * 1.2; ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.r); ctx.drawImage(rockSprite(), -128 * s, -128 * s, 256 * s, 256 * s); ctx.restore(); }
  if (!o.b) { o.b = 1; SFX.hit(this && this.snd); FX.shake = 50; impactFrame(140, [255, 120, 30]); FX.kick = .16; screenCrack(q.x, q.y); }
  if (e > .55 && !o.c) { o.c = 1; explosion(q.x, q.y, 2); FX.shake = 40; impactFrame(100, [255, 160, 60]); SFX.hit('explode'); }
  if (e > .2 && e < .8) FX.shake = Math.max(FX.shake, 16);
  if (e > .96) { cam.introRise = 0; cam.yawExtra = 0; }
} });

// ---------- 八咫神鏡（重做：精緻銅鏡＋神光） ----------
function mirrorSprite() {
  if (SPR.mirror) return SPR.mirror;
  const N = 512, c = makeCanvas(N, N), g = c.getContext('2d'), R = N / 2;
  const rim = g.createRadialGradient(R * .7, R * .6, R * .1, R, R, R); rim.addColorStop(0, '#fff6d0'); rim.addColorStop(.5, '#d0a040'); rim.addColorStop(1, '#5a3408');
  g.fillStyle = rim; g.beginPath(); g.arc(R, R, R - 4, 0, 7); g.fill();
  for (const [rr, lw, col] of [[.96, 6, '#3a2004'], [.86, 3, '#ffe9a0'], [.8, 2, '#5a3408'], [.6, 2, '#ffe9a0'], [.56, 2, '#5a3408'], [.2, 3, '#5a3408']]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.arc(R, R, R * rr, 0, 7); g.stroke(); }
  g.fillStyle = '#7a5010'; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; g.save(); g.translate(R + Math.cos(a) * R * .7, R + Math.sin(a) * R * .7); g.rotate(a); g.beginPath(); g.moveTo(-8, -18); g.quadraticCurveTo(10, 0, -8, 18); g.quadraticCurveTo(0, 0, -8, -18); g.fill(); g.restore(); }   // 雲紋
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.save(); g.translate(R + Math.cos(a) * R * .9, R + Math.sin(a) * R * .9); g.fillStyle = '#ffe9a0'; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill(); g.restore(); }
  g.fillStyle = '#c89a40'; g.beginPath(); g.arc(R, R, R * .16, 0, 7); g.fill(); g.fillStyle = '#ffe9a0'; g.beginPath(); g.arc(R - 10, R - 10, R * .05, 0, 7); g.fill();
  g.font = `bold ${R * .14}px ${SEAL_FONT}`; g.fillStyle = '#5a3408'; g.textAlign = 'center'; g.textBaseline = 'middle'; '八咫鏡天照'.split('').forEach((ch, i) => { const a = -Math.PI / 2 + (i - 2) * .32; g.fillText(ch, R + Math.cos(a) * R * .68, R + Math.sin(a) * R * .68); });
  return SPR.mirror = c;
}
swapMove('八咫神鏡', { name: '八咫神鏡', snd: 'mirror', cat: '華', draw(e, o, q, sc) {
  const a = e < .1 ? e / .1 : e > .88 ? (1 - e) / .12 : 1, mr = Math.min(W, H) * .22, mx = W / 2, my = lerp(-mr * 1.2, H * .3, easeOutBack(Math.min(1, e * 2.6)));
  ctx.fillStyle = `rgba(6,4,0,${.62 * a})`; ctx.fillRect(0, 0, W, H);
  // 紅白繩＋流蘇
  ctx.strokeStyle = `rgba(230,40,40,${a})`; ctx.lineWidth = 6; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(mx + s * mr * .5, my - mr * .85); ctx.quadraticCurveTo(mx + s * mr * .2, my - mr * 1.6, mx + s * mr * .1, -10); ctx.stroke(); }
  ADD(); glow(mx, my, mr * 2.2, [255, 220, 140], .55 * a); NORM();
  ctx.save(); ctx.translate(mx, my); ctx.rotate(Math.sin(e * 6) * .06); ctx.globalAlpha = a; const im = mirrorSprite(); ctx.drawImage(im, -mr, -mr, mr * 2, mr * 2);
  ADD(); ctx.globalAlpha = a * (.4 + .4 * Math.sin(e * 20)); ctx.drawImage(SPR.spec || glowSprite('255,255,255'), -mr * .6, -mr * .7, mr * .9, mr * .6); NORM(); ctx.restore(); ctx.globalAlpha = 1;
  if (e > .3) {
    const sw = SW(e, .3, .8), ang = lerp(.35, Math.PI - .35, easeInOut(sw));
    ADD();
    for (let b = -1; b <= 1; b++) {   // 三道神光
      ctx.save(); ctx.translate(mx, my); ctx.rotate(ang + b * .35);
      const L = Math.max(W, H) * 1.4, bg = ctx.createLinearGradient(0, 0, L, 0); bg.addColorStop(0, `rgba(255,250,225,${a * (b ? .55 : 1)})`); bg.addColorStop(1, 'rgba(255,230,160,0)');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(0, -mr * .35); ctx.lineTo(L, -mr * (b ? 1 : 1.8)); ctx.lineTo(L, mr * (b ? 1 : 1.8)); ctx.lineTo(0, mr * .35); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    // 光中的塵埃
    for (let i = 0; i < 40; i++) { const d = hsh(i, 1) * Math.max(W, H), off = (hsh(i, 2) - .5) * mr * 1.4; glow(mx + Math.cos(ang) * d - Math.sin(ang) * off, my + Math.sin(ang) * d + Math.cos(ang) * off, 4 + hsh(i, 3) * 4, [255, 250, 220], a * (.5 + .5 * Math.sin(e * 30 + i))); }
    // 鏡頭光暈
    for (const [k, r, col] of [[.3, 60, [255, 200, 120]], [.55, 30, [180, 220, 255]], [.8, 90, [255, 160, 200]]]) glow(lerp(mx, W - mx + Math.cos(ang) * 300, k), lerp(my, H - my, k), r, col, .35 * a);
    NORM();
    FX.bloomBoost = Math.max(FX.bloomBoost || 0, 1.1);
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); impactFrame(90, [255, 250, 220]); FX.shake = 22; FX.kick = .08; }
  }
  if (e > .8 && !o.c) { o.c = 1; FX.flash = .6; FX.flashRGB = [255, 250, 230]; FX.shake = 26; }
} });

// ---------- 鯉躍龍門（重做：錦鯉衝門化龍） ----------
function koiSprite() {
  if (SPR.koi) return SPR.koi;
  const c = makeCanvas(420, 160), g = c.getContext('2d');
  g.save(); g.translate(250, 80);
  const body = g.createLinearGradient(0, -50, 0, 50); body.addColorStop(0, '#fff8f0'); body.addColorStop(1, '#e8e0d8');
  g.fillStyle = body; g.beginPath(); g.moveTo(150, 0); g.bezierCurveTo(140, -55, 20, -62, -80, -30); g.lineTo(-150, -8); g.lineTo(-150, 8); g.lineTo(-80, 30); g.bezierCurveTo(20, 62, 140, 55, 150, 0); g.fill();
  g.fillStyle = '#e8401a'; for (const [x, y, rx, ry] of [[80, -18, 40, 24], [0, 10, 46, 26], [-70, -8, 30, 16]]) { g.beginPath(); g.ellipse(x, y, rx, ry, .2, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(120,60,40,.35)'; g.lineWidth = 1.5; for (let x = -100; x < 120; x += 16) for (let y = -30; y < 34; y += 14) { g.beginPath(); g.arc(x, y, 8, -1.2, 1.2); g.stroke(); }
  g.fillStyle = 'rgba(255,240,230,.8)'; g.beginPath(); g.moveTo(-150, 0); g.bezierCurveTo(-190, -60, -240, -70, -245, -40); g.bezierCurveTo(-220, -20, -220, 20, -245, 40); g.bezierCurveTo(-240, 70, -190, 60, -150, 0); g.fill();
  g.fillStyle = '#111'; g.beginPath(); g.arc(120, -10, 6, 0, 7); g.fill();
  g.strokeStyle = '#d0a080'; g.lineWidth = 3; g.beginPath(); g.moveTo(148, 6); g.quadraticCurveTo(170, 20, 175, 40); g.stroke();
  g.restore(); return SPR.koi = c;
}
swapMove('鯉躍龍門', { name: '鯉躍龍門', snd: 'koi', cat: '華', draw(e, o, q, sc) {
  const a = e < .08 ? e / .08 : e > .88 ? (1 - e) / .12 : 1;
  ctx.fillStyle = `rgba(0,10,30,${.55 * a})`; ctx.fillRect(0, 0, W, H);
  // 滿寬大瀑布
  const wg = ctx.createLinearGradient(0, 0, W, 0); wg.addColorStop(0, 'rgba(30,90,200,.15)'); wg.addColorStop(.3, 'rgba(90,170,255,.45)'); wg.addColorStop(.5, 'rgba(150,210,255,.55)'); wg.addColorStop(.7, 'rgba(90,170,255,.45)'); wg.addColorStop(1, 'rgba(30,90,200,.15)');
  ctx.globalAlpha = a; ctx.fillStyle = wg; ctx.fillRect(W * .15, 0, W * .7, H);
  ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 3; for (let i = 0; i < 60; i++) { const x = W * (.15 + hsh(i, 1) * .7), y = ((e * 4 + hsh(i, 2)) % 1) * H * 1.2 - 100; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 90); ctx.stroke(); }
  toriiShape(W / 2, H * .2, Math.min(W, H) / 150, '#d02a1a', a);
  ctx.globalAlpha = 1;
  // 底部水花
  ADD(); glow(W / 2, H, W * .4, [170, 220, 255], .6 * a); NORM();
  if (rand() < .9) for (let i = 0; i < 3; i++) addP({ x: W * (.2 + rand() * .6), y: H, vx: (rand() - .5) * 8, vy: -6 - rand() * 8, g: .35, drag: .98, life: 40, max: 40, col: [220, 240, 255], size: 4, trail: 1.5 });
  const jumpE = .62;
  if (e < jumpE) { // 錦鯉逆流衝上
    const k = easeInOut(e / jumpE), y = lerp(H * .95, H * .15, k), s = Math.min(W, H) / 420 * 1.05, im = koiSprite();
    ADD(); glow(W / 2, y, 200 * s, [255, 150, 80], .55); NORM();
    ctx.save(); ctx.shadowColor = 'rgba(255,120,40,.9)'; ctx.shadowBlur = 30; ctx.translate(W / 2 + Math.sin(e * 25) * 30, y); ctx.rotate(-Math.PI / 2 + Math.sin(e * 25) * .12); ctx.drawImage(im, -210 * s, -80 * s, 420 * s, 160 * s); ctx.restore();
    for (let i = 0; i < 2; i++) addP({ x: W / 2 + (rand() - .5) * 120, y: y + 120, vx: (rand() - .5) * 10, vy: 2 + rand() * 4, g: .3, drag: .97, life: 30, max: 30, col: [230, 245, 255], size: 3, trail: 1.5 });
  } else { // 穿過龍門化龍
    const u = SW(e, jumpE, 1);
    if (!o.b) { o.b = 1; impactFrame(110, [255, 230, 150]); FX.shake = 36; FX.kick = .14; FX.flash = .55; FX.flashRGB = [255, 240, 200]; SFX.hit('dragon'); }
    ADD(); glow(W / 2, H * .2, Math.max(W, H) * .6 * u, [255, 220, 120], 1 - u); rays(W / 2, H * .2, 44, 40, Math.max(W, H) * (.3 + u), .03, `rgba(255,230,150,${.7 * (1 - u)})`, u, 8); NORM();
    const im = IMG.dragon; if (im) { const h = H * 1.05, w = h * im.width / im.height; ctx.globalAlpha = Math.min(1, u * 3) * (1 - SW(u, .7, 1)); ctx.drawImage(im, W / 2 - w / 2, lerp(H * .4, -H * .15, easeOut3(u)), w, h); ctx.globalAlpha = 1; }
  }
} });

// ---------- 金魚大漩渦（取代金魚光環） ----------
swapMove('金魚光環', { name: '金魚大漩渦', snd: 'koi', cat: '華', draw(e, o, q, sc) {
  // 上百條金魚從畫面四周游進來，繞著棋子捲成巨大的漩渦柱，最後整群炸開成水花＋金光
  const a = e < .08 ? e / .08 : e > .9 ? (1 - e) / .1 : 1, gf = goldfishSprite(), n = fxQ === 2 ? 120 : 70, burst = SW(e, .7, 1);
  ctx.fillStyle = `rgba(0,20,40,${.5 * a})`; ctx.fillRect(0, 0, W, H);
  ADD(); glow(q.x, q.y - H * .2, H * .6, [80, 180, 255], .4 * a); NORM();
  for (let i = 0; i < n; i++) {
    const u = i / n, h0 = u * H * .9, k = Math.min(1, e * 2.2 + u * .2), ang = u * 30 + e * 14 * (1 + u), rr = (lerp(Math.max(W, H) * .8, 60 + u * 260, easeOut3(k)) + burst * 900) * sc / 1.3;
    const x = q.x + Math.cos(ang) * rr, y = q.y - h0 * k + Math.sin(ang) * rr * .3 - burst * 200 * u;
    const s = (40 + hsh(i, 1) * 40) * sc / 1.3; ctx.globalAlpha = a * (1 - burst);
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang + Math.PI / 2 + Math.PI); ctx.drawImage(gf, -s, -s * .38, s * 2, s * .75); ctx.restore();
  }
  ctx.globalAlpha = 1;
  if (burst > 0 && !o.b) { o.b = 1; impactFrame(100, [150, 220, 255]); FX.shake = 34; FX.kick = .12; for (let i = 0; i < 120; i++) { const an = rand() * 7, v = 6 + rand() * 18; addP({ x: q.x, y: q.y - H * .3, vx: Math.cos(an) * v, vy: Math.sin(an) * v, g: .3, drag: .97, life: 50, max: 50, col: rand() < .5 ? [150, 220, 255] : [255, 200, 90], size: 4, trail: 2 }); } SFX.hit('explode'); }
  if (burst > 0) { ADD(); ringE(q.x, q.y - H * .3, burst * Math.max(W, H), .6, 24 * (1 - burst), `rgba(180,230,255,${1 - burst})`); NORM(); }
} });

// ---------- 黃金流星暴雨（取代金色時雨） ----------
swapMove('金色時雨', { name: '黃金流星暴雨', snd: 'goldrain', cat: '華', draw(e, o, q, sc) {
  // 天空裂開金色光門，上百道金色流星斜斜砸滿整個畫面，每一道落地都爆出金色火花，最後一道巨大金流星砸中棋子
  const a = e < .08 ? e / .08 : e > .9 ? (1 - e) / .1 : 1;
  ctx.fillStyle = `rgba(20,10,0,${.55 * a})`; ctx.fillRect(0, 0, W, H);
  ADD();
  const gate = Math.min(1, e * 4); const gg = ctx.createRadialGradient(W * .7, -H * .1, 0, W * .7, -H * .1, W * .7 * gate); gg.addColorStop(0, `rgba(255,240,180,${a})`); gg.addColorStop(1, 'rgba(255,180,60,0)'); ctx.fillStyle = gg; ctx.fillRect(0, 0, W, H);
  const n = fxQ === 2 ? 90 : 50;
  for (let i = 0; i < n; i++) {
    const st = hsh(i, 1) * .6, u = (e - st) / .22; if (u < 0 || u > 1) continue;
    const tx = hsh(i, 2) * W, ty = H * (.55 + hsh(i, 3) * .45), x = lerp(tx + W * .3, tx, u), y = lerp(-80, ty, u);
    const gr = ctx.createLinearGradient(x, y, x + W * .12, y - H * .3); gr.addColorStop(0, 'rgba(255,255,230,1)'); gr.addColorStop(.2, 'rgba(255,200,80,.85)'); gr.addColorStop(1, 'rgba(255,160,40,0)');
    ctx.strokeStyle = gr; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + W * .12, y - H * .3); ctx.stroke(); glow(x, y, 22, [255, 220, 120], 1);
    if (u > .95 && !o['h' + i]) { o['h' + i] = 1; for (let j = 0; j < 6; j++) addP({ x: tx, y: ty, vx: (rand() - .5) * 8, vy: -2 - rand() * 6, g: .3, drag: .96, life: 26, max: 26, col: [255, 210, 100], size: 2.5, trail: 2 }); }
  }
  NORM();
  if (e > .72 && !o.b) { o.b = 1; explosion(q.x, q.y, 1.6, '255,210,90'); impactFrame(110, [255, 220, 120]); FX.shake = 36; FX.kick = .14; FX.flash = .5; FX.flashRGB = [255, 220, 130]; SFX.hit('meteor'); }
  if (e > .6 && e < .72) { const k = SW(e, .6, .72); ADD(); glow(lerp(W * 1.1, q.x, k), lerp(-H * .2, q.y, k), 120 * sc, [255, 230, 150], 1); NORM(); }
  FX.bloomBoost = Math.max(FX.bloomBoost || 0, .7);
} });

// ---------- 絕對零度（取代冰室風鈴） ----------
swapMove('冰室風鈴', { name: '絕對零度', snd: 'ice', cat: '緊', draw(e, o, q, sc) {
  // 一瞬間整個世界凍結：畫面變藍白、冰刺從棋盤底下暴長，時間停住……然後整個畫面像玻璃一樣碎成上百片飛向鏡頭
  const fr = Math.min(1, e * 3), brkE = .6;
  if (e < brkE) {
    FX.desat = Math.max(FX.desat || 0, .85 * fr);
    ctx.fillStyle = `rgba(170,215,255,${.3 * fr})`; ctx.fillRect(0, 0, W, H);
    // 四周霜框
    const fg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .25, W / 2, H / 2, Math.max(W, H) * .7); fg.addColorStop(0, 'rgba(255,255,255,0)'); fg.addColorStop(1, `rgba(235,248,255,${.85 * fr})`); ctx.fillStyle = fg; ctx.fillRect(0, 0, W, H);
    // 冰刺（從落點附近暴長的大冰錐）
    if (!o.sp) { o.sp = []; for (let i = 0; i < 16; i++) o.sp.push({ dx: (rand() - .5) * 2.6, dy: (rand() - .5) * 2.6, h: 120 + rand() * 260, w: 18 + rand() * 26, d: rand() * .25 }); }
    const [r0, c0] = RC(o.p);
    for (const s of o.sp) {
      const k = easeOutBack(clamp((e - s.d) / .18, 0, 1)), b = P(r0 + s.dy, c0 + s.dx, 0), tp = P(r0 + s.dy, c0 + s.dx, s.h * k), w = s.w * lastScale;
      const g = ctx.createLinearGradient(b.x - w, 0, b.x + w, 0); g.addColorStop(0, 'rgba(120,180,230,.95)'); g.addColorStop(.5, 'rgba(240,252,255,.98)'); g.addColorStop(1, 'rgba(90,150,210,.95)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(b.x - w, b.y); ctx.lineTo(tp.x, tp.y); ctx.lineTo(b.x + w, b.y); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    ADD(); glow(q.x, q.y - 80 * sc, 260 * sc, [200, 240, 255], .7 * fr); NORM();
    if (e > .3) { ctx.globalAlpha = SW(e, .3, .4); text('—— 凍結 ——', W / 2, H * .5, Math.min(110, W * .08), '#eaf8ff', { lw: 10, stroke: 'rgba(20,60,120,.9)' }); ctx.globalAlpha = 1; }
  } else if (!o.b) { o.b = 1; FX.desat = 0; impactFrame(90, [210, 240, 255]); shatterScreen(q.x, q.y); FX.shake = 38; FX.kick = .1; SFX.hit('shatter'); }
} });

// ---------- 天照金翼（取代鳳凰金羽） ----------
swapMove('鳳凰金羽', { name: '天照金翼', snd: 'feather', cat: '華', draw(e, o, q, sc) {
  // 落點背後展開一對遮住整個畫面的巨大金色羽翼，用力一拍：狂風＋羽毛風暴＋太陽光爆
  const open = easeOutBack(Math.min(1, e * 2.2)), flap = e > .45 && e < .7 ? Math.sin(SW(e, .45, .7) * Math.PI) : 0, a = e > .85 ? (1 - e) / .15 : 1;
  ctx.fillStyle = `rgba(30,15,0,${.5 * a})`; ctx.fillRect(0, 0, W, H);
  const f = sprFeather(), cx = q.x, cy = q.y - 60 * sc, span = Math.max(W, H) * .55 * open, s2 = Math.min(W, H) / 900;
  ADD(); glow(cx, cy, span * .9, [255, 200, 90], .5 * a); NORM();
  ctx.globalAlpha = a;
  for (const side of [-1, 1]) for (let row = 0; row < 3; row++) {
    const cnt = 14 - row * 3;
    for (let i = 0; i < cnt; i++) {
      const u = i / (cnt - 1), ang = side * (Math.PI / 2 - .2 - u * 1.3 + flap * .5) - Math.PI / 2 + Math.PI / 2 * (side < 0 ? 0 : 0);
      const len = span * (1 - row * .28) * (.55 + .45 * Math.sin(u * Math.PI * .9 + .3));
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(side * (-.15 - u * 1.25 + flap * .6) - (side > 0 ? 0 : 0)); ctx.scale(side, 1);
      ctx.drawImage(f, 0, -len * .14, len, len * .28 * (1 - row * .15)); ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
  if (flap > .5 && !o.b) { o.b = 1; impactFrame(100, [255, 230, 140]); FX.shake = 34; FX.kick = .14; FX.flash = .55; FX.flashRGB = [255, 230, 150]; for (let i = 0; i < 100; i++) { const an = rand() * 7, v = 10 + rand() * 20; addSp({ img: f, x: cx, y: cy, vx: Math.cos(an) * v, vy: Math.sin(an) * v * .7, drag: .95, g: .08, life: 70, s0: .4, s1: .8, rot: an + Math.PI / 2, vr: (rand() - .5) * .2 }); } SFX.hit('wind'); }
  if (e > .45) { ADD(); rays(cx, cy, 48, 40, Math.max(W, H) * (.3 + SW(e, .45, 1)), .03, `rgba(255,230,150,${.6 * a})`, e, 12); NORM(); }
  FX.bloomBoost = Math.max(FX.bloomBoost || 0, .9);
} });

// ---------- 千本櫻吹雪（取代櫻花爆散） ----------
swapMove('櫻花爆散', { name: '千本櫻吹雪', snd: 'sakura', cat: '華', draw(e, o, q, sc) {
  // 背後長出一棵巨大的夜櫻，瞬間盛開，接著櫻花風暴捲成龍捲風掃過畫面
  const a = e > .88 ? (1 - e) / .12 : 1, grow = easeOut3(Math.min(1, e * 2.5)), bloom = SW(e, .25, .45), storm = SW(e, .45, 1);
  ctx.fillStyle = `rgba(30,0,20,${.55 * a})`; ctx.fillRect(0, 0, W, H);
  // 樹（遞迴樹枝）
  if (!o.tree) { o.tree = []; const br = (x, y, ang, len, d) => { if (d > 7) return; const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len; o.tree.push([x, y, x2, y2, d]); br(x2, y2, ang - .35 - rand() * .25, len * .74, d + 1); br(x2, y2, ang + .3 + rand() * .25, len * .7, d + 1); }; br(W / 2, H * 1.02, -Math.PI / 2, H * .24, 0); }
  ctx.strokeStyle = `rgba(30,10,10,${a})`; ctx.lineCap = 'round';
  for (const [x, y, x2, y2, d] of o.tree) { if (d / 8 > grow) continue; ctx.lineWidth = Math.max(1, 22 - d * 3); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(lerp(x, x2, clamp(grow * 8 - d, 0, 1)), lerp(y, y2, clamp(grow * 8 - d, 0, 1))); ctx.stroke(); }
  if (bloom > 0) { const pt = sprPetal(); ADD(); for (const [, , x2, y2, d] of o.tree) if (d >= 5) { glow(x2, y2, 40 * bloom, [255, 160, 200], .5 * a * (1 - storm)); } NORM(); for (const [, , x2, y2, d] of o.tree) if (d >= 6 && (x2 + y2) % 3 < 2) { const s = 26 * bloom * (1 - storm * .8); ctx.globalAlpha = a; ctx.drawImage(pt, x2 - s / 2, y2 - s / 2, s, s); } ctx.globalAlpha = 1; }
  if (storm > 0) {
    const pt = sprPetal(), n = fxQ === 2 ? 220 : 120;
    for (let i = 0; i < n; i++) { const u = hsh(i, 1), an = u * 40 + storm * 18, r = (1 - u) * Math.max(W, H) * .6 * (1 - storm * .3) + 40, x = lerp(W / 2, q.x, storm) + Math.cos(an) * r, y = H * (.9 - u * .9) + Math.sin(an) * r * .25; const s = 20 + hsh(i, 2) * 30; ctx.globalAlpha = a; ctx.save(); ctx.translate(x, y); ctx.rotate(an); ctx.drawImage(pt, -s / 2, -s / 2, s, s); ctx.restore(); }
    ctx.globalAlpha = 1;
    if (!o.b) { o.b = 1; impactFrame(90, [255, 170, 210]); FX.shake = 28; FX.kick = .1; FX.flash = .4; FX.flashRGB = [255, 170, 210]; SFX.hit('wind'); }
  }
} });

// ---------- 昇龍連發花火（取代三連打上） ----------
swapMove('三連打上', { name: '昇龍連發花火', snd: 'barrage', cat: '爆', draw(e, o, q, sc) {
  // 一道光從落點竄上天，在夜空中畫出一條龍的軌跡，沿著龍身一路連環爆開花火，最後龍頭炸出超大金色花火
  const path = u => ({ x: lerp(q.x, W * .5, u) + Math.sin(u * Math.PI * 3) * W * .32 * u, y: lerp(q.y, H * .12, u) + Math.cos(u * Math.PI * 4) * H * .05 });
  const head = Math.min(1, e / .6);
  ctx.fillStyle = `rgba(0,0,15,${.45 * Math.sin(e * Math.PI)})`; ctx.fillRect(0, 0, W, H);
  ADD();
  ctx.lineCap = 'round';
  for (let l = 0; l < 2; l++) { ctx.strokeStyle = l ? 'rgba(255,250,220,.95)' : 'rgba(255,170,60,.6)'; ctx.lineWidth = l ? 5 : 18; ctx.beginPath(); for (let i = 0; i <= 60; i++) { const u = i / 60 * head, p = path(u); i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); } ctx.stroke(); }
  const hp = path(head); glow(hp.x, hp.y, 60, [255, 220, 140], 1);
  const cols = ['255,90,110', '120,200,255', '255,210,90', '160,255,160', '255,150,230'];
  for (let i = 0; i < 9; i++) { const u0 = (i + 1) / 10, bu = (e - u0 * .6) / .4; if (bu <= 0 || bu >= 1) continue; const p = path(u0); fastBurst(p.x, p.y, Math.min(W, H) * .14, bu, cols[i % 5], 32, i); if (!o['b' + i]) { o['b' + i] = 1; FX.shake = Math.max(FX.shake, 12); } }
  if (e > .6) { const u = SW(e, .6, 1); megaBurst(hp.x, hp.y + 30, Math.max(W, H) * .45, u, [[255, 210, 90], [255, 255, 230]], 64, 21); }
  NORM();
  if (e > .6 && !o.c) { o.c = 1; impactFrame(110, [255, 230, 150]); FX.shake = 36; FX.kick = .14; FX.flash = .45; FX.flashRGB = [255, 230, 160]; SFX.hit('explode'); }
} });

// ---------- 移除大奧義「千本鳥居」 ----------
BIG_LIST[2] = BIG_LIST[2].filter(k => k !== 'torii');

// ============================================================
//  使用者勾選的 6 個新・超級震撼特效
// ============================================================
// ---------- 天狐九尾 ----------
MOVE_FX.push({ name: '天狐九尾', snd: 'ninetail', cat: '恐', draw(e, o, q, sc) {
  const a = e > .88 ? (1 - e) / .12 : 1, open = easeOutBack(Math.min(1, e * 2)), swing = SW(e, .5, .75), t = clock();
  ctx.fillStyle = `rgba(20,0,30,${.62 * a})`; ctx.fillRect(0, 0, W, H);
  const cx = q.x, cy = q.y - 40 * sc, L = Math.max(W, H) * .62 * open;
  ADD();
  for (let i = 0; i < 9; i++) {
    const base = -Math.PI / 2 + (i - 4) * .3 * open + Math.sin(swing * Math.PI) * (i - 4) * .12, wav = Math.sin(t * .004 + i) * .25;
    // 每條尾巴＝一串由粗到細的火焰圓
    const pts = []; for (let k = 0; k <= 24; k++) { const u = k / 24, ang = base + wav * u + Math.sin(u * 4 + t * .006 + i) * .18 * u, r = L * u; pts.push([cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, (60 * Math.sin(Math.min(1, u * 1.3) * Math.PI * .85) + 8) * sc * 1.6]); }
    const col = i % 2 ? '255,90,200' : '150,110,255';
    for (const [mul, al, c] of [[1.8, .25, col], [1, .7, col], [.4, .9, '255,240,255']]) { NORM(); if (mul !== 1) ADD(); ctx.fillStyle = `rgba(${c},${al * a})`; ctx.beginPath(); pts.forEach(([x, y, w], k) => { const nx = k < 24 ? pts[k + 1][1] - y : y - pts[k - 1][1], ny = k < 24 ? x - pts[k + 1][0] : pts[k - 1][0] - x, d = Math.hypot(nx, ny) || 1; k ? ctx.lineTo(x + nx / d * w * mul, y + ny / d * w * mul) : ctx.moveTo(x + nx / d * w * mul, y + ny / d * w * mul); }); for (let k = 24; k >= 0; k--) { const [x, y, w] = pts[k], nx = k < 24 ? pts[k + 1][1] - y : y - pts[k - 1][1], ny = k < 24 ? x - pts[k + 1][0] : pts[k - 1][0] - x, d = Math.hypot(nx, ny) || 1; ctx.lineTo(x - nx / d * w * mul, y - ny / d * w * mul); } ctx.closePath(); ctx.fill(); }
    ADD(); const tip = pts[24]; glow(tip[0], tip[1], 60 * sc, [255, 200, 255], a);
  }
  glow(cx, cy, 160 * sc, [255, 120, 230], .6 * a);
  NORM();
  if (e > .2) foxMask(cx, cy - 30 * sc, 1.1 * sc, a, Math.min(1, SW(e, .2, .4)));
  if (swing > .3 && !o.b) { o.b = 1; SFX.hit(this && this.snd); impactFrame(110, [255, 140, 230]); FX.shake = 40; FX.kick = .16; FX.flash = .45; FX.flashRGB = [255, 150, 230];
    for (let i = 0; i < 60; i++) addSp({ img: SPR.foxfire || (SPR.foxfire = tinted(sprFire(), '200,120,255')), x: rand() * W, y: H + 40, vx: (rand() - .5) * 4, vy: -8 - rand() * 12, drag: .98, life: 60, s0: .8, s1: .2 }); }
  if (swing > 0) { ADD(); ringE(cx, cy, swing * Math.max(W, H), .45, 30 * (1 - swing) + 2, `rgba(255,150,240,${1 - swing})`); NORM(); }
  if (e > .55) { ctx.globalAlpha = a * SW(e, .55, .65); text('九尾解放', W / 2, H * .5, Math.min(140, W * .1), '#ffe0ff', { lw: 12, stroke: 'rgba(80,0,80,.95)' }); ctx.globalAlpha = 1; }
} });

// ---------- 雷神之鎚 ----------
MOVE_FX.push({ name: '雷神之鎚', snd: 'hammer', cat: '爆', draw(e, o, q, sc) {
  const hit = .42, t = clock();
  // 雷雲漩渦
  const dark = e < hit ? SW(e, 0, .2) : 1 - SW(e, .85, 1);
  ctx.fillStyle = `rgba(4,6,20,${.82 * dark})`; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(W / 2, H * .08); ctx.scale(1, .3);
  for (let i = 0; i < 6; i++) { ctx.rotate(e * 2 + i); ctx.strokeStyle = `rgba(120,140,220,${.35 * dark})`; ctx.lineWidth = 40; ctx.beginPath(); ctx.arc(0, 0, 200 + i * 140, 0, 4); ctx.stroke(); }
  ctx.restore();
  ADD();
  if (e < hit) { const f = (t / 60) | 0; for (let j = 0; j < 3; j++) if (hsh(f, 3 + j) > .4) bolt(W * hsh(f, 4 + j), 0, W * hsh(f, 7 + j), H * (.3 + hsh(f, 9 + j) * .4), f + j * 7, .9, 3, '160,190,255'); glow(W / 2, H * .08, 500, [160, 190, 255], .5 + .4 * Math.sin(e * 60)); const k = SW(e, .15, hit); glow(q.x, q.y, 80 * sc * (1 + k * 2), [200, 220, 255], k); ringE(q.x, q.y, 300 * sc * (1 - k) + 20, .4, 4, `rgba(200,220,255,${k})`); if (e > .3) { ctx.globalAlpha = SW(e, .3, .36) * (1 - SW(e, .38, hit)); text('雷・神・降・臨', W / 2, H * .45, Math.min(110, W * .08), '#e0ecff', { lw: 10, stroke: 'rgba(10,20,60,.95)' }); ctx.globalAlpha = 1; } }
  else {
    const u = SW(e, hit, 1), w = (1 - u) * 1;
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); impactFrame(180, [200, 220, 255]); FX.shake = 60; FX.kick = .22; FX.flash = .5; FX.flashRGB = [200, 220, 255]; screenCrack(q.x, q.y); explosion(q.x, q.y, 1.8, '170,200,255'); }
    // 粗到誇張的主落雷（多股重疊）
    for (let k = 0; k < 5; k++) bolt(q.x + (k - 2) * 20, -20, q.x, q.y, 50 + k + ((t / 50) | 0), w, 10 + (k === 2 ? 14 : 0), '170,200,255');
    glow(q.x, q.y, 400 * sc * (1 + u), [200, 220, 255], w);
    for (let k = 0; k < 10; k++) { const an = k / 10 * Math.PI * 2 + e; bolt(q.x, q.y, q.x + Math.cos(an) * W * .5 * u, q.y + Math.sin(an) * H * .4 * u, 90 + k + ((t / 60) | 0), w * .8, 3, '170,200,255'); }
    for (let i = 0; i < 3; i++) ringE(q.x, q.y, u * Math.max(W, H) * (.5 + i * .3), .35, 20 * w + 2, `rgba(190,215,255,${w})`);
    if (u < .5) FX.shake = Math.max(FX.shake, 18);
  }
  NORM();
} });

// ---------- 巨大花火鯨 ----------
MOVE_FX.push({ name: '巨大花火鯨', snd: 'whale', cat: '華', draw(e, o, q, sc) {
  const a = e > .9 ? (1 - e) / .1 : 1, swim = Math.min(1, e / .65), t = clock();
  ctx.fillStyle = `rgba(0,4,24,${.6 * a})`; ctx.fillRect(0, 0, W, H);
  const S = Math.min(W, H) / 330, wx = lerp(W * .1, W * .55, swim), wy = H * .32 + Math.sin(swim * Math.PI * 2) * 30;
  // 鯨魚輪廓上的花火點（每點一閃一閃）
  const WP = [[250,-10],[230,-60],[170,-95],[60,-105],[-60,-80],[-160,-40],[-230,-12],[-290,-70],[-310,-60],[-270,0],[-310,60],[-290,70],[-230,12],[-160,40],[-40,80],[80,95],[180,80],[150,60],[110,110],[90,70],[230,40]];
  const outline = u => { const f = u * WP.length, i = Math.floor(f) % WP.length, j = (i + 1) % WP.length, k = f - Math.floor(f); return [lerp(WP[i][0], WP[j][0], k), lerp(WP[i][1], WP[j][1], k)]; };
  if (e < .72) {
    ADD();
    for (let i = 0; i < 140; i++) { const [x, y] = outline(i / 140), tw = .5 + .5 * Math.sin(t * .02 + i); glow(wx + x * S, wy + y * S, 9 * S, i % 3 ? [120, 200, 255] : [255, 220, 140], a * tw); }
    ctx.fillStyle = `rgba(40,90,200,${.35 * a})`; ctx.beginPath(); WP.forEach(([x, y], i) => i ? ctx.lineTo(wx + x * S, wy + y * S) : ctx.moveTo(wx + x * S, wy + y * S)); ctx.closePath(); ctx.fill();
    for (let i = 0; i < 12; i++) { ctx.strokeStyle = `rgba(150,210,255,${.4 * a})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(wx + (200 - i * 8) * S, wy + (30 + i * 5) * S); ctx.lineTo(wx + (-40 - i * 4) * S, wy + (40 + i * 3) * S); ctx.stroke(); } // 腹紋
    glow(wx + 170 * S, wy - 20 * S, 14 * S, [255, 255, 255], a); // 眼
    // 噴水＝一道小花火
    const sp = (t * .001) % 1; fastBurst(wx + 150 * S, wy - 110 * S - sp * 80 * S, 70 * S, sp, '150,220,255', 24, 3);
    // 身體內的星光
    for (let i = 0; i < 50; i++) glow(wx + (hsh(i, 1) - .5) * 400 * S, wy + (hsh(i, 2) - .5) * 120 * S, 3 * S, [200, 230, 255], .8 * a * (.5 + .5 * Math.sin(t * .01 + i)));
    NORM();
  }
  if (e > .65) { // 尾巴一拍 → 整隻鯨魚炸成滿天花火
    const u = SW(e, .65, 1);
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); impactFrame(110, [180, 220, 255]); FX.shake = 42; FX.kick = .16; FX.flash = .45; FX.flashRGB = [200, 230, 255]; }
    ADD();
    megaBurst(wx, wy, Math.max(W, H) * .55, u, [[120, 200, 255], [255, 220, 140], [255, 255, 255]], 80, 33);
    const cols = ['120,200,255', '255,210,120', '255,140,200', '170,255,200'];
    for (let i = 0; i < 10; i++) fastBurst(W * hsh(i, 7), H * (.1 + hsh(i, 8) * .5), Math.min(W, H) * .16, clamp(u * 1.4 - hsh(i, 9) * .4, 0, 1), cols[i % 4], 30, i + 40);
    NORM();
  }
} });

// ---------- 彼岸花地獄 ----------
function higanPath(g, x, y, r, rot) { // 彼岸花：細長反捲花瓣＋長花蕊
  g.save(); g.translate(x, y); g.rotate(rot);
  for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(r * .5, -r * .25, r * .9, -r * .1); g.quadraticCurveTo(r * 1.05, r * .1, r * .8, r * .15); g.quadraticCurveTo(r * .5, r * .1, 0, 0); g.fill(); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(r * .7, -r * .6, r * 1.3, -r * .4); g.stroke(); }
  g.restore();
}
MOVE_FX.push({ name: '彼岸花地獄', snd: 'higan', cat: '恐', draw(e, o, q, sc) {
  const a = e > .88 ? (1 - e) / .12 : 1, red = Math.min(1, e * 3), t = clock();
  FX.desat = Math.max(FX.desat || 0, .5 * red * a);
  ctx.fillStyle = `rgba(110,0,0,${.45 * red * a})`; ctx.fillRect(0, 0, W, H);
  ADD(); glow(q.x, q.y, Math.max(W, H) * .5, [255, 20, 20], .4 * red * a); NORM();
  // 暗角
  const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .2, W / 2, H / 2, Math.max(W, H) * .7); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(0,0,0,${.85 * a})`); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  // 花海：由落點往外一圈一圈瞬間開滿
  ctx.fillStyle = `rgba(255,30,40,${a})`; ctx.strokeStyle = `rgba(255,90,90,${a})`; ctx.lineWidth = 2; ctx.shadowColor = 'rgba(255,0,0,.9)'; ctx.shadowBlur = fxQ === 2 ? 14 : 0;
  const n = fxQ === 2 ? 160 : 90, reach = easeOut3(Math.min(1, e * 2.2)) * Math.max(W, H);
  for (let i = 0; i < n; i++) { const x = hsh(i, 1) * W, y = H * .35 + hsh(i, 2) * H * .7, d = Math.hypot(x - q.x, y - q.y); if (d > reach) continue; const r = (34 + hsh(i, 3) * 40) * (y / H + .3) * Math.min(1, (reach - d) / 120); higanPath(ctx, x, y, r, hsh(i, 4) * 6 + Math.sin(t * .002 + i) * .1); }
  ctx.shadowBlur = 0;
  // 鬼手從花海伸出抓向天空
  if (e > .3) {
    const u = SW(e, .3, .7);
    for (let i = 0; i < 7; i++) {
      const bx = W * (.08 + i * .14), hh = H * (.25 + hsh(i, 5) * .25) * easeOutBack(clamp(u * 1.6 - i * .08, 0, 1)), by = H + 10, sway = Math.sin(t * .005 + i) * 20;
      ctx.fillStyle = `rgba(20,0,0,${.95 * a})`; ctx.beginPath(); ctx.moveTo(bx - 22, by); ctx.quadraticCurveTo(bx + sway, by - hh * .6, bx - 10 + sway, by - hh); ctx.lineTo(bx + 18 + sway, by - hh); ctx.quadraticCurveTo(bx + sway + 10, by - hh * .6, bx + 26, by); ctx.fill();
      for (let f = 0; f < 5; f++) { const fa = -Math.PI / 2 + (f - 2) * .35; ctx.strokeStyle = `rgba(20,0,0,${.95 * a})`; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(bx + 4 + sway, by - hh); ctx.lineTo(bx + 4 + sway + Math.cos(fa) * 46, by - hh + Math.sin(fa) * 46 - 10 * Math.sin(t * .01 + f)); ctx.stroke(); }
    }
  }
  if (e > .5 && !o.b) { o.b = 1; SFX.hit(this && this.snd); impactFrame(140, [255, 30, 30]); FX.shake = 38; FX.kick = .14; }
  if (e > .5) { const k = SW(e, .5, .58); ctx.globalAlpha = a * k; text('地獄開花', W / 2, H * .3, Math.min(150, W * .11), '#ff2030', { lw: 14, stroke: 'rgba(0,0,0,.95)' }); ctx.globalAlpha = 1; ADD(); for (const s of [-1, 1]) glow(W / 2 + s * 120 * sc, H * .16, 50, [255, 0, 0], a * (.6 + .4 * Math.sin(t * .03))); NORM(); }
} });

// ---------- 時空倒轉 ----------
MOVE_FX.push({ name: '時空倒轉', snd: 'rewind', cat: '緊', draw(e, o, q, sc) {
  const t = clock(), rw = e < .6, a = e > .9 ? (1 - e) / .1 : 1;
  if (!o.snap) o.snap = grabSnap('rewind');
  if (rw) {
    const k = SW(e, 0, .6);
    // 倒帶：把畫面切成橫條左右錯位＋色版分離
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    const bands = 18, bh = cv.height / bands;
    for (let i = 0; i < bands; i++) { const off = (hsh(i, (t / 60) | 0) - .5) * 260 * dpr * k; ctx.drawImage(o.snap, 0, i * bh, cv.width, bh, off, i * bh, cv.width, bh); }
    ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = `rgba(120,160,255,${k})`; ctx.fillRect(0, 0, cv.width, cv.height); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .4 * k; ctx.drawImage(o.snap, 30 * dpr * k, 0); ctx.drawImage(o.snap, -30 * dpr * k, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
    // 掃描線＋雜訊
    ctx.fillStyle = `rgba(0,0,0,${.25 * k})`; for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1.5);
    for (let i = 0; i < 40 * k; i++) { ctx.fillStyle = `rgba(255,255,255,${hsh(i, t | 0) * .5})`; ctx.fillRect(hsh(i, (t | 0) + 1) * W, hsh(i, (t | 0) + 2) * H, 30 + hsh(i, 3) * 120, 2); }
    // 巨大時鐘，指針狂轉
    const R = Math.min(W, H) * .32, cx = W / 2, cy = H / 2;
    ctx.globalAlpha = .9 * Math.min(1, k * 3); ctx.strokeStyle = '#e8f4ff'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke(); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R * .92, 0, 7); ctx.stroke();
    ctx.font = `bold ${R * .14}px ${SEAL_FONT}`; ctx.fillStyle = '#e8f4ff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    '十二一二三四五六七八九十'.split('').forEach((ch, i) => { const an = i / 12 * Math.PI * 2 - Math.PI / 2; ctx.fillText(['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'][i], cx + Math.cos(an) * R * .8, cy + Math.sin(an) * R * .8); });
    const sp = -k * k * 60; ctx.lineCap = 'round';
    for (const [len, w, mul] of [[.5, 10, 1], [.75, 6, 12]]) { const an = sp * mul - Math.PI / 2; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(an) * R * len, cy + Math.sin(an) * R * len); ctx.stroke(); }
    ctx.globalAlpha = 1;
    ctx.globalAlpha = Math.min(1, k * 4); text('◀◀ REWIND', W * .14, H * .1, Math.min(54, W * .04), '#ffffff', { font: 'monospace', lw: 6 }); ctx.globalAlpha = 1;
    FX.desat = Math.max(FX.desat || 0, .6 * k);
  } else {
    const u = SW(e, .6, 1);
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); impactFrame(100, [220, 240, 255]); FX.shake = 36; FX.kick = .18; FX.flash = .5; FX.flashRGB = [230, 245, 255]; }
    ADD(); for (let i = 0; i < 4; i++) ringE(W / 2, H / 2, (u + i * .15) * Math.max(W, H), 1, 16 * (1 - u) + 2, `rgba(200,230,255,${(1 - u) * a})`); rays(W / 2, H / 2, 60, 40, Math.max(W, H), .02, `rgba(220,240,255,${.6 * (1 - u)})`, u, 4); NORM();
    if (u < .5) { ctx.globalAlpha = 1 - u * 2; text('▶▶ 時間，再次流動', W / 2, H * .5, Math.min(90, W * .07), '#ffffff', { lw: 10, stroke: 'rgba(0,30,80,.9)' }); ctx.globalAlpha = 1; }
  }
} });

// ---------- 太陽墜落 ----------
MOVE_FX.push({ name: '太陽墜落', snd: 'sunfall', cat: '爆', draw(e, o, q, sc) {
  const hit = .58, t = clock(), Rm = Math.max(W, H) * .32;
  if (e < hit) {
    const k = easeIn3(e / hit), x = lerp(W / 2, q.x, k), y = lerp(-Rm * .6, q.y - Rm * .3, k), R = Rm * (1 + k * .5);
    // 天空越來越熱、越來越白
    ctx.fillStyle = `rgba(255,${140 - k * 60 | 0},20,${.35 + .35 * k})`; ctx.fillRect(0, 0, W, H);
    // 熱浪扭曲：把畫面橫條上下輕微抖動
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (fxQ > 0) { const bands = 14, bh = cv.height / bands; for (let i = 0; i < bands; i++) ctx.drawImage(cv, 0, i * bh, cv.width, bh, Math.sin(t * .02 + i) * 8 * dpr * k, i * bh, cv.width, bh); }
    ctx.restore();
    ADD();
    glow(x, y, R * 2.6, [255, 140, 30], .9);
    // 日冕（太陽閃焰）
    for (let i = 0; i < 18; i++) { const an = i / 18 * Math.PI * 2 + t * .0008, l = R * (1.1 + .35 * Math.sin(t * .006 + i * 2)); ctx.strokeStyle = `rgba(255,${160 + (i % 3) * 30},60,.6)`; ctx.lineWidth = R * .08; ctx.beginPath(); ctx.moveTo(x + Math.cos(an) * R * .9, y + Math.sin(an) * R * .9); ctx.quadraticCurveTo(x + Math.cos(an + .2) * l * 1.1, y + Math.sin(an + .2) * l * 1.1, x + Math.cos(an + .35) * R * .92, y + Math.sin(an + .35) * R * .92); ctx.stroke(); }
    NORM();
    const sg = ctx.createRadialGradient(x - R * .2, y - R * .2, R * .1, x, y, R); sg.addColorStop(0, '#fffde8'); sg.addColorStop(.5, '#ffd040'); sg.addColorStop(.85, '#ff7a10'); sg.addColorStop(1, '#ff4a00');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill();
    // 表面黑子與米粒組織
    for (let i = 0; i < 26; i++) { const an = hsh(i, 1) * 7 + t * .0003, rr = hsh(i, 2) * R * .85; ctx.fillStyle = `rgba(220,90,0,${.12 + hsh(i, 3) * .15})`; ctx.beginPath(); ctx.arc(x + Math.cos(an) * rr, y + Math.sin(an) * rr, R * (.03 + hsh(i, 4) * .06), 0, 7); ctx.fill(); }
    FX.shake = Math.max(FX.shake, 10 * k); FX.bloomBoost = Math.max(FX.bloomBoost || 0, .9 * k);
  } else {
    const u = SW(e, hit, 1);
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); impactFrame(200, [255, 240, 200]); FX.shake = 64; FX.kick = .24; FX.flash = .7; FX.flashRGB = [255, 245, 220]; screenCrack(q.x, q.y); explosion(q.x, q.y, 2.4, '255,200,80'); }
    ctx.fillStyle = `rgba(255,236,200,${.4 * (1 - SW(u, 0, .3))})`; ctx.fillRect(0, 0, W, H);
    ADD();
    for (let i = 0; i < 4; i++) ringE(q.x, q.y, u * Math.max(W, H) * (.5 + i * .35), .4, 34 * (1 - u) + 2, `rgba(255,${210 - i * 35},${120 - i * 25},${1 - u})`);
    rays(q.x, q.y, 70, 60, Math.max(W, H) * 1.2, .03, `rgba(255,230,160,${.7 * (1 - u)})`, u, 15);
    glow(q.x, q.y, Math.max(W, H) * .6 * (1 - u * .5), [255, 180, 60], 1 - u);
    NORM();
    if (u > .1 && u < .4) FX.shake = Math.max(FX.shake, 22);
  }
} });
