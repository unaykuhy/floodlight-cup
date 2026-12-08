// util.js - small shared helpers: maths, 2D vectors, a seeded random number
// generator, easing, colour and canvas text utilities. No game rules live here.

(function (FC) {
  'use strict';

  const U = {};

  U.clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.invLerp = (a, b, v) => (b === a ? 0 : (v - a) / (b - a));
  U.smoothstep = (t) => t * t * (3 - 2 * t);
  U.sign = (v) => (v < 0 ? -1 : v > 0 ? 1 : 0);
  U.dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
  U.dist2 = (ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay; return dx * dx + dy * dy; };
  U.angleDiff = (a, b) => {
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  };
  U.moveTowards = (v, target, maxDelta) => {
    const d = target - v;
    return Math.abs(d) <= maxDelta ? target : v + Math.sign(d) * maxDelta;
  };
  U.approach = (v, target, rate, dt) => v + (target - v) * (1 - Math.exp(-rate * dt));

  // --- 2D vectors as plain {x, y} objects (z handled separately where needed) ---
  U.vec = (x = 0, y = 0) => ({ x, y });
  U.add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
  U.sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
  U.scale = (a, s) => ({ x: a.x * s, y: a.y * s });
  U.len = (a) => Math.hypot(a.x, a.y);
  U.norm = (a) => {
    const l = Math.hypot(a.x, a.y);
    return l < 1e-9 ? { x: 0, y: 0 } : { x: a.x / l, y: a.y / l };
  };
  U.dot = (a, b) => a.x * b.x + a.y * b.y;
  U.rot = (a, ang) => {
    const c = Math.cos(ang), s = Math.sin(ang);
    return { x: a.x * c - a.y * s, y: a.x * s + a.y * c };
  };
  U.fromAngle = (ang, len = 1) => ({ x: Math.cos(ang) * len, y: Math.sin(ang) * len });

  // --- seeded RNG (mulberry32): the same seed always plays the same match ---
  U.makeRng = function (seed) {
    let a = (seed >>> 0) || 0x9e3779b9;
    const rng = function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    rng.range = (lo, hi) => lo + rng() * (hi - lo);
    rng.int = (lo, hi) => Math.floor(lo + rng() * (hi - lo + 1));
    rng.pick = (arr) => arr[Math.floor(rng() * arr.length)];
    rng.chance = (p) => rng() < p;
    rng.gauss = () => {
      let u = 0, v = 0;
      while (u === 0) u = rng();
      while (v === 0) v = rng();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };
    return rng;
  };

  U.hashString = function (s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };

  // --- easing ---
  U.easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  U.easeInCubic = (t) => t * t * t;
  U.easeInOutQuad = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  U.easeOutBack = (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  U.easeOutElastic = (t) => {
    if (t === 0 || t === 1) return t;
    return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1;
  };

  // --- clock and number formatting ---
  U.formatClock = function (totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
  };
  U.formatMinute = (m) => Math.floor(m) + "'";

  // --- colour helpers ---
  U.hexToRgb = function (hex) {
    let h = hex.replace('#', '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  };
  U.rgba = function (hex, a) {
    const c = U.hexToRgb(hex);
    return `rgba(${c.r},${c.g},${c.b},${a})`;
  };
  U.mixColor = function (a, b, t) {
    const ca = U.hexToRgb(a), cb = U.hexToRgb(b);
    const r = Math.round(U.lerp(ca.r, cb.r, t));
    const g = Math.round(U.lerp(ca.g, cb.g, t));
    const bl = Math.round(U.lerp(ca.b, cb.b, t));
    return `rgb(${r},${g},${bl})`;
  };
  U.shade = function (hex, amount) {
    const c = U.hexToRgb(hex);
    const f = (v) => U.clamp(Math.round(amount >= 0 ? v + (255 - v) * amount : v * (1 + amount)), 0, 255);
    return `rgb(${f(c.r)},${f(c.g)},${f(c.b)})`;
  };

  // --- canvas text with an outline, the game's standard label style ---
  U.text = function (ctx, str, x, y, opts) {
    const o = opts || {};
    ctx.save();
    ctx.font = o.font || '600 16px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = o.align || 'left';
    ctx.textBaseline = o.baseline || 'alphabetic';
    if (o.stroke) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = o.strokeWidth || 4;
      ctx.strokeStyle = o.stroke;
      ctx.strokeText(str, x, y);
    }
    ctx.fillStyle = o.fill || '#fff';
    ctx.fillText(str, x, y);
    ctx.restore();
  };

  U.roundRect = function (ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  };

  // Regular polygon path, used for badges and the ball's panels.
  U.polygon = function (ctx, cx, cy, radius, sides, rotation) {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = rotation + (i / sides) * Math.PI * 2;
      const px = cx + Math.cos(a) * radius;
      const py = cy + Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  U.titleCase = (s) => s.replace(/(^|\s)\S/g, (c) => c.toUpperCase());

  FC.util = U;
}(window.FC = window.FC || {}));
