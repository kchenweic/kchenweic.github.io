// ============================================================
//  開場 v2：電影運鏡進場 ＋ 太鼓毛筆字倒數
//  （這個檔放在 game.js 後面載入，覆蓋原本的 startIntro / introCam / drawCountdown）
// ============================================================
const CINE_MS = 3600, COUNT2_MS = 3100, BEAT = 700;
let cine = null;
const smooth = x => x * x * x * (x * (x * 6 - 15) + 10);   // 比 easeInOut 更滑的 S 曲線

startIntro = function () {
  S.phase = 'intro'; intro = null; cine = { t0: clock(), lan: [] }; updateUI();
  $('hud').classList.add('hide');
  // 前景燈籠（鏡頭往下搖時從畫面往上飄過，製造景深）
  for (let i = 0; i < 7; i++) cine.lan.push({ x: (i + .5) / 7 + (rand() - .5) * .08, z: .5 + rand() * 1.2, ph: rand() * 7, d: rand() * .25 });
  const gid = gameId;
  [[150, .3], [500, .7], [900, .5], [1300, .2], [1500, .8]].forEach(([ms, x]) => setTimeout(() => { if (gid === gameId && cine) shell(W * x, H + 10, W * x, H * (.08 + rand() * .12), 1.1, pickc(PALETTES), pickc(['peony', 'chrys', 'willow']), 0); }, ms));
  setTimeout(() => { if (gid === gameId) SFX.whoosh(); }, 1100);
  setTimeout(() => { if (gid !== gameId) return; S.phase = 'count'; cine = null; Object.assign(CINE, { bz: 1, by: 1, chars: 1 }); cam.introYaw = 0; cam.introZoom = 1; cam.introRise = 0; cam.pitchExtra = 0; $('hud').classList.remove('hide', 'dim'); FX.count = { t0: clock(), last: -1, blots: [] }; }, CINE_MS);
  setTimeout(() => { if (gid !== gameId) return; S.phase = 'play'; perf.t0 = clock(); perf.n = 0; perf.sum = 0; $('turnInfo').classList.add('flash'); nextTurn(); showToast('拖曳可 360° 環繞棋盤、滾輪放大', -1); }, CINE_MS + COUNT2_MS);
};

introCam = function (t) {
  if (!cine) return 1;
  const e = t - cine.t0, u = clamp(e / CINE_MS, 0, 1);
  // 背景：從夜空（放大、對齊上緣）一路平順搖到正常位置
  const pan = smooth(clamp((e - 250) / 2900, 0, 1));
  CINE.bz = lerp(1.45, 1, pan); CINE.by = pan;
  // 棋盤：從畫面下方升起＋從斜角慢慢轉正＋輕微拉近（全部同一條曲線，不會頓）
  const b = smooth(clamp((e - 1100) / 2300, 0, 1));
  cam.introRise = (1 - b) * H * .62;
  cam.introYaw = -38 * (1 - b);
  cam.pitchExtra = 14 * (1 - b);
  cam.introZoom = lerp(.72, 1, b);
  CINE.chars = smooth(clamp((e - 1900) / 1300, 0, 1));
  if (e > 3150 && !cine.land) { cine.land = 1; SFX.taiko(1.1); for (let i = 0; i < 10; i++) SFX.tick && setTimeout(() => SFX.tick(i), i * 40); }
  return clamp((e - 1100) / 900, 0, 1);
};

// 人物左右滑入
const _drawCharactersBase = drawCharacters;
drawCharacters = function (t) {
  if (CINE.chars >= 1) return _drawCharactersBase(t);
  const k = CINE.chars; if (k <= 0) return;
  ctx.save(); ctx.globalAlpha = 1;
  // 左右兩人分開畫：用裁切分半邊
  for (const side of [-1, 1]) {
    ctx.save(); ctx.beginPath(); side < 0 ? ctx.rect(-W, -H, W * 1.5, H * 3) : ctx.rect(W / 2, -H, W * 1.5, H * 3); ctx.clip();
    ctx.translate(side * (1 - k) * W * .22, 0);
    const ga = ctx.globalAlpha; ctx.globalAlpha = k; _drawCharactersBase(t); ctx.globalAlpha = ga;
    ctx.restore();
  }
  ctx.restore();
};

function lanternSprite() {
  if (SPR.cineLan) return SPR.cineLan;
  const c = makeCanvas(128, 180), g = c.getContext('2d');
  g.fillStyle = '#2a1206'; g.fillRect(48, 4, 32, 14); g.fillRect(48, 160, 32, 14);
  const gr = g.createRadialGradient(56, 80, 6, 64, 90, 64); gr.addColorStop(0, '#fff4d0'); gr.addColorStop(.35, '#ff9a3a'); gr.addColorStop(1, '#7a1408');
  g.fillStyle = gr; g.beginPath(); g.ellipse(64, 89, 54, 74, 0, 0, 7); g.fill();
  g.strokeStyle = 'rgba(70,20,10,.45)'; g.lineWidth = 2; for (let i = 1; i < 7; i++) { g.beginPath(); g.ellipse(64, 89, 54, 74 * Math.cos(Math.PI / 2 * (1 - i / 7)), 0, 0, 7); g.stroke(); }
  g.font = `bold 46px ${BRUSH}`; g.fillStyle = 'rgba(90,10,10,.85)'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('祭', 64, 92);
  return SPR.cineLan = c;
}

// 前景：燈籠、黑邊、標題（在一般畫面之上畫）
function drawCine(t) {
  if (!cine) return;
  const e = t - cine.t0, pan = smooth(clamp((e - 250) / 2900, 0, 1));
  // 前景燈籠：越近越大越快，跟著鏡頭往下搖而往上飄走
  const im = lanternSprite();
  for (const L of cine.lan) {
    const k = clamp(pan * 1.25 - L.d, 0, 1.2), s = 110 * L.z * Math.min(W, H) / 700, x = L.x * W + Math.sin(t * .0012 + L.ph) * 12, y = lerp(H + s * 2, -s * 3, k) - (L.z - 1) * k * H * .4;
    if (y < -s * 3 || y > H + s * 3) continue;
    ctx.globalCompositeOperation = 'lighter'; glow(x, y, s * 2.2, [255, 150, 60], .45); ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = .55 + .3 * Math.min(1, L.z); ctx.drawImage(im, x - s * .64, y - s * .9, s * 1.28, s * 1.8); ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(40,20,10,.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y - s * .9); ctx.lineTo(x, -10); ctx.stroke();
  }
  // 標題字：天空段落淡入，往下搖時淡出
  const ta = clamp((e - 300) / 500, 0, 1) * (1 - clamp((e - 1500) / 500, 0, 1));
  if (ta > 0) {
    const s = 1 + e * .00004;
    ctx.save(); ctx.translate(W / 2, H * .34 - pan * H * .25); ctx.scale(s, s); ctx.globalAlpha = ta;
    ctx.globalCompositeOperation = 'lighter'; glow(0, 0, Math.min(W, H) * .4, [255, 170, 90], .45); ctx.globalCompositeOperation = 'source-over';
    text('夏祭・花火決戰', 0, 0, Math.min(120, W * .085), '#fff0cf', { lw: 10, stroke: 'rgba(60,10,20,.9)' });
    text('—— 九路圍棋 ——', 0, Math.min(80, W * .06), Math.min(40, W * .03), '#ffd9a0', { lw: 6 });
    ctx.restore(); ctx.globalAlpha = 1;
  }
  // 電影黑邊：一開始有，最後收起來
  const bar = H * .1 * (1 - smooth(clamp((e - 2900) / 600, 0, 1)));
  if (bar > .5) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar); }
  // 一開始從黑畫面淡入
  const fade = 1 - clamp(e / 500, 0, 1); if (fade > 0) { ctx.fillStyle = `rgba(0,0,0,${fade})`; ctx.fillRect(0, 0, W, H); }
}

// ============================================================
//  太鼓毛筆字倒數：參 → 貳 → 壹 → 開戰
// ============================================================
const COUNT_CH = ['參', '貳', '壹', '開戰'];
function glyphCanvas(str, size, final) {
  const key = 'gl_' + str + '_' + Math.round(size); if (SPR[key]) return SPR[key];
  const w = Math.ceil(size * (str.length + .4)), h = Math.ceil(size * 1.4), c = makeCanvas(w, h), g = c.getContext('2d');
  g.font = `bold ${size}px ${BRUSH}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = size * .16; g.strokeStyle = final ? '#ffe9a8' : '#fff3dc'; g.strokeText(str, w / 2, h / 2);
  g.fillStyle = final ? '#7a0a10' : '#0c0608'; g.fillText(str, w / 2, h / 2);
  // 毛筆飛白：隨機擦掉細條紋
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(0,0,0,${.15 + Math.random() * .25})`; g.lineWidth = 1 + Math.random() * 2; const y = Math.random() * h; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + (Math.random() - .5) * 30); g.stroke(); }
  return SPR[key] = c;
}
// 朱紅「圓相」筆刷圈
function enso(x, y, R, k, rgb, a) {
  if (k <= 0) return;
  const a0 = -2.2, a1 = a0 + Math.PI * 1.88 * k, steps = Math.max(2, Math.ceil(60 * k));
  for (let layer = 0; layer < 3; layer++) {
    ctx.strokeStyle = `rgba(${rgb},${a * [.35, .7, 1][layer]})`; ctx.lineCap = 'round';
    for (let i = 0; i < steps; i++) {
      const p0 = a0 + (a1 - a0) * i / steps, p1 = a0 + (a1 - a0) * (i + 1) / steps, u = i / 60;
      ctx.lineWidth = R * (.16 - u * .1) * [1.25, 1, .6][layer]; const rr = R + Math.sin(u * 9 + layer) * R * .015;
      ctx.beginPath(); ctx.arc(x, y, rr, p0, p1 + .01); ctx.stroke();
    }
  }
}
drawCountdown = function (t) {
  const c = FX.count; if (!c) return;
  const e = Math.max(0, t - c.t0); if (e > COUNT2_MS) { FX.count = null; return; }
  const idx = Math.min(3, Math.floor(e / BEAT)), d = e - idx * BEAT, fin = idx === 3;
  const cx = W / 2, cy = H * .42, fs = Math.min(fin ? 200 : 230, W * (fin ? .14 : .17)), R = fs * (fin ? 1.15 : .78);
  if (c.last !== idx) {
    c.last = idx;
    SFX.countdown(idx); if (fin) setTimeout(() => SFX.taiko(1.6), 120);
    FX.shake = fin ? 26 : 12; FX.kick = fin ? .12 : .05;
    // 墨點／朱點噴濺
    c.blots = []; const n = fin ? 34 : 18;
    for (let i = 0; i < n; i++) { const an = rand() * 7, dist = R * (1.05 + rand() * (fin ? 1.6 : .9)); c.blots.push({ x: Math.cos(an) * dist, y: Math.sin(an) * dist * .8, r: R * (.02 + rand() * .07), red: rand() < .55, dl: rand() * 60 }); }
    if (fin) { FX.flash = .55; FX.flashRGB = [255, 235, 190]; impactFrame(90, [255, 220, 150]); for (let k = 0; k < 7; k++) shell(W * (.1 + k * .13), H + 10, W * (.1 + k * .13), H * (.1 + rand() * .2), 1.7, pickc(PALETTES), pickc(['peony', 'chrys', 'ring', 'crackle']), k * 50); }
  }
  const out = fin ? clamp((d - 760) / 240, 0, 1) : clamp((d - BEAT + 150) / 150, 0, 1);
  const a = 1 - out, pop = d < 90 ? 1.25 - .25 * easeOut3(d / 90) : 1 + d * .00006;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(pop * (1 + out * .25), pop * (1 + out * .25));
  // 背後光暈＋暗圓，讓字在任何背景都看得清楚
  ctx.globalCompositeOperation = 'lighter'; glow(0, 0, R * 2.2, fin ? [255, 190, 90] : [255, 120, 70], .55 * a); ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = .38 * a; ctx.fillStyle = '#1a0608'; ctx.beginPath(); ctx.arc(0, 0, R * .98, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
  // 圓相（朱紅／最後是金）一筆畫出
  enso(0, 0, R, smooth(clamp(d / 260, 0, 1)), fin ? '255,205,90' : '225,40,30', a);
  // 噴濺墨點
  for (const b of c.blots) { const k = clamp((d - b.dl) / 120, 0, 1); if (k <= 0) continue; ctx.globalAlpha = a; ctx.fillStyle = b.red ? '#d8261c' : (fin ? '#ffd56a' : '#120608'); ctx.beginPath(); ctx.arc(b.x * easeOut3(k), b.y * easeOut3(k), b.r * (.6 + .4 * k), 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  // 字：沿對角線「一筆一筆」寫出來
  const gc = glyphCanvas(COUNT_CH[idx], fs, fin), wk = smooth(clamp((d - 70) / (fin ? 380 : 300), 0, 1));
  if (wk > 0) {
    const gw = gc.width, gh = gc.height, sweep = wk * (gw + gh) * 1.05;
    ctx.save(); ctx.beginPath(); ctx.moveTo(-gw / 2, -gh / 2); ctx.lineTo(-gw / 2 + sweep, -gh / 2); ctx.lineTo(-gw / 2, -gh / 2 + sweep); ctx.closePath(); ctx.clip();
    ctx.globalAlpha = a; ctx.drawImage(gc, -gw / 2, -gh / 2); ctx.restore();
    // 筆尖的光
    if (wk < 1) { const px = -gw / 2 + sweep * .5, py = -gh / 2 + sweep * .5; ctx.globalCompositeOperation = 'lighter'; glow(px, py, fs * .3, [255, 220, 150], .8 * a); ctx.globalCompositeOperation = 'source-over'; }
  }
  if (fin && d < 500) { ctx.globalCompositeOperation = 'lighter'; ringE(0, 0, R * (1 + d / 120), .9, 10 * (1 - d / 500), `rgba(255,220,150,${1 - d / 500})`); ctx.globalCompositeOperation = 'source-over'; }
  ctx.restore(); ctx.globalAlpha = 1;
};

// 前景運鏡層：掛在吐司（toast）繪製之前
const _drawToastBase = drawToast;
drawToast = function (t) { drawCine(t); _drawToastBase(t); };

// ---------- 預先做好特效用的圖（避免第一次放某招時卡一下） ----------
function warmSprites() {
  const R = Math.min(W, H) * .27, jobs = [
    () => mirrorBack(), () => rockSprite(), () => koi2(), () => goldKoi(), () => bloodMoon(R), () => lanternSprite(),
    () => wispSprite(), () => { SPR.hannyaPale = SPR.hannyaPale || tinted(sprHannya(), '170,230,190'); }, () => { SPR.foxfire = SPR.foxfire || tinted(sprFire(), '200,120,255'); },
    () => auroraStrip('170,80,255', '80,255,170'), () => auroraStrip('80,200,255', '150,255,120'), () => auroraStrip('255,90,200', '120,255,220'),
    () => goldfishSprite(), () => { if (typeof koiSprite === 'function') koiSprite(); }, () => { if (typeof mirrorSprite === 'function') mirrorSprite(); },
    ...['參', '貳', '壹', '開戰'].map((c, i) => () => glyphCanvas(c, Math.min(i === 3 ? 200 : 230, W * (i === 3 ? .14 : .17)), i === 3)),
  ];
  let i = 0; const step = () => { if (i >= jobs.length) return; try { jobs[i](); } catch (e) { } i++; setTimeout(step, 30); };
  setTimeout(step, 200);
}
const _startIntroWarm = startIntro;
startIntro = function () { _startIntroWarm(); warmSprites(); };
