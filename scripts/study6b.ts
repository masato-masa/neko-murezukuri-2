// 6×6 固定: 目標の 段まで 山のぼりで 難しく できるか（2026-12-10）。
import { attempt, climb, type Cand } from './gen-core.ts';
import { measure } from './measure.ts';

const mulberry = (a: number) => () => {
  a |= 0; a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const N = Number(process.argv[2] ?? 1500);
const configs = process.argv[3] === 'big' ? [{ k: 4, holes: 0, mix: 0 }, { k: 4, holes: 0, mix: 0.25 }] : [
  { k: 3, holes: 0, mix: 0 }, { k: 4, holes: 0, mix: 0 }, { k: 4, holes: 0, mix: 0.5 }, { k: 4, holes: 4, mix: 0 }, { k: 3, holes: 3, mix: 0 },
];
console.log('config\t試行\t唯一解\t元tier1/2/3/4\t山のぼり後tier1/2/3/4\t後:かりおき>=1\t後:かりおき最大\t後:s1%最小\t後:minOpen=0\t後:nodes最大\t後:odds範囲');
for (const c of configs) {
  const rnd = mulberry(77 + c.k * 13 + c.holes);
  const spec = { w: 6, h: 6, k: c.k, holes: c.holes, mix: c.mix };
  const cands: Cand[] = [];
  for (let i = 0; i < N; i++) {
    const cand = attempt(spec, rnd, String(i));
    if (cand) cands.push(cand);
  }
  const t0 = [1, 2, 3, 4].map((t) => cands.filter((x) => x.def.tier === t).length);
  // 山のぼり: 目標 4（かりおき）。上位 60 件だけ
  const pick = cands.slice().sort((a, b) => b.hard - a.hard).slice(0, Number(process.argv[4] ?? 60));
  const climbed = pick.map((x) => climb(x, spec, rnd, Number(process.argv[5] ?? 150), 4));
  const rows = climbed.map((x) => measure(x.def));
  const t1 = [1, 2, 3, 4].map((t) => rows.filter((r) => r.tier === t).length);
  const s1 = rows.map((r) => r.s1 * 100);
  console.log([`K${c.k} 穴${c.holes} mix${c.mix}`, N, cands.length, t0.join('/'), t1.join('/'), rows.filter((r) => r.steps[3]! >= 1).length, Math.max(...rows.map((r) => r.steps[3]!)), Math.round(Math.min(...s1)), rows.filter((r) => r.minOpen === 0).length, Math.max(...rows.map((r) => r.nodes)), `${Math.min(...rows.map((r) => r.odds)).toFixed(1)}-${Math.max(...rows.map((r) => r.odds)).toFixed(1)}`].join('\t'));
}
