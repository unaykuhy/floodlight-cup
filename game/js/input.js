// input.js - keyboard and mouse state with edge detection, plus the pointer's
// position in the game's logical 1280x720 space. Nothing here knows the rules.

(function (FC) {
  'use strict';

  const state = {
    held: Object.create(null),
    pressed: Object.create(null),
    released: Object.create(null),
    mouse: { x: FC.config.view.width / 2, y: FC.config.view.height / 2, inside: false, down: false, rightDown: false },
    clicked: false,
    rightClicked: false,
    anyPressed: false,
    firstInputFired: false,
    firstInputHandlers: [],
  };

  // Keys the browser would otherwise scroll or focus with while playing.
  const CAPTURED = new Set([
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab',
    'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyJ', 'KeyK', 'KeyL', 'KeyQ', 'KeyE',
    'KeyM', 'KeyV', 'KeyP', 'KeyR', 'Enter', 'ShiftLeft', 'ShiftRight',
  ]);

  function fireFirstInput() {
    if (state.firstInputFired) return;
    state.firstInputFired = true;
    for (const fn of state.firstInputHandlers) {
      try { fn(); } catch (err) { /* one listener's failure never blocks the game */ }
    }
  }

  function onKeyDown(e) {
    if (CAPTURED.has(e.code)) e.preventDefault();
    fireFirstInput();
    if (e.repeat) return;
    state.held[e.code] = true;
    state.pressed[e.code] = true;
    state.anyPressed = true;
  }

  function onKeyUp(e) {
    state.held[e.code] = false;
    state.released[e.code] = true;
  }

  function toLogical(canvas, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const sx = FC.config.view.width / rect.width;
    const sy = FC.config.view.height / rect.height;
    return { x: (clientX - rect.left) * sx, y: (clientY - rect.top) * sy };
  }

  const input = {
    state,

    init(canvas) {
      this.canvas = canvas;
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', () => {
        state.held = Object.create(null);
        state.mouse.down = false;
        state.mouse.rightDown = false;
      });
      canvas.addEventListener('mousemove', (e) => {
        const p = toLogical(canvas, e.clientX, e.clientY);
        state.mouse.x = p.x; state.mouse.y = p.y; state.mouse.inside = true;
      });
      canvas.addEventListener('mouseleave', () => { state.mouse.inside = false; });
      canvas.addEventListener('mousedown', (e) => {
        fireFirstInput();
        const p = toLogical(canvas, e.clientX, e.clientY);
        state.mouse.x = p.x; state.mouse.y = p.y;
        if (e.button === 0) { state.mouse.down = true; state.clicked = true; }
        if (e.button === 2) { state.mouse.rightDown = true; state.rightClicked = true; }
        e.preventDefault();
      });
      window.addEventListener('mouseup', (e) => {
        if (e.button === 0) state.mouse.down = false;
        if (e.button === 2) state.mouse.rightDown = false;
      });
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      canvas.addEventListener('touchstart', () => fireFirstInput(), { passive: true });
    },

    // The first user gesture: used to unlock WebAudio.
    onFirstInput(fn) {
      if (state.firstInputFired) fn();
      else state.firstInputHandlers.push(fn);
    },

    down(code) { return !!state.held[code]; },
    pressed(code) { return !!state.pressed[code]; },
    released(code) { return !!state.released[code]; },
    anyPressed() { return state.anyPressed; },
    // Edge read that also clears it, so one key press acts once even when a
    // rendered frame runs several simulation ticks.
    consume(code) {
      const v = !!state.pressed[code];
      state.pressed[code] = false;
      return v;
    },
    consumeClick() {
      const v = state.clicked;
      state.clicked = false;
      return v;
    },
    clicked() { return state.clicked; },
    rightClicked() { return state.rightClicked; },
    mouseDown() { return state.mouse.down; },
    mouseRightDown() { return state.mouse.rightDown; },
    mouse() { return state.mouse; },

    // Movement axis from WASD or the arrow keys, normalised to length <= 1.
    axis() {
      let x = 0, y = 0;
      if (state.held.KeyA || state.held.ArrowLeft) x -= 1;
      if (state.held.KeyD || state.held.ArrowRight) x += 1;
      if (state.held.KeyW || state.held.ArrowUp) y -= 1;
      if (state.held.KeyS || state.held.ArrowDown) y += 1;
      const l = Math.hypot(x, y);
      if (l > 1) { x /= l; y /= l; }
      return { x, y };
    },

    sprint() { return !!(state.held.ShiftLeft || state.held.ShiftRight); },

    // Clear per-frame edges; called once at the end of every rendered frame.
    endFrame() {
      state.pressed = Object.create(null);
      state.released = Object.create(null);
      state.clicked = false;
      state.rightClicked = false;
      state.anyPressed = false;
    },
  };

  FC.input = input;
}(window.FC = window.FC || {}));
