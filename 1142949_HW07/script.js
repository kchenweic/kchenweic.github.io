/*
 * Mid-1142949 銀河 3D 黑白棋（網頁版）
 * 由 Visual Studio Windows Forms 版本移植：
 *   - OthelloBoard.cs → class OthelloBoard
 *   - Form1.cs 的繪圖（GDI+）→ Canvas 2D
 *   - StrongAi → ai.js，放在 Web Worker 背景執行緒思考，畫面不卡
 * 學號：1142949  姓名：陳辰瑋
 */
(() => {
  'use strict';

  // ============================================================
  //  OthelloBoard（對應 OthelloBoard.cs）
  // ============================================================
  const EMPTY = 0, BLACK = 1, WHITE = 2;
  const dRow = [-1, 1, 0, 0, -1, -1, 1, 1];
  const dCol = [0, 0, -1, 1, -1, 1, -1, 1];

  class OthelloBoard {
    constructor() {
      this.grid = Array.from({ length: 8 }, () => new Array(8).fill(EMPTY));
      this.resetBoard();
    }
    resetBoard() {
      for (const row of this.grid) row.fill(EMPTY);
      this.grid[3][3] = WHITE; this.grid[3][4] = BLACK;
      this.grid[4][3] = BLACK; this.grid[4][4] = WHITE;
    }
    // 計算某空位下子後可翻轉幾顆，0 代表不合法
    getFlipCount(row, col, player) {
      if (row < 0 || row >= 8 || col < 0 || col >= 8) return 0;
      if (this.grid[row][col] !== EMPTY) return 0;
      const opponent = player === BLACK ? WHITE : BLACK;
      let total = 0;
      for (let d = 0; d < 8; d++) {
        let r = row + dRow[d], c = col + dCol[d], n = 0;
        while (r >= 0 && r < 8 && c >= 0 && c < 8 && this.grid[r][c] === opponent) { n++; r += dRow[d]; c += dCol[d]; }
        if (n > 0 && r >= 0 && r < 8 && c >= 0 && c < 8 && this.grid[r][c] === player) total += n;
      }
      return total;
    }
    hasValidMoves(player) {
      for (let r = 0; r < 8; r++)
        for (let c = 0; c < 8; c++)
          if (this.getFlipCount(r, c, player) > 0) return true;
      return false;
    }
    // 下子並回傳被翻轉的座標（第一個是落子點）
    makeMove(row, col, player) {
      const flipped = [];
      if (this.getFlipCount(row, col, player) === 0) return flipped;
      const opponent = player === BLACK ? WHITE : BLACK;
      this.grid[row][col] = player;
      flipped.push({ row, col });
      for (let d = 0; d < 8; d++) {
        let r = row + dRow[d], c = col + dCol[d];
        const temp = [];
        while (r >= 0 && r < 8 && c >= 0 && c < 8 && this.grid[r][c] === opponent) { temp.push({ row: r, col: c }); r += dRow[d]; c += dCol[d]; }
        if (temp.length > 0 && r >= 0 && r < 8 && c >= 0 && c < 8 && this.grid[r][c] === player)
          for (const p of temp) { this.grid[p.row][p.col] = player; flipped.push(p); }
      }
      return flipped;
    }
    getScore() {
      let black = 0, white = 0;
      for (let r = 0; r < 8; r++)
        for (let c = 0; c < 8; c++) {
          if (this.grid[r][c] === BLACK) black++;
          else if (this.grid[r][c] === WHITE) white++;
        }
      return { black, white };
    }
    clone() {
      const b = new OthelloBoard();
      for (let r = 0; r < 8; r++) b.grid[r] = this.grid[r].slice();
      return b;
    }
    toCells() {
      const cells = new Array(64);
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) cells[r * 8 + c] = this.grid[r][c];
      return cells;
    }
  }

  // ============================================================
  //  AI：Web Worker（背景執行緒），失敗時退回主執行緒
  // ============================================================
  const AI_THINK_MS = 1500;      // 中盤思考時間 1.5 秒（殘局會自動延長以完全解）
  let worker = null, workerFailed = false, requestId = 0;
  const pending = new Map();
  let localEngine = null;

  function ensureWorker() {
    if (worker || workerFailed) return;
    try {
      const src = createOthelloEngine.toString() +
        '\nconst engine = createOthelloEngine();\n' +
        'self.onmessage = function (e) { const d = e.data; let r;\n' +
        '  try { r = engine.findBestMove(d.cells, d.player, d.ms); } catch (err) { r = { move: -1, error: String(err) }; }\n' +
        '  r.id = d.id; self.postMessage(r); };';
      const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      worker = new Worker(url);
      worker.onmessage = e => {
        const job = pending.get(e.data.id);
        if (job) { pending.delete(e.data.id); job.resolve(e.data); }
      };
      worker.onerror = () => {
        // 無法使用 Worker（例如瀏覽器限制）：改在主執行緒計算
        workerFailed = true;
        worker = null;
        const jobs = [...pending.values()]; pending.clear();
        for (const job of jobs) job.resolve(searchLocal(job.cells));
      };
    } catch (err) {
      workerFailed = true; worker = null;
    }
  }

  function searchLocal(cells) {
    if (!localEngine) localEngine = createOthelloEngine();
    return localEngine.findBestMove(cells, WHITE, AI_THINK_MS);
  }

  function searchComputerAsync(snapshot) {
    ensureWorker();
    const cells = snapshot.toCells();
    return new Promise(resolve => {
      if (!worker) { setTimeout(() => resolve(searchLocal(cells)), 30); return; }
      const id = ++requestId;
      pending.set(id, { resolve, cells });
      worker.postMessage({ id, cells, player: WHITE, ms: AI_THINK_MS });
    });
  }

  function cancelSearches() {
    // 有搜尋進行中就直接終止 Worker（下次需要時重建），保證新局不會收到舊結果
    if (worker && pending.size > 0) { worker.terminate(); worker = null; }
    for (const job of pending.values()) job.resolve({ move: -1, cancelled: true });
    pending.clear();
    preparedAi = null;
    preparedVersion = -1;
  }

  function firstLegalMove(b, player) {
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++)
        if (b.getFlipCount(r, c, player) > 0) return { row: r, col: c };
    return { row: -1, col: -1 };
  }

  // ============================================================
  //  聲音：背景音樂用 audio/bgm.mp3；其餘音效全部用 Web Audio 即時合成
  //  （不需要音效檔、離線可用；每一聲都能精準排在動畫的同一拍上，還能左右聲道定位）
  // ============================================================
  // v7：兩首自製 BGM（一般版、終盤版），剩 16 格以下交叉淡入終盤版
  let bgm = null, bgmEnd = null, bgmWanted = false, muted = false, bgmDuck = 0, volume = .9, bgmMix = 0;
  try { const v = localStorage.getItem('hw07_vol'); if (v !== null) volume = Math.max(0, Math.min(1, +v)); } catch (e) { }
  const BGM_VOLUME = .95;   // v8：BGM 從頭就聽得清楚
  function playEl(el) { if (el && !muted) { const p = el.play(); if (p) p.catch(() => {}); } }
  function startBgm() {
    bgmWanted = true; bgmMix = 0;
    if (!bgm) { bgm = new Audio('audio/bgm.mp3'); bgm.loop = true; bgm.volume = BGM_VOLUME; }
    try { bgm.currentTime = 0; } catch (e) { }
    bgm.playbackRate = 1; bgm.preservesPitch = true;
    playEl(bgm); // 瀏覽器需使用者先互動才能播放，互動時會再嘗試
  }
  function stopBgm() { bgmWanted = false; if (bgm) bgm.pause(); if (bgmEnd) bgmEnd.pause(); }
  function pauseBgm() { if (bgm) bgm.pause(); if (bgmEnd) bgmEnd.pause(); }
  function resumeBgmOnGesture() {
    SFX.resume();
    if (!bgmWanted || muted) return;
    if (bgm && bgm.paused && bgmMix < .999) playEl(bgm);
    if (bgmEnd && bgmEnd.paused && bgmMix > .001) playEl(bgmEnd);
  }
  // 重擊時把背景音樂短暫壓低，讓撞擊聲更突出
  let bellDuckUntil = 0;                       // 鐘聲響時背景音樂壓低 70%
  function duckBgm(amount) { bgmDuck = Math.max(bgmDuck, amount); }
  function updateBgmDuck() {
    if (!bgm) return;
    bgmDuck *= .9;
    const v = Math.min(1, BGM_VOLUME * (volume / .9)) * (1 - Math.min(.4, bgmDuck));   // 最多只壓低 40%
    const v1 = clamp(v, 0, 1);
    if (Math.abs(bgm.volume - v1) > .005) bgm.volume = v1;
  }

  const SFX = (() => {
    let ac = null, master = null, noiseBuf = null, verb = null, sat = null, bellBus = null;
    const ends = [];                       // 已排程聲部的結束時間（同時發聲上限，避免爆音與浪費 CPU）
    const MAX_VOICES = 72;
    function makeImpulse(sec) {            // 程式產生「神社大殿」殘響：雙聲道指數衰減雜訊
      const len = Math.floor(ac.sampleRate * sec), buf = ac.createBuffer(2, len, ac.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < len; i++) {
          const k = i / len;
          lp = lp * .82 + (Math.random() * 2 - 1) * .18;   // v7：濾掉更多高頻，殘響暗、陰森
          d[i] = lp * Math.pow(1 - k, 3.2) * (i < 90 ? i / 90 : 1);
        }
      }
      return buf;
    }
    function ensure() {
      if (ac) return ac;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ac = new AC(); } catch (e) { return null; }
      const comp = ac.createDynamicsCompressor();         // 主控壓縮：重擊飽滿又不破音
      comp.threshold.value = -20; comp.knee.value = 8; comp.ratio.value = 6;
      comp.attack.value = .006;   // v7：起音放過去一點，打擊更硬 comp.release.value = .25;
      master = ac.createGain(); master.gain.value = muted ? 0 : volume;
      // v5：壓縮後補增益（整體響度約 +30%），最後一道限幅器防破音
      const makeup = ac.createGain(); makeup.gain.value = 2.65;   // v8：再大聲約 3 dB（限幅器鎖 -1 dB）
      const lim = ac.createDynamicsCompressor(); lim.threshold.value = -1; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .1;
      master.connect(comp); comp.connect(makeup); makeup.connect(lim); lim.connect(ac.destination);
      // 飽和失真音軌：讓低音長出高次泛音，筆電喇叭也聽得到「咚」的重量
      try {
        const ws = ac.createWaveShaper(), curve = new Float32Array(1024);
        for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(x * 4.5) / Math.tanh(4.5); }
        ws.curve = curve; ws.oversample = '2x';
        const pre = ac.createGain(); pre.gain.value = 2.4;
        const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 70;
        const post = ac.createGain(); post.gain.value = .72;
        pre.connect(ws); ws.connect(hp); hp.connect(post); post.connect(master);
        sat = pre;
      } catch (e) { sat = null; }
      bellBus = ac.createGain(); bellBus.gain.value = 1; bellBus.connect(master);
      try { verb = ac.createConvolver(); verb.buffer = makeImpulse(2.4); const vg = ac.createGain(); vg.gain.value = .55; verb.connect(vg); vg.connect(master); } catch (e) { verb = null; }
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return ac;
    }
    const ready = () => !muted && !closing && !!ensure() && ac.state === 'running';
    const at = ms => ac.currentTime + Math.max(0, ms) / 1000;
    function budget(tEnd) {
      const now = ac.currentTime;
      for (let i = ends.length - 1; i >= 0; i--) if (ends[i] < now) ends.splice(i, 1);
      if (ends.length >= MAX_VOICES) return false;
      ends.push(tEnd); return true;
    }
    function bus(pan, wet = 0, drive = 0) {
      const g = ac.createGain();
      let out = g;
      if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); out = p; }
      out.connect(master);
      if (wet > 0 && verb) { const s = ac.createGain(); s.gain.value = wet; g.connect(s); s.connect(verb); }
      if (drive > 0 && sat) { const s = ac.createGain(); s.gain.value = drive; g.connect(s); s.connect(sat); }
      return g;
    }
    // 大梵鐘（v5，音量約為舊版 3 倍、獨立音軌）：撞木敲擊 ＋ 低沉本體 ＋ 長達 6 秒的嗡鳴餘韻（含拍頻）
    function bigBell(t, k = 1) {
      if (!bellBus) return;
      const d = ac.createGain(); d.gain.value = 1; d.connect(bellBus);
      if (verb) { const s = ac.createGain(); s.gain.value = .6; d.connect(s); s.connect(verb); }
      if (sat) { const s = ac.createGain(); s.gain.value = .35; d.connect(s); s.connect(sat); }
      hiss(t, .05, 1.1 * k, d, 'bandpass', 900, 500, 1.5, .001);           // 撞木
      tone('triangle', 180, 120, t, .12, .9 * k, d, .001);
      [[65.4, 1.0, 6.5], [65.9, .7, 6.5], [130.8, .75, 5.5], [155.6, .45, 4.5], [196, .5, 4], [261.6, .35, 3.4], [329.6, .2, 2.6], [523, .12, 1.8], [784, .07, 1.2]]
        .forEach(([f, p, dur]) => tone('sine', f, f * .997, t, dur, p * .9 * k, d, .004));
    }
    function env(g, t, a, peak, d) {
      g.gain.setValueAtTime(.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(.0002, peak), t + a);
      g.gain.exponentialRampToValueAtTime(.0001, t + a + d);
    }
    function tone(type, f0, f1, t, dur, peak, dest, a = .004) {
      if (!budget(t + a + dur)) return;
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t);
      if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + a + dur);
      env(g, t, a, peak, dur); o.connect(g); g.connect(dest);
      o.start(t); o.stop(t + a + dur + .05);
    }
    function hiss(t, dur, peak, dest, type, f0, f1, q = 1, a = .003) {
      if (!budget(t + a + dur)) return;
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = noiseBuf; s.loop = true;
      f.type = type; f.frequency.setValueAtTime(f0, t);
      if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + a + dur);
      f.Q.value = q;
      env(g, t, a, peak, dur); s.connect(f); f.connect(g); g.connect(dest);
      s.start(t, Math.random() * .5); s.stop(t + a + dur + .05);
    }
    // 吸氣式反轉音：音量與頻率一起往上衝，最後瞬間切斷（大招的前搖）
    function swell(t, dur, peak, dest) {
      if (!budget(t + dur)) return;
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = noiseBuf; s.loop = true; f.type = 'bandpass'; f.Q.value = 1.4;
      f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(5200, t + dur);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + dur); g.gain.setValueAtTime(.0001, t + dur + .01);
      s.connect(f); f.connect(g); g.connect(dest); s.start(t); s.stop(t + dur + .05);
      tone('sawtooth', 70, 260, t, dur, peak * .18, dest, dur * .9);
    }
    // 和風音色
    const wood = (t, d, f, k) => { tone('triangle', f, f * .85, t, .045, .32 * k, d, .001); tone('sine', f * 1.63, null, t, .03, .12 * k, d, .001); hiss(t, .03, .3 * k, d, 'bandpass', f * 1.3, null, 6, .001); };
    const taiko = (t, d, k) => { hiss(t, .012, .55 * k, d, 'highpass', 2600, null, .7, .0005); tone('sine', 110, 46, t, .5 * k, Math.min(1.25, .95 * k), d, .002); hiss(t, .14, .35 * k, d, 'lowpass', 500, 120, .8, .002); tone('triangle', 180, 90, t, .08, .2 * k, d, .002); };
    const odaiko = (t, d, k) => { hiss(t, .015, .7 * k, d, 'highpass', 2000, null, .7, .0005); tone('sine', 80, 32, t, .9 * k, Math.min(1.4, 1.1 * k), d, .002); tone('sine', 120, 55, t, .25, .5 * k, d, .002); hiss(t, .22, .5 * k, d, 'lowpass', 700, 90, .7, .002); };
    const sub = (t, d, f0, f1, dur, k) => tone('sine', f0, f1, t, dur, Math.min(1.4, k), d, .006);
    const crack = (t, d, k) => { hiss(t, .06, .9 * k, d, 'highpass', 2500, 7000, .7, .001); hiss(t + .01, .35, .45 * k, d, 'bandpass', 1800, 300, 1.2, .002); };
    // v7 爆炸層：金屬咔＋低頻下墜＋白噪爆裂（高→低掃）＋碎石劈啪
    const blast = (t, d, k) => {
      tone('square', 2300, 900, t, .025, .22 * k, d, .0005);
      hiss(t, .008, 1.0 * k, d, 'highpass', 4000, null, .7, .0003);
      tone('sine', 42, 24, t, .9 + k * .4, Math.min(1.4, 1.2 * k), d, .003);
      hiss(t, .45 + k * .2, .8 * k, d, 'lowpass', 5200, 160, .9, .002);
      for (let i = 0; i < 6; i++) hiss(t + .03 + Math.random() * .32, .018, (.18 + Math.random() * .2) * k, d, 'highpass', 2500 + Math.random() * 3000, null, 1, .0005);
    };
    const gong = (t, d, k, dur = 2.6) => { [[110, .32], [176.4, .2], [231, .16], [297, .12], [415, .07], [612, .04]].forEach(([f, p]) => tone('sine', f, f * .992, t, dur, p * k, d, .006)); hiss(t, .12, .25 * k, d, 'bandpass', 900, 400, 2, .002); };
    const suzu = (t, d, k) => { [2093, 2794, 3520].forEach((f, i) => tone('sine', f, f * 1.003, t + i * .012, .32, .045 * k, d, .002)); };
    const koto = (t, d, f, k, dur = .7) => { tone('triangle', f, f * .998, t, dur, .16 * k, d, .002); tone('sine', f * 2, null, t, dur * .5, .06 * k, d, .002); hiss(t, .015, .08 * k, d, 'highpass', 3000, null, 1, .001); };
    const shaku = (t, d, k, f = 587) => { hiss(t, .9, .2 * k, d, 'bandpass', 1400, 900, 5, .25); tone('sine', f, f * .97, t, .9, .09 * k, d, .3); };  // 尺八氣音
    const sho = (t, d, k) => { [587, 659, 880, 988, 1175].forEach(f => tone('sine', f, f * 1.004, t, 1.4, .035 * k, d, .25)); };            // 雅樂笙的不協和長音
    const IN = [293.7, 311.1, 392, 440, 466.2, 587.3, 622.3, 784, 880, 932.3, 1174.7, 1244.5]; // 都節音階（D Eb G A Bb）
    return {
      resume() { if (ensure() && ac.state === 'suspended') ac.resume().catch(() => {}); },
      setMuted(m) { if (master) master.gain.value = m ? 0 : volume; },
      setVolume(v) { if (master && !muted) master.gain.value = v; },
      stop() { if (ac) ac.suspend().catch(() => {}); },
      clack(ms, k = 1) { if (!ready()) return; const t = at(ms), d = bus(0, .15); wood(t, d, 1850, k); wood(t + .012, d, 2350, k * .7); },
      templeBell(ms, k = 1) { if (!ready()) return; bigBell(at(ms), k); },
      taikoRoll(ms, n = 6) { if (!ready()) return; const d = bus(0, .3); for (let i = 0; i < n; i++) taiko(at(ms + i * (140 - i * 12)), d, .45 + i * .1); },
      paper(ms) { if (!ready()) return; const t = at(ms), d = bus(0, .2); for (let i = 0; i < 5; i++) hiss(t + i * .05, .08, .18, d, 'bandpass', 3200 + i * 300, 2200, 1.5, .01); suzu(t, d, 1); },
      skim(ms, pan) { if (!ready()) return; const t = at(ms), d = bus(pan); hiss(t, .08, .16, d, 'bandpass', 3600, 1600, 3); },
      whoosh(ms, pan, k = 1) { if (!ready()) return; const t = at(ms), d = bus(pan); suzu(t, d, .8 * k); hiss(t, .11, .22 * k, d, 'bandpass', 500, 2600, 2); },
      sink(ms, pan, k = 1) { if (!ready()) return; const t = at(ms), d = bus(pan); hiss(t, .1, .2 * k, d, 'bandpass', 1800, 450, 2.5); },
      impact(ms, pan, k = 1) { if (!ready()) return; const t = at(ms), d = bus(pan, .2); taiko(t, d, k); wood(t + .004, d, 1500, .9 * k); },
      land(ms, pan, k = 1) { if (!ready()) return; const t = at(ms), d = bus(pan); wood(t, d, 1100, .45 * k); },
      finalHit(ms, k = 1) {
        if (!ready()) return; const t = at(ms), d = bus(0, .45, .8);
        odaiko(t, d, 1.2 * k); sub(t, d, 58, 26, 1.1, .95 * k); crack(t, d, .8 * k); blast(t, d, k);
        [[147, .2, 1.6], [296, .1, 1.2]].forEach(([f, p, dur]) => tone('sine', f, null, t, dur, p * k, d, .01));
        wood(t, d, 1700, k);
      },
      thunder(ms) { this.paper(ms); },
      place(ms, player) { if (!ready()) return; const t = at(ms), d = bus(0, .2); taiko(t, d, .6); wood(t, d, player === BLACK ? 1300 : 1600, .9); suzu(t + .03, d, player === BLACK ? .5 : .8); },
      // ── 新落子：符印描繪（朔夜＝金鈴＋琴音往上；玉藻前＝狐火燃起＋低琴）
      sigil(ms, player) {
        if (!ready()) return; const t = at(ms), d = bus(0, .35);
        if (player === BLACK) { suzu(t, d, 1.1); [0, 2, 3, 5, 7].forEach((n, i) => koto(t + i * .04, d, IN[n] * 2, .55, .5)); }
        else { hiss(t, .4, .3, d, 'bandpass', 400, 2200, 1.2, .08); koto(t, d, IN[1], .8, .6); koto(t + .07, d, IN[4] / 2, .8, .6); suzu(t + .1, d, .6); }
      },
      // v5：8 種每手衝擊各自的音色
      impactKind(ms, kind, tier) {
        if (!ready()) return; const t = at(ms), d = bus(0, .35, .7), k = .7 + tier * .2;
        switch (kind) {
          case 'seal': for (let i = 0; i < 5; i++) koto(t + i * .015, d, IN[(i * 2) % IN.length] * 2, .6 * k, .4); crack(t + .05, d, .6 * k); break;
          case 'slash': hiss(t, .18, .9 * k, d, 'highpass', 1800, 9000, .8, .002); tone('sawtooth', 2400, 600, t, .12, .12 * k, d, .001); break;
          case 'thunder': hiss(t, .05, 1 * k, d, 'highpass', 4000, 9000, .7, .001); hiss(t + .02, .9, .6 * k, d, 'lowpass', 4000, 150, .7, .003); break;
          case 'crane': for (let i = 0; i < 6; i++) hiss(t + i * .035, .07, .35 * k, d, 'bandpass', 2600 + i * 300, 1200, 2, .005); break;
          case 'pillar': hiss(t, .9, .6 * k, d, 'bandpass', 300, 2600, .8, .03); sub(t, d, 90, 40, .7, .7 * k); break;
          case 'tail': hiss(t, .5, .6 * k, d, 'bandpass', 500, 3500, 1.2, .08); break;
          case 'eyes': tone('sawtooth', 55, 50, t, .6, .2 * k, d, .05); hiss(t + .25, .2, .6 * k, d, 'bandpass', 1200, 400, 2, .01); break;
          case 'fan': for (let i = 0; i < 3; i++) hiss(t + i * .06, .2, .5 * k, d, 'bandpass', 3000 - i * 500, 900, 1.5, .01); break;
          case 'taiji': gong(t, d, .8 * k, 1.8); hiss(t + .25, .18, .9 * k, d, 'highpass', 1800, 9000, .8, .002); break;
          case 'torii': for (let i = 0; i < 6; i++) { wood(t + i * .06, d, 900 + i * 150, .8 * k); hiss(t + i * .06, .1, .3 * k, d, 'bandpass', 800, 3000, 2, .01); } break;
          case 'swords': for (let i = 0; i < 10; i++) { const f = 2200 + i * 180; tone('triangle', f, f * .98, t + i * .03, .25, .07 * k, d, .001); } crack(t + .3, d, .8 * k); break;
          case 'kekkai': sho(t, d, k); sub(t + .3, d, 80, 30, .8, .9 * k); break;
          case 'lotus': hiss(t, .9, .55 * k, d, 'bandpass', 500, 2600, .8, .1); koto(t, d, IN[3], k, .9); break;
          case 'eclipse': tone('sine', 50, 38, t, 1.2, .5 * k, d, .2); bigBell(t + .1, .4 * k); break;
          case 'hands': crack(t, d, k); hiss(t, .6, .4 * k, d, 'lowpass', 600, 120, 1, .05); break;
          case 'sakura': hiss(t, 1.1, .5 * k, d, 'bandpass', 900, 3600, 1.4, .1); for (let i = 0; i < 5; i++) suzu(t + i * .12, d, .5); break;
        }
      },
      // ── v6 驚嚇音色
      scream(ms, k = 1) { // 妖怪尖嘯：多條略微走音的高頻鋸齒＋雜訊掃頻
        if (!ready()) return; const t = at(ms), d = bus(0, .5, .6);
        [1720, 1795, 2380, 2510].forEach((f, i) => tone('sawtooth', f * .8, f * 1.25, t + i * .012, .42, .07 * k, d, .02));
        hiss(t, .5, .55 * k, d, 'bandpass', 1500, 5200, 4, .03);
        tone('square', 3100, 2400, t + .05, .3, .03 * k, d, .01);
      },
      roar(ms, k = 1) { // 鬼吼：低頻鋸齒＋顫動＋喉音共鳴
        if (!ready()) return; const t = at(ms), d = bus(0, .45, 1.2);
        if (!budget(t + .9)) return;
        const o = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain(), g = ac.createGain(), f = ac.createBiquadFilter();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(58, t + .85);
        lfo.frequency.value = 23; lg.gain.value = 22; lfo.connect(lg); lg.connect(o.frequency);
        f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(260, t + .85); f.Q.value = 6;
        env(g, t, .05, .8 * k, .8); o.connect(f); f.connect(g); g.connect(d);
        o.start(t); lfo.start(t); o.stop(t + .95); lfo.stop(t + .95);
        hiss(t, .7, .45 * k, d, 'lowpass', 700, 160, 1.5, .04);
        sub(t, d, 55, 30, .8, .9 * k);
      },
      shatter(ms, k = 1) { // 玻璃／骨頭碎裂
        if (!ready()) return; const t = at(ms), d = bus(0, .4, .3);
        for (let i = 0; i < 9; i++) { const f = 2600 + Math.random() * 4200; tone('sine', f, f * .9, t + Math.random() * .12, .14 + Math.random() * .2, .06 * k, d, .001); }
        hiss(t, .25, .8 * k, d, 'highpass', 3500, 8000, .8, .001);
      },
      thump(ms, k = 1) { // 貼耳重擊心跳
        if (!ready()) return; const t = at(ms), d = bus(0, .1, 1);
        sub(t, d, 70, 34, .28, 1.2 * k); tone('sine', 140, 60, t, .09, .5 * k, d, .002);
        sub(t + .2, d, 64, 32, .22, .9 * k);
      },
      dread(ms, kind) { // 環境驚嚇音（遊戲中每隔幾秒出現一次）
        if (!ready()) return; const t = at(ms), d = bus(Math.random() * 1.6 - .8, .8, .3);
        switch (kind) {
          case 0: this.roar(ms, .45); break;                                                        // 遠處鬼吼
          case 1: for (let i = 0; i < 4; i++) hiss(t + i * .22, .25, .22, d, 'bandpass', 900 + Math.random() * 1600, 600 + Math.random() * 900, 9, .05); break;   // 耳語
          case 2: bigBell(t, .5); break;                                                            // 遠鐘
          case 3: hiss(t, 2.2, .35, d, 'bandpass', 300, 1400, 3, .7); break;                      // 風嚎
          case 4: [IN[0], IN[1] * 1.03, IN[4] * .98].forEach((f, i) => koto(t + i * .03, d, f / 2, 1.2, 1.6)); break;  // 不協和琴
          case 5: for (let i = 0; i < 3; i++) wood(t + i * .4 + Math.random() * .1, d, 300 + i * 40, .9); break;      // 木頭嘎吱
          default: this.scream(ms, .35);
        }
      },
      tick(ms) { if (!ready()) return; const t = at(ms), d = bus(0, .3); suzu(t, d, .7); wood(t, d, 2600, .4); },
      clap(ms, k = 1) { if (!ready()) return; const t = at(ms), d = bus(0, .2); wood(t, d, 2300, k); wood(t + .09, d, 2500, k * .8); },
      jumpscare(ms) { if (!ready()) return; const t = at(ms), d = bus(0, .5, 1); blast(t, d, 1.6); odaiko(t, d, 1.5); sub(t, d, 70, 20, 1.4, 1.5); hiss(t, .3, 1, d, 'bandpass', 3200, 900, 2, .001); SFX.scream(ms, 1.5); SFX.roar(ms + 20, 1.2); },
      spawnKind(ms, kind) { // v9 各召喚的專屬音色
        if (!ready() || !kind) return; const t = at(ms), d = bus(0, .4, .8);
        switch (kind) {
          case 1: for (let i = 0; i < 8; i++) tone('triangle', 520 + i * 70, 520 + i * 70, t + i * .03, .25, .12, d, .002); break;   // 八卦：鈴音上行
          case 2: hiss(t, .5, .7, d, 'bandpass', 2400, 600, 1.5, .002); sub(t + .4, d, 90, 30, .5, .9); break;                   // 雷：劈啪＋悶雷
          case 3: taiko(t + .1, d, .8); tone('sine', 880, 880, t + .25, .6, .2, d, .003); break;                                   // 鳥居：鼓＋鈴
          case 4: for (let i = 0; i < 5; i++) tone('sine', 660 * [1, 1.25, 1.5, 2, 2.5][i], 660 * [1, 1.25, 1.5, 2, 2.5][i], t + i * .05, .5, .1, d, .004); break; // 蓮：琴音
          case 5: hiss(t, .5, .8, d, 'lowpass', 600, 3000, .8, .05); sub(t + .48, d, 70, 22, .8, 1.3); break;                        // 隕石：呼嘯＋重落
          case 6: for (let i = 0; i < 3; i++) tone('sawtooth', 110 * (i + 1), 220 * (i + 1), t + i * .08, .35, .08, d, .01); break;     // 法輪：上升和聲
          case 7: tone('sine', 200, 30, t, .5, .6, d, .01); hiss(t, .5, .5, d, 'lowpass', 3000, 200, .8, .05); break;                    // 黑洞：下墜吸入
          case 8: for (let i = 0; i < 6; i++) tone('square', 2600 - i * 200, 1800 - i * 200, t + .05 + i * .03, .05, .08, d, .0005); hiss(t + .45, .1, .8, d, 'highpass', 3000, null, .7, .001); break; // 劍：出鞘＋刺入
        }
      },
      inhale(ms, k = 1) { if (!ready()) return; const t = at(ms), d = bus(0, .3); swell(t, .15, .45 * k, d); },   // 先「吸」再「炸」
      condense(ms) { if (!ready()) return; const t = at(ms), d = bus(0, .2); swell(t, .22, .5, d); },
      // ── 落子撞擊三檔：1～2 子／3～5 子／6 子以上（終盤自動升一檔）
      landing(ms, tier, player) {
        if (!ready()) return; const t = at(ms), d = bus(0, .25 + tier * .12, .7 + tier * .3);
        blast(t, d, .75 + tier * .18);
        wood(t, d, player === BLACK ? 1300 : 1650, 1);
        taiko(t, d, .9 + tier * .15);
        sub(t, d, 72, 32, .35 + tier * .2, .7 + tier * .2);
        if (tier >= 2) { odaiko(t, d, .7 + tier * .15); crack(t, d, .5 + tier * .15); }
        if (tier >= 3) { gong(t + .02, d, .8, 2); taiko(t + .16, d, 1.1); }
        if (tier >= 4) { sub(t + .16, d, 50, 24, 1.2, 1.2); crack(t + .16, d, 1); }
        // v6：每一手都要有感覺──朔夜帶尖銳的破風、玉藻前帶鬼吼；越猛疊越多
        if (player === BLACK) this.scream(ms, .3 + tier * .18); else this.roar(ms, .45 + tier * .15);
        if (tier >= 2) this.shatter(ms + 30, .5 + tier * .15);
        if (tier >= 3) { player === BLACK ? this.roar(ms + 60, .7) : this.scream(ms + 60, .7); }
      },
      // ── 翻棋：紙符翻起（輕）＋落下時木珠碰撞，音高逐顆往上（骨牌感）
      flipUp(ms, pan, i) { if (!ready()) return; const t = at(ms), d = bus(pan); hiss(t, .09, .14, d, 'bandpass', 900 + i * 90, 3400, 2.2, .01); },
      flipLand(ms, pan, i, k = 1) {
        if (!ready()) return; const t = at(ms), d = bus(pan, .18, .35);
        const f = IN[Math.min(IN.length - 1, i)] * 2;
        wood(t, d, f, .75 * k); tone('sine', f / 2, f / 2.2, t, .18, .16 * k, d, .002);
        taiko(t, d, .6 * k); sub(t, d, 80, 34, .22, .6 * k); hiss(t, .05, .42 * k, d, 'highpass', 3000, 6000, .7, .001); tone('square', 1900 + i * 80, 800, t, .02, .12 * k, d, .0005);
      },
      comboRoll(ms, n) { if (!ready()) return; const d = bus(0, .4); for (let i = 0; i < n; i++) taiko(at(ms + i * 70), d, .5 + i * .06); gong(at(ms + n * 70), d, 1, 2.4); },
      // ── 大奧義
      cutIn(ms) { if (!ready()) return; const t = at(ms), d = bus(0, .5); swell(t, .5, .55, d); shaku(t + .05, d, 1.2); suzu(t + .35, d, 1.2); this.scream(ms + 380, .8); },
      stamp(ms, k = 1) { if (!ready()) return; const t = at(ms), d = bus(0, .6, 1); odaiko(t, d, 1.3 * k); sub(t, d, 60, 25, 1.3, 1.2 * k); crack(t, d, 1 * k); wood(t, d, 1400, k); },
      ougiHit(ms, kind, lv = 0) {
        if (!ready()) return; const t = at(ms), d = bus(0, .6, 1), k = 1 + lv * .25;
        swell(t - .35 > ac.currentTime ? t - .35 : t, .32, .45, d);
        this.roar(ms, 1); this.shatter(ms + 20, 1);
        odaiko(t, d, 1.3 * k); sub(t, d, 55, 22, 1.6, 1.3 * k); crack(t, d, 1.1 * k); blast(t, d, 1.25 * k);
        switch (kind) {
          case 'fire': hiss(t, 1.4, .5, d, 'bandpass', 600, 2400, .7, .02); for (let i = 0; i < 8; i++) wood(t + .05 + i * .06, d, 2600 + i * 140, .3); break;
          case 'bell': gong(t, d, 1.4, 3.6); break;
          case 'ice': [2637, 3136, 3951, 4699, 5274].forEach((f, i) => tone('sine', f, f, t + i * .03, .7, .07, d, .002)); hiss(t, .5, .6, d, 'highpass', 3000, 9000, .7, .002); break;
          case 'thunder': hiss(t, .06, 1, d, 'highpass', 4000, 9000, .7, .001); hiss(t + .02, 1.3, .7, d, 'lowpass', 5000, 140, .7, .004); break;
          case 'wind': hiss(t, 1.2, .55, d, 'bandpass', 2400, 280, 1.5, .01); break;
          case 'chime': sho(t, d, 1.4); [0, 2, 3, 5, 7, 8].forEach((n, i) => koto(t + i * .05, d, IN[n], 1, 1)); break;
          default: gong(t, d, 1, 2.6); taiko(t + .18, d, 1.2); taiko(t + .32, d, 1.3);
        }
      },
      ultimate(ms) { if (!ready()) return; const t = at(ms), d = bus(0, .7, 1); bigBell(t + .84, 1.2); for (let i = 0; i < 3; i++) { odaiko(t + i * .28, d, 1.4); sub(t + i * .28, d, 60, 24, 1.2, 1.3); } blast(t + .84, d, 1.5); gong(t + .84, d, 1.6, 4); sho(t + .84, d, 1.5); crack(t + .84, d, 1.2); },
      tensionDrum(ms, k) { if (!ready()) return; const t = at(ms), d = bus(0, .2); tone('sine', 78, 44, t, .32, .55 * k, d, .003); hiss(t, .06, .16 * k, d, 'lowpass', 400, 120, .8, .002); },
      turn(ms, ai) { if (!ready()) return; const t = at(ms), d = bus(0, .25); if (ai) { koto(t, d, IN[4], .9); koto(t + .12, d, IN[1], .9); } else { koto(t, d, IN[2], .9); koto(t + .12, d, IN[5], .9); } },
      invalid(ms) { if (!ready()) return; const t = at(ms), d = bus(0); wood(t, d, 600, .8); wood(t + .1, d, 520, .8); },
      warning(ms) { if (!ready()) return; const t = at(ms), d = bus(0, .3); for (let i = 0; i < 3; i++) wood(t + i * .15, d, 2100, .8); koto(t + .45, d, IN[1] / 2, 1, 1); },
      lock(ms) { if (!ready()) return; const t = at(ms), d = bus(0, .3); koto(t, d, IN[6], .8, .4); suzu(t + .05, d, .6); },
      chime(ms) { if (!ready()) return; const t = at(ms), d = bus(0, .4); [0, 2, 3, 5, 7].forEach((n, i) => koto(t + i * .06, d, IN[n], .9, .9)); taiko(t, d, .7); sho(t, d, .8); sub(t, d, 80, 40, .6, .7); },
      beep(ms) { this.clack(ms); },
      go(ms) { if (!ready()) return; const t = at(ms), d = bus(0, .5); odaiko(t, d, 1.3); [0, 2, 3, 5].forEach(n => koto(t, d, IN[n], 1, 1.2)); gong(t, d, .7, 2); },
      heartbeat(ms, k) { this.thump(ms, .5 + .6 * k); },
      clockTick(ms, k) { if (!ready()) return; const t = at(ms), d = bus(0); wood(t, d, 900, .35 * k); },
      countTick(ms, i) { if (!ready()) return; const t = at(ms), d = bus(0, .15); wood(t, d, 700 + (i % 12) * 60, .5); },
      implode(ms) { if (!ready()) return; const t = at(ms), d = bus(0, .3); hiss(t, .1, .4, d, 'bandpass', 3000, 300, 1.5, .6); hiss(t, .9, .2, d, 'bandpass', 800, 2500, 2, .02); },
      boom(ms) { this.finalHit(ms, 1.1); },
      ougi(ms, kind) { // 開場鳥居等沿用
        if (!ready()) return; const t = at(ms), d = bus(0, .4);
        if (kind === 'wind') { hiss(t, .9, .4, d, 'bandpass', 300, 3000, 2, .2); taiko(t + .9, d, .9); }
        else { this.paper(ms); taiko(t + .5, d, .8); }
      },
      stinger(ms, kind) {
        if (!ready()) return; const t = at(ms), d = bus(0, .5);
        this.templeBell(ms, 1.1);
        if (kind === 'lose') { [IN[0] / 2, IN[1] / 2, IN[4] / 2].forEach((f, i) => koto(t + i * .25, d, f, 1.1, 1.6)); }
        else if (kind === 'win') { [0, 2, 3, 5, 7].forEach((n, i) => koto(t + i * .09, d, IN[n] * 1.0, 1, 1.2)); suzu(t + .5, d, 1.2); }
        else koto(t, d, IN[2], 1, 1.2);
        odaiko(t, d, 1.2);
      }
    };
  })();

  // 背景音樂（使用者自己的 bgm.mp3，整局循環）：剩 16 格以下慢慢加快到 1.08 倍，保留原音高
  function updateBgmRate() {
    if (!bgm || !bgmWanted || muted) return;
    const sc = gameBoard.getScore(), e = 64 - sc.black - sc.white;
    const target = !gameEnded && introFrames === 0 && e <= 16 ? 1.08 : 1;
    const r = bgm.playbackRate + clamp(target - bgm.playbackRate, -.004, .004);
    if (Math.abs(r - bgm.playbackRate) > .0005) { bgm.preservesPitch = true; bgm.playbackRate = r; }
    if (bgm.paused) playEl(bgm);
  }


  // ============================================================
  //  DOM
  // ============================================================
  const canvas = document.getElementById('board');
  let ctx = canvas.getContext('2d'); // 繪圖時可能暫時切到離屏畫布
  const wrap = document.getElementById('boardWrap');
  const btnRestart = document.getElementById('btnRestart');
  const btnExit = document.getElementById('btnExit');
  const btnSound = document.getElementById('btnSound');
  const scoreBlackEl = document.getElementById('scoreBlack');
  const scoreWhiteEl = document.getElementById('scoreWhite');
  const cardBlack = document.getElementById('cardBlack');
  const cardWhite = document.getElementById('cardWhite');
  const turnEl = document.getElementById('turnText');
  const hourEl = document.getElementById('hourText');
  const titleScreen = document.getElementById('titleScreen');
  const consoleEl = document.getElementById('console');
  const dialog = document.getElementById('dialog');
  const dialogMsg = document.getElementById('dialogMsg');
  const dialogOk = document.getElementById('dialogOk');
  const exitScreen = document.getElementById('exitScreen');
  const tugEl = document.getElementById('tug'), tugFill = document.getElementById('tugFill'), tugKnot = document.getElementById('tugKnot');
  const sideEl = { [BLACK]: document.getElementById('sideL'), [WHITE]: document.getElementById('sideR') };
  const stateEl = { [BLACK]: document.getElementById('stateL'), [WHITE]: document.getElementById('stateR') };
  const fxSel = document.getElementById('fxSel'), volRange = document.getElementById('volRange');
  // 介面：陰陽拔河條、回合名牌、立繪狀態（只在數值改變時才動 DOM）
  let lastRatio = -1, hudKey = '';
  function updateHud() {
    const b = displayedBlack, w = displayedWhite, r = b / Math.max(1, b + w);
    if (Math.abs(r - lastRatio) > .002) { lastRatio = r; const pc = (r * 100).toFixed(1) + '%'; tugFill.style.width = pc; tugKnot.style.left = pc; }
    const sc = gameBoard.getScore();
    const playing = !gameEnded && introFrames === 0 && !restarting;
    const sk = !playing ? (gameEnded ? (sc.black > sc.white ? '勝' : sc.black < sc.white ? '敗' : '和') : '') : currentPlayer === BLACK ? (isAnimating ? '出手！' : '請落子') : '等待中';
    const tk = !playing ? (gameEnded ? (sc.white > sc.black ? '勝' : sc.white < sc.black ? '敗' : '和') : '') : currentPlayer === WHITE ? (aiBusy ? '思考中…' : isAnimating ? '出手！' : '準備中') : '等待中';
    const key = sk + '|' + tk + '|' + currentPlayer + playing + (sc.black - sc.white >= 8) + (sc.white - sc.black >= 8) + aiBusy;
    if (key === hudKey) return;
    hudKey = key;
    stateEl[BLACK].textContent = sk; stateEl[WHITE].textContent = tk;
    sideEl[BLACK].classList.toggle('active', playing && currentPlayer === BLACK);
    sideEl[WHITE].classList.toggle('active', playing && currentPlayer === WHITE);
    sideEl[WHITE].classList.toggle('thinking', playing && aiBusy);
    sideEl[BLACK].classList.toggle('losing', sc.white - sc.black >= 8 && moveHistory.length > 6);
    sideEl[WHITE].classList.toggle('losing', sc.black - sc.white >= 8 && moveHistory.length > 6);
  }
  function sideSurge(player) { const el = sideEl[player]; if (!el) return; el.classList.remove('surge'); void el.offsetWidth; el.classList.add('surge'); }
  function tugJolt() { tugEl.classList.remove('jolt'); void tugEl.offsetWidth; tugEl.classList.add('jolt'); }
  function setFxQ(q, save) {
    fxQ = clamp(q, 0, 2); perfLite = fxQ === 0;
    if (fxSel) fxSel.value = String(fxQ);
    if (save) { fxUserSet = true; try { localStorage.setItem('hw07_fxq', String(fxQ)); } catch (e) { } }
    resizeCanvas(); bgKey = '';
  }

  let W = 800, H = 700, dpr = 1, viewFit = 1; // viewFit：小螢幕自動縮小棋盤
  // 加碼特效用的鏡頭偏移與效能模式（perfLite：電腦太慢時自動降低特效量；網址加 ?lite=1 可強制開啟）
  let yawExtra = 0, pitchExtra = 0, zoomExtra = 0;
  // 特效強度：2＝極致、1＝標準、0＝省電（perfLite）。太慢時自動往下降一級
  let fxQ = /[?&]lite=1/.test(location.search) ? 0 : 2;
  try { const q = localStorage.getItem('hw07_fxq'); if (q !== null && !/[?&]lite=1/.test(location.search)) fxQ = Math.max(0, Math.min(2, +q | 0)); } catch (e) { }
  let perfLite = fxQ === 0;
  let fxUserSet = false; try { fxUserSet = localStorage.getItem('hw07_fxq') !== null; } catch (e) { }
  const QK = () => fxQ === 2 ? 1 : fxQ === 1 ? .6 : .3;   // 粒子、殘影等數量倍率
  function resizeCanvas() {
    const rect = wrap.getBoundingClientRect();
    W = Math.max(300, Math.floor(rect.width));
    H = Math.max(300, Math.floor(rect.height));
    dpr = fxQ === 0 ? 1 : Math.min(Math.max(1, window.devicePixelRatio || 1), fxQ === 1 ? 1.5 : 2);   // v9：省電也不再低於 1 倍，畫面不糊 // 限制解析度；省電模式用 0.75 倍解析度再放大，CPU 負擔最低
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    viewFit = clamp(Math.min(W / 1060, H / 760), .3, 1.6); // 大螢幕棋盤跟著放大
  }

  // ============================================================
  //  狀態（對應 Form1 的欄位）
  // ============================================================
  const CELL_SIZE = 45, BOARD_THICKNESS = 32, PIECE_THICKNESS = 17;
  const MOVE_ANIMATION_MS = 220;
  const TURN_COUNTDOWN_MS = 3000; // 3、2、1 各 0.8 秒＋「開戰」0.6 秒
  const TICK_MS = 25; // 原本 Timer Interval = 25

  const grid8 = v => Array.from({ length: 8 }, () => new Array(8).fill(v));
  const pieceLift = grid8(0), shatterDelay = grid8(-1), flipScale = grid8(1), flipDelay = grid8(0);
  const restartOrigins = [];
  let displayedBlack = 2, displayedWhite = 2, orbitSpeed = 0;
  let introFrames = 0, endingFrames = 0;
  let aiBusy = false, closing = false, resultVisible = false;
  let gameBoard = new OthelloBoard();
  let currentPlayer = BLACK;
  let cameraYaw = 32, cameraPitch = 47, cameraZoom = 1.12;
  let breathYaw = 0, breathPitch = 0, mouseNX = 0, mouseNY = 0, lastMouse = null; // 鏡頭呼吸＋滑鼠視差 // HW07：預設棋盤放大
  let panX = 0, panY = 0, riseOff = 0, introYaw = 0, introZoom = 1;   // introYaw/introZoom：開場擂台旋轉與放大   // riseOff：開場擂台升起的位移
  let isDragging = false, isPanning = false, moved = false, isAnimating = false, gameEnded = false;
  let dragStart = { x: 0, y: 0 };
  let startYaw = 0, startPitch = 0, startPanX = 0, startPanY = 0;
  let hoverRow = -1, hoverCol = -1;
  const stars = [], particles = [], shockwaves = [], floatingTexts = [], shatterPieces = [];
  let shakeFrames = 0, frameCount = 0, turnSerial = 0, shakeX = 0, shakeY = 0;
  let lastMouseActivity = performance.now();
  let zoomPunch = 0, boardScale = 1, zoomPunchFrames = 0;
  let restarting = false, isShattering = false, losingPlayer = EMPTY;
  let turnCountdownStarted = -10000;
  const sceneStart = performance.now();
  // 頓幀（hit-stop）：撞擊瞬間讓整個畫面時間凍住 60～90ms，打擊感來自這一下「停」
  let freezeUntil = 0, freezeVal = 0, clockOffset = 0;
  const clock = () => { const n = performance.now(); return n < freezeUntil ? freezeVal : n - sceneStart - clockOffset; };
  const frozen = () => performance.now() < freezeUntil;
  function hitStop(ms) {
    const n = performance.now();
    if (n < freezeUntil || ms <= 0 || fxQ === 0) return;
    freezeVal = clock(); freezeUntil = n + ms; clockOffset += ms;
  }
  // 鏡頭震動：強度（像素）＋持續格數，取較強的那個
  let shakeAmp = 4;
  function addShake(amp, frames) {
    if (shakeFrames <= 0 || amp >= shakeAmp) shakeAmp = amp;
    shakeFrames = Math.max(shakeFrames, frames);
  }
  const moveHistory = [];
  let preparedAi = null, preparedVersion = -1, maximumCombo = 0, lastLeader = 0;
  let introStarted = 0, passStarted = -10000, leadChanged = -10000;
  let passedPlayer = EMPTY, coreBlack = 0, coreWhite = 0;

  const rand = () => Math.random();
  const randInt = (a, b) => a + Math.floor(Math.random() * (b - a)); // [a, b)
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  for (let i = 0; i < 175; i++)
    stars.push({
      angle: rand() * Math.PI * 2, distance: rand() * .96 + .02,
      speed: .006 + rand() * .012, size: 1 + rand() * 2.4
    });

  // ============================================================
  //  繪圖工具（GDI+ → Canvas）
  // ============================================================
  const NAMED = {
    gold: [255, 215, 0], deepSkyBlue: [0, 191, 255], orangeRed: [255, 69, 0], orange: [255, 165, 0],
    cyan: [0, 255, 255], lightCyan: [224, 255, 255], steelBlue: [70, 130, 180], white: [255, 255, 255],
    slateGray: [112, 128, 144], lightYellow: [255, 255, 224]
  };
  function argb(a, r, g, b) { return `rgba(${r | 0},${g | 0},${b | 0},${clamp(a, 0, 255) / 255})`; }
  function named(name, a = 255) { const c = NAMED[name]; return argb(a, c[0], c[1], c[2]); }
  function accentRGB(player) { return player === BLACK ? PLAYER_ACCENT : FOX_ACCENT; } // 朔夜金／玉藻前紫焰
  function accent(player, a = 255) { const c = accentRGB(player); return argb(a, c[0], c[1], c[2]); }

  function pathPoly(pts, close = true) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    if (close) ctx.closePath();
  }
  function fillPoly(pts, color) { pathPoly(pts); ctx.fillStyle = color; ctx.fill(); }
  function strokePoly(pts, color, w) { pathPoly(pts); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); }
  function polyline(pts, color, w) { pathPoly(pts, false); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); }
  function line(x1, y1, x2, y2, color, w) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
  }
  function lineP(a, b, color, w) { line(a.x, a.y, b.x, b.y, color, w); }
  function ellipsePath(x, y, w, h) {
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, Math.max(.01, Math.abs(w / 2)), Math.max(.01, Math.abs(h / 2)), 0, 0, Math.PI * 2);
  }
  function fillEllipse(x, y, w, h, color) { ellipsePath(x, y, w, h); ctx.fillStyle = color; ctx.fill(); }
  function strokeEllipse(x, y, w, h, color, lw) { ellipsePath(x, y, w, h); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke(); }
  function strokeArc(x, y, w, h, startDeg, sweepDeg, color, lw) {
    const s = startDeg * Math.PI / 180, e = (startDeg + sweepDeg) * Math.PI / 180;
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, Math.max(.01, w / 2), Math.max(.01, h / 2), 0, Math.min(s, e), Math.max(s, e));
    ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke();
  }
  function bounds(pts) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pts) { if (p.x < x0) x0 = p.x; if (p.y < y0) y0 = p.y; if (p.x > x1) x1 = p.x; if (p.y > y1) y1 = p.y; }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  // GDI LinearGradientBrush(rect, c1, c2, angle)
  function linearGradient(b, c1, c2, angleDeg) {
    const a = angleDeg * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
    const half = (Math.abs(b.w * cos) + Math.abs(b.h * sin)) / 2;
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const g = ctx.createLinearGradient(cx - cos * half, cy - sin * half, cx + cos * half, cy + sin * half);
    g.addColorStop(0, c1); g.addColorStop(1, c2);
    return g;
  }
  const lerpPoint = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const FONT = '"Microsoft JhengHei","微軟正黑體","PingFang TC","Noto Sans TC",sans-serif';
  const pt = n => Math.round(n * 1.333); // GDI 點數 → px
  function text(str, x, y, sizePx, color, align = 'left', baseline = 'top', family = FONT) {
    ctx.font = `bold ${sizePx}px ${family}`;
    ctx.textAlign = align; ctx.textBaseline = baseline;
    ctx.fillStyle = color; ctx.fillText(str, x, y);
  }

  // ============================================================
  //  3D 投影（與原版相同公式）
  // ============================================================
  let cYaw = NaN, cPitch = NaN, cosA = 1, sinA = 0, cosB = 1, sinB = 0;
  let lastScale = 1; // 最近一次投影的縮放倍率（畫球體時用來算螢幕半徑）
  function camTrig() {
    const yaw = cameraYaw + yawExtra + breathYaw + introYaw, pitch = cameraPitch + pitchExtra + breathPitch;
    if (cYaw !== yaw) { cYaw = yaw; const a = yaw * Math.PI / 180; cosA = Math.cos(a); sinA = Math.sin(a); }
    if (cPitch !== pitch) { cPitch = pitch; const b = pitch * Math.PI / 180; cosB = Math.cos(b); sinB = Math.sin(b); }
  }
  function get3DPoint(row, col, z) {
    camTrig();
    const cx = (col - 3.5) * CELL_SIZE, cy = (row - 3.5) * CELL_SIZE;
    const x1 = cx * cosA - cy * sinA;
    const y1 = cx * sinA + cy * cosA;
    const y2 = y1 * cosB - z * sinB;
    const sx = W / 2 + panX + shakeX, sy = H / 2 + panY + shakeY + riseOff + 18 * viewFit;
    const depth = y1 * sinB + z * cosB;
    const perspective = 1000 / Math.max(480, 1000 - depth);   // v4：透視加強，近大遠小更明顯
    const scale = Math.max(.04, boardScale) * (cameraZoom + zoomPunch + zoomExtra) * introZoom * viewFit * perspective;
    lastScale = scale;
    return { x: x1 * scale + sx, y: y2 * scale + sy };
  }
  function getDepth(row, col, z) {
    camTrig();
    const cx = (col - 3.5) * CELL_SIZE, cy = (row - 3.5) * CELL_SIZE;
    const y1 = cx * sinA + cy * cosA;
    return y1 * sinB + z * cosB;
  }
  function getCellPolygon(row, col, z) {
    return [get3DPoint(row - .5, col - .5, z), get3DPoint(row - .5, col + .5, z),
      get3DPoint(row + .5, col + .5, z), get3DPoint(row + .5, col - .5, z)];
  }
  function boardOutline(margin, z) {
    return [get3DPoint(-margin, -margin, z), get3DPoint(-margin, 7 + margin, z),
      get3DPoint(7 + margin, 7 + margin, z), get3DPoint(7 + margin, -margin, z)];
  }
  function pointInPolygon(poly, p) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      if ((poly[i].y > p.y) !== (poly[j].y > p.y) &&
        p.x < (poly[j].x - poly[i].x) * (p.y - poly[i].y) / (poly[j].y - poly[i].y) + poly[i].x)
        inside = !inside;
    }
    return inside;
  }

  // ============================================================
  //  遊戲流程
  // ============================================================
  function recordMouseActivity() { lastMouseActivity = performance.now(); }

  function initGame() {
    cancelSearches();
    turnSerial++;
    gameBoard = new OthelloBoard();
    currentPlayer = BLACK;
    gameEnded = false;
    isShattering = false;
    losingPlayer = EMPTY;
    shatterPieces.length = 0;
    moveHistory.length = 0;
    maximumCombo = lastLeader = 0;
    passStarted = leadChanged = turnCountdownStarted = -10000;
    introFrames = endingFrames = 0;
    resultVisible = aiBusy = false;
    displayedBlack = displayedWhite = 2;
    zoomPunch = 0; zoomPunchFrames = 0;
    isAnimating = false;
    isDragging = isPanning = false;
    shakeFrames = 0;
    particles.length = 0; shockwaves.length = 0; floatingTexts.length = 0;
    hideDialog();
    resetFx();
    recordMouseActivity();
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++) { flipScale[r][c] = 1; flipDelay[r][c] = 0; pieceLift[r][c] = 0; shatterDelay[r][c] = -1; }
    updateStatusLabel();
  }

  function updateStatusLabel() {
    const s = gameBoard.getScore();
    turnEl.textContent = gameEnded ? '對局結束' : currentPlayer === BLACK ? '朔夜之番' : '玉藻前之番';
    cardBlack.classList.toggle('leading', s.black > s.white);
    cardWhite.classList.toggle('leading', s.white > s.black);
  }

  function updateHoverState(mouse) {
    let nr = -1, nc = -1, bestDepth = -Infinity;
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++)
        if (pointInPolygon(getCellPolygon(r, c, 0), mouse)) {
          const d = getDepth(r, c, 0);
          if (d > bestDepth) { bestDepth = d; nr = r; nc = c; }
        }
    const changed = nr !== hoverRow || nc !== hoverCol;
    hoverRow = nr; hoverCol = nc;
    const legal = nr >= 0 && currentPlayer === BLACK && !isAnimating && !gameEnded && gameBoard.getFlipCount(nr, nc, BLACK) > 0;
    canvas.style.cursor = legal ? 'pointer' : 'default';
    if (changed && legal && introFrames === 0) SFX.tick(0);       // 移到可下的位置：鈴聲提示
  }

  async function handleBoardClick() {
    if (currentPlayer !== BLACK || isAnimating || restarting || gameEnded || hoverRow < 0 || turnCountdownActive() || closing || ougiActive()) return;
    const r = hoverRow, c = hoverCol;
    const score = gameBoard.getFlipCount(r, c, BLACK);
    if (score <= 0) { SFX.invalid(0); return; }
    hoverRow = hoverCol = -1;
    const version = turnSerial;
    const flipped = gameBoard.makeMove(r, c, BLACK);
    // AI 在玩家翻棋動畫期間就開始思考
    prepareComputerMove(version);
    updateStatusLabel();
    await playVFXAsync(r, c, score, flipped, BLACK);
    if (version !== turnSerial || closing) return;
    currentPlayer = WHITE;
    updateStatusLabel();
    SFX.turn(0, true);
    checkTurnAndPlay(version);
  }

  // 新落子：符印描繪（0–220）→ 加速旋轉縮小、光往中心吸（220–400）→ 白閃壓縮成棋子、砸下（400–470）
  const SPAWN_DRAW = 280, SPAWN_CONDENSE = 500, SPAWN_LAND = 580;   // v9：拉長一點，讓各種落子召喚看得清楚
  let spawn = null;
  const IMPACT_KANJI = { [BLACK]: ['封', '祓', '破', '斬', '滅', '鎮', '臨'], [WHITE]: ['喰', '妖', '裂', '呪', '魅', '焚', '惑'] };
  function impactTier(score) {
    const sc = gameBoard.getScore(), e = 64 - sc.black - sc.white;
    let t = score >= 6 ? 3 : score >= 3 ? 2 : 1;
    if (e <= 10) t++;                     // 終盤自動升一檔
    return Math.min(4, t);
  }
  // 每手衝擊（不擋操作，0.3～0.5 秒）：頓幀＋白閃＋衝擊環＋碎屑＋速度線＋震動；翻越多越猛
  // v5：每手衝擊 8 種輪替（朔夜 4 種、玉藻前 4 種），每種依翻子數分三檔、終盤升一檔
  const IMPACT_KINDS = {
    [BLACK]: ['seal', 'slash', 'thunder', 'crane', 'taiji', 'torii', 'swords', 'kekkai'],
    [WHITE]: ['pillar', 'tail', 'eyes', 'fan', 'lotus', 'eclipse', 'hands', 'sakura']
  };
  const IMPACT_NAME = {
    seal: '符陣爆裂', slash: '劍指一閃', thunder: '雷符落雷', crane: '式神突擊', taiji: '太極陰陽斬', torii: '千本鳥居閃', swords: '金剛劍雨', kekkai: '晴明結界',
    pillar: '狐火柱', tail: '九尾橫掃', eyes: '妖瞳', fan: '扇風斬', lotus: '紅蓮綻放', eclipse: '月蝕吞噬', hands: '鬼手破地', sakura: '血櫻暴風'
  };
  const kindBag = { [BLACK]: [], [WHITE]: [] };   // 洗牌袋：8 種都出現過才重洗
  const lastKind = { [BLACK]: '', [WHITE]: '' };
  let crackSpr = null;
  function getCrack() { // 畫面龜裂貼圖（第一次用到時才畫）
    if (crackSpr) return crackSpr;
    const S = 512, c = makeCanvas(S, S), g = c.getContext('2d');
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let pass = 0; pass < 2; pass++) {
      g.strokeStyle = pass ? 'rgba(255,255,255,.95)' : 'rgba(0,0,0,.8)'; g.lineWidth = pass ? 1.6 : 4;
      g.beginPath();
      for (let k = 0; k < 14; k++) {
        let x = S / 2, y = S / 2, a = k / 14 * Math.PI * 2 + hash2(k, 1, 77) * .4;
        g.moveTo(x, y);
        for (let j = 0; j < 7; j++) {
          a += (hash2(k * 9 + j, 2, 77) - .5) * .8; const l = 18 + hash2(j, k, 77) * 30;
          x += Math.cos(a) * l; y += Math.sin(a) * l; g.lineTo(x, y);
          if (j === 3) { g.moveTo(x, y); g.lineTo(x + Math.cos(a + 1) * 25, y + Math.sin(a + 1) * 25); g.moveTo(x, y); }
        }
      }
      g.stroke();
      for (let r = 1; r <= 3; r++) { g.beginPath(); for (let k = 0; k <= 20; k++) { const a = k / 20 * Math.PI * 2, rr = r * 55 + hash2(k, r, 78) * 18; k ? g.lineTo(S / 2 + Math.cos(a) * rr, S / 2 + Math.sin(a) * rr) : g.moveTo(S / 2 + Math.cos(a) * rr, S / 2 + Math.sin(a) * rr); } g.stroke(); }
    }
    return (crackSpr = c);
  }
  // v8 突然驚嚇：電腦一次翻 6 顆以上時隨機觸發（每局最多 3 次），鬼面閃現 0.3 秒＋尖叫重擊
  let jumpCount = 0, jumpLastMove = -99;
  function makeJumpFace(N) {
    const c = makeCanvas(N, N), g = c.getContext('2d'), R = N / 2;
    const bg = g.createRadialGradient(R, R * 1.05, R * .2, R, R, R);
    bg.addColorStop(0, 'rgba(120,0,0,.9)'); bg.addColorStop(.6, 'rgba(40,0,0,.6)'); bg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = bg; g.fillRect(0, 0, N, N);
    oniMask(g, R, R * 1.08, R * .78);
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const sg of [1, -1]) { const ex = R + .25 * sg * R * .78, ey = R * 1.08 - .08 * R * .78, gr = g.createRadialGradient(ex, ey, 0, ex, ey, R * .16); gr.addColorStop(0, 'rgba(255,255,220,1)'); gr.addColorStop(.3, 'rgba(255,60,20,.9)'); gr.addColorStop(1, 'rgba(255,0,0,0)'); g.fillStyle = gr; g.fillRect(ex - R * .2, ey - R * .2, R * .4, R * .4); }
    g.restore();
    return c;
  }
  function maybeJumpscare(player, score) {
    // v9：每局最多 7 次；電腦一次翻 5 顆以上就有機會，兩次之間至少隔 4 手
    if (player !== WHITE || score < 5 || jumpCount >= 7 || moveHistory.length - jumpLastMove < 4) return;
    const p = jumpCount === 0 && moveHistory.length > 20 ? 1 : score >= 7 ? .9 : .65;
    if (Math.random() > p) return;
    jumpCount++; jumpLastMove = moveHistory.length;
    if (!SPR.jumpFace) SPR.jumpFace = makeJumpFace(perfLite ? 384 : 640);
    fx.jump = { t0: clock() + 60 };
    SFX.jumpscare(60);
    setTimeout(() => { if (!closing) addShake(30, 16); }, 60);
  }
  function drawJumpscare() {
    const j = fx.jump; if (!j) return;
    const e = clock() - j.t0; if (e < 0) return;
    if (e > 520) { fx.jump = null; return; }
    const a = e < 260 ? 1 : 1 - (e - 260) / 260;
    ctx.globalAlpha = a * .85; ctx.fillStyle = e < 50 ? '#fff' : '#120000'; ctx.fillRect(0, 0, W, H);
    const sz = Math.min(W, H) * 1.05 * (1 + e / 1600) * (e < 40 ? 1.25 : 1);
    const jx = (Math.random() - .5) * 14, jy = (Math.random() - .5) * 14;
    ctx.globalAlpha = a; ctx.drawImage(SPR.jumpFace, W / 2 - sz / 2 + jx, H / 2 - sz * .5 + jy, sz, sz);
    ctx.globalAlpha = 1;
  }
  function moveImpact(row, col, player, score, tier) {
    const c = get3DPoint(row, col, 4);
    const t = clock();
    maybeJumpscare(player, score);
    const list = IMPACT_KINDS[player], bag = kindBag[player];
    if (!bag.length) { bag.push(...list); for (let i = bag.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [bag[i], bag[j]] = [bag[j], bag[i]]; } if (bag[bag.length - 1] === lastKind[player]) bag.unshift(bag.pop()); }
    const kind = bag.pop();
    lastKind[player] = kind;
    SFX.landing(0, tier, player);
    SFX.impactKind(0, kind, tier);
    hitStop([0, 55, 70, 85, 100][tier]);
    addShake([0, 7, 11, 18, 26][tier], [0, 6, 8, 11, 14][tier]);
    zoomPunchFrames = 10 + tier * 3; zoomPunch = Math.max(zoomPunch, [0, .05, .08, .15, .18][tier]);
    fx.flash = Math.max(fx.flash, [0, .25, .38, .55, .65][tier] * (fxQ === 0 ? .6 : 1));
    flipRings.push({ row, col, t0: t, player, max: 1.8 + tier * 1.5, dur: 380 + tier * 90, heavy: tier >= 3 });
    flipRings.push({ row, col, t0: t + 70, player, max: 1.2 + tier, dur: 320 + tier * 60, heavy: false });
    const kj = IMPACT_KANJI[player];
    fx.impacts.push({ x: c.x, y: c.y, row, col, t0: t, tier, player, kind, ch: kj[(moveHistory.length >> 1) % kj.length], dur: 460 + tier * 80, seed: (Math.random() * 1000) | 0 });
    burst(c.x, c.y, player, score, tier);
    if (kind === 'seal' || kind === 'fan') for (let i = 0; i < Math.round(24 * QK()); i++) { const a = rand() * 6.28, sp = 4 + rand() * 9; addParticle(c.x, c.y, Math.cos(a) * sp, Math.sin(a) * sp * .7 - 2, 3, kind === 'seal' ? [242, 220, 138] : [255, 245, 225], 11, 255); }
    duckBgm(Math.min(.25, .1 + tier * .04));
    // 新增層：角色射光（從立繪那側射向落點）、0.32 秒後的餘震
    fx.beams.push({ player, x: c.x, y: c.y, t0: t });
    flipRings.push({ row, col, t0: t + 320, player, max: 1 + tier * .7, dur: 300, heavy: false });
    setTimeout(() => { if (!closing) { addShake(4 + tier * 2, 5); SFX.thump(0, .5 + tier * .12); } }, 320);
    Actor.act(actorOf(player), 'attack', 650);
    if (score >= 3) Actor.act(actorOf(3 - player), 'hit', 300 + score * 70);
    startBoardEvent(row, col, player, tier);
  }
  function drawImpactKind(im, e, p) {
    const ac = accentRGB(im.player), k = .7 + im.tier * .3, x = im.x, y = im.y;
    ADD();
    switch (im.kind) {
      case 'seal': { // 落點展開五芒星陣後炸開
        const q = ph(p, 0, .45), sz = (.7 + 2.4 * easeOut3(q)) * k;
        const c0 = get3DPoint(im.row, im.col, 3), pu = get3DPoint(im.row + Math.sin(e * .004) * sz, im.col + Math.cos(e * .004) * sz, 3), pv = get3DPoint(im.row + Math.cos(e * .004) * sz, im.col - Math.sin(e * .004) * sz, 3);
        ctx.globalAlpha = 1 - ph(p, .35, .7);
        affineTo(SPR.sigilStar, c0, pu.x - c0.x, pu.y - c0.y, pv.x - c0.x, pv.y - c0.y);
        ctx.globalAlpha = 1;
        if (p > .35) glow(x, y, 260 * k * ph(p, .35, .6), [255, 220, 140], 1 - ph(p, .4, 1));
        break;
      }
      case 'slash': { // 金色斬擊橫切畫面
        const q = easeOut3(ph(p, 0, .18)), a = -.35, len = Math.hypot(W, H);
        const x0 = x - Math.cos(a) * len, y0 = y - Math.sin(a) * len, x1 = x0 + Math.cos(a) * len * 2 * q, y1 = y0 + Math.sin(a) * len * 2 * q;
        const fade = 1 - ph(p, .3, 1);
        line(x0, y0, x1, y1, `rgba(255,200,90,${.6 * fade})`, 34 * k * (1 - ph(p, .15, 1) * .7));
        line(x0, y0, x1, y1, `rgba(255,255,240,${fade})`, 7 * k);
        if (p > .15 && p < .5) { const off = 10 * k * (1 - ph(p, .15, .5)); ctx.globalAlpha = .35; line(x0, y0 - off, x1, y1 - off, 'rgba(255,240,200,1)', 3); line(x0, y0 + off, x1, y1 + off, 'rgba(255,240,200,1)', 3); ctx.globalAlpha = 1; }
        break;
      }
      case 'thunder': {
        const fl = p < .12 || (p > .2 && p < .28) ? 1 : 0;
        if (p < .5) bolt(x + (sd(im.seed, 1) - .5) * 60, -20, x, y, im.seed + Math.floor(e / 45), 1 - ph(p, .3, .5), 6 + im.tier * 2);
        if (fl) { ctx.fillStyle = 'rgba(200,215,255,.25)'; ctx.fillRect(0, 0, W, H); }
        glow(x, y, 180 * k, [180, 200, 255], 1 - ph(p, 0, .7));
        break;
      }
      case 'crane': { // 紙鶴從四面俯衝撞進落點
        NORM();
        const q = ph(p, 0, .45);
        for (let i = 0; i < 7; i++) {
          const a = i / 7 * Math.PI * 2 + im.seed, R = Math.max(W, H) * .7 * (1 - easeInOut(q));
          if (q < 1) crane(x + Math.cos(a) * R, y + Math.sin(a) * R * .7, 1.2 * k, Math.sin(e * .05 + i), '#fff8ec');
        }
        ADD();
        if (q >= 1) glow(x, y, 240 * k, [255, 240, 210], 1 - ph(p, .45, 1));
        break;
      }
      case 'pillar': { // 紫色狐火柱沖天
        const q = easeOut3(ph(p, 0, .35)), fade = 1 - ph(p, .55, 1);
        const top = y - (y + 40) * q, wd = (40 + 30 * im.tier) * (1 - ph(p, .5, 1) * .5);
        for (let j = 0; j < 14; j++) { const yy = y + (top - y) * j / 13; glow(x + Math.sin(e * .02 + j) * 8, yy, wd * (1 - j / 20), [190, 110, 255], fade); }
        glow(x, y, wd * 1.5, [250, 220, 255], fade);
        break;
      }
      case 'tail': { // 一條狐尾掃過棋盤
        const q = easeInOut(ph(p, 0, .6)), dir = sd(im.seed, 2) > .5 ? 1 : -1;
        const sx = dir > 0 ? -W * .2 : W * 1.2, ex = dir > 0 ? W * 1.2 : -W * .2;
        const hx = sx + (ex - sx) * q, pts = quadPts(sx, H * 1.1, (sx + hx) / 2, y - H * .35, hx, y + 20, 16);
        fireTrail(pts, 60 * k, 20, [180, 100, 255], .8 * (1 - ph(p, .6, 1)));
        fireTrail(pts, 20 * k, 8, [245, 225, 255], .9 * (1 - ph(p, .6, 1)));
        break;
      }
      case 'eyes': { // 上方睜開一雙巨大狐眼，瞪向落點後爆光
        const open = easeOutBack(ph(p, 0, .25)) * (1 - ph(p, .75, 1));
        NORM();
        for (const sx of [-1, 1]) {
          const ex = W / 2 + sx * W * .12, ey = H * .18;
          ctx.save(); ctx.translate(ex, ey); ctx.scale(1, Math.max(.03, open));
          ctx.beginPath(); ctx.ellipse(0, 0, W * .075, H * .045, sx * -.15, 0, Math.PI * 2); ctx.fillStyle = '#ffd040'; ctx.fill();
          ctx.beginPath(); ctx.ellipse(0, 0, W * .011, H * .04, 0, 0, Math.PI * 2); ctx.fillStyle = '#1a0010'; ctx.fill();
          ctx.restore();
        }
        ADD();
        for (const sx of [-1, 1]) { glow(W / 2 + sx * W * .12, H * .18, W * .11, [255, 80, 160], open); if (p > .3 && p < .6) line(W / 2 + sx * W * .12, H * .18, x, y, `rgba(255,140,220,${1 - ph(p, .3, .6)})`, 6); }
        if (p > .3) glow(x, y, 220 * k, [255, 120, 220], 1 - ph(p, .3, 1));
        break;
      }
      case 'fan': { // 扇形風刃向外擴散
        for (let b = 0; b < 3; b++) {
          const q = ph(p, b * .1, .6 + b * .1); if (q <= 0 || q >= 1) continue;
          const r = (40 + 340 * k) * easeOut3(q), a0 = -Math.PI / 2 - .9 + b * .25;
          ctx.strokeStyle = `rgba(255,${200 - b * 40},${220 - b * 30},${1 - q})`; ctx.lineWidth = 10 * (1 - q) + 2;
          ctx.beginPath(); ctx.ellipse(x, y, r, r * .62, 0, a0, a0 + 1.8 + b * .3); ctx.stroke();
          ctx.beginPath(); ctx.ellipse(x, y, r, r * .62, 0, a0 + Math.PI, a0 + Math.PI + 1.8); ctx.stroke();
        }
        break;
      }
      case 'taiji': { // 太極陰陽斬
        const q = ph(p, 0, .4), r = (50 + 140 * k) * easeOutBack(q) * (1 - ph(p, .7, 1)), rot = e * .012;
        NORM();
        if (r > 2) {
          ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha = 1 - ph(p, .6, 1);
          ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#0a0608'; ctx.beginPath(); ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2); ctx.arc(0, r / 2, r / 2, Math.PI / 2, -Math.PI / 2, true); ctx.arc(0, -r / 2, r / 2, Math.PI / 2, -Math.PI / 2); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, r / 2, r / 7, 0, 7); ctx.fill();
          ctx.fillStyle = '#0a0608'; ctx.beginPath(); ctx.arc(0, -r / 2, r / 7, 0, 7); ctx.fill();
          ctx.strokeStyle = '#ffd772'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke();
          ctx.restore(); ctx.globalAlpha = 1;
        }
        if (p > .35 && p < .75) { // 一刀把畫面劈成黑白兩半
          const s2 = ph(p, .35, .75), off = 14 * Math.sin(s2 * Math.PI);
          ctx.fillStyle = `rgba(0,0,0,${.4 * (1 - s2)})`; ctx.fillRect(0, 0, x - off, H);
          ctx.fillStyle = `rgba(255,255,255,${.25 * (1 - s2)})`; ctx.fillRect(x + off, 0, W - x - off, H);
          ADD(); line(x, 0, x, H, `rgba(255,250,235,${1 - s2})`, 6); NORM();
        }
        ADD(); break;
      }
      case 'torii': { // 千本鳥居閃：一排鳥居由落點往外連閃
        NORM();
        for (let i = 0; i < 6; i++) {
          const q = ph(p, i * .07, i * .07 + .35); if (q <= 0 || q >= 1) continue;
          const d = 40 + i * 70 * k, tx = x + d * .8, ty = y - d * .45;
          drawToriiSpr(tx, ty + 40 * (1 + i * .25), 80 * (1 + i * .25) * k, Math.sin(q * Math.PI));
        }
        ADD(); glow(x, y, 180 * k, [255, 120, 80], 1 - ph(p, 0, .6)); break;
      }
      case 'swords': { // 金剛劍雨
        NORM();
        for (let i = 0; i < 18; i++) {
          const q = ph(p, i * .02, i * .02 + .25), a = sd(i, im.seed) * Math.PI * 2, d = (30 + sd(i, im.seed + 1) * 140) * k;
          const tx = x + Math.cos(a) * d, ty = y + Math.sin(a) * d * .5;
          if (q <= 0) continue;
          const yy = ty - (1 - easeIn(q)) * H * .8;
          ctx.globalAlpha = 1 - ph(p, .75, 1);
          sword(tx, yy, Math.PI, 1.1 * k, 1);
        }
        ctx.globalAlpha = 1;
        ADD(); if (p > .5) glow(x, y, 260 * k, [255, 230, 150], 1 - ph(p, .5, 1)); break;
      }
      case 'kekkai': { // 晴明結界：五道光柱連成五芒星，收縮後爆開
        const shrink = 1 - .85 * easeIn(ph(p, .35, .55)), R0 = (90 + 70 * k) * shrink, pts = [];
        for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / 5 + e * .002; pts.push({ x: x + Math.cos(a) * R0, y: y + Math.sin(a) * R0 * .55 }); }
        const rise = easeOut3(ph(p, 0, .3)), fade = 1 - ph(p, .55, .7);
        for (const q of pts) { line(q.x, q.y, q.x, q.y - 220 * rise, `rgba(255,220,140,${.7 * fade})`, 14); glow(q.x, q.y, 40, [255, 220, 140], fade); }
        for (let i = 0; i < 5; i++) { const a = pts[i], b = pts[(i + 2) % 5]; line(a.x, a.y, b.x, b.y, `rgba(255,250,220,${fade})`, 4); }
        if (p > .55) glow(x, y, 300 * k, [255, 235, 170], 1 - ph(p, .55, 1));
        break;
      }
      case 'lotus': { // 紅蓮綻放：花瓣張開，再化成火焰飛散
        const open = easeOutBack(ph(p, 0, .4)), fly = ph(p, .5, 1);
        NORM();
        for (let i = 0; i < 10; i++) {
          const a = i / 10 * Math.PI * 2 + e * .001, d = 30 * open + fly * 260 * k;
          const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * .55;
          ctx.save(); ctx.translate(px, py); ctx.rotate(a + Math.PI / 2); ctx.globalAlpha = 1 - fly;
          const g = ctx.createLinearGradient(0, 0, 0, -70 * k); g.addColorStop(0, '#ff3a20'); g.addColorStop(1, '#ffb0a0');
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, -36 * k * open, 18 * k, 40 * k * open, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
        ctx.globalAlpha = 1; ADD();
        glow(x, y, 120 * k, [255, 90, 40], 1 - ph(p, .3, 1));
        if (fly > 0) for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, d = fly * 300 * k; glow(x + Math.cos(a) * d, y + Math.sin(a) * d * .55, 50, [255, 120, 40], 1 - fly); }
        break;
      }
      case 'eclipse': { // 月蝕吞噬：畫面一瞬全黑，只剩落點紫光
        const dark = ph(p, .1, .3) * (1 - ph(p, .55, .8));
        NORM(); ctx.fillStyle = `rgba(0,0,0,${.82 * dark})`; ctx.fillRect(0, 0, W, H);
        const mx = W / 2, my = H * .16, mr = H * .1;
        ctx.fillStyle = `rgba(210,40,30,${1 - ph(p, .6, .9)})`; ctx.beginPath(); ctx.arc(mx, my, mr, 0, 7); ctx.fill();
        ctx.fillStyle = `rgba(0,0,0,${1 - ph(p, .6, .9)})`; ctx.beginPath(); ctx.arc(mx - mr * 2 + mr * 2 * easeInOut(ph(p, 0, .3)), my, mr, 0, 7); ctx.fill();
        ADD(); ringE(mx, my, mr * 1.08, 1, 4, `rgba(255,200,160,${dark})`);
        glow(x, y, 220 * k, [190, 110, 255], .3 + dark); break;
      }
      case 'hands': { // 鬼手破地
        NORM();
        crackLines(x, y, 8, 220 * k, im.seed, 1 - ph(p, .5, 1));
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI / 2 + (i - 2) * .45, q = easeOut3(ph(p, i * .04, .35 + i * .04)), len = 150 * k * q;
          const bx = x + Math.cos(a + Math.PI) * 60 * k, by = y + 70 * k;
          ctx.save(); ctx.translate(bx, by); ctx.rotate(a + Math.PI / 2 + (i - 2) * .15); ctx.globalAlpha = 1 - ph(p, .7, 1);
          ctx.fillStyle = '#2a0a18'; ctx.fillRect(-9 * k, -len, 18 * k, len);
          for (let f = -2; f <= 2; f++) ctx.fillRect(f * 6 * k - 2, -len - 22 * k + Math.abs(f) * 5, 4 * k, 24 * k);
          ctx.restore();
        }
        ctx.globalAlpha = 1; ADD(); glow(x, y, 160 * k, [200, 40, 120], 1 - ph(p, .2, 1)); break;
      }
      case 'sakura': { // 血櫻暴風：花瓣捲成龍捲往上沖
        NORM();
        for (let i = 0; i < 44; i++) {
          const u = (i / 44 + p * .8) % 1, a = u * Math.PI * 10 + e * .01, rr = (20 + u * 120) * k;
          const px = x + Math.cos(a) * rr, py = y - u * 320 * k + Math.sin(a) * rr * .25;
          ctx.save(); ctx.translate(px, py); ctx.rotate(a); ctx.globalAlpha = (1 - u) * (1 - ph(p, .7, 1));
          ctx.fillStyle = i % 3 ? '#d81a2a' : '#ff8aa0'; ctx.beginPath(); ctx.ellipse(0, 0, 7 * k, 4 * k, 0, 0, 7); ctx.fill();
          ctx.restore();
        }
        ctx.globalAlpha = 1; ADD(); glow(x, y, 150 * k, [255, 60, 90], 1 - ph(p, .3, 1)); break;
      }
    }
    NORM();
    // 招式小字
    if (p < .8) {
      const fs = Math.round(clamp(26 * viewFit * 1.3, 20, 34));
      ctx.globalAlpha = 1 - ph(p, .6, .8);
      ctx.font = `bold ${fs}px ${SEAL_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(8,2,2,.9)'; ctx.strokeText(IMPACT_NAME[im.kind], x, y + 60 * viewFit);
      ctx.fillStyle = im.player === BLACK ? '#ffe7a8' : '#e9d2ff'; ctx.fillText(IMPACT_NAME[im.kind], x, y + 60 * viewFit);
      ctx.globalAlpha = 1;
    }
    // 第 3 檔以上：畫面龜裂
    if (im.tier >= 3 && p < .75) {
      const cs = Math.min(W, H) * (.3 + .06 * im.tier);
      ctx.globalAlpha = .5 * (1 - ph(p, .3, .75));
      ctx.drawImage(getCrack(), x - cs / 2, y - cs / 2, cs, cs);
      ctx.globalAlpha = 1;
    }
  }

  // ---------- 盤面異象（第 7 點）：每一手都觸發一種，10 種輪替、不連續重複 ----------
  const BOARD_EVENTS = ['ripple', 'grid', 'wave', 'sigil', 'bolts', 'foxfire', 'petals', 'ink', 'pillars', 'cracks'];
  const recentEv = [];
  function startBoardEvent(row, col, player, tier) {
    if (fxQ === 0 && Math.random() < .5) return;
    let pool = BOARD_EVENTS.filter(k => !recentEv.includes(k));
    const kind = pool[(Math.random() * pool.length) | 0];
    recentEv.push(kind); if (recentEv.length > 4) recentEv.shift();
    const empties = [];
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (gameBoard.grid[r][c] === EMPTY) empties.push([r, c]);
    const picks = [];
    for (let i = 0; i < 4 && empties.length; i++) picks.push(empties.splice((Math.random() * empties.length) | 0, 1)[0]);
    fx.boardEv.push({ kind, row, col, player, tier, t0: clock() + 60, dur: kind === 'wave' ? 900 : 1100, picks, done: 0 });
    if (kind === 'petals') {
      for (const [r, c] of [[-.5, -.5], [-.5, 7.5], [7.5, -.5], [7.5, 7.5]]) {
        const q = get3DPoint(r, c, 4);
        for (let i = 0; i < Math.round(14 * QK()); i++) { const a = rand() * 6.28, sp = 2 + rand() * 5; addParticle(q.x, q.y, Math.cos(a) * sp, Math.sin(a) * sp - 3, 3, player === BLACK ? [255, 200, 215] : [215, 175, 255], 9, 255); }
      }
    }
  }
  function boardWaveLift(r, c) { // 「盤面震起」：棋子由落點往外一圈圈跳起
    let lift = 0;
    for (const ev of fx.boardEv) {
      if (ev.kind !== 'wave') continue;
      const e = clock() - ev.t0; if (e < 0) continue;
      const d = Math.hypot(r - ev.row, c - ev.col), front = e / 90;
      const x = front - d; if (x > 0 && x < 1.6) lift += Math.sin(x / 1.6 * Math.PI) * (10 + ev.tier * 4);
    }
    return lift;
  }
  function drawBoardEvents(layer) {
    const t = clock();
    for (let i = fx.boardEv.length - 1; i >= 0; i--) {
      const ev = fx.boardEv[i], e = t - ev.t0;
      if (layer === 'top' && e > ev.dur) { fx.boardEv.splice(i, 1); continue; }
      if (e < 0 || e > ev.dur) continue;
      const p = e / ev.dur, fade = 1 - ph(p, .6, 1), ac = accentRGB(ev.player);
      const floor = ['ripple', 'grid', 'sigil', 'ink', 'cracks'].includes(ev.kind);
      if ((layer === 'floor') !== floor) continue;
      ADD();
      switch (ev.kind) {
        case 'ripple': // 符文波紋
          for (let k = 0; k < 3; k++) {
            const rad = (p * 9 - k * 1.2); if (rad <= 0) continue;
            const pts = []; for (let j = 0; j < 40; j++) { const a = j / 40 * Math.PI * 2; pts.push(get3DPoint(ev.row + Math.sin(a) * rad, ev.col + Math.cos(a) * rad, 1.2)); }
            ctx.setLineDash([10, 7]); strokePoly(pts, rgbA(ac, 200 * fade), 4); ctx.setLineDash([]);
          }
          break;
        case 'grid': { // 格線流光
          const front = p * 10;
          for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
            const d = Math.max(Math.abs(r - ev.row), Math.abs(c - ev.col)), x = front - d;
            if (x > 0 && x < 1.5) strokePoly(getCellPolygon(r, c, .8), rgbA(ac, 255 * (1 - x / 1.5) * fade), 3);
          }
          break;
        }
        case 'sigil': { // 整片盤面浮現巨大五芒星／狐印
          const c0 = get3DPoint(3.5, 3.5, 1), sz = 4.6 * (.85 + .15 * easeOut3(ph(p, 0, .3))), a = p * 1.2;
          const pu = get3DPoint(3.5 + Math.sin(a) * sz, 3.5 + Math.cos(a) * sz, 1), pv = get3DPoint(3.5 + Math.cos(a) * sz, 3.5 - Math.sin(a) * sz, 1);
          ctx.globalAlpha = .75 * Math.sin(p * Math.PI);
          affineTo(ev.player === BLACK ? SPR.sigilStar : SPR.sigilFox, c0, pu.x - c0.x, pu.y - c0.y, pv.x - c0.x, pv.y - c0.y);
          ctx.globalAlpha = 1;
          break;
        }
        case 'ink': { // 墨染：墨色由落點漫開再退去
          NORM();
          const rad = 5.5 * Math.sin(p * Math.PI), pts = [];
          for (let j = 0; j < 28; j++) { const a = j / 28 * Math.PI * 2, rr = rad * (.85 + .15 * Math.sin(j * 3.7)); pts.push(get3DPoint(ev.row + Math.sin(a) * rr, ev.col + Math.cos(a) * rr, .8)); }
          fillPoly(pts, `rgba(10,4,14,${.45 * Math.sin(p * Math.PI)})`);
          strokePoly(pts, rgbA(ac, 160 * Math.sin(p * Math.PI)), 3);
          break;
        }
        case 'cracks': { // 盤面裂光
          ctx.lineCap = 'round';
          for (let k = 0; k < 7; k++) {
            let r = ev.row, c = ev.col, a = k / 7 * Math.PI * 2 + ev.t0 % 7;
            const pts = [get3DPoint(r, c, 1)], n = Math.ceil(6 * ph(p, 0, .4));
            for (let j = 0; j < n; j++) { a += (sd(k * 13 + j, ev.t0 | 0) - .5) * .9; r += Math.sin(a) * .7; c += Math.cos(a) * .7; pts.push(get3DPoint(r, c, 1)); }
            for (let j = 1; j < pts.length; j++) { lineP(pts[j - 1], pts[j], rgbA(ac, 140 * fade), 7); lineP(pts[j - 1], pts[j], `rgba(255,250,235,${fade})`, 2); }
          }
          break;
        }
        case 'bolts': // 落雷柱：空格連續落雷
          ev.picks.forEach(([r, c], j) => {
            const q = ph(e, j * 160, j * 160 + 260); if (q <= 0 || q >= 1) return;
            if (!(ev.done & (1 << j))) { ev.done |= 1 << j; SFX.skim(0, 0); flipRings.push({ row: r, col: c, t0: t, player: ev.player, max: 1.5, dur: 320, heavy: false }); }
            const g0 = get3DPoint(r, c, 1);
            bolt(g0.x + 30, g0.y - H * .5, g0.x, g0.y, j * 31 + ev.t0, 1 - q, 4);
            glow(g0.x, g0.y, 60 * lastScale, [190, 210, 255], 1 - q);
          });
          break;
        case 'foxfire': // 狐火巡盤：沿盤緣奔跑
          for (let k = 0; k < 16; k++) {
            const u = (k / 16 + p * .8) % 1, side = Math.floor(u * 4), f = (u * 4) % 1;
            const [r, c] = side === 0 ? [-.6, -.6 + f * 8.2] : side === 1 ? [-.6 + f * 8.2, 7.6] : side === 2 ? [7.6, 7.6 - f * 8.2] : [7.6 - f * 8.2, -.6];
            const q = get3DPoint(r, c, 8), fs = 34 * lastScale * .5;
            ctx.globalAlpha = fade; ctx.drawImage(SPR.foxfire, q.x - fs / 2, q.y - fs, fs, fs * 1.6);
          }
          ctx.globalAlpha = 1;
          break;
        case 'pillars': // 四隅光柱
          for (const [r, c] of [[-.4, -.4], [-.4, 7.4], [7.4, -.4], [7.4, 7.4]]) {
            const b0 = get3DPoint(r, c, 0), b1 = get3DPoint(r, c, 260 * easeOut3(ph(p, 0, .4)));
            lineP(b0, b1, rgbA(ac, 120 * fade), 26 * lastScale * .6); lineP(b0, b1, `rgba(255,250,235,${fade})`, 4);
            glow(b0.x, b0.y, 50 * lastScale * .6, ac, fade);
          }
          break;
        case 'petals': {
          const q = get3DPoint(3.5, 3.5, 2);
          glow(q.x, q.y, 300 * lastScale * .6, ev.player === BLACK ? [255, 190, 210] : [210, 170, 255], .4 * Math.sin(p * Math.PI));
          break;
        }
      }
      NORM();
    }
  }
  function drawBeamsTrails() {
    const t = clock();
    ADD();
    for (let i = fx.beams.length - 1; i >= 0; i--) { // 角色射光
      const b = fx.beams[i], p = (t - b.t0) / 360;
      if (p >= 1) { fx.beams.splice(i, 1); continue; }
      const sx = b.player === BLACK ? -10 : W + 10, sy = H * .42, ac = accentRGB(b.player);
      const q = easeOut3(Math.min(1, p * 3)), ex = sx + (b.x - sx) * q, ey = sy + (b.y - sy) * q;
      line(sx, sy, ex, ey, rgbA(ac, 140 * (1 - p)), 26 * (1 - p) + 4);
      line(sx, sy, ex, ey, `rgba(255,250,235,${1 - p})`, 4);
      glow(sx, sy, 120, ac, 1 - p);
    }
    for (let i = fx.trails.length - 1; i >= 0; i--) { // 翻子光痕：從落點拉到被翻的棋子
      const tr = fx.trails[i], p = (t - tr.t0) / 300;
      if (p >= 1) { fx.trails.splice(i, 1); continue; }
      const a = get3DPoint(tr.fr, tr.fc, 8), b = get3DPoint(tr.row, tr.col, 8);
      const m = lerpPoint(a, b, .3 + .7 * p);
      lineP(m, b, rgbA(accentRGB(tr.player), 200 * (1 - p)), 8 * (1 - p) + 2);
      glow(b.x, b.y, 40 * lastScale * .6, accentRGB(tr.player), 1 - p);
      for (let k = 0; k < 3; k++) glow(b.x + (sd(k, i + 1) - .5) * 30, b.y - p * 40 - k * 8, 8, [255, 240, 200], 1 - p);
    }
    NORM();
  }
  function drawImpacts() {
    drawBeamsTrails();
    const t = clock();
    for (let i = fx.impacts.length - 1; i >= 0; i--) {
      const im = fx.impacts[i];
      const e = t - im.t0, p = e / im.dur;
      if (p >= 1) { fx.impacts.splice(i, 1); continue; }
      const ac = accentRGB(im.player), tier = im.tier;
      if (im.kind) drawImpactKind(im, e, p);
      // 第 3 檔以上：撞擊前一瞬壓暗，再爆亮
      if (tier >= 3 && p < .25) { ctx.fillStyle = `rgba(4,2,8,${.35 * (1 - p / .25)})`; ctx.fillRect(0, 0, W, H); }
      ctx.globalCompositeOperation = 'lighter';
      // 核心爆光
      const gk = im.kind ? .55 : 1;   // 有專屬招式時，通用爆光收一點，讓招式本身看得清楚
      glow(im.x, im.y, (70 + tier * 55) * (.6 + .6 * easeOut3(Math.min(1, p * 3))), [255, 245, 220], (1 - p) * 1.1 * gk);
      glow(im.x, im.y, (120 + tier * 90) * easeOut3(Math.min(1, p * 2)), ac, (1 - p) * .9 * gk);
      // 放射速度線
      const n = Math.round((10 + tier * 8) * (fxQ === 0 ? .5 : 1) * (im.kind ? .6 : 1));
      const r0 = 30 + (200 + tier * 120) * easeOut3(p), r1 = r0 + (80 + tier * 60) * (1 - p);
      ctx.fillStyle = `rgba(${ac[0]},${ac[1]},${ac[2]},${.75 * (1 - p)})`;
      ctx.beginPath();
      for (let k = 0; k < n; k++) {
        const a = hash2(k, im.t0 | 0, 31) * Math.PI * 2, w = .02 + hash2(k, 7, 31) * .025;
        const rr = r1 * (.7 + .5 * hash2(k, 3, 31));
        ctx.moveTo(im.x + Math.cos(a - w) * r0, im.y + Math.sin(a - w) * r0 * .7);
        ctx.lineTo(im.x + Math.cos(a) * rr, im.y + Math.sin(a) * rr * .7);
        ctx.lineTo(im.x + Math.cos(a + w) * r0, im.y + Math.sin(a + w) * r0 * .7);
      }
      ctx.fill();
      // 螢幕空間衝擊環
      const rr = (60 + tier * 110) * easeOut3(p);
      strokeEllipse(im.x - rr, im.y - rr * .62, rr * 2, rr * 1.24, `rgba(255,250,235,${(1 - p) * .9})`, 2 + tier * 1.5);
      ctx.globalCompositeOperation = 'source-over';
      // 第 2 檔以上：毛筆大字蓋印
      if (tier >= 2) {
        const sc = e < 90 ? 2.6 - 1.6 * easeOut3(e / 90) : 1 + .05 * (e - 90) / im.dur;
        const fs = Math.round((46 + tier * 18) * clamp(viewFit * 1.3, .8, 1.5));
        ctx.save(); ctx.translate(im.x, im.y - fs * .9); ctx.scale(sc, sc); ctx.rotate(-.08);
        ctx.globalAlpha = p < .7 ? 1 : 1 - (p - .7) / .3;
        ctx.font = `bold ${fs}px ${SEAL_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round'; ctx.lineWidth = fs * .16; ctx.strokeStyle = 'rgba(10,4,4,.92)'; ctx.strokeText(im.ch, 0, 0);
        ctx.fillStyle = im.player === BLACK ? '#ffd772' : '#e2c2ff'; ctx.fillText(im.ch, 0, 0);
        ctx.restore(); ctx.globalAlpha = 1;
      }
    }
  }
  // 重影（撞擊瞬間畫面左右錯開兩格）：只在第 2 檔以上撞擊的前 70ms，用整張畫布複製兩次
  function drawDoubleVision() {
    if (fxQ === 0) return;
    const t = clock();
    let best = null;
    for (const im of fx.impacts) if (im.tier >= 2 && t - im.t0 < 70) best = im;
    if (!best) return;
    const off = (4 + best.tier * 2) * dpr;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = .28; ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(canvas, -off, 0); ctx.drawImage(canvas, off, 0);
    ctx.restore();
  }
  // 符印（畫在盤面上方、真實透視、會旋轉）
  // ============================================================
  //  v9 落子召喚：九種輪流（洗牌袋，九種都出過才重洗），雙方各自配色
  //  0 五芒星／狐印（原版）1 八卦陣 2 雷龍盤旋 3 鳥居顯現 4 蓮華綻放 5 隕石天墜 6 三重法輪 7 黑洞吞噬 8 劍陣天降
  // ============================================================
  const SPAWN_KINDS = 9, SPAWN_NAME = ['', '八卦陣', '雷龍盤旋', '鳥居顯現', '蓮華綻放', '隕石天墜', '三重法輪', '黑洞吞噬', '劍陣天降'];
  const spawnBag = { [BLACK]: [], [WHITE]: [] };
  function nextSpawnKind(player) {
    const bag = spawnBag[player];
    if (!bag.length) { for (let i = 0; i < SPAWN_KINDS; i++) bag.push(i); for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; } }
    return bag.pop();
  }
  const TRIGRAM = [[1, 1, 1], [0, 1, 1], [1, 0, 1], [0, 0, 1], [1, 1, 0], [0, 1, 0], [1, 0, 0], [0, 0, 0]];
  function ringPts(row, col, r, z, n, rot) { const a = []; for (let i = 0; i <= n; i++) { const t = rot + i / n * Math.PI * 2; a.push(get3DPoint(row + Math.sin(t) * r, col + Math.cos(t) * r, z)); } return a; }
  function polyStroke(pts, color, w) { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); }
  function drawSpawnKind(kind, e, row, col, player) {
    const ac = accentRGB(player), hot = player === BLACK ? [255, 210, 120] : [150, 240, 255];
    const q = clamp(e / SPAWN_CONDENSE, 0, 1), ls = clamp(lastScale, .8, 3);
    const grow = easeOutBack(clamp(e / (SPAWN_DRAW * .7), 0, 1)), shrink = easeInOut(clamp((e - SPAWN_DRAW) / (SPAWN_CONDENSE - SPAWN_DRAW), 0, 1)), S = grow * (1 - .82 * shrink);
    const c0 = get3DPoint(row, col, 2);
    ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    if (kind === 1) { // 八卦陣：八個卦象繞太極旋轉、往中心收
      const R = 2.1 * S, rot = e * .005, z = 3;
      polyStroke(ringPts(row, col, R * 1.12, z, 48, 0), rgbA(ac, 200), 3 * ls); polyStroke(ringPts(row, col, R * .55, z, 40, 0), rgbA(hot, 220), 2 * ls);
      for (let k = 0; k < 8; k++) {
        const a = rot + k / 8 * Math.PI * 2, tr = TRIGRAM[k];
        for (let j = 0; j < 3; j++) {
          const rr = R * (.72 + j * .12), w = .22 * R;
          const ca = Math.cos(a), sa = Math.sin(a), px = -ca, py = sa;   // 切線方向
          const p0 = [row + sa * rr + px * w, col + ca * rr + py * w], p1 = [row + sa * rr - px * w, col + ca * rr - py * w];
          const A = get3DPoint(p0[0], p0[1], z), B = get3DPoint(p1[0], p1[1], z);
          if (tr[j]) lineP(A, B, rgbA(hot, 255), 3.2 * ls);
          else { lineP(A, lerpPoint(A, B, .4), rgbA(hot, 255), 3.2 * ls); lineP(lerpPoint(A, B, .6), B, rgbA(hot, 255), 3.2 * ls); }
        }
      }
      glow(c0.x, c0.y, 60 * ls * (1 - q * .5), hot, .9);
    } else if (kind === 2) { // 雷龍盤旋：螺旋閃電由天而降，龍頭發光
      const head = easeInOut(q), N = 60;
      ctx.beginPath();
      for (let i = 0; i <= N * head; i++) {
        const t = i / N, a = t * Math.PI * 7, r = 1.9 * (1 - t) + .05, z = 280 * (1 - t) + 10;
        const p = get3DPoint(row + Math.sin(a) * r, col + Math.cos(a) * r, z);
        const j = (hash2(i, e >> 5, 7) - .5) * 8 * ls;
        i ? ctx.lineTo(p.x + j, p.y + j * .5) : ctx.moveTo(p.x, p.y);
      }
      ctx.strokeStyle = rgbA(ac, 170); ctx.lineWidth = 9 * ls; ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 2.4 * ls; ctx.stroke();
      const t = head, a = t * Math.PI * 7, r = 1.9 * (1 - t) + .05, hp = get3DPoint(row + Math.sin(a) * r, col + Math.cos(a) * r, 280 * (1 - t) + 10);
      glow(hp.x, hp.y, 70 * ls, hot, 1); glow(hp.x, hp.y, 26 * ls, [255, 255, 255], 1);
      if (e > SPAWN_DRAW && (e >> 4) % 2) for (let k = 0; k < 3; k++) { const top = get3DPoint(row + (hash2(k, e >> 4, 3) - .5) * 2, col + (hash2(e >> 4, k, 5) - .5) * 2, 220); lineP(top, c0, rgbA([200, 220, 255], 200), 2 * ls); }
    } else if (kind === 3) { // 鳥居顯現：朱紅鳥居由地面長出，光球從門中穿過
      const g = easeOut3(clamp(q * 1.6, 0, 1)), H2 = 150 * g;
      const L0 = get3DPoint(row, col - .75, 0), L1 = get3DPoint(row, col - .75, H2), R0 = get3DPoint(row, col + .75, 0), R1 = get3DPoint(row, col + .75, H2);
      const B0 = get3DPoint(row, col - 1.05, H2 + 8), B1 = get3DPoint(row, col + 1.05, H2 + 8), K0 = get3DPoint(row, col - .9, H2 - 16), K1 = get3DPoint(row, col + .9, H2 - 16);
      ctx.globalCompositeOperation = 'source-over';
      lineP(L0, L1, '#c8281c', 9 * ls); lineP(R0, R1, '#c8281c', 9 * ls); lineP(K0, K1, '#c8281c', 6 * ls); lineP(B0, B1, '#1a0e0a', 8 * ls); lineP(B0, B1, '#e0432c', 4 * ls);
      ctx.globalCompositeOperation = 'lighter';
      lineP(L0, L1, rgbA(hot, 120), 3 * ls); lineP(R0, R1, rgbA(hot, 120), 3 * ls);
      const orb = get3DPoint(row, col, H2 * (1 - easeInOut(clamp((e - SPAWN_DRAW) / (SPAWN_CONDENSE - SPAWN_DRAW), 0, 1))) + 30);
      glow(orb.x, orb.y, 70 * ls, ac, 1); glow(orb.x, orb.y, 22 * ls, [255, 255, 255], 1);
    } else if (kind === 4) { // 蓮華綻放：八片花瓣張開再合攏成棋子
      const open = 1.9 * S;
      for (let k = 0; k < 8; k++) {
        const a = k / 8 * Math.PI * 2 + e * .0012, L = 1.6 * open, W2 = .5 * open, z = 4 + k % 2 * 3;
        const tip = get3DPoint(row + Math.sin(a) * L, col + Math.cos(a) * L, z + 20 * open);
        const l = get3DPoint(row + Math.sin(a - .35) * W2 * 1.4, col + Math.cos(a - .35) * W2 * 1.4, z), r = get3DPoint(row + Math.sin(a + .35) * W2 * 1.4, col + Math.cos(a + .35) * W2 * 1.4, z);
        ctx.beginPath(); ctx.moveTo(c0.x, c0.y); ctx.quadraticCurveTo(l.x, l.y, tip.x, tip.y); ctx.quadraticCurveTo(r.x, r.y, c0.x, c0.y);
        const gr = ctx.createLinearGradient(c0.x, c0.y, tip.x, tip.y); gr.addColorStop(0, rgbA(hot, 230)); gr.addColorStop(1, player === BLACK ? 'rgba(255,60,90,.75)' : 'rgba(150,110,255,.75)');
        ctx.fillStyle = gr; ctx.fill();
      }
      glow(c0.x, c0.y, 50 * ls, [255, 255, 240], .9);
    } else if (kind === 5) { // 隕石天墜：斜斜從天上砸下，拖著火尾
      const k = easeIn3(q), sx = row - 4, sy = col - 5, z0 = 420;
      const p = get3DPoint(row + (sx - row) * (1 - k), col + (sy - col) * (1 - k), z0 * (1 - k) + 10);
      for (let i = 1; i <= 14; i++) { const kk = Math.max(0, k - i * .025), tp = get3DPoint(row + (sx - row) * (1 - kk), col + (sy - col) * (1 - kk), z0 * (1 - kk) + 10); glow(tp.x, tp.y, (40 - i * 2) * ls, i < 5 ? [255, 220, 150] : ac, (1 - i / 15) * .9); }
      glow(p.x, p.y, 60 * ls, [255, 240, 200], 1); glow(p.x, p.y, 120 * ls, [255, 90, 30], .6);
      const tgt = get3DPoint(row, col, 1); polyStroke(ringPts(row, col, .9 - q * .5, 1, 32, 0), rgbA(ac, 200 * q), 2.5 * ls); glow(tgt.x, tgt.y, 40 * ls, ac, q);
    } else if (kind === 6) { // 三重法輪：上中下三層符文環反向旋轉、往下壓縮
      for (let k = 0; k < 3; k++) {
        const z = (25 + k * 45) * (1 - shrink * .85), r = (2.1 - k * .45) * S, rot = e * .004 * (k % 2 ? -1 : 1) * (1 + k * .4);
        polyStroke(ringPts(row, col, r, z, 48, 0), rgbA(k === 1 ? hot : ac, 220), 3 * ls);
        const pts = ringPts(row, col, r * .86, z, 12, rot);
        for (let i = 0; i < 12; i++) { const a = pts[i], b = lerpPoint(pts[i], pts[i + 1], .45); lineP(a, b, rgbA(hot, 255), 4 * ls); }
      }
      glow(c0.x, c0.y, 50 * ls, hot, .8);
    } else if (kind === 7) { // 黑洞吞噬：黑色漩渦＋發光吸積環，粒子螺旋被吸入
      const R = 1.8 * S;
      ctx.globalCompositeOperation = 'source-over';
      const p0 = get3DPoint(row, col, 3), rx = R * CELL_SIZE * lastScale;
      const bg = ctx.createRadialGradient(p0.x, p0.y, 0, p0.x, p0.y, rx); bg.addColorStop(0, 'rgba(0,0,0,.95)'); bg.addColorStop(.7, 'rgba(10,0,20,.85)'); bg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.ellipse(p0.x, p0.y, rx, rx * cosB, 0, 0, 7); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      polyStroke(ringPts(row, col, R * .78, 3, 48, 0), rgbA(hot, 255), 4 * ls); polyStroke(ringPts(row, col, R * .9, 3, 48, 0), rgbA(ac, 160), 7 * ls);
      for (let i = 0; i < 18; i++) { const a = i / 18 * 7 + e * .01 * (1 + i % 3), d = R * (1.6 - ((e * .0015 + i * .07) % 1) * 1.4); const p = get3DPoint(row + Math.sin(a) * d, col + Math.cos(a) * d, 6); glow(p.x, p.y, 9 * ls, i % 2 ? hot : ac, .9); }
    } else if (kind === 8) { // 劍陣天降：六把靈劍繞圈，最後同時刺入落點
      const dive = easeIn3(clamp((e - SPAWN_DRAW) / (SPAWN_CONDENSE - SPAWN_DRAW), 0, 1));
      for (let k = 0; k < 6; k++) {
        const a = k / 6 * Math.PI * 2 + e * .006, r = 1.7 * grow * (1 - dive), z = 130 * (1 - dive) + 6;
        const tip = get3DPoint(row + Math.sin(a) * r * .6, col + Math.cos(a) * r * .6, z - 50 * (1 - dive) - 4), hilt = get3DPoint(row + Math.sin(a) * r, col + Math.cos(a) * r, z + 40);
        lineP(hilt, tip, rgbA(ac, 150), 8 * ls); lineP(hilt, tip, 'rgba(255,255,255,.95)', 2.4 * ls);
        const gd = lerpPoint(hilt, tip, .18); glow(gd.x, gd.y, 12 * ls, hot, 1);
      }
      if (dive > .9) glow(c0.x, c0.y, 90 * ls, [255, 255, 240], 1);
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.lineCap = 'butt';
  }
  function drawSpawn() {
    if (!spawn) return;
    const e = spawn.fixE != null ? spawn.fixE : clock() - spawn.t0;
    if (e >= SPAWN_LAND) return;
    if (spawn.kind && e < SPAWN_CONDENSE + 20) { // v9 新召喚
      drawSpawnKind(spawn.kind, e, spawn.row, spawn.col, spawn.player);
      const c = get3DPoint(spawn.row, spawn.col, 20), qq = clamp((e - SPAWN_CONDENSE + 30) / 100, 0, 1);
      if (e < 400 && fxQ > 0) text(SPAWN_NAME[spawn.kind], c.x, c.y - 90 * clamp(lastScale, .7, 2), 16, spawn.player === BLACK ? '#ffe2a8' : '#c8f4ff', 'center', 'middle', SEAL_FONT);
      if (e > SPAWN_CONDENSE - 30) { ctx.globalCompositeOperation = 'lighter'; glow(c.x, c.y, 90 * lastScale * (1 - qq * .5), [255, 255, 240], Math.sin(qq * Math.PI)); ctx.globalCompositeOperation = 'source-over'; }
      return;
    }
    if (spawn.kind) return;
    const { row, col, player } = spawn;
    const star = player === BLACK, ac = accentRGB(player);
    const z = 46 - 30 * clamp((e - SPAWN_DRAW) / (SPAWN_CONDENSE - SPAWN_DRAW), 0, 1);
    const spin = e < SPAWN_DRAW ? e * .002 : .44 + Math.pow((e - SPAWN_DRAW) / 180, 2) * 6;
    const size = e < SPAWN_DRAW ? .5 + 1.1 * easeOutBack(e / SPAWN_DRAW) : 1.6 - 1.15 * easeInOut(clamp((e - SPAWN_DRAW) / (SPAWN_CONDENSE - SPAWN_DRAW), 0, 1));
    if (e < SPAWN_CONDENSE + 20) {
      const c = get3DPoint(row, col, z);
      const pu = get3DPoint(row + Math.sin(spin) * size, col + Math.cos(spin) * size, z);
      const pv = get3DPoint(row + Math.cos(spin) * size, col - Math.sin(spin) * size, z);
      // 光柱
      const base = get3DPoint(row, col, 1);
      ctx.globalCompositeOperation = 'lighter';
      lineP(base, c, rgbA(ac, 90), 26 * lastScale);
      ctx.globalAlpha = e < 80 ? e / 80 : 1;
      if (star && e < SPAWN_DRAW) { // 朔夜：五芒星一筆一筆描出來
        const pts = [];
        for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + i * 4 * Math.PI / 5 + spin; pts.push(get3DPoint(row + Math.sin(a) * size * .7, col + Math.cos(a) * size * .7, z)); }
        const done = clamp(e / (SPAWN_DRAW * .85), 0, 1) * 5;
        for (let i = 0; i < 5; i++) {
          const f = clamp(done - i, 0, 1); if (f <= 0) break;
          const q = lerpPoint(pts[i], pts[i + 1], f);
          lineP(pts[i], q, rgbA(ac, 160), 9); lineP(pts[i], q, 'rgba(255,252,235,1)', 3);
          if (f < 1) glow(q.x, q.y, 26, [255, 240, 200], 1);
        }
        ctx.globalAlpha = clamp(e / SPAWN_DRAW, 0, 1) * .8;
      }
      affineTo(star ? SPR.sigilStar : SPR.sigilFox, c, pu.x - c.x, pu.y - c.y, pv.x - c.x, pv.y - c.y);
      ctx.globalAlpha = 1;
      // 玉藻前：狐火由外繞圈往內收
      if (!star) for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2 + e * .008, d = size * (1.4 - clamp(e / SPAWN_CONDENSE, 0, 1));
        const q = get3DPoint(row + Math.sin(a) * d, col + Math.cos(a) * d, z + 10);
        const fs = 26 * lastScale * .5;
        ctx.drawImage(SPR.foxfire, q.x - fs / 2, q.y - fs * .75, fs, fs * 1.5);
      }
      // 光往中心吸
      if (e > SPAWN_DRAW && fxQ > 0) {
        const q = (e - SPAWN_DRAW) / (SPAWN_CONDENSE - SPAWN_DRAW);
        for (let i = 0; i < 14; i++) {
          const a = i / 14 * Math.PI * 2 + i, d = (1 - q) * (90 + (i % 3) * 40) * lastScale * .6;
          glow(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d * .6, 10, ac, q);
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    // 白閃壓縮
    if (e > SPAWN_CONDENSE - 30) {
      const q = clamp((e - SPAWN_CONDENSE + 30) / 100, 0, 1);
      const c = get3DPoint(row, col, 20);
      ctx.globalCompositeOperation = 'lighter';
      glow(c.x, c.y, 90 * lastScale * (1 - q * .5), [255, 255, 240], Math.sin(q * Math.PI));
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  async function playVFXAsync(row, col, score, flipped, player) {
    const version = turnSerial;
    isAnimating = true;
    const move = recordMove(row, col, score, flipped, player);
    pieceBasis[row][col] = restBasis(player);
    // ① 符印 → 壓縮成棋子
    const S0 = clock();
    spawn = { row, col, player, t0: S0, kind: nextSpawnKind(player) };
    SFX.sigil(0, player); SFX.spawnKind(0, spawn.kind);
    SFX.condense(SPAWN_DRAW - 20);
    let silenced = false;
    for (;;) {
      if (version !== turnSerial || closing) { spawn = null; return; }
      const e = clock() - S0;
      if (e >= SPAWN_LAND) break;
      if (!silenced && e > SPAWN_CONDENSE - 90) { silenced = true; duckBgm(.25); SFX.inhale(Math.max(0, SPAWN_LAND - e - 150), .5); }   // 重擊前一瞬間把音樂抽掉，再爆出來
      pieceLift[row][col] = e < SPAWN_CONDENSE ? 0 : 80 * (1 - Math.pow((e - SPAWN_CONDENSE) / (SPAWN_LAND - SPAWN_CONDENSE), 2));
      await sleep(16);
    }
    spawn = null; pieceLift[row][col] = 0;
    // ② 落子撞擊
    const isFinal = triggerMoveFx(row, col, score, flipped, player, move);
    const slow = isFinal ? 3 : 1;
    move.slow = slow; move.started = clock();
    const tier = isFinal ? 4 : impactTier(score);
    moveImpact(row, col, player, score, tier);
    const center = get3DPoint(row, col, 0);
    floatingTexts.push({ x: center.x, y: center.y - 70, life: 150, born: clock(), score, player });
    await sleep([0, 50, 65, 80, 95][tier] + 5);          // 等頓幀結束再開始翻（音畫才會對齊）
    if (version !== turnSerial || closing) return;
    // ③ 骨牌翻轉
    const T0 = clock();
    const total = scheduleFlips(row, col, flipped, player, score, T0, slow);
    for (;;) {
      if (version !== turnSerial || closing) return;
      if ((clock() - T0) / slow >= total) break;
      await sleep(16);
    }
    for (const p of flipped) {
      const a = flipAnim[p.row][p.col];
      if (a) pieceBasis[p.row][p.col] = a.b1;
      flipAnim[p.row][p.col] = null; pieceLift[p.row][p.col] = 0;
    }
    // ④ 大奧義：棋盤總子數每跨 6 的倍數一次；最後一手直接接終極奧義
    const placed = moveHistory.length;
    if (isFinal || placed % 6 === 0) {
      startOugi(row, col, player, isFinal);
      while (ougiActive() && version === turnSerial && !closing) await sleep(30);
      if (version !== turnSerial || closing) return;
    }
    isAnimating = false;
  }

  // 粒子：0＝火星、1＝火焰、2＝煙、3＝符紙碎片。總數有上限（依特效強度），超過就丟掉最舊的
  function addParticle(x, y, vx, vy, kind, color, size, life) {
    const cap = Math.round(700 * QK());
    if (particles.length >= cap) particles.splice(0, particles.length - cap + 1);
    particles.push({ x, y, vx, vy, kind, color, size, life, rot: rand() * 6.28, vr: (rand() - .5) * .5 });
  }
  function burst(x, y, player, score, tier = 1) {
    const count = Math.round((24 + tier * 26 + Math.min(score, 10) * 5) * QK());
    for (let i = 0; i < count; i++) {
      const angle = rand() * Math.PI * 2;
      const speed = 2 + rand() * (7 + tier * 3);
      const kind = i % 7 === 0 ? 2 : i % 4 === 0 ? 3 : (i % 3 === 0 && tier >= 2 ? 1 : 0);
      const color = kind === 2 ? [140, 130, 160] : kind === 3 ? (rand() < .5 ? [242, 220, 138] : [255, 245, 225]) : (i % 3 === 0 ? [255, 120, 60] : accentRGB(player));
      addParticle(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed - (kind === 3 ? 3 : 0),
        kind, color, kind === 2 ? 16 : kind === 3 ? 10 : kind === 1 ? 12 : 5, kind === 2 ? 150 : 255);
    }
    shockwaves.push({ x, y, radius: 10, speed: 7 + tier * 3, life: 230, w: 4 + tier * 2 });
    shockwaves.push({ x, y, radius: 2, speed: 4 + tier * 2, life: 190, w: 3 });
  }

  async function checkTurnAndPlay(version) {
    if (version !== turnSerial || gameEnded || closing) return;
    if (!gameBoard.hasValidMoves(currentPlayer)) {
      const opponent = currentPlayer === BLACK ? WHITE : BLACK;
      if (!gameBoard.hasValidMoves(opponent)) { gameOver(); return; }
      SFX.warning(0);
      passedPlayer = currentPlayer;
      turnCountdownStarted = -10000;
      // 對應原版 MessageBox：按「確定」後才換手
      await showDialog(currentPlayer === BLACK ?
        '朔夜沒有可以落子的位置，換玉藻前繼續。' : '玉藻前沒有可以落子的位置，換朔夜繼續。');
      if (version !== turnSerial || closing) return;
      passStarted = clock();
      currentPlayer = opponent;
      updateStatusLabel();
      checkTurnAndPlay(version);
      return;
    }
    if (currentPlayer === WHITE) await computerPlayAsync(version);
  }

  async function computerPlayAsync(version) {
    if (version !== turnSerial || gameEnded || closing) return;
    const snapshot = gameBoard.clone();
    aiBusy = true;
    let result;
    try {
      const search = (preparedAi && preparedVersion === version) ? preparedAi : searchComputerAsync(snapshot);
      preparedAi = null; preparedVersion = -1;
      result = await search;
    } finally {
      if (version === turnSerial) aiBusy = false;
    }
    if (result && result.cancelled) return;
    if (version !== turnSerial || closing || gameEnded || currentPlayer !== WHITE) return;
    let best = (result && result.move >= 0) ? { row: result.move >> 3, col: result.move & 7 } : { row: -1, col: -1 };
    if (best.row < 0 || gameBoard.getFlipCount(best.row, best.col, WHITE) <= 0) best = firstLegalMove(gameBoard, WHITE);
    if (best.row < 0) { checkTurnAndPlay(version); return; }
    while (ougiActive() && version === turnSerial && !closing) await sleep(30); // 等奧義播完再落子
    if (version !== turnSerial || closing) return;
    // AI 鎖定：掃描準星停在要下的格子上
    const from = fx.scan && fx.scan.r !== undefined ? fx.scan : { r: best.row, c: best.col };
    fx.lock = { row: best.row, col: best.col, fr: from.r, fc: from.c, t0: clock(), dur: 340 };
    fx.eyes = { t0: clock() };   // 狐眼在夜空睜開
    fx.scan = null;
    SFX.lock(0);
    await sleep(perfLite ? 220 : 380);
    if (version !== turnSerial || closing || gameEnded || currentPlayer !== WHITE) return;
    const score = gameBoard.getFlipCount(best.row, best.col, WHITE);
    const flipped = gameBoard.makeMove(best.row, best.col, WHITE);
    updateStatusLabel();
    await playVFXAsync(best.row, best.col, score, flipped, WHITE);
    if (version !== turnSerial || closing) return;
    currentPlayer = BLACK;
    updateStatusLabel();
    SFX.turn(0, false);
    checkTurnAndPlay(version);
  }

  function prepareComputerMove(version) {
    if (!gameBoard.hasValidMoves(WHITE)) return;
    preparedVersion = version;
    preparedAi = searchComputerAsync(gameBoard.clone());
  }

  function gameOver() {
    if (gameEnded) return;
    gameEnded = true;
    endingFrames = 0;
    resultVisible = false;
    updateStatusLabel();
    stopBgm();
    const s = gameBoard.getScore();
    losingPlayer = s.black === s.white ? EMPTY : s.black < s.white ? BLACK : WHITE;
    startJudge(); // v8：百鬼審判結算畫面
  }

  // 數子結束後的終局演出（原本的碎裂 + 新增天象與招式橫幅）
  function startEndingShow() {
    if (!gameEnded) return;
    const s = gameBoard.getScore();
    SFX.stinger(0, losingPlayer === BLACK ? 'lose' : losingPlayer === WHITE ? 'win' : 'draw');
    isShattering = losingPlayer !== EMPTY;
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++)
        if (gameBoard.grid[r][c] === losingPlayer && isShattering) shatterDelay[r][c] = 1 + (r + c) * 3;
    const center = get3DPoint(3.5, 3.5, 0);
    burst(center.x, center.y, WHITE, 7);
    const winner = losingPlayer === BLACK ? WHITE : losingPlayer === WHITE ? BLACK : EMPTY;
    fx.sky = { winner, t0: clock() };
    if (winner !== EMPTY) { Actor.act(actorOf(winner), 'win', 5000); Actor.act(actorOf(3 - winner), 'lose', 5000); }
    if (winner === WHITE) { showBanner('百鬼永夜', '玉藻前大勝 ' + (s.white - s.black) + ' 子', WHITE, true); Voice.say('tamamo', LINES.winFox, true); }
    else if (winner === BLACK) { showBanner('破曉', '朔夜獲勝', BLACK, true); Voice.say('sakuya', LINES.winSky, true); }
    else { showBanner('平分秋色', '和局', WHITE, true); Voice.say('tamamo', LINES.drawFox, true); }
  }

  // 重新開始：繪卷回捲 — 依下過的順序倒著快速翻回去（像時光倒流），再由中央四子重新落印
  let rewind = null;
  async function restartGame() {
    if (restarting || closing) return;
    if (introFrames > 0) { if (introElapsed() >= 0) skipIntro(); return; }
    restarting = true;
    resultVisible = false;
    turnSerial++;
    cancelSearches();
    hideDialog();
    isAnimating = true;
    hoverRow = hoverCol = -1;
    recordMouseActivity();
    btnRestart.disabled = true;
    fx.banners.length = 0; fx.sky = null; fx.scroll = null; fx.endCount = null; fx.stamps.length = 0; fx.jump = null; fx.judge = null; jumpCount = 0; jumpLastMove = -99; hideJudgeButtons();
    isShattering = false; shatterPieces.length = 0;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { shatterDelay[r][c] = -1; flipAnim[r][c] = null; }
    Story.cancel();
    ougi = null;
    Voice.say('sakuya', LINES.restartSky, true);
    SFX.implode(0);
    duckBgm(.4);
    const moves = moveHistory.slice().reverse();
    const n = moves.length;
    if (n > 0) {
      const interval = clamp(1500 / n, 18, 80);
      const slowQ = .32;
      const T0 = clock();
      rewind = { t0: T0, dur: n * interval + FLIP_END * slowQ };
      let idx = 0;
      const active = [];
      for (;;) {
        const t = clock();
        while (idx < n && t >= T0 + idx * interval) {
          const m = moves[idx];
          for (let r = 0; r < 8; r++)
            for (let c = 0; c < 8; c++) {
              const before = m.before[r][c], after = m.after[r][c];
              if (before === after) continue;
              if (before === EMPTY) fx.vanish.push({ row: r, col: c, owner: after, t0: t });
              else {
                const axis = [0, 1, 0];
                const prev = flipAnim[r][c];
                const b0 = prev ? prev.b1 : (pieceBasis[r][c] || restBasis(after));
                if (!prev) active.push([r, c]);
                flipAnim[r][c] = { start: t, slow: slowQ, from: after, to: before, ox: r, oc: c, last: false, big: false, axis, b0, b1: rotBasis(b0, axis, Math.PI) };
              }
            }
          gameBoard.grid = m.before.map(row => row.slice());
          if (idx % 2 === 0) SFX.clack(0, .35);
          idx++;
        }
        for (let i = active.length - 1; i >= 0; i--) {
          const [r, c] = active[i], a = flipAnim[r][c];
          if (!a) { active.splice(i, 1); continue; }
          if ((t - a.start) / a.slow >= FLIP_END) { pieceBasis[r][c] = a.b1; flipAnim[r][c] = null; active.splice(i, 1); }
        }
        if (idx >= n && active.length === 0) break;
        await sleep(16);
        if (closing) return;
      }
      rewind = null;
    }
    initGame();
    startBgm();
    isAnimating = true;
    restarting = true;
    // 中央四子重新落印
    const drops = [[3, 3, 0], [4, 4, 140], [3, 4, 280], [4, 3, 420]];
    for (const [r, c] of drops) pieceLift[r][c] = 220;
    const T1 = clock();
    const landed = new Set();
    for (;;) {
      const e = clock() - T1;
      for (const [r, c, d] of drops) {
        const q = clamp((e - d) / 240, 0, 1);
        pieceLift[r][c] = 220 * (1 - q * q);
        if (q >= 1 && !landed.has(r * 8 + c)) {
          landed.add(r * 8 + c);
          SFX.impact(0, (c - 3.5) * .3, .9);
          flipRings.push({ row: r, col: c, t0: clock(), player: gameBoard.grid[r][c], max: 1.8, dur: 420, heavy: false });
          shakeFrames = Math.max(shakeFrames, 2);
        }
      }
      if (e >= 820) break;
      await sleep(16);
      if (closing) return;
    }
    for (const [r, c] of drops) pieceLift[r][c] = 0;
    restarting = false;
    isAnimating = false;
    beginTurnCountdown();
    btnRestart.disabled = false;
  }
  // 回捲時的畫面：和紙色調＋從右往左掃過的卷軸
  function drawRewindOverlay() {
    if (!rewind) return;
    const p = clamp((clock() - rewind.t0) / Math.max(1, rewind.dur), 0, 1);
    ctx.save(); ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = 'rgba(232,206,160,.45)'; ctx.fillRect(0, 0, W, H);
    ctx.restore();
    const x = W + 20 - (W + 40) * p;
    const g = ctx.createLinearGradient(x - 16, 0, x + 16, 0);
    g.addColorStop(0, '#3a1a0a'); g.addColorStop(.5, '#a8682e'); g.addColorStop(1, '#3a1a0a');
    ctx.fillStyle = g; ctx.fillRect(x - 16, 0, 32, H);
    ctx.globalAlpha = .22; ctx.drawImage(SPR.washi, x + 16, 0, W - x, H); ctx.globalAlpha = 1;
    text('繪卷回捲', W / 2, 46, 30, '#2a1408', 'center', 'middle', SEAL_FONT);
  }

  function exitGame() {
    if (closing) return;
    closing = true;
    turnSerial++;
    cancelSearches();
    if (worker) { worker.terminate(); worker = null; }
    stopBgm();
    SFX.stop();
    Story.cancel();
    Voice.cancel();
    hideDialog();
    btnRestart.disabled = btnExit.disabled = true;
    // 瀏覽器只允許關閉由程式開啟的分頁；關不掉就顯示結束畫面
    try { window.close(); } catch (e) { }
    setTimeout(() => { exitScreen.hidden = false; }, 150);
  }

  function skipIntro() {
    Story.cancel();
    introFrames = 0;
    introPhase = 'done';
    boardScale = 1; riseOff = 0; introYaw = 0; introZoom = 1;
    if (!restarting) isAnimating = false;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) pieceLift[r][c] = 0;
    if (!restarting && !gameEnded) beginTurnCountdown();
    recordMouseActivity();
  }

  let lastCountIdx = -1;
  function beginTurnCountdown() { turnCountdownStarted = clock(); lastCountIdx = -1; clapIdx = 0; }
  function turnCountdownActive() {
    const elapsed = clock() - turnCountdownStarted;
    return !gameEnded && !restarting && introFrames === 0 && elapsed >= 0 && elapsed < TURN_COUNTDOWN_MS;
  }

  const flipProgress = (distance, elapsed) => clamp((elapsed - 30 - distance * 5) / 135, 0, 1);

  function recordMove(row, col, count, flipped, player) {
    const after = gameBoard.grid.map(r => r.slice());
    const before = gameBoard.grid.map(r => r.slice());
    const move = { row, col, count, player, started: clock(), flipped: flipped.slice(), before, after, ends: [] };
    before[row][col] = EMPTY;
    for (const cell of flipped)
      if (cell.row !== row || cell.col !== col) before[cell.row][cell.col] = 3 - player;
    const dr = [-1, -1, 0, 1, 1, 1, 0, -1], dc = [0, 1, 1, 1, 0, -1, -1, -1];
    for (let d = 0; d < 8; d++) {
      let r = row + dr[d], c = col + dc[d], length = 0;
      while (r >= 0 && r < 8 && c >= 0 && c < 8 && before[r][c] === 3 - player) { length++; r += dr[d]; c += dc[d]; }
      if (length > 0 && r >= 0 && r < 8 && c >= 0 && c < 8 && before[r][c] === player) move.ends.push({ row: r, col: c });
    }
    moveHistory.push(move);
    maximumCombo = Math.max(maximumCombo, count);
    const s = gameBoard.getScore();
    const leader = Math.sign(s.black - s.white);
    if (leader !== 0) {
      if (lastLeader !== 0 && lastLeader !== leader) { leadChanged = clock(); move.leadChange = true; }
      lastLeader = leader;
    }
    return move;
  }

  // 跳過回合提示視窗（取代 MessageBox）
  let dialogResolve = null;
  function showDialog(msg) {
    dialogMsg.textContent = msg;
    dialog.hidden = false;
    dialogOk.focus();
    return new Promise(res => { dialogResolve = res; });
  }
  function hideDialog() {
    if (dialog.hidden) return;
    dialog.hidden = true;
    const r = dialogResolve; dialogResolve = null;
    if (r) r();
  }
  dialogOk.addEventListener('click', hideDialog);

  // ============================================================
  //  計時器（對應 VfxTimer_Tick，每 25ms 一次）
  // ============================================================
  function approachScore(v, target) {
    const next = v + (target - v) * .22;
    return Math.abs(next - target) < .05 ? target : next;
  }
  let lastShownBlack = -1, lastShownWhite = -1;

  function tick() {
    if (closing) return;
    frameCount++;
    const orbit = !isDragging && !isPanning && !restarting && introFrames === 0 &&
      !isAnimating && (performance.now() - lastMouseActivity) >= 3000;
    orbitSpeed += ((orbit ? .083 : 0) - orbitSpeed) * .06;
    if (!isDragging && !isPanning) cameraYaw = (cameraYaw + orbitSpeed) % 360;
    { // 鏡頭呼吸＋滑鼠視差（拖曳中不動）
      const tt = performance.now(), free = !isDragging && !isPanning && fxQ > 0;
      const ty = free ? Math.sin(tt * .00037) * .8 + mouseNX * 2.6 : 0, tp = free ? Math.sin(tt * .00029) * .6 - mouseNY * 1.6 : 0;
      breathYaw += (ty - breathYaw) * .07; breathPitch += (tp - breathPitch) * .07;
      if (lastMouse && frameCount % 4 === 0 && !isDragging && !isAnimating && introFrames === 0) updateHoverState(lastMouse);
    }
    const s = gameBoard.getScore();
    displayedBlack = approachScore(displayedBlack, s.black);
    displayedWhite = approachScore(displayedWhite, s.white);
    const rb = Math.round(displayedBlack), rw = Math.round(displayedWhite);
    if (rb !== lastShownBlack) { scoreBlackEl.textContent = rb; lastShownBlack = rb; }
    if (rw !== lastShownWhite) { scoreWhiteEl.textContent = rw; lastShownWhite = rw; }
    consoleEl.classList.toggle('busy', aiBusy);
    if (frameCount % 20 === 0 && hourEl) hourEl.textContent = currentHourName();

    if (introFrames > 0) introTick();
    if (gameEnded && fx.judge && clock() - fx.judge.t0 > JUDGE.BTN) resultVisible = true;
    fxTick();
    ougiTick();
    processImpacts();
    countdownSound();
    tensionTick();
    updateBgmDuck();
    if (frameCount % 10 === 0) updateBgmRate();
    updateShattering();

    if (zoomPunchFrames > 0) {
      zoomPunchFrames--;
      const target = zoomPunchFrames > 30 ? .37 : 0;
      zoomPunch += (target - zoomPunch) * .14;
    } else zoomPunch *= .77;
    if (shakeFrames > 0) {
      shakeFrames--;
      const a = shakeAmp * (.35 + .65 * Math.min(1, shakeFrames / 6)) * (fxQ === 0 ? .5 : 1);
      shakeX = (rand() * 2 - 1) * a; shakeY = (rand() * 2 - 1) * a;
    } else { shakeX = shakeY = 0; shakeAmp = 4; }

    updateHud();
    if (frozen()) return;               // 頓幀中：粒子也一起停住
    const last = moveHistory[moveHistory.length - 1];
    const slow = last && last.count >= 5 && clock() - last.started < 200 ? .22 : 1;
    for (const star of stars) {
      star.distance += star.speed * (.45 + star.distance) * slow;
      if (star.distance > 1.25) { star.distance = .02; star.angle = rand() * Math.PI * 2; }
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx; p.y += p.vy;
      if (p.kind === 3) { p.rot += p.vr; p.vx *= .96; p.vy = p.vy * .96 + .05; p.life -= 3; if (p.life <= 0) particles.splice(i, 1); continue; }
      p.vx *= p.kind === 2 ? .97 : .985;
      p.vy += p.kind === 2 ? -.018 : .13;
      p.life -= p.kind === 2 ? 2 : 5;
      p.size += p.kind === 2 ? .65 : -.05;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      shockwaves[i].radius += shockwaves[i].speed;
      shockwaves[i].life -= 9;
      if (shockwaves[i].life <= 0) shockwaves.splice(i, 1);
    }
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      if (clock() - floatingTexts[i].born > 1150) floatingTexts.splice(i, 1);
    }
    for (let i = shatterPieces.length - 1; i >= 0; i--) {
      const p = shatterPieces[i];
      p.x += p.vx; p.y += p.vy;
      p.vx *= .985; p.vy -= .045;
      p.scale *= .981;
      p.alpha -= 3;
      if (p.alpha <= 0 || p.scale < .08) shatterPieces.splice(i, 1);
    }
  }

  function updateShattering() {
    if (!isShattering || restarting || (fx.endCount && !fx.endCount.done)) return;
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++)
        if (shatterDelay[r][c] > 0 && --shatterDelay[r][c] === 0) {
          const o = get3DPoint(r, c, 15);
          for (let i = 0; i < 6; i++) {
            const angle = rand() * Math.PI * 2;
            shatterPieces.push({
              x: o.x, y: o.y, player: losingPlayer,
              vx: Math.cos(angle) * 2, vy: -1 - rand() * 3, scale: .24, alpha: 220
            });
          }
        }
  }

  // ============================================================
  //  繪圖（對應 PicBoard_Paint 與各 Draw 函式）
  // ============================================================
  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'butt';
    drawGalaxy();                 // 背景圖＋局勢天色＋前景鬼火
    drawLanterns();
    const showBoard = introFrames === 0 || introPhase === 'board' || (introPhase === 'rise' && clock() - phaseT0 >= RISE_BOARD);
    if (showBoard) {
      drawMagicCircle();
      drawBoardBody();
      drawSunGrid();
      drawFlipFloor();
      drawBoardEvents('floor');
      const items = [];
      for (let r = 0; r < 8; r++)
        for (let c = 0; c < 8; c++) items.push({ row: r, col: c, depth: getDepth(r, c, 0) });
      items.sort((a, b) => a.depth - b.depth);
      for (const it of items) drawCell(it.row, it.col);
      const pv = previewFlips();
      for (const it of items) {
        const owner = gameBoard.grid[it.row][it.col];
        if (pv && pv.has(it.row * 8 + it.col) && owner === WHITE && !flipAnim[it.row][it.col]) { // 滑鼠預覽：會被翻的棋子發光浮起
          const t = clock(), q = get3DPoint(it.row, it.col, 1);
          ctx.globalCompositeOperation = 'lighter'; glow(q.x, q.y, 40 * lastScale, [255, 210, 120], .75 + .25 * Math.sin(t * .012)); ctx.globalCompositeOperation = 'source-over';
          drawDisc(it.row, it.col, pieceBasis[it.row][it.col] || restBasis(WHITE), 10 + 4 * Math.sin(t * .01 + it.row + it.col), 1, 1, true);
          continue;
        }
        const legalPreview = currentPlayer === BLACK && !isAnimating && !gameEnded && introFrames === 0 && owner === EMPTY;
        if (legalPreview) {
          const flips = gameBoard.getFlipCount(it.row, it.col, BLACK);
          if (flips > 0) {
            const hovered = it.row === hoverRow && it.col === hoverCol;
            const bob = 8 + Math.sin(frameCount * .11 + it.row + it.col) * (hovered ? 5 : 2);
            if (hovered) drawDisc(it.row, it.col, restBasis(BLACK), bob, .9, .55 + .15 * Math.sin(frameCount * .12), false);
            if (hovered) drawFutureProjection(it.row, it.col, flips);
          }
        }
        if (owner !== EMPTY && !(isShattering && owner === losingPlayer && shatterDelay[it.row][it.col] === 0)) {
          const lift = pieceLift[it.row][it.col] + (fx.boardEv.length ? boardWaveLift(it.row, it.col) : 0);
          const anim = flipAnim[it.row][it.col];
          if (spawn && spawn.row === it.row && spawn.col === it.col && clock() - spawn.t0 < SPAWN_CONDENSE) continue;
          if (anim) drawFlippingPiece(it.row, it.col, anim);
          else drawPlanetPiece(it.row, it.col, owner, 1, lift, 255, it.row === lastMoveRow() && it.col === lastMoveCol());
          if (pieceLift[it.row][it.col] > 0) drawSummon(it.row, it.col, lift);
        }
      }
      drawArenaFront();
      drawSpawn();
      drawBoardEvents('top');
      drawVanish();
      drawStamps();
      drawKimon();
      drawFinalBeams();
      drawGods();
      drawBinds();
      drawReticles();
      drawRuleEffects();
      drawShiki();
    }
    drawOugi();
    drawSky();
    drawLeaves();
    drawEffects();
    drawImpacts();
    drawDoubleVision();
    drawShatterPieces();
    drawRewindOverlay();
    drawEndCount();
    drawScrollEnd();
    drawJudge();
    drawIntro();
    drawTurnCountdown();
    drawJumpscare();
    drawPassSignal();
    const hintsOn = currentPlayer === BLACK && !isAnimating && !restarting && !gameEnded && !turnCountdownActive() && introFrames === 0 && !ougiActive();
    if (hintsOn && !hintState.on) { hintState.on = true; hintState.t0 = clock(); } else if (!hintsOn) hintState.on = false;
    if (hintsOn) {
      const list = [];
      let best = 0;
      for (let r = 0; r < 8; r++)
        for (let c = 0; c < 8; c++) { const f = gameBoard.getFlipCount(r, c, BLACK); if (f > 0) { list.push([r, c, f]); if (f > best) best = f; } }
      list.sort((a, b) => getDepth(a[0], a[1]) - getDepth(b[0], b[1]));
      const nBest = list.filter(x => x[2] === best).length;
      list.forEach(([r, c, f], i) => drawHighlightAndScore(r, c, f, r === hoverRow && c === hoverCol, i, f === best && best >= 2 && nBest <= 2));
    }
    drawBanner();
    drawFlash();
  }

  function introCell(row, col, depth) {
    const t = clamp((72 - introFrames) / 56, 0, 1);
    const ease = t * t * (3 - 2 * t);
    const index = row * 8 + col;
    const cubeR = 3.5 + ((Math.floor(index / 4) % 4) - 1.5) * .58;
    const cubeC = 3.5 + (index % 4 - 1.5) * .58;
    const cubeZ = (Math.floor(index / 16) - 1.5) * 27 + 100;
    const r = cubeR + (row - cubeR) * ease, c = cubeC + (col - cubeC) * ease;
    const z = cubeZ * (1 - ease) + depth;
    const size = .23 + .27 * ease;
    return [get3DPoint(r - size, c - size, z), get3DPoint(r - size, c + size, z),
      get3DPoint(r + size, c + size, z), get3DPoint(r + size, c - size, z)];
  }

  function drawCell(row, col) {
    // 開場：格子像太陽表面的碎片一樣飛回定位
    if (introFrames > 0 && introPhase !== 'rise' && introPhase !== 'board') { // v7：擂台開場不再用碎片飛回
      const points = introCell(row, col, 0), lower = introCell(row, col, -8);
      for (let i = 0; i < 4; i++)
        fillPoly([points[i], points[(i + 1) % 4], lower[(i + 1) % 4], lower[i]], 'rgba(120,30,0,.9)');
      fillPoly(points, (row + col) % 2 ? 'rgba(255,170,60,.95)' : 'rgba(255,200,90,.95)');
      strokePoly(points, 'rgba(90,20,0,.9)', 1.4);
      return;
    }
    // 平時格子由 drawSunGrid 統一畫；這裡只畫滑鼠所在的合法落點與四角標記
    const hover = row === hoverRow && col === hoverCol && currentPlayer === BLACK && !isAnimating;
    if (hover && gameBoard.getFlipCount(row, col, BLACK) > 0) {
      const points = getCellPolygon(row, col, .5);
      fillPoly(points, 'rgba(0,200,255,.38)');
      strokePoly(points, 'rgba(180,250,255,1)', 2.2);
    }
    if ((row === 0 || row === 7) && (col === 0 || col === 7)) {
      const ctr = get3DPoint(row, col, .5);
      fillEllipse(ctr.x - 3, ctr.y - 3, 6, 6, 'rgba(255,250,220,.95)');
    }
  }

  // 可下位置：符紙（v5：放大、毛筆大數字、依翻子數變色；輪到你時依序飛起立起；四種待機動畫輪替）
  const hintState = { on: false, t0: 0 };
  let pvKey = -1, pvSet = null;
  function previewFlips() { // 滑鼠所在格若可下，回傳會被翻的棋子集合
    if (!hintState.on || hoverRow < 0 || hoverCol < 0) { pvKey = -1; return null; }
    const key = hoverRow * 8 + hoverCol + moveHistory.length * 64;
    if (key === pvKey) return pvSet;
    pvKey = key; pvSet = null;
    if (gameBoard.getFlipCount(hoverRow, hoverCol, BLACK) > 0) { const b = gameBoard.clone(); pvSet = new Set(b.makeMove(hoverRow, hoverCol, BLACK).slice(1).map(p => p.row * 8 + p.col)); }
    return pvSet;
  }
  // v6 提示數字（方案 B）：金色家紋徽章（十六角金框＋朱底），浮在格子上方輕輕轉動；可翻越多朱色越亮
  const medalCache = {};
  function getMedal(tier) {
    if (medalCache[tier]) return medalCache[tier];
    const S = 128, c = makeCanvas(S, S), g = c.getContext('2d'), m = S / 2, r = S * .46;
    const rim = g.createLinearGradient(0, m - r, 0, m + r); rim.addColorStop(0, '#fff2b8'); rim.addColorStop(.5, '#d9a23c'); rim.addColorStop(1, '#7a4a10');
    g.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, rr = i % 2 ? r * .92 : r; g.lineTo(m + Math.cos(a) * rr, m + Math.sin(a) * rr); } g.closePath();
    g.fillStyle = rim; g.fill(); g.lineWidth = 2; g.strokeStyle = '#5a3208'; g.stroke();
    const bg = g.createRadialGradient(m - r * .2, m - r * .3, r * .1, m, m, r * .8);
    bg.addColorStop(0, ['#b02418', '#e0482a', '#ff6a4a'][tier]); bg.addColorStop(1, '#5a0a06');
    g.beginPath(); g.arc(m, m, r * .74, 0, 7); g.fillStyle = bg; g.fill();
    g.lineWidth = 2; g.strokeStyle = '#ffe7a8'; g.stroke();
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; g.fillStyle = 'rgba(255,231,168,.8)'; g.beginPath(); g.arc(m + Math.cos(a) * r * .66, m + Math.sin(a) * r * .66, 1.3, 0, 7); g.fill(); }
    return (medalCache[tier] = c);
  }
  // v8 提示數字（使用者選 C「光柱金字」）：格子升起細光柱，上方浮著不帶底框的金屬金色數字；
  // 最多翻的那格光柱與數字變紅、下方標「最多」；滑鼠所在格數字放大並顯示「可翻 N 顆」
  function drawHighlightAndScore(row, col, flipCount, hover, idx = 0, best = false) {
    if (flipCount <= 0) return;
    const t = clock();
    const appear = easeOutBack(clamp((t - hintState.t0 - idx * 55) / 320, 0, 1));
    if (appear <= 0) return;
    const base = get3DPoint(row, col, 1), s = clamp(lastScale, .7, 2.2);
    const lift = (46 + (hover ? 8 : 0) + Math.sin(t * .002 + row * 2 + col) * 3) * appear;
    const top = get3DPoint(row, col, lift);
    const col3 = best ? '255,90,60' : '255,210,120';
    ctx.globalCompositeOperation = 'lighter';
    // 地面光圈＋細環
    const rr = 20 * s;
    const gr = ctx.createRadialGradient(base.x, base.y, 0, base.x, base.y, rr);
    gr.addColorStop(0, `rgba(${col3},${hover ? .8 : .55})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(base.x, base.y, rr, rr * cosB, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = `rgba(${col3},.9)`; ctx.lineWidth = 1.5;
    const ring = 12 * s * (1 + (hover ? .15 * Math.sin(t * .008) : 0));
    ctx.beginPath(); ctx.ellipse(base.x, base.y, ring, ring * cosB, 0, 0, 7); ctx.stroke();
    // 光柱
    const w = 7 * s, lg = ctx.createLinearGradient(base.x - w, 0, base.x + w, 0);
    lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(.5, `rgba(${col3},${hover ? .75 : .5})`); lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lg; ctx.fillRect(base.x - w, top.y, w * 2, base.y - top.y);
    ctx.globalCompositeOperation = 'source-over';
    // 金屬金色數字
    const sz = Math.round(30 * s * (hover ? 1.22 : 1) * (best ? 1.15 : 1) * (flipCount >= 10 ? .85 : 1));
    ctx.font = `900 ${sz}px Georgia, "Times New Roman", serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = sz * .18; ctx.strokeStyle = 'rgba(30,10,0,.92)'; ctx.strokeText(String(flipCount), top.x, top.y);
    const g = ctx.createLinearGradient(0, top.y - sz * .5, 0, top.y + sz * .5);
    g.addColorStop(0, '#fffbe0'); g.addColorStop(.45, best ? '#ff9a6a' : '#ffd760'); g.addColorStop(.55, best ? '#c8301a' : '#b8740e'); g.addColorStop(1, best ? '#ff7a4a' : '#ffcc55');
    ctx.fillStyle = g; ctx.fillText(String(flipCount), top.x, top.y);
    if (hover && fxQ > 0 && Math.random() < .25) addParticle(base.x + (rand() - .5) * w * 2, base.y, (rand() - .5) * .4, -1.2 - rand(), 0, best ? [255, 120, 80] : [255, 210, 120], 4, 200);
    if (best) {
      ctx.font = `bold ${Math.round(clamp(sz * .42, 12, 18))}px ${FONT}`; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20,8,4,.92)';
      const by = top.y + sz * .74; ctx.strokeText('最多', top.x, by); ctx.fillStyle = '#ffb08a'; ctx.fillText('最多', top.x, by);
    }
    if (hover) {
      const label = '可翻 ' + flipCount + ' 顆';
      ctx.font = `bold ${Math.round(clamp(sz * .5, 14, 20))}px ${FONT}`;
      const tw = ctx.measureText(label).width + 22, ly = top.y - sz * .95;
      ctx.fillStyle = 'rgba(16,8,20,.92)'; ctx.fillRect(top.x - tw / 2, ly - 14, tw, 28);
      ctx.strokeStyle = 'rgba(232,192,106,.95)'; ctx.lineWidth = 1.4; ctx.strokeRect(top.x - tw / 2, ly - 14, tw, 28);
      ctx.fillStyle = '#ffe7a8'; ctx.fillText(label, top.x, ly + 1);
    }
  }

  function drawEffects() {
    ctx.globalCompositeOperation = 'lighter';
    for (const w of shockwaves)
      strokeEllipse(w.x - w.radius, w.y - w.radius * .62, w.radius * 2, w.radius * 1.24, named('orange', w.life), w.w || 5);
    for (const p of particles) {
      if (p.kind > 1) continue;
      const r = Math.max(1, p.size) * (p.kind === 1 ? 1.6 : 2.4);
      ctx.globalAlpha = clamp(p.life / 255, 0, 1);
      ctx.drawImage(glowSprite(p.color), p.x - r, p.y - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const p of particles) {
      if (p.kind < 2) continue;
      const a = clamp(p.life / 255, 0, 1);
      if (p.kind === 2) { const r = p.size; ctx.globalAlpha = a * .5; ctx.drawImage(glowSprite(p.color), p.x - r, p.y - r, r * 2, r * 2); continue; }
      ctx.globalAlpha = a;
      const c = Math.cos(p.rot), sn = Math.sin(p.rot), w = p.size;
      ctx.setTransform(c * dpr, sn * dpr * .5, -sn * dpr, c * dpr, p.x * dpr, p.y * dpr);
      ctx.fillStyle = p.color[0] === 242 ? '#f2dc8a' : '#fff6e4';
      ctx.fillRect(-w / 2, -w * .3, w, w * .6);
      ctx.fillStyle = '#c8312a'; ctx.fillRect(-w * .1, -w * .25, w * .2, w * .5);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    // v7 落子後的加分：墨爆 → 金字升起 → 紅黑漩渦 → 化煙（四段，約 1.1 秒）
    for (const ft of floatingTexts) scorePop(ft.x, ft.y + 40, ft.score, clock() - ft.born, ft.born % 97 | 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  function popTalisman(x, y, s, rot, a) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha = a;
    ctx.fillStyle = '#f3e6c2'; ctx.fillRect(-s * .3, -s * .6, s * .6, s * 1.2);
    ctx.fillStyle = '#c0281c'; ctx.fillRect(-s * .06, -s * .5, s * .12, s);
    ctx.fillRect(-s * .2, -s * .3, s * .4, s * .08); ctx.restore();
  }
  function scorePop(x, y, n, ms, seed = 1) {
    const big = n >= 6, s = big ? 1.25 : 1;
    PRNG = seed * 97 + 13;
    ctx.save();
    // 段 1：墨爆＋藍紫火（0–220）
    if (ms < 520) {
      const k = clamp(ms / 220, 0, 1), fade = ms < 220 ? 1 : 1 - (ms - 220) / 300;
      const sz = 240 * s * (.3 + .8 * (1 - Math.pow(1 - k, 3)));
      ctx.globalAlpha = fade; ctx.save(); ctx.translate(x, y); ctx.rotate(ms * .002); ctx.drawImage(SPR.burst, -sz / 2, -sz / 2, sz, sz); ctx.restore();
      ctx.globalCompositeOperation = 'lighter';
      const fl = ctx.createRadialGradient(x, y, 0, x, y, sz * .35); fl.addColorStop(0, `rgba(255,255,255,${(1 - k) * .95})`); fl.addColorStop(1, 'rgba(120,120,255,0)');
      ctx.fillStyle = fl; ctx.beginPath(); ctx.arc(x, y, sz * .35, 0, 7); ctx.fill();
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
    // 段 3：紅黑漩渦光環（500–850）
    if (ms > 420 && ms < 950) {
      const k = clamp((ms - 420) / 160, 0, 1), fade = ms < 800 ? 1 : 1 - (ms - 800) / 150;
      const sz = 190 * s * (.6 + .4 * k);
      ctx.save(); ctx.translate(x, y - 24); ctx.rotate(ms * .004); ctx.globalAlpha = k * fade;
      ctx.drawImage(SPR.vortex, -sz / 2, -sz / 2, sz, sz);
      if (big) { ctx.rotate(-ms * .009); ctx.drawImage(SPR.vortex, -sz * .62, -sz * .62, sz * 1.24, sz * 1.24); }
      ctx.restore();
      for (let i = 0; i < 4; i++) { const a = i / 4 * 7 + ms * .003; popOnibi(x + Math.cos(a) * sz * .48, y - 24 + Math.sin(a) * sz * .48, 12 * s * k * fade, ms * .01 + i); }
    }
    // 段 2：數字升起（220 起）＋符紙
    if (ms > 160) {
      const k = clamp((ms - 160) / 260, 0, 1), e = k < 1 ? 1 - Math.pow(1 - k, 3) * Math.cos(k * 4) : 1;
      const out = clamp((ms - 820) / 280, 0, 1);
      const sc = (.45 + .75 * e) * s * (1 + out * .25), dy = -24 * e - out * 46;
      const D = SPR.digits[n] || (SPR.digits[n] = makeDigits('+' + n, 92));
      ctx.globalAlpha = 1 - out;
      ctx.drawImage(D, x - D.width * sc / 2, y + dy - D.height * sc / 2, D.width * sc, D.height * sc);
      if (ms > 500 && ms < 580) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1 - (ms - 500) / 80; ctx.drawImage(D, x - D.width * sc / 2, y + dy - D.height * sc / 2, D.width * sc, D.height * sc); ctx.globalCompositeOperation = 'source-over'; }
      ctx.globalAlpha = 1;
      if (ms < 820) for (let i = 0; i < (big ? 8 : 5); i++) { const a = prnd() * 7, d = (40 + prnd() * 60) * e * s; popTalisman(x + Math.cos(a) * d * 1.4, y + dy + Math.sin(a) * d - k * 20, 14 * s, a + ms * .004, 1 - clamp((ms - 600) / 220, 0, 1)); }
      if (ms > 200 && ms < 560) for (let i = 0; i < 2; i++) popOnibi(x + (i ? 1 : -1) * 70 * s, y + dy - 10 + Math.sin(ms * .01 + i) * 8, 10 * s, ms * .01);
    }
    // 段 4：化煙＋火星（800–1100）
    if (ms > 760) {
      const k = clamp((ms - 760) / 340, 0, 1);
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 7; i++) { const ox = (prnd() - .5) * 120 * s, oy = -50 - k * (60 + prnd() * 50); const r = (20 + prnd() * 30) * (0.5 + k) * s; const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); g.addColorStop(0, `rgba(60,55,70,${.5 * (1 - k)})`); g.addColorStop(1, 'rgba(40,40,50,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x + ox, y + oy, r, 0, 7); ctx.fill(); }
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 26; i++) { const ox = (prnd() - .5) * 160 * s, oy = -30 - k * (40 + prnd() * 110); ctx.fillStyle = prnd() < .5 ? `rgba(255,210,90,${1 - k})` : `rgba(90,230,255,${1 - k})`; ctx.beginPath(); ctx.arc(x + ox + Math.sin(k * 6 + i) * 6, y + oy, 1.5 + prnd() * 2.2, 0, 7); ctx.fill(); }
    }
    ctx.restore();
  }

  function popOnibi(x, y, s) {
    if (s <= .5) return;
    ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(SPR.onibi, x - s * 1.6, y - s * 3, s * 3.2, s * 4.8); ctx.globalCompositeOperation = 'source-over';
  }

  // 輸方棋子化成狐火／靈火散去
  function drawShatterPieces() {
    for (const sp of shatterPieces) {
      const s = Math.max(6, 40 * sp.scale * cameraZoom * viewFit);
      ctx.globalAlpha = clamp(sp.alpha / 220, 0, 1);
      ctx.drawImage(sp.player === BLACK ? SPR.spiritfire : SPR.foxfire, sp.x - s / 2, sp.y - s * .75, s, s * 1.5);
    }
    ctx.globalAlpha = 1;
  }

  function drawPieceHalo(row, col) {
    const center = get3DPoint(row, col, 1);
    const rx = CELL_SIZE * .46 * lastScale;
    const alpha = 90 + Math.trunc(45 * (1 + Math.sin(frameCount * .08)));
    strokeEllipse(center.x - rx, center.y - rx * cosB, rx * 2, rx * 2 * cosB, argb(alpha, 255, 215, 130), 2);
  }

  // 棋子懸空落下時的符光（金色光柱＋符文環）
  function drawSummon(row, col, lift) {
    const bottom = get3DPoint(row, col, 1), top = get3DPoint(row, col, lift + 30);
    const radius = 14 * lastScale;
    lineP(bottom, top, 'rgba(255,200,110,.18)', radius * 2.2);
    lineP(bottom, top, 'rgba(255,230,170,.6)', 1.5);
    const t = clock();
    for (let i = 0; i < 2; i++) {
      const z = (t * .12 + i * 30) % Math.max(1, lift + 30);
      const o = get3DPoint(row, col, z);
      strokeEllipse(o.x - radius, o.y - radius * cosB, radius * 2, radius * 2 * cosB, 'rgba(255,215,140,.7)', 1.5);
    }
  }

  // 滑鼠移到合法格：地面浮出旋轉的五芒星符文環，並標出會被翻的子數
  function drawFutureProjection(row, col, flips) {
    const t = clock();
    const pts = new Array(5);
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + i * 4 * Math.PI / 5 + t * .0015;
      pts[i] = get3DPoint(row + Math.sin(a) * .42, col + Math.cos(a) * .42, 1);
    }
    strokePoly(pts, 'rgba(255,215,130,.85)', 1.6);
    const c = get3DPoint(row, col, 1);
    const r = CELL_SIZE * .48 * lastScale;
    strokeEllipse(c.x - r, c.y - r * cosB, r * 2, r * 2 * cosB, 'rgba(255,215,130,.75)', 1.4);
  }









  function drawRuleEffects() {
    const t0 = clock();
    for (let index = Math.max(0, moveHistory.length - 3); index < moveHistory.length; index++) {
      const move = moveHistory[index];
      const age = (t0 - move.started) / (move.slow || 1);
      if (age < 0 || age >= 850) continue;
      const alpha = Math.trunc(190 * (1 - age / 850));
      const origin = get3DPoint(move.row, move.col, 22);
      // 雙端鉗擊雷射
      for (const end of move.ends) {
        const endpoint = get3DPoint(end.row, end.col, 22);
        const middle = lerpPoint(origin, endpoint, .5);
        const reach = clamp(age / 90, 0, 1);
        const p1 = lerpPoint(origin, middle, reach), p2 = lerpPoint(endpoint, middle, reach);
        lineP(origin, p1, accent(move.player, alpha / 3), 7);
        lineP(endpoint, p2, accent(move.player, alpha / 3), 7);
        lineP(origin, p1, accent(move.player, alpha), 2);
        lineP(endpoint, p2, accent(move.player, alpha), 2);
      }
      // 星座
      if (move.ends.length >= 2 && age > 90) {
        for (let i = 0; i < move.ends.length; i++) {
          const a = move.ends[i], b = move.ends[(i + 1) % move.ends.length];
          const p = get3DPoint(a.row, a.col, 35);
          lineP(p, get3DPoint(b.row, b.col, 35), argb(alpha, 188, 168, 255), 1.4);
          fillEllipse(p.x - 3, p.y - 3, 6, 6, named('white', alpha));
        }
      }
      if (index === moveHistory.length - 1 && !perfLite) drawWaveGrid(move, age, alpha);
    }
  }

  function drawWaveGrid(move, age, alpha) {
    const travel = age / 75;
    ctx.beginPath();
    for (let axis = 0; axis < 2; axis++)
      for (let fixedLine = 0; fixedLine <= 8; fixedLine++) {
        for (let i = 0; i < 17; i++) {
          const r = axis === 0 ? fixedLine - .5 : i * .5 - .5;
          const c = axis === 1 ? fixedLine - .5 : i * .5 - .5;
          const distance = Math.sqrt((r - move.row) * (r - move.row) + (c - move.col) * (c - move.col));
          const pulse = Math.exp(-Math.pow(distance - travel, 2) * 2);
          const reflected = Math.exp(-Math.pow(distance - (13 - travel), 2) * 2) * .45;
          const p = get3DPoint(r, c, 1 + (pulse + reflected) * 10);
          if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
        }
      }
    ctx.strokeStyle = accent(move.player, alpha / 2); ctx.lineWidth = 1; ctx.stroke();
  }




  function drawPassSignal() {
    const age = clock() - passStarted;
    if (age < 0 || age > 1250 || restarting) return;
    const msg = passedPlayer === BLACK ? '朔夜無處落子，跳過回合' : '玉藻前無處落子，跳過回合';
    ctx.fillStyle = argb(225, 9, 20, 40); ctx.fillRect(20, 12, W - 40, 48);
    text(msg, W / 2, 17, pt(16), named('lightYellow'), 'center', 'top');
    const t = clamp(age / 600, 0, 1);
    const x = W * (.25 + .5 * Math.sin(t * Math.PI));
    fillEllipse(x, 57, 9, 9, accent(passedPlayer));
  }



  // ============================================================
  //  京都百鬼夜行 番外篇《狐月翻天局》主題
  //   - 棋盤：陰陽寮御用碁盤（榧木紋、金箔格線、碁盤足、四隅四神、東北角鬼門），下方是緩緩旋轉的五芒星法陣
  //   - 棋子：有厚度的雙面「印」— 黑面＝晴明五芒星（黑漆金星朱環）、白面＝九尾狐印（白瓷紫焰）
  //   - 背景：使用者提供的血月千本鳥居圖當最遠景，前景加落葉、鬼火、提燈
  //  所有圖案都在載入時用程式畫一次存成圖片，之後每幀只貼圖（不需任何外部圖檔，除了背景與角色圖）
  // ============================================================
  const PLAYER_ACCENT = [255, 200, 100];   // 鶴見朔夜：金
  const FOX_ACCENT = [185, 120, 255];      // 玉藻前：紫焰
  const ZHU = [214, 52, 40];               // 朱紅
  const DISC_R = .42;                      // 棋子半徑（格）
  const DISC_T = 18;                       // 棋子厚度（v5 再加厚，讓側面放得下陣營雕紋）
  const BOARD_T = 92, BOARD_M = .62;       // 碁盤厚度、格線外留邊（格）
  const PIECE_R = DISC_R;                  // 給沿用的程式使用
  const SEAL_FONT = '"DFKai-SB","BiauKai","標楷體","Kaiti TC","STKaiti",serif';

  // ---------- 程式產生紋理用的雜訊 ----------
  function hash2(x, y, seed) {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed + 1, 982451653);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function vnoise(x, y, seed) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed), c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, seed, oct = 4) {
    let s = 0, amp = .5, f = 1, norm = 0;
    for (let i = 0; i < oct; i++) { s += amp * vnoise(x * f, y * f, seed + i * 17); norm += amp; f *= 2; amp *= .5; }
    return s / norm;
  }
  function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  function starPath(g, cx, cy, r, points = 5, rot = -Math.PI / 2) {
    g.beginPath();
    for (let i = 0; i <= points; i++) {
      const a = rot + i * 2 * Math.PI * 2 / points;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.closePath();
  }

  // ---------- 榧木碁盤紋理 ----------
  function makeWood(size) {
    const c = makeCanvas(size, size), g = c.getContext('2d');
    const img = g.createImageData(size, size), d = img.data;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const nx = x / size, ny = y / size;
        const warp = fbm(nx * 2.5, ny * 1.2, 5, 3) * 7;
        const grain = .5 + .5 * Math.sin((nx * 34 + warp) * Math.PI);
        const fine = fbm(nx * 60, ny * 6, 9, 2);
        const t = .55 * grain + .45 * fine;
        const i = (y * size + x) * 4;
        d[i] = 205 + 38 * t; d[i + 1] = 152 + 36 * t; d[i + 2] = 86 + 26 * t; d[i + 3] = 255;
      }
    g.putImageData(img, 0, 0);
    // 每格內緣壓暗（像刻進木頭的格子）：直接烤進紋理，每幀不必另外畫
    const span = 8 + 2 * BOARD_M, cell = size / span, o0 = BOARD_M * cell;
    for (let r = 0; r < 8; r++)
      for (let c2 = 0; c2 < 8; c2++) {
        const x = o0 + c2 * cell, y = o0 + r * cell;
        const ig = g.createRadialGradient(x + cell / 2, y + cell / 2, cell * .22, x + cell / 2, y + cell / 2, cell * .74);
        ig.addColorStop(0, 'rgba(60,24,4,0)'); ig.addColorStop(1, 'rgba(60,24,4,.24)');
        g.fillStyle = ig; g.fillRect(x, y, cell, cell);
      }
    // 漆面反光
    const gl = g.createLinearGradient(0, 0, size, size);
    gl.addColorStop(0, 'rgba(255,240,210,.18)'); gl.addColorStop(.45, 'rgba(255,240,210,0)'); gl.addColorStop(1, 'rgba(60,20,0,.22)');
    g.fillStyle = gl; g.fillRect(0, 0, size, size);
    return c;
  }

  // ============================================================
  //  v7 棋子／擂台／加分動畫的貼圖（從 proto_v7.html 移植）：載入時烘焙一次，之後只貼圖
  // ============================================================
  const lerp = (a, b, t) => a + (b - a) * t;
  let PRNG = 12345; function prnd() { PRNG = (PRNG * 16807) % 2147483647; return PRNG / 2147483647; }
  // ================= 浮雕烘焙：高度圖 → 打光 =================
  // pal: {lo,mid,hi,spec,patina} rgb 陣列；light 由上方偏前
  function bakeRelief(hc, pal, opt = {}) {
    const W = hc.width, H = hc.height;
    const blur = makeCanvas(W, H), bg = blur.getContext('2d');
    bg.filter = `blur(${opt.blur || 1.6}px)`; bg.drawImage(hc, 0, 0); bg.filter = 'none';
    const big = makeCanvas(W, H), gg = big.getContext('2d'); gg.filter = 'blur(10px)'; gg.drawImage(hc, 0, 0); gg.filter = 'none';
    const hd = bg.getImageData(0, 0, W, H).data, bd = gg.getImageData(0, 0, W, H).data;
    const out = makeCanvas(W, H), og = out.getContext('2d'), id = og.createImageData(W, H), o = id.data;
    const k = opt.k || 5.5;
    let L = [-.25, -.75, .62]; { const n = Math.hypot(...L); L = L.map(v => v / n); }
    let Hh = [L[0], L[1], L[2] + 1]; { const n = Math.hypot(...Hh); Hh = Hh.map(v => v / n); }
    const h = (x, y) => hd[((clamp(y, 0, H - 1) * W) + (x < 0 ? x + W : x >= W ? x - W : x)) * 4] / 255;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const hv = hd[i] / 255, ao = clamp(1 - (bd[i] / 255 - hv) * 1.6, .35, 1);
      let nx = (h(x - 1, y) - h(x + 1, y)) * k, ny = (h(x, y - 1) - h(x, y + 1)) * k, nz = 1;
      const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
      const dif = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
      const sp = Math.pow(Math.max(0, nx * Hh[0] + ny * Hh[1] + nz * Hh[2]), opt.shin || 28);
      const t = clamp(hv, 0, 1);
      for (let c = 0; c < 3; c++) {
        let base = t < .5 ? lerp(pal.lo[c], pal.mid[c], t * 2) : lerp(pal.mid[c], pal.hi[c], (t - .5) * 2);
        if (pal.patina) base = lerp(base, pal.patina[c], (1 - t) * .45);
        o[i + c] = clamp(base * (.28 + 1.0 * dif) * ao + sp * pal.spec[c] * (.4 + t), 0, 255);
      }
      o[i + 3] = 255;
    }
    og.putImageData(id, 0, 0);
    return out;
  }

  // ================= 棋子正面 =================
  function flamePath(g, x, y, s, rot = 0) { // 火焰／鬼火（水滴＋捲尾）
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
    g.beginPath(); g.moveTo(0, 1);
    g.bezierCurveTo(-.75, .9, -.7, .1, -.25, -.35); g.bezierCurveTo(-.05, -.6, -.2, -.95, .15, -1.25);
    g.bezierCurveTo(.1, -.85, .55, -.6, .6, -.1); g.bezierCurveTo(.7, .5, .45, .95, 0, 1); g.closePath();
    g.restore();
  }
  function spiderLily(g, x, y, s, rot, col) { // 彼岸花：放射長花瓣＋長蕊
    g.save(); g.translate(x, y); g.rotate(rot); g.strokeStyle = col; g.fillStyle = col; g.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * .42;
      g.save(); g.rotate(a);
      g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(s * .25, -s * .08, s * .45, s * .1, s * .5, -s * .08); g.bezierCurveTo(s * .42, s * .02, s * .2, s * .06, 0, 0); g.fill();
      g.lineWidth = s * .018; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(s * .4, -s * .18, s * .7, -s * .1, s * .85, -s * .28); g.stroke();
      g.beginPath(); g.arc(s * .85, -s * .28, s * .025, 0, 7); g.fill();
      g.restore();
    }
    g.lineWidth = s * .03; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-s * .05, s * .5, s * .1, s * .9); g.stroke();
    g.restore();
  }
  function oniMask(g, cx, cy, s) { // 狐鬼面：尖耳＋角、怒眉、斜眼、獠牙
    const P = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(cx + x * s, cy + y * s) : g.moveTo(cx + x * s, cy + y * s)); g.closePath(); };
    const face = () => {
      g.beginPath(); g.moveTo(cx, cy - .62 * s);
      g.bezierCurveTo(cx + .34 * s, cy - .62 * s, cx + .5 * s, cy - .42 * s, cx + .56 * s, cy - .12 * s);
      g.bezierCurveTo(cx + .62 * s, cy + .18 * s, cx + .42 * s, cy + .52 * s, cx + .16 * s, cy + .72 * s);
      g.lineTo(cx, cy + .8 * s); g.lineTo(cx - .16 * s, cy + .72 * s);
      g.bezierCurveTo(cx - .42 * s, cy + .52 * s, cx - .62 * s, cy + .18 * s, cx - .56 * s, cy - .12 * s);
      g.bezierCurveTo(cx - .5 * s, cy - .42 * s, cx - .34 * s, cy - .62 * s, cx, cy - .62 * s); g.closePath();
    };
    const ears = [[[.2, -.55], [.62, -1.02], [.52, -.25]], [[-.2, -.55], [-.62, -1.02], [-.52, -.25]]];
    const horns = [[[.12, -.6], [.3, -.98], [.24, -.58]], [[-.12, -.6], [-.3, -.98], [-.24, -.58]]];
    g.save();
    g.shadowColor = 'rgba(255,40,20,.95)'; g.shadowBlur = s * .22;
    const fg = g.createLinearGradient(0, cy - s, 0, cy + s);
    fg.addColorStop(0, '#ff5a2a'); fg.addColorStop(.5, '#c81810'); fg.addColorStop(1, '#5a0604');
    g.fillStyle = fg;
    for (const e of ears) { P(e); g.fill(); }
    for (const e of horns) { P(e); g.fill(); }
    face(); g.fill();
    g.shadowBlur = s * .08; g.shadowColor = 'rgba(255,200,80,.8)';
    g.strokeStyle = '#ffcf6a'; g.lineWidth = s * .035; g.lineJoin = 'round';
    for (const e of ears) { P(e); g.stroke(); }
    for (const e of horns) { P(e); g.stroke(); }
    face(); g.stroke();
    // 耳內
    g.lineWidth = s * .02;
    for (const sg of [1, -1]) { P([[.27 * sg, -.52], [.55 * sg, -.85], [.47 * sg, -.33]]); g.stroke(); }
    // 怒眉（火焰狀）
    g.fillStyle = '#ffd27a';
    for (const sg of [1, -1]) {
      g.beginPath(); g.moveTo(cx + .06 * sg * s, cy - .24 * s); g.quadraticCurveTo(cx + .3 * sg * s, cy - .42 * s, cx + .5 * sg * s, cy - .36 * s);
      g.quadraticCurveTo(cx + .32 * sg * s, cy - .3 * s, cx + .1 * sg * s, cy - .16 * s); g.closePath(); g.fill();
    }
    // 眼：斜長、內部黑、瞳金
    for (const sg of [1, -1]) {
      g.beginPath(); g.moveTo(cx + .07 * sg * s, cy - .02 * s); g.quadraticCurveTo(cx + .26 * sg * s, cy - .1 * s, cx + .48 * sg * s, cy - .3 * s);
      g.quadraticCurveTo(cx + .34 * sg * s, cy + .02 * s, cx + .07 * sg * s, cy - .02 * s); g.closePath();
      g.fillStyle = '#1a0202'; g.fill(); g.stroke();
      g.fillStyle = '#fff0a0'; g.beginPath(); g.ellipse(cx + .25 * sg * s, cy - .08 * s, s * .022, s * .045, 0, 0, 7); g.fill();
    }
    // 額紋
    g.beginPath(); g.moveTo(cx, cy - .5 * s); g.lineTo(cx, cy - .3 * s); g.moveTo(cx - .08 * s, cy - .44 * s); g.lineTo(cx, cy - .36 * s); g.lineTo(cx + .08 * s, cy - .44 * s); g.stroke();
    // 鼻、口、獠牙
    g.beginPath(); g.moveTo(cx - .06 * s, cy + .18 * s); g.quadraticCurveTo(cx, cy + .24 * s, cx + .06 * s, cy + .18 * s); g.stroke();
    g.beginPath(); g.moveTo(cx - .36 * s, cy + .28 * s); g.quadraticCurveTo(cx - .2 * s, cy + .34 * s, cx, cy + .3 * s); g.quadraticCurveTo(cx + .2 * s, cy + .34 * s, cx + .36 * s, cy + .28 * s);
    g.quadraticCurveTo(cx + .2 * s, cy + .66 * s, cx, cy + .66 * s); g.quadraticCurveTo(cx - .2 * s, cy + .66 * s, cx - .36 * s, cy + .28 * s); g.closePath(); g.fillStyle = '#160101'; g.fill(); g.stroke();
    g.fillStyle = '#fff1c8';
    for (const sg of [1, -1]) { P([[.2 * sg, .31], [.15 * sg, .52], [.1 * sg, .32]]); g.fill(); P([[.28 * sg, .33], [.25 * sg, .45], [.22 * sg, .33]]); g.fill(); P([[.12 * sg, .65], [.09 * sg, .5], [.05 * sg, .65]]); g.fill(); }
    // 頰紋
    g.strokeStyle = '#ffcf6a'; g.lineWidth = s * .022;
    for (const sg of [1, -1]) for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(cx + (.36 + i * .05) * sg * s, cy + (.05 + i * .07) * s); g.lineTo(cx + (.5 + i * .02) * sg * s, cy + (.02 + i * .1) * s); g.stroke(); }
    g.restore();
  }
  function makeFaceOni(N) {
    const c = makeCanvas(N, N), g = c.getContext('2d'), R = N / 2;
    const bg = g.createRadialGradient(R * .9, R * .85, R * .1, R, R, R);
    bg.addColorStop(0, '#2a1a20'); bg.addColorStop(.7, '#0e080b'); bg.addColorStop(1, '#030203');
    g.fillStyle = bg; g.fillRect(0, 0, N, N);
    // 彼岸花（暗紅，發光弱）
    g.save(); g.shadowColor = 'rgba(255,30,20,.9)'; g.shadowBlur = N * .02;
    PRNG = 77;
    const lil = [[.28, .72, .26, -.6], [.74, .7, .24, .6], [.2, .45, .18, -1.1], [.82, .42, .18, 1.1], [.5, .86, .2, 0], [.36, .2, .14, -.3], [.66, .2, .14, .3]];
    for (const [x, y, s, r] of lil) spiderLily(g, x * N, y * N, s * N, r, 'rgba(225,35,28,.92)');
    g.restore();
    oniMask(g, R, R * 1.04, R * .58);
    // 金框
    g.strokeStyle = '#d9a64a'; g.lineWidth = N * .016; g.beginPath(); g.arc(R, R, R * .94, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(217,166,74,.45)'; g.lineWidth = N * .006; g.beginPath(); g.arc(R, R, R * .88, 0, 7); g.stroke();
    // 邊緣壓暗（漆面弧度）
    const ed = g.createRadialGradient(R, R, R * .7, R, R, R);
    ed.addColorStop(0, 'rgba(0,0,0,0)'); ed.addColorStop(1, 'rgba(0,0,0,.55)');
    g.fillStyle = ed; g.fillRect(0, 0, N, N);
    g.globalCompositeOperation = 'destination-in'; g.fillStyle = '#000'; g.beginPath(); g.arc(N / 2, N / 2, N / 2, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over';
    return c;
  }
  function makeFaceMoon(N) {
    const c = makeCanvas(N, N), g = c.getContext('2d'), R = N / 2;
    const bg = g.createRadialGradient(R * .85, R * .8, R * .05, R, R, R);
    bg.addColorStop(0, '#fbfffd'); bg.addColorStop(.6, '#e4efea'); bg.addColorStop(1, '#bccfc8');
    g.fillStyle = bg; g.fillRect(0, 0, N, N);
    // 玉的雲絮
    PRNG = 31; g.filter = `blur(${N * .02}px)`;
    for (let i = 0; i < 40; i++) { g.fillStyle = prnd() < .5 ? 'rgba(170,205,195,.16)' : 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(prnd() * N, prnd() * N, N * (.03 + prnd() * .1), N * (.01 + prnd() * .04), prnd() * 3, 0, 7); g.fill(); }
    g.filter = 'none';
    // 刻線內圈
    g.strokeStyle = 'rgba(80,120,115,.5)'; g.lineWidth = N * .008; g.beginPath(); g.arc(R, R, R * .9, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = N * .005; g.beginPath(); g.arc(R, R + N * .004, R * .9, 0, 7); g.stroke();
    // 新月（發青光）
    g.save();
    g.shadowColor = 'rgba(60,230,255,1)'; g.shadowBlur = N * .07;
    const mx = R * 1.0, my = R * .92, mr = R * .42;
    const cm = makeCanvas(N, N), cg = cm.getContext('2d');
    const mg = cg.createLinearGradient(mx - mr, my - mr, mx + mr, my + mr);
    mg.addColorStop(0, '#f2ffff'); mg.addColorStop(.45, '#8ff4ff'); mg.addColorStop(1, '#14a8c4');
    cg.fillStyle = mg; cg.beginPath(); cg.arc(mx, my, mr, 0, 7); cg.fill();
    cg.globalCompositeOperation = 'destination-out'; cg.beginPath(); cg.arc(mx + mr * .45, my - mr * .28, mr * .84, 0, 7); cg.fill();
    g.drawImage(cm, 0, 0); g.drawImage(cm, 0, 0);
    g.shadowBlur = N * .03;
    // 三點狐火
    for (const [x, y, s, r] of [[.72, .32, .07, .3], [.78, .55, .055, .5], [.3, .3, .05, -.3]]) {
      flamePath(g, x * N, y * N, s * N, r);
      const fg = g.createLinearGradient(0, (y - s) * N, 0, (y + s) * N); fg.addColorStop(0, '#e8ffff'); fg.addColorStop(1, '#2ad0e8');
      g.fillStyle = fg; g.fill();
    }
    g.restore();
    // 新月內緣細線
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = N * .006; g.beginPath(); g.arc(mx, my, mr * .95, Math.PI * .45, Math.PI * 1.15); g.stroke();
    // 小家紋印
    const sx = R, sy = R * 1.66, sr = R * .14;
    g.strokeStyle = '#3d6b66'; g.lineWidth = N * .01; g.beginPath(); g.arc(sx, sy, sr, 0, 7); g.stroke();
    g.fillStyle = '#3d6b66'; g.font = `bold ${sr * 1.25}px ${SEAL_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('狐', sx, sy + sr * .05);
    const ed = g.createRadialGradient(R, R, R * .72, R, R, R);
    ed.addColorStop(0, 'rgba(0,0,0,0)'); ed.addColorStop(1, 'rgba(40,70,65,.38)');
    g.fillStyle = ed; g.fillRect(0, 0, N, N);
    g.globalCompositeOperation = 'destination-in'; g.fillStyle = '#000'; g.beginPath(); g.arc(N / 2, N / 2, N / 2, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over';
    return c;
  }

  // ================= 棋子側面（浮雕長條） =================
  // 長條 0..SSW 對應圓周一圈；上緣唇邊 → 浮雕帶 → 發光底環 → 下緣
  const SSW = 1536, SSH = 150, LIP = 12, BAND0 = 14, BAND1 = 110, GLOW0 = 112, GLOW1 = 136;
  function domeFill(g, x, y, r, hi = '#ffffff', lo = '#6a6a6a') { const gr = g.createRadialGradient(x, y - r * .2, 0, x, y, r); gr.addColorStop(0, hi); gr.addColorStop(1, lo); return gr; }
  function flameScroll(g, s, dir) { // 往上竄的火舌，底部捲成漩渦
    g.save(); g.scale(dir * s, s);
    g.beginPath(); g.moveTo(-.55, .95);
    g.bezierCurveTo(-.95, .3, -.35, -.2, -.25, -.55); g.bezierCurveTo(-.18, -.85, -.35, -1.1, -.1, -1.45);
    g.bezierCurveTo(.05, -1.05, .45, -.8, .42, -.25); g.bezierCurveTo(.4, .1, .65, .2, .62, .55);
    g.bezierCurveTo(.58, .95, .1, 1.05, -.05, .75); g.bezierCurveTo(-.15, .55, .1, .4, .2, .58);
    g.bezierCurveTo(.15, .78, -.2, .95, -.55, .95); g.closePath();
    g.restore();
  }
  function makeBevel(black) { // 頂面邊緣的圓角：內側亮環＋最外緣暗邊（以單位圓 -1～1 繪製）
    const N = 256, c = makeCanvas(N, N), g = c.getContext('2d'), R = N / 2;
    const gr = g.createRadialGradient(R, R, R * .8, R, R, R);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.62, black ? 'rgba(255,230,190,.28)' : 'rgba(255,255,255,.55)');
    gr.addColorStop(.82, 'rgba(255,255,255,0)'); gr.addColorStop(1, black ? 'rgba(0,0,0,.6)' : 'rgba(60,90,90,.45)');
    g.fillStyle = gr; g.beginPath(); g.arc(R, R, R, 0, 7); g.fill();
    const hl = g.createLinearGradient(0, 0, N, N); // 左上邊緣受光、右下背光
    hl.addColorStop(0, 'rgba(255,255,255,.35)'); hl.addColorStop(.5, 'rgba(255,255,255,0)'); hl.addColorStop(1, 'rgba(0,0,0,.25)');
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = hl; g.fillRect(0, 0, N, N);
    return c;
  }
  function makeReflMoon() { // 漆面上的血月倒影：柔和紅暈＋亮心
    const N = 128, c = makeCanvas(N, N), g = c.getContext('2d'), R = N / 2;
    const gr = g.createRadialGradient(R, R, 0, R, R, R);
    gr.addColorStop(0, 'rgba(255,235,225,.95)'); gr.addColorStop(.18, 'rgba(255,120,100,.7)'); gr.addColorStop(.5, 'rgba(200,30,30,.25)'); gr.addColorStop(1, 'rgba(120,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, N, N); return c;
  }
  let SK = 1;   // v9：側面貼圖倍率（2＝3072×300）
  function sideHeightBlack() {
    const c = makeCanvas(SSW * SK, SSH * SK), g = c.getContext('2d'); g.scale(SK, SK);
    g.fillStyle = '#000'; g.fillRect(0, 0, SSW, SSH);
    g.fillStyle = '#2a2a2a'; g.fillRect(0, BAND0, SSW, BAND1 - BAND0);   // 浮雕底面
    g.fillStyle = '#9a9a9a'; g.fillRect(0, BAND0, SSW, 6); g.fillRect(0, BAND1 - 6, SSW, 6); // 上下框
    const cy = (BAND0 + BAND1) / 2, hh = BAND1 - BAND0 - 14;
    // 火焰捲紋：每 192px 一組，跳過兩個圓章位置
    for (let i = 0; i < 8; i++) {
      const x0 = i * 192;
      if (i % 4 === 0) { // 鬼面圓章
        const mx = x0 + 96;
        g.fillStyle = domeFill(g, mx, cy, hh * .58, '#ffffff', '#9a9a9a'); g.beginPath(); g.arc(mx, cy, hh * .58, 0, 7); g.fill();
        g.fillStyle = '#505050'; g.beginPath(); g.arc(mx, cy, hh * .47, 0, 7); g.fill();
        // 鬼面浮雕（白＝凸）
        g.save(); g.translate(mx, cy); const s = hh * .38; g.fillStyle = domeFill(g, 0, 0, s, '#ffffff', '#a0a0a0');
        g.beginPath(); g.ellipse(0, s * .1, s * .62, s * .72, 0, 0, 7); g.fill();
        for (const sg of [1, -1]) { g.beginPath(); g.moveTo(sg * s * .25, -s * .4); g.lineTo(sg * s * .62, -s * 1.02); g.lineTo(sg * s * .52, -s * .2); g.fill(); }
        g.fillStyle = '#3a3a3a';
        for (const sg of [1, -1]) { g.beginPath(); g.ellipse(sg * s * .24, -s * .02, s * .16, s * .07, sg * -.4, 0, 7); g.fill(); }
        g.beginPath(); g.ellipse(0, s * .45, s * .28, s * .1, 0, 0, 7); g.fill();
        g.fillStyle = '#ffffff'; for (const sg of [1, -1]) { g.beginPath(); g.moveTo(sg * s * .14, s * .38); g.lineTo(sg * s * .1, s * .6); g.lineTo(sg * s * .05, s * .4); g.fill(); }
        g.restore();
        continue;
      }
      g.save(); g.translate(x0 + 96, cy + hh * .05);
      for (const [ox, sc, dir] of [[-52, .78, 1], [0, 1, -1], [52, .78, 1]]) {
        g.save(); g.translate(ox, 0);
        g.fillStyle = domeFill(g, 0, 0, hh * .6 * sc, '#ffffff', '#8a8a8a'); flameScroll(g, hh * .42 * sc, dir); g.fill();
        g.fillStyle = '#5a5a5a'; g.save(); g.translate(dir * hh * .02, hh * .05); flameScroll(g, hh * .2 * sc, dir); g.fill(); g.restore();
        g.restore();
      }
      g.restore();
    }
    return c;
  }
  function sideHeightWhite() {
    const c = makeCanvas(SSW * SK, SSH * SK), g = c.getContext('2d'); g.scale(SK, SK);
    g.fillStyle = '#000'; g.fillRect(0, 0, SSW, SSH);
    g.fillStyle = '#303030'; g.fillRect(0, BAND0, SSW, BAND1 - BAND0);
    g.fillStyle = '#a0a0a0'; g.fillRect(0, BAND0, SSW, 6); g.fillRect(0, BAND1 - 6, SSW, 6);
    const cy = (BAND0 + BAND1) / 2, hh = BAND1 - BAND0 - 14;
    for (let i = 0; i < 8; i++) {
      const x0 = i * 192;
      if (i % 4 === 2) { // 符牌
        g.fillStyle = '#d0d0d0'; g.fillRect(x0 + 66, BAND0 + 9, 60, hh + 2);
        g.fillStyle = '#585858'; g.fillRect(x0 + 74, BAND0 + 16, 44, hh - 12);
        g.fillStyle = '#eeeeee';
        for (let k = 0; k < 4; k++) { g.fillRect(x0 + 84, BAND0 + 22 + k * 19, 24, 5); g.fillRect(x0 + 94, BAND0 + 20 + k * 19, 5, 13); }
        continue;
      }
      // 祥雲：三個漩渦＋一條雲尾
      g.save(); g.translate(x0 + 96, cy); g.lineCap = 'round';
      g.fillStyle = domeFill(g, 0, hh * .05, 80, '#e0e0e0', '#7a7a7a');
      g.beginPath(); g.ellipse(0, hh * .05, 80, hh * .3, 0, 0, 7); g.fill();
      g.strokeStyle = '#ffffff'; g.lineWidth = 9;
      for (const [x, y, r, d] of [[-42, -2, 20, 1], [0, -14, 26, -1], [42, -2, 20, 1]]) {
        g.beginPath(); for (let a = 0; a < 11; a += .2) { const rr = r * (1 - a / 12); const px = x + Math.cos(a * d) * rr, py = y + Math.sin(a * d) * rr; a ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke();
      }
      g.lineWidth = 7; g.strokeStyle = '#bdbdbd';
      g.beginPath(); g.moveTo(-90, hh * .32); g.bezierCurveTo(-40, hh * .45, 30, hh * .2, 96, hh * .38); g.stroke();
      g.restore();
    }
    return c;
  }
  function makeSide(black) {
    const hc = black ? sideHeightBlack() : sideHeightWhite();
    const pal = black
      ? { lo: [24, 16, 8], mid: [110, 78, 36], hi: [236, 196, 112], spec: [255, 228, 160], patina: [38, 46, 24] }
      : { lo: [26, 30, 32], mid: [104, 112, 112], hi: [222, 228, 224], spec: [230, 255, 255], patina: [30, 70, 70] };
    const out = bakeRelief(hc, pal, { k: 7 * SK, blur: 2 * SK });
    const g = out.getContext('2d'); g.scale(SK, SK);
    // 上唇（頂面材質）
    const lip = g.createLinearGradient(0, 0, 0, BAND0);
    if (black) { lip.addColorStop(0, '#5a4a50'); lip.addColorStop(.3, '#141014'); lip.addColorStop(1, '#050305'); }
    else { lip.addColorStop(0, '#ffffff'); lip.addColorStop(.4, '#dfece6'); lip.addColorStop(1, '#a9bfb8'); }
    g.fillStyle = lip; g.fillRect(0, 0, SSW, BAND0);
    // 發光底環
    const gb = g.createLinearGradient(0, GLOW0, 0, GLOW1);
    if (black) { gb.addColorStop(0, '#2a0303'); gb.addColorStop(.5, '#7a0a06'); gb.addColorStop(1, '#2a0303'); }
    else { gb.addColorStop(0, '#032a30'); gb.addColorStop(.5, '#0a6a78'); gb.addColorStop(1, '#032a30'); }
    g.fillStyle = gb; g.fillRect(0, GLOW0, SSW, GLOW1 - GLOW0);
    g.save(); g.shadowColor = black ? '#ff3020' : '#40f0ff'; g.shadowBlur = 10;
    const gc = black ? '#ff6a4a' : '#a8fbff', my = (GLOW0 + GLOW1) / 2;
    g.fillStyle = gc; g.strokeStyle = gc;
    if (black) { // 符文
      g.font = `bold 18px ${SEAL_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const R = '臨兵闘者皆陣列在前急急如律令鬼門開';
      for (let i = 0; i < 48; i++) g.fillText(R[i % R.length], i * 32 + 16, my + 1);
    } else {
      g.lineWidth = 3; g.beginPath(); g.moveTo(0, my); g.lineTo(SSW, my); g.stroke();
      for (let i = 0; i < 64; i++) { g.beginPath(); g.arc(i * 24 + 12, my, 3.2, 0, 7); g.fill(); }
    }
    g.restore();
    // 下緣
    g.fillStyle = black ? '#0a0608' : '#9fb3ad'; g.fillRect(0, GLOW1, SSW, SSH - GLOW1);
    g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(0, GLOW1, SSW, 1.5);
    return out;
  }


  function makeStoneTop(N) { // 黑石台面＋朱色格線
    const c = makeCanvas(N, N), g = c.getContext('2d');
    g.fillStyle = '#121014'; g.fillRect(0, 0, N, N);
    PRNG = 5; for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${prnd() < .5 ? '255,255,255' : '0,0,0'},${.02 + prnd() * .05})`; g.fillRect(prnd() * N, prnd() * N, 1 + prnd() * 3, 1 + prnd() * 3); }
    g.filter = 'blur(6px)'; for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(60,40,50,${.1 + prnd() * .15})`; g.beginPath(); g.ellipse(prnd() * N, prnd() * N, 20 + prnd() * 60, 10 + prnd() * 30, prnd() * 3, 0, 7); g.fill(); } g.filter = 'none';
    return c;
  }
  function makeLacquer(w, h) { // 朱漆木框
    const c = makeCanvas(w, h), g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#9a1c14'); gr.addColorStop(.5, '#6e0e0a'); gr.addColorStop(1, '#4a0806');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    PRNG = 9; for (let i = 0; i < 160; i++) { g.strokeStyle = `rgba(0,0,0,${.05 + prnd() * .1})`; g.lineWidth = 1 + prnd() * 2; const y = prnd() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * .3, y + prnd() * 6 - 3, w * .7, y + prnd() * 6 - 3, w, y + prnd() * 4 - 2); g.stroke(); }
    return c;
  }
  function makeWall(w, h) { // 台身：上緣朱漆梁＋青銅妖怪浮雕＋下緣暖光＋兩端石柱
    const hc = makeCanvas(w, h), g = hc.getContext('2d');
    g.fillStyle = '#1e1e1e'; g.fillRect(0, 0, w, h);
    const top = h * .16, bot = h * .86;
    g.fillStyle = '#8a8a8a'; g.fillRect(0, top, w, 8); g.fillRect(0, bot - 8, w, 8);
    // 妖怪與雲：重複單元
    const U = 256;
    for (let x0 = 0; x0 < w; x0 += U) {
      const cy = (top + bot) / 2, hh = bot - top;
      g.save(); g.translate(x0 + U / 2, cy);
      // 雲漩渦
      g.strokeStyle = '#bdbdbd'; g.lineWidth = 10; g.lineCap = 'round';
      for (const [x, y, r, d] of [[-90, hh * .2, 22, 1], [92, -hh * .18, 20, -1]]) {
        g.beginPath(); for (let a = 0; a < 11; a += .2) { const rr = r * (1 - a / 12); const px = x + Math.cos(a * d) * rr, py = y + Math.sin(a * d) * rr; a ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke();
      }
      // 妖怪臉（大）
      const s = hh * .36;
      g.fillStyle = '#e6e6e6'; g.beginPath(); g.ellipse(0, 0, s * .8, s * .9, 0, 0, 7); g.fill();
      for (const sg of [1, -1]) { g.beginPath(); g.moveTo(sg * s * .3, -s * .6); g.lineTo(sg * s * .75, -s * 1.25); g.lineTo(sg * s * .65, -s * .3); g.fill(); }
      g.fillStyle = '#444';
      for (const sg of [1, -1]) { g.beginPath(); g.ellipse(sg * s * .3, -s * .12, s * .2, s * .1, sg * -.4, 0, 7); g.fill(); }
      g.beginPath(); g.ellipse(0, s * .45, s * .4, s * .16, 0, 0, 7); g.fill();
      g.fillStyle = '#ffffff'; for (const sg of [1, -1]) { g.beginPath(); g.moveTo(sg * s * .2, s * .34); g.lineTo(sg * s * .14, s * .7); g.lineTo(sg * s * .06, s * .38); g.fill(); }
      // 兩側火焰
      for (const sg of [1, -1]) { g.fillStyle = '#cfcfcf'; flamePath(g, sg * s * 1.35, hh * .3, s * .7, sg * .3); g.fill(); }
      g.restore();
    }
    const out = bakeRelief(hc, { lo: [20, 14, 8], mid: [96, 70, 34], hi: [222, 182, 104], spec: [255, 220, 150], patina: [30, 40, 22] }, { k: 6, blur: 2.2 });
    const o = out.getContext('2d');
    // 上緣梁
    o.drawImage(makeLacquer(w, Math.round(top)), 0, 0);
    o.fillStyle = 'rgba(255,190,120,.35)'; o.fillRect(0, 0, w, 2);
    // 下緣暖光
    const gl = o.createLinearGradient(0, bot - h * .3, 0, bot);
    gl.addColorStop(0, 'rgba(255,150,40,0)'); gl.addColorStop(1, 'rgba(255,170,60,.55)');
    o.globalCompositeOperation = 'lighter'; o.fillStyle = gl; o.fillRect(0, bot - h * .3, w, h * .3); o.globalCompositeOperation = 'source-over';
    // 底座石
    const st = o.createLinearGradient(0, bot, 0, h); st.addColorStop(0, '#3a3438'); st.addColorStop(1, '#141114');
    o.fillStyle = st; o.fillRect(0, bot, w, h - bot);
    // 兩端石柱
    for (const x of [0, w - 70]) {
      const sg = o.createLinearGradient(x, 0, x + 70, 0); sg.addColorStop(0, '#2c272b'); sg.addColorStop(.5, '#4a4247'); sg.addColorStop(1, '#1c181b');
      o.fillStyle = sg; o.fillRect(x, top - 4, 70, h - top + 4);
      o.strokeStyle = 'rgba(0,0,0,.6)'; o.lineWidth = 2; for (let y = top + 30; y < h; y += 34) { o.beginPath(); o.moveTo(x, y); o.lineTo(x + 70, y); o.stroke(); }
    }
    return out;
  }
  function makeStairs(w, h) { // 石階側面紋理（簡單）
    const c = makeCanvas(w, h), g = c.getContext('2d'); g.fillStyle = '#2a2529'; g.fillRect(0, 0, w, h);
    PRNG = 3; for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(0,0,0,${prnd() * .2})`; g.fillRect(prnd() * w, prnd() * h, 3, 3); }
    return c;
  }

  function makeInk(N) {
    const c = makeCanvas(N, N), g = c.getContext('2d'), R = N / 2; PRNG = 41;
    g.fillStyle = '#050307';
    g.beginPath(); for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2, r = R * (.42 + prnd() * .18 + (i % 7 === 0 ? .25 : 0)); i ? g.lineTo(R + Math.cos(a) * r, R + Math.sin(a) * r) : g.moveTo(R + Math.cos(a) * r, R + Math.sin(a) * r); } g.fill();
    for (let i = 0; i < 46; i++) { const a = prnd() * 7, d = R * (.55 + prnd() * .42), r = R * (.015 + prnd() * .05); g.beginPath(); g.arc(R + Math.cos(a) * d, R + Math.sin(a) * d, r, 0, 7); g.fill(); }
    for (let i = 0; i < 14; i++) { const a = prnd() * 7; g.lineWidth = R * .03; g.strokeStyle = '#050307'; g.lineCap = 'round'; g.beginPath(); g.moveTo(R + Math.cos(a) * R * .5, R + Math.sin(a) * R * .5); g.lineTo(R + Math.cos(a) * R * (.75 + prnd() * .2), R + Math.sin(a) * R * (.75 + prnd() * .2)); g.stroke(); }
    return c;
  }
  function makeBurst(N) { // 段 1：亮核＋藍紫火舌＋外圈墨爆（墨邊有紫光）
    const c = makeCanvas(N, N), g = c.getContext('2d'), R = N / 2;
    const core = g.createRadialGradient(R, R, 0, R, R, R * .62);
    core.addColorStop(0, 'rgba(255,255,255,1)'); core.addColorStop(.25, 'rgba(190,230,255,.95)'); core.addColorStop(.6, 'rgba(140,90,255,.55)'); core.addColorStop(1, 'rgba(60,20,160,0)');
    g.fillStyle = core; g.fillRect(0, 0, N, N);
    PRNG = 8;
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI * 2 + prnd() * .3, d = R * (.32 + prnd() * .08);
      flamePath(g, R + Math.cos(a) * d, R + Math.sin(a) * d, R * (.16 + prnd() * .1), a + Math.PI / 2);
      const fg = g.createRadialGradient(R, R, R * .2, R, R, R * .6);
      fg.addColorStop(0, 'rgba(230,240,255,.95)'); fg.addColorStop(.5, i % 2 ? 'rgba(150,110,255,.9)' : 'rgba(90,200,255,.9)'); fg.addColorStop(1, 'rgba(60,30,200,0)');
      g.fillStyle = fg; g.fill();
    }
    // 墨：只留外圈（中間挖空讓亮核透出）
    const ink = makeCanvas(N, N), ig = ink.getContext('2d');
    ig.drawImage(SPR.inkSplat, 0, 0, N, N);
    ig.globalCompositeOperation = 'destination-out';
    const hole = ig.createRadialGradient(R, R, R * .25, R, R, R * .5); hole.addColorStop(0, 'rgba(0,0,0,1)'); hole.addColorStop(1, 'rgba(0,0,0,0)');
    ig.fillStyle = hole; ig.fillRect(0, 0, N, N);
    g.save(); g.shadowColor = 'rgba(170,120,255,1)'; g.shadowBlur = N * .04; g.drawImage(ink, 0, 0); g.restore();
    return c;
  }
  function makeVortex(N) {
    const c = makeCanvas(N, N), g = c.getContext('2d'), R = N / 2;
    for (let i = 0; i < 26; i++) {
      const a0 = i / 26 * Math.PI * 2, r = R * (.62 + (i % 3) * .08);
      g.strokeStyle = i % 2 ? 'rgba(10,4,8,.85)' : 'rgba(200,24,16,.85)'; g.lineWidth = R * (.05 + (i % 4) * .02); g.lineCap = 'round';
      g.beginPath(); g.arc(R, R, r, a0, a0 + .9); g.stroke();
    }
    const sm = makeCanvas(N, N), sg = sm.getContext('2d'); sg.filter = `blur(${N * .012}px)`; sg.drawImage(c, 0, 0); g.clearRect(0, 0, N, N); g.drawImage(sm, 0, 0);
    for (let i = 0; i < 40; i++) { const a = i / 40 * 7, r = R * (.55 + (i * 37 % 11) / 11 * .3); g.fillStyle = 'rgba(8,4,8,.5)'; g.beginPath(); g.ellipse(R + Math.cos(a) * r, R + Math.sin(a) * r, R * .07, R * .03, a + 1.5, 0, 7); g.fill(); }
    const gl = g.createRadialGradient(R, R, R * .4, R, R, R * .7); gl.addColorStop(0, 'rgba(255,90,30,0)'); gl.addColorStop(.6, 'rgba(255,70,20,.75)'); gl.addColorStop(1, 'rgba(120,0,0,0)');
    g.fillStyle = gl; g.fillRect(0, 0, N, N);
    return c;
  }
  function makeDigits(text, size) { // 金色毛筆數字
    const c = makeCanvas(size * text.length * .8 + 40, size * 1.5), g = c.getContext('2d');
    g.font = `900 ${size}px ${SEAL_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const x = c.width / 2, y = c.height / 2;
    g.save(); g.translate(x, y); g.transform(1, 0, -.12, 1, 0, 0);
    g.lineJoin = 'round';
    g.strokeStyle = '#1a0800'; g.lineWidth = size * .2; g.strokeText(text, 0, 0);
    g.strokeStyle = '#7a3a06'; g.lineWidth = size * .1; g.strokeText(text, 0, 0);
    const gr = g.createLinearGradient(0, -size * .5, 0, size * .5);
    gr.addColorStop(0, '#fffbe0'); gr.addColorStop(.32, '#ffd760'); gr.addColorStop(.5, '#c87a12'); gr.addColorStop(.62, '#ffd25a'); gr.addColorStop(1, '#8a4a08');
    g.fillStyle = gr; g.fillText(text, 0, 0);
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(-c.width, -size * .52, c.width * 2, size * .12);
    g.restore();
    return c;
  }

  // ---------- 棋子黑面：晴明五芒星（黑漆＋金星＋朱環） ----------
  // v6 棋子正面（依概念圖）：黑面＝黑漆＋金色雙線五芒星、外圈金點、北斗七星、中央朱玉；白面＝珍珠白瓷＋朱紅狐面描線＋九尾放射紋
  function starPath2(g, x, y, r, rot = -Math.PI / 2) {
    g.beginPath();
    for (let i = 0; i <= 5; i++) { const a = rot + i * 4 * Math.PI / 5; const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.closePath();
  }
  function makeFacePentagram(S) {
    const N = S, m = N / 2, k = N / 512, c = makeCanvas(N, N), g = c.getContext('2d');
    let gr = g.createRadialGradient(m * .8, m * .7, 10 * k, m, m, m);
    gr.addColorStop(0, '#3a2a3a'); gr.addColorStop(.5, '#140a12'); gr.addColorStop(1, '#030103');
    g.fillStyle = gr; g.beginPath(); g.arc(m, m, m, 0, 7); g.fill();
    const gold = g.createLinearGradient(0, m * .3, 0, N - m * .3); gold.addColorStop(0, '#fff0b0'); gold.addColorStop(.5, '#e2a838'); gold.addColorStop(1, '#8a5a14');
    g.strokeStyle = gold; g.lineWidth = 7 * k; g.beginPath(); g.arc(m, m, m * .9, 0, 7); g.stroke();
    g.lineWidth = 2.5 * k; g.beginPath(); g.arc(m, m, m * .82, 0, 7); g.stroke();
    g.fillStyle = gold; for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; g.beginPath(); g.arc(m + Math.cos(a) * m * .86, m + Math.sin(a) * m * .86, (i % 4 ? 2.2 : 4) * k, 0, 7); g.fill(); }
    starPath2(g, m, m, m * .7); g.fillStyle = 'rgba(226,168,56,.12)'; g.fill();
    g.lineJoin = 'round'; g.lineWidth = 11 * k; g.strokeStyle = gold; g.stroke();
    g.lineWidth = 3 * k; g.strokeStyle = '#2a1408'; g.stroke();
    g.beginPath(); g.arc(m, m, m * .7, 0, 7); g.lineWidth = 4 * k; g.strokeStyle = gold; g.stroke();
    const jr = g.createRadialGradient(m - 6 * k, m - 6 * k, 2 * k, m, m, 22 * k); jr.addColorStop(0, '#ff9a80'); jr.addColorStop(1, '#a8140c');
    g.fillStyle = jr; g.beginPath(); g.arc(m, m, 20 * k, 0, 7); g.fill();
    [[.2, -.55], [.32, -.42], [.43, -.33], [.55, -.28], [.6, -.12], [.75, -.1], [.7, -.27]].forEach(([dx, dy]) => { g.fillStyle = '#ffe9a6'; g.beginPath(); g.arc(m + dx * m * .5 - m * .1, m + dy * m * .5 + m * .62, 4 * k, 0, 7); g.fill(); });
    // 隆起感：邊緣壓暗
    const dome = g.createRadialGradient(m * .8, m * .75, m * .2, m, m, m);
    dome.addColorStop(0, 'rgba(255,255,255,0)'); dome.addColorStop(.75, 'rgba(0,0,0,0)'); dome.addColorStop(1, 'rgba(0,0,0,.55)');
    g.fillStyle = dome; g.beginPath(); g.arc(m, m, m, 0, 7); g.fill();
    return c;
  }
  function makeFaceFox(S) {
    const N = S, m = N / 2, k = N / 512, c = makeCanvas(N, N), g = c.getContext('2d');
    let gr = g.createRadialGradient(m * .75, m * .65, 10 * k, m, m, m);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(.55, '#f6efe6'); gr.addColorStop(1, '#d9cdbd');
    g.fillStyle = gr; g.beginPath(); g.arc(m, m, m, 0, 7); g.fill();
    const ir = g.createLinearGradient(0, 0, N, N); ir.addColorStop(0, 'rgba(255,200,230,.18)'); ir.addColorStop(.5, 'rgba(255,255,255,0)'); ir.addColorStop(1, 'rgba(180,210,255,.2)');
    g.fillStyle = ir; g.beginPath(); g.arc(m, m, m, 0, 7); g.fill();
    const zhu = '#c8281e', gold2 = '#c99a3a';
    g.strokeStyle = gold2; g.lineWidth = 7 * k; g.beginPath(); g.arc(m, m, m * .9, 0, 7); g.stroke();
    g.lineWidth = 2.5 * k; g.beginPath(); g.arc(m, m, m * .82, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(200,40,30,.55)'; g.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * .5 + (i - 4) * .3;
      g.lineWidth = 9 * k; g.beginPath();
      g.moveTo(m + Math.cos(a) * m * .5, m + Math.sin(a) * m * .5);
      g.quadraticCurveTo(m + Math.cos(a + .25) * m * .7, m + Math.sin(a + .25) * m * .7, m + Math.cos(a + .1) * m * .78, m + Math.sin(a + .1) * m * .78);
      g.stroke();
    }
    const fr = m * .5, fy = m - 14 * k;
    g.beginPath();
    g.moveTo(m - fr * .95, fy - fr * .3); g.lineTo(m - fr * .72, fy - fr * 1.08); g.lineTo(m - fr * .28, fy - fr * .55);
    g.quadraticCurveTo(m, fy - fr * .66, m + fr * .28, fy - fr * .55);
    g.lineTo(m + fr * .72, fy - fr * 1.08); g.lineTo(m + fr * .95, fy - fr * .3);
    g.quadraticCurveTo(m + fr * .8, fy + fr * .4, m, fy + fr * 1.0);
    g.quadraticCurveTo(m - fr * .8, fy + fr * .4, m - fr * .95, fy - fr * .3);
    g.closePath();
    g.fillStyle = '#fffaf3'; g.fill(); g.lineWidth = 8 * k; g.strokeStyle = zhu; g.lineJoin = 'round'; g.stroke();
    g.fillStyle = zhu;
    for (const sx of [-1, 1]) {
      g.beginPath(); g.moveTo(m + sx * 18 * k, m - 4 * k); g.quadraticCurveTo(m + sx * 50 * k, m - 30 * k, m + sx * 92 * k, m - 32 * k); g.quadraticCurveTo(m + sx * 62 * k, m - 8 * k, m + sx * 18 * k, m - 4 * k); g.fill();
      g.beginPath(); g.moveTo(m + sx * 60 * k, m - 100 * k); g.lineTo(m + sx * 82 * k, m - 138 * k); g.lineTo(m + sx * 92 * k, m - 92 * k); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(m + sx * 30 * k, m + 40 * k); g.quadraticCurveTo(m + sx * 70 * k, m + 36 * k, m + sx * 95 * k, m + 10 * k); g.lineWidth = 6 * k; g.strokeStyle = zhu; g.stroke();
    }
    g.beginPath(); g.moveTo(m - 6 * k, m - 70 * k); g.lineTo(m, m - 46 * k); g.lineTo(m + 6 * k, m - 70 * k); g.fill();
    g.fillStyle = '#1a0606'; g.beginPath(); g.ellipse(m, m + 74 * k, 9 * k, 6 * k, 0, 0, 7); g.fill();
    g.fillStyle = gold2; g.beginPath(); g.arc(m, m - 84 * k, 6 * k, 0, 7); g.fill();
    const dome = g.createRadialGradient(m * .8, m * .75, m * .2, m, m, m);
    dome.addColorStop(0, 'rgba(255,255,255,0)'); dome.addColorStop(.75, 'rgba(0,0,0,0)'); dome.addColorStop(1, 'rgba(90,70,50,.35)');
    g.fillStyle = dome; g.beginPath(); g.arc(m, m, m, 0, 7); g.fill();
    return c;
  }
  // v6 棋子側面「青海波蒔繪」：上半（A 面側）黑漆金波、下半（B 面側）白瓷朱波，中間金線，展開成長條再依圓周角度切片貼上
  function makeSideStrip() {
    const SW = 1200, SH = 140, c = makeCanvas(SW, SH), g = c.getContext('2d'), half = SH / 2;
    let gr = g.createLinearGradient(0, 0, 0, half); gr.addColorStop(0, '#2a1c26'); gr.addColorStop(.5, '#0c060a'); gr.addColorStop(1, '#1a1016');
    g.fillStyle = gr; g.fillRect(0, 0, SW, half);
    gr = g.createLinearGradient(0, half, 0, SH); gr.addColorStop(0, '#fffdf8'); gr.addColorStop(.6, '#f1e9dc'); gr.addColorStop(1, '#e2d6c4');
    g.fillStyle = gr; g.fillRect(0, half, SW, half);
    g.lineCap = 'round';
    for (const [y0, col, lw] of [[0, '#e2b04a', 3.2], [half, 'rgba(200,40,30,.85)', 2.8]]) {
      g.save(); g.beginPath(); g.rect(0, y0 + 6, SW, half - 12); g.clip(); g.strokeStyle = col; g.lineWidth = lw;
      const r = 30;
      for (let row = -1; row < 4; row++) for (let i = -1; i < SW / (r * 2) + 2; i++) {
        const cx = i * r * 2 + (row % 2 ? r : 0), cy = y0 + 14 + row * r * .62 + r;
        for (let q = 3; q >= 1; q--) { g.beginPath(); g.arc(cx, cy, r * q / 3, Math.PI, 0); g.stroke(); }
      }
      g.restore();
    }
    g.fillStyle = '#b8862e'; g.fillRect(0, half - 5, SW, 10);
    g.fillStyle = '#ffe39a'; g.fillRect(0, half - 4, SW, 2.5); g.fillRect(0, half + 1.5, SW, 2.5);
    g.fillStyle = 'rgba(226,176,74,.9)'; g.fillRect(0, 0, SW, 3); g.fillRect(0, SH - 3, SW, 3);
    return c;
  }
  // ---------- 側面浮雕（金色壓印：上緣亮、下緣暗） ----------
  function foxMaskPath(g, cx, cy, r) {
    g.beginPath();
    g.moveTo(cx - r * .95, cy - r * .35); g.lineTo(cx - r * .7, cy - r * 1.05); g.lineTo(cx - r * .25, cy - r * .55);
    g.quadraticCurveTo(cx, cy - r * .68, cx + r * .25, cy - r * .55);
    g.lineTo(cx + r * .7, cy - r * 1.05); g.lineTo(cx + r * .95, cy - r * .35);
    g.quadraticCurveTo(cx + r * .85, cy + r * .35, cx, cy + r * .95);
    g.quadraticCurveTo(cx - r * .85, cy + r * .35, cx - r * .95, cy - r * .35);
    g.closePath();
  }
  // 陰刻（刻進去）：上緣內壁是陰影、下緣內壁反光；五芒星刻在黑漆上填金，狐面刻在白瓷上填朱
  function makeEmblem(kind) {
    const S = 96, c = makeCanvas(S, S), g = c.getContext('2d'), m = S / 2;
    const star = kind === 'star';
    const shape = (dx = 0, dy = 0) => star ? starPath(g, m + dx, m + 2 + dy, S * .46) : foxMaskPath(g, m + dx, m + 12 + dy, S * .42);
    g.lineJoin = 'round';
    shape(0, 1.5); g.fillStyle = star ? 'rgba(255,240,200,.55)' : 'rgba(255,255,255,.95)'; g.fill();   // 下緣反光
    shape(0, -2); g.fillStyle = 'rgba(0,0,0,.9)'; g.fill();                                            // 上緣陰影
    const gd = g.createLinearGradient(0, 10, 0, S - 10);
    if (star) { gd.addColorStop(0, '#a8701c'); gd.addColorStop(.45, '#f0c35a'); gd.addColorStop(1, '#fff0b8'); }
    else { gd.addColorStop(0, '#7a1410'); gd.addColorStop(.5, '#c8312a'); gd.addColorStop(1, '#ff7a5a'); }
    g.save(); shape(); g.clip();
    g.fillStyle = gd; g.fillRect(0, 0, S, S);
    shape(0, 5); g.fillStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.45)'; g.stroke(); // 內壁深度
    g.restore();
    if (star) { starPath(g, m, m + 2, S * .44); g.strokeStyle = '#ffe9a6'; g.lineWidth = 1.5; g.stroke(); }
    else {
      foxMaskPath(g, m, m + 12, S * .42); g.strokeStyle = '#ffd9c8'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#fff6ec';
      for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(m + sx * 6, m + 12); g.quadraticCurveTo(m + sx * 14, m + 4, m + sx * 24, m + 2); g.quadraticCurveTo(m + sx * 18, m + 12, m + sx * 6, m + 12); g.fill(); }
      g.fillStyle = '#fff6ec'; g.beginPath(); g.moveTo(m - 22, m - 10); g.lineTo(m - 17, m - 26); g.lineTo(m - 11, m - 12); g.moveTo(m + 22, m - 10); g.lineTo(m + 17, m - 26); g.lineTo(m + 11, m - 12); g.fill();
      g.fillStyle = '#2a0808'; g.beginPath(); g.arc(m, m + 28, 3, 0, 7); g.fill();
    }
    return c;
  }
  function makeShadow() {
    const c = makeCanvas(64, 64), g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    gr.addColorStop(0, 'rgba(20,6,2,.75)'); gr.addColorStop(.55, 'rgba(20,6,2,.45)'); gr.addColorStop(1, 'rgba(20,6,2,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return c;
  }
  // ---------- 新落子的符印：朔夜＝金色晴明桔梗印、玉藻前＝紫焰狐面印（透明底、發光） ----------
  function makeSigil(kind) {
    const S = 256, c = makeCanvas(S, S), g = c.getContext('2d'), m = S / 2;
    const col = kind === 'star' ? [255, 205, 110] : [190, 120, 255];
    const glo = g.createRadialGradient(m, m, 0, m, m, m);
    glo.addColorStop(0, `rgba(${col},.45)`); glo.addColorStop(.6, `rgba(${col},.12)`); glo.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = glo; g.fillRect(0, 0, S, S);
    g.lineJoin = 'round'; g.lineCap = 'round';
    const strokeAll = w => {
      g.strokeStyle = `rgba(${col},.55)`; g.lineWidth = w * 3; g.stroke();
      g.strokeStyle = 'rgba(255,252,240,.98)'; g.lineWidth = w; g.stroke();
    };
    g.beginPath(); g.arc(m, m, m * .9, 0, Math.PI * 2); strokeAll(5);
    g.beginPath(); g.arc(m, m, m * .78, 0, Math.PI * 2); strokeAll(2.5);
    g.font = `bold ${Math.round(S * .07)}px ${SEAL_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const words = kind === 'star' ? '急急如律令・臨兵鬪者皆陣列在前・' : '妖狐九尾・千年魅影・月下翻天・';
    g.fillStyle = `rgba(${col},.95)`;
    for (let i = 0; i < words.length; i++) {
      const a = i / words.length * Math.PI * 2 - Math.PI / 2;
      g.save(); g.translate(m + Math.cos(a) * m * .84, m + Math.sin(a) * m * .84); g.rotate(a + Math.PI / 2); g.fillText(words[i], 0, 0); g.restore();
    }
    if (kind === 'star') { starPath(g, m, m, m * .7); strokeAll(6); }
    else { foxMaskPath(g, m, m + m * .1, m * .6); strokeAll(6); g.beginPath(); g.moveTo(m - 30, m + 8); g.lineTo(m - 10, m + 14); g.moveTo(m + 30, m + 8); g.lineTo(m + 10, m + 14); strokeAll(4); }
    return c;
  }

  // ---------- v5 精緻妖怪剪影：10 種 × 4 格走路動作 × 2 種畫風（水墨／紅輪廓光），載入時畫好 ----------
  //  座標：地面 y=0、身高約 100 單位、面向左（隊伍由右往左走）
  const YK_KINDS = 10, YK_FRAMES = 4;
  function yokaiBody(g, kind, ph, ink, line, eye) {
    const sw = Math.sin(ph), cw = Math.cos(ph), bob = Math.abs(sw) * 3;
    const legs = (x, top, len, w) => { // 兩腳交錯
      g.save(); g.translate(x - 5, -top); g.rotate(sw * .35); g.fillRect(-w / 2, 0, w, len); g.fillRect(-w / 2 - 3, len - 3, w + 6, 4); g.restore();
      g.save(); g.translate(x + 5, -top); g.rotate(-sw * .35); g.fillRect(-w / 2, 0, w, len); g.fillRect(-w / 2 - 3, len - 3, w + 6, 4); g.restore();
    };
    const strokes = arr => { g.strokeStyle = line; g.lineWidth = 1.6; g.lineCap = 'round'; g.beginPath(); for (const [a, b, c, d] of arr) { g.moveTo(a, b); g.lineTo(c, d); } g.stroke(); };
    g.fillStyle = ink;
    switch (kind) {
      case 0: { // 唐傘小僧：單腳跳、獨眼、長舌
        const hop = Math.abs(Math.sin(ph)) * 12;
        g.translate(0, -hop);
        g.beginPath(); g.moveTo(-40, -52); g.quadraticCurveTo(-30, -96, 0, -104); g.quadraticCurveTo(30, -96, 40, -52); g.quadraticCurveTo(0, -60, -40, -52); g.fill();
        strokes([[0, -104, -30, -55], [0, -104, -12, -57], [0, -104, 12, -57], [0, -104, 30, -55]]);
        g.fillRect(-2, -56, 4, 50); g.fillRect(-6, -8, 12, 8);
        g.fillStyle = eye; g.beginPath(); g.ellipse(-6, -80, 7, 9, 0, 0, 7); g.fill();
        g.fillStyle = ink; g.beginPath(); g.arc(-7, -80, 3.2, 0, 7); g.fill();
        g.fillStyle = '#c8312a'; g.beginPath(); g.moveTo(-10, -66); g.quadraticCurveTo(-22, -52 + sw * 4, -16, -40); g.quadraticCurveTo(-12, -54, -4, -66); g.fill();
        break;
      }
      case 1: { // 提燈妖：燈籠臉、燈火
        g.translate(0, -bob - 8);
        g.fillRect(-3, -112, 6, 10); g.fillRect(-14, -104, 28, 5);
        g.beginPath(); g.ellipse(0, -72, 26, 32, 0, 0, 7); g.fill();
        g.fillRect(-14, -44, 28, 5);
        g.globalAlpha = .9; const lg = g.createRadialGradient(0, -72, 2, 0, -72, 30); lg.addColorStop(0, 'rgba(255,190,90,.95)'); lg.addColorStop(1, 'rgba(255,120,40,.15)');
        g.fillStyle = lg; g.beginPath(); g.ellipse(0, -72, 24, 30, 0, 0, 7); g.fill(); g.globalAlpha = 1;
        strokes([[-24, -82, 24, -82], [-25, -70, 25, -70], [-23, -58, 23, -58]]);
        g.fillStyle = ink; g.beginPath(); g.moveTo(-14, -62); g.quadraticCurveTo(0, -48, 14, -62); g.quadraticCurveTo(0, -56, -14, -62); g.fill();
        g.beginPath(); g.ellipse(-9, -78, 4, 6, 0, 0, 7); g.ellipse(9, -78, 4, 6, 0, 0, 7); g.fill();
        g.fillStyle = ink; g.save(); g.translate(0, 8); legs(0, 44, 30, 5); g.restore();
        break;
      }
      case 2: { // 赤鬼：角、狼牙棒、虎皮
        g.translate(0, -bob);
        legs(0, 40, 40, 10);
        g.beginPath(); g.moveTo(-26, -88); g.quadraticCurveTo(-30, -60, -20, -38); g.lineTo(20, -38); g.quadraticCurveTo(30, -60, 26, -88); g.closePath(); g.fill();
        g.beginPath(); g.arc(-2, -98, 16, 0, 7); g.fill();
        g.beginPath(); g.moveTo(-10, -110); g.quadraticCurveTo(-16, -124, -12, -132); g.lineTo(-4, -112); g.moveTo(8, -110); g.quadraticCurveTo(14, -124, 12, -132); g.lineTo(2, -112); g.fill();
        g.fillStyle = '#c99a3a'; g.fillRect(-21, -46, 42, 10); g.fillStyle = ink; for (let i = -18; i < 20; i += 8) g.fillRect(i, -46, 3, 10);
        g.save(); g.translate(18, -84); g.rotate(-.9 + cw * .08); g.fillStyle = ink; g.fillRect(-4, -54, 9, 60); g.beginPath(); g.ellipse(0, -56, 9, 16, 0, 0, 7); g.fill();
        g.fillStyle = line; for (let i = 0; i < 4; i++) { g.fillRect(-9, -66 + i * 7, 3, 3); g.fillRect(7, -66 + i * 7, 3, 3); } g.restore();
        g.fillStyle = eye; g.fillRect(-10, -101, 5, 3); g.fillRect(2, -101, 5, 3);
        g.fillStyle = '#fff'; g.fillRect(-7, -90, 3, 4); g.fillRect(3, -90, 3, 4);
        strokes([[-18, -80, -10, -60], [18, -80, 10, -60]]);
        break;
      }
      case 3: { // 狐面行者：狐面、錫杖、尾巴
        g.translate(0, -bob);
        g.beginPath(); g.moveTo(14, -40); g.quadraticCurveTo(44, -44 + sw * 6, 40, -78); g.quadraticCurveTo(30, -56, 12, -54); g.fill();
        g.beginPath(); g.moveTo(-18, -86); g.lineTo(18, -86); g.lineTo(24, -4); g.lineTo(-24, -4); g.closePath(); g.fill();
        g.fillRect(-12, -6, 9, 6); g.fillRect(4, -6, 9, 6);
        g.beginPath(); g.arc(0, -96, 12, 0, 7); g.fill();
        g.fillStyle = '#f4ecdc'; g.beginPath(); g.moveTo(-12, -100); g.lineTo(-9, -116); g.lineTo(-3, -104); g.lineTo(3, -104); g.lineTo(9, -116); g.lineTo(12, -100); g.quadraticCurveTo(8, -86, -1, -84); g.quadraticCurveTo(-10, -86, -12, -100); g.fill();
        g.fillStyle = '#c8312a'; g.fillRect(-8, -98, 5, 2); g.fillRect(3, -98, 5, 2); g.fillRect(-1, -106, 2, 4);
        g.fillStyle = ink; g.save(); g.translate(-20, -70); g.rotate(-.08 + sw * .05); g.fillRect(-1.5, -50, 3, 116);
        g.strokeStyle = ink; g.lineWidth = 2.5; g.beginPath(); g.ellipse(0, -56, 9, 11, 0, 0, 7); g.stroke(); g.restore();
        strokes([[-14, -70, -18, -20], [10, -70, 14, -20], [-20, -30, 20, -30]]);
        break;
      }
      case 4: { // 轆轤首：脖子伸縮
        g.translate(0, -bob * .5);
        g.beginPath(); g.moveTo(-16, -66); g.lineTo(16, -66); g.lineTo(26, -2); g.lineTo(-26, -2); g.closePath(); g.fill();
        const nx = -24 + sw * 10, ny = -132 - cw * 8;
        g.strokeStyle = ink; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -66); g.bezierCurveTo(10, -96, nx + 30, ny + 20, nx, ny); g.stroke();
        g.beginPath(); g.arc(nx, ny, 11, 0, 7); g.fill(); g.beginPath(); g.arc(nx + 6, ny - 10, 7, 0, 7); g.fill();
        g.fillStyle = eye; g.fillRect(nx - 7, ny - 2, 4, 2);
        strokes([[-12, -60, -18, -10], [12, -60, 18, -10], [-20, -36, 20, -36]]);
        break;
      }
      case 5: { // 骸骨武者
        g.translate(0, -bob);
        g.strokeStyle = ink; g.lineCap = 'round';
        g.lineWidth = 5; g.beginPath(); g.moveTo(0, -84); g.lineTo(0, -40);
        g.moveTo(0, -40); g.lineTo(-6 + sw * 10, -20); g.lineTo(-4 + sw * 14, 0); g.moveTo(0, -40); g.lineTo(6 - sw * 10, -20); g.lineTo(4 - sw * 14, 0);
        g.moveTo(-14, -78); g.lineTo(-20, -56 + cw * 4); g.lineTo(-30, -44); g.moveTo(14, -78); g.lineTo(22, -58); g.lineTo(18, -44); g.stroke();
        g.lineWidth = 3; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(0, -76 + i * 8, 13 - i, 3, 0, 0, Math.PI); g.stroke(); }
        g.beginPath(); g.arc(-2, -96, 12, 0, 7); g.fill(); g.fillRect(-9, -88, 13, 8);
        g.fillStyle = eye; g.beginPath(); g.arc(-7, -97, 3, 0, 7); g.arc(2, -97, 3, 0, 7); g.fill();
        g.save(); g.translate(-30, -44); g.rotate(-1.1); g.fillStyle = line; g.fillRect(-2, -50, 4, 50); g.fillStyle = ink; g.fillRect(-6, 0, 12, 3); g.restore();
        break;
      }
      case 6: { // 天狗：翅膀、長鼻、羽扇
        g.translate(0, -bob);
        const fl = sw * .25;
        g.save(); g.translate(8, -78); g.rotate(-.3 + fl); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(40, -40, 58, -6); g.lineTo(46, 0); g.lineTo(50, 10); g.lineTo(36, 10); g.lineTo(38, 22); g.quadraticCurveTo(14, 18, 0, 10); g.fill(); g.restore();
        legs(0, 34, 30, 7); g.fillRect(-14, -2, 10, 4); g.fillRect(4, -2, 10, 4);
        g.beginPath(); g.moveTo(-18, -84); g.lineTo(18, -84); g.lineTo(22, -30); g.lineTo(-22, -30); g.closePath(); g.fill();
        g.beginPath(); g.arc(0, -94, 12, 0, 7); g.fill();
        g.fillStyle = '#b02a20'; g.beginPath(); g.moveTo(-8, -96); g.lineTo(-30, -92); g.lineTo(-8, -90); g.fill();
        g.fillStyle = ink; g.fillRect(-5, -112, 10, 8);
        g.save(); g.translate(-22, -70); g.rotate(-.4 + cw * .3); g.beginPath(); g.moveTo(0, 0); g.lineTo(-18, -26); g.quadraticCurveTo(-6, -34, 6, -26); g.closePath(); g.fill(); g.restore();
        g.fillStyle = eye; g.fillRect(-7, -97, 4, 2);
        strokes([[-14, -76, -16, -36], [12, -76, 14, -36]]);
        break;
      }
      case 7: { // 貓又：雙尾、頭頂手巾
        g.translate(0, -bob);
        for (const k of [0, 1]) { g.strokeStyle = ink; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(12, -30); g.quadraticCurveTo(34 + k * 8, -40, 30 + k * 12 + sw * 6, -80 + k * 8); g.stroke(); }
        legs(0, 26, 24, 8);
        g.beginPath(); g.ellipse(0, -48, 18, 26, 0, 0, 7); g.fill();
        g.beginPath(); g.arc(-2, -82, 14, 0, 7); g.fill();
        g.beginPath(); g.moveTo(-14, -88); g.lineTo(-12, -104); g.lineTo(-4, -94); g.moveTo(10, -88); g.lineTo(10, -104); g.lineTo(2, -94); g.fill();
        g.fillStyle = '#e8e0cc'; g.fillRect(-16, -100, 30, 6);
        g.fillStyle = eye; g.beginPath(); g.ellipse(-8, -84, 3, 2, 0, 0, 7); g.ellipse(3, -84, 3, 2, 0, 0, 7); g.fill();
        strokes([[-16, -76, -28, -78], [-16, -74, -28, -72]]);
        g.fillStyle = ink; g.save(); g.translate(-14, -56); g.rotate(-.8 + cw * .2); g.fillRect(-3, -18, 6, 20); g.restore();
        break;
      }
      case 8: { // 河童：龜殼、頭頂皿、鳥嘴
        g.translate(0, -bob);
        legs(0, 28, 26, 8);
        g.beginPath(); g.ellipse(8, -50, 24, 28, .2, 0, 7); g.fill();
        g.beginPath(); g.ellipse(-4, -52, 16, 24, 0, 0, 7); g.fill();
        g.beginPath(); g.arc(-8, -84, 13, 0, 7); g.fill();
        g.fillStyle = '#a8c8a0'; g.beginPath(); g.ellipse(-8, -97, 9, 3, 0, 0, 7); g.fill();
        g.fillStyle = '#d6a84a'; g.beginPath(); g.moveTo(-18, -84); g.lineTo(-30, -80); g.lineTo(-18, -77); g.fill();
        g.fillStyle = eye; g.beginPath(); g.arc(-12, -88, 2.5, 0, 7); g.fill();
        strokes([[0, -70, 22, -30], [10, -74, 28, -44], [16, -40, -2, -30]]);
        g.fillStyle = ink; g.save(); g.translate(-14, -60); g.rotate(-.6 + sw * .3); g.fillRect(-3, 0, 6, 22); g.restore();
        break;
      }
      default: { // 一反木綿：飄動的長布
        g.translate(0, -30 - Math.sin(ph) * 6);
        g.beginPath();
        for (let i = 0; i <= 14; i++) { const u = i / 14, x = -30 + u * 80, y = -60 + Math.sin(u * 5 + ph * 2) * 12 - u * 20; i ? g.lineTo(x, y - 8) : g.moveTo(x, y - 8); }
        for (let i = 14; i >= 0; i--) { const u = i / 14, x = -30 + u * 80, y = -60 + Math.sin(u * 5 + ph * 2) * 12 - u * 20; g.lineTo(x, y + 8); }
        g.closePath(); g.fillStyle = '#ece4d2'; g.fill(); g.strokeStyle = ink; g.lineWidth = 2; g.stroke();
        g.fillStyle = ink; g.beginPath(); g.arc(-22, -72, 2.6, 0, 7); g.arc(-14, -73, 2.6, 0, 7); g.fill();
        g.strokeStyle = line; g.beginPath(); g.moveTo(-20, -60); g.lineTo(40, -82); g.stroke();
      }
    }
  }
  const YK = { ink: [], rim: [] };
  function buildYokai() {
    for (const style of ['ink', 'rim']) {
      const big = style === 'rim', PW = big ? 330 : 220, PH = big ? 450 : 300, SC = big ? 2.7 : 1.8, NF = big ? 2 : YK_FRAMES;   // 大奧義用的畫大一點（放大不糊），只要 2 格
      for (let k = 0; k < YK_KINDS; k++) {
        const fr = [];
        for (let f = 0; f < NF; f++) {
          const c = makeCanvas(PW, PH), g = c.getContext('2d');
          g.translate(PW / 2, PH - 14); g.scale(SC, SC);
          if (style === 'rim') { g.shadowColor = 'rgba(255,40,30,.95)'; g.shadowBlur = 14; }
          yokaiBody(g, k, f / NF * Math.PI * 2, style === 'rim' ? '#090406' : '#1a120d', style === 'rim' ? 'rgba(255,80,60,.8)' : 'rgba(130,110,90,.9)', style === 'rim' ? '#ff3a28' : '#d8382a');
          fr.push(c);
        }
        YK[style].push(fr);
      }
    }
  }
  // 地面在 groundY、身高約 h 像素
  function drawYokai(kind, phase, x, groundY, h, style = 'ink', flip = false) {
    const fr = YK[style][kind % YK_KINDS]; if (!fr) return;
    const im = fr[Math.floor(((phase % 1) + 1) % 1 * fr.length)];
    const big = style === 'rim', sc = h / (100 * (big ? 2.7 : 1.8)), w = (big ? 330 : 220) * sc, hh = (big ? 450 : 300) * sc;
    if (flip) { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.drawImage(im, -w / 2, groundY - hh + 14 * sc, w, hh); ctx.restore(); }
    else ctx.drawImage(im, x - w / 2, groundY - hh + 14 * sc, w, hh);
  }

  // ---------- 鬼火（紫）、靈火（金） ----------
  function makeFlame(rgb, core) {
    const c = makeCanvas(48, 72), g = c.getContext('2d');
    const layer = (scale, color) => {
      g.save(); g.translate(24, 50); g.scale(scale, scale);
      g.beginPath(); g.moveTo(0, -46); g.bezierCurveTo(14, -24, 18, -6, 12, 6);
      g.bezierCurveTo(6, 16, -6, 16, -12, 6); g.bezierCurveTo(-18, -6, -14, -24, 0, -46); g.closePath();
      g.fillStyle = color; g.fill(); g.restore();
    };
    const gl = g.createRadialGradient(24, 46, 2, 24, 40, 32);
    gl.addColorStop(0, `rgba(${rgb},.5)`); gl.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gl; g.fillRect(0, 0, 48, 72);
    layer(1, `rgba(${rgb},.75)`); layer(.62, core); layer(.3, 'rgba(255,255,255,.95)');
    return c;
  }

  // ---------- 紅葉 ----------
  function makeMomiji(color) {
    const c = makeCanvas(32, 32), g = c.getContext('2d');
    g.translate(16, 18); g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * .42, r = i === 3 ? 14 : (i === 0 || i === 6 ? 8 : 12);
      const a2 = a + .21;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      g.lineTo(Math.cos(a2) * r * .45, Math.sin(a2) * r * .45);
    }
    g.lineTo(0, 4); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(80,10,0,.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 10); g.lineTo(0, -10); g.stroke();
    return c;
  }

  // ---------- 提燈 ----------
  function makeLantern() {
    const c = makeCanvas(40, 64), g = c.getContext('2d');
    const gl = g.createRadialGradient(20, 34, 2, 20, 34, 30);
    gl.addColorStop(0, 'rgba(255,190,100,.6)'); gl.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = gl; g.fillRect(0, 0, 40, 64);
    g.fillStyle = '#2a1608'; g.fillRect(12, 10, 16, 4); g.fillRect(12, 54, 16, 4);
    const body = g.createLinearGradient(8, 0, 32, 0);
    body.addColorStop(0, '#b3261c'); body.addColorStop(.5, '#ff7a3a'); body.addColorStop(1, '#b3261c');
    g.fillStyle = body; g.beginPath(); g.ellipse(20, 34, 12, 20, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(60,10,0,.5)'; g.lineWidth = 1;
    for (let i = -3; i <= 3; i++) { g.beginPath(); g.ellipse(20, 34 + i * 5, 12 * Math.sqrt(1 - (i * 5 / 20) ** 2), 1.5, 0, 0, Math.PI * 2); g.stroke(); }
    g.fillStyle = 'rgba(40,10,0,.8)'; g.font = `bold 11px ${SEAL_FONT}`; g.textAlign = 'center'; g.fillText('祭', 20, 38);
    return c;
  }

  // ---------- 式神（紙人形） ----------
  function makeShikigami() {
    const c = makeCanvas(40, 56), g = c.getContext('2d');
    g.fillStyle = '#fbf7ec'; g.strokeStyle = 'rgba(120,100,70,.6)'; g.lineWidth = 1;
    g.beginPath();
    g.arc(20, 10, 7, 0, Math.PI * 2);
    g.moveTo(8, 20); g.lineTo(32, 20); g.lineTo(38, 30); g.lineTo(28, 30); g.lineTo(28, 54); g.lineTo(21, 54); g.lineTo(20, 40);
    g.lineTo(19, 54); g.lineTo(12, 54); g.lineTo(12, 30); g.lineTo(2, 30); g.closePath();
    g.fill(); g.stroke();
    g.fillStyle = 'rgba(214,52,40,.9)'; g.beginPath(); g.arc(20, 28, 3, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(214,52,40,.7)'; g.beginPath(); g.moveTo(16, 36); g.lineTo(24, 46); g.moveTo(24, 36); g.lineTo(16, 46); g.stroke();
    return c;
  }

  // ---------- 地面五芒星法陣 ----------
  function makeMagicCircle(S) {
    const c = makeCanvas(S, S), g = c.getContext('2d'), m = S / 2;
    g.strokeStyle = 'rgba(255,210,130,.9)'; g.lineWidth = 3;
    for (const r of [.98, .9, .62]) { g.beginPath(); g.arc(m, m, m * r, 0, Math.PI * 2); g.stroke(); }
    g.lineWidth = 4; starPath(g, m, m, m * .88); g.stroke();
    g.fillStyle = 'rgba(255,215,140,.9)';
    g.font = `bold ${Math.round(S * .05)}px ${SEAL_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const trig = '乾兌離震巽坎艮坤';
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 - Math.PI / 2;
      g.save(); g.translate(m + Math.cos(a) * m * .94, m + Math.sin(a) * m * .94); g.rotate(a + Math.PI / 2);
      g.fillText(trig[i], 0, 0); g.restore();
    }
    g.lineWidth = 1.5;
    for (let i = 0; i < 72; i++) {
      const a = i / 72 * Math.PI * 2, r1 = m * .62, r2 = m * (i % 2 ? .66 : .7);
      g.beginPath(); g.moveTo(m + Math.cos(a) * r1, m + Math.sin(a) * r1); g.lineTo(m + Math.cos(a) * r2, m + Math.sin(a) * r2); g.stroke();
    }
    return c;
  }

  // ---------- 四神紋章 ----------
  const FOUR_GODS = [
    { name: '玄武', row: 0, col: 0, rgb: [140, 170, 210] },
    { name: '青龍', row: 0, col: 7, rgb: [80, 200, 170], kimon: true },   // 東北角＝鬼門
    { name: '朱雀', row: 7, col: 7, rgb: [255, 100, 70] },
    { name: '白虎', row: 7, col: 0, rgb: [235, 235, 245] }
  ];
  function makeGodSeal(god) {
    const c = makeCanvas(96, 96), g = c.getContext('2d');
    const gl = g.createRadialGradient(48, 48, 10, 48, 48, 48);
    gl.addColorStop(0, `rgba(${god.rgb},.55)`); gl.addColorStop(1, `rgba(${god.rgb},0)`);
    g.fillStyle = gl; g.fillRect(0, 0, 96, 96);
    g.strokeStyle = `rgb(${god.rgb})`; g.lineWidth = 3; g.beginPath(); g.arc(48, 48, 34, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 1.2; g.beginPath(); g.arc(48, 48, 29, 0, Math.PI * 2); g.stroke();
    g.fillStyle = `rgb(${god.rgb})`; g.font = `bold 22px ${SEAL_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(god.name[0], 48, 38); g.fillText(god.name[1], 48, 60);
    return c;
  }

  // ---------- 和紙 ----------
  function makeWashi(w, h) {
    const c = makeCanvas(w, h), g = c.getContext('2d');
    const img = g.createImageData(w, h), d = img.data;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const n = fbm(x / 40, y / 40, 3, 3), f = hash2(x, y, 41);
        const v = 232 + 14 * n - (f > .985 ? 30 : 0);
        const i = (y * w + x) * 4;
        d[i] = v; d[i + 1] = v - 12; d[i + 2] = v - 34; d[i + 3] = 255;
      }
    g.putImageData(img, 0, 0);
    const e = g.createLinearGradient(0, 0, 0, h);
    e.addColorStop(0, 'rgba(120,80,30,.35)'); e.addColorStop(.08, 'rgba(120,80,30,0)');
    e.addColorStop(.92, 'rgba(120,80,30,0)'); e.addColorStop(1, 'rgba(120,80,30,.35)');
    g.fillStyle = e; g.fillRect(0, 0, w, h);
    return c;
  }

  // ---------- 百鬼剪影（開場繪卷用） ----------
  function drawYokaiSilhouette(g, kind, x, y, h, t) {
    g.save(); g.translate(x, y); g.scale(h / 100, h / 100);
    const bob = Math.sin(t * .008 + x * .05) * 2.5;
    g.translate(0, bob);
    g.fillStyle = '#16100c';
    switch (kind % 6) {
      case 0: // 提燈小僧
        g.beginPath(); g.arc(0, -78, 11, 0, 7); g.fill();
        g.beginPath(); g.moveTo(-14, -66); g.lineTo(14, -66); g.lineTo(18, -10); g.lineTo(-18, -10); g.fill();
        g.fillRect(-12, -10, 8, 10); g.fillRect(4, -10, 8, 10);
        g.fillRect(14, -60, 3, -30); g.fillStyle = '#ff8a3a'; g.beginPath(); g.ellipse(22, -92, 7, 10, 0, 0, 7); g.fill();
        break;
      case 1: // 唐傘
        g.beginPath(); g.moveTo(-34, -40); g.quadraticCurveTo(0, -96, 34, -40); g.closePath(); g.fill();
        g.fillRect(-2, -40, 4, 40);
        g.fillStyle = '#ffd36b'; g.beginPath(); g.ellipse(0, -58, 6, 4, 0, 0, 7); g.fill();
        g.fillStyle = '#c8312a'; g.fillRect(-3, -32, 6, 12);
        break;
      case 2: // 鬼
        g.beginPath(); g.arc(0, -82, 14, 0, 7); g.fill();
        g.beginPath(); g.moveTo(-8, -94); g.lineTo(-12, -110); g.lineTo(-2, -96); g.moveTo(8, -94); g.lineTo(12, -110); g.lineTo(2, -96); g.fill();
        g.beginPath(); g.moveTo(-24, -68); g.lineTo(24, -68); g.lineTo(20, -12); g.lineTo(-20, -12); g.fill();
        g.fillRect(-16, -12, 11, 12); g.fillRect(5, -12, 11, 12);
        g.save(); g.translate(24, -60); g.rotate(-.6); g.fillRect(-3, -40, 7, 44); g.restore();
        g.fillStyle = '#ff4a3a'; g.fillRect(-7, -86, 4, 3); g.fillRect(3, -86, 4, 3);
        break;
      case 3: // 狐
        g.beginPath(); g.moveTo(-8, -90); g.lineTo(-4, -102); g.lineTo(0, -90); g.lineTo(4, -102); g.lineTo(8, -90); g.arc(0, -80, 10, 0, Math.PI); g.fill();
        g.beginPath(); g.moveTo(-12, -70); g.lineTo(12, -70); g.lineTo(14, -10); g.lineTo(-14, -10); g.fill();
        g.fillRect(-10, -10, 7, 10); g.fillRect(3, -10, 7, 10);
        g.beginPath(); g.moveTo(-12, -30); g.quadraticCurveTo(-50, -40, -40, -80); g.quadraticCurveTo(-32, -50, -10, -44); g.fill();
        g.fillStyle = '#b77cff'; g.beginPath(); g.ellipse(-42, -84, 6, 9, 0, 0, 7); g.fill();
        break;
      case 4: // 天狗
        g.beginPath(); g.arc(0, -82, 12, 0, 7); g.fill();
        g.beginPath(); g.moveTo(8, -84); g.lineTo(28, -80); g.lineTo(8, -78); g.fill();
        g.beginPath(); g.moveTo(-14, -68); g.lineTo(14, -68); g.lineTo(16, -10); g.lineTo(-16, -10); g.fill();
        g.beginPath(); g.moveTo(-12, -64); g.quadraticCurveTo(-56, -90, -44, -30); g.quadraticCurveTo(-30, -50, -12, -40); g.fill();
        g.fillRect(-11, -10, 7, 10); g.fillRect(4, -10, 7, 10);
        break;
      default: // 骸骨
        g.beginPath(); g.arc(0, -84, 11, 0, 7); g.fill();
        g.fillRect(-2, -72, 4, 50);
        for (let i = 0; i < 4; i++) g.fillRect(-12, -66 + i * 9, 24, 3);
        g.fillRect(-10, -22, 4, 22); g.fillRect(6, -22, 4, 22);
        g.fillStyle = '#7dffb0'; g.fillRect(-6, -87, 4, 4); g.fillRect(2, -87, 4, 4);
    }
    g.restore();
  }

  // ---------- 一次產生所有貼圖 ----------
  const SPR = {};
  const IMG = {};
  function loadImage(key, src) {
    const im = new Image();
    im.onload = () => { IMG[key] = im; if (key === 'bg') bgKey = ''; };
    im.src = src;
  }
  function buildSprites() {
    SPR.wood = makeWood(perfLite ? 256 : 384);
    makeArenaSprites(); SPR.glowWarm = glowSprite([255, 160, 60]);
    // v7：黑面＝黑漆狐鬼面＋彼岸花；白面＝白玉青月＋狐火；側面依朝上那面換成青銅火焰浮雕／古銀祥雲浮雕
    // v9：高解析貼圖＋多層縮小版（依棋子在螢幕上的大小挑，放大也清楚、縮小也不閃）
    const half = src => { const c = makeCanvas(Math.round(src.width / 2), Math.round(src.height / 2)), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); return c; };
    const mips = (src, n) => { const a = [src]; for (let i = 1; i < n; i++) a.push(half(a[i - 1])); return a; };
    SPR.faceMipA = mips(makeFaceOni(1024), 4); SPR.faceMipB = mips(makeFaceMoon(1024), 4);   // 1024/512/256/128
    SPR.faceA = SPR.faceMipA[1]; SPR.faceB = SPR.faceMipB[1];
    SK = 2; SPR.sideMipA = mips(makeSide(true), 4); SPR.sideMipB = mips(makeSide(false), 4); SK = 1;  // 3072/1536/768/384
    SPR.bevel = [makeBevel(true), makeBevel(false)]; SPR.reflMoon = makeReflMoon();
    SPR.ringRed = glowSprite([255, 45, 25]); SPR.ringCyan = glowSprite([40, 220, 255]);
    SPR.inkSplat = makeInk(256); SPR.burst = makeBurst(256); SPR.vortex = makeVortex(256); SPR.digits = {};
    SPR.spec = glowSprite([255, 255, 255]);
    buildYokai();
    SPR.embStar = makeEmblem('star');
    SPR.embFox = makeEmblem('fox');
    SPR.embGlow = glowSprite([255, 236, 170]);
    SPR.shadow = makeShadow();
    SPR.sigilStar = makeSigil('star');
    SPR.sigilFox = makeSigil('fox');
    SPR.foxfire = makeFlame('170,110,255', 'rgba(220,190,255,.95)');
    SPR.spiritfire = makeFlame('255,190,90', 'rgba(255,235,180,.95)');
    SPR.momiji = [makeMomiji('#d9361e'), makeMomiji('#ef7a1f'), makeMomiji('#f4b9d6')];
    SPR.lantern = makeLantern();
    SPR.shiki = makeShikigami();
    SPR.circle = makeMagicCircle(perfLite ? 384 : 512);
    SPR.gods = FOUR_GODS.map(makeGodSeal);
    SPR.washi = makeWashi(512, 256);
    loadImage('bg', 'assets/bg_night.jpg');
    loadImage('sakuya', 'assets/char_sakuya.jpg');
    loadImage('tamamo', 'assets/char_tamamo.jpg');
  }

  // ============================================================
  //  背景：最遠景圖（載入後畫一次快取）＋前景落葉、鬼火、提燈
  // ============================================================
  const bgCanvas = makeCanvas(1, 1);
  let bgKey = '';
  const BG_M = 26;                                   // 視差留邊
  const toriiLayer = makeCanvas(1, 1);
  function buildBackground() {
    const BW = W + BG_M * 2, BH = H + BG_M * 2;
    bgCanvas.width = Math.floor(BW * dpr); bgCanvas.height = Math.floor(BH * dpr);
    const g = bgCanvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#07060d'; g.fillRect(0, 0, BW, BH);
    // 第二層：近景鳥居剪影與地霧（另存一張，視差移動量較大）
    const TW = W + 120, TH = Math.round(H * .34);
    toriiLayer.width = Math.floor(TW * dpr); toriiLayer.height = Math.floor(TH * dpr);
    const tg = toriiLayer.getContext('2d'); tg.setTransform(dpr, 0, 0, dpr, 0, 0);
    const fog = tg.createLinearGradient(0, 0, 0, TH); fog.addColorStop(0, 'rgba(20,6,14,0)'); fog.addColorStop(1, 'rgba(20,6,14,.85)');
    tg.fillStyle = fog; tg.fillRect(0, 0, TW, TH);
    const prev = ctx; ctx = tg;
    for (let i = 0; i < 9; i++) { const x = (i + .5) / 9 * TW, sc = TH / 150 * (i % 2 ? .8 : 1); drawToriiShape(x, TH - 52 * sc, sc, 'rgba(12,3,6,.9)'); }
    ctx = prev;
    const im = IMG.bg;
    if (im) { // cover 填滿，畫面中央偏上對準鳥居與血月
      const s = Math.max(BW / im.width, BH / im.height);
      const w = im.width * s, h = im.height * s;
      g.drawImage(im, (BW - w) / 2, (BH - h) * .35, w, h);
      // 壓暗中央，讓棋盤更清楚
      const v = g.createRadialGradient(BW / 2, BH * .58, Math.min(W, H) * .15, BW / 2, BH * .58, Math.max(W, H) * .65);
      v.addColorStop(0, 'rgba(6,4,14,.5)'); v.addColorStop(.6, 'rgba(6,4,14,.25)'); v.addColorStop(1, 'rgba(6,4,14,.6)');
      g.fillStyle = v; g.fillRect(0, 0, BW, BH);
    }
  }

  // 前景粒子（螢幕空間，數量有上限）
  const LEAVES = [], WISPS = [], LANTERNS = [];
  for (let i = 0; i < 34; i++) LEAVES.push({ u: hash2(i, 1, 701), v: hash2(i, 2, 701), sp: .02 + hash2(i, 3, 701) * .035, sw: hash2(i, 4, 701) * 6, rot: hash2(i, 5, 701) * 6, k: i % 3, s: 10 + hash2(i, 6, 701) * 10 });
  for (let i = 0; i < 12; i++) WISPS.push({ u: hash2(i, 7, 701), v: .25 + hash2(i, 8, 701) * .65, ph: hash2(i, 9, 701) * 6, s: 18 + hash2(i, 10, 701) * 16, purple: i % 3 !== 0 });
  for (let i = 0; i < 7; i++) LANTERNS.push({ u: (i + .5) / 7, ph: i * .9, out: 0 });

  function drawGalaxy() { // 沿用舊名稱：畫背景層
    const key = canvas.width + 'x' + canvas.height + (IMG.bg ? 'i' : '') + (perfLite ? 'L' : '');
    if (key !== bgKey) { bgKey = key; buildBackground(); }
    // 三層視差：遠景圖（移動少）→ 近景鳥居（移動多）→ 前景鬼火、提燈
    const px = -breathYaw / 3.4 * BG_M * .8, py = breathPitch / 2.2 * BG_M * .5;
    ctx.drawImage(bgCanvas, -BG_M + px, -BG_M + py, W + BG_M * 2, H + BG_M * 2);
    drawSkyMood();
    if (fxQ > 0 && toriiLayer.width > 1) ctx.drawImage(toriiLayer, -60 + px * 2.4, H - toriiLayer.height / dpr + 10 + py * 1.6, toriiLayer.width / dpr, toriiLayer.height / dpr);
    // 視差：旋轉鏡頭時前景鬼火跟著平移
    const shift = ((cameraYaw + yawExtra) / 360) * W * .6;
    const t = clock();
    for (let i = 0; i < (perfLite ? 4 : WISPS.length); i++) {
      const w = WISPS[i];
      const x = ((w.u * W + shift + Math.sin(t * .0004 + w.ph) * 30) % W + W) % W;
      const y = w.v * H + Math.sin(t * .0011 + w.ph) * 14;
      const s = w.s * (.9 + .1 * Math.sin(t * .006 + w.ph));
      ctx.globalAlpha = .55 + .25 * Math.sin(t * .003 + w.ph);
      ctx.drawImage(w.purple ? SPR.foxfire : SPR.spiritfire, x - s / 2, y - s * .75, s, s * 1.5);
    }
    ctx.globalAlpha = 1;
  }

  // 頂端一排提燈（丑時三刻會一盞盞熄滅）
  function drawLanterns() {
    const t = clock();
    ctx.strokeStyle = 'rgba(40,20,10,.8)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, 6);
    for (let i = 0; i <= 20; i++) ctx.lineTo(i / 20 * W, 6 + Math.sin(i / 20 * Math.PI) * 18);
    ctx.stroke();
    for (const L of LANTERNS) {
      const x = L.u * W, y = 6 + Math.sin(L.u * Math.PI) * 18;
      const sway = Math.sin(t * .0015 + L.ph) * .12;
      ctx.save(); ctx.translate(x, y); ctx.rotate(sway);
      ctx.globalAlpha = 1 - L.out * .75;
      ctx.drawImage(SPR.lantern, -15, 0, 30, 48);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawLeaves() {
    if (perfLite) return;
    const t = clock();
    for (const L of LEAVES) {
      const y = ((L.v * (H + 60) + t * L.sp) % (H + 60)) - 30;
      const x = L.u * W + Math.sin(t * .001 + L.sw) * 40;
      ctx.save(); ctx.translate(x, y); ctx.rotate(L.rot + t * .001 * (L.k ? 1 : -1));
      ctx.globalAlpha = .85;
      ctx.drawImage(SPR.momiji[L.k], -L.s / 2, -L.s / 2, L.s, L.s);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // 常駐局勢：妖氣（電腦多）→ 紫霧漫上來；靈氣（玩家多）→ 金色月暈；時辰推進 → 天色漸亮
  let moodRatio = .5;
  function drawSkyMood() {
    const s = gameBoard.getScore();
    const target = s.white / Math.max(1, s.black + s.white);
    moodRatio += (target - moodRatio) * .03;
    const yao = clamp((moodRatio - .5) * 2, 0, 1), ling = clamp((.5 - moodRatio) * 2, 0, 1);
    if (yao > .02) {
      const g = ctx.createLinearGradient(0, H, 0, H * .35);
      g.addColorStop(0, `rgba(110,40,190,${.45 * yao})`); g.addColorStop(1, 'rgba(110,40,190,0)');
      ctx.fillStyle = g; ctx.fillRect(0, H * .35, W, H * .65);
    }
    if (ling > .02) glow(W * .5, H * .12, H * .5, [255, 210, 120], .35 * ling);
    const moves = moveHistory.length;
    const dawn = clamp((moves - 30) / 30, 0, 1); // 子時 → 寅時，地平線慢慢泛藍
    if (dawn > 0 && !fx.sky) {
      const g = ctx.createLinearGradient(0, H * .5, 0, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(90,110,170,${.22 * dawn})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H * .5);
    }
  }
  function currentHourName() {
    const m = moveHistory.length;
    return m < 20 ? '子時' : m < 40 ? '丑時' : '寅時';
  }

  // ============================================================
  //  碁盤（3D）：法陣 → 碁盤足 → 盤身側面 → 榧木盤面 → 金箔格線 → 四神紋章
  // ============================================================
  function affineTo(img, c, ux, uy, vx, vy) { // 把 img（正方形）貼到中心 c、半軸 U、V 的平行四邊形上
    const S = img.width;
    ctx.setTransform(2 * ux / S * dpr, 2 * uy / S * dpr, 2 * vx / S * dpr, 2 * vy / S * dpr,
      (c.x - ux - vx) * dpr, (c.y - uy - vy) * dpr);
    ctx.drawImage(img, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function drawMagicCircle() {
    const z = -BOARD_T - 70, R = 7.4;
    const c = get3DPoint(3.5, 3.5, z);
    const a = clock() * .00008;
    const p1 = get3DPoint(3.5 + Math.sin(a) * R, 3.5 + Math.cos(a) * R, z);
    const p2 = get3DPoint(3.5 + Math.cos(a) * R, 3.5 - Math.sin(a) * R, z);
    const pulse = .4 + .15 * Math.sin(clock() * .002);
    ctx.globalAlpha = pulse * (introFrames > 0 ? 0 : 1);
    ctx.globalCompositeOperation = 'lighter';
    affineTo(SPR.circle, c, p1.x - c.x, p1.y - c.y, p2.x - c.x, p2.y - c.y);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
  // ============================================================
  //  v7 擂台：厚石台＋朱漆木框＋四角黑石；台身四面青銅妖怪浮雕牆（下緣暖光）；
  //  注連繩＋紙垂、四角朱柱掛燈籠＋青色鬼火、左右石階往下沒入雲海。座標單位＝格（格子在 -0.5～7.5）
  //  效能：浮雕牆、石台、漆框都是載入時烘好的貼圖；每幀只做分片貼圖與少量線條
  // ============================================================
  const AR = { O: 1.25, F: .72, T: 72, BASE: 20, POST: 120 };
  function quadTex(tex, p00, p10, p01, sx, sy, sw, sh) { // 貼圖的 (sx,sy,sw,sh) 區塊貼到 p00→p10（u）、p00→p01（v）的平行四邊形
    ctx.setTransform(dpr * (p10.x - p00.x) / sw, dpr * (p10.y - p00.y) / sw, dpr * (p01.x - p00.x) / sh, dpr * (p01.y - p00.y) / sh, dpr * p00.x, dpr * p00.y);
    ctx.drawImage(tex, sx, sy, sw, sh, 0, 0, sw * 1.01, sh * 1.01);
  }
  function wallTex(tex, r0, c0, r1, c1, zt, zb, n) {
    const W = tex.width / n;
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      quadTex(tex, get3DPoint(r0 + (r1 - r0) * t0, c0 + (c1 - c0) * t0, zt), get3DPoint(r0 + (r1 - r0) * t1, c0 + (c1 - c0) * t1, zt),
        get3DPoint(r0 + (r1 - r0) * t0, c0 + (c1 - c0) * t0, zb), i * W, 0, W, tex.height);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function planeTex(tex, r0, c0, r1, c1, z, nr, nc) {
    const tw = tex.width / nc, th = tex.height / nr;
    for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) {
      const ra = r0 + (r1 - r0) * i / nr, rb = r0 + (r1 - r0) * (i + 1) / nr, ca = c0 + (c1 - c0) * j / nc, cb = c0 + (c1 - c0) * (j + 1) / nc;
      quadTex(tex, get3DPoint(ra, ca, z), get3DPoint(ra, cb, z), get3DPoint(rb, ca, z), j * tw, i * th, tw, th);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function makeArenaSprites() {
    SPR.stone = makeStoneTop(2048);
    SPR.lacq = makeLacquer(256, 256);
    SPR.wall = makeWall(2048, 400);
    // 紙燈籠
    { const c = makeCanvas(64, 96), g = c.getContext('2d'), x = 32, y = 48, s = 26;
      const lg = g.createRadialGradient(x - s * .2, y - s * .2, 0, x, y, s);
      lg.addColorStop(0, '#fff4d6'); lg.addColorStop(.7, '#ffbe62'); lg.addColorStop(1, '#c8641e');
      g.fillStyle = lg; g.beginPath(); g.ellipse(x, y, s * .7, s, 0, 0, 7); g.fill();
      g.strokeStyle = 'rgba(120,40,10,.5)'; g.lineWidth = 1.6;
      for (let i = -2; i <= 2; i++) { g.beginPath(); g.ellipse(x, y + i * s * .32, s * .7 * Math.sqrt(1 - (i * .32) ** 2), s * .06, 0, 0, 7); g.stroke(); }
      g.fillStyle = '#1a0e0a'; g.fillRect(x - s * .45, y - s * 1.12, s * .9, s * .2); g.fillRect(x - s * .45, y + s * .94, s * .9, s * .2);
      g.fillStyle = 'rgba(150,20,10,.9)'; g.font = `bold ${s * .8}px ${SEAL_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('鬼', x, y + 1);
      SPR.lantern = c; }
    // 青色鬼火
    { const c = makeCanvas(64, 96), g = c.getContext('2d');
      const gl = g.createRadialGradient(32, 56, 0, 32, 56, 32); gl.addColorStop(0, 'rgba(80,240,255,.6)'); gl.addColorStop(1, 'rgba(0,80,120,0)');
      g.fillStyle = gl; g.fillRect(0, 0, 64, 96);
      flamePath(g, 32, 56, 20, 0);
      const fg = g.createLinearGradient(0, 30, 0, 76); fg.addColorStop(0, '#f0ffff'); fg.addColorStop(.6, '#5ae8ff'); fg.addColorStop(1, '#1070c0');
      g.fillStyle = fg; g.fill(); SPR.onibi = c; }
    // 雲霧
    { const c = makeCanvas(256, 128), g = c.getContext('2d');
      const gr = g.createRadialGradient(128, 64, 0, 128, 64, 128); gr.addColorStop(0, 'rgba(80,78,100,.75)'); gr.addColorStop(.6, 'rgba(60,58,80,.3)'); gr.addColorStop(1, 'rgba(40,40,60,0)');
      g.save(); g.scale(1, .5); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); g.restore(); SPR.fog = c; }
  }
  const arenaCorners = () => { const o = AR.O, lo = -o, hi = 7 + o; return [[lo, lo], [lo, hi], [hi, hi], [hi, lo]]; };
  const arenaPosts = () => arenaCorners().map(([r, c]) => [r + (r < 3.5 ? .48 : -.48), c + (c < 3.5 ? .48 : -.48)]);
  let arenaState = { front: [], nearPosts: [], fadePost: -1 };
  function drawPost(r, c, alpha, idx) {
    const b = get3DPoint(r, c, 0), s0 = lastScale, tp = get3DPoint(r, c, AR.POST), w = 8 * s0;
    ctx.globalAlpha = alpha;
    const pg = ctx.createLinearGradient(b.x - w, 0, b.x + w, 0);
    pg.addColorStop(0, '#3a0806'); pg.addColorStop(.35, '#b2241a'); pg.addColorStop(.55, '#7a120c'); pg.addColorStop(1, '#2a0504');
    ctx.fillStyle = pg; ctx.beginPath(); ctx.moveTo(b.x - w, b.y); ctx.lineTo(tp.x - w * .9, tp.y); ctx.lineTo(tp.x + w * .9, tp.y); ctx.lineTo(b.x + w, b.y); ctx.fill();
    ctx.fillStyle = '#141014'; ctx.fillRect(b.x - w * 1.4, b.y - w * 1.5, w * 2.8, w * 1.6); ctx.fillRect(tp.x - w * 1.3, tp.y - w * .8, w * 2.6, w * 1.1);
    const or = r < 3.5 ? -1 : 1, oc = c < 3.5 ? -1 : 1;
    const a0 = get3DPoint(r, c, AR.POST * .82), a1 = get3DPoint(r + or * .5, c + oc * .5, AR.POST * .82);
    ctx.strokeStyle = '#1a0e0a'; ctx.lineWidth = w * .7; ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); ctx.stroke();
    ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(a1.x, a1.y); ctx.lineTo(a1.x, a1.y + w * 1.4); ctx.stroke();
    const sw = Math.sin(clock() * .0016 + r + c) * .06, ls = w * 4.6;
    ctx.save(); ctx.translate(a1.x, a1.y + w * 1.4); ctx.rotate(sw);
    if (fxQ > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = alpha * .55; ctx.drawImage(SPR.glowWarm, -ls * 1.4, ls * .1, ls * 2.8, ls * 2.8); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = alpha; }
    ctx.drawImage(SPR.lantern, -ls * .5, 0, ls, ls * 1.5); ctx.restore();
    const lit = postLit(idx), fl = (1 + Math.sin(clock() * .009 + r * 3 + c) * .08) * (.3 + .7 * lit), os = w * 3.2 * fl;
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = alpha * lit;
    ctx.drawImage(SPR.onibi, tp.x - os, tp.y - os * 2.6, os * 2, os * 3);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  const ROPE_PTS = new Array(29);
  function drawRope(side) {
    const o = AR.O + .08, lo = -o, hi = 7 + o, t = clock() * .001;
    for (let i = 0; i <= 28; i++) {
      const k = i / 28, sag = Math.sin(k * Math.PI) * 17;
      let r, c;
      if (side === 0) { r = lo; c = lo + (hi - lo) * k; } else if (side === 1) { r = lo + (hi - lo) * k; c = hi; } else if (side === 2) { r = hi; c = hi - (hi - lo) * k; } else { r = hi - (hi - lo) * k; c = lo; }
      ROPE_PTS[i] = get3DPoint(r, c, -6 - sag);
    }
    const s = lastScale * 1.25, P = ROPE_PTS;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); for (let i = 0; i <= 28; i++) i ? ctx.lineTo(P[i].x, P[i].y) : ctx.moveTo(P[i].x, P[i].y);
    ctx.strokeStyle = '#3a2a14'; ctx.lineWidth = 9 * s; ctx.stroke();
    ctx.strokeStyle = '#c2a468'; ctx.lineWidth = 7 * s; ctx.stroke();
    if (fxQ > 0) { // 擰紋
      ctx.beginPath();
      for (let i = 0; i < 28; i++) for (let j = 0; j < 3; j++) { const k = j / 3, x = P[i].x + (P[i + 1].x - P[i].x) * k, y = P[i].y + (P[i + 1].y - P[i].y) * k; ctx.moveTo(x - 2.4 * s, y - 3 * s); ctx.lineTo(x + 2.4 * s, y + 3 * s); }
      ctx.strokeStyle = 'rgba(90,60,25,.85)'; ctx.lineWidth = 1.6 * s; ctx.stroke();
    }
    // 紙垂（白紙鋸齒條，隨風輕擺）
    ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
    const L = 6 * s;
    ctx.beginPath();
    for (const i of [5, 10, 14, 18, 23]) {
      const p = P[i], sw = Math.sin(t * 1.3 + i + side) * .8 * s;
      ctx.moveTo(p.x, p.y + 1); ctx.lineTo(p.x + L * .45 + sw * .4, p.y + L * .55); ctx.lineTo(p.x - L * .05 + sw * .8, p.y + L * 1.15);
      ctx.lineTo(p.x + L * .4 + sw * 1.2, p.y + L * 1.75); ctx.lineTo(p.x - L * .1 + sw * 1.6, p.y + L * 2.35); ctx.lineTo(p.x + L * .25 + sw * 2, p.y + L * 2.9);
    }
    ctx.strokeStyle = 'rgba(60,50,40,.55)'; ctx.lineWidth = L * .62; ctx.stroke();
    ctx.strokeStyle = '#f6f1e4'; ctx.lineWidth = L * .5; ctx.stroke();
    ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
  }
  function drawStairs(side) {
    const o = AR.O, N = 8, w0 = 2.6, w1 = 4.4, ZB = -AR.T - 110;
    const P = (d, w, z) => side === 1 ? get3DPoint(w, 7 + d, z) : get3DPoint(w, -d, z);
    const D = (d, w, z) => side === 1 ? getDepth(w, 7 + d, z) : getDepth(w, -d, z);
    const outFacing = D(o + 1, 3.5, 0) > D(o, 3.5, 0);
    const near = D(1, w1, 0) > D(1, w0, 0) ? w1 : w0;
    for (let q = 0; q < N; q++) {
      const i = outFacing ? q : N - 1 - q;
      const d0 = o + i * .4, d1 = o + (i + 1) * .4, zt = -8 - i * 14;
      fillPoly([P(d0, near, zt), P(d1, near, zt), P(d1, near, ZB), P(d0, near, ZB)], '#1d191c');
      if (outFacing) fillPoly([P(d1, w0, zt), P(d1, w1, zt), P(d1, w1, zt - 14), P(d1, w0, zt - 14)], '#1a1619');
      fillPoly([P(d0, w0, zt), P(d1, w0, zt), P(d1, w1, zt), P(d0, w1, zt)], i % 2 ? '#3e373c' : '#443c41');
      const a = P(d1, w0, zt), b = P(d1, w1, zt); ctx.strokeStyle = 'rgba(255,180,110,.45)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    for (const w of [w0, w1]) {
      const a = P(o, w, 4), b = P(o + N * .4, w, 4 - N * 14), c = P(o + N * .4, w, -10 - N * 14), d = P(o, w, -10);
      fillPoly([a, b, c, d], w === near ? '#2c262b' : '#3a3338');
      ctx.strokeStyle = 'rgba(255,230,200,.2)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  function drawBoardBody() {
    const o = AR.O, F = AR.F, lo = -o, hi = 7 + o, ZB = -AR.T - AR.BASE;
    const corners = arenaCorners(), cD = getDepth(3.5, 3.5, 0);
    const sides = [[0, 1], [1, 2], [2, 3], [3, 0]], facing = [false, false, false, false];
    for (let k = 0; k < 4; k++) { const [r0, c0] = corners[sides[k][0]], [r1, c1] = corners[sides[k][1]]; facing[k] = getDepth((r0 + r1) / 2, (c0 + c1) / 2, 0) > cD; }
    // 遠側：柱、繩、階梯（之後被台身蓋住）
    const posts = arenaPosts(), pD = posts.map(([r, c]) => getDepth(r, c, 0));
    arenaState.nearPosts.length = 0;
    let maxD = -1e9, fade = -1;
    posts.forEach(([r, c], i) => { if (pD[i] < cD - 10) drawPost(r, c, 1, i); else { arenaState.nearPosts.push(i); if (pD[i] > maxD) { maxD = pD[i]; fade = i; } } });
    arenaState.fadePost = fade;
    for (let k = 0; k < 4; k++) if (!facing[k]) drawRope(k);
    const stairFront = [];
    for (const sd of [1, 3]) { if (facing[sd]) stairFront.push(sd); else drawStairs(sd); }
    // 台身牆
    for (let k = 0; k < 4; k++) {
      if (!facing[k]) continue;
      const [r0, c0] = corners[sides[k][0]], [r1, c1] = corners[sides[k][1]];
      const quad = [get3DPoint(r0, c0, 0), get3DPoint(r1, c1, 0), get3DPoint(r1, c1, ZB), get3DPoint(r0, c0, ZB)];
      if (fxQ > 0) { wallTex(SPR.wall, r0, c0, r1, c1, 0, ZB, fxQ > 1 ? 10 : 6); fillPoly(quad, k % 2 ? 'rgba(0,0,0,.06)' : 'rgba(0,0,0,.24)'); }
      else fillPoly(quad, k % 2 ? '#4a3418' : '#3a2812');
    }
    for (const sd of stairFront) drawStairs(sd);
    // 下半沒入雲海
    if (fxQ > 0) {
      const t = clock() * .00004;
      ctx.globalAlpha = .9;
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2 + t * (i % 2 ? 1 : -1), p = get3DPoint(3.5 + Math.cos(a) * 6.2, 3.5 + Math.sin(a) * 6.2, -AR.T - 30), w = 420 * lastScale;
        ctx.drawImage(SPR.fog, p.x - w / 2, p.y - w * .2, w, w * .5);
      }
      ctx.globalAlpha = 1;
    }
    // 台面：朱漆框 → 四角黑石 → 黑石台面
    const top = corners.map(([r, c]) => get3DPoint(r, c, 0));
    fillPoly(top, '#5c0c08');
    if (fxQ > 0) for (const [r0, c0, r1, c1, nr, nc] of [[lo, lo, -F, hi, 1, 4], [7 + F, lo, hi, hi, 1, 4], [-F, lo, 7 + F, -F, 4, 1], [-F, 7 + F, 7 + F, hi, 4, 1]]) planeTex(SPR.lacq, r0, c0, r1, c1, 0, nr, nc);
    strokePoly(top, 'rgba(255,170,110,.55)', 2);
    for (const [r, c] of corners) {
      const s = r < 3.5 ? 1 : -1, u = c < 3.5 ? 1 : -1, d = o - F;
      const q = [get3DPoint(r, c, 0), get3DPoint(r, c + u * d, 0), get3DPoint(r + s * d, c + u * d, 0), get3DPoint(r + s * d, c, 0)];
      fillPoly(q, '#1e1a1e'); strokePoly(q, 'rgba(255,255,255,.12)', 1);
      // v9 金屬包角：L 形金邊＋中央鉚釘
      const k = .22, a0 = get3DPoint(r + s * k, c + u * d, .2), a1 = get3DPoint(r + s * k, c + u * k, .2), a2 = get3DPoint(r + s * d, c + u * k, .2);
      ctx.lineJoin = 'miter'; ctx.strokeStyle = '#6a4210'; ctx.lineWidth = 5 * clamp(lastScale, .8, 3); ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); ctx.lineTo(a2.x, a2.y); ctx.stroke();
      ctx.strokeStyle = '#e8bf62'; ctx.lineWidth = 2.6 * clamp(lastScale, .8, 3); ctx.stroke(); ctx.lineJoin = 'round';
      const cc = get3DPoint(r + s * d / 2, c + u * d / 2, .2), rv = 4.5 * lastScale;
      const rg = ctx.createRadialGradient(cc.x - rv * .3, cc.y - rv * .3, 0, cc.x, cc.y, rv); rg.addColorStop(0, '#fff2c0'); rg.addColorStop(.5, '#d8a240'); rg.addColorStop(1, '#5a3608');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.ellipse(cc.x, cc.y, rv, rv * cosB, 0, 0, 7); ctx.fill();
    }
    const inner = [get3DPoint(-F, -F, .1), get3DPoint(-F, 7 + F, .1), get3DPoint(7 + F, 7 + F, .1), get3DPoint(7 + F, -F, .1)];
    fillPoly(inner, '#141114');
    planeTex(SPR.stone, -F, -F, 7 + F, 7 + F, .1, fxQ > 1 ? 4 : 2, fxQ > 1 ? 4 : 2);
    if (fxQ > 0) { // v9 磨光黑石：淡淡映出血月與四角燈籠
      ctx.save(); ctx.beginPath(); inner.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      const ya = (cameraYaw + breathYaw) * Math.PI / 180, m = get3DPoint(1.6 + Math.cos(ya) * .8, 3.5 - Math.sin(ya) * 1.5, .2), mr = 230 * lastScale;
      ctx.globalAlpha = .16; ctx.drawImage(SPR.reflMoon, m.x - mr, m.y - mr * cosB * .7, mr * 2, mr * 2 * cosB * .7);
      for (const [r, c] of arenaPosts()) { const p = get3DPoint(r + (r < 3.5 ? .9 : -.9), c + (c < 3.5 ? .9 : -.9), .2), pr = 70 * lastScale; ctx.globalAlpha = .14; ctx.drawImage(SPR.glowWarm, p.x - pr, p.y - pr * cosB, pr * 2, pr * 2 * cosB); }
      ctx.restore(); ctx.globalAlpha = 1;
    }
    strokePoly(inner, '#e0b060', 2);
    arenaState.front = facing;
  }
  // 擂台前景：靠鏡頭那側的注連繩與柱子（在棋子之後畫；最靠近鏡頭的柱子半透明，不擋棋盤）
  function drawArenaFront() {
    if (introFrames > 0 && introPhase !== 'board' && introPhase !== 'rise') return;
    const f = arenaState.front;
    for (let k = 0; k < 4; k++) if (f[k]) drawRope(k);
    const posts = arenaPosts();
    for (const i of arenaState.nearPosts) drawPost(posts[i][0], posts[i][1], i === arenaState.fadePost ? .22 : 1, i);
  }
  function drawSunGrid() { // 沿用舊名稱：碁盤格線
    if (introFrames > 0 && boardScale < .3) return;
    // v9：格線刻在黑石上——暗色凹槽（略偏上）＋朱色溝底＋下緣受光亮邊；線寬隨縮放變粗
    const lw = clamp(lastScale * .8, .8, 2.4);
    const grid = (dy) => {
      ctx.beginPath();
      for (let i = 0; i <= 8; i++) {
        let a = get3DPoint(i - .5, -.5, .3), b = get3DPoint(i - .5, 7.5, .3);
        ctx.moveTo(a.x, a.y + dy); ctx.lineTo(b.x, b.y + dy);
        a = get3DPoint(-.5, i - .5, .3); b = get3DPoint(7.5, i - .5, .3);
        ctx.moveTo(a.x, a.y + dy); ctx.lineTo(b.x, b.y + dy);
      }
    };
    grid(-.6 * lw); ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.lineWidth = 3.2 * lw; ctx.stroke();
    grid(.7 * lw); ctx.strokeStyle = 'rgba(255,150,120,.28)'; ctx.lineWidth = 1 * lw; ctx.stroke();
    grid(0); ctx.strokeStyle = 'rgba(255,60,30,.18)'; ctx.lineWidth = 4.5 * lw; ctx.stroke();
    ctx.strokeStyle = 'rgba(196,58,34,.95)'; ctx.lineWidth = 1.3 * lw; ctx.stroke();
    // 星位
    for (const [r, c] of [[1.5, 1.5], [1.5, 5.5], [5.5, 1.5], [5.5, 5.5]]) {
      const p = get3DPoint(r, c, .4);
      fillEllipse(p.x - 3.5, p.y - 2.5, 7, 5, '#e0503a');
    }
    // 四神紋章與鬼門
    for (let i = 0; i < 4; i++) {
      const god = FOUR_GODS[i];
      const rr = god.row === 0 ? -.5 - BOARD_M * .45 : 7.5 + BOARD_M * .45;
      const cc = god.col === 0 ? -.5 - BOARD_M * .45 : 7.5 + BOARD_M * .45;
      const p = get3DPoint(rr, cc, 1);
      const s = 26 * lastScale;
      const owner = gameBoard.grid[god.row][god.col];
      ctx.globalAlpha = owner ? 1 : .55;
      ctx.drawImage(SPR.gods[i], p.x - s, p.y - s * .7, s * 2, s * 1.4);
      ctx.globalAlpha = 1;
      if (god.kimon) text('鬼門', p.x, p.y + s * .9, Math.max(10, Math.round(11 * lastScale)), 'rgba(255,90,80,.95)', 'center', 'middle', SEAL_FONT);
    }
  }

  // ============================================================
  //  有厚度的雙面棋子（真實 3D）
  //  basis：e1（列方向）、e2（行方向）、n（A 面＝五芒星的法向量），單位為像素
  // ============================================================
  const DSEG = 32;
  const DCOS = [], DSIN = [];
  for (let k = 0; k < DSEG; k++) { DCOS.push(Math.cos(k / DSEG * Math.PI * 2)); DSIN.push(Math.sin(k / DSEG * Math.PI * 2)); }
  const rimTop = new Array(DSEG), rimMid = new Array(DSEG), rimBot = new Array(DSEG);
  const restBasis = owner => owner === BLACK
    ? { e1: [1, 0, 0], e2: [0, 1, 0], n: [0, 0, 1] }
    : { e1: [-1, 0, 0], e2: [0, 1, 0], n: [0, 0, -1] };
  const pieceBasis = Array.from({ length: 8 }, () => new Array(8).fill(null));
  function rotVec(v, k, th) { // Rodrigues 旋轉
    const c = Math.cos(th), s = Math.sin(th);
    const kv = k[0] * v[0] + k[1] * v[1] + k[2] * v[2];
    const cx = k[1] * v[2] - k[2] * v[1], cy = k[2] * v[0] - k[0] * v[2], cz = k[0] * v[1] - k[1] * v[0];
    return [v[0] * c + cx * s + k[0] * kv * (1 - c), v[1] * c + cy * s + k[1] * kv * (1 - c), v[2] * c + cz * s + k[2] * kv * (1 - c)];
  }
  function rotBasis(B, k, th) { return { e1: rotVec(B.e1, k, th), e2: rotVec(B.e2, k, th), n: rotVec(B.n, k, th) }; }
  function dirDepth(v) { camTrig(); return (v[1] * sinA + v[0] * cosA) * sinB + v[2] * cosB; }
  function P3(row, col, z, v) { return get3DPoint(row + v[0] / CELL_SIZE, col + v[1] / CELL_SIZE, z + v[2]); }

  // 光源（左上方）：側面依朝向分三階明暗，看起來是圓柱而不是平板
  const LIGHT = [-.5, -.45, .74];
  const SIDE_A = ['#070405', '#1c1113', '#3d292b'];      // 黑漆：暗、中、亮
  const SIDE_B = ['#9d9486', '#d3cabb', '#f7f1e6'];      // 白瓷
  const sideShade = o => { const l = o[0] * LIGHT[0] + o[1] * LIGHT[1] + o[2] * LIGHT[2]; return l > .2 ? 2 : l > -.2 ? 1 : 0; };
  const pathsA = [null, null, null], pathsB = [null, null, null];
  // 側面圓柱明暗：背光很暗 → 正對光源微亮（疊在青海波貼圖上）
  const visK = new Int8Array(64), visM = new Int8Array(64);
  function strokeSegs(rim, n) { ctx.beginPath(); for (let i = 0; i < n; i++) { const a = rim[visK[i]], b = rim[visM[i]]; ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); } ctx.stroke(); }
  const SHADE_N = 7, shadeCnt = new Int32Array(SHADE_N), shadeQ = new Float32Array(SHADE_N * 32 * 8);   // 不配置新物件，避免記憶體回收卡頓
  const SHADE_FILL = ['rgba(0,0,0,.62)', 'rgba(0,0,0,.45)', 'rgba(0,0,0,.3)', 'rgba(0,0,0,.16)', 'rgba(0,0,0,.05)', 'rgba(255,255,255,.08)', 'rgba(255,255,255,.22)'];

  // 棋子：B＝姿態（e1、e2、n），lift＝離盤高度，squash＝厚度壓縮（蓄力用），noShadow＝殘影不畫影子
  function drawDisc(row, col, B, lift, scale, alpha, glint, squash = 1, noShadow = false) {
    const R = DISC_R * CELL_SIZE * scale, T = DISC_T * scale * squash;
    const n = B.n, e1 = B.e1, e2 = B.e2;
    const tiltZ = Math.abs(n[2]);
    const cz = lift + T / 2 + R * Math.sqrt(Math.max(0, 1 - tiltZ * tiltZ)) + .5;
    const hT = [n[0] * T / 2, n[1] * T / 2, n[2] * T / 2];
    // 投影：依光源往右下偏，離盤越高越大越淡
    if (!noShadow) {
      const lk = Math.min(1, lift / 90), off = .07 + lift * .0028;
      const sc = get3DPoint(row + off, col + off * 1.2, .5);
      const sr = R * lastScale * (1.12 + lift * .009);
      ctx.globalAlpha = alpha * (.85 - .55 * lk);
      ctx.drawImage(SPR.shadow, sc.x - sr, sc.y - sr * cosB, sr * 2, sr * 2 * cosB);
      if (fxQ > 0 && lift < 40) { // v7 底環映在盤面上的光（黑＝紅、白＝青）
        const gc = get3DPoint(row, col, .5), gr = R * lastScale * 1.55;
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = alpha * .42 * (1 - lift / 40);
        ctx.drawImage(dirDepth(n) >= 0 ? SPR.ringRed : SPR.ringCyan, gc.x - gr, gc.y - gr * cosB, gr * 2, gr * 2 * cosB);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    for (let k = 0; k < DSEG; k++) {
      const d0 = (e1[0] * DCOS[k] + e2[0] * DSIN[k]) * R, d1 = (e1[1] * DCOS[k] + e2[1] * DSIN[k]) * R, d2 = (e1[2] * DCOS[k] + e2[2] * DSIN[k]) * R;
      rimTop[k] = P3(row, col, cz, [d0 + hT[0], d1 + hT[1], d2 + hT[2]]);
      rimMid[k] = P3(row, col, cz, [d0, d1, d2]);
      rimBot[k] = P3(row, col, cz, [d0 - hT[0], d1 - hT[1], d2 - hT[2]]);
    }
    const screenR = R * lastScale;
    ctx.globalAlpha = alpha;
    // 側面（v6 青海波蒔繪）：把展開的側面長條依圓周角度一片片貼上（A 面側＝黑漆金波、B 面側＝白瓷朱波）
    //   再依光源疊上圓柱明暗，看起來是光滑的漆器；省電模式或棋子很小時改用純色
    const faceA = dirDepth(n) >= 0;
    let visN = 0;
    const useStrip = screenR > 4;   // v8：省電模式也用浮雕貼圖（只是切片更少），側面才不會變成黑白條紋
    shadeCnt.fill(0);
    if (!useStrip) for (let i = 0; i < 3; i++) { pathsA[i] = new Path2D(); pathsB[i] = new Path2D(); }
    const sNeed = screenR * dpr * 9.5, sm = faceA ? SPR.sideMipA : SPR.sideMipB;
    const strip = sNeed > 1536 ? sm[0] : sNeed > 768 ? sm[1] : sNeed > 384 ? sm[2] : sm[3];
    const SW = strip.width, SH = strip.height;
    const step = useStrip && (screenR < 24 || fxQ < 2) ? 2 : 1, sw = SW / DSEG * step;   // 棋子小時兩片併一片（貼圖數減半）
    for (let k = 0; k < DSEG; k += step) {
      const m = (k + step) % DSEG;
      const mc = (DCOS[k] + DCOS[m]) / 2, ms = (DSIN[k] + DSIN[m]) / 2;
      const out = [e1[0] * mc + e2[0] * ms, e1[1] * mc + e2[1] * ms, e1[2] * mc + e2[2] * ms];
      if (dirDepth(out) < -.05) continue;
      // v7：浮雕長條的上緣（唇邊）永遠接在朝鏡頭的那一面
      const t0 = faceA ? rimTop[k] : rimBot[k], t1 = faceA ? rimTop[m] : rimBot[m], b0 = faceA ? rimBot[k] : rimTop[k];
      if (useStrip) {
        const Xx = t1.x - t0.x, Xy = t1.y - t0.y, Yx = b0.x - t0.x, Yy = b0.y - t0.y;
        ctx.setTransform(dpr * Xx / sw, dpr * Xy / sw, dpr * Yx / SH, dpr * Yy / SH, dpr * t0.x, dpr * t0.y);
        ctx.drawImage(strip, k / step * sw, 0, sw, SH, 0, 0, sw * 1.1, SH);
        const l = out[0] * LIGHT[0] + out[1] * LIGHT[1] + out[2] * LIGHT[2];
        const lv = clamp(Math.round((l + 1) / 2 * (SHADE_N - 1)), 0, SHADE_N - 1), q = (lv * 32 + shadeCnt[lv]++) * 8;
        shadeQ[q] = t0.x; shadeQ[q + 1] = t0.y; shadeQ[q + 2] = t1.x; shadeQ[q + 3] = t1.y;
        const b1 = faceA ? rimBot[m] : rimTop[m]; shadeQ[q + 4] = b1.x; shadeQ[q + 5] = b1.y; shadeQ[q + 6] = b0.x; shadeQ[q + 7] = b0.y;
      } else {
        const sh = sideShade(out), pa = pathsA[sh], pb = pathsB[sh];
        pa.moveTo(t0.x, t0.y); pa.lineTo(t1.x, t1.y); pa.lineTo(rimMid[m].x, rimMid[m].y); pa.lineTo(rimMid[k].x, rimMid[k].y); pa.closePath();
        pb.moveTo(rimMid[k].x, rimMid[k].y); pb.lineTo(rimMid[m].x, rimMid[m].y); pb.lineTo(rimBot[m].x, rimBot[m].y); pb.lineTo(b0.x, b0.y); pb.closePath();
      }
      visK[visN] = k; visM[visN++] = m;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (useStrip) {
      for (let i = 0; i < SHADE_N; i++) {
        if (!shadeCnt[i]) continue;
        ctx.beginPath();
        for (let j = 0; j < shadeCnt[i]; j++) { const q = (i * 32 + j) * 8; ctx.moveTo(shadeQ[q], shadeQ[q + 1]); ctx.lineTo(shadeQ[q + 2], shadeQ[q + 3]); ctx.lineTo(shadeQ[q + 4], shadeQ[q + 5]); ctx.lineTo(shadeQ[q + 6], shadeQ[q + 7]); ctx.closePath(); }
        ctx.fillStyle = SHADE_FILL[i]; ctx.fill();
      }
    } else {
      // 棋子極小時：整圈用朝上那面的材質單色（黑＝青銅、白＝古銀），不再上下兩色
      const SC = faceA ? ['#2a1c0e', '#6e5028', '#b08a4a'] : ['#4a5254', '#8a9494', '#cfd6d4'];
      for (let i = 0; i < 3; i++) { ctx.fillStyle = SC[i]; ctx.fill(pathsA[i]); ctx.fill(pathsB[i]); }
    }
    if (glint) { ctx.strokeStyle = '#fff6d0'; ctx.lineWidth = 3; strokeSegs(rimMid, visN); }
    // 朝向鏡頭的那一面
    const fc = P3(row, col, cz, faceA ? hT : [-hT[0], -hT[1], -hT[2]]);
    const pe2 = P3(row, col, cz, faceA ? [hT[0] + e2[0] * R, hT[1] + e2[1] * R, hT[2] + e2[2] * R] : [-hT[0] - e2[0] * R, -hT[1] - e2[1] * R, -hT[2] - e2[2] * R]);
    const pe1 = P3(row, col, cz, faceA ? [hT[0] + e1[0] * R, hT[1] + e1[1] * R, hT[2] + e1[2] * R] : [-hT[0] + e1[0] * R, -hT[1] + e1[1] * R, -hT[2] + e1[2] * R]);
    const fNeed = screenR * dpr * 2.6, fm = faceA ? SPR.faceMipA : SPR.faceMipB;
    affineTo(fNeed > 512 ? fm[0] : fNeed > 256 ? fm[1] : fNeed > 128 ? fm[2] : fm[3], fc, pe2.x - fc.x, pe2.y - fc.y, pe1.x - fc.x, pe1.y - fc.y);
    if (screenR > 7) { // v9 漆面：圓角邊緣反光圈＋血月／燈籠倒影（倒影固定在畫面左上，隨鏡頭在棋面上滑動）
      const ux = pe2.x - fc.x, uy = pe2.y - fc.y, vx = pe1.x - fc.x, vy = pe1.y - fc.y, det = ux * vy - vx * uy;
      if (Math.abs(det) > 1) {
        ctx.setTransform(dpr * ux, dpr * uy, dpr * vx, dpr * vy, dpr * fc.x, dpr * fc.y);
        ctx.drawImage(SPR.bevel[faceA ? 0 : 1], -1, -1, 2, 2);
        if (fxQ > 0) {
          ctx.save(); ctx.beginPath(); ctx.arc(0, 0, .97, 0, 7); ctx.clip();
          const ya = (cameraYaw + breathYaw) * Math.PI / 180;
          const toUnit = (sx, sy) => [(sx * vy - vx * sy) / det, (ux * sy - uy * sx) / det];
          const [ma, mb] = toUnit((-.3 + Math.sin(ya) * .25) * screenR, -.42 * screenR * cosB);
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = alpha * (faceA ? .55 : .3); ctx.drawImage(SPR.reflMoon, ma - .42, mb - .42, .84, .84);
          const [la, lb] = toUnit((.42 + Math.cos(ya) * .15) * screenR, -.1 * screenR * cosB);
          ctx.globalAlpha = alpha * (faceA ? .4 : .22); ctx.drawImage(SPR.glowWarm, la - .2, lb - .2, .4, .4);
          ctx.restore();
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = alpha; ctx.globalCompositeOperation = 'source-over';
      }
    }
    ctx.strokeStyle = faceA ? 'rgba(255,225,170,.7)' : 'rgba(255,255,255,.9)'; ctx.lineWidth = 1.8; strokeSegs(faceA ? rimTop : rimBot, visN);
    if (fxQ > 0 && screenR > 8) { // 漆面／釉面鏡面反光：位置隨鏡頭角度移動
      const ya = (cameraYaw + breathYaw) * Math.PI / 180;
      const hx = fc.x + Math.cos(ya * 2) * screenR * .35, hy = fc.y - screenR * .3 * cosB + Math.sin(ya * 2) * screenR * .12;
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = alpha * (faceA ? .38 : .26);
      ctx.drawImage(SPR.spec, hx - screenR * .55, hy - screenR * .3, screenR * 1.1, screenR * .6);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = alpha;
    }
    // 底環的光暈（黑＝紅、白＝青）＋翻到直立時的閃光（遮住側面切換）
    if (fxQ > 0 && !noShadow) {
      const dd = Math.abs(dirDepth(n));
      if (dd < .3) glow(rimMid[0].x * .5 + rimMid[DSEG / 2].x * .5, rimMid[0].y * .5 + rimMid[DSEG / 2].y * .5, screenR * 2, [255, 235, 255], alpha * (1 - dd / .3) * .9);
    }
    ctx.globalAlpha = 1;
    if (glint) glow(rimMid[0].x, rimMid[0].y, screenR * 1.3, [255, 230, 160], .8);
    return fc;
  }

  const lastMoveRow = () => { const m = moveHistory[moveHistory.length - 1]; return m && !gameEnded ? m.row : -1; };
  const lastMoveCol = () => { const m = moveHistory[moveHistory.length - 1]; return m ? m.col : -1; };
  function drawPlanetPiece(row, col, player, pieceScale, lift, alpha, isLast) { // 沿用舊名稱
    if (isLast && lift === 0) { // 最後一手：落點留一圈淡淡的朱色印記
      const c = get3DPoint(row, col, .8), r = CELL_SIZE * .49 * lastScale;
      strokeEllipse(c.x - r, c.y - r * cosB, r * 2, r * 2 * cosB, 'rgba(230,50,35,.85)', 2.4);
      const d = get3DPoint(row - .43, col + .43, .8);
      ctx.fillStyle = 'rgba(214,40,30,.95)'; ctx.fillRect(d.x - 5, d.y - 5, 10, 10);
    }
    const B = pieceBasis[row][col] && gameBoard.grid[row][col] === player && pieceScale === 1 ? pieceBasis[row][col] : restBasis(player);
    drawDisc(row, col, B, lift, pieceScale, alpha / 255, false);
  }

  // ============================================================
  //  配音：瀏覽器內建語音（離線可用的系統語音優先）
  //  和 HW06 區隔：HW06 用 Hanhan／Yating／Zhiwei、音高 1.0；這裡優先選不同的聲音，並調整音高與語速
  // ============================================================
  const Voice = (() => {
    const ok = typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance !== 'undefined';
    let voices = [], lastSpoke = -1e9, subTimer = 0;
    let talkWho = null, talkUntil = 0;              // 給立繪對嘴用
    const subEl = document.getElementById('subtitle');
    function load() { try { voices = window.speechSynthesis.getVoices() || []; } catch (e) { voices = []; } }
    if (ok) { load(); try { window.speechSynthesis.onvoiceschanged = load; } catch (e) { } }
    const FEMALE = [/Yaoyao/i, /Huihui/i, /HsiaoYu/i, /Xiaoyi/i, /Mei-?Jia/i, /Sin-?ji/i, /Tingting/i, /female|女/i, /Hanhan/i, /Yating/i];
    const MALE = [/Kangkang/i, /YunJhe/i, /Yunyang/i, /Yunjian/i, /Yunxi/i, /male|男/i, /Zhiwei/i];
    function pick(who) {
      const zh = voices.filter(v => /^zh|cmn|yue/i.test(v.lang));
      const pool = zh.filter(v => v.localService !== false).length ? zh.filter(v => v.localService !== false) : zh;
      if (who === 'narrator') return pool.find(x => /Hanhan|Yating|HsiaoChen|Tingting|female|女/i.test(x.name)) || pool[0] || null;
      for (const re of (who === 'tamamo' ? FEMALE : MALE)) { const v = pool.find(x => re.test(x.name)); if (v) return v; }
      return pool[who === 'tamamo' ? 0 : pool.length - 1] || null;
    }
    const speech = { sakuya: document.getElementById('speechL'), tamamo: document.getElementById('speechR') };
    const side = { sakuya: document.getElementById('sideL'), tamamo: document.getElementById('sideR') };
    let sideTimer = 0;
    function showSide(who, line, ms) { // 對局中：台詞顯示在該角色立繪下方
      const el = speech[who];
      if (el) { el.textContent = line; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
      for (const k in side) if (side[k]) side[k].classList.toggle('talking', k === who);
      clearTimeout(sideTimer); sideTimer = setTimeout(() => { for (const k in side) if (side[k]) side[k].classList.remove('talking'); }, ms);
    }
    function showSub(who, line, ms) {
      if (!subEl) return;
      subEl.innerHTML = '';
      const n = document.createElement('b'); n.textContent = NAMES[who] || who;
      n.className = who === 'tamamo' ? 'who-fox' : 'who-sky';
      const t = document.createElement('span'); t.textContent = line;
      subEl.append(n, t); subEl.hidden = false;
      clearTimeout(subTimer); subTimer = setTimeout(() => { subEl.hidden = true; }, ms);
    }
    function say(who, line, force, inStory, onEnd) {   // 回傳 true＝真的有念出來（onEnd 會在念完時呼叫）
      if (closing) return false;
      const now = performance.now();
      if (!force && now - lastSpoke < 3200) return false;
      lastSpoke = now;
      const ms = 1200 + line.length * 230;
      talkWho = who; talkUntil = now + line.length * 210 + 400;
      if (!inStory) { showSide(who, line, ms); showSub(who, line, ms); }
      if (ok) try { window.speechSynthesis.cancel(); } catch (e) { }
      if (!ok || muted) return false;
      try {
        const u = new SpeechSynthesisUtterance(line);
        if (onEnd) u.onend = onEnd;
        const v = pick(who);
        if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'zh-TW';
        u.pitch = who === 'tamamo' ? 1.28 : who === 'sakuya' ? .76 : .95;   // 玉藻前偏高偏俏皮、朔夜偏低沉、旁白中性
        u.rate = (who === 'tamamo' ? 1.06 : who === 'sakuya' ? .95 : .92) * (inStory ? 1.1 : 1);   // 劇情對話稍快
        u.volume = 1;
        window.speechSynthesis.speak(u);
        return true;
      } catch (e) { return false; }
    }
    function cancel() { if (ok) try { window.speechSynthesis.cancel(); } catch (e) { } if (subEl) subEl.hidden = true; }
    const talking = who => talkWho === who && performance.now() < talkUntil;
    return { say, cancel, talking };
  })();
  // ============================================================
  //  會動的立繪（比照 HW06 的角色演員）：
  //   呼吸、眨眼、說話對嘴、髮尾／袖口／狐尾局部擺動（臉部權重 0，不扭曲臉）、手部光效，
  //   出招前衝、受擊後縮、大奧義全身光環、勝負姿態。
  //   擺動用 WebGL 網格（GPU 做），沒有 WebGL 或省電模式時改成靜態圖＋呼吸，不會拖慢 CPU。
  //   座標都是原圖 686×1024 像素。
  // ============================================================
  const Actor = (() => {
    const SW = 686, SH = 1024;
    const sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const ell = (x, y, cx, cy, rx, ry) => Math.hypot((x - cx) / rx, (y - cy) / ry);
    const DEF = {
      sakuya: {
        el: 'sideL', dir: 1,
        eyes: [[312, 249, 17, 7], [381, 247, 17, 7]], skin: '#ecd2c1', lid: '#d4a597', lash: '#2a1410',
        mouth: [347, 306, 15], aura: [255, 205, 110],
        glows: [[343, 428, 46, [255, 215, 130]], [520, 612, 120, [170, 140, 255]]],
        // v6 骨架區塊：舉起的劍指以手腕為軸點動、法陣緩慢擺轉、符紙上下飄
        bones: [
          { kind: 'rot', cx: 345, cy: 495, rx: 55, ry: 100, px: 330, py: 585, amp: .07, f: 2.1, ph: 0, act: .16 },
          { kind: 'rot', cx: 520, cy: 640, rx: 150, ry: 140, px: 520, py: 640, amp: .05, f: .8, ph: 1 },
          { kind: 'float', cx: 400, cy: 730, rx: 60, ry: 50, amp: 7, f: 1.7, ph: .5 },
          { kind: 'float', cx: 160, cy: 390, rx: 40, ry: 50, amp: 6, f: 1.9, ph: 2 },
          { kind: 'float', cx: 80, cy: 640, rx: 70, ry: 70, amp: 7, f: 1.5, ph: 3 },
          { kind: 'float', cx: 630, cy: 640, rx: 45, ry: 70, amp: 6, f: 1.6, ph: 4 }
        ],
        weight(x, y) {
          const f = ell(x, y, 348, 285, 82, 105), h = ell(x, y, 345, 495, 70, 115);
          if (f < 1) return 0;
          const guard = Math.min(1, (f - 1) / .5) * (h < 1.2 ? 0 : 1);   // 手交給骨架處理
          const hair = .8 * sm(70, 210, Math.abs(x - 348)) * sm(160, 380, y) * (1 - sm(820, 1000, y));
          const cloth = .75 * sm(620, 1024, y) * (.35 + .65 * Math.min(1, Math.abs(x - 348) / 300));
          const top = y < 150 ? .5 * (1 - sm(40, 150, y)) : 0;
          return guard * Math.min(1, hair + cloth + top);
        }
      },
      tamamo: {
        el: 'sideR', dir: -1,
        eyes: [[334, 256, 15, 7], [387, 262, 15, 7]], skin: '#f2d1bd', lid: '#d9988c', lash: '#3a1414',
        mouth: [360, 302, 11], aura: [190, 120, 255],
        glows: [[585, 300, 70, [200, 130, 255]]],
        // v6 骨架區塊：搧扇子、托著狐火的手上下浮
        bones: [
          { kind: 'rot', cx: 290, cy: 420, rx: 110, ry: 85, px: 250, py: 490, amp: .1, f: 3.2, ph: 0, act: .2 },
          { kind: 'rot', cx: 580, cy: 380, rx: 70, ry: 60, px: 515, py: 455, amp: .07, f: 1.8, ph: 1 }
        ],
        weight(x, y) {
          const f = ell(x, y, 360, 285, 78, 100), fl = ell(x, y, 585, 300, 60, 80);
          if (f < 1) return 0;
          const guard = Math.min(1, (f - 1) / .5) * (fl < 1 ? .4 : 1);
          const tails = Math.max(0, 1 - Math.min(ell(x, y, 120, 560, 190, 420), ell(x, y, 600, 520, 170, 430)));
          const hair = .7 * sm(70, 200, Math.abs(x - 360)) * sm(200, 420, y) * (1 - sm(850, 1024, y));
          const cloth = .6 * sm(650, 1024, y) * (.4 + .6 * Math.min(1, Math.abs(x - 360) / 300));
          const ears = y < 190 ? .45 * (1 - sm(40, 190, y)) : 0;
          return guard * Math.min(1, 1.3 * tails + hair + cloth + ears);
        }
      }
    };
    const GX = 26, GY = 38;
    const st = {};
    let ready = false, lastFrame = 0;
    function makeGL(cv, img) {
      let gl = null;
      try { gl = cv.getContext('webgl', { premultipliedAlpha: false, antialias: false, preserveDrawingBuffer: false }); } catch (e) { gl = null; }
      if (!gl) return null;
      const vs = 'attribute vec2 p;attribute vec2 uv;varying vec2 v;void main(){v=uv;gl_Position=vec4(p,0.,1.);}';
      const fs = 'precision mediump float;varying vec2 v;uniform sampler2D t;void main(){gl_FragColor=texture2D(t,v);}';
      const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return o; };
      const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
      gl.useProgram(pr);
      const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); } catch (e) { return null; }
      const n = (GX + 1) * (GY + 1);
      const uv = new Float32Array(n * 2), src = new Float32Array(n * 2);
      for (let j = 0, k = 0; j <= GY; j++) for (let i = 0; i <= GX; i++, k++) { uv[k * 2] = i / GX; uv[k * 2 + 1] = j / GY; src[k * 2] = i / GX * SW; src[k * 2 + 1] = j / GY * SH; }
      const idx = new Uint16Array(GX * GY * 6);
      for (let j = 0, q = 0; j < GY; j++) for (let i = 0; i < GX; i++) { const a = j * (GX + 1) + i, b = a + 1, c = a + GX + 1, d = c + 1; idx.set([a, b, c, b, d, c], q); q += 6; }
      const ub = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ub); gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
      const la = gl.getAttribLocation(pr, 'uv'); gl.enableVertexAttribArray(la); gl.vertexAttribPointer(la, 2, gl.FLOAT, false, 0, 0);
      const pb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pb);
      const lp = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 2, gl.FLOAT, false, 0, 0);
      const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      return { gl, pb, n, src, pos: new Float32Array(n * 2), count: idx.length };
    }
    function init() {
      for (const who in DEF) {
        const d = DEF[who], host = document.querySelector('#' + d.el + ' .side-portrait'), img = IMG[who];
        if (!host || !img) return;
        const wrap = document.createElement('div'); wrap.className = 'actor';
        const cg = document.createElement('canvas'), co = document.createElement('canvas');
        cg.className = 'actor-base'; co.className = 'actor-ov';
        wrap.append(cg, co); host.appendChild(wrap);
        const w = new Array((GX + 1) * (GY + 1));
        for (let j = 0, k = 0; j <= GY; j++) for (let i = 0; i <= GX; i++, k++) w[k] = d.weight(i / GX * SW, j / GY * SH);
        st[who] = { d, host, wrap, cg, co, oc: co.getContext('2d'), img, w, glr: null, c2: null, W: 0, H: 0, sc: 1, ox: 0, oy: 0,
          nextBlink: 1 + Math.random() * 2, blinkT: -9, act: 'idle', actT: -9, actDur: 1, flames: [] };
        host.classList.add('animated');
      }
      ready = true;
    }
    function fit(a) {
      const r = a.host.getBoundingClientRect();
      const q = Math.min(window.devicePixelRatio || 1, fxQ === 2 ? 1.5 : 1);
      const W = Math.max(2, Math.round(r.width * q)), H = Math.max(2, Math.round(r.height * q));
      if (W === a.W && H === a.H) return;
      a.W = W; a.H = H; a.q = q;
      a.cg.width = a.co.width = W; a.cg.height = a.co.height = H;
      a.sc = Math.max(W / SW, H / SH); a.ox = (W - SW * a.sc) / 2; a.oy = (H - SH * a.sc) * .08;   // 等同 object-position 50% 8%
      if (!a.glr && !a.glFail) { a.glr = makeGL(a.cg, a.img); if (!a.glr) a.glFail = true; }
      if (!a.glr) { // 沒有 WebGL：靜態底圖（只畫一次）
        if (!a.c2) { const c = document.createElement('canvas'); a.wrap.replaceChild(c, a.cg); c.className = 'actor-base'; a.cg = c; a.glr = null; a.glFail = true; }
        a.cg.width = W; a.cg.height = H;
        a.c2 = a.cg.getContext('2d'); a.c2.drawImage(a.img, a.ox, a.oy, SW * a.sc, SH * a.sc);
      }
    }
    function act(who, name, ms) { const a = st[who]; if (!a) return; a.act = name; a.actT = performance.now() / 1000; a.actDur = Math.max(.2, (ms || 600) / 1000); }
    function actEnv(a, t) {
      const k = (t - a.actT) / a.actDur;
      if (a.act === 'idle' || k < 0 || k > 1.4) return 0;
      return k < .15 ? k / .15 : k < 1 ? 1 : 1 - (k - 1) / .4;
    }
    function frame() {
      if (!ready) { if (IMG.sakuya && IMG.tamamo) init(); else return; }
      const now = performance.now();
      if (now - lastFrame < (fxQ === 2 ? 33 : 50) || document.hidden) return;   // 每秒 30（標準 20）次就夠
      lastFrame = now;
      const t = now / 1000;
      for (const who in st) {
        const a = st[who], d = a.d;
        if (!a.host.offsetParent) continue;
        const talking = Voice.talking(who);
        fit(a);
        const env = actEnv(a, t), name = env > 0 ? a.act : 'idle';
        const losing = a.host.parentElement.classList.contains('losing');
        // 1. 局部擺動（GPU）
        if (a.glr) {
          const on = fxQ === 0 ? 0 : 1;
          const R = a.glr, gl = R.gl, amp = on * (who === 'tamamo' ? 11 : 9) * (name === 'ougi' ? 1 + 1.8 * env : name === 'attack' ? 1 + .8 * env : name === 'hit' ? 1 + 1.2 * env : 1);
          const ph = who === 'tamamo' ? 1.3 : 0;
          // 骨架角度（每幀算一次）
          const bones = d.bones || [];
          for (const b of bones) {
            b.cur = on * (b.amp * Math.sin(t * b.f + b.ph) + (b.act && (name === 'attack' || name === 'ougi') ? b.act * env : 0));
            if (talking && b.act) b.cur += on * .04 * Math.sin(t * 7);
          }
          for (let k = 0; k < R.n; k++) {
            const x = R.src[k * 2], y = R.src[k * 2 + 1], w = a.w[k];
            let dx = 0, dy = 0;
            if (w > 0) { // 衣服、頭髮、尾巴：由上往下傳的波浪（尾巴依方位錯開相位）
              const tp = who === 'tamamo' ? Math.atan2(y - 600, x - 340) * 3 : 0;
              dx = w * amp * Math.sin(t * 1.6 + ph + tp - y * .012 + x * .003);
              dy = w * amp * .4 * Math.sin(t * 1.25 + ph + tp + x * .009);
            }
            for (const b of bones) {
              const e = ell(x, y, b.cx, b.cy, b.rx, b.ry); if (e > 1.35) continue;
              const bw = e < .75 ? 1 : 1 - sm(.75, 1.35, e);
              if (b.kind === 'rot') {
                const th = b.cur * bw, c = Math.cos(th), sn = Math.sin(th), rx = x - b.px, ry = y - b.py;
                dx += rx * c - ry * sn - rx; dy += rx * sn + ry * c - ry;
              } else dy += bw * on * b.amp * Math.sin(t * b.f + b.ph);
            }
            R.pos[k * 2] = ((a.ox + (x + dx) * a.sc) / a.W) * 2 - 1;
            R.pos[k * 2 + 1] = 1 - ((a.oy + (y + dy) * a.sc) / a.H) * 2;
          }
          gl.viewport(0, 0, a.W, a.H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
          gl.bindBuffer(gl.ARRAY_BUFFER, R.pb); gl.bufferData(gl.ARRAY_BUFFER, R.pos, gl.DYNAMIC_DRAW);
          gl.drawElements(gl.TRIANGLES, R.count, gl.UNSIGNED_SHORT, 0);
        }
        // 2. 疊加層：眨眼、對嘴、手部光效、受擊紅閃
        const g = a.oc, S = a.sc;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, a.W, a.H);
        g.setTransform(S, 0, 0, S, a.ox, a.oy);
        if (t > a.nextBlink) { a.blinkT = t; a.nextBlink = t + 2.2 + Math.random() * 3.2; if (Math.random() < .2) a.nextBlink = t + .3; }
        const bk = (t - a.blinkT) / .17;
        if (bk >= 0 && bk <= 1) {
          const c = Math.sin(bk * Math.PI);                       // 0→1→0
          for (const [ex, ey, rx, ry] of d.eyes) {
            g.globalAlpha = Math.min(1, c * 1.6);
            g.fillStyle = d.lid;
            g.beginPath(); g.ellipse(ex, ey - ry * (1 - c) * .6, rx * 1.12, ry * (.4 + .9 * c), 0, 0, Math.PI * 2); g.fill();
            g.fillStyle = d.skin; g.globalAlpha = Math.min(1, c * 1.6) * .55;
            g.beginPath(); g.ellipse(ex, ey - ry * .5, rx * .9, ry * .45, 0, 0, Math.PI * 2); g.fill();
            g.globalAlpha = Math.min(1, c * 1.8);
            g.strokeStyle = d.lash; g.lineWidth = 2.6; g.lineCap = 'round';
            g.beginPath(); g.moveTo(ex - rx * 1.05, ey + ry * .1); g.quadraticCurveTo(ex, ey + ry * (.2 + .7 * c), ex + rx * 1.05, ey); g.stroke();
          }
          g.globalAlpha = 1;
        }
        if (Voice.talking(who)) {
          const m = Math.max(0, Math.sin(t * 17) * .6 + Math.sin(t * 9.3) * .5);
          if (m > .08) {
            const [mx, my, mw] = d.mouth;
            g.fillStyle = 'rgba(70,14,18,.9)';
            g.beginPath(); g.ellipse(mx, my + 1 + m * 1.6, mw * .5, .8 + m * 3.2, 0, 0, Math.PI * 2); g.fill();
          }
        }
        g.globalCompositeOperation = 'lighter';
        for (const [gx, gy, gr, col] of d.glows) {
          const pulse = .35 + .25 * Math.sin(t * 3 + gx) + (name === 'attack' || name === 'ougi' ? env * .9 : 0);
          g.globalAlpha = clamp(pulse, 0, 1);
          g.drawImage(glowSprite(col), gx - gr, gy - gr, gr * 2, gr * 2);
        }
        if (who === 'tamamo' && fxQ > 0) { // 掌心狐火往上冒
          if (a.flames.length < 7 && Math.random() < .5) a.flames.push({ x: 585 + (Math.random() - .5) * 40, y: 300, v: 1 + Math.random() * 2, l: 1 });
          for (let i = a.flames.length - 1; i >= 0; i--) { const f = a.flames[i]; f.y -= f.v * 2; f.l -= .05; if (f.l <= 0) { a.flames.splice(i, 1); continue; } g.globalAlpha = f.l; g.drawImage(glowSprite([200, 130, 255]), f.x - 12, f.y - 12, 24, 24); }
        }
        if (name === 'ougi') { g.globalAlpha = env * .6; g.drawImage(glowSprite(d.aura), -100, 50, SW + 200, SH); }
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        if (name === 'hit') { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = `rgba(255,40,30,${.35 * env})`; g.fillRect(0, 0, a.W, a.H); }
        // 3. 整體姿態（CSS transform，交給合成器）
        const br = Math.sin(t * (losing ? 3.4 : 1.7) + (who === 'tamamo' ? 1.2 : 0));
        let tx = 0, ty = 0, sc = 1 + .006 * br, rot = 0;
        if (name === 'attack') { tx = d.dir * 14 * env; sc += .06 * env; rot = d.dir * .015 * env; }
        if (name === 'hit') { tx = -d.dir * 10 * env + Math.sin(t * 70) * 6 * env; rot = -d.dir * .02 * env; }
        if (name === 'ougi') { sc += .08 * env; ty = -6 * env; }
        if (name === 'win') { sc += .05 * env; ty = -4 * env; }
        if (name === 'lose') { ty = 10 * env; sc -= .02 * env; }
        if (losing) tx += Math.sin(t * 40) * .8;
        a.wrap.style.transform = `translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px) rotate(${rot.toFixed(3)}rad) scale(${sc.toFixed(4)},${(sc + .006 * br).toFixed(4)})`;
      }
    }
    return { frame, act };
  })();
  const actorOf = player => player === BLACK ? 'sakuya' : 'tamamo';

  const LINES = {
    introFox: '哎呀，又來一個不怕死的陰陽師？今晚的京都，是我的地盤喔。',
    introSky: '廢話少說。一盤定勝負，天亮之前我就把妳封回去。',
    cornerFox: '這個角，我就收下囉。',
    cornerSky: '角落拿下了！',
    comboFox: '全部給我翻過來！',
    comboSky: '一口氣翻回來！',
    passFox: '動不了了吧？乖乖看著就好。',
    passSky: '被我封住了吧！',
    leadFox: '想贏我？還早得很呢。',
    leadSky: '換我領先了！',
    lateFox: '快天亮了呢……可惜，你等不到了。',
    kimonFox: '鬼門，開了喔。',
    kimonSky: '鬼門，封！',
    winFox: '天亮？這座城今晚不會天亮了。',
    loseSky: '可惡……這一局，是我輸了。',
    winSky: '天亮了。玉藻前，回妳的山裡去吧。',
    loseFox: '竟然輸了？下次可沒這麼簡單。',
    drawFox: '平手？真無趣，下次再陪你玩。',
    restartSky: '再來一局！'
  };

  // ============================================================
  //  星球翻面（依修正文件第 2、7 點的分鏡）
  //   0–110ms   升空：夾擊光束貼著盤面打到格底，星球彈升半顆球高，投影留在盤面      ♪ 破空聲
  //   110–220ms 斜軸翻轉：星球斜著轉進陰影，只剩一道亮邊                              ♪ 低頻下沉，換面前一瞬空拍
  //   220ms     換面重擊：新星球在斜光下翻亮＋盤面衝擊環＋鏡頭短震（全部鎖在同一拍）  ♪ 重低音＋清脆裂響
  //   220–360ms 落回原格：加速落下、陰影收緊、格框亮一下                              ♪ 落定聲＋短尾韻
  //  多顆時沿真正的夾擊方向一顆顆翻，聲音依左右位置定位；翻 5 顆以上或兩路以上，最後在中央收成最重一擊
  // ============================================================
  // v4 新分鏡（總長 520ms）：
  //   0–60 蓄力下壓（厚度壓扁、邊緣靈光）→ 60–200 弧線彈起 → 120–400 空中翻轉（側面雕紋迎光一閃）
  //   → 300–430 加速落下 → 430 觸地撞擊（符紙碎屑＋衝擊環）→ 430–520 回彈晃動（像硬幣落地）
  const FLIP_PRESS = 60, FLIP_LIFT = 200, FLIP_TURN_END = 400, FLIP_SWAP = 430, FLIP_END = 520;
  const flipAnim = Array.from({ length: 8 }, () => new Array(8).fill(null));
  const flipRings = [], cellFlashes = [], impactQueue = [];

  function tensionLevel() { // 0（開局）～1（終局），讓節奏越接近結束越快、越重
    const s = gameBoard.getScore();
    return clamp(1 - (64 - s.black - s.white) / 40, 0, 1);
  }

  function scheduleFlips(row, col, flipped, player, score, T0, slow) {
    const u = tensionLevel();
    const step = 60 - 15 * u;             // 骨牌波：相鄰兩顆的間隔（終局 45ms）
    const lead = 70;
    const items = [];
    const dirs = new Set();
    let maxStart = 0;
    for (const p of flipped) {
      if (p.row === row && p.col === col) continue;
      const k = Math.max(Math.abs(p.row - row), Math.abs(p.col - col));
      const dir = Math.sign(p.row - row) * 3 + Math.sign(p.col - col);
      dirs.add(dir);
      const start = lead + (k - 1) * step;
      items.push({ p, start, k });
      if (start > maxStart) maxStart = start;
    }
    items.sort((a, b) => a.start - b.start);
    const big = score >= 5 || dirs.size >= 2;
    items.forEach((it, idx) => {
      const sp = get3DPoint(it.p.row, it.p.col, 0);
      const pan = clamp((sp.x / W) * 2 - 1, -1, 1) * .8;
      const last = it.start === maxStart;
      const k = 1 + .25 * u + (score >= 5 ? .4 * it.start / Math.max(1, maxStart) : 0);
      const dr = Math.sign(it.p.row - row), dc = Math.sign(it.p.col - col);
      const al = Math.hypot(dr, dc) || 1;
      const axis = [-dc / al, dr / al, 0];               // 垂直於夾擊方向的水平軸：棋子往遠離落子點的方向翻
      const b0 = pieceBasis[it.p.row][it.p.col] || restBasis(3 - player);
      const b1 = rotBasis(b0, axis, Math.PI);
      flipAnim[it.p.row][it.p.col] = { start: T0 + it.start * slow, slow, from: 3 - player, to: player, ox: row, oc: col, last, big, axis, b0, b1, order: it.k - 1 };
      const ms = it.start * slow;
      if (idx < 10) SFX.skim(ms - 60 * slow, pan);
      SFX.flipUp(ms + FLIP_PRESS * slow, pan, idx);
      if (!(big && last)) SFX.flipLand(ms + FLIP_SWAP * slow, pan, idx, k);
      impactQueue.push({ t: T0 + ms + FLIP_SWAP * slow, row: it.p.row, col: it.p.col, player, heavy: big && last, k, or: row, oc: col });
    });
    if (big && items.length) {
      const ms = maxStart * slow + FLIP_SWAP * slow;
      SFX.finalHit(ms, 1 + .3 * u);
      if (score >= 6) SFX.comboRoll(ms - Math.min(6, score) * 70, Math.min(6, score));
    }
    return maxStart + FLIP_END + 60;
  }

  // 緊張感：剩 24 格心跳 → 16 格加低音太鼓節拍 → 10 格節拍加倍＋時鐘 → 4 格全部最快
  let nextBeat = 0;
  let nextDread = 9000, lastDread = -1;
  function tensionTick() {
    if (gameEnded || restarting || introFrames > 0 || closing || turnCountdownActive() || ougiActive()) return;
    { // 環境驚嚇音：每 6～12 秒一次，不連續同一種
      const t = clock();
      if (t > nextDread) { let k; do k = (Math.random() * 7) | 0; while (k === lastDread); lastDread = k; SFX.dread(0, k); nextDread = t + 6000 + Math.random() * 6000; }
    }
    const s = gameBoard.getScore();
    const e = 64 - s.black - s.white;
    if (e > 24) return;
    const t = clock();
    if (t < nextBeat) return;
    const u = 1 - e / 24;
    const interval = e <= 4 ? 300 : 980 - u * 600;
    SFX.heartbeat(0, .35 + .65 * u);
    if (e <= 16) SFX.tensionDrum(interval / 2, .5 + .5 * u);
    if (e <= 10) { SFX.tensionDrum(interval / 4, .45 + .4 * u); SFX.tensionDrum(interval * 3 / 4, .45 + .4 * u); SFX.clockTick(interval / 2, .5 + .5 * u); SFX.clap(interval * .62, .7 + .3 * u); }
    nextBeat = t + interval;
  }

  // 每一顆翻面觸地：衝擊環、短震、符紙碎屑
  function processImpacts() {
    const t = clock();
    for (let i = impactQueue.length - 1; i >= 0; i--) {
      const im = impactQueue[i];
      if (t < im.t) continue;
      impactQueue.splice(i, 1);
      flipRings.push({ row: im.row, col: im.col, t0: im.t, player: im.player, max: im.heavy ? 6.5 : 1.9, dur: im.heavy ? 700 : 420, heavy: im.heavy });
      cellFlashes.push({ row: im.row, col: im.col, t0: im.t });
      if (im.or !== undefined) fx.trails.push({ fr: im.or, fc: im.oc, row: im.row, col: im.col, player: im.player, t0: im.t });
      addShake(im.heavy ? 12 : 3.5, im.heavy ? 10 : 3);
      if (im.heavy) { zoomPunchFrames = 14; zoomPunch = Math.max(zoomPunch, .12); fx.flash = Math.max(fx.flash, .3); }
      duckBgm(im.heavy ? .4 : .2);
      const p = get3DPoint(im.row, im.col, 6);
      const n = Math.round((im.heavy ? 30 : 10) * QK());
      for (let j = 0; j < n; j++) {
        const a = rand() * Math.PI * 2, sp = 2 + rand() * (im.heavy ? 9 : 4.5);
        addParticle(p.x, p.y, Math.cos(a) * sp, Math.sin(a) * sp * .6 - 2, j % 3 === 0 ? 3 : 0, accentRGB(im.player), j % 3 === 0 ? 9 : 4, 255);
      }
    }
  }

  // 盤面層：夾擊光束、格底命中光、衝擊環、格框閃光（畫在棋子下方）
  function drawFlipFloor() {
    const t = clock();
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++) {
        const a = flipAnim[r][c];
        if (!a) continue;
        const e = (t - a.start) / a.slow;
        if (e > -90 && e < 60) { // 光束貼著盤面衝過去
          const o = get3DPoint(a.ox, a.oc, 1.5), tg = get3DPoint(r, c, 1.5);
          const head = lerpPoint(o, tg, clamp((e + 90) / 90, 0, 1));
          const tail = lerpPoint(o, tg, clamp((e + 20) / 90, 0, 1));
          const al = e < 0 ? 1 : 1 - e / 60;
          lineP(tail, head, rgbA(accentRGB(a.to), 110 * al), 10);
          lineP(tail, head, argb(255 * al, 255, 250, 235), 2.6);
          glow(head.x, head.y, 22, accentRGB(a.to), al);
        }
        if (e >= 0 && e < FLIP_PRESS + 40) { const q = get3DPoint(r, c, 1); glow(q.x, q.y, 46 * lastScale, accentRGB(a.to), 1 - e / (FLIP_PRESS + 40)); } // 蓄力靈光
      }
    ctx.globalCompositeOperation = 'lighter';
    for (let i = flipRings.length - 1; i >= 0; i--) {
      const ring = flipRings[i];
      const p = (t - ring.t0) / ring.dur;
      if (p >= 1) { flipRings.splice(i, 1); continue; }
      if (p < 0) continue;
      const rad = .35 + (ring.max - .35) * easeOut3(p);
      const pts = new Array(32);
      for (let k = 0; k < 32; k++) {
        const a = k / 32 * Math.PI * 2;
        pts[k] = get3DPoint(ring.row + Math.sin(a) * rad, ring.col + Math.cos(a) * rad, 1.5);
      }
      const al = 1 - p;
      strokePoly(pts, rgbA(accentRGB(ring.player), 150 * al), ring.heavy ? 18 : 10);
      strokePoly(pts, argb(255 * al, 255, 250, 235), ring.heavy ? 4 : 2.4);
      if (ring.heavy && p < .3) { const c0 = get3DPoint(ring.row, ring.col, 2); glow(c0.x, c0.y, 200 * lastScale, accentRGB(ring.player), 1 - p / .3); }
    }
    ctx.globalCompositeOperation = 'source-over';
    for (let i = cellFlashes.length - 1; i >= 0; i--) {
      const f = cellFlashes[i];
      const p = (t - f.t0) / 320;
      if (p >= 1) { cellFlashes.splice(i, 1); continue; }
      if (p < 0) continue;
      strokePoly(getCellPolygon(f.row, f.col, .6), argb(255 * (1 - p), 255, 236, 160), 3);
    }
  }

  function flipBasisAt(a, e) {
    const u = clamp((e - 120) / (FLIP_TURN_END - 120), 0, 1);
    return u <= 0 ? a.b0 : u >= 1 ? a.b1 : rotBasis(a.b0, a.axis, Math.PI * easeInOut(u));
  }
  function flipHeight(a, e) {
    const R = DISC_R * CELL_SIZE;
    const rise = R * 1.25 + 12 + Math.min(a.order || 0, 6) * 5;   // 連翻越後面跳越高
    if (e < FLIP_PRESS) return 0;
    if (e < 200) return rise * easeOut3((e - FLIP_PRESS) / (200 - FLIP_PRESS));
    if (e < 300) return rise + 5 * Math.sin((e - 200) / 100 * Math.PI);
    if (e < FLIP_SWAP) { const u = (e - 300) / (FLIP_SWAP - 300); return rise * (1 - u * u); }
    if (e < FLIP_END) { const u = (e - FLIP_SWAP) / (FLIP_END - FLIP_SWAP); return 8 * Math.sin(u * Math.PI) * (1 - u); }
    return 0;
  }
  // 翻面中的棋子（真實 3D）
  function drawFlippingPiece(row, col, a) {
    const e = (clock() - a.start) / a.slow;
    if (e < 0) { drawDisc(row, col, a.b0, 0, 1, 1, false); return; }
    const R = DISC_R * CELL_SIZE;
    let squash = 1, B;
    if (e < FLIP_PRESS) squash = 1 - .2 * Math.sin(e / FLIP_PRESS * Math.PI / 2);
    else if (e < 200) squash = 1 + .1 * (1 - (e - FLIP_PRESS) / 140);
    if (e < FLIP_SWAP) B = flipBasisAt(a, e);
    else { const u = clamp((e - FLIP_SWAP) / (FLIP_END - FLIP_SWAP), 0, 1); B = rotBasis(a.b1, a.axis, .2 * Math.sin(u * Math.PI * 2.5) * (1 - u)); }
    const h = flipHeight(a, e);
    // 殘影：空中翻轉時留下兩層淡影
    if (fxQ > 0 && e > 140 && e < FLIP_TURN_END) {
      for (let g = fxQ === 2 ? 2 : 1; g >= 1; g--) {
        const eg = e - g * 30;
        drawDisc(row, col, flipBasisAt(a, eg), flipHeight(a, eg), 1, .2 / g, false, 1, true);
      }
    }
    const edgeOn = 1 - Math.abs(B.n[2]);
    if (e < 110) { // 起印時的靈光柱
      const base = get3DPoint(row, col, 1), top = get3DPoint(row, col, h + 40);
      lineP(base, top, rgbA(accentRGB(a.to), 120 * (1 - e / 110)), R * lastScale * 1.5);
    }
    const fc = drawDisc(row, col, B, h, 1, 1, edgeOn > .72, squash);
    const flash = e >= FLIP_SWAP ? Math.max(0, 1 - (e - FLIP_SWAP) / 160) : 0;
    if (flash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      glow(fc.x, fc.y, R * lastScale * (a.last && a.big ? 4 : 2.6), accentRGB(a.to), flash);
      ctx.globalCompositeOperation = 'source-over';
    }
  }


  // ============================================================
  //  局勢演出（百鬼夜行番外篇）：每一招都綁定黑白棋特有的局面
  //   四神降臨（搶角）、鬼門開／鬼門封（東北角）、式神連翻（一次翻 ≥5）、金縛（逼對手跳過）、
  //   晝夜逆轉（領先易主）、丑時三刻（剩 ≤4 格）、天地一擲（最後一手）、鬼火探路＋狐眼（電腦思考）、
  //   落印點數 → 百鬼永夜／破曉 → 繪卷收束（終局）
  //  光暈都用預先畫好的小圖（不用 shadowBlur），電腦太慢時自動精簡
  // ============================================================
  const fx = {
    banners: [], gods: [], shiki: [], binds: [], kimon: null, ushi: null,
    spin: null, cine: null, scan: null, lock: null, eyes: null, endCount: null, sky: null, scroll: null,
    flash: 0, countdownShown: false, stamps: [], vanish: [], impacts: [], boardEv: [], beams: [], trails: []
  };
  const easeInOut = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const easeOut3 = t => 1 - Math.pow(1 - t, 3);
  const easeIn3 = t => t * t * t;
  const easeIn = t => t * t * t;
  const easeOutBack = p => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };

  function resetFx() {
    fx.banners.length = 0; fx.gods.length = 0; fx.shiki.length = 0; fx.binds.length = 0;
    fx.stamps.length = 0; fx.vanish.length = 0; fx.impacts.length = 0; fx.boardEv.length = 0; fx.beams.length = 0; fx.trails.length = 0;
    spawn = null; ougi = null; bigCount = 0; ougiDeck = [];
    fx.kimon = fx.ushi = fx.spin = fx.cine = fx.scan = fx.lock = fx.eyes = fx.endCount = fx.sky = fx.scroll = null;
    fx.flash = 0; fx.countdownShown = false;
    yawExtra = pitchExtra = zoomExtra = 0;
    for (let r = 0; r < 8; r++) { flipAnim[r].fill(null); pieceBasis[r].fill(null); }
    flipRings.length = 0; cellFlashes.length = 0; impactQueue.length = 0;
    for (const L of LANTERNS) L.out = 0;
    nextBeat = 0;
  }

  // 預先畫好的光暈圖（每種顏色只畫一次）
  const glowCache = new Map();
  function glowSprite(rgb) {
    const key = rgb.join(',');
    let c = glowCache.get(key);
    if (!c) {
      c = makeCanvas(64, 64);
      const g = c.getContext('2d');
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, `rgba(${key},1)`); gr.addColorStop(.35, `rgba(${key},.45)`); gr.addColorStop(1, `rgba(${key},0)`);
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      glowCache.set(key, c);
    }
    return c;
  }
  function glow(x, y, r, rgb, a) {
    if (a <= 0 || r <= 0) return;
    ctx.globalAlpha = Math.min(1, a);
    ctx.drawImage(glowSprite(rgb), x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
  }
  const rgbA = (rgb, a) => argb(a, rgb[0], rgb[1], rgb[2]);

  // ---------- 觸發：每一手落子後判斷局勢 ----------
  function triggerMoveFx(row, col, score, flipped, player, move) {
    const t = clock();
    const opp = 3 - player;
    const oppCan = gameBoard.hasValidMoves(opp), meCan = gameBoard.hasValidMoves(player);
    const final = !oppCan && !meCan;
    const godIdx = FOUR_GODS.findIndex(g => g.row === row && g.col === col);
    const forced = !oppCan && meCan;
    const reversal = !!move.leadChange && moveHistory.length > 6;
    const sc = gameBoard.getScore();
    const empties = 64 - sc.black - sc.white;
    const fox = player === WHITE;
    let banner = null, line = null, who = fox ? 'tamamo' : 'sakuya';
    if (final) {
      fx.cine = { t0: t, hold: FLIP_END * 3 + 400 };
      SFX.taikoRoll(0, 6);
      banner = ['天地一擲', '最後一子'];
    }
    if (godIdx >= 0 || score >= 6) sideSurge(player);
    if (score >= 6 || move.leadChange) tugJolt();
    if (godIdx >= 0) {
      const god = FOUR_GODS[godIdx];
      fx.gods.push({ i: godIdx, t0: t, dur: 1900, player });
      SFX.chime(0);
      if (god.kimon) {
        fx.kimon = { t0: t, dur: 1900, player };
        banner = banner || [fox ? '鬼門開' : '鬼門封', fox ? '東北鬼門被玉藻前打開' : '五芒星封住鬼門'];
        line = line || (fox ? LINES.kimonFox : LINES.kimonSky);
      } else {
        banner = banner || ['四神降臨', god.name + '守護' + (fox ? '玉藻前' : '朔夜')];
        line = line || (fox ? LINES.cornerFox : LINES.cornerSky);
      }
    }
    if (score >= 5) {
      spawnShiki(row, col, flipped, t, final ? 3 : 1);
      SFX.paper(0);
      banner = banner || ['式神連翻', '一次翻轉 ' + score + ' 子'];
      line = line || (fox ? LINES.comboFox : LINES.comboSky);
    }
    if (forced) {
      fx.binds.push({ victim: opp, t0: t + 150, dur: 1700 });
      banner = banner || ['金縛', opp === BLACK ? '朔夜無處可下' : '玉藻前無處可下'];
      line = line || (fox ? LINES.passFox : LINES.passSky);
    }
    if (reversal && !final) {
      fx.spin = { t0: t + 120, dur: 1100 };
      banner = banner || ['晝夜逆轉', fox ? '玉藻前奪回領先' : '朔夜取得領先'];
      line = line || (fox ? LINES.leadFox : LINES.leadSky);
    }
    if (!final && empties > 0 && empties <= 4 && !fx.countdownShown) {
      fx.countdownShown = true;
      fx.ushi = { t0: t };
      SFX.templeBell(200);
      banner = banner || ['丑時三刻', '剩餘 ' + empties + ' 格'];
      if (!line) { line = LINES.lateFox; who = 'tamamo'; }
    }
    if (banner) showBanner(banner[0], banner[1], player);
    if (!line && !final && Math.random() < (fox ? .75 : .5)) line = chatter(who);
    if (line) Voice.say(who, line);
    return final;
  }

  // ---------- 和紙短冊（直式長紙條，毛筆字招式名） ----------
  function showBanner(title, sub, player, important) {
    if (important) fx.banners.length = 0;
    else if (fx.banners.length >= 2) fx.banners.length = 1;
    fx.banners.push({ title, sub, player, important, t0: null, dur: important ? 2200 : 1500 });
  }
  function drawBanner() {
    const b = fx.banners[0];
    if (!b) return;
    const t = clock();
    if (b.t0 === null) b.t0 = t;
    const e = t - b.t0;
    if (e >= b.dur) { fx.banners.shift(); return; }
    const chars = [...b.title];
    const fs = Math.round(clamp(H / 16, 30, 50) * (b.important ? 1.15 : 1));
    const w = fs * 1.55, h = chars.length * fs * 1.08 + fs * 1.3;
    const x = b.important ? W / 2 : (b.player === BLACK ? Math.max(w * .8, W * .09) : Math.min(W - w * .8, W * .91));
    const drop = e < 380 ? easeOutBack(e / 380) : 1;
    const out = e > b.dur - 260 ? easeInOut((e - (b.dur - 260)) / 260) : 0;
    const y = -h + (h + 70) * drop - (h + 90) * out;
    const sway = Math.sin(e * .006) * .03 * (1 - out);
    const ac = accentRGB(b.player);
    ctx.save();
    ctx.translate(x, 0); ctx.rotate(sway);
    line(0, 0, 0, y, 'rgba(200,40,30,.9)', 2);                    // 吊繩
    ctx.drawImage(SPR.washi, -w / 2, y, w, h);
    ctx.fillStyle = rgbA(ac, 255); ctx.fillRect(-w / 2, y, w, 6); ctx.fillRect(-w / 2, y + h - 6, w, 6);
    ctx.strokeStyle = 'rgba(90,50,20,.6)'; ctx.lineWidth = 1; ctx.strokeRect(-w / 2, y, w, h);
    ctx.font = `bold ${fs}px ${SEAL_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1a0f08';
    chars.forEach((ch, i) => ctx.fillText(ch, 0, y + fs * .95 + i * fs * 1.08));
    // 朱印
    const sy = y + h - fs * .62;
    ctx.fillStyle = 'rgba(200,40,30,.92)'; ctx.fillRect(-fs * .3, sy - fs * .3, fs * .6, fs * .6);
    ctx.fillStyle = '#fff3e0'; ctx.font = `bold ${Math.round(fs * .36)}px ${SEAL_FONT}`;
    ctx.fillText(b.player === BLACK ? '鶴' : '狐', 0, sy + 1);
    // 說明小牌
    if (b.sub) {
      ctx.font = `bold ${Math.max(12, Math.round(fs * .34))}px ${FONT}`;
      const tw = ctx.measureText(b.sub).width + 18;
      const ty = y + h + 10;
      ctx.fillStyle = 'rgba(20,10,20,.82)'; ctx.fillRect(-tw / 2, ty, tw, fs * .62);
      ctx.strokeStyle = rgbA(ac, 230); ctx.strokeRect(-tw / 2, ty, tw, fs * .62);
      ctx.fillStyle = '#fff'; ctx.fillText(b.sub, 0, ty + fs * .32);
    }
    ctx.restore();
  }

  function drawFlash() {
    if (fx.flash <= 0) return;
    ctx.fillStyle = `rgba(255,236,200,${fx.flash})`;
    ctx.fillRect(0, 0, W, H);
  }

  // ---------- 四神降臨：發光彗帶繞棋盤一圈後沉入角落 ----------
  function drawGods() {
    const t = clock();
    for (let i = fx.gods.length - 1; i >= 0; i--) {
      const gd = fx.gods[i];
      const p = (t - gd.t0) / gd.dur;
      if (p >= 1) { fx.gods.splice(i, 1); continue; }
      const god = FOUR_GODS[gd.i];
      const a0 = Math.atan2(god.row - 3.5, god.col - 3.5);
      const pos = q => { // q: 0→1 沿軌道
        const orbit = Math.min(1, q / .8);
        const ang = a0 + orbit * Math.PI * 2;
        const rad = 6.3 - (q > .8 ? (q - .8) / .2 * 1.4 : 0);
        const z = q < .8 ? 60 + 30 * Math.sin(orbit * Math.PI) : 60 * (1 - (q - .8) / .2);
        return get3DPoint(3.5 + Math.sin(ang) * rad, 3.5 + Math.cos(ang) * rad, z);
      };
      const head = easeInOut(p);
      const trail = [];
      for (let k = 0; k < 16; k++) trail.push(pos(Math.max(0, head - k * .025)));
      const fade = 1 - clamp((p - .9) / .1, 0, 1);
      polyline(trail, rgbA(god.rgb, 70 * fade), 16);
      polyline(trail, rgbA(god.rgb, 220 * fade), 4);
      const hp = trail[0];
      glow(hp.x, hp.y, 60, god.rgb, .8 * fade);
      const s = 34;
      ctx.save(); ctx.translate(hp.x, hp.y); ctx.rotate(t * .004);
      ctx.globalAlpha = fade; ctx.drawImage(SPR.gods[gd.i], -s, -s, s * 2, s * 2); ctx.globalAlpha = 1;
      ctx.restore();
      if (p > .88) { // 沉入角落的光環
        const c = get3DPoint(god.row, god.col, 2);
        const rr = (p - .88) / .12 * 90 * lastScale;
        strokeEllipse(c.x - rr, c.y - rr * cosB, rr * 2, rr * 2 * cosB, rgbA(god.rgb, 255 * fade), 3);
      }
    }
  }

  // ---------- 鬼門開／鬼門封（東北角） ----------
  function drawKimon() {
    const k = fx.kimon;
    if (!k) return;
    const e = clock() - k.t0;
    if (e > k.dur) { fx.kimon = null; return; }
    const p = e / k.dur, fade = 1 - clamp((p - .8) / .2, 0, 1);
    const base = get3DPoint(-.9, 7.9, 0);
    if (k.player === WHITE) { // 鬼門開：鳥居形的門從角落升起，門內湧出紫霧與鬼火
      const rise = easeOut3(Math.min(1, p / .35));
      const h = 150 * rise * lastScale, w = 70 * lastScale;
      glow(base.x, base.y - h * .5, h * .9, [130, 50, 220], .7 * fade);
      ctx.fillStyle = `rgba(20,6,30,${.85 * fade})`;
      ctx.fillRect(base.x - w * .45, base.y - h, w * .9, h);
      ctx.fillStyle = `rgba(190,40,30,${fade})`;
      ctx.fillRect(base.x - w * .55, base.y - h, w * .12, h); ctx.fillRect(base.x + w * .43, base.y - h, w * .12, h);
      ctx.fillRect(base.x - w * .75, base.y - h - 6, w * 1.5, 9); ctx.fillRect(base.x - w * .6, base.y - h + 14, w * 1.2, 6);
      for (let i = 0; i < 5; i++) {
        const q = ((e * .0012 + i * .2) % 1);
        const fx2 = base.x + Math.sin(i * 2.1 + e * .004) * w * .35, fy = base.y - h * .2 - q * h * 1.1;
        ctx.globalAlpha = (1 - q) * fade;
        ctx.drawImage(SPR.foxfire, fx2 - 10, fy - 15, 20, 30);
      }
      ctx.globalAlpha = 1;
    } else { // 鬼門封：五芒星印從上方蓋下
      const drop = easeOutBack(Math.min(1, p / .3));
      const s = 120 * lastScale * (2 - drop);
      const y = base.y - 20 * (1 - drop);
      ctx.globalAlpha = fade;
      ctx.drawImage(SPR.faceA, base.x - s / 2, y - s / 2 * cosB, s, s * cosB);
      ctx.globalAlpha = 1;
      glow(base.x, y, s * .8, PLAYER_ACCENT, .6 * fade);
      text('封', base.x, y - s * .5, Math.round(26 * lastScale), `rgba(255,235,190,${fade})`, 'center', 'middle', SEAL_FONT);
    }
  }

  // ---------- 式神連翻：紙人形沿夾擊線飛過，飛到哪顆就翻哪顆 ----------
  function spawnShiki(row, col, flipped, t, slow) {
    const u = tensionLevel();
    const step = 105 - 30 * u, lead = 150;
    const lines = new Map();
    for (const p of flipped) {
      if (p.row === row && p.col === col) continue;
      const dr = Math.sign(p.row - row), dc = Math.sign(p.col - col);
      const k = Math.max(Math.abs(p.row - row), Math.abs(p.col - col));
      const key = dr * 3 + dc;
      lines.set(key, { dr, dc, len: Math.max(k, (lines.get(key) || { len: 0 }).len) });
    }
    for (const L of lines.values()) fx.shiki.push({ row, col, dr: L.dr, dc: L.dc, len: L.len, t0: t, step: step * slow, lead: lead * slow });
  }
  function drawShiki() {
    const t = clock();
    for (let i = fx.shiki.length - 1; i >= 0; i--) {
      const s = fx.shiki[i];
      const k = (t - s.t0 - s.lead) / s.step + 1 - .6;      // 稍微提前，看起來是式神「帶動」翻面
      if (k > s.len + 1.2) { fx.shiki.splice(i, 1); continue; }
      if (k < 0) continue;
      const r = s.row + s.dr * k, c = s.col + s.dc * k;
      const z = 48 + Math.sin(t * .02 + i) * 6;
      const p = get3DPoint(r, c, z);
      const sz = 30 * lastScale;
      for (let j = 1; j <= 4; j++) { // 紙屑尾跡
        const q = get3DPoint(s.row + s.dr * (k - j * .25), s.col + s.dc * (k - j * .25), z - j * 3);
        ctx.fillStyle = `rgba(255,248,230,${.5 - j * .1})`; ctx.fillRect(q.x - 3, q.y - 2, 5, 4);
      }
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.sin(t * .015 + i) * .3);
      ctx.drawImage(SPR.shiki, -sz * .7, -sz, sz * 1.4, sz * 2);
      ctx.restore();
      glow(p.x, p.y, sz * 1.4, [255, 240, 200], .4);
    }
  }

  // ---------- 金縛：注連繩從四邊收緊、紙垂、「定」字印 ----------
  function drawBinds() {
    const t = clock();
    for (let i = fx.binds.length - 1; i >= 0; i--) {
      const B = fx.binds[i];
      const p = (t - B.t0) / B.dur;
      if (p < 0) continue;
      if (p >= 1) { fx.binds.splice(i, 1); continue; }
      const a = clamp(p / .12, 0, 1) * (1 - clamp((p - .8) / .2, 0, 1));
      const m = 1.8 - easeOut3(Math.min(1, p * 1.8)) * 1.05;
      const rope = boardOutline(m, 20);
      ctx.globalAlpha = a;
      strokePoly(rope, '#5a3a14', 12);
      strokePoly(rope, '#d6b062', 8);
      ctx.setLineDash([7, 7]); ctx.lineDashOffset = -t * .02;
      strokePoly(rope, '#8a6426', 8);
      ctx.setLineDash([]);
      for (let k = 0; k < 4; k++) { // 紙垂
        const A = rope[k], Bp = rope[(k + 1) % 4];
        for (const u of [.33, .66]) {
          const x = A.x + (Bp.x - A.x) * u, y = A.y + (Bp.y - A.y) * u;
          polyline([{ x, y }, { x: x + 7, y: y + 9 }, { x: x - 3, y: y + 17 }, { x: x + 6, y: y + 27 }, { x: x - 2, y: y + 35 }], '#fbf7ec', 4);
        }
      }
      ctx.globalAlpha = 1;
      if (p > .3) {
        const c = get3DPoint(3.5, 3.5, 40);
        const s = 1 + .4 * (1 - clamp((p - .3) / .12, 0, 1));
        const r = 40 * s;
        glow(c.x, c.y, r * 2.4, ZHU, .6 * a);
        ctx.fillStyle = `rgba(200,40,30,${.92 * a})`; ctx.fillRect(c.x - r, c.y - r, r * 2, r * 2);
        ctx.strokeStyle = `rgba(255,230,200,${a})`; ctx.lineWidth = 2; ctx.strokeRect(c.x - r + 4, c.y - r + 4, r * 2 - 8, r * 2 - 8);
        text('定', c.x, c.y + 2, Math.round(r * 1.25), `rgba(255,243,224,${a})`, 'center', 'middle', SEAL_FONT);
      }
    }
  }

  // ---------- 鬼火探路＋狐眼（電腦思考） ----------
  function drawReticles() {
    const t = clock();
    if (fx.scan) {
      const p = easeOut3(clamp((t - fx.scan.t0) / 160, 0, 1));
      fx.scan.r = fx.scan.fr + (fx.scan.tr - fx.scan.fr) * p;
      fx.scan.c = fx.scan.fc + (fx.scan.tc - fx.scan.fc) * p;
      const q = get3DPoint(fx.scan.r, fx.scan.c, 36 + Math.sin(t * .01) * 5);
      const s = 26 * lastScale;
      glow(q.x, q.y + s * .3, s * 1.6, FOX_ACCENT, .5);
      ctx.drawImage(SPR.foxfire, q.x - s * .5, q.y - s * .75, s, s * 1.5);
      const base = get3DPoint(fx.scan.r, fx.scan.c, 1);
      strokeEllipse(base.x - s * .7, base.y - s * .7 * cosB, s * 1.4, s * 1.4 * cosB, 'rgba(190,130,255,.6)', 1.5);
    }
    // 狐眼：在夜空睜開一瞬
    if (fx.eyes) {
      const e = t - fx.eyes.t0;
      if (e > 900) fx.eyes = null;
      else {
        const open = e < 160 ? e / 160 : e > 700 ? 1 - (e - 700) / 200 : 1;
        const cx = W / 2, cy = Math.max(60, H * .13);
        glow(cx, cy, 160, [150, 60, 220], .45 * open);
        for (const sx of [-1, 1]) {
          ctx.save(); ctx.translate(cx + sx * 60, cy); ctx.rotate(sx * -.25); ctx.scale(1, Math.max(.05, open));
          ctx.beginPath(); ctx.moveTo(-34, 0); ctx.quadraticCurveTo(0, -18, 34, 0); ctx.quadraticCurveTo(0, 14, -34, 0); ctx.closePath();
          ctx.fillStyle = 'rgba(255,190,90,.95)'; ctx.fill();
          ctx.fillStyle = '#1a0606'; ctx.beginPath(); ctx.ellipse(0, -1, 4, 11, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }
    }
    if (fx.lock) { // 鬼火俯衝進選定的格子
      const e = t - fx.lock.t0;
      const p = easeInOut(clamp(e / fx.lock.dur, 0, 1));
      const from = { x: W / 2, y: Math.max(60, H * .13) };
      const to = get3DPoint(fx.lock.row, fx.lock.col, 8);
      const x = from.x + (to.x - from.x) * p, y = from.y + (to.y - from.y) * p;
      const s = 34 * (1 - p * .3);
      const fade = e > fx.lock.dur ? 1 - clamp((e - fx.lock.dur) / 300, 0, 1) : 1;
      line(from.x, from.y, x, y, `rgba(190,130,255,${.35 * fade})`, 4);
      ctx.globalAlpha = fade; ctx.drawImage(SPR.foxfire, x - s / 2, y - s * .75, s, s * 1.5); ctx.globalAlpha = 1;
      if (p >= 1) {
        const rr = (e - fx.lock.dur) / 300 * 60 * lastScale;
        strokeEllipse(to.x - rr, to.y - rr * cosB, rr * 2, rr * 2 * cosB, `rgba(200,150,255,${fade})`, 2.5);
      }
    }
  }

  // ---------- 丑時三刻：空格上方的鬼火 ----------
  function drawFinalBeams() {
    if (gameEnded || restarting || introFrames > 0) return;
    const s = gameBoard.getScore();
    const empties = 64 - s.black - s.white;
    if (empties <= 0 || empties > 4) return;
    const t = clock();
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++) {
        if (gameBoard.grid[r][c] !== EMPTY) continue;
        const z = 30 + Math.sin(t * .004 + r + c) * 8;
        const p = get3DPoint(r, c, z), b = get3DPoint(r, c, 1);
        const sz = 24 * lastScale;
        glow(b.x, b.y, sz * 1.6, FOX_ACCENT, .45);
        ctx.drawImage(SPR.foxfire, p.x - sz * .5, p.y - sz * .75, sz, sz * 1.5);
      }
  }

  // ---------- 落印點數 ----------
  function startEndCount() {
    const order = [];
    for (const who of [BLACK, WHITE])
      for (let r = 0; r < 8; r++)
        for (let c = 0; c < 8; c++)
          if (gameBoard.grid[r][c] === who) order.push([r, c]);
    const step = clamp(2300 / Math.max(1, order.length), 20, 60);
    fx.endCount = { t0: clock() + 450, order, step, counted: 0, black: 0, white: 0, done: false, doneAt: 0 };
  }
  function drawStamps() {
    const t = clock();
    for (const st of fx.stamps) {
      const e = t - st.t0;
      const s = (e < 120 ? 1.8 - .8 * (e / 120) : 1) * 5 * lastScale;
      const p = get3DPoint(st.row, st.col, DISC_T + 2);
      ctx.fillStyle = 'rgba(205,40,30,.85)';
      ctx.fillRect(p.x - s, p.y - s * .7, s * 2, s * 1.4);
    }
  }
  function drawEndCount() {
    const ec = fx.endCount;
    if (!ec || restarting) return;
    const t = clock();
    const a = ec.done ? 1 - clamp((t - ec.doneAt) / 900, 0, 1) : clamp((t - ec.t0 + 450) / 300, 0, 1);
    if (a <= 0) return;
    const pw = Math.min(190, W * .2), ph = 120, y = H * .5 - ph / 2;
    ctx.globalAlpha = a;
    for (const side of [0, 1]) {
      const x = side === 0 ? 24 : W - 24 - pw;
      const g = ctx.createLinearGradient(x, y, x, y + ph);
      g.addColorStop(0, '#d9a55e'); g.addColorStop(1, '#9c6630');
      ctx.fillStyle = g; ctx.fillRect(x, y, pw, ph);
      ctx.strokeStyle = '#4a2810'; ctx.lineWidth = 3; ctx.strokeRect(x, y, pw, ph);
      text(side === 0 ? '鶴見朔夜' : '玉藻前', x + pw / 2, y + 20, 16, '#2a1408', 'center', 'middle', SEAL_FONT);
      text(String(side === 0 ? ec.black : ec.white), x + pw / 2, y + 70, 54, side === 0 ? '#1a0f08' : '#5a1fb0', 'center', 'middle', 'Georgia, serif');
    }
    text('落印點數', W / 2, y - 26, 22, '#ffe7b0', 'center', 'middle', SEAL_FONT);
    ctx.globalAlpha = 1;
  }


  // ============================================================
  //  v8 結算：百鬼審判
  //  0–1.2 秒 全暗、血月放大 → 1.2–3.0 秒 棋子化成光點飛進兩側金色大字計數 →
  //  3.0–4.0 秒 勝方立繪放大到中央、敗方立繪碎裂成灰；判決朱印砸下＋比分＋評語 → 4.0 秒 兩顆大按鈕
  // ============================================================
  const JUDGE = { DARK: 1200, FLY: 1200, FLY_END: 3000, PORT: 3000, SEAL: 3400, BTN: 4000 };
  const judgeBtns = document.getElementById('judgeBtns');
  function hideJudgeButtons() { if (judgeBtns) { judgeBtns.classList.remove('show'); judgeBtns.hidden = true; } }
  function showJudgeButtons() { if (judgeBtns && judgeBtns.hidden) { judgeBtns.hidden = false; requestAnimationFrame(() => judgeBtns.classList.add('show')); } }
  function maskedPortrait(key) { // 立繪四邊羽化，疊在畫面上不會有硬邊
    const im = IMG[key]; if (!im) return null;
    const cache = SPR['port_' + key]; if (cache) return cache;
    const w = 520, h = Math.round(520 * im.height / im.width), c = makeCanvas(w, h), g = c.getContext('2d');
    g.drawImage(im, 0, 0, w, h);
    g.globalCompositeOperation = 'destination-in';
    const gx = g.createLinearGradient(0, 0, w, 0); gx.addColorStop(0, 'rgba(0,0,0,0)'); gx.addColorStop(.18, '#000'); gx.addColorStop(.82, '#000'); gx.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gx; g.fillRect(0, 0, w, h);
    const gy = g.createLinearGradient(0, 0, 0, h); gy.addColorStop(0, 'rgba(0,0,0,0)'); gy.addColorStop(.08, '#000'); gy.addColorStop(.8, '#000'); gy.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gy; g.fillRect(0, 0, w, h);
    return (SPR['port_' + key] = c);
  }
  function grayPortrait(key) { // 敗方立繪的灰暗版（預先做好，不在每幀用濾鏡）
    if (SPR['gray_' + key]) return SPR['gray_' + key];
    const src = maskedPortrait(key); if (!src) return null;
    const c = makeCanvas(src.width, src.height), g = c.getContext('2d');
    g.drawImage(src, 0, 0);   // 用合成模式去色＋壓暗（不讀像素，本機 file:// 開也不會出錯）
    g.globalCompositeOperation = 'saturation'; g.fillStyle = '#808080'; g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = '#999'; g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'destination-in'; g.drawImage(src, 0, 0);
    return (SPR['gray_' + key] = c);
  }
  function startJudge() {
    const s = gameBoard.getScore();
    const winner = s.black === s.white ? EMPTY : s.black > s.white ? BLACK : WHITE;
    const loserCount = winner === WHITE ? s.black : winner === BLACK ? s.white : s.black;
    const diff = Math.abs(s.black - s.white);
    const verdict = winner === EMPTY ? '平分秋色' : loserCount === 0 ? '全滅' : loserCount <= 8 ? '壓勝' : diff >= 20 ? '大勝' : '勝利';
    const t0 = clock(), pieces = [];
    let ib = 0, iw = 0;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const v = gameBoard.grid[r][c]; if (!v) continue;
      const k = v === BLACK ? ib++ : iw++;
      pieces.push({ r, c, v, d: k * Math.min(55, (JUDGE.FLY_END - JUDGE.FLY - 500) / Math.max(1, Math.max(s.black, s.white))) });
    }
    const empty = 64 - s.black - s.white;
    const why = empty === 0 ? '' : (s.black === 0 || s.white === 0)
      ? `${s.black === 0 ? '鶴見朔夜' : '玉藻前'}的棋子被吃光，雙方都無處可下，依黑白棋規則提前終局（盤面剩 ${empty} 格）`
      : `盤面剩 ${empty} 格，但雙方都已無處可下，依黑白棋規則提前終局`;
    fx.judge = { t0, winner, black: s.black, white: s.white, verdict, pieces, why, shown: [0, 0], tick: 0, sealed: false, spoke: false };
    maskedPortrait('sakuya'); maskedPortrait('tamamo'); grayPortrait('sakuya'); grayPortrait('tamamo');
    SFX.templeBell(0, 1.2); SFX.dread(200, 0); SFX.roar(500, .6);
    if (winner !== EMPTY) { Actor.act(actorOf(winner), 'win', 6000); Actor.act(actorOf(3 - winner), 'lose', 6000); }
  }
  function judgeTick() { // 每幀：計數音、朱印音、勝方台詞、按鈕
    const j = fx.judge; if (!j || restarting) return;
    const e = clock() - j.t0;
    let nb = 0, nw = 0;
    for (const p of j.pieces) if (e > JUDGE.FLY + p.d + 380) { if (p.v === BLACK) nb++; else nw++; }
    if (nb + nw > j.tick) { if ((nb + nw) % 2 === 0) SFX.countTick(0, nb + nw); j.tick = nb + nw; }
    j.shown[0] = nb; j.shown[1] = nw;
    if (!j.sealed && e >= JUDGE.SEAL) {
      j.sealed = true; addShake(26, 14); fx.flash = Math.max(fx.flash, .7);
      SFX.finalHit(0, 1.4); SFX.stamp(0, 1.4); SFX.stinger(120, j.winner === WHITE ? 'lose' : j.winner === BLACK ? 'win' : 'draw');
      if (j.winner !== EMPTY) SFX.shatter(200, 1.2);
    }
    if (!j.spoke && e >= JUDGE.BTN) {
      j.spoke = true; showJudgeButtons();
      if (j.winner === WHITE) Voice.say('tamamo', LINES.winFox, true);
      else if (j.winner === BLACK) Voice.say('sakuya', LINES.winSky, true);
      else Voice.say('tamamo', LINES.drawFox, true);
    }
  }
  function drawJudge() {
    const j = fx.judge; if (!j || restarting) return;
    judgeTick();
    const e = clock() - j.t0, cx = W / 2;
    // ① 全暗＋血月
    const dk = clamp(e / 700, 0, 1);
    ctx.fillStyle = `rgba(4,1,6,${.82 * dk})`; ctx.fillRect(0, 0, W, H);
    const mr = Math.min(W, H) * (.12 + .2 * easeOut3(clamp(e / JUDGE.DARK, 0, 1))), my = H * .34;
    glow(cx, my, mr * 2.6, [200, 20, 20], .55 * dk);
    const mg = ctx.createRadialGradient(cx - mr * .3, my - mr * .3, mr * .1, cx, my, mr);
    mg.addColorStop(0, `rgba(255,120,90,${dk})`); mg.addColorStop(.6, `rgba(190,30,24,${dk})`); mg.addColorStop(1, `rgba(90,6,8,${dk})`);
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(cx, my, mr, 0, 7); ctx.fill();
    // ② 兩側鬼火＋計數
    const lx = W * .17, rx = W * .83, cy = H * .5;
    const fa = clamp((e - JUDGE.DARK + 200) / 400, 0, 1);
    if (fa > 0) {
      ctx.globalCompositeOperation = 'lighter';
      for (const [x, col] of [[lx, [255, 70, 40]], [rx, [60, 220, 255]]]) {
        glow(x, cy, 170, col, .5 * fa);
        for (let i = 0; i < 6; i++) { const a = clock() * .002 + i * 1.05, s = 22 + (i % 3) * 6; ctx.globalAlpha = fa; ctx.drawImage(SPR.onibi, x + Math.cos(a) * 120 - s, cy + Math.sin(a) * 60 - s * 1.8, s * 2, s * 3); }
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      text('鶴見朔夜', lx, cy - 110, 24, '#ffd7b0', 'center', 'middle', SEAL_FONT);
      text('玉藻前', rx, cy - 110, 24, '#c8f4ff', 'center', 'middle', SEAL_FONT);
      for (const [x, n] of [[lx, j.shown[0]], [rx, j.shown[1]]]) {
        const D = SPR.digits['n' + n] || (SPR.digits['n' + n] = makeDigits(String(n), 120));
        const pulse = 1 + .08 * Math.max(0, Math.sin(clock() * .02));
        ctx.globalAlpha = fa; ctx.drawImage(D, x - D.width * pulse / 2, cy - D.height * pulse / 2, D.width * pulse, D.height * pulse); ctx.globalAlpha = 1;
      }
    }
    // 光點從棋子飛向計數
    if (e > JUDGE.FLY && e < JUDGE.FLY_END + 500) {
      ctx.globalCompositeOperation = 'lighter';
      for (const p of j.pieces) {
        const q = (e - JUDGE.FLY - p.d) / 380; if (q < 0 || q > 1) continue;
        const a = get3DPoint(p.r, p.c, DISC_T), tx = p.v === BLACK ? lx : rx, k = easeInOut(q);
        const x = a.x + (tx - a.x) * k, y = a.y + (cy - a.y) * k - Math.sin(q * Math.PI) * 120;
        glow(x, y, 26, p.v === BLACK ? [255, 120, 60] : [90, 230, 255], 1);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    // ③ 立繪：勝方放大到中央、敗方碎裂成灰
    if (e > JUDGE.PORT && j.winner !== EMPTY) {
      const q = easeOut3(clamp((e - JUDGE.PORT) / 600, 0, 1));
      const wk = j.winner === BLACK ? 'sakuya' : 'tamamo', lk = j.winner === BLACK ? 'tamamo' : 'sakuya';
      const wp = maskedPortrait(wk), lp = grayPortrait(lk);
      if (lp) { // 敗方：切成方塊往外散、變灰
        const ph = H * .78, pw = ph * lp.width / lp.height, bx = j.winner === BLACK ? rx - pw / 2 : lx - pw / 2, by = H * .14;
        const k = clamp((e - JUDGE.PORT) / 1400, 0, 1), N = 6, M = 9;
        ctx.save();
        for (let i = 0; i < N; i++) for (let m = 0; m < M; m++) {
          const h = hash2(i, m, 77), dx = (h - .5) * 380 * k, dy = (hash2(m, i, 13) - .2) * 300 * k * k;
          ctx.globalAlpha = clamp(1 - k * 1.2 + h * .2, 0, .7);
          ctx.drawImage(lp, i * lp.width / N, m * lp.height / M, lp.width / N, lp.height / M, bx + i * pw / N + dx, by + m * ph / M + dy, pw / N + 1, ph / M + 1);
        }
        ctx.restore(); ctx.globalAlpha = 1;
      }
      if (wp) {
        const ph = H * .92 * (1.15 - .15 * q), pw = ph * wp.width / wp.height;
        ctx.globalAlpha = q; ctx.drawImage(wp, cx - pw / 2, H - ph * .98, pw, ph); ctx.globalAlpha = 1;
      }
    }
    // 判決朱印＋比分＋評語
    if (e > JUDGE.SEAL - 120) {
      const q = clamp((e - JUDGE.SEAL + 120) / 120, 0, 1), sc = 2.6 - 1.6 * easeOut3(q);
      const sz = Math.min(230, H * .27), sy = H * .58;
      ctx.save(); ctx.translate(cx, sy); ctx.rotate(-.07); ctx.scale(sc, sc); ctx.globalAlpha = q;
      if (q >= 1) { ctx.save(); ctx.scale(1.1, 1.1); ctx.drawImage(SPR.burst, -sz, -sz, sz * 2, sz * 2); ctx.restore(); }
      ctx.fillStyle = 'rgba(190,24,18,.95)'; ctx.fillRect(-sz / 2, -sz / 2, sz, sz);
      ctx.strokeStyle = 'rgba(255,236,214,.95)'; ctx.lineWidth = 5; ctx.strokeRect(-sz / 2 + 10, -sz / 2 + 10, sz - 20, sz - 20);
      const name = j.winner === WHITE ? ['玉藻前', '勝'] : j.winner === BLACK ? ['鶴見朔夜', '勝'] : ['和', '局'];
      ctx.fillStyle = '#fff3e0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `bold ${Math.round(sz * (name[0].length > 3 ? .2 : .26))}px ${SEAL_FONT}`; ctx.fillText(name[0], 0, -sz * .17);
      ctx.font = `bold ${Math.round(sz * .36)}px ${SEAL_FONT}`; ctx.fillText(name[1], 0, sz * .2);
      ctx.restore(); ctx.globalAlpha = 1;
      if (q >= 1) {
        const a = clamp((e - JUDGE.SEAL) / 300, 0, 1);
        ctx.globalAlpha = a;
        const V = SPR.digits['v' + j.verdict] || (SPR.digits['v' + j.verdict] = makeDigits(j.verdict, 78));
        ctx.drawImage(V, cx - V.width / 2, sy - sz * .62 - V.height * .85);
        text(j.black + '　：　' + j.white, cx, sy + sz * .66, 34, '#ffe7b0', 'center', 'middle', 'Georgia, serif');
        if (j.why) { // 提前終局的原因（避免誤以為是程式提早結束）
          ctx.font = `bold 17px ${SEAL_FONT}`; const tw = ctx.measureText(j.why).width + 36;
          ctx.fillStyle = 'rgba(10,4,8,.78)'; ctx.fillRect(cx - tw / 2, H * .085 - 18, tw, 36);
          ctx.strokeStyle = 'rgba(255,207,106,.7)'; ctx.lineWidth = 1.5; ctx.strokeRect(cx - tw / 2, H * .085 - 18, tw, 36);
          text(j.why, cx, H * .085, 17, '#ffe7b0', 'center', 'middle', SEAL_FONT);
        }
        ctx.globalAlpha = 1;
      }
    }
  }

  // ---------- 終局天象：百鬼永夜／破曉 ----------
  function drawSky() {
    const s = fx.sky;
    if (!s || s.winner === EMPTY || restarting) return;
    const e = clock() - s.t0;
    const dawnRise = easeOut3(clamp(e / 1200, 0, 1));
    if (s.winner === WHITE) {
      const swallow = easeInOut(clamp((e - 1200) / 1400, 0, 1));
      const dawn = dawnRise * (1 - swallow);
      const g = ctx.createLinearGradient(0, H, 0, H * .3);
      g.addColorStop(0, `rgba(255,150,70,${.45 * dawn})`); g.addColorStop(1, 'rgba(255,150,70,0)');
      ctx.fillStyle = g; ctx.fillRect(0, H * .3, W, H * .7);
      glow(W / 2, H * .95, H * .45, [255, 180, 90], .7 * dawn);
      // 九條巨尾從兩側掃過、把晨光拖回黑暗
      if (e > 1000) {
        const k = clamp((e - 1000) / 1600, 0, 1);
        for (let i = 0; i < 9; i++) {
          const side = i % 2 ? 1 : -1;
          const ox = side < 0 ? -W * .1 : W * 1.1;
          const reach = easeOut3(clamp(k * 1.3 - i * .04, 0, 1));
          const tx = W / 2 + side * (W * .55) * (1 - reach) + side * (i - 4) * 10;
          const ty = H * (.35 + i * .06);
          ctx.beginPath();
          ctx.moveTo(ox, H * (.2 + i * .07));
          ctx.quadraticCurveTo((ox + tx) / 2, ty - 120 - i * 8, tx, ty);
          ctx.strokeStyle = `rgba(${200 - i * 6},${150 - i * 8},255,${.32 * (1 - k * .4)})`;
          ctx.lineWidth = 46 - i * 2; ctx.lineCap = 'round'; ctx.stroke();
          ctx.strokeStyle = `rgba(250,240,255,${.35 * (1 - k * .4)})`; ctx.lineWidth = 10; ctx.stroke();
        }
        ctx.lineCap = 'butt';
      }
      ctx.fillStyle = `rgba(30,6,50,${.32 * swallow})`; ctx.fillRect(0, 0, W, H);
    } else {
      const g = ctx.createLinearGradient(0, H, 0, 0);
      g.addColorStop(0, `rgba(255,190,110,${.55 * dawnRise})`); g.addColorStop(1, `rgba(150,190,255,${.25 * dawnRise})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const sweep = clamp((e - 600) / 1400, 0, 1);
      if (sweep > 0 && sweep < 1) {
        const x = -W * .2 + W * 1.4 * sweep;
        const gr = ctx.createLinearGradient(x - 120, 0, x + 120, 0);
        gr.addColorStop(0, 'rgba(255,240,200,0)'); gr.addColorStop(.5, 'rgba(255,240,200,.55)'); gr.addColorStop(1, 'rgba(255,240,200,0)');
        ctx.fillStyle = gr; ctx.fillRect(x - 120, 0, 240, H);
      }
    }
  }

  // ---------- 繪卷收束：整盤化成繪卷，蓋上大朱印 ----------
  function drawScrollEnd() {
    const s = fx.scroll;
    if (!s || restarting) return;
    const e = clock() - s.t0;
    const p = easeOut3(clamp(e / 900, 0, 1));
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = `rgba(236,214,170,${.5 * p})`; ctx.fillRect(0, 0, W, H);
    ctx.restore();
    const band = 54;
    ctx.globalAlpha = p;
    ctx.drawImage(SPR.washi, 0, -band + band * p, W, band);
    ctx.drawImage(SPR.washi, 0, H - band * p, W, band);
    for (const side of [0, 1]) { // 卷軸
      const x = side === 0 ? -30 + 48 * p : W + 30 - 48 * p;
      const g = ctx.createLinearGradient(x - 14, 0, x + 14, 0);
      g.addColorStop(0, '#3a1a0a'); g.addColorStop(.5, '#9a5a2a'); g.addColorStop(1, '#3a1a0a');
      ctx.fillStyle = g; ctx.fillRect(x - 14, 0, 28, H);
      ctx.fillStyle = '#d6a84a'; ctx.fillRect(x - 18, 0, 36, 10); ctx.fillRect(x - 18, H - 10, 36, 10);
    }
    ctx.globalAlpha = 1;
    // 大朱印
    if (e > 650) {
      const q = clamp((e - 650) / 220, 0, 1);
      const sc = 1.9 - .9 * easeOut3(q);
      const sz = Math.min(170, H * .22);
      const cx = W - sz * .9 - 40, cy = H - sz * .8 - 60;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-.06); ctx.scale(sc, sc);
      ctx.globalAlpha = q;
      ctx.fillStyle = 'rgba(196,34,26,.93)'; ctx.fillRect(-sz / 2, -sz / 2, sz, sz);
      ctx.strokeStyle = 'rgba(255,236,214,.9)'; ctx.lineWidth = 4; ctx.strokeRect(-sz / 2 + 8, -sz / 2 + 8, sz - 16, sz - 16);
      const sc2 = gameBoard.getScore();
      const name = s.winner === WHITE ? ['玉藻', '前勝'] : s.winner === BLACK ? ['朔夜', '之勝'] : ['和局', '平分'];
      ctx.fillStyle = '#fff3e0'; ctx.font = `bold ${Math.round(sz * .3)}px ${SEAL_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(name[0], 0, -sz * .17); ctx.fillText(name[1], 0, sz * .17);
      ctx.restore();
      ctx.globalAlpha = 1;
      text(sc2.black + '　：　' + sc2.white, cx, cy + sz * .68, 20, '#2a1408', 'center', 'middle', 'Georgia, serif');
      if (!s.stamped) { s.stamped = true; SFX.boom(0); shakeFrames = Math.max(shakeFrames, 6); }
    }
    if (e > 1200) text('按「重新開始」再戰一局', W / 2, H - band / 2, 18, '#2a1408', 'center', 'middle', SEAL_FONT);
  }

  // 重新開始時被收回的棋子（往上飄並淡出）
  function drawVanish() {
    const t = clock();
    for (let i = fx.vanish.length - 1; i >= 0; i--) {
      const v = fx.vanish[i];
      const e = t - v.t0;
      if (e > 280) { fx.vanish.splice(i, 1); continue; }
      drawDisc(v.row, v.col, restBasis(v.owner), e * .25, 1, 1 - e / 280, false);
    }
  }

  // ---------- 每 25ms 更新 ----------
  function fxTick() {
    const t = clock();
    if (fx.spin) { // 晝夜逆轉：整個盤面迴旋一圈
      const p = (t - fx.spin.t0) / fx.spin.dur;
      if (p >= 1) { fx.spin = null; yawExtra = 0; }
      else if (p > 0) {
        yawExtra = 360 * easeInOut(p);
        if (!perfLite && frameCount % 2 === 0) {
          const o = boardOutline(.9, 0)[randInt(0, 4)];
          const a = rand() * Math.PI * 2;
          particles.push({ x: o.x, y: o.y, vx: Math.cos(a) * 6, vy: Math.sin(a) * 6 - 2, life: 220, size: 4, color: rand() < .5 ? PLAYER_ACCENT : FOX_ACCENT, kind: 0 });
        }
      }
    }
    if (fx.cine) { // 天地一擲：低角度鏡頭
      const e = t - fx.cine.t0, hold = fx.cine.hold;
      let k;
      if (e < 300) k = easeOut3(e / 300);
      else if (e < 300 + hold) k = 1;
      else if (e < 900 + hold) k = 1 - easeInOut((e - 300 - hold) / 600);
      else { k = 0; fx.cine = null; }
      pitchExtra = (24 - cameraPitch) * k;
      zoomExtra = .28 * k;
    } else { pitchExtra = 0; zoomExtra = 0; }
    if (aiBusy && currentPlayer === WHITE && !gameEnded && !isAnimating && !fx.lock) { // 鬼火探路
      if (!fx.scan || t >= fx.scan.next) {
        const cells = [];
        for (let r = 0; r < 8; r++)
          for (let c = 0; c < 8; c++)
            if (gameBoard.getFlipCount(r, c, WHITE) > 0) cells.push([r, c]);
        if (cells.length) {
          const pick = cells[randInt(0, cells.length)];
          const cur = fx.scan && fx.scan.r !== undefined ? fx.scan : { r: pick[0], c: pick[1] };
          fx.scan = { fr: cur.r, fc: cur.c, tr: pick[0], tc: pick[1], r: cur.r, c: cur.c, t0: t, next: t + 220 };
        }
      }
    } else if (!fx.lock) fx.scan = null;
    if (fx.lock && t - fx.lock.t0 > fx.lock.dur + 350) fx.lock = null;
    fx.flash *= .8;
    if (fx.flash < .01) fx.flash = 0;
    if (fx.ushi) { // 丑時三刻：提燈一盞盞熄滅
      for (let i = 0; i < LANTERNS.length; i++) {
        const k = clamp((t - fx.ushi.t0 - i * 260) / 400, 0, 1);
        LANTERNS[i].out = Math.max(LANTERNS[i].out, k);
      }
    }
    const ec = fx.endCount; // 落印點數
    if (ec && !ec.done && !restarting) {
      const n = clamp(Math.floor((t - ec.t0) / ec.step) + 1, 0, ec.order.length);
      while (ec.counted < n) {
        const [r, c] = ec.order[ec.counted];
        pieceLift[r][c] = 14;
        fx.stamps.push({ row: r, col: c, t0: t });
        if (gameBoard.grid[r][c] === BLACK) ec.black++; else ec.white++;
        if (ec.counted % 2 === 0) SFX.countTick(0, ec.counted);
        ec.counted++;
      }
      if (t - ec.t0 >= ec.order.length * ec.step + 350) { ec.done = true; ec.doneAt = t; startEndingShow(); }
    }
    if (gameEnded)
      for (let r = 0; r < 8; r++)
        for (let c = 0; c < 8; c++)
          if (pieceLift[r][c] > 0) { pieceLift[r][c] *= .8; if (pieceLift[r][c] < .5) pieceLift[r][c] = 0; }
    if (fx.sky && !fx.scroll && t - fx.sky.t0 > 2900) fx.scroll = { t0: t, winner: fx.sky.winner, stamped: false };
    if (fx.scroll && fx.stamps.length && t - fx.scroll.t0 > 600) fx.stamps.length = 0;
    if (fx.scroll && !fx.scroll.talked && t - fx.scroll.t0 > 2200 && !closing) { // 結尾：角色對話
      fx.scroll.talked = true;
      const kind = fx.scroll.winner === WHITE ? 'lose' : fx.scroll.winner === BLACK ? 'win' : 'draw';
      Story.play(EPILOGUE[kind], () => {}, { ending: true });
    }
  }

  // ============================================================
  //  奧義：每落下兩顆棋子觸發一次（約 1.2 秒），一局之內每次都不同（32 招隨機排列、不重複）
  //  參考 HW06 的大型奧義概念（萬符天幕、鬼神巨口、萬劍歸宗、餓者髑髏、虛空黑洞、羅生門、梵鐘、冰封、鳳凰、
  //  時空裂隙、星宿羅盤、天雷、水墨封），再加上黑白棋版本的新招
  // ============================================================
  let ougi = null, ougiDeck = [], bigCount = 0;
  const sd = (i, s) => hash2(i, s, 911);
  const many = n => Math.max(4, Math.round(n * QK()));

  // ---------- 小圖案 ----------
  function drawToriiShape(x, y, s, color, a = 1) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.globalAlpha = a;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(-62, -52); ctx.quadraticCurveTo(0, -60, 62, -52); ctx.lineTo(58, -42); ctx.quadraticCurveTo(0, -48, -58, -42); ctx.closePath(); ctx.fill();
    ctx.fillRect(-50, -30, 100, 8);
    ctx.fillRect(-40, -44, 9, 96); ctx.fillRect(31, -44, 9, 96);
    ctx.fillStyle = 'rgba(20,10,10,.9)'; ctx.fillRect(-42, 48, 13, 6); ctx.fillRect(29, 48, 13, 6);
    ctx.restore(); ctx.globalAlpha = 1;
  }
  function talisman(x, y, rot, s, burn) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
    ctx.fillStyle = burn > 0 ? `rgba(255,${200 - burn * 120},${80 - burn * 60},${1 - burn})` : '#f2dc8a';
    ctx.fillRect(-9, -24, 18, 48);
    if (burn < .6) { ctx.fillStyle = 'rgba(190,30,20,.9)'; ctx.fillRect(-6, -19, 12, 3); ctx.fillRect(-1.5, -14, 3, 30); ctx.fillRect(-6, 14, 12, 3); }
    ctx.restore();
  }
  function sword(x, y, ang, s, a) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(s, s); ctx.globalAlpha = a;
    const g = ctx.createLinearGradient(-4, 0, 4, 0); g.addColorStop(0, '#9fb3c8'); g.addColorStop(.5, '#ffffff'); g.addColorStop(1, '#7a8ea4');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -46); ctx.lineTo(4, -38); ctx.lineTo(4, 14); ctx.lineTo(-4, 14); ctx.lineTo(-4, -38); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d6a84a'; ctx.fillRect(-12, 14, 24, 4);
    ctx.fillStyle = '#3a1a0a'; ctx.fillRect(-3, 18, 6, 16);
    ctx.restore(); ctx.globalAlpha = 1;
  }
  function crane(x, y, s, flap, color) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(14, -2); ctx.lineTo(0, 4); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(-10, -14 * flap); ctx.lineTo(6, 0); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-2, 1); ctx.lineTo(-6, 12 * flap); ctx.lineTo(6, 1); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  function bolt(x1, y1, x2, y2, seed, a, w = 3) {
    const pts = [{ x: x1, y: y1 }];
    for (let k = 1; k < 9; k++) {
      const u = k / 9;
      pts.push({ x: x1 + (x2 - x1) * u + (sd(k, seed) - .5) * 60 * (1 - u * .5), y: y1 + (y2 - y1) * u });
    }
    pts.push({ x: x2, y: y2 });
    polyline(pts, `rgba(150,200,255,${.35 * a})`, w * 4);
    polyline(pts, `rgba(245,250,255,${a})`, w);
  }
  function ink(x1, y1, x2, y2, cx, cy, w, a) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.strokeStyle = `rgba(18,10,6,${a})`; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.stroke(); ctx.lineCap = 'butt';
  }

  // ============================================================
  //  大奧義 v4：棋盤總子數每跨 6 的倍數觸發（約 10 次），朔夜、玉藻前輪流發動，越後面越強
  //   0–640   電影黑邊進場、背景壓暗、角色高速切入（速度線＋台詞）
  //   660     招式名毛筆大字砸下（震動＋白閃）
  //   860–    本體特效佔滿全畫面：前搖 → 爆發（頓點：大震＋白閃＋放射光）→ 餘韻
  //   最後     黑邊退場、鏡頭彈回棋盤
  //  最後一手接「終極奧義」：朔夜＝晴明桔梗印、玉藻前＝九尾・天狐降臨
  // ============================================================
  const BIG_MS = 2350, ULT_MS = 3150, CUT_END = 640, STAMP_T = 660, BODY_T0 = 860, OUT_MS = 280;
  const NUMS = ['壹', '貳', '參', '肆', '伍', '陸', '柒', '捌', '玖', '拾', '拾壹', '拾貳'];
  const SHOUT = {
    sakuya: ['急急如律令！', '看好了，這就是陰陽師！', '式神，給我上！', '這招妳接得住嗎？', '給我散！'],
    tamamo: ['呵呵，燒起來吧。', '跪下。', '讓你見識妖狐的力量。', '逃不掉的喔。', '全部，都是我的。']
  };
  const ph = (p, a, b) => clamp((p - a) / (b - a), 0, 1);
  const ADD = () => { ctx.globalCompositeOperation = 'lighter'; };
  const NORM = () => { ctx.globalCompositeOperation = 'source-over'; };
  function rays(x, y, n, r0, r1, w, color, rot, seed = 1, sy = 1) {
    ctx.fillStyle = color; ctx.beginPath();
    for (let k = 0; k < n; k++) {
      const a = rot + k / n * Math.PI * 2 + (sd(k, seed) - .5) * .3, ww = w * (.6 + sd(k, seed + 1) * .8), rr = r1 * (.65 + sd(k, seed + 2) * .5);
      ctx.moveTo(x + Math.cos(a - ww) * r0, y + Math.sin(a - ww) * r0 * sy);
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * sy);
      ctx.lineTo(x + Math.cos(a + ww) * r0, y + Math.sin(a + ww) * r0 * sy);
    }
    ctx.fill();
  }
  function ringE(x, y, r, sy, w, color) { if (r > 0) strokeEllipse(x - r, y - r * sy, r * 2, r * 2 * sy, color, w); }
  function fireTrail(pts, r0, r1, rgb, a) { // 用光暈串成一條火焰（加亮混合）
    const n = pts.length;
    for (let i = 0; i < n; i++) { const u = i / (n - 1); glow(pts[i].x, pts[i].y, r0 + (r1 - r0) * u, rgb, a * (1 - u * .4)); }
  }
  function quadPts(x0, y0, cx1, cy1, x1, y1, n) {
    const out = [];
    for (let i = 0; i < n; i++) { const t = i / (n - 1), m = 1 - t; out.push({ x: m * m * x0 + 2 * m * t * cx1 + t * t * x1, y: m * m * y0 + 2 * m * t * cy1 + t * t * y1 }); }
    return out;
  }
  function crackLines(x, y, n, len, seed, a) {
    ctx.strokeStyle = `rgba(255,250,240,${a})`; ctx.lineWidth = 2.5; ctx.beginPath();
    for (let k = 0; k < n; k++) {
      let px = x, py = y, ang = k / n * Math.PI * 2 + sd(k, seed);
      ctx.moveTo(px, py);
      for (let j = 0; j < 5; j++) { ang += (sd(k * 7 + j, seed + 3) - .5) * .9; const l = len * (.12 + sd(j, k + seed) * .14); px += Math.cos(ang) * l; py += Math.sin(ang) * l; ctx.lineTo(px, py); }
    }
    ctx.stroke();
  }
  function skull(x, y, s, jaw, eyeA) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = '#e9e1cb';
    ctx.beginPath(); ctx.ellipse(0, -60, 120, 130, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(-78, 20, 156, 50);
    ctx.fillStyle = '#c9bea2'; ctx.beginPath(); ctx.ellipse(0, -30, 105, 40, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = '#0b0a06'; ctx.beginPath(); ctx.ellipse(-46, -58, 34, 40, .1, 0, Math.PI * 2); ctx.ellipse(46, -58, 34, 40, -.1, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(-14, 14); ctx.lineTo(14, 14); ctx.fill();
    ctx.fillStyle = '#e9e1cb'; ctx.fillRect(-72, 70 + jaw, 144, 46);
    ctx.fillStyle = '#f6f0de'; for (let i = -4; i <= 4; i++) { ctx.fillRect(i * 16 - 6, 52, 12, 24); ctx.fillRect(i * 16 - 6, 66 + jaw, 12, 22); }
    ctx.restore();
    if (eyeA > 0) { ADD(); glow(x - 46 * s, y - 58 * s, 90 * s, [90, 255, 130], eyeA); glow(x + 46 * s, y - 58 * s, 90 * s, [90, 255, 130], eyeA); glow(x - 46 * s, y - 58 * s, 30 * s, [230, 255, 230], eyeA); glow(x + 46 * s, y - 58 * s, 30 * s, [230, 255, 230], eyeA); NORM(); }
  }
  function hannya(x, y, s, eyeA, crack) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = '#d6a84a';
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * 50, -80); ctx.quadraticCurveTo(sx * 105, -140, sx * 70, -205); ctx.quadraticCurveTo(sx * 75, -140, sx * 30, -95); ctx.fill(); }
    const g = ctx.createLinearGradient(0, -110, 0, 110); g.addColorStop(0, '#fbf3df'); g.addColorStop(1, '#d7c9a8');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-80, -70); ctx.quadraticCurveTo(0, -125, 80, -70); ctx.quadraticCurveTo(95, 45, 0, 115); ctx.quadraticCurveTo(-95, 45, -80, -70); ctx.fill();
    ctx.strokeStyle = '#2a1206'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-62, -52); ctx.quadraticCurveTo(-30, -30, -8, -46); ctx.moveTo(62, -52); ctx.quadraticCurveTo(30, -30, 8, -46); ctx.stroke();
    ctx.fillStyle = '#c4a020'; ctx.beginPath(); ctx.ellipse(-34, -18, 22, 12, .35, 0, 7); ctx.ellipse(34, -18, 22, 12, -.35, 0, 7); ctx.fill();
    ctx.fillStyle = '#100404'; ctx.beginPath(); ctx.arc(-32, -18, 6, 0, 7); ctx.arc(32, -18, 6, 0, 7); ctx.fill();
    ctx.fillStyle = '#7a0a0a'; ctx.beginPath(); ctx.moveTo(-55, 42); ctx.quadraticCurveTo(0, 112, 55, 42); ctx.quadraticCurveTo(0, 66, -55, 42); ctx.fill();
    ctx.fillStyle = '#fff'; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * 38, 47); ctx.lineTo(sx * 30, 78); ctx.lineTo(sx * 22, 50); ctx.fill(); }
    if (crack > 0) crackLines(0, -10, 7, 260 * crack, 51, Math.min(1, crack * 2));
    ctx.restore();
    if (eyeA > 0) { ADD(); for (const sx of [-1, 1]) { glow(x + sx * 34 * s, y - 18 * s, 80 * s, [255, 40, 20], eyeA); glow(x + sx * 34 * s, y - 18 * s, 22 * s, [255, 230, 200], eyeA); } NORM(); }
  }
  function serpentHead(x, y, ang, s) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(s, s);
    ctx.fillStyle = '#2f4a2c'; ctx.beginPath(); ctx.moveTo(-40, -22); ctx.quadraticCurveTo(30, -34, 70, -6); ctx.lineTo(70, 8); ctx.quadraticCurveTo(30, 34, -40, 22); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5e8a50'; ctx.fillRect(-30, -6, 90, 4);
    ctx.fillStyle = '#f2ead6'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(30 + i * 10, 8); ctx.lineTo(34 + i * 10, 20); ctx.lineTo(38 + i * 10, 8); ctx.fill(); }
    ctx.restore();
    ADD(); glow(x + Math.cos(ang) * 30 * s - Math.sin(ang) * 12 * s, y + Math.sin(ang) * 30 * s + Math.cos(ang) * -12 * s, 26 * s, [255, 40, 20], 1); NORM();
  }

  // ---------- 雪女吹雪用的貼圖（第一次用到時畫好） ----------
  let snowSpr = null, frostSpr = null, yukiSpr = null, shardList = null;
  function getSnowflake() { // 六角雪花結晶
    if (snowSpr) return snowSpr;
    const S = 64, c = makeCanvas(S, S), g = c.getContext('2d');
    g.translate(S / 2, S / 2); g.strokeStyle = 'rgba(235,248,255,1)'; g.lineCap = 'round';
    for (let k = 0; k < 6; k++) {
      g.save(); g.rotate(k * Math.PI / 3); g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -28); g.stroke(); g.lineWidth = 1.6;
      for (const d of [10, 18]) { g.beginPath(); g.moveTo(0, -d); g.lineTo(-7, -d - 7); g.moveTo(0, -d); g.lineTo(7, -d - 7); g.stroke(); }
      g.restore();
    }
    return (snowSpr = c);
  }
  function getFrost() { // 霜花（分枝的冰晶紋，畫在左上角，其他三角用鏡射）
    if (frostSpr) return frostSpr;
    const S = 512, c = makeCanvas(S, S), g = c.getContext('2d');
    g.lineCap = 'round';
    const branch = (x, y, a, len, w, depth, seed) => {
      if (depth > 4 || len < 6) return;
      const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
      g.strokeStyle = `rgba(230,246,255,${.9 - depth * .12})`; g.lineWidth = w;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
      const n = 3;
      for (let i = 1; i <= n; i++) {
        const t = i / (n + 1), bx = x + (x2 - x) * t, by = y + (y2 - y) * t, l = len * (.45 - depth * .04);
        branch(bx, by, a - 1.05 + (hash2(i, seed, 41) - .5) * .2, l, w * .6, depth + 1, seed * 3 + i);
        branch(bx, by, a + 1.05 + (hash2(i, seed, 43) - .5) * .2, l, w * .6, depth + 1, seed * 5 + i);
      }
      branch(x2, y2, a + (hash2(depth, seed, 47) - .5) * .4, len * .6, w * .75, depth + 1, seed + 7);
    };
    for (let k = 0; k < 7; k++) branch(0, 0, k / 6 * Math.PI / 2, 150 + hash2(k, 1, 49) * 120, 5, 0, k + 1);
    const v = g.createRadialGradient(0, 0, 0, 0, 0, S * .9); v.addColorStop(0, 'rgba(210,235,255,.5)'); v.addColorStop(1, 'rgba(210,235,255,0)');
    g.globalCompositeOperation = 'destination-over'; g.fillStyle = v; g.fillRect(0, 0, S, S);
    return (frostSpr = c);
  }
  function getYukiOnna() { // 雪女剪影：長髮、白衣、發光描邊
    if (yukiSpr) return yukiSpr;
    const Wd = 300, Hd = 500, c = makeCanvas(Wd, Hd), g = c.getContext('2d'), m = Wd / 2;
    g.shadowColor = 'rgba(160,220,255,1)'; g.shadowBlur = 24;
    const robe = g.createLinearGradient(0, 80, 0, Hd); robe.addColorStop(0, '#f4fbff'); robe.addColorStop(1, 'rgba(200,230,255,.2)');
    g.fillStyle = robe;
    g.beginPath(); g.moveTo(m - 30, 110); g.lineTo(m + 30, 110); g.quadraticCurveTo(m + 70, 300, m + 120, Hd); g.lineTo(m - 120, Hd); g.quadraticCurveTo(m - 70, 300, m - 30, 110); g.fill();
    g.fillStyle = '#0d1424';  // 長髮
    g.beginPath(); g.moveTo(m - 34, 60); g.quadraticCurveTo(m - 70, 200, m - 90 + 10, 360); g.lineTo(m - 40, 300); g.quadraticCurveTo(m - 30, 180, m - 22, 110); g.fill();
    g.beginPath(); g.moveTo(m + 34, 60); g.quadraticCurveTo(m + 70, 200, m + 80, 360); g.lineTo(m + 40, 300); g.quadraticCurveTo(m + 30, 180, m + 22, 110); g.fill();
    g.beginPath(); g.ellipse(m, 62, 36, 44, 0, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0;
    g.fillStyle = '#eef6ff'; g.beginPath(); g.ellipse(m, 72, 22, 30, 0, 0, Math.PI * 2); g.fill();          // 臉
    g.fillStyle = '#4ab8ff'; g.fillRect(m - 12, 68, 8, 2.5); g.fillRect(m + 4, 68, 8, 2.5);
    g.fillStyle = '#9adfff'; g.beginPath(); g.ellipse(m, 92, 5, 2, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(150,210,255,.8)'; g.lineWidth = 2;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(m - 20 + i * 8, 140); g.quadraticCurveTo(m - 40 + i * 16, 320, m - 100 + i * 40, Hd); g.stroke(); }
    return (yukiSpr = c);
  }
  function getShards() { // 冰面碎片：抖動網格切成三角形
    if (shardList) return shardList;
    const N = 6, M = 4, P = [];
    for (let j = 0; j <= M; j++) { P.push([]); for (let i = 0; i <= N; i++) P[j].push([i / N + (i % N ? (hash2(i, j, 51) - .5) * .12 : 0), j / M + (j % M ? (hash2(i, j, 53) - .5) * .16 : 0)]); }
    shardList = [];
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
      const a = P[j][i], b = P[j][i + 1], c = P[j + 1][i + 1], d = P[j + 1][i];
      for (const tri of (hash2(i, j, 55) > .5 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]])) {
        const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
        shardList.push({ pts: tri, cx, cy, v: hash2(i, j, 57) * .8, r: (hash2(j, i, 59) - .5) * 2 });
      }
    }
    return shardList;
  }

  const OUGI_POOL = [
    { name: '萬符天幕', snd: 'fire', hit: .5, draw(p, cx, cy, lv) {
      const n = many(95), maxD = Math.hypot(W, H);
      const wave = ph(p, .5, .95) * maxD;
      for (let i = 0; i < n; i++) {
        const x = sd(i, 1) * W, fall = easeOut3(clamp(ph(p, 0, .42) * 1.5 - sd(i, 2) * .5, 0, 1));
        const y = -60 + (sd(i, 3) * H * .95 + 60) * fall;
        const d = Math.hypot(x - cx, y - cy);
        const burn = clamp((wave - d) / 160, 0, 1);
        if (burn >= 1) continue;
        talisman(x, y, (sd(i, 4) - .5) * .9 + Math.sin(p * 9 + i) * .08, 1.7, burn);
      }
      if (p < .5) { ADD(); for (let i = 0; i < 5; i++) glow(cx, cy, 40 + i * 30 * ph(p, .25, .5), [255, 200, 120], ph(p, .3, .5) * .5); NORM(); }
      if (wave > 0) {
        ADD();
        for (let k = 0; k < 36; k++) { const a = k / 36 * Math.PI * 2; glow(cx + Math.cos(a) * wave, cy + Math.sin(a) * wave * .75, 110 + lv * 40, [255, 120, 30], .9 * (1 - ph(p, .75, 1))); }
        glow(cx, cy, wave * .9, [255, 90, 20], .55 * (1 - ph(p, .6, 1)));
        NORM();
      }
    } },
    { name: '鬼神巨口', snd: 'heavy', hit: .5, draw(p, cx, cy, lv) {
      const eye = easeOutBack(ph(p, 0, .2));
      for (const sx of [-1, 1]) {
        const ex = W / 2 + sx * W * .2, ey = H * .2;
        ctx.save(); ctx.translate(ex, ey); ctx.scale(1, Math.max(.02, eye));
        ctx.beginPath(); ctx.ellipse(0, 0, W * .13, H * .085, sx * -.12, 0, Math.PI * 2); ctx.fillStyle = '#ffcf30'; ctx.fill();
        ctx.beginPath(); ctx.ellipse(0, 0, W * .02, H * .075, 0, 0, Math.PI * 2); ctx.fillStyle = '#140000'; ctx.fill();
        ctx.restore();
        ADD(); glow(ex, ey, W * .2, [255, 60, 20], eye * .8); NORM();
      }
      const close = Math.pow(ph(p, .22, .5), 2.2), open = easeOut3(ph(p, .62, 1));
      const gap = H * .5 * (1 - close) + H * .55 * open;
      for (const dir of [-1, 1]) {
        const edge = H / 2 + dir * gap;
        ctx.fillStyle = '#4a0606'; ctx.fillRect(0, dir < 0 ? edge - H : edge, W, H);
        ctx.fillStyle = '#2a0202'; ctx.fillRect(0, dir < 0 ? edge - 30 : edge, W, 30);
        ctx.fillStyle = '#f6eedb';
        ctx.beginPath();
        for (let i = 0; i < 10; i++) { const x = (i + .5) / 10 * W, tw = W / 22, th = H * (.13 + (i % 3 === 0 ? .06 : 0)); ctx.moveTo(x - tw, edge); ctx.lineTo(x, edge - dir * th); ctx.lineTo(x + tw, edge); }
        ctx.fill();
      }
      if (open > 0) { ADD(); ctx.fillStyle = `rgba(255,230,190,${.9 * (1 - open)})`; ctx.fillRect(0, H / 2 - gap, W, gap * 2); rays(W / 2, H / 2, 24, 20, W * .8, .05, `rgba(255,200,140,${.7 * (1 - open)})`, 0, 4, .35); NORM(); }
    } },
    { name: '萬劍歸宗', snd: 'heavy', hit: .55, draw(p, cx, cy, lv) {
      const n = many(64);
      const gather = easeOut3(ph(p, 0, .3)), dive = Math.pow(ph(p, .36, .55), 2.5);
      ADD();
      for (let i = 0; i < n; i++) {
        const a0 = i / n * Math.PI * 2 + p * 2.2;
        const R = Math.max(W, H) * (.95 - .45 * gather) * (1 - dive) + 10;
        const x = cx + Math.cos(a0) * R, y = cy + Math.sin(a0) * R * .62;
        if (dive > 0 && dive < 1) { const R2 = R + 180 * (1 - dive); line(x, y, cx + Math.cos(a0) * R2, cy + Math.sin(a0) * R2 * .62, 'rgba(190,230,255,.55)', 5); }
      }
      NORM();
      for (let i = 0; i < n; i++) {
        if (dive >= 1) break;
        const a0 = i / n * Math.PI * 2 + p * 2.2;
        const R = Math.max(W, H) * (.95 - .45 * gather) * (1 - dive) + 10;
        const x = cx + Math.cos(a0) * R, y = cy + Math.sin(a0) * R * .62;
        sword(x, y, Math.atan2(cx - x, -(cy - y)), 1.6 + lv * .3, Math.min(1, gather * 1.5));
      }
      if (p > .55) { ADD(); const q = ph(p, .55, 1); rays(cx, cy, 40, 30, Math.max(W, H) * (.3 + q), .035, `rgba(220,240,255,${1 - q})`, q, 9); glow(cx, cy, 500 * (1 + q), [220, 240, 255], 1 - q); NORM(); }
    } },
    { name: '餓者髑髏', snd: 'heavy', hit: .5, draw(p, cx, cy, lv) {
      const rise = easeOut3(ph(p, 0, .38)), s = H * .0029 * (1 + lv * .1);
      const x = W / 2, y = H * 1.2 - H * .66 * rise;
      ctx.fillStyle = `rgba(20,60,30,${.35 * rise})`; ctx.fillRect(0, 0, W, H);
      skull(x, y, s, p > .55 ? 18 + Math.sin(p * 50) * 12 : 0, rise);
      const slam = Math.pow(ph(p, .38, .5), 2);
      for (const sx of [-1, 1]) {
        const hx = W / 2 + sx * W * (.75 - .4 * slam), hy = H * .78;
        ctx.save(); ctx.translate(hx, hy); ctx.scale(-sx * s * 1.1, s * 1.1); ctx.fillStyle = '#e9e1cb';
        for (let f = 0; f < 4; f++) { ctx.fillRect(-10 + f * 26, -150 + Math.abs(f - 1.5) * 16, 18, 110); }
        ctx.fillRect(-20, -50, 110, 70); ctx.fillRect(10, 20, 50, 150);
        ctx.restore();
      }
      if (p > .5) { const q = ph(p, .5, .9); ADD(); glow(x, y + 60 * s, H * .7 * (1 - q * .3), [90, 255, 130], .6 * (1 - q)); NORM(); crackLines(W / 2, H * .78, 9, W * .9, 7, 1 - q); }
    } },
    { name: '羅生門・百鬼開門', snd: 'heavy', hit: .42, draw(p, cx, cy, lv) {
      const close = Math.pow(ph(p, 0, .42), 2.4), open = easeOut3(ph(p, .62, 1));
      const hw = W / 2 * (close - open);
      const shake = p > .42 && p < .62 ? Math.sin(p * 160) * 10 : 0;
      if (open > 0) { // 門後的光
        ADD(); ctx.fillStyle = `rgba(255,170,90,${.9 * (1 - ph(p, .8, 1))})`; ctx.fillRect(W / 2 - W * open * .5, 0, W * open, H);
        rays(W / 2, H / 2, 30, 10, W, .04, `rgba(255,220,160,${.8 * (1 - open)})`, p, 3); NORM();
        for (let i = 0; i < many(26); i++) { const a = sd(i, 5) * 6.28, d = open * W * .8 * (.3 + sd(i, 6)); const fs = 50 + sd(i, 7) * 50; ctx.globalAlpha = 1 - ph(p, .8, 1); ctx.drawImage(SPR.foxfire, W / 2 + Math.cos(a) * d - fs / 2, H / 2 + Math.sin(a) * d - fs * .75, fs, fs * 1.5); }
        ctx.globalAlpha = 1;
      }
      for (const side of [-1, 1]) {
        const x = side < 0 ? hw - W / 2 + shake : W - hw + shake;
        ctx.fillStyle = '#5a220e'; ctx.fillRect(x, 0, W / 2, H);
        ctx.strokeStyle = '#2a0e04'; ctx.lineWidth = 6;
        for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(x + i * W / 12, 0); ctx.lineTo(x + i * W / 12, H); ctx.stroke(); }
        ctx.fillStyle = '#e0b050';
        for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) { ctx.beginPath(); ctx.arc(x + (c + .7) * W / 9, (r + .7) * H / 5.5, 7, 0, 7); ctx.fill(); }
        ctx.fillStyle = '#1a0a04'; ctx.fillRect(side < 0 ? x + W / 2 - 14 : x, 0, 14, H);
      }
      if (p > .42 && p < .6) { ctx.fillStyle = `rgba(200,180,150,${.5 * (1 - ph(p, .42, .6))})`; ctx.fillRect(0, H * .85, W, H * .15); }
    } },
    { name: '鳳凰涅槃', snd: 'fire', hit: .6, draw(p, cx, cy, lv) {
      const fly = easeInOut(ph(p, 0, .42)), dive = Math.pow(ph(p, .48, .6), 2);
      let x = -W * .1 + W * .6 * fly, y = H * 1.05 - H * .75 * fly;
      if (dive > 0) { x += (cx - x) * dive; y += (cy - y) * dive; }
      const span = W * (.42 + lv * .06) * (1 - dive * .6), flap = Math.sin(p * 26);
      ADD();
      for (const sx of [-1, 1]) {
        const pts = quadPts(x, y, x + sx * span * .5, y - span * (.35 + .25 * flap), x + sx * span, y + span * .15 * flap, 16);
        fireTrail(pts, 70, 30, [255, 130, 40], .85);
        fireTrail(pts, 30, 12, [255, 230, 160], .9);
      }
      const tail = quadPts(x, y, x - span * .1, y + span * .4, x + span * .15, y + span * .8, 12);
      fireTrail(tail, 50, 14, [255, 90, 30], .8);
      glow(x, y, 90, [255, 245, 210], 1);
      if (p > .6) { const q = ph(p, .6, 1); for (let k = 0; k < 40; k++) { const a = k / 40 * 6.28; glow(cx + Math.cos(a) * q * W * .7, cy + Math.sin(a) * q * H * .55, 90 * (1 - q * .5), [255, 120, 30], 1 - q); } glow(cx, cy, W * .6 * (1 - q * .4), [255, 160, 60], .9 * (1 - q)); }
      NORM();
    } },
    { name: '天雷降世', snd: 'thunder', hit: .55, draw(p, cx, cy, lv) {
      ctx.fillStyle = `rgba(4,6,20,${.5 * (1 - ph(p, .85, 1))})`; ctx.fillRect(0, 0, W, H);
      const k = Math.floor(p * 14);
      if (p < .5 && k % 2 === 0) { ADD(); bolt(sd(k, 1) * W, -10, sd(k, 2) * W, H * (.5 + sd(k, 3) * .5), k * 13 + 1, 1, 4); ctx.fillStyle = 'rgba(180,200,255,.18)'; ctx.fillRect(0, 0, W, H); NORM(); }
      if (p >= .5 && p < .8) {
        const q = ph(p, .5, .8); ADD();
        for (let b = 0; b < 3; b++) bolt(cx + (b - 1) * 40, -10, cx + (b - 1) * 10, cy, 70 + b * 9 + Math.floor(p * 40), 1 - q, 12 - b * 3);
        glow(cx, cy, W * .5, [170, 200, 255], 1 - q);
        rays(cx, cy, 20, 10, W * .7, .03, `rgba(220,235,255,${1 - q})`, 0, 12, .5);
        NORM();
      }
    } },
    { name: '九尾狐火', snd: 'fire', hit: .55, draw(p, cx, cy, lv) {
      const grow = easeOut3(ph(p, .05, .5)), flare = ph(p, .55, .75), fade = 1 - ph(p, .8, 1);
      const bx = W / 2, by = H * 1.08;
      ctx.fillStyle = `rgba(30,6,50,${.4 * fade})`; ctx.fillRect(0, 0, W, H);
      ADD();
      for (let i = 0; i < 9; i++) {
        const ang = -Math.PI / 2 + (i - 4) * .3 + Math.sin(p * 6 + i) * .05;
        const L = H * (1.0 + lv * .15) * grow;
        const ex = bx + Math.cos(ang) * L, ey = by + Math.sin(ang) * L;
        const pts = quadPts(bx, by, bx + Math.cos(ang + .6) * L * .55, by + Math.sin(ang + .6) * L * .55, ex, ey, 14);
        fireTrail(pts, 22, 70 + 40 * flare, [170, 90, 255], .7 * fade);
        fireTrail(pts, 8, 24, [240, 220, 255], .8 * fade);
        if (flare > 0) glow(ex, ey, 140 * flare, [210, 160, 255], fade);
      }
      for (const sx of [-1, 1]) glow(W / 2 + sx * W * .07, H * .3, 60 + 40 * flare, [255, 220, 120], grow * fade);
      NORM();
    } },
    { name: '龍神昇天', snd: 'thunder', hit: .6, draw(p, cx, cy, lv) {
      const segs = 34, head = ph(p, 0, .6) * 1.6;
      ctx.fillStyle = `rgba(0,30,40,${.35 * (1 - ph(p, .85, 1))})`; ctx.fillRect(0, 0, W, H);
      let hx = 0, hy = 0;
      for (let k = segs; k >= 0; k--) {
        const u = head - k * .035;
        if (u < 0) continue;
        const x = W / 2 + Math.sin(u * 7) * W * .32, y = H * 1.15 - u * H * .95;
        const r = (k === 0 ? 62 : 54 - k * .9) * (1 + lv * .1);
        const g = ctx.createRadialGradient(x - r * .3, y - r * .3, r * .1, x, y, r);
        g.addColorStop(0, '#8fe6c8'); g.addColorStop(.6, '#227a68'); g.addColorStop(1, '#0c3a34');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
        if (k % 3 === 0) { ctx.fillStyle = '#e8c06a'; ctx.beginPath(); ctx.arc(x, y - r * .7, r * .18, 0, 7); ctx.fill(); }
        if (k === 0) { hx = x; hy = y; }
      }
      if (head > 0) {
        ctx.strokeStyle = '#ffe2a0'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(hx - 30, hy - 40); ctx.lineTo(hx - 70, hy - 120); ctx.moveTo(hx + 30, hy - 40); ctx.lineTo(hx + 70, hy - 120); ctx.stroke();
        ADD(); glow(hx - 22, hy - 10, 40, [255, 220, 80], 1); glow(hx + 22, hy - 10, 40, [255, 220, 80], 1); NORM();
      }
      if (p > .6) { const q = ph(p, .6, .95); ADD(); rays(hx, hy, 26, 40, W * .9, .03, `rgba(180,255,230,${1 - q})`, q * 2, 21); for (let b = 0; b < 4; b++) bolt(hx, hy, sd(b, 3) * W, sd(b, 4) * H, b * 17 + 3, 1 - q, 6); NORM(); }
    } },
    { name: '般若面', snd: 'heavy', hit: .45, draw(p, cx, cy, lv) {
      const z = Math.pow(ph(p, 0, .45), 3), s = (.12 + .95 * z) * H * .0042;
      ctx.fillStyle = `rgba(40,0,0,${.45 * z})`; ctx.fillRect(0, 0, W, H);
      const jit = p > .45 && p < .6 ? Math.sin(p * 200) * 8 : 0;
      hannya(W / 2 + jit, H * .5, s, ph(p, .4, .5) * (1 - ph(p, .85, 1)), ph(p, .5, .75));
      if (p > .45) { const q = ph(p, .45, .8); ADD(); rays(W / 2, H / 2, 32, 60, W, .03, `rgba(255,60,40,${.8 * (1 - q)})`, 0, 33); NORM(); }
    } },
    { name: '八岐大蛇', snd: 'heavy', hit: .6, draw(p, cx, cy, lv) {
      ctx.fillStyle = `rgba(10,20,10,${.4 * (1 - ph(p, .85, 1))})`; ctx.fillRect(0, 0, W, H);
      const strike = Math.pow(ph(p, .45, .6), 2);
      for (let h = 0; h < 8; h++) {
        const bx = (h + .5) / 8 * W, rise = easeOut3(clamp(ph(p, 0, .4) * 1.4 - h * .05, 0, 1));
        let tx = bx + Math.sin(p * 8 + h) * 50, ty = H * 1.1 - H * .78 * rise;
        tx += (cx - tx) * strike * .85; ty += (cy - ty) * strike * .85;
        ctx.beginPath(); ctx.moveTo(bx, H + 40); ctx.quadraticCurveTo(bx + Math.sin(h * 2) * 140, (H + ty) / 2, tx, ty);
        ctx.strokeStyle = '#26402a'; ctx.lineWidth = 64 * (1 + lv * .15); ctx.lineCap = 'round'; ctx.stroke();
        ctx.strokeStyle = '#4f7a46'; ctx.lineWidth = 30; ctx.stroke();
        ctx.strokeStyle = 'rgba(200,220,150,.6)'; ctx.lineWidth = 6; ctx.stroke(); ctx.lineCap = 'butt';
        serpentHead(tx, ty, Math.atan2(cy - ty, cx - tx) * strike + (-Math.PI / 2) * (1 - strike), 1.4 + lv * .2);
      }
      if (p > .6) { const q = ph(p, .6, .9); ADD(); glow(cx, cy, W * .55, [255, 80, 40], 1 - q); rays(cx, cy, 24, 30, W * .8, .04, `rgba(255,190,120,${1 - q})`, 0, 41, .6); NORM(); }
    } },
    { name: '雪女吹雪', snd: 'ice', hit: .55, draw(p, cx, cy, lv) {
      const cool = ph(p, 0, .2), sh = ph(p, .55, .95), fade = 1 - ph(p, .85, 1);
      ctx.fillStyle = `rgba(10,30,60,${.55 * cool * fade})`; ctx.fillRect(0, 0, W, H);
      // 雪女身影
      const ya = ph(p, .05, .3) * (1 - sh);
      if (ya > 0) { const yh = H * .72; ctx.globalAlpha = ya; ctx.drawImage(getYukiOnna(), cx - yh * .3, H * .22, yh * .6, yh); ctx.globalAlpha = 1; ADD(); glow(cx, H * .4, H * .32, [170, 220, 255], ya * .5); NORM(); }
      // 吹氣：暴風雪由中央往外捲
      const blow = ph(p, .2, .6);
      if (blow > 0 && sh < 1) {
        ADD();
        for (let i = 0; i < many(90); i++) {
          const a = sd(i, 1) * 6.28 + p * 3 * (sd(i, 2) > .5 ? 1 : -1), r = ((sd(i, 3) + blow * 1.6) % 1) * Math.max(W, H) * .8;
          const x = cx + Math.cos(a) * r, y = H * .32 + Math.sin(a) * r * .7, sz = 8 + sd(i, 4) * 22;
          ctx.globalAlpha = (1 - sh) * .9; ctx.save(); ctx.translate(x, y); ctx.rotate(p * 6 + i); ctx.drawImage(getSnowflake(), -sz / 2, -sz / 2, sz, sz); ctx.restore();
        }
        ctx.globalAlpha = 1; NORM();
      }
      // 霜花從四邊長出
      const frost = easeOut3(ph(p, .25, .55));
      if (frost > 0) {
        const fs = getFrost(), fw = Math.max(W, H) * (.3 + .4 * frost);
        ctx.globalAlpha = (1 - sh) * .7;
        ctx.drawImage(fs, -fw * .25, -fw * .25, fw, fw); ctx.save(); ctx.translate(W, 0); ctx.scale(-1, 1); ctx.drawImage(fs, -fw * .25, -fw * .25, fw, fw); ctx.restore();
        ctx.save(); ctx.translate(0, H); ctx.scale(1, -1); ctx.drawImage(fs, -fw * .25, -fw * .25, fw, fw); ctx.restore();
        ctx.save(); ctx.translate(W, H); ctx.scale(-1, -1); ctx.drawImage(fs, -fw * .25, -fw * .25, fw, fw); ctx.restore();
        ctx.globalAlpha = 1;
      }
      // 頓點：整個畫面凍成冰面，再碎成大片冰塊飛散
      if (p >= .5) {
        const q = ph(p, .5, .55);
        if (sh <= 0) { ctx.fillStyle = `rgba(200,230,255,${.55 * q})`; ctx.fillRect(0, 0, W, H); }
        else {
          for (const sp of getShards()) {
            const dx = (sp.cx - .5) * W, dy = (sp.cy - .5) * H, k = easeOut3(sh) * (1.1 + sp.v);
            ctx.save(); ctx.translate(cx + dx + dx * k, H / 2 + dy + dy * k + sh * sh * H * .3); ctx.rotate(sp.r * sh * 3); ctx.globalAlpha = 1 - sh;
            ctx.beginPath(); sp.pts.forEach(([x, y], j) => { const X = (x - sp.cx) * W, Y = (y - sp.cy) * H; j ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.closePath();
            ctx.fillStyle = 'rgba(205,235,255,.55)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 2; ctx.stroke();
            ctx.restore();
          }
          ctx.globalAlpha = 1;
          ADD(); glow(cx, H / 2, W * .6 * (1 - sh * .5), [200, 235, 255], 1 - sh); NORM();
        }
      }
    } },
    { name: '百鬼夜行・大行進', snd: 'wind', hit: .55, draw(p, cx, cy, lv) {
      const fade = 1 - ph(p, .85, 1);
      ctx.fillStyle = `rgba(16,2,6,${.6 * fade})`; ctx.fillRect(0, 0, W, H);
      const vx = W / 2, vy = H * .4;
      // 遠方鳥居，行列從鳥居湧出
      drawToriiSpr(vx, vy + H * .08, H * .3, .6 * fade);
      ADD(); glow(vx, vy, H * .3, [255, 60, 30], .5 * fade); NORM();
      const roar = ph(p, .5, .6), scatter = ph(p, .62, .95);
      const list = [];
      for (let i = 0; i < 26; i++) {
        const z = 1.05 - ((sd(i, 1) * .5 + i * .03 + p * .75 * (1 + scatter)) % 1.0);   // 1＝遠方 → .15＝鏡頭旁
        list.push({ i, z });
      }
      list.sort((a, b) => b.z - a.z);
      for (const { i, z } of list) {
        if (z < .14) continue;
        const k = .16 / z;
        let side = (sd(i, 2) - .5) * 2; side = Math.sign(side || 1) * (.3 + Math.abs(side) * .7);   // 中央留給巨鬼
        const x = vx + side * W * .45 * k * 1.8, gy = vy + H * .1 + H * .5 * k, h = Math.min(H * .55, H * .6 * k);
        const a = clamp((1.05 - z) * 5, 0, 1) * clamp((z - .14) / .1, 0, 1) * (1 - scatter) * fade;
        if (a <= 0) continue;
        ctx.globalAlpha = a;
        drawYokai(i % 10, p * 3 + i * .3, x, gy, h, 'rim', side > 0);
        if (roar > 0) { ADD(); glow(x, gy - h * .8, h * .14, [255, 40, 20], roar * a); NORM(); }
      }
      ctx.globalAlpha = 1;
      // 最前排巨鬼張口吼叫
      if (p > .38 && p < .7) {
        const q = ph(p, .38, .5), out = ph(p, .6, .7);
        const h = H * (.78 + .12 * roar);
        ctx.globalAlpha = q * (1 - out);
        drawYokai(2, 0, vx + Math.sin(p * 120) * 8 * roar, H * 1.02, h, 'rim');
        ctx.globalAlpha = 1;
      }
      if (roar > 0) {
        ADD();
        const r = roar * Math.hypot(W, H) * .8;
        ringE(vx, H * .55, r, .6, 30 * (1 - roar) + 4, `rgba(255,50,30,${1 - roar})`);
        ctx.fillStyle = `rgba(255,30,20,${.35 * (1 - ph(p, .55, .75))})`; ctx.fillRect(0, 0, W, H);
        NORM();
      }
      if (scatter > 0) { // 化成鬼火飛散
        for (let i = 0; i < many(30); i++) {
          const a = sd(i, 7) * 6.28, d = scatter * Math.max(W, H) * (.3 + sd(i, 8) * .5), fs = 40 + sd(i, 9) * 50;
          ctx.globalAlpha = 1 - scatter; ctx.drawImage(SPR.foxfire, vx + Math.cos(a) * d - fs / 2, H * .55 + Math.sin(a) * d * .7 - fs * .75, fs, fs * 1.5);
        }
        ctx.globalAlpha = 1;
      }
    } },
    { name: '黃泉比良坂', snd: 'bell', hit: .5, draw(p, cx, cy, lv) {
      const open = easeOut3(ph(p, 0, .45)), q = ph(p, .5, .95);
      ctx.fillStyle = `rgba(10,0,4,${.55 * (1 - ph(p, .85, 1))})`; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.translate(cx, cy); ctx.scale(1, .55);
      for (let k = 0; k < 7; k++) {
        ctx.rotate(p * (k % 2 ? 2 : -2.6));
        ctx.beginPath(); ctx.arc(0, 0, (60 + k * 70) * open * (1 + lv * .1), k, k + 4.2);
        ctx.strokeStyle = `rgba(${200 - k * 15},${20 + k * 6},${30},${.85 * (1 - q)})`; ctx.lineWidth = 16 - k; ctx.stroke();
      }
      ctx.restore();
      ADD(); glow(cx, cy, 260 * open, [200, 20, 30], .9 * (1 - q)); NORM();
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * 6.28 + p, d = 420 * open * (1 - Math.pow(ph(p, .3, .5), 2) * .6);
        const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * .55;
        ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 2); ctx.globalAlpha = .85 * (1 - q);
        ctx.fillStyle = '#c8d8d4'; ctx.fillRect(-12, 0, 24, 90);
        for (let f = -2; f <= 2; f++) ctx.fillRect(f * 9 - 3, -40 + Math.abs(f) * 7, 6, 42);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      if (p > .5) { drawToriiShape(cx, cy - 30, 3.2 + q * 2, '#1a0606', 1 - q); crackLines(cx, cy - 60, 10, W * .6, 61, 1 - q); ADD(); rays(cx, cy, 30, 20, W, .035, `rgba(255,60,50,${1 - q})`, 0, 63, .7); NORM(); }
    } }
  ];
  const OUGI_ULT = {
    sakuya: { name: '晴明桔梗印', snd: 'chime', hit: .55, draw(p, cx, cy, lv) {
      ctx.fillStyle = `rgba(8,10,30,${.55 * (1 - ph(p, .85, 1))})`; ctx.fillRect(0, 0, W, H);
      const R = H * .46, pts = [];
      for (let i = 0; i <= 5; i++) { const an = -Math.PI / 2 + i * 4 * Math.PI / 5 + p * .3; pts.push({ x: cx + Math.cos(an) * R * 1.25, y: cy + Math.sin(an) * R * .8 }); }
      const done = ph(p, 0, .38) * 5, q = ph(p, .55, 1);
      ADD();
      ctx.save(); ctx.translate(cx, cy); ctx.scale(1.25, .8); ctx.rotate(-p * .6);
      ctx.font = `bold ${Math.round(H * .045)}px ${SEAL_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const words = '急急如律令・臨兵鬪者皆陣列在前・';
      ctx.fillStyle = `rgba(255,215,130,${.8 * ph(p, .1, .3) * (1 - q)})`;
      for (let i = 0; i < words.length; i++) { const a = i / words.length * 6.28; ctx.save(); ctx.translate(Math.cos(a) * R * 1.05, Math.sin(a) * R * 1.05); ctx.rotate(a + Math.PI / 2); ctx.fillText(words[i], 0, 0); ctx.restore(); }
      ctx.restore();
      ringE(cx, cy, R * 1.25, .64, 6, `rgba(255,215,130,${ph(p, 0, .2) * (1 - q)})`);
      for (let i = 0; i < 5; i++) {
        const f = clamp(done - i, 0, 1); if (f <= 0) break;
        const e = lerpPoint(pts[i], pts[i + 1], f);
        line(pts[i].x, pts[i].y, e.x, e.y, `rgba(255,200,90,${.6 * (1 - q)})`, 30);
        line(pts[i].x, pts[i].y, e.x, e.y, `rgba(255,252,235,${1 - q})`, 7);
        if (f < 1) glow(e.x, e.y, 80, [255, 240, 200], 1);
      }
      const pil = ph(p, .38, .55);
      for (let i = 0; i < 5; i++) if (pil > 0) { ctx.fillStyle = `rgba(255,220,140,${.55 * (1 - q)})`; ctx.fillRect(pts[i].x - 22, pts[i].y - H * 1.2 * pil, 44, H * 1.2 * pil); glow(pts[i].x, pts[i].y, 110, [255, 230, 160], pil * (1 - q)); }
      if (q > 0) { for (let k = 0; k < 5; k++) ringE(cx, cy, (q * 1.4 - k * .12) * W, .6, 10 - k, `rgba(255,225,150,${Math.max(0, 1 - q - k * .1)})`); glow(cx, cy, W * .9, [255, 230, 160], 1 - q); rays(cx, cy, 36, 40, W * 1.1, .03, `rgba(255,240,200,${1 - q})`, q, 71); }
      NORM();
    } },
    tamamo: { name: '九尾・天狐降臨', snd: 'fire', hit: .6, draw(p, cx, cy, lv) {
      ctx.fillStyle = `rgba(16,2,26,${.6 * (1 - ph(p, .88, 1))})`; ctx.fillRect(0, 0, W, H);
      const moon = easeOut3(ph(p, 0, .3)), form = easeOut3(ph(p, .15, .55)), q = ph(p, .6, 1);
      const mx = W / 2, my = H * .4, MR = H * .34;
      ADD(); glow(mx, my, MR * 2.4, [200, 60, 120], .6 * moon * (1 - q)); NORM();
      fillEllipse(mx - MR * moon, my - MR * moon, MR * 2 * moon, MR * 2 * moon, `rgba(220,70,90,${.9 * (1 - q)})`);
      ADD();
      for (let i = 0; i < 9; i++) {
        const ang = Math.PI + (i + .5) / 9 * Math.PI + Math.sin(p * 5 + i) * .06;
        const L = MR * 1.6 * form;
        const pts = quadPts(mx, my + MR * .6, mx + Math.cos(ang - .5) * L * .8, my + MR * .6 + Math.sin(ang - .5) * L * .8, mx + Math.cos(ang) * L * 1.2, my + MR * .6 + Math.sin(ang) * L, 14);
        fireTrail(pts, 30, 80, [180, 100, 255], .75 * (1 - q * .6));
        fireTrail(pts, 10, 26, [245, 225, 255], .8 * (1 - q));
      }
      NORM();
      // 狐首剪影
      ctx.save(); ctx.translate(mx, my + MR * .15); ctx.globalAlpha = form * (1 - q);
      ctx.fillStyle = '#12051c'; foxMaskPath(ctx, 0, 0, MR * .55); ctx.fill(); ctx.restore(); ctx.globalAlpha = 1;
      const eye = ph(p, .5, .6);
      if (eye > 0) { ADD(); for (const sx of [-1, 1]) { glow(mx + sx * MR * .2, my + MR * .17, MR * .35 * eye, [200, 120, 255], 1 - q * .5); glow(mx + sx * MR * .2, my + MR * .17, MR * .1, [255, 240, 255], eye * (1 - q)); } NORM(); }
      if (q > 0) { ADD(); glow(mx, my, W * (.5 + q), [190, 110, 255], 1 - q); rays(mx, my, 40, 40, W * 1.1, .03, `rgba(225,190,255,${1 - q})`, q * 1.5, 81); for (let k = 0; k < 4; k++) ringE(mx, my, (q * 1.3 - k * .12) * W, .6, 10 - k * 2, `rgba(210,170,255,${Math.max(0, 1 - q - k * .1)})`); NORM(); }
    } }
  };

  function startOugi(row, col, player, ult) {
    const fsc = gameBoard.getScore();   // 終極奧義由領先（獲勝）的一方發動
    const ultWho = fsc.white > fsc.black ? 'tamamo' : fsc.black > fsc.white ? 'sakuya' : (player === BLACK ? 'sakuya' : 'tamamo');
    const who = ult ? ultWho : (bigCount % 2 === 0 ? 'sakuya' : 'tamamo');
    bigCount++;
    let o;
    if (ult) o = OUGI_ULT[who];
    else {
      // v9：「般若面」每 3 次大奧義固定出現一次（其餘從洗牌袋抽，袋裡不放般若面，避免連續兩次）
      const HAN = OUGI_POOL.findIndex(x => x.name === '般若面');
      if (HAN >= 0 && bigCount % 3 === 2) o = OUGI_POOL[HAN];
      else {
        if (!ougiDeck.length) { ougiDeck = OUGI_POOL.map((_, i) => i).filter(i => i !== HAN); for (let i = ougiDeck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ougiDeck[i], ougiDeck[j]] = [ougiDeck[j], ougiDeck[i]]; } }
        o = OUGI_POOL[ougiDeck.pop()];
      }
    }
    const dur = ult ? ULT_MS : BIG_MS, body = dur - BODY_T0 - OUT_MS;
    const lv = clamp((bigCount - 1) / 9, 0, 1);
    const line = ult ? (who === 'sakuya' ? '晴明大人，借我力量──桔梗印！' : '九尾解放……天狐，降臨。') : SHOUT[who][(bigCount >> 1) % SHOUT[who].length];
    ougi = { o, who, ult, t0: clock(), dur, body, lv, n: bigCount, line, stamped: false, hitDone: false, row, col };
    SFX.cutIn(0);
    SFX.stamp(STAMP_T, 1 + lv * .25);
    SFX.templeBell(STAMP_T + 20, .8 + lv * .3);
    const hitMs = BODY_T0 + body * o.hit;
    if (ult) SFX.ultimate(hitMs - 840); else SFX.ougiHit(hitMs, o.snd, lv);
    Voice.say(who, line, true);
    Actor.act(who, 'ougi', dur);
  }
  function ougiActive() { return !!ougi && clock() - ougi.t0 < ougi.dur; }
  function ougiTick() {
    if (!ougi) return;
    const e = clock() - ougi.t0;
    if (e >= ougi.dur) { ougi = null; return; }
    duckBgm(.4);
    if (!ougi.stamped && e >= STAMP_T) { ougi.stamped = true; addShake(14, 10); fx.flash = Math.max(fx.flash, .5); }
    if (!ougi.hitDone && e >= BODY_T0 + ougi.body * ougi.o.hit) {
      ougi.hitDone = true;
      addShake(18 + ougi.lv * 8 + (ougi.ult ? 6 : 0), 18);
      fx.flash = Math.max(fx.flash, fxQ === 0 ? .5 : .85);
      zoomPunchFrames = 16; zoomPunch = Math.max(zoomPunch, .16);
    }
  }
  function drawOugi() {
    if (!ougi) return;
    const e = clock() - ougi.t0;
    if (e >= ougi.dur) return;
    const { o, who, dur, body, lv } = ougi;
    const env = Math.min(1, e / 200) * (1 - clamp((e - (dur - OUT_MS)) / OUT_MS, 0, 1));
    const ac = who === 'sakuya' ? PLAYER_ACCENT : FOX_ACCENT;
    ctx.save();
    ctx.translate(shakeX, shakeY);
    ctx.fillStyle = `rgba(4,2,8,${.72 * env})`; ctx.fillRect(-20, -20, W + 40, H + 40);
    const cx = W / 2, cy = H * .52;
    // 本體
    if (e >= BODY_T0) {
      const p = clamp((e - BODY_T0) / body, 0, 1);
      ctx.save();
      try { o.draw(p, cx, cy, lv); } catch (err) { /* 單一招式出錯不影響遊戲 */ }
      ctx.restore();
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.setLineDash([]); ctx.lineCap = 'butt';
      // 爆發頓點：白色放射光
      const th = BODY_T0 + body * o.hit;
      if (e >= th && e < th + 320) {
        const q = (e - th) / 320;
        ADD();
        glow(cx, cy, W * (.4 + .5 * q), [255, 250, 235], (1 - q) * 1.2);
        rays(cx, cy, 30, 30, Math.max(W, H) * (.5 + q), .025, `rgba(255,250,235,${.85 * (1 - q)})`, ougi.n, 91);
        NORM();
      }
    }
    // 角色切入
    if (e < CUT_END + 170) {
      const inP = easeOut3(clamp(e / 150, 0, 1)), outP = easeInOut(clamp((e - CUT_END) / 170, 0, 1));
      const dir = who === 'sakuya' ? 1 : -1;
      const ox = (1 - inP) * -dir * W * 1.3 + outP * dir * W * 1.3;
      const bh = H * .36, y0 = H * .42 - bh / 2, sk = bh * .3;
      ctx.save();
      ctx.translate(ox, 0);
      const band = [{ x: -80, y: y0 + bh + (dir > 0 ? 0 : -sk * .3) }, { x: -80, y: y0 + (dir > 0 ? sk * .3 : 0) }, { x: W + 80, y: y0 - (dir > 0 ? sk * .3 : 0) }, { x: W + 80, y: y0 + bh - (dir > 0 ? 0 : -sk * .3) }];
      pathPoly(band); ctx.save(); ctx.clip();
      const g = ctx.createLinearGradient(0, y0, 0, y0 + bh);
      g.addColorStop(0, rgbA(ac.map(v => v * .35), 255)); g.addColorStop(.5, rgbA(ac.map(v => v * .12), 255)); g.addColorStop(1, rgbA(ac.map(v => v * .35), 255));
      ctx.fillStyle = g; ctx.fillRect(-80, y0 - 40, W + 160, bh + 80);
      ADD();
      ctx.fillStyle = rgbA(ac, 120); ctx.beginPath();
      for (let i = 0; i < 26; i++) { const ly = y0 + sd(i, 3) * bh, lx = ((sd(i, 4) * W * 2 - e * 3.2 * dir) % (W * 2) + W * 2) % (W * 2) - W * .5, lw = 120 + sd(i, 5) * 260; ctx.rect(lx, ly, lw, 2 + sd(i, 6) * 3); }
      ctx.fill();
      NORM();
      const im = IMG[who];
      if (im) {
        const pw = W * .5, px = who === 'sakuya' ? W * .02 : W * .48, zoom = 1 + e * .00012;
        const sc = Math.max(pw / im.width, bh * 1.9 / im.height) * zoom;
        const iw = im.width * sc, ih = im.height * sc;
        ctx.save(); ctx.beginPath(); ctx.rect(px, y0 - 40, pw, bh + 80); ctx.clip();
        ctx.drawImage(im, px + (pw - iw) / 2, y0 - ih * .06, iw, ih);
        ctx.restore();
      }
      ctx.restore();
      ctx.strokeStyle = '#ffe7a8'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(band[1].x, band[1].y); ctx.lineTo(band[2].x, band[2].y); ctx.moveTo(band[0].x, band[0].y); ctx.lineTo(band[3].x, band[3].y); ctx.stroke();
      const fs = Math.round(clamp(H * .075, 26, 64));
      const tx = who === 'sakuya' ? W * .73 : W * .27, jit = e < 300 ? (rand() - .5) * 4 : 0;
      ctx.font = `bold ${fs}px ${SEAL_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round'; ctx.lineWidth = fs * .18; ctx.strokeStyle = 'rgba(8,2,2,.95)';
      ctx.strokeText(ougi.line, tx + jit, H * .42 + jit); ctx.fillStyle = '#fff6e0'; ctx.fillText(ougi.line, tx + jit, H * .42 + jit);
      ctx.font = `bold ${Math.round(fs * .4)}px ${FONT}`; ctx.fillStyle = rgbA(ac, 255);
      ctx.fillText(who === 'sakuya' ? '陰陽師　鶴見朔夜' : '妖狐　玉藻前', tx, H * .42 - fs * .95);
      ctx.restore();
    }
    // 招式名蓋印
    if (e >= STAMP_T) {
      const q = e - STAMP_T;
      const sc = q < 130 ? 3.2 - 2.2 * easeOutBack(q / 130) : 1;
      const mv = easeInOut(clamp((q - 380) / 260, 0, 1));
      const barH = H * .11;
      const y = H * .5 + (Math.max(barH + H * .07, H * .15) - H * .5) * mv;
      const fs = Math.round(clamp(H * (.16 - .09 * mv), 30, 150));
      const a = env;
      ctx.save(); ctx.translate(W / 2, y); ctx.scale(sc, sc); ctx.globalAlpha = a;
      ctx.font = `bold ${fs}px ${SEAL_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const tw = ctx.measureText(o.name).width;
      ctx.fillStyle = 'rgba(160,20,14,.9)'; ctx.fillRect(-tw / 2 - fs * .35, -fs * .62, tw + fs * .7, fs * 1.24);
      ctx.strokeStyle = '#ffe7a8'; ctx.lineWidth = Math.max(2, fs * .04); ctx.strokeRect(-tw / 2 - fs * .28, -fs * .55, tw + fs * .56, fs * 1.1);
      ctx.lineJoin = 'round'; ctx.lineWidth = fs * .12; ctx.strokeStyle = 'rgba(10,2,2,.95)'; ctx.strokeText(o.name, 0, fs * .04);
      ctx.fillStyle = '#fff3d0'; ctx.fillText(o.name, 0, fs * .04);
      ctx.font = `bold ${Math.round(Math.max(13, fs * .22))}px ${FONT}`; ctx.fillStyle = rgbA(ac, 255);
      ctx.fillText((who === 'sakuya' ? '朔夜' : '玉藻前') + (ougi.ult ? '・終極奧義' : '・奧義 ' + NUMS[Math.min(NUMS.length - 1, ougi.n - 1)]), 0, -fs * .86);
      ctx.restore(); ctx.globalAlpha = 1;
      if (q < 160) { ADD(); glow(W / 2, y, W * .5, [255, 240, 210], 1 - q / 160); NORM(); }
    }
    // 電影黑邊
    const bar = H * .11 * easeOut3(env);
    ctx.fillStyle = '#000'; ctx.fillRect(-20, -20, W + 40, bar + 20); ctx.fillRect(-20, H - bar, W + 40, bar + 20);
    ctx.fillStyle = rgbA(ac, 200); ctx.fillRect(-20, bar - 2, W + 40, 2); ctx.fillRect(-20, H - bar, W + 40, 2);
    ctx.restore();
  }

  // ============================================================
  //  鳥居衝陣（開場對話結束後的衝擊動畫，約 3.4 秒）
  //  與 HW06 的「穿越千本鳥居」不同：鏡頭被血月吸過去，九座鳥居迎面衝來，
  //  最後一座巨大的鳥居從天砸下、裂成兩半，棋盤從門中升起
  // ============================================================
  const TORII_MS = 3400;
  // 精細鳥居（v5）：笠木（黑頂、兩端上翹）、島木、貫、額束與匾額「狐月」、柱子明暗、根卷、金屬包角
  let toriiSpr = null, lanternSpr = null;
  function getToriiSpr() {
    if (toriiSpr) return toriiSpr;
    const Wd = 640, Hd = 560, c = makeCanvas(Wd, Hd), g = c.getContext('2d'), m = Wd / 2;
    const red = (x0, x1) => { const gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, '#ff6a40'); gr.addColorStop(.35, '#e0391f'); gr.addColorStop(1, '#8a1a0c'); return gr; };
    // 柱子（略微內傾）
    for (const sx of [-1, 1]) {
      const bx = m + sx * 190, tx = m + sx * 178;
      g.fillStyle = red(Math.min(bx, tx) - 24, Math.max(bx, tx) + 24);
      g.beginPath(); g.moveTo(tx - 22, 90); g.lineTo(tx + 22, 90); g.lineTo(bx + 26, Hd - 40); g.lineTo(bx - 26, Hd - 40); g.closePath(); g.fill();
      g.fillStyle = '#140808'; g.fillRect(bx - 30, Hd - 70, 60, 34);                                  // 根卷
      g.fillStyle = '#d6a84a'; g.fillRect(bx - 31, Hd - 72, 62, 4);
      g.strokeStyle = 'rgba(30,6,2,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(tx + 14, 96); g.lineTo(bx + 16, Hd - 74); g.stroke();
    }
    // 貫（下橫樑）
    g.fillStyle = red(0, Wd); g.fillRect(m - 250, 168, 500, 28);
    g.fillStyle = 'rgba(40,6,2,.5)'; g.fillRect(m - 250, 190, 500, 6);
    // 額束與匾額
    g.fillStyle = red(m - 18, m + 18); g.fillRect(m - 14, 92, 28, 80);
    g.fillStyle = '#1a0e08'; g.fillRect(m - 44, 100, 88, 64);
    g.strokeStyle = '#e7b95a'; g.lineWidth = 4; g.strokeRect(m - 40, 104, 80, 56);
    g.fillStyle = '#ffd772'; g.font = `bold 26px ${SEAL_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('狐', m, 120); g.fillText('月', m, 146);
    // 島木
    g.fillStyle = red(0, Wd); g.beginPath(); g.moveTo(m - 285, 62); g.quadraticCurveTo(m, 74, m + 285, 62); g.lineTo(m + 280, 92); g.quadraticCurveTo(m, 102, m - 280, 92); g.closePath(); g.fill();
    // 笠木（黑頂、兩端上翹）
    g.fillStyle = '#120808';
    g.beginPath(); g.moveTo(m - 318, 18); g.quadraticCurveTo(m - 300, 42, m - 250, 44); g.quadraticCurveTo(m, 56, m + 250, 44); g.quadraticCurveTo(m + 300, 42, m + 318, 18);
    g.lineTo(m + 304, 46); g.quadraticCurveTo(m + 280, 66, m + 240, 66); g.quadraticCurveTo(m, 76, m - 240, 66); g.quadraticCurveTo(m - 280, 66, m - 304, 46); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,200,150,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(m - 290, 40); g.quadraticCurveTo(m, 66, m + 290, 40); g.stroke();
    // 外輪廓
    g.globalCompositeOperation = 'destination-over'; g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 10;
    g.fillStyle = 'rgba(0,0,0,.01)'; g.fillRect(0, 0, 1, 1);
    return (toriiSpr = c);
  }
  function getStoneLantern() {
    if (lanternSpr) return lanternSpr;
    const c = makeCanvas(120, 220), g = c.getContext('2d');
    g.fillStyle = '#4a4440'; g.fillRect(48, 120, 24, 80); g.fillRect(30, 196, 60, 18); g.fillRect(34, 108, 52, 14);
    g.fillStyle = '#5a534c'; g.fillRect(38, 62, 44, 48);
    const lg = g.createRadialGradient(60, 86, 2, 60, 86, 26); lg.addColorStop(0, 'rgba(255,220,140,1)'); lg.addColorStop(1, 'rgba(255,140,50,.4)');
    g.fillStyle = lg; g.fillRect(46, 72, 28, 28);
    g.fillStyle = '#3a3430'; g.beginPath(); g.moveTo(20, 64); g.quadraticCurveTo(60, 30, 100, 64); g.closePath(); g.fill();
    g.fillRect(54, 26, 12, 14); g.beginPath(); g.arc(60, 24, 7, 0, 7); g.fill();
    return (lanternSpr = c);
  }
  function drawToriiSpr(x, groundY, h, a = 1) {
    const im = getToriiSpr(), w = h * im.width / im.height;
    ctx.globalAlpha = a; ctx.drawImage(im, x - w / 2, groundY - h, w, h); ctx.globalAlpha = 1;
  }
  // 千本鳥居・衝陣：0–300 黑幕＋鐘聲、燈籠亮起 → 300–2000 在鳥居隧道裡由慢到快向前衝
  // → 2000–2300 衝出隧道，血月、一瞬安靜 → 2300–2600 巨大鳥居從天砸下 → 2600–3400 額束發光「開陣」蓋印，穿過鳥居、白閃
  const TUN = { F: .6, N: 36 };
  function tunnelZ(e) { const t = clamp((e - 300) / 1000, 0, 1.7); return 2 * t + 3.6 * t * t; }   // 鏡頭前進距離（單位：鳥居間距）
  function toriiPassTimes() {
    const out = [];
    for (let ms = 300; ms < 2000; ms += 10) { const z0 = tunnelZ(ms - 10), z1 = tunnelZ(ms); for (let i = 1; i <= TUN.N; i++) if (i - z0 > .45 && i - z1 <= .45) out.push(ms); }
    return out;
  }
  function drawToriiRush(e) {
    const vx = W / 2, vy = H * .44;
    // 夜空與血月
    const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#05030c'); sky.addColorStop(.5, '#170610'); sky.addColorStop(1, '#040208');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    const moonR = H * (.09 + .05 * clamp((e - 1800) / 600, 0, 1));
    glow(vx, vy - H * .06, moonR * 4, [255, 50, 30], .7);
    fillEllipse(vx - moonR, vy - H * .06 - moonR, moonR * 2, moonR * 2, '#d03424');
    fillEllipse(vx - moonR * .7, vy - H * .06 - moonR * .8, moonR * 1.2, moonR * 1.2, 'rgba(255,120,90,.25)');
    const tunnelA = 1 - clamp((e - 1950) / 120, 0, 1);
    if (tunnelA > 0) {
      const cz = tunnelZ(e), speed = e > 300 ? 2 + 7.2 * clamp((e - 300) / 1000, 0, 1.7) : 0;
      // 參道
      ctx.fillStyle = `rgba(40,30,28,${tunnelA})`;
      ctx.beginPath(); ctx.moveTo(vx - 6, vy); ctx.lineTo(vx + 6, vy); ctx.lineTo(vx + W * .9, H); ctx.lineTo(vx - W * .9, H); ctx.fill();
      // 由遠到近畫鳥居與石燈籠
      for (let i = TUN.N; i >= 1; i--) {
        const dz = i - cz; if (dz < .22 || dz > 14) continue;
        const k = TUN.F / dz, gy = vy + H * .62 * k, h = H * 1.25 * k;
        const fog = clamp((14 - dz) / 5, 0, 1), near = clamp((dz - .22) / .5, 0, 1);
        const lit = clamp((e - i * 18) / 200, 0, 1);
        if (i % 2 === 0) { // 石燈籠（左右各一）
          const lw = h * .18, lh = h * .32;
          for (const sx of [-1, 1]) {
            const lx = vx + sx * W * .62 * k;
            ctx.globalAlpha = fog * near * tunnelA;
            ctx.drawImage(getStoneLantern(), lx - lw / 2, gy - lh, lw, lh);
            ctx.globalCompositeOperation = 'lighter'; glow(lx, gy - lh * .62, lw * 1.4, [255, 170, 80], lit * fog * near * tunnelA * .9); ctx.globalCompositeOperation = 'source-over';
          }
          ctx.globalAlpha = 1;
        }
        drawToriiSpr(vx, gy, h, fog * near * tunnelA);
        if (speed > 6 && dz < 2.2 && fxQ > 0) { // 近處鳥居的殘影
          const k2 = TUN.F / (dz + .15);
          drawToriiSpr(vx, vy + H * .62 * k2, H * 1.25 * k2, .18 * near * tunnelA);
        }
      }
      // 速度線
      if (speed > 5) {
        const a = clamp((speed - 5) / 6, 0, 1) * tunnelA;
        ctx.strokeStyle = `rgba(255,220,200,${.5 * a})`; ctx.lineWidth = 2; ctx.beginPath();
        for (let i = 0; i < many(60); i++) {
          const ang = sd(i, 1) * 6.28, z = (e * .002 * (1 + sd(i, 2)) + sd(i, 3)) % 1;
          const r1 = Math.hypot(W, H) * (.25 + z * z * .6), r2 = r1 + 60 + z * 220;
          ctx.moveTo(vx + Math.cos(ang) * r1, vy + Math.sin(ang) * r1); ctx.lineTo(vx + Math.cos(ang) * r2, vy + Math.sin(ang) * r2);
        }
        ctx.stroke();
      }
    }
    // 巨大鳥居從天而降
    let sx = 0, sy = 0;
    if (e > 2600 && e < 3000) { const q = 1 - (e - 2600) / 400; sx = (Math.random() - .5) * 40 * q; sy = (Math.random() - .5) * 30 * q; }
    if (e >= 2250) {
      const q = clamp((e - 2250) / 350, 0, 1), fall = q * q;
      const push = easeIn(clamp((e - 3000) / 400, 0, 1));
      const gy = H * .98, h = H * 1.0 * (1 + push * 2.6);
      const y = -H * .2 + (gy + H * .2) * fall + push * H * .9;
      ctx.save(); ctx.translate(sx, sy);
      if (q >= 1) { // 撞擊：龜裂、塵土、衝擊環
        const d = e - 2600;
        const cs = Math.min(W, H) * 1.1;
        ctx.globalAlpha = clamp(1 - d / 700, 0, 1); ctx.drawImage(getCrack(), vx - cs / 2, gy - cs * .18, cs, cs * .36); ctx.globalAlpha = 1;
        if (d < 600) { const r = d / 600 * Math.hypot(W, H) * .7; strokeEllipse(vx - r, gy - r * .16, r * 2, r * .32, `rgba(255,210,150,${1 - d / 600})`, 10 * (1 - d / 600) + 2); }
        // 額束發光
        ctx.globalCompositeOperation = 'lighter'; glow(vx, y - h * .78, h * .25, [255, 210, 120], clamp((e - 2700) / 300, 0, 1) * (1 - push)); ctx.globalCompositeOperation = 'source-over';
      }
      drawToriiSpr(vx, y, h, 1);
      ctx.restore();
      if (e >= 2600 && e < 2600 + 40 && !drawToriiRush.hit) { drawToriiRush.hit = true; for (let i = 0; i < Math.round(80 * QK()); i++) { const a = Math.PI + rand() * Math.PI, sp = 3 + rand() * 12; addParticle(vx + (rand() - .5) * W * .5, gy, Math.cos(a) * sp, Math.sin(a) * sp * .5 - 2, 2, [150, 120, 110], 26, 200); } }
      if (e < 2600) drawToriiRush.hit = false;
      const fl = e >= 2600 ? Math.max(0, 1 - (e - 2600) / 260) : 0;
      if (fl > 0) { ctx.fillStyle = `rgba(255,245,230,${fl * .85})`; ctx.fillRect(0, 0, W, H); }
    }
    // 「開陣」蓋印
    if (e >= 2800 && e < 3250) {
      const q = e - 2800, sc = q < 120 ? 3 - 2 * easeOutBack(q / 120) : 1, fs = Math.round(clamp(H * .2, 60, 180));
      ctx.save(); ctx.translate(vx + sx, H * .5 + sy); ctx.scale(sc, sc); ctx.globalAlpha = 1 - clamp((e - 3100) / 150, 0, 1);
      ctx.fillStyle = 'rgba(180,24,16,.92)'; ctx.fillRect(-fs * 1.15, -fs * .7, fs * 2.3, fs * 1.4);
      ctx.strokeStyle = '#ffe7a8'; ctx.lineWidth = 5; ctx.strokeRect(-fs * 1.05, -fs * .6, fs * 2.1, fs * 1.2);
      ctx.font = `bold ${fs}px ${SEAL_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.lineWidth = fs * .1; ctx.strokeStyle = '#1a0404'; ctx.strokeText('開陣', 0, fs * .04); ctx.fillStyle = '#fff3d0'; ctx.fillText('開陣', 0, fs * .04);
      ctx.restore(); ctx.globalAlpha = 1;
    }
    // 開頭黑幕、結尾白閃
    if (e < 300) { ctx.fillStyle = `rgba(0,0,0,${1 - e / 300})`; ctx.fillRect(0, 0, W, H); }
    if (e > 3150) { ctx.fillStyle = `rgba(255,248,236,${clamp((e - 3150) / 250, 0, 1)})`; ctx.fillRect(0, 0, W, H); }
    // 標題（衝刺時在下方）
    const ta = clamp((e - 350) / 300, 0, 1) * (1 - clamp((e - 1800) / 200, 0, 1));
    if (ta > 0) {
      const fs = Math.round(clamp(W / 18, 30, 60));
      ctx.globalAlpha = ta; ctx.font = `bold ${fs}px ${SEAL_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.lineWidth = fs * .14; ctx.strokeStyle = 'rgba(0,0,0,.9)'; ctx.strokeText('千本鳥居・衝陣', vx, H * .88);
      ctx.fillStyle = '#fff3d6'; ctx.fillText('千本鳥居・衝陣', vx, H * .88); ctx.globalAlpha = 1;
    }
  }

  // ============================================================
  //  劇情對話（開場與結尾）：背景圖＋左右兩位主角立繪＋對話框，配音＋打字效果
  //  點擊或按空白鍵／Enter 進下一句；配音念完後自動前進；「略過」直接跳過整段
  // ============================================================
  const PROLOGUE = [ // 精簡版：只講誰、為什麼、賭什麼
    { who: 'sakuya', text: '玉藻前，燈籠是妳熄的吧？' },
    { who: 'tamamo', text: '想讓我收手？那就陪我下一盤。' },
    { who: 'sakuya', text: '好，贏了妳，天就會亮。' }
  ];
  const EPILOGUE = {
    lose: [ // 玩家輸（電腦勝）
      { who: 'tamamo', text: '整盤都是我的狐印了呢。' },
      { who: 'sakuya', text: '……下次一定贏妳。' },
      { who: 'tamamo', text: '我等你喔，陰陽師。' }
    ],
    win: [ // 玩家勝
      { who: 'tamamo', text: '怎麼可能……' },
      { who: 'sakuya', text: '天亮了，把結界還回來。' },
      { who: 'tamamo', text: '哼，下次可沒這麼簡單。' }
    ],
    draw: [
      { who: 'tamamo', text: '平手？真不甘心。' },
      { who: 'sakuya', text: '那就再下一盤。' }
    ]
  };
  const NAMES = { sakuya: '鶴見朔夜', tamamo: '玉藻前', narrator: '百鬼繪卷' };

  const Story = (() => {
    const el = document.getElementById('story');
    const nameEl = document.getElementById('storyName');
    const textEl = document.getElementById('storyText');
    const leftEl = document.getElementById('storyLeft');
    const rightEl = document.getElementById('storyRight');
    let lines = null, idx = 0, done = null, typing = 0, fullText = '', autoTimer = 0, active = false;
    function show(i) {
      const L = lines[i];
      el.dataset.who = L.who;
      nameEl.textContent = NAMES[L.who];
      leftEl.classList.toggle('speaking', L.who === 'sakuya');
      rightEl.classList.toggle('speaking', L.who === 'tamamo');
      fullText = L.text; textEl.textContent = '';
      clearInterval(typing); clearTimeout(autoTimer);
      let n = 0;
      typing = setInterval(() => {
        n++; textEl.textContent = fullText.slice(0, n);
        if (n >= fullText.length) clearInterval(typing);
      }, 26);
      // v8：念完隔 0.35 秒就接下一句；沒有語音時依字數給時間；語音事件沒回來也有保險時間
      const my = i;
      const go = () => { if (active && idx === my) { clearTimeout(autoTimer); autoTimer = setTimeout(autoNext, 350); } };
      const spoke = Voice.say(L.who, L.text, true, true, go);
      autoTimer = setTimeout(autoNext, spoke ? 1000 + L.text.length * 200 : 800 + L.text.length * 120);
    }
    function autoNext() {
      if (!active) return;
      clearInterval(typing); textEl.textContent = fullText;
      idx++;
      if (idx >= lines.length) finish(); else show(idx);
    }
    function next() {
      if (!active) return;
      if (textEl.textContent.length < fullText.length) { clearInterval(typing); textEl.textContent = fullText; return; }
      SFX.clack(0, .35);
      idx++;
      if (idx >= lines.length) finish(); else show(idx);
    }
    function finish() {
      if (!active) return;
      active = false;
      clearInterval(typing); clearTimeout(autoTimer);
      el.classList.remove('open');
      setTimeout(() => { if (!active) el.hidden = true; }, 500);
      const cb = done; done = null;
      if (cb) cb();
    }
    function play(ls, cb, opts = {}) {
      lines = ls; idx = 0; done = cb; active = true;
      el.classList.toggle('ending', !!opts.ending);
      el.hidden = false;
      requestAnimationFrame(() => el.classList.add('open'));
      setTimeout(() => { if (active) show(0); }, 250); // v8：0.25 秒就開口
    }
    function cancel() { if (!active) return; active = false; clearInterval(typing); clearTimeout(autoTimer); done = null; el.classList.remove('open'); el.hidden = true; Voice.cancel(); }
    el.addEventListener('click', () => next());   // v8：拿掉「略過劇情」，點一下＝這句立刻打完／換下一句
    window.addEventListener('keydown', e => {
      if (!active) return;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); next(); }
    }, true);
    return { play, cancel, isActive: () => active };
  })();

  // ============================================================
  //  對局中的台詞：左右立繪下方的對話框（依局勢說話，不重複）
  // ============================================================
  const CHATTER = {
    tamamo: ['這一手，你覺得如何？', '呵呵，又被我翻過來了呢。', '別發呆嘛，輪到你囉。', '你的五芒星越來越少了喔。',
      '狐火啊，替我照亮下一步。', '這一步，我可是等很久了。', '再掙扎一下嘛，這樣比較好玩。', '邊線也快是我的了。',
      '你看，月亮都在幫我。', '下棋要看遠一點喔，小陰陽師。', '要不要我讓你一步？開玩笑的。', '嗯～這個位置不錯呢。'],
    sakuya: ['沉住氣，看清楚再下。', '這一手，翻回來！', '還沒結束，別得意得太早。', '五芒星，給我守住！',
      '妳的狐火嚇不倒我。', '角落……得先想辦法拿下。', '一步一步來，不能急。', '就是這裡！',
      '看我把它們全部翻回來。', '別小看陰陽師的棋。']
  };
  const chatUsed = { tamamo: new Set(), sakuya: new Set() };
  function chatter(who) {
    const pool = CHATTER[who];
    if (chatUsed[who].size >= pool.length) chatUsed[who].clear();
    let i;
    do { i = Math.floor(Math.random() * pool.length); } while (chatUsed[who].has(i));
    chatUsed[who].add(i);
    return pool[i];
  }

  // ============================================================
  //  開場（依使用者回饋加長）：點擊開局 → 百鬼繪卷展開（約 3.5 秒）→ 劇情對話（背景＋兩位主角）
  //  → 千本鳥居・衝陣（衝擊動畫）→ 碁盤升起、中央四子落印 → 拍子木倒數
  // ============================================================
  const SCROLL_MS = 5000, BOARD_MS = 1300;
  const RISE_MS = 5000, RISE_BOARD = 2100, RISE_SLAM = 3150, SPIN_MS = 1150, GROW_MS = 650;   // 百鬼夜行・擂台升起 → 原地轉一圈 → 放大   // 百鬼夜行・擂台升起
  // 0–2300 血月下百鬼行列由左走到右 → 1200–2600 四方鬼火聚到中央 → 2100–3150 擂台從雲海升起、重重落定 → 四角燈籠依序亮起
  function drawRiseIntro(e) {
    const dark = e < RISE_BOARD ? .55 : .55 * (1 - clamp((e - RISE_BOARD) / 900, 0, 1));
    if (e < RISE_BOARD + 200) { ctx.fillStyle = `rgba(4,2,8,${dark})`; ctx.fillRect(0, 0, W, H); }
    // 百鬼行列（紅輪廓光剪影）
    const pa = e < 300 ? e / 300 : e < 1900 ? 1 : 1 - clamp((e - 1900) / 400, 0, 1);
    if (pa > 0) {
      ctx.globalAlpha = pa;
      const gy = H * .86, h = H * .22, sp = W * .16;
      for (let i = 0; i < 8; i++) {
        const x = -W * .25 + i * sp + e * W * .00028, bob = Math.sin(e * .008 + i) * 4;
        drawYokai(i, e * .0016 + i * .3, x, gy + bob, h * (i % 3 === 1 ? 1.15 : .95), 'rim', true);
      }
      const mist = ctx.createLinearGradient(0, H * .7, 0, H); mist.addColorStop(0, 'rgba(30,20,40,0)'); mist.addColorStop(1, 'rgba(30,20,40,.85)');
      ctx.fillStyle = mist; ctx.fillRect(0, H * .7, W, H * .3);
      ctx.globalAlpha = 1;
    }
    // 鬼火從四面八方聚來
    if (e > 1200 && e < 2700) {
      const q = clamp((e - 1200) / 1300, 0, 1), cx = W / 2, cy = H * .5;
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 26; i++) {
        const a0 = i / 26 * Math.PI * 2, rr = Math.hypot(W, H) * .6 * (1 - easeInOut(q)) + 20, a = a0 + q * 2.4;
        const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * .7, s = 14 + (i % 4) * 4;
        ctx.globalAlpha = (q < .9 ? 1 : (1 - q) * 10) * .9;
        ctx.drawImage(SPR.onibi, x - s, y - s * 1.8, s * 2, s * 3);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      if (q > .85) glow(cx, cy, 260 * (q - .85) * 7, [120, 230, 255], (1 - q) * 6);
    }
    if (e < 250) { ctx.fillStyle = `rgba(0,0,0,${1 - e / 250})`; ctx.fillRect(0, 0, W, H); }
  }
  let introPhase = 'title', phaseT0 = 0, introLanded = 0, introSaid = 0;
  const INTRO_MS = 1e9, INTRO_BOARD = 0; // 舊程式相容用
  function introElapsed() { return introPhase === 'title' ? -1 : clock() - phaseT0; }
  function setIntroPhase(ph) {
    introPhase = ph; phaseT0 = clock(); introSaid = 0;
    if (ph === 'story') Story.play(PROLOGUE, () => { if (introFrames > 0 && introPhase === 'story') setIntroPhase('rise'); });
    if (ph === 'scroll') { inkScroll = null; SFX.clack(150); SFX.paper(650); SFX.paper(1300); [2200, 2400, 2600, 2800, 3000].forEach(ms => SFX.skim(ms, 0)); SFX.stamp(3300, .6); SFX.stamp(3520, .6); SFX.condense(3900); }
    if (ph === 'rise') { // v7 百鬼夜行・擂台升起（取代千本鳥居衝陣）
      SFX.templeBell(0, 1.2); SFX.roar(500, .7); SFX.dread(1100, 0);
      for (let i = 0; i < 8; i++) SFX.whoosh(1300 + i * 110, i % 2 ? .6 : -.6, 1);
      SFX.taikoRoll(2000, 8); SFX.inhale(RISE_SLAM - 160, 1);
      duckBgm(.9); SFX.stamp(RISE_SLAM, 1.4); SFX.finalHit(RISE_SLAM, 1.4); SFX.ougiHit(RISE_SLAM, 'heavy', .5); SFX.chime(RISE_SLAM + 250);
      boardScale = 1; riseOff = H; introYaw = 0; introZoom = .6; introLanded = 0;
    }
    if (ph === 'board') { introLanded = 0; boardScale = 1; riseOff = 0; introYaw = 0; introZoom = 1; for (const [r, c] of [[3, 3], [4, 4], [3, 4], [4, 3]]) pieceLift[r][c] = 220; }
  }
  function introTick() {
    if (introPhase === 'title' || introPhase === 'story') return;
    const e = clock() - phaseT0;
    if (introPhase === 'scroll') {
      if (e >= SCROLL_MS) setIntroPhase('story');
    } else if (introPhase === 'rise') {
      const q = clamp((e - RISE_BOARD) / (RISE_SLAM - RISE_BOARD), 0, 1);
      riseOff = H * .9 * Math.pow(1 - q, 2.2);
      // v9：擂台落定後，先在畫面中央小小的轉完整一圈，再放大到正常大小（整個過程都在畫面內看得到）
      const sp = clamp((e - RISE_SLAM - 80) / SPIN_MS, 0, 1);
      introYaw = -360 * (1 - easeInOut(sp));
      introZoom = .6 + .4 * easeOutBack(clamp((e - RISE_SLAM - 80 - SPIN_MS) / GROW_MS, 0, 1));
      if (sp > 0 && !(introLanded & 32)) { introLanded |= 32; SFX.ougi(0, 'wind'); }
      if (e > RISE_SLAM + 80 + SPIN_MS && !(introLanded & 64)) { introLanded |= 64; SFX.whoosh(0, 0, 1.2); SFX.thump(GROW_MS - 80, .8); }
      if (e >= RISE_SLAM && !(introLanded & 16)) { introLanded |= 16; shakeFrames = Math.max(shakeFrames, 14); fx.flash = Math.max(fx.flash || 0, .6); }
      if (e >= RISE_MS) setIntroPhase('board');
    } else if (introPhase === 'board') {
      boardScale = 1;
      const drops = [[3, 3, 0], [4, 4, 150], [3, 4, 300], [4, 3, 450]];
      for (let i = 0; i < 4; i++) {
        const [r, c, d] = drops[i];
        const q = clamp((e - 550 - d) / 240, 0, 1);
        pieceLift[r][c] = 220 * (1 - q * q);
        if (q >= 1 && !(introLanded & (1 << i))) {
          introLanded |= 1 << i;
          SFX.impact(0, (c - 3.5) * .3, .9);
          flipRings.push({ row: r, col: c, t0: clock(), player: gameBoard.grid[r][c], max: 1.8, dur: 420, heavy: false });
          shakeFrames = Math.max(shakeFrames, 2);
        }
      }
      if (e >= BOARD_MS) skipIntro();
    }
  }
  function advanceIntro() { // 空白鍵／點擊畫面：跳到下一段
    if (introPhase === 'scroll') setIntroPhase('story');
    else if (introPhase === 'rise') setIntroPhase('board');
    else if (introPhase === 'board') skipIntro();
  }
  function coverImage(im, x, y, w, h, focusY = .3) {
    if (!im) return;
    const s = Math.max(w / im.width, h / im.height);
    const iw = im.width * s, ih = im.height * s;
    ctx.drawImage(im, x + (w - iw) / 2, y + (h - ih) * focusY, iw, ih);
  }
  // 百鬼夜行繪卷（v5）：背景圖轉水墨＋和紙；10 種精緻妖怪走過；毛筆題字一筆一筆寫出；朱印；推進血月後淡出
  let inkScroll = null;
  function buildInkScroll(w, h) {
    const c = makeCanvas(Math.round(w), Math.round(h)), g = c.getContext('2d');
    g.fillStyle = '#efe3c8'; g.fillRect(0, 0, w, h);
    const im = IMG.bg;
    if (im) {
      const sc = Math.max(w / im.width, h / im.height), iw = im.width * sc, ih = im.height * sc;
      const ox = (w - iw) / 2, oy = (h - ih) * .3;
      const tmp = makeCanvas(Math.round(w), Math.round(h)), tg = tmp.getContext('2d');
      tg.drawImage(im, ox, oy, iw, ih);
      tg.globalCompositeOperation = 'saturation'; tg.fillStyle = '#808080'; tg.fillRect(0, 0, w, h);      // 去色
      tg.globalCompositeOperation = 'screen'; tg.fillStyle = '#8c8c8c'; tg.fillRect(0, 0, w, h);          // 夜景很暗：整體提亮成淡墨
      tg.globalCompositeOperation = 'multiply'; tg.drawImage(tmp, 0, 0);                                    // 再加深一次，拉出明暗層次
      tg.globalCompositeOperation = 'screen'; tg.fillStyle = '#4a4a4a'; tg.fillRect(0, 0, w, h);
      tg.globalCompositeOperation = 'source-over';
      g.globalCompositeOperation = 'multiply'; g.drawImage(tmp, 0, 0);                                     // 墨色疊在和紙上
      g.globalCompositeOperation = 'multiply'; g.fillStyle = '#e8d2a6'; g.fillRect(0, 0, w, h);              // 泛黃
      g.globalCompositeOperation = 'source-over';
      // 血月與鳥居保留朱色
      const mx = ox + iw * .5, my = oy + ih * .14, mr = ih * .11;
      const rg = g.createRadialGradient(mx, my, 0, mx, my, mr * 1.6); rg.addColorStop(0, 'rgba(200,40,28,.85)'); rg.addColorStop(.6, 'rgba(200,40,28,.5)'); rg.addColorStop(1, 'rgba(200,40,28,0)');
      g.globalCompositeOperation = 'multiply'; g.fillStyle = rg; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
      inkScrollMoon = { x: mx / w, y: my / h };
    }
    g.globalCompositeOperation = 'multiply'; g.drawImage(SPR.washi, 0, 0, w, h); g.globalCompositeOperation = 'source-over';
    const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .35, w / 2, h / 2, Math.max(w, h) * .7);
    v.addColorStop(0, 'rgba(120,80,40,0)'); v.addColorStop(1, 'rgba(110,70,30,.55)');
    g.fillStyle = v; g.fillRect(0, 0, w, h);
    return c;
  }
  let inkScrollMoon = { x: .5, y: .15 };
  function drawInkScroll(e, t) {
    ctx.fillStyle = '#050308'; ctx.fillRect(0, 0, W, H);
    const pw = W * .86, ph = Math.min(H * .6, pw * .55), x0 = (W - pw) / 2, y0 = (H - ph) / 2 - H * .02;
    if (!inkScroll || inkScroll.width !== Math.round(pw)) inkScroll = buildInkScroll(pw, ph);
    const zoom = easeIn(clamp((e - 3700) / 1100, 0, 1));
    ctx.save();
    if (zoom > 0) { const mx = x0 + pw * inkScrollMoon.x, my = y0 + ph * inkScrollMoon.y, z = 1 + zoom * 4; ctx.translate(mx, my); ctx.scale(z, z); ctx.translate(-mx, -my); }
    // 展開：由中央往左右打開
    const open = e < 600 ? 0 : easeInOut(clamp((e - 600) / 1500, 0, 1));
    const vw = 26 + (pw - 26) * open, vx0 = W / 2 - vw / 2;
    ctx.save(); ctx.beginPath(); ctx.rect(vx0, y0, vw, ph); ctx.clip();
    ctx.drawImage(inkScroll, x0, y0, pw, ph);
    // 妖怪行列（水墨剪影）
    if (e > 700) {
      const gy = y0 + ph * .93, hh = ph * .34;
      for (let i = 0; i < 10; i++) {
        const sp = (e - 700) * .075, x = x0 + pw + 80 - ((sp + i * pw / 8.5) % (pw + 260));
        drawYokai(i, (e * .0016 + i * .23), x, gy - (i % 3) * 4, hh * (.85 + (i % 3) * .1), 'ink');
      }
    }
    // 毛筆題字：一字一字由上往下寫出
    const title = '狐月翻天局', fs = Math.round(ph * .17), ty = y0 + ph * .3;
    const titleA = 1 - clamp((e - 3700) / 400, 0, 1);
    ctx.globalAlpha = titleA;
    if (e > 2100) { // 題字底下淡淡的留白，讓字清楚
      const bg = ctx.createRadialGradient(W / 2, ty, fs * .5, W / 2, ty, fs * 3.4);
      bg.addColorStop(0, 'rgba(245,234,210,.8)'); bg.addColorStop(1, 'rgba(245,234,210,0)');
      ctx.fillStyle = bg; ctx.fillRect(W / 2 - fs * 3.6, ty - fs * 1.4, fs * 7.2, fs * 2.6);
    }
    ctx.font = `bold ${fs}px ${SEAL_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < title.length; i++) {
      const q = clamp((e - 2200 - i * 200) / 230, 0, 1); if (q <= 0) continue;
      const cx = W / 2 + (i - 2) * fs * 1.05;
      ctx.save(); ctx.beginPath(); ctx.rect(cx - fs * .6, ty - fs * .6, fs * 1.2, fs * 1.2 * q); ctx.clip();
      ctx.fillStyle = 'rgba(40,20,10,.25)'; ctx.fillText(title[i], cx + 2, ty + 3);                     // 墨暈
      ctx.fillStyle = '#140a06'; ctx.fillText(title[i], cx, ty);
      ctx.restore();
    }
    if (e > 2300) { ctx.globalAlpha = clamp((e - 2300) / 400, 0, 1) * titleA; text('京都百鬼夜行・番外篇', W / 2, ty - fs * .85, Math.round(fs * .3), '#5a2a10', 'center', 'middle', SEAL_FONT); ctx.globalAlpha = titleA; }
    // 朱印兩枚
    [['百鬼', 3300, W / 2 + fs * 2.9, ty - fs * .2], ['番外', 3520, W / 2 + fs * 2.9, ty + fs * .62]].forEach(([w2, t0, sx, sy]) => {
      const q = e - t0; if (q < 0) return;
      const sc = q < 110 ? 1.8 - .8 * easeOut3(q / 110) : 1, ss = fs * .62;
      ctx.save(); ctx.translate(sx, sy); ctx.scale(sc, sc); ctx.rotate(.06);
      ctx.fillStyle = 'rgba(196,30,22,.92)'; ctx.fillRect(-ss / 2, -ss / 2, ss, ss);
      ctx.strokeStyle = 'rgba(255,230,210,.8)'; ctx.lineWidth = 2; ctx.strokeRect(-ss / 2 + 4, -ss / 2 + 4, ss - 8, ss - 8);
      text(w2, 0, 1, Math.round(ss * .38), '#fff3e0', 'center', 'middle', SEAL_FONT);
      ctx.restore();
    });
    ctx.globalAlpha = 1;
    ctx.restore();
    // 卷軸木軸（兩端）＋綁繩
    for (const rx of [vx0, vx0 + vw]) {
      const g = ctx.createLinearGradient(rx - 13, 0, rx + 13, 0);
      g.addColorStop(0, '#2a1206'); g.addColorStop(.5, '#b07034'); g.addColorStop(1, '#2a1206');
      ctx.fillStyle = g; ctx.fillRect(rx - 13, y0 - 18, 26, ph + 36);
      ctx.fillStyle = '#e0b050'; ctx.fillRect(rx - 17, y0 - 26, 34, 12); ctx.fillRect(rx - 17, y0 + ph + 14, 34, 12);
    }
    if (e < 600) { // 綁繩鬆開
      const q = clamp((e - 250) / 350, 0, 1);
      ctx.strokeStyle = '#a8261a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(W / 2 - 30, H / 2 - q * 40); ctx.quadraticCurveTo(W / 2 + 40 + q * 60, H / 2 + q * 80, W / 2 + 20 + q * 120, H / 2 + 60 + q * 120); ctx.globalAlpha = 1 - q; ctx.stroke(); ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (e > 4500) { ctx.fillStyle = `rgba(0,0,0,${clamp((e - 4500) / 500, 0, 1)})`; ctx.fillRect(0, 0, W, H); }
    if (e < 250) { ctx.fillStyle = `rgba(0,0,0,${1 - e / 250})`; ctx.fillRect(0, 0, W, H); }
  }
  function drawIntro() {
    if (introFrames === 0 || introPhase === 'title') return;
    const e = clock() - phaseT0;
    const t = clock();
    if (introPhase === 'scroll') {
      drawInkScroll(e, t);
    } else if (introPhase === 'story') {
      ctx.fillStyle = 'rgba(4,3,8,.9)'; ctx.fillRect(0, 0, W, H);
    } else if (introPhase === 'rise') {
      drawRiseIntro(e);
    } else if (introPhase === 'board' && e < 450) {
      ctx.fillStyle = `rgba(255,248,236,${1 - e / 450})`; ctx.fillRect(0, 0, W, H);
    }
  }

  // ============================================================
  //  倒數（v7）：拍子木三響，每響點亮擂台一角的鬼火 → 第四盞亮起 →「開局」毛筆大字墨爆
  // ============================================================
  const CLAPS = [0, 650, 1150, 1500, 1620, 1740, 1860, 1980];
  const POST_LIGHT = [0, 650, 1150, 1500];
  let clapIdx = 0;
  function postLit(i) { // 擂台四角鬼火亮度（倒數時依序點燃）
    if (!turnCountdownActive()) return introFrames > 0 && introPhase === 'rise' ? clamp((clock() - phaseT0 - RISE_SLAM - i * 140) / 200, 0, 1) : 1;
    const e = clock() - turnCountdownStarted, k = arenaLightOrder(i);
    return clamp((e - POST_LIGHT[k]) / 120, 0, 1);
  }
  function arenaLightOrder(i) { // 由遠到近依序點燃
    const posts = arenaPosts(), d = posts.map(([r, c]) => getDepth(r, c, 0));
    let k = 0; for (let j = 0; j < 4; j++) if (d[j] < d[i]) k++;
    return k;
  }
  function drawTurnCountdown() {
    if (!turnCountdownActive()) return;
    const e = clock() - turnCountdownStarted;
    // 四周壓暗，隨鬼火點燃慢慢亮起
    const dk = .5 * (1 - clamp((e - 1500) / 800, 0, 1));
    if (dk > 0) {
      const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .25, W / 2, H / 2, Math.max(W, H) * .7);
      v.addColorStop(0, `rgba(0,0,0,${dk * .3})`); v.addColorStop(1, `rgba(0,0,0,${dk * 1.6})`);
      ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
    }
    // 點燃瞬間的閃光
    const posts = arenaPosts();
    for (let i = 0; i < 4; i++) {
      const d = e - POST_LIGHT[arenaLightOrder(i)];
      if (d >= 0 && d < 400) { const p = get3DPoint(posts[i][0], posts[i][1], AR.POST + 20); ctx.globalCompositeOperation = 'lighter'; glow(p.x, p.y, 90 * lastScale, [110, 230, 255], 1 - d / 400); ctx.globalCompositeOperation = 'source-over'; }
    }
    if (e < 2300) {
      const n = e < 650 ? '參' : e < 1150 ? '貳' : e < 1500 ? '壹' : '';
      if (n) {
        const d = e - (e < 650 ? 0 : e < 1150 ? 650 : 1150), sc = d < 120 ? 1.6 - .6 * d / 120 : 1;
        ctx.save(); ctx.translate(W / 2, H * .42); ctx.scale(sc, sc);
        ctx.font = `bold 86px ${SEAL_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
        ctx.globalAlpha = clamp(1 - (d - 350) / 150, 0, 1);
        ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(10,4,6,.9)'; ctx.strokeText(n, 0, 0);
        ctx.fillStyle = '#9ff0ff'; ctx.fillText(n, 0, 0);
        ctx.restore(); ctx.globalAlpha = 1;
      }
      text(currentPlayer === BLACK ? '朔夜先手' : '玉藻前之番', W / 2, H * .42 + 78, 20, '#fff3e0', 'center', 'middle', SEAL_FONT);
    }
    if (e > 2300) { // 「開局」毛筆大字＋墨爆
      const p = clamp((e - 2300) / 700, 0, 1);
      const sc = p < .15 ? 2.4 - 1.4 * easeOut3(p / .15) : 1 + (p - .15) * .08;
      const a = p > .75 ? 1 - (p - .75) / .25 : 1;
      ctx.save(); ctx.translate(W / 2, H * .45); ctx.globalAlpha = a;
      const iz = 420 * (.5 + .5 * easeOut3(Math.min(1, p / .25)));
      ctx.save(); ctx.rotate(.3); ctx.drawImage(SPR.burst, -iz / 2, -iz / 2, iz, iz); ctx.restore();
      ctx.scale(sc, sc); ctx.rotate(-.04);
      const D = SPR.digits['開局'] || (SPR.digits['開局'] = makeDigits('開局', 120));
      ctx.drawImage(D, -D.width / 2, -D.height / 2);
      ctx.restore(); ctx.globalAlpha = 1;
    }
  }
  function countdownSound() {
    if (!turnCountdownActive()) return;
    const e = clock() - turnCountdownStarted;
    while (clapIdx < CLAPS.length && e >= CLAPS[clapIdx]) { SFX.clack(0, clapIdx >= 3 ? .7 : 1); if (clapIdx < 4) { SFX.whoosh(0, 0, 1.1); SFX.thump(0, .55 + clapIdx * .1); } clapIdx++; }
    if (e >= 2300 && lastCountIdx < 99) { lastCountIdx = 99; SFX.go(0); SFX.stamp(0, 1.1); SFX.scream(40, .5); }
  }

  // ============================================================
  //  滑鼠 / 觸控 / 鍵盤
  // ============================================================
  const activePointers = new Map();
  let pinchStart = 0, pinchZoom = 1;
  function localPoint(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => {
    recordMouseActivity();
    resumeBgmOnGesture();
    if (closing) return;
    if (introFrames > 0) { if (introElapsed() >= 0) advanceIntro(); return; }
    activePointers.set(e.pointerId, localPoint(e));
    if (activePointers.size === 2) { // 雙指縮放
      const [a, b] = [...activePointers.values()];
      pinchStart = Math.hypot(a.x - b.x, a.y - b.y); pinchZoom = cameraZoom;
      isDragging = false; isPanning = true; moved = true;
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      dragStart = m; startPanX = panX; startPanY = panY;
      return;
    }
    if (e.button !== 0 && e.button !== 2) return;
    isDragging = e.button === 0;
    isPanning = e.button === 2;
    moved = false;
    dragStart = localPoint(e);
    startYaw = cameraYaw; startPitch = cameraPitch;
    startPanX = panX; startPanY = panY;
    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType !== 'mouse') updateHoverState(dragStart);
  });
  canvas.addEventListener('pointermove', e => {
    recordMouseActivity();
    const p = localPoint(e);
    if (e.pointerType === 'mouse') { lastMouse = p; mouseNX = clamp(p.x / W * 2 - 1, -1, 1); mouseNY = clamp(p.y / H * 2 - 1, -1, 1); }
    if (activePointers.has(e.pointerId)) activePointers.set(e.pointerId, p);
    if (activePointers.size === 2) {
      const [a, b] = [...activePointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchStart > 0) cameraZoom = clamp(pinchZoom * d / pinchStart, .4, 5);
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      panX = startPanX + m.x - dragStart.x; panY = startPanY + m.y - dragStart.y;
      return;
    }
    if (isDragging || isPanning) {
      const dx = p.x - dragStart.x, dy = p.y - dragStart.y;
      if (Math.abs(dx) + Math.abs(dy) > 7) moved = true;
      if (isPanning) { panX = startPanX + dx; panY = startPanY + dy; }
      else if (moved) {
        cameraYaw = startYaw - dx * .4;
        cameraPitch = clamp(startPitch - dy * .4, 10, 85);
      }
    } else if (!isAnimating && !gameEnded) updateHoverState(p);
  });
  function endPointer(e) {
    recordMouseActivity();
    const wasMulti = activePointers.size >= 2;
    activePointers.delete(e.pointerId);
    if (wasMulti) { if (activePointers.size === 0) isDragging = isPanning = false; return; }
    const click = isDragging && e.button === 0 && !moved && e.type === 'pointerup';
    isDragging = isPanning = false;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    if (click) { updateHoverState(localPoint(e)); handleBoardClick(); }
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', e => { if (!isDragging && !isPanning && e.pointerType === 'mouse') { hoverRow = hoverCol = -1; lastMouse = null; mouseNX = mouseNY = 0; } });
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const old = cameraZoom;
    cameraZoom = clamp(cameraZoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), .4, 5);   // v9：最大 5 倍
    const r = cameraZoom / old, p = localPoint(e);                               // 往游標位置放大
    const cx = W / 2 + panX, cy = H / 2 + panY + 18 * viewFit;
    panX += (p.x - cx) * (1 - r); panY += (p.y - cy) * (1 - r);
    const lim = Math.max(W, H) * .5 * cameraZoom; panX = clamp(panX, -lim, lim); panY = clamp(panY, -lim, lim);
    recordMouseActivity();
  }, { passive: false });
  document.addEventListener('mousemove', recordMouseActivity, { passive: true });
  window.addEventListener('keydown', e => {
    resumeBgmOnGesture();
    if (!dialog.hidden && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) { e.preventDefault(); hideDialog(); return; }
    if (introFrames > 0 && introElapsed() >= 0 && (e.key === ' ' || e.key === 'Escape')) { advanceIntro(); e.preventDefault(); }
 
    if (judgeBtns && !judgeBtns.hidden && (e.key === ' ' || e.key === 'r' || e.key === 'R' || e.key === 'Enter')) { e.preventDefault(); restartGame(); }
  });
  document.addEventListener('pointerdown', resumeBgmOnGesture);

  // v9：防止誤觸重新開始——
  //  ① 按過的按鈕立刻取消焦點（否則之後按空白鍵／Enter 會再「按」一次那顆按鈕，造成下到一半突然重開）
  //  ② 焦點在按鈕上時，空白鍵／Enter 不會觸發按鈕（遊戲本身的快捷鍵照常）
  //  ③ 對局進行中按「重新開始」會先跳確認視窗
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('button'); if (b && b.id !== 'dialogOk') setTimeout(() => b.blur(), 0); }, true);
  window.addEventListener('keydown', e => {
    const t = e.target;
    if ((e.key === ' ' || e.key === 'Enter') && t && t.tagName === 'BUTTON' && t.id !== 'dialogOk' && !t.closest('#confirmBox')) e.preventDefault();
  }, true);
  function askConfirm(msg) {
    return new Promise(res => {
      let box = document.getElementById('confirmBox');
      if (!box) {
        box = document.createElement('div'); box.className = 'modal'; box.id = 'confirmBox';
        box.innerHTML = '<div class="modal-box" role="alertdialog"><h3>確認</h3><p id="confirmMsg"></p><div class="confirm-row"><button id="confirmYes" type="button">確定重新開始</button><button id="confirmNo" type="button">繼續下棋</button></div></div>';
        document.body.appendChild(box);
      }
      box.querySelector('#confirmMsg').textContent = msg;
      box.hidden = false;
      const done = v => { box.hidden = true; res(v); };
      box.querySelector('#confirmYes').onclick = () => done(true);
      box.querySelector('#confirmNo').onclick = () => done(false);
      box.querySelector('#confirmNo').focus();
    });
  }
  btnRestart.addEventListener('click', async () => {
    if (!gameEnded && introFrames === 0 && moveHistory.length > 0 && !restarting) {
      if (!(await askConfirm('對局還在進行中，確定要放棄這局、重新開始嗎？'))) return;
    }
    restartGame();
  });
  document.getElementById('judgeRestart').addEventListener('click', restartGame);
  document.getElementById('judgeExit').addEventListener('click', exitGame);
  btnExit.addEventListener('click', exitGame);
  btnSound.addEventListener('click', () => {
    muted = !muted;
    btnSound.textContent = muted ? '🔇' : '🔊';
    btnSound.setAttribute('aria-pressed', String(muted));
    SFX.setMuted(muted);
    if (muted) Voice.cancel();
    if (muted) pauseBgm();
    else resumeBgmOnGesture();
  });
  document.getElementById('btnReload').addEventListener('click', () => location.reload());
  if (fxSel) { fxSel.value = String(fxQ); fxSel.addEventListener('change', () => { setFxQ(+fxSel.value, true); fxSel.blur(); }); }
  if (volRange) {
    volRange.value = String(Math.round(volume * 100));
    volRange.addEventListener('input', () => {
      volume = clamp(+volRange.value / 100, 0, 1);
      SFX.setVolume(volume);
      try { localStorage.setItem('hw07_vol', String(volume)); } catch (e) { }
    });
  }

  // ============================================================
  //  主迴圈：邏輯固定 25ms 一步，畫面跟著螢幕更新率
  // ============================================================
  let accumulator = 0, lastTime = performance.now();
  let frameEma = 16.7, slowFrames = 0, workEma = 4;
  function loop(now) {
    if (closing) return;
    // 效能守門員：連續約 4 秒每格超過 27ms（低於約 37fps）就自動切換精簡特效
    const dt = now - lastTime;
    if (dt < 200) frameEma = frameEma * .95 + dt * .05;
    // 自動降級：本程式每格花的時間平均超過 11ms，或畫面持續低於約 36fps（連續約 150 格），
    // 就降一級：極致 → 標準 → 省電（只在這次遊玩有效，不會存起來）
    // v9：手動選過特效等級就不自動改；只在平常盤面（非開場、奧義、落子動畫、結算）連續卡約 6 秒才降，最低只降到「標準」
    if (fxQ > 1 && !fxUserSet && now - sceneStart > 3000 && !document.hidden && introFrames === 0 && !isAnimating && !ougiActive() && !fx.judge) {
      slowFrames = workEma > 14 || frameEma > 30 ? slowFrames + 1 : 0;
      if (slowFrames > 360) { slowFrames = 0; frameEma = 16.7; workEma = 4; setFxQ(fxQ - 1, false); }
    }
    const w0 = performance.now();
    accumulator += Math.min(250, now - lastTime);
    lastTime = now;
    let steps = 0;
    while (accumulator >= TICK_MS && steps < 6) { tick(); accumulator -= TICK_MS; steps++; }
    if (steps === 6) accumulator = 0;
    render();
    workEma = workEma * .95 + (performance.now() - w0) * .05;
    try { Actor.frame(); } catch (e) { }
    requestAnimationFrame(loop);
  }

  // ============================================================
  //  啟動（對應 Form1 建構子 + Shown）
  // ============================================================
  buildSprites();
  new ResizeObserver(resizeCanvas).observe(wrap);
  resizeCanvas();
  initGame();
  ensureWorker();
  // 標題畫面：瀏覽器規定聲音與配音要在使用者點擊後才能播放，所以先點「開始」再進入開場動畫
  introStarted = null;
  introFrames = 1;
  isAnimating = true;
  function beginIntro() {
    if (introPhase !== 'title' || closing) return;
    titleScreen.hidden = true;
    SFX.resume();
    startBgm();
    setIntroPhase('scroll');
    recordMouseActivity();
  }
  document.getElementById('btnStart').addEventListener('click', beginIntro);
  document.getElementById('btnStart').focus();
  requestAnimationFrame(loop);
})();
