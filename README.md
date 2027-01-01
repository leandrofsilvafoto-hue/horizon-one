# Horizon One

A 3D space base-building game for iPad. One player, works offline.

```
npm install
npm run dev            # play while editing
npm test               # rules, saves, and the whole story from landing to Horizon Zero
npm run test:browser   # touch, offline, force quit, backups and updates in Chrome
npm run build          # writes dist/, which any https web host can serve
```

Every push to `main` is tested, built and published to GitHub Pages.

## Where things are

| To change | Edit |
| --- | --- |
| Colours, light, sky | `src/look.ts` |
| Shapes of ships and buildings | `src/models.ts` |
| Shapes of the vehicles | `tools/blender/light.py`, `rover.py` and `digger.py`, which share `kit.py` and write to `src/scans/` (how to run them is at the top of each); colours and the excavator's arm are in `src/rover.ts` |
| What each vehicle can do: speed, range, load, air | `src/vehicles.ts` |
| Digging, holes and rock pillars | `src/digging.ts` and `src/pillars.ts`, with the numbers under `dig` in `src/data.ts` |
| Shape and movement of the quarry | `src/quarry.ts` and `src/quarries.ts` |
| What rock, hull and crystal look like up close | `src/surfaces.ts` |
| Glow, contrast, grain | `src/look.ts` (`picture`), drawn by `src/picture.ts` |
| Page layout and type sizes | `src/style.css` (basics, title, film), `src/hud.css` (in play), `src/console.css` (menus) |
| Frame, map and readouts in play | `src/frame.ts`, `src/radar.ts`, `src/hud.ts` |
| Commander menu and its gear slots | `src/commander.ts`, `SLOTS` in `src/data.ts` |
| The room behind the menus | `src/stage.ts` |
| The hand drill | Shape in `src/drill.ts`, how it is held and pushed in `src/man.ts`, sound in `tools/drillsounds.py` and `drilling` in `src/heard.ts`, dust and chips in `src/world.ts` |
| Costs, speeds, names, descriptions | `src/data.ts` |
| Story steps and radio lines | `src/story.ts` |
| Missions beside the story, and which one the screen follows | `src/missions.ts`. A new chapter is a list of `Mission` in a file of its own, such as `src/exploration.ts`, added to `MISSIONS` |
| Places to find, what is read there, and samples | `src/places.ts`, drawn by `src/relics.ts` |
| Armor, suit components, and what wearing them gives | `src/gear.ts`; costs of the ones you make are in `src/data.ts`, shapes in `src/clothes.ts`, made by `tools/people` |
| Crashed landers, depots and care packages | `src/sites.ts` (where, what is in them) and `src/salvage.ts` (rules), drawn by `src/caches.ts`, page in `src/lootpage.ts` |
| Health, radiation, sickness and treatment (storms go in `exposure`, wounds call `hurt`) | `src/body.ts` |
| Damage, repair, ageing and sand (attacks call `strike`, dust storms call `settle`) | `src/wear.ts`, drawn by `src/worn.ts` and the colours under `wear` in `src/look.ts`, pages in `src/upkeep.ts` |
| The tour of the screen on a new planet | `src/tour.ts` |
| Rules | `src/simulation.ts` |
| What a save contains, and upgrading old saves | `src/state.ts` |

The simulation runs at a fixed 60 steps a second and never touches the screen. Drawing reads the game and never changes it.

When the save format changes, raise `SAVE_VERSION` and add a step to `MIGRATIONS`. Never edit an old step, and never reorder the random calls in `src/planet.ts`, because saves depend on where the deposits are.

`node tools/big-base.ts > big-base.json` makes a save with 20 buildings for checking the frame rate.
