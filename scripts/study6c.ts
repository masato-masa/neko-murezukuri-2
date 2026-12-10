// 論理の濃さ = 手筋の 重みつき 手数 ÷ むれの 数（同じ 尺度で 100 面と 6×6 を くらべる）。2026-12-10
import { attempt, climb, WEIGHT, type Cand } from './gen-core.ts';
import { measure } from './measure.ts';
import levels from '../src/levels.json' with { type: 'json' };
import type { LevelDef } from '../src/logic.ts';
const dens = (steps: number[]): number => steps.reduce((a, x, i) => a + x * WEIGHT[i]!, 0) / steps.reduce((a, b) => a + b, 0);
const q = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(p * a.length))]!.toFixed(2);
const mulberry = (a: number) => () => {
  a |= 0; a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const all = (levels as LevelDef[]).map((l) => dens(l.steps));
console.log('100 面の 濃さ（手筋の 重み平均）: 1-20 面 中央', q(all.slice(0, 20), 0.5), '/ 41-60', q(all.slice(40, 60), 0.5), '/ 81-100 中央', q(all.slice(80), 0.5), '最大', q(all.slice(80), 0.999), '/ 全体最大', q(all, 0.999));
for (const c of [{ k: 3, holes: 0, mix: 0 }, { k: 4, holes: 0, mix: 0.25 }, { k: 4, holes: 0, mix: 0 }]) {
  const rnd = mulberry(5 + c.k);
  const spec = { w: 6, h: 6, k: c.k, holes: c.holes, mix: c.mix };
  const cands: Cand[] = [];
  for (let i = 0; i < 4000; i++) { const x = attempt(spec, rnd, String(i)); if (x) cands.push(x); }
  const base = cands.map((x) => dens(x.def.steps));
  const cl = cands.sort((a, b) => b.hard - a.hard).slice(0, 150).map((x) => climb(x, spec, rnd, 300, 4));
  const after = cl.map((x) => dens(x.def.steps));
  console.log(`6×6 K${c.k} mix${c.mix}: 無加工 中央 ${q(base, 0.5)} 最大 ${q(base, 0.999)} / 山のぼり後 中央 ${q(after, 0.5)} 最大 ${q(after, 0.999)}`);
}
