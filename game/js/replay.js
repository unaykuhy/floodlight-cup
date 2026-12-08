// replay.js - an eight-second ring buffer of the match's positions plus playback
// (used for the automatic goal replay and the R key while the ball is dead).

(function (FC) {
  'use strict';

  const RATE = 30;        // snapshots per second
  const SECONDS = 8;

  FC.createReplay = function () {
    const frames = [];
    const capacity = RATE * SECONDS;
    return {
      frames,
      accumulator: 0,
      playing: false,
      index: 0,
      speed: 0.6,
      label: '',

      clear() { frames.length = 0; this.playing = false; },

      // Snapshot the match often enough for smooth playback.
      record(match, dt) {
        this.accumulator += dt;
        if (this.accumulator < 1 / RATE) return;
        this.accumulator = 0;
        const ball = match.ball;
        const players = match.players.map((p) => ({
          x: p.x, y: p.y, facing: p.facing, runPhase: p.runPhase,
          slide: p.slideTime, dive: p.diveTime, kick: p.kickTime, team: p.teamSide,
          number: p.number, role: p.role,
        }));
        frames.push({ ball: { x: ball.x, y: ball.y, z: ball.z }, players, camera: { x: match.camera ? match.camera.x : 0, y: match.camera ? match.camera.y : 0 } });
        if (frames.length > capacity) frames.shift();
        if (this.playing) { /* keep recording behind the replay */ }
      },

      start(label, speed, secondsBack) {
        if (frames.length < RATE) return false;
        this.playing = true;
        const back = Math.min(frames.length - 1, Math.floor((secondsBack || 3) * RATE));
        this.index = frames.length - back;
        this.label = label || 'Replay';
        this.speed = speed || 1;
        return true;
      },

      stop() { this.playing = false; },

      // Advance playback; returns the current frame or null when finished.
      update(dt) {
        if (!this.playing) return null;
        this.index += dt * RATE * this.speed;
        if (this.index >= this.frames.length - 1) {
          this.playing = false;
          return null;
        }
        return this.frames[Math.floor(this.index)];
      },
    };
  };
}(window.FC = window.FC || {}));
