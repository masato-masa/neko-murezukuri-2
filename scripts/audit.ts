// 面の 監査（npm test）。実装 B（A = src/logic.ts とは 別の 書き方）で 解の 数・でたらめ成功率を 検算し、手筋・ヒント・単調性を 確かめる。
import { readFileSync } from 'node:fs';
import { checkGroup, countSolutions, freeFrom, hintFor, puzOf, randomSuccess, solveByRules, strandedOf, type LevelDef } from '../src/logic.ts';
import { mulberry32 } from '../src/rng.ts';
import { PLAN } from './plan.ts';
import { buildWorld } from './build-levels.ts';

const worlds = JSON.parse(readFileSync(new URL('../src/levels.json', import.meta.url), 'utf8')) as { name: string; levels: LevelDef[] }[];
let bad = 0;
const fail = (m: string): void => {
  bad++;
  console.log(`  NG ${m}`);
};

// ---- 実装 B: むれの 列挙（始点から 深さ優先、BigInt の ビットで 重複を 落とす）と 全探索 ----
function groupsB(def: LevelDef): bigint[] {
  const { w, h, k } = def;
  const N = w * h;
  const ty = (i: number): number => (def.g[i] === '.' ? -1 : Number(def.g[i]));
  const nbs = (i: number): number[] => {
    const o: number[] = [];
    const x = i % w;
    const y = (i - x) / w;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const X = x + dx;
      const Y = y + dy;
      if (X >= 0 && X < w && Y >= 0 && Y < h && ty(Y * w + X) >= 0) o.push(Y * w + X);
    }
    return o;
  };
  const out = new Set<bigint>();
  const dfs = (set: number[], types: number): void => {
    if (set.length === k) {
      out.add(set.reduce((m, c) => m | (1n << BigInt(c)), 0n));
      return;
    }
    for (const c of set) for (const d of nbs(c)) {
      if (set.includes(d) || types & (1 << ty(d))) continue;
      dfs([...set, d], types | (1 << ty(d)));
    }
  };
  for (let i = 0; i < N; i++) if (ty(i) >= 0) dfs([i], 1 << ty(i));
  return [...out];
}
const bitsOf = (m: bigint): number[] => {
  const o: number[] = [];
  for (let i = 0; m > 0n; i++, m >>= 1n) if (m & 1n) o.push(i);
  return o;
};
/** 解の 数（上限 3）と、解の むれ。先頭の 猫から じゅんに 決める */
function solveB(def: LevelDef, gs: bigint[]): { n: number; sol: number[][] } {
  const cats = [...def.g].map((c, i) => (c === '.' ? -1 : i)).filter((i) => i >= 0);
  const all = cats.reduce((m, c) => m | (1n << BigInt(c)), 0n);
  let n = 0;
  let first: number[][] = [];
  const cur: bigint[] = [];
  const rec = (free: bigint): void => {
    if (n >= 3) return;
    if (free === 0n) {
      if (n === 0) first = cur.map(bitsOf);
      n++;
      return;
    }
    let low = 0n;
    while (!(free & (1n << low))) low++;
    for (const g of gs) {
      if (!(g & (1n << low)) || (g & free) !== g) continue;
      cur.push(g);
      rec(free & ~g);
      cur.pop();
    }
  };
  rec(all);
  return { n, sol: first };
}
/** でたらめ成功率（B）。「いま 作れる むれ」を 一様に えらぶ。状態 = こたえの むれの 取り去り方 */
function oddsB(def: LevelDef, gs: bigint[], sol: number[][]): number {
  const masks = sol.map((s) => s.reduce((m, c) => m | (1n << BigInt(c)), 0n));
  const all = [...def.g].reduce((m, c, i) => (c === '.' ? m : m | (1n << BigInt(i))), 0n);
  const memo = new Map<number, number>();
  const rec = (rem: number): number => {
    if (rem === (1 << masks.length) - 1) return 1;
    const hit = memo.get(rem);
    if (hit !== undefined) return hit;
    let free = all;
    masks.forEach((m, i) => {
      if (rem & (1 << i)) free &= ~m;
    });
    let a = 0;
    for (const g of gs) if ((g & free) === g) a++;
    let s = 0;
    masks.forEach((_, i) => {
      if (!(rem & (1 << i))) s += rec(rem | (1 << i));
    });
    const v = s / a;
    memo.set(rem, v);
    return v;
  };
  return rec(0);
}

const avg = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
const worldOdds: number[] = [];
const rows: string[] = [];
let totalHintSteps = 0;
for (let wi = 0; wi < worlds.length; wi++) {
  const wd = worlds[wi]!;
  const pl = PLAN[wi]!;
  console.log(`W${wi + 1} ${wd.name}（K=${pl.k}）`);
  if (wd.levels.length !== pl.levels.length) fail(`W${wi + 1} 面の 数`);
  const odds: number[] = [];
  const tiers: number[] = [];
  for (let li = 0; li < wd.levels.length; li++) {
    const d = wd.levels[li]!;
    const lp = pl.levels[li]!;
    const tag = d.id;
    if (d.id !== `${wi + 1}-${li + 1}`) fail(`${tag} id`);
    if (d.k !== pl.k || d.w !== lp.w || d.h !== lp.h) fail(`${tag} 設計図と ちがう`);
    // 盤の 形
    const N = d.w * d.h;
    if (d.g.length !== N || !/^[0-3.]+$/.test(d.g)) fail(`${tag} 盤の 文字`);
    if ([...d.g].some((c) => c !== '.' && Number(c) >= d.k)) fail(`${tag} 種類が K を こえる`);
    const nHole = [...d.g].filter((c) => c === '.').length;
    if (nHole !== lp.holes) fail(`${tag} あなの 数 ${nHole} ≠ ${lp.holes}`);
    const cnt = Array.from({ length: d.k }, (_, t) => [...d.g].filter((c) => c === String(t)).length);
    if (cnt.some((c) => c !== cnt[0])) fail(`${tag} 種類の 数が ふぞろい ${cnt}`);
    const P = puzOf(d);
    // こたえの 形
    const covered = new Set<number>();
    for (const s of d.sol) {
      if (checkGroup(P, s) !== 'ok') fail(`${tag} こたえの むれが 不正 ${s}`);
      for (const c of s) {
        if (covered.has(c)) fail(`${tag} こたえで マスが かさなる`);
        covered.add(c);
      }
    }
    if (covered.size !== P.cats.length) fail(`${tag} こたえが ぜんぶを おおわない`);
    // 解の 数: A と B
    const gb = groupsB(d);
    if (gb.length !== P.groups.length) fail(`${tag} むれの 数が A=${P.groups.length} B=${gb.length}`);
    const sb = solveB(d, gb);
    const sa = countSolutions(P, 3);
    if (sb.n !== 1 || sa.n !== 1) fail(`${tag} 解の 数 A=${sa.n} B=${sb.n}`);
    const key = (s: number[][]): string => s.map((g) => g.slice().sort((a, b) => a - b).join('.')).sort().join('|');
    if (key(sb.sol) !== key(d.sol) || key(sa.first!) !== key(d.sol)) fail(`${tag} 解が 一致しない`);
    // でたらめ成功率: A と B
    const oa = randomSuccess(P, d.sol);
    const ob = oddsB(d, gb, d.sol);
    if (Math.abs(oa - ob) > 1e-9 * Math.max(oa, ob) + 1e-300) fail(`${tag} でたらめ成功率 A=${oa} B=${ob}`);
    const o = -Math.log10(oa);
    odds.push(o);
    // 手筋: 目標の 段で 解け、1 段 低いと 解けない（= その 手筋が 必要）。使った むれは すべて こたえ（健全）
    const r = solveByRules(P, 4);
    const tier = r.steps.reduce((m, x, i) => (x ? i + 1 : m), 1);
    tiers.push(tier);
    if (!r.ok) fail(`${tag} 手筋で 解けない`);
    if (key(r.sol) !== key(d.sol)) fail(`${tag} 手筋の 解が こたえと ちがう（不健全）`);
    if (tier !== lp.tier || d.tier !== lp.tier) fail(`${tag} 段 ${tier}（めやす ${lp.tier}）`);
    if (tier > 1 && solveByRules(P, tier - 1).ok) fail(`${tag} 段 ${tier - 1} で 解ける（必須でない）`);
    if (r.steps.join() !== d.steps.join()) fail(`${tag} steps が 保存と ちがう`);
    // ヒント: こたえの 通りに ならべて 完走 / 途中から / まちがい 混入から
    const rnd = mulberry32(1000 + wi * 10 + li);
    const run = (start: number[][], wrong: number[] | null): number => {
      let formed = start.map((g) => g.slice());
      if (wrong) formed.push(wrong);
      let steps = 0;
      while (steps < 80) {
        const free = freeFrom(P, formed);
        if (!P.cats.some((c) => free[c])) return steps;
        const hh = hintFor(P, formed, d.sol);
        if (hh.kind === 'done') return -1;
        if (hh.kind === 'mistake') {
          // まちがいの むれを ほどく（hint の cells は その むれ）
          const kk = hh.cells.slice().sort((a, b) => a - b).join('.');
          const before = formed.length;
          formed = formed.filter((g) => g.slice().sort((a, b) => a - b).join('.') !== kk);
          if (formed.length === before) return -2;
        } else formed.push(hh.group.slice());
        steps++;
      }
      return -3;
    };
    const s0 = run([], null);
    if (s0 !== d.sol.length) fail(`${tag} ヒントで 完走しない（${s0}）`);
    totalHintSteps += Math.max(0, s0);
    const half = d.sol.filter(() => rnd() < 0.5);
    if (run(half, null) < 0) fail(`${tag} 途中からの ヒント`);
    // まちがい: こたえに ない むれを 1 つ 作った 状態（こたえの むれと かさならない もの）
    const free0 = freeFrom(P, half);
    const solKeys = new Set(d.sol.map((s) => s.join(',')));
    const wrongG = P.groups.find((g) => !solKeys.has(g.key) && g.cells.every((c) => free0[c]));
    if (wrongG && run(half, wrongG.cells) < 0) fail(`${tag} まちがい 混入からの ヒント`);
    // 偽の 赤: こたえの 部分集合では 赤が 出ない
    for (let q = 0; q < 4; q++) {
      const part = d.sol.filter(() => rnd() < 0.5);
      if (strandedOf(P, freeFrom(P, part)).size) fail(`${tag} 偽の 赤`);
    }
    console.log(`  ${tag} ${d.w}x${d.h} K${d.k} 猫${P.cats.length} むれ${d.sol.length} 段${tier} 手${r.steps.join('/')} でたらめ -log10=${o.toFixed(2)} (A=B) 解=1`);
  }
  // 単調: ワールド内の でたらめ成功率の 逆転は 小さく
  for (let i = 1; i < odds.length; i++) {
    if (odds[i]! < odds[i - 1]! - 0.6) fail(`W${wi + 1} 面 ${i + 1} で でたらめ成功率の 逆転 ${odds[i - 1]!.toFixed(2)} → ${odds[i]!.toFixed(2)}`);
    if (tiers[i]! < tiers[i - 1]! && wi !== 0) fail(`W${wi + 1} 面 ${i + 1} で 段が 下がる`);
  }
  worldOdds.push(avg(odds));
  rows.push(`| W${wi + 1} | ${wd.name} | ${pl.k} | ${[...new Set(wd.levels.map((l) => `${l.w}×${l.h}`))].join(' ')} | ${tiers.join(' ')} | ${avg(odds).toFixed(2)} |`);
}
for (let wi = 1; wi < worldOdds.length; wi++) if (worldOdds[wi]! <= worldOdds[wi - 1]!) fail(`W${wi + 1} の でたらめ成功率（平均 -log10）が 前の ワールドより 下がらない ${worldOdds[wi - 1]!.toFixed(2)} → ${worldOdds[wi]!.toFixed(2)}`);
// 手筋の 導入: 各ワールドの 最高の 段は 前のワールド以上
let mx = 0;
worlds.forEach((wd, wi) => {
  const t = Math.max(...wd.levels.map((l) => l.tier));
  if (t < mx) fail(`W${wi + 1} 最高の 段が 前の ワールドより 低い`);
  mx = Math.max(mx, t);
});
// 決定性: 先頭 3 ワールドを 作り直して 同じに なる
for (let wi = 0; wi < 3; wi++) {
  const re = buildWorld(wi, false);
  if (JSON.stringify(re) !== JSON.stringify(worlds[wi])) fail(`W${wi + 1} を 作り直すと ちがう（決定的でない）`);
}
console.log('\n| W | 名前 | K | 盤 | 段（面ごと） | でたらめ成功率(%) 平均 | -log10 平均 |\n|---|---|---|---|---|---|---|');
console.log(rows.join('\n'));
console.log(`ヒントで 全面 完走（${totalHintSteps} 手）。${bad ? `NG ${bad} 件` : 'ぜんぶ OK'}`);
process.exit(bad ? 1 : 0);
