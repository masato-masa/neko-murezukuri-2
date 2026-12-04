// 面の 候補を 作る。盤を むれに わけて（こたえを 先に 作る）、種類を ふって、解が 1 通りの ものだけ のこす。
import { countSolutions, puzOf, randomSuccess, solveByRules, type LevelDef } from '../src/logic.ts';

export interface Spec {
  w: number;
  h: number;
  k: number;
  holes: number;
  mix: number; // 0..1。むれの 中の 種類の ならびを どれだけ ばらつかせるか（0 = 一列に 同じ ならび順を そろえる / 1 = ぜんぶ でたらめ）
}
export type Rnd = () => number;
const shuffle = <T>(a: T[], rnd: Rnd): T[] => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
};

/** あな の 位置と、のこりを K マスずつの つながりに わけた 「こたえ」（種類は まだ） */
export function plant(spec: Spec, rnd: Rnd): { hole: Uint8Array; parts: number[][] } | null {
  const { w, h, k } = spec;
  const N = w * h;
  for (let tr = 0; tr < 40; tr++) {
    const hole = new Uint8Array(N);
    const hs = shuffle(Array.from({ length: N }, (_, i) => i), rnd).slice(0, spec.holes);
    for (const i of hs) hole[i] = 1;
    const nb = (i: number): number[] => {
      const a: number[] = [];
      const c = i % w;
      if (i >= w) a.push(i - w);
      if (c > 0) a.push(i - 1);
      if (c < w - 1) a.push(i + 1);
      if (i + w < N) a.push(i + w);
      return a.filter((j) => !hole[j]);
    };
    const used = new Uint8Array(N);
    const parts: number[][] = [];
    let budget = 4000;
    const grow = (first: number): number[] | null => {
      // first を ふくむ 大きさ k の つながり（使用ずみ以外）を ランダムに 1 つ
      const set = [first];
      for (let s = 1; s < k; s++) {
        const cand: number[] = [];
        for (const c of set) for (const d of nb(c)) if (!used[d] && !set.includes(d) && !cand.includes(d)) cand.push(d);
        if (!cand.length) return null;
        set.push(cand[Math.floor(rnd() * cand.length)]!);
      }
      return set;
    };
    const rec = (): boolean => {
      if (budget-- <= 0) return false;
      let first = -1;
      for (let i = 0; i < N; i++) if (!hole[i] && !used[i]) {
        first = i;
        break;
      }
      if (first < 0) return true;
      for (let a = 0; a < 6; a++) {
        const g = grow(first);
        if (!g) return false;
        for (const c of g) used[c] = 1;
        parts.push(g);
        if (rec()) return true;
        parts.pop();
        for (const c of g) used[c] = 0;
        if (budget <= 0) return false;
      }
      return false;
    };
    if (rec()) return { hole, parts };
  }
  return null;
}

export interface Cand {
  def: LevelDef;
  odds: number; // でたらめ成功率の -log10
  hard: number; // 手筋の 重みつき 手数
}
export const WEIGHT = [1, 3, 6, 12];

/** 候補を 1 つ。解が 1 通りで なければ null */
export function attempt(spec: Spec, rnd: Rnd, id: string): Cand | null {
  const pl = plant(spec, rnd);
  if (!pl) return null;
  const { w, h, k } = spec;
  const N = w * h;
  const t = new Array<string>(N).fill('.');
  for (const g of pl.parts) {
    const perm = shuffle(Array.from({ length: k }, (_, i) => i), rnd);
    // mix が ひくい ほど、むれの 中で 種類が いつも 同じ ならび順（左上から 昇順）に なりやすい → 同じ 種類が ならぶ 並びが 出やすい
    const cells = g.slice().sort((a, b) => a - b);
    const ord = rnd() < spec.mix ? perm : [...perm].sort((a, b) => a - b);
    cells.forEach((c, q) => (t[c] = String(ord[q]!)));
  }
  const g = t.join('');
  const P = puzOf({ w, h, k, g });
  const cs = countSolutions(P, 2);
  if (cs.n !== 1 || !cs.first) return null;
  const rs = solveByRules(P, 4);
  if (!rs.ok) return null;
  const sol = cs.first.map((c) => c.slice());
  const tier = rs.steps.reduce((m, x, i) => (x ? i + 1 : m), 1);
  const odds = -Math.log10(randomSuccess(P, sol));
  const hard = rs.steps.reduce((a, x, i) => a + x * WEIGHT[i]!, 0);
  return { def: { id, w, h, k, g, sol, tier, steps: rs.steps }, odds, hard };
}

/** 種類の ならびを 山のぼりで 目標の 段に 近づける。むれの 中で 2 匹の 種類を 入れかえる（こたえは かわらない）→ 解が 1 通りの まま 目標の 段に 近づけば 採用 */
export function climb(c: Cand, spec: Spec, rnd: Rnd, iters: number, target: number): Cand {
  let best = c;
  const score = (x: Cand): number => (x.def.tier === target ? 1000 : -Math.abs(x.def.tier - target) * 100) + (x.def.steps[target - 1] ?? 0);
  for (let it = 0; it < iters && best.def.tier !== target; it++) {
    const sol = best.def.sol;
    const part = sol[Math.floor(rnd() * sol.length)]!;
    const a = part[Math.floor(rnd() * part.length)]!;
    let b = part[Math.floor(rnd() * part.length)]!;
    if (a === b) b = part[(part.indexOf(a) + 1) % part.length]!;
    const g = best.def.g.split('');
    [g[a], g[b]] = [g[b]!, g[a]!];
    const gs = g.join('');
    const P = puzOf({ w: spec.w, h: spec.h, k: spec.k, g: gs });
    const cs = countSolutions(P, 2);
    if (cs.n !== 1) continue;
    const rs = solveByRules(P, 4);
    if (!rs.ok) continue;
    const tier = rs.steps.reduce((m, x, i) => (x ? i + 1 : m), 1);
    const hard = rs.steps.reduce((q, x, i) => q + x * WEIGHT[i]!, 0);
    const cand: Cand = { def: { ...best.def, g: gs, sol: cs.first!.map((q) => q.slice()), tier, steps: rs.steps }, odds: 0, hard };
    if (score(cand) >= score(best)) best = cand;
  }
  if (best.def.tier === target) best.odds = -Math.log10(randomSuccess(puzOf({ w: spec.w, h: spec.h, k: spec.k, g: best.def.g }), best.def.sol));
  return best;
}
