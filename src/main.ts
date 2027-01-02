// Starts the game and runs the loop: read input, step the simulation, draw.
import '@fontsource/michroma/latin-400.css';
import '@fontsource/geist-sans/latin-400.css';
import '@fontsource/geist-sans/latin-500.css';
import '@fontsource/geist-sans/latin-600.css';
import '@fontsource/geist-mono/latin-400.css';
import '@fontsource/geist-mono/latin-500.css';
import './style.css';
import './hud.css';
import './layout.css';
import './console.css';
import { actorDust, breakLoose, drillPush, fired, focus, landerShip, remember, resetActors, showActors, type Before } from './actors.ts';
import { showArrival } from './arrival.ts';
import { coverAt, coverGame, onCover, showCover, strikeCover } from './cover.ts';
import { buildingDust, resetBuildings, showBuildings, showPlacing } from './buildings.ts';
import { atDoors, crewFires, layDown } from './crew.ts';
import { hasLanded } from './port.ts';
import { showWild, wildEvent } from './wild.ts';
import { openBase, openBuilding } from './base.ts';
import { pressCannon } from './cannon.ts';
import { resetCables, showCables } from './cables.ts';
import { openCrew } from './crewpage.ts';
import { openMissions } from './missionpage.ts';
import { placeOf } from './places.ts';
import { showRelics } from './relics.ts';
import { showCaches } from './caches.ts';
import { openLoot } from './lootpage.ts';
import { cabinMade, showCabin, viewCabin } from './cabin.ts';
import { openShipStation } from './shippages.ts';
import { openCommander, showLeads } from './commander.ts';
import { drawFrame } from './frame.ts';
import { handTool, inside, isAboard, makeGame, me, stateToSave, type Game, type GameEvent } from './game.ts';
import { onScreen, radio, refreshHud, resetHud, showHud, toast, tuckStores } from './hud.ts';
import { filmSound } from './filmsound.ts';
import { showGuides } from './guides.ts';
import { alienSound, cannonSound, gunSound, guardSound, burstSound, hear, hurtSound, heardAt, impactSound, minedSound, struckSound } from './heard.ts';
import { playMood, stopScore } from './music.ts';
import { showStakes } from './stakes.ts';
import { showCollectors } from './collectors.ts';
import { showQuarries } from './quarries.ts';
import { showRigs, type RigNow } from './rigs.ts';
import { binShare, rigWorking, seamOf, type Machine } from './underground.ts';
import { direction, hurrying, holdingAction, letGo, listen, pointing, readController, type Controls } from './input.ts';
import { setHand, small } from './layout.ts';
import { LOOK, applyPageColours } from './look.ts';
import { moveDoors, resetInside, roomsMade, showRoom, viewRoom } from './inside.ts';
import { setUpOffline } from './offline.ts';
import { isChest } from './chests.ts';
import { openStorage } from './storage.ts';
import { isBelow } from './mines.ts';
import { el, show } from './page.ts';
import { resetRoads, showRoads } from './paths.ts';
import { scan } from './finding.ts';
import { readyAll, readyMore } from './ready.ts';
import { depositSpots, groundAt } from './planet.ts';
import { homeward, newCourse } from './round.ts';
import { openSaves, readSettings, readTracks, writeSettings, writeSave, writeTracks, type Settings } from './save.ts';
import { drawWall, moveWalling, nextWallTool, pickedWall, pressWall, setUpWalling } from './walling.ts';
import { openWall } from './wallpage.ts';
import { showWalls } from './fencing.ts';
import { showPosts, turretShot } from './guard.ts';
import { doomedRoad, drawRoad, moveRoading, nextTool, pressRoad, setUpRoading } from './roading.ts';
import { closeSheet, openBuild, openFinding, openLog, openMenu, openSettings, refreshSheet, setTabs, sheetOpen, sheetRuns, type Tab } from './sheets.ts';
import { drawStageOnce, moveStage, readyStage } from './stage.ts';
import { TICK, begin, catchUp, finishLog, pressAction, pressSecond, rotatePlacing, skipArrival, startPlacing, tick, tickBase } from './simulation.ts';
import { carryOn, loadSounds, play, restSound, setSound, settleHums, wakeSound } from './sound.ts';
import type { State } from './state.ts';
import { endTour, nextStop, startTour, touring } from './tour.ts';
import { shiftMeteors, showImpact, showMeteors } from './meteors.ts';
import { resetShots, showBurst, showCannon, showShot, showShots, showStruck } from './shots.ts';
import { drawWeapon, primaryOf, putAway, reload, sidearmOf } from './weapons.ts';
import { WEAPONS } from './data.ts';
import { surfacesLeft, surfacesReady } from './surfaces.ts';
import { dozing, showSleep } from './sleepscreen.ts';
import { showTimers } from './timers.ts';
import { drawThumbs } from './thumbs.ts';
import { setUpTitle, showTitle } from './title.ts';
import { setTracks, tracksToSave } from './tracks.ts';
import { aimGameCamera, camera, draw, drawAllOnce, fitScreen, fps, look, passThrough, resetCamera, shiftCamera, watchFrameRate } from './view.ts';
import { wearSmoke } from './worn.ts';
import { movePuffs, puff, shiftPuffs, showCrags, showDigging, showDeposits } from './world.ts';

let game: Game | null = null;
let course = newCourse();
let slot = 0;
let before: Before | null = null;
let settings: Settings;
let saveFailed = false;
/** A game has just been opened, and nothing of it has been drawn yet. */
let fresh = false;

/* ---------- Starting, saving, leaving ---------- */

/** Opening takes a moment, so say so first. */
let opening = false;
function openGame(into: number, s: State): void {
  if (opening) return;
  opening = true;
  const state = el('appState'), said = state.textContent;
  state.textContent = s.played ? 'Opening your base...' : 'Getting ready to launch...';
  requestAnimationFrame(() => setTimeout(() => { opening = false; startGame(into, s); if (state.textContent?.endsWith('...')) state.textContent = said; }));
}
function startGame(into: number, s: State): void {
  slot = into;
  saveFailed = false;
  game = makeGame(structuredClone(s));
  dress();
  before = remember(game);
  course = newCourse();
  setTracks(null);
  const mine = game;
  void readTracks(into, s.played).then(t => { if (t && game === mine) setTracks(t); });
  const real = new Map(game.deposits.map(d => [d.id, d]));
  showDeposits(depositSpots.map(d => real.get(d.id) ?? { ...d, amount: 0 }));
  showBuildings(game.s.buildings);
  resetHud();
  begin(game);
  whileAway(s.savedAt);
  showActors(game, before, 0, 0);
  resetCamera();
  readyAll(game);
  fresh = true;
  show(el('title'), false);
  show(el('hud'), true);
}

/** Clear away the last game's vehicles and buildings, and the cover. */
function dress(): void {
  strikeCover();
  resetShots();
  resetActors();
  resetBuildings();
  resetInside();
  showCabin(0, false, {} as never, false);
  resetCables();
  resetRoads();
}

/** The base worked on while nobody was looking: the game was closed, or another app was in front. since: clock time. */
function whileAway(since: number): void {
  if (!game || since < 1e12) return; // new, or from a save that does not know
  const news = catchUp(game, (Date.now() - since) / 1000);
  if (news) game.events.push({ type: 'radio', text: news }, { type: 'save' });
}

async function saveGame(): Promise<void> {
  // During a cutscene the last save already holds the moment before it.
  if (!game || game.cutscene) return;
  const s = stateToSave(game);
  try { await writeSave(slot, s); saveFailed = false; void writeTracks(slot, s.played, tracksToSave()); }
  catch { if (!saveFailed) toast('Saving is not working on this device. Make a backup from the title screen.', 8); saveFailed = true; }
}

async function quit(): Promise<void> {
  endTour();
  await saveGame();
  game = null;
  showPlacing(null);
  moveRoading(null, { x: 0, y: 0 }, 0);
  moveWalling(null, { x: 0, y: 0 }, 0);
  showGuides(null, null, null);
  showWalls(null, 0);
  showPosts(null, { x: 0, z: 0 }, 0);
  showWild(null, 0);
  showStakes(null);
  showRelics(null, { x: 0, z: 0 }, 0);
  showCaches(null, { x: 0, z: 0 }, 0);
  showRigs([], { x: 0, z: 0 }, 0);
  showCollectors([], { x: 0, z: 0 }, 0);
  showQuarries([], {}, { x: 0, z: 0 }, 0);
  resetHud();
  show(el('hud'), false);
  dress(); // the cover starts with the next frame, on clear ground
  await showTitle();
}

/* ---------- What the simulation tells us ---------- */

function handle(e: GameEvent): void {
  switch (e.type) {
    case 'toast': return toast(e.text, e.time);
    case 'radio': return radio(e.text);
    case 'sound': return play(e.name);
    case 'save': return void saveGame();
    case 'mined': minedSound(e.deposit.kind, game!.s.inRover); if (e.deposit.kind === 'stone' || e.deposit.kind === 'sand') return; if (!game!.s.inRover && handTool(game!.s) === 'drill') return breakLoose(LOOK.mineral[e.deposit.kind]); return puff(e.deposit.x, groundAt(e.deposit.x, e.deposit.z) + 1.2, e.deposit.z, LOOK.mineral[e.deposit.kind], 6, 5, 1.2);
    case 'shot': showShot(e.weapon, fired(WEAPONS[e.weapon].kick), e.ends); return gunSound(e.weapon);
    case 'burst': showBurst(e); return burstSound(e);
    case 'impact': showImpact(game!, e); return impactSound(e);
    case 'struck': showStruck(e); return struckSound(e, e.down, e.kind);
    case 'cannon': showCannon(e); return cannonSound(e);
    case 'alien': wildEvent(e); return alienSound(e);
    case 'crewShot': { const at = crewFires(e.who); if (at) { showShot('rifle', at, [{ ...e.to, hit: true }]); guardSound(at); } return; }
    case 'fallen': return layDown(e.who);
    case 'hurt': el('hurt').animate([{ opacity: Math.min(1, 0.35 + e.share * 4) }, { opacity: 0 }], { duration: 650, easing: 'ease-out' }); return hurtSound(e.share);
    case 'passage': passThrough(e.turn); el('passage').animate([{ opacity: 1 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], 900); return;
    case 'round': shiftCamera(e.dx, e.dz); shiftMeteors(e.dx, e.dz); return shiftPuffs(e.dx, e.dz);
    case 'zoom': look.zoom = e.inRover ? Math.max(look.zoom, 66) : Math.min(look.zoom, 54); return;
    case 'open': letGo(); return isChest(e.station) ? openStorage(game!, { at: 'building', id: e.building, station: e.station }) : openBuilding(game!, e.building, e.station === 'rack' ? primaryOf(game!) ?? sidearmOf(game!) ?? undefined : undefined);
    case 'openShip': letGo(); return openStorage(game!, { at: 'ship' });
    case 'openCrew': letGo(); return openCrew(game!, e.who);
    case 'aboard': letGo(); return openShipStation(game!, e.station);
    case 'finding': { letGo(); const o = placeOf(e.place); return openFinding(o.name, o.log); }
    case 'loot': letGo(); return openLoot(game!, e);
    case 'openWall': letGo(); return openWall(game!, e.wall);
    case 'soundAt': return heardAt(e.name, e);
    case 'fire': return turretShot(game!, e);
    case 'openRover': letGo(); return openStorage(game!, { at: 'rover' });
    case 'readLog': letGo(); return openLog(() => { if (game) finishLog(game); });
  }
}
function runEvents(): void { while (game?.events.length) handle(game.events.shift()!); refreshHud(); }

/* ---------- What the player asks for ---------- */

function menu(): void {
  letGo();
  openMenu(settings, id => {
    if (id === 'go') closeSheet();
    if (id === 'tour') { closeSheet(); startTour(() => {}); }
    if (id === 'quit') { closeSheet(); void quit(); }
    if (change(id)) menu();
  });
}
/** Flip one setting. Returns false if that is not a setting. */
function change(id: string): boolean {
  if (id === 'sound') settings.muted = !settings.muted;
  else if (id === 'music') settings.music = !settings.music;
  else if (id === 'stores') settings.stores = !settings.stores;
  else if (id === 'fps') settings.showFps = !settings.showFps;
  else return false;
  applySettings();
  void writeSettings(settings);
  return true;
}
function titleSettings(): void { openSettings(settings, id => { if (change(id)) titleSettings(); }); }
function applySettings(): void { setSound(!settings.muted, settings.music); show(el('fps'), settings.showFps); tuckStores(settings.stores); }
/** On a new planet: what everything on the screen is for, once the commander stands on the ground. */
function showTour(g: Game): void {
  letGo();
  startTour(() => { delete g.s.toured; if (g === game) void saveGame(); });
}

/** A menu or the tour is open, so nobody walks. */
const stopped = () => sheetOpen() || touring();
const act = (f: (g: Game) => void) => () => { if (game && !stopped() && !game.cutscene) { f(game); runEvents(); } };
const controls: Controls = {
  playing: () => !!game && !stopped(),
  action: () => { if (touring()) nextStop(); else if (game?.cutscene?.kind === 'landing' && !sheetOpen()) skipArrival(game); else act(g => g.paving ? pressRoad(g) : g.walling ? pressWall(g) : pressAction(g))(); },
  second: act(pressSecond),
  third: act(g => {
    if (g.sleep || isAboard(g)) return;
    if (g.arms.out) { const no = reload(g); if (no) g.events.push({ type: 'toast', text: no + '.' }, { type: 'sound', name: 'empty' }); return; }
    if (g.paving) return nextTool();
    if (g.walling) return nextWallTool();
    if (g.placing) return rotatePlacing(g);
    build(g);
  }),
  arms: act(g => g.s.inRover ? pressCannon(g) : drawWeapon(g)),
  scan: act(g => { if (g.cannon.out) return pressCannon(g); if (g.arms.out) return putAway(g); if (!isAboard(g) && !g.placing && !g.cabling && !g.paving && !g.walling) for (const d of scan(g)) puff(d.x, groundAt(d.x, d.z) + 1.5, d.z, LOOK.mineral[d.kind], 10, 6, 2.2); }),
  gear: act(g => { if (g.sleep) return; letGo(); openCommander(g); }),
  missions: act(g => { if (g.sleep) return; letGo(); openMissions(g); }),
  drawing: () => !!game?.paving || !!game?.walling,
  draw: (stage, x, y) => { if (game) { (game.walling ? drawWall : drawRoad)(game, stage, x, y); runEvents(); } },
  menu: () => {
    if (touring()) endTour();
    else if (sheetOpen()) closeSheet();
    else if (game?.placing || game?.paving || game?.walling) act(pressSecond)();
    else if (game) menu();
  },
};

function build(g: Game): void {
  if (g.s.inRover) { closeSheet(); return toast('Leave the rover to build.'); }
  if (isAboard(g)) { closeSheet(); return toast('Step outside to build.'); }
  letGo();
  openBuild(g, kind => { startPlacing(g, kind); runEvents(); });
}
/** The tabs along the top of the menus. */
function openTab(tab: Tab): void {
  const g = game;
  if (!g) return;
  if (tab === 'menu') menu(); else if (g.cutscene) return; else if (tab === 'build') build(g); else if (tab === 'base') openBase(g); else if (tab === 'crew') openCrew(g); else if (tab === 'missions') openMissions(g); else openCommander(g);
}

/* ---------- The loop ---------- */

let last = 0, owed = 0, sinceRefresh = 0;
function frame(now: number): void {
  requestAnimationFrame(frame);
  const real = Math.max(0, (now - last) / 1000), d = Math.min(0.1, real);
  last = now;
  watchFrameRate(real);
  readController(controls, d);
  const g = game;
  if (!g) { showCover(d); stopScore(2); playMood('title'); }
  else {
    if (g.s.toured === false && !g.cutscene && !stopped()) showTour(g);
    const playing = !stopped();
    if (playing || sheetRuns()) { // the base keeps working behind the menus of its buildings
      owed += d;
      while (owed >= TICK && game === g && (!stopped() || sheetRuns())) {
        owed -= TICK;
        before = remember(g);
        if (sheetOpen() || g.paving || g.walling) tickBase(g); // the suit does not use air while you plan
        else {
          g.input = { ...direction(), mine: holdingAction(), run: hurrying() };
          tick(g);
          const { x, z } = g.input;
          if (!isBelow(g.s)) look.yaw += homeward(course, me(g), Math.hypot(x, z) > 0.3 && !g.cutscene ? Math.atan2(x, z) : null); // see round.ts
        }
        if (g.events.length) runEvents();
      }
    }
    if (playing) { actorDust(g, d); buildingDust(g.s.buildings); wearSmoke(g, d); }
    else if (sheetRuns() && (sinceRefresh += d) > 0.2) { sinceRefresh = 0; refreshSheet(); }
    showDeposits(g.deposits);
    const here = inside(g), who = g.s.inRover ? g.s.rover! : g.s;
    moveDoors(g.s.buildings, [{ x: who.x, z: who.z, reach: g.s.inRover ? 7 : 2.2 }, ...atDoors(g)], d);
    showRoom(g.s.buildings, here, who);
    showBuildings(g.s.buildings, here);
    showRigs(machinesNow(g, 'rig'), who, playing ? d : 0);
    showQuarries(g.s.buildings.filter(b => b.kind === 'quarry').map(b => ({ b, digging: rigWorking(g, b) })), g.s, who, playing ? d : 0);
    showCollectors([...machinesNow(g, 'collector'), ...machinesNow(g, 'well')], who, playing ? d : 0);
    showRoads(g.s.roads, g.s.buildings);
    showCrags(g.s.buildings, g.s.roads);
    showDigging(g.s.seams);
    showPlacing(g.placing);
    moveRoading(g, playing ? pointing() : { x: 0, y: 0 }, d);
    moveWalling(g, playing ? pointing() : { x: 0, y: 0 }, d);
    showGuides(g, doomedRoad(), pickedWall());
    showWalls(g, d);
    showPosts(g, who, playing ? d : 0);
    showWild(g, playing ? d : 0);
    showRelics(g, who, playing ? d : 0);
    showCaches(g, who, playing ? d : 0);
    showStakes(g);
    showCables(g, here);
    show(el('crewTab'), hasLanded(g));
    const aboard = isAboard(g) && !g.cutscene;
    showCabin(g.ship.heading, aboard, g.s.stores, !!g.sleep);
    showActors(g, before!, Math.min(1, owed / TICK), playing ? d : 0);
    if (fresh) drawStageOnce(draw);
    aimGameCamera(g, d);
    if (fresh) { fresh = false; drawAllOnce([...roomsMade(), ...cabinMade()]); }
    else if (playing && !g.cutscene) readyMore(g);
    viewRoom(here, camera.position);
    landerShip().open(aboard ? viewCabin(g.ship.heading, camera.position, dozing(g)) : 0);
    if (playing) showHud(g, d);
    showTimers(g, playing && !g.cutscene && !g.paving && !g.walling && !here && !aboard, d);
    showSleep(g);
    if (settings.showFps) el('fps').textContent = fps + ' fps';
  }
  if (g) {
    const playing = !stopped();
    if (g.cutscene?.kind === 'landing') filmSound(g.cutscene.t, !playing);
    hear(g, d, { here: inside(g), aboard: isAboard(g), yaw: look.yaw, playing, running: sheetRuns(), push: drillPush() });
  }
  settleHums(d);
  const film = showArrival(g, g?.cutscene ? g.cutscene.t + Math.min(1, owed / TICK) / 60 : 0);
  if (g && !g.cutscene && el('hud').classList.contains('hide')) { show(el('hud'), true); drawFrame(); }
  showMeteors(g ?? coverGame(), g && stopped() ? 0 : d);
  showShots(g, g && stopped() ? 0 : d, camera.quaternion);
  movePuffs(d, camera.quaternion);
  const room = moveStage(d);
  if (room) showLeads();
  draw(room ?? film);
}

const machinesNow = (g: Game, kind: Machine): RigNow[] => g.s.buildings.filter(b => b.kind === kind).map(b => ({ b, digging: rigWorking(g, b), full: binShare(b), colour: LOOK.mineral[seamOf(b)!.kind] }));

/** Going to the background: save, and be paused on return. */
let left = 0; // clock time the app went to the background
function leave(): void {
  left ||= Date.now();
  letGo();
  void saveGame();
  if (game && !stopped()) menu();
}
function comeBack(): void {
  if (left) whileAway(left);
  left = 0;
  runEvents();
}

/** Wait for something, but not for ever. */
const soon = (what: Promise<unknown>, most: number) => Promise.race([what, new Promise(ok => setTimeout(ok, most))]);

async function boot(): Promise<void> {
  applyPageColours();
  const [canSave] = await Promise.all([openSaves(), soon(document.fonts.load('40px Michroma', '01').catch(() => {}), 4000), soon(surfacesReady, 1500)]);
  const early = surfacesLeft() > 0; // a slow connection: open the menu now, and let the ground sharpen when its pictures arrive
  settings = await readSettings();
  applySettings();
  drawThumbs();
  readyStage();
  fitScreen();
  addEventListener('resize', fitScreen);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { leave(); restSound(); } else { comeBack(); carryOn(); } });
  addEventListener('pagehide', leave);
  listen(controls);
  for (const touch of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(touch, wakeSound, true); // before any button can stop it: the opening starts from one
  addEventListener('click', e => { if ((e.target as Element).closest?.('button')) play('tap'); });
  setTabs(openTab);
  el('tuck').onclick = () => { change('stores'); };
  setUpRoading(() => game, act(pressSecond));
  setUpWalling(() => game, act(pressSecond));
  el('goal').addEventListener('click', () => { if (!small()) controls.missions(); }); // on the small screens a tap unfolds the words instead
  el('skip').onclick = () => { if (game) skipArrival(game); };
  showDeposits(depositSpots.map(d => ({ ...d, amount: d.bare ? 0 : d.full })));
  setUpTitle(openGame, () => { if (!game && !onCover()) dress(); }, titleSettings);
  await showTitle();
  focus.set(0, 3, 0);
  requestAnimationFrame(t => { last = t; frame(t); });
  Object.assign(window, { horizon: { hand: setHand, get game() { return game; }, get fps() { return fps; }, cover: coverAt, get push() { return drillPush(); }, onScreen: (p: { x: number; z: number }) => { const o = onScreen(p, 0); return [(o.x + 1) / 2 * innerWidth, (1 - o.y) / 2 * innerHeight]; } } }); // for tests and poking around
  if (early) {
    el('appState').textContent = 'Loading the finer detail of the ground. You can start playing.';
    await surfacesReady;
    el('appState').textContent = '';
    drawThumbs(); // again, now with the real hull
    fitScreen();
  }
  await loadSounds();
  await setUpOffline(canSave); // last, because storing every file would slow the pictures down
}
boot().catch(e => { console.error(e); (window as { stuck?: () => void }).stuck?.(); });
