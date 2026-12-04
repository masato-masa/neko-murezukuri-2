// 盤の 絵。ゲーム・ホーム・遊びかたが 同じ 描き方を 使う（文字列の SVG を 返す 純粋な 関数）。
// 猫の 顔（ChatGPT 製）+ 種類の しるし（● ▲ ■ ◆）。できた むれは 淡い 色の ぬり + ふとい 外わく。
import { SYMBOLS } from '../logic.ts';
import { MARK_COLORS, deepen, type Theme } from './theme.ts';
import { FACES, PIECE, SZ, TYPE_FACE, faceIdx } from './images.ts';

const f = (x: number): string => String(Math.round(x * 100) / 100);
const FONT = "var(--font),'Noto Sans JP','Yu Gothic',system-ui,sans-serif";

export const rrect = (x: number, y: number, w: number, h: number, r: number): string => `M${f(x + r)} ${f(y)}H${f(x + w - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w)} ${f(y + r)}V${f(y + h - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w - r)} ${f(y + h)}H${f(x + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x)} ${f(y + h - r)}V${f(y + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(y)}Z`;
const box = (x: number, y: number, w: number, h: number): string => `M${f(x)} ${f(y)}H${f(x + w)}V${f(y + h)}H${f(x)}Z`;

/** 絵（<svg> の 中に 1 回）。p は ページの 中で かぶらない 接頭辞。絵は <use> で 何度でも 置く */
export function defsSvg(p: string): string {
  let o = '<defs>';
  TYPE_FACE.forEach((fi) => {
    if (!o.includes(`id="${p}face${fi}"`)) o += `<image id="${p}face${fi}" href="${FACES[fi]}" width="${SZ[`face${fi}`]![0]}" height="${SZ[`face${fi}`]![1]}"/>`;
  });
  for (const k of ['hole', 'drop'] as const) o += `<image id="${p}${k}" href="${PIECE[k]}" width="${SZ[k]![0]}" height="${SZ[k]![1]}"/>`;
  return `${o}</defs>`;
}

/** 絵（defs の <image>）を 中心 (cx, cy)・長辺 len で 置く。rot は 度 */
function put(p: string, k: string, cx: number, cy: number, len: number, rot = 0): string {
  const [w, h] = SZ[k]!;
  const s = len / Math.max(w, h);
  return `<use href="#${p}${k}" transform="translate(${f(cx)} ${f(cy)})${rot ? ` rotate(${rot})` : ''} scale(${Math.round(s * 1e4) / 1e4}) translate(${-w / 2} ${-h / 2})"/>`;
}

/** 種類の しるし（マスの 右下の 小さな 丸に ● ▲ ■ ◆） */
export function mark(type: number, cx: number, cy: number, r: number): string {
  return `<g class="mk"><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="#fff" stroke="${MARK_COLORS[type]}" stroke-width="${f(Math.max(1, r * 0.2))}"/><text x="${f(cx)}" y="${f(cy + r * 0.36)}" text-anchor="middle" font-size="${f(r * 1.15)}" font-weight="800" fill="${MARK_COLORS[type]}" font-family="${FONT}">${SYMBOLS[type]}</text></g>`;
}

export interface FormedIn {
  cells: number[];
  color: string;
  line?: string;
}
export interface BoardIn {
  w: number;
  h: number;
  t: number;
  gl: number;
  gt: number;
  type: ArrayLike<number>; // -1 = あな
  formed: FormedIn[];
  sel?: number[]; // 選んでいる 途中（順番）
  stranded?: ReadonlySet<number>;
  fresh?: ReadonlySet<number>; // できたばかりの むれ（formed の 番号）
  theme: Theme;
  p: string;
  motion?: boolean;
  tray?: boolean;
}

export function boardLayers(b: BoardIn): { cells: string; cats: string; sel: string } {
  const { w, h, t, gl, gt, theme, p } = b;
  const N = w * h;
  const g = Math.max(1.2, t * 0.06);
  const i0 = g / 2;
  const r = t * 0.25;
  const ox = (i: number): number => gl + (i % w) * t;
  const oy = (i: number): number => gt + Math.floor(i / w) * t;
  let cells = '';
  if (b.tray !== false) cells += `<rect x="${f(gl - 4)}" y="${f(gt - 4)}" width="${f(w * t + 8)}" height="${f(h * t + 8)}" rx="11" fill="${theme.tray}" stroke="${theme.trayEdge}" stroke-width="1.2"/>`;
  let base = '';
  let holes = '';
  for (let i = 0; i < N; i++) {
    if (b.type[i]! < 0) {
      const x = ox(i) + i0;
      const y = oy(i) + i0;
      const s = t - g;
      holes += `<g data-role="hole" data-cell="${i}"><path d="${rrect(x, y, s, s, r)}" fill="${theme.trayEdge}" opacity=".7"/>${put(p, 'hole', ox(i) + t / 2, oy(i) + t * 0.54, t * 0.86)}</g>`;
    } else base += rrect(ox(i) + i0, oy(i) + i0, t - g, t - g, r);
  }
  cells += `<path d="${base}" fill="${theme.tile}"/>${holes}`;
  // できた むれ
  const owner = new Int16Array(N).fill(-1);
  b.formed.forEach((fm, gi) => fm.cells.forEach((c) => (owner[c] = gi)));
  b.formed.forEach((fm, gi) => {
    let d = '';
    for (const i of fm.cells) {
      d += rrect(ox(i) + i0, oy(i) + i0, t - g, t - g, r);
      const c = i % w;
      const rr = Math.floor(i / w);
      const same = (j: number): boolean => owner[j] === gi;
      const right = c < w - 1 && same(i + 1);
      const down = rr < h - 1 && same(i + w);
      if (right) d += box(ox(i) + t - i0 - r, oy(i) + i0, 2 * i0 + 2 * r, t - g);
      if (down) d += box(ox(i) + i0, oy(i) + t - i0 - r, t - g, 2 * i0 + 2 * r);
      if (right && down && same(i + w + 1)) d += box(ox(i) + t - r, oy(i) + t - r, 2 * r, 2 * r);
    }
    const ow = Math.max(1.6, t * 0.07);
    const line = fm.line ?? deepen(fm.color, 0.4);
    cells += `<g class="grp${b.fresh?.has(gi) ? ' fresh' : ''}" data-group="${gi}"><path d="${d}" fill="${line}" stroke="${line}" stroke-width="${f(ow * 2)}" stroke-linejoin="round"/><path d="${d}" fill="${fm.color}"/></g>`;
  });
  // 猫
  let cats = '';
  const motion = b.motion !== false;
  for (let i = 0; i < N; i++) {
    const ty = b.type[i]!;
    if (ty < 0) continue;
    const inGroup = owner[i]! >= 0;
    const worry = !inGroup && !!b.stranded?.has(i);
    const len = t * (inGroup ? 0.74 : 0.8);
    const cx = t / 2;
    const cy = t * (inGroup ? 0.5 : 0.48);
    let face = put(p, `face${faceIdx(ty)}`, cx, cy, len, worry ? -8 : 0);
    if (worry) face = `<g class="face-worry">${face}</g><g class="sweat">${put(p, 'drop', t * 0.8, t * 0.22, t * 0.2)}</g>`;
    const cls = `pc${inGroup && motion ? ' purr' : ''}`;
    cats += `<g transform="translate(${f(ox(i))} ${f(oy(i))})" data-role="cat" data-cell="${i}" data-type="${ty}"><g class="${cls}" style="--pd:${(i * 137) % 900}ms">${face}</g>${mark(ty, t * 0.8, t * 0.8, t * 0.15)}</g>`;
  }
  // 選んでいる 途中
  let sel = '';
  const s = b.sel ?? [];
  if (s.length) {
    const pts = s.map((i) => `${f(ox(i) + t / 2)},${f(oy(i) + t / 2)}`);
    if (s.length > 1) sel += `<polyline points="${pts.join(' ')}" fill="none" stroke="#7a63d0" stroke-opacity=".5" stroke-width="${f(t * 0.26)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    for (const i of s) sel += `<rect class="sel-in" x="${f(ox(i) + 1.5)}" y="${f(oy(i) + 1.5)}" width="${f(t - 3)}" height="${f(t - 3)}" rx="${f(t * 0.24)}" fill="#fff" fill-opacity=".38" stroke="#7a63d0" stroke-width="${f(Math.max(2.2, t * 0.07))}" data-role="sel" data-cell="${i}"/>`;
  }
  return { cells, cats, sel };
}

/** 盤を まるごと 描く（SVG の 中身）。ホーム・遊びかたの 見本用 */
export function staticBoard(type: number[], w: number, h: number, t: number, o: { theme: Theme; p: string; gl: number; gt: number; formed?: FormedIn[]; tray?: boolean }): string {
  const L = boardLayers({ w, h, t, gl: o.gl, gt: o.gt, type, formed: o.formed ?? [], theme: o.theme, p: o.p, motion: false, tray: o.tray });
  return defsSvg(o.p) + L.cells + L.cats;
}
