/* ==========================================================================
   1142949 HW06 — 京都百鬼夜行：陰陽鎮魂錄
   File: js/minimax-ai.js
   100% Unbeatable Standard Tic-Tac-Toe Minimax (first line wins) + Draw-Steering
   + Step-by-Step Match Replay Recorder
   ========================================================================== */

(function () {
  "use strict";

  const HUMAN = 1; // 先手：神樂坂 蓮（5 印）
  const AI = -1;   // 後手：百鬼大妖（4 印，100% 不敗）
  const EMPTY = 0;

  const PALACE_NAMES = [
    "巽四宮（左上）",
    "離九宮（中上）",
    "坤二宮（右上）",
    "震三宮（左中）",
    "中宮五（正中）",
    "兌七宮（右中）",
    "艮八宮（左下）",
    "坎一宮（中下）",
    "乾六宮（右下）"
  ];

  const PALACE_SHORT = ["巽四", "離九", "坤二", "震三", "中宮", "兌七", "艮八", "坎一", "乾六"];

  const WIN_LINES = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6]
  ];

  const LINE_NAMES = [
    "上段橫脈（巽四—離九—坤二）",
    "中段橫脈（震三—中宮—兌七）",
    "下段橫脈（艮八—坎一—乾六）",
    "左翼縱脈（巽四—震三—艮八）",
    "中軸縱脈（離九—中宮—坎一）",
    "右翼縱脈（坤二—兌七—乾六）",
    "乾巽斜脈（巽四—中宮—乾六）",
    "坤艮斜脈（坤二—中宮—艮八）"
  ];

  /* --------------------------------------------------------------------------
     Safe LocalStorage Wrapper
     -------------------------------------------------------------------------- */
  const SafeStorage = {
    read(key, fallback) {
      try {
        const raw = window.localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (_) {
        return fallback;
      }
    },
    write(key, val) {
      try {
        window.localStorage.setItem(key, JSON.stringify(val));
      } catch (_) {
        /* Ignore private-browsing quota restriction */
      }
    }
  };

  /* --------------------------------------------------------------------------
     UnbeatableOnmyoAI — standard rules: first three-in-a-row wins immediately
     -------------------------------------------------------------------------- */
  function winningLines(board, player) {
    return WIN_LINES.flatMap((line, i) => line.every((cell) => board[cell] === player) ? [i] : []);
  }

  /* 規則（v17 起）：標準井字棋——誰先連成三子一線就立刻獲勝、遊戲結束；九格下滿都沒有連線就是和局。
     電腦策略「不敗＋引導和局」：
       1. 有一步就能連成一線（玩家沒擋）→ 立刻取勝。
       2. 否則只考慮 Minimax 證明「不會輸」的走法；
       3. 其中優先選「完美應對下會走到和局」的走法（不主動布雙殺陷阱），讓對局盡量下到第九手；
       4. 同分時：優先擋住玩家的兩子一線 → 製造自己的兩子一線（逼玩家擋）→ 中央、角、邊。 */
  const DRAW_STEERING = true;

  class UnbeatableOnmyoAI {
    constructor() {
      this.memo = new Map();
      this.lastNodes = 0;
      this.lastCacheHits = 0;
      this.lastElapsedMs = 0;
    }

    configureRule() { this.memo.clear(); }

    encodeState(board, turn) {
      let code = 0;
      for (let i = 0; i < 9; i++) code = code * 3 + (board[i] + 1);
      return code * 2 + (turn === HUMAN ? 1 : 0);
    }

    scorePlayerLines(board, player) {
      let pts = 0;
      for (let i = 0; i < 8; i++) {
        const [a, b, c] = WIN_LINES[i];
        if (board[a] === player && board[b] === player && board[c] === player) pts++;
      }
      return pts;
    }

    /** 對局結果：誰有連線誰勝（遊戲在第一條線出現時就結束）；都沒有則和局 */
    getFullBoardResult(board) {
      const humanPoints = this.scorePlayerLines(board, HUMAN);
      const aiPoints = this.scorePlayerLines(board, AI);
      const winner = aiPoints > 0 ? AI : humanPoints > 0 ? HUMAN : EMPTY;
      return { winner, humanPoints, aiPoints };
    }

    findImmediateThreats(board, player) {
      const threats = new Set();
      for (let i = 0; i < 8; i++) {
        const [a, b, c] = WIN_LINES[i];
        if (board[a] + board[b] + board[c] === player * 2) {
          if (board[a] === EMPTY) threats.add(a);
          if (board[b] === EMPTY) threats.add(b);
          if (board[c] === EMPTY) threats.add(c);
        }
      }
      return threats;
    }

    /** 回傳以電腦角度的分數：電腦勝 = 100 + 剩餘空格（越快越大）；玩家勝 = -(100 + 剩餘空格)；和局 = 0。
        trap = 玩家在此局面下「走錯就會輸」的比例（提示與評論用） */
    solve(board, turn, emptyCount) {
      const key = this.encodeState(board, turn);
      const hit = this.memo.get(key);
      if (hit) { this.lastCacheHits++; return hit; }
      this.lastNodes++;
      if (emptyCount === 0) { const r = { val: 0, trap: 0 }; this.memo.set(key, r); return r; }
      let best = turn === AI ? -9999 : 9999, sumTrap = 0, cnt = 0;
      for (let i = 0; i < 9; i++) {
        if (board[i] !== EMPTY) continue;
        board[i] = turn;
        let val, trap;
        if (this.scorePlayerLines(board, turn) > 0) {
          val = turn === AI ? 100 + emptyCount - 1 : -(100 + emptyCount - 1);
          trap = turn === AI ? 1 : -1;
        } else {
          const r = this.solve(board, -turn, emptyCount - 1);
          val = r.val; trap = r.val > 0 ? 1 : r.val < 0 ? -1 : 0;
        }
        board[i] = EMPTY;
        sumTrap += trap; cnt++;
        if (turn === AI ? val > best : val < best) best = val;
      }
      const r = { val: best, trap: sumTrap / cnt };
      this.memo.set(key, r);
      return r;
    }

    chooseBestMove(board) {
      const t0 = performance.now();
      this.lastNodes = 0;
      this.lastCacheHits = 0;
      const sim = Int8Array.from(board);
      let empty = 0;
      for (let i = 0; i < 9; i++) if (sim[i] === EMPTY) empty++;
      const humanThreats = this.findImmediateThreats(sim, HUMAN);
      const aiThreats = this.findImmediateThreats(sim, AI);
      const posWeight = [3, 1, 3, 1, 4, 1, 3, 1, 3];

      const cands = [];
      for (let i = 0; i < 9; i++) {
        if (sim[i] !== EMPTY) continue;
        sim[i] = AI;
        const wins = this.scorePlayerLines(sim, AI) > 0;
        const r = wins ? { val: 100 + empty - 1, trap: 1 } : this.solve(sim, HUMAN, empty - 1);
        const makesThreat = !wins && this.findImmediateThreats(sim, AI).size > 0;
        sim[i] = EMPTY;
        cands.push({ i, wins, val: r.val, trap: r.trap, makesThreat });
      }

      let pick;
      const winNow = cands.filter((c) => c.wins);
      if (winNow.length) {
        pick = winNow.sort((a, b) => posWeight[b.i] - posWeight[a.i])[0];
      } else {
        const safe = cands.filter((c) => c.val >= 0);
        const pool = safe.length ? safe : cands;   // 理論上一定有不敗走法（安全網）
        const draws = pool.filter((c) => c.val === 0);
        // 沒有和局走法時（玩家先前失誤、電腦已穩贏），選「最晚才分出勝負」的走法，讓特效多演幾手
        const slowest = Math.min(...pool.map((c) => c.val));
        const chosen = DRAW_STEERING && draws.length ? draws : pool.filter((c) => c.val === slowest);
        const score = (c) => (humanThreats.has(c.i) ? 1000 : 0) - (c.makesThreat ? 100 : 0) - c.trap * 10 + posWeight[c.i];
        pick = chosen.slice().sort((a, b) => score(b) - score(a) || a.i - b.i)[0];
      }

      this.lastElapsedMs = Math.max(0.1, performance.now() - t0);
      const trapPct = Math.max(0, Math.min(100, Math.round(pick.trap * 100)));
      return {
        move: pick.i,
        evalScore: pick.val,
        trapPct,
        nodes: this.lastNodes,
        cacheHits: this.lastCacheHits,
        totalStates: this.memo.size,
        elapsedMs: this.lastElapsedMs,
        isCounter: humanThreats.has(pick.i),
        isCompletingOwnLine: pick.wins || aiThreats.has(pick.i),
        isWinningMove: pick.wins,
        commentary: this.buildTacticalCommentary(pick.i, pick.wins, humanThreats.has(pick.i))
      };
    }

    buildTacticalCommentary(moveIdx, wins, isCounter) {
      const palace = PALACE_NAMES[moveIdx] || "九宮要衝";
      if (wins) return `AI 強襲【${palace}】：三子連成一線，勝負已定！`;
      if (isCounter) return `AI 落雷反制【${palace}】：擋住陰陽師的兩子一線。`;
      return `AI 鎮印【${palace}】：守住不敗之局，把對局引向第九手。`;
    }

    /** 提示用：玩家下在每一格後，電腦完美應對的結果（val > 0 = 這步會輸） */
    evaluateHumanOptions(board) {
      const sim = Int8Array.from(board);
      let empty = 0;
      for (let i = 0; i < 9; i++) if (sim[i] === EMPTY) empty++;
      const out = new Array(9).fill(null);
      for (let i = 0; i < 9; i++) {
        if (sim[i] !== EMPTY) continue;
        sim[i] = HUMAN;
        out[i] = this.scorePlayerLines(sim, HUMAN) > 0 ? { val: -100, trap: -1 } : this.solve(sim, AI, empty - 1);
        sim[i] = EMPTY;
      }
      return out;
    }
  }

  /* --------------------------------------------------------------------------
     ReplayArchive — Saves Last 12 Full 9-Move Games for Step-by-Step Review
     -------------------------------------------------------------------------- */
  class ReplayArchive {
    constructor() {
      this.storageKey = "hw06_1142949_replays_v2";
      this.records = SafeStorage.read(this.storageKey, []);
    }

    addMatchRecord(record) {
      this.records.unshift(record);
      if (this.records.length > 12) {
        this.records.length = 12;
      }
      SafeStorage.write(this.storageKey, this.records);
    }

    getAll() {
      return this.records;
    }
  }

  window.HW06_AI = {
    HUMAN,
    AI,
    EMPTY,
    PALACE_NAMES,
    PALACE_SHORT,
    WIN_LINES,
    winningLines,
    LINE_NAMES,
    SafeStorage,
    UnbeatableOnmyoAI,
    ReplayArchive
  };
})();
