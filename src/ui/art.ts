// 盤の 外の 絵は ChatGPT が 描いた 画像（images.ts）。盤の 猫・むれは draw.ts。
import { staticBoard } from './draw.ts';
import { GROUP_COLORS, GROUP_LINES, THEMES, type Theme } from './theme.ts';
import { URL_ART } from './images.ts';

export { INK } from './theme.ts';

/** ヘルプ・凡例用の 絵。kind: sleep（できた むれ）/ worry（のこされた 猫） */
export function pieceImg(kind: string): string {
  const src = kind === 'sleep' ? URL_ART.herdSleep : URL_ART.herdWorry;
  return `<img class="lg-img lg-${kind}" src="${src}" alt="" draggable="false" decoding="async" />`;
}

// あそびかた用の 4×3 の 例（3 しゅるい）。ぜんぶの 猫が 3 匹ずつの むれに なる
const DEMO = [0, 1, 2, 0, 2, 0, 1, 1, 1, 2, 0, 2];
const DEMO_GROUPS = [[0, 1, 2], [3, 7, 11], [4, 5, 6], [8, 9, 10]];
/** あそびかた用: 4×3 の 小さな 例（ばらばら → むれに わけた） */
export function demoSvg(theme: Theme = THEMES[0]!): string {
  const t = 26;
  const left = staticBoard(DEMO, 4, 3, t, { theme, p: 'dl', gl: 8, gt: 8 });
  const formed = DEMO_GROUPS.map((cells, i) => ({ cells, color: GROUP_COLORS[[1, 4, 5, 0][i]!]!, line: GROUP_LINES[[1, 4, 5, 0][i]!]! }));
  const right = staticBoard(DEMO, 4, 3, t, { theme, p: 'dr', gl: 8, gt: 8, formed });
  return `<svg viewBox="0 0 244 94" class="demo" aria-hidden="true"><g>${left}</g><path d="M115 47 h14 m-5 -6 l6 6 l-6 6" fill="none" stroke="#8a78b8" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /><g transform="translate(124 0)">${right}</g></svg>`;
}

/** ホームの 絵: 6 しゅるいの 猫の 顔が よりそう（ゆらゆら）。なかまあつめ（クッションの 3 匹）とは 別の 絵 */
export function heroHtml(): string {
  return `<div class="hero" role="img" aria-label="寄りそう 6 匹の猫の顔"><img class="hero-img" src="${URL_ART.herdFaces}" alt="" draggable="false" fetchpriority="high" /></div>`;
}
