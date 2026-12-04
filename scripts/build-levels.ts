// 面を 作って src/levels.json に 書く。
//   node --experimental-strip-types scripts/build-levels.ts <1-8>   そのワールドだけ → scripts/lv-w<n>.tmp.json
//   node --experimental-strip-types scripts/build-levels.ts combine  合わせて src/levels.json
//   （引数なし = 全ワールドを 順に 作って 合わせる）
// 面の 番号 → 種 → 同じ 面（環境変数に 依存しない）。盤を むれに わけて 種類を ふり、解が 1 通りで 目標の 段の 候補を M 個 集め、
// でたらめ成功率の めやす（oddsT）に いちばん 近い ものを えらぶ。
import { readFileSync, writeFileSync } from 'node:fs';
import type { LevelDef } from '../src/logic.ts';
import { hash2, mulberry32 } from '../src/rng.ts';
import { attempt, climb, type Cand } from './gen-core.ts';
import { PLAN } from './plan.ts';

const SEED = 20261204;
const here = (f: string): URL => new URL(f, import.meta.url);

export function buildWorld(wi: number, log = true): { name: string; levels: LevelDef[] } {
  const pl = PLAN[wi]!;
  const levels: LevelDef[] = [];
  for (let li = 0; li < pl.levels.length; li++) {
    const lp = pl.levels[li]!;
    const spec = { w: lp.w, h: lp.h, k: pl.k, holes: lp.holes, mix: 1 };
    const rnd = mulberry32(hash2(wi * 10 + li + 1, SEED));
    const cands: Cand[] = [];
    const seen = new Set<string>();
    let tries = 0;
    const t0 = Date.now();
    const M = lp.tier >= 4 ? 6 : 14; // 面ごとの 候補数（かりおきは 見つかりにくい）
    while (cands.length < M && tries < 6000) {
      tries++;
      const c0 = attempt(spec, rnd, `${wi + 1}-${li + 1}`);
      if (!c0) continue;
      const c = c0.def.tier === lp.tier ? c0 : climb(c0, spec, rnd, lp.tier >= 4 ? 600 : 150, lp.tier);
      if (c.def.tier !== lp.tier || seen.has(c.def.g)) continue;
      seen.add(c.def.g);
      cands.push(c);
    }
    if (!cands.length) throw new Error(`W${wi + 1}-${li + 1} が 作れない`);
    cands.sort((a, b) => Math.abs(a.odds - lp.oddsT) - Math.abs(b.odds - lp.oddsT));
    const best = cands[0]!;
    if (log) console.log(`  ${best.def.id} ${lp.w}x${lp.h} K${pl.k} tier${best.def.tier} odds ${best.odds.toFixed(2)} (めやす ${lp.oddsT}) 候補 ${cands.length}/${tries} ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    levels.push(best.def);
  }
  return { name: pl.name, levels };
}

const arg = process.argv[2] ?? '';
if (process.argv[1]?.endsWith('build-levels.ts')) {
  if (arg === 'combine') {
    const all = PLAN.map((_, w) => JSON.parse(readFileSync(here(`./lv-w${w + 1}.tmp.json`), 'utf8')));
    writeFileSync(here('../src/levels.json'), JSON.stringify(all));
    console.log('combined');
  } else if (/^[1-8]$/.test(arg)) {
    writeFileSync(here(`./lv-w${arg}.tmp.json`), JSON.stringify(buildWorld(Number(arg) - 1)));
  } else {
    const all = PLAN.map((_, w) => buildWorld(w));
    writeFileSync(here('../src/levels.json'), JSON.stringify(all));
    console.log('done');
  }
}
