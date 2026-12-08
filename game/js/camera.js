// camera.js - the oblique 2.5D view: projects world metres to screen pixels,
// follows the ball with look-ahead and smoothing, zooms with the action, cycles
// broadcast / wide / tactical modes, and shakes on big moments.

(function (FC) {
  'use strict';

  const U = FC.util;
  const V = FC.config.view;
  const C = FC.config.camera;

  FC.createCamera = function () {
    const mode = C.modes[0];
    return {
      modeIndex: 0,
      mode,
      x: 0, y: 0,          // world focus point (ground plane)
      zoom: mode.zoom,
      oblique: mode.oblique,
      shake: 0,
      shakeX: 0, shakeY: 0,
      punch: 0,

      setMode(i) {
        this.modeIndex = ((i % C.modes.length) + C.modes.length) % C.modes.length;
        this.mode = C.modes[this.modeIndex];
        return this.mode;
      },
      cycleMode() { return this.setMode(this.modeIndex + 1); },

      reset() {
        this.x = 0; this.y = 0;
        this.zoom = this.mode.zoom;
        this.oblique = this.mode.oblique;
        this.shake = 0; this.punch = 0;
      },

      addShake(amount) { this.shake = Math.min(1.4, this.shake + amount); },
      addPunch(amount) { this.punch = Math.min(1, this.punch + amount); },

      update(dt, ball, controlled, celebration) {
        const m = this.mode;
        const celeb = U.clamp(celebration || 0, 0, 1);
        let tx = ball.x, ty = ball.y * 0.72;
        if (controlled && m.name !== 'Wide') {
          tx = tx * 0.75 + controlled.x * 0.25;
          ty = ty * 0.75 + controlled.y * 0.72 * 0.25;
        }
        const ahead = m.lookAhead;
        tx += U.clamp(ball.vx * 0.25, -6, 6) * ahead;
        ty += U.clamp(ball.vy * 0.25, -4, 4) * ahead;

        if (m.name === 'Wide' && celeb < 0.5) {
          tx = 0; ty = 0;
        }
        // Keep the pitch roughly framed; a goal celebration may push right up to
        // the goal line so the net, the keeper and the celebrating players fill it.
        const marginX = 14 - celeb * 12;
        const marginY = 10 - celeb * 6;
        tx = U.clamp(tx, -FC.config.pitch.length / 2 + marginX, FC.config.pitch.length / 2 - marginX);
        ty = U.clamp(ty, -FC.config.pitch.width / 2 + marginY, FC.config.pitch.width / 2 - marginY);

        this.x = U.approach(this.x, tx, C.smoothing, dt);
        this.y = U.approach(this.y, ty, C.smoothing, dt);

        const speed = Math.hypot(ball.vx, ball.vy);
        const baseZoom = U.clamp(m.zoom - speed * 0.06 * (m.zoomMax - m.zoomMin) / 3, m.zoomMin, m.zoomMax);
        // Push in on a goal for the celebration, then ease back for the kickoff.
        const targetZoom = baseZoom * (1 + celeb * 0.85);
        this.zoom = U.approach(this.zoom, targetZoom * (1 + this.punch * 0.12), C.zoomSmoothing, dt);
        this.oblique = U.approach(this.oblique, m.oblique, 3, dt);

        this.punch = Math.max(0, this.punch - dt * 2.2);
        this.shake = Math.max(0, this.shake - dt * C.shakeDecay);
        const s = this.shake * this.shake * 9;
        this.shakeX = (Math.random() * 2 - 1) * s;
        this.shakeY = (Math.random() * 2 - 1) * s;
      },

      // World point (ground plane or with height) to screen pixels.
      worldToScreen(x, y, z) {
        return {
          x: (x - this.x) * this.zoom + V.width / 2 + this.shakeX,
          y: ((y - this.y) * this.oblique - (z || 0)) * this.zoom + V.height / 2 + this.shakeY,
        };
      },

      // Screen pixels back to the ground plane.
      screenToWorld(sx, sy) {
        return {
          x: (sx - V.width / 2 - this.shakeX) / this.zoom + this.x,
          y: (sy - V.height / 2 - this.shakeY) / (this.zoom * this.oblique) + this.y,
        };
      },

      // Set the canvas transform for drawing in world space (pitch, lines).
      applyGround(ctx) {
        ctx.translate(V.width / 2 + this.shakeX, V.height / 2 + this.shakeY);
        ctx.scale(this.zoom, this.zoom * this.oblique);
        ctx.translate(-this.x, -this.y);
      },

      // The metres visible across the screen, useful for culling.
      viewWidth() { return V.width / this.zoom; },
      viewHeight() { return V.height / (this.zoom * this.oblique); },
    };
  };
}(window.FC = window.FC || {}));
