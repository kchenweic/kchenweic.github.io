// ============================================================
//  3D 棋盤與有厚度的棋子（移植自 HW07 狐月翻天局的繪圖核心，改成九路圍棋）
//  棋子：圓柱＋圓角，正面家紋浮雕、側面浮雕長條，任何角度透視正確
// ============================================================
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
let PRNG = 12345; function prnd() { PRNG = (PRNG * 16807) % 2147483647; return PRNG / 2147483647; }
const SEAL_FONT = '"DFKai-SB","BiauKai","標楷體","Kaiti TC","AR PL UKai TW","Noto Serif CJK TC",serif';

// ---------- 浮雕烘焙：高度圖 → 打光（左上光源） ----------
// 有些瀏覽器（舊版 Safari）不支援 canvas 的 filter：偵測一次，不支援就改用「縮小再放大」的近似模糊
const FILTER_OK = (() => { try { const c = document.createElement('canvas'); c.width = c.height = 9; const g = c.getContext('2d'); if (!('filter' in CanvasRenderingContext2D.prototype)) return false; const s = document.createElement('canvas'); s.width = s.height = 9; const sg = s.getContext('2d'); sg.fillStyle = '#fff'; sg.fillRect(4, 4, 1, 1); g.filter = 'blur(2px)'; g.drawImage(s, 0, 0); return g.getImageData(1, 4, 1, 1).data[3] > 0; } catch (e) { return false; } })();
function blurDraw(g, src, r, w = src.width, h = src.height) {
  if (FILTER_OK) { g.filter = `blur(${r}px)`; g.drawImage(src, 0, 0, w, h); g.filter = 'none'; return; }
  const k = Math.max(1, r * 1.5), sw = Math.max(1, Math.round(w / k)), sh = Math.max(1, Math.round(h / k)), tmp = document.createElement('canvas'); tmp.width = sw; tmp.height = sh;
  const tg = tmp.getContext('2d'); tg.imageSmoothingEnabled = true; tg.drawImage(src, 0, 0, sw, sh); g.imageSmoothingEnabled = true; g.drawImage(tmp, 0, 0, w, h);
}
function bakeRelief(hc, pal, opt = {}) {
  const W = hc.width, H = hc.height;
  const blur = makeCanvas(W, H), bg = blur.getContext('2d');
  blurDraw(bg, hc, opt.blur || 1.6);
  const big = makeCanvas(W, H), gg = big.getContext('2d'); blurDraw(gg, hc, opt.aoBlur || 10);
  const hd = bg.getImageData(0, 0, W, H).data, bd = gg.getImageData(0, 0, W, H).data;
  const out = makeCanvas(W, H), og = out.getContext('2d'), id = og.createImageData(W, H), o = id.data;
  const k = opt.k || 5.5;
  let L = [-.35, -.7, .62]; { const n = Math.hypot(...L); L = L.map(v => v / n); }
  let Hh = [L[0], L[1], L[2] + 1]; { const n = Math.hypot(...Hh); Hh = Hh.map(v => v / n); }
  const wrap = !!opt.wrap;
  const h = (x, y) => { y = y < 0 ? 0 : y >= H ? H - 1 : y; if (wrap) x = x < 0 ? x + W : x >= W ? x - W : x; else x = x < 0 ? 0 : x >= W ? W - 1 : x; return hd[(y * W + x) * 4] / 255; };
  const shin = opt.shin || 28;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    const hv = hd[i] / 255, ao = clamp(1 - (bd[i] / 255 - hv) * 1.6, .35, 1);
    let nx = (h(x - 1, y) - h(x + 1, y)) * k, ny = (h(x, y - 1) - h(x, y + 1)) * k, nz = 1;
    const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
    const dif = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
    const sp = Math.pow(Math.max(0, nx * Hh[0] + ny * Hh[1] + nz * Hh[2]), shin);
    const t = clamp(hv, 0, 1);
    for (let c = 0; c < 3; c++) {
      const base = t < .5 ? lerp(pal.lo[c], pal.mid[c], t * 2) : lerp(pal.mid[c], pal.hi[c], (t - .5) * 2);
      o[i + c] = clamp(base * (.3 + 1.0 * dif) * ao + sp * pal.spec[c] * (.4 + t), 0, 255);
    }
    o[i + 3] = 255;
  }
  og.putImageData(id, 0, 0);
  return out;
}
function glowSprite(rgb, N = 128) {
  const c = makeCanvas(N, N), g = c.getContext('2d'), R = N / 2;
  const gr = g.createRadialGradient(R, R, 0, R, R, R);
  gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(.25, `rgba(${rgb},.55)`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, N, N); return c;
}
const PAL = {
  gold: { lo: [70, 38, 8], mid: [196, 138, 40], hi: [255, 226, 140], spec: [255, 246, 210] },
  vermilion: { lo: [70, 6, 4], mid: [190, 36, 26], hi: [255, 120, 90], spec: [255, 220, 200] },
  silver: { lo: [60, 66, 80], mid: [170, 180, 196], hi: [245, 248, 255], spec: [255, 255, 255] },
  sakura: { lo: [120, 40, 70], mid: [236, 130, 170], hi: [255, 214, 230], spec: [255, 245, 250] },
  navyLac: { lo: [4, 8, 30], mid: [18, 34, 96], hi: [60, 90, 180], spec: [200, 220, 255] },
  pearl: { lo: [170, 160, 160], mid: [236, 230, 228], hi: [255, 252, 250], spec: [255, 255, 255] },
};

// ---------- 家紋圖形（畫在高度圖上：白＝凸） ----------
function sakuraPath(g, x, y, r, rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot); g.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 - Math.PI / 2, a1 = a - .5, a2 = a + .5;
    const tip = r, nt = r * .78;
    g.moveTo(0, 0);
    g.bezierCurveTo(Math.cos(a1) * r * .7, Math.sin(a1) * r * .7, Math.cos(a - .28) * tip, Math.sin(a - .28) * tip, Math.cos(a - .07) * tip * .98, Math.sin(a - .07) * tip * .98);
    g.lineTo(Math.cos(a) * nt, Math.sin(a) * nt);
    g.lineTo(Math.cos(a + .07) * tip * .98, Math.sin(a + .07) * tip * .98);
    g.bezierCurveTo(Math.cos(a + .28) * tip, Math.sin(a + .28) * tip, Math.cos(a2) * r * .7, Math.sin(a2) * r * .7, 0, 0);
  }
  g.restore();
}
function goldfishShape(g, x, y, s, rot, flip = 1, detail = null) { // 琉金：圓胖身體＋飄逸大尾鰭（detail＝凹線顏色）
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(s * flip, s);
  const body = () => { g.beginPath(); g.moveTo(.55, 0); g.bezierCurveTo(.55, -.38, .1, -.46, -.18, -.3); g.bezierCurveTo(-.32, -.2, -.36, .2, -.18, .3); g.bezierCurveTo(.1, .46, .55, .38, .55, 0); g.closePath(); };
  body(); g.fill();
  g.beginPath(); g.moveTo(-.2, -.12);   // 尾鰭：上下兩大片，末端波浪
  g.bezierCurveTo(-.55, -.55, -.95, -.75, -1.25, -.55); g.bezierCurveTo(-1.1, -.42, -1.18, -.3, -1.02, -.2);
  g.bezierCurveTo(-1.2, -.1, -1.12, .02, -.98, .04); g.bezierCurveTo(-1.18, .16, -1.15, .34, -.98, .38);
  g.bezierCurveTo(-1.15, .55, -1.0, .75, -.75, .62); g.bezierCurveTo(-.55, .5, -.4, .25, -.2, .12); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(.18, -.38); g.bezierCurveTo(.05, -.72, -.3, -.7, -.42, -.56); g.bezierCurveTo(-.25, -.5, -.12, -.42, -.05, -.34); g.fill(); // 背鰭
  g.beginPath(); g.moveTo(.2, .32); g.quadraticCurveTo(.1, .62, -.12, .6); g.quadraticCurveTo(-.02, .45, 0, .33); g.fill();          // 腹鰭
  if (detail) {
    g.strokeStyle = detail; g.fillStyle = detail; g.lineCap = 'round';
    g.lineWidth = .025; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(-.25, (i - 2.5) * .03); g.quadraticCurveTo(-.7, (i - 2.5) * .18, -1.05, (i - 2.5) * .2); g.stroke(); }   // 尾鰭紋
    g.lineWidth = .02; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { g.beginPath(); g.arc(-.05 + c * .13, -.14 + r * .13 + (c % 2) * .06, .06, Math.PI * .6, Math.PI * 1.4); g.stroke(); } // 鱗
    g.lineWidth = .03; g.beginPath(); g.arc(.32, -.02, .2, -1.1, 1.1); g.stroke();   // 鰓
    g.beginPath(); g.arc(.4, -.1, .06, 0, 7); g.fill();                              // 眼
  }
  g.restore();
}
function foxMaskPath(g, cx, cy, r) {
  g.beginPath();
  g.moveTo(cx - r * .95, cy - r * .35); g.lineTo(cx - r * .7, cy - r * 1.05); g.lineTo(cx - r * .25, cy - r * .55);
  g.quadraticCurveTo(cx, cy - r * .68, cx + r * .25, cy - r * .55);
  g.lineTo(cx + r * .7, cy - r * 1.05); g.lineTo(cx + r * .95, cy - r * .35);
  g.quadraticCurveTo(cx + r * .85, cy + r * .35, cx, cy + r * .95);
  g.quadraticCurveTo(cx - r * .85, cy + r * .35, cx - r * .95, cy - r * .35);
  g.closePath();
}
function chrysanthemumFirework(g, cx, cy, r, rays = 36) { // 菊花火：放射光條＋末端圓點＋中心
  g.lineCap = 'round';
  for (let i = 0; i < rays; i++) {
    const a = i / rays * Math.PI * 2, r0 = r * .18, r1 = r * (i % 2 ? .78 : .92);
    g.lineWidth = r * .045; g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke();
    g.beginPath(); g.arc(cx + Math.cos(a) * (r1 + r * .05), cy + Math.sin(a) * (r1 + r * .05), r * .05, 0, 7); g.fill();
  }
  g.beginPath(); g.arc(cx, cy, r * .14, 0, 7); g.fill();
}
// 用插畫的透明度＋明暗當高度（金龍、九尾狐）
function artHeight(g, img, cx, cy, size) {
  const s = size / Math.max(img.width, img.height), w = img.width * s, h = img.height * s;
  const t = makeCanvas(Math.round(w), Math.round(h)), tg = t.getContext('2d');
  tg.drawImage(img, 0, 0, w, h);
  const d = tg.getImageData(0, 0, t.width, t.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) { const lum = (p[i] * .3 + p[i + 1] * .55 + p[i + 2] * .15) / 255, a = p[i + 3] / 255; const v = a * (150 + 105 * lum); p[i] = p[i + 1] = p[i + 2] = v; p[i + 3] = 255 * a; }
  tg.putImageData(d, 0, 0);
  g.drawImage(t, cx - w / 2, cy - h / 2);
}

// ---------- 正面：底材＋浮雕家紋 ----------
// design: 'A' 金魚／狐面、'B' 金龍／九尾、'C' 菊花火／櫻花火
function makeFace(N, black, design, art) {
  const c = makeCanvas(N, N), g = c.getContext('2d'), R = N / 2;
  // 底材
  if (black) {
    const bg = g.createRadialGradient(R * .8, R * .7, R * .05, R, R, R);
    bg.addColorStop(0, '#26408f'); bg.addColorStop(.55, '#0e1a4c'); bg.addColorStop(1, '#040822');
    g.fillStyle = bg; g.fillRect(0, 0, N, N);
    PRNG = 7; g.globalCompositeOperation = 'lighter';   // 漆裡的金粉（蒔繪）
    for (let i = 0; i < 520; i++) { const a = prnd() * 7, d = Math.sqrt(prnd()) * R * .95; g.fillStyle = `rgba(255,${200 + prnd() * 50 | 0},120,${.15 + prnd() * .45})`; const s = N * (prnd() < .9 ? .003 : .007); g.fillRect(R + Math.cos(a) * d, R + Math.sin(a) * d, s, s); }
    g.globalCompositeOperation = 'source-over';
  } else {
    const bg = g.createRadialGradient(R * .8, R * .7, R * .05, R, R, R);
    bg.addColorStop(0, '#ffffff'); bg.addColorStop(.6, '#fbeff2'); bg.addColorStop(1, '#e3c9d2');
    g.fillStyle = bg; g.fillRect(0, 0, N, N);
    g.globalCompositeOperation = 'overlay';  // 珍珠暈彩
    const ir = g.createLinearGradient(0, 0, N, N); ir.addColorStop(0, 'rgba(255,170,210,.45)'); ir.addColorStop(.5, 'rgba(255,255,255,0)'); ir.addColorStop(1, 'rgba(150,210,255,.4)');
    g.fillStyle = ir; g.fillRect(0, 0, N, N); g.globalCompositeOperation = 'source-over';
  }
  // 浮雕高度圖
  const hc = makeCanvas(N, N), h = hc.getContext('2d');
  h.fillStyle = '#000'; h.fillRect(0, 0, N, N);
  h.fillStyle = '#fff'; h.strokeStyle = '#fff';
  // 外框雙圈
  h.lineWidth = N * .022; h.beginPath(); h.arc(R, R, R * .9, 0, 7); h.stroke();
  h.lineWidth = N * .008; h.beginPath(); h.arc(R, R, R * .82, 0, 7); h.stroke();
  if (design === 'A') {
    if (black) { // 雙金魚巴紋＋水波
      h.fillStyle = '#fff'; goldfishShape(h, R + R * .12, R - R * .02, R * .62, -.35, 1, '#555');
      h.fillStyle = '#ccc'; for (const [x, y, r] of [[.78, .3, .05], [.7, .2, .035], [.82, .17, .025]]) { h.beginPath(); h.arc(x * N, y * N, r * N, 0, 7); h.fill(); }
      h.strokeStyle = '#888'; h.lineWidth = N * .012; for (let i = 0; i < 3; i++) { h.beginPath(); for (let x = .18; x <= .82; x += .02) { const y = .76 + i * .05 + Math.sin(x * 22 + i) * .012; x > .18 ? h.lineTo(x * N, y * N) : h.moveTo(x * N, y * N); } h.stroke(); }
    } else { // 狐面＋鈴
      foxMaskPath(h, R, R * 1.0, R * .58); h.fill();
      h.fillStyle = '#666'; for (const sx of [-1, 1]) { h.beginPath(); h.moveTo(R + sx * R * .2, R * .62); h.lineTo(R + sx * R * .38, R * .5); h.lineTo(R + sx * R * .36, R * .72); h.fill(); }   // 耳內
      h.fillStyle = '#999'; h.beginPath(); h.moveTo(R, R * .58); h.lineTo(R + R * .05, R * .72); h.lineTo(R, R * .82); h.lineTo(R - R * .05, R * .72); h.fill();   // 額紋
      h.fillStyle = '#000';
      for (const sx of [-1, 1]) { h.beginPath(); h.moveTo(R + sx * R * .08, R * 1.03); h.quadraticCurveTo(R + sx * R * .2, R * .9, R + sx * R * .36, R * .88); h.quadraticCurveTo(R + sx * R * .26, R * 1.04, R + sx * R * .08, R * 1.03); h.fill(); }
      h.beginPath(); h.arc(R, R * 1.42, R * .04, 0, 7); h.fill();
      h.fillStyle = '#bbb'; h.beginPath(); h.arc(R, R * 1.7, R * .1, 0, 7); h.fill(); h.fillStyle = '#333'; h.fillRect(R - R * .1, R * 1.69, R * .2, R * .02);
    }
  } else if (design === 'B') {
    if (art) artHeight(h, art, R, R * 1.02, R * 1.62);
  } else {
    if (black) chrysanthemumFirework(h, R, R, R * .72, 40);
    else { sakuraPath(h, R, R, R * .62); h.fill(); h.fillStyle = '#000'; h.beginPath(); h.arc(R, R, R * .1, 0, 7); h.fill();
      h.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { const a = i / 5 * 7 - Math.PI / 2 + .63; h.beginPath(); h.arc(R + Math.cos(a) * R * .2, R + Math.sin(a) * R * .2, R * .035, 0, 7); h.fill(); }
      h.fillStyle = '#aaa'; for (let i = 0; i < 10; i++) { const a = i / 10 * 7; h.beginPath(); h.arc(R + Math.cos(a) * R * .74, R + Math.sin(a) * R * .74, R * .025, 0, 7); h.fill(); } }
  }
  // 家紋的金屬浮雕，只貼在凸起處
  const pal = black ? PAL.gold : (design === 'C' ? PAL.sakura : PAL.vermilion);
  const relief = bakeRelief(hc, pal, { k: 7, blur: N / 512 * 1.6, aoBlur: N / 64, shin: 40 });
  const mask = makeCanvas(N, N), mg = mask.getContext('2d');
  blurDraw(mg, hc, N / 900);
  const md = mg.getImageData(0, 0, N, N), mp = md.data;
  for (let i = 0; i < mp.length; i += 4) { const v = mp[i]; mp[i + 3] = clamp(v * 2.2, 0, 255); }
  mg.putImageData(md, 0, 0);
  mg.globalCompositeOperation = 'source-in'; mg.drawImage(relief, 0, 0);
  // 凹陷的陰影（讓家紋像壓進漆面）
  g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = N * .012; g.shadowOffsetX = N * .004; g.shadowOffsetY = N * .007; g.drawImage(mask, 0, 0); g.restore();
  // 邊緣壓暗（弧度）
  const ed = g.createRadialGradient(R, R, R * .72, R, R, R);
  ed.addColorStop(0, 'rgba(0,0,0,0)'); ed.addColorStop(1, black ? 'rgba(0,0,10,.55)' : 'rgba(120,60,80,.3)');
  g.fillStyle = ed; g.fillRect(0, 0, N, N);
  g.globalCompositeOperation = 'destination-in'; g.fillStyle = '#000'; g.beginPath(); g.arc(R, R, R, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over';
  return c;
}

// ---------- 側面浮雕長條（展開的圓周） ----------
const SSW = 1536, SSH = 150;
function makeSide(black, design) {
  const K = 2, W = SSW * K, H = SSH * K;
  const hc = makeCanvas(W, H), h = hc.getContext('2d'); h.scale(K, K);
  h.fillStyle = '#000'; h.fillRect(0, 0, SSW, SSH);
  h.fillStyle = '#383838'; h.fillRect(0, 16, SSW, 118);
  h.fillStyle = '#aaa'; h.fillRect(0, 16, SSW, 7); h.fillRect(0, 127, SSW, 7);
  const cy = 75;
  if (black) { // 青海波（金）
    h.strokeStyle = '#eee'; h.lineWidth = 5;
    for (let row = 0; row < 3; row++) for (let i = -1; i < 33; i++) {
      const x = i * 48 + (row % 2) * 24, y = 40 + row * 30;
      for (let r = 3; r >= 1; r--) { h.beginPath(); h.arc(x, y + 24, r * 9, Math.PI, 0); h.stroke(); }
    }
    h.fillStyle = '#383838'; h.fillRect(0, 0, SSW, 16); h.fillRect(0, 134, SSW, 16);
  } else { // 櫻花流水
    h.strokeStyle = '#888'; h.lineWidth = 6;
    h.beginPath(); for (let x = 0; x <= SSW; x += 8) { const y = cy + Math.sin(x / SSW * Math.PI * 16) * 22; x ? h.lineTo(x, y) : h.moveTo(x, y); } h.stroke();
    h.fillStyle = '#fff';
    for (let i = 0; i < 16; i++) { sakuraPath(h, i * 96 + 48, cy + (i % 2 ? 26 : -26), 30, i * .4); h.fill(); }
    h.fillStyle = '#383838';
    for (let i = 0; i < 16; i++) { h.beginPath(); h.arc(i * 96 + 48, cy + (i % 2 ? 26 : -26), 6, 0, 7); h.fill(); }
  }
  const pal = black ? PAL.gold : (design === 'C' ? PAL.sakura : PAL.vermilion);
  const relief = bakeRelief(hc, pal, { k: 6, blur: 2, aoBlur: 12, wrap: true, shin: 30 });
  // 底材：黑漆／珍珠白，浮雕凸起處才露出金屬
  const out = makeCanvas(W, H), og = out.getContext('2d');
  const base = og.createLinearGradient(0, 0, 0, H);
  if (black) { base.addColorStop(0, '#1e2f78'); base.addColorStop(.5, '#0a1440'); base.addColorStop(1, '#030616'); }
  else { base.addColorStop(0, '#ffffff'); base.addColorStop(.5, '#f1e3e8'); base.addColorStop(1, '#c9aab5'); }
  og.fillStyle = base; og.fillRect(0, 0, W, H);
  const hd = h.getImageData(0, 0, W, H).data, rd = relief.getContext('2d').getImageData(0, 0, W, H), rp = rd.data;
  const od = og.getImageData(0, 0, W, H), op = od.data;
  for (let i = 0; i < op.length; i += 4) { const a = clamp((hd[i] - 70) / 90, 0, 1); for (let c = 0; c < 3; c++) op[i + c] = lerp(op[i + c], rp[i + c], a); }
  og.putImageData(od, 0, 0);
  og.fillStyle = black ? 'rgba(255,220,140,.9)' : 'rgba(230,120,150,.9)'; og.fillRect(0, 0, W, 5 * K); og.fillRect(0, H - 5 * K, W, 5 * K);
  return out;
}
function makeBevel(black) {
  const N = 256, c = makeCanvas(N, N), g = c.getContext('2d'), R = N / 2;
  const gr = g.createRadialGradient(R, R, R * .8, R, R, R);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.62, black ? 'rgba(200,220,255,.3)' : 'rgba(255,255,255,.6)');
  gr.addColorStop(.82, 'rgba(255,255,255,0)'); gr.addColorStop(1, black ? 'rgba(0,0,0,.6)' : 'rgba(120,70,90,.4)');
  g.fillStyle = gr; g.beginPath(); g.arc(R, R, R, 0, 7); g.fill();
  const hl = g.createLinearGradient(0, 0, N, N);
  hl.addColorStop(0, 'rgba(255,255,255,.35)'); hl.addColorStop(.5, 'rgba(255,255,255,0)'); hl.addColorStop(1, 'rgba(0,0,0,.25)');
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = hl; g.fillRect(0, 0, N, N);
  return c;
}
function makeShadow() {
  const c = makeCanvas(64, 64), g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  gr.addColorStop(0, 'rgba(30,10,2,.8)'); gr.addColorStop(.55, 'rgba(30,10,2,.45)'); gr.addColorStop(1, 'rgba(30,10,2,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c;
}
const halfCanvas = src => { const c = makeCanvas(Math.round(src.width / 2), Math.round(src.height / 2)), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); return c; };
const mips = (src, n) => { const a = [src]; for (let i = 1; i < n; i++) a.push(halfCanvas(a[i - 1])); return a; };

const SPR = {};
function buildStoneSprites(design, art) {
  SPR.faceMip = { 1: mips(makeFace(1024, true, design, art && art.b), 4), 2: mips(makeFace(1024, false, design, art && art.w), 4) };
  SPR.sideMip = { 1: mips(makeSide(true, design), 4), 2: mips(makeSide(false, design), 4) };
  SPR.bevel = { 1: makeBevel(true), 2: makeBevel(false) };
  SPR.shadow = makeShadow(); SPR.spec = glowSprite('255,255,255');
}

// ============================================================
//  鏡頭與投影（HW07 公式；棋盤 9×9，中心 4,4）
// ============================================================
const CELL = 60;
const cam = { yaw: -18, pitch: 50, zoom: 1, panX: 0, panY: 0, yawExtra: 0, pitchExtra: 0, zoomExtra: 0, breathYaw: 0, breathPitch: 0, introYaw: 0, introZoom: 1, introRise: 0, shakeX: 0, shakeY: 0 };
let ctx, W = 1600, H = 900, dpr = 1, viewFit = 1;
let cosA = 1, sinA = 0, cosB = 1, sinB = 0, lastScale = 1;
function camTrig() {
  const a = (cam.yaw + cam.yawExtra + cam.breathYaw + cam.introYaw) * Math.PI / 180, b = (cam.pitch + cam.pitchExtra + cam.breathPitch) * Math.PI / 180;
  cosA = Math.cos(a); sinA = Math.sin(a); cosB = Math.cos(b); sinB = Math.sin(b);
}
// row＝縱向（0 在上）、col＝橫向；z 往上
function P(row, col, z = 0) {
  const cx = (col - 4) * CELL, cy = (row - 4) * CELL;
  const x1 = cx * cosA - cy * sinA, y1 = cx * sinA + cy * cosA;
  const y2 = y1 * cosB - z * sinB;
  const depth = y1 * sinB + z * cosB;
  const persp = 1000 / Math.max(480, 1000 - depth);
  const scale = (cam.zoom + cam.zoomExtra) * cam.introZoom * viewFit * persp;
  lastScale = scale;
  return { x: x1 * scale + W / 2 + cam.panX + cam.shakeX, y: y2 * scale + H / 2 + cam.panY + cam.shakeY + cam.introRise + 34 * viewFit, d: depth, s: scale };
}
function depthOf(row, col, z = 0) { const cx = (col - 4) * CELL, cy = (row - 4) * CELL; return (cx * sinA + cy * cosA) * sinB + z * cosB; }

// ============================================================
//  有厚度的棋子（HW07 drawDisc 移植）
//  B＝姿態 {e1,e2,n}；n 是正面法向量。靜止時 n=[0,0,1]
// ============================================================
const DSEG = 32, DCOS = [], DSIN = [];
for (let k = 0; k < DSEG; k++) { DCOS.push(Math.cos(k / DSEG * Math.PI * 2)); DSIN.push(Math.sin(k / DSEG * Math.PI * 2)); }
const rimTop = new Array(DSEG), rimBot = new Array(DSEG);
const REST = { e1: [1, 0, 0], e2: [0, 1, 0], n: [0, 0, 1] };
function rotVec(v, k, th) { const c = Math.cos(th), s = Math.sin(th), kv = k[0] * v[0] + k[1] * v[1] + k[2] * v[2]; const cx = k[1] * v[2] - k[2] * v[1], cy = k[2] * v[0] - k[0] * v[2], cz = k[0] * v[1] - k[1] * v[0]; return [v[0] * c + cx * s + k[0] * kv * (1 - c), v[1] * c + cy * s + k[1] * kv * (1 - c), v[2] * c + cz * s + k[2] * kv * (1 - c)]; }
function rotBasis(B, k, th) { return { e1: rotVec(B.e1, k, th), e2: rotVec(B.e2, k, th), n: rotVec(B.n, k, th) }; }
// 世界向量 v（[col方向, row方向, z]）朝向鏡頭的程度
function dirDepth(v) { return (v[0] * sinA + v[1] * cosA) * sinB + v[2] * cosB; }
function P3(row, col, z, v) { return P(row + v[1] / CELL, col + v[0] / CELL, z + v[2]); }
const LIGHT = [-.5, -.45, .74];
const SHADE_N = 7, SHADE_FILL = ['rgba(0,0,0,.62)', 'rgba(0,0,0,.45)', 'rgba(0,0,0,.3)', 'rgba(0,0,0,.16)', 'rgba(0,0,0,.05)', 'rgba(255,255,255,.08)', 'rgba(255,255,255,.22)'];
const shadeCnt = new Int32Array(SHADE_N), shadeQ = new Float32Array(SHADE_N * 32 * 8);
let fxQ = 2;
const STONE_R = .46, STONE_T = 22;
function affineTo(img, c, ux, uy, vx, vy) {
  const S = img.width;
  ctx.setTransform(2 * ux / S * dpr, 2 * uy / S * dpr, 2 * vx / S * dpr, 2 * vy / S * dpr, (c.x - ux - vx) * dpr, (c.y - uy - vy) * dpr);
  ctx.drawImage(img, 0, 0);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function drawStone3D(row, col, color, B = REST, lift = 0, scale = 1, alpha = 1, o = {}) {
  const R = STONE_R * CELL * scale, T = STONE_T * scale * (o.squash || 1);
  const n = B.n, e1 = B.e1, e2 = B.e2;
  const tiltZ = Math.abs(n[2]);
  const cz = lift + T / 2 + R * Math.sqrt(Math.max(0, 1 - tiltZ * tiltZ)) + .5;
  const hT = [n[0] * T / 2, n[1] * T / 2, n[2] * T / 2];
  if (!o.noShadow) {
    const lk = Math.min(1, lift / 120), off = .06 + lift * .0025;
    const sc = P(row + off, col + off * 1.2, .5), sr = R * lastScale * (1.12 + lift * .008);
    ctx.globalAlpha = alpha * (.8 - .55 * lk);
    ctx.drawImage(SPR.shadow, sc.x - sr, sc.y - sr * cosB, sr * 2, sr * 2 * cosB);
  }
  for (let k = 0; k < DSEG; k++) {
    const d0 = (e1[0] * DCOS[k] + e2[0] * DSIN[k]) * R, d1 = (e1[1] * DCOS[k] + e2[1] * DSIN[k]) * R, d2 = (e1[2] * DCOS[k] + e2[2] * DSIN[k]) * R;
    rimTop[k] = P3(row, col, cz, [d0 + hT[0], d1 + hT[1], d2 + hT[2]]);
    rimBot[k] = P3(row, col, cz, [d0 - hT[0], d1 - hT[1], d2 - hT[2]]);
  }
  const screenR = R * lastScale;
  ctx.globalAlpha = alpha;
  const faceUp = dirDepth(n) >= 0;
  const sNeed = screenR * dpr * 9.5, sm = SPR.sideMip[color];
  const strip = sNeed > 1536 ? sm[0] : sNeed > 768 ? sm[1] : sNeed > 384 ? sm[2] : sm[3];
  const SW = strip.width, SH = strip.height;
  const step = (screenR < 22 || fxQ < 2) ? 2 : 1, sw = SW / DSEG * step;
  shadeCnt.fill(0);
  for (let k = 0; k < DSEG; k += step) {
    const m = (k + step) % DSEG;
    const mc = (DCOS[k] + DCOS[m]) / 2, ms = (DSIN[k] + DSIN[m]) / 2;
    const out = [e1[0] * mc + e2[0] * ms, e1[1] * mc + e2[1] * ms, e1[2] * mc + e2[2] * ms];
    if (dirDepth(out) < -.05) continue;
    const t0 = faceUp ? rimTop[k] : rimBot[k], t1 = faceUp ? rimTop[m] : rimBot[m], b0 = faceUp ? rimBot[k] : rimTop[k], b1 = faceUp ? rimBot[m] : rimTop[m];
    const Xx = t1.x - t0.x, Xy = t1.y - t0.y, Yx = b0.x - t0.x, Yy = b0.y - t0.y;
    ctx.setTransform(dpr * Xx / sw, dpr * Xy / sw, dpr * Yx / SH, dpr * Yy / SH, dpr * t0.x, dpr * t0.y);
    ctx.drawImage(strip, k / step * sw, 0, sw, SH, 0, 0, sw * 1.1, SH);
    const l = out[0] * LIGHT[0] + out[1] * LIGHT[1] + out[2] * LIGHT[2];
    const lv = clamp(Math.round((l + 1) / 2 * (SHADE_N - 1)), 0, SHADE_N - 1), q = (lv * 32 + shadeCnt[lv]++) * 8;
    shadeQ[q] = t0.x; shadeQ[q + 1] = t0.y; shadeQ[q + 2] = t1.x; shadeQ[q + 3] = t1.y; shadeQ[q + 4] = b1.x; shadeQ[q + 5] = b1.y; shadeQ[q + 6] = b0.x; shadeQ[q + 7] = b0.y;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (let i = 0; i < SHADE_N; i++) {
    if (!shadeCnt[i]) continue;
    ctx.beginPath();
    for (let j = 0; j < shadeCnt[i]; j++) { const q = (i * 32 + j) * 8; ctx.moveTo(shadeQ[q], shadeQ[q + 1]); ctx.lineTo(shadeQ[q + 2], shadeQ[q + 3]); ctx.lineTo(shadeQ[q + 4], shadeQ[q + 5]); ctx.lineTo(shadeQ[q + 6], shadeQ[q + 7]); ctx.closePath(); }
    ctx.fillStyle = SHADE_FILL[i]; ctx.fill();
  }
  // 朝向鏡頭的那一面（正面是家紋；翻過來的背面同樣是家紋的鏡像）
  const s = faceUp ? 1 : -1;
  const fc = P3(row, col, cz, [hT[0] * s, hT[1] * s, hT[2] * s]);
  const pe2 = P3(row, col, cz, [hT[0] * s + e2[0] * R, hT[1] * s + e2[1] * R, hT[2] * s + e2[2] * R]);
  const pe1 = P3(row, col, cz, [hT[0] * s + e1[0] * R, hT[1] * s + e1[1] * R, hT[2] * s + e1[2] * R]);
  const fNeed = screenR * dpr * 2.6, fm = SPR.faceMip[color];
  const ux = pe1.x - fc.x, uy = pe1.y - fc.y, vx = pe2.x - fc.x, vy = pe2.y - fc.y;
  affineTo(fNeed > 512 ? fm[0] : fNeed > 256 ? fm[1] : fNeed > 128 ? fm[2] : fm[3], fc, ux, uy, vx, vy);
  if (screenR > 7) {
    ctx.setTransform(dpr * ux, dpr * uy, dpr * vx, dpr * vy, dpr * fc.x, dpr * fc.y);
    ctx.drawImage(SPR.bevel[color], -1, -1, 2, 2);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  ctx.strokeStyle = color === 1 ? 'rgba(255,220,150,.75)' : 'rgba(255,255,255,.95)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); const rim = faceUp ? rimTop : rimBot; for (let k = 0; k <= DSEG; k++) { const p = rim[k % DSEG]; k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); } ctx.stroke();
  if (fxQ > 0 && screenR > 8) { // 漆面高光（隨鏡頭移動）
    const ya = (cam.yaw + cam.breathYaw) * Math.PI / 180;
    const hx = fc.x + Math.cos(ya * 2) * screenR * .35, hy = fc.y - screenR * .3 * cosB + Math.sin(ya * 2) * screenR * .12;
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = alpha * (color === 1 ? .42 : .28);
    ctx.drawImage(SPR.spec, hx - screenR * .55, hy - screenR * .3, screenR * 1.1, screenR * .6);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = 1;
  return fc;
}

