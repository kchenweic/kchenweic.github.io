// ============================================================
//  特效：花火粒子、落地衝擊、提子升空炸花火、奧義切入、虛著、倒數、計分提燈、結算
// ============================================================
const FX = { parts: [], shells: [], rings: [], banners: [], pops: [], stamps: [], cutin: null, pass: null, count: null, score: null, judge: null, flash: 0, flashRGB: [255, 255, 255], shake: 0, punch: 0 };
const C_B = [[90, 150, 255], [255, 215, 120], [160, 120, 255]];   // 夏音：夜空藍＋金
const C_W = [[255, 140, 190], [255, 240, 250], [255, 90, 140]];   // 燈真：櫻粉＋白
const PALETTES = [[[255, 90, 90], [255, 220, 120]], [[120, 220, 255], [255, 255, 255]], [[255, 150, 220], [255, 240, 160]], [[140, 255, 160], [255, 255, 200]], [[200, 140, 255], [255, 200, 255]], [[255, 190, 80], [255, 120, 40]]];
const sideCols = c => c === BLACK ? C_B : C_W;
const pickc = a => a[(rand() * a.length) | 0];
const maxParts = () => fxQ === 2 ? 2600 : fxQ === 1 ? 1300 : 450;

// ---------- 粒子（螢幕座標；有拖尾） ----------
function addP(o) { if (FX.parts.length < maxParts()) FX.parts.push(o); }
// 花火爆炸：type＝peony 牡丹／chrys 菊（長尾）／willow 柳（金色垂落）／ring 環／crackle 爆米花
function firework(x, y, size = 1, cols = pickc(PALETTES), type = 'peony') {
  const q = fxQ === 2 ? 1 : fxQ === 1 ? .6 : .32;
  const n = Math.round((type === 'ring' ? 34 : 110) * size * q) + 8;
  const sp = (type === 'willow' ? 3.2 : 4.6) * Math.sqrt(size) + 1;
  const tilt = rand() * Math.PI, rx = .6 + rand() * .4;
  for (let i = 0; i < n; i++) {
    let vx, vy;
    if (type === 'ring') { const a = i / n * Math.PI * 2; vx = Math.cos(a) * sp; vy = Math.sin(a) * sp * rx; const c = Math.cos(tilt), s = Math.sin(tilt); [vx, vy] = [vx * c - vy * s, vx * s + vy * c]; }
    else { const a = rand() * Math.PI * 2, z = rand() * 2 - 1, r = Math.sqrt(1 - z * z) * (type === 'peony' ? .85 + rand() * .15 : 1); vx = Math.cos(a) * r * sp; vy = Math.sin(a) * r * sp; }
    const col = i % 3 === 0 ? cols[1] || cols[0] : cols[0];
    addP({ x, y, vx, vy, ring: type === 'ring', g: type === 'willow' ? .05 : .045, drag: type === 'willow' ? .965 : .955, life: (type === 'willow' ? 95 : type === 'chrys' ? 70 : 55) * (.8 + rand() * .4) * (.8 + size * .2), max: 0, col: type === 'willow' ? [255, 200, 90] : col, size: (2.2 + rand() * 1.6) * (.8 + size * .15), trail: type === 'chrys' || type === 'willow' ? 5 : 2.6, tw: type === 'crackle' || rand() < .25, crack: type === 'crackle' });
  }
  for (const p of FX.parts) if (!p.max) p.max = p.life;
  // 中心閃光
  FX.pops.push({ x, y, r: 60 * size, t0: clock(), col: cols[0], dur: 260 });
}
// 升空的煙火彈（從地面拖著光尾上升，到頂炸開）
function shell(x0, y0, x1, y1, size, cols, type, delay = 0) {
  FX.shells.push({ x0, y0, x1, y1, size, cols, type, t0: clock() + delay, dur: 520 + rand() * 200, done: false, whistle: false });
}
function sparks(x, y, n, col, sp = 4, o = {}) {
  n = Math.round(n * (fxQ === 2 ? 1 : fxQ === 1 ? .6 : .3));
  for (let i = 0; i < n; i++) { const a = rand() * 7, v = sp * (.3 + rand()); addP({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * (o.flat || 1) - (o.up || 0), g: o.g ?? .12, drag: .94, life: 22 + rand() * 22, max: 0, col, size: o.size || 2.2, trail: 2, tw: false }); }
  for (const p of FX.parts) if (!p.max) p.max = p.life;
}
function stepParticles(t) {
  const now = clock();
  // 煙火彈
  for (let i = FX.shells.length - 1; i >= 0; i--) {
    const s = FX.shells[i], k = (now - s.t0) / s.dur;
    if (k < 0) continue;
    if (!s.whistle) { s.whistle = true; SFX.launch && SFX.launch(); }
    if (k >= 1) { FX.shells.splice(i, 1); firework(s.x1, s.y1, s.size, s.cols, s.type); SFX.burst && SFX.burst(s.size); continue; }
    const e = easeOut3(k), x = lerp(s.x0, s.x1, e) + Math.sin(k * 20) * 2, y = lerp(s.y0, s.y1, e);
    ctx.globalCompositeOperation = 'lighter'; glow(x, y, 10, [255, 220, 160], 1);
    if (rand() < .8) addP({ x, y, vx: (rand() - .5) * .6, vy: 1 + rand(), g: .02, drag: .9, life: 18, max: 18, col: [255, 180, 90], size: 1.8, trail: 1, tw: false });
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (let i = FX.parts.length - 1; i >= 0; i--) {
    const p = FX.parts[i];
    const f = FDT, dr = Math.pow(p.drag, f); p.vx *= dr; p.vy = p.vy * dr + p.g * f; p.x += p.vx * f; p.y += p.vy * f; p.life -= f;
    if (p.life <= 0) {
      if (p.crack && rand() < .5) sparks(p.x, p.y, 3, [255, 255, 220], 1.5, { size: 1.4 });
      FX.parts.splice(i, 1); continue;
    }
    let a = p.life / p.max; if (p.tw && a < .5) a *= .4 + .6 * (Math.sin(p.life * 1.7) > 0 ? 1 : .2);
    const c = p.col;
    ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${a * .85})`; ctx.lineWidth = p.size * (.5 + a * .5);
    ctx.beginPath(); ctx.moveTo(p.x - p.vx * p.trail, p.y - p.vy * p.trail); ctx.lineTo(p.x, p.y); ctx.stroke();
    if (fxQ > 0 && !p.ring && a > .25 && a < .92) glow(p.x, p.y, p.size * 2.6, c, a * .4);
  }
  for (let i = FX.pops.length - 1; i >= 0; i--) { const o = FX.pops[i], k = (now - o.t0) / o.dur; if (k >= 1) { FX.pops.splice(i, 1); continue; } glow(o.x, o.y, o.r * (.5 + k * .6), [255, 250, 230], (1 - k) * .8); glow(o.x, o.y, o.r * 1.6 * (.5 + k), o.col, (1 - k) * .45); }
  ctx.globalCompositeOperation = 'source-over';
}

// ---------- 盤面上的衝擊波（3D 橢圓環） ----------
function shockwave(p, rgb, big = 1) { FX.rings.push({ p, rgb, t0: clock(), big }); }
function drawRings(t) {
  ctx.globalCompositeOperation = 'lighter';
  for (let i = FX.rings.length - 1; i >= 0; i--) {
    const r = FX.rings[i], e = (t - r.t0) / (650 * Math.sqrt(r.big)); if (e >= 1) { FX.rings.splice(i, 1); continue; }
    const [row, col] = RC(r.p);
    for (let k = 0; k < 3; k++) {
      const ek = e - k * .1; if (ek <= 0) continue;
      const q = P(row, col, 1), rad = (.3 + easeOut3(ek) * 2.2 * r.big) * CELL * lastScale;
      ctx.strokeStyle = `rgba(${r.rgb},${(1 - ek) * .9})`; ctx.lineWidth = (5 - k * 1.3) * (1 - ek) + .6;
      ctx.beginPath(); ctx.ellipse(q.x, q.y, rad, rad * Math.abs(cosB), 0, 0, 7); ctx.stroke();
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}
// 落地蓋印：棋子正上方浮出家紋光（金魚／狐面），往上淡出
function stampFx(p, color) { FX.stamps.push({ p, color, t0: clock() }); }
function drawStamps(t) {
  for (let i = FX.stamps.length - 1; i >= 0; i--) {
    const s = FX.stamps[i], e = (t - s.t0) / 700; if (e >= 1) { FX.stamps.splice(i, 1); continue; }
    const [r, c] = RC(s.p), q = P(r, c, STONE_T + 4 + e * 50), rr = STONE_R * CELL * lastScale * (1 + e * .9);
    const face = SPR.faceMip[s.color][2];
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (1 - e) * .45;
    ctx.drawImage(face, q.x - rr, q.y - rr * Math.abs(cosB), rr * 2, rr * 2 * Math.abs(cosB));
    ctx.globalAlpha = 1; glow(q.x, q.y, rr * 1.8, s.color === BLACK ? [255, 210, 110] : [255, 130, 180], (1 - e) * .25);
    ctx.globalCompositeOperation = 'source-over';
  }
}

// ---------- 大字橫幅 ----------
function banner(str, rgb, ms = 1200, size = 72, sub = '') { FX.banners.push({ str, rgb, ms, size, sub, t0: clock() }); }
function drawBanners(t) {
  for (let i = FX.banners.length - 1; i >= 0; i--) {
    const b = FX.banners[i], e = (t - b.t0) / b.ms; if (e >= 1) { FX.banners.splice(i, 1); continue; }
    const a = e < .1 ? e / .1 : e > .78 ? (1 - e) / .22 : 1, sc = e < .1 ? 2.2 - e / .1 * 1.2 : 1 + (e - .1) * .08;
    const size = b.size * Math.min(1, W / 900);
    ctx.save(); ctx.translate(W / 2, H * .36); ctx.scale(sc, sc); ctx.globalAlpha = a;
    ctx.globalCompositeOperation = 'lighter'; glow(0, 0, size * 3.2, b.rgb, .5); ctx.globalCompositeOperation = 'source-over';
    ctx.font = `bold ${size}px ${BRUSH}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = size * .16; ctx.strokeStyle = 'rgba(40,6,10,.9)'; ctx.strokeText(b.str, 0, 0);
    const gr = ctx.createLinearGradient(0, -size / 2, 0, size / 2); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.45, `rgb(${b.rgb})`); gr.addColorStop(1, `rgb(${b.rgb.map(v => v * .6 | 0)})`);
    ctx.fillStyle = gr; ctx.fillText(b.str, 0, 0);
    if (b.sub) text(b.sub, 0, size * .82, Math.round(size * .36), '#fff4dc');
    ctx.restore(); ctx.globalAlpha = 1;
  }
}

// ---------- 提子：被吃的子依序翻起升空 → 在空中炸成花火 ----------
const TIER = [[1, '小花火', 1, 'peony'], [2, '連發花火', 1.25, 'chrys'], [4, '大玉花火', 1.9, 'chrys'], [7, '尺玉・千輪花火', 2.8, 'crackle']];
function tierOf(n) { let t = TIER[0]; for (const x of TIER) if (n >= x[0]) t = x; return t; }
function launchCaptured(stones, victimColor, byColor) {
  const n = stones.length, tier = tierOf(n), t0 = clock();
  const cols = victimColor === BLACK ? C_B : C_W;
  stones.forEach((p, i) => {
    const [r, c] = RC(p);
    const g = { ghost: true, p, r, c, color: victimColor, t0: t0 + 120 + i * 90, dur: 900, h: 420 + rand() * 160, axis: [rand() - .5, rand() - .5, 0].map((v, j, a) => j < 2 ? v / Math.hypot(a[0], a[1]) : 0), spins: 3 + rand() * 2 };
    S.ghosts.push(g);
    setTimeout(() => { // 升到頂：在那個位置炸開
      const idx = S.ghosts.indexOf(g); if (idx >= 0) S.ghosts.splice(idx, 1);
      camTrig(); const q = P(r, c, g.h + 30);
      firework(q.x, Math.max(40, q.y), tier[2], [cols[i % 2 ? 1 : 0], cols[2]], tier[3]);
      SFX.burst && SFX.burst(tier[2]);
    }, 120 + i * 90 + 900);
    sparks(...Object.values(PP(p, STONE_T)).slice(0, 2), 12, cols[0], 3);
  });
  const total = 120 + (n - 1) * 90 + 900;
  setTimeout(() => {
    banner(tier[1], cols[0], n >= 7 ? 2200 : 1400, n >= 7 ? 96 : n >= 4 ? 84 : 66, `提 ${n} 子`);
    if (n >= 2) { FX.flash = n >= 7 ? .55 : n >= 4 ? .4 : .22; FX.flashRGB = cols[1]; }
    if (n >= 2) FX.kick = n >= 7 ? .16 : n >= 4 ? .1 : .05;
    if (n >= 4) { FX.shake = n >= 7 ? 30 : 18; FX.punch = -.12; impactFrame(n >= 7 ? 140 : 100, cols[1]); }
    if (n >= 7) screenCrack(W / 2, H * .4);
    if (n >= 4) for (let k = 0; k < (n >= 7 ? 12 : 5); k++) shell(W * (.15 + rand() * .7), H + 20, W * (.1 + rand() * .8), H * (.08 + rand() * .3), 1.2 + rand(), pickc(PALETTES), pickc(['peony', 'chrys', 'ring', 'willow', 'crackle']), k * (n >= 7 ? 160 : 220));
    if (n >= 7) for (let k = 0; k < 4; k++) shockwave(stones[k % n], cols[0].join(','), 2.5);
  }, total - 60);
  SFX.capture(n); BGM.duck(.4);
  return total;
}

// ---------- 奧義切入（全螢幕：立繪衝入＋毛筆大字＋神獸飛越＋花火） ----------
const OUGI = {
  1: [['金龍昇天', 'fly_dragon'], ['萬華金龍祭', 'dragon_ring']],
  2: [['九尾天狐降世', 'fox_moon'], ['狐火百鬼提燈', 'fox_lanterns']],
};
const CLASH = ['雙神獸交鋒', 'clash'];
const ougiIdx = { 1: 0, 2: 0 };
const OUGI_MS = 2800;
function startCutin(color, forced) {
  const [name, beast] = forced || OUGI[color][ougiIdx[color]++ % 2];
  FX.cutin = { color, name, beast, t0: clock(), boom: false }; FX.banners = []; FX.camT0 = clock();
  SFX.cutin(); BGM.duck(.6);
  const who = color === BLACK ? 'b' : 'w';
  setPose(who, 'talk', OUGI_MS); CH[who].talk = clock() + 1400;
  Voice.say(who, name + '！', true);
  return OUGI_MS;
}
function drawCutin(t) {
  const c = FX.cutin; if (!c) return;
  const e = t - c.t0; if (e > OUGI_MS) { FX.cutin = null; return; }
  const black = c.color === BLACK, cols = sideCols(c.color);
  const a = e < 180 ? e / 180 : e > OUGI_MS - 260 ? (OUGI_MS - e) / 260 : 1;
  // 1) 暗場＋電影黑邊
  ctx.fillStyle = `rgba(4,2,12,${.62 * a})`; ctx.fillRect(0, 0, W, H);
  const bar = H * .1 * a; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
  // 2) 放射速度線
  if (e < 1300) {
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.globalAlpha = a * .5; ctx.strokeStyle = black ? '#ffd98a' : '#ffc0e0';
    for (let i = 0; i < 60; i++) { const ang = (i * 137.5) % 360 * Math.PI / 180, r0 = 120 + ((e * .9 + i * 53) % 400), len = 140 + (i % 5) * 40; ctx.lineWidth = 1 + (i % 3); ctx.beginPath(); ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0); ctx.lineTo(Math.cos(ang) * (r0 + len), Math.sin(ang) * (r0 + len)); ctx.stroke(); }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  // 3) 斜向色帶＋立繪衝入
  const slide = e < 320 ? 1 - easeOut3(e / 320) : 0, dir = black ? -1 : 1;
  const bandY = H * .5;
  ctx.save(); ctx.globalAlpha = a;
  ctx.translate(slide * W * dir, 0);
  ctx.beginPath(); ctx.moveTo(0, bandY - H * .16); ctx.lineTo(W, bandY - H * .24); ctx.lineTo(W, bandY + H * .1); ctx.lineTo(0, bandY + H * .18); ctx.closePath();
  const bg = ctx.createLinearGradient(0, 0, W, 0);
  if (black) { bg.addColorStop(0, 'rgba(20,30,90,.95)'); bg.addColorStop(1, 'rgba(120,70,10,.95)'); } else { bg.addColorStop(0, 'rgba(120,20,60,.95)'); bg.addColorStop(1, 'rgba(20,20,60,.95)'); }
  ctx.fillStyle = bg; ctx.fill(); ctx.strokeStyle = `rgb(${cols[1]})`; ctx.lineWidth = 4; ctx.stroke();
  ctx.save(); ctx.clip();
  const im = IMG[(black ? 'kanon' : 'toma') + '_talk'];
  if (im) { const h = H * .62, w = h * im.width / im.height, x = black ? W * .06 : W * .94 - w; ctx.drawImage(im, x - slide * 200 * dir, bandY - H * .3, w, h); }
  ctx.restore();
  // 招式名（毛筆大字，砸下）
  const ne = clamp((e - 300) / 200, 0, 1), fs = Math.min(110, W * .085) * (1 + (1 - easeOutBack(ne)) * 1.5);
  if (ne > 0) {
    ctx.globalAlpha = a * ne;
    ctx.font = `bold ${fs}px ${BRUSH}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    const tx = black ? W * .62 : W * .38, ty = bandY - H * .06;
    ctx.lineWidth = fs * .14; ctx.strokeStyle = 'rgba(0,0,0,.9)'; ctx.strokeText(c.name, tx, ty);
    const gr = ctx.createLinearGradient(0, ty - fs / 2, 0, ty + fs / 2); gr.addColorStop(0, '#fff'); gr.addColorStop(.5, `rgb(${cols[1]})`); gr.addColorStop(1, `rgb(${cols[0]})`);
    ctx.fillStyle = gr; ctx.fillText(c.name, tx, ty);
    text(black ? '夏音・奧義' : '燈真・奧義', tx, ty + fs * .72, Math.round(fs * .3), '#fff');
  }
  ctx.restore(); ctx.globalAlpha = 1;
  if (e > 480 && !c.boom) { c.boom = true; FX.shake = 18; FX.flash = .4; FX.flashRGB = cols[1]; }
  // 4) 神獸演出（五種，見 fx2.js）
  drawBeast(c, e, black, cols, dir);
  if (e > 1600 && !c.fw) { c.fw = true; for (let k = 0; k < 8; k++) shell(W * (.1 + k * .11), H + 10, W * (.08 + rand() * .84), H * (.1 + rand() * .3), 1.5 + rand(), [cols[k % 3], cols[(k + 1) % 3]], pickc(['chrys', 'peony', 'ring', 'willow']), k * 70); }
}

// ---------- 虛著：一陣炊煙飄過 ----------
function startPassFx(color) { FX.pass = { color, t0: clock() }; banner('虛著', [230, 230, 255], 1400, 64, color === BLACK ? '夏音放棄這一手' : '燈真放棄這一手'); SFX.pass(); }
function drawPassFx(t) {
  const p = FX.pass; if (!p) return;
  const e = (t - p.t0) / 2400; if (e >= 1) { FX.pass = null; return; }
  for (let i = 0; i < 7; i++) {
    const x = lerp(-300, W + 300, e) - i * 90, y = H * .28 + Math.sin(i * 1.7) * 60, r = 90 + i * 14;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(220,215,235,.35)'); g.addColorStop(1, 'rgba(200,200,230,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r * 1.7, r * .65, 0, 0, 7); ctx.fill();
  }
}

// ---------- 倒數：三、二、一、對局開始 ----------
const COUNT_MS = 2600;
function drawCountdown(t) {
  const c = FX.count; if (!c) return;
  const e = t - c.t0; if (e > COUNT_MS) { FX.count = null; return; }
  const idx = e < 600 ? 0 : e < 1200 ? 1 : e < 1800 ? 2 : 3;
  if (c.last !== idx) {
    c.last = idx; SFX.countdown(idx);
    if (idx === 3) { FX.flash = .6; for (let k = 0; k < 6; k++) shell(W * (.15 + k * .14), H + 10, W * (.12 + k * .15), H * (.12 + rand() * .2), 1.6, pickc(PALETTES), pickc(['peony', 'chrys', 'ring']), k * 60); }
  }
  const d = e - [0, 600, 1200, 1800][idx], sc = d < 140 ? 1.8 - d / 140 * .8 : 1;
  ctx.save(); ctx.translate(W / 2, H * .4); ctx.scale(sc, sc);
  const fs = Math.min(150, W * .12);
  if (idx < 3) { ctx.globalAlpha = clamp(1 - (d - 420) / 180, 0, 1); ctx.globalCompositeOperation = 'lighter'; glow(0, 0, fs * 1.4, [255, 170, 80], .6); ctx.globalCompositeOperation = 'source-over'; text(['三', '二', '一'][idx], 0, 0, fs, '#fff1d0', { lw: 12 }); }
  else { ctx.globalAlpha = clamp(1 - (d - 600) / 200, 0, 1); ctx.globalCompositeOperation = 'lighter'; glow(0, 0, fs * 2.4, [255, 120, 160], .6); ctx.globalCompositeOperation = 'source-over'; text('對局開始！', 0, 0, fs * .8, '#ffe9b0', { lw: 12 }); }
  ctx.restore(); ctx.globalAlpha = 1;
}

// ---------- 計分（數子法）：死子消散 → 地由外往內一格格亮起提燈 → 數字跳動 → 共用空點各分一半 → 43 子門檻蓋章 ----------
const SC = { DEAD: 800, TERR: 2300, KOMI: 3200, DONE: 4100 };
function makeLantern(col) {
  const c = makeCanvas(64, 96), g = c.getContext('2d');
  g.fillStyle = '#2a1206'; g.fillRect(26, 2, 12, 8); g.fillRect(26, 84, 12, 8);
  const gr = g.createRadialGradient(28, 40, 4, 32, 48, 34); gr.addColorStop(0, '#fff6d8'); gr.addColorStop(.35, col); gr.addColorStop(1, 'rgba(60,10,20,1)');
  g.fillStyle = gr; g.beginPath(); g.ellipse(32, 48, 26, 38, 0, 0, 7); g.fill();
  g.strokeStyle = 'rgba(60,20,10,.5)'; g.lineWidth = 1.5; for (let i = 1; i < 6; i++) { g.beginPath(); g.ellipse(32, 48, 26, 38 * Math.cos(Math.PI / 2 * (1 - i / 6)), 0, 0, 7); g.stroke(); }
  return c;
}
function startScoreFx(res) {
  if (!SPR.lanternB) { SPR.lanternB = makeLantern('#5a8cff'); SPR.lanternW = makeLantern('#ff7aa8'); }
  const order = []; for (let p = 0; p < 81; p++) if (res.owner[p] && !res.board[p]) order.push(p);
  order.sort((a, b) => (Math.max(Math.abs(b % 9 - 4), Math.abs((b / 9 | 0) - 4))) - (Math.max(Math.abs(a % 9 - 4), Math.abs((a / 9 | 0) - 4))));
  FX.score = { res, order, t0: clock(), tickN: 0, komi: false };
  for (const p of S.dead) { const q = PP(p, STONE_T); sparks(q.x, q.y, 16, [200, 190, 220], 2, { g: -.04, size: 3 }); }
}
function drawScoreFx(t) {
  const f = FX.score; if (!f) return;
  const e = t - f.t0, res = f.res;
  const k = clamp((e - SC.DEAD) / (SC.TERR - SC.DEAD), 0, 1), shown = Math.floor(k * f.order.length);
  const lit = f.order.slice(0, shown);
  const sorted = lit.slice().sort((a, b) => depthOf(...RC(a)) - depthOf(...RC(b)));
  for (const p of sorted) {
    const o = res.owner[p], [r, c] = RC(p), base = P(r, c, 0), top = P(r, c, 40), lh = 34 * lastScale, lw = lh * .66;
    ctx.globalCompositeOperation = 'lighter'; glow(base.x, base.y, 26 * lastScale, o === BLACK ? [90, 140, 255] : [255, 120, 170], .7); ctx.globalCompositeOperation = 'source-over';
    const sway = Math.sin(t * .003 + p) * 2;
    ctx.drawImage(o === BLACK ? SPR.lanternB : SPR.lanternW, top.x - lw / 2 + sway, top.y - lh / 2, lw, lh);
    ctx.globalCompositeOperation = 'lighter'; glow(top.x + sway, top.y, lh * .8, o === BLACK ? [150, 190, 255] : [255, 180, 210], .45); ctx.globalCompositeOperation = 'source-over';
  }
  if (shown > f.tickN) { SFX.tick(shown); f.tickN = shown + 2; }
  let tb = 0, tw = 0; for (const p of lit) { if (res.owner[p] === BLACK) tb++; else tw++; }
  const half = e > SC.KOMI ? res.shared / 2 : 0, fmt = v => (v % 1 ? v.toFixed(1) : String(v));
  const vb = res.blackStones + tb + half, vw = res.whiteStones + tw + half;
  if (e > SC.KOMI && !f.komi) { f.komi = true; SFX.stamp(); FX.flash = .35; FX.shake = 10; }
  const portrait = H > W * 1.1, yb = portrait ? H * .14 : H * .22;
  for (const [x, label, v, col, sub] of [[W * (portrait ? .22 : .16), '夏音（黑）', vb, '#ffd890', `子 ${res.blackStones}＋地 ${tb}${half ? `＋共用 ${fmt(half)}` : ''}`], [W * (portrait ? .78 : .84), '燈真（白）', vw, '#ffc6dc', `子 ${res.whiteStones}＋地 ${tw}${half ? `＋共用 ${fmt(half)}` : ''}`]]) {
    ctx.fillStyle = 'rgba(20,8,24,.82)'; ctx.fillRect(x - 100, yb - 76, 200, 152); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.strokeRect(x - 100, yb - 76, 200, 152);
    text(label, x, yb - 52, 20, col); text(fmt(v), x, yb + 4, 60, col, { font: 'Georgia,serif' }); text(sub, x, yb + 54, 14, '#fff', { font: UI, weight: 'normal' });
  }
  if (e > SC.KOMI && e < SC.KOMI + 1600) { ctx.globalAlpha = Math.min(1, 1.6 - (e - SC.KOMI) / 1000); text(res.shared ? `共用空點 ${res.shared} 個，黑白各得一半` : `黑方 ${WIN_B} 子以上勝`, W / 2, H * .14, 38, '#ffe8a8'); text(`黑 ${fmt(res.black)} 子 → ${res.winner === BLACK ? '達到' : '未達'} ${WIN_B} 子`, W / 2, H * .14 + 46, 30, '#ffffff'); ctx.globalAlpha = 1; }
}

// ---------- 結算：河畔，勝者點燃最後一發大花火 ----------
// 結算成績單：用網頁文字（DOM）顯示，字是螢幕原生解析度，錄影時最清楚
let _cardEl = null;
function cardEl() {
  if (_cardEl) return _cardEl;
  const st = document.createElement('style');
  st.textContent = `
#scoreCard { position: fixed; z-index: 14; pointer-events: none; display: none; box-sizing: border-box; background: rgba(8,4,18,.88);
  border: 3px solid rgba(255,220,150,.95); font-family: ${UI}; color: #fff; text-align: center; }
#scoreCard .sc-cols { display: flex; }
#scoreCard .sc-col { flex: 1; padding: .5em .4em .3em; }
#scoreCard .sc-col + .sc-col { border-left: 2px solid rgba(255,220,150,.35); }
#scoreCard .sc-name { font-size: 2.1em; font-weight: 900; }
#scoreCard .sc-tot { font-size: 4.6em; font-weight: 900; line-height: 1.15; letter-spacing: .02em; }
#scoreCard .sc-det { font-size: 1.8em; font-weight: 700; }
#scoreCard .sc-sh { font-size: 1.45em; font-weight: 700; color: #ffe9a8; margin-top: .15em; }
#scoreCard .sc-verdict { margin: .5em 1em .3em; padding: .3em; background: rgba(255,215,110,.16); }
#scoreCard .sc-v1 { font-size: 2.2em; font-weight: 900; }
#scoreCard .sc-v2 { font-size: 2.3em; font-weight: 900; color: #ffd86a; }
#scoreCard .sc-rule { font-size: 1.35em; font-weight: 700; margin-top: .25em; }
#scoreCard .sc-rule2 { font-size: 1.2em; font-weight: 700; color: #e8e0ff; margin: .2em 0 .55em; }`;
  document.head.appendChild(st);
  _cardEl = document.createElement('div'); _cardEl.id = 'scoreCard'; document.body.appendChild(_cardEl);
  return _cardEl;
}
function hideScoreCard() { if (_cardEl) { _cardEl.style.display = 'none'; _cardEl._j = null; } }
function drawScoreCard(j, top, alpha) {
  const r = j.res, f = v => (v % 1 ? v.toFixed(1) : String(v)), half = r.shared / 2;
  const narrow = W < 700, w = narrow ? W * .96 : Math.min(W * .62, 940 * uiScale()), x0 = W / 2 - w / 2, u = Math.min(H * .5 / 430, w / 700);
  const el = cardEl(), cr = cv.getBoundingClientRect(), k = cr.width / Math.max(1, W);
  el.style.left = (cr.left + x0 * k) + 'px'; el.style.top = (cr.top + top * k) + 'px'; el.style.width = (w * k) + 'px';
  el.style.fontSize = (16 * u * k) + 'px'; el.style.opacity = alpha; el.style.display = 'block';
  if (el._j === j) return;
  el._j = j; const win = r.winner === BLACK;
  const col = (name, c, tot, st, te) => `<div class="sc-col"><div class="sc-name" style="color:${c}">${name}</div><div class="sc-tot">${f(tot)} 子</div>`
    + `<div class="sc-det">活棋 ${st}　圍地 ${te}</div><div class="sc-sh">${half ? (narrow ? `共用 ${f(half)}` : `共用 ${f(half)}（${r.shared} 點各得一半）`) : '共用 0'}</div></div>`;
  el.innerHTML = `<div class="sc-cols">${col('夏音（黑）', '#9fd0ff', r.black, r.blackStones, r.blackTerr)}${col('燈真（白）', '#ffc0dc', r.white, r.whiteStones, r.whiteTerr)}</div>`
    + `<div class="sc-verdict"><div class="sc-v1">黑 ${f(r.black)} 子 ${win ? '≥' : '＜'} ${WIN_B} 子</div><div class="sc-v2">${win ? '→ 夏音（黑）勝' : `→ 燈真（白）勝（差 ${f(WIN_B - r.black)} 子）`}</div></div>`
    + `<div class="sc-rule">數子法（中華民國圍棋協會規則）・九路黑 ${WIN_B} 子以上勝</div><div class="sc-rule2">活棋＋自己圍住的空點各 1 子；共用空點各得一半；提子與死子不另計分</div>`;
}
function startJudge(info) { FX.judge = Object.assign({ t0: clock(), fired: 0 }, info); }
function drawJudge(t) {
  const j = FX.judge; if (!j) { hideScoreCard(); return; }
  const e = t - j.t0, a = clamp(e / 700, 0, 1);
  const im = IMG.river;
  if (im) { ctx.globalAlpha = a; const s = Math.max(W / im.width, H / im.height); ctx.drawImage(im, (W - im.width * s) / 2, (H - im.height * s) / 2, im.width * s, im.height * s); ctx.globalAlpha = 1; }
  ctx.fillStyle = `rgba(5,3,15,${.25 * a})`; ctx.fillRect(0, 0, W, H);
  // 雙方立繪（勝者微笑在前）
  for (const who of ['b', 'w']) {
    const name = who === 'b' ? 'kanon' : 'toma', win = (who === 'b') === (j.winner === BLACK);
    const pic = IMG[name + (win ? '_smile' : (who === 'w' ? '_talk' : '_idle'))]; if (!pic) continue;
    const h = H * .78, w = h * pic.width / pic.height, x = who === 'b' ? W * .02 : W * .98 - w;
    ctx.globalAlpha = a; ctx.drawImage(pic, x, H - h, w, h); ctx.globalAlpha = 1;
  }
  // 壓軸大花火（玩家勝＝金色，電腦勝＝藍粉）
  const gold = j.winner === BLACK;
  if (e > 900 && j.fired === 0) { j.fired = 1; shell(W / 2, H + 20, W / 2, H * .28, 3.4, gold ? [[255, 210, 90], [255, 255, 220]] : [[120, 180, 255], [255, 150, 210]], 'chrys'); }
  if (e > 1700 && j.fired === 1) { j.fired = 2; FX.flash = .8; for (let k = 0; k < 14; k++) shell(W * (.08 + rand() * .84), H + 10, W * (.08 + rand() * .84), H * (.08 + rand() * .35), 1.2 + rand() * 1.4, gold ? pickc([[[255, 210, 90], [255, 255, 220]], [[255, 150, 60], [255, 230, 160]]]) : pickc([[[120, 180, 255], [255, 255, 255]], [[255, 150, 210], [255, 240, 250]]]), pickc(['peony', 'chrys', 'willow', 'ring', 'crackle']), k * 130); }
  if (e > 2400 && rand() < .03) shell(W * (.1 + rand() * .8), H + 10, W * (.1 + rand() * .8), H * (.1 + rand() * .3), 1 + rand(), pickc(PALETTES), pickc(['peony', 'chrys', 'willow']));
  const ta = clamp((e - 1800) / 600, 0, 1);
  ctx.globalAlpha = ta;
  const fs = Math.min(84 * uiScale(), W * .07);
  const ty = Math.max(H * .15, (typeof demoCapBottom === 'function' ? demoCapBottom() : 0) + fs * .62);   // 規則示範的說明框在最上方時，標題與成績單往下移
  text(j.title, W / 2, ty, fs, gold ? '#ffe3a0' : '#ffd0e6', { lw: 10 });
  if (j.res) drawScoreCard(j, ty + fs * .62, ta);
  else {   // 認輸：只顯示一行結果，放在深色底板上
    const w = Math.min(W * .7, 760), h = Math.min(90, H * .12), y = ty + fs * .7;
    ctx.fillStyle = 'rgba(8,4,18,.82)'; ctx.fillRect(W / 2 - w / 2, y, w, h);
    ctx.strokeStyle = 'rgba(255,220,150,.9)'; ctx.lineWidth = 2; ctx.strokeRect(W / 2 - w / 2, y, w, h);
    text(j.sub, W / 2, y + h / 2, Math.min(40, W * .04), '#ffffff', { lw: 6 });
  }
  ctx.globalAlpha = 1;
}
