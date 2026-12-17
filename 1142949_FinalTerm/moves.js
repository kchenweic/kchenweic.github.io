// ============================================================
//  每一手的「落子奧義」：14 種輪流（爆炸／恐怖／華麗／緊張四類交錯出現）
//  ＋ 全畫面後製：光暈 bloom、放射動態模糊、去色、衝擊格
//  所有圖案都在第一次用到時烘成貼圖，之後每幀只貼圖（CPU 也跑得動）
// ============================================================
const MV_MS = 1300;

// ---------- 高品質貼圖 ----------
function sprSpark() { // 十字星芒
  if (SPR.spark) return SPR.spark;
  const N = 64, c = makeCanvas(N, N), g = c.getContext('2d'), R = N / 2;
  const gr = g.createRadialGradient(R, R, 0, R, R, R); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.15, 'rgba(255,255,255,.8)'); gr.addColorStop(.4, 'rgba(255,255,255,.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, N, N);
  g.fillStyle = 'rgba(255,255,255,.9)'; for (const [w, h] of [[N, 2], [2, N]]) g.fillRect(R - w / 2, R - h / 2, w, h);
  return SPR.spark = c;
}
function sprSmoke(i) { // 柔軟煙團（4 種）
  SPR.smoke = SPR.smoke || [];
  if (SPR.smoke[i]) return SPR.smoke[i];
  const N = 128, c = makeCanvas(N, N), g = c.getContext('2d'); PRNG = 300 + i * 17;
  for (let k = 0; k < 22; k++) { const x = N / 2 + (prnd() - .5) * N * .5, y = N / 2 + (prnd() - .5) * N * .5, r = N * (.12 + prnd() * .22); const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, N, N); }
  return SPR.smoke[i] = c;
}
function tinted(src, rgb) { const c = makeCanvas(src.width, src.height), g = c.getContext('2d'); g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = `rgb(${rgb})`; g.fillRect(0, 0, c.width, c.height); return c; }
function sprFire() { // 火球（白芯→黃→橘→紅）
  if (SPR.fire) return SPR.fire;
  const N = 128, c = makeCanvas(N, N), g = c.getContext('2d'), R = N / 2;
  const gr = g.createRadialGradient(R, R, 0, R, R, R); gr.addColorStop(0, 'rgba(255,245,210,.95)'); gr.addColorStop(.1, 'rgba(255,200,90,.85)'); gr.addColorStop(.35, 'rgba(255,110,25,.5)'); gr.addColorStop(.7, 'rgba(170,30,8,.18)'); gr.addColorStop(1, 'rgba(100,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, N, N); return SPR.fire = c;
}
function sprWave() { // 衝擊波環
  if (SPR.wave) return SPR.wave;
  const N = 256, c = makeCanvas(N, N), g = c.getContext('2d'), R = N / 2;
  const gr = g.createRadialGradient(R, R, R * .6, R, R, R); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.75, 'rgba(255,255,255,.9)'); gr.addColorStop(.86, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, N, N); return SPR.wave = c;
}
function sprFeather() { // 金色羽毛
  if (SPR.feather) return SPR.feather;
  const c = makeCanvas(48, 160), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 160); gr.addColorStop(0, '#fff6c8'); gr.addColorStop(.5, '#ffc040'); gr.addColorStop(1, '#ff5a1a');
  g.fillStyle = gr; g.beginPath(); g.moveTo(24, 0); g.bezierCurveTo(48, 40, 44, 120, 24, 160); g.bezierCurveTo(4, 120, 0, 40, 24, 0); g.fill();
  g.strokeStyle = 'rgba(120,40,0,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(24, 6); g.lineTo(24, 158); g.stroke();
  g.strokeStyle = 'rgba(255,255,220,.5)'; g.lineWidth = 1; for (let i = 0; i < 14; i++) { g.beginPath(); g.moveTo(24, 20 + i * 10); g.lineTo(i % 2 ? 6 : 42, 10 + i * 10); g.stroke(); }
  return SPR.feather = c;
}
function sprPetal() { if (SPR.petal2) return SPR.petal2; const c = makeCanvas(48, 48), g = c.getContext('2d'); const gr = g.createRadialGradient(24, 30, 2, 24, 24, 24); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#ff8ab4'); g.fillStyle = gr; g.beginPath(); g.moveTo(24, 46); g.bezierCurveTo(2, 30, 6, 6, 18, 4); g.lineTo(24, 12); g.lineTo(30, 4); g.bezierCurveTo(42, 6, 46, 30, 24, 46); g.fill(); return SPR.petal2 = c; }
function sprHannya() { // 般若面（移植自 HW07，加大加細）
  if (SPR.hannya) return SPR.hannya;
  const c = makeCanvas(420, 520), x = 210, y = 300, s = 1.55, prev = ctx; ctx = c.getContext('2d');
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = '#d6a84a';
  for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * 50, -80); ctx.quadraticCurveTo(sx * 105, -140, sx * 70, -175); ctx.quadraticCurveTo(sx * 75, -130, sx * 30, -95); ctx.fill(); }
  const g = ctx.createLinearGradient(0, -110, 0, 110); g.addColorStop(0, '#fbf3df'); g.addColorStop(1, '#cfc09c');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-80, -70); ctx.quadraticCurveTo(0, -125, 80, -70); ctx.quadraticCurveTo(95, 45, 0, 115); ctx.quadraticCurveTo(-95, 45, -80, -70); ctx.fill();
  ctx.strokeStyle = '#2a1206'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-62, -52); ctx.quadraticCurveTo(-30, -30, -8, -46); ctx.moveTo(62, -52); ctx.quadraticCurveTo(30, -30, 8, -46); ctx.stroke();
  ctx.fillStyle = '#c4a020'; ctx.beginPath(); ctx.ellipse(-34, -18, 22, 12, .35, 0, 7); ctx.ellipse(34, -18, 22, 12, -.35, 0, 7); ctx.fill();
  ctx.fillStyle = '#100404'; ctx.beginPath(); ctx.arc(-32, -18, 6, 0, 7); ctx.arc(32, -18, 6, 0, 7); ctx.fill();
  ctx.fillStyle = '#7a0a0a'; ctx.beginPath(); ctx.moveTo(-55, 42); ctx.quadraticCurveTo(0, 112, 55, 42); ctx.quadraticCurveTo(0, 66, -55, 42); ctx.fill();
  ctx.fillStyle = '#fff'; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * 38, 47); ctx.lineTo(sx * 30, 78); ctx.lineTo(sx * 22, 50); ctx.fill(); }
  ctx.restore(); ctx = prev;
  return SPR.hannya = c;
}

// ---------- 貼圖粒子（可旋轉、縮放；火＝加亮，煙＝一般） ----------
FX.sp = [];
function addSp(o) { if (FX.sp.length < (fxQ === 2 ? 700 : fxQ === 1 ? 380 : 140)) FX.sp.push(Object.assign({ vx: 0, vy: 0, g: 0, drag: .96, rot: 0, vr: 0, s0: 1, s1: 1, a0: 1, add: true }, o, { max: o.life })); }
function stepSp() {
  for (let i = FX.sp.length - 1; i >= 0; i--) {
    const p = FX.sp[i], f = FDT, dr = Math.pow(p.drag, f); p.vx *= dr; p.vy = p.vy * dr + p.g * f; p.x += p.vx * f; p.y += p.vy * f; p.rot += p.vr * f; p.life -= f;   // 以時間計算，電腦卡時也不會殘留很久
    if (p.life <= 0) { FX.sp.splice(i, 1); continue; }
    const k = 1 - p.life / p.max, s = lerp(p.s0, p.s1, k), a = p.a0 * (k < .1 ? k / .1 : 1 - (k - .1) / .9);
    ctx.globalCompositeOperation = p.add ? 'lighter' : 'source-over'; ctx.globalAlpha = Math.max(0, a);
    const w = p.img.width * s, h = p.img.height * s;
    if (p.rot) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.drawImage(p.img, -w / 2, -h / 2, w, h); ctx.restore(); }
    else ctx.drawImage(p.img, p.x - w / 2, p.y - h / 2, w, h);
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}
// 大爆炸：火球＋黑煙＋碎屑＋衝擊波
function explosion(x, y, k = 1, fireRgb = null) {
  const fire = fireRgb ? tinted(sprFire(), fireRgb) : sprFire();
  if (!SPR.smokeDark) SPR.smokeDark = [0, 1, 2, 3].map(i => tinted(sprSmoke(i), '120,90,110'));
  const n = Math.min(44, Math.round(40 * k * (fxQ === 2 ? 1 : .6)));
  for (let i = 0; i < n; i++) { const a = rand() * 7, v = (2 + rand() * 7) * k; addSp({ img: fire, a0: .55, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .7 - 1, drag: .9, life: 26 + rand() * 18, s0: .5 * k, s1: (.8 + rand() * .7) * k, rot: rand() * 7 }); }
  for (let i = 0; i < n * .4; i++) { const a = rand() * 7, v = (1 + rand() * 4) * k; addSp({ img: SPR.smokeDark[i % 4], x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .6 - 1.2, g: -.03, drag: .95, life: 50 + rand() * 30, s0: .8 * k, s1: (2.5 + rand() * 1.5) * k, a0: .45, add: false, rot: rand() * 7, vr: (rand() - .5) * .02 }); }
  for (let i = 0; i < 40 * k; i++) { const a = rand() * 7, v = 6 + rand() * 12 * k; addP({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3, g: .35, drag: .97, life: 40 + rand() * 30, max: 70, col: [255, 180 + rand() * 60 | 0, 80], size: 2.5, trail: 3 }); }
  addSp({ img: sprWave(), x, y, life: 22, s0: .2 * k, s1: 6 * k, a0: .6, drag: 1 });
  FX.bloomBoost = Math.max(FX.bloomBoost || 0, .5); FX.blur = Math.max(FX.blur || 0, .9 * k);
}

// ---------- 後製：光暈、放射模糊、去色 ----------
let bloomC = null;
let chromaC = null;
function postFX() {
  const bb = Math.min(.5, FX.bloomBoost || 0); FX.bloomBoost = decay(bb, .85);
  const active = FX.mv || FX.big, strength = active ? Math.min(.55, bb * .7 + (FX.big ? .2 : .08)) : 0;   // 特效結束就完全關掉光暈，不會殘留
  if (strength > .02 && fxQ === 2 && FILTER_OK) {
    const w = Math.max(64, Math.round(cv.width / 7)), h = Math.max(36, Math.round(cv.height / 7));
    if (!bloomC || bloomC.width !== w || bloomC.height !== h) bloomC = makeCanvas(w, h);
    const g = bloomC.getContext('2d'); g.globalCompositeOperation = 'copy'; g.filter = 'brightness(.5) contrast(6) blur(4px)'; g.drawImage(cv, 0, 0, w, h); g.filter = 'none';
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = strength;
    ctx.drawImage(bloomC, 0, 0, cv.width, cv.height);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const bl = FX.blur || 0; FX.blur = decay(bl, .8);
  if (bl > .12 && fxQ > 1) { // 往中心的放射動態模糊（衝擊時）
    ctx.setTransform(1, 0, 0, 1, 0, 0); const w = cv.width, h = cv.height;
    for (let i = 1; i <= 2; i++) { const z = 1 + bl * i * .05; ctx.globalAlpha = .3; ctx.drawImage(cv, w * (1 - 1 / z) / 2, h * (1 - 1 / z) / 2, w / z, h / z, 0, 0, w, h); }
    ctx.globalAlpha = 1; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const ds = FX.desat || 0; // 去色（恐怖、慢動作）
  if (ds > .02) { ctx.globalAlpha = Math.min(1, ds); ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
  const ch = FX.chroma || 0; FX.chroma = decay(ch, .8);   // 色差（衝擊瞬間 RGB 分離）
  if (ch > .08 && fxQ === 2) {
    const w = cv.width, h = cv.height; if (!chromaC || chromaC.width !== w || chromaC.height !== h) chromaC = makeCanvas(w, h);
    const g = chromaC.getContext('2d'); g.globalCompositeOperation = 'copy'; g.drawImage(cv, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = '#ff0000'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-in'; g.drawImage(cv, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#00ffff'; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter'; const off = ch * 14 * dpr; ctx.drawImage(chromaC, off, off * .3);
    ctx.globalCompositeOperation = 'source-over'; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const tint = FX.tint; // 整體染色（血月＝紅）
  if (tint && tint.a > .02) { ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = tint.a; ctx.fillStyle = tint.c; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
}

// ---------- 14 種落子奧義 ----------
// draw(e, o, q, sc, cols)：e＝0~1，q＝落點螢幕座標，sc＝縮放，cols＝顏色
const MOVE_FX = [
  { name: '爆炎花火彈', snd: 'explode', cat: '爆', draw(e, o, q, sc, cols) {
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); explosion(q.x, q.y - 20 * sc, 1.3); FX.shake = 26; impactFrame(90, [255, 200, 120]); SFX.burst(3); FX.kick = .1; }
    if (e > .35 && !o.c) { o.c = 1; for (let i = 0; i < 3; i++) shell(q.x, q.y, q.x + (i - 1) * 220, H * (.1 + rand() * .15), 2, [[255, 170, 60], [255, 240, 200]], 'chrys', i * 80); }
  } },
  { name: '天雷落子', snd: 'thunder', cat: '緊', draw(e, o, q, sc) {
    if (e < .45 && Math.floor(e * 30) % 3 !== 2) { ADD(); for (let k = 0; k < 3; k++) bolt(q.x + (k - 1) * 120 + Math.sin(e * 40 + k) * 60, -20, q.x, q.y, Math.floor(e * 50) + k * 7, 1, 6 - k * 1.5, '170,200,255'); glow(q.x, q.y, 160 * sc, [180, 210, 255], .9); NORM(); ctx.fillStyle = `rgba(200,220,255,${.25 * (1 - e)})`; ctx.fillRect(0, 0, W, H); }
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); SFX.thunder(); FX.shake = 30; impactFrame(110, [170, 200, 255]); FX.kick = .11; FX.desat = .6; }
    if (e > .1 && !o.c) { o.c = 1; for (let i = 0; i < 50; i++) { const a = rand() * 7, v = 4 + rand() * 10; addP({ x: q.x, y: q.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, g: .3, drag: .96, life: 30 + rand() * 20, max: 50, col: [200, 230, 255], size: 2.4, trail: 3 }); } }
  } },
  { name: '狐面凝視', snd: 'stare', cat: '恐', draw(e, o, q, sc) {
    const a = e < .15 ? e / .15 : e > .82 ? (1 - e) / .18 : 1;
    ctx.fillStyle = `rgba(0,0,0,${.86 * a})`; ctx.fillRect(0, 0, W, H);
    const pairs = [[.12, .25], [.88, .2], [.25, .75], [.75, .78], [.5, .15], [.05, .55], [.95, .5], [.4, .5], [.62, .62]];
    ADD();
    pairs.forEach(([x, y], i) => { const open = clamp((e - .1 - i * .05) * 8, 0, 1) * a, blink = Math.sin(e * 20 + i) > .95 ? .2 : 1; if (open <= 0) return; for (const sx of [-1, 1]) { const ex = x * W + sx * 26, ey = y * H; glow(ex, ey, 46, [255, 30, 20], open * blink); ctx.fillStyle = `rgba(255,220,180,${open * blink})`; ctx.beginPath(); ctx.ellipse(ex, ey, 14, 4 * open, sx * -.25, 0, 7); ctx.fill(); } });
    NORM();
    if (!o.h) { o.h = 1; SFX.heartbeat(); setTimeout(() => SFX.heartbeat(), 420); }
    if (e > .7 && !o.f) { o.f = 1; foxMask; FX.flash = .5; FX.flashRGB = [255, 40, 40]; FX.shake = 18; SFX.scream(); }
    if (e > .66 && e < .8) foxMask(W / 2, H * .45, Math.min(W, H) / 200 * (1 + (e - .66) * 4), 1, 1);
  } },
  { name: '般若閃現', snd: 'hannya', cat: '恐', draw(e, o, q, sc) {
    const im = sprHannya();
    if (e < .12) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); return; }
    if (e < .5) {
      const k = (e - .12) / .38, s = Math.min(W, H) / 520 * (1.2 + k * .6), jit = (rand() - .5) * 16;
      ctx.fillStyle = 'rgba(40,0,0,.9)'; ctx.fillRect(0, 0, W, H);
      ctx.drawImage(im, W / 2 - im.width * s / 2 + jit, H * .5 - im.height * s * .55 + jit, im.width * s, im.height * s);
      ADD(); for (const sx of [-1, 1]) { glow(W / 2 + sx * 50 * s * 1.55 + jit, H * .5 - im.height * s * .55 + 270 * s + jit, 120 * s, [255, 20, 10], 1); } NORM();
      if (!o.s) { o.s = 1; SFX.scream(); FX.shake = 40; impactFrame(80, [255, 40, 40]); screenCrack(W / 2, H * .45); FX.kick = .14; }
    } else { const a = 1 - (e - .5) / .5; ctx.fillStyle = `rgba(60,0,0,${.6 * a})`; ctx.fillRect(0, 0, W, H); }
  } },
  { name: '鳳凰金羽', snd: 'feather', cat: '華', draw(e, o, q, sc) {
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); const f = sprFeather(); for (let i = 0; i < 70; i++) { const a = i / 70 * Math.PI * 2, v = 8 + rand() * 10; addSp({ img: f, x: q.x, y: q.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .7, drag: .94, g: .06, life: 70 + rand() * 30, s0: .3, s1: .9, rot: a + Math.PI / 2, vr: (rand() - .5) * .1 }); } SFX.sparkle(); FX.bloomBoost = 1; FX.kick = .06; }
    ADD(); glow(q.x, q.y, 400 * sc * (1 - e), [255, 200, 90], .7 * (1 - e)); rays(q.x, q.y, 36, 20, Math.max(W, H) * e * 1.2, .03, `rgba(255,220,140,${.5 * (1 - e)})`, e, 2); NORM();
  } },
  { name: '櫻花爆散', snd: 'sakura', cat: '華', draw(e, o, q, sc) {
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); const pt = sprPetal(); for (let i = 0; i < 160; i++) { const a = rand() * 7, v = 4 + rand() * 16; addSp({ img: pt, x: q.x, y: q.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .8 - 3, drag: .95, g: .08, life: 80 + rand() * 40, s0: .5, s1: .9 + rand(), rot: rand() * 7, vr: (rand() - .5) * .3, add: false }); } FX.flash = .3; FX.flashRGB = [255, 170, 210]; SFX.sparkle(); FX.kick = .06; }
    ADD(); addSp; glow(q.x, q.y, 300 * sc * (1 - e), [255, 150, 200], .7 * (1 - e)); NORM();
  } },
  { name: '鬼火包圍', snd: 'onibi', cat: '恐', draw(e, o, q, sc) {
    FX.desat = Math.max(FX.desat || 0, .85 * Math.sin(e * Math.PI));
    ctx.fillStyle = `rgba(0,10,30,${.55 * Math.sin(e * Math.PI)})`; ctx.fillRect(0, 0, W, H);
    ADD();
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + e * 5, r = Math.max(W, H) * .55 * (1 - easeIn3(Math.min(1, e * 1.3))) + 40; const x = q.x + Math.cos(a) * r, y = q.y + Math.sin(a) * r * .6; glow(x, y, 80, [80, 170, 255], .8); glow(x, y - 16, 30, [220, 245, 255], 1); }
    NORM();
    if (!o.w) { o.w = 1; SFX.ghost(); }
    if (e > .78 && !o.b) { o.b = 1; SFX.hit(this && this.snd); explosion(q.x, q.y, 1, '120,190,255'); FX.shake = 20; impactFrame(90, [120, 190, 255]); SFX.burst(2); }
  } },
  { name: '血月降臨', snd: 'bloodmoon', cat: '恐', draw(e, o, q, sc) {
    const a = Math.sin(e * Math.PI);
    FX.tint = { c: '#ff2a1a', a: .55 * a };
    const mx = W / 2, my = lerp(H * .7, H * .22, easeOut3(Math.min(1, e * 2))), mr = Math.min(W, H) * .2;
    ADD(); glow(mx, my, mr * 3, [255, 40, 20], .8 * a); NORM();
    const g = ctx.createRadialGradient(mx - mr * .3, my - mr * .3, 0, mx, my, mr); g.addColorStop(0, `rgba(255,120,90,${a})`); g.addColorStop(1, `rgba(140,0,0,${a})`); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(mx, my, mr, 0, 7); ctx.fill();
    ctx.fillStyle = `rgba(10,0,0,${a})`;
    for (let i = 0; i < 12; i++) { const x = lerp(-100, W + 100, (e * 1.4 + i * .08) % 1.2), y = H * (.2 + (i % 4) * .08) + Math.sin(e * 20 + i) * 10, s = 14 + (i % 3) * 6, f = Math.sin(e * 40 + i) * .6; ctx.beginPath(); ctx.moveTo(x - s, y - s * f); ctx.quadraticCurveTo(x - s * .4, y - s * .4, x, y); ctx.quadraticCurveTo(x + s * .4, y - s * .4, x + s, y - s * f); ctx.lineTo(x, y + 4); ctx.closePath(); ctx.fill(); }
    if (!o.h) { o.h = 1; SFX.heartbeat(); SFX.ghost(); }
  } },
  { name: '萬燈籠升天', snd: 'lanterns', cat: '華', draw(e, o, q, sc) {
    if (!SPR.lanternR) SPR.lanternR = makeLantern('#ff6a3a');
    for (let i = 0; i < 46; i++) { const x = hsh(i, 1) * W, y = H + 60 - ((e * (1 + hsh(i, 2)) + hsh(i, 3) * .3) * H * 1.3), s = 40 + hsh(i, 4) * 50; if (y < -80) continue; ADD(); glow(x, y, s * 1.5, [255, 150, 60], .55); NORM(); ctx.drawImage(SPR.lanternR, x - s / 3, y - s / 2, s * .66, s); }
    ADD(); glow(q.x, q.y, 260 * sc, [255, 170, 80], .6 * (1 - e)); NORM();
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); SFX.sparkle(); FX.bloomBoost = .8; }
  } },
  { name: '三連打上', snd: 'triple', cat: '爆', draw(e, o, q, sc, cols) {
    [0, .18, .36].forEach((t, i) => { if (e > t && !o['s' + i]) { o['s' + i] = 1; shell(q.x, q.y, W * (.2 + i * .3), H * (.12 + i * .05), 2.6, [cols[0], cols[1]], ['chrys', 'crackle', 'willow'][i]); FX.shake = 16; FX.kick = .05; } });
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); explosion(q.x, q.y, .7); }
  } },
  { name: '慢動作重擊', snd: 'slowmo', cat: '緊', draw(e, o, q, sc) {
    if (e < .45) { FX.desat = Math.max(FX.desat || 0, .9); FX.blur = Math.max(FX.blur || 0, .5); ADD(); ringE(q.x, q.y, 300 * sc * (1 - e / .45), .5, 4, 'rgba(255,255,255,.8)'); NORM(); if (!o.h) { o.h = 1; SFX.heartbeat(); } }
    else if (!o.b) { o.b = 1; SFX.hit(this && this.snd); FX.desat = 0; impactFrame(130, [255, 255, 255]); explosion(q.x, q.y, 1.5); FX.shake = 36; FX.kick = .16; SFX.burst(3); SFX.taiko(1.6); screenCrack(q.x, q.y); }
    if (e < .45) text('…………', q.x, q.y - 120 * sc, 40, '#fff');
  } },
  { name: '金魚光環', snd: 'goldfish', cat: '華', draw(e, o, q, sc) {
    const gf = goldfishSprite(), n = 16;
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + e * 6, r = (90 + e * 500) * sc, x = q.x + Math.cos(a) * r, y = q.y + Math.sin(a) * r * .5 - 40 * sc, s = 70 * sc; ctx.globalAlpha = 1 - e; ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 2); ctx.drawImage(gf, -s, -s * .38, s * 2, s * .75); ctx.restore(); }
    ctx.globalAlpha = 1; ADD(); glow(q.x, q.y, 300 * sc, [255, 140, 60], .5 * (1 - e)); NORM();
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); SFX.summon(0); for (let i = 0; i < 40; i++) addP({ x: q.x, y: q.y, vx: (rand() - .5) * 10, vy: -3 - rand() * 8, g: .3, drag: .97, life: 40, max: 40, col: [150, 220, 255], size: 3, trail: 1.5 }); }
  } },
  { name: '地裂熔光', snd: 'quake', cat: '爆', draw(e, o, q, sc) {
    const [r0, c0] = RC(o.p);
    ADD();
    for (let k = 0; k < 8; k++) { const ang = k / 8 * Math.PI * 2 + hsh(k, 1); let pr = r0, pc = c0; ctx.beginPath(); let p0 = P(pr, pc, 1); ctx.moveTo(p0.x, p0.y); for (let j = 0; j < 6; j++) { const len = Math.min(1, e * 3) * .9; pr += Math.cos(ang + (hsh(j, k) - .5)) * len; pc += Math.sin(ang + (hsh(k, j) - .5)) * len; const p1 = P(pr, pc, 1); ctx.lineTo(p1.x, p1.y); } ctx.strokeStyle = `rgba(255,${120 + k * 10},40,${1 - e})`; ctx.lineWidth = 6 * sc; ctx.stroke(); ctx.strokeStyle = `rgba(255,240,180,${1 - e})`; ctx.lineWidth = 2 * sc; ctx.stroke(); }
    glow(q.x, q.y, 260 * sc, [255, 100, 30], .8 * (1 - e)); NORM();
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); FX.shake = 34; SFX.taiko(1.6); SFX.burst(2); FX.kick = .1; impactFrame(90, [255, 140, 60]); for (let i = 0; i < 30; i++) addSp({ img: sprFire(), x: q.x + (rand() - .5) * 200 * sc, y: q.y, vy: -4 - rand() * 6, drag: .97, life: 40, s0: .4, s1: 1.2 }); }
  } },
  { name: '火柱衝天', snd: 'pillar', cat: '爆', draw(e, o, q, sc) {
    const fire = sprFire();
    if (e < .7) for (let i = 0; i < 7; i++) addSp({ img: fire, x: q.x + (rand() - .5) * 60 * sc, y: q.y, vx: (rand() - .5), vy: -14 - rand() * 10, drag: .99, life: 50, s0: (.6 + rand() * .5) * sc, s1: .15 * sc, rot: rand() * 7 });
    ADD(); const g = ctx.createLinearGradient(0, q.y, 0, 0); g.addColorStop(0, `rgba(255,220,120,${.7 * (1 - e)})`); g.addColorStop(1, 'rgba(255,80,20,0)'); ctx.fillStyle = g; const w = 90 * sc * (1 - e * .5); ctx.fillRect(q.x - w / 2, 0, w, q.y); NORM();
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); FX.shake = 22; SFX.burst(2.5); FX.kick = .08; FX.bloomBoost = 1; }
  } },
  // ===== 新增 10 招 =====
  { name: '炎之龍捲', snd: 'tornado', cat: '爆', draw(e, o, q, sc) {
    const fire = sprFire(), hgt = H * .95 * Math.min(1, e * 2.2);
    for (let i = 0; i < 46; i++) { const u = i / 46, y = q.y - u * hgt, r = (60 + u * 340) * sc * (1 - e * .3), a = u * 14 + e * 26; const x = q.x + Math.cos(a) * r; const s = (.8 + u * 1.3) * sc; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (1 - e) * .85; ctx.drawImage(fire, x - 64 * s, y - 64 * s, 128 * s, 128 * s); }
    ctx.globalAlpha = 1; NORM();
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); FX.shake = 20; FX.bloomBoost = 1; FX.kick = .06; }
    if (rand() < .6) addP({ x: q.x + (rand() - .5) * 300 * sc, y: q.y - rand() * hgt, vx: (rand() - .5) * 6, vy: -4 - rand() * 4, g: -.02, drag: .97, life: 30, max: 30, col: [255, 170, 60], size: 2.5, trail: 3 });
  } },
  { name: '隕石墜落', snd: 'meteor', cat: '爆', draw(e, o, q, sc) {
    const hitE = .36;
    if (e < hitE) {
      const k = easeIn3(e / hitE), x = lerp(W * 1.1, q.x, k), y = lerp(-H * .2, q.y, k), r = 70 * sc * (1 + (1 - k) * .6);
      ADD(); for (let i = 1; i < 16; i++) { const kk = Math.max(0, k - i * .025); glow(lerp(W * 1.1, q.x, kk), lerp(-H * .2, q.y, kk), r * (1.4 - i * .07), [255, 120 + i * 6, 30], .75); }
      glow(x, y, r * 1.6, [255, 230, 160], 1); NORM();
      ctx.fillStyle = '#2a1408'; ctx.beginPath(); ctx.arc(x, y, r * .55, 0, 7); ctx.fill();
      ctx.fillStyle = `rgba(255,80,20,${.15 * k})`; ctx.fillRect(0, 0, W, H);
    } else if (!o.b) { o.b = 1; SFX.hit(this && this.snd); explosion(q.x, q.y, 2); impactFrame(150, [255, 160, 60]); FX.shake = 46; FX.kick = .18; screenCrack(q.x, q.y); FX.flash = .55; FX.flashRGB = [255, 180, 90]; }
  } },
  { name: '千手怨靈', snd: 'hands', cat: '恐', draw(e, o, q, sc) {
    const a = Math.sin(e * Math.PI);
    ctx.fillStyle = `rgba(0,0,8,${.8 * a})`; ctx.fillRect(0, 0, W, H); FX.desat = Math.max(FX.desat || 0, .8 * a);
    for (let i = 0; i < 18; i++) {
      const bx = (i + .5) / 18 * W, reach = (e < .75 ? easeOut3(e / .75) : 1 - (e - .75) / .25 * 1.2) * (H * .55 + hsh(i, 1) * H * .2);
      const tx = lerp(bx, q.x, .45), ty = H - reach, sway = Math.sin(e * 10 + i) * 12;
      ctx.strokeStyle = `rgba(220,225,235,${.85 * a})`; ctx.lineWidth = 22; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bx, H + 20); ctx.quadraticCurveTo(bx + sway, lerp(H, ty, .5), tx, ty); ctx.stroke();
      ctx.lineWidth = 6; for (let f = -2; f <= 2; f++) { ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + f * 9 + sway * .3, ty - 30 - Math.abs(2 - Math.abs(f)) * 8); ctx.stroke(); }
    }
    if (e > .72 && !o.s) { o.s = 1; FX.shake = 24; impactFrame(90, [200, 220, 255]); }
  } },
  { name: '百鬼夜行', snd: 'parade', cat: '恐', draw(e, o, q, sc) {
    const a = Math.sin(e * Math.PI);
    const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, `rgba(30,0,20,${.8 * a})`); bg.addColorStop(1, `rgba(120,20,40,${.75 * a})`); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    ADD(); glow(W / 2, H * .9, H * .7, [255, 60, 40], .5 * a); NORM();
    for (let i = 0; i < 9; i++) {
      const s = H / 300 * (1 + (i % 3) * .35), x = lerp(W + 200 * s, -400 * s, e) + i * 150 * s * .9 - 300, y = H * (.95 - (i % 3) * .04);
      ctx.fillStyle = `rgba(0,0,0,${a})`; ctx.beginPath();
      ctx.ellipse(x, y - 70 * s, 40 * s, 80 * s, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(x, y - 155 * s, 30 * s, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - 22 * s, y - 175 * s); ctx.lineTo(x - 30 * s, y - 225 * s); ctx.lineTo(x - 6 * s, y - 182 * s); ctx.moveTo(x + 22 * s, y - 175 * s); ctx.lineTo(x + 30 * s, y - 225 * s); ctx.lineTo(x + 6 * s, y - 182 * s); ctx.fill();
      if (i % 2) { ctx.beginPath(); ctx.moveTo(x + 40 * s, y - 120 * s); ctx.lineTo(x + 90 * s, y - 240 * s); ctx.lineTo(x + 46 * s, y - 110 * s); ctx.fill(); }   // 長柄武器
      ADD(); for (const sx of [-1, 1]) { glow(x + sx * 11 * s, y - 158 * s, 22 * s, [255, 30, 10], a); glow(x + sx * 11 * s, y - 158 * s, 6 * s, [255, 230, 200], a); } NORM();
    }
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); FX.shake = 16; }
    if (e > .5 && !o.c) { o.c = 1; impactFrame(80, [255, 60, 40]); FX.shake = 26; }
  } },
  { name: '大太刀一閃', snd: 'slash', cat: '緊', draw(e, o, q, sc) {
    const ang = -.42, k = clamp(e / .12, 0, 1);
    if (e < .12) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(-50, H * .9); ctx.lineTo(lerp(-50, W + 50, k), lerp(H * .9, H * .1, k)); ctx.stroke(); }
    else if (e < .6) {
      if (!o.b) { o.b = 1; SFX.hit(this && this.snd); impactFrame(100, [255, 255, 255]); FX.shake = 30; FX.kick = .1; }
      const off = Math.sin((e - .12) / .48 * Math.PI) * 40;
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(cv.width, 0); ctx.lineTo(cv.width, cv.height * .1); ctx.lineTo(0, cv.height * .9); ctx.closePath(); ctx.clip();
      ctx.drawImage(cv, -off * dpr, -off * .4 * dpr); ctx.restore();
      ADD(); ctx.strokeStyle = `rgba(255,255,255,${1 - (e - .12) / .48})`; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-50, H * .9); ctx.lineTo(W + 50, H * .1); ctx.stroke(); glow(W / 2, H / 2, 300, [200, 230, 255], .5 * (1 - e)); NORM();
      if (!o.sp) { o.sp = 1; for (let i = 0; i < 60; i++) { const u = rand(); addP({ x: lerp(-50, W + 50, u), y: lerp(H * .9, H * .1, u), vx: (rand() - .5) * 8, vy: (rand() - .5) * 8, g: .2, drag: .95, life: 40, max: 40, col: [255, 240, 200], size: 2.5, trail: 3 }); } }
    }
  } },
  { name: '稻妻連鎖', snd: 'chain', cat: '緊', draw(e, o, q, sc, cols) {
    if (!o.list) { o.list = []; for (let p = 0; p < 81; p++) if (S.board[p] === S.board[o.p]) o.list.push(p); o.list.sort((a, b) => Math.hypot(a % 9 - o.p % 9, (a / 9 | 0) - (o.p / 9 | 0)) - Math.hypot(b % 9 - o.p % 9, (b / 9 | 0) - (o.p / 9 | 0))); FX.desat = .5; }
    const n = Math.min(o.list.length, 1 + Math.floor(e * 14));
    ctx.fillStyle = `rgba(10,20,60,${.4 * (1 - e)})`; ctx.fillRect(0, 0, W, H);
    ADD();
    for (let i = 1; i < n; i++) { const a = PP(o.list[i - 1], STONE_T), b = PP(o.list[i], STONE_T); bolt(a.x, a.y, b.x, b.y, i * 13 + Math.floor(e * 40), 1 - e * .6, 4, '150,200,255'); glow(b.x, b.y, 50 * sc, [170, 210, 255], 1 - e * .5); }
    glow(q.x, q.y, 120 * sc, [170, 210, 255], 1 - e);
    NORM();
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); FX.shake = 18; impactFrame(80, [160, 200, 255]); }
  } },
  { name: '金色時雨', snd: 'goldrain', cat: '華', draw(e, o, q, sc) {
    const sp = sprSpark();
    if (e < .8) for (let i = 0; i < (fxQ === 2 ? 14 : 7); i++) addSp({ img: sp, x: rand() * W, y: -20, vx: (rand() - .5) * 2, vy: 6 + rand() * 8, drag: 1, life: 70, s0: .4 + rand() * .6, s1: .2, rot: rand() * 7, vr: .1 });
    ADD(); const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, `rgba(255,200,80,${.35 * Math.sin(e * Math.PI)})`); g.addColorStop(1, 'rgba(255,200,80,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    glow(q.x, q.y, 360 * sc, [255, 210, 110], .8 * (1 - e)); NORM();
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); FX.bloomBoost = 1.1; FX.kick = .05; }
  } },
  { name: '天空極光', snd: 'aurora', cat: '華', draw(e, o, q, sc) {
    const a = Math.sin(e * Math.PI);
    ADD();
    for (let band = 0; band < 4; band++) {
      const col = [[80, 255, 170], [120, 200, 255], [200, 120, 255], [255, 140, 200]][band];
      for (let x = 0; x < W; x += 18) {
        const y = H * (.12 + band * .07) + Math.sin(x * .006 + e * 6 + band) * 50 + Math.sin(x * .017 + band * 3) * 20;
        const g = ctx.createLinearGradient(0, y, 0, y + 160); g.addColorStop(0, `rgba(${col},${.55 * a})`); g.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = g; ctx.fillRect(x, y, 19, 160);
      }
    }
    glow(q.x, q.y, 250 * sc, [140, 255, 200], .7 * a); NORM();
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); FX.bloomBoost = .9; }
  } },
  { name: '神奈川大浪', snd: 'tsunami', cat: '爆', draw(e, o, q, sc) {
    const k = easeInOut(clamp(e / .8, 0, 1)), front = lerp(-W * .2, W * 1.45, k), L = W * .8;
    const top = x => { const u = clamp(1 - (front - x) / L, 0, 1); return H * .7 - u * u * H * .62 + Math.sin(x * .03 + e * 12) * 8; };
    ctx.save(); ctx.globalAlpha = e > .85 ? (1 - e) / .15 : 1;
    const g = ctx.createLinearGradient(0, H * .05, 0, H); g.addColorStop(0, '#5aa8ff'); g.addColorStop(.35, '#1a5ec8'); g.addColorStop(1, '#06204e');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-60, H + 10);
    for (let x = -60; x <= front; x += 16) ctx.lineTo(x, top(x));
    ctx.bezierCurveTo(front + 60, H * .06, front + 150, H * .12, front + 120, H * .26);   // 浪頭捲起
    ctx.bezierCurveTo(front + 90, H * .2, front + 40, H * .2, front + 30, H * .32);
    ctx.lineTo(front + 70, H + 10); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(220,240,255,.9)'; ctx.lineWidth = 5; ctx.beginPath(); for (let x = Math.max(-60, front - L); x <= front; x += 16) ctx.lineTo(x, top(x) + 6); ctx.stroke();
    ctx.fillStyle = '#fff'; for (let i = 0; i < 40; i++) { const t2 = hsh(i, 1), x = front + 20 + Math.sin(t2 * Math.PI) * 120, y = H * (.06 + t2 * .26); ctx.beginPath(); ctx.arc(x + (hsh(i, 2) - .5) * 30, y, 5 + hsh(i, 3) * 12, 0, 7); ctx.fill(); }
    ctx.restore(); ctx.globalAlpha = 1;
    if (rand() < .9) addP({ x: front + 100, y: H * (.1 + rand() * .3), vx: 6 + rand() * 6, vy: -3 - rand() * 4, g: .3, drag: .98, life: 35, max: 35, col: [210, 235, 255], size: 3, trail: 2 });
    if (e > .45 && !o.b) { o.b = 1; SFX.hit(this && this.snd); FX.shake = 34; FX.kick = .1; impactFrame(90, [150, 210, 255]); }
  } },
  { name: '紅蓮鳳凰', snd: 'phoenix', cat: '華', draw(e, o, q, sc) {
    const k = easeInOut(clamp(e / .6, 0, 1)), cx = lerp(-W * .2, q.x, k), cy = lerp(H * .15, q.y - 80 * sc, k), s = Math.min(W, H) / 480, flap = Math.sin(e * 28) * .5;
    const fire = sprFire();
    if (e < .62) {
      ctx.globalCompositeOperation = 'lighter';
      for (let side of [-1, 1]) for (let i = 0; i < 16; i++) { const u = i / 16, x = cx + side * u * 260 * s, y = cy - Math.sin(u * Math.PI * .9) * (80 + flap * 120) * s + u * 40 * s; const sz = (1 - u * .5) * 1.1 * s; ctx.globalAlpha = .9; ctx.drawImage(fire, x - 64 * sz, y - 64 * sz, 128 * sz, 128 * sz); }
      for (let i = 0; i < 12; i++) { const u = i / 12, x = cx - u * 220 * s, y = cy + u * 160 * s + Math.sin(u * 8 + e * 20) * 20; const sz = (1 - u) * .9 * s; ctx.drawImage(fire, x - 64 * sz, y - 64 * sz, 128 * sz, 128 * sz); }
      glow(cx, cy, 160 * s, [255, 240, 200], 1); ctx.globalAlpha = 1; NORM();
    } else if (!o.b) { o.b = 1; SFX.hit(this && this.snd); explosion(q.x, q.y, 1.6, '255,90,40'); impactFrame(110, [255, 120, 60]); FX.shake = 32; FX.kick = .12; for (let i = 0; i < 4; i++) shell(q.x, q.y, W * (.15 + i * .23), H * .15, 2, [[255, 90, 40], [255, 220, 120]], 'chrys', i * 60); }
  } },

];
const mvBag = [];
function startMoveFx(p, color) {
  if (!mvBag.length) { // 洗牌，並讓同一類不要連續出現
    const idx = MOVE_FX.map((_, i) => i); for (let i = idx.length - 1; i > 0; i--) { const j = (rand() * (i + 1)) | 0; [idx[i], idx[j]] = [idx[j], idx[i]]; }
    for (let i = 1; i < idx.length; i++) if (MOVE_FX[idx[i]].cat === MOVE_FX[idx[i - 1]].cat) { const j = idx.findIndex((v, k) => k > i && MOVE_FX[v].cat !== MOVE_FX[idx[i - 1]].cat); if (j > 0) [idx[i], idx[j]] = [idx[j], idx[i]]; }
    mvBag.push(...idx.reverse());
  }
  const kind = mvBag.pop();
  FX.mv = { kind, p, color, t0: clock(), o: { p } };
  SFX.fx(MOVE_FX[kind].snd); BGM.duck(.55);
}
function drawMoveFx(t) {
  const m = FX.mv; if (!m) { FX.desat = decay(FX.desat || 0, .75); if (FX.tint) FX.tint.a = decay(FX.tint.a, .75); FX.bloomBoost = decay(FX.bloomBoost || 0, .7); return; }
  const e = (t - m.t0) / MV_MS; if (e >= 1) { FX.mv = null; return; }
  const def = MOVE_FX[m.kind], q = PP(m.p, STONE_T), sc = clamp(lastScale * 1.3, .8, 2.6), cols = sideCols(m.color);
  def.draw(e, m.o, q, sc, cols);
  // 招式名（小一號的毛筆字，在畫面上方）
  if (e < .75) { const a = e < .1 ? e / .1 : e > .6 ? (1 - e) / .15 : 1, k = Math.min(1, e / .1); ctx.globalAlpha = a; text(def.name, W / 2, H * .17, Math.round(Math.min(64, W * .05) * (1.6 - .6 * easeOutBack(k))), m.color === BLACK ? '#ffe3a0' : '#ffd0e4', { lw: 8 }); ctx.globalAlpha = 1; }
}
