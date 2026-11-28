# Skybreak Isle

A floating voxel isle you mine and build on while its rim crumbles. Mine sky-rock, bridge out across the void, and gather eight sky-shards before the island breaks apart under you.

The twist: natural rim blocks crack, shake, and fall away on their own. Blocks you place hold firm, so the only way to survive is to build outward toward the shards while the edge you stand on keeps retreating.

Playable as plain static files. Open `game/index.html` in a desktop browser; it loads offline with no network request once served.

## What you do

- You start on the isle with a short hotbar of building blocks.
- Walk to the rim, mine blocks, and place your own blocks to bridge across the void toward the crystal spurs ringing the island.
- Each spur holds a spinning sky-shard. Walk near it to collect it.
- Collect all eight sky-shards to win.
- The rim keeps cracking and collapsing as time passes and as you collect shards, so staying near the middle is not enough — you have to reach the edge and build.

## Controls

- **WASD / Arrow keys** — move
- **Mouse** — look (pointer lock on click while playing)
- **Left mouse** — break the block under the crosshair
- **Right mouse** — place the selected block on the block under the crosshair
- **1–6** — select hotbar slot
- **Space** — jump
- **Shift** — sprint
- **R** — restart after a win or fall

Click the canvas to enter play from the title screen and to take pointer lock. Losing pointer lock pauses the run.

## Win / lose

**Win:** collect 8 sky-shards. The run records your time, blocks placed, and rim left.

**Lose:** fall into the void. There is no floor beneath the island; if your body drops below the world, the run ends.

**Rim integrity:** the HUD shows island integrity as a percentage of the side shell that was present when the run began. As rim blocks crack and fall, that number drops. Your own placed blocks never count as rim, so building outward is both the goal and the survival strategy.

## Run it locally

Serve the `game/` folder:

```bash
node serve.ts
```

Then open `http://localhost:8080`.

Or open `game/index.html` directly from disk if your browser allows local ES modules; the game requests nothing from the network.

## Build output

`out/` is the hand-in copy of `game/` plus screenshots and `dossier.json`. To refresh it from the source `game/` folder and the screenshots, re-run the entry point:

```bash
node main.ts
```

That copies `game/` and `screenshots/` into `out/` and rewrites `out/dossier.json` from the current files.

## Files

- `game/index.html` — the page; loads three.js from `game/vendor/` and the game as an ES module from `game/src/main.js`
- `game/src/` — the game modules: config, world, textures, stage, mesher, effects, hud, audio, input, game, player, shots, random
- `game/vendor/three.min.js` — vendored three.js
- `screenshots/` — staged scene renders used for the hand-in images
- `main.ts` — copies `game/` and `screenshots/` to `out/` and writes `dossier.json`
- `serve.ts` — tiny static server for local play
- `vendor/makefun-game.ts` — make.fun's dossier library

## License

MIT — see `LICENSE`.
