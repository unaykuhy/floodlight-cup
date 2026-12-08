// ball.js - the ball's 3D motion: gravity, air drag, spin (curl and lift), bouncing
// and rolling on the grass, goal posts, crossbar and net. It reports physical events
// (post hit, net hit) and leaves the rules of play to match.js.

(function (FC) {
  'use strict';

  const C = FC.config.ball;
  const P = FC.config.pitch;
  const HALF_L = FC.config.pitch.length / 2;
  const HALF_W = FC.config.pitch.width / 2;

  FC.createBall = function () {
    return {
      x: 0, y: 0, z: C.radius,
      vx: 0, vy: 0, vz: 0,
      spin: 0,            // curl around the vertical axis
      lift: 0,            // backspin/topspin around the horizontal axis
      lastTouch: null,
      lastTouchTeam: -1,
      trail: [],
      netRipple: 0,
      postFlash: 0,
      inNet: false,
      rolling: true,

      reset(x, y) {
        this.x = x || 0; this.y = y || 0; this.z = C.radius + 0.01;
        this.vx = 0; this.vy = 0; this.vz = 0;
        this.spin = 0; this.lift = 0;
        this.trail.length = 0;
        this.lastTouch = null; this.lastTouchTeam = -1;
        this.netRipple = 0; this.postFlash = 0; this.inNet = false;
      },

      speed() { return Math.hypot(this.vx, this.vy); },

      // A kick: direction in the ground plane, speed in m/s, lift fraction, curl.
      kick(dirX, dirY, speed, lift, curl) {
        const l = Math.hypot(dirX, dirY) || 1;
        this.vx = (dirX / l) * speed;
        this.vy = (dirY / l) * speed;
        this.vz = speed * (lift || 0);
        this.spin = curl || 0;
        this.lift = 0;
        this.rolling = false;
        this.inNet = false;
      },

      // Soft touch used for dribbles: keeps the ball just ahead of a running player.
      nudge(dirX, dirY, speed) {
        const l = Math.hypot(dirX, dirY) || 1;
        this.vx = (dirX / l) * speed;
        this.vy = (dirY / l) * speed;
        this.rolling = true;
      },

      step(dt) {
        const speed = Math.hypot(this.vx, this.vy);
        const airborne = this.z > C.radius + 0.02 || this.vz !== 0;

        if (airborne) {
          this.vz -= C.gravity * dt;
          const drag = Math.min(0.6, C.airDrag * Math.hypot(speed, this.vz) * dt);
          this.vx *= 1 - drag; this.vy *= 1 - drag; this.vz *= 1 - drag;
          // Magnus effect: curl bends the flight sideways, lift adds or removes height.
          if (this.spin !== 0 && speed > 0.5) {
            const ax = -this.vy / speed, ay = this.vx / speed;
            this.vx += ax * this.spin * C.magnus * speed * dt;
            this.vy += ay * this.spin * C.magnus * speed * dt;
          }
          if (this.lift !== 0) this.vz += this.lift * C.magnus * speed * dt;
        } else {
          const decay = Math.exp(-C.groundFriction * dt);
          this.vx *= decay; this.vy *= decay;
          if (speed < 0.12) { this.vx = 0; this.vy = 0; }
        }

        this.spin *= Math.exp(-C.spinDecay * dt);
        this.lift *= Math.exp(-C.spinDecay * dt);

        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.z += this.vz * dt;

        // Grass.
        if (this.z < C.radius) {
          this.z = C.radius;
          if (this.vz < -0.5) {
            this.vz = -this.vz * C.restitution;
            this.vx *= 0.9; this.vy *= 0.9;
          } else {
            this.vz = 0;
          }
        }

        this.collidePosts(dt);
        this.collideNet(dt);

        if (this.netRipple > 0) this.netRipple = Math.max(0, this.netRipple - dt * 1.6);
        if (this.postFlash > 0) this.postFlash = Math.max(0, this.postFlash - dt * 3);

        // Trail for fast balls.
        if (speed > 9) {
          this.trail.push({ x: this.x, y: this.y, z: this.z, life: 1, speed });
          if (this.trail.length > 16) this.trail.shift();
        }
        for (let i = this.trail.length - 1; i >= 0; i--) {
          this.trail[i].life -= dt * 3.2;
          if (this.trail[i].life <= 0) this.trail.splice(i, 1);
        }
      },

      // Posts and crossbar: two uprights per goal plus the bar across the mouth.
      collidePosts(dt) {
        const R = C.radius + P.postRadius;
        for (const side of [-1, 1]) {
          const gx = side * HALF_L;
          for (const gy of [-P.goalWidth / 2, P.goalWidth / 2]) {
            const dx = this.x - gx, dy = this.y - gy;
            const d2 = dx * dx + dy * dy;
            if (d2 < R * R && this.z < P.goalHeight + R) {
              const d = Math.sqrt(d2) || 0.0001;
              const nx = dx / d, ny = dy / d;
              this.x = gx + nx * R; this.y = gy + ny * R;
              const vn = this.vx * nx + this.vy * ny;
              if (vn < 0) {
                this.vx -= (1 + C.postRestitution) * vn * nx;
                this.vy -= (1 + C.postRestitution) * vn * ny;
                this.postFlash = 1;
                if (FC.audio && FC.audio.post) FC.audio.post(Math.min(1, Math.abs(vn) / 20));
              }
            }
          }
          // Crossbar: the ball hits the underside of the bar crossing the goal line.
          const nearLine = Math.abs(this.x - gx) < C.radius + 0.1;
          if (nearLine && Math.abs(this.y) < P.goalWidth / 2 && this.z > P.goalHeight - C.radius && this.z < P.goalHeight + C.radius) {
            if (this.vz > 0) {
              this.z = P.goalHeight - C.radius;
              this.vz = -this.vz * C.postRestitution;
              this.postFlash = 1;
              if (FC.audio && FC.audio.post) FC.audio.post(0.6);
            }
          }
        }
      },

      // Inside a goal the net eats the ball's energy and ripples where it struck.
      collideNet(dt) {
        const backX = HALF_L + P.goalDepth;
        for (const side of [-1, 1]) {
          if (Math.abs(this.y) > P.goalWidth / 2 || this.z > P.goalHeight) continue;
          if (side * this.x > HALF_L) {
            this.inNet = true;
            const back = side * backX;
            if (side * this.x > backX - C.radius) {
              this.x = back - side * C.radius;
              this.vx = -side * Math.abs(this.vx) * 0.2;
              this.netRipple = 1;
            }
            const drag = Math.exp(-C.netDrag * dt);
            this.vx *= drag; this.vy *= drag;
            if (Math.abs(this.y) > P.goalWidth / 2 - C.radius) {
              this.y = Math.sign(this.y) * (P.goalWidth / 2 - C.radius);
              this.vy *= -0.2;
              this.netRipple = 1;
            }
            if (this.z > P.goalHeight - C.radius) {
              this.z = P.goalHeight - C.radius;
              this.vz = -Math.abs(this.vz) * 0.2;
              this.netRipple = 1;
            }
          }
        }
      },
    };
  };
}(window.FC = window.FC || {}));
