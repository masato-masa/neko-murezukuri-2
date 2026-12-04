// タッチ判定（src/ui/touch.ts）を 画面なしで 大量に 測る（常設）。  npm run touchsim
// ぶれモデル（仮定）: 狙いの ずれ z0 ~ N(0, σ²)、そのあと AR(1)（ρ=0.8、定常 σ）に ゆれる。σ = 5 / 7 px。
//   タップ: 猫の まんなかを 狙って タップ → 狙った 猫が えらばれた（成功）/ ほかの 猫が えらばれた（誤爆）/ 何も えらばれない（不発）
//   なぞり: 猫 K 匹の みちすじ（まっすぐ・L 字）を まんなか どおしで なぞる → ちょうど その 猫たちが その 順に 返った（成功）/ それ以外（失敗）
// 前後の くらべでは なく「基準を 満たすか」を 測る。基準（満たさないと 終了コード 1）:
//   タップ 誤爆 σ=5 ≤ 0.5%・σ=7 ≤ 1.5%、不発 σ=5 ≤ 0.5%・σ=7 ≤ 4% / なぞり 失敗 σ=5 ≤ 3%・σ=7 ≤ 8%（盤: 320px 幅で ゲームが 選ぶ マスの 大きさ）
import { Stroke, TUNE, type Env } from '../src/ui/touch.ts';

const mulberry = (a: number) => () => {
  a |= 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const gauss = (r: () => number): number => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const N = Number(process.env.N ?? 20000);
const tOf = (w: number, h: number): number => Math.min(62, Math.floor((318 - 12) / Math.max(w, h)));
// 盤: [幅, 高さ, K, あな の 割合]
const BOARDS: [number, number, number, number][] = [[5, 5, 3, 0.04], [6, 6, 3, 0], [6, 7, 3, 0], [7, 7, 4, 0.02], [7, 8, 4, 0], [8, 8, 4, 0]];
const SIGMAS = [5, 7];
const LIM = { tap: { 5: 0.5, 7: 1.5 }, drag: { 5: 3, 7: 8 } } as Record<string, Record<number, number>>;
let failed = 0;

function trial(w: number, h: number, k: number, hole: number, sigma: number, kind: 'tap' | 'drag', r: () => number): 'ok' | 'wrong' | 'none' {
  const t = tOf(w, h);
  const cat = new Uint8Array(w * h).fill(1);
  for (let i = 0; i < w * h; i++) if (r() < hole) cat[i] = 0;
  const env: Env = { t, w, h, cat: (i) => !!cat[i], tune: TUNE };
  const centre = (i: number): [number, number] => [((i % w) + 0.5) * t, (Math.floor(i / w) + 0.5) * t];
  let want: number[] = [];
  let pts: [number, number][] = [];
  if (kind === 'tap') {
    let i = Math.floor(r() * w * h);
    while (!cat[i]) i = Math.floor(r() * w * h);
    want = [i];
    pts = Array.from({ length: 7 }, () => centre(i));
  } else {
    // 猫だけの みちすじ（自己回避ランダムウォーク。k 匹）
    for (let g = 0; g < 200; g++) {
      const path = [Math.floor(r() * w * h)];
      while (path.length < k) {
        const c = path[path.length - 1]!;
        const nb = [c % w > 0 ? c - 1 : -1, c % w < w - 1 ? c + 1 : -1, c >= w ? c - w : -1, c + w < w * h ? c + w : -1].filter((j) => j >= 0 && cat[j] && !path.includes(j));
        if (!nb.length) break;
        path.push(nb[Math.floor(r() * nb.length)]!);
      }
      if (path.length === k && path.every((c) => cat[c])) {
        want = path;
        break;
      }
    }
    if (!want.length) return 'ok';
    const cs = want.map(centre);
    for (let q = 0; q < cs.length - 1; q++) for (let s = 0; s < 4; s++) pts.push([cs[q]![0] + ((cs[q + 1]![0] - cs[q]![0]) * s) / 4, cs[q]![1] + ((cs[q + 1]![1] - cs[q]![1]) * s) / 4]);
    pts.push(cs[cs.length - 1]!);
  }
  const rho = 0.8;
  const kk = Math.sqrt(1 - rho * rho);
  let zx = gauss(r) * sigma;
  let zy = gauss(r) * sigma;
  const s = new Stroke(env, pts[0]![0] + zx, pts[0]![1] + zy);
  const got: number[] = [];
  let last: [number, number] = [pts[0]![0] + zx, pts[0]![1] + zy];
  for (const [px, py] of pts.slice(1)) {
    zx = rho * zx + kk * sigma * gauss(r);
    zy = rho * zy + kk * sigma * gauss(r);
    last = [px + zx, py + zy];
    got.push(...s.move(last[0], last[1]));
  }
  const up = s.up(last[0], last[1]);
  got.push(...up.cells);
  if (kind === 'tap') {
    if (up.result.kind === 'tap') return up.result.cell === want[0] ? 'ok' : 'wrong';
    return 'none';
  }
  return got.length === want.length && got.every((v, q) => v === want[q]) ? 'ok' : 'wrong';
}

console.log(`${N} 回ずつ（σ = 指の ぶれ px）。TUNE = ${JSON.stringify(TUNE)}`);
console.log('操作 | 盤 | K | t | σ | 成功 % | 誤爆/失敗 % | 不発 % | 基準');
for (const kind of ['tap', 'drag'] as const)
  for (const [w, h, k, hole] of BOARDS)
    for (const sigma of SIGMAS) {
      const r = mulberry(1234 + sigma * 7 + w * 31 + h);
      const res = { ok: 0, wrong: 0, none: 0 };
      for (let a = 0; a < N; a++) res[trial(w, h, k, hole, sigma, kind, r)]++;
      const f = (v: number): string => ((100 * v) / N).toFixed(2);
      const lim = LIM[kind]![sigma]!;
      const noneLim = kind === 'tap' ? (sigma === 5 ? 0.5 : 4) : 100;
      const pass = (100 * res.wrong) / N <= lim && (100 * res.none) / N <= noneLim;
      if (!pass) failed++;
      console.log(`${kind === 'tap' ? 'タップ' : 'なぞり'} | ${w}×${h} | ${k} | ${tOf(w, h)} | ${sigma} | ${f(res.ok)} | ${f(res.wrong)} | ${f(res.none)} | ≤${lim}%${kind === 'tap' ? `・不発 ≤${noneLim}%` : ''} ${pass ? 'OK' : 'NG'}`);
    }
console.log(failed ? `基準を 満たさない 行: ${failed}` : '基準を すべて 満たす');
process.exit(failed ? 1 : 0);
