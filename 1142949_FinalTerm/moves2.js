// ============================================================
//  落子奧義 第三批：重做 6 招（爆炎花火彈、炎之龍捲、紅蓮鳳凰、百鬼夜行、大太刀一閃、地裂熔光）
//  ＋ 新增 8 招（天狗神風、冰室風鈴、天之巨眼、月蝕闇渦、萬發齊放、八咫神鏡、鯉躍龍門、陰陽五芒結界）
//  每招的畫面語言都不同：不再用同一種火球貼圖重複
// ============================================================
function replaceMove(name, def) { const i = MOVE_FX.findIndex(m => m.name === name); if (i >= 0) MOVE_FX[i] = Object.assign({ name }, def); else MOVE_FX.push(Object.assign({ name }, def)); }
const SW = (e, a, b) => clamp((e - a) / (b - a), 0, 1);

// 花火玉（紙球＋導火線）
function drawShellBall(x, y, r, rot, fuse) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  const g = ctx.createRadialGradient(-r * .35, -r * .35, r * .1, 0, 0, r); g.addColorStop(0, '#f5e0b0'); g.addColorStop(.6, '#c89a52'); g.addColorStop(1, '#5a3a14');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(80,40,10,.6)'; ctx.lineWidth = r * .04; for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.ellipse(0, 0, r, r * Math.abs(Math.cos(i * .4)), i * .4, 0, 7); ctx.stroke(); }
  ctx.fillStyle = '#c81e2a'; ctx.font = `bold ${r * .7}px ${BRUSH}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('尺', 0, 0);
  ctx.strokeStyle = '#3a2008'; ctx.lineWidth = r * .08; ctx.beginPath(); ctx.moveTo(0, -r); ctx.quadraticCurveTo(r * .3, -r * 1.4, r * .1, -r * 1.7); ctx.stroke();
  ctx.restore();
  if (fuse) { ADD(); const fx = x + Math.sin(rot) * r * 1.7, fy = y - Math.cos(rot) * r * 1.7; glow(fx, fy, r * .9, [255, 200, 90], 1); glow(fx, fy, r * .3, [255, 255, 230], 1); NORM(); for (let i = 0; i < 3; i++) addP({ x: fx, y: fy, vx: (rand() - .5) * 6, vy: (rand() - .5) * 6, g: .15, drag: .9, life: 14, max: 14, col: [255, 220, 140], size: 1.6, trail: 2.5, crack: true }); }
}
// 畫一個巨大的「牡丹＋菊」雙層花火（直接畫線，滿畫面）
function megaBurst(x, y, R, u, cols, n = 64, seed = 1) {
  const a = u < .65 ? 1 : (1 - u) / .35, k = easeOut3(Math.min(1, u * 1.5));
  ADD();
  for (let layer = 0; layer < 2; layer++) {
    const rr = R * k * (layer ? .55 : 1), col = cols[layer % cols.length];
    for (let i = 0; i < n; i++) {
      const an = i / n * Math.PI * 2 + layer * .05, r1 = rr * (.9 + hsh(i, seed + layer) * .15), r0 = r1 * (layer ? .2 : .6), droop = u * u * 60;
      const x1 = x + Math.cos(an) * r1, y1 = y + Math.sin(an) * r1 + droop;
      const gr = ctx.createLinearGradient(x + Math.cos(an) * r0, y + Math.sin(an) * r0, x1, y1); gr.addColorStop(0, `rgba(${col},0)`); gr.addColorStop(1, `rgba(${col},${a})`);
      ctx.strokeStyle = gr; ctx.lineWidth = layer ? 3 : 4.5; ctx.beginPath(); ctx.moveTo(x + Math.cos(an) * r0, y + Math.sin(an) * r0 + droop * .5); ctx.lineTo(x1, y1); ctx.stroke();
      if ((i + layer) % 2 === 0) glow(x1, y1, layer ? 8 : 12, [255, 255, 235], a * (Math.sin(u * 40 + i) > -.3 ? 1 : .3));
    }
  }
  glow(x, y, R * .5 * (1 - u), cols[0], a * .6);
  NORM();
}

// ===================== 重做 =====================
replaceMove('爆炎花火彈', { snd: 'shellball', cat: '爆', draw(e, o, q, sc) {
  // 一顆巨大的「尺玉」花火彈從天而降，導火線嘶嘶燒，砸在棋子上 → 滿畫面雙層巨型花火＋二段爆
  const land = .28;
  if (e < land) {
    const k = easeIn3(e / land), r = Math.min(W, H) * .12 * (1.6 - k * .6);
    drawShellBall(q.x, lerp(-r * 2, q.y - r * .6, k), r, e * 14, true);
    ctx.fillStyle = `rgba(0,0,0,${.4 * k})`; ctx.fillRect(0, 0, W, H);
  } else {
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); impactFrame(120, [255, 230, 160]); FX.shake = 34; FX.kick = .14; FX.flash = .5; FX.flashRGB = [255, 240, 200]; FX.bloomBoost = 1.2; }
    const u = SW(e, land, 1);
    megaBurst(q.x, q.y - 40 * sc, Math.max(W, H) * .55, u, [[255, 90, 120], [120, 200, 255]], 72, 3);
    if (u > .3) megaBurst(W * .2, H * .3, Math.min(W, H) * .35, SW(u, .3, 1), [[255, 210, 90], [255, 255, 255]], 48, 7);
    if (u > .4) megaBurst(W * .8, H * .28, Math.min(W, H) * .35, SW(u, .4, 1), [[160, 255, 160], [255, 255, 255]], 48, 9);
    if (u > .3 && !o.c) { o.c = 1; SFX.hit('explode'); FX.shake = 22; }
  }
} });
replaceMove('炎之龍捲', { snd: 'tornado', cat: '爆', draw(e, o, q, sc) {
  // 全畫面中央升起巨大火焰龍捲：一圈圈旋轉的火環從地面往天空疊高，把燈籠、火星全部捲進去
  const a = e < .1 ? e / .1 : e > .85 ? (1 - e) / .15 : 1, cx = W / 2, base = H * 1.02;
  ctx.fillStyle = `rgba(30,6,0,${.55 * a})`; ctx.fillRect(0, 0, W, H);
  ADD();
  const rings = 26;
  for (let i = 0; i < rings; i++) {
    const u = i / rings, y = base - u * H * 1.05 * Math.min(1, e * 2.5), rx = (60 + u * u * W * .42) * (1 + Math.sin(e * 8 + u * 6) * .08), wob = Math.sin(e * 6 + u * 9) * 60 * u;
    const spin = e * 30 + u * 8;
    for (let k = 0; k < 2; k++) {
      ctx.strokeStyle = `rgba(255,${120 + u * 100 | 0},${30 + k * 40},${a * (.65 - k * .25)})`; ctx.lineWidth = 10 + u * 18 - k * 6;
      ctx.beginPath(); ctx.ellipse(cx + wob, y, rx, rx * .22, 0, spin % (Math.PI * 2), spin % (Math.PI * 2) + Math.PI * 1.3); ctx.stroke();
    }
  }
  glow(cx, base - H * .1, W * .35, [255, 120, 30], .6 * a);
  NORM();
  if (!SPR.lanternR) SPR.lanternR = makeLantern('#ff6a3a');
  for (let i = 0; i < 10; i++) { const ang = e * 9 + i * .63, u = ((e * .8 + i / 10) % 1), r = (80 + u * W * .35), x = cx + Math.cos(ang) * r, y = base - u * H; const s = 40; ctx.globalAlpha = a; ctx.drawImage(SPR.lanternR, x - s / 3, y - s / 2, s * .66, s); }
  ctx.globalAlpha = 1;
  if (rand() < .9) addP({ x: cx + (rand() - .5) * W * .6, y: H, vx: (rand() - .5) * 4, vy: -8 - rand() * 10, g: -.05, drag: .98, life: 50, max: 50, col: [255, 180, 80], size: 3, trail: 4 });
  if (!o.b) { o.b = 1; SFX.hit(this && this.snd); FX.shake = 18; }
  if (e > .8 && !o.c) { o.c = 1; impactFrame(100, [255, 150, 60]); FX.shake = 30; FX.kick = .12; for (let i = 0; i < 12; i++) { const an = i / 12 * Math.PI * 2; addSp({ img: sprWave(), x: cx, y: H * .5, life: 30, s0: .3, s1: 7, a0: .7 }); break; } }
} });
replaceMove('紅蓮鳳凰', { snd: 'phoenix', cat: '華', draw(e, o, q, sc) {
  // 有完整翅膀造型的鳳凰：從畫面右上俯衝，翅膀拍動、身後拖著長長的金紅飄帶，撞進棋子後浴火重生（羽毛雨）
  const s = Math.min(W, H) / 400, hitE = .55;
  if (e < hitE) {
    const k = easeInOut(e / hitE), cx = lerp(W * 1.15, q.x, k), cy = lerp(-H * .1, q.y - 60 * sc, k) - Math.sin(k * Math.PI) * H * .15, flap = Math.sin(e * 30);
    // 飄帶
    ADD();
    for (let r = 0; r < 3; r++) { ctx.strokeStyle = `rgba(255,${140 + r * 50},${60 + r * 30},.8)`; ctx.lineWidth = (16 - r * 4) * s; ctx.beginPath(); for (let i = 0; i <= 24; i++) { const kk = Math.max(0, k - i * .02), x = lerp(W * 1.15, q.x, kk) + i * 8 * s, y = lerp(-H * .1, q.y - 60 * sc, kk) - Math.sin(kk * Math.PI) * H * .15 + Math.sin(i * .6 + e * 20 + r) * 14 * s; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); }
    NORM();
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-.5); ctx.scale(s, s);
    for (const side of [-1, 1]) { // 翅膀：多層羽片
      for (let l = 0; l < 3; l++) {
        const g = ctx.createLinearGradient(0, 0, side * 200, -100); g.addColorStop(0, '#fff3b0'); g.addColorStop(.5, l ? '#ff7a20' : '#ffb030'); g.addColorStop(1, '#c81e10');
        ctx.fillStyle = g; ctx.globalAlpha = .9 - l * .2; ctx.beginPath(); ctx.moveTo(0, 0);
        const span = 210 - l * 40, lift = (90 - l * 20) * flap;
        for (let f = 0; f <= 6; f++) { const u = f / 6; ctx.lineTo(side * span * u, -lift * u - Math.sin(u * Math.PI) * 40 + (f % 2 ? 20 : 0)); }
        ctx.quadraticCurveTo(side * span * .5, 30, 0, 18); ctx.fill();
      }
    }
    ctx.globalAlpha = 1; ctx.fillStyle = '#fff0c0'; ctx.beginPath(); ctx.ellipse(0, 0, 26, 60, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(0, -64, 20, 0, 7); ctx.fill();
    ctx.fillStyle = '#ff9a20'; ctx.beginPath(); ctx.moveTo(-6, -84); ctx.lineTo(0, -120); ctx.lineTo(6, -84); ctx.fill();
    ctx.restore();
    ADD(); glow(cx, cy, 160 * s, [255, 170, 60], .7); NORM();
  } else {
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); impactFrame(120, [255, 150, 60]); FX.shake = 34; FX.kick = .13; FX.bloomBoost = 1.2; const f = sprFeather(); for (let i = 0; i < 90; i++) addSp({ img: f, x: q.x + (rand() - .5) * 100, y: q.y, vx: (rand() - .5) * 18, vy: -8 - rand() * 14, g: .25, drag: .96, life: 80, s0: .5, s1: .8, rot: rand() * 7, vr: (rand() - .5) * .2 }); }
    const u = SW(e, hitE, 1);
    ADD(); for (let i = 0; i < 3; i++) ringE(q.x, q.y, u * Math.max(W, H) * (.5 + i * .2), .45, 20 * (1 - u), `rgba(255,${150 + i * 40},60,${1 - u})`); rays(q.x, q.y, 30, 30, Math.max(W, H) * u, .04, `rgba(255,200,100,${.6 * (1 - u)})`, u, 4); NORM();
  }
} });
// 妖怪剪影
function yokai(kind, x, y, s, a, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.globalAlpha = a; ctx.fillStyle = '#050003';
  if (kind === 0) { // 提燈小僧（燈籠妖：一隻大眼＋長舌）
    ctx.fillStyle = '#d84a20'; ctx.beginPath(); ctx.ellipse(0, -90, 48, 70, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(60,10,0,.6)'; ctx.lineWidth = 3; for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.ellipse(0, -90 + i * 18, 48 * Math.cos(i * .35), 4, 0, 0, 7); ctx.stroke(); }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, -110, 20, 14, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(Math.sin(t * .01) * 6, -110, 7, 0, 7); ctx.fill();
    ctx.fillStyle = '#ff3060'; ctx.beginPath(); ctx.moveTo(-10, -70); ctx.quadraticCurveTo(0, -20 + Math.sin(t * .02) * 10, 14, -40); ctx.quadraticCurveTo(10, -60, 10, -70); ctx.fill();
    ADD(); glow(0, -90, 110, [255, 140, 60], .8 * a); NORM();
  } else if (kind === 1) { // 唐傘妖（一隻腳、一隻眼的傘）
    const hop = Math.abs(Math.sin(t * .015)) * 20;
    ctx.translate(0, -hop); ctx.fillStyle = '#3a0a28'; ctx.beginPath(); ctx.moveTo(-80, -60); ctx.quadraticCurveTo(0, -200, 80, -60); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#a04070'; ctx.lineWidth = 3; for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(0, -150); ctx.lineTo(i * 26, -62); ctx.stroke(); }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, -100, 16, 20, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#c00'; ctx.beginPath(); ctx.arc(0, -98, 8, 0, 7); ctx.fill();
    ctx.fillStyle = '#ff6090'; ctx.beginPath(); ctx.ellipse(0, -70, 12, 22, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = '#050003'; ctx.fillRect(-5, -60, 10, 60); ctx.beginPath(); ctx.ellipse(0, 2, 18, 8, 0, 0, 7); ctx.fill();
  } else if (kind === 2) { // 赤鬼（角＋狼牙棒）
    ctx.fillStyle = '#5a0808'; ctx.beginPath(); ctx.ellipse(0, -90, 58, 95, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(0, -210, 44, 0, 7); ctx.fill();
    ctx.fillStyle = '#e8d8b0'; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * 24, -240); ctx.lineTo(sx * 40, -300); ctx.lineTo(sx * 8, -248); ctx.fill(); }
    ctx.fillStyle = '#fff'; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * 18, -188); ctx.lineTo(sx * 12, -168); ctx.lineTo(sx * 6, -188); ctx.fill(); }
    ctx.fillStyle = '#1a1008'; ctx.save(); ctx.translate(70, -130); ctx.rotate(-.5 + Math.sin(t * .01) * .2); ctx.fillRect(-8, -150, 16, 170); ctx.beginPath(); ctx.ellipse(0, -150, 22, 60, 0, 0, 7); ctx.fill(); ctx.restore();
    ADD(); for (const sx of [-1, 1]) { glow(sx * 16, -216, 30, [255, 230, 60], a); } NORM();
  } else { // 轆轤首（長脖子女妖）
    ctx.fillStyle = '#1a0a20'; ctx.beginPath(); ctx.ellipse(0, -70, 40, 75, 0, 0, 7); ctx.fill();
    const nx = Math.sin(t * .006) * 80, ny = -330 - Math.sin(t * .004) * 40;
    ctx.strokeStyle = '#e8dcd0'; ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(0, -140); ctx.bezierCurveTo(60, -220, -80, -260, nx, ny); ctx.stroke();
    ctx.fillStyle = '#f0e8e0'; ctx.beginPath(); ctx.ellipse(nx, ny - 20, 26, 32, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#050003'; ctx.beginPath(); ctx.ellipse(nx, ny - 40, 34, 26, 0, Math.PI, 0); ctx.fill(); ctx.fillRect(nx - 34, ny - 40, 10, 70); ctx.fillRect(nx + 24, ny - 40, 10, 70);
    ADD(); for (const sx of [-1, 1]) glow(nx + sx * 10, ny - 22, 16, [255, 30, 30], a); NORM();
  }
  ctx.restore(); ctx.globalAlpha = 1;
}
replaceMove('百鬼夜行', { snd: 'parade', cat: '恐', draw(e, o, q, sc) {
  // 紅霧中，提燈小僧、唐傘妖、赤鬼、轆轤首組成的隊伍從右往左遊行；最後一張巨大鬼臉從背景浮出
  const a = Math.sin(e * Math.PI), t = clock();
  const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, `rgba(20,0,16,${.85 * a})`); bg.addColorStop(.7, `rgba(90,10,30,${.8 * a})`); bg.addColorStop(1, `rgba(160,30,40,${.8 * a})`);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  if (e > .45) { // 背景巨大鬼面
    const k = SW(e, .45, .75), im = sprHannya(), s2 = Math.min(W, H) / 520 * 1.4;
    ctx.globalAlpha = k * .55 * a; ctx.drawImage(im, W / 2 - im.width * s2 / 2, H * .02, im.width * s2, im.height * s2); ctx.globalAlpha = 1;
    ADD(); for (const sx of [-1, 1]) glow(W / 2 + sx * 50 * s2 * 1.55, H * .02 + 270 * s2, 90 * s2, [255, 20, 10], k * a); NORM();
  }
  ADD(); glow(W / 2, H, W * .6, [255, 60, 30], .55 * a); NORM();
  const s = H / 520;
  for (let i = 0; i < 10; i++) {
    const kind = i % 4, x = lerp(W + 250, -W * 1.6, e) + i * 230 * s + (kind === 2 ? 40 : 0), y = H * (.97 - (i % 2) * .05);
    yokai(kind, x, y, s * (kind === 2 ? 1.25 : 1), a, t + i * 400);
  }
  // 低霧
  for (let i = 0; i < 6; i++) { const x = ((e * .3 + i / 6) % 1) * W * 1.4 - W * .2, g = ctx.createRadialGradient(x, H * .95, 0, x, H * .95, 260); g.addColorStop(0, `rgba(200,120,140,${.3 * a})`); g.addColorStop(1, 'rgba(200,120,140,0)'); ctx.fillStyle = g; ctx.fillRect(x - 260, H * .7, 520, H * .3); }
  if (e > .5 && !o.c) { o.c = 1; impactFrame(90, [255, 40, 30]); FX.shake = 28; SFX.scream(); }
} });
replaceMove('大太刀一閃', { snd: 'slash3', cat: '緊', draw(e, o, q, sc) {
  // 先慢動作蓄刀（黑白＋心跳），三刀交叉劈開整個畫面，碎片向外飛散再合回
  const cuts = [[-.05, .95, 1.05, .05, .2], [-.05, .1, 1.05, .9, .3], [.5, -.05, .5, 1.05, .4]];
  if (e < .2) { FX.desat = .9; ctx.fillStyle = `rgba(0,0,0,${e * 2.5})`; ctx.fillRect(0, 0, W, H); const k = e / .2; ADD(); glow(q.x, q.y, 80 + k * 200, [200, 230, 255], k); NORM(); text('居合', W / 2, H * .5, Math.min(140, W * .1), '#fff', { lw: 10 }); return; }
  FX.desat = 0;
  for (let i = 0; i < 3; i++) {
    const [x0, y0, x1, y1, st] = cuts[i], k = SW(e, st, st + .05);
    if (k > 0 && !o['c' + i]) { o['c' + i] = 1; impactFrame(80, [255, 255, 255]); FX.shake = 34; FX.kick = .12; SFX.hit('slash'); for (let j = 0; j < 40; j++) { const u = rand(); addP({ x: lerp(x0, x1, u) * W, y: lerp(y0, y1, u) * H, vx: (rand() - .5) * 14, vy: (rand() - .5) * 14, g: .2, drag: .95, life: 40, max: 40, col: [255, 250, 220], size: 2.6, trail: 3.5 }); } }
    if (k > 0) {
      const fade = 1 - SW(e, st + .05, .95);
      ADD(); ctx.strokeStyle = `rgba(255,255,255,${fade})`; ctx.lineWidth = 12 * fade + 2; ctx.beginPath(); ctx.moveTo(x0 * W, y0 * H); ctx.lineTo(lerp(x0, x1, k) * W, lerp(y0, y1, k) * H); ctx.stroke();
      ctx.strokeStyle = `rgba(150,200,255,${fade * .6})`; ctx.lineWidth = 34 * fade; ctx.stroke(); NORM();
    }
  }
  // 畫面碎片錯位（用畫布自己的影像切成四塊往外推）
  const sep = Math.sin(SW(e, .42, .9) * Math.PI) * 60;
  if (sep > 1) {
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); const w = cv.width, h = cv.height;
    const quads = [[[0, 0], [w, 0], [w / 2, h / 2]], [[w, 0], [w, h], [w / 2, h / 2]], [[w, h], [0, h], [w / 2, h / 2]], [[0, h], [0, 0], [w / 2, h / 2]]], dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    const snap = SPR.slashSnap || (SPR.slashSnap = makeCanvas(w, h)); if (snap.width !== w || snap.height !== h) { snap.width = w; snap.height = h; }
    snap.getContext('2d').drawImage(cv, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    quads.forEach((qd, i) => { ctx.save(); ctx.beginPath(); qd.forEach(([x, y], j) => j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.translate(dirs[i][0] * sep * dpr, dirs[i][1] * sep * dpr); ctx.clip(); ctx.drawImage(snap, 0, 0); ctx.restore(); });
    ctx.restore();
  }
  if (e > .5) { const k = SW(e, .5, .62); ctx.globalAlpha = 1 - SW(e, .8, 1); text('一閃', W / 2, H * .45, Math.min(220, W * .17) * (1.8 - .8 * easeOutBack(k)), '#ffffff', { lw: 14 }); ctx.globalAlpha = 1; }
} });
replaceMove('地裂熔光', { snd: 'quake', cat: '爆', draw(e, o, q, sc) {
  // 大地震：整個畫面裂開、裂縫湧出岩漿，岩漿柱從裂縫噴發，石塊四射，棋盤被震得上下跳
  const a = e < .85 ? 1 : (1 - e) / .15;
  cam.introRise = Math.sin(e * 60) * 14 * (1 - e);
  ctx.fillStyle = `rgba(40,8,0,${.45 * a})`; ctx.fillRect(0, 0, W, H);
  // 全畫面熔岩裂縫
  if (!o.cr) { o.cr = []; for (let k = 0; k < 9; k++) { const pts = [[q.x, q.y]]; let x = q.x, y = q.y, ang = k / 9 * Math.PI * 2 + rand() * .4; for (let j = 0; j < 9; j++) { ang += (rand() - .5) * .7; const l = Math.max(W, H) * .07 * (.6 + rand()); x += Math.cos(ang) * l; y += Math.sin(ang) * l * .7; pts.push([x, y]); } o.cr.push(pts); } }
  const grow = Math.min(1, e * 4);
  for (const pts of o.cr) {
    const n = Math.max(2, Math.floor(pts.length * grow));
    for (const [lw, col] of [[26, `rgba(255,60,0,${.35 * a})`], [12, `rgba(255,140,20,${.9 * a})`], [4, `rgba(255,245,200,${a})`]]) {
      ctx.globalCompositeOperation = lw > 20 ? 'lighter' : 'source-over'; ctx.strokeStyle = col; ctx.lineWidth = lw * sc * .6; ctx.lineJoin = 'round'; ctx.beginPath(); pts.slice(0, n).forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
    }
  }
  NORM();
  // 岩漿柱
  if (e > .2) for (let k = 0; k < o.cr.length; k += 2) { const [x, y] = o.cr[k][Math.min(o.cr[k].length - 1, 4)], hh = Math.sin(SW(e, .2, .9) * Math.PI) * H * .5; const g = ctx.createLinearGradient(0, y, 0, y - hh); g.addColorStop(0, `rgba(255,230,150,${a})`); g.addColorStop(.4, `rgba(255,110,20,${a * .9})`); g.addColorStop(1, 'rgba(200,30,0,0)'); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - 30 * sc, y); ctx.quadraticCurveTo(x, y - hh * 1.1, x + 30 * sc, y); ctx.fill(); NORM(); if (rand() < .5) addP({ x, y: y - hh * .8, vx: (rand() - .5) * 8, vy: -2 - rand() * 4, g: .4, drag: .98, life: 40, max: 40, col: [255, 150, 40], size: 4, trail: 2 }); }
  if (!o.b) { o.b = 1; SFX.hit(this && this.snd); FX.shake = 46; impactFrame(120, [255, 120, 30]); FX.kick = .14; screenCrack(q.x, q.y); for (let i = 0; i < 40; i++) addP({ x: q.x, y: q.y, vx: (rand() - .5) * 20, vy: -6 - rand() * 14, g: .6, drag: .98, life: 50, max: 50, col: [120, 80, 60], size: 7, trail: .5 }); }
  if (e > .25 && e < .7) FX.shake = Math.max(FX.shake, 14);
  if (e > .95) cam.introRise = 0;
} });

// ===================== 新增 8 招 =====================
replaceMove('天狗神風', { snd: 'wind', cat: '華', draw(e, o, q, sc) {
  // 天狗的葉扇一揮：狂風從左邊橫掃全畫面，風線、樹葉、花瓣、燈籠全部被吹飛，鏡頭被吹歪
  const a = e < .1 ? e / .1 : e > .8 ? (1 - e) / .2 : 1;
  cam.yawExtra = Math.sin(e * Math.PI) * 25;
  ADD();
  for (let i = 0; i < 60; i++) { const y = hsh(i, 1) * H, sp = 1 + hsh(i, 2) * 2, x = ((e * sp * 2 + hsh(i, 3)) % 1.2 - .2) * W * 1.3, len = 120 + hsh(i, 4) * 260; ctx.strokeStyle = `rgba(220,255,230,${.5 * a})`; ctx.lineWidth = 2 + hsh(i, 5) * 3; ctx.beginPath(); ctx.moveTo(x - len, y + Math.sin(x * .01) * 10); ctx.quadraticCurveTo(x - len / 2, y - 20, x, y); ctx.stroke(); }
  NORM();
  if (!SPR.leaf) { const c = makeCanvas(40, 24), g = c.getContext('2d'); g.fillStyle = '#6ac04a'; g.beginPath(); g.ellipse(20, 12, 18, 8, 0, 0, 7); g.fill(); g.strokeStyle = '#2a6a1a'; g.beginPath(); g.moveTo(2, 12); g.lineTo(38, 12); g.stroke(); SPR.leaf = c; }
  if (e < .75) for (let i = 0; i < 6; i++) addSp({ img: i % 2 ? SPR.leaf : sprPetal(), x: -40, y: rand() * H, vx: 18 + rand() * 16, vy: (rand() - .5) * 6, drag: .99, life: 70, s0: .8 + rand(), s1: .6, rot: rand() * 7, vr: (rand() - .5) * .5, add: false });
  // 巨大羽扇
  if (e < .55) { // 天狗羽團扇：一片片羽毛排成扇形，金色扇骨，朱紅握柄
    if (!SPR.tenguF) SPR.tenguF = tinted(sprFeather(), '70,140,70');
    const k = SW(e, 0, .3), fs = H / 300; ctx.save(); ctx.translate(W * .14, H * .75); ctx.rotate(-1.3 + k * 1.9); ctx.globalAlpha = a * (e > .4 ? (.55 - e) / .15 : 1);
    for (let f = -6; f <= 6; f++) { ctx.save(); ctx.rotate(f * .13); ctx.drawImage(f % 2 ? SPR.tenguF : sprFeather(), -24 * fs * 1.4, -H * .5, 48 * fs * 1.4, H * .42); ctx.restore(); }
    ctx.fillStyle = '#ffd77a'; ctx.beginPath(); ctx.arc(0, -H * .08, 16 * fs, 0, 7); ctx.fill();
    const hg = ctx.createLinearGradient(-10, 0, 10, 0); hg.addColorStop(0, '#6a0a0a'); hg.addColorStop(.5, '#e03a2a'); hg.addColorStop(1, '#6a0a0a'); ctx.fillStyle = hg; ctx.fillRect(-9 * fs, -H * .08, 18 * fs, H * .22);
    ctx.restore(); ctx.globalAlpha = 1; }
  if (!o.b && e > .15) { o.b = 1; FX.shake = 24; FX.kick = .08; impactFrame(70, [200, 255, 210]); }
  if (e > .97) cam.yawExtra = 0;
} });
replaceMove('冰室風鈴', { snd: 'ice', cat: '緊', draw(e, o, q, sc) {
  // 一瞬間全畫面結冰：霜從四角爬進來、冰晶長出，叮——一聲後整片冰碎裂飛散
  const fr = Math.min(1, e * 2.2), brk = SW(e, .62, 1);
  if (!o.cry) { o.cry = []; for (let i = 0; i < 30; i++) { const side = i % 4, u = hsh(i, 1); o.cry.push({ x: side === 0 ? u * W : side === 1 ? W : side === 2 ? u * W : 0, y: side === 0 ? 0 : side === 1 ? u * H : side === 2 ? H : u * H, ang: [Math.PI / 2, Math.PI, -Math.PI / 2, 0][side] + (hsh(i, 2) - .5), len: (.2 + hsh(i, 3) * .3) * Math.max(W, H) }); } }
  ctx.fillStyle = `rgba(180,220,255,${.35 * fr * (1 - brk)})`; ctx.fillRect(0, 0, W, H);
  FX.desat = Math.max(FX.desat || 0, .6 * fr * (1 - brk));
  ADD();
  for (const c of o.cry) {
    const L = c.len * easeOut3(fr), dx = Math.cos(c.ang), dy = Math.sin(c.ang), off = brk * 300;
    const x0 = c.x + dx * off * -.5, y0 = c.y + dy * off * -.5 + brk * brk * 200;
    ctx.strokeStyle = `rgba(200,235,255,${.65 * (1 - brk)})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + dx * L, y0 + dy * L); ctx.stroke();
    for (let j = 1; j < 5; j++) { const px = x0 + dx * L * j / 5, py = y0 + dy * L * j / 5, bl = L * .18 * (1 - j / 6); for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(c.ang + s * .7) * bl, py + Math.sin(c.ang + s * .7) * bl); ctx.stroke(); } }
  }
  // 中央冰晶（六角雪花）
  const R = Math.min(W, H) * .25 * easeOutBack(Math.min(1, e * 3)) * (1 + brk * 2);
  ctx.save(); ctx.translate(q.x, q.y - 60 * sc); ctx.rotate(e * .6); ctx.strokeStyle = `rgba(230,250,255,${1 - brk})`; ctx.lineWidth = 5;
  for (let i = 0; i < 6; i++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -R); ctx.stroke(); for (let j = 1; j < 4; j++) { ctx.beginPath(); ctx.moveTo(0, -R * j / 4); ctx.lineTo(R * .15, -R * j / 4 - R * .12); ctx.moveTo(0, -R * j / 4); ctx.lineTo(-R * .15, -R * j / 4 - R * .12); ctx.stroke(); } }
  ctx.restore(); glow(q.x, q.y - 60 * sc, R, [180, 230, 255], .5 * (1 - brk));
  NORM();
  if (brk > 0 && !o.b) { o.b = 1; impactFrame(100, [200, 240, 255]); FX.shake = 30; FX.kick = .1; SFX.hit('shatter'); for (let i = 0; i < 80; i++) addP({ x: rand() * W, y: rand() * H, vx: (rand() - .5) * 12, vy: -2 + rand() * 8, g: .4, drag: .98, life: 50, max: 50, col: [210, 240, 255], size: 3 + rand() * 3, trail: 1 }); }
} });
replaceMove('天之巨眼', { snd: 'eye', cat: '恐', draw(e, o, q, sc) {
  // 夜空裂開一道縫，一隻巨大的眼睛睜開，瞳孔追著你剛下的棋子，血絲爬滿，然後猛然眨眼
  const a = e < .1 ? e / .1 : e > .88 ? (1 - e) / .12 : 1;
  ctx.fillStyle = `rgba(0,0,0,${.82 * a})`; ctx.fillRect(0, 0, W, H);
  const cx = W / 2, cy = H * .38, rw = W * .38, open = (e < .2 ? easeOut3(e / .2) : e > .72 && e < .8 ? 1 - (e - .72) / .08 : e >= .8 ? (e - .8) / .08 : 1) * a, rh = rw * .42 * Math.max(0, Math.min(1, open));
  ctx.save(); ctx.beginPath(); ctx.ellipse(cx, cy, rw, Math.max(1, rh), 0, 0, 7); ctx.clip();
  const sg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rw); sg.addColorStop(0, '#fff4ec'); sg.addColorStop(1, '#c89a90'); ctx.fillStyle = sg; ctx.fillRect(cx - rw, cy - rw, rw * 2, rw * 2);
  ctx.strokeStyle = 'rgba(200,0,0,.6)'; ctx.lineWidth = 2.5; for (let i = 0; i < 30; i++) { const an = hsh(i, 1) * Math.PI * 2; let x = cx + Math.cos(an) * rw, y = cy + Math.sin(an) * rw * .5; ctx.beginPath(); ctx.moveTo(x, y); for (let j = 0; j < 5; j++) { x += (cx - x) * .18 + (hsh(i, j) - .5) * 30; y += (cy - y) * .18 + (hsh(j, i) - .5) * 20; ctx.lineTo(x, y); } ctx.stroke(); }
  const lx = clamp((q.x - cx) * .25, -rw * .35, rw * .35), ly = clamp((q.y - cy) * .15, -rh * .3, rh * .3), ir = rw * .3;
  const ig = ctx.createRadialGradient(cx + lx, cy + ly, ir * .2, cx + lx, cy + ly, ir); ig.addColorStop(0, '#ffd040'); ig.addColorStop(.6, '#c83010'); ig.addColorStop(1, '#300000'); ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(cx + lx, cy + ly, ir, 0, 7); ctx.fill();
  ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(cx + lx, cy + ly, ir * .14, ir * .7, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(cx + lx - ir * .35, cy + ly - ir * .35, ir * .12, 0, 7); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = `rgba(40,0,0,${a})`; ctx.lineWidth = 8; ctx.beginPath(); ctx.ellipse(cx, cy, rw, Math.max(1, rh), 0, 0, 7); ctx.stroke();
  ADD(); glow(cx, cy, rw * 1.1, [255, 30, 20], .35 * a); NORM();
  // 瞳孔對準棋子：紅光束
  if (e > .3 && e < .72) { ADD(); ctx.strokeStyle = `rgba(255,40,30,${.6 * a})`; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(cx + lx, cy + ly); ctx.lineTo(q.x, q.y); ctx.stroke(); glow(q.x, q.y, 60 * sc, [255, 30, 20], .8); NORM(); }
  if (e > .72 && !o.b) { o.b = 1; SFX.hit(this && this.snd); impactFrame(80, [255, 30, 30]); FX.shake = 30; SFX.scream(); }
} });
replaceMove('月蝕闇渦', { snd: 'vortex', cat: '恐', draw(e, o, q, sc) {
  // 月亮被黑影吞沒，畫面中央出現吸入一切的黑暗漩渦，星光和火花被拉成螺旋吸進去，最後反向爆出
  const cx = W / 2, cy = H * .42, a = e < .1 ? e / .1 : 1, out = SW(e, .75, 1);
  ctx.fillStyle = `rgba(4,0,10,${.75 * a * (1 - out)})`; ctx.fillRect(0, 0, W, H);
  ADD();
  for (let i = 0; i < 140; i++) { const base = hsh(i, 1), r0 = (1 - ((e * 1.6 + base) % 1)) * Math.max(W, H) * .7 * (1 - out) + out * hsh(i, 3) * Math.max(W, H) * .9, an = hsh(i, 2) * 7 + e * 9 + (1 - r0 / W) * 4; const x = cx + Math.cos(an) * r0, y = cy + Math.sin(an) * r0 * .6; glow(x, y, 6 + hsh(i, 4) * 6, i % 3 ? [180, 140, 255] : [255, 200, 255], .9); }
  NORM();
  const R = Math.min(W, H) * .16 * Math.min(1, e * 3) * (1 - out);
  for (let k = 0; k < 5; k++) { ctx.strokeStyle = `rgba(${120 + k * 20},40,${200 - k * 20},${.6 * (1 - out)})`; ctx.lineWidth = 8; ctx.beginPath(); for (let j = 0; j < 60; j++) { const u = j / 60, an = u * Math.PI * 4 + e * 10 + k * 1.25, r = R * (1 + u * 2.2); j ? ctx.lineTo(cx + Math.cos(an) * r, cy + Math.sin(an) * r * .6) : ctx.moveTo(cx + Math.cos(an) * r, cy + Math.sin(an) * r * .6); } ctx.stroke(); }
  ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(cx, cy, R, R * .9, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = `rgba(255,180,255,${.9 * (1 - out)})`; ctx.lineWidth = 4; ctx.stroke();
  if (out > 0 && !o.b) { o.b = 1; SFX.hit(this && this.snd); impactFrame(120, [220, 160, 255]); FX.shake = 40; FX.kick = .16; FX.flash = .5; FX.flashRGB = [220, 180, 255]; for (let i = 0; i < 8; i++) firework(cx, cy, 2, [[200, 140, 255], [255, 255, 255]], i % 2 ? 'ring' : 'chrys'); }
} });
function fastBurst(x, y, R, u, col, n, seed) {
  const a = u < .6 ? 1 : (1 - u) / .4, k = easeOut3(Math.min(1, u * 1.7)), droop = u * u * 70;
  ctx.strokeStyle = `rgba(${col},${a})`; ctx.lineWidth = 3.2; ctx.beginPath();
  for (let i = 0; i < n; i++) { const an = i / n * Math.PI * 2 + seed, r1 = R * k * (.88 + hsh(i, seed) * .2), r0 = r1 * .62; ctx.moveTo(x + Math.cos(an) * r0, y + Math.sin(an) * r0 + droop * .5); ctx.lineTo(x + Math.cos(an) * r1, y + Math.sin(an) * r1 + droop); }
  ctx.stroke();
  for (let i = 0; i < n; i += 2) { const an = i / n * Math.PI * 2 + seed, r1 = R * k; glow(x + Math.cos(an) * r1, y + Math.sin(an) * r1 + droop, 9, [255, 255, 230], a * (Math.sin(u * 50 + i) > -.4 ? 1 : .2)); }
  glow(x, y, R * .4 * (1 - u), col.split(',').map(Number), a * .5);
}
replaceMove('萬發齊放', { snd: 'barrage', cat: '爆', draw(e, o, q, sc) {
  // 祭典最終章：底部一整排發射筒同時點火，幾十發花火依序在整片天空炸開
  const n = fxQ === 2 ? 16 : 10, cols = ['255,90,110', '255,210,90', '120,200,255', '160,255,160', '255,150,230', '255,160,60'];
  ctx.fillStyle = `rgba(0,0,10,${.4 * Math.sin(e * Math.PI)})`; ctx.fillRect(0, 0, W, H);
  ADD();
  for (let i = 0; i < n; i++) {
    const x0 = W * (i + .5) / n, x1 = x0 + (hsh(i, 1) - .5) * 140, y1 = H * (.08 + hsh(i, 2) * .36), st = (i % 4) * .07 + hsh(i, 3) * .05, rise = .2;
    const u = (e - st) / rise;
    if (u > 0 && u < 1) { const y = lerp(H, y1, easeOut3(u)); glow(lerp(x0, x1, u), y, 14, [255, 220, 160], 1); ctx.strokeStyle = 'rgba(255,200,120,.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(lerp(x0, x1, u), y); ctx.lineTo(lerp(x0, x1, u * .8), y + 60); ctx.stroke(); }
    const bu = (e - st - rise) / (1 - st - rise);
    if (bu > 0 && bu < 1) { fastBurst(x1, y1, Math.min(W, H) * (.16 + hsh(i, 4) * .14), bu, cols[i % cols.length], 40, i); if (!o['b' + i]) { o['b' + i] = 1; FX.shake = Math.max(FX.shake, 10); } }
  }
  glow(W / 2, H, W * .6, [255, 200, 120], .5 * (1 - e));
  NORM();
  if (e > .5 && !o.c) { o.c = 1; FX.flash = .35; FX.shake = 26; FX.kick = .08; impactFrame(70, [255, 240, 200]); }
} });
replaceMove('八咫神鏡', { snd: 'mirror', cat: '華', draw(e, o, q, sc) {
  // 巨大銅鏡從天降下，反射出一道神光掃過整個畫面，光束所到之處全部發白
  const a = e < .1 ? e / .1 : e > .85 ? (1 - e) / .15 : 1, mr = Math.min(W, H) * .2, mx = W / 2, my = lerp(-mr, H * .26, easeOut3(Math.min(1, e * 3)));
  ctx.fillStyle = `rgba(10,6,0,${.5 * a})`; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(mx - mr * .3, my - mr * .3, 0, mx, my, mr); g.addColorStop(0, '#fff8d0'); g.addColorStop(.5, '#e8c060'); g.addColorStop(1, '#7a5010');
  ctx.globalAlpha = a; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(mx, my, mr, 0, 7); ctx.fill();
  ctx.strokeStyle = '#5a3a08'; ctx.lineWidth = 10; ctx.stroke(); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(mx, my, mr * .82, 0, 7); ctx.stroke();
  for (let i = 0; i < 8; i++) { const an = i / 8 * Math.PI * 2; ctx.fillStyle = '#7a5010'; ctx.beginPath(); ctx.arc(mx + Math.cos(an) * mr * .9, my + Math.sin(an) * mr * .9, 7, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  if (e > .3) { // 光束掃過
    const sw = SW(e, .3, .85), ang = lerp(.25, Math.PI - .25, sw);
    ADD(); ctx.save(); ctx.translate(mx, my); ctx.rotate(ang);
    const bg = ctx.createLinearGradient(0, 0, Math.max(W, H) * 1.3, 0); bg.addColorStop(0, `rgba(255,250,220,${a})`); bg.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(0, -mr * .5); ctx.lineTo(Math.max(W, H) * 1.3, -mr * 2); ctx.lineTo(Math.max(W, H) * 1.3, mr * 2); ctx.lineTo(0, mr * .5); ctx.closePath(); ctx.fill();
    ctx.restore(); glow(mx, my, mr * 2.4, [255, 240, 180], .8 * a); NORM();
    FX.bloomBoost = Math.max(FX.bloomBoost || 0, 1);
    if (!o.b) { o.b = 1; SFX.hit(this && this.snd); impactFrame(80, [255, 250, 220]); FX.shake = 20; }
  }
} });
replaceMove('鯉躍龍門', { snd: 'koi', cat: '華', draw(e, o, q, sc) {
  // 金色瀑布從天而降，一條巨大錦鯉逆流衝上、穿過朱紅龍門，在頂端化為金光
  const a = e < .1 ? e / .1 : e > .85 ? (1 - e) / .15 : 1, fw = W * .28, fx0 = W / 2 - fw / 2;
  ctx.globalAlpha = a;
  const wg = ctx.createLinearGradient(fx0, 0, fx0 + fw, 0); wg.addColorStop(0, 'rgba(80,160,255,.2)'); wg.addColorStop(.5, 'rgba(200,240,255,.75)'); wg.addColorStop(1, 'rgba(80,160,255,.2)');
  ctx.fillStyle = wg; ctx.fillRect(fx0, 0, fw, H);
  ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 2; for (let i = 0; i < 30; i++) { const x = fx0 + hsh(i, 1) * fw, y = ((e * 3 + hsh(i, 2)) % 1) * H; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 60); ctx.stroke(); }
  toriiShape(W / 2, H * .22, Math.min(W, H) / 200, '#d02a1a', a);
  ctx.globalAlpha = 1;
  const k = easeInOut(SW(e, .1, .7)), ky = lerp(H * 1.1, H * .1, k), s = Math.min(W, H) / 500;
  ctx.save(); ctx.translate(W / 2 + Math.sin(e * 18) * 20, ky); ctx.rotate(-Math.PI / 2 + Math.sin(e * 20) * .15); ctx.scale(s, s);
  const gf = goldfishSprite(); ctx.drawImage(gf, -130, -50, 260, 100);
  ctx.restore();
  ADD(); glow(W / 2, ky, 70 * s, [255, 200, 100], .45); if (e > .7) { const u = SW(e, .7, 1); glow(W / 2, H * .12, Math.max(W, H) * .5 * u, [255, 220, 120], (1 - u)); rays(W / 2, H * .12, 40, 30, Math.max(W, H) * u, .03, `rgba(255,230,150,${.6 * (1 - u)})`, u, 6); } NORM();
  if (rand() < .8) addP({ x: W / 2 + (rand() - .5) * fw, y: H, vx: (rand() - .5) * 6, vy: -4 - rand() * 6, g: .3, drag: .98, life: 30, max: 30, col: [200, 235, 255], size: 3, trail: 1.5 });
  if (e > .7 && !o.b) { o.b = 1; impactFrame(90, [255, 230, 150]); FX.shake = 26; FX.kick = .1; SFX.hit('dragon'); }
} });
replaceMove('陰陽五芒結界', { snd: 'seal', cat: '緊', draw(e, o, q, sc) {
  // 落點腳下展開巨大的立體五芒星法陣，符文一圈圈升起，光柱沖天後結界爆裂
  const [r0, c0] = RC(o.p), R = 4.2 * Math.min(1, e * 3), rot = e * 2;
  ctx.fillStyle = `rgba(0,8,30,${.5 * Math.sin(e * Math.PI)})`; ctx.fillRect(0, 0, W, H);
  const pt = k => { const an = rot + k / 5 * Math.PI * 2 - Math.PI / 2; return P(r0 + Math.sin(an) * R, c0 + Math.cos(an) * R, 2); };
  ADD();
  ctx.strokeStyle = `rgba(150,220,255,${.95 * (1 - SW(e, .8, 1))})`; ctx.lineWidth = 5 * sc;
  ctx.beginPath(); for (let k = 0; k <= 5; k++) { const p = pt(k * 2 % 5); k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); } ctx.stroke();
  for (const rr of [R, R * 1.12]) { ctx.beginPath(); for (let j = 0; j <= 48; j++) { const an = j / 48 * Math.PI * 2, p = P(r0 + Math.sin(an) * rr, c0 + Math.cos(an) * rr, 2); j ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); } ctx.stroke(); }
  for (let k = 0; k < 5; k++) { const p = pt(k); glow(p.x, p.y, 40 * sc, [150, 220, 255], 1); }
  NORM();
  const runes = '急急如律令臨兵鬥者皆陣列在前';
  for (let i = 0; i < 14; i++) { const an = i / 14 * Math.PI * 2 - rot, p = P(r0 + Math.sin(an) * R * 1.06, c0 + Math.cos(an) * R * 1.06, 10 + SW(e, .3, .8) * 160); ctx.globalAlpha = 1 - SW(e, .8, 1); text(runes[i], p.x, p.y, Math.round(22 * sc), '#bfe8ff', { stroke: 'rgba(0,20,60,.9)' }); }
  ctx.globalAlpha = 1;
  if (e > .45) { const u = SW(e, .45, 1); ADD(); const g = ctx.createLinearGradient(0, q.y, 0, 0); g.addColorStop(0, `rgba(200,240,255,${1 - u})`); g.addColorStop(1, 'rgba(120,200,255,0)'); ctx.fillStyle = g; const w = 160 * sc * (1 + u); ctx.fillRect(q.x - w / 2, 0, w, q.y); NORM(); }
  if (e > .45 && !o.b) { o.b = 1; SFX.hit(this && this.snd); impactFrame(100, [170, 220, 255]); FX.shake = 32; FX.kick = .12; for (let i = 0; i < 5; i++) { const p = pt(i); firework(p.x, p.y - 40, 1.2, [[150, 220, 255], [255, 255, 255]], 'peony'); } }
} });
