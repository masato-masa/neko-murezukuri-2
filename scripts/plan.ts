// 面の 設計図（build-levels と audit が 共有）。全 100 面を 1 本の 山に ならべる（ワールドは なし）。
// 難しさは 条件では なく 重みで 寄せる: 面ごとの 目標の 段（tier）と でたらめ成功率の めやす（oddsT = -log10）に 近い 候補を えらぶ。
// めやすは 1 面目 0.9 → 100 面目 7.8 の なめらかな 直線。盤の 大きさ・猫の 種類（K）・手筋の 段は、めやすに 合わせて 階段で 上げる。
export interface LevelPlan {
  n: number; // 通し番号（1 始まり）
  w: number;
  h: number;
  k: number;
  holes: number; // あな（猫の いない マス）の 数。猫の 数が K の 倍数に なるように
  tier: number; // 目標の 手筋の 段（その 面を 解くのに 必要な いちばん 高い 段）
  oddsT: number; // でたらめ成功率の めやす（-log10）
}
export const COUNT = 100;
const O1 = 0.9;
const O100 = 7.8;
const oddsOf = (n: number): number => Math.round((O1 + ((O100 - O1) * (n - 1)) / (COUNT - 1)) * 100) / 100;
// 盤の 大きさ: [めやすの 上限, 幅, 高さ, あな]。めやすが 上限以下の あいだ 使う
const SIZES: Record<number, [number, number, number, number][]> = {
  2: [[1.1, 4, 4, 0], [1.4, 4, 5, 0], [9, 4, 6, 0]],
  3: [[2.2, 5, 5, 1], [2.9, 5, 6, 0], [3.6, 6, 6, 0], [9, 6, 7, 0]],
  4: [[4.4, 6, 6, 0], [5.2, 7, 7, 1], [6.2, 7, 8, 0], [99, 8, 8, 0]],
};
const kOf = (n: number): number => (n <= 12 ? 2 : n <= 44 ? 3 : 4);
const tierOf = (n: number): number => (n <= 20 ? 1 : n <= 44 ? 2 : n <= 80 ? 3 : 4);
export const PLAN: LevelPlan[] = Array.from({ length: COUNT }, (_, i) => {
  const n = i + 1;
  const k = kOf(n);
  const o = oddsOf(n);
  const [, w, h, holes] = SIZES[k]!.find((s) => o <= s[0])!;
  return { n, w, h, k, holes, tier: tierOf(n), oddsT: o };
});
