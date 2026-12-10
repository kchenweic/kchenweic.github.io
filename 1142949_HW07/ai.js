/*
 * 黑白棋 AI 引擎（由 C# StrongAi 移植）
 * - 位元棋盤：JS 沒有 64 位元整數，所以把 64 格拆成兩個 32 位元整數（lo = 第 0~3 列，hi = 第 4~7 列）
 * - Negamax + Alpha-Beta + PVS + 置換表 + 逐層加深
 * - 殘局（空格少時）直接算到終局，求最大子數差 → 電腦大勝
 *
 * 這個函式完全自給自足（不引用外部變數），script.js 會把它轉成字串放進 Web Worker，
 * 讓 AI 在背景執行緒思考，畫面不會卡住。
 */
function createOthelloEngine() {
  'use strict';

  const INF = 1000000000;
  const POSITIONAL = [
    130, -38, 22, 12, 12, 22, -38, 130,
    -38, -75, -12, -10, -10, -12, -75, -38,
    22, -12, 6, 3, 3, 6, -12, 22,
    12, -10, 3, 1, 1, 3, -10, 12,
    12, -10, 3, 1, 1, 3, -10, 12,
    22, -12, 6, 3, 3, 6, -12, 22,
    -38, -75, -12, -10, -10, -12, -75, -38,
    130, -38, 22, 12, 12, 22, -38, 130
  ];
  const NOT_A = 0xfefefefe | 0; // 去掉第 0 行
  const NOT_H = 0x7f7f7f7f;     // 去掉第 7 行
  const CORNER_LO = 0x00000081; // 索引 0、7
  const CORNER_HI = 0x81000000 | 0; // 索引 56、63

  // 每一格對應的位元遮罩
  const BLO = new Int32Array(64), BHI = new Int32Array(64);
  for (let i = 0; i < 64; i++) {
    if (i < 32) BLO[i] = 1 << i; else BHI[i] = 1 << (i - 32);
  }
  const IS_CORNER = new Uint8Array(64);
  IS_CORNER[0] = IS_CORNER[7] = IS_CORNER[56] = IS_CORNER[63] = 1;

  // 八方向射線（與 C# Shift 的方向編號一致）
  const DR = [1, -1, 0, 0, 1, 1, -1, -1];
  const DC = [0, 0, 1, -1, 1, -1, 1, -1];
  const RAYS = new Array(64 * 8);
  for (let i = 0; i < 64; i++) {
    for (let d = 0; d < 8; d++) {
      const ray = [];
      let r = (i >> 3) + DR[d], c = (i & 7) + DC[d];
      while (r >= 0 && r < 8 && c >= 0 && c < 8) { ray.push(r * 8 + c); r += DR[d]; c += DC[d]; }
      RAYS[i * 8 + d] = Int8Array.from(ray);
    }
  }

  // ---------- 位元運算工具 ----------
  let sLo = 0, sHi = 0;
  function shift(lo, hi, d) {
    switch (d) {
      case 0: sHi = (hi << 8) | (lo >>> 24); sLo = lo << 8; break;
      case 1: sLo = (lo >>> 8) | (hi << 24); sHi = hi >>> 8; break;
      case 2: sLo = (lo & NOT_H) << 1; sHi = (hi & NOT_H) << 1; break;
      case 3: sLo = (lo & NOT_A) >>> 1; sHi = (hi & NOT_A) >>> 1; break;
      case 4: { const l = lo & NOT_H, h = hi & NOT_H; sLo = l << 9; sHi = (h << 9) | (l >>> 23); break; }
      case 5: { const l = lo & NOT_A, h = hi & NOT_A; sLo = l << 7; sHi = (h << 7) | (l >>> 25); break; }
      case 6: { const l = lo & NOT_H, h = hi & NOT_H; sLo = (l >>> 7) | (h << 25); sHi = h >>> 7; break; }
      default: { const l = lo & NOT_A, h = hi & NOT_A; sLo = (l >>> 9) | (h << 23); sHi = h >>> 9; }
    }
    sLo |= 0; sHi |= 0;
  }

  function pc(x) {
    x = x - ((x >>> 1) & 0x55555555);
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    x = (x + (x >>> 4)) & 0x0f0f0f0f;
    return Math.imul(x, 0x01010101) >>> 24;
  }
  function ctz(x) { return 31 - Math.clz32(x & -x); }

  let lmLo = 0, lmHi = 0;
  function legal(mLo, mHi, tLo, tHi) {
    const fLo = ~(mLo | tLo), fHi = ~(mHi | tHi);
    let rLo = 0, rHi = 0;
    for (let d = 0; d < 8; d++) {
      shift(mLo, mHi, d);
      let lLo = sLo & tLo, lHi = sHi & tHi;
      for (let j = 0; j < 5; j++) { shift(lLo, lHi, d); lLo |= sLo & tLo; lHi |= sHi & tHi; }
      shift(lLo, lHi, d);
      rLo |= sLo & fLo; rHi |= sHi & fHi;
    }
    lmLo = rLo; lmHi = rHi;
  }

  let nMeLo = 0, nMeHi = 0, nThLo = 0, nThHi = 0;
  function play(mLo, mHi, tLo, tHi, idx) {
    let fLo = 0, fHi = 0;
    const base = idx * 8;
    for (let d = 0; d < 8; d++) {
      const ray = RAYS[base + d];
      const len = ray.length;
      let lLo = 0, lHi = 0, k = 0;
      for (; k < len; k++) {
        const s = ray[k], bl = BLO[s], bh = BHI[s];
        if ((tLo & bl) | (tHi & bh)) { lLo |= bl; lHi |= bh; } else break;
      }
      if (k > 0 && k < len) {
        const s = ray[k];
        if ((mLo & BLO[s]) | (mHi & BHI[s])) { fLo |= lLo; fHi |= lHi; }
      }
    }
    nMeLo = mLo | BLO[idx] | fLo; nMeHi = mHi | BHI[idx] | fHi;
    nThLo = tLo & ~fLo; nThHi = tHi & ~fHi;
  }

  function neighbors(lo, hi) {
    let rLo = 0, rHi = 0;
    for (let d = 0; d < 8; d++) { shift(lo, hi, d); rLo |= sLo; rHi |= sHi; }
    sLo = rLo; sHi = rHi;
  }

  function bitAt(lo, hi, i) { return ((lo & BLO[i]) | (hi & BHI[i])) !== 0 ? 1 : 0; }

  function stableEdges(lo, hi) {
    let sl = 0, sh = 0;
    for (let corner = 0; corner < 4; corner++) {
      const r = corner < 2 ? 0 : 7, c = corner % 2 === 0 ? 0 : 7;
      if (!bitAt(lo, hi, r * 8 + c)) continue;
      for (let k = 0; k < 8; k++) {
        const i = r * 8 + (c === 0 ? k : 7 - k);
        if (!bitAt(lo, hi, i)) break;
        sl |= BLO[i]; sh |= BHI[i];
      }
      for (let k = 0; k < 8; k++) {
        const i = (r === 0 ? k : 7 - k) * 8 + c;
        if (!bitAt(lo, hi, i)) break;
        sl |= BLO[i]; sh |= BHI[i];
      }
    }
    return pc(sl) + pc(sh);
  }

  function cornerTrap(mLo, mHi, tLo, tHi, corner, x, c1, c2) {
    if (bitAt(mLo | tLo, mHi | tHi, corner)) return 0;
    const mx = bitAt(mLo, mHi, x) - bitAt(tLo, tHi, x);
    const me = bitAt(mLo, mHi, c1) + bitAt(mLo, mHi, c2) - bitAt(tLo, tHi, c1) - bitAt(tLo, tHi, c2);
    return -110 * mx - 50 * me;
  }

  function evaluate(mLo, mHi, tLo, tHi, myLegalCount) {
    const myCount = pc(mLo) + pc(mHi), thCount = pc(tLo) + pc(tHi);
    const empties = 64 - myCount - thCount;
    let positional = 0, t;
    t = mLo; while (t) { positional += POSITIONAL[ctz(t)]; t &= t - 1; }
    t = mHi; while (t) { positional += POSITIONAL[32 + ctz(t)]; t &= t - 1; }
    t = tLo; while (t) { positional -= POSITIONAL[ctz(t)]; t &= t - 1; }
    t = tHi; while (t) { positional -= POSITIONAL[32 + ctz(t)]; t &= t - 1; }
    legal(tLo, tHi, mLo, mHi);
    const mobility = myLegalCount - (pc(lmLo) + pc(lmHi));
    const corners = pc(mLo & CORNER_LO) + pc(mHi & CORNER_HI) - pc(tLo & CORNER_LO) - pc(tHi & CORNER_HI);
    neighbors(~(mLo | tLo), ~(mHi | tHi));
    const fbLo = sLo, fbHi = sHi;
    const frontier = pc(tLo & fbLo) + pc(tHi & fbHi) - pc(mLo & fbLo) - pc(mHi & fbHi);
    const discs = myCount - thCount;
    let dangerous = 0;
    dangerous += cornerTrap(mLo, mHi, tLo, tHi, 0, 9, 1, 8);
    dangerous += cornerTrap(mLo, mHi, tLo, tHi, 7, 14, 6, 15);
    dangerous += cornerTrap(mLo, mHi, tLo, tHi, 56, 49, 48, 57);
    dangerous += cornerTrap(mLo, mHi, tLo, tHi, 63, 54, 55, 62);
    const discWeight = empties > 24 ? 1 : empties > 12 ? 3 : 12;
    const mobilityWeight = empties > 12 ? 13 : 6;
    return positional * 2 + corners * 125 + dangerous + mobility * mobilityWeight +
      frontier * 5 + discs * discWeight + (stableEdges(mLo, mHi) - stableEdges(tLo, tHi)) * 28;
  }

  // ---------- 置換表（固定大小、型別陣列，不產生垃圾回收負擔）----------
  const TT_BITS = 19, TT_SIZE = 1 << TT_BITS, TT_MASK = TT_SIZE - 1;
  const ttK0 = new Int32Array(TT_SIZE), ttK1 = new Int32Array(TT_SIZE);
  const ttK2 = new Int32Array(TT_SIZE), ttK3 = new Int32Array(TT_SIZE);
  const ttVal = new Int32Array(TT_SIZE);
  const ttDepth = new Int8Array(TT_SIZE).fill(-1);
  const ttFlag = new Int8Array(TT_SIZE);
  const ttMove = new Int8Array(TT_SIZE);
  function ttIndex(a, b, c, d) {
    let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b ^ 0x7f4a7c15, 0xc2b2ae35) ^
      Math.imul(c ^ 0x165667b1, 0x27d4eb2f) ^ Math.imul(d ^ 0x61c88647, 0x9e3779b1);
    h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12;
    return h & TT_MASK;
  }

  // ---------- 搜尋 ----------
  const MAX_PLY = 128;
  const moveBuf = new Int8Array(MAX_PLY * 64);
  const scoreBuf = new Int32Array(MAX_PLY * 64);
  const now = (typeof performance !== 'undefined' && performance.now) ? () => performance.now() : () => Date.now();
  const EXPIRED = { expired: true };
  const ENDGAME_EMPTIES = 20; // 剩 20 格以內嘗試完全解（算到終局，目標讓對手子數最少）
  const ENDGAME_MS = 5000;    // 完全解最多花的時間
  let deadline = 0, nodes = 0;

  function checkTime() {
    if ((++nodes & 1023) === 0 && now() >= deadline) throw EXPIRED;
  }

  // 走法排序：位置分、搶角、讓對手的行動力少、不送角
  function orderMoves(lLo, lHi, mLo, mHi, tLo, tHi, preferred, ply, cheap) {
    const base = ply * 64;
    let count = 0;
    for (let half = 0; half < 2; half++) {
      let bits = half === 0 ? lLo : lHi;
      while (bits) {
        const index = ctz(bits) + half * 32;
        bits &= bits - 1;
        let value = POSITIONAL[index] * 3 + (index === preferred ? 100000 : 0);
        if (IS_CORNER[index]) value += 1000;
        if (!cheap) {
          play(mLo, mHi, tLo, tHi, index);
          legal(nThLo, nThHi, nMeLo, nMeHi);
          value -= (pc(lmLo) + pc(lmHi)) * 14;
          value -= (pc(lmLo & CORNER_LO) + pc(lmHi & CORNER_HI)) * 650;
        }
        let place = count;
        while (place > 0 && scoreBuf[base + place - 1] < value) {
          scoreBuf[base + place] = scoreBuf[base + place - 1];
          moveBuf[base + place] = moveBuf[base + place - 1];
          place--;
        }
        scoreBuf[base + place] = value;
        moveBuf[base + place] = index;
        count++;
      }
    }
    return count;
  }

  function negamax(mLo, mHi, tLo, tHi, depth, alpha, beta, ply, empties) {
    checkTime();
    legal(mLo, mHi, tLo, tHi);
    const lLo = lmLo, lHi = lmHi;
    if ((lLo | lHi) === 0) {
      legal(tLo, tHi, mLo, mHi);
      if ((lmLo | lmHi) === 0)
        { // 終局：子數差；把對手吃到 0 子（全滅）額外加大分，所以只要算得到全滅就一定選它
          const my = pc(mLo) + pc(mHi), th = pc(tLo) + pc(tHi);
          return (my - th) * 10000 + (th === 0 ? 640000 : 0) - (my === 0 ? 640000 : 0);
        }
      return -negamax(tLo, tHi, mLo, mHi, depth, -beta, -alpha, ply + 1, empties); // PASS 不耗深度
    }
    if (depth <= 0) return evaluate(mLo, mHi, tLo, tHi, pc(lLo) + pc(lHi));

    // 殘局最後幾步：不查置換表、用簡單排序，速度最快
    const useTT = empties > 6;
    const slot = useTT ? ttIndex(mLo, mHi, tLo, tHi) : 0;
    const hit = useTT && ttDepth[slot] >= 0 && ttK0[slot] === mLo && ttK1[slot] === mHi && ttK2[slot] === tLo && ttK3[slot] === tHi;
    const savedAlpha = alpha, savedBeta = beta;
    let hashMove = -1;
    if (hit) {
      hashMove = ttMove[slot];
      if (ttDepth[slot] >= depth) {
        const v = ttVal[slot], f = ttFlag[slot];
        if (f === 0) return v;
        if (f === 1 && v > alpha) alpha = v;
        else if (f === 2 && v < beta) beta = v;
        if (alpha >= beta) return v;
      }
    }

    const n = orderMoves(lLo, lHi, mLo, mHi, tLo, tHi, hashMove, ply, depth <= 2 || empties <= 6);
    const base = ply * 64;
    let bestVal = -INF, best = -1;
    for (let i = 0; i < n; i++) {
      const mv = moveBuf[base + i];
      play(mLo, mHi, tLo, tHi, mv);
      const aLo = nMeLo, aHi = nMeHi, bLo = nThLo, bHi = nThHi;
      let val;
      if (i === 0) val = -negamax(bLo, bHi, aLo, aHi, depth - 1, -beta, -alpha, ply + 1, empties - 1);
      else {
        val = -negamax(bLo, bHi, aLo, aHi, depth - 1, -alpha - 1, -alpha, ply + 1, empties - 1);
        if (val > alpha && val < beta) val = -negamax(bLo, bHi, aLo, aHi, depth - 1, -beta, -alpha, ply + 1, empties - 1);
      }
      if (val > bestVal) { bestVal = val; best = mv; }
      if (val > alpha) alpha = val;
      if (alpha >= beta) break;
    }
    if (useTT) {
      ttK0[slot] = mLo; ttK1[slot] = mHi; ttK2[slot] = tLo; ttK3[slot] = tHi;
      ttVal[slot] = bestVal; ttDepth[slot] = depth > 127 ? 127 : depth; ttMove[slot] = best;
      ttFlag[slot] = bestVal <= savedAlpha ? 2 : bestVal >= savedBeta ? 1 : 0;
    }
    return bestVal;
  }

  function root(mLo, mHi, tLo, tHi, depth, prefer, empties) {
    legal(mLo, mHi, tLo, tHi);
    const n = orderMoves(lmLo, lmHi, mLo, mHi, tLo, tHi, prefer, 0, false);
    let alpha = -INF, bestVal = -INF, best = -1;
    for (let i = 0; i < n; i++) {
      const mv = moveBuf[i];
      play(mLo, mHi, tLo, tHi, mv);
      const aLo = nMeLo, aHi = nMeHi, bLo = nThLo, bHi = nThHi;
      let val;
      if (i === 0) val = -negamax(bLo, bHi, aLo, aHi, depth - 1, -INF, -alpha, 1, empties - 1);
      else {
        val = -negamax(bLo, bHi, aLo, aHi, depth - 1, -alpha - 1, -alpha, 1, empties - 1);
        if (val > alpha) val = -negamax(bLo, bHi, aLo, aHi, depth - 1, -INF, -alpha, 1, empties - 1);
      }
      if (val > bestVal) { bestVal = val; best = mv; }
      if (val > alpha) alpha = val;
    }
    return { best, bestVal };
  }

  /**
   * cells：長度 64 的陣列（0 空、1 黑、2 白，索引 = 列*8+行）
   * player：1 或 2
   * ms：中盤思考時間（毫秒）
   * 回傳 { move: 索引或 -1, depth, score, exact, nodes, ms }
   */
  function findBestMove(cells, player, ms) {
    const start = now();
    let bLo = 0, bHi = 0, wLo = 0, wHi = 0;
    for (let i = 0; i < 64; i++) {
      if (cells[i] === 1) { bLo |= BLO[i]; bHi |= BHI[i]; }
      else if (cells[i] === 2) { wLo |= BLO[i]; wHi |= BHI[i]; }
    }
    const mLo = player === 1 ? bLo : wLo, mHi = player === 1 ? bHi : wHi;
    const tLo = player === 1 ? wLo : bLo, tHi = player === 1 ? wHi : bHi;
    legal(mLo, mHi, tLo, tHi);
    if ((lmLo | lmHi) === 0) return { move: -1, depth: 0, score: 0, exact: false, nodes: 0, ms: 0 };
    let selected = (lmLo !== 0) ? ctz(lmLo) : 32 + ctz(lmHi);
    orderMoves(lmLo, lmHi, mLo, mHi, tLo, tHi, -1, 0, false);
    selected = moveBuf[0];
    if (pc(lmLo) + pc(lmHi) === 1) return { move: selected, depth: 0, score: 0, exact: false, nodes: 0, ms: 0 };

    const empties = 64 - pc(mLo | tLo) - pc(mHi | tHi);
    // 殘局給更多時間，確保能算到終局（完美下法 + 最大子數差）
    const endgame = empties <= ENDGAME_EMPTIES;
    const budget = endgame ? Math.max(ms, ENDGAME_MS) : ms;
    deadline = start + budget;
    nodes = 0;
    let doneDepth = 0, score = 0, exact = false;
    // 殘局：先淺層搜尋取得好的走法順序，再直接算到終局
    const schedule = [];
    if (endgame) { for (let d = 1; d <= Math.min(8, empties - 1); d++) schedule.push(d); schedule.push(empties); }
    else for (let d = 1; d <= empties; d++) schedule.push(d);
    for (const depth of schedule) {
      try {
        const r = root(mLo, mHi, tLo, tHi, depth, selected, empties);
        if (r.best >= 0) { selected = r.best; score = r.bestVal; doneDepth = depth; }
      } catch (e) {
        if (e === EXPIRED) break;
        throw e;
      }
      if (depth >= empties) { exact = true; break; }
      // 下一層通常要花好幾倍時間，已用掉四成以上就不再開新的一層
      if (!endgame && now() - start >= budget * 0.4) break;
    }
    return { move: selected, depth: doneDepth, score, exact, nodes, ms: Math.round(now() - start) };
  }

  function clear() { ttDepth.fill(-1); }

  return { findBestMove, clear };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { createOthelloEngine };
