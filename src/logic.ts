// ねこのむれづくり 2 の 論理（画面に 依存しない）。実装 A = 手筋の 推論 + 深さ優先。
// 実装 B（独立の 全探索）は scripts/audit.ts。
//
// ルール: マスには 猫（種類 0..K-1）か あな（-1）。上下左右に つながった K 匹で、K 種類が 1 匹ずつ 入った
// ものが「むれ」。全部の 猫を むれに 入れたら クリア。斜めは つながりに 数えない。

export interface LevelDef {
  id: string; // 'w-l'
  w: number;
  h: number;
  k: number;
  g: string; // マスごと 1 文字: '0'..'3' = 猫の 種類、'.' = あな
  sol: number[][]; // こたえ（むれ = マス番号の 配列）
  tier: number; // この 面を 手筋だけで 解くのに 必要な いちばん 高い 段
  steps: number[]; // 手筋の 段ごとの 使用回数 [1段, 2段, 3段, 4段]
}

export interface Group {
  cells: number[]; // 昇順
  lo: number; // 0〜31 マスの ビット
  hi: number; // 32〜63 マスの ビット
  key: string;
}
export interface Puz {
  w: number;
  h: number;
  k: number;
  N: number;
  type: Int8Array; // -1 = あな
  nb: number[][];
  groups: Group[];
  byCell: number[][]; // マス → その マスを ふくむ むれ（全体の 番号）
  cats: number[]; // 猫の いる マス
}

export const LADDER: [number, number] = [3, 2]; // [のこされる ねこ の 段, かずが あわない の 段]。かずを 数える ほうが 軽い 手筋（先に 使える）。測定: のこされる ねこ で 解ける 面は かずが あわない では 解けない ものが 多い
export const R = { ONLY: 1, COUNT: 2, STRAND: 3, TRY: 4 } as const;
export const RULE_NAME = ['', 'ここしか ない', 'かずが あわない', 'のこされる ねこ', 'かりおき'] as const;
export const SYMBOLS = ['●', '▲', '■', '◆'] as const;

export function puzOf(def: Pick<LevelDef, 'w' | 'h' | 'k' | 'g'>): Puz {
  const { w, h, k } = def;
  const N = w * h;
  const type = new Int8Array(N);
  for (let i = 0; i < N; i++) type[i] = def.g[i] === '.' ? -1 : Number(def.g[i]);
  const nb: number[][] = [];
  for (let i = 0; i < N; i++) {
    const a: number[] = [];
    if (type[i]! < 0) {
      nb.push(a);
      continue;
    }
    const c = i % w;
    const r = Math.floor(i / w);
    if (r > 0 && type[i - w]! >= 0) a.push(i - w);
    if (c > 0 && type[i - 1]! >= 0) a.push(i - 1);
    if (c < w - 1 && type[i + 1]! >= 0) a.push(i + 1);
    if (r < h - 1 && type[i + w]! >= 0) a.push(i + w);
    nb.push(a);
  }
  // むれの 列挙: 1 匹ずつ ふやす（種類が かぶる 猫は 足さない）。重複は key で 落とす
  let cur = new Map<string, number[]>();
  for (let i = 0; i < N; i++) if (type[i]! >= 0) cur.set(String(i), [i]);
  for (let s = 2; s <= k; s++) {
    const nx = new Map<string, number[]>();
    for (const set of cur.values()) {
      const used = new Set(set.map((c) => type[c]!));
      for (const c of set)
        for (const d of nb[c]!) {
          if (set.includes(d) || used.has(type[d]!)) continue;
          const ns = [...set, d].sort((a, b) => a - b);
          nx.set(ns.join(','), ns);
        }
    }
    cur = nx;
  }
  const groups: Group[] = [];
  const byCell: number[][] = Array.from({ length: N }, () => []);
  for (const cells of cur.values()) {
    let lo = 0;
    let hi = 0;
    for (const c of cells) if (c < 32) lo |= 1 << c;
    else hi |= 1 << (c - 32);
    const gi = groups.length;
    groups.push({ cells, lo, hi, key: cells.join(',') });
    for (const c of cells) byCell[c]!.push(gi);
  }
  const cats: number[] = [];
  for (let i = 0; i < N; i++) if (type[i]! >= 0) cats.push(i);
  return { w, h, k, N, type, nb, groups, byCell, cats };
}

/** 自由な マス（まだ むれに 入って いない 猫）の 配列 */
export function freeFrom(P: Puz, formed: number[][]): Uint8Array {
  const f = new Uint8Array(P.N);
  for (const c of P.cats) f[c] = 1;
  for (const g of formed) for (const c of g) f[c] = 0;
  return f;
}

/** その 猫が 入れる むれ（全部 あいている ものだけ） */
function aliveFor(P: Puz, free: Uint8Array, c: number, gone?: Uint8Array): number[] {
  const out: number[] = [];
  for (const gi of P.byCell[c]!) {
    if (gone && gone[gi]) continue;
    const cs = P.groups[gi]!.cells;
    let ok = true;
    for (const x of cs) if (!free[x]) {
      ok = false;
      break;
    }
    if (ok) out.push(gi);
  }
  return out;
}

/** あいている マスの つながり（かたまり）ごとに 種類の 数が そろって いるか。そろわない かたまりの マスを 返す（そろって いれば 空） */
export function unbalancedCells(P: Puz, free: Uint8Array, extraTaken?: number[]): number[] {
  const seen = new Uint8Array(P.N);
  const out: number[] = [];
  const f = extraTaken ? Uint8Array.from(free) : free;
  if (extraTaken) for (const c of extraTaken) f[c] = 0;
  for (const s of P.cats) {
    if (!f[s] || seen[s]) continue;
    const comp = [s];
    seen[s] = 1;
    const cnt = new Array<number>(P.k).fill(0);
    for (let q = 0; q < comp.length; q++) {
      const c = comp[q]!;
      cnt[P.type[c]!]!++;
      for (const d of P.nb[c]!) if (f[d] && !seen[d]) {
        seen[d] = 1;
        comp.push(d);
      }
    }
    if (cnt.some((x) => x !== cnt[0])) out.push(...comp);
  }
  return out;
}

/** もう どの むれにも なれない 猫（赤い まちがいの めじるし）。あいている 猫の うち、入れる むれが ない / かたまりの 種類の 数が そろわない もの */
export function strandedOf(P: Puz, free: Uint8Array): Set<number> {
  const s = new Set<number>(unbalancedCells(P, free));
  for (const c of P.cats) if (free[c] && aliveFor(P, free, c).length === 0) s.add(c);
  return s;
}

export interface Elim {
  rule: number;
  group: number;
  why: number[];
}
export interface Step {
  rule: number; // 手筋の 段（1〜4）。0 = 手筋で 決まらない（こたえから 出した）
  group: number; // 作る むれ
  cat: number; // 決め手の 猫
  chain: Elim[];
}

type Ded = { kind: 'place'; group: number; cat: number; chain: Elim[]; rule: number } | { kind: 'contra' } | { kind: 'none' } | { kind: 'done' };

/** 手筋の 段 tier まで 使って、次に 決まる むれを 1 つ 探す。tier 4 の「かりおき」は 1 段だけ（かりおきの 中では 3 段まで） */
function deduce(P: Puz, free: Uint8Array, tier: number): Ded {
  const elim = new Uint8Array(P.groups.length);
  const chain: Elim[] = [];
  let maxRule = 1;
  const catsLeft = P.cats.filter((c) => free[c]);
  if (catsLeft.length === 0) return { kind: 'done' };
  for (;;) {
    // 1 段: 入れる むれが 1 つ / 0 こ
    let alive: number[][] = [];
    for (const c of catsLeft) {
      const a = aliveFor(P, free, c, elim);
      if (a.length === 0) return { kind: 'contra' };
      alive.push(a);
    }
    for (let q = 0; q < catsLeft.length; q++) if (alive[q]!.length === 1) return { kind: 'place', group: alive[q]![0]!, cat: catsLeft[q]!, chain, rule: maxRule };
    if (tier < 2) return { kind: 'none' };
    let changed = false;
    const live = new Set<number>();
    for (const a of alive) for (const g of a) live.add(g);
    // のこされる ねこ: その むれを 作ると、ほかの 猫に 入れる むれが なくなる
    const strand = (): void => {
      for (const g of live) {
        if (elim[g]) continue;
        const taken = new Set(P.groups[g]!.cells);
        let bad = -1;
        for (let q = 0; q < catsLeft.length && bad < 0; q++) {
          const c = catsLeft[q]!;
          if (taken.has(c)) continue;
          if (!alive[q]!.some((x) => !elim[x] && P.groups[x]!.cells.every((y) => !taken.has(y)))) bad = c;
        }
        if (bad >= 0) {
          elim[g] = 1;
          chain.push({ rule: LADDER[0], group: g, why: [bad] });
          changed = true;
        }
      }
    };
    // かずが あわない: 作ると、のこりの かたまりで 種類の 数が そろわない
    const count = (): void => {
      for (const g of live) {
        if (elim[g]) continue;
        const bad = unbalancedCells(P, free, P.groups[g]!.cells);
        if (bad.length) {
          elim[g] = 1;
          chain.push({ rule: LADDER[1], group: g, why: bad });
          changed = true;
        }
      }
    };
    const order = LADDER[0] === 2 ? [strand, count] : [count, strand];
    for (let T = 2; T <= 3 && T <= tier; T++) {
      order[T - 2]!();
      if (changed) {
        maxRule = Math.max(maxRule, T);
        break;
      }
    }
    if (changed) continue;
    if (tier >= 4) {
      // 4 段 かりおき: 作ってみて、3 段までの 手筋で 行きづまる
      for (const g of live) {
        if (elim[g]) continue;
        const f2 = Uint8Array.from(free);
        for (const c of P.groups[g]!.cells) f2[c] = 0;
        if (settle(P, f2, 3) === 'contra') {
          elim[g] = 1;
          chain.push({ rule: 4, group: g, why: P.groups[g]!.cells.slice() });
          maxRule = 4;
          changed = true;
        }
      }
      if (changed) continue;
    }
    return { kind: 'none' };
  }
}

/** 決まる むれを 置きつづける。行きづまったら 'contra'、全部 うまったら 'done'、手筋が つきたら 'none' */
function settle(P: Puz, free: Uint8Array, tier: number): 'contra' | 'done' | 'none' {
  for (;;) {
    const d = deduce(P, free, tier);
    if (d.kind === 'place') {
      for (const c of P.groups[d.group]!.cells) free[c] = 0;
      continue;
    }
    return d.kind === 'contra' ? 'contra' : d.kind === 'done' ? 'done' : 'none';
  }
}

/** 手筋だけで 次の 1 手（段の 低い 順に ためす）。決まらなければ null、行きづまって いたら 'contra' */
export function nextStep(P: Puz, free: Uint8Array, maxTier = 4): Step | null | 'contra' {
  if (!P.cats.some((c) => free[c])) return null;
  for (let T = 1; T <= maxTier; T++) {
    const d = deduce(P, free, T);
    if (d.kind === 'contra') return 'contra';
    if (d.kind === 'place') return { rule: d.rule, group: d.group, cat: d.cat, chain: d.chain };
  }
  return null;
}

/** 手筋だけで 最後まで 解く。段ごとの 使用回数と、解の むれ。解けなければ ok=false */
export function solveByRules(P: Puz, maxTier = 4): { ok: boolean; steps: number[]; sol: number[][] } {
  const free = freeFrom(P, []);
  const steps = [0, 0, 0, 0];
  const sol: number[][] = [];
  for (;;) {
    const s = nextStep(P, free, maxTier);
    if (s === null) return { ok: !P.cats.some((c) => free[c]), steps, sol };
    if (s === 'contra') return { ok: false, steps, sol };
    steps[s.rule - 1]!++;
    const cs = P.groups[s.group]!.cells;
    sol.push(cs);
    for (const c of cs) free[c] = 0;
  }
}

/** 解の 数（上限 cap まで）と 最初の 解。むれの 全体 番号で 返す */
export function countSolutions(P: Puz, cap = 2): { n: number; first: number[][] | null } {
  const free = freeFrom(P, []);
  const cur: number[] = [];
  let n = 0;
  let first: number[][] | null = null;
  const rec = (): void => {
    if (n >= cap) return;
    // 入れる むれが いちばん 少ない 猫から
    let best = -1;
    let bl: number[] = [];
    let bn = 1e9;
    for (const c of P.cats) {
      if (!free[c]) continue;
      const a = aliveFor(P, free, c);
      if (a.length < bn) {
        bn = a.length;
        best = c;
        bl = a;
        if (bn === 0) return;
      }
    }
    if (best < 0) {
      n++;
      if (!first) first = cur.map((g) => P.groups[g]!.cells);
      return;
    }
    for (const g of bl) {
      cur.push(g);
      for (const c of P.groups[g]!.cells) free[c] = 0;
      rec();
      for (const c of P.groups[g]!.cells) free[c] = 1;
      cur.pop();
      if (n >= cap) return;
    }
  };
  rec();
  return { n, first };
}

/** でたらめ成功率（正確）。「いま作れる むれ」を 一様に でたらめに えらび つづけて ぜんぶ うまる 確率。
 *  こたえが 1 通りなので、こたえの むれを えらびつづけた ときだけ 成功。 */
export function randomSuccess(P: Puz, sol: number[][]): number {
  const gi = sol.map((s) => P.groups.findIndex((g) => g.key === s.join(',')));
  const m = gi.length;
  const memo = new Map<number, number>();
  const all = P.groups;
  const rec = (removed: number): number => {
    if (removed === (1 << m) - 1) return 1;
    const hit = memo.get(removed);
    if (hit !== undefined) return hit;
    let flo = 0;
    let fhi = 0;
    for (const c of P.cats) {
      if (c < 32) flo |= 1 << c;
      else fhi |= 1 << (c - 32);
    }
    for (let q = 0; q < m; q++) if (removed & (1 << q)) {
      flo &= ~all[gi[q]!]!.lo;
      fhi &= ~all[gi[q]!]!.hi;
    }
    let alive = 0;
    for (const g of all) if ((g.lo & flo) === g.lo && (g.hi & fhi) === g.hi) alive++;
    let sum = 0;
    for (let q = 0; q < m; q++) if (!(removed & (1 << q))) sum += rec(removed | (1 << q));
    const v = sum / alive;
    memo.set(removed, v);
    return v;
  };
  return rec(0);
}

// ---- ヒント ----
export type Hint =
  | { kind: 'move'; rule: number; name: string; cells: number[]; group: number[]; text: string }
  | { kind: 'mistake'; cells: number[]; text: string }
  | { kind: 'done' };

/** formed = いま できている むれ。sol = こたえ */
export function hintFor(P: Puz, formed: number[][], sol: number[][]): Hint {
  const free = freeFrom(P, formed);
  if (!P.cats.some((c) => free[c])) return { kind: 'done' };
  const solKeys = new Set(sol.map((s) => s.join(',')));
  for (const g of formed) {
    const key = [...g].sort((a, b) => a - b).join(',');
    if (!solKeys.has(key)) return { kind: 'mistake', cells: g.slice(), text: 'この むれは ちがうかも。タップして ほどいてみよう' };
  }
  const st = nextStep(P, free);
  if (st && st !== 'contra') {
    const g = P.groups[st.group]!.cells;
    let cells = [st.cat];
    if (st.chain.length) {
      const top = Math.max(...st.chain.map((e) => e.rule));
      const set = new Set<number>();
      for (const e of st.chain) if (e.rule === top) for (const c of e.why) set.add(c);
      cells = [...set];
      if (cells.length > 9) cells = cells.slice(0, 9);
      if (top === 4 || top === 3 || top === 2) cells = [...new Set([st.cat, ...cells])].slice(0, 9);
    }
    return { kind: 'move', rule: st.rule, name: RULE_NAME[st.rule]!, cells, group: g.slice(), text: '' };
  }
  // 手筋で 決まらない ときは こたえから（まず 起こらない）
  const rest = sol.find((s) => s.every((c) => free[c]));
  if (rest) return { kind: 'move', rule: 0, name: '', cells: [rest[0]!], group: rest.slice(), text: 'ここに むれが できるよ' };
  return { kind: 'done' };
}

export const isSolved = (P: Puz, formed: number[][]): boolean => !P.cats.some((c) => freeFrom(P, formed)[c]);

/** 選んだ 猫（順番つき）が むれに なるか。ng の 理由も 返す */
export function checkGroup(P: Puz, cells: number[]): 'ok' | 'size' | 'type' | 'apart' {
  if (cells.length !== P.k) return 'size';
  const t = new Set(cells.map((c) => P.type[c]!));
  if (t.size !== P.k) return 'type';
  const seen = new Set<number>([cells[0]!]);
  const q = [cells[0]!];
  for (let i = 0; i < q.length; i++) for (const d of P.nb[q[i]!]!) if (cells.includes(d) && !seen.has(d)) {
    seen.add(d);
    q.push(d);
  }
  return seen.size === cells.length ? 'ok' : 'apart';
}

// ---- ワールド ----
export const WORLD_TEXT: { name: string; teach: string; tips: string[] }[] = [
  { name: 'ふたいろ', teach: 'ちがう 2 匹で むれ', tips: ['となりどうしの ちがう 2 匹で むれを つくろう', '角の 猫は となりが すくない。そこから 決めよう', '入れる むれが ひとつの 猫から 決めると らく', '決めた むれは はずして、のこりを 見よう', 'ぜんぶ むれに 入れたら クリア'] },
  { name: 'のこされる ねこ', teach: 'のこされる ねこ', tips: ['むれを 作った あと、ひとりぼっちに なる 猫は いない？', 'この むれを 作ると のこされる 猫が 出る ―― なら 作れない', 'まわりの 猫を 先に 見よう', 'ひとりぼっちの 猫を 作らない ように', 'のこされる 猫を さがそう'] },
  { name: 'さんしょく', teach: '3 しゅるいで むれ', tips: ['3 しゅるい 1 匹ずつで むれ。つながって いれば 形は 自由', 'まっすぐでも L 字でも OK', '角や はしの 猫から 見よう', '空きマスは 猫の いない あな', 'ぜんぶ むれに 入れたら クリア'] },
  { name: 'かずが あわない', teach: 'かずが あわない', tips: ['むれを 作った あと、のこりの 猫の かずを 種類ごとに 数えよう', '種類の かずが ちがう 場所が できたら その むれは 作れない', 'へやが 分かれた ときに 数えよう', 'のこりの かたまりを 数える', 'かずを そろえよう'] },
  { name: 'ひろい 盤', teach: 'ひろい 盤', tips: ['3 しゅるいの 大きな 盤。手筋を 組み合わせよう', 'こまったら ヒント', '手筋は ぜんぶ 使える', 'かずと のこされる ねこを 見くらべよう', 'ていねいに'] },
  { name: 'よんしょく', teach: '4 しゅるいで むれ', tips: ['4 しゅるい 1 匹ずつ。T 字や L 字の 形も OK', '4 匹 つながって いれば 形は 自由', '角の 猫から 見よう', '4 しゅるいが そろう つながりは 少ない', 'ぜんぶ むれに 入れたら クリア'] },
  { name: 'おおきな よんしょく', teach: '大きな 4 しゅるい', tips: ['大きな 盤の 4 しゅるい', 'かずの 手筋が 効く', 'のこされる ねこに 気を つけて', 'ヒントで 手筋を 学ぼう', 'ていねいに'] },
  { name: 'かりおき', teach: 'かりおき', tips: ['ここは 「かりおき」。この むれを 作ったと して 進めて、行きづまったら 作れない', '手筋で 決まらない ときは かりおきを 使おう', '1 回の かりおきで 十分', 'あきらめずに', '最後の 試練'] },
];
export const tipFor = (wi: number, li: number): string => WORLD_TEXT[wi]!.tips[li] ?? '';
