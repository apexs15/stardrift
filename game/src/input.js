// STARDRIFT — input.js
// Keyboard and mouse state. Thrust on WASD or arrows, Shift to boost,
// Space to scan, E to dock and collect, J to jump, M for the star map,
// P to pause, R to restart, N to mute. A mouse click sets a nav target
// the autopilot line points at; clicking a jump lane's far star jumps.

export function makeInput() {
  return {
    up: false, down: false, left: false, right: false, boost: false,
    mouseX: 0, mouseY: 0, mouseDown: false,
    navX: null, navY: null, // world coords of the nav target, or null
    // Edge-triggered actions: main.js reads and clears these each frame.
    scanPressed: false,
    dockHeld: false,
    jumpPressed: false,
    mapPressed: false,
    pausePressed: false,
    restartPressed: false,
    mutePressed: false,
    confirmPressed: false,
  };
}

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'boost', ShiftRight: 'boost',
};

export function bindInput(input, canvas) {
  const down = (e) => {
    if (e.code === 'Space') {
      input.scanPressed = true;
      e.preventDefault();
      return;
    }
    if (e.code === 'KeyE') { input.dockHeld = true; return; }
    if (e.code === 'KeyJ') { input.jumpPressed = true; return; }
    if (e.code === 'KeyM') { input.mapPressed = true; return; }
    if (e.code === 'KeyP' || e.code === 'Escape') { input.pausePressed = true; return; }
    if (e.code === 'KeyR') { input.restartPressed = true; return; }
    if (e.code === 'KeyN') { input.mutePressed = true; return; }
    if (e.code === 'Enter') { input.confirmPressed = true; return; }
    const dir = KEYMAP[e.code];
    if (dir) {
      input[dir] = true;
      e.preventDefault();
    }
  };
  const up = (e) => {
    if (e.code === 'KeyE') { input.dockHeld = false; return; }
    const dir = KEYMAP[e.code];
    if (dir) input[dir] = false;
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', () => {
    input.up = input.down = input.left = input.right = input.boost = false;
    input.dockHeld = false;
  });

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = e.clientX - r.left;
    input.mouseY = e.clientY - r.top;
  });
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = e.clientX - r.left;
    input.mouseY = e.clientY - r.top;
    input.mouseDown = true;
  });
  window.addEventListener('mouseup', () => { input.mouseDown = false; });
}

// Clear the edge-triggered flags after the frame has read them.
export function clearEdges(input) {
  input.scanPressed = false;
  input.jumpPressed = false;
  input.mapPressed = false;
  input.pausePressed = false;
  input.restartPressed = false;
  input.mutePressed = false;
  input.confirmPressed = false;
}
