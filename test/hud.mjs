// Puts the screen in play through its hardest moments on every device it should fit, and fails when two parts touch or one leaves the screen.
// Run after a build: npm run build && node test/hud.mjs [folder for screenshots] [devices, such as phone,mac] [moments, such as full,armed]
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { chromium } from 'playwright-core';

const shots = process.argv[2], only = process.argv[3]?.split(','), some = process.argv[4]?.split(',');
if (shots) mkdirSync(shots, { recursive: true });
// The part of the screen the page gets, in points, and what the notch and the home bar take from it: top, right, bottom, left.
const DEVICES = [
  ['phone-upright', 440, 956, [62, 0, 34, 0]], ['phone-sideways', 956, 440, [0, 62, 21, 62]],
  ['phone-safari-upright', 440, 760, [0, 0, 0, 0]], ['phone-safari-sideways', 832, 365, [0, 0, 21, 0]], ['phone-small-upright', 375, 667, [20, 0, 0, 0]], ['phone-small-sideways', 667, 375, [0, 0, 0, 0]],
  ['ipad-mini-upright', 744, 1133, [24, 0, 20, 0]], ['ipad-mini-sideways', 1133, 744, [32, 0, 20, 0]],
  ['ipad-pro-upright', 834, 1194, [24, 0, 20, 0]], ['ipad-pro-sideways', 1194, 834, [24, 0, 20, 0]], ['ipad-old-sideways', 1024, 768, [20, 0, 0, 0]], ['ipad-half', 590, 810, [24, 0, 20, 0]],
  ['mac', 1470, 830, [0, 0, 0, 0]], ['mac-full', 1470, 956, [0, 0, 0, 0]], ['mac-small-window', 1100, 620, [0, 0, 0, 0]], ['mac-large', 1920, 1080, [0, 0, 0, 0]],
];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.bin': 'application/octet-stream' };
const files = createServer((q, r) => { const path = q.url.split('?')[0].slice(1) || 'index.html'; try { const body = readFileSync(join('dist', path)); r.setHeader('content-type', types[extname(path)] ?? 'text/plain'); r.end(body); } catch { r.statusCode = 404; r.end(); } });
await new Promise(ok => files.listen(0, ok));

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: +(process.env.SHARP ?? 0.15), hasTouch: true, serviceWorkers: 'block' });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
const cdp = await page.context().newCDPSession(page);
await page.goto(`http://localhost:${files.address().port}/`);
await page.waitForSelector('#choices button');
await page.tap('[data-id=new]');
await page.waitForTimeout(1000);
await page.tap('#skip');
await page.waitForFunction(() => window.horizon.game.cutscene === null, null, { timeout: 60000 });
await page.waitForSelector('#tour:not(.hide)');
await page.tap('#tourSkip');

/** Each moment sets the game up; what it returns is said on the radio and as a short message. */
const MOMENTS = {
  'on-foot': () => {},
  'full': () => {
    const g = window.horizon.game, s = g.s, d = g.deposits.find(d => d.amount > 0);
    Object.keys(s.mined).forEach(k => { s.mined[k] = 5; s.stores[k] = 1240; });
    s.crew = 3; s.oxygen = 0.2; s.body.dose = 0.9; s.body.health = 0.24;
    s.x = d.x - 3; s.z = d.z;
    s.rover = { kind: 'heavy', x: d.x - 4, z: d.z + 3, heading: 0, charge: 0.1, cargo: structuredClone(s.pack) };
  },
  'base': () => {
    const s = window.horizon.game.s, kinds = ['solar', 'workshop', 'depot', 'foundry', 'battery', 'habitat', 'solar', 'workshop'];
    s.buildings = kinds.map((kind, i) => ({ id: i + 1, kind, x: 30 * Math.cos(i * 0.78), z: 30 * Math.sin(i * 0.78), angle: 0, built: i % 2 ? 0.4 : 1, charge: 0, jobs: [] }));
    s.nextId = 20; s.crew = 2;
  },
  'driving': () => { const s = window.horizon.game.s; s.x = 20; s.z = 20; s.rover = { x: 20, z: 20, heading: 0, charge: 0.8, cargo: structuredClone(s.pack) }; s.inRover = true; },
  'placing': () => { window.horizon.game.placing = { kind: 'solar', turn: 0, x: 0, z: 0, angle: 0, problem: '' }; },
  'laying-roads': () => { window.horizon.game.paving = { from: null, near: null, piece: null, problem: '', laid: [] }; },
  'laying-a-cable': () => { window.horizon.game.cabling = { from: null, to: null, pieces: 0, joined: false, problem: '' }; },
  'armed': () => { const g = window.horizon.game, out = g.arms && 'pistol'; if (out) { g.arms.out = out; g.s.rover = { x: g.s.x + 3, z: g.s.z, heading: 0, charge: 0.8, cargo: structuredClone(g.s.pack) }; } },
  'laying-walls': () => { const g = window.horizon.game; if ('walling' in g) g.walling = { from: null, pieces: [], problem: '', laid: [] }; },
  'at-a-place': () => { const s = window.horizon.game.s; s.missions = { at: { life: 'garden', zero: 'camp' }, follow: 'life', studied: ['mat'] }; s.x = -221; s.z = 243; },
  'aboard': () => { const s = window.horizon.game.s; s.x = s.z = 0; },
  'solar-warning': () => { const s = window.horizon.game.s; s.body.dose = 0.6; s.big = { next: 1e9, now: { kind: 'solar', from: s.time - 60, start: s.time + 170, end: s.time + 400, strength: 1 } }; },
  'package-coming': () => { const s = window.horizon.game.s; s.loot = { seen: [], left: {}, count: 0, drop: { x: 250, z: 60, near: { x: 260, z: 90 }, wide: 110, gear: 'massDamper', left: { circuit: 5 } } }; s.big = { next: 1e9, now: { kind: 'drop', from: s.time - 60, start: s.time + 90, end: s.time + 110, strength: 1 } }; },
  'package-found': () => { const s = window.horizon.game.s; s.loot = { seen: [], left: {}, count: 0, drop: { x: 250, z: 60, near: { x: 260, z: 90 }, wide: 110, gear: 'massDamper', left: { circuit: 5 }, down: true, seen: true } }; s.missions = { at: { drop: 'fetch' }, follow: 'drop' }; s.x = 250; s.z = 63; },
  'meteorites': () => { const s = window.horizon.game.s; s.big = { next: 1e9, now: { kind: 'meteors', from: s.time - 400, start: s.time - 200, end: s.time + 1500, strength: 0.01, on: true } }; },
  'dust-storm': () => { const s = window.horizon.game.s; s.big = { next: 1e9, now: { kind: 'dust', from: s.time - 400, start: s.time - 200, end: s.time + 1500, strength: 1, on: true } }; },
  // Three of them at close quarters, with a rifle in hand and a wound.
  'attack': () => {
    const g = window.horizon.game, s = g.s;
    s.upgrades = { rifle: true }; s.arms = { primary: 'rifle', loaded: {} }; g.arms.out = 'rifle'; s.body.health = 0.3; s.crew = 3;
    s.wild = { met: true, killed: 4, raids: 2, cleared: {}, raid: { x: s.x + 4, z: s.z - 14, waiting: ['skitter', 'skitter', 'breaker'], size: 12, t: 0 } };
    s.big = { next: 1e9, now: { kind: 'attack', from: s.time - 100, start: s.time, end: null, strength: 1 } };
  },
  // At the wheel with the cannon out, and the largest of them ahead.
  'boss': () => {
    const g = window.horizon.game, s = g.s;
    s.upgrades = { rover: true, cannon: true }; s.x = -915; s.z = -569; s.rover = { x: s.x, z: s.z, heading: -Math.PI / 2, charge: 0.1, cargo: structuredClone(s.pack) }; s.inRover = true; g.cannon.out = true;
    s.wild = { met: true, killed: 9, raids: 0, cleared: {} };
  },
};
/** Everything on the screen that says or does something, and which pairs touch. */
const clashes = () => {
  const parts = [];
  const add = (name, e) => { if (!e || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return; const r = e.getBoundingClientRect(); if (r.width > 1 && r.height > 1) parts.push({ name, l: r.left, t: r.top, r: r.right, b: r.bottom, over: e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow !== 'visible' }); };
  for (const id of ['commander', 'dial', 'bearing', 'menu', 'fps', 'radio', 'toast', 'suit', 'bars', 'bodyNote', 'place', 'roadTools', 'wallTools', 'warning']) add(id, document.getElementById(id));
  add('stores', document.getElementById('stores'));
  for (const e of document.querySelectorAll('#goal > *')) add('goal', e);
  for (const e of document.querySelectorAll('#lines .line')) add('lines', e);
  add('callout', document.querySelector('#callout > div')); add('marker', document.getElementById('marker'));
  for (const e of document.querySelectorAll('#actions button')) add('button ' + e.id, e);
  for (const e of document.querySelectorAll('#timers > div')) add('sign', e);
  for (const e of document.querySelectorAll('.line')) if (e.checkVisibility() && parseFloat(getComputedStyle(e.children[0], '::before').width) < 10) out.push(`no symbol: ${e.textContent}`);
  // Words within one line must not run into each other either.
  const out = [], ink = e => { const w = document.createRange(); w.selectNodeContents(e); return w.getBoundingClientRect(); };
  for (const e of document.querySelectorAll('#stores > div')) if (e.checkVisibility() && ink(e).width > e.clientWidth + 1) out.push(`${e.textContent} is too wide for its place`);
  for (const l of document.querySelectorAll('.line, .needs div')) { const a = l.querySelector('span'), b = l.querySelector('b'); if (a?.checkVisibility() && b.checkVisibility() && ink(a).right > ink(b).left && ink(a).width > 0) out.push(`words run together: ${l.textContent}`); }
  // On a tablet the objective and the five minerals stand in the true middle of the screen.
  if (document.documentElement.dataset.fit === 'tablet') {
    const five = [...document.querySelectorAll('#stores:not(.tucked) > div')].filter(e => e.checkVisibility()).slice(0, 5).map(e => e.getBoundingClientRect()), goal = document.querySelector('#goal > b');
    if (five.length === 5 && Math.abs(five[0].left + five[4].right - innerWidth) > 4) out.push(`the minerals are ${Math.round((five[0].left + five[4].right - innerWidth) / 2)} off the middle`);
    if (goal.checkVisibility() && Math.abs(ink(goal).left + ink(goal).right - innerWidth) > 4) out.push(`the objective is ${Math.round((ink(goal).left + ink(goal).right - innerWidth) / 2)} off the middle`);
  }
  const round = name => /^(button|dial|menu|suit|stick)/.test(name);
  parts.forEach((a, i) => {
    if (a.l < -1 || a.t < -1 || a.r > innerWidth + 1 || a.b > innerHeight + 1) if (a.name !== 'sign') out.push(`${a.name} leaves the screen (${[a.l, a.t, a.r, a.b].map(Math.round)})`);
    for (const b of parts.slice(i + 1)) {
      if (a.name === b.name || (a.name === 'sign' && b.name === 'sign')) continue;
      const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
      if (w <= 1 || h <= 1) continue;
      if (round(a.name) && round(b.name)) { const d = Math.hypot((a.l + a.r - b.l - b.r) / 2, (a.t + a.b - b.t - b.b) / 2); if (d >= (a.r - a.l + b.r - b.l) / 2 - 1) continue; }
      out.push(`${a.name} over ${b.name} (${Math.round(w)}x${Math.round(h)})`);
    }
  });
  return [...new Set(out)];
};

const LONG = {
  title: 'Build an assembly workshop', text: 'It makes tools and vehicles from parts. Carry cable from the ship and connect it to a line that has power, then bring the materials.',
  radio: 'Commander, the array is on line and the numbers look good from here. Bring the parts over to the workshop when you can, and keep an eye on your oxygen. Horizon control out.',
  toast: 'Saving is not working on this device. Make a backup from the title screen.',
};
/** The same moment with the longest words there are. */
const talk = words => {
  const g = window.horizon.game, goal = document.getElementById('goal').children;
  g.events.push({ type: 'radio', text: words.radio }, { type: 'toast', text: words.toast, time: 60 });
  goal[1].textContent = words.title; (goal[2].querySelector('.words') ?? goal[2]).textContent = words.text;
  goal[3].innerHTML = ['Metal plate', 'Glass', 'Electronics', 'Structural parts'].map(n => `<div style="--share:.5">${document.querySelector('#stores .symbol').outerHTML}<span>${n}</span><b>12<small>/24</small></b><i></i></div>`).join('');
  document.getElementById('goal').classList.remove('brief');
};
const wait = ms => page.waitForTimeout(ms);
const settle = async () => { await page.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 300))))); };
const failed = [];
async function look(device, moment) {
  let found = await page.evaluate(clashes);
  if (found.length) { await settle(); found = await page.evaluate(clashes); } // something may just have been fading out
  if (shots) await page.screenshot({ path: join(shots, `${device}-${moment}.png`) });
  if (found.length) failed.push(`${device}, ${moment}:\n    ${found.join('\n    ')}`);
}
const start = await page.evaluate(() => structuredClone(window.horizon.game.s));
for (const [name, width, height, [top, right, bottom, left]] of DEVICES) {
  if (only && !only.some(o => name.startsWith(o))) continue;
  const touch = !name.startsWith('mac');
  await page.setViewportSize({ width, height });
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, right, bottom, left } });
  await page.evaluate(touch => window.horizon.hand(touch), touch);
  for (const [moment, set] of Object.entries(MOMENTS)) {
    if (some && !some.includes(moment)) continue;
    await page.evaluate(s => { const g = window.horizon.game; Object.assign(g.s, structuredClone(s)); delete g.s.big; delete g.s.wild; g.placing = g.paving = g.cabling = null; if (g.arms) g.arms.out = null; if (g.cannon) g.cannon.out = false; if (g.walling) g.walling = null; g.events.push({ type: 'radio', text: '' }); }, start);
    await page.evaluate(set);
    await settle();
    await look(name, moment);
    await page.evaluate(() => document.getElementById('goal').classList.add('brief'));
    if (moment === 'full' || moment === 'laying-roads' || moment === 'solar-warning' || moment === 'attack' || moment === 'boss') { await page.evaluate(talk, LONG); await settle(); await look(name, moment + '-talking'); }
  }
}
// The tour lights up every part, and its card stays on the screen, on all of them.
for (const [name, width, height, [top, right, bottom, left]] of DEVICES) {
  if ((only && !only.some(o => name.startsWith(o))) || (some && !some.includes('tour'))) continue;
  await page.setViewportSize({ width, height });
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, right, bottom, left } });
  await page.evaluate(([touch, s]) => { window.horizon.hand(touch); const g = window.horizon.game; Object.assign(g.s, s); delete g.s.big; delete g.s.wild; g.placing = g.paving = g.cabling = null; }, [!name.startsWith('mac'), start]);
  await page.waitForFunction(() => document.querySelector('#warning').classList.contains('hide')); // or it stands where the objective should be
  await page.evaluate(() => { window.horizon.game.s.toured = false; });
  await page.waitForSelector('#tour:not(.hide)');
  await settle();
  const bad = [], count = +/of (\d+)/.exec(await page.textContent('#tourCard'))[1];
  if (count < 9) bad.push(`only ${count} stops`);
  for (let i = 0; i < count; i++) {
    const off = await page.evaluate(() => { const r = document.getElementById('tourCard').getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight; });
    if (off) bad.push(`the card of stop ${i + 1} leaves the screen`);
    await page.click('#tourNext');
  }
  if (bad.length) failed.push(`${name}, tour: ${bad.join(', ')}`);
}
await browser.close();
files.close();
assert.deepEqual(errors, []);
assert.equal(failed.length, 0, 'parts of the screen touch:\n  ' + failed.join('\n  '));
console.log('Nothing touches on any screen.');
