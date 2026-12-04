// 公開版（または dev）で 各ワールドの 1 面目と 最終面を、320×568 の タッチだけで クリアする。
//   node scripts/touch-clear.mjs <url> [面,面,…]   既定: 1-1,1-5,2-1,2-5,…,8-1,8-5（16 面）
// こたえの むれを 1 つずつ、つながる 順に 猫を タップ（半分の むれは CDP の タッチで なぞる。一筆で なぞれない 形は タップ）。
import { readFileSync } from 'node:fs';
import { launch } from './pw.mjs';
const [url = 'http://localhost:5432', list] = process.argv.slice(2);
const worlds = JSON.parse(readFileSync(new URL('../src/levels.json', import.meta.url), 'utf8'));
const levels = Object.fromEntries(worlds.flatMap((w) => w.levels.map((l) => [l.id, l])));
const ids = list ? list.split(',') : [1, 2, 3, 4, 5, 6, 7, 8].flatMap((w) => [`${w}-1`, `${w}-5`]);
const b = await launch();
const ctx = await b.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const pg = await ctx.newPage();
const cdp = await ctx.newCDPSession(pg);
const errors = [];
pg.on('pageerror', (e) => errors.push(String(e)));
await pg.goto(`${url}/?mute#/`);
await pg.evaluate(() => { const d = {}; for (let w = 1; w <= 8; w++) for (let l = 1; l <= 5; l++) d[`${w}-${l}`] = { stars: 1 }; localStorage.setItem('murezukuri2:v1', JSON.stringify(d)); localStorage.removeItem('murezukuri2:save:v1'); });
const adj = (a, c, w) => Math.abs((a % w) - (c % w)) + Math.abs(Math.floor(a / w) - Math.floor(c / w)) === 1;
/** 一筆で なぞれる 順（ハミルトン 路）。なければ null */
const pathOf = (cells, w) => {
  const rec = (path) => {
    if (path.length === cells.length) return path;
    for (const c of cells) if (!path.includes(c) && adj(path[path.length - 1], c, w)) { const r = rec([...path, c]); if (r) return r; }
    return null;
  };
  for (const s of cells) { const r = rec([s]); if (r) return r; }
  return null;
};
/** 追加で つながる 順（タップ用） */
const treeOrder = (cells, w) => {
  const o = [cells[0]];
  while (o.length < cells.length) o.push(cells.find((c) => !o.includes(c) && o.some((x) => adj(x, c, w))));
  return o;
};
let pass = 0;
for (const id of ids) {
  const l = levels[id];
  await pg.goto(`${url}/?mute#/play/${id}`);
  await pg.reload();
  await pg.waitForSelector('.board');
  await pg.waitForTimeout(300);
  const g = await pg.evaluate(() => { const bd = document.querySelector('.board'), r = bd.getBoundingClientRect(); return { x: r.left + +bd.dataset.gx, y: r.top + +bd.dataset.gy, t: +bd.dataset.t, w: r.width, vw: innerWidth }; });
  const pos = (i) => [g.x + ((i % l.w) + 0.5) * g.t, g.y + (Math.floor(i / l.w) + 0.5) * g.t];
  const t0 = Date.now();
  let dragged = 0;
  for (let q = 0; q < l.sol.length; q++) {
    const cells = l.sol[q];
    const path = q % 2 === 1 ? pathOf(cells, l.w) : null;
    if (path) {
      dragged++;
      const pts = [];
      for (let a = 0; a < path.length - 1; a++) { const [x0, y0] = pos(path[a]); const [x1, y1] = pos(path[a + 1]); for (let s = 0; s < 4; s++) pts.push([x0 + ((x1 - x0) * s) / 4, y0 + ((y1 - y0) * s) / 4]); }
      pts.push(pos(path[path.length - 1]));
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts[0][0], y: pts[0][1], id: 1 }] });
      for (const [x, y] of pts.slice(1)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: 1 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await pg.waitForTimeout(40);
    } else {
      for (const c of treeOrder(cells, l.w)) { const [x, y] = pos(c); await pg.touchscreen.tap(x, y); }
    }
  }
  await pg.waitForSelector('.game-message:not([hidden])', { timeout: 6000 }).catch(() => {});
  const done = await pg.evaluate(() => !document.querySelector('.game-message').hidden);
  const stars = await pg.evaluate(() => document.querySelector('.message-stars')?.textContent ?? '');
  if (done) pass++;
  console.log(`${id} ${done ? 'クリア' : '×未クリア'} ${stars} なぞり ${dragged}/${l.sol.length} むれ ${Date.now() - t0}ms 盤幅${Math.round(g.w)}/${g.vw}`);
}
console.log(`${pass}/${ids.length}`, errors.length ? `pageerror: ${errors.join(' / ')}` : 'pageerror なし');
await b.close();
process.exit(pass === ids.length && !errors.length ? 0 : 1);
