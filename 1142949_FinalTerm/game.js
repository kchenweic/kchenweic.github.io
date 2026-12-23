// ============================================================
//  遊戲流程：標題 → 開場劇情（三句）→ 棋盤進場（出現→轉一圈→放大）→ 倒數 → 對局
//  → 雙方虛著 → 確認死子 → 計分（提燈）→ 河畔結算（最後一發大花火）
// ============================================================
const $ = id => document.getElementById(id);
const opp = c => 3 - c;
const NAME = { 1: '夏音', 2: '燈真' };
const AI_MS = 2000;   // 電腦每手思考 2 秒（越久越強）；在玩家落子動畫播放時就先開始想，實際等待約 2 秒
let gameId = 0;

// ---------- 電腦思考：Web Worker（不卡畫面）＋戰術補強；不支援時在主執行緒算 ----------
let worker = null, reqId = 0;
const pending = new Map();
function makeWorker() {
  try {
    const src = `${createGoEngine.toString()}\n${chooseWhite.toString()}
const E = createGoEngine();
onmessage = e => { const d = e.data; let r;
  try {
    if (d.type === 'decide') {
      const b = Uint8Array.from(d.board);
      r = E.decide(b, d.toPlay, d.opts);
      // 實測：直接用搜尋的結果比用戰術補強（chooseWhite）改過的更強，所以不再覆蓋搜尋的選擇
    } else r = E.estimateDead(Uint8Array.from(d.board), d.toPlay, d.ms);
  } catch (err) { r = { error: String(err), move: -1, dead: [] }; }
  postMessage({ id: d.id, r }); };`;
    worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    worker.onmessage = e => { const f = pending.get(e.data.id); if (f) { pending.delete(e.data.id); f(e.data.r); } };
    worker.onerror = () => { worker = null; for (const [id, f] of pending) { pending.delete(id); f(null); } };
  } catch (e) { worker = null; }
}
makeWorker();
function ask(msg) {
  return new Promise(res => {
    if (worker) { const id = ++reqId; pending.set(id, res); worker.postMessage(Object.assign({ id }, msg)); return; }
    setTimeout(() => {
      const b = Uint8Array.from(msg.board);
      if (msg.type === 'decide') { const r = E.decide(b, msg.toPlay, Object.assign({}, msg.opts, { ms: AI_MS }));  res(r); }
      else res(E.estimateDead(b, msg.toPlay, msg.ms));
    }, 30);
  });
}
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---------- 台詞 ----------
const LINES = {
  b: { move: ['這一手，要放得漂漂亮亮！', '燈籠在幫我加油呢。', '看我的！'], cap: ['抓到了！放花火！', '這些我收下囉！', '好耶，炸開吧！'], hurt: ['啊……被吃掉了！', '可惡，大意了！'], atari: ['叫吃！快逃吧～', '只剩一口氣囉！'], pass: ['這一手，我先看著。'] },
  w: { move: ['呵呵，這裡歸我了。', '狐狸的棋路，妳猜得到嗎？', '祭典才剛開始喔。'], cap: ['妳的花火，我替妳放掉了。', '櫻花火送給妳。', '這幾顆，我收走了。'], hurt: ['哎呀，被妳點燃了。', '嗯……妳變強了呢。'], atari: ['小心，妳的棋快沒氣了。', '叫吃喔～'], pass: ['這一手，我不下了。', '我覺得已經可以了。'], think: ['讓我想想……', '嗯……', '這一手呢……'] },
};
const pickLine = a => a[(rand() * a.length) | 0];
function say(who, str, voice = true, force = false) {
  const el = $(who === 'b' ? 'bubbleB' : 'bubbleW'); el.textContent = str; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 3200);
  speak(who, Math.min(2400, str.length * 160));
  if (voice && (S.mode !== 'pvp' || force)) Voice.say(who, str, force);
}

// ---------- 介面 ----------
function updateUI() {
  const tp = S.toPlay; let info = '';
  if (S.phase === 'play') info = S.aiThinking ? '燈真思考中…' : `第 ${S.moveNo + 1} 手　${NAME[tp]}（${tp === BLACK ? '黑' : '白'}）落子`;
  else if (S.phase === 'scoring') info = '確認死子：點棋串可切換死活';
  else if (S.phase === 'scorefx') info = '計分中…';
  else if (S.phase === 'end') info = '對局結束';
  else info = '準備中';
  $('turnInfo').textContent = info;
  const myTurn = S.phase === 'play' && isHuman(tp) && !S.busy && !S.demoRun;
  $('btnDemo').hidden = !(S.phase === 'play' && S.moveNo === 0 && S.toPlay === BLACK && !S.busy && !S.demoRun && !S.aiThinking);
  $('btnPass').disabled = !myTurn; $('btnPass').classList.toggle('hint', !!myTurn && S.passes === 1); $('btnResign').disabled = !(S.phase === 'play' && !S.busy && !S.demoRun && (S.mode === 'pvp' || tp === BLACK));
}
const capShown = { 1: 0, 2: 0 };
function updateCaps() { $('capB').textContent = capShown[1]; $('capW').textContent = capShown[2]; }
function bumpCap(color, n) {
  capShown[color] += n; updateCaps();
  const el = $(color === BLACK ? 'capB' : 'capW'); el.animate([{ transform: 'scale(2.2)', color: '#fff' }, { transform: 'scale(1)' }], { duration: 420 });
}
function refreshAtari() {
  S.atari = new Set(); const seen = new Uint8Array(81);
  for (let p = 0; p < 81; p++) {
    if (!S.board[p] || seen[p]) continue;
    const g = E.groupAt(S.board, p); for (const s of g.stones) seen[s] = 1;
    if (g.libs.size === 1) for (const s of g.stones) S.atari.add(s);
  }
}
let toast = null;
function showToast(str, p) { toast = { str, p, t0: clock() }; }
function drawToast(t) {
  if (!toast) return; const e = (t - toast.t0) / 1300; if (e >= 1) { toast = null; return; }
  const q = toast.p >= 0 ? PP(toast.p, 30 + e * 30) : { x: W / 2, y: H * .5 };
  ctx.globalAlpha = e > .7 ? (1 - e) / .3 : 1; text(toast.str, q.x, q.y - 30, 22, '#ffb0c0'); ctx.globalAlpha = 1;
}

// ---------- 落子 ----------
const REASON = { occupied: '此點已有棋子', suicide: '禁著點：下在這裡會讓自己的棋沒有氣', superko: '禁止全局同形', ko: '打劫：這一手不能立即回提' };
const reasonOf = (r, p) => r.reason === 'superko' && p === S.ko ? REASON.ko : REASON[r.reason];
let capMilestone = { 1: 0, 2: 0 };
function randAxis() { const a = rand() * Math.PI * 2; return [Math.cos(a), Math.sin(a), 0]; }
async function playMove(p, color) {
  const r = E.tryPlay(S.board, p, color, S.history);
  if (!r.ok) { SFX.illegal(); showToast(reasonOf(r, p), p); return false; }   // 非法點擊：擋下並顯示原因，盤面、手數、回合都不變
  const gid = gameId, who = color === BLACK ? 'b' : 'w', other = color === BLACK ? 'w' : 'b';
  S.busy = true; updateUI();
  const prevAtari = new Set(S.atari);
  const cap = r.captured;
  S.pendCap = cap.length ? { stones: cap, color: opp(color) } : null;
  const pk = E.posKey(r.board, opp(color)); S.board = r.board; S.history.add(pk); S.keys.push(pk);
  S.passes = 0; S.moveNo++; S.ko = -1; S.koShow = -1;
  setPose(who, 'play', 1300);
  prefetchAI(color, cap, p);
  // 1) 落子召喚（8 種輪流）＋從空中翻轉落下
  S.anim.set(p, { kind: 'drop', t0: clock(), dur: DROP_MS, h: 240, axis: randAxis(), spins: 3 });
  SFX.whoosh();
  await wait(DROP_MS * LAND_AT); if (gid !== gameId) return true;
  // 2) 落地：衝擊波＋火花＋家紋蓋印＋鏡頭震一下
  SFX.land(color); const cols = sideCols(color), q = PP(p, STONE_T);
  shockwave(p, cols[1].join(','), 1); stampFx(p, color); if (!S.demoRun) startMoveFx(p, color);   // 規則示範時不放大型落子奧義，讓規則看得清楚
  sparks(q.x, q.y, 26, cols[1], 4.5, { flat: .5 });
  FX.shake = Math.max(FX.shake, 8); FX.punch = .035; FX.kick = Math.max(FX.kick, .03);
  S.lastMove = p; S.pendCap = null;
  // 打劫：只提一子、自己這顆單獨且只剩一口氣、那口氣就是剛提的位置
  if (cap.length === 1) { const g = E.groupAt(S.board, p); if (g.stones.length === 1 && g.libs.size === 1 && g.libs.has(cap[0])) { S.ko = cap[0]; S.koShow = cap[0]; eventTimeStop(cap[0]); } }
  let extra = 950;   // 讓這一手的落子奧義大致播完
  // 3) 提子：被吃的子升空炸成花火
  if (cap.length) {
    S.captures[color] += cap.length;
    const total = launchCaptured(cap, opp(color), color);
    setTimeout(() => { if (gid === gameId) bumpCap(color, cap.length); }, total);
    say(who, pickLine(LINES[who].cap)); setPose(who, 'smile', 2200);
    setTimeout(() => { if (gid === gameId) { say(other, pickLine(LINES[other].hurt), false); CH[other].hit = clock() + 400; } }, 900);
    extra = total + 500;
    const n = cap.length, ms = Math.floor(S.captures[color] / 5);
    if (!S.demoRun && (n >= 3 || ms > capMilestone[color])) {
      const clash = n >= 5;
      capMilestone[color] = Math.max(capMilestone[color], ms);
      await wait(total + 300); if (gid !== gameId) return true;
      extra = startBig(color, clash ? 'clash' : null) + 100;
    }
  } else if (rand() < .22) say(who, pickLine(LINES[who].move), S.mode !== 'pvp' && rand() < .5);
  refreshAtari();
  let newAtari = -1; for (const s of S.atari) if (S.board[s] === opp(color) && !prevAtari.has(s)) { newAtari = s; break; }
  if (newAtari >= 0) { eventDanger(newAtari); if (!cap.length) say(who, pickLine(LINES[who].atari)); }
  S.est = estimate();
  // 形勢逆轉（領先的人換了）、祭典高潮（剩 10 個空點）
  const lead = S.est.diff > 2 ? WHITE : S.est.diff < -2 ? BLACK : 0;
  if (lead && S.leader && lead !== S.leader && S.moveNo > 10 && !FX.cutin && !S.demoRun) { eventReversal(lead); extra = Math.max(extra, 1500); }
  if (lead) S.leader = lead;
  let empt = 0; for (let i = 0; i < 81; i++) if (!S.board[i]) empt++;
  if (empt <= 10 && !FX.climax && !S.demoRun) { eventClimax(); extra = Math.max(extra, 900); }
  S.toPlay = opp(color);
  if (autoBoard && !S.demoRun && S.moveNo % 10 === 5 && S.phase === 'play') { setTimeout(() => { if (gid === gameId) changeBoard(); }, MV_MS); extra = Math.max(extra, MV_MS + 1400); }
  if (extra < 1000) { if (S.moveNo % 6 === 0 && S.phase === 'play' && !S.demoRun) { await wait(MV_MS - 150); if (gid !== gameId) return true; extra = startBig(color) + 100; } }   // 每 6 手一次大奧義（雙方輪流）
  await wait(Math.max(DROP_MS * (1 - LAND_AT) + 120, Math.min(extra, BIG_MS + 200))); if (gid !== gameId) return true;
  S.busy = false; nextTurn();
  return true;
}
function estimate() { // 快速形勢：每個空點看 3 格內的影響力
  const b = S.board; let black = 0, white = 0;
  for (let p = 0; p < 81; p++) {
    if (b[p] === BLACK) { black++; continue; } if (b[p] === WHITE) { white++; continue; }
    let s = 0; const x = p % 9, y = (p / 9) | 0;
    for (let q = 0; q < 81; q++) { if (!b[q]) continue; const d = Math.abs(q % 9 - x) + Math.abs(((q / 9) | 0) - y); if (d <= 3) s += (b[q] === BLACK ? 1 : -1) * (4 - d); }
    if (s >= 2) black++; else if (s <= -2) white++;
  }
  const sh = 81 - black - white, bk = black + sh / 2;   // 還沒歸屬的點暫時各算一半
  return { black: bk, white: 81 - bk, diff: WIN_B - .5 - bk };
}
function doPass(color) {
  if (S.phase !== 'play') return;
  S.passes++; S.ko = -1; S.koShow = -1; S.moveNo++;
  startPassFx(color); const who = color === BLACK ? 'b' : 'w'; say(who, pickLine(LINES[who].pass));
  S.toPlay = opp(color); S.busy = true; updateUI();
  if (S.passes >= 2) { setTimeout(() => enterScoring(), 1400); return; }
  setTimeout(() => { S.busy = false; nextTurn(); }, 1000);
}
function nextTurn() { updateUI(); if (S.phase === 'play' && !isHuman(S.toPlay)) aiMove(); }
// 玩家一落子就先讓電腦開始想（跟動畫同時進行）
let aiPre = null;
function prefetchAI(color, cap, p) {
  aiPre = null;
  if (S.phase !== 'play' || isHuman(opp(color))) return;
  let ko = -1;
  if (cap.length === 1) { const g = E.groupAt(S.board, p); if (g.stones.length === 1 && g.libs.size === 1 && g.libs.has(cap[0])) ko = cap[0]; }
  aiPre = { key: E.keyOf(S.board), gid: gameId, promise: ask({ type: 'decide', board: Array.from(S.board), toPlay: opp(color), opts: { ms: AI_MS, history: S.keys.slice(), ko, oppPassed: false } }) };
}
async function aiMove() {
  const gid = gameId, t0 = clock();
  S.aiThinking = true; updateUI(); setPose('w', 'idle', 0);
  if (rand() < .2) say('w', pickLine(LINES.w.think), false);
  const pre = aiPre && aiPre.gid === gameId && aiPre.key === E.keyOf(S.board) && S.passes === 0 ? aiPre.promise : null; aiPre = null;
  const r = await (pre || ask({ type: 'decide', board: Array.from(S.board), toPlay: S.toPlay, opts: { ms: AI_MS, history: S.keys, ko: S.ko, oppPassed: S.passes > 0 } }));
  const left = 350 - (clock() - t0); if (left > 0) await wait(left);
  if (gid !== gameId || S.phase !== 'play') return;
  S.aiThinking = false;
  if (!r || r.error || r.move < 0) doPass(S.toPlay);
  else if (!(await playMove(r.move, S.toPlay))) doPass(S.toPlay);
}
function onGesture() { SFX.init(); SFX.resume(); BGM.resumeOnGesture(); }
function onBoardClick(p) {
  if (S.demoRun) return;   // 規則示範自動進行中，不接受點擊
  if (S.phase === 'scoring') { if (p >= 0 && S.board[p]) { const g = E.groupAt(S.board, p), on = !S.dead.has(p); for (const s of g.stones) on ? S.dead.add(s) : S.dead.delete(s); SFX.hover(); } return; }
  if (S.phase !== 'play' || S.busy || !isHuman(S.toPlay) || p < 0) return;
  playMove(p, S.toPlay);
}

// ---------- 終局 ----------
async function enterScoring() {
  const gid = gameId;
  S.phase = 'scoring'; S.busy = false; updateUI();
  banner('雙方虛著', [255, 230, 180], 1500, 60, '請確認死子');
  const r = await ask({ type: 'dead', board: Array.from(S.board), toPlay: S.toPlay, ms: 1500 });
  if (gid !== gameId || S.phase !== 'scoring') return;
  S.dead = new Set(r && r.dead ? r.dead : []);
  $('scorePanel').hidden = false;
}
// 死活有爭議：回到原盤面，清掉死子標記與連續虛著，由「主張那塊是死棋」的一方先下（棋協第 21 條第 4 款）
function resumePlay(first) {
  $('scorePanel').hidden = true; S.dead = new Set(); S.passes = 0; S.phase = 'play'; S.ko = -1; S.koShow = -1;
  S.toPlay = first === WHITE ? WHITE : BLACK;
  banner('死活有爭議・繼續對局', [200, 230, 255], 1400, 56, `由主張死棋的${NAME[S.toPlay]}先下`); nextTurn();
}
function confirmScore() {
  $('scorePanel').hidden = true;
  const res = E.score(S.board, [...S.dead]);
  S.phase = 'scorefx'; updateUI();
  for (const p of S.dead) S.hidden.add(p);
  startScoreFx(res); SFX.sparkle();
  const gid = gameId; setTimeout(() => { if (gid === gameId) showJudge(res, null); }, SC.DONE);
}
function resign(color) {
  if (S.phase !== 'play' || S.busy) return;
  confirmBox('認輸', `${NAME[color]}確定要認輸嗎？`, () => { S.phase = 'end'; showJudge(null, color); });
}
function showJudge(res, resignedBy) {
  S.phase = 'end'; FX.score = null; updateUI();
  let winner, sub, lines = [];
  if (resignedBy) { winner = opp(resignedBy); sub = `${NAME[resignedBy]}認輸　${NAME[winner]}中盤勝`; }
  else {
    winner = res.winner; const f = v => (v % 1 ? v.toFixed(1) : String(v));
    sub = `黑 ${f(res.black)} 子　：　白 ${f(res.white)} 子　→　` + (winner === BLACK ? `黑達 ${WIN_B} 子，${NAME[BLACK]}勝` : `黑未達 ${WIN_B} 子，${NAME[WHITE]}勝`);
    lines = [`夏音：活棋 ${res.blackStones}＋圍地 ${res.blackTerr}${res.shared ? `＋共用 ${f(res.shared / 2)}` : ''}　｜　燈真：活棋 ${res.whiteStones}＋圍地 ${res.whiteTerr}${res.shared ? `＋共用 ${f(res.shared / 2)}` : ''}`, `數子法（中華民國圍棋協會規則）：黑方 ${WIN_B} 子以上勝，未達則白勝`, '活棋＋自己圍住的空點各 1 子；雙方共用的空點各得一半；提子與死子不另外計分'];
  }
  const title = winner === BLACK ? '夏音獲勝・最後一發大花火點燃！' : '燈真獲勝・大花火由狐面點燃';
  startJudge({ winner, title, sub, lines, res: resignedBy ? null : res });
  $('hud').classList.add('dim');
  if (winner === BLACK) { SFX.win(); setTimeout(() => say('w', '妳贏了，夏音。去吧，讓大家看看妳的花火。', true, true), 1800); }
  else { SFX.lose(); setTimeout(() => say('w', '今年的大花火，由我來點。明年夏天，再來找我吧。', true, true), 1800); }
  BGM.duck(.4);
  setTimeout(() => { if (S.phase === 'end') $('endBtns').hidden = false; }, 2600);
}

// ---------- 開新局 ----------
function resetGame() {
  gameId++;
  const empty = new Uint8Array(81);
  demoHint = null; if (typeof hideCapEl === 'function') hideCapEl();
  Object.assign(S, { demoRun: false, board: empty, toPlay: BLACK, history: new Set([E.posKey(empty, BLACK)]), keys: [E.posKey(empty, BLACK)], captures: { 1: 0, 2: 0 }, passes: 0, lastMove: -1, ko: -1, koShow: -1, moveNo: 0, dead: new Set(), busy: false, aiThinking: false, atari: new Set(), est: null, anim: new Map(), hidden: new Set(), ghosts: [], pendCap: null });
  capShown[1] = capShown[2] = 0; capMilestone = { 1: 0, 2: 0 }; updateCaps();
  Object.assign(FX, { parts: [], shells: [], rings: [], banners: [], pops: [], stamps: [], cutin: null, pass: null, count: null, score: null, judge: null, flash: 0, shake: 0, punch: 0, summons: [], events: [], climax: 0, spin: null, big: null, impact: null, kick: 0, crack: null, shards: null, mv: null, sp: [], desat: 0, tint: null, blur: 0, bloomBoost: 0 });
  S.leader = 0; BGM.setRate(1); cam.yawExtra = 0; cam.pitchExtra = 0;
  resetView(); cam.introYaw = 0; cam.introZoom = 1; cam.introRise = 0;
  $('scorePanel').hidden = true; $('endBtns').hidden = true; $('hud').classList.remove('dim');
  bgScene = 'shrine'; bgDirty = true;
  setPose('b', 'idle', 0); setPose('w', 'idle', 0);
}
// 棋盤進場：出現（光點聚集）→ 轉一圈 360° → 彈跳放大
const INTRO = { APPEAR: 700, SPIN: 1300, GROW: 700 }; INTRO.END = INTRO.APPEAR + INTRO.SPIN + INTRO.GROW + 100;
let intro = null;
function startIntro() {
  S.phase = 'intro'; intro = { t0: clock() }; updateUI(); SFX.whoosh();
  $('hud').classList.remove('hide');
  for (let k = 0; k < 5; k++) shell(W * (.1 + k * .2), H + 10, W * (.1 + k * .2), H * (.1 + rand() * .15), 1.2, pickc(PALETTES), pickc(['peony', 'chrys']), 200 + k * 140);
  const gid = gameId;
  setTimeout(() => { if (gid !== gameId) return; S.phase = 'count'; intro = null; cam.introYaw = 0; cam.introZoom = 1; cam.introRise = 0; FX.count = { t0: clock(), last: -1 }; }, INTRO.END);
  setTimeout(() => { if (gid !== gameId) return; S.phase = 'play'; perf.t0 = clock(); perf.n = 0; perf.sum = 0; $('turnInfo').classList.add('flash'); nextTurn(); showToast('拖曳可 360° 環繞棋盤、滾輪放大', -1); }, INTRO.END + COUNT_MS);
}
function introCam(t) {
  if (!intro) return 1;
  const e = t - intro.t0;
  const ap = clamp(e / INTRO.APPEAR, 0, 1), sp = clamp((e - INTRO.APPEAR) / INTRO.SPIN, 0, 1), gr = clamp((e - INTRO.APPEAR - INTRO.SPIN) / INTRO.GROW, 0, 1);
  cam.introYaw = -360 * easeInOut(sp) + 360 * (sp >= 1 ? 1 : 0) * 0;
  if (sp >= 1) cam.introYaw = 0;
  cam.introZoom = .45 + .1 * easeOut3(ap) + .45 * easeOutBack(gr);
  cam.introRise = (1 - easeOut3(ap)) * H * .3;
  if (sp > 0 && !intro.spun) { intro.spun = true; SFX.whoosh(); }
  if (gr > 0 && !intro.grown) { intro.grown = true; SFX.taiko(1.3); FX.shake = 12; }
  return ap;
}
function newGame(mode, withStory) {
  S.mode = mode; resetGame();
  if (withStory) startStory(); else startIntro();
}

// ---------- 開場劇情：三個場景、三句對白（自動接下一句；點一下加快；沒有略過鈕） ----------
const STORY = [
  { bg: 'festival_clean', who: 'w', name: '燈真', line: '夏音，今年最後一發花火，誰贏了這盤棋，誰就來點。敢不敢？', l: 'idle', r: 'talk' },
  { bg: 'goldfish', who: 'b', name: '夏音', line: '好啊！那你可要看仔細了，這次我先下！', l: 'talk', r: null },
  { bg: 'shrine', who: 'w', name: '燈真', line: '好。妳執黑，我執白。第一手，請吧。', l: 'smile', r: 'talk' },
];
let story = null;
function startStory() { S.phase = 'story'; $('hud').classList.add('hide'); $('story').hidden = false; story = { i: -1, sceneT: clock(), prevBg: null }; nextLine(); }
function nextLine() {
  if (!story) return;
  clearTimeout(story.timer); clearInterval(story.typer);
  story.i++;
  if (story.i >= STORY.length) { story = null; $('story').hidden = true; Voice.cancel(); bgScene = 'shrine'; bgDirty = true; startIntro(); return; }
  const sc = STORY[story.i], my = story;
  my.prevBg = story.i > 0 ? STORY[story.i - 1].bg : 'river'; my.sceneT = clock();
  SFX.taiko(.5);
  $('stName').textContent = sc.name; $('stName').className = sc.who === 'b' ? 'nb' : 'nw'; $('stText').textContent = '';
  my.full = sc.line; my.typing = true; let k = 0;
  my.typer = setInterval(() => { k++; $('stText').textContent = sc.line.slice(0, k); if (k >= sc.line.length) { clearInterval(my.typer); my.typing = false; } }, 50);
  speak(sc.who, sc.line.length * 150);
  const advance = () => { if (story === my) my.timer = setTimeout(nextLine, 350); };
  const spoke = Voice.say(sc.who, sc.line, true, advance);
  my.timer = setTimeout(nextLine, sc.line.length * 140 + (spoke ? 2600 : 1000));
}
function drawStory(t) {
  if (!story || story.i < 0) return;
  const sc = STORY[story.i], e = t - story.sceneT, k = clamp(e / 600, 0, 1);
  const cover = (im, a, z) => { if (!im || a <= 0) return; const s = Math.max(W / im.width, H / im.height) * z; ctx.globalAlpha = a; ctx.drawImage(im, (W - im.width * s) / 2, (H - im.height * s) / 2, im.width * s, im.height * s); ctx.globalAlpha = 1; };
  cover(IMG[story.prevBg], 1, 1.06);
  cover(IMG[sc.bg], easeInOut(k), 1.02 + e * .000012);
  // 人物（大立繪，說話的人稍微往前）
  for (const [who, pose] of [['b', sc.l], ['w', sc.r]]) {
    if (!pose) continue;
    const im = IMG[(who === 'b' ? 'kanon_' : 'toma_') + pose]; if (!im) continue;
    const speaking = sc.who === who, h = H * (speaking ? .95 : .88), w = h * im.width / im.height;
    const slide = (1 - easeOut3(k)) * 120 * (who === 'b' ? -1 : 1);
    const x = who === 'b' ? W * .04 + slide : W * .96 - w + slide, y = H - h + (speaking ? Math.abs(Math.sin(t * .018)) * 3 * (e < sc.line.length * 50 ? 1 : 0) : 0);
    ctx.globalAlpha = k * (speaking ? 1 : .85); ctx.drawImage(im, x, y, w, h); ctx.globalAlpha = 1;
  }
}
$('story').addEventListener('click', () => {
  onGesture(); if (!story) return;
  if (story.typing) { clearInterval(story.typer); story.typing = false; $('stText').textContent = story.full; }
  else { Voice.cancel(); nextLine(); }
});

// ---------- 對話框、按鈕 ----------
let dlgYes = null;
function confirmBox(title, msg, yes) { $('dlgTitle').textContent = title; $('dlgMsg').textContent = msg; dlgYes = yes; $('dialog').hidden = false; }
$('dlgYes').onclick = () => { $('dialog').hidden = true; const f = dlgYes; dlgYes = null; if (f) f(); };
$('dlgNo').onclick = () => { $('dialog').hidden = true; dlgYes = null; };
const midGame = () => ['play', 'scoring', 'intro', 'count', 'scorefx'].includes(S.phase) && S.moveNo > 0;
function askRestart() {
  if (S.phase === 'title' || S.phase === 'story') return;
  if (midGame()) confirmBox('重新開始', '對局還沒結束，確定要重新開始嗎？（這一局不會計分）', () => newGame(S.mode, false));
  else newGame(S.mode, false);
}
function exitGame() {
  const go = () => { if (typeof hideCapEl === 'function') hideCapEl(); hideScoreCard(); gameId++; S.phase = 'bye'; $('endBtns').hidden = true; $('bye').hidden = false; BGM.setMuted(true); Voice.cancel(); };
  if (midGame()) confirmBox('結束遊戲', '對局還沒結束，確定要離開嗎？', go); else go();
}
document.querySelectorAll('#title [data-mode]').forEach(b => b.addEventListener('click', () => {
  onGesture(); BGM.start(); SFX.sparkle(); $('title').hidden = true; newGame(b.dataset.mode, true);
}));
$('btnRules').onclick = () => { onGesture(); $('rules').hidden = false; };
$('btnRules2').onclick = () => { $('rules').hidden = false; };
$('rulesOk').onclick = () => { $('rules').hidden = true; };
$('btnPass').onclick = () => { if (S.phase === 'play' && !S.busy && isHuman(S.toPlay)) doPass(S.toPlay); };
$('btnResign').onclick = () => resign(S.mode === 'pvp' ? S.toPlay : BLACK);
$('btnConfirm').onclick = confirmScore;
$('btnResumeB').onclick = () => resumePlay(BLACK);
$('btnResumeW').onclick = () => resumePlay(WHITE);
$('btnRestart').onclick = askRestart;
$('btnExit').onclick = exitGame;
$('btnView').onclick = () => resetView();
$('btnShow').onclick = () => runShowcase();

$('btnTop').onclick = () => { cam.pitch = 14; cam.yaw = 0; };
$('endRestart').onclick = () => newGame(S.mode, false);
$('endExit').onclick = exitGame;
let muted = false;
$('btnSound').onclick = () => { muted = !muted; SFX.setMuted(muted); BGM.setMuted(muted); Voice.setMuted(muted); $('btnSound').textContent = muted ? '🔇' : '🔊'; };
$('vol').oninput = e => { const v = e.target.value / 100; SFX.setVolume(v); BGM.setVolume(v); };
$('fxSel').value = String(fxQ);
$('boardSel').value = boardStyle;
$('btnOrbit').onclick = () => { orbitMode = orbitMode === 'sway' ? '360' : orbitMode === '360' ? 'off' : 'sway'; $('btnOrbit').textContent = '環繞：' + { sway: '擺動', '360': '360°', off: '關' }[orbitMode]; };
$('chkAutoBoard').onchange = e => { autoBoard = e.target.checked; };
$('boardSel').onchange = e => { boardStyle = e.target.value; try { localStorage.setItem('ft3_board', boardStyle); } catch (er) { } boardVals = null; SPR.styleKey = null; };
$('fxSel').onchange = e => { fxQ = +e.target.value; fxUserSet = true; try { localStorage.setItem('ft3_fxq', fxQ); } catch (er) { } resize(); };
// 按過的按鈕立刻取消焦點（避免之後按空白鍵又按到同一顆）
document.addEventListener('click', e => { if (e.target.closest('button')) e.target.closest('button').blur(); }, true);
window.addEventListener('keydown', e => {
  if (e.key === 'Escape') { $('rules').hidden = true; $('dialog').hidden = true; return; }
  if (!$('dialog').hidden) { if (e.key === 'Enter') $('dlgYes').click(); return; }
  if (S.phase === 'story' && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); $('story').click(); return; }
  if ((e.key === ' ' || e.key === 'Enter') && S.phase === 'end' && !$('endBtns').hidden) { e.preventDefault(); newGame(S.mode, false); }
  if ((e.key === 'p' || e.key === 'P') && S.phase === 'play' && !S.busy && isHuman(S.toPlay)) doPass(S.toPlay);
});

// ---------- 懸停預覽 ----------
let hoverCache = { p: -2, n: -1, r: null };
function drawHover(t) {
  if (S.phase !== 'play' || S.busy || !isHuman(S.toPlay) || !mouse.inside || (drag && drag.moved)) { cv.style.cursor = 'default'; return; }
  const p = pickPoint(mouse.x, mouse.y); S.hover = p;
  if (p < 0) { cv.style.cursor = 'default'; return; }
  if (S.board[p]) { cv.style.cursor = 'default'; if ($('chkLib').checked) drawLiberties(p, t); return; }
  if (hoverCache.p !== p || hoverCache.n !== S.moveNo) { const r = E.tryPlay(S.board, p, S.toPlay, S.history); if (p !== hoverCache.p && r.ok) SFX.hover(); hoverCache = { p, n: S.moveNo, r }; }
  const r = hoverCache.r, [row, col] = RC(p);
  cv.style.cursor = r.ok ? 'pointer' : 'not-allowed';
  if (r.ok) {
    ctx.globalCompositeOperation = 'lighter'; const q = P(row, col, 1); glow(q.x, q.y, 34 * lastScale, S.toPlay === BLACK ? [255, 200, 110] : [255, 140, 190], .5 + .2 * Math.sin(t * .008)); ctx.globalCompositeOperation = 'source-over';
    drawStone3D(row, col, S.toPlay, REST, 6 + 4 * Math.sin(t * .006), 1, .55, { noShadow: true });
    if (r.captured.length) { const q2 = P(row, col, 60); text(`可提 ${r.captured.length} 子！`, q2.x, q2.y, Math.round(clamp(18 * lastScale, 15, 26)), '#ffe39a'); }
  } else {
    const q = P(row, col, 2), rr = 12 * lastScale;
    ctx.strokeStyle = '#ff4d70'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(q.x - rr, q.y - rr * cosB); ctx.lineTo(q.x + rr, q.y + rr * cosB); ctx.moveTo(q.x + rr, q.y - rr * cosB); ctx.lineTo(q.x - rr, q.y + rr * cosB); ctx.stroke();
    if (r.reason !== 'occupied') text(reasonOf(r, p), q.x, q.y - 32 * lastScale, Math.round(clamp(15 * lastScale, 13, 22)), '#ffb0c4');
  }
}


// ---------- 規則提示：重點直接標在棋盤上（短字），滑鼠移到那一格再顯示完整說明 ----------
let hintCache = { key: '', ill: [], cap: [], atari: [] };
let demoHint = null;   // 規則示範中展示「規則提示」：{ pt: 模擬滑鼠停的點 }
function ruleHintsOn() { return S.phase === 'play' && (!S.demoRun || !!demoHint) && $('chkHint').checked; }
function computeHints() {
  const key = S.board.join('') + '|' + S.toPlay + '|' + S.keys.length + '|' + S.ko;
  if (hintCache.key === key) return hintCache;
  const ill = [], cap = [], atari = [], seen = new Uint8Array(81);
  for (let p = 0; p < 81; p++) {
    if (S.board[p]) {
      if (seen[p]) continue; const g = E.groupAt(S.board, p); for (const s2 of g.stones) seen[s2] = 1;
      if (g.libs.size === 1) atari.push({ g, lib: [...g.libs][0], color: g.color });
      continue;
    }
    if (!isHuman(S.toPlay)) continue;
    const r = E.tryPlay(S.board, p, S.toPlay, S.history);
    if (!r.ok) ill.push({ p, r }); else if (r.captured.length) cap.push({ p, n: r.captured.length });
  }
  return hintCache = { key, ill, cap, atari };
}
const HINT_LONG = {
  suicide: '下在這裡自己的棋沒有氣，又提不到對方的子，所以不能下',
  ko: '對方剛提了一子，不能立刻提回；先在別處下一手（找劫材），下一回合才可以提',
  superko: '下了會讓整個棋盤回到以前出現過的樣子，所以不能下',
};
function drawRuleHints(t) {
  if (!ruleHintsOn()) return;
  const h = computeHints(), s = clamp(lastScale, .8, 1.8), k = .6 + .4 * Math.sin(t * .006);
  const fz = Math.round(clamp(18 * lastScale, 16, 28));
  // 1) 叫吃：整串只剩 1 口氣 → 在串的上方寫「叫吃」，最後那口氣畫紅色虛線圈
  for (const a of h.atari) {
    if (a.g.stones.some(p => S.anim.has(p))) continue;
    let bx = 0, by = 1e9; for (const p of a.g.stones) { const q = PP(p, STONE_T); if (q.y < by) { by = q.y; bx = q.x; } }
    text('叫吃・剩 1 氣', bx, by - 30 * s, fz, '#ff9ab0', { lw: 5, stroke: 'rgba(50,0,10,.9)' });
    const q = PP(a.lib, 2), r = 14 * s;
    ctx.save(); ctx.setLineDash([5 * s, 4 * s]); ctx.strokeStyle = `rgba(255,90,120,${k})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(q.x, q.y, r, r * cosB, 0, 0, 7); ctx.stroke(); ctx.restore();
  }
  // 2) 輪到玩家時：禁著點畫小 ✕＋「禁」，能提子的點畫金圈＋「提」
  for (const { p, r } of h.ill) {
    if (r.reason === 'ko' || p === S.hover) continue;   // 劫點另有「劫」字標記；滑鼠停著的點由懸停預覽顯示原因
    const q = PP(p, 2), rr = 8 * s;
    ctx.strokeStyle = `rgba(255,80,110,${.55 + .3 * k})`; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(q.x - rr, q.y - rr * cosB); ctx.lineTo(q.x + rr, q.y + rr * cosB); ctx.moveTo(q.x + rr, q.y - rr * cosB); ctx.lineTo(q.x - rr, q.y + rr * cosB); ctx.stroke();
    text('禁', q.x, q.y - 18 * s, fz, '#ffb0c4', { lw: 4, stroke: 'rgba(50,0,10,.9)' });
  }
  for (const { p, n } of h.cap) {
    const q = PP(p, 2), r = 12 * s;
    ctx.globalCompositeOperation = 'lighter'; glow(q.x, q.y, r * 1.8, [255, 210, 110], .45 * k); ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = `rgba(255,220,130,${.6 + .4 * k})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(q.x, q.y, r, r * cosB, 0, 0, 7); ctx.stroke();
    text(`提 ${n}`, q.x, q.y - 18 * s, fz, '#ffe39a', { lw: 4, stroke: 'rgba(40,25,0,.9)' });
  }
}
// 滑鼠停在某一格時的完整說明（字比較長，放在下方說明條）
function hintDetail(p) {
  if (!ruleHintsOn() || p < 0) return null;
  const h = computeHints();
  if (S.board[p]) {
    const a = h.atari.find(x => x.g.stones.includes(p)); if (!a) return null;
    const mine = isHuman(a.color) && S.mode !== 'pvp';
    return mine ? '叫吃：你的這串棋只剩紅圈這 1 口氣，對方下在那裡就會被提走（可以接上逃跑）'
                : '叫吃：對方這串棋只剩紅圈這 1 口氣，下在紅圈就能把整串提走';
  }
  const il = h.ill.find(x => x.p === p); if (il) return HINT_LONG[il.r.reason] || null;
  const c = h.cap.find(x => x.p === p); if (c) return `提子：下在這裡，對方沒有氣的 ${c.n} 子會被拿走`;
  if (h.atari.some(x => x.lib === p)) return '這裡是被叫吃那串棋的最後一口氣';
  return null;
}
function drawHintDetail() {
  if (!ruleHintsOn()) return;
  let pt;
  if (demoHint) pt = demoHint.pt; else { if (!mouse.inside || (drag && drag.moved)) return; pt = pickPoint(mouse.x, mouse.y); }
  const msg = hintDetail(pt); if (!msg) return;
  const fz = Math.round(clamp(W * .016, 14, 22)), w = Math.min(W * .9, msg.length * fz * 1.05 + 40), hh = fz * 2.1;
  const y = getBarTop ? getBarTop() - hh - 12 : H - 140;
  ctx.save(); ctx.fillStyle = 'rgba(20,8,26,.86)'; ctx.fillRect(W / 2 - w / 2, y, w, hh);
  ctx.strokeStyle = 'rgba(255,214,140,.85)'; ctx.lineWidth = 1.5; ctx.strokeRect(W / 2 - w / 2, y, w, hh);
  text(msg, W / 2, y + hh / 2, fz, '#ffffff', { font: UI, weight: 'normal' }); ctx.restore();
}

// ---------- 主迴圈 ----------
const perf = { t0: 0, n: 0, sum: 0, last: 0 };
function frame(t) {
  requestAnimationFrame(frame);
  const dt = perf.last ? t - perf.last : 16; perf.last = t; FDT = Math.max(.5, Math.min(8, dt / 16.7));
  if (S.phase === 'title' || S.phase === 'bye') return;
  // 自動降級：開局 4 秒內太卡就降一級（手動選過就不動）
  // 自動降級：對局中每 3 秒檢查一次，平均太卡就降一級特效（手動選過就不動）
  if (S.phase === 'play' && !fxUserSet && fxQ > 0 && dt < 500) { perf.n++; perf.sum += dt; if (t - perf.t0 > 3000) { if (perf.sum / perf.n > 34) { fxQ--; $('fxSel').value = String(fxQ);
$('boardSel').value = boardStyle;
$('btnOrbit').onclick = () => { orbitMode = orbitMode === 'sway' ? '360' : orbitMode === '360' ? 'off' : 'sway'; $('btnOrbit').textContent = '環繞：' + { sway: '擺動', '360': '360°', off: '關' }[orbitMode]; };
$('chkAutoBoard').onchange = e => { autoBoard = e.target.checked; };
$('boardSel').onchange = e => { boardStyle = e.target.value; try { localStorage.setItem('ft3_board', boardStyle); } catch (er) { } boardVals = null; SPR.styleKey = null; }; resize(); boardVals = null; } perf.n = 0; perf.sum = 0; perf.t0 = t; } }
  BGM.tick();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  updateBreath(t); updateOrbit(t, dt);
  cam.shakeX = (rand() - .5) * FX.shake; cam.shakeY = (rand() - .5) * FX.shake; FX.shake = decay(FX.shake, .86); if (FX.shake < .3) FX.shake = 0;
  FX.punch = 0; cam.zoomExtra = 0;   // 放大衝擊改由畫面後製 FX.kick 處理
  if (!bigCamera(t)) cutinCamera(t);
  camTrig();
  if (S.phase === 'story') { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); drawStory(t); stepParticles(t); return; }
  const ap = introCam(t); camTrig();
  drawBackground(t);
  if (!FX.judge || t - FX.judge.t0 < 800) {
    drawCharacters(t);
    ctx.globalAlpha = ap; drawBoard(t); ctx.globalAlpha = 1;
    if (ap >= 1) {
      drawBoardLive(t);
      drawRings(t);
      drawStones(t);
      if (S.pendCap) for (const p of S.pendCap.stones) { const [r, c] = RC(p); drawStone3D(r, c, S.pendCap.color, REST, 0, 1, 1); }
      drawScoreFx(t);
      drawAtari(t); drawLastMove(t); drawKoMark(t); drawRuleHints(t);
      if (S.phase === 'scoring') drawDeadMarks();
      drawHover(t); drawStamps(t); drawSummons(t);
      drawMoveFx(t);
    } else if (intro && fxQ > 0) { // 光點聚成棋盤
      ctx.globalCompositeOperation = 'lighter'; const c = P(4, 4, 0), e = 1 - ap;
      for (let i = 0; i < 36; i++) { const a = i / 36 * 7 + t * .004, rr = Math.hypot(W, H) * .5 * e + 10; glow(c.x + Math.cos(a) * rr, c.y + Math.sin(a) * rr * .6, 12, i % 2 ? [255, 200, 110] : [255, 140, 200], .9); }
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  drawJudge(t);
  drawBig(t);   // 大奧義在粒子下面一層，花火才不會被壓暗
  stepParticles(t); stepSp(); drawPassFx(t); drawEvents(t); drawCutin(t); if (FX.big) drawBigTitle(t); drawBanners(t); drawCountdown(t); drawHintDetail(); drawToast(t);
  drawFuse(t);
  FX.flash = Math.min(FX.flash, .6);
  drawCrack(t);
  if (FX.flash > .01) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(${FX.flashRGB},${Math.min(.28, FX.flash)})`; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over'; FX.flash = decay(Math.min(FX.flash, .4), .8); }
  drawShards(t); postFX(); drawImpact(t); postKick();
}

// ---------- 啟動 ----------
resize();
buildStoneSprites('A');
resetGame(); S.phase = 'title'; updateUI();
SFX.setVolume(.9); BGM.setVolume(.9);
requestAnimationFrame(frame);
window.__game = { S, FX, playMove, doPass, newGame, confirmScore, E, cam, startCutin, launchCaptured, startBig };
