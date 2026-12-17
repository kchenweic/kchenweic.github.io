// ============================================================
//  大奧義系統（參考 HW07 狐月翻天局的大奧義 v4 節奏，改成夏祭主題）
//   0–560    電影黑邊進場、全畫面壓暗、角色巨幅立繪高速切入（速度線＋喊招式）
//   560      招式名毛筆大字砸下：衝擊格（畫面反白）＋大震＋白閃
//   760–2450 本體特效佔滿全畫面：前搖 → 爆發（頓點：反白衝擊格＋大震＋放射光＋花火）→ 餘韻
//   2450–    黑邊退場、鏡頭彈回棋盤
//  共 13 式：夏音 6、燈真 6、雙神獸交鋒 1
// ============================================================
const BIG_MS = 2750, CUT_T = 560, BODY_T0 = 760, BODY_T1 = 2450;
const ph = (p, a, b) => clamp((p - a) / (b - a), 0, 1);
const ADD = () => { ctx.globalCompositeOperation = 'lighter'; };
const NORM = () => { ctx.globalCompositeOperation = 'source-over'; };
const hsh = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

// ---------- 畫面級衝擊：反白衝擊格、全畫面放大踢、裂痕 ----------
FX.impact = null; FX.kick = 0; FX.crack = null;
function impactFrame(ms = 110, rgb = [255, 255, 255]) { FX.impact = { t0: clock(), ms: Math.min(ms, 140), rgb }; FX.kick = Math.max(FX.kick, .07); FX.chroma = Math.max(FX.chroma || 0, .6); }
function drawImpact(t) {
  const im = FX.impact; if (!im) return;
  const e = (t - im.t0) / im.ms; if (e >= 1) { FX.impact = null; return; }
  // 衝擊格：畫面瞬間壓暗＋彩色放射線（不再整片反白，避免刺眼爆閃）
  const a = e < .3 ? 1 : 1 - (e - .3) / .7;
  ctx.fillStyle = `rgba(0,0,0,${.55 * a})`; ctx.fillRect(0, 0, W, H);
  ADD(); rays(W / 2, H / 2, 48, 30, Math.hypot(W, H), .02, `rgba(${im.rgb},${.55 * a})`, t * .001, 7); NORM();
}
function postKick() { // 整個畫面往中心放大一下再彈回（用畫布自己貼自己，成本很低）
  if (FX.kick < .003) { FX.kick = 0; return; }
  const z = 1 + FX.kick, w = cv.width, h = cv.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(cv, w * (1 - 1 / z) / 2, h * (1 - 1 / z) / 2, w / z, h / z, 0, 0, w, h);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  FX.kick = decay(FX.kick, .84);
}
function screenCrack(x, y) { FX.crack = { x, y, t0: clock() }; }
function drawCrack(t) {
  const c = FX.crack; if (!c) return; const e = (t - c.t0) / 1400; if (e >= 1) { FX.crack = null; return; }
  const a = e < .7 ? 1 : (1 - e) / .3, grow = easeOut3(clamp(e * 6, 0, 1));
  ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 3; ctx.beginPath();
  for (let k = 0; k < 14; k++) { let px = c.x, py = c.y, ang = k / 14 * Math.PI * 2 + hsh(k, 3); ctx.moveTo(px, py); for (let j = 0; j < 6; j++) { ang += (hsh(k * 7 + j, 5) - .5) * .8; const l = Math.max(W, H) * .09 * grow * (.6 + hsh(j, k)); px += Math.cos(ang) * l; py += Math.sin(ang) * l; ctx.lineTo(px, py); } }
  ctx.stroke();
  ctx.strokeStyle = `rgba(160,200,255,${a * .5})`; ctx.lineWidth = 8; ctx.stroke();
}

// ---------- 繪圖小工具 ----------
function rays(x, y, n, r0, r1, w, color, rot, seed = 1, sy = 1) {
  ctx.fillStyle = color; ctx.beginPath();
  for (let k = 0; k < n; k++) {
    const a = rot + k / n * Math.PI * 2 + (hsh(k, seed) - .5) * .3, ww = w * (.6 + hsh(k, seed + 1) * .8), rr = r1 * (.65 + hsh(k, seed + 2) * .5);
    ctx.moveTo(x + Math.cos(a - ww) * r0, y + Math.sin(a - ww) * r0 * sy); ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * sy); ctx.lineTo(x + Math.cos(a + ww) * r0, y + Math.sin(a + ww) * r0 * sy);
  }
  ctx.fill();
}
function ringE(x, y, r, sy, w, color) { if (r <= 0) return; ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.ellipse(x, y, r, r * sy, 0, 0, 7); ctx.stroke(); }
function bolt(x1, y1, x2, y2, seed, a, w = 4, rgb = '255,240,180') {
  const pts = [[x1, y1]];
  for (let k = 1; k < 10; k++) { const u = k / 10; pts.push([x1 + (x2 - x1) * u + (hsh(k, seed) - .5) * 90 * (1 - u * .4), y1 + (y2 - y1) * u]); }
  pts.push([x2, y2]);
  for (const [lw, al] of [[w * 5, .25], [w, 1]]) { ctx.strokeStyle = `rgba(${al === 1 ? '255,255,255' : rgb},${a * al})`; ctx.lineWidth = lw; ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); }
}
function toriiShape(x, y, s, color, a = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.globalAlpha = a; ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(-66, -54); ctx.quadraticCurveTo(0, -64, 66, -54); ctx.lineTo(60, -42); ctx.quadraticCurveTo(0, -50, -60, -42); ctx.closePath(); ctx.fill();
  ctx.fillRect(-52, -30, 104, 9); ctx.fillRect(-42, -46, 10, 100); ctx.fillRect(32, -46, 10, 100);
  ctx.restore(); ctx.globalAlpha = 1;
}
function foxMask(x, y, s, a = 1, eye = 0) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.globalAlpha = a;
  ctx.fillStyle = '#fbf6f0'; foxMaskPath(ctx, 0, 0, 100); ctx.fill();
  ctx.strokeStyle = '#c81e2a'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-60, -60); ctx.lineTo(-40, -30); ctx.moveTo(60, -60); ctx.lineTo(40, -30); ctx.moveTo(0, -55); ctx.lineTo(0, -25); ctx.stroke();
  ctx.fillStyle = '#c81e2a'; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * 70, -60); ctx.lineTo(sx * 72, -96); ctx.lineTo(sx * 50, -64); ctx.fill(); }
  ctx.fillStyle = '#1a0606'; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * 12, 2); ctx.quadraticCurveTo(sx * 34, -14, sx * 58, -10); ctx.quadraticCurveTo(sx * 36, 10, sx * 12, 2); ctx.fill(); }
  ctx.beginPath(); ctx.arc(0, 72, 7, 0, 7); ctx.fill();
  ctx.restore(); ctx.globalAlpha = 1;
  if (eye > 0) { ADD(); for (const sx of [-1, 1]) { glow(x + sx * 36 * s, y - 4 * s, 70 * s, [255, 60, 40], eye); glow(x + sx * 36 * s, y - 4 * s, 18 * s, [255, 240, 220], eye); } NORM(); }
}
function taikoDrum(x, y, s, hitK) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const body = ctx.createLinearGradient(-130, 0, 130, 0); body.addColorStop(0, '#4a1606'); body.addColorStop(.5, '#b0501e'); body.addColorStop(1, '#3a1004');
  ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(0, 0, 135, 150, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#f3e6c8'; ctx.beginPath(); ctx.ellipse(0, 0, 112 * (1 + hitK * .05), 126 * (1 + hitK * .05), 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#2a0a02'; ctx.lineWidth = 6; ctx.stroke();
  ctx.fillStyle = '#c81e2a'; // 三巴紋
  for (let k = 0; k < 3; k++) { ctx.save(); ctx.rotate(k * Math.PI * 2 / 3 + hitK); ctx.beginPath(); ctx.arc(0, -38, 30, 0, 7); ctx.fill(); ctx.beginPath(); ctx.moveTo(30, -38); ctx.quadraticCurveTo(40, 20, -10, 40); ctx.quadraticCurveTo(20, 0, -2, -12); ctx.fill(); ctx.restore(); }
  ctx.fillStyle = '#d9a84a'; for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; ctx.beginPath(); ctx.arc(Math.cos(a) * 124, Math.sin(a) * 138, 5, 0, 7); ctx.fill(); }
  ctx.restore();
}
function bellShape(x, y, s, swing) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(swing); ctx.scale(s, s);
  const g = ctx.createLinearGradient(-90, 0, 90, 0); g.addColorStop(0, '#7a5010'); g.addColorStop(.45, '#ffe29a'); g.addColorStop(1, '#6a4008');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 90, 0, 7); ctx.fill();
  ctx.fillStyle = '#3a2004'; ctx.fillRect(-60, 6, 120, 10); ctx.beginPath(); ctx.arc(0, 40, 14, 0, 7); ctx.fill(); ctx.fillRect(-4, 40, 8, 40);
  ctx.fillStyle = '#c81e2a'; ctx.fillRect(-10, -120, 20, 36);
  ctx.restore();
}

// ---------- 13 式本體（p＝本體進度 0~1，hit＝爆發點） ----------
const BIG = {
  // ===== 夏音（金／夜空藍） =====
  kinryu: { snd: 'dragon', name: '金龍昇天', who: 1, hit: .45, rgb: [255, 200, 90], draw(p, o) {
    const im = IMG.dragon; if (!im) return;
    const h = H * 1.25, w = h * im.width / im.height, k = easeInOut(p);
    const x = lerp(-w, W, k), y = lerp(H * .7, -H * .55, k);
    ADD(); for (let i = 0; i < 26; i++) { const u = i / 26, kk = Math.max(0, k - u * .25); glow(lerp(-w, W, kk) + w / 2, lerp(H * .7, -H * .55, kk) + h / 2, H * .22 * (1 - u), [255, 150 + u * 80, 40], .55 * (1 - u)); } NORM();
    ctx.drawImage(im, x, y, w, h);
    if (p > this.hit) { ADD(); rays(W / 2, H * .3, 40, 40, Math.hypot(W, H), .03, `rgba(255,220,120,${.5 * (1 - p)})`, p, 3); NORM(); }
  } },
  bankaryu: { snd: 'dragon', name: '萬華金龍祭', who: 1, hit: .5, rgb: [255, 190, 70], draw(p, o) {
    const im = IMG.dragon; ADD();
    for (let i = 0; i < 6; i++) { const u = (p * 2.4 + i / 6) % 1; ringE(W / 2, H * .5, u * Math.max(W, H) * .8, .5, 22 * (1 - u) + 2, `rgba(255,${180 + i * 12},80,${(1 - u) * .9})`); }
    glow(W / 2, H * .5, H * .7, [255, 170, 50], .6 * Math.sin(p * Math.PI)); NORM();
    if (im) { const k = easeOut3(clamp(p * 1.8, 0, 1)), h = H * 1.05, w = h * im.width / im.height; ctx.drawImage(im, W / 2 - w / 2, lerp(H * .9, -H * .03, k), w, h); }
    if (p > this.hit && !o.glowed) { o.glowed = 1; for (let q = 0; q < 81; q++) if (S.board[q] === BLACK) stampFx(q, BLACK); }
  } },
  senrin: { snd: 'explode', name: '千輪菊・夜空滿開', who: 1, hit: .3, rgb: [255, 230, 150], draw(p, o) {
    // 整片夜空同時開滿巨大菊花火（直接畫放射光條，保證滿畫面）
    const B = [[.2, .3, .00], [.78, .28, .06], [.5, .22, .12], [.12, .62, .2], [.88, .6, .26], [.36, .5, .34], [.64, .48, .4], [.5, .4, .55]];
    const CL = [[255, 210, 90], [110, 170, 255], [255, 120, 170], [140, 255, 170], [255, 160, 60]];
    ADD();
    B.forEach(([bx, by, st], i) => {
      const u = (p - st) / .55; if (u <= 0 || u >= 1) return;
      const big = i === 7 ? 1.9 : 1, R = Math.min(W, H) * .32 * big * easeOut3(Math.min(1, u * 1.6)), a = u < .7 ? 1 : (1 - u) / .3, col = CL[i % 5];
      const x = bx * W, y = by * H + u * u * 40, n = 56;
      for (let k = 0; k < n; k++) {
        const an = k / n * Math.PI * 2, r1 = R * (.92 + hsh(k, i) * .12), r0 = r1 * .55;
        const g = ctx.createLinearGradient(x + Math.cos(an) * r0, y + Math.sin(an) * r0, x + Math.cos(an) * r1, y + Math.sin(an) * r1);
        g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(1, `rgba(${col},${a})`);
        ctx.strokeStyle = g; ctx.lineWidth = 3.5 * big; ctx.beginPath(); ctx.moveTo(x + Math.cos(an) * r0, y + Math.sin(an) * r0); ctx.lineTo(x + Math.cos(an) * r1, y + Math.sin(an) * r1); ctx.stroke();
        if (k % 2 === 0) glow(x + Math.cos(an) * r1, y + Math.sin(an) * r1, 9 * big, [255, 255, 230], a);
      }
      glow(x, y, R * .5, col, a * .5 * (1 - u));
      if (!o['s' + i]) { o['s' + i] = 1; SFX.burst(i === 7 ? 3 : 1.4); if (i === 7) { FX.flash = .45; FX.shake = 20; } }
    });
    NORM();
  } },
  goldfall: { snd: 'goldfish', name: '金魚大瀑布', who: 1, hit: .62, rgb: [255, 140, 60], draw(p, o) {
    // 成千條金魚從天上傾瀉而下，最後化成金龍的光
    const gf = goldfishSprite(), n = fxQ === 2 ? 140 : fxQ === 1 ? 80 : 40;
    for (let i = 0; i < n; i++) {
      const lane = hsh(i, 1), sp = .8 + hsh(i, 2) * .8, y = ((p * sp * 2.2 + hsh(i, 3)) % 1.3 - .15) * H * 1.2, x = lane * W + Math.sin(p * 10 + i) * 30;
      const s = 50 + hsh(i, 4) * 70; ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 2 + Math.sin(p * 12 + i) * .3); ctx.globalAlpha = p > .85 ? (1 - p) / .15 : 1; ctx.drawImage(gf, -s, -s * .38, s * 2, s * .75); ctx.restore();
    }
    ctx.globalAlpha = 1;
    ADD(); const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(120,200,255,0)'); g.addColorStop(1, `rgba(120,200,255,${.35 * Math.sin(p * Math.PI)})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (p > this.hit) glow(W / 2, H * .5, H * (p - this.hit) * 2.5, [255, 200, 80], (1 - p) * 1.4); NORM();
  } },
  raijin: { snd: 'drum', name: '太鼓雷神', who: 1, hit: .3, rgb: [255, 240, 160], draw(p, o) {
    // 巨大太鼓三連擊，每一擊全螢幕衝擊波＋落雷
    const hits = [.12, .32, .52], s = Math.min(W, H) / 380 * easeOutBack(clamp(p * 5, 0, 1));
    let hk = 0; for (const h of hits) if (p > h && p < h + .08) hk = 1 - (p - h) / .08;
    taikoDrum(W / 2, H * .5, s * (1 - hk * .06), hk);
    hits.forEach((h, i) => {
      if (p > h && !o['h' + i]) { o['h' + i] = 1; SFX.taiko(1.6); FX.shake = 26; impactFrame(90, [255, 230, 140]); if (i === 2) screenCrack(W / 2, H / 2); }
      const u = (p - h) / .35; if (u > 0 && u < 1) { ADD(); ringE(W / 2, H * .5, u * Math.max(W, H), .9, 30 * (1 - u) + 2, `rgba(255,200,90,${1 - u})`); NORM(); }
    });
    ADD(); for (let k = 0; k < 5; k++) if (hsh(k, Math.floor(p * 14)) > .55) bolt(W * (.1 + k * .2), 0, W / 2 + (k - 2) * 60, H * .45, Math.floor(p * 30) + k, 1, 5); NORM();
  } },
  meteor: { snd: 'meteor', name: '流星花火雨', who: 1, hit: .55, rgb: [255, 200, 120], draw(p, o) {
    ADD();
    const n = fxQ === 2 ? 60 : 32;
    for (let i = 0; i < n; i++) {
      const u = (p * 1.6 + hsh(i, 9)) % 1, x0 = W * (hsh(i, 1) * 1.4 - .2), x = x0 - u * W * .6, y = -100 + u * H * 1.3;
      const len = 160 + hsh(i, 2) * 200, c = i % 3 === 0 ? [120, 180, 255] : [255, 200, 90];
      const g = ctx.createLinearGradient(x, y, x + len * .5, y - len * .8); g.addColorStop(0, `rgba(255,255,255,.95)`); g.addColorStop(.2, `rgba(${c},.8)`); g.addColorStop(1, `rgba(${c},0)`);
      ctx.strokeStyle = g; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len * .5, y - len * .8); ctx.stroke(); glow(x, y, 26, c, .9);
    }
    NORM();
    if (p > this.hit && !o.boom) { o.boom = 1; for (let i = 0; i < 7; i++) firework(W * (.1 + i * .13), H * (.55 + hsh(i, 4) * .3), 1.6, [[255, 210, 90], [120, 180, 255]], 'crackle'); }
  } },
  // ===== 燈真（櫻粉／狐火藍） =====
  tenko: { snd: 'fox', name: '九尾天狐降世', who: 2, hit: .78, rgb: [150, 210, 255], draw(p, o) { o.beast = 'fox_moon'; drawBeast(o, 650 + p * 1700, false, C_W, 1); } },
  hyakki: { snd: 'onibi', name: '狐火百鬼提燈', who: 2, hit: .78, rgb: [130, 200, 255], draw(p, o) { o.beast = 'fox_lanterns'; drawBeast(o, 650 + p * 1700, false, C_W, 1); } },
  torii: { snd: 'sakura', name: '千本鳥居・櫻吹雪', who: 2, hit: .7, rgb: [255, 150, 190], draw(p, o) {
    // 鳥居隧道迎面衝來，櫻花暴風
    for (let i = 7; i >= 0; i--) {
      const z = ((i / 8 + p * 1.6) % 1), s = .15 + z * z * 3.2, a = clamp((1 - z) * 4, 0, 1) * clamp(z * 4, 0, 1) * .95;
      toriiShape(W / 2, H * .55, s * Math.min(W, H) / 220, `rgb(${200 + i * 5},${30 + i * 4},${40})`, a);
    }
    if (!SPR.petal) { const c = makeCanvas(40, 40), g = c.getContext('2d'); g.fillStyle = '#ffb7d0'; sakuraPath(g, 20, 20, 18); g.fill(); SPR.petal = c; }
    const n = fxQ === 2 ? 160 : 80;
    for (let i = 0; i < n; i++) { const u = (p * 2 + hsh(i, 1)) % 1, ang = hsh(i, 2) * Math.PI * 2, r = u * u * Math.max(W, H) * .9; const s = 12 + u * 36; ctx.globalAlpha = 1 - u * .5; ctx.drawImage(SPR.petal, W / 2 + Math.cos(ang) * r - s / 2, H * .5 + Math.sin(ang) * r * .7 - s / 2, s, s); }
    ctx.globalAlpha = 1;
  } },
  menso: { snd: 'hannya', name: '狐面百面相', who: 2, hit: .62, rgb: [255, 80, 60], draw(p, o) {
    // 幾十個狐面圍成漩渦旋轉，最後一個巨大狐面撲向鏡頭、眼睛發紅光
    const n = 24;
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + p * 4, r = Math.min(W, H) * (.42 - p * .2); foxMask(W / 2 + Math.cos(a) * r * 1.4, H * .5 + Math.sin(a) * r, .28, clamp(1 - p * 1.2, 0, 1)); }
    const k = clamp((p - .35) / .3, 0, 1);
    if (k > 0) foxMask(W / 2, H * .5, Math.min(W, H) / 230 * (.3 + easeIn3(k) * 1.6), 1, p > this.hit ? 1 : k);
    if (p > this.hit && !o.scream) { o.scream = 1; screenCrack(W / 2, H * .45); }
  } },
  suzu: { snd: 'bell', name: '鈴音結界', who: 2, hit: .4, rgb: [255, 225, 150], draw(p, o) {
    // 巨大金鈴搖響，音波一圈圈擴散成結界
    const sw = Math.sin(p * 18) * .35 * (1 - p);
    bellShape(W / 2, H * .38, Math.min(W, H) / 340, sw);
    ADD();
    for (let i = 0; i < 7; i++) { const u = (p * 2.6 + i / 7) % 1; ringE(W / 2, H * .45, u * Math.max(W, H) * .75, .55, 10 * (1 - u) + 1, `rgba(255,230,160,${(1 - u) * .9})`); }
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + p; const x = W / 2 + Math.cos(a) * W * .38, y = H * .5 + Math.sin(a) * H * .3; glow(x, y, 50, [255, 160, 200], .8); }
    NORM();
    if (p > this.hit && !o.ding) { o.ding = 1; SFX.ko(); }
  } },
  yomeiri: { snd: 'rain', name: '狐之嫁入・天氣雨', who: 2, hit: .55, rgb: [160, 220, 255], draw(p, o) {
    // 晴天下雨：銀色雨絲＋一整列藍色狐火提燈從畫面橫越
    ADD(); ctx.strokeStyle = 'rgba(200,230,255,.55)'; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < (fxQ === 2 ? 220 : 110); i++) { const x = hsh(i, 1) * W, y = ((p * 3 + hsh(i, 2)) % 1) * H; ctx.moveTo(x, y); ctx.lineTo(x - 10, y + 40); }
    ctx.stroke(); NORM();
    if (!SPR.lanternFox) SPR.lanternFox = makeLantern('#5ab8ff');
    for (let i = 0; i < 14; i++) { const x = lerp(W + 100, -W * 1.2, p) + i * 120, y = H * .66 + Math.sin(i + p * 10) * 14; ADD(); glow(x, y, 110, [110, 190, 255], .7); NORM(); ctx.drawImage(SPR.lanternFox, x - 30, y - 46, 60, 92); }
    if (IMG.fox) { const h = H * .8, w = h * IMG.fox.width / IMG.fox.height; ctx.globalAlpha = .95; ctx.drawImage(IMG.fox, lerp(W + 40, -w - 200, p), H * .12, w, h); ctx.globalAlpha = 1; }
    ADD(); glow(W * .8, H * .15, H * .4, [255, 250, 220], .5); NORM();
  } },
  // ===== 雙方 =====
  clash: { snd: 'phoenix', name: '雙神獸交鋒', who: 0, hit: .55, rgb: [255, 255, 255], draw(p, o) { o.beast = 'clash'; drawBeast(o, 650 + p * 1700, true, C_B, 1); } },
};
const BIG_LIST = { 1: ['kinryu', 'senrin', 'raijin', 'bankaryu', 'goldfall', 'meteor'], 2: ['tenko', 'torii', 'menso', 'hyakki', 'suzu', 'yomeiri'] };
const bigIdx = { 1: 0, 2: 0 };
const SHOUT = { 1: ['看我的——！', '夜空，全部點亮吧！', '這一招，接好了！'], 2: ['呵呵，燒起來吧。', '逃不掉的喔。', '讓妳見識狐狸的力量。'] };

function startBig(color, key) {
  key = key || BIG_LIST[color][bigIdx[color]++ % BIG_LIST[color].length];
  const def = BIG[key], who = color === BLACK ? 'b' : 'w';
  FX.big = { key, def, color, t0: clock(), o: {}, stamped: false, hitDone: false };
  FX.banners = []; SFX.cutin(); SFX.fx('bigRise'); BGM.duck(.8);
  setPose(who, 'talk', BIG_MS); CH[who].talk = clock() + 1400;
  Voice.say(who, def.name + '！', true);
  return BIG_MS;
}
function drawBig(t) {
  const B = FX.big; if (!B) return;
  const e = t - B.t0; if (e > BIG_MS) { FX.big = null; return; }
  const black = B.color === BLACK, cols = sideCols(B.color), def = B.def;
  const inA = clamp(e / 220, 0, 1), outA = e > BIG_MS - 300 ? (BIG_MS - e) / 300 : 1, a = Math.min(inA, outA);
  // 1) 壓暗＋電影黑邊
  ctx.fillStyle = `rgba(3,1,10,${.78 * a})`; ctx.fillRect(0, 0, W, H);
  // 2) 本體
  if (e > BODY_T0 && e < BODY_T1 + 250) {
    const p = clamp((e - BODY_T0) / (BODY_T1 - BODY_T0), 0, 1);
    if (!B.sndDone) { B.sndDone = true; SFX.fx(def.snd); }
    ctx.globalAlpha = 1; def.draw(p, B.o); ctx.globalAlpha = 1; NORM();
    if (p >= def.hit && !B.hitDone) {
      B.hitDone = true; impactFrame(120, def.rgb); FX.shake = 30; FX.flash = .5; FX.flashRGB = def.rgb; FX.kick = .12; SFX.fx('bigHit'); BGM.duck(.8);
      for (let k = 0; k < 6; k++) shell(W * (.1 + k * .16), H + 10, W * (.1 + hsh(k, 7) * .8), H * (.1 + hsh(k, 8) * .3), 1.6 + hsh(k, 9), [def.rgb, cols[1]], pickc(['chrys', 'peony', 'ring', 'crackle']), k * 60);
    }
  }
  // 3) 角色巨幅切入（0–560ms），之後縮到角落
  const bar = H * .11 * a; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
  if (e < CUT_T + 200) {
    const k = clamp(e / CUT_T, 0, 1), dir = black ? -1 : 1;
    ADD(); ctx.globalAlpha = (1 - k * .3) * a;
    rays(black ? W * .25 : W * .75, H * .5, 70, 60, Math.hypot(W, H), .012, black ? 'rgba(255,210,120,.6)' : 'rgba(255,160,210,.6)', e * .002, 5);
    ctx.globalAlpha = 1; NORM();
    const im = IMG[(black ? 'kanon' : 'toma') + '_talk'];
    if (im) {
      const h = H * 1.25, w = h * im.width / im.height, slide = (1 - easeOut3(clamp(e / 260, 0, 1))) * W * .6 * dir;
      const x = (black ? W * .02 : W * .98 - w) + slide, y = H * .02 - h * .08;
      ctx.globalAlpha = a * (e > CUT_T ? 1 - (e - CUT_T) / 200 : 1);
      ADD(); glow(x + w / 2, y + h * .3, h * .5, cols[1], .5); NORM();
      ctx.drawImage(im, x, y, w, h); ctx.globalAlpha = 1;
      // 喊聲
      text(SHOUT[B.color][bigIdx[B.color] % 3], black ? W * .66 : W * .34, H * .78, Math.min(44, W * .035), '#fff', { lw: 7 });
    }
  }
}
function drawBigTitle(t) {
  const B = FX.big; if (!B) return;
  const e = t - B.t0, black = B.color === BLACK, cols = sideCols(B.color), def = B.def;
  const a = Math.min(clamp(e / 220, 0, 1), e > BIG_MS - 300 ? (BIG_MS - e) / 300 : 1);
  // 4) 招式名毛筆大字砸下
  if (e > CUT_T) {
    if (!B.stamped) { B.stamped = true; impactFrame(90, cols[1]); FX.shake = 22; SFX.stamp(); FX.kick = .09; }
    const k = clamp((e - CUT_T) / 160, 0, 1), fs = Math.min(150, W * .11) * (1 + (1 - easeOutBack(k)) * 2.2);
    const ty = e < BODY_T0 ? H * .45 : H * .14, tx = W / 2;
    ctx.globalAlpha = a * k;
    ctx.font = `bold ${fs}px ${BRUSH}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ADD(); glow(tx, ty, fs * 2.5, cols[1], .5); NORM();
    ctx.lineWidth = fs * .16; ctx.strokeStyle = 'rgba(0,0,0,.95)'; ctx.strokeText(def.name, tx, ty);
    const gr = ctx.createLinearGradient(0, ty - fs / 2, 0, ty + fs / 2); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.45, `rgb(${cols[1]})`); gr.addColorStop(1, `rgb(${cols[0]})`);
    ctx.fillStyle = gr; ctx.fillText(def.name, tx, ty);
    text((black ? '夏音' : '燈真') + '・奧義', tx, ty + fs * .7, Math.round(fs * .26), '#fff');
    ctx.globalAlpha = 1;
  }
}

// 奧義中的電影鏡頭：繞棋盤轉一段＋拉近
function bigCamera(t) {
  const B = FX.big; if (!B) return false;
  const e = clamp((t - B.t0) / BIG_MS, 0, 1);
  cam.yawExtra *= .9; cam.pitchExtra *= .9;   // 大奧義時畫面全被特效蓋住，鏡頭不動（省效能）
  return true;
}
