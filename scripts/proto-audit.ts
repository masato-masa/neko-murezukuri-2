// 6×6 試作面（src/proto6.json）の 検算（実装 B で 解の 数 = 1 と こたえの 一致）。node --experimental-strip-types scripts/proto-audit.ts
import { readFileSync } from 'node:fs';
import { countSolutions, puzOf, solveByRules, type LevelDef } from '../src/logic.ts';
const levels = JSON.parse(readFileSync(new URL('../src/proto6.json', import.meta.url), 'utf8')) as LevelDef[];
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

let bad = 0;
for (const d of levels) {
  const gs = groupsB(d);
  const b = solveB(d, gs);
  const P = puzOf(d);
  const a = countSolutions(P, 2);
  const key = (x: number[][]) => x.map((c) => c.slice().sort((p, q) => p - q).join(',')).sort().join('|');
  const rs = solveByRules(P, 4);
  const ok = b.n === 1 && a.n === 1 && key(b.sol) === key(d.sol) && key(a.first!) === key(d.sol) && rs.ok;
  if (!ok) bad++;
  console.log(d.id, ok ? 'OK' : 'NG', `A=${a.n} B=${b.n} 手筋で解ける=${rs.ok} 猫=${P.cats.length}`);
}
console.log(bad ? `NG ${bad}` : 'すべて 通った');
