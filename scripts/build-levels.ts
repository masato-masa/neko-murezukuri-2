// 面を 作って src/levels.json に 書く（全 100 面。ワールドは なし）。
//   npm run levels                                               全面を 並列で 作って 合わせる（環境変数に 依存しない固定コマンド）
//   node --experimental-strip-types scripts/build-levels.ts <a>-<b>   通し番号 a〜b だけ → scripts/lv-<a>-<b>.tmp.json
//   node --experimental-strip-types scripts/build-levels.ts combine   合わせて src/levels.json
// 面の 番号 → 種 → 同じ 面。盤を むれに わけて 種類を ふり、解が 1 通りで 目標の 段の 候補を M 個 集め、
// でたらめ成功率の めやす（oddsT）に いちばん 近い ものを えらぶ。
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import type { LevelDef } from '../src/logic.ts';
import { hash2, mulberry32 } from '../src/rng.ts';
import { attempt, climb, type Cand } from './gen-core.ts';
import { COUNT, PLAN, type LevelPlan } from './plan.ts';

const SEED = 20261205;
const SECTION = 5;
const here = (f: string): URL => new URL(f, import.meta.url);

export function buildLevel(lp: LevelPlan, log = true): LevelDef {
  const spec = { w: lp.w, h: lp.h, k: lp.k, holes: lp.holes, mix: 1 };
  const rnd = mulberry32(hash2(lp.n, SEED));
  const cands: Cand[] = [];
  const seen = new Set<string>();
  let tries = 0;
  const t0 = Date.now();
  const M = lp.tier >= 4 ? 8 : 16; // 面ごとの 候補数（かりおきは 見つかりにくい）
  const MAXT = lp.tier >= 4 ? 9000 : 8000;
  while (cands.length < M && tries < MAXT) {
    tries++;
    const c0 = attempt(spec, rnd, String(lp.n));
    if (!c0) continue;
    const c = c0.def.tier === lp.tier ? c0 : climb(c0, spec, rnd, lp.tier >= 4 ? 600 : 150, lp.tier);
    if (c.def.tier !== lp.tier || seen.has(c.def.g)) continue;
    seen.add(c.def.g);
    cands.push(c);
  }
  if (!cands.length) throw new Error(`${lp.n} 面が 作れない`);
  cands.sort((a, b) => Math.abs(a.odds - lp.oddsT) - Math.abs(b.odds - lp.oddsT));
  const best = cands[0]!;
  if (log) console.log(`  ${lp.n} ${lp.w}x${lp.h} K${lp.k} tier${best.def.tier} odds ${best.odds.toFixed(2)} (めやす ${lp.oddsT}) 候補 ${cands.length}/${tries} ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return best.def;
}

const sections: [number, number][] = [];
for (let a = 1; a <= COUNT; a += SECTION) sections.push([a, Math.min(COUNT, a + SECTION - 1)]);
const secFile = (a: number, b: number): URL => here(`./lv-${a}-${b}.tmp.json`);
const combine = (): void => {
  const all = sections.flatMap(([a, b]) => JSON.parse(readFileSync(secFile(a, b), 'utf8')) as LevelDef[]);
  writeFileSync(here('../src/levels.json'), JSON.stringify(all));
  console.log(`combined ${all.length}`);
};

const arg = process.argv[2] ?? '';
if (process.argv[1]?.endsWith('build-levels.ts')) {
  const m = /^(\d+)-(\d+)$/.exec(arg);
  if (arg === 'combine') combine();
  else if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    writeFileSync(secFile(a, b), JSON.stringify(PLAN.filter((p) => p.n >= a && p.n <= b).map((p) => buildLevel(p))));
  } else {
    // 区間ごとに 子プロセスで 並列（むずかしい 区間から 先に 始める）
    const queue = [...sections].reverse();
    const P = 10;
    let running = 0;
    const next = (): void => {
      while (running < P && queue.length) {
        const [a, b] = queue.shift()!;
        running++;
        const ch = spawn(process.execPath, ['--experimental-strip-types', process.argv[1]!, `${a}-${b}`], { stdio: 'inherit' });
        ch.on('exit', (code) => {
          running--;
          if (code) {
            console.error(`${a}-${b} が 失敗`);
            process.exit(1);
          }
          if (!queue.length && !running) {
            combine();
            console.log('done');
          } else next();
        });
      }
    };
    next();
  }
}
