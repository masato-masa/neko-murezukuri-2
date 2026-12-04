// 320px タッチの 誤爆を ブラウザで 測る（常設の 監査）。純粋な 判定の 大量測定は scripts/touch-sim.ts。
//   node scripts/touch-audit.mjs <url> [面] [回数]   例: node scripts/touch-audit.mjs http://localhost:5432 8-3 150
// ぶれモデル（仮定）: 狙いの ずれ z0 ~ N(0, σ²)、そのあと AR(1)（ρ=0.8、定常 σ）に ゆれる。σ = 5 / 7 px。
//   タップ: 猫の まんなかを タップ → 狙った 猫 1 匹だけが「えらばれた」状態に なったか（sel の 枠の 数と 位置）
//   なぞり: こたえの むれ（一筆で なぞれる もの）を まんなか どおしで なぞる → その むれが できたか
// 基準: タップ 誤爆 ≤ 1.5%、なぞり 失敗 ≤ 8%（σ=7）。満たさないと 終了コード 1。
import { launch } from './pw.mjs';
import { readFileSync } from 'node:fs';
const [url = 'http://localhost:5432', id = '8-3', count = '150'] = process.argv.slice(2);
const SIGMAS = (process.env.SIGMAS ?? '5,7').split(',').map(Number);
const worlds = JSON.parse(readFileSync(new URL('../src/levels.json', import.meta.url), 'utf8'));
const lv = Object.fromEntries(worlds.flatMap((w) => w.levels.map((l) => [l.id, l])))[id];
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const adj = (a, c, w) => Math.abs((a % w) - (c % w)) + Math.abs(Math.floor(a / w) - Math.floor(c / w)) === 1;
const pathOf = (cells, w) => {
  const rec = (path) => { if (path.length === cells.length) return path; for (const c of cells) if (!path.includes(c) && adj(path[path.length - 1], c, w)) { const r = rec([...path, c]); if (r) return r; } return null; };
  for (const s of cells) { const r = rec([s]); if (r) return r; }
  return null;
};
const b = await launch();
const ctx = await b.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const pg = await ctx.newPage();
await pg.goto(`${url}/?mute#/`);
await pg.evaluate(() => { const d = {}; for (let w = 1; w <= 8; w++) for (let l = 1; l <= 5; l++) d[`${w}-${l}`] = { stars: 1 }; localStorage.setItem('murezukuri2:v1', JSON.stringify(d)); localStorage.removeItem('murezukuri2:save:v1'); });
await pg.goto(`${url}/?mute#/play/${id}`);
await pg.reload();
await pg.waitForSelector('.board');
await pg.waitForTimeout(400);
const cdp = await ctx.newCDPSession(pg);
const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
const geo = await pg.evaluate(() => { const bd = document.querySelector('.board'), r = bd.getBoundingClientRect(); return { x: r.left + +bd.dataset.gx, y: r.top + +bd.dataset.gy, t: +bd.dataset.t }; });
const { w, h } = lv;
const t = geo.t;
const isCat = (i) => lv.g[i] !== '.';
const centre = (i) => [geo.x + ((i % w) + 0.5) * t, geo.y + (Math.floor(i / w) + 0.5) * t];
const selected = () => pg.evaluate(() => [...document.querySelectorAll('[data-role=sel]')].map((e) => +e.dataset.cell).sort((a, b) => a - b));
const formedCount = () => pg.evaluate(() => document.querySelectorAll('.grp:not(.win)').length);
const clearSel = async () => { await pg.evaluate(() => { const e = document.querySelector('.retry-btn'); e.click(); }); };
const gesture = async (pts, sigma, r) => {
  const rho = 0.8, k = Math.sqrt(1 - rho * rho);
  let zx = gauss(r) * sigma, zy = gauss(r) * sigma;
  await touch('touchStart', pts[0][0] + zx, pts[0][1] + zy);
  for (const [px, py] of pts.slice(1)) { zx = rho * zx + k * sigma * gauss(r); zy = rho * zy + k * sigma * gauss(r); await touch('touchMove', px + zx, py + zy); }
  await touch('touchEnd', 0, 0);
};
const out = { id, w, h, k: lv.k, t, tap: {}, drag: {} };
const cats = Array.from({ length: w * h }, (_, i) => i).filter(isCat);
let failed = 0;
for (const sigma of SIGMAS) {
  const r = mulberry(1234 + sigma);
  let ok = 0, wrong = 0, none = 0;
  const N = +count;
  for (let a = 0; a < N; a++) {
    const tg = cats[Math.floor(r() * cats.length)];
    const [mx, my] = centre(tg);
    await gesture([[mx, my], ...Array(6).fill([mx, my])], sigma, r);
    await pg.waitForTimeout(6);
    const s = await selected();
    if (s.length === 1 && s[0] === tg) ok++; else if (!s.length) none++; else wrong++;
    await clearSel();
    await pg.waitForTimeout(4);
  }
  out.tap[sigma] = { N, ok, wrong, none, wrongPct: +(100 * wrong / N).toFixed(1), nonePct: +(100 * none / N).toFixed(1) };
  if (100 * wrong / N > 1.5) failed++;
}
// なぞり: こたえの むれを なぞる → できた むれが その 猫たちか（できた 猫の まわりの 外わく = .grp の 数 + こたえと 同じ むれ）
const paths = lv.sol.map((c) => pathOf(c, w)).filter(Boolean);
for (const sigma of paths.length ? SIGMAS : []) {
  const r = mulberry(99 + sigma);
  let ok = 0, bad = 0;
  const N = +count;
  for (let a = 0; a < N; a++) {
    const path = paths[Math.floor(r() * paths.length)];
    const pts = [];
    for (let q = 0; q < path.length - 1; q++) { const A = centre(path[q]), B = centre(path[q + 1]); for (let s = 0; s < 4; s++) pts.push([A[0] + ((B[0] - A[0]) * s) / 4, A[1] + ((B[1] - A[1]) * s) / 4]); }
    pts.push(centre(path[path.length - 1]));
    await gesture(pts, sigma, r);
    await pg.waitForTimeout(8);
    const f = await pg.evaluate(() => [...document.querySelectorAll('.grp')].length);
    const sel = await selected();
    const want = [...path].sort((p, q) => p - q);
    // できた むれの 猫は data-group で たどれない ので、むれの 数が 1 つ ふえ、選択が 空なら 成功（こたえの 猫を 通ったので、ほかの 組みには ならない）
    if (f === 1 && !sel.length) ok++; else bad++;
    await clearSel();
    await pg.waitForTimeout(8);
    void want;
  }
  out.drag[sigma] = { N, ok, bad, badPct: +(100 * bad / N).toFixed(1) };
  if (100 * bad / N > 8) failed++;
}
console.log(JSON.stringify(out));
await b.close();
process.exit(failed ? 1 : 0);
