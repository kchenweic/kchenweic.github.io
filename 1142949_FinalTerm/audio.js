// ============================================================
//  音效（Web Audio 即時合成，不需要音效檔）＋背景音樂＋角色語音
// ============================================================
const SFX = (() => {
  let ac = null, master = null, rev = null, muted = false, vol = .85;
  function init() {
    if (ac) return;
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      const comp = ac.createDynamicsCompressor(); comp.threshold.value = -22; comp.ratio.value = 6; comp.attack.value = .004; comp.release.value = .2;
      const makeup = ac.createGain(); makeup.gain.value = 2.8;
      const lim = ac.createDynamicsCompressor(); lim.threshold.value = -1; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .08; lim.knee.value = 0;
      master = ac.createGain(); master.gain.value = vol;
      comp.connect(makeup); makeup.connect(lim); lim.connect(master); master.connect(ac.destination);
      // 殘響（星空感：長、亮一點）
      rev = ac.createConvolver();
      const len = ac.sampleRate * 2.6, buf = ac.createBuffer(2, len, ac.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { lp = lp * .6 + (Math.random() * 2 - 1) * .4; d[i] = lp * Math.pow(1 - i / len, 2.4); } }
      rev.buffer = buf; const rg = ac.createGain(); rg.gain.value = .45; rev.connect(rg); rg.connect(comp);
      SFX._in = comp;
    } catch (e) { ac = null; }
  }
  const ready = () => { if (!ac) init(); if (ac && ac.state === 'suspended') ac.resume(); return ac && !muted; };
  const now = () => ac.currentTime;
  function out(wet = .3) { const g = ac.createGain(); g.connect(SFX._in); if (wet > 0) { const s = ac.createGain(); s.gain.value = wet; g.connect(s); s.connect(rev); } return g; }
  function tone(type, f0, f1, t, dur, gain, dest, att = .005) {
    const o = ac.createOscillator(), g = ac.createGain();
    f0 = Math.min(f0, 20000); if (f1) f1 = Math.min(f1, 20000);
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + att); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + .05);
  }
  let noiseBuf = null;
  function noise(t, dur, gain, dest, type = 'lowpass', f0 = 2000, f1 = null, q = 1, att = .005) {
    if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = ac.createBufferSource(); s.buffer = noiseBuf; const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + att); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random()); s.stop(t + dur + .05);
  }
  const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  const bell = (t, f, dur, g, d) => { tone('sine', f, f, t, dur, g, d, .002); tone('sine', f * 2.76, f * 2.76, t, dur * .5, g * .35, d, .002); tone('sine', f * 5.4, f * 5.4, t, dur * .25, g * .15, d, .002); };
  const boom = (t, k, d) => { tone('sine', 90, 28, t, .9 * k + .3, .9 * k, d, .003); noise(t, .5 * k + .2, .5 * k, d, 'lowpass', 1800, 120, .7, .002); };
  const api = {
    init, get ctx() { return ac; },
    setVolume(v) { vol = v; if (master) master.gain.value = muted ? 0 : v; },
    setMuted(m) { muted = m; this._muted = m; if (master) master.gain.value = m ? 0 : vol; },
    // 角色講話時，音效自動降到 55%，讓說話聲聽得清楚
    voiceDuck(on) { if (!master || !ac) return; master.gain.setTargetAtTime(muted ? 0 : vol * (on ? .55 : 1), ac.currentTime, .06); },
    resume() { if (ac && ac.state === 'suspended') ac.resume(); },
    // 落子：清脆叩聲＋星光鈴
    stone(color) {
      if (!ready()) return; const t = now(), d = out(.25);
      noise(t, .05, .9, d, 'bandpass', color === 1 ? 2400 : 3000, null, 3, .001);
      tone('triangle', color === 1 ? 520 : 640, color === 1 ? 300 : 380, t, .12, .45, d, .001);
      bell(t + .02, color === 1 ? 1320 : 1760, .9, .12, d);
    },
    hover() { if (!ready()) return; const t = now(), d = out(.2); tone('sine', 2093, 2093, t, .18, .05, d, .002); },
    summon(kind) {
      if (!ready()) return; const t = now(), d = out(.5);
      const base = 523.25 * Math.pow(2, (kind % 4) / 12);
      for (let i = 0; i < 5; i++) bell(t + i * .05, base * Math.pow(2, PENTA[(i * 2 + kind) % PENTA.length] / 12), .7, .07, d);
      noise(t, .45, .18, d, 'highpass', 4000, 9000, .7, .2);
    },
    // 提子：依數量分四級
    capture(n) {
      if (!ready()) return; const t = now(), d = out(.5), k = Math.min(1.6, .5 + n * .18);
      noise(t, .5 + k * .3, .55 * k, d, 'bandpass', 900, 5200, 1.2, .01);   // 流星呼嘯
      for (let i = 0; i < Math.min(8, n + 2); i++) bell(t + .1 + i * .07, 880 * Math.pow(2, PENTA[(i * 3) % PENTA.length] / 12), .9, .1, d);
      boom(t + .35, k, d);
      if (n >= 7) { boom(t + .6, 1.6, d); noise(t + .6, 2.2, .7, d, 'lowpass', 6000, 200, .7, .01); }
    },
    atari() { if (!ready()) return; const t = now(), d = out(.15); for (let i = 0; i < 2; i++) { tone('sine', 70, 40, t + i * .28, .22, .9, d, .004); tone('sine', 140, 80, t + i * .28, .08, .3, d, .002); } tone('square', 1400, 1400, t + .02, .06, .05, d); },
    ko() { if (!ready()) return; const t = now(), d = out(.5); for (let i = 0; i < 4; i++) tone('triangle', 1800, 1800, t + i * .22, .05, .12, d, .001); bell(t, 392, 2, .25, d); },
    illegal() { if (!ready()) return; const t = now(), d = out(.1); tone('square', 220, 160, t, .14, .12, d); },
    pass() { if (!ready()) return; const t = now(), d = out(.6); noise(t, 1.4, .35, d, 'bandpass', 400, 1200, .8, .4); bell(t + .1, 659, 1.6, .12, d); },
    cutin() {
      if (!ready()) return; const t = now(), d = out(.6);
      noise(t, .6, .5, d, 'highpass', 800, 8000, .8, .5);
      boom(t + .55, 1.5, d); tone('sawtooth', 110, 110, t + .55, 1.4, .12, d, .05); tone('sawtooth', 165, 165, t + .55, 1.4, .1, d, .05);
      for (let i = 0; i < 8; i++) bell(t + .6 + i * .06, 523.25 * Math.pow(2, PENTA[i] / 12), 1.4, .09, d);
    },
    tick(i) { if (!ready()) return; const t = now(), d = out(.3); bell(t, 880 * Math.pow(2, PENTA[i % PENTA.length] / 12), .5, .07, d); },
    stamp() { if (!ready()) return; const t = now(), d = out(.4); boom(t, 1.3, d); noise(t, .08, 1, d, 'bandpass', 1200, null, 1.5, .001); },
    count() { if (!ready()) return; const t = now(), d = out(.2); tone('sine', 1568, 1568, t, .12, .06, d, .002); },
    win() { if (!ready()) return; const t = now(), d = out(.6); [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => bell(t + i * .12, 523.25 * Math.pow(2, s / 12), 2.2, .14, d)); boom(t, 1, d); },
    lose() { if (!ready()) return; const t = now(), d = out(.7); [12, 9, 7, 4, 2, 0].forEach((s, i) => bell(t + i * .2, 392 * Math.pow(2, s / 12), 2.4, .12, d)); },
    countdown(i) { if (!ready()) return; const t = now(), d = out(.5); if (i < 3) { tone('sine', 120, 45, t, .8, 1.2, d, .002); noise(t, .1, .7, d, 'lowpass', 900, 200, 1, .001); bell(t, [784, 880, 988][i], 1.2, .12, d); } else { boom(t, 1.4, d); [0, 7, 12, 16, 19].forEach((s, k) => bell(t + k * .04, 523.25 * Math.pow(2, s / 12), 2, .14, d)); } },
    whoosh() { if (!ready()) return; const t = now(), d = out(.5); noise(t, .9, .5, d, 'bandpass', 300, 3000, 1, .3); },
    // 花火：升空哨聲、爆炸（size 越大越響、越多爆裂聲）
    launch() { if (!ready()) return; const t = now(), d = out(.3); noise(t, .55, .18, d, 'bandpass', 700, 3200, 6, .05); tone('sine', 900, 2400, t, .5, .03, d, .05); },
    burst(size = 1) {
      if (!ready()) return; const t = now(), d = out(.55), k = Math.min(2.2, .6 + size * .35);
      boom(t, k, d); noise(t, .25, .7 * k, d, 'lowpass', 5000, 600, .7, .001);
      for (let i = 0; i < Math.round(4 + size * 5); i++) noise(t + .25 + Math.random() * (.4 + size * .25), .04, .25, d, 'highpass', 3000, null, 1, .001);
    },
    taiko(k = 1) { if (!ready()) return; const t = now(), d = out(.3); tone('sine', 110, 45, t, .7 * k, 1.1 * k, d, .002); noise(t, .08, .6 * k, d, 'lowpass', 900, 200, 1, .001); },
    land(color) { if (!ready()) return; const t = now(), d = out(.25); tone('sine', 140, 55, t, .35, .9, d, .002); noise(t, .06, .9, d, 'bandpass', color === 1 ? 2200 : 2800, null, 2.5, .001); tone('triangle', color === 1 ? 480 : 620, color === 1 ? 260 : 340, t, .14, .5, d, .001); },
    thunder() { if (!ready()) return; const t = now(), d = out(.5); noise(t, .06, 1.2, d, 'highpass', 4000, 9000, .7, .001); noise(t + .02, 1.6, 1, d, 'lowpass', 5000, 120, .7, .004); tone('sine', 60, 30, t, 1.4, 1, d, .01); },
    heartbeat() { if (!ready()) return; const t = now(), d = out(.1); tone('sine', 70, 38, t, .22, 1.3, d, .004); tone('sine', 62, 34, t + .2, .26, 1, d, .004); },
    scream() { if (!ready()) return; const t = now(), d = out(.5); tone('sawtooth', 900, 1500, t, .5, .22, d, .01); tone('sawtooth', 1210, 1800, t, .5, .16, d, .01); noise(t, .6, .7, d, 'bandpass', 2500, 6000, 2, .01); boom(t, 1.2, d); },
    ghost() { if (!ready()) return; const t = now(), d = out(.8); tone('sine', 440, 330, t, 1.4, .15, d, .3); tone('sine', 446, 320, t, 1.4, .12, d, .3); noise(t, 1.4, .25, d, 'bandpass', 600, 300, 4, .4); },

    // ===== 特效專用音效庫：每一招都有自己的聲音（大聲、明顯、跟招式風格一致） =====
    fx(name) {
      if (!ready()) return; const t = now(), d = out(.45), dd = out(.15);
      tone('sine', 95, 32, t, .9, 1.1, dd, .003); noise(t, .14, .9, dd, 'lowpass', 2400, 300, .8, .001);   // 每招開頭的重低音衝擊
      const riser = (t0, dur, g = .6) => { noise(t0, dur, g, d, 'highpass', 300, 7000, 1.5, dur * .9); tone('sawtooth', 120, 900, t0, dur, g * .25, d, dur * .9); };
      const crackle = (t0, dur, n = 14, g = .35) => { for (let i = 0; i < n; i++) noise(t0 + Math.random() * dur, .03, g, d, 'highpass', 2500 + Math.random() * 3000, null, 1, .001); };
      const roar = (t0, dur, g = .7) => { tone('sawtooth', 75, 48, t0, dur, g * .5, d, .05); tone('sawtooth', 79, 50, t0, dur, g * .4, d, .05); noise(t0, dur, g, d, 'lowpass', 900, 200, .8, .08); };
      const splash = (t0, g = .6) => { noise(t0, .35, g, d, 'bandpass', 1400, 500, 1.2, .002); for (let i = 0; i < 6; i++) tone('sine', 600 + Math.random() * 900, 1500 + Math.random() * 800, t0 + .05 + i * .04, .08, g * .2, d, .002); };
      const gong = (t0, f = 110, g = .8) => { [1, 1.48, 2.02, 2.74, 3.9].forEach((r, i) => tone('sine', f * r, f * r * .995, t0, 4 - i * .6, g / (i + 1), d, .003)); noise(t0, .1, g * .6, d, 'bandpass', 600, null, 2, .001); };
      const choir = (t0, notes, dur, g = .25) => notes.forEach(f => { for (const det of [-4, 0, 4]) tone('triangle', f + det, f + det, t0, dur, g / notes.length, d, dur * .35); });
      const screech = (t0, g = .5) => { for (let i = 0; i < 4; i++) tone('sawtooth', 2200 - i * 140, 900 - i * 60, t0 + i * .015, .7, g * .25, d, .02); noise(t0, .6, g * .5, d, 'bandpass', 3000, 1200, 3, .02); };
      const zap = (t0, g = .5) => { tone('square', 1800, 120, t0, .18, g * .35, d, .001); noise(t0, .12, g, d, 'highpass', 5000, null, 1, .001); };
      const shing = (t0, g = .6) => { tone('sine', 3200, 6400, t0, .5, g * .35, d, .001); tone('sine', 4700, 4500, t0, .9, g * .2, d, .001); noise(t0, .25, g, d, 'highpass', 6000, 2000, 1, .001); };
      const whoosh = (t0, dur = .5, g = .6) => noise(t0, dur, g, d, 'bandpass', 400, 3500, 1.4, dur * .5);
      const sub = (t0, g = 1) => tone('sine', 65, 24, t0, 1.6, g, d, .004);
      const glitter = (t0, n = 16, g = .12) => { for (let i = 0; i < n; i++) bell(t0 + i * .045, 1318 * Math.pow(2, PENTA[i % PENTA.length] / 12), .8, g, d); };
      switch (name) {
        case 'explode': sub(t); boom(t, 2.2, d); boom(t + .05, 1.6, d); crackle(t + .15, 1.2, 24, .4); noise(t, 1.8, .5, dd, 'lowpass', 3000, 80, .7, .01); break;
        case 'thunder': this.thunder(); sub(t, .8); crackle(t, .4, 10, .5); break;
        case 'stare': tone('sine', 55, 52, t, 2.2, .6, d, .4); this.heartbeat(); setTimeout(() => this.heartbeat(), 430); tone('sawtooth', 600, 1400, t + .85, .5, .25, d, .01); noise(t + .85, .5, .8, d, 'bandpass', 2500, 5000, 2, .005); boom(t + .85, 1, d); break;
        case 'hannya': this.scream(); sub(t, 1); tone('sawtooth', 110, 60, t, 1.2, .5, d, .005); noise(t, 1.2, .6, d, 'bandpass', 800, 3000, 1, .002); break;
        case 'feather': for (let i = 0; i < 14; i++) tone('triangle', 392 * Math.pow(2, PENTA[i % PENTA.length] / 12) * (i >= 11 ? 2 : 1), null, t + i * .035, .9, .14, d, .002); whoosh(t, .7, .6); glitter(t + .4, 10); break;
        case 'sakura': whoosh(t, .9, .8); glitter(t + .05, 18, .1); noise(t, 1.2, .25, d, 'highpass', 5000, 9000, 1, .3); break;
        case 'onibi': this.ghost(); choir(t, [220, 233, 330], 1.6, .3); noise(t, 1.5, .35, d, 'bandpass', 900, 400, 6, .5); boom(t + .95, 1.2, d); break;
        case 'bloodmoon': gong(t, 82, 1); this.heartbeat(); for (let i = 0; i < 4; i++) tone('sawtooth', 950, 600, t + .3 + i * .22, .18, .25, d, .01); tone('sine', 40, 38, t, 2, .7, d, .5); break;
        case 'lanterns': for (let i = 0; i < 8; i++) tone('sine', 587 * Math.pow(2, PENTA[i] / 12), null, t + i * .09, .5, .18, d, .04); glitter(t + .3, 8); whoosh(t, 1.2, .4); break;
        case 'triple': riser(t, .4, .5); break;
        case 'slowmo': this.heartbeat(); tone('sine', 90, 60, t, 1, .5, d, .3); riser(t + .1, .45, .8); setTimeout(() => { const t2 = now(); sub(t2, 1.2); boom(t2, 2.5, d); crackle(t2, .6, 20, .5); noise(t2, .3, 1, d, 'highpass', 3000, 300, 1, .001); }, 560); break;
        case 'goldfish': splash(t, .8); splash(t + .25, .5); for (let i = 0; i < 10; i++) tone('sine', 300 + i * 120, 900 + i * 150, t + .3 + i * .05, .07, .12, d, .002); break;
        case 'quake': sub(t, 1.3); noise(t, 1.6, .9, d, 'lowpass', 300, 60, .8, .02); crackle(t, .8, 18, .5); boom(t, 1.8, d); break;
        case 'pillar': roar(t, 1.4, .9); whoosh(t, 1, .9); crackle(t + .1, 1, 20, .3); boom(t, 1.2, d); break;
        case 'tornado': for (let i = 0; i < 4; i++) whoosh(t + i * .2, .5, .7); roar(t, 1.4, .7); crackle(t, 1.2, 26, .3); break;
        case 'meteor': riser(t, .5, .9); tone('sawtooth', 1500, 120, t, .55, .3, d, .01); setTimeout(() => { const t2 = now(); sub(t2, 1.4); boom(t2, 2.6, d); boom(t2 + .06, 2, d); crackle(t2, 1, 30, .5); noise(t2, 2, .5, dd, 'lowpass', 2500, 60, .7, .01); }, 450); break;
        case 'hands': choir(t, [196, 207, 277, 294], 1.6, .4); noise(t, 1.4, .5, d, 'bandpass', 500, 2200, 3, .4); for (let i = 0; i < 8; i++) noise(t + .2 + i * .1, .12, .3, d, 'bandpass', 1200, 400, 4, .01); tone('sawtooth', 700, 1600, t + 1, .4, .3, d, .01); break;
        case 'parade': for (let i = 0; i < 8; i++) { tone('sine', 110, 50, t + i * .16, .4, .7, d, .002); noise(t + i * .16, .06, .4, d, 'lowpass', 900, null, 1, .001); } roar(t + .2, 1.2, .5); tone('sawtooth', 70, 40, t + .6, .8, .4, d, .1); break;
        case 'slash': whoosh(t, .25, 1); shing(t + .12, .9); boom(t + .15, 1.2, d); noise(t + .15, .4, .7, d, 'highpass', 4000, 800, 1, .001); break;
        case 'chain': for (let i = 0; i < 8; i++) zap(t + i * .08, .7); this.thunder(); break;
        case 'goldrain': glitter(t, 26, .13); noise(t, 1.5, .35, d, 'highpass', 7000, 10000, 1, .2); for (let i = 0; i < 20; i++) tone('sine', 2500 + Math.random() * 3000, null, t + Math.random() * 1.2, .12, .08, d, .002); break;
        case 'aurora': choir(t, [261, 329, 392, 523], 2.2, .5); glitter(t + .4, 12, .08); tone('sine', 1046, 1046, t + .2, 2, .1, d, .8); break;
        case 'tsunami': noise(t, 1.8, 1, d, 'lowpass', 400, 3000, .8, .6); noise(t + .7, 1.2, .8, d, 'bandpass', 2000, 500, .8, .05); sub(t + .7, 1); boom(t + .75, 1.6, d); break;
        case 'phoenix': screech(t, .8); roar(t, 1.2, .6); whoosh(t + .1, .8, .9); setTimeout(() => { const t2 = now(); boom(t2, 2, d); crackle(t2, .8, 20, .4); }, 650); break;
        case 'shellball': for (let i = 0; i < 20; i++) noise(t + i * .016, .03, .35, d, 'highpass', 4000, null, 1, .001); whoosh(t, .38, .8); setTimeout(() => { const t2 = now(); sub(t2, 1.5); boom(t2, 2.8, d); boom(t2 + .07, 2.2, d); crackle(t2 + .2, 1.6, 40, .45); noise(t2, 2.2, .6, dd, 'lowpass', 3000, 60, .7, .01); }, 350); break;
        case 'slash3': this.heartbeat(); tone('sine', 50, 45, t, .26, .6, d, .1); break;
        case 'wind': for (let i = 0; i < 5; i++) noise(t + i * .14, .9, .9, d, 'bandpass', 300 + i * 200, 2500, 1.1, .2); tone('sine', 180, 90, t + .15, .6, .4, d, .05); break;
        case 'ice': tone('sine', 3136, 3136, t, 1.4, .25, d, .002); tone('sine', 4186, 4186, t + .05, 1.2, .18, d, .002); noise(t, 1, .4, d, 'highpass', 6000, 3000, 2, .6); for (let i = 0; i < 12; i++) tone('sine', 2000 + i * 300, null, t + i * .05, .2, .08, d, .002); break;
        case 'shatter': for (let i = 0; i < 30; i++) { noise(t + Math.random() * .5, .08, .5, d, 'highpass', 4000 + Math.random() * 4000, null, 2, .001); tone('sine', 3000 + Math.random() * 4000, null, t + Math.random() * .5, .15, .08, d, .001); } boom(t, 1.4, d); break;
        case 'eye': tone('sine', 45, 42, t, 2.5, .8, d, .3); tone('sawtooth', 220, 110, t, 1.2, .15, d, .6); noise(t, 1.6, .4, d, 'bandpass', 300, 120, 3, .5); this.heartbeat(); setTimeout(() => this.heartbeat(), 500); break;
        case 'vortex': tone('sawtooth', 40, 200, t, .95, .5, d, .4); noise(t, 1, .7, d, 'bandpass', 200, 3000, 2, .8); setTimeout(() => { const t2 = now(); sub(t2, 1.5); boom(t2, 2.6, d); noise(t2, .5, .9, d, 'highpass', 2000, 400, 1, .001); }, 960); break;
        case 'barrage': for (let i = 0; i < 18; i++) noise(t + i * .03, .5, .25, d, 'bandpass', 900, 3500, 5, .05); for (let i = 0; i < 12; i++) setTimeout(() => { const t2 = now(); boom(t2, 1.2 + Math.random(), d); crackle(t2 + .1, .5, 10, .3); }, 600 + i * 90); break;
        case 'mirror': gong(t, 196, .9); choir(t + .3, [523, 659, 784], 1.6, .45); tone('sine', 2093, 4186, t + .35, 1.2, .15, d, .4); break;
        case 'koi': for (let i = 0; i < 4; i++) splash(t + i * .2, .7); noise(t, 1.6, .5, d, 'lowpass', 2500, 800, .7, .3); choir(t + .8, [392, 494, 587], 1, .4); break;
        case 'seal': for (let i = 0; i < 5; i++) bell(t + i * .1, 880 * Math.pow(2, PENTA[i * 2] / 12), 1.2, .18, d); choir(t + .2, [220, 330, 440], 1.4, .4); setTimeout(() => { const t2 = now(); sub(t2, 1.2); boom(t2, 2.2, d); gong(t2, 147, .7); }, 560); break;
        case 'bigRise': riser(t, .55, .7); tone('sine', 55, 110, t, .55, .5, d, .3); break;
        case 'bigHit': sub(t, 1.4); boom(t, 2.6, d); boom(t + .08, 2, d); crackle(t + .1, 1, 26, .45); noise(t, .35, 1, d, 'highpass', 2500, 300, 1, .001); gong(t + .02, 98, .6); break;
        case 'dragon': roar(t, 1.6, 1); screech(t + .2, .5); whoosh(t, 1.2, .8); break;
        case 'fox': choir(t, [233, 311, 466], 1.8, .45); tone('sine', 1760, 1760, t, 1.5, .12, d, .02); noise(t, 1.2, .4, d, 'bandpass', 1400, 700, 5, .3); break;
        case 'drum': for (let i = 0; i < 3; i++) { tone('sine', 120, 42, t + i * .36, 1.2, 1, d, .002); noise(t + i * .36, .1, .8, d, 'lowpass', 1000, 200, 1, .001); } break;
        case 'bell': gong(t, 392, .9); gong(t + .6, 392, .6); break;
        case 'ninetail': choir(t, [233, 311, 370, 466], 2.2, .5); for (let i = 0; i < 9; i++) whoosh(t + .1 + i * .07, .5, .5); setTimeout(() => { const t2 = now(); boom(t2, 2.6, d); roar(t2, 1.5, .8); crackle(t2, 1, 30, .5); }, 700); break;
        case 'hammer': riser(t, .6, .7); noise(t, .6, .4, d, 'lowpass', 400, 2000, 1, .3); setTimeout(() => { const t2 = now(); this.thunder(); sub(t2, 1.4); boom(t2, 3, d); zap(t2, .9); crackle(t2, .8, 30, .6); setTimeout(() => this.thunder(), 300); }, 600); break;
        case 'whale': tone('sine', 180, 420, t, 1.4, .35, d, .4); tone('sine', 420, 160, t + 1.2, 1.4, .3, d, .3); setTimeout(() => { const t2 = now(); boom(t2, 2.6, d); sub(t2, 1); crackle(t2, 1.5, 40, .45); glitter(t2 + .2, 24, .1); }, 900); break;
        case 'higan': this.heartbeat(); setTimeout(() => this.heartbeat(), 600); choir(t, [110, 117, 156], 2.4, .55); screech(t + .6, .6); this.ghost(); setTimeout(() => { this.scream(); sub(now(), 1.2); }, 900); break;
        case 'rewind': for (let i = 0; i < 14; i++) tone('square', 2400 - i * 120, 300, t + i * .05, .06, .08, d, .001); noise(t, .9, .5, d, 'bandpass', 4000, 300, 2, .3); tone('sawtooth', 400, 60, t, .9, .3, d, .2); setTimeout(() => { const t2 = now(); tone('sawtooth', 60, 1200, t2, .4, .3, d, .1); boom(t2 + .4, 2, d); shing(t2 + .4, .8); }, 900); break;
        case 'sunfall': tone('sawtooth', 50, 50, t, 1.4, .3, d, .5); noise(t, 1.3, .6, d, 'lowpass', 200, 1800, 1, .9); riser(t + .3, 1, .7); setTimeout(() => { const t2 = now(); boom(t2, 3.2, d); sub(t2, 1.5); roar(t2, 1.8, .9); crackle(t2, 1.2, 40, .6); }, 1050); break;
        case 'rain': noise(t, 2, .5, d, 'highpass', 3000, 6000, .7, .3); for (let i = 0; i < 30; i++) noise(t + Math.random() * 1.8, .02, .2, d, 'highpass', 6000, null, 1, .001); choir(t, [349, 440], 1.8, .25); break;
      }
    },
    sparkle() { if (!ready()) return; const t = now(), d = out(.6); for (let i = 0; i < 10; i++) bell(t + i * .05, 1046 * Math.pow(2, PENTA[(i * 2) % PENTA.length] / 12), .6, .05, d); },
  };
  return api;
})();

// ---------- 背景音樂（audio/bgm.mp3，可直接換成自己的檔案） ----------
const BGM = (() => {
  let el = null, wanted = false, vol = .85, muted = false, duck = 0;
  let voiceOn = false;
  const BASE = .4;   // 背景音樂基準音量（讓特效音效更突出）
  function ensure() { if (!el) { el = new Audio('audio/bgm.mp3'); el.loop = true; el.volume = BASE * vol; } }
  function play() { ensure(); wanted = true; if (!muted) { const p = el.play(); if (p) p.catch(() => {}); } }
  return {
    start() { ensure(); try { el.currentTime = 0; } catch (e) { } play(); },
    resumeOnGesture() { if (wanted && el && el.paused && !muted) play(); },
    setVolume(v) { vol = v; if (el) el.volume = Math.max(0, Math.min(1, BASE * v * (1 - duck))); },
    setMuted(m) { muted = m; this._muted = m; if (!el) return; if (m) el.pause(); else if (wanted) play(); },
    duck(a) { duck = Math.max(duck, a); },
    voice(on) { voiceOn = on; },
    setRate(r) { ensure(); try { el.playbackRate = r; } catch (e) { } },
    tick() { if (!el) return; duck *= .94; const v = Math.max(0, Math.min(1, BASE * vol * (1 - Math.min(.8, duck)) * (voiceOn ? .18 : 1)));   /* 角色講話時背景音樂壓到很小 */ if (Math.abs(el.volume - v) > .01) el.volume = v; },
  };
})();

// ---------- 角色語音（瀏覽器內建的語音合成；沒有中文語音時只顯示文字） ----------
const Voice = (() => {
  let ok = 'speechSynthesis' in window, voices = [], muted = false, last = 0;
  function load() { if (!ok) return; voices = speechSynthesis.getVoices().filter(v => /zh|Chinese|中文/i.test(v.lang + v.name)); }
  if (ok) { load(); speechSynthesis.onvoiceschanged = load; }
  function pick(who) {
    if (!voices.length) return null;
    const tw = voices.filter(v => /TW|Taiwan|HK/i.test(v.lang + v.name));
    const pool = tw.length ? tw : voices;
    const fem = pool.filter(v => /female|女|Hanhan|Yating|HsiaoChen|HsiaoYu|Tracy|Mei/i.test(v.name));
    const mal = pool.filter(v => /male|男|Zhiwei|YunJhe|Danny/i.test(v.name) && !/female/i.test(v.name));
    if (who === 'b') return (fem[0] || pool[0]);
    return (mal[0] || pool[pool.length > 1 ? 1 : 0]);
  }
  return {
    setMuted(m) { muted = m; this._muted = m; if (m && ok) speechSynthesis.cancel(); },
    cancel() { if (ok) speechSynthesis.cancel(); },
    // 回傳 true＝真的念出來；onEnd 在念完時呼叫
    say(who, text, force, onEnd) {
      if (!ok || muted) return false;
      const t = performance.now(); if (!force && t - last < 2600) return false; last = t;
      try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        const v = pick(who); if (v) u.voice = v; u.lang = v ? v.lang : 'zh-TW';
        u.pitch = who === 'b' ? 1.35 : .85; u.rate = who === 'b' ? 1.08 : 1.0; u.volume = 1;
        const dk = on => { try { BGM.voice(on); SFX.voiceDuck(on); } catch (e) { } };
        u.onstart = () => dk(true); u.onend = () => { dk(false); if (onEnd) onEnd(); }; u.onerror = () => dk(false);
        speechSynthesis.speak(u); return true;
      } catch (e) { return false; }
    },
  };
})();
