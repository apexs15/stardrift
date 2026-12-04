# stardrift

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/apexs15/stardrift/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/apexs15/stardrift/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

STARDRIFT — pilot the survey ship SS Wayfinder across nine procedurally generated star systems: chart stars, scan planets, harvest ore and fuel ice, dodge asteroid fields and radiation, shelter from solar flares, recover the Lost Beacon and bring it home to Port Meridian. A complete 2D space exploration game in vanilla JavaScript and canvas, offline, no build step.

## Run it

```sh
node serve.ts
# open http://localhost:8080 in desktop Chrome
```

Or serve `game/` with any static HTTP server and open `game/index.html`.

## How to play

- **WASD / arrows** — thrust (with drift; space has no brakes)
- **Shift** — boost (stronger thrust, burns more fuel)
- **Space** — scan a nearby planet to reveal ore, fuel or the Beacon
- **E (hold)** — dock and collect from a planet in range
- **Click** — set a nav course · **J** — jump to the target system (15 fuel)
- **M** — star map (click a neighbouring system to jump)
- **P** — pause · **R** — restart · **N** — sound on/off

Fuel is life: thrusting, boosting, scanning and jumping all burn it. Refuel on frozen worlds and gas giants. Chart 3 systems, recover the Lost Beacon from the derelict, and return to Port Meridian with at least 10 fuel to win. Run out of fuel and the distress beacon gives you 15 seconds to find more; lose your hull to asteroids, radiation or a flare and the expedition ends.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
