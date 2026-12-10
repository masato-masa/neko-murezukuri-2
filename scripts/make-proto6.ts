// 6×6 固定の 試作 5 面を 作る（2026-12-10）。難しさは 猫の 数でなく「論理の 濃さ」（手筋の 重みつき 平均）で 寄せる。
//   node --experimental-strip-types scripts/make-proto6.ts  → src/proto6.json
import { writeFileSync } from 'node:fs';
import { attempt, climb, WEIGHT, type Cand } from './gen-core.ts';
import { measure } from './measure.ts';
import { puzOf, solveByRules, type LevelDef } from '../src/logic.ts';
const mulberry = (a: number) => () => {
  a |= 0; a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const dens = (steps: number[]): number => steps.reduce((a, x, i) => a + x * WEIGHT[i]!, 0) / steps.reduce((a, b) => a + b, 0);
const pool: LevelDef[] = [];
for (const c of [{ k: 3, holes: 0, mix: 0 }, { k: 4, holes: 0, mix: 0.25 }, { k: 4, holes: 0, mix: 0 }]) {
  const rnd = mulberry(900 + c.k * 3 + Math.round(c.mix * 10));
  const spec = { w: 6, h: 6, k: c.k, holes: c.holes, mix: c.mix };
  const cands: Cand[] = [];
  for (let i = 0; i < 6000; i++) { const x = attempt(spec, rnd, 'x'); if (x) cands.push(x); }
  cands.forEach((x) => pool.push(x.def));
  cands.sort((a, b) => b.hard - a.hard).slice(0, 250).forEach((x) => pool.push(climb(x, spec, rnd, 400, 4).def));
}
const rows = pool.map((d) => ({ d, r: measure(d), x: dens(d.steps) }));
const targets: { t: number; tier?: number; k?: number }[] = [{ t: 1.0, k: 3 }, { t: 1.5 }, { t: 2.0 }, { t: 2.7 }, { t: 3.4, tier: 4 }];
const used = new Set<string>();
const out: LevelDef[] = [];
targets.forEach((tg, i) => {
  const c = rows.filter((q) => (!tg.tier || q.d.tier >= tg.tier) && (!tg.k || q.d.k === tg.k) && !used.has(q.d.g)).sort((a, b) => Math.abs(a.x - tg.t) - Math.abs(b.x - tg.t))[0]!;
  used.add(c.d.g);
  out.push({ ...c.d, id: `p${i + 1}` });
  console.log(`p${i + 1} 目標 ${tg.t} → 濃さ ${c.x.toFixed(2)} K${c.d.k} tier${c.d.tier} 手筋 ${c.d.steps.join('/')} 猫${c.r.cats} 1段% ${Math.round(c.r.s1 * 100)} minOpen ${c.r.minOpen} nodes ${c.r.nodes}`);
});
writeFileSync(new URL('../src/proto6.json', import.meta.url), JSON.stringify(out));
