// STARDRIFT — main.js
// The game loop and state machine: title, playing, paused, won, lost.
// Wires input, physics, scan/dock/jump, missions, flares, the distress
// countdown and the HUD together. Also builds the four deterministic
// ?shot= scenes the screenshots are taken from (the game's own code
// rendering a fixed state, so every screenshot is reproducible).

import {
  CANVAS_W, CANVAS_H, FUEL_JUMP, FUEL_SCAN, SCAN_RANGE, SCAN_COOLDOWN_MS,
  DOCK_RANGE, COLLECT_TIME_MS, RADIATION_DRAIN_PER_SEC, FLARE_WARN_MS,
  FLARE_DAMAGE, SCORE_MINERAL, SCORE_ARTIFACT, SCORE_SYSTEM_CHARTED,
  SCORE_MISSION, MISSIONS, FUEL_LOW_WARN, HULL_LOW_WARN,
} from './config.js';
import { buildWorld, systemAt, neighbours, findDerelict } from './world.js';
import { makeShip, stepShip, damageHull, spendFuel, addFuel, hitAsteroid } from './ship.js';
import { makeLog, logAdd, renderLog } from './log.js';
import { makeInput, bindInput, clearEdges } from './input.js';
import {
  ensureAudio, setMuted, isMuted, playScan, playPickup, playJump,
  playDock, playWin, playLose, alarmTick,
} from './audio.js';
import {
  makeCamera, makeParticles, spawnParticles, drawFrame, updateHud,
  worldToScreen, screenToWorld,
} from './render.js';

const $ = (id) => document.getElementById(id);

function makeGame() {
  const world = buildWorld();
  const home = world.systems[0];
  const ship = makeShip(home.cx + 180, home.cy + 120);
  return {
    world,
    ship,
    cam: makeCamera(),
    input: makeInput(),
    log: makeLog(),
    particles: makeParticles(),
    scanPulse: null,
    flash: null,
    currentSystem: home,
    missionIndex: 0,
    missionProgress: 0,
    mapOpen: false,
    dockTarget: null,
    dockProgress: 0,
    lastScanAt: 0,
    lastFlareAt: 0,
    flareWarnAt: 0,
    flareActive: false,
    distressAt: 0, // when fuel hit 0 (0 = not in distress)
    lastHomeWarnAt: 0,
    state: 'title', // title | playing | paused | won | lost
    loseReason: '',
    lastDtMs: 16.667,
    lastFrameAt: performance.now(),
    navTarget: null,
    canvas: null,
    shot: new URLSearchParams(location.search).get('shot') || null,
  };
}

function missionOf(game) {
  if (game.missionIndex >= MISSIONS.length) {
    return { title: 'All missions complete', detail: 'The Beacon is home. Fly again!' };
  }
  return MISSIONS[game.missionIndex];
}

function advanceMission(game, why) {
  game.missionIndex++;
  game.ship.score += SCORE_MISSION;
  logAdd(game.log, `Mission complete: ${why} (+${SCORE_MISSION} pts)`, 'good');
  game.flash = { born: performance.now(), life: 700 };
  if (game.missionIndex >= MISSIONS.length) {
    winGame(game);
  }
}

// One place checks every mission stage, so doing them out of order
// (finding the Beacon before charting 3 systems) still completes them.
function checkMissions(game, nowMs, dStar) {
  const { ship } = game;
  if (game.missionIndex === 0) {
    const charted = game.world.systems.filter((s) => s.charted).length;
    if (charted >= 3) advanceMission(game, '3 systems charted');
  }
  if (game.missionIndex === 1 && ship.artifacts > 0) {
    advanceMission(game, 'Lost Beacon recovered');
  }
  if (game.missionIndex === 2 && game.currentSystem.id === 0 && ship.artifacts > 0 && dStar < 150) {
    if (ship.fuel < 10) {
      if (nowMs - game.lastHomeWarnAt > 5000) {
        game.lastHomeWarnAt = nowMs;
        logAdd(game.log, 'Home, but under 10 fuel — the station cannot take the Beacon yet. Refuel first.', 'warn');
      }
    } else {
      advanceMission(game, 'Beacon delivered to Port Meridian');
    }
  }
}

function winGame(game) {
  game.state = 'won';
  playWin();
  logAdd(game.log, 'Beacon delivered. Port Meridian is safe. You win!', 'good');
  showOverlay('win');
  $('win-score').textContent = `Score ${game.ship.score} · ${game.ship.minerals} ore · ${game.ship.artifacts} artifact${game.ship.artifacts === 1 ? '' : 's'}`;
}

function loseGame(game, reason) {
  if (game.state === 'lost') return;
  game.state = 'lost';
  game.loseReason = reason;
  playLose();
  showOverlay('lost');
  $('lose-reason').textContent = reason;
  $('lose-score').textContent = `Score ${game.ship.score} · ${game.ship.minerals} ore · ${game.ship.artifacts} artifact${game.ship.artifacts === 1 ? '' : 's'}`;
}

function showOverlay(which) {
  for (const id of ['title-screen', 'pause-screen', 'win-screen', 'lose-screen']) {
    const el = $(id);
    if (el) el.classList.add('hidden');
  }
  const map = { title: 'title-screen', paused: 'pause-screen', won: 'win-screen', lost: 'lose-screen' };
  const el = $(map[which]);
  if (el) el.classList.remove('hidden');
}

function hideOverlays() {
  for (const id of ['title-screen', 'pause-screen', 'win-screen', 'lose-screen']) {
    const el = $(id);
    if (el) el.classList.add('hidden');
  }
}

// --- actions ---

function tryScan(game, nowMs) {
  const { ship } = game;
  if (nowMs - game.lastScanAt < SCAN_COOLDOWN_MS) return;
  if (!spendFuel(ship, FUEL_SCAN)) {
    logAdd(game.log, 'Scan failed: not enough fuel.', 'warn');
    return;
  }
  game.lastScanAt = nowMs;
  playScan();
  game.scanPulse = { x: ship.x, y: ship.y, born: nowMs, life: 900 };
  let best = null;
  let bestD = SCAN_RANGE * SCAN_RANGE;
  for (const p of game.currentSystem.planets) {
    if (p.scanned || p.depleted) continue;
    const dx = p.x - ship.x;
    const dy = p.y - ship.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (!best) {
    logAdd(game.log, 'Scan: nothing new in range.', 'info');
    return;
  }
  best.scanned = true;
  ship.score += 10;
  spawnParticles(game.particles, best.x, best.y, 14, '140,230,255', 1.2, 700);
  if (best.artifact) {
    logAdd(game.log, `SCAN: derelict on ${best.name} — the LOST BEACON is aboard!`, 'find');
  } else if (best.fuel > 0 && best.minerals > 0) {
    logAdd(game.log, `Scanned ${best.name}: ${best.label} — ${best.minerals} ore, ${best.fuel} fuel.`, 'find');
  } else if (best.fuel > 0) {
    logAdd(game.log, `Scanned ${best.name}: ${best.label} — ${best.fuel} fuel ice.`, 'find');
  } else {
    logAdd(game.log, `Scanned ${best.name}: ${best.label} — ${best.minerals} ore.`, 'find');
  }
}

function tryCollect(game, dtMs) {
  const { ship } = game;
  const target = game.dockTarget;
  if (!target || !game.input.dockHeld) {
    game.dockProgress = 0;
    return;
  }
  game.dockProgress += dtMs;
  if (game.dockProgress < COLLECT_TIME_MS) return;
  game.dockProgress = 0;
  playDock();
  if (target.minerals > 0) {
    ship.minerals += target.minerals;
    ship.score += target.minerals * SCORE_MINERAL;
    logAdd(game.log, `Harvested ${target.minerals} ore from ${target.name}.`, 'good');
  }
  if (target.fuel > 0) {
    addFuel(ship, target.fuel);
    logAdd(game.log, `Refuelled +${target.fuel} from ${target.name}.`, 'good');
    game.distressAt = 0; // a refuel ends the distress countdown
  }
  if (target.artifact) {
    ship.artifacts += 1;
    ship.score += SCORE_ARTIFACT;
    logAdd(game.log, `Recovered the LOST BEACON from ${target.name}! (+${SCORE_ARTIFACT} pts)`, 'good');
    if (game.missionIndex === 1) advanceMission(game, 'Lost Beacon recovered');
  }
  spawnParticles(game.particles, target.x, target.y, 22, '255,220,120', 1.6, 900);
  target.minerals = 0;
  target.fuel = 0;
  target.depleted = true;
}

function tryJump(game, targetSystemId) {
  const { ship } = game;
  if (!neighbours(game.world, game.currentSystem.id).includes(targetSystemId)) {
    logAdd(game.log, 'No jump lane to that system.', 'warn');
    return;
  }
  if (!spendFuel(ship, FUEL_JUMP)) {
    logAdd(game.log, `Jump needs ${FUEL_JUMP} fuel.`, 'warn');
    return;
  }
  const target = game.world.systems[targetSystemId];
  playJump();
  spawnParticles(game.particles, ship.x, ship.y, 30, '140,200,255', 2.4, 800);
  ship.x = target.cx + 200;
  ship.y = target.cy + 140;
  ship.vx *= 0.25;
  ship.vy *= 0.25;
  game.currentSystem = target;
  game.navTarget = null;
  game.mapOpen = false;
  logAdd(game.log, `Jumped to ${target.name} system (-${FUEL_JUMP} fuel).`, 'info');
}

// --- per-frame update ---

function update(game, dtMs, nowMs) {
  const { ship, input } = game;

  // Orbits and drifting rocks always move, even on the title screen.
  for (const s of game.world.systems) {
    for (const p of s.planets) {
      p.angle += p.orbitSpeed * dtMs;
      p.x = s.cx + Math.cos(p.angle) * p.orbit;
      p.y = s.cy + Math.sin(p.angle) * p.orbit;
    }
    for (const field of s.asteroids) {
      for (const r of field.rocks) {
        r.x += r.vx * (dtMs / 16.667);
        r.y += r.vy * (dtMs / 16.667);
        r.rot += r.rotSpeed * (dtMs / 16.667);
      }
    }
  }

  if (game.state !== 'playing') return;

  // Audio starts on the first gesture.
  ensureAudio();

  stepShip(ship, input, dtMs);

  // Which system is the ship in now?
  game.currentSystem = systemAt(game.world, ship.x, ship.y);

  // Charting: fly inside a star's beacon ring.
  const sys = game.currentSystem;
  const dStar = Math.hypot(ship.x - sys.cx, ship.y - sys.cy);
  if (!sys.charted && dStar < 120) {
    sys.charted = true;
    sys.visited = true;
    ship.score += SCORE_SYSTEM_CHARTED;
    logAdd(game.log, `Charted the ${sys.name} system (+${SCORE_SYSTEM_CHARTED} pts).`, 'good');
  } else if (dStar < 400) {
    sys.visited = true;
  }

  // Nearest planet in dock range.
  game.dockTarget = null;
  let bestD = DOCK_RANGE * DOCK_RANGE;
  for (const p of sys.planets) {
    if (p.depleted) continue;
    const dx = p.x - ship.x;
    const dy = p.y - ship.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      game.dockTarget = p;
    }
  }

  // Scan, collect, jump, map, pause, mute.
  if (input.scanPressed) tryScan(game, nowMs);
  tryCollect(game, dtMs);
  if (input.jumpPressed && game.navTarget) {
    const dest = systemAt(game.world, game.navTarget.x, game.navTarget.y);
    if (dest.id !== sys.id) tryJump(game, dest.id);
  }
  if (input.mapPressed) {
    game.mapOpen = !game.mapOpen;
    if (game.mapOpen) logAdd(game.log, 'Star map open — click a neighbouring system to jump.', 'info');
  }
  if (input.pausePressed) {
    game.state = 'paused';
    showOverlay('paused');
  }
  if (input.mutePressed) {
    setMuted(!isMuted());
    logAdd(game.log, isMuted() ? 'Sound muted (N to unmute).' : 'Sound on.', 'info');
  }
  if (input.restartPressed) restart(game);

  // Mouse click: set a nav target (playing) or jump from the map.
  if (input.mouseDown) {
    input.mouseDown = false;
    if (game.mapOpen) {
      const clicked = mapClickSystem(game, input.mouseX, input.mouseY);
      if (clicked !== null && clicked !== sys.id) tryJump(game, clicked);
    } else {
      const w = toWorld(game, input.mouseX, input.mouseY);
      game.navTarget = w;
    }
  }

  // Radiation zones drain the hull.
  for (const z of sys.radiation) {
    const d = Math.hypot(ship.x - z.x, ship.y - z.y);
    if (d < z.radius) {
      const dead = damageHull(ship, (RADIATION_DRAIN_PER_SEC * dtMs) / 1000, 'radiation');
      if (dead) {
        loseGame(game, 'Hull torn apart by radiation.');
        return;
      }
    }
  }

  // Asteroid hits.
  for (const field of sys.asteroids) {
    for (const rock of field.rocks) {
      if (hitAsteroid(ship, rock, nowMs)) {
        logAdd(game.log, 'Hull breach! Asteroid impact (-9 hull).', 'bad');
        spawnParticles(game.particles, ship.x, ship.y, 16, '200,180,150', 1.8, 600);
        if (ship.dead) {
          loseGame(game, 'Hull destroyed by an asteroid field.');
          return;
        }
      }
    }
  }

  // Solar flares: a warning, then damage unless sheltered behind a planet.
  if (!game.flareActive && nowMs - game.lastFlareAt > 42000) {
    game.flareActive = true;
    game.flareWarnAt = nowMs;
    logAdd(game.log, 'WARNING: solar flare incoming — shelter behind a planet!', 'warn');
  }
  if (game.flareActive && nowMs - game.flareWarnAt > FLARE_WARN_MS) {
    game.flareActive = false;
    game.lastFlareAt = nowMs;
    let sheltered = false;
    for (const p of sys.planets) {
      if (Math.hypot(ship.x - p.x, ship.y - p.y) < p.radius + 90) {
        sheltered = true;
        break;
      }
    }
    if (!sheltered) {
      const dead = damageHull(ship, FLARE_DAMAGE, 'solar flare');
      game.flash = { born: nowMs, life: 500 };
      logAdd(game.log, `Solar flare hit the ship (-${FLARE_DAMAGE} hull).`, 'bad');
      if (dead) {
        loseGame(game, 'Hull burned out by a solar flare.');
        return;
      }
    } else {
      logAdd(game.log, 'Sheltered from the flare behind a planet.', 'info');
    }
  }

  // Fuel: out of fuel starts a distress countdown; refuelling ends it.
  if (ship.fuel <= 0 && game.distressAt === 0) {
    game.distressAt = nowMs;
    logAdd(game.log, 'FUEL EMPTY — distress beacon on. Find fuel within 15 seconds!', 'bad');
  }
  if (game.distressAt !== 0 && nowMs - game.distressAt > 15000) {
    loseGame(game, 'Stranded with empty tanks. The Wayfinder drifts silent.');
    return;
  }

  // Return mission: carrying the Beacon, reach the Meridian star.
  checkMissions(game, nowMs, dStar);
  if (game.state !== 'playing') return;

  // Low-fuel / low-hull alarm.
  alarmTick(ship.fuel < FUEL_LOW_WARN, ship.hull < HULL_LOW_WARN, nowMs);

  // Camera follows the ship.
  game.cam.x = ship.x;
  game.cam.y = ship.y;
  game.cam.zoom = 1;

  updateHud({ ...game, mission: missionOf(game) });
  renderLog(game.log, $('log-list'));
}

// Mouse position (CSS pixels on the canvas) -> world coordinates.
function toWorld(game, mx, my) {
  const canvas = game.canvas;
  const scale = canvas.width / canvas.clientWidth;
  const cx = mx * scale;
  const cy = my * scale;
  return screenToWorld(game.cam, cx, cy);
}

// Which system did a map click land on (map coordinates)? Null if none.
function mapClickSystem(game, mx, my) {
  const canvas = game.canvas;
  const scale = canvas.width / canvas.clientWidth;
  const sx = mx * scale;
  const sy = my * scale;
  const minX = -1650;
  const minY = -1250;
  const scaleMap = Math.min(CANVAS_W / 3600, CANVAS_H / 2700);
  const ox = (CANVAS_W - 3600 * scaleMap) / 2;
  const oy = (CANVAS_H - 2700 * scaleMap) / 2;
  let best = null;
  let bestD = 45 * 45;
  for (const s of game.world.systems) {
    const px = ox + (s.cx - minX) * scaleMap;
    const py = oy + (s.cy - minY) * scaleMap;
    const d = (sx - px) * (sx - px) + (sy - py) * (sy - py);
    if (d < bestD) {
      bestD = d;
      best = s.id;
    }
  }
  return best;
}

function restart(game) {
  const fresh = makeGame();
  fresh.state = 'playing';
  Object.assign(game, fresh);
  hideOverlays();
  logAdd(game.log, 'New expedition. Chart systems, find the Beacon, come home.', 'info');
}

// --- deterministic screenshot scenes (?shot=1..4) ---

function setupShot(game) {
  const shot = game.shot;
  if (!shot) return;
  const home = game.world.systems[0];
  if (shot === '1') {
    // Title screen: the ship at home, Meridian rising behind it.
    game.state = 'title';
    game.ship.x = home.cx + 180;
    game.ship.y = home.cy + 120;
    game.cam.x = game.ship.x;
    game.cam.y = game.ship.y;
    showOverlay('title');
  } else if (shot === '2') {
    // Mid-flight: thrusting past a terran planet, HUD and log alive.
    const keth = game.world.systems[1];
    const planet = keth.planets.find((p) => p.kind === 'terran') || keth.planets[0];
    planet.scanned = true;
    keth.charted = true;
    game.currentSystem = keth;
    game.ship.x = planet.x - 190;
    game.ship.y = planet.y + 60;
    game.ship.vx = 1.8;
    game.ship.vy = -0.4;
    game.ship.angle = -0.5;
    game.ship.thrusting = true;
    game.input.up = true; // hold thrust so the engine flame renders
    game.ship.fuel = 62;
    game.ship.hull = 88;
    game.ship.minerals = 120;
    game.ship.score = 310;
    game.cam.x = game.ship.x;
    game.cam.y = game.ship.y;
    game.state = 'playing';
    hideOverlays();
    logAdd(game.log, 'Charted the Keth system (+40 pts).', 'good');
    logAdd(game.log, `Scanned ${planet.name}: Terran world — 48 ore.`, 'find');
    logAdd(game.log, 'Harvested 48 ore from Keth-1.', 'good');
    game.navTarget = { x: planet.x, y: planet.y };
  } else if (shot === '3') {
    // The discovery: scan pulse on the derelict, Beacon found.
    const derelict = findDerelict(game.world);
    const sys = game.world.systems[derelict.system];
    game.currentSystem = sys;
    sys.charted = true;
    derelict.scanned = true;
    game.ship.x = derelict.x - 55;
    game.ship.y = derelict.y + 25;
    game.ship.angle = 0.3;
    game.ship.fuel = 41;
    game.ship.hull = 76;
    game.ship.minerals = 205;
    game.ship.score = 520;
    game.cam.x = game.ship.x;
    game.cam.y = game.ship.y;
    game.scanPulse = { x: derelict.x, y: derelict.y, born: performance.now() - 250, life: 900 };
    game.missionIndex = 1;
    game.state = 'playing';
    hideOverlays();
    logAdd(game.log, `Charted the ${sys.name} system (+40 pts).`, 'good');
    logAdd(game.log, `SCAN: derelict on ${derelict.name} — the LOST BEACON is aboard!`, 'find');
    logAdd(game.log, 'Hold E to dock and take the Beacon.', 'info');
    game.dockTarget = derelict;
  } else if (shot === '4') {
    // Mission complete: the win screen over the home system.
    game.currentSystem = home;
    game.ship.x = home.cx + 180;
    game.ship.y = home.cy + 120;
    game.ship.fuel = 33;
    game.ship.hull = 71;
    game.ship.minerals = 342;
    game.ship.artifacts = 1;
    game.ship.score = 1240;
    game.cam.x = game.ship.x;
    game.cam.y = game.ship.y;
    game.missionIndex = 3;
    game.state = 'won';
    game.world.systems[1].charted = true;
    game.world.systems[7].charted = true;
    logAdd(game.log, 'Mission complete: Lost Beacon recovered (+150 pts).', 'good');
    logAdd(game.log, 'Beacon delivered. Port Meridian is safe. You win!', 'good');
    showOverlay('won');
    $('win-score').textContent = `Score ${game.ship.score} · ${game.ship.minerals} ore · 1 artifact`;
  }
  updateHud({ ...game, mission: missionOf(game) });
  renderLog(game.log, $('log-list'));
}

// --- boot ---

function boot() {
  const canvas = $('game-canvas');
  const ctx = canvas.getContext('2d');
  const game = makeGame();
  game.canvas = canvas;
  bindInput(game.input, canvas);

  // Buttons.
  $('start-btn').addEventListener('click', () => {
    ensureAudio();
    game.state = 'playing';
    hideOverlays();
    logAdd(game.log, 'Launch! Chart 3 systems, find the Lost Beacon, come home.', 'info');
  });
  $('resume-btn').addEventListener('click', () => {
    game.state = 'playing';
    hideOverlays();
  });
  $('restart-btn').addEventListener('click', () => restart(game));
  $('win-restart-btn').addEventListener('click', () => restart(game));
  $('lose-restart-btn').addEventListener('click', () => restart(game));
  $('mute-btn').addEventListener('click', () => {
    setMuted(!isMuted());
    $('mute-btn').textContent = isMuted() ? 'Sound: off (N)' : 'Sound: on (N)';
  });

  setupShot(game);
  if (!game.shot) {
    showOverlay('title');
    logAdd(game.log, 'Welcome aboard the SS Wayfinder. Press LAUNCH to begin.', 'info');
  }

  // The main loop.
  function frame(nowMs) {
    const dtMs = Math.min(50, nowMs - game.lastFrameAt);
    game.lastFrameAt = nowMs;
    game.lastDtMs = dtMs;
    update(game, dtMs, nowMs);
    drawFrame(ctx, game, nowMs);
    clearEdges(game.input);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

document.addEventListener('DOMContentLoaded', boot);
