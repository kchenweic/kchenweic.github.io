// ============================================================
//  音效 v2：電影預告片等級的合成音效（重低音、銅管 BRAAAM、爆裂、雷擊、碎玻璃、合唱…）
//  每一招有兩段聲音：
//    SFX.fx(名)  ＝ 招式一開始的「醞釀」（風格音樂動機＋上升音）
//    SFX.hit(名) ＝ 畫面最高潮那一瞬間的「重擊」（跟畫面同步，由特效本身呼叫）
//  全部即時合成，不需要任何音效檔，離線也能用。
// ============================================================
(() => {
  const base = { fx: SFX.fx.bind(SFX), taiko: SFX.taiko.bind(SFX), burst: SFX.burst.bind(SFX), thunder: SFX.thunder.bind(SFX), scream: SFX.scream.bind(SFX), heartbeat: SFX.heartbeat.bind(SFX), land: SFX.land.bind(SFX), capture: SFX.capture.bind(SFX) };
  let ac = null, bus = null, hall = null, plate = null, sat = null, noiseW = null, noiseB = null;

  function ok() {
    SFX.init(); ac = SFX.ctx; if (!ac || !SFX._in) return false;
    if (ac.state === 'suspended') ac.resume();
    if (!bus) build();
    return !SFX._muted;
  }
  function makeIR(sec, decay, dark) {
    const len = Math.floor(ac.sampleRate * sec), b = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { lp = lp * dark + (Math.random() * 2 - 1) * (1 - dark); d[i] = lp * Math.pow(1 - i / len, decay) * (i < 200 ? i / 200 : 1); } }
    return b;
  }
  function curve(k) { const n = 2048, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); } return c; }
  function build() {
    // 飽和（讓聲音更「厚、更大聲」）→ 接到原本的壓縮器＋限幅器（音量鍵、靜音仍然有效）
    sat = ac.createWaveShaper(); sat.curve = curve(2.6); sat.oversample = '2x';
    bus = ac.createGain(); bus.gain.value = 1.15;
    const post = ac.createGain(); post.gain.value = .9;
    bus.connect(sat); sat.connect(post); post.connect(SFX._in);
    hall = ac.createConvolver(); hall.buffer = makeIR(4.2, 2.2, .82); const hg = ac.createGain(); hg.gain.value = .55; hall.connect(hg); hg.connect(SFX._in);
    plate = ac.createConvolver(); plate.buffer = makeIR(1.4, 3, .35); const pg = ac.createGain(); pg.gain.value = .4; plate.connect(pg); pg.connect(SFX._in);
    const len = ac.sampleRate * 3; noiseW = ac.createBuffer(1, len, ac.sampleRate); noiseB = ac.createBuffer(1, len, ac.sampleRate);
    const w = noiseW.getChannelData(0), br = noiseB.getChannelData(0); let last = 0;
    for (let i = 0; i < len; i++) { w[i] = Math.random() * 2 - 1; last = (last + .02 * w[i]) / 1.02; br[i] = last * 3.5; }
  }
  // 一條輸出：乾聲進 bus，另外按比例送進大殘響（hall）與短殘響（plate）
  function out(g = 1, wet = .35, pl = .15) {
    const o = ac.createGain(); o.gain.value = g; o.connect(bus);
    if (wet > 0) { const s = ac.createGain(); s.gain.value = wet; o.connect(s); s.connect(hall); }
    if (pl > 0) { const s = ac.createGain(); s.gain.value = pl; o.connect(s); s.connect(plate); }
    return o;
  }
  const T = () => ac.currentTime + .01;
  function env(g, t, a, peak, d, hold = 0) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.0002, peak), t + a); if (hold) g.gain.setValueAtTime(peak, t + a + hold); g.gain.exponentialRampToValueAtTime(.0001, t + a + hold + d); }
  function osc(type, f0, f1, t, a, peak, d, dest, hold = 0, det = 0) {
    t = Math.max(ac.currentTime + .005, t);
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.detune.value = det;
    o.frequency.setValueAtTime(Math.max(15, f0), t); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(15, f1), t + a + hold + d);
    env(g, t, a, peak, d, hold); o.connect(g); g.connect(dest); o.start(t); o.stop(t + a + hold + d + .1); return o;
  }
  function nz(t, a, peak, d, dest, type = 'lowpass', f0 = 1000, f1 = null, q = .8, brown = false, hold = 0) {
    t = Math.max(ac.currentTime + .005, t);
    const s = ac.createBufferSource(); s.buffer = brown ? noiseB : noiseW; s.loop = true;
    const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + a + hold + d);
    const g = ac.createGain(); env(g, t, a, peak, d, hold);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 2); s.stop(t + a + hold + d + .1); return f;
  }
  const rnd = (a, b) => a + Math.random() * (b - a);

  // ---------------- 基本音色庫 ----------------
  const K = {
    // 電影重低音下墜（全部重擊的核心）
    sub(t, p = 1) { const d = out(1, .15, 0); osc('sine', 110, 28, t, .004, 1.3 * p, 1.6 + .6 * p, d); osc('sine', 55, 30, t, .01, .7 * p, 2.2, d); },
    kick(t, p = 1) { const d = out(1, .1, .1); osc('sine', 180, 42, t, .002, 1.2 * p, .35, d); nz(t, .001, .8 * p, .03, d, 'highpass', 3000); },
    crack(t, p = 1) { const d = out(1, .3, .25); nz(t, .001, 1.3 * p, .09, d, 'highpass', 1800, 900); nz(t, .002, .9 * p, .4, d, 'bandpass', 2600, 700, 1.2); },
    rumble(t, dur, p = 1) { const d = out(1, .4, 0); nz(t, .08, 1.1 * p, dur, d, 'lowpass', 260, 60, .7, true); },
    // 爆炸：裂音＋低頻＋碎屑嘶聲＋長殘響
    explode(t, p = 1) { K.sub(t, p); K.kick(t, p); K.crack(t, p); const d = out(1, .6, .2); nz(t, .005, 1.2 * p, 1.8 * p, d, 'lowpass', 5000, 90, .6); nz(t + .05, .02, .45 * p, 2.4, d, 'bandpass', 900, 200, .6, true); K.crackle(t + .15, 1.4, 40 * p, .35 * p); },
    crackle(t, dur, n, p = .4) { const d = out(1, .3, .2); for (let i = 0; i < n; i++) { const tt = t + Math.pow(Math.random(), 1.6) * dur; nz(tt, .001, p * rnd(.4, 1), rnd(.01, .04), d, 'highpass', rnd(2500, 7000)); } },
    // 電影銅管 BRAAAM：一堆走音鋸齒波＋濾波器慢慢打開＋失真
    braam(t, root = 55, dur = 1.8, p = 1, bright = 2600) {
      const d = out(1, .55, .2), f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 2.2; f.frequency.setValueAtTime(180, t); f.frequency.exponentialRampToValueAtTime(bright, t + .25); f.frequency.exponentialRampToValueAtTime(400, t + dur);
      const g = ac.createGain(); env(g, t, .04, .55 * p, dur * .85, dur * .15); f.connect(g); g.connect(d);
      for (const [m, det] of [[1, -14], [1, 12], [1.5, -6], [2, 7], [2, -9], [.5, 0], [3, 4]]) osc('sawtooth', root * m, root * m * .985, t, .02, .22, dur, f, 0, det);
      K.sub(t, .8 * p);
    },
    // 上升音（鋪陳）：雜訊掃頻＋音高上升＋越來越快的顫音
    riser(t, dur = 1, p = 1) { const d = out(1, .4, .1); nz(t, dur * .9, .7 * p, .08, d, 'bandpass', 300, 7000, 2.5); osc('sawtooth', 90, 900, t, dur * .9, .18 * p, .06, d); osc('sine', 200, 1600, t, dur * .9, .2 * p, .05, d); },
    reverse(t, dur = .8, p = 1) { const d = out(1, .5, .1); nz(t, dur, .8 * p, .02, d, 'highpass', 1200, 6000, .7); },
    whoosh(t, dur = .5, p = 1, up = true) { const d = out(1, .35, .1); nz(t, dur * .45, .8 * p, dur * .55, d, 'bandpass', up ? 400 : 3500, up ? 3500 : 300, 1.6); },
    // 碎玻璃／冰裂
    shatter(t, p = 1) { K.crack(t, p); const d = out(1, .5, .4); for (let i = 0; i < 46; i++) { const tt = t + Math.pow(Math.random(), 2) * .9, f = rnd(1800, 9000); osc('sine', f, f * rnd(.97, 1.02), tt, .001, rnd(.08, .22) * p, rnd(.08, .5), d); } nz(t, .002, 1 * p, .6, d, 'highpass', 4000, 9000, .7); K.sub(t, .6 * p); },
    // 雷：撕裂聲＋多次延遲轟隆
    thunder(t, p = 1) { K.crack(t, 1.3 * p); const d = out(1, .7, .2); nz(t, .002, 1.2 * p, .35, d, 'highpass', 900, 300, .8); for (let i = 0; i < 3; i++) nz(t + .08 + i * rnd(.15, .35), .05, (1 - i * .25) * p, 1.6, d, 'lowpass', 400, 50, .8, true); K.sub(t, p); },
    // 電流嗡嗡（頻率亂跳）
    elec(t, dur = .8, p = 1) { const d = out(1, .25, .3), f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 1.4; f.connect(d); const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; for (let k = 0; k < dur / .018; k++) o.frequency.setValueAtTime(rnd(80, 1400), t + k * .018); env(g, t, .005, .35 * p, dur); o.connect(g); g.connect(f); o.start(t); o.stop(t + dur + .1); osc('sawtooth', 60, 60, t, .01, .25 * p, dur, d); },
    // 火焰：低頻呼嘯＋劈啪
    fire(t, dur = 1.2, p = 1) { const d = out(1, .35, .1); nz(t, .15, .9 * p, dur, d, 'lowpass', 500, 1600, .7, true); nz(t, .1, .5 * p, dur, d, 'bandpass', 900, 400, .8); K.crackle(t, dur, 50, .3 * p); },
    // 水：泡泡（快速上升音）＋浪花
    water(t, dur = 1, p = 1) { const d = out(1, .4, .2); for (let i = 0; i < 26; i++) { const tt = t + Math.random() * dur, f = rnd(300, 900); osc('sine', f, f * 2.4, tt, .004, .14 * p, .07, d); } nz(t, .1, .7 * p, dur, d, 'bandpass', 1200, 500, .7); },
    splash(t, p = 1) { const d = out(1, .5, .3); nz(t, .005, 1.1 * p, 1, d, 'lowpass', 6000, 400, .6); K.water(t + .05, .6, p * .7); K.sub(t, .6 * p); },
    // 寺鐘／銅鑼：不和諧泛音、超長餘韻
    gong(t, f = 70, p = 1) { const d = out(1, .6, .2); for (const [m, a, dd] of [[1, 1, 6], [1.47, .6, 4], [2.09, .5, 3.5], [2.56, .4, 3], [3.4, .25, 2], [4.9, .18, 1.5]]) osc('sine', f * m, f * m * .995, t, .004, .35 * a * p, dd, d); nz(t, .002, .7 * p, .3, d, 'bandpass', 600, 200, .9); K.sub(t, .5 * p); },
    bell(t, f = 520, p = 1) { const d = out(1, .6, .3); for (const [m, a, dd] of [[1, 1, 3.5], [2.76, .45, 2], [5.4, .25, 1.2], [8.9, .12, .6], [.5, .4, 4]]) osc('sine', f * m, f * m, t, .002, .28 * a * p, dd, d); },
    // 合唱「啊——」（共振峰濾波）：神聖或恐怖
    choir(t, notes, dur = 1.8, p = 1, dark = false) {
      const d = out(1, .8, .2);
      const forms = dark ? [[400, 8, 1], [800, 10, .5], [2600, 12, .2]] : [[730, 9, 1], [1100, 10, .6], [2700, 12, .25]];
      const mix = ac.createGain(); env(mix, t, .25, .5 * p, dur * .7, dur * .3);
      for (const [ff, q, gg] of forms) { const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = ff; f.Q.value = q; const g = ac.createGain(); g.gain.value = gg * 3; mix.connect(f); f.connect(g); g.connect(d); }
      for (const n of notes) for (const det of [-10, 0, 9]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = n; o.detune.value = det; const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = rnd(4.5, 6); lg.gain.value = n * .012; lfo.connect(lg); lg.connect(o.frequency); o.connect(mix); o.start(t); o.stop(t + dur + .2); lfo.start(t); lfo.stop(t + dur + .2); }
    },
    // 尖叫（恐怖）
    scream(t, p = 1) { const d = out(1, .7, .2), f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 3; f.connect(d); const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(700, t); o.frequency.linearRampToValueAtTime(1500, t + .15); o.frequency.linearRampToValueAtTime(1100, t + .9); o.frequency.exponentialRampToValueAtTime(400, t + 1.4); const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 9; lg.gain.value = 60; l.connect(lg); lg.connect(o.frequency); env(g, t, .03, .7 * p, 1.3); o.connect(g); g.connect(f); o.start(t); o.stop(t + 1.5); l.start(t); l.stop(t + 1.5); nz(t, .03, .5 * p, 1.2, d, 'bandpass', 2400, 800, 2); },
    heartbeat(t, p = 1) { const d = out(1, .2, 0); for (const dt of [0, .22]) { osc('sine', 70, 38, t + dt, .005, 1.2 * p * (dt ? .75 : 1), .3, d); nz(t + dt, .002, .3 * p, .06, d, 'lowpass', 300); } },
    // 鬼哭（顫抖的滑音＋大殘響）
    wail(t, dur = 1.6, p = 1) { const d = out(.9, 1, 0); const o = osc('sine', 300, 180, t, .3, .35 * p, dur, d); const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 5; lg.gain.value = 25; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + .5); osc('triangle', 610, 340, t + .1, .3, .12 * p, dur, d); },
    // 太鼓
    taiko(t, p = 1) { const d = out(1, .45, .2); osc('sine', 120, 48, t, .003, 1.3 * p, .7, d); nz(t, .002, .9 * p, .18, d, 'bandpass', 220, 120, 1.2); nz(t, .001, .5 * p, .03, d, 'highpass', 2500); },
    // 風
    wind(t, dur = 1.4, p = 1) { const d = out(1, .4, 0); const f = nz(t, dur * .4, .9 * p, dur * .6, d, 'bandpass', 500, 1800, 6); f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(2200, t + dur * .5); f.frequency.linearRampToValueAtTime(700, t + dur); },
    // 閃亮上升鈴音（華麗系）
    glitter(t, n = 16, gap = .04, p = 1, root = 1046) { const d = out(1, .5, .3), sc = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28]; for (let i = 0; i < n; i++) { const f = root * Math.pow(2, sc[i % sc.length] / 12); osc('sine', f, f, t + i * gap, .002, .14 * p, .6, d); osc('sine', f * 2.01, f * 2.01, t + i * gap, .002, .05 * p, .3, d); } },
    // 刀光「鏘——」
    shing(t, p = 1) { const d = out(1, .5, .4); for (const f of [3200, 4700, 6100, 8300]) osc('sine', f, f * .99, t, .002, .16 * p, 1.2, d); nz(t, .002, .8 * p, .3, d, 'highpass', 5000, 9000, .7); K.whoosh(t - .12, .25, .8 * p, true); },
    // 錄音帶倒帶＋故障
    rewind(t, dur = .9, p = 1) { const d = out(1, .2, .2), o = osc('sawtooth', 1400, 90, t, .01, .3 * p, dur, d), g = ac.createGain(); for (let i = 0; i < dur / .05; i++) { const tt = t + i * .05; o.frequency.setValueAtTime(rnd(200, 2400), tt); } nz(t, .01, .5 * p, dur, d, 'bandpass', 3000, 400, 3); },
    // 花火爆開（升空＋爆＋劈啪）
    firework(t, p = 1) { K.kick(t, .7 * p); K.crack(t, .6 * p); const d = out(1, .6, .3); nz(t, .002, .8 * p, 1.2, d, 'lowpass', 4000, 300, .6); K.crackle(t + .2, 1.2, 50 * p, .3 * p); },
    launch(t, p = 1) { const d = out(1, .3, .1); nz(t, .02, .5 * p, .6, d, 'bandpass', 600, 3000, 2); osc('sine', 300, 1600, t, .02, .08 * p, .6, d); },
  };
  // 時間不能早於「現在」：統一夾住（避免負時間錯誤）
  for (const k of Object.keys(K)) { const f = K[k]; K[k] = (t, ...a) => { try { f(Math.max(ac.currentTime + .005, t), ...a); } catch (e) { } }; }
  SFX.kit = K;

  // ---------------- 每一招的醞釀（SFX.fx） ----------------
  // 用調性區分風格：華麗＝明亮大調鈴音＋合唱；恐怖＝不和諧低音合唱＋心跳；爆炸＝銅管＋上升音；緊張＝電流＋上升音
  const FXR = {
    explode: t => { K.riser(t, .3, .8); K.braam(t + .28, 55, 1.4, 1); },
    shellball: t => { K.launch(t, 1.2); K.riser(t, .45, .8); },
    thunder: t => { K.elec(t, .5, .7); K.rumble(t, 1.4, .8); K.riser(t, .45, .6); },
    hammer: t => { K.rumble(t, .8, 1); K.elec(t, .55, .8); K.riser(t, .55, 1); K.braam(t + .2, 41, 1, .6, 1200); },
    stare: t => { K.heartbeat(t, 1); K.choir(t, [110, 116.5, 164.8], 1.6, .8, true); },
    eye: t => { K.heartbeat(t, 1); K.choir(t, [98, 103.8, 146.8], 1.6, .8, true); K.reverse(t, .5, .7); },
    hannya: t => { K.reverse(t, .3, .9); K.scream(t + .28, .8); K.braam(t + .28, 46, 1.2, .8, 1600); },
    hands: t => { K.choir(t, [92.5, 98, 138.6], 1.8, 1, true); K.wail(t + .1, 1.4, .9); K.heartbeat(t + .3, .9); },
    onibi: t => { K.wail(t, 1.6, .9); K.choir(t, [123.5, 130.8, 185], 1.6, .7, true); K.fire(t + .1, 1, .4); },
    bloodmoon: t => { K.heartbeat(t, 1.1); K.heartbeat(t + .5, 1.1); K.choir(t, [73.4, 77.8, 110], 2, 1, true); K.rumble(t, 1.4, .7); },
    higan: t => { K.heartbeat(t, 1); K.choir(t, [82.4, 87.3, 123.5, 130.8], 2, 1, true); K.wail(t + .3, 1.2, .8); },
    parade: t => { K.taiko(t, 1); K.taiko(t + .25, .9); K.taiko(t + .5, 1); K.choir(t, [98, 103.8, 146.8], 1.6, .7, true); },
    ninetail: t => { K.fire(t, 1.3, .8); K.choir(t, [233, 311, 370, 466], 1.6, .7); K.whoosh(t + .2, .5, 1); K.whoosh(t + .45, .5, 1, false); },
    fox: t => { K.bell(t, 880, .8); K.fire(t, 1.2, .7); K.choir(t, [233, 311, 370], 1.6, .6); },
    feather: t => { K.glitter(t, 14, .035, 1, 784); K.choir(t, [392, 494, 587, 784], 1.6, .8); K.wind(t + .2, 1, .7); },
    phoenix: t => { K.fire(t, 1.3, 1); K.braam(t + .15, 65.4, 1.3, .8, 3000); K.glitter(t + .3, 12, .04, .8, 1046); },
    sakura: t => { K.glitter(t, 18, .03, .9, 1175); K.wind(t + .15, 1.2, .9); K.choir(t, [440, 554, 659, 880], 1.5, .6); },
    lanterns: t => { K.glitter(t, 12, .06, .8, 659); K.choir(t, [330, 415, 494], 1.6, .6); },
    triple: t => { K.launch(t, 1); K.launch(t + .2, 1); K.launch(t + .4, 1); },
    barrage: t => { for (let i = 0; i < 6; i++) K.launch(t + i * .04, .8); K.riser(t, .3, .7); K.firework(t + .3, 1.2); K.firework(t + .45, 1); },
    slowmo: t => { K.reverse(t, .5, 1); K.heartbeat(t + .1, 1); K.braam(t + .45, 41, 1.4, 1, 900); },
    goldfish: t => { K.water(t, 1.1, 1); K.glitter(t, 14, .05, .8, 880); },
    koi: t => { K.water(t, 1.2, 1); K.wind(t, 1, .5); K.choir(t + .2, [294, 370, 440, 587], 1.4, .6); K.riser(t + .2, .6, .7); },
    tsunami: t => { K.rumble(t, 1.4, 1); K.wind(t, 1.2, .8); K.splash(t + .3, 1); },
    whale: t => { const d = out(1, .9, 0); osc('sine', 180, 420, t, .3, .45, 1.1, d); osc('sine', 420, 160, t + 1, .2, .35, 1, d); K.glitter(t + .2, 10, .07, .6, 784); },
    quake: t => { K.rumble(t, 1.6, 1.3); K.sub(t, 1); K.crack(t + .1, .8); K.braam(t + .05, 36.7, 1.4, .8, 900); },
    pillar: t => { K.fire(t, 1.2, 1); K.riser(t, .4, .8); K.braam(t + .35, 49, 1.2, .9, 2200); },
    tornado: t => { K.wind(t, 1.4, 1.2); K.fire(t, 1.3, .8); K.riser(t, .7, .6); },
    meteor: t => { K.riser(t, .5, 1); K.fire(t, .5, .8); K.whoosh(t + .1, .45, 1.2, false); },
    sunfall: t => { K.rumble(t, 1.2, 1); K.riser(t, .75, 1.1); K.braam(t, 32.7, 1, .5, 700); K.fire(t, 1, .8); },
    slash: t => { K.reverse(t, .3, .7); K.shing(t + .3, 1.2); },
    slash3: t => { K.shing(t, 1); K.shing(t + .18, 1); K.shing(t + .36, 1.2); },
    chain: t => { K.elec(t, 1.1, 1); K.thunder(t + .2, .6); },
    goldrain: t => { K.glitter(t, 24, .03, 1, 1318); K.riser(t, .9, .6); K.choir(t, [523, 659, 784, 1046], 1.6, .5); },
    aurora: t => { K.choir(t, [349, 440, 523, 698], 2.2, .9); K.glitter(t + .2, 16, .06, .6, 1397); },
    ice: t => { K.wind(t, .7, .8); K.glitter(t, 10, .03, .7, 2093); const d = out(1, .8, .3); osc('sine', 3000, 2200, t, .3, .1, .6, d); K.riser(t + .1, .6, .7); },
    shatter: t => { K.shatter(t, 1); },
    wind: t => { K.wind(t, 1.4, 1.2); K.whoosh(t + .1, .6, 1); },
    vortex: t => { K.reverse(t, .8, 1); K.choir(t, [65.4, 69.3, 98], 1.6, .8, true); K.rumble(t, 1.4, .8); },
    mirror: t => { K.bell(t, 659, 1); K.choir(t + .1, [523, 659, 784, 1046], 2, .9); K.glitter(t + .2, 14, .05, .7, 1568); },
    seal: t => { K.taiko(t, 1); K.bell(t + .05, 440, .7); K.elec(t + .1, .4, .4); },
    rewind: t => { K.rewind(t, .8, 1); K.elec(t + .1, .4, .4); K.reverse(t + .3, .45, .9); },
    dragon: t => { K.braam(t, 49, 1.6, 1, 2600); K.choir(t + .1, [196, 247, 294, 392], 1.6, .8); K.gong(t, 65, .7); },
    drum: t => { K.taiko(t, 1.2); K.taiko(t + .14, 1); K.taiko(t + .28, 1.3); },
    bell: t => { K.bell(t, 523, 1.1); K.gong(t, 98, .6); },
    rain: t => { K.water(t, 1.5, .6); K.glitter(t, 14, .07, .6, 1046); },
    bigRise: t => { K.riser(t, 1.1, 1.2); K.rumble(t, 1.1, 1); K.reverse(t + .3, .8, 1); },
    bigHit: t => { K.explode(t, 1.4); K.braam(t, 41, 2.2, 1.2, 2400); K.gong(t, 55, .8); },
    goldfishBig: t => { K.splash(t, 1); },
  };
  // ---------------- 高潮重擊（SFX.hit）：跟畫面同一瞬間 ----------------
  const HIT = {
    explode: t => K.explode(t, 1.3), shellball: t => { K.explode(t, 1.3); K.firework(t + .1, 1); },
    thunder: t => K.thunder(t, 1.3), chain: t => K.thunder(t, 1.1),
    hammer: t => { K.thunder(t, 1.4); K.explode(t, 1.2); K.braam(t, 36.7, 1.8, 1.1, 2000); },
    stare: t => { K.braam(t, 41, 1.3, 1, 1400); K.scream(t, .6); }, eye: t => { K.braam(t, 41, 1.3, 1, 1400); K.reverse(t - .1, .1, .8); },
    hannya: t => { K.scream(t, 1); K.explode(t, .8); },
    hands: t => { K.scream(t, 1.1); K.sub(t, 1.2); K.crack(t, 1); K.braam(t, 38.9, 1.5, 1, 1200); },
    onibi: t => { K.fire(t, 1.2, 1.3); K.explode(t, 1); K.choir(t, [123.5, 185, 247], 1.2, .8, true); },
    bloodmoon: t => { K.braam(t, 36.7, 2, 1.2, 1600); K.scream(t + .05, .6); K.gong(t, 49, .7); },
    higan: t => { K.scream(t, 1); K.braam(t, 41, 1.6, 1.1, 1400); },
    parade: t => { K.explode(t, 1); K.scream(t + .1, .7); },
    ninetail: t => { K.explode(t, 1.2); K.fire(t, 1.4, 1.2); K.whoosh(t - .15, .3, 1.2); },
    fox: t => { K.explode(t, 1); K.bell(t, 880, 1); },
    feather: t => { K.wind(t, 1, 1.3); K.sub(t, 1); K.crack(t, .7); K.glitter(t, 16, .025, 1, 1046); },
    phoenix: t => { K.explode(t, 1.2); K.fire(t, 1.4, 1.2); K.glitter(t + .1, 14, .03, .8, 1318); },
    sakura: t => { K.wind(t, 1.2, 1.3); K.sub(t, .9); K.glitter(t, 18, .025, .9, 1397); },
    lanterns: t => { K.firework(t, 1); K.glitter(t, 14, .04, .8, 1046); },
    triple: t => { K.firework(t, 1.2); K.firework(t + .18, 1.1); K.firework(t + .36, 1.3); },
    barrage: t => { K.firework(t, 1.3); K.explode(t, 1); K.firework(t + .2, 1.1); K.crackle(t + .3, 1.6, 90, .35); },
    slowmo: t => { K.explode(t, 1.4); K.gong(t, 55, .8); },
    goldfish: t => { K.splash(t, 1.2); }, koi: t => { K.splash(t, 1.1); K.braam(t, 49, 1.6, 1, 2600); K.gong(t, 65, .7); K.glitter(t + .1, 16, .04, .8, 1046); },
    tsunami: t => { K.splash(t, 1.4); K.rumble(t, 1.6, 1.2); K.explode(t, .9); },
    whale: t => { K.explode(t, 1.1); K.firework(t + .1, 1.2); K.crackle(t + .2, 1.6, 80, .35); K.glitter(t + .2, 16, .04, .8, 1046); },
    quake: t => { K.explode(t, 1.4); K.rumble(t, 2, 1.4); }, pillar: t => { K.explode(t, 1.2); K.fire(t, 1.4, 1.3); },
    tornado: t => { K.explode(t, 1.1); K.wind(t, 1.2, 1.3); }, meteor: t => { K.explode(t, 1.5); K.rumble(t + .1, 2, 1.3); },
    sunfall: t => { K.explode(t, 1.6); K.braam(t, 32.7, 2.2, 1.2, 1800); K.rumble(t, 2.4, 1.4); },
    slash: t => { K.shing(t, 1.3); K.sub(t, 1); K.crack(t, .8); }, slash3: t => { K.shing(t, 1.3); K.explode(t, .8); },
    goldrain: t => { K.explode(t, 1.1); K.glitter(t, 22, .025, 1, 1318); },
    aurora: t => { K.sub(t, 1); K.bell(t, 659, 1); K.glitter(t, 20, .03, .9, 1568); K.choir(t, [523, 659, 784, 1046], 1.6, .8); },
    ice: t => K.shatter(t, 1.4), shatter: t => K.shatter(t, 1.3),
    wind: t => { K.wind(t, 1, 1.3); K.sub(t, .9); }, vortex: t => { K.explode(t, 1.1); K.reverse(t - .1, .1, .6); },
    mirror: t => { K.bell(t, 784, 1.3); K.sub(t, 1); K.glitter(t, 20, .03, 1, 1568); K.choir(t, [523, 659, 784, 1046], 1.5, .8); },
    seal: t => { K.taiko(t, 1.4); K.gong(t, 73, 1); K.sub(t, 1); },
    rewind: t => { K.sub(t, 1.2); K.crack(t, 1); K.whoosh(t - .2, .2, 1.2); K.bell(t + .05, 523, .7); },
    dragon: t => { K.explode(t, 1.1); K.braam(t, 49, 1.8, 1.1, 2800); },
    drum: t => K.taiko(t, 1.5), bell: t => { K.gong(t, 73, 1.1); K.bell(t, 523, 1); }, rain: t => K.splash(t, .9),
  };
  SFX.fx = function (name) { if (!ok()) return; const t = T(); const r = FXR[name]; if (r) r(t); else base.fx(name); try { BGM.duck(.75); } catch (e) { } };
  SFX.hit = function (name) { if (!ok()) return; const t = T(); const r = HIT[name] || HIT.explode; r(t); try { BGM.duck(.85); } catch (e) { } };

  // ---------------- 一般音效也換成更有力的版本 ----------------
  SFX.taiko = function (k = 1) { if (!ok()) return; K.taiko(T(), Math.min(1.6, k)); };
  SFX.burst = function (k = 1) { if (!ok()) return; K.firework(T(), Math.min(1.5, .5 + k * .3)); };
  SFX.thunder = function () { if (!ok()) return; K.thunder(T(), 1.1); };
  SFX.scream = function () { if (!ok()) return; K.scream(T(), 1); };
  SFX.heartbeat = function () { if (!ok()) return; K.heartbeat(T(), 1.1); };
  SFX.launch = function () { if (!ok()) return; K.launch(T(), 1); };
  SFX.land = function (color) { base.land(color); if (!ok()) return; const t = T(); K.kick(t, .9); K.crack(t, .35); const d = out(1, .3, .3); for (const f of color === 1 ? [523, 784, 1046] : [659, 988, 1318]) osc('sine', f, f, t + .02, .002, .07, .9, d); };
  SFX.capture = function (n) { base.capture(n); if (!ok()) return; const t = T(); K.launch(t, 1); K.firework(t + .35, Math.min(1.5, .6 + n * .15)); if (n >= 3) K.explode(t + .4, Math.min(1.5, .6 + n * .1)); };
})();

// ---------- 倒數音效（加強版）：參、貳、壹＝大太鼓＋鐘；開戰＝爆炸＋銅管＋銅鑼 ----------
(() => {
  SFX.countdown = function (i) {
    SFX.init(); const ac = SFX.ctx, K = SFX.kit; if (!ac || SFX._muted || !K) return;
    const t = ac.currentTime + .01;
    if (i < 3) { K.taiko(t, 1.6); K.sub(t, 1); K.bell(t, [523, 587, 659][i], 1.2); K.crack(t, .5); }
    else { K.explode(t, 1.5); K.braam(t, 49, 2, 1.2, 2800); K.gong(t, 65, 1.1); K.glitter(t + .15, 16, .035, 1, 1046); }
    try { BGM.duck(.8); } catch (e) { }
  };
})();
