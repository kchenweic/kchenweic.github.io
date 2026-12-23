// ============================================================
//  共用：棋局狀態、畫布、滑鼠操作（照黑白棋作業的 3D 手感）、小工具
// ============================================================
const E = createGoEngine();
// FDT：這一格畫面經過的時間（以 60fps 的一格為 1）。所有「慢慢變淡」都用它，電腦卡的時候亮光也不會拖很久
let FDT = 1; const decay = (v, k) => v * Math.pow(k, FDT);
const N = 9, BLACK = 1, WHITE = 2, WIN_B = 43;   // 棋協規則＋台灣公開賽九路組：黑 43 子以上勝
const cv = document.getElementById('cv'); ctx = cv.getContext('2d');
const stage = document.getElementById('stage');

const easeOut3 = t => 1 - Math.pow(1 - t, 3);
const easeIn3 = t => t * t * t;
const easeInOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const rand = Math.random;
// 安全網：特效動畫中半徑偶爾算出負數時，不要讓整個畫面出錯
{ const pe = CanvasRenderingContext2D.prototype.ellipse; CanvasRenderingContext2D.prototype.ellipse = function (x, y, rx, ry, ...r) { return pe.call(this, x, y, Math.abs(rx), Math.abs(ry), ...r); }; const prg = CanvasRenderingContext2D.prototype.createRadialGradient; CanvasRenderingContext2D.prototype.createRadialGradient = function (x0, y0, r0, x1, y1, r1) { return prg.call(this, x0, y0, Math.abs(r0), x1, y1, Math.max(Math.abs(r1), .001)); }; const pa = CanvasRenderingContext2D.prototype.arc; CanvasRenderingContext2D.prototype.arc = function (x, y, rr, ...r) { return pa.call(this, x, y, Math.abs(rr), ...r); }; }
const clock = () => performance.now();
const RC = p => [(p / N) | 0, p % N];
const COLS = 'ABCDEFGHJ';
const PP = (p, z = 0) => P((p / N) | 0, p % N, z);

// ---------- 特效等級（2 極致／1 標準／0 省電），手動選過就記住 ----------
let fxUserSet = false;
try { const v = localStorage.getItem('ft3_fxq'); if (v !== null) { fxQ = +v; fxUserSet = true; } } catch (e) { }

// ---------- 棋局狀態 ----------
const S = {
  board: new Uint8Array(81), toPlay: BLACK, history: new Set(), keys: [],
  captures: { 1: 0, 2: 0 }, passes: 0, lastMove: -1, ko: -1, koShow: -1,
  phase: 'title', mode: 'ai', moveNo: 0, dead: new Set(),
  hover: -1, busy: false, aiThinking: false, atari: new Set(), est: null,
  anim: new Map(),      // 正在動的棋子：pos → {t0, dur, color, kind:'drop'|'rise', axis, spins}
  hidden: new Set(),    // 暫時不畫（例如還沒落下）
  ghosts: [],           // 被提的棋子（升空中）
};
const isHuman = c => S.mode === 'pvp' || S.demoRun || c === BLACK;   // 規則示範時雙方都由示範腳本操作，電腦不自己下

// ---------- 畫布大小 ----------
let bgDirty = true;
function resize() {
  try { const vw = window.innerWidth, vh = window.innerHeight, ui = Math.max(1, Math.min(2.2, Math.min(vw / 1500, vh / 860))); document.documentElement.style.setProperty('--ui', ui.toFixed(3)); } catch (e) { }
  const r = stage.getBoundingClientRect();
  W = Math.max(200, r.width); H = Math.max(200, r.height);
  dpr = fxQ === 0 ? 1 : Math.min(Math.max(1, window.devicePixelRatio || 1), fxQ === 1 ? 1.5 : 2);
  dpr = Math.max(.7, Math.min(dpr, Math.sqrt((fxQ === 2 ? 4.6e6 : 3e6) / (W * H))));   // 4K 大螢幕：限制總像素數，CPU 才跑得動
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  const portrait = H > W * 1.1;
  viewFit = portrait ? Math.min(W / 760, H / 1000) : Math.min(W / 1420, H / 860);
  bgDirty = true;
}
window.addEventListener('resize', resize);

// ---------- 發光、文字 ----------
const glowCache = new Map();
function glowOf(rgb) { const k = rgb.join(','); let c = glowCache.get(k); if (!c) { c = glowSprite(k); glowCache.set(k, c); } return c; }
function glow(x, y, r, rgb, a = 1) { if (a <= 0 || r <= 0) return; if (ctx.globalCompositeOperation === 'lighter' && r > Math.min(W, H) * .35) a *= .5;   // 蓋住大半畫面的光暈自動減半，避免刺眼
  ctx.globalAlpha = Math.min(1, a); ctx.drawImage(glowOf(rgb), x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; }
const BRUSH = '"DFKai-SB","BiauKai","KaiTi","標楷體","Noto Serif TC","Noto Serif CJK TC",serif';
const UI = '"Microsoft JhengHei","PingFang TC","Noto Sans TC","Noto Sans CJK TC",sans-serif';
function uiScale() { const v = parseFloat(document.documentElement.style.getPropertyValue('--ui')); return v > 0 ? v : 1; }   // 大螢幕（2K/4K）介面放大倍率
function text(str, x, y, size, fill, opt = {}) {
  ctx.font = `${opt.weight || 'bold'} ${size}px ${opt.font || BRUSH}`; ctx.textAlign = opt.align || 'center'; ctx.textBaseline = opt.base || 'middle';
  if (opt.stroke !== false && opt.lw !== 0) { ctx.lineJoin = 'round'; ctx.lineWidth = opt.lw || Math.max(3, size * .14); ctx.strokeStyle = opt.stroke || 'rgba(20,6,10,.85)'; ctx.strokeText(str, x, y); }
  ctx.fillStyle = fill; ctx.fillText(str, x, y);
}

// ============================================================
//  滑鼠／觸控（照 HW07：左鍵拖曳 360° 環繞、上下調傾角、右鍵平移、
//  滾輪往游標放大到 5 倍、雙指縮放；滑鼠移動時棋盤跟著微微傾斜＋平常會「呼吸」）
// ============================================================
let drag = null, mouse = { x: -1, y: -1, inside: false, nx: 0, ny: 0 };
const pointers = new Map(); let pinch = null;
function localPt(e) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
function pointInPoly(poly, p) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++)
    if ((poly[i].y > p.y) !== (poly[j].y > p.y) && p.x < (poly[j].x - poly[i].x) * (p.y - poly[i].y) / (poly[j].y - poly[i].y) + poly[i].x) inside = !inside;
  return inside;
}
// 以交叉點為中心的一格範圍判定（透視下最準確，最近的那格優先）
function pickPoint(mx, my) {
  if (mx < 0) return -1;
  camTrig();
  let best = -1, bd = -Infinity;
  for (let p = 0; p < 81; p++) {
    const [r, c] = RC(p);
    const poly = [P(r - .5, c - .5), P(r - .5, c + .5), P(r + .5, c + .5), P(r + .5, c - .5)];
    if (pointInPoly(poly, { x: mx, y: my })) { const d = depthOf(r, c); if (d > bd) { bd = d; best = p; } }
  }
  return best;
}
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  const p = localPt(e); pointers.set(e.pointerId, p);
  if (typeof onGesture === 'function') onGesture();
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: cam.zoom, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, px: cam.panX, py: cam.panY };
    drag = null; return;
  }
  cv.setPointerCapture(e.pointerId);
  drag = { btn: e.button, sx: p.x, sy: p.y, moved: false, yaw: cam.yaw, pitch: cam.pitch, px: cam.panX, py: cam.panY, touch: e.pointerType !== 'mouse' };
});
cv.addEventListener('pointermove', e => {
  const p = localPt(e);
  if (e.pointerType === 'mouse') { mouse.x = p.x; mouse.y = p.y; mouse.inside = true; mouse.nx = clamp(p.x / W * 2 - 1, -1, 1); mouse.ny = clamp(p.y / H * 2 - 1, -1, 1); }
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);
  if (pinch && pointers.size === 2) {
    const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
    cam.zoom = clamp(pinch.zoom * d / Math.max(1, pinch.d), .45, 5);
    cam.panX = pinch.px + (a.x + b.x) / 2 - pinch.mx; cam.panY = pinch.py + (a.y + b.y) / 2 - pinch.my; return;
  }
  if (!drag) return;
  const dx = p.x - drag.sx, dy = p.y - drag.sy;
  if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 7) drag.moved = true;
  if (!drag.moved) return;
  if (drag.btn === 2 || drag.btn === 1 || e.shiftKey) { cam.panX = drag.px + dx; cam.panY = drag.py + dy; }
  else { cam.yaw = drag.yaw - dx * .4; cam.pitch = clamp(drag.pitch - dy * .4, 12, 85); }
});
function endPointer(e) {
  const wasPinch = pointers.size >= 2; pointers.delete(e.pointerId);
  if (wasPinch) { if (!pointers.size) pinch = null; drag = null; return; }
  const p = localPt(e);
  const click = drag && !drag.moved && drag.btn === 0 && e.type === 'pointerup';
  drag = null;
  if (cv.hasPointerCapture(e.pointerId)) cv.releasePointerCapture(e.pointerId);
  if (click && typeof onBoardClick === 'function') onBoardClick(pickPoint(p.x, p.y));
}
cv.addEventListener('pointerup', endPointer);
cv.addEventListener('pointercancel', endPointer);
cv.addEventListener('pointerleave', e => { if (!drag && e.pointerType === 'mouse') { mouse.inside = false; mouse.nx = mouse.ny = 0; } });
cv.addEventListener('wheel', e => {
  e.preventDefault();
  const old = cam.zoom; cam.zoom = clamp(cam.zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), .45, 5);
  const r = cam.zoom / old, p = localPt(e), cx = W / 2 + cam.panX, cy = H / 2 + cam.panY + 34 * viewFit;
  cam.panX += (p.x - cx) * (1 - r); cam.panY += (p.y - cy) * (1 - r);
  const lim = Math.max(W, H) * .6 * cam.zoom; cam.panX = clamp(cam.panX, -lim, lim); cam.panY = clamp(cam.panY, -lim, lim);
}, { passive: false });
function resetView() { Object.assign(cam, { yaw: -18, pitch: 56, zoom: 1, panX: 0, panY: 0 }); }

// 鏡頭呼吸＋滑鼠視差（HW07 同款：滑鼠往哪邊，棋盤就朝那邊微傾）
function updateBreath(t) {
  const free = !drag && !pinch;
  const ty = free ? Math.sin(t * .00037) * .8 + mouse.nx * 2.6 : 0, tp = free ? Math.sin(t * .00029) * .6 - mouse.ny * 1.6 : 0;
  cam.breathYaw += (ty - cam.breathYaw) * .07; cam.breathPitch += (tp - cam.breathPitch) * .07;
}
