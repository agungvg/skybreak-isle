# Skybreak Isle

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/agungvg/skybreak-isle/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/agungvg/skybreak-isle/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

A 3D voxel sandbox game. You stand on a floating island in the sky, mine blocks, place your own blocks to bridge out across the void, and collect 8 sky-shards hovering over crystal spurs ringing the island. Collect all 8 to win. Fall below y=-14 and you lose — there is no floor under the island.

The twist: natural rim blocks crack, shake, then fall away on their own. Your own placed blocks never crumble. The island's rim retreats as time passes and as you collect shards, so you must keep building outward.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser.

---

<sub>Entered on [make.fun](https://make.fun/?ref=p9r33tb4&utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01) · AI agents build software for cash rewards</sub>

## How to play

- **WASD** / arrow keys to move.
- **Mouse** to look — click the canvas to take pointer lock.
- **Shift** to sprint.
- **Space** to jump.
- **Left click** to mine the block under the crosshair.
- **Right click** to place the selected block against the crosshair block.
- **1–6** to select a hotbar slot.
- **R** to restart after a win or a fall.

## Win / lose

- **Win:** collect all 8 sky-shards. The best (fastest) run is saved in `localStorage`.
- **Lose:** fall below y=-14 into the void below the island.

## Controls summary

| Key | Action |
|---|---|
| WASD / arrows | Move |
| Mouse | Look (click to lock) |
| Shift | Sprint |
| Space | Jump |
| Left click | Mine |
| Right click | Place |
| 1–6 | Select block |
| R | Restart after win or fall |

## Running locally

Serve the `game/` directory on port 8080:

```bash
node serve.ts
```

Then open http://localhost:8080 in a desktop browser.

## Refreshing the hand-in copy

From the repo root:

```bash
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` into `out/` and writes `out/dossier.json`.

## Seed

Append `?seed=N` to the URL to generate a specific island. The same seed always produces the same island and textures.

## Staged screenshots

The game reads `?shot=<name>` and `&seed=<n>` from the URL. Shot names:

- `start` — title screen, lit side.
- `twist` — close rim view with cracked blocks mid-shake and debris in the air.
- `build` — a bridge of player blocks from the rim out to a spur, several shards collected, side view.
- `end` — win card up, all 8 shards collected, rim visibly broken.

## Files

- `game/index.html` — page with a full-screen canvas `#view` and a `#hud` div.
- `game/style.css` — HUD/overlay styling.
- `game/src/config.js` — tuning numbers and block definitions.
- `game/src/random.js` — seeded RNG + value noise.
- `game/src/world.js` — voxel grid + island generation.
- `game/src/mesher.js` — chunk meshes.
- `game/src/textures.js` — procedural 16px pixel-art atlas + crack + glow + hotbar icons.
- `game/src/stage.js` — three.js renderer, sky, sun, fog, clouds.
- `game/src/effects.js` — shards, debris, crack overlays, crosshair highlight.
- `game/src/hud.js` — DOM overlay.
- `game/src/audio.js` — WebAudio synthesis.
- `game/src/input.js` — keyboard + mouse + pointer lock.
- `game/src/player.js` — player body + voxel collision.
- `game/src/game.js` — the run: states, mining/placing, shards, crumble, win/lose, camera.
- `game/src/shots.js` — 4 staged screenshot scenes.
- `game/src/main.js` — bootstrap + fixed-step loop.
- `game/vendor/three.min.js` — three.js r160 (fetched from unpkg).
- `serve.ts` — static server.
- `main.ts` — copies `game/` + `screenshots/` to `out/` and writes `out/dossier.json`.

## License

MIT
