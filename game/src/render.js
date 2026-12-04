// STARDRIFT — render.js
// Everything the player sees: the parallax starfield and nebulae, the
// star systems with their planets and hazards, the ship with its engine
// flame and thrust particles, scan pulses and discovery flashes, and
// the DOM HUD (fuel, hull, resources, mission, log). Canvas 2D only.

import { CANVAS_W, CANVAS_H } from './config.js';
import { makeRng } from './random.js';

// --- background: three parallax star layers + soft nebulae, seeded ---
const bgRng = makeRng('stardrift-bg');
const STARS = [];
for (let layer = 0; layer < 3; layer++) {
  const n = [90, 60, 35][layer];
  for (let i = 0; i < n; i++) {
    STARS.push({
      x: bgRng.range(0, 2400),
      y: bgRng.range(0, 1600),
      layer,
      size: bgRng.range(0.6, 1.4 + layer * 0.5),
      tw: bgRng.range(0, Math.PI * 2),
    });
  }
}
const NEBULAE = [];
for (let i = 0; i < 7; i++) {
  NEBULAE.push({
    x: bgRng.range(0, 2400),
    y: bgRng.range(0, 1600),
    r: bgRng.range(220, 520),
    color: bgRng.pick(['88,60,160', '30,90,140', '160,60,90', '40,110,90']),
    alpha: bgRng.range(0.05, 0.11),
  });
}

export function makeCamera() {
  return { x: 0, y: 0, zoom: 1 };
}

export function worldToScreen(cam, wx, wy) {
  return {
    x: (wx - cam.x) * cam.zoom + CANVAS_W / 2,
    y: (wy - cam.y) * cam.zoom + CANVAS_H / 2,
  };
}

export function screenToWorld(cam, sx, sy) {
  return {
    x: (sx - CANVAS_W / 2) / cam.zoom + cam.x,
    y: (sy - CANVAS_H / 2) / cam.zoom + cam.y,
  };
}

// --- particles (thrust exhaust, pickup sparkles, jump burst) ---
export function makeParticles() {
  return [];
}

export function spawnParticles(list, x, y, n, color, speed, lifeMs) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = Math.random() * speed;
    list.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: lifeMs * (0.5 + Math.random() * 0.5),
      born: performance.now(),
      color,
      size: 1 + Math.random() * 2.4,
    });
  }
}

function stepParticles(list, dtMs) {
  const now = performance.now();
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    if (now - p.born > p.life) {
      list.splice(i, 1);
      continue;
    }
    p.x += p.vx * (dtMs / 16.667);
    p.y += p.vy * (dtMs / 16.667);
  }
}

// --- the frame ---
export function drawFrame(ctx, game, nowMs) {
  const { cam, world, ship, particles, scanPulse, flash } = game;
  const dt = game.lastDtMs || 16.667;
  stepParticles(particles, dt);

  // Deep space.
  const bg = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  bg.addColorStop(0, '#050914');
  bg.addColorStop(0.55, '#0a1026');
  bg.addColorStop(1, '#120a24');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  drawNebulae(ctx, cam);
  drawStars(ctx, cam, nowMs);

  const sys = game.currentSystem;
  if (game.mapOpen) {
    drawMap(ctx, game, nowMs);
  } else {
    drawLanes(ctx, game);
    drawStar(ctx, sys, cam, nowMs);
    for (const p of sys.planets) drawPlanet(ctx, p, cam, nowMs, game);
    drawRadiation(ctx, sys, cam, nowMs);
    drawAsteroids(ctx, sys, cam, nowMs);
    if (game.navTarget) drawNavLine(ctx, game);
    drawShip(ctx, ship, cam, nowMs, particles);
    if (scanPulse) drawScanPulse(ctx, scanPulse, cam, nowMs);
  }
  drawParticles(ctx, particles, cam);

  if (flash && nowMs - flash.born < flash.life) {
    const k = 1 - (nowMs - flash.born) / flash.life;
    ctx.fillStyle = `rgba(255, 220, 130, ${0.22 * k})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }
}

function drawNebulae(ctx, cam) {
  for (const nb of NEBULAE) {
    const sx = ((nb.x - cam.x * 0.12) % 2400 + 2400) % 2400 - 400;
    const sy = ((nb.y - cam.y * 0.12) % 1600 + 1600) % 1600 - 300;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, nb.r);
    g.addColorStop(0, `rgba(${nb.color}, ${nb.alpha})`);
    g.addColorStop(1, `rgba(${nb.color}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(sx - nb.r, sy - nb.r, nb.r * 2, nb.r * 2);
  }
}

function drawStars(ctx, cam, nowMs) {
  for (const st of STARS) {
    const par = [0.15, 0.35, 0.6][st.layer];
    const sx = (((st.x - cam.x * par) % 2400) + 2400) % 2400 - 560;
    const sy = (((st.y - cam.y * par) % 1600) + 1600) % 1600 - 440;
    if (sx < -10 || sx > CANVAS_W + 10 || sy < -10 || sy > CANVAS_H + 10) continue;
    const tw = 0.55 + 0.45 * Math.sin(nowMs / 900 + st.tw);
    ctx.fillStyle = `rgba(255, 255, 255, ${tw * (0.35 + st.layer * 0.25)})`;
    ctx.fillRect(sx, sy, st.size, st.size);
  }
}

function drawLanes(ctx, game) {
  const { cam, world } = game;
  ctx.save();
  ctx.strokeStyle = 'rgba(120, 170, 255, 0.20)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([8, 10]);
  for (const [a, b] of world.lanes) {
    const sa = world.systems[a];
    const sb = world.systems[b];
    const pa = worldToScreen(cam, sa.cx, sa.cy);
    const pb = worldToScreen(cam, sb.cx, sb.cy);
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawStar(ctx, sys, cam, nowMs) {
  const p = worldToScreen(cam, sys.cx, sys.cy);
  const r = sys.starRadius * cam.zoom;
  const pulse = 1 + 0.04 * Math.sin(nowMs / 700);
  const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.2);
  g.addColorStop(0, sys.starColor);
  g.addColorStop(0.25, 'rgba(255, 190, 90, 0.35)');
  g.addColorStop(1, 'rgba(255, 190, 90, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = sys.starColor;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff8e0';
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.55 * pulse, 0, Math.PI * 2);
  ctx.fill();
  // Beacon ring around the star: fly inside it to chart the system.
  ctx.strokeStyle = 'rgba(255, 220, 120, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 8]);
  ctx.beginPath();
  ctx.arc(p.x, p.y, 120 * cam.zoom, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255, 230, 150, 0.9)';
  ctx.font = `600 ${Math.max(11, 13 * cam.zoom)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(sys.name, p.x, p.y - r - 14);
}

function drawPlanet(ctx, p, cam, nowMs, game) {
  const pos = worldToScreen(cam, p.x, p.y);
  const r = Math.max(4, p.radius * cam.zoom);
  if (pos.x < -80 || pos.x > CANVAS_W + 80 || pos.y < -80 || pos.y > CANVAS_H + 80) return;

  if (p.ring) {
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(-0.35);
    ctx.strokeStyle = 'rgba(216, 169, 92, 0.55)';
    ctx.lineWidth = Math.max(1.5, 3 * cam.zoom);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.9, r * 0.55, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const g = ctx.createRadialGradient(pos.x - r * 0.35, pos.y - r * 0.4, r * 0.1, pos.x, pos.y, r);
  g.addColorStop(0, p.color);
  g.addColorStop(1, p.dark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
  ctx.fill();

  // Craters / surface marks, seeded per planet so they never move.
  const pr = makeRng(`planet-${p.seed}`);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  for (let i = 0; i < 4; i++) {
    const a = pr.range(0, Math.PI * 2);
    const d = pr.range(0, r * 0.55);
    ctx.beginPath();
    ctx.arc(pos.x + Math.cos(a) * d, pos.y + Math.sin(a) * d, r * pr.range(0.12, 0.22), 0, Math.PI * 2);
    ctx.fill();
  }

  if (p.kind === 'derelict') {
    // The derelict is a broken ship hull, not a round planet.
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(0.5 + 0.05 * Math.sin(nowMs / 1200));
    ctx.fillStyle = '#c8ccd4';
    ctx.fillRect(-r * 1.3, -r * 0.3, r * 2.6, r * 0.6);
    ctx.fillStyle = '#6d727c';
    ctx.fillRect(-r * 0.4, -r * 0.55, r * 0.8, r * 1.1);
    ctx.fillStyle = '#ff5a4e';
    ctx.beginPath();
    ctx.arc(r * 0.9, 0, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Status ring: unscanned (grey dashed), scanned (cyan), depleted (dim).
  ctx.save();
  ctx.strokeStyle = p.depleted
    ? 'rgba(160, 160, 160, 0.35)'
    : p.scanned
      ? 'rgba(90, 220, 255, 0.8)'
      : 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash(p.scanned ? [] : [3, 5]);
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, r + 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Label + what a scan revealed.
  ctx.fillStyle = 'rgba(230, 240, 255, 0.92)';
  ctx.font = `600 ${Math.max(11, 12 * cam.zoom)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(p.name, pos.x, pos.y + r + 20);
  if (p.scanned && !p.depleted) {
    ctx.fillStyle = '#8fe8ff';
    ctx.font = `${Math.max(10, 11 * cam.zoom)}px system-ui, sans-serif`;
    const what = p.artifact
      ? 'BEACON aboard'
      : p.fuel > 0 && p.minerals > 0
        ? `+${p.minerals} ore · +${p.fuel} fuel`
        : p.fuel > 0
          ? `+${p.fuel} fuel`
          : `+${p.minerals} ore`;
    ctx.fillText(what, pos.x, pos.y + r + 35);
  } else if (p.depleted) {
    ctx.fillStyle = 'rgba(180, 190, 205, 0.7)';
    ctx.font = `${Math.max(10, 11 * cam.zoom)}px system-ui, sans-serif`;
    ctx.fillText('depleted', pos.x, pos.y + r + 35);
  }

  // Dock prompt when the ship is close.
  if (game.dockTarget === p) {
    ctx.fillStyle = '#ffe27a';
    ctx.font = `700 ${Math.max(12, 13 * cam.zoom)}px system-ui, sans-serif`;
    ctx.fillText(p.scanned ? 'Hold E — dock & collect' : 'Press SPACE to scan', pos.x, pos.y - r - 16);
  }
}

function drawRadiation(ctx, sys, cam, nowMs) {
  for (const z of sys.radiation) {
    const p = worldToScreen(cam, z.x, z.y);
    const r = z.radius * cam.zoom;
    const pulse = 0.10 + 0.05 * Math.sin(nowMs / 500);
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    g.addColorStop(0, `rgba(190, 60, 220, ${pulse})`);
    g.addColorStop(1, 'rgba(190, 60, 220, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(220, 120, 255, 0.5)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(230, 160, 255, 0.85)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RADIATION', p.x, p.y);
  }
}

function drawAsteroids(ctx, sys, cam, nowMs) {
  for (const field of sys.asteroids) {
    for (const rock of field.rocks) {
      const p = worldToScreen(cam, rock.x, rock.y);
      const r = Math.max(3, rock.radius * cam.zoom);
      if (p.x < -40 || p.x > CANVAS_W + 40 || p.y < -40 || p.y > CANVAS_H + 40) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(rock.rot + nowMs * rock.rotSpeed * 0.016);
      ctx.fillStyle = '#8a8378';
      ctx.strokeStyle = '#5c564c';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const pr = makeRng(`rock-${rock.seed}`);
      const verts = rock.verts;
      for (let i = 0; i < verts; i++) {
        const a = (i / verts) * Math.PI * 2;
        const rr = r * pr.range(0.75, 1.1);
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawNavLine(ctx, game) {
  const { cam, ship, navTarget } = game;
  const a = worldToScreen(cam, ship.x, ship.y);
  const b = worldToScreen(cam, navTarget.x, navTarget.y);
  ctx.save();
  ctx.strokeStyle = 'rgba(140, 230, 255, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 7]);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(140, 230, 255, 0.9)';
  ctx.beginPath();
  ctx.arc(b.x, b.y, 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawShip(ctx, ship, cam, nowMs, particles) {
  const p = worldToScreen(cam, ship.x, ship.y);
  const r = Math.max(6, 11 * cam.zoom);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(ship.angle + Math.PI / 2);

  // Engine flame while thrusting.
  if (ship.thrusting && !ship.dead) {
    const flick = 0.8 + 0.35 * Math.sin(nowMs / 40);
    const len = r * (ship.boosting ? 2.4 : 1.7) * flick;
    const g = ctx.createLinearGradient(0, r * 0.6, 0, r * 0.6 + len);
    g.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
    g.addColorStop(0.5, 'rgba(255, 140, 50, 0.7)');
    g.addColorStop(1, 'rgba(255, 80, 30, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-r * 0.45, r * 0.6);
    ctx.lineTo(0, r * 0.6 + len);
    ctx.lineTo(r * 0.45, r * 0.6);
    ctx.closePath();
    ctx.fill();
    if (Math.random() < 0.6) {
      spawnParticles(particles, ship.x - Math.cos(ship.angle) * r, ship.y - Math.sin(ship.angle) * r, 1, '255,170,80', 0.6, 420);
    }
  }

  // Hull: a sleek survey-ship silhouette, white with a cyan stripe.
  ctx.fillStyle = ship.dead ? '#5a5f6a' : '#e8eef7';
  ctx.strokeStyle = '#7fa8c9';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.5);
  ctx.lineTo(r * 0.85, r * 0.9);
  ctx.lineTo(r * 0.35, r * 0.55);
  ctx.lineTo(-r * 0.35, r * 0.55);
  ctx.lineTo(-r * 0.85, r * 0.9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#39c6e8';
  ctx.beginPath();
  ctx.arc(0, -r * 0.45, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(57, 198, 232, 0.5)';
  ctx.fillRect(-r * 0.6, r * 0.55, r * 1.2, r * 0.18);
  ctx.restore();

  // Low-fuel / low-hull blink.
  if (!ship.dead && (ship.fuel < 25 || ship.hull < 30) && Math.sin(nowMs / 260) > 0) {
    ctx.strokeStyle = ship.fuel < 25 ? 'rgba(255, 90, 70, 0.9)' : 'rgba(255, 180, 60, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 9, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawScanPulse(ctx, pulse, cam, nowMs) {
  const age = nowMs - pulse.born;
  const k = age / pulse.life;
  if (k >= 1) return;
  const p = worldToScreen(cam, pulse.x, pulse.y);
  const r = (20 + k * 260) * cam.zoom;
  ctx.save();
  ctx.strokeStyle = `rgba(120, 230, 255, ${0.85 * (1 - k)})`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `rgba(120, 230, 255, ${0.4 * (1 - k)})`;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawParticles(ctx, list, cam) {
  const now = performance.now();
  for (const p of list) {
    const s = worldToScreen(cam, p.x, p.y);
    const k = 1 - (now - p.born) / p.life;
    if (k <= 0) continue;
    ctx.fillStyle = `rgba(${p.color}, ${0.8 * k})`;
    ctx.fillRect(s.x - p.size / 2, s.y - p.size / 2, p.size, p.size);
  }
}

// --- the star map (M): the whole 3x3 grid, systems and lanes ---
function drawMap(ctx, game, nowMs) {
  const { world, ship } = game;
  ctx.fillStyle = 'rgba(4, 8, 20, 0.72)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  const minX = -1650;
  const minY = -1250;
  const scale = Math.min(CANVAS_W / 3600, CANVAS_H / 2700);
  const ox = (CANVAS_W - 3600 * scale) / 2;
  const oy = (CANVAS_H - 2700 * scale) / 2;
  const toMap = (wx, wy) => ({ x: ox + (wx - minX) * scale, y: oy + (wy - minY) * scale });

  ctx.save();
  ctx.strokeStyle = 'rgba(120, 170, 255, 0.35)';
  ctx.lineWidth = 1.5;
  for (const [a, b] of world.lanes) {
    const pa = toMap(world.systems[a].cx, world.systems[a].cy);
    const pb = toMap(world.systems[b].cx, world.systems[b].cy);
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  }
  for (const s of world.systems) {
    const p = toMap(s.cx, s.cy);
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 26);
    g.addColorStop(0, s.starColor);
    g.addColorStop(1, 'rgba(255, 190, 90, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = s.starColor;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = s.charted ? '#e8f2ff' : 'rgba(200, 215, 240, 0.55)';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(s.name + (s.charted ? '' : ' ?'), p.x, p.y + 24);
    if (s.planets.some((pl) => pl.artifact && !pl.depleted)) {
      ctx.fillStyle = '#ffe27a';
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillText('BEACON?', p.x, p.y + 40);
    }
  }
  const sp = toMap(ship.x, ship.y);
  ctx.strokeStyle = '#39c6e8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sp.x, sp.y, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#39c6e8';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('YOU', sp.x, sp.y - 14);
  ctx.restore();

  ctx.fillStyle = 'rgba(230, 240, 255, 0.9)';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('STAR MAP — click a neighbouring system to jump (15 fuel) · M to close', CANVAS_W / 2, 34);
}

// --- DOM HUD ---
export function updateHud(game) {
  const { ship, currentSystem, mission } = game;
  const $ = (id) => document.getElementById(id);
  const fuelBar = $('fuel-bar');
  if (fuelBar) {
    fuelBar.style.width = `${ship.fuel}%`;
    fuelBar.className = ship.fuel < 25 ? 'bar-fill low' : 'bar-fill';
  }
  const hullBar = $('hull-bar');
  if (hullBar) {
    hullBar.style.width = `${ship.hull}%`;
    hullBar.className = ship.hull < 30 ? 'bar-fill low' : 'bar-fill';
  }
  const set = (id, text) => {
    const el = $(id);
    if (el && el.textContent !== text) el.textContent = text;
  };
  set('fuel-num', `${Math.ceil(ship.fuel)} / 100`);
  set('hull-num', `${Math.ceil(ship.hull)} / 100`);
  set('ore-num', `${ship.minerals}`);
  set('artifact-num', `${ship.artifacts}`);
  set('score-num', `${ship.score}`);
  set('system-name', currentSystem ? currentSystem.name : '—');
  set('mission-title', mission ? mission.title : '—');
  set('mission-detail', mission ? mission.detail : '');
  const charted = game.world.systems.filter((s) => s.charted).length;
  set('charted-num', `${charted} / 9`);
}
