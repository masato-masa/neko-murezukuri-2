import { maybeShowInterstitial } from '../../native/ads.ts';
import { createHintGate, hintBadgeValue } from '../shared/hint-quota.ts';
import { getLevel, nextLevelId, ALL_LEVELS } from '../../levels.ts';
import { RULE_NAME, SYMBOLS, checkGroup, freeFrom, hintFor, puzOf, strandedOf, tipFor, type Hint } from '../../logic.ts';
import { boardLayers, defsSvg } from '../draw.ts';
import { FACES, SCATTER, TYPE_FACE, URL_ART } from '../images.ts';
import { GROUP_COLORS, GROUP_LINES, MARK_COLORS, THEME } from '../theme.ts';
import { iconBack, iconGear, iconHelp, iconHint, iconReset, iconUndo } from '../icons.ts';
import { openHelpSheet, openSettingsSheet } from '../sheets.ts';
import { sfx } from '../sfx.ts';
import { Stroke, type Env } from '../touch.ts';
import type { Deps } from '../types.ts';


/** 画面の見出し用: 全ステージを通した番号（1 始まり） */
const stageNo = (id: string): number => ALL_LEVELS.findIndex((l) => l.id === id) + 1;
/** 難易度の肉球（にゃんどくと同じ 5 段）。100 面を 20 面ずつ 5 段に切る */
const bandOf = (id: string): number => Math.min(5, 1 + Math.floor((stageNo(id) - 1) / 20));
const pawSvg = (on: boolean): string =>
  `<svg class="paw" viewBox="0 0 24 24" aria-hidden="true"><g fill="${on ? '#B07A86' : '#E4DCD5'}"><ellipse cx="7.6" cy="7.2" rx="2.2" ry="2.9"/><ellipse cx="16.4" cy="7.2" rx="2.2" ry="2.9"/><ellipse cx="3.6" cy="12.6" rx="2" ry="2.5"/><ellipse cx="20.4" cy="12.6" rx="2" ry="2.5"/><path d="M12 11.6 c3.5 0 6.2 2.7 6.2 5.5 c0 2.2 -1.8 3.3 -3.7 3.3 c-1 0 -1.8 -0.4 -2.5 -0.4 s-1.5 0.4 -2.5 0.4 c-1.9 0 -3.7 -1.1 -3.7 -3.3 c0 -2.8 2.7 -5.5 6.2 -5.5 Z"/></g></svg>`;
const reduced = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const MAX_T = 62; // 1 マスの最大（px）
const MIN_T = 22;
const padFor = (avail: number, n: number): number => Math.max(6, Math.min(12, Math.round((avail / n) * 0.12)));
const SVGNS = 'http://www.w3.org/2000/svg';
const HINT = '#ff7a00';
const ser = (f: number[][]): string => f.map((g) => g.join('.')).join(',');
const parse = (s: string): number[][] => (s ? s.split(',').map((g) => g.split('.').map(Number)) : []);

/** ヒントは 1 ステージ 3 回まで無料。以降は広告（アプリ版のみ。Web 版は無制限）。 */
const hintGate = createHintGate('murezukuri2');

export function renderGame(root: HTMLElement, levelId: string, deps: Deps): () => void {
  const def = getLevel(levelId);
  if (!def) {
    deps.go({ screen: 'home' });
    return () => {};
  }
  const level = def;
  const { w, h, k } = level;
  const prevDef = ALL_LEVELS[ALL_LEVELS.findIndex((l) => l.id === level.id) - 1];
  const next = nextLevelId(level.id);
  const noMotion = reduced();
  const P = puzOf(level);
  const total = P.cats.length / k;
  const band = bandOf(level.id);

  // ---- 状態 ----
  let formed: number[][] = [];
  let colors: number[] = [];
  let sel: number[] = [];
  let undoStack: string[] = [];
  let stash: { cur: string; undo: string[] } | null = null;
  let cleared = false;
  let disposed = false;
  let hintsUsed = 0;
  let curHint: Hint | null = null;
  let hintStage = 1;
  let hintTimer = 0;
  let noteTimer = 0;
  let overlayTimer = 0;
  let t = 36;
  let gl = 6;
  let gt = 6;
  const theme = THEME;
  const DP = 'g';
  let fresh = new Set<number>();
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number): void => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!disposed) fn();
    }, ms);
    timers.add(id);
  };
  const ownerOf = (i: number): number => formed.findIndex((g) => g.includes(i));
  const colorFor = (cells: number[]): number => {
    const used = new Set<number>();
    formed.forEach((g, gi) => {
      if (g.some((a) => cells.some((b) => P.nb[a]!.includes(b)))) used.add(colors[gi]!);
    });
    const start = (formed.length * 3) % GROUP_COLORS.length;
    for (let q = 0; q < GROUP_COLORS.length; q++) {
      const c = (start + q) % GROUP_COLORS.length;
      if (!used.has(c)) return c;
    }
    return start;
  };
  const load = (g: number[][]): void => {
    formed = [];
    colors = [];
    const taken = new Set<number>();
    for (const grp of g) {
      if (grp.some((c) => !(c >= 0 && c < P.N) || taken.has(c)) || checkGroup(P, grp) !== 'ok') continue;
      const s = grp.slice().sort((a, b) => a - b);
      colors.push(colorFor(s));
      formed.push(s);
      for (const c of s) taken.add(c);
    }
  };
  const saved = deps.store.progress(level.id);
  if (saved) {
    load(parse(saved.s));
    hintsUsed = saved.h;
  }

  // ---- DOM ----
  const kinds = Array.from({ length: k }, (_, i) => `<span class="kd" aria-label="種類 ${i + 1}"><img src="${FACES[TYPE_FACE[i]!]}" alt="" draggable="false" /></span>`).join('<span class="kd-op">+</span>');
  root.innerHTML = `
    <div class="app game-screen">
      <header class="header">
        <div class="header-row">
          <div class="header-left"><button class="icon-btn back-btn" type="button" aria-label="戻る">${iconBack()}</button></div>
          <h1 class="title">ステージ ${stageNo(level.id)}</h1>
          <div class="header-actions">
            <button class="icon-btn help-btn" type="button" aria-label="遊びかた">${iconHelp()}</button>
            <button class="icon-btn settings-btn" type="button" aria-label="設定">${iconGear()}</button>
          </div>
        </div>
        <div class="status-bar"><span class="stat groups" aria-label="できた群れ"><span class="stat-label">群れ</span><span class="stat-num grp-now">0</span><span class="stat-label">/ ${total}</span></span><span class="stat" aria-label="難易度 ${band} / 5"><span class="stat-label">難易度</span><span class="difficulty-paws">${[1, 2, 3, 4, 5].map((i) => pawSvg(i <= band)).join('')}</span></span></div>
      </header>
      <div class="board-wrap"><div class="stage"><svg class="board" xmlns="${SVGNS}" role="img" aria-label="盤。猫をタップかなぞって選び、${k} しゅるいを 1 匹ずつつなぐと群れになる"></svg></div><p class="msg" aria-live="polite"></p>
      <footer class="dock">
        <div class="kinds" aria-label="${k} しゅるいを 1 匹ずつで群れ">${kinds}<span class="kd-op">=</span><span class="kd-res">群れ</span></div>
        <div class="footer tools">
          <button class="tool undo-btn" type="button" aria-label="一つ戻す" disabled>${iconUndo()}</button>
          <button class="tool retry-btn" type="button" aria-label="やり直し">${iconReset()}</button>
          <button class="tool hint-btn" type="button" aria-label="ヒント">${iconHint()}</button>
        </div>
      </footer></div>
      <p class="sr-only" aria-live="polite"></p>
      <div class="overlay game-message" hidden>
        <div class="sheet message-card">
          <div class="clear-cats" aria-hidden="true"></div>
          <p class="message-title">クリア！</p>
          <p class="message-sub"></p>
          <p class="message-sub message-rank"></p>
          <div class="message-buttons">
            <button class="sheet-btn next-btn" type="button">次へ</button>
            <button class="sheet-link home-link" type="button">ホームへ</button>
          </div>
        </div>
      </div>
    </div>`;
  const q = <T extends HTMLElement>(sel2: string): T => root.querySelector<T>(sel2)!;
  const wrap = q('.board-wrap');
  const stage = q('.stage');
  const board = root.querySelector<SVGSVGElement>('.board')!;
  const msgEl = q('.msg');
  const dockEl = q('.dock');
  const srEl = q('.sr-only');
  const undoBtn = q<HTMLButtonElement>('.undo-btn');
  const grpEl = q('.grp-now');
  const hintBtn = q<HTMLButtonElement>('.hint-btn');
  if (!next) q('.next-btn').setAttribute('hidden', '');

  const mk = (tag: string, attrs: Record<string, string | number>, parent?: Element): SVGElement => {
    const e = document.createElementNS(SVGNS, tag);
    for (const [a, v] of Object.entries(attrs)) e.setAttribute(a, String(v));
    parent?.appendChild(e);
    return e;
  };
  // レイヤー: 床・むれ → 猫 → 選んでいる 途中 → ヒント → 演出
  board.insertAdjacentHTML('afterbegin', defsSvg(DP));
  const gCell = mk('g', { class: 'l-cell', 'pointer-events': 'none' }, board);
  const gCat = mk('g', { class: 'l-cat', 'pointer-events': 'none' }, board);
  const gSel = mk('g', { class: 'l-sel', 'pointer-events': 'none' }, board);
  const gHint = mk('g', { class: 'l-hint', 'pointer-events': 'none' }, board);
  const gFx = mk('g', { class: 'l-fx', 'pointer-events': 'none' }, board);
  const ox = (i: number): number => gl + (i % w) * t;
  const oy = (i: number): number => gt + Math.floor(i / w) * t;

  // ---- 描く ----
  const drawBoard = (): void => {
    const free = freeFrom(P, formed);
    const L = boardLayers({
      w,
      h,
      t,
      gl,
      gt,
      type: P.type,
      formed: formed.map((cells, gi) => ({ cells, color: GROUP_COLORS[colors[gi]!]!, line: GROUP_LINES[colors[gi]!]! })),
      sel,
      stranded: strandedOf(P, free),
      fresh,
      theme,
      p: DP,
      motion: !noMotion,
    });
    gCell.innerHTML = L.cells;
    gCat.innerHTML = L.cats;
    gSel.innerHTML = L.sel;
    grpEl.textContent = String(formed.length);
  };
  const clearHint = (): void => {
    window.clearTimeout(hintTimer);
    curHint = null;
    delete hintBtn.dataset.stage;
    gHint.replaceChildren();
  };
  const ring = (i: number, role: string, dash: boolean, fill: boolean): void => {
    mk('rect', { x: ox(i) + 1.5, y: oy(i) + 1.5, width: t - 3, height: t - 3, rx: t * 0.22, fill: fill ? HINT : 'none', 'fill-opacity': fill ? 0.3 : 0, stroke: HINT, 'stroke-width': 2.8, 'stroke-dasharray': dash ? '6 4' : '0', class: 'hint-ring', 'data-role': role, 'data-cell': i }, gHint);
  };
  const drawHint = (): void => {
    gHint.replaceChildren();
    const hh = curHint;
    if (!hh || hh.kind === 'done') return;
    if (hh.kind === 'mistake') {
      for (const i of hh.cells) ring(i, 'hint-mistake', false, true);
      return;
    }
    if (hintStage < 2) {
      for (const i of hh.cells) ring(i, 'hint-why', true, false);
      return;
    }
    for (const i of hh.group) ring(i, 'hint-ans', false, true);
  };
  const layout = (): void => {
    const aw = wrap.clientWidth - 2;
    const ah = wrap.clientHeight - msgEl.offsetHeight - dockEl.offsetHeight - 16;
    const pad = padFor(Math.min(aw, ah), Math.max(w, h));
    t = Math.max(MIN_T, Math.min(MAX_T, Math.floor(Math.min((aw - pad * 2) / w, (ah - pad * 2) / h))));
    gl = pad;
    gt = pad;
    const W = gl * 2 + w * t;
    const H = gt * 2 + h * t;
    stage.style.width = `${W}px`;
    stage.style.height = `${H}px`;
    board.setAttribute('width', String(W));
    board.setAttribute('height', String(H));
    board.setAttribute('viewBox', `0 0 ${W} ${H}`);
    board.dataset.t = String(t);
    board.dataset.w = String(w);
    board.dataset.h = String(h);
    board.dataset.gx = String(gl);
    board.dataset.gy = String(gt);
    redraw();
  };
  const redraw = (): void => {
    drawBoard();
    drawHint();
  };

  // ---- 表示 ----
  // 盤面の下の一言（面の説明・手筋の案内）は出さない（2026-12-08 ユーザー指定）。ヒント・ルール違反の知らせだけ出す
  const baseMsg = (): string => '';
  const setMsg = (text: string, note = false, ms = 0): void => {
    window.clearTimeout(noteTimer);
    msgEl.textContent = text;
    msgEl.classList.toggle('note', note);
    if (ms) noteTimer = window.setTimeout(() => setMsg(baseMsg()), ms);
  };
  const refresh = (): void => {
    undoBtn.disabled = (undoStack.length === 0 && !stash) || cleared;
    redraw();
  };
  const persist = (): void => {
    if (cleared) return;
    if (formed.length === 0 && hintsUsed === 0) deps.store.dropSave(level.id);
    else deps.store.setProgress(level.id, { s: ser(formed), h: hintsUsed });
  };
  /** 猫の マスを ぷるっと ふるわせて 赤く ひからせる（だめな 選びかた） */
  const shake = (cells: number[]): void => {
    for (const i of cells) {
      gCat.querySelector(`[data-cell="${i}"] .pc`)?.classList.add('shake');
      if (!noMotion) mk('rect', { x: ox(i) + 1.5, y: oy(i) + 1.5, width: t - 3, height: t - 3, rx: t * 0.22, fill: '#e5484d', 'fill-opacity': 0.18, stroke: '#d9453c', 'stroke-width': 2.4, class: 'ng-pulse' }, gFx);
    }
    later(() => gFx.querySelectorAll('.ng-pulse').forEach((e) => e.remove()), 520);
  };
  const reject = (cells: number[], why: string): void => {
    sfx.wrong();
    shake(cells);
    setMsg(why, true, 2600);
  };

  // ---- クリア ----
  const win = (): void => {
    cleared = true;
    clearHint();
    sel = [];
    window.clearTimeout(noteTimer);
    setMsg('');
    deps.store.record(level.id, hintsUsed);
    hintGate.forget(level.id);
    refresh();
    board.classList.add('solved');
    stage.style.setProperty('--glow', theme.glow);
    root.classList.add('is-cleared');
    let c2 = 0;
    for (const grp of Array.from(gCell.querySelectorAll<SVGGElement>('.grp'))) {
      grp.classList.add('win');
      grp.style.setProperty('--wd', `${c2++ * 90 + 120}ms`);
    }
    later(() => sfx.clear(), noMotion ? 0 : 320);
    if (!noMotion) {
      for (let i = 0; i < 16; i++) {
        const sp = document.createElement('i');
        sp.className = 'spark';
        const ang = (i / 16) * Math.PI * 2 + Math.random() * 0.3;
        const dist = 70 + Math.random() * 100;
        sp.style.setProperty('--dx', `${Math.cos(ang) * dist}px`);
        sp.style.setProperty('--dy', `${Math.sin(ang) * dist - 20}px`);
        sp.style.setProperty('--sc', `${0.7 + Math.random() * 0.7}`);
        sp.style.setProperty('--rot', `${Math.round(Math.random() * 240 - 120)}deg`);
        sp.style.animationDelay = `${0.28 + Math.random() * 0.35}s`;
        sp.innerHTML = `<img src="${SCATTER[i % SCATTER.length]}" alt="" draggable="false" />`;
        stage.appendChild(sp);
      }
    }
    srEl.textContent = '群れが全部できたよ';
    overlayTimer = window.setTimeout(() => {
      if (disposed) return;
      q('.clear-cats').innerHTML = `<img class="cc-herd" src="${URL_ART.herdSleep}" alt="" draggable="false" />`;
      const no = stageNo(level.id);
      q('.message-sub').textContent = `ステージ ${no} 突破${hintsUsed ? ` · ヒント ${hintsUsed} 回` : ''}`;
      q('.message-rank').textContent = no % 10 === 0 ? `ねこ段 ${no / 10 + 1} にあがった！` : `ねこ段 ${Math.floor(no / 10) + 1} · 次の段まであと ${10 - (no % 10)} 面`;
      q('.game-message').hidden = false;
    }, noMotion ? 300 : 1400);
  };

  // ---- 選ぶ・つくる ----
  const snap = (): void => {
    undoStack.push(ser(formed));
    if (undoStack.length > 300) undoStack.shift();
    stash = null;
  };
  /** いま えらんでいる k 匹で むれを つくる */
  const confirm = (): void => {
    if (checkGroup(P, sel) !== 'ok') return;
    if (curHint) clearHint();
    snap();
    const cells = sel.slice().sort((a, b) => a - b);
    colors.push(colorFor(cells));
    formed.push(cells);
    sel = [];
    fresh = new Set([formed.length - 1]);
    refresh();
    persist();
    if (P.cats.every((c) => ownerOf(c) >= 0)) {
      sfx.done();
      win();
      return;
    }
    sfx.done();
    if (!noMotion) {
      const xs = cells.map((c) => ox(c) + t / 2);
      const ys = cells.map((c) => oy(c) + t / 2);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
      const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      const sz = t * 1.7;
      const im = mk('image', { href: URL_ART.herdSleep, x: cx - sz / 2, y: cy - sz * 0.45, width: sz, height: sz * 0.88, class: 'herd-pop' }, gFx);
      later(() => im.remove(), 900);
    }
    setMsg(baseMsg());
  };
  const dissolve = (gi: number): void => {
    if (curHint) clearHint();
    snap();
    formed.splice(gi, 1);
    colors.splice(gi, 1);
    fresh = new Set();
    sel = [];
    sfx.erase();
    refresh();
    persist();
    setMsg(baseMsg());
  };
  const adjSel = (i: number): boolean => P.nb[i]!.some((j) => sel.includes(j));
  const tapCell = (i: number): void => {
    const gi = ownerOf(i);
    if (gi >= 0) {
      dissolve(gi);
      return;
    }
    if (sel.includes(i)) {
      sel = sel.filter((c) => c !== i);
      // 抜いて つながりが 切れたら ぜんぶ はずす
      if (!connected(sel)) sel = [];
      sfx.back();
      redraw();
      return;
    }
    if (sel.length === 0) {
      sel = [i];
      sfx.place(1);
      redraw();
      return;
    }
    if (!adjSel(i)) {
      sel = [i]; // はなれた 猫なら はじめから
      sfx.place(1);
      redraw();
      return;
    }
    if (sel.some((c) => P.type[c] === P.type[i])) {
      reject([i], '同じしゅるいの猫は一緒になれないよ');
      return;
    }
    sel = [...sel, i];
    sfx.place(sel.length);
    redraw();
    if (sel.length === k) confirm();
  };
  const connected = (cs: number[]): boolean => {
    if (cs.length <= 1) return true;
    const seen = new Set<number>([cs[0]!]);
    const st = [cs[0]!];
    while (st.length) {
      const c = st.pop()!;
      for (const d of P.nb[c]!) if (cs.includes(d) && !seen.has(d)) {
        seen.add(d);
        st.push(d);
      }
    }
    return seen.size === cs.length;
  };

  // ---- ポインタ ----（判定は ui/touch.ts。測定は scripts/touch-sim.ts）
  let stroke: Stroke | null = null;
  let downId = -1;
  let drag = { began: false, dead: false };
  const env: Env = { t: 36, w, h, cat: (i) => P.type[i]! >= 0 };
  const dragVisit = (i: number): void => {
    if (drag.dead || cleared || ownerOf(i) >= 0) return;
    if (!drag.began) {
      drag.began = true;
      sel = [i];
      sfx.place(1);
      redraw();
      return;
    }
    const n2 = sel.length;
    if (n2 >= 2 && i === sel[n2 - 2]) {
      sel = sel.slice(0, n2 - 1);
      sfx.back();
      redraw();
      return;
    }
    if (sel.includes(i)) return;
    if (!adjSel(i)) {
      drag.dead = true;
      reject([i], 'つながっている猫をえらぼう');
      sel = [];
      redraw();
      return;
    }
    if (sel.some((c) => P.type[c] === P.type[i])) {
      drag.dead = true;
      reject([i], '同じしゅるいの猫は一緒になれないよ');
      sel = [];
      redraw();
      return;
    }
    sel = [...sel, i];
    sfx.place(sel.length);
    redraw();
    if (sel.length === k) {
      drag.dead = true;
      confirm();
    }
  };
  const local = (ev: PointerEvent): [number, number] => {
    const r = board.getBoundingClientRect();
    return [ev.clientX - r.left - gl, ev.clientY - r.top - gt];
  };
  const onDown = (ev: PointerEvent): void => {
    if (cleared || stroke || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    ev.preventDefault();
    env.t = t;
    const [x, y] = local(ev);
    stroke = new Stroke(env, x, y);
    drag = { began: false, dead: false };
    downId = ev.pointerId;
    try {
      board.setPointerCapture(ev.pointerId);
    } catch {
      /* 無視 */
    }
  };
  const onMove = (ev: PointerEvent): void => {
    const d = stroke;
    if (!d || ev.pointerId !== downId || cleared) return;
    const evs = typeof ev.getCoalescedEvents === 'function' ? ev.getCoalescedEvents() : [];
    for (const e2 of evs.length ? evs : [ev]) {
      const [x, y] = local(e2);
      for (const c of d.move(x, y)) dragVisit(c);
    }
  };
  const onUp = (ev: PointerEvent): void => {
    const d = stroke;
    if (!d || ev.pointerId !== downId) return;
    stroke = null;
    if (cleared) return;
    const [x, y] = local(ev);
    const r = d.up(x, y);
    for (const c of r.cells) dragVisit(c);
    if (r.result.kind === 'tap') {
      if (curHint && curHint.kind !== 'done') clearHint();
      tapCell(r.result.cell);
    } else if (r.result.kind === 'none' && sel.length && !drag.began) {
      /* 動いた だけ（猫の 外）→ 何もしない */
    }
  };
  const onCancel = (ev: PointerEvent): void => {
    if (stroke && ev.pointerId === downId) stroke = null;
  };

  const restore = (s2: string): void => {
    load(parse(s2));
    sel = [];
    fresh = new Set();
    refresh();
    persist();
    setMsg(baseMsg());
  };
  const undo = (): void => {
    if (cleared) return;
    clearHint();
    if (sel.length && !undoStack.length) {
      sel = [];
      redraw();
      sfx.erase();
      return;
    }
    if (undoStack.length) restore(undoStack.pop()!);
    else if (stash) {
      const sh = stash;
      undoStack = sh.undo;
      stash = null;
      restore(sh.cur);
    } else return;
    sfx.back();
  };
  const retry = (): void => {
    if (cleared) return;
    clearHint();
    if (formed.length === 0) {
      sel = [];
      redraw();
      sfx.erase();
      return;
    }
    stash = { cur: ser(formed), undo: undoStack };
    undoStack = [];
    sfx.back();
    restore('');
  };
  const armHint = (): void => {
    window.clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => {
      clearHint();
      setMsg(baseMsg());
    }, 12000);
  };
  // 1 段目 = 見る ところ。答えの むれは 言わない
  const lookText = (rule: number): string => {
    switch (rule) {
      case 1:
        return '入れる群れが一つだけの猫を見よう';
      case 2:
        return '残りの猫を種類ごとに数えてみよう';
      case 3:
        return 'この群れを作ると残される猫がいないか見よう';
      case 4:
        return 'この群れを作ったとして進めてみよう';
      default:
        return 'オレンジのところを見よう';
    }
  };
  const becauseText = (rule: number): string => {
    switch (rule) {
      case 1:
        return 'この猫が入れる群れはここだけ';
      case 2:
        return '他のむれだと種類の数がそろわない';
      case 3:
        return '他のむれだと猫が残される';
      case 4:
        return '他のむれだと行きづまる';
      default:
        return '';
    }
  };
  const setStage = (n2: number): void => {
    hintStage = n2;
    if (n2 === 1) hintBtn.dataset.stage = '1';
    else delete hintBtn.dataset.stage;
  };
  // ヒントは 2 段。1 回目 = 手筋の 名前と 見る 範囲（ヒントの 数に 数える）、もう 1 回 おすと つくる むれ（数えない = ★に ひびかない）。
  const updateHintBadge = (): void => {
    const v = hintBadgeValue(hintGate.left(level.id));
    const btn = q<HTMLButtonElement>('.hint-btn');
    if (v === undefined) delete btn.dataset.hintLeft;
    else btn.dataset.hintLeft = v;
  };
  updateHintBadge();
  const doHint = async (): Promise<void> => {
    if (cleared) return;
    if (curHint && curHint.kind === 'move' && hintStage === 1) {
      setStage(2);
      sfx.hint();
      setMsg(`この群れを作ろう（オレンジのところ）${becauseText(curHint.rule) ? ` ― ${becauseText(curHint.rule)}` : ''}`, true);
      drawHint();
      armHint();
      return;
    }
    // 新しいヒントを出すときだけ回数を使う（2 段目の「答え」は数えない）。枠が切れていたら広告の案内。
    const okHint = await hintGate.request(level.id);
    updateHintBadge();
    if (!okHint || cleared) return;
    clearHint();
    sel = [];
    const hh = hintFor(P, formed, level.sol);
    if (hh.kind === 'done') {
      sfx.tap();
      return;
    }
    sfx.hint();
    hintsUsed++;
    curHint = hh;
    setStage(hh.kind === 'move' && hh.rule > 0 ? 1 : 2);
    if (hh.kind === 'move') setMsg(hintStage === 1 ? `手筋「${RULE_NAME[hh.rule]}」― ${lookText(hh.rule)}` : hh.text, true);
    else setMsg(hh.text, true);
    redraw();
    persist();
    armHint();
  };

  // もどすを おしつづけると 連続で もどる
  let holdTimer = 0;
  let holdRepeat = false;
  const stopHold = (): void => {
    window.clearTimeout(holdTimer);
    window.clearInterval(holdTimer);
  };
  const onHoldDown = (ev: PointerEvent): void => {
    if (!(ev.target as HTMLElement).closest('.undo-btn') || undoBtn.disabled) return;
    holdRepeat = false;
    stopHold();
    holdTimer = window.setTimeout(() => {
      holdRepeat = true;
      undo();
      holdTimer = window.setInterval(() => {
        if (undoBtn.disabled) stopHold();
        else undo();
      }, 110);
    }, 420);
  };
  const onClick = (ev: Event): void => {
    const el = ev.target as HTMLElement;
    if (el.closest('.undo-btn') && holdRepeat) {
      holdRepeat = false;
      return;
    }
    if (el.closest('.back-btn')) {
      sfx.tap();
      deps.go({ screen: 'select' });
    }
    else if (el.closest('.help-btn')) openHelpSheet(k, theme);
    else if (el.closest('.settings-btn')) openSettingsSheet();
    else if (el.closest('.undo-btn')) undo();
    else if (el.closest('.retry-btn')) retry();
    else if (el.closest('.hint-btn')) void doHint();
    else if (el.closest('.next-btn') && next) {
      sfx.tap();
      maybeShowInterstitial(stageNo(level.id));
      deps.go({ screen: 'play', levelId: next });
    } else if (el.closest('.home-link')) {
      sfx.tap();
      deps.go({ screen: 'home' });
    }
  };
  const onKey = (ev: KeyboardEvent): void => {
    if (document.querySelector('.overlay:not([hidden]):not(.game-message)') || ev.ctrlKey || ev.metaKey) return;
    if (ev.key === 'z') undo();
  };

  board.addEventListener('pointerdown', onDown);
  board.addEventListener('pointermove', onMove);
  board.addEventListener('pointerup', onUp);
  board.addEventListener('pointercancel', onCancel);
  root.addEventListener('click', onClick);
  root.addEventListener('pointerdown', onHoldDown);
  root.addEventListener('pointerup', stopHold);
  root.addEventListener('pointercancel', stopHold);
  document.addEventListener('keydown', onKey);
  const ro = new ResizeObserver(() => layout());
  ro.observe(wrap);
  layout();
  refresh();
  setMsg(baseMsg());
  if (P.cats.every((c) => ownerOf(c) >= 0)) {
    // 保存が 完成していた とき（ふつうは 起きない）
    formed = [];
    colors = [];
    refresh();
  }

  document.documentElement.style.setProperty('--bg', theme.bg);
  return () => {
    disposed = true;
    document.documentElement.style.removeProperty('--bg');
    stopHold();
    window.clearTimeout(hintTimer);
    window.clearTimeout(noteTimer);
    window.clearTimeout(overlayTimer);
    for (const id of timers) window.clearTimeout(id);
    ro.disconnect();
    document.removeEventListener('keydown', onKey);
    root.removeEventListener('click', onClick);
    root.removeEventListener('pointerdown', onHoldDown);
    root.removeEventListener('pointerup', stopHold);
    root.removeEventListener('pointercancel', stopHold);
  };
}
