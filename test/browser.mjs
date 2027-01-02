// Plays the built game in a real browser at iPad size, then cuts the connection and kills the app.
// Run after a build: npm run build && node test/browser.mjs [folder for screenshots] [parts, such as newGame,updating]
// Without a graphics card the full picture draws very slowly, so this runs at 0.4 sharpness. For clear screenshots: SHARP=1 node test/browser.mjs
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { chromium } from 'playwright-core';

const shots = process.argv[2] || mkdtempSync(join(tmpdir(), 'horizon-'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.bin': 'application/octet-stream', '.webmanifest': 'application/manifest+json' };
const old = readFileSync(new URL('./prototype-save.json', import.meta.url), 'utf8');
const shot = (page, name) => page.screenshot({ path: join(shots, name + '.png') });
const state = page => page.evaluate(() => { const g = window.horizon.game; return g && structuredClone(g.s); });

/** A fresh device: its own web server and its own browser storage. */
async function device() {
  const server = { newer: false, pictures: Promise.resolve(), broken: false };
  const files = createServer(async (q, r) => {
    const path = q.url.split('?')[0].replace(/^\/game\//, '');
    if (path.endsWith('.jpg')) await server.pictures;
    if (server.broken && path.endsWith('.js')) { r.statusCode = 404; return r.end(); }
    try { r.setHeader('content-type', types[extname(path || 'index.html')] ?? 'text/plain'); const body = readFileSync(join('dist', path || 'index.html')); r.end(path === 'sw.js' && server.newer ? body + '// newer' : body); } catch { r.statusCode = 404; r.end(); }
  });
  await new Promise(ok => files.listen(0, ok));
  const url = `http://localhost:${files.address().port}/game/`, profile = mkdtempSync(join(tmpdir(), 'horizon-profile-'));

  const errors = [], outside = [];
  async function open() {
    const context = await chromium.launchPersistentContext(profile, {
      channel: 'chrome', viewport: { width: 1180, height: 820 }, deviceScaleFactor: +(process.env.SHARP ?? 0.4), hasTouch: true, acceptDownloads: true,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
    const page = context.pages()[0] ?? await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (!r.url().startsWith(url) && !/^(data|blob):/.test(r.url())) outside.push(r.url()); });
    await page.goto(url);
    await page.waitForSelector('#choices button');
    return { context, page };
  }
  return { files, open, errors, outside, server, url };
}

async function newGame() {
  const { files, open, errors, outside } = await device();
  const { context, page } = await open();
  await page.waitForFunction(() => /Ready to play offline/.test(document.querySelector('#appState').textContent), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  await shot(page, '1-title');

  // A new game by touch, in the first empty slot.
  assert.equal(await page.locator('[data-id=resume]').count(), 0, 'nothing to continue yet');
  await page.tap('[data-id=settings]');
  await page.tap('[data-id=fps]');
  assert.equal(await page.getAttribute('[data-id=fps]', 'aria-checked'), 'true');
  await shot(page, '1b-settings');
  await page.tap('[data-id=fps]');
  await page.tap('#shut');
  await page.tap('[data-id=new]');
  await page.waitForTimeout(1500);
  await shot(page, '3-landing');
  await page.tap('#skip');
  await page.waitForFunction(() => window.horizon.game.cutscene === null, null, { timeout: 60000 });
  // The tour of the screen starts by itself, stops time, and comes only once.
  await page.waitForSelector('#tour:not(.hide)');
  const still = (await state(page)).time;
  await shot(page, '3b-tour');
  assert.match(await page.textContent('#tourCard'), /1 of 9.*Your objective/s);
  for (let i = 0; i < 9; i++) await page.tap('#tourNext');
  assert.equal(await page.locator('#tour:not(.hide)').count(), 0, 'the tour ends');
  assert.ok((await state(page)).time - still < 2, 'the tour stops time');
  assert.equal((await state(page)).toured, undefined);
  // The minerals fold away and come back.
  await page.tap('#tuck');
  assert.equal(await page.locator('#stores [data-res=iron]:visible, #stores > div:visible').count(), 0);
  await page.tap('#tuck');
  assert.ok(await page.locator('#stores > div:visible').count() >= 6);
  const touch = await context.newCDPSession(page);
  const finger = (type, ...p) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: p.map(([x, y, id]) => ({ x, y, id })) });
  const start = await state(page);
  await finger('touchStart', [200, 550, 1]);
  await finger('touchMove', [200, 480, 1]);
  await page.waitForTimeout(1200);
  await finger('touchMove', [260, 490, 1]);
  await page.waitForTimeout(500);
  await shot(page, '4-walking');
  await finger('touchEnd');
  const walked = await state(page);
  assert.ok(Math.hypot(walked.x - start.x, walked.z - start.z) > 1, 'the left thumb moves the commander');
  await finger('touchStart', [800, 400, 2]);
  await finger('touchMove', [900, 420, 2]);
  await finger('touchEnd');

  // Mine by holding the large button.
  await page.evaluate(() => { const g = window.horizon.game, d = g.deposits[0]; g.s.x = d.x - 3; g.s.z = d.z; });
  await page.waitForSelector('#action:not(.hide)');
  const box = await page.locator('#action').boundingBox();
  await finger('touchStart', [box.x + 50, box.y + 50, 3]);
  await page.waitForFunction(() => /\d:\d\d until/.test(document.querySelector('#callout.busy:not(.hide)')?.textContent), null, { timeout: 60000 });
  await page.waitForFunction(() => window.horizon.game.s.pack.iron >= 3, null, { timeout: 60000 });
  await shot(page, '5-mining');
  await finger('touchEnd');
  await page.waitForTimeout(300);
  const rest = (await state(page)).pack.iron;
  await page.waitForTimeout(1500);
  assert.equal((await state(page)).pack.iron, rest, 'letting go stops mining');

  // At the ship nothing moves until it is picked. Two things go in at once, and the suit is filled by hand.
  await page.evaluate(() => { const g = window.horizon.game, c = g.ship.circles[0]; Object.assign(g.s.pack, { iron: 12, silica: 6, ice: 2 }); g.s.oxygen = 0.4; const out = 1 + (c.r + 1) / Math.hypot(c.x, c.z); g.s.x = c.x * out; g.s.z = c.z * out; });
  await page.waitForFunction(() => window.horizon.game.use?.kind === 'ship');
  await shot(page, '5b-at-the-ship');
  await page.tap('#action');
  await page.tap('[data-id="pick:mine:iron"]');
  await page.tap('[data-id="pick:mine:silica"]');
  await page.evaluate(() => { const r = document.querySelector('input[data-item=iron]'); r.value = '7'; r.dispatchEvent(new Event('input', { bubbles: true })); });
  await shot(page, '5c-ship-hold');
  await page.tap('[data-id="go:mine"]');
  const moved = await state(page);
  assert.deepEqual([moved.pack.iron, moved.pack.silica, moved.pack.ice, moved.stores.iron, moved.stores.silica], [5, 0, 2, 7, 6]);
  await page.tap('[data-id=air]');
  await page.waitForFunction(() => window.horizon.game.s.oxygen > 0.6, null, { timeout: 60000 });

  // Scanning puts more deposits on the map, and then has to rest.
  const known = await page.evaluate(() => window.horizon.game.found.size);
  await page.tap('#scan');
  await page.waitForFunction(n => window.horizon.game.found.size > n, known, { timeout: 15000 });
  assert.match(await page.textContent('#toast'), /Found|Nothing new/);
  await page.waitForFunction(() => document.querySelector('#scan').disabled, null, { timeout: 15000 });

  // Pausing stops time. Quit saves.
  await page.tap('#menu');
  const paused = (await state(page)).time;
  await page.waitForTimeout(600);
  assert.equal((await state(page)).time, paused, 'the menu pauses the game');
  await shot(page, '6-menu');
  await page.tap('[data-id=quit]');
  await page.waitForFunction(() => /played/.test(document.querySelector('[data-id=resume]')?.textContent));
  await shot(page, '6b-continue');
  await page.tap('[data-id=resume]');
  await page.waitForFunction(() => window.horizon.game?.s.corp === 'helix');

  assert.deepEqual(errors, []);
  assert.deepEqual(outside, [], 'nothing loads from another site');
  await context.close();
  files.close();
}

async function savesAndOffline() {
  const { files, open, errors, outside } = await device();
  let { context, page } = await open();
  await page.waitForFunction(() => /Ready to play offline/.test(document.querySelector('#appState').textContent), null, { timeout: 30000 });
  // The prototype's save is added, and bad text is refused.
  await page.tap('[data-id=load]');
  await page.tap('[data-id=import]');
  await page.fill('textarea', 'nonsense');
  await page.tap('[data-id=add]');
  assert.match(await page.textContent('#sheet [role=status]'), /not a Horizon One save/);
  await page.fill('textarea', old);
  await shot(page, '7-import');
  await page.tap('[data-id=add]');
  await page.waitForFunction(() => /foundry/.test(document.querySelector('[data-save="0"]')?.textContent));
  await shot(page, '8-load');
  await page.tap('[data-save="0"]');
  await page.waitForTimeout(3500);
  await shot(page, '9-base');

  // The commander menu: every slot shows, a tap picks one, and the tabs lead to the other menus.
  await page.tap('#commander');
  assert.equal(await page.locator('.slot').count(), 4, 'four places for armor');
  await page.tap('[data-id="part:equipment"]');
  assert.equal(await page.locator('.slot').count(), 4, 'one group is open at a time');
  await page.tap('[data-id=pack]');
  assert.equal(await page.getAttribute('[data-id=pack]', 'aria-pressed'), 'true');
  await page.waitForTimeout(1500);
  await shot(page, '9b-commander');
  await page.tap('[data-tab=base]');
  await page.tap('[data-id="see:battery"]');
  assert.match(await page.textContent('.detail'), /Stored on this line/);
  await page.waitForTimeout(1200);
  await shot(page, '9c-base');
  await page.tap('[data-tab=menu]');
  assert.equal(await page.textContent('#sheetTitle'), 'System');
  await page.tap('#shut');

  // A building's own menu: start something, and it gets done while the menu is open.
  await page.evaluate(() => { const g = window.horizon.game, b = g.s.buildings.find(b => b.kind === 'workshop'); Object.assign(g.s.pack, { lithium: 6, ironBar: 2 }); g.s.power = 40; g.events.push({ type: 'open', at: b.kind, building: b.id }); });
  await page.tap('[data-id="part:goods"]');
  await page.tap('[data-id="see:powerCell"]');
  await page.tap('[data-id=fill]');
  await page.tap('[data-id=make]');
  assert.match(await page.textContent('.job'), /Power cell/);
  await page.waitForFunction(() => /11:[0-5]\d/.test(document.querySelector('.job .meter b').textContent), null, { timeout: 60000 });
  await shot(page, '9d-workshop');
  await page.tap('[data-id="drop:0"]');
  assert.equal(await page.locator('.job').count(), 0);
  assert.equal((await state(page)).buildings.find(b => b.kind === 'workshop').tray.lithium, 6, 'taking it off the list gives everything back');
  // Its parts: the equipment as a tree, the levels, and the building itself with its cables.
  await page.tap('[data-id="part:gear"]');
  await page.tap('.node[data-id="see:own-pack"]');
  assert.match(await page.textContent('.detail'), /Carry 20 units/);
  assert.equal(await page.locator('.node').count(), 10);
  await page.tap('[data-id="part:levels"]');
  assert.match(await page.textContent('.detail'), /Workshop, level 2/);
  await page.tap('.node[data-id="see:level-3"]');
  assert.match(await page.textContent('.detail'), /Reach level 2 first/);
  await shot(page, '9d2-levels');
  await page.evaluate(() => { const g = window.horizon.game, b = g.s.buildings.find(b => b.kind === 'depot'); if (b) g.events.push({ type: 'open', at: b.kind, building: b.id }); else window.noDepot = true; });
  if (!await page.evaluate(() => window.noDepot)) {
    await page.waitForFunction(() => document.querySelector('#sheetTitle').textContent === 'Vehicle depot');
    await page.tap('.item[data-id="see:rover"]');
    await page.tap('.node[data-id="see:core"]');
    assert.match(await page.textContent('.detail h3'), /Core drill/);
    assert.equal(await page.getAttribute('.item[data-id="see:rover"]', 'aria-pressed'), 'true', 'an add-on stays under its vehicle');
  }
  await page.tap('[data-id="part:building"]');
  await page.tap('[data-id=cable]');
  await page.waitForFunction(() => window.horizon.game.cabling && document.querySelector('#second').textContent === 'Cancel');
  await page.tap('#second');

  // A locker: put something away and take it out again.
  await page.evaluate(() => { const g = window.horizon.game, b = g.s.buildings.find(b => b.kind === 'workshop'); g.s.pack.iron = 9; g.events.push({ type: 'open', at: b.kind, building: b.id, station: 'locker' }); });
  await page.tap('[data-id="pick:mine:iron"]');
  await page.tap('[data-id="go:mine"]');
  assert.equal((await state(page)).buildings.find(b => b.kind === 'workshop').chests.locker.iron, 9);
  await shot(page, '9e-locker');
  await page.tap('[data-id="all:theirs"]');
  await page.tap('[data-id="go:theirs"]');
  assert.match(await page.textContent('.detail'), /Empty/);
  await page.tap('#shut');

  // Radiation sickness: the bed in the medical center, and getting up too early.
  const spot = await page.evaluate(() => { const g = window.horizon.game, b = g.s.buildings.find(b => b.kind === 'workshop'), spot = { x: g.s.x, z: g.s.z }; b.kind = 'medical'; Object.assign(g.s, { x: b.x, z: b.z, power: 40 }); Object.assign(g.s.body, { health: 0.4, sick: true }); return spot; });
  await page.waitForFunction(() => /Lie down/.test(document.querySelector('#bodyNote').textContent));
  await page.evaluate(() => { const g = window.horizon.game, b = g.s.buildings.find(b => b.kind === 'medical'); g.events.push({ type: 'open', at: b.kind, building: b.id, station: 'bed' }); });
  await page.tap('[data-id=treat]');
  await page.waitForFunction(() => /Curing radiation sickness/.test(document.querySelector('#callout').textContent) && document.querySelector('#second').textContent === 'Get up');
  await shot(page, '9f-treatment');
  await page.tap('#second');
  await page.waitForFunction(() => window.horizon.game.s.body.treat === undefined);
  assert.equal((await state(page)).body.sick, true, 'getting up early cures nothing');
  await page.evaluate(spot => { const g = window.horizon.game; g.s.buildings.find(b => b.kind === 'medical').kind = 'workshop'; Object.assign(g.s, spot); g.s.body.health = 1; delete g.s.body.sick; }, spot);

  // Build a foundry and drive.
  await page.tap('#third');
  await page.waitForTimeout(300);
  await shot(page, '10-build');
  await page.tap('[data-id="part:power"]');
  await page.tap('[data-id="see:battery"]');
  assert.match(await page.textContent('.detail'), /Stores 60 kWh/);
  await page.tap('[data-id="see:solar"]');
  await page.tap('[data-id=solar]');
  await page.waitForTimeout(700);
  await shot(page, '11-placing');
  await page.tap('#second');
  await page.evaluate(() => { const g = window.horizon.game, r = g.s.rover; g.s.x = r.x + 3; g.s.z = r.z + 2; });
  await page.waitForFunction(() => document.querySelector('#second').textContent === 'Drive' && !document.querySelector('#second').classList.contains('hide'));
  await page.tap('#second');
  await page.waitForTimeout(2500);
  await shot(page, '12-rover');
  assert.equal((await state(page)).inRover, true);

  // Kill the app without warning and turn the network off. It must open and carry on.
  await page.evaluate(() => { window.horizon.game.s.stores.iron = 77; });
  await page.waitForFunction(() => window.horizon.game.saveTimer > 1);
  await page.waitForFunction(() => window.horizon.game.saveTimer < 1, null, { timeout: 60000 });
  await page.waitForTimeout(300);
  const before = await state(page);
  const crash = await context.newCDPSession(page);
  await crash.send('Browser.crash').catch(() => {});
  await context.close().catch(() => {});
  files.closeAllConnections();
  await new Promise(ok => files.close(ok));
  ({ context, page } = await open());
  await page.waitForTimeout(500);
  await page.tap('[data-id=load]');
  await page.tap('[data-save="0"]');
  await page.waitForTimeout(2500);
  const after = await state(page);
  assert.equal(after.stores.iron, 77, 'the save survives a force quit');
  assert.equal(after.inRover, true);
  assert.ok(after.played > before.played - 7, `lost ${before.played - after.played} seconds`);
  assert.ok(await page.evaluate(() => document.fonts.check('40px Michroma') && [...document.fonts].some(f => f.status === 'loaded')), 'fonts work offline');
  await shot(page, '13-offline');

  // Managing saves: backup out, delete, backup in.
  await page.tap('#menu');
  await page.tap('[data-id=quit]');
  await page.waitForSelector('#title:not(.hide)');
  await page.tap('[data-id=manage]');
  await shot(page, '13b-manage');
  await page.evaluate(() => { navigator.canShare = () => false; });
  const [file] = await Promise.all([page.waitForEvent('download'), page.tap('[data-id=file]')]);
  const text = readFileSync(await file.path(), 'utf8'), saved = () => page.locator('#choices [data-save]').count();
  await page.tap('[data-id=delete]');
  await shot(page, '13c-delete');
  await page.tap('[data-id=no]');
  assert.match(await page.textContent('.chosen h3'), /^Game 1$/, 'cancel deletes nothing');
  await page.tap('[data-id=delete]');
  await page.tap('[data-id=deleteYes]');
  await page.waitForSelector('#sheet', { state: 'hidden' });
  assert.equal(await page.locator('[data-id=manage], [data-id=resume]').count(), 0, 'nothing left to manage');
  await page.tap('[data-id=load]');
  assert.match(await page.textContent('#choices'), /No saved games/);
  for (let n = 1; n <= 5; n++) { await page.tap('[data-id=import]'); await page.fill('textarea', text); await page.tap('[data-id=add]'); await page.waitForFunction(n => document.querySelectorAll('#choices [data-save]').length === n, n); }
  await shot(page, '13d-five');

  // A name is shown as it was typed, also one that looks like code.
  await page.tap('[data-id=back]');
  await page.tap('[data-id=manage]');
  await page.tap('[data-id="see:1"]');
  await page.tap('[data-id=rename]');
  await page.fill('.typed', '<i>Mara</i> & "co"');
  await shot(page, '13e-rename');
  await page.press('.typed', 'Enter');
  await page.waitForFunction(() => document.querySelector('.chosen h3').textContent === '<i>Mara</i> & "co"');

  // Starting one over touches no other, and is stored before the landing is seen.
  await page.tap('[data-id=over]');
  await page.tap('[data-id=overYes]');
  await page.waitForFunction(() => window.horizon.game?.cutscene?.kind === 'landing');
  assert.equal((await state(page)).buildings.length, 0);
  await context.close();
  ({ context, page } = await open());
  await page.tap('[data-id=load]');
  assert.equal(await saved(), 5);
  assert.match(await page.textContent('[data-save="1"]'), /Mara/);
  assert.doesNotMatch(await page.textContent('[data-save="1"]'), /foundry/, 'back at the first objective');
  assert.match(await page.textContent('[data-save="2"]'), /foundry/);

  // A new game asks nothing and replaces nothing.
  await page.tap('[data-id=back]');
  await page.tap('[data-id=new]');
  await page.tap('#skip');
  await page.waitForFunction(() => window.horizon.game.cutscene === null, null, { timeout: 60000 });
  await page.tap('#tourSkip');
  await page.tap('#menu');
  await page.tap('[data-id=quit]');
  await page.waitForFunction(() => /Game 6/.test(document.querySelector('[data-id=resume]')?.textContent));
  await page.tap('[data-id=manage]');
  await page.evaluate(() => { navigator.canShare = () => false; });
  const [every] = await Promise.all([page.waitForEvent('download'), page.tap('[data-id=fileAll]')]);
  await page.tap('[data-id=all]');
  await page.tap('[data-id=allYes]');
  await page.waitForSelector('#sheet', { state: 'hidden' });
  await page.tap('[data-id=load]');
  assert.equal(await saved(), 0);
  // One file brings them all back, names included.
  await page.tap('[data-id=import]');
  await page.setInputFiles('#sheet input[type=file]', await every.path());
  await page.waitForFunction(() => /is ready/.test(document.querySelector('#sheet [role=status]').textContent));
  await page.tap('[data-id=add]');
  await page.waitForFunction(() => document.querySelectorAll('#choices [data-save]').length === 6);
  assert.match(await page.textContent('[data-save="1"]'), /Mara/);

  assert.deepEqual(errors, []);
  assert.deepEqual(outside, [], 'nothing loads from another site');
  await context.close();
  files.close();
}

async function otherScreens() {
  const { files, open, errors, outside } = await device();
  const { context, page } = await open();
  await page.waitForFunction(() => /Ready to play offline/.test(document.querySelector('#appState').textContent), null, { timeout: 30000 });
  await page.tap('[data-id=load]');
  await page.tap('[data-id=import]');
  await page.fill('textarea', old);
  await page.tap('[data-id=add]');
  await page.waitForSelector('[data-save="0"]:has-text("foundry")');
  // Portrait and phone.
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.tap('[data-id=back]');
  await page.waitForTimeout(700);
  await shot(page, '14-portrait-title');
  for (const [name, width, height] of [['14b-phone-title', 390, 844], ['14c-phone-landscape-title', 844, 390]]) { await page.setViewportSize({ width, height }); await page.waitForTimeout(700); await shot(page, name); }
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.tap('[data-id=load]');
  await page.tap('[data-save="0"]');
  await page.waitForTimeout(2000);
  await shot(page, '15-portrait');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(700);
  await shot(page, '16-phone');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(700);
  await shot(page, '17-phone-landscape');

  assert.deepEqual(errors, []);
  assert.deepEqual(outside, [], 'nothing loads from another site');
  await context.close();
  files.close();
}

async function updating() {
  // Update checks never finish in a browser opened with a kept profile, so this part opens the page in a plain one.
  const { files, url, server } = await device(), errors = [];
  const context = await chromium.launch({ channel: 'chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await context.newPage({ hasTouch: true });
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url);
  await page.waitForFunction(() => /Ready to play offline/.test(document.querySelector('#appState').textContent), null, { timeout: 30000 });
  server.newer = true; // a new version goes up
  await page.reload();
  await page.waitForSelector('[data-id=update]', { timeout: 40000 });
  await Promise.all([page.waitForEvent('load'), page.tap('[data-id=update]')]);
  await page.waitForFunction(() => document.querySelector('#appState').textContent === 'Ready to play offline.', null, { timeout: 30000 });
  await page.waitForTimeout(500);
  assert.equal(await page.locator('[data-id=update]').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
  files.close();
}

async function slowStart() {
  // The menu must not wait for the pictures of the ground, which take most of a minute on a slow connection.
  const { files, url, server } = await device(), errors = [];
  let arrive;
  server.pictures = new Promise(ok => { arrive = ok; });
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: +(process.env.SHARP ?? 0.4) });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForSelector('#choices button', { timeout: 30000 });
  await page.waitForFunction(() => /finer detail/.test(document.querySelector('#appState').textContent));
  await page.waitForTimeout(1500);
  await shot(page, '21-slow-before');
  arrive();
  await page.waitForFunction(() => /Ready to play offline/.test(document.querySelector('#appState').textContent), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  await shot(page, '22-slow-after');
  assert.deepEqual(errors, []);

  // When the game itself cannot be fetched, say so.
  server.broken = true;
  const other = await browser.newContext(), lost = await other.newPage();
  await lost.goto(url);
  await lost.waitForSelector('#appState button');
  assert.match(await lost.textContent('#appState'), /could not start/);
  await shot(lost, '23-could-not-start');
  await browser.close();
  files.close();
}

async function roadsAndLevels() {
  const { files, open, errors } = await device();
  const { context, page } = await open();
  await page.tap('[data-id=new]');
  await page.waitForTimeout(1500);
  await page.tap('#skip');
  await page.waitForFunction(() => window.horizon.game.cutscene === null, null, { timeout: 60000 });
  await page.tap('#tourSkip');
  await page.evaluate(() => { const g = window.horizon.game; for (const k in g.s.stores) g.s.stores[k] = 100; g.deposits.forEach(d => { d.amount = 0; }); });
  const touch = await context.newCDPSession(page);
  const finger = (type, ...p) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: p.map(([x, y]) => ({ x, y, id: 1 })) });
  const roads = async n => { await page.waitForFunction(n => window.horizon.game.s.roads.length === n, n, { timeout: 15000 }).catch(async () => { await shot(page, 'road-failed'); assert.fail(`expected ${n} roads: ${JSON.stringify(await page.evaluate(() => [window.horizon.game.s.roads, window.horizon.game.paving]))}`); }); };
  /** Draw from one place on the screen to another, or only touch one. */
  const draw = async (from, to = from) => { await finger('touchStart', from); await page.waitForTimeout(150); await finger('touchMove', to); await page.waitForTimeout(400); await finger('touchEnd'); };
  /** Where a place on the ground is on the screen. */
  const seen = (end, n) => page.evaluate(([end, n]) => { const p = window.horizon.game.s.roads.at(n)[end]; return window.horizon.onScreen(p); }, [end, n]);

  // A building cannot come first: the menu sends you to lay a road.
  await page.tap('#third');
  await page.tap('.detail [data-id=road]');
  await page.waitForSelector('#roadTools:not(.hide)');
  await page.waitForTimeout(2500); // the camera climbs
  await draw([590, 440], [500, 640]);
  await roads(1);
  assert.equal(await page.evaluate(() => document.querySelector('#hud').clientHeight), 820, 'the frame fills the screen');
  await shot(page, '18-road');
  await page.tap('#undoRoad');
  await roads(0);
  await draw([590, 440], [590, 620]);
  await roads(1);
  await page.tap('[data-road=straight]');
  await page.waitForTimeout(1500); // the camera follows the new end
  const [end, middle] = [await seen('b', -1), await seen('c', -1)];
  await draw(end, [end[0] + (end[0] - middle[0]) * 1.6, end[1] + (end[1] - middle[1]) * 1.6]); // straight on
  await roads(2);
  const laid = (await state(page)).roads;
  assert.ok(Math.hypot(laid[1].a.x - laid[0].b.x, laid[1].a.z - laid[0].b.z) < 0.01, 'the second piece carries on from the first');
  await page.tap('[data-road=remove]');
  await page.waitForTimeout(1500); // the camera follows the new end
  await draw(await seen('c', -1));
  await roads(1);
  await page.tap('#doneRoad');
  await page.waitForSelector('#roadTools', { state: 'hidden' });

  // Now a building stands beside it, with its entrance to the road.
  await page.evaluate(() => { const s = window.horizon.game.s, r = s.roads[0]; s.x = r.c.x; s.z = r.c.z; });
  await page.tap('#third');
  await page.tap('[data-id="part:control"]');
  await page.tap('[data-id="see:command"]');
  await page.tap('.detail [data-id=command]');
  await page.waitForFunction(() => window.horizon.game.placing?.problem === '', null, { timeout: 30000 });
  await shot(page, '19-entrance');
  await page.tap('#action');
  await page.waitForFunction(() => window.horizon.game.s.buildings.length === 1);

  // It is only marked out until its materials are carried in.
  await page.evaluate(() => { const g = window.horizon.game, b = g.s.buildings[0]; g.cabling = null; Object.assign(g.s.pack, { ironBar: 60, glass: 12, ice: 3 }); g.events.push({ type: 'open', at: b.kind, building: b.id }); });
  await page.tap('[data-id="put:ironBar"]');
  await shot(page, '19b-site');
  await page.tap('[data-id=all]');
  const site = await state(page);
  assert.deepEqual([site.buildings[0].fed.ironBar, site.buildings[0].fed.glass, site.pack.ironBar, site.pack.ice, site.buildings[0].built], [40, 12, 20, 3, 0]);
  await page.evaluate(() => { Object.assign(window.horizon.game.s.pack, { glass: 8, circuit: 10 }); });
  await page.tap('[data-id="put:glass"]');
  await page.tap('[data-id=all]');
  await page.waitForFunction(() => window.horizon.game.s.buildings[0].built > 0);
  await page.waitForTimeout(800);
  await shot(page, '19c-timer');
  assert.match(await page.textContent('#timers'), /5 h|6 h/);
  await page.evaluate(() => { const g = window.horizon.game, b = g.s.buildings[0]; for (const k in g.s.pack) g.s.pack[k] = 100; b.built = 1; g.cabling = null; g.s.cables.push({ a: b.id, b: 0 }); });
  await page.waitForTimeout(500);

  // Feed it: one resource, then the rest, and the work starts.
  await page.evaluate(() => { const g = window.horizon.game, b = g.s.buildings[0]; g.events.push({ type: 'open', at: b.kind, building: b.id, station: 'upgrade' }); });
  await page.tap('[data-id="feed:glass"]');
  assert.equal((await state(page)).buildings[0].fed.glass, 20);
  await page.tap('[data-id=all]');
  await page.waitForFunction(() => /Becoming level 2/.test(document.querySelector('.detail').textContent), null, { timeout: 30000 });
  await shot(page, '20-improving');
  await page.evaluate(() => { window.horizon.game.s.buildings[0].improving = 0.5; });
  await page.waitForFunction(() => /Level 3/.test(document.querySelector('.detail').textContent), null, { timeout: 60000 });
  assert.equal((await state(page)).buildings[0].level, 2);

  assert.deepEqual(errors, []);
  await context.close();
  files.close();
}

// The parts do not depend on each other, so they run side by side.
/** The ramp comes down, look at the flight deck, sleep, and wake early. */
async function aboard() {
  const { files, open, errors } = await device();
  const { context, page } = await open();
  await page.tap('[data-id=new]');
  await page.tap('#skip');
  await page.waitForFunction(() => window.horizon.game.cutscene === null, null, { timeout: 60000 });
  // The tour of the screen stops time until it is closed.
  await page.waitForSelector('#tour:not(.hide)');
  await page.tap('#tourSkip');
  // Beside the ship at dusk, at the foot of the ramp. x: to its left, z: to its nose.
  const stand = (x, z) => page.evaluate(([x, z]) => { const g = window.horizon.game, h = g.ship.heading; g.s.x = x * Math.cos(h) + z * Math.sin(h); g.s.z = z * Math.cos(h) - x * Math.sin(h); }, [x, z]);
  await page.evaluate(() => { window.horizon.game.s.time = 0.52 * 1440; });
  await stand(6.8, 2);
  await page.waitForFunction(() => window.horizon.game.ramp === 1, null, { timeout: 30000 });
  await shot(page, '20-ramp');
  await stand(0, 4.6);
  await page.waitForFunction(() => window.horizon.game.use?.station === 'helm', null, { timeout: 30000 });
  // A solar storm is on its way: the red panel counts down, and the alarm is sounded from here.
  await page.evaluate(() => { const s = window.horizon.game.s; s.big = { next: 1e9, now: { kind: 'solar', from: s.time - 60, start: s.time + 150, end: s.time + 300, strength: 1 } }; });
  await page.waitForFunction(() => /Solar storm/.test(document.getElementById('warning').textContent) && /2:\d\d/.test(document.getElementById('warning').textContent), null, { timeout: 30000 });
  await page.tap('#action');
  await page.waitForSelector('#sheet:not(.hide)');
  assert.match(await page.textContent('#sheet'), /Flight deck/);
  await shot(page, '21-flight-deck');
  await page.tap('#sheet [data-id=alarm]');
  await page.waitForFunction(() => window.horizon.game.s.big.alarm && /Stop the alarm/.test(document.getElementById('sheet').textContent), null, { timeout: 30000 });
  await page.evaluate(() => { window.horizon.game.s.big = undefined; });
  await page.tap('#shut');
  await stand(0, -4.6);
  await page.waitForFunction(() => window.horizon.game.use?.station === 'bunk', null, { timeout: 30000 });
  await page.tap('#action');
  await page.waitForSelector('#sleep:not(.hide)');
  const before = await state(page);
  await page.waitForFunction(t => window.horizon.game.s.time > t + 60, before.time, { timeout: 60000 });
  await shot(page, '22-asleep');
  await page.tap('#action');
  await page.waitForSelector('#sleep', { state: 'hidden' });
  assert.equal(await page.evaluate(() => window.horizon.game.sleep), null);
  assert.deepEqual(errors, []);
  await context.close();
  files.close();
}

/** Mark out a fence by hand, build it, raise it to stone, and repair it. */
async function defenses() {
  const { files, open, errors } = await device();
  const { context, page } = await open();
  await page.tap('[data-id=new]');
  await page.waitForTimeout(1500);
  await page.tap('#skip');
  await page.waitForFunction(() => window.horizon.game.cutscene === null, null, { timeout: 60000 });
  await page.tap('#tourSkip');
  await page.evaluate(() => { const g = window.horizon.game; g.deposits.forEach(d => { d.amount = 0; }); Object.assign(g.s, { x: 0, z: -34 }); });
  const touch = await context.newCDPSession(page), finger = (type, ...p) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: p.map(([x, y]) => ({ x, y, id: 1 })) });
  await page.waitForTimeout(1500);
  await page.tap('#third');
  await page.tap('[data-id="part:defense"]');
  await page.tap('[data-id=wall]');
  await page.waitForSelector('#wallTools:not(.hide)');
  await page.waitForTimeout(2500); // the camera climbs
  await finger('touchStart', [440, 420]); await page.waitForTimeout(150);
  await finger('touchMove', [720, 420]); await page.waitForTimeout(500);
  await shot(page, '30-fence');
  await finger('touchEnd');
  await page.waitForFunction(() => window.horizon.game.s.walls?.length > 0, null, { timeout: 15000 });
  await page.tap('#doneWall');
  await page.waitForSelector('#wallTools', { state: 'hidden' });

  // Bring the iron, and the fence stands.
  const beside = () => page.evaluate(() => { const g = window.horizon.game, w = g.s.walls[0]; g.s.x = (w.a.x + w.b.x) / 2; g.s.z = (w.a.z + w.b.z) / 2 + 1.2; for (const k in g.s.pack) g.s.pack[k] = 90; });
  await beside();
  await page.waitForFunction(() => window.horizon.game.use?.kind === 'wall', null, { timeout: 30000 });
  await page.tap('#action');
  await page.tap('[data-id=all]');
  await page.waitForFunction(() => window.horizon.game.s.walls[0].built > 0, null, { timeout: 30000 });
  await page.evaluate(() => { for (const w of window.horizon.game.s.walls) { w.built = 1; delete w.fed; } });

  // It comes down, is repaired, and then goes up a level.
  await page.evaluate(() => { window.horizon.game.s.walls[0].harm = 1; });
  await beside();
  await page.waitForFunction(() => window.horizon.game.use?.kind === 'wall' && !document.querySelector('#action').classList.contains('hide'), null, { timeout: 30000 });
  await page.tap('#action');
  assert.match(await page.textContent('#sheet'), /come down/);
  await page.tap('[data-id=mend]');
  await page.evaluate(() => { window.horizon.game.s.walls[0].mending = 0.2; });
  await page.waitForFunction(() => !(window.horizon.game.s.walls[0].harm > 0.01), null, { timeout: 30000 });
  await page.evaluate(() => window.horizon.game.events.push({ type: 'openWall', wall: window.horizon.game.s.walls[0].id }));
  await page.waitForSelector('[data-id=raise]:not([disabled])', { timeout: 30000 });
  await shot(page, '31-wall');
  await page.tap('[data-id=raise]');
  await page.tap('[data-id=all]');
  await page.waitForFunction(() => window.horizon.game.s.walls[0].improving !== undefined, null, { timeout: 30000 });
  assert.deepEqual(errors, []);
  await context.close();
  files.close();
}

/** A burrow with its creatures, somebody who dies, and somebody new who comes down. */
async function aliens() {
  const { files, open, errors } = await device();
  const { context, page } = await open();
  await page.tap('[data-id=new]');
  await page.waitForTimeout(800);
  await page.tap('#skip');
  await page.waitForFunction(() => window.horizon.game.cutscene === null, null, { timeout: 60000 });
  await page.waitForSelector('#tour:not(.hide)');
  await page.tap('#tourSkip');

  // They notice the commander, and a rifle brings one down.
  await page.evaluate(() => {
    const g = window.horizon.game, s = g.s;
    Object.assign(s, { x: 166, z: -596, heading: Math.atan2(-18, -12) });
    s.upgrades.rifle = true; s.arms = { primary: 'rifle', loaded: {} }; s.pack.ammo = 20;
    window.alive = setInterval(() => { s.body.health = Math.max(0.5, s.body.health); }, 50);
  });
  await page.waitForFunction(() => window.horizon.game.wild.all.some(a => a.goal), null, { timeout: 60000 });
  await page.tap('#arms');
  await page.waitForFunction(() => window.horizon.game.arms.aim !== null, null, { timeout: 30000 });
  await page.waitForFunction(() => /Skitter|Spitter|Burrow/.test(document.querySelector('#callout').textContent), null, { timeout: 30000 });
  await shot(page, '40-burrow');
  const box = await page.locator('#action').boundingBox(), touch = await context.newCDPSession(page);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 }] });
  await page.waitForFunction(() => window.horizon.game.s.wild?.killed > 0, null, { timeout: 60000 });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await shot(page, '41-down');

  // From the seat of the heavy rover the cannon hurts a boss, and what it leaves goes into the rover.
  await page.evaluate(() => {
    const g = window.horizon.game, s = g.s; g.arms.out = null;
    Object.assign(s.upgrades, { rover: true, cannon: true, siege: true });
    Object.assign(s, { x: -232 + 62, z: -804, inRover: true }); s.rover = { x: s.x, z: s.z, heading: -Math.PI / 2, charge: 1, cargo: { ...s.pack, ammo: 0 } };
    window.whole = setInterval(() => { s.rover.harm = 0; }, 50);
  });
  await page.waitForFunction(() => window.horizon.game.wild.all.some(a => a.what === 'matriarch'), null, { timeout: 30000 });
  await page.tap('#arms');
  await page.waitForFunction(() => document.querySelector('#action').textContent === 'Fire' && window.horizon.game.cannon.aim !== null, null, { timeout: 30000 });
  await page.evaluate(() => { for (const a of window.horizon.game.wild.all) if (a.what === 'matriarch') a.health = 250; });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 }] });
  await page.waitForFunction(() => window.horizon.game.s.wild.felled?.matriarch === 1, null, { timeout: 90000 });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await shot(page, '41-boss');
  await page.tap('#scan');
  await page.evaluate(() => { const g = window.horizon.game, o = g.s.wild.loot.at(-1); Object.assign(g.s.rover, { x: o.x + 3, z: o.z }); Object.assign(g.s, { x: o.x + 3, z: o.z }); });
  await page.waitForFunction(() => document.querySelector('#action').textContent === 'Collect', null, { timeout: 30000 });
  await page.tap('#action');
  await page.waitForFunction(() => window.horizon.game.s.rover.cargo.organics > 30, null, { timeout: 30000 });
  await page.evaluate(() => { clearInterval(window.whole); window.horizon.game.s.inRover = false; });

  // One of the crew dies. The Crew page remembers them, and the hub sends for somebody new.
  await page.evaluate(() => {
    const g = window.horizon.game, s = g.s, b = (id, kind, x, z) => ({ id, kind, x, z, angle: 0, built: 1, charge: 50, jobs: [] });
    Object.assign(s, { x: 5, z: 9, crew: 2, called: true }); g.arms.out = null;
    s.buildings = [b(1, 'comms', 30, 0), b(2, 'solar', 0, 34), b(3, 'battery', -30, 0)]; s.cables = [1, 2, 3].map(id => ({ a: 0, b: id })); s.nextId = 9;
  });
  await page.waitForFunction(() => window.horizon.game.s.people?.length === 2, null, { timeout: 30000 });
  await page.evaluate(() => {
    const g = window.horizon.game, p = g.s.people[0];
    g.s.people.shift(); g.s.crew = 1; g.s.fallen = [{ who: p.who, sol: 3, why: 'wound' }]; g.crew.delete(p.who);
    g.events.push({ type: 'fallen', who: p.who, x: p.x, z: p.z });
  });
  await page.waitForSelector('#crewTab:not(.hide)', { state: 'attached' });
  await page.evaluate(() => { const g = window.horizon.game; g.events.push({ type: 'openCrew', who: g.s.people[0].who }); });
  await page.waitForSelector('[data-id=relief]');
  assert.match(await page.textContent('#sheet'), /In memory.*Duarte.*sol 3/s);
  await shot(page, '42-memory');
  await page.tap('[data-id=relief]');
  await page.waitForFunction(() => /on their way/i.test(document.querySelector('#sheet').textContent), null, { timeout: 30000 });
  await shot(page, '43-asked');
  await page.evaluate(() => { window.horizon.game.s.resupply.left = 0.2; });
  await page.waitForFunction(() => window.horizon.game.s.crew === 2, null, { timeout: 30000 });
  assert.notEqual((await state(page)).people[1].who, 0);
  assert.deepEqual(errors, []);
  await context.close();
  files.close();
}

/** Find something, study it, read about it, and follow another mission. */
async function missions() {
  const { files, open, errors, outside } = await device();
  const { context, page } = await open();
  await page.tap('[data-id=new]');
  await page.waitForTimeout(1000);
  await page.tap('#skip');
  await page.waitForFunction(() => window.horizon.game.cutscene === null, null, { timeout: 60000 });
  await page.waitForSelector('#tour:not(.hide)');
  await page.tap('#tourSkip');
  await page.evaluate(() => { const s = window.horizon.game.s; s.foundZero = true; s.x = -413; s.z = -19; });
  await page.waitForFunction(() => window.horizon.game.use?.place === 'camp', null, { timeout: 30000 });
  await page.waitForFunction(() => document.querySelector('#action').textContent === 'Listen', null, { timeout: 30000 });
  await shot(page, 'm1-camp');
  await page.tap('#action');
  await page.evaluate(() => { window.horizon.game.study.left = 0.2; });
  await page.waitForSelector('#sheet:not(.hide)', { timeout: 60000 });
  assert.match(await page.textContent('#sheetBody'), /Day 212/);
  await page.tap('[data-id=go]');
  await page.waitForFunction(() => window.horizon.game.s.missions.at.zero === 'lostRover', null, { timeout: 30000 });
  await page.tap('#menu');
  await page.tap('[data-tab=missions]');
  await page.tap('[data-id="see:zero"]');
  await page.tap('[data-id=follow]');
  assert.equal((await state(page)).missions.follow, 'zero');
  await page.tap('[data-id="see:at-camp"]');
  assert.match(await page.textContent('#sheetBody'), /Day 212/);
  await page.waitForTimeout(1500);
  await shot(page, 'm2-found');
  await page.tap('#shut');
  await page.waitForFunction(() => /one before you 2\/3/i.test(document.querySelector('#goal').textContent), null, { timeout: 30000 });
  await shot(page, 'm3-following');
  await context.close();
  files.close();
  assert.deepEqual(errors, []);
  assert.deepEqual(outside, []);
}

/** A wreck is opened by hand, its special thing shows on the suit, and the supplies go into the pack. */
async function gear() {
  const { files, open, errors, outside } = await device();
  const { context, page } = await open();
  await page.tap('[data-id=new]');
  await page.waitForTimeout(1000);
  await page.tap('#skip');
  await page.waitForFunction(() => window.horizon.game.cutscene === null, null, { timeout: 60000 });
  await page.waitForSelector('#tour:not(.hide)');
  await page.tap('#tourSkip');
  await page.evaluate(() => { const s = window.horizon.game.s; s.upgrades.guardChest = true; s.x = -31; s.z = -280; });
  await page.waitForFunction(() => window.horizon.game.use?.cache === 'depot1', null, { timeout: 30000 });
  await page.tap('#action');
  await page.waitForFunction(() => window.horizon.game.prying, null, { timeout: 30000 });
  await page.evaluate(() => { window.horizon.game.prying.left = 0.2; });
  await page.waitForSelector('#sheet:not(.hide)', { timeout: 60000 });
  assert.match(await page.textContent('#sheetBody'), /Meridian arm plates.*Adeyemi/s);
  await shot(page, 'g1-depot');
  await page.tap('[data-id=take]');
  assert.ok(Object.values((await state(page)).pack).reduce((a, b) => a + b) > 10, 'the supplies are in the pack');
  await page.tap('[data-id=gear]');
  assert.match(await page.textContent('.slot[aria-pressed=true]'), /Meridian arm plates/);
  await page.tap('[data-id=back]');
  await page.tap('[data-id=chest]');
  await page.tap('[data-id="wear:guardChest"]');
  assert.equal((await state(page)).gear.worn.chest, 'guardChest');
  await page.waitForTimeout(1500);
  await shot(page, 'g2-chest');
  await page.tap('[data-tab=missions]');
  await page.tap('[data-id="see:cache-depot1"]');
  assert.match(await page.textContent('.detail'), /came from here/);
  await page.waitForTimeout(1200);
  await shot(page, 'g3-found');
  await context.close();
  files.close();
  assert.deepEqual(errors, []);
  assert.deepEqual(outside, []);
}

/** Points from experience, spent on a skill by touch, and kept when the game opens again. */
async function skills() {
  const { files, open, errors } = await device();
  let { context, page } = await open();
  await page.tap('[data-id=new]');
  await page.waitForTimeout(1000);
  await page.tap('#skip');
  await page.waitForSelector('#tour:not(.hide)', { timeout: 60000 });
  await page.tap('#tourSkip');
  await page.evaluate(() => { window.horizon.game.s.skills.by = { Mining: 120 }; });
  await page.waitForSelector('#commander.points');
  await page.tap('#commander');
  await page.tap('[data-id="page:skills"]:visible');
  await page.tap('[data-id="see:endurance"]');
  await page.tap('[data-id=learn]');
  assert.deepEqual((await state(page)).skills.has, ['legs']);
  assert.match(await page.textContent('[data-id="see:legs"]'), /Learned/);
  await shot(page, 'k1-skills');
  await page.tap('#shut');
  await page.waitForTimeout(1000);
  await context.close();
  ({ context, page } = await open());
  await page.tap('[data-id=resume]');
  await page.waitForFunction(() => window.horizon.game?.s.skills?.has[0] === 'legs', null, { timeout: 30000 });
  await context.close();
  files.close();
  assert.deepEqual(errors, []);
}

const parts = { gear, skills, aliens, missions, aboard, newGame, savesAndOffline, otherScreens, updating, slowStart, roadsAndLevels, defenses };
await Promise.all((process.argv[3]?.split(',') ?? Object.keys(parts)).map(name => parts[name]()));
console.log('Browser test passed. Screenshots in', shots);
