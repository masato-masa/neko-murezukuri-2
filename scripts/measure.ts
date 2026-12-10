// 難しさの 指標を 面ごとに 測る（2026-12-10）。node --experimental-strip-types scripts/measure.ts [--csv]
//   tier   … 手筋だけで 解くのに 必要な いちばん 高い 段（1..4）
//   s1%    … 手筋の 使用回数のうち「1 段（入れる むれが 1 つだけ）」の 割合（= 1 手で 確定する 手だけで 進める 割合）
//   try    … 4 段「かりおき」の 使用回数（背理の 回数）
//   open   … 最初の 盤で 入れる むれが 1 つだけの 猫の 数（確定の きっかけ）
//   minOpen… 解く 途中で「確定の きっかけ」が いちばん 少なく なった 時点の 数（1 段が 尽きる 手前。0 = 1 段だけでは 止まる）
//   nodes  … 解の 数え上げ（猫を 1 匹ずつ えらぶ 深さ優先）の 探索 ノード数
//   groups … 作れる むれの 総数
import { countSolutions, freeFrom, nextStep, puzOf, randomSuccess, solveByRules, type LevelDef, type Puz } from '../src/logic.ts';
import levels from '../src/levels.json' with { type: 'json' };

export function aliveCount(P: Puz, free: Uint8Array, c: number): number {
  let n = 0;
  for (const gi of P.byCell[c]!) if (P.groups[gi]!.cells.every((x) => free[x])) n++;
  return n;
}
export const openings = (P: Puz, free: Uint8Array): number => P.cats.filter((c) => free[c] && aliveCount(P, free, c) === 1).length;

export function nodesOf(P: Puz): number {
  const free = freeFrom(P, []);
  let nodes = 0;
  const rec = (): void => {
    nodes++;
    let best = -1;
    let bl: number[] = [];
    let bn = 1e9;
    for (const c of P.cats) {
      if (!free[c]) continue;
      const a = P.byCell[c]!.filter((gi) => P.groups[gi]!.cells.every((x) => free[x]));
      if (a.length < bn) {
        bn = a.length;
        best = c;
        bl = a;
        if (bn === 0) return;
      }
    }
    if (best < 0) return;
    for (const g of bl) {
      for (const c of P.groups[g]!.cells) free[c] = 0;
      rec();
      for (const c of P.groups[g]!.cells) free[c] = 1;
    }
  };
  rec();
  return nodes;
}

export interface Row {
  id: string; w: number; h: number; k: number; cats: number; tier: number;
  s1: number; steps: number[]; open: number; minOpen: number; nodes: number; groups: number; odds: number;
}
export function measure(def: LevelDef): Row {
  const P = puzOf(def);
  const rs = solveByRules(P, 4);
  const total = rs.steps.reduce((a, b) => a + b, 0);
  const free = freeFrom(P, []);
  const open0 = openings(P, free);
  let minOpen = open0;
  // 手筋の 順に すすめながら「確定の きっかけ」の 数を 測る
  for (;;) {
    const s = nextStep(P, free, 4);
    if (s === null || s === 'contra') break;
    for (const c of P.groups[s.group]!.cells) free[c] = 0;
    if (P.cats.some((c) => free[c])) minOpen = Math.min(minOpen, openings(P, free));
  }
  const cs = countSolutions(P, 2);
  return {
    id: def.id, w: def.w, h: def.h, k: def.k, cats: P.cats.length, tier: def.tier,
    s1: total ? rs.steps[0]! / total : 1, steps: rs.steps, open: open0, minOpen, nodes: nodesOf(P), groups: P.groups.length,
    odds: -Math.log10(randomSuccess(P, cs.first!.map((c) => c.slice()) as number[][])),
  };
}
if (process.argv[1]?.endsWith('measure.ts')) {
  const rows = (levels as LevelDef[]).map(measure);
  console.log('id\tw×h\tK\t猫\ttier\ts1%\tsteps\topen\tminOpen\tnodes\tgroups\todds');
  for (const r of rows) console.log([r.id, `${r.w}x${r.h}`, r.k, r.cats, r.tier, Math.round(r.s1 * 100), r.steps.join('/'), r.open, r.minOpen, r.nodes, r.groups, r.odds.toFixed(2)].join('\t'));
}
