// STARDRIFT — config.js
// Every tunable number of the game in one place: ship, fuel, hull,
// scan, jump, hazards, missions and the look of each planet type.
// Nothing here is read from the network; the whole game is offline.

export const WORLD_SEED = 'stardrift-1';

export const CANVAS_W = 1280;
export const CANVAS_H = 720;

// --- ship ---
export const SHIP_THRUST = 0.055; // acceleration per frame at full thrust
export const SHIP_BOOST_MULT = 1.9; // Shift: stronger thrust, more fuel
export const SHIP_DRAG = 0.995; // space drag per frame (keeps drift, caps speed)
export const SHIP_MAX_SPEED = 4.6;
export const SHIP_TURN = 0.09; // radians per frame while turning
export const SHIP_RADIUS = 11;

// --- fuel & hull ---
export const FUEL_MAX = 100;
export const HULL_MAX = 100;
export const FUEL_THRUST_PER_FRAME = 0.045; // burned while thrusting
export const FUEL_BOOST_PER_FRAME = 0.11; // burned while boosting
export const FUEL_JUMP = 15; // one jump between systems
export const FUEL_SCAN = 2; // one scan pulse
export const FUEL_START = 78;
export const HULL_START = 100;
export const FUEL_LOW_WARN = 25;
export const HULL_LOW_WARN = 30;

// --- scan & collect ---
export const SCAN_RANGE = 260; // px: a planet must be this close to scan
export const SCAN_COOLDOWN_MS = 900;
export const DOCK_RANGE = 64; // px: close enough to dock and collect
export const COLLECT_TIME_MS = 900; // holding E to finish a harvest

// --- hazards ---
export const ASTEROID_DAMAGE = 9; // hull lost on one asteroid hit
export const ASTEROID_HIT_COOLDOWN_MS = 700;
export const RADIATION_DRAIN_PER_SEC = 3.5; // hull per second inside a zone
export const FLARE_WARN_MS = 4000; // warning before a solar flare
export const FLARE_DAMAGE = 14;

// --- scoring ---
export const SCORE_MINERAL = 1; // per unit of minerals
export const SCORE_ARTIFACT = 250; // per artifact recovered
export const SCORE_SYSTEM_CHARTED = 40; // per new system visited
export const SCORE_MISSION = 150; // per mission stage completed

// --- missions (the campaign the player finishes to win) ---
export const MISSIONS = [
  {
    id: 'chart',
    title: 'Chart 3 star systems',
    detail: 'Jump to new systems and fly within 120 px of their beacon star.',
    target: 3,
  },
  {
    id: 'beacon',
    title: 'Recover the Lost Beacon',
    detail: 'Find the derelict ship, scan it, and dock to take the Beacon artifact.',
    target: 1,
  },
  {
    id: 'return',
    title: 'Return to Port Meridian',
    detail: 'Carry the Beacon home. Dock at the station with at least 10 fuel left.',
    target: 1,
  },
];

// --- planets: what each kind holds and how it looks ---
export const PLANET_TYPES = {
  terran: { label: 'Terran world', minerals: [35, 60], fuel: [0, 0], color: '#4f9e57', dark: '#2c5e33', ring: false },
  volcanic: { label: 'Volcanic world', minerals: [55, 90], fuel: [0, 0], color: '#c65a2e', dark: '#7a2f14', ring: false, hazard: 'lava' },
  frozen: { label: 'Frozen world', minerals: [10, 25], fuel: [25, 40], color: '#9fd8e8', dark: '#5a8fa3', ring: false },
  gas: { label: 'Gas giant', minerals: [0, 0], fuel: [30, 50], color: '#d8a95c', dark: '#8a6a2e', ring: true },
  derelict: { label: 'Derelict ship', minerals: [0, 0], fuel: [0, 0], color: '#b8bcc4', dark: '#6d727c', ring: false, artifact: true },
  anomaly: { label: 'Anomaly', minerals: [15, 30], fuel: [10, 20], color: '#a06fd8', dark: '#5e3a8a', ring: false },
};

// --- star map layout (systems on a 3x3 grid, jump lanes between neighbours) ---
export const SYSTEM_NAMES = [
  'Meridian', 'Keth', 'Voss', 'Ilyra', 'Tarn', 'Ostro', 'Nerys', 'Cald', 'Zev',
];
export const SYSTEM_GRID = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
];

// --- log ---
export const LOG_MAX_ENTRIES = 9;
