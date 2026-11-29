# Tumbleworks — Gravity Yard Physics Sandbox

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/dabvidgrifin-create/physics-sandbox-dabvid/rank.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/dabvidgrifin-create/physics-sandbox-dabvid/reward.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)

An original physics sandbox game for the [make.fun](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
contest **“Make the best physics sandbox game”** (`best-physics-sandbox-game-20261129-0300`).
Built from scratch with vanilla JavaScript + Canvas 2D — no libraries, no network requests.

## The game

Build contraptions from **planks, wheels, balls, crates, springs, ropes, rockets and bombs**,
then press **Space** and watch the physics run: things roll, swing, collapse and fly.

- **5 challenge yards** — roll the steel ball into the basket, launch the crate over the wall,
  bridge the pit for the cart, topple the tower with the wrecking ball, fly a rocket sled to the star.
- **Free Sandbox** — no goal, just build, drop and smash things.
- **Real physics** — gravity, collisions (circle / box, SAT for boxes), restitution and friction,
  rope joints, bolted welds, springy parts, rocket thrust, bomb blasts.
- **Score** — 1–3 stars per level (fewer parts = more stars), time bonus, best score saved locally.
- **Sound** — small synthesized effects (WebAudio, no audio files).

## Controls

| Input | Action |
|---|---|
| Mouse | Pick a tool in the bottom toolbar, click to place a part |
| Move tool (1) | Drag parts around while building |
| 1–0, X | Select a tool (Move, Ball, Plank, Wheel, Crate, Spring, Rope, Rocket, Bomb, Bolt, Erase) |
| R | Rotate the part before placing (build mode) / reset the level (run mode) |
| Space / P | Run / pause the physics |
| Right-click | Erase the part under the cursor |
| C | Clear the yard (build mode) |
| N | Next level |
| Esc | Back to the level select |
| M | Mute |

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` through any static server. The game is plain static
files under `game/`; `?shot=start|build|play|win&seed=7` stages a deterministic
screenshot scene.

## Playtest

A headless-Chrome playtest (kept outside the repo, in the work folder) checks the
server, the four screenshots, the UI flow, every level goal, and that the game
produces zero console errors, zero failed requests and zero off-origin resources:
23/23 checks passed.

## Structure

- `main.ts` — the make.fun entrypoint: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`
- `game/index.html` — the page
- `game/src/main.js` — boot, game loop, screens, mouse/keyboard wiring
- `game/src/config.js` — all tuning numbers, part definitions, palette
- `game/src/physics.js` — the rigid-body engine (impulse solver, SAT, joints)
- `game/src/levels.js` — the five challenges + sandbox definitions
- `game/src/world.js` — level state, build actions, goals, scoring, particles
- `game/src/input.js` — keyboard + pointer input
- `game/src/render.js` — all canvas drawing: yard, bodies, toolbar, HUD, screens
- `game/src/sound.js` — synthesized sound effects (WebAudio)
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=…`)
- `game/src/random.js` — seeded RNG
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

## License

MIT — see [LICENSE](LICENSE).
