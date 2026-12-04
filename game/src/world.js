// STARDRIFT — world.js
// Builds the universe from a seed: 9 star systems on a grid, jump lanes
// between neighbours, planets with resources and hazards, asteroid
// fields, radiation zones and the one derelict carrying the Lost Beacon.
// The world is data only; rendering and physics live elsewhere.

import { SYSTEM_NAMES, SYSTEM_GRID, PLANET_TYPES, WORLD_SEED } from './config.js';
import { makeRng } from './random.js';

// Where each system sits on the map canvas (a wide view the player
// flies across; the camera follows the ship inside one system).
const SYSTEM_SPACING_X = 1500;
const SYSTEM_SPACING_Y = 1100;
const SYSTEM_ORIGIN_X = -1500;
const SYSTEM_ORIGIN_Y = -1100;

const PLANET_KINDS = ['terran', 'volcanic', 'frozen', 'gas', 'anomaly'];

export function buildWorld(seedStr = WORLD_SEED) {
  const rng = makeRng(seedStr);
  const systems = [];

  for (let s = 0; s < 9; s++) {
    const gx = s % 3;
    const gy = Math.floor(s / 3);
    const cx = SYSTEM_ORIGIN_X + gx * SYSTEM_SPACING_X;
    const cy = SYSTEM_ORIGIN_Y + gy * SYSTEM_SPACING_Y;
    const system = {
      id: s,
      name: SYSTEM_NAMES[s],
      cx,
      cy,
      starRadius: rng.int(34, 46),
      starColor: rng.pick(['#ffd27a', '#ffb35c', '#fff3c4', '#ff9d6e']),
      planets: [],
      asteroids: [],
      radiation: [],
      charted: s === 0, // home system starts charted
      visited: s === 0,
    };

    // Planets: 2-3 per system, on wide orbits around the star.
    const count = s === 0 ? 2 : rng.int(2, 3);
    const usedAngles = [];
    for (let p = 0; p < count; p++) {
      let kind = rng.pick(PLANET_KINDS);
      // Home always has a frozen world to refuel on; the derelict
      // appears exactly once, in a far system.
      if (s === 0 && p === 0) kind = 'frozen';
      if (s === 7 && p === 0) kind = 'derelict';
      const angle = rng.range(0, Math.PI * 2);
      usedAngles.push(angle);
      const orbit = rng.range(210, 430);
      const px = cx + Math.cos(angle) * orbit;
      const py = cy + Math.sin(angle) * orbit;
      const type = PLANET_TYPES[kind];
      const planet = {
        id: `${s}-${p}`,
        system: s,
        kind,
        label: type.label,
        name: `${SYSTEM_NAMES[s]}-${p + 1}`,
        x: px,
        y: py,
        orbit,
        angle,
        orbitSpeed: rng.range(0.00012, 0.0004) * (rng.chance(0.5) ? 1 : -1),
        radius: kind === 'gas' ? rng.int(30, 40) : rng.int(16, 26),
        color: type.color,
        dark: type.dark,
        ring: type.ring,
        hazard: type.hazard || null,
        artifact: !!type.artifact,
        minerals: rng.int(type.minerals[0], type.minerals[1]),
        fuel: rng.int(type.fuel[0], type.fuel[1]),
        scanned: false,
        depleted: false,
        seed: rng.int(0, 99999),
      };
      system.planets.push(planet);
    }

    // Asteroid fields: 1-2 clusters per system (not in the home system).
    if (s !== 0) {
      const fields = rng.int(1, 2);
      for (let f = 0; f < fields; f++) {
        const ax = cx + rng.range(-380, 380);
        const ay = cy + rng.range(-300, 300);
        const rocks = [];
        const n = rng.int(7, 11);
        for (let r = 0; r < n; r++) {
          rocks.push({
            x: ax + rng.range(-130, 130),
            y: ay + rng.range(-90, 90),
            radius: rng.range(7, 16),
            vx: rng.range(-0.12, 0.12),
            vy: rng.range(-0.12, 0.12),
            rot: rng.range(0, Math.PI * 2),
            rotSpeed: rng.range(-0.01, 0.01),
            verts: rng.int(6, 9),
            seed: rng.int(0, 99999),
          });
        }
        system.asteroids.push({ x: ax, y: ay, rocks });
      }
    }

    // Radiation zone: one per outer system, a glowing danger circle.
    if (s === 2 || s === 5 || s === 8) {
      system.radiation.push({
        x: cx + rng.range(-260, 260),
        y: cy + rng.range(-200, 200),
        radius: rng.range(90, 130),
      });
    }

    systems.push(system);
  }

  // Jump lanes: neighbours on the grid (right and down), both ways.
  const lanes = [];
  for (let gy = 0; gy < 3; gy++) {
    for (let gx = 0; gx < 3; gx++) {
      const a = SYSTEM_GRID[gy][gx];
      if (gx < 2) lanes.push([a, SYSTEM_GRID[gy][gx + 1]]);
      if (gy < 2) lanes.push([a, SYSTEM_GRID[gy + 1][gx]]);
    }
  }

  return { systems, lanes, seed: seedStr };
}

// The system whose centre is nearest to a point (the one the ship is in).
export function systemAt(world, x, y) {
  let best = world.systems[0];
  let bestD = Infinity;
  for (const s of world.systems) {
    const d = (s.cx - x) * (s.cx - x) + (s.cy - y) * (s.cy - y);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

// Systems directly linked to this one by a jump lane.
export function neighbours(world, systemId) {
  const out = [];
  for (const [a, b] of world.lanes) {
    if (a === systemId) out.push(b);
    else if (b === systemId) out.push(a);
  }
  return out;
}

// The derelict carrying the Lost Beacon (exactly one in the world).
export function findDerelict(world) {
  for (const s of world.systems) {
    for (const p of s.planets) {
      if (p.kind === 'derelict') return p;
    }
  }
  return null;
}
