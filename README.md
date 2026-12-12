# lantern-maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Hardybooom/lantern-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Hardybooom/lantern-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Lantern Maze is a top-down maze game played by lantern light: five procedurally generated stone mazes hidden in darkness, a fog-of-war map that fills in as you explore, a golden key to find before the exit door opens, coins and oil flasks to keep your lantern burning, and shadow wisps that hunt you through the corridors. Every run is timed and counted — clock, steps, coins and score — with a par time and a three-star rating per level. Move with WASD or the arrow keys, or click any tile to walk there by the shortest path; spend a hint (H) when the dark wins. All art is drawn in code on a canvas and every sound is synthesised with WebAudio, so the game is a handful of static files with no network requests.

## Run it

```sh
node serve.ts
# then open http://localhost:8080 in a desktop browser
```

To hand the entry in the way the grader does:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

That copies `game/` and `screenshots/` into `out/` and writes `out/dossier.json` with the vendored make.fun library. The game itself needs no build step: any static file server pointed at `game/` works, and `game/index.html` also plays from a plain file open in desktop Chrome. Add `?seed=N` to replay a fixed set of mazes, or `?shot=title|play1|play3|win&seed=7` to stage the screenshot scenes.

## How it plays

- Five levels — Ember Gate, Moss Hollow, Ember Deep, Frost Vault, Gilded Vault — each larger, darker and more haunted than the last, with its own stone palette.
- The lantern burns oil: the light radius shrinks as the tank drains, and oil flasks refill it. Explored cells stay on the map as dim memory; the minimap fills cell by cell and marks coins, the key, the exit and shadows only once you have seen them.
- The exit door is locked until the golden key is carried. Its light beacon is visible through the dark, so the way out is always worth finding.
- Shadow wisps patrol the corridors and hunt by shortest path when you come close; a touch costs 8 seconds and shoves you back.
- Scoring: coins 25, flasks 5, the key 100, plus a time bonus for beating par. Three hints per level show the true route for a few seconds at a small score cost.

---
<sub>Entered on [make.fun](https://make.fun/?ref=5kwz4r49&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
