// ============================================================
//  特效第二部：神獸奧義五式、落子召喚八種、局勢事件（危／時間暫停／逆轉／祭典高潮）、
//  奧義中的電影鏡頭、形勢引信條、奧義展示
// ============================================================

// ---------- 神獸演出 ----------
function beastImg(name, x, y, w, h, flip, a = 1) {
  const im = IMG[name]; if (!im) return;
  ctx.globalAlpha = a;
  if (flip) { ctx.save(); ctx.translate(x + w, y); ctx.scale(-1, 1); ctx.drawImage(im, 0, 0, w, h); ctx.restore(); }
  else ctx.drawImage(im, x, y, w, h);
  ctx.globalAlpha = 1;
}
function drawBeast(c, e, black, cols, dir) {
  const be = clamp((e - 650) / 1700, 0, 1);
  if (be <= 0 || be >= 1) return;
  const dragon = IMG.dragon, fox = IMG.fox;
  ctx.globalCompositeOperation = 'source-over';
  switch (c.beast) {
    case 'fly_dragon': case 'fly_fox': default: { // 金龍昇天：從左下竄出、斜衝上天、留下金色火焰尾
      if (!dragon) return;
      const h = H * 1.1, w = h * dragon.width / dragon.height, k = easeInOut(be);
      const x = lerp(-w * .9, W + w * .1, k) - w / 2 + w / 2, y = lerp(H * .55, -H * .35, k) - h / 2 + h / 2 - h * .5;
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 1; i <= 4; i++) { ctx.globalAlpha = .16 / i; ctx.drawImage(dragon, x - i * 60, y + i * 40, w, h); }
      glow(x + w / 2, y + h / 2, h * .55, [255, 170, 50], .55);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.drawImage(dragon, x, y, w, h);
      for (let i = 0; i < 3; i++) addP({ x: x + w * (.3 + rand() * .4), y: y + h * (.4 + rand() * .5), vx: -2 - rand() * 3, vy: 1 + rand() * 2, g: .02, drag: .96, life: 40, max: 40, col: pickc([[255, 200, 80], [255, 120, 40], [255, 240, 180]]), size: 3, trail: 3 });
      break;
    }
    case 'dragon_ring': { // 萬華金龍祭：金龍從畫面中央升起，金色火環一圈圈炸開，盤上黑子全部發光
      if (!dragon) return;
      const k = easeOut3(clamp(be * 1.6, 0, 1)), h = H * .95, w = h * dragon.width / dragon.height;
      const x = W / 2 - w / 2, y = lerp(H * .7, H * .02, k);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        const r = ((be * 2.2 + i * .25) % 1) * Math.max(W, H) * .7, a = 1 - ((be * 2.2 + i * .25) % 1);
        ctx.strokeStyle = `rgba(255,${190 + i * 15},90,${a * .8})`; ctx.lineWidth = 14 * a + 2; ctx.beginPath(); ctx.ellipse(W / 2, H * .5, r, r * .55, 0, 0, 7); ctx.stroke();
      }
      glow(W / 2, H * .45, H * .6, [255, 180, 60], .5 * (1 - be));
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(dragon, x, y, w, h);
      if (!c.glowed && be > .3) { c.glowed = true; for (let p = 0; p < 81; p++) if (S.board[p] === BLACK) stampFx(p, BLACK); }
      break;
    }
    case 'fox_moon': { // 九尾天狐降世：滿月亮起，九尾狐在月前現身，九團狐火依序點燃後一起爆開
      if (!fox) return;
      const k = easeOut3(clamp(be * 1.8, 0, 1)), h = H * .9, w = h * fox.width / fox.height;
      const mx = W / 2, my = H * .42, mr = H * .3 * k;
      ctx.globalCompositeOperation = 'lighter'; glow(mx, my, mr * 2.2, [200, 230, 255], .55); ctx.globalCompositeOperation = 'source-over';
      const mg = ctx.createRadialGradient(mx, my, 0, mx, my, mr); mg.addColorStop(0, 'rgba(255,255,250,.95)'); mg.addColorStop(1, 'rgba(210,230,255,.75)');
      ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, mr, 0, 7); ctx.fill();
      beastImg('fox', mx - w / 2, H - h * (.85 + .15 * k), w, h, false, k);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 9; i++) {
        const on = be > .25 + i * .05, a = i / 9 * Math.PI * 2 - Math.PI / 2, rr = H * .36;
        if (!on) continue;
        const burst = be > .82 ? (be - .82) / .18 : 0, fx = mx + Math.cos(a) * rr * (1 + burst * 1.5), fy = my + Math.sin(a) * rr * .8 * (1 + burst * 1.5);
        glow(fx, fy, 48 * (1 - burst * .5), [120, 200, 255], .9); glow(fx, fy - 12, 22, [240, 250, 255], 1);
        if (!c['f' + i]) { c['f' + i] = 1; SFX.hover(); }
      }
      if (be > .82 && !c.foxBoom) { c.foxBoom = true; FX.flash = .5; FX.flashRGB = [150, 210, 255]; FX.shake = 16; for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; firework(mx + Math.cos(a) * H * .4, my + Math.sin(a) * H * .3, 1.1, [[120, 200, 255], [255, 255, 255]], 'peony'); } SFX.burst(2); }
      ctx.globalCompositeOperation = 'source-over';
      break;
    }
    case 'fox_lanterns': { // 狐火百鬼提燈：上百盞藍色提燈從四方飛來，圍成圓後一起閃爆
      if (!SPR.lanternFox) SPR.lanternFox = makeLantern('#5ab8ff');
      const n = fxQ === 2 ? 90 : fxQ === 1 ? 54 : 28, k = clamp(be / .7, 0, 1);
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + be * 1.5, sx = W / 2 + Math.cos(i * 2.39) * W * .9, sy = H / 2 + Math.sin(i * 2.39) * H * .9;
        const tx = W / 2 + Math.cos(a) * W * (.18 + (i % 3) * .07), ty = H * .48 + Math.sin(a) * H * (.2 + (i % 3) * .06);
        const kk = easeOut3(clamp(k * 1.3 - (i % 10) * .03, 0, 1)), x = lerp(sx, tx, kk), y = lerp(sy, ty, kk), s = 26 + (i % 4) * 6;
        ctx.globalCompositeOperation = 'lighter'; glow(x, y, s * 1.4, [110, 190, 255], .5); ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(SPR.lanternFox, x - s / 3, y - s / 2, s * .66, s);
      }
      if (fox) beastImg('fox', W / 2 - H * .28, H * .2, H * .56 * fox.width / fox.height, H * .56, false, clamp((be - .2) * 3, 0, 1) * (be > .85 ? (1 - be) / .15 : 1));
      if (be > .78 && !c.lanBoom) { c.lanBoom = true; FX.flash = .55; FX.flashRGB = [140, 200, 255]; FX.shake = 18; for (let i = 0; i < 10; i++) shell(W * (.1 + i * .09), H + 10, W * (.1 + rand() * .8), H * (.1 + rand() * .35), 1.3 + rand(), [[110, 190, 255], [255, 255, 255]], pickc(['chrys', 'ring', 'peony']), i * 50); }
      break;
    }
    case 'clash': { // 雙神獸交鋒：金龍從左、九尾狐從右對衝，在正中央撞擊
      if (!dragon || !fox) return;
      const k = clamp(be / .55, 0, 1), h = H * .9;
      const dw = h * dragon.width / dragon.height, fw = h * fox.width / fox.height;
      const hit = be > .55, after = hit ? (be - .55) / .45 : 0;
      const dx = hit ? W / 2 - dw * .95 - after * 260 : lerp(-dw, W / 2 - dw * .95, easeIn3(k));
      const fx2 = hit ? W / 2 - fw * .05 + after * 260 : lerp(W, W / 2 - fw * .05, easeIn3(k));
      ctx.globalCompositeOperation = 'lighter';
      glow(dx + dw / 2, H / 2, h * .5, [255, 170, 50], .5); glow(fx2 + fw / 2, H / 2, h * .5, [110, 190, 255], .5);
      ctx.globalCompositeOperation = 'source-over';
      beastImg('dragon', dx, H / 2 - h / 2, dw, h, false, hit ? 1 - after : 1);
      beastImg('fox', fx2, H / 2 - h / 2, fw, h, false, hit ? 1 - after : 1);
      if (hit && !c.clashBoom) {
        c.clashBoom = true; FX.flash = .6; FX.flashRGB = [255, 255, 255]; FX.shake = 30; FX.punch = -.15; SFX.burst(3); SFX.taiko(1.5);
        firework(W / 2, H / 2, 3, [[255, 210, 90], [120, 190, 255]], 'chrys');
        for (let i = 0; i < 12; i++) shell(W * (.05 + i * .08), H + 10, W * (.08 + rand() * .84), H * (.08 + rand() * .35), 1.4 + rand() * 1.2, i % 2 ? [[255, 210, 90], [255, 255, 220]] : [[120, 190, 255], [255, 255, 255]], pickc(['chrys', 'ring', 'willow', 'crackle']), 200 + i * 80);
      }
      if (hit) { ctx.globalCompositeOperation = 'lighter'; const r = after * Math.max(W, H); ctx.strokeStyle = `rgba(255,255,240,${1 - after})`; ctx.lineWidth = 30 * (1 - after) + 2; ctx.beginPath(); ctx.arc(W / 2, H / 2, r, 0, 7); ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; }
      break;
    }
  }
}
// 奧義時的電影鏡頭：繞著棋盤轉一段、拉近，結束回到玩家原本的角度
function cutinCamera(t) {
  if (FX.cutin) { const e = clamp((t - FX.cutin.t0) / OUGI_MS, 0, 1); cam.yawExtra = Math.sin(e * Math.PI) * 38 * (FX.cutin.color === BLACK ? 1 : -1); cam.pitchExtra = -Math.sin(e * Math.PI) * 8; }
  else if (FX.spin) { const e = clamp((t - FX.spin.t0) / FX.spin.ms, 0, 1); cam.yawExtra = 360 * easeInOut(e); if (e >= 1) { FX.spin = null; cam.yawExtra = 0; } }
  else { cam.yawExtra *= .9; cam.pitchExtra *= .9; }
}

// ---------- 落子召喚：8 種輪流（洗牌袋，8 種都出過才重洗），和落下動畫同時播放 ----------
const SUMMON_NAME = ['金魚躍水', '狐火繞盤', '燈籠升天', '太鼓震波', '團扇旋風', '線香花火', '打上花火', '風鈴雨'];
const summonBag = { 1: [], 2: [] };
FX.summons = [];
function startSummon(p, color) {
  const bag = summonBag[color];
  if (!bag.length) { for (let i = 0; i < 8; i++) bag.push(i); for (let i = 7; i > 0; i--) { const j = (rand() * (i + 1)) | 0; [bag[i], bag[j]] = [bag[j], bag[i]]; } }
  const kind = bag.pop();
  FX.summons.push({ p, color, kind, t0: clock() });
  SFX.summon(kind);
  if (kind === 3) { SFX.taiko(1.2); FX.shake = 14; }
  if (kind === 6) { const q = PP(p, 0); shell(q.x, q.y, q.x + (rand() - .5) * 80, H * (.1 + rand() * .12), 1.6, [sideCols(color)[0], sideCols(color)[1]], 'chrys'); }
}
function goldfishSprite() {
  if (SPR.goldfish) return SPR.goldfish;
  const c = makeCanvas(160, 120), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 160, 0); gr.addColorStop(0, '#ffcf6a'); gr.addColorStop(.6, '#ff5a2a'); gr.addColorStop(1, '#ff8a3a');
  g.fillStyle = gr; goldfishShape(g, 95, 60, 60, 0, 1, null);
  g.fillStyle = '#1a0a0a'; g.beginPath(); g.arc(118, 54, 4, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(100, 48, 12, 5, -.3, 0, 7); g.fill();
  return SPR.goldfish = c;
}
function drawSummons(t) {
  for (let i = FX.summons.length - 1; i >= 0; i--) {
    const s = FX.summons[i], e = (t - s.t0) / 900; if (e >= 1) { FX.summons.splice(i, 1); continue; }
    const [r, c] = RC(s.p), cols = sideCols(s.color), q0 = P(r, c, 0), sc = clamp(lastScale * 1.6, 1, 3.2);
    ctx.globalCompositeOperation = 'lighter';
    switch (s.kind) {
      case 0: { // 金魚躍水：從盤邊跳出劃弧線落到落點，濺起水花
        ctx.globalCompositeOperation = 'source-over';
        const k = clamp(e / .7, 0, 1), sx = P(r, -1.5, 0), x = lerp(sx.x, q0.x, k), y = lerp(sx.y, q0.y, k) - Math.sin(k * Math.PI) * 160 * sc;
        const fs = 64 * sc; ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(Math.cos(k * Math.PI) * -1, .6)); ctx.drawImage(goldfishSprite(), -fs, -fs * .38, fs * 2, fs * .75); ctx.restore();
        if (k >= 1 && !s.splash) { s.splash = 1; for (let j = 0; j < 22; j++) addP({ x: q0.x, y: q0.y, vx: (rand() - .5) * 7, vy: -2 - rand() * 6, g: .3, drag: .97, life: 35, max: 35, col: [150, 220, 255], size: 3, trail: 1.5 }); }
        break;
      }
      case 1: { // 狐火繞盤：藍白狐火繞棋盤一圈再收進落點
        for (let j = 0; j < 5; j++) {
          const a = e * Math.PI * 2.4 + j / 5 * Math.PI * 2, rad = 5.2 * (1 - easeIn3(e)), pr = 4 + Math.cos(a) * rad, pc = 4 + Math.sin(a) * rad;
          const q = P(lerp(pr, r, easeIn3(e)), lerp(pc, c, easeIn3(e)), 30 * (1 - e));
          glow(q.x, q.y, 30 * sc, [110, 190, 255], .9); glow(q.x, q.y - 6, 12 * sc, [240, 250, 255], 1);
        }
        break;
      }
      case 2: { // 燈籠升天
        if (!SPR.lanternB) { SPR.lanternB = makeLantern('#5a8cff'); SPR.lanternW = makeLantern('#ff7aa8'); }
        if (!SPR.lanternR) SPR.lanternR = makeLantern('#ff6a3a');
        ctx.globalCompositeOperation = 'source-over';
        for (let j = 0; j < 6; j++) {
          const a = j / 6 * Math.PI * 2, q = P(r + Math.cos(a) * .9, c + Math.sin(a) * .9, e * 320 + j * 10), s2 = 30 * sc;
          ctx.globalAlpha = e > .7 ? (1 - e) / .3 : 1; ctx.drawImage(SPR.lanternR, q.x - s2 / 3, q.y - s2 / 2, s2 * .66, s2); ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'lighter'; glow(q.x, q.y, s2, [255, 160, 70], .4 * (1 - e)); ctx.globalCompositeOperation = 'source-over';
        }
        break;
      }
      case 3: { // 太鼓震波：三道粗環，畫面震動，「咚！」
        for (let j = 0; j < 3; j++) {
          const ek = e * 1.3 - j * .15; if (ek <= 0 || ek >= 1) continue;
          const rad = ek * 4.5 * CELL * lastScale; ctx.strokeStyle = `rgba(255,140,60,${(1 - ek) * .9})`; ctx.lineWidth = 10 * (1 - ek) + 1;
          ctx.beginPath(); ctx.ellipse(q0.x, q0.y, rad, rad * Math.abs(cosB), 0, 0, 7); ctx.stroke();
        }
        ctx.globalCompositeOperation = 'source-over';
        if (e < .5) { ctx.globalAlpha = 1 - e * 2; text('咚！', q0.x, q0.y - 90 * sc - e * 40, Math.round(46 * sc), '#ffb070'); ctx.globalAlpha = 1; }
        break;
      }
      case 4: { // 團扇旋風：花瓣與火星形成旋風
        for (let j = 0; j < 26; j++) {
          const a = j * .6 + e * 9, rad = (1.6 - e * 1.4) * CELL * lastScale * (1 + (j % 4) * .2), h = (j / 26) * 160 * sc * (1 - e);
          const x = q0.x + Math.cos(a) * rad, y = q0.y + Math.sin(a) * rad * .4 - h;
          glow(x, y, 9 * sc, j % 2 ? [255, 160, 200] : [255, 210, 120], .9);
        }
        break;
      }
      case 5: { // 線香花火：落點冒出劈哩啪啦的分岔火花
        const q = P(r, c, 40); glow(q.x, q.y, 16 * sc, [255, 170, 60], 1);
        if (rand() < .9) for (let j = 0; j < 3; j++) { const a = rand() * 7, v = 3 + rand() * 4; addP({ x: q.x, y: q.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: .15, drag: .9, life: 14, max: 14, col: [255, 220, 140], size: 1.6, trail: 2.5, crack: true }); }
        break;
      }
      case 6: { // 打上花火（彈道在 shell 裡）：落點的光柱
        const top = P(r, c, 260 * (1 - e)); ctx.strokeStyle = `rgba(255,230,180,${(1 - e) * .7})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(q0.x, q0.y); ctx.lineTo(top.x, top.y); ctx.stroke();
        break;
      }
      case 7: { // 風鈴雨：光點像雨一樣落下
        for (let j = 0; j < 18; j++) {
          const pr = r + ((j * 7) % 5 - 2) * .5, pc = c + ((j * 3) % 5 - 2) * .5, z = (1 - ((e * 1.6 + j * .07) % 1)) * 260;
          const q = P(pr, pc, z); glow(q.x, q.y, 10 * sc, j % 2 ? [180, 230, 255] : [255, 240, 200], .85);
        }
        break;
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    if (e < .5 && fxQ > 0) { ctx.globalAlpha = 1 - e * 2; const lq = P(r, c, 120); text(SUMMON_NAME[s.kind], lq.x, lq.y - 20 * sc, Math.round(clamp(17 * sc, 14, 26)), s.color === BLACK ? '#ffe3a0' : '#ffd0e4'); ctx.globalAlpha = 1; }
  }
}

// ---------- 局勢事件 ----------
FX.events = [];
function eventDanger(p) { FX.events.push({ k: 'danger', p, t0: clock(), ms: 1300 }); SFX.atari(); }
function eventTimeStop(p) { FX.events.push({ k: 'timestop', p, t0: clock(), ms: 1700 }); SFX.ko(); }
function eventReversal(color) { FX.events.push({ k: 'reversal', color, t0: clock(), ms: 1800 }); FX.spin = { t0: clock(), ms: 1300 }; banner('逆轉！', color === BLACK ? [255, 210, 110] : [255, 140, 190], 1700, 110, `${NAME[color]}反超領先`); for (let i = 0; i < 6; i++) setTimeout(() => SFX.taiko(.9 + i * .1), i * 110); FX.shake = 14; }
function eventClimax() { FX.climax = clock(); banner('祭典高潮！', [255, 150, 90], 2000, 96, '最後 10 個空點'); SFX.taiko(1.5); if (BGM.setRate) BGM.setRate(1.08); FX.flash = .35; }
function drawEvents(t) {
  for (let i = FX.events.length - 1; i >= 0; i--) {
    const ev = FX.events[i], e = (t - ev.t0) / ev.ms; if (e >= 1) { FX.events.splice(i, 1); continue; }
    if (ev.k === 'danger') { // 紅色暗角脈動＋「危」字印砸在棋子上
      const pulse = .5 + .5 * Math.sin(e * Math.PI * 6);
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .3, W / 2, H / 2, Math.max(W, H) * .75);
      g.addColorStop(0, 'rgba(255,0,30,0)'); g.addColorStop(1, `rgba(255,0,40,${.5 * pulse * (1 - e)})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const q = PP(ev.p, STONE_T + 50), k = clamp(e / .15, 0, 1), fs = Math.round(70 * clamp(lastScale, .8, 1.6) * (2.4 - 1.4 * easeOutBack(k)));
      ctx.globalAlpha = e > .75 ? (1 - e) / .25 : 1;
      ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(-.12);
      ctx.fillStyle = 'rgba(200,20,40,.85)'; ctx.fillRect(-fs * .62, -fs * .62, fs * 1.24, fs * 1.24); ctx.strokeStyle = '#fff2d0'; ctx.lineWidth = 3; ctx.strokeRect(-fs * .55, -fs * .55, fs * 1.1, fs * 1.1);
      text('危', 0, 4, fs, '#fff6e0', { stroke: 'rgba(80,0,10,.9)' });
      ctx.restore(); ctx.globalAlpha = 1;
    } else if (ev.k === 'timestop') { // 時間暫停：畫面去色＋鐘面＋「劫」
      const a = e < .1 ? e / .1 : e > .8 ? (1 - e) / .2 : 1;
      ctx.globalAlpha = a * .92; ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = `rgba(20,30,60,${.25 * a})`; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
      const q = PP(ev.p, 30), R = 90 * clamp(lastScale, .8, 1.5);
      ctx.strokeStyle = `rgba(255,230,170,${a})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(q.x, q.y - R * .6, R, 0, 7); ctx.stroke();
      for (let k = 0; k < 12; k++) { const an = k / 12 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(q.x + Math.cos(an) * R * .85, q.y - R * .6 + Math.sin(an) * R * .85); ctx.lineTo(q.x + Math.cos(an) * R, q.y - R * .6 + Math.sin(an) * R); ctx.stroke(); }
      const hand = -Math.PI / 2 + Math.min(e, .3) * 6; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(q.x, q.y - R * .6); ctx.lineTo(q.x + Math.cos(hand) * R * .8, q.y - R * .6 + Math.sin(hand) * R * .8); ctx.stroke();
      ctx.globalAlpha = a; text('時間暫停', W / 2, H * .22, Math.min(80, W * .07), '#fff1c8', { lw: 9 }); text('劫：下一手不能立刻提回', W / 2, H * .22 + 60, 24, '#ffe0a0'); ctx.globalAlpha = 1;
    }
  }
  // 祭典高潮：最後階段天空持續連發
  if (FX.climax && S.phase === 'play' && rand() < (fxQ ? .025 : .01)) shell(W * (.1 + rand() * .8), H + 10, W * (.1 + rand() * .8), H * (.06 + rand() * .22), .9 + rand() * .8, pickc(PALETTES), pickc(['peony', 'chrys', 'willow', 'ring']));
}

// ---------- 形勢引信條（上方）：火花在誰那邊＝誰領先 ----------
let fuseShare = .5;
function drawFuse(t) {
  const fc = $('fuse'); if (!fc) return;
  const g = fc.getContext('2d'), w = fc.width, h = fc.height;
  g.clearRect(0, 0, w, h);
  const target = S.est ? 1 / (1 + Math.exp(S.est.diff / 6)) : .5;   // 黑方占比
  fuseShare += (target - fuseShare) * .05;
  const x0 = 30, x1 = w - 30, y = h * .45, fx = lerp(x1, x0, fuseShare);
  g.lineCap = 'round';
  g.strokeStyle = '#6a3a1a'; g.lineWidth = 6; g.beginPath(); g.moveTo(x0, y); for (let x = x0; x <= x1; x += 6) g.lineTo(x, y + Math.sin(x * .09) * 2); g.stroke();
  const gb = g.createLinearGradient(x0, 0, fx, 0); gb.addColorStop(0, '#3a6aff'); gb.addColorStop(1, '#ffd36b');
  g.strokeStyle = gb; g.lineWidth = 4; g.beginPath(); g.moveTo(x0, y); for (let x = x0; x <= fx; x += 6) g.lineTo(x, y + Math.sin(x * .09) * 2); g.stroke();
  const gw = g.createLinearGradient(fx, 0, x1, 0); gw.addColorStop(0, '#fff0f6'); gw.addColorStop(1, '#ff7aa8');
  g.strokeStyle = gw; g.beginPath(); g.moveTo(fx, y); for (let x = fx; x <= x1; x += 6) g.lineTo(x, y + Math.sin(x * .09) * 2); g.stroke();
  const fl = 1 + .3 * Math.sin(t * .03);
  const rg = g.createRadialGradient(fx, y, 0, fx, y, 16 * fl); rg.addColorStop(0, '#fff'); rg.addColorStop(.3, '#ffd06a'); rg.addColorStop(1, 'rgba(255,120,40,0)');
  g.fillStyle = rg; g.beginPath(); g.arc(fx, y, 16 * fl, 0, 7); g.fill();
  g.fillStyle = '#ffe9b0'; g.font = 'bold 14px sans-serif'; g.textAlign = 'center';
  if (S.est) { const d = S.est.diff; g.fillText(d < 0 ? `形勢：夏音領先約 ${(-d).toFixed(1)}` : `形勢：燈真領先約 ${d.toFixed(1)}`, w / 2, h * .92); }
}

// ---------- 奧義展示：一鍵連播全部大招（不改棋局） ----------
let showcase = null;
async function runShowcase() {
  if (S.phase !== 'play' || S.busy || showcase) return;
  showcase = true; S.busy = true; updateUI();
  const gid = gameId;
  banner('奧義展示', [255, 220, 150], 1400, 90, '十二大奧義＋花火四級');
  await wait(1300);
  const keys = []; for (let i = 0; i < Math.max(BIG_LIST[1].length, BIG_LIST[2].length); i++) { if (BIG_LIST[1][i]) keys.push([BLACK, BIG_LIST[1][i]]); if (BIG_LIST[2][i]) keys.push([WHITE, BIG_LIST[2][i]]); } keys.push([BLACK, 'clash']);
  for (const [color, k] of keys) { if (gid !== gameId) break; startBig(color, k); await wait(BIG_MS + 200); }
  const empties = []; for (let p = 0; p < 81; p++) if (!S.board[p]) empties.push(p);
  for (const n of [1, 3, 5, 8]) {
    if (gid !== gameId || empties.length < n) break;
    const pick = empties.slice().sort(() => rand() - .5).slice(0, n);
    const total = launchCaptured(pick, n % 2 ? WHITE : BLACK, n % 2 ? BLACK : WHITE);
    await wait(total + 1400);
  }
  if (gid === gameId) { S.busy = false; updateUI(); }
  showcase = null;
}
