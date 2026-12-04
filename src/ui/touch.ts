// タッチの 判定（画面に 依存しない 純粋な 部分）。game.ts と 測定（scripts/touch-sim.ts）が 同じ ものを 使う。
//   タップ: 動きが TAP_PX 以内なら、触って いる あいだの 重心の マスを 1 回 えらぶ（マスの ふちの すぐ 近くは えらばない）。
//   なぞり: DRAG_PX 以上 動いたら はじまる。はじめの マスは 触りはじめから その 時点までの 重心で 決める（最初の 一点の ぶれに 引きずられない）。
//     そのあとは 指の 軌跡を 細かく 補間して、通った 猫の マスを じゅんに 返す。となりの マスへ 入るのは、ふちから DEAD だけ 中に 入って から
//     （ふちの 上を ゆらゆらしても 行き来しない）。ななめに 突っ切った ときは、間の マスを おぎなう。あなの マスは とばす。
export interface Tune {
  DRAG_PX: number; // これ以上 動いたら なぞり
  TAP_PX: number; // これ以内なら タップ
  DEAD: number; // タップ: ふちから この 割合（マス単位）より 近い ときは えらばない
  EDGE: number; // なぞり: となりの マスに 入ったと みなす ふちからの 深さ（マス単位）
}
export const TUNE: Tune = { DRAG_PX: 26, TAP_PX: 30, DEAD: 0.12, EDGE: 0.2 };

export interface Env {
  t: number; // 1 マスの px
  w: number;
  h: number;
  cat(i: number): boolean; // 猫の いる マスか
  tune?: Tune;
}

/** 点(x,y)（盤の 左上が 0,0）の マス。盤の 外は -1 */
export function cellAt(x: number, y: number, t: number, w: number, h: number): number {
  const c = Math.floor(x / t);
  const r = Math.floor(y / t);
  return c < 0 || r < 0 || c >= w || r >= h ? -1 : r * w + c;
}

export type Up = { kind: 'tap'; cell: number } | { kind: 'drag' } | { kind: 'none' };

/** 指 1 本ぶんの 動き。move() は なぞりで 新しく 入った 猫の マスの 列を 返す。 */
export class Stroke {
  private env: Env;
  private tune: Tune;
  private x0: number;
  private y0: number;
  private px: number;
  private py: number;
  private sx: number;
  private sy: number;
  private cnt = 1;
  private far = 0;
  dragging = false;
  private cur = -1; // いまの マス（なぞり）
  constructor(env: Env, x: number, y: number) {
    this.env = env;
    this.tune = env.tune ?? TUNE;
    this.x0 = this.px = this.sx = x;
    this.y0 = this.py = this.sy = y;
  }
  /** 点 (x,y) が マス c の ふちから EDGE 以上 中に あるか */
  private inside(x: number, y: number, c: number, edge = this.tune.EDGE): boolean {
    const { t, w } = this.env;
    const e = edge * t;
    const lx = x - (c % w) * t;
    const ly = y - Math.floor(c / w) * t;
    return lx >= e && lx <= t - e && ly >= e && ly <= t - e;
  }
  private sample(x: number, y: number, out: number[], edge = this.tune.EDGE): void {
    const { t, w, h } = this.env;
    const raw = cellAt(x, y, t, w, h);
    if (raw < 0 || raw === this.cur) return;
    if (!this.env.cat(raw)) return;
    if (this.cur >= 0 && !this.inside(x, y, raw, edge)) return;
    if (this.cur >= 0) {
      const dc = Math.abs((raw % w) - (this.cur % w));
      const dr = Math.abs(Math.floor(raw / w) - Math.floor(this.cur / w));
      if (dc + dr === 2 && dc === 1) {
        // ななめ: 間の マス（どちらかの かど）を おぎなう
        const a = Math.floor(this.cur / w) * w + (raw % w);
        const b = Math.floor(raw / w) * w + (this.cur % w);
        const ok = [a, b].filter((q) => this.env.cat(q));
        if (!ok.length) return;
        const mid = ok.length === 1 ? ok[0]! : this.dist2(x, y, a) <= this.dist2(x, y, b) ? a : b;
        out.push(mid);
      } else if (dc + dr === 2) {
        // まっすぐ 2 マス とんだ: 間の マスを おぎなう
        const mid = (raw + this.cur) / 2;
        if (!this.env.cat(mid)) return;
        out.push(mid);
      } else if (dc + dr > 2) return; // とびすぎ（補間で 起きない はず）
    }
    this.cur = raw;
    out.push(raw);
  }
  private dist2(x: number, y: number, c: number): number {
    const { t, w } = this.env;
    const cx = (c % w) * t + t / 2;
    const cy = Math.floor(c / w) * t + t / 2;
    return (x - cx) ** 2 + (y - cy) ** 2;
  }
  private begin(out: number[]): void {
    const { t, w, h } = this.env;
    this.dragging = true;
    // はじめの マスは 触った 点の マス（動きだす まえの 一点）。タップの 重心は 使わない（動きだして から 重心を とると 先の マスに ずれる）
    const s = cellAt(this.x0, this.y0, t, w, h);
    if (s >= 0 && this.env.cat(s)) {
      this.cur = s;
      out.push(s);
    }
  }
  move(x: number, y: number): number[] {
    const out: number[] = [];
    this.sx += x;
    this.sy += y;
    this.cnt++;
    this.far = Math.max(this.far, Math.hypot(x - this.x0, y - this.y0));
    if (!this.dragging && this.far > this.tune.DRAG_PX) {
      this.begin(out);
      // 始点の マスから 今の 位置まで 補間して 追いつく
      this.walk(this.x0, this.y0, x, y, out);
    } else if (this.dragging) this.walk(this.px, this.py, x, y, out);
    this.px = x;
    this.py = y;
    return out;
  }
  private walk(ax: number, ay: number, bx: number, by: number, out: number[]): void {
    const dist = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(1, Math.ceil(dist / (this.env.t * 0.2)));
    for (let k = 1; k <= steps; k++) this.sample(ax + ((bx - ax) * k) / steps, ay + ((by - ay) * k) / steps, out);
  }
  /** 指を はなす。位置の 追いつき分は newCells に 入る */
  up(x: number, y: number): { result: Up; cells: number[] } {
    const cells = this.move(x, y);
    // なぞりの 最後: 指を はなした 点の マスは ふちの 深さを 問わず 受けいれる（ねらった マスに 届いたのに 手前で はなれる のを 防ぐ）
    if (this.dragging) {
      this.sample(x, y, cells, 0);
      return { result: { kind: 'drag' }, cells };
    }
    if (this.far > this.tune.TAP_PX) return { result: { kind: 'none' }, cells };
    const { t, w, h } = this.env;
    const cx = this.sx / this.cnt;
    const cy = this.sy / this.cnt;
    const i = cellAt(cx, cy, t, w, h);
    if (i < 0 || !this.env.cat(i)) return { result: { kind: 'none' }, cells };
    // ふちの すぐ そばは 迷う。ただし ふちの 向こうが 猫の いない マスなら 迷わない
    const D = this.tune.DEAD * t;
    const c = i % w;
    const r = Math.floor(i / w);
    const fx = cx - c * t;
    const fy = cy - r * t;
    const amb = (j: number): boolean => j >= 0 && this.env.cat(j);
    if (fx < D && c > 0 && amb(i - 1)) return { result: { kind: 'none' }, cells };
    if (fx > t - D && c < w - 1 && amb(i + 1)) return { result: { kind: 'none' }, cells };
    if (fy < D && r > 0 && amb(i - w)) return { result: { kind: 'none' }, cells };
    if (fy > t - D && r < h - 1 && amb(i + w)) return { result: { kind: 'none' }, cells };
    return { result: { kind: 'tap', cell: i }, cells };
  }
}
