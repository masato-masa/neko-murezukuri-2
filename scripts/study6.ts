// 6×6 固定で 難しさの 幅が 出せるかを 測る（2026-12-10）。node --experimental-strip-types scripts/study6.ts
import { attempt, climb } from './gen-core.ts';
import { measure, type Row } from './measure.ts';
import { puzOf } from '../src/logic.ts';

const mulberry = (a: number) => () => {
  a |= 0; a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const N = Number(process.argv[2] ?? 400);
const configs: { k: number; holes: number; mix: number; w?: number; h?: number }[] = [
  { k: 2, holes: 0, mix: 1 }, { k: 3, holes: 0, mix: 1 }, { k: 3, holes: 0, mix: 0 }, { k: 3, holes: 3, mix: 1 },
  { k: 4, holes: 0, mix: 1 }, { k: 4, holes: 0, mix: 0 }, { k: 4, holes: 4, mix: 1 }, { k: 4, holes: 8, mix: 1 }, { k: 5, holes: 6, mix: 1 },
];
const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]!; };
console.log('config\t試行\t唯一解\t猫\tgroups\ttier=1\ttier=2\ttier=3\ttier=4\ttry>=1\ts1%平均\ts1%最小\topen=0(minOpen)\tnodes中央\tnodes最大\todds範囲');
for (const c of configs) {
  const rnd = mulberry(1000 + c.k * 7 + c.holes);
  const rows: Row[] = [];
  let tried = 0;
  for (let i = 0; i < N; i++) {
    tried++;
    const cand = attempt({ w: 6, h: 6, k: c.k, holes: c.holes, mix: c.mix }, rnd, String(i));
    if (cand) rows.push(measure(cand.def));
  }
  const tc = [1, 2, 3, 4].map((t) => rows.filter((r) => r.tier === t).length);
  const s1 = rows.map((r) => r.s1 * 100);
  const nodes = rows.map((r) => r.nodes);
  const odds = rows.map((r) => r.odds);
  console.log([`K${c.k} 穴${c.holes} mix${c.mix}`, tried, rows.length, rows[0]?.cats, rows[0]?.groups, ...tc, rows.filter((r) => r.steps[3]! >= 1).length, Math.round(s1.reduce((a, b) => a + b, 0) / Math.max(1, s1.length)), Math.round(Math.min(...s1)), rows.filter((r) => r.minOpen === 0).length, pct(nodes, 0.5), Math.max(...nodes), `${Math.min(...odds).toFixed(1)}-${Math.max(...odds).toFixed(1)}`].join('\t'));
}
