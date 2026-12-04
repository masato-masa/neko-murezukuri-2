// 375×667 の スクリーンショット（home / はじめ / 途中（むれが いくつか + 選んでいる 途中）/ クリア / 遊びかた）。見た目の 確認用。
//   node scripts/shots.mjs <url> <出力フォルダ> [面,面,…]
import { readFileSync, mkdirSync } from 'node:fs';
import { launch } from './pw.mjs';
const [url = 'http://localhost:5432', out = 'shots', list = '3-3'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const worlds = JSON.parse(readFileSync(new URL('../src/levels.json', import.meta.url), 'utf8'));
const levels = Object.fromEntries(worlds.flatMap((w) => w.levels.map((l) => [l.id, l])));
const b = await launch();
const ctx = await b.newContext({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const pg = await ctx.newPage();
const errors = [];
pg.on('pageerror', (e) => errors.push(String(e)));
pg.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await pg.goto(`${url}/?mute#/`);
await pg.evaluate(() => { const d = {}; for (let w = 1; w <= 8; w++) for (let l = 1; l <= 5; l++) d[`${w}-${l}`] = { stars: 2 }; localStorage.setItem('murezukuri2:v1', JSON.stringify(d)); localStorage.removeItem('murezukuri2:save:v1'); });
await pg.reload();
await pg.waitForTimeout(800);
await pg.screenshot({ path: `${out}/home.png` });
await pg.goto(`${url}/?mute#/select`);
await pg.waitForTimeout(500);
await pg.screenshot({ path: `${out}/select.png`, fullPage: true });
const adj = (a, c, w) => Math.abs((a % w) - (c % w)) + Math.abs(Math.floor(a / w) - Math.floor(c / w)) === 1;
const order = (cells, w) => { const o = [cells[0]]; while (o.length < cells.length) o.push(cells.find((c) => !o.includes(c) && o.some((x) => adj(x, c, w)))); return o; };
for (const id of list.split(',')) {
  const l = levels[id];
  await pg.goto(`${url}/?mute#/play/${id}`);
  await pg.reload();
  await pg.waitForSelector('.board');
  await pg.waitForTimeout(500);
  await pg.screenshot({ path: `${out}/start-${id}.png` });
  const g = await pg.evaluate(() => { const bd = document.querySelector('.board'), r = bd.getBoundingClientRect(); return { x: r.left + +bd.dataset.gx, y: r.top + +bd.dataset.gy, t: +bd.dataset.t }; });
  const tap = async (i) => pg.touchscreen.tap(g.x + ((i % l.w) + 0.5) * g.t, g.y + (Math.floor(i / l.w) + 0.5) * g.t);
  const half = Math.ceil(l.sol.length / 2);
  for (let q = 0; q < half; q++) for (const c of order(l.sol[q], l.w)) await tap(c);
  const nx = order(l.sol[half], l.w);
  for (const c of nx.slice(0, Math.max(1, l.k - 1))) await tap(c);
  await pg.waitForTimeout(700);
  await pg.screenshot({ path: `${out}/mid-${id}.png` });
  await pg.tap('.hint-btn');
  await pg.waitForTimeout(500);
  await pg.screenshot({ path: `${out}/hint-${id}.png` });
  for (const c of nx) await tap(c);
  for (let q = half + 1; q < l.sol.length; q++) for (const c of order(l.sol[q], l.w)) { if (q === l.sol.length - 1 && c === order(l.sol[q], l.w).at(-1)) await pg.waitForTimeout(100); await tap(c); }
  await pg.waitForTimeout(350);
  await pg.screenshot({ path: `${out}/clear-${id}.png` });
  await pg.waitForTimeout(1800);
  await pg.screenshot({ path: `${out}/clear-${id}-late.png` });
}
await pg.goto(`${url}/?mute#/play/${list.split(',')[0]}`);
await pg.reload();
await pg.waitForSelector('.board');
await pg.tap('.help-btn');
await pg.waitForTimeout(700);
await pg.screenshot({ path: `${out}/help.png` });
console.log(errors.length ? `error: ${errors.join(' / ')}` : 'error なし');
await b.close();
