// むれづくり専用のホーム絵とアイコンを、ChatGPT が描いた猫の顔 6 枚（src/art/face0〜5）と草・毛糸から組む。
// なかまあつめ（クッションで眠る 3 匹）と見た目を分けるため（2026-12-11）。  node scripts/make-hero.mjs
import { createRequire } from 'node:module';
const sharp = createRequire(import.meta.url)('sharp');

const art = (n) => `src/art/${n}.webp`;
const W = 720, H = 600;
const face = async (n, s) => sharp(art(n)).resize({ width: s }).png().toBuffer();

async function hero() {
  const S = 236;
  const spots = [
    ['face3', 175, 175], ['face0', 360, 150], ['face2', 545, 175], // 奥の列
    ['face5', 250, 330], ['face1', 450, 330], // 手前の列
    ['face4', 360, 440],
  ];
  const layers = [];
  for (const [n, cx, cy] of spots) {
    const b = await face(n, S);
    const m = await sharp(b).metadata();
    layers.push({ input: b, left: Math.round(cx - (m.width ?? S) / 2), top: Math.round(cy - (m.height ?? S) / 2) });
  }
  const grass = await sharp(art('grass')).resize({ width: 150 }).png().toBuffer();
  const yarn = await sharp(art('yarn')).resize({ width: 130 }).png().toBuffer();
  layers.unshift({ input: grass, left: 40, top: 430 }, { input: yarn, left: 560, top: 440 });
  layers.push({ input: await sharp(art('grass')).resize({ width: 120 }).png().toBuffer(), left: 520, top: 470 });
  await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(layers)
    .webp({ quality: 92 })
    .toFile('src/art/herd-faces.webp');
}

const bg = (size, round) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eaf8dc"/><stop offset="1" stop-color="#c7e8ad"/></linearGradient></defs>` +
      (round ? `<rect width="${size}" height="${size}" fill="#f4f7ec"/><rect x="${size * 0.05}" y="${size * 0.05}" width="${size * 0.9}" height="${size * 0.9}" rx="${size * 0.22}" fill="url(#g)" stroke="#a9cf8c" stroke-width="${size * 0.02}"/>` : `<rect width="${size}" height="${size}" fill="url(#g)"/>`) +
      '</svg>',
  );
async function icon(size, name, { round, fill }) {
  const w = Math.round(size * fill);
  const herd = await sharp('src/art/herd-faces.webp').resize({ width: w }).png().toBuffer();
  await sharp(bg(size, round)).composite([{ input: herd, gravity: 'centre' }]).png({ compressionLevel: 9 }).toFile(`public/${name}`);
}

await hero();
for (const [size, name] of [[192, 'icon-192.png'], [512, 'icon-512.png'], [180, 'apple-touch-icon.png'], [64, 'favicon.png']]) await icon(size, name, { round: true, fill: 0.8 });
await icon(512, 'icon-maskable-512.png', { round: false, fill: 0.66 });
console.log('hero + icons done');
