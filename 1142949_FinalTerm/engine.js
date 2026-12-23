/*
 * 九路圍棋引擎（1142949_FinalTerm）
 * 規則：中華民國圍棋協會〈圍棋規則〉＋台灣公開賽九路組常用門檻（黑 43 子勝）
 *   依據：棋協規則第 2～9、20～21 條；嘉義市長盃、臺南市市長盃、高雄市中山盃九路組簡章「9 路黑棋 43 子勝」
 *   - 分先：空盤開局，黑先白後，輪流落子或虛著（pass）
 *   - 氣盡提子；落子後先提對方無氣的子，再看自己：自己無氣（又提不到子）＝禁著點，任何自殺都不行
 *   - 禁止全局同形：著子後不能讓對方重覆面臨曾出現過的局面（盤面＋輪到誰）；單劫不能立即回提
 *   - 雙方虛著 → 確認死活（爭議時由主張死棋的一方先下，以實戰解決）→ 數子
 *   - 數子法：活棋＋只被自己圍住的空點各算 1 子；雙方活棋之間的共用空點各得一半；提子不另外計分
 *   - 黑方數子 ≥ 43 子 → 黑勝；否則白勝（81 是奇數加上半子計算，不會和棋）
 *
 * 這個檔案同時給主畫面（規則判斷、計分）和背景執行緒（電腦思考）使用：
 * createGoEngine 會被轉成字串放進 Web Worker，所以裡面不能用到外部變數。
 */
function createGoEngine() {
  'use strict';
  const N = 9, NN = 81, WIN_B = 43;
  // 隨機模擬時用「黑子數 − 白子數」判斷：黑 43 子以上 ⇔ 2×(黑子＋黑地)＋共用 ≥ 86 ⇔ 黑 − 白 ≥ 5（共用點兩邊各半互相抵消）
  const KOMI = 2 * WIN_B - NN;   // = 5
  const EMPTY = 0, BLACK = 1, WHITE = 2;
  const opp = c => 3 - c;

  // ---------- 主規則（清楚、正確優先；每手只做少量運算） ----------
  const NEI = [];
  for (let p = 0; p < NN; p++) {
    const r = (p / N) | 0, c = p % N, a = [];
    if (r > 0) a.push(p - N); if (r < N - 1) a.push(p + N);
    if (c > 0) a.push(p - 1); if (c < N - 1) a.push(p + 1);
    NEI.push(a);
  }
  // 取得一串棋子與它的氣
  function groupAt(b, p) {
    const color = b[p], stones = [], libs = new Set(), seen = new Uint8Array(NN);
    if (!color) return { color, stones, libs };
    const st = [p]; seen[p] = 1;
    while (st.length) {
      const q = st.pop(); stones.push(q);
      for (const n of NEI[q]) {
        if (b[n] === EMPTY) libs.add(n);
        else if (b[n] === color && !seen[n]) { seen[n] = 1; st.push(n); }
      }
    }
    return { color, stones, libs };
  }
  const keyOf = b => b.join('');
  // 局面＝盤面＋輪到誰下（棋協第 6 條：不能讓「對方」重覆面臨曾出現過的局面）
  const posKey = (b, toMove) => keyOf(b) + '|' + toMove;
  // 嘗試落子：回傳 { ok, board, captured[], reason }
  // reason：occupied 已有棋子／suicide 禁著點（自殺，任何子數都不行）／superko 禁止全局同形（含單劫立即回提）
  // history：已出現過的局面（posKey）集合
  function tryPlay(b, p, color, history) {
    if (b[p] !== EMPTY) return { ok: false, reason: 'occupied' };
    const nb = Uint8Array.from(b); nb[p] = color;
    const captured = [];
    for (const n of NEI[p]) {
      if (nb[n] === opp(color)) {
        const g = groupAt(nb, n);
        if (g.libs.size === 0) for (const s of g.stones) { nb[s] = EMPTY; captured.push(s); }
      }
    }
    if (groupAt(nb, p).libs.size === 0) return { ok: false, reason: 'suicide' };   // 提子後自己仍無氣＝禁著點
    if (history && history.has(posKey(nb, opp(color)))) return { ok: false, reason: 'superko' };
    return { ok: true, board: nb, captured };
  }
  function legalMoves(b, color, history) {
    const a = [];
    for (let p = 0; p < NN; p++) if (b[p] === EMPTY && tryPlay(b, p, color, history).ok) a.push(p);
    return a;
  }
  // 數子法計分（棋協第 9 條）：dead 為要提走的死子；只碰到一方活棋的空區歸該方，碰到雙方（或都沒碰到）的空點黑白各得一半
  function score(b, dead) {
    const nb = Uint8Array.from(b);
    if (dead) for (const p of dead) nb[p] = EMPTY;
    const owner = new Int8Array(NN); // 1 黑地 2 白地 0 共用（各半）
    let bs = 0, ws = 0, bt = 0, wt = 0, sh = 0;
    const seen = new Uint8Array(NN);
    for (let p = 0; p < NN; p++) {
      if (nb[p] === BLACK) { bs++; owner[p] = BLACK; }
      else if (nb[p] === WHITE) { ws++; owner[p] = WHITE; }
      else if (!seen[p]) {
        const region = [], st = [p]; seen[p] = 1; let touchB = false, touchW = false;
        while (st.length) {
          const q = st.pop(); region.push(q);
          for (const n of NEI[q]) {
            if (nb[n] === EMPTY) { if (!seen[n]) { seen[n] = 1; st.push(n); } }
            else if (nb[n] === BLACK) touchB = true; else touchW = true;
          }
        }
        const o = touchB && !touchW ? BLACK : touchW && !touchB ? WHITE : 0;
        for (const q of region) owner[q] = o;
        if (o === BLACK) bt += region.length; else if (o === WHITE) wt += region.length; else sh += region.length;
      }
    }
    const half2B = 2 * (bs + bt) + sh, half2W = 2 * (ws + wt) + sh;   // 以半子為單位（整數運算，不會有小數誤差）
    const black = half2B / 2, white = half2W / 2;
    return { blackStones: bs, whiteStones: ws, blackTerr: bt, whiteTerr: wt, shared: sh, black, white, need: WIN_B,
      diff: WIN_B - .5 - black,   // >0：白方領先（黑還差多少才到門檻）
      winner: half2B >= 2 * WIN_B ? BLACK : WHITE, owner, board: nb };
  }

  // ---------- 電腦：蒙地卡羅樹搜尋（MCTS）＋ RAVE ----------
  // 快速棋盤：11×11（外圈是邊界），棋串用環狀串列，氣用「假氣」計數（相鄰空點次數）
  const W = 11, SZ = 121, BORDER = 3;
  const D4 = [-W, 1, W, -1], DG = [-W - 1, -W + 1, W - 1, W + 1];
  const toFast = p => ((p / N | 0) + 1) * W + (p % N) + 1;
  const toSlow = q => ((q / W | 0) - 1) * N + (q % W) - 1;
  const ONBOARD = [];
  for (let p = 0; p < NN; p++) ONBOARD.push(toFast(p));
  const LINE = new Uint8Array(SZ); // 距離邊緣第幾線（1 起算）
  for (const q of ONBOARD) { const r = (q / W | 0), c = q % W; LINE[q] = Math.min(r, c, W - 1 - r, W - 1 - c); }

  class Fast {
    constructor() {
      this.col = new Uint8Array(SZ); this.grp = new Int16Array(SZ); this.nxt = new Int16Array(SZ);
      this.libs = new Int16Array(SZ); this.size = new Int16Array(SZ);
      this.ko = 0; this.empties = new Int16Array(NN); this.epos = new Int16Array(SZ); this.ne = 0;
      this.mark = new Uint32Array(SZ); this.stamp = 1;
    }
    copyFrom(o) {
      this.col.set(o.col); this.grp.set(o.grp); this.nxt.set(o.nxt); this.libs.set(o.libs); this.size.set(o.size);
      this.ko = o.ko; this.empties.set(o.empties); this.epos.set(o.epos); this.ne = o.ne;
    }
    load(b) {
      this.col.fill(BORDER); this.ne = 0; this.ko = 0;
      for (const q of ONBOARD) { this.col[q] = EMPTY; this.epos[q] = this.ne; this.empties[this.ne++] = q; }
      for (let p = 0; p < NN; p++) if (b[p]) this.place(toFast(p), b[p]);
      this.ko = 0;
    }
    rmEmpty(q) { const i = this.epos[q], last = this.empties[--this.ne]; this.empties[i] = last; this.epos[last] = i; }
    addEmpty(q) { this.epos[q] = this.ne; this.empties[this.ne++] = q; }
    // 合法性（不含全局同形，只含單劫）
    legal(q, c) {
      if (this.col[q] !== EMPTY || q === this.ko) return false;
      const col = this.col, grp = this.grp, libs = this.libs;
      for (let i = 0; i < 4; i++) {
        const n = q + D4[i], cn = col[n];
        if (cn === EMPTY) return true;
        if (cn === BORDER) continue;
        const h = grp[n];
        let k = 0; for (let j = 0; j < 4; j++) { const m = q + D4[j]; if (col[m] === cn && grp[m] === h) k++; }
        if (cn === c) { if (libs[h] > k) return true; }
        else if (libs[h] === k) return true;   // 會提掉對方
      }
      return false;
    }
    isEye(q, c) { // 自己的眼（不要自己填）
      const col = this.col;
      for (let i = 0; i < 4; i++) { const n = col[q + D4[i]]; if (n !== c && n !== BORDER) return false; }
      let bad = 0, edge = 0;
      for (let i = 0; i < 4; i++) { const n = col[q + DG[i]]; if (n === BORDER) edge = 1; else if (n === 3 - c) bad++; }
      return bad + edge < 2;
    }
    realLibs(h, max) { // 實際的氣數（最多算到 max）
      const s = ++this.stamp, col = this.col, mark = this.mark; let n = 0, q = h;
      do {
        for (let i = 0; i < 4; i++) { const m = q + D4[i]; if (col[m] === EMPTY && mark[m] !== s) { mark[m] = s; if (++n >= max) return n; } }
        q = this.nxt[q];
      } while (q !== h);
      return n;
    }
    libOf(h) { const col = this.col; let q = h; do { for (let i = 0; i < 4; i++) { const m = q + D4[i]; if (col[m] === EMPTY) return m; } q = this.nxt[q]; } while (q !== h); return 0; }
    place(q, c) { // 回傳提子數
      const col = this.col, grp = this.grp, nxt = this.nxt, libs = this.libs, size = this.size;
      col[q] = c; grp[q] = q; nxt[q] = q; size[q] = 1; libs[q] = 0; this.rmEmpty(q);
      for (let i = 0; i < 4; i++) { const n = q + D4[i], cn = col[n]; if (cn === EMPTY) libs[q]++; else if (cn !== BORDER) libs[grp[n]]--; }
      let capt = 0, kq = 0;
      for (let i = 0; i < 4; i++) {
        const n = q + D4[i], cn = col[n];
        if (cn === c) {
          const a = grp[q], b = grp[n];
          if (a !== b) { // 合併：把小的併進大的
            let big = a, small = b; if (size[a] < size[b]) { big = b; small = a; }
            let s = small; do { grp[s] = big; s = nxt[s]; } while (s !== small);
            const t = nxt[big]; nxt[big] = nxt[small]; nxt[small] = t;
            size[big] += size[small]; libs[big] += libs[small];
          }
        } else if (cn === 3 - c && libs[grp[n]] === 0) {
          const h = grp[n]; capt += size[h]; kq = n;
          let s = h; do { col[s] = EMPTY; this.addEmpty(s); s = nxt[s]; } while (s !== h);
          s = h; do { for (let j = 0; j < 4; j++) { const m = s + D4[j], cm = col[m]; if (cm === BLACK || cm === WHITE) libs[grp[m]]++; } s = nxt[s]; } while (s !== h);
        }
      }
      const g = grp[q];
      this.ko = (capt === 1 && size[g] === 1 && libs[g] === 1) ? kq : 0;
      return capt;
    }
    areaScore() { // 黑減白（隨機下完後，空點只會是某一方的眼或中立）
      const col = this.col; let s = 0;
      for (const q of ONBOARD) {
        const c = col[q];
        if (c === BLACK) s++; else if (c === WHITE) s--;
        else { let b = 0, w = 0; for (let i = 0; i < 4; i++) { const n = col[q + D4[i]]; if (n === BLACK) b++; else if (n === WHITE) w++; } if (b && !w) s++; else if (w && !b) s--; }
      }
      return s;
    }
  }

  let rngState = 2463534242;
  const rand = () => { rngState ^= rngState << 13; rngState ^= rngState >>> 17; rngState ^= rngState << 5; return (rngState >>> 0) / 4294967296; };
  const randInt = n => (rand() * n) | 0;

  // 隨機下到底的策略：先看「上一手附近能不能提子／逃跑」，再隨機但不填自己的眼
  function policyMove(f, c, last) {
    if (last > 0 && rand() < .9) {
      const col = f.col, grp = f.grp;
      for (let i = 0; i < 4; i++) {
        const n = last + D4[i];
        if (col[n] === 3 - c && f.realLibs(grp[n], 2) === 1) { const l = f.libOf(grp[n]); if (f.legal(l, c)) return l; }   // 提掉剛下的子
      }
      for (let i = 0; i < 4; i++) {
        const n = last + D4[i];
        if (col[n] === c && f.realLibs(grp[n], 2) === 1) { // 自己被叫吃：長出去
          const l = f.libOf(grp[n]);
          if (f.legal(l, c)) {
            let empt = 0; for (let j = 0; j < 4; j++) if (col[l + D4[j]] === EMPTY) empt++;
            if (empt >= 2) return l;
          }
        }
      }
    }
    let n = f.ne; if (!n) return 0;
    let i = randInt(n);
    for (let k = 0; k < n; k++, i = (i + 1) % n) {
      const q = f.empties[i];
      if (f.legal(q, c) && !f.isEye(q, c)) return q;
    }
    return 0;
  }

  // 樹的節點
  function Node(move, color, parent) {
    this.move = move; this.color = color; this.parent = parent; // color：下這一手的人
    this.n = 0; this.w = 0; this.an = 0; this.aw = 0; this.kids = null;
  }
  const RAVE_K = 700, UCT_C = .25;

  function prior(f, q, c) { // 經驗先驗：第一線差、靠近棋子好
    if (q === 0) return [12, 1];
    let w = 6, n = 12;
    const L = LINE[q];
    if (L === 1) w -= 3; else if (L === 3) w += 1;
    let near = 0;
    for (let i = 0; i < 4; i++) { const cn = f.col[q + D4[i]]; if (cn === BLACK || cn === WHITE) near++; }
    if (near) w += 1;
    return [n, w];
  }
  function expand(node, f, toPlay, rootFilter, allowPass) {
    const kids = [];
    for (let i = 0; i < f.ne; i++) {
      const q = f.empties[i];
      if (!f.legal(q, toPlay) || f.isEye(q, toPlay)) continue;
      if (rootFilter && !rootFilter(q)) continue;
      const k = new Node(q, toPlay, node); const [pn, pw] = prior(f, q, toPlay); k.an = pn; k.aw = pw; kids.push(k);
    }
    if (allowPass || !kids.length) { const k = new Node(0, toPlay, node); k.an = 12; k.aw = kids.length ? 2 : 6; kids.push(k); }
    node.kids = kids;
  }
  function select(node) {
    let best = null, bv = -1e9;
    const lnN = Math.log(node.n + 1);
    for (const k of node.kids) {
      const beta = Math.sqrt(RAVE_K / (3 * k.n + RAVE_K));
      const q = k.n ? k.w / k.n : .5, a = k.an ? k.aw / k.an : .5;
      const v = (1 - beta) * q + beta * a + UCT_C * Math.sqrt(lnN / (k.n + 1)) + rand() * 1e-6;
      if (v > bv) { bv = v; best = k; }
    }
    return best;
  }

  // 主要介面：board 為 81 格陣列（0/1/2），回傳 { move（0~80，-1＝虛著）, winrate, ownership[81]（+1＝黑地）}
  function genmove(board, toPlay, opts) {
    const ms = opts.ms || 1500, history = opts.history ? new Set(opts.history) : null;
    const root = new Fast(); root.load(board);
    if (opts.ko >= 0) root.ko = toFast(opts.ko);
    const tmp = new Fast();
    const own = new Float32Array(SZ);
    const rootFilter = q => !history || tryPlay(board, toSlow(q), toPlay, history).ok;
    const rootNode = new Node(-1, 3 - toPlay, null);
    expand(rootNode, root, toPlay, rootFilter, !!opts.allowPass);   // 平常不考慮虛著（除非沒有其他手）
    const t0 = Date.now(); let sims = 0;
    const amafB = new Uint8Array(SZ), amafW = new Uint8Array(SZ);   // 這次模擬中各顆第一次由誰下（記錄序號）
    const playedBy = new Int16Array(SZ);
    while (true) {
      if ((sims & 63) === 0 && Date.now() - t0 > ms) break;
      sims++;
      tmp.copyFrom(root);
      let node = rootNode, c = toPlay, passes = 0, last = 0;
      const seq = [];
      // 1) 往下選
      while (node.kids && node.kids.length) {
        node = select(node);
        if (node.move === 0) passes++; else { tmp.place(node.move, c); passes = 0; }
        seq.push(node.move, c); last = node.move; c = 3 - c;
        if (passes >= 2) break;
      }
      // 2) 展開
      if (passes < 2 && node.n >= 1 && !node.kids) {
        expand(node, tmp, c, null, false);
        if (node.kids.length) { node = select(node); if (node.move) tmp.place(node.move, c); seq.push(node.move, c); last = node.move; c = 3 - c; }
      }
      // 3) 隨機下到底
      let moves = 0, pp = passes;
      while (pp < 2 && moves < 200) {
        const q = policyMove(tmp, c, last);
        if (q) { tmp.place(q, c); pp = 0; seq.push(q, c); } else pp++;
        last = q; c = 3 - c; moves++;
      }
      const s = tmp.areaScore() - KOMI; // 黑減白
      const winner = s >= 0 ? BLACK : WHITE;
      // 獎勵：贏最重要，但贏越多分數越高（讓電腦追求大勝，不會贏了就放水）
      const rB = s >= 0 ? .78 + .22 * Math.min(1, s / 30) : .22 - .22 * Math.min(1, -s / 30);
      for (const q of ONBOARD) { const cc = tmp.col[q]; if (cc === BLACK) own[q]++; else if (cc === WHITE) own[q]--; else { let b = 0, w = 0; for (let i = 0; i < 4; i++) { const n = tmp.col[q + D4[i]]; if (n === BLACK) b++; else if (n === WHITE) w++; } if (b && !w) own[q]++; else if (w && !b) own[q]--; } }
      // 4) 回傳（含 AMAF）
      playedBy.fill(0);
      for (let i = seq.length - 2; i >= 0; i -= 2) if (seq[i]) playedBy[seq[i]] = seq[i + 1] | (i << 2);
      let depthIdx = 0, nd = node;
      const path = []; while (nd) { path.push(nd); nd = nd.parent; }
      path.reverse();
      for (let d = 0; d < path.length; d++) {
        const n = path[d];
        n.n++; n.w += n.color === BLACK ? rB : 1 - rB;
        if (n.kids) {
          const startIdx = d * 2; // 從這個節點之後的著手
          for (const k of n.kids) {
            if (!k.move) continue;
            const pb = playedBy[k.move];
            if (pb && (pb & 3) === k.color && (pb >> 2) >= startIdx) { k.an++; k.aw += k.color === BLACK ? rB : 1 - rB; }
          }
        }
      }
    }
    // 選訪問最多的
    let best = null;
    for (const k of rootNode.kids) if (!best || k.n > best.n) best = k;
    const ownership = new Array(NN);
    for (let p = 0; p < NN; p++) ownership[p] = own[toFast(p)] / Math.max(1, sims);
    const winrate = best && best.n ? best.w / best.n : .5;
    return { move: !best || best.move === 0 ? -1 : toSlow(best.move), winrate, ownership, sims };
  }

  // 終局死子判斷：用隨機下到底的歸屬統計，整串判斷
  function estimateDead(board, toPlay, ms) {
    const r = genmove(board, toPlay, { ms: ms || 700 });
    const own = r.ownership, dead = [], seen = new Uint8Array(NN);
    for (let p = 0; p < NN; p++) {
      if (!board[p] || seen[p]) continue;
      const g = groupAt(board, p); let sum = 0;
      for (const s of g.stones) { seen[s] = 1; sum += own[s]; }
      const avg = sum / g.stones.length * (board[p] === BLACK ? 1 : -1);
      if (avg < -.35) dead.push(...g.stones);
    }
    return { dead, ownership: own };
  }

  // 電腦要不要虛著：對手剛虛著且照目前盤面（扣掉死子）電腦已經贏 → 虛著結束；其他時候由搜尋決定（只有虛著最好時才虛著）
  function decide(board, toPlay, opts) {
    const r = genmove(board, toPlay, Object.assign({}, opts, { allowPass: !!opts.oppPassed }));
    const est = estimateDeadFromOwn(board, r.ownership);
    const sc = score(board, est);
    const iWin = (sc.winner === toPlay);
    if (opts.oppPassed && iWin) { r.move = -1; r.reason = 'win-pass'; }
    r.dead = est; r.score = sc;
    return r;
  }
  function estimateDeadFromOwn(board, own) {
    const dead = [], seen = new Uint8Array(NN);
    for (let p = 0; p < NN; p++) {
      if (!board[p] || seen[p]) continue;
      const g = groupAt(board, p); let sum = 0;
      for (const s of g.stones) { seen[s] = 1; sum += own[s]; }
      if (sum / g.stones.length * (board[p] === BLACK ? 1 : -1) < -.35) dead.push(...g.stones);
    }
    return dead;
  }

  return { N, NN, KOMI, EMPTY, BLACK, WHITE, NEI, groupAt, tryPlay, legalMoves, score, keyOf, posKey, WIN_B, genmove, decide, estimateDead, estimateDeadFromOwn };
}
if (typeof module !== 'undefined') module.exports = { createGoEngine };
