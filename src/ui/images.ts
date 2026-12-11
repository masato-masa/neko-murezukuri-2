// ChatGPT が 描いた 絵（透明 WebP）。切り出しは scripts/slice-art.mjs（npm run art）。
// 盤に 出る 小さな 絵は ?inline で base64 に 埋める（盤を 描き直しても 読み込みで ちらつかない）。
import face0 from '../art/face0.webp?inline';
import face1 from '../art/face1.webp?inline';
import face2 from '../art/face2.webp?inline';
import face3 from '../art/face3.webp?inline';
import face4 from '../art/face4.webp?inline';
import face5 from '../art/face5.webp?inline';
import hole from '../art/hole.webp?inline';
import drop from '../art/drop.webp?inline';
import herdSleep from '../art/herd-sleep.webp';
import herdWorry from '../art/herd-worry.webp';
import herdFaces from '../art/herd-faces.webp';
import teaser from '../art/teaser.webp';
import yarn from '../art/yarn.webp';
import paw1 from '../art/paw1.webp';
import paw2 from '../art/paw2.webp';
import grass from '../art/grass.webp';
import sizes from '../art/sizes.json';

/** 毛色の 顔（6 毛色）。猫の 種類 0〜3 には、明るさの ちがう 4 毛色（オレンジ・白黒・クリーム・青灰）を あてる */
export const FACES = [face0, face1, face2, face3, face4, face5];
/** 種類 → 顔の 番号 */
export const TYPE_FACE = [2, 5, 1, 3];
export const faceIdx = (type: number): number => TYPE_FACE[type % TYPE_FACE.length]!;

export const SZ = sizes as unknown as Record<string, [number, number]>;
export const PIECE = { hole, drop };
export const URL_ART = { herdSleep, herdWorry, herdFaces, teaser, yarn, paw1, paw2, grass };
export const SCATTER = [yarn, paw1, paw2, teaser, grass, paw1, yarn];
