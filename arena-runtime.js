/* Small, dependency-free runtime shared by the legacy arena and its tests. */
(function (root) {
  'use strict';
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const aliases = { arrowleft: 'a', arrowright: 'd', arrowup: 'w', ' ': 'w' };
  const key = value => aliases[String(value || '').toLowerCase()] || String(value || '').toLowerCase();
  function joystick(dx, dy, rotated, radius) {
    // The arena is rotated clockwise on portrait devices; use its local axes.
    const x = rotated ? dy : dx, y = rotated ? -dx : dy;
    const magnitude = Math.hypot(x, y);
    const factor = magnitude ? Math.min(1, radius / magnitude) : 1;
    return { x: x * factor, y: y * factor, direction: Math.abs(x) < radius * .27 ? 0 : Math.sign(x) };
  }
  function fixedClock(stepMs = 1000 / 60, maxSteps = 5) {
    let carry = 0;
    return {
      reset() { carry = 0; },
      advance(delta, tick) {
        carry += clamp(Number.isFinite(delta) ? delta : 0, 0, stepMs * maxSteps);
        let steps = 0;
        while (carry + .000001 >= stepMs && steps < maxSteps) {
          carry -= stepMs;
          steps++;
          if (tick() === false) { carry = 0; break; }
        }
        return steps;
      }
    };
  }
  function actionQueue(limit = 4) {
    let items = [];
    return {
      push(action) { if (action && items.length < limit) items.push(action); },
      shift() { return items.shift() || null; },
      clear() { items = []; }
    };
  }
  function viewport(width, height, pixelRatio) {
    const rotated = height > width;
    const cssWidth = rotated ? height : width, cssHeight = rotated ? width : height;
    const scale = clamp(cssHeight / 540, .72, 1.55);
    const dpr = clamp(pixelRatio || 1, 1, 1.75);
    return { rotated, cssWidth, cssHeight, width: cssWidth / scale, height: cssHeight / scale, dpr, renderScale: dpr * scale };
  }
  const api = { clamp, key, joystick, fixedClock, actionQueue, viewport };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ArenaRuntime = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
