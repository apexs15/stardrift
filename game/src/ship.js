// STARDRIFT — ship.js
// The survey ship: position, velocity, thrust with drift, fuel and hull,
// docking and harvesting, and damage from asteroids, radiation and
// solar flares. Pure state and physics; drawing lives in render.js.

import {
  SHIP_THRUST, SHIP_BOOST_MULT, SHIP_DRAG, SHIP_MAX_SPEED, SHIP_TURN,
  SHIP_RADIUS, FUEL_MAX, HULL_MAX, FUEL_THRUST_PER_FRAME,
  FUEL_BOOST_PER_FRAME, FUEL_START, HULL_START, ASTEROID_DAMAGE,
} from './config.js';

export function makeShip(x, y) {
  return {
    x, y,
    vx: 0, vy: 0,
    angle: -Math.PI / 2, // nose up
    fuel: FUEL_START,
    hull: HULL_START,
    minerals: 0,
    artifacts: 0,
    score: 0,
    thrusting: false,
    boosting: false,
    lastAsteroidHitAt: 0,
    dead: false,
    deadReason: '',
  };
}

// One physics step. `keys` is the live input state (WASD/arrows, Shift).
// Returns nothing; the ship's fields are updated in place.
export function stepShip(ship, keys, dtMs) {
  if (ship.dead) return;
  const dt = Math.min(dtMs, 50) / 16.667; // frames, clamped

  let thrusting = false;
  let boosting = false;
  if (ship.fuel > 0) {
    const up = keys.up ? 1 : 0;
    const down = keys.down ? 1 : 0;
    const left = keys.left ? 1 : 0;
    const right = keys.right ? 1 : 0;
    if (left) ship.angle -= SHIP_TURN * dt;
    if (right) ship.angle += SHIP_TURN * dt;
    boosting = !!keys.boost;
    const power = (up ? 1 : 0) - (down ? 0.55 : 0);
    if (power !== 0) {
      thrusting = true;
      const accel = SHIP_THRUST * (boosting ? SHIP_BOOST_MULT : 1) * power;
      ship.vx += Math.cos(ship.angle) * accel * dt;
      ship.vy += Math.sin(ship.angle) * accel * dt;
      ship.fuel -= (boosting ? FUEL_BOOST_PER_FRAME : FUEL_THRUST_PER_FRAME) * dt;
      if (ship.fuel < 0) ship.fuel = 0;
    }
  }
  ship.thrusting = thrusting;
  ship.boosting = boosting;

  // Drag keeps the drift readable and caps the speed.
  ship.vx *= Math.pow(SHIP_DRAG, dt);
  ship.vy *= Math.pow(SHIP_DRAG, dt);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP_MAX_SPEED) {
    ship.vx = (ship.vx / speed) * SHIP_MAX_SPEED;
    ship.vy = (ship.vy / speed) * SHIP_MAX_SPEED;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
}

export function shipRadius() {
  return SHIP_RADIUS;
}

// Damage the hull; returns true when the ship is destroyed.
export function damageHull(ship, amount, reason) {
  if (ship.dead) return true;
  ship.hull -= amount;
  if (ship.hull <= 0) {
    ship.hull = 0;
    ship.dead = true;
    ship.deadReason = reason;
    return true;
  }
  return false;
}

// Spend fuel; returns false when there is not enough.
export function spendFuel(ship, amount) {
  if (ship.fuel < amount) return false;
  ship.fuel -= amount;
  return true;
}

export function addFuel(ship, amount) {
  ship.fuel = Math.min(FUEL_MAX, ship.fuel + amount);
}

export function repairHull(ship, amount) {
  ship.hull = Math.min(HULL_MAX, ship.hull + amount);
}

// Asteroid collision test for one rock. Returns true on a fresh hit
// (the cooldown stops one rock from draining the hull every frame).
export function hitAsteroid(ship, rock, nowMs) {
  const dx = ship.x - rock.x;
  const dy = ship.y - rock.y;
  const rr = SHIP_RADIUS + rock.radius;
  if (dx * dx + dy * dy > rr * rr) return false;
  if (nowMs - ship.lastAsteroidHitAt < 700) return false;
  ship.lastAsteroidHitAt = nowMs;
  // A glancing bounce off the rock.
  const d = Math.max(1, Math.hypot(dx, dy));
  ship.vx += (dx / d) * 1.6;
  ship.vy += (dy / d) * 1.6;
  return damageHull(ship, ASTEROID_DAMAGE, 'asteroid');
}
