// render_actors.js - everything that moves on the pitch: layered vector players
// (kits with patterns, run/kick/slide/dive/celebrate poses, shadows), the ball
// with its panels and trail, the referee, the controlled-player ring and the
// particle effects (dust, clippings, confetti, impact flashes).

(function (FC) {
  'use strict';

  const U = FC.util;
  const P = FC.config.pitch;
  const V = FC.config.view;

  const SKINS = ['#f2c9a0', '#e0a878', '#c98a5b', '#9a6440', '#71452c', '#f5d7b8', '#b97a4e'];
  const HAIRS = ['#1b1b1b', '#3a2a1c', '#6b4a26', '#b8925a', '#d9d2c4', '#2b2b33'];

  // Characters are drawn larger than life so they read at broadcast zoom.
  const ACTOR_SCALE = 5.4;
  const BALL_VISUAL = 0.9;

  const RA = {};

  // ------------------------------------------------------------------ kits ---
  function drawShirtPattern(ctx, club, w, h, top) {
    const x = -w / 2;
    ctx.save();
    U.roundRect(ctx, x, top, w, h, 0.18);
    ctx.clip();
    ctx.fillStyle = club.primary;
    ctx.fillRect(x, top, w, h);
    const sec = club.secondary;
    switch (club.pattern) {
      case 'stripes':
        ctx.fillStyle = sec;
        for (let i = 0; i < 4; i += 2) ctx.fillRect(x + (i / 4) * w, top, w / 4, h);
        break;
      case 'hoops':
        ctx.fillStyle = sec;
        for (let i = 0; i < 4; i += 2) ctx.fillRect(x, top + (i / 4) * h, w, h / 4);
        break;
      case 'halves':
        ctx.fillStyle = sec;
        ctx.fillRect(x, top, w / 2, h);
        break;
      case 'sash':
        ctx.fillStyle = sec;
        ctx.beginPath();
        ctx.moveTo(x, top + h);
        ctx.lineTo(x + w * 0.35, top + h);
        ctx.lineTo(x + w, top);
        ctx.lineTo(x + w * 0.65, top);
        ctx.closePath();
        ctx.fill();
        break;
      case 'checks':
        ctx.fillStyle = sec;
        for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) if ((r + c) % 2 === 0) ctx.fillRect(x + c * w / 2, top + r * h / 3, w / 2, h / 3);
        break;
      default:
        ctx.fillStyle = U.rgba(club.accent, 0.7);
        ctx.fillRect(x, top, w, 0.14);
    }
    // A soft light from above and a fold shadow at the bottom.
    const grad = ctx.createLinearGradient(0, top, 0, top + h);
    grad.addColorStop(0, 'rgba(255,255,255,0.18)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, top, w, h);
    ctx.restore();
  }

  // ------------------------------------------------------------- characters ---
  // Draws one footballer at their ground position, upright in screen space but
  // scaled with the camera. `pose` carries slide/dive/kick/celebrate state.
  function drawCharacter(ctx, cam, x, y, opts) {
    const s = cam.worldToScreen(x, y, 0);
    const z = cam.zoom;
    if (s.x < -120 || s.x > V.width + 120 || s.y < -160 || s.y > V.height + 160) return;
    const club = opts.club;
    const pose = opts.pose || {};
    const run = Math.sin(pose.runPhase || 0);
    const stride = Math.min(1, (pose.speed || 0) / 7);

    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.scale(z, z);

    // Ground shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 1.6, 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    const H = ACTOR_SCALE;
    const sliding = (pose.slide || 0) > 0;
    const diving = (pose.dive || 0) > 0;
    const celebrating = (pose.celebrate || 0) > 0;

    ctx.save();
    if (sliding) {
      ctx.translate(0, -0.35);
      ctx.rotate(pose.slideDirY > 0 ? 1.15 : -1.15);
    } else if (diving) {
      ctx.translate(0, -0.9);
      ctx.rotate(pose.diveDirY > 0 ? 1.25 : -1.25);
    }

    const kit = opts.isKeeper ? { ...club, primary: club.keeper, secondary: U.shade(club.keeper, -0.25), pattern: 'plain' } : club;
    const skin = SKINS[opts.seed % SKINS.length];
    const hair = HAIRS[(opts.seed * 7) % HAIRS.length];

    const bob = celebrating ? Math.abs(Math.sin(pose.time * 9)) * 0.5 : Math.abs(run) * 0.10 * stride;
    ctx.translate(0, -bob);

    // Legs (thigh + shin + boot), animated by the stride.
    const legSwing = run * 0.42 * stride;
    const kick = Math.max(0, pose.kick || 0);
    for (const side of [-1, 1]) {
      const swing = side === 1 ? legSwing + kick * 0.9 : -legSwing;
      ctx.strokeStyle = '#e8e8e8';
      ctx.lineCap = 'round';
      ctx.lineWidth = 0.24;
      ctx.beginPath();
      ctx.moveTo(side * 0.18, -H * 0.52);
      ctx.lineTo(side * 0.18 + swing * 0.6, -H * 0.26);
      ctx.lineTo(side * 0.18 + swing, -0.05);
      ctx.stroke();
      // Sock.
      ctx.strokeStyle = club.primary;
      ctx.lineWidth = 0.27;
      ctx.beginPath();
      ctx.moveTo(side * 0.18 + swing * 0.8, -H * 0.18);
      ctx.lineTo(side * 0.18 + swing, -0.06);
      ctx.stroke();
      // Boot.
      ctx.fillStyle = '#15161a';
      ctx.beginPath();
      ctx.ellipse(side * 0.18 + swing, -0.03, 0.2, 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Shorts.
    ctx.fillStyle = club.shorts;
    U.roundRect(ctx, -0.38, -H * 0.56, 0.76, 0.34, 0.1);
    ctx.fill();

    // Torso.
    const torsoTop = -H * 0.88;
    const torsoH = H * 0.34;
    drawShirtPattern(ctx, kit, 0.78, torsoH, torsoTop);

    // Number on the chest.
    ctx.save();
    ctx.scale(1, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '700 0.34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(opts.number || 0), 0, torsoTop + torsoH * 0.55);
    ctx.restore();

    // Arms.
    const armSwing = -run * 0.5 * stride;
    for (const side of [-1, 1]) {
      const swing = side === 1 ? armSwing : -armSwing;
      ctx.strokeStyle = skin;
      ctx.lineWidth = 0.17;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(side * 0.34, torsoTop + 0.12);
      if (celebrating) {
        ctx.lineTo(side * 0.55, torsoTop - 0.35);
        ctx.lineTo(side * 0.6, torsoTop - 0.75);
      } else {
        ctx.lineTo(side * 0.42 + swing * 0.3, torsoTop + 0.55);
        ctx.lineTo(side * 0.40 + swing * 0.6, torsoTop + 0.95);
      }
      ctx.stroke();
    }

    // Head and hair.
    const headY = torsoTop - 0.28;
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(0, headY, 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.arc(0, headY - 0.06, 0.245, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();

    ctx.restore();
    ctx.restore();

    // Name tag and controlled ring are drawn in screen space.
    if (opts.isControlled) {
      const ringY = cam.worldToScreen(x, y, 0);
      ctx.save();
      ctx.strokeStyle = 'rgba(245,197,66,0.95)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(ringY.x, ringY.y, z * 1.15, z * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      const pulse = 1 + Math.sin(performance.now() / 220) * 0.08;
      ctx.strokeStyle = 'rgba(245,197,66,0.35)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(ringY.x, ringY.y, z * 1.15 * pulse, z * 0.42 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Arrow above the head.
      const headScreen = cam.worldToScreen(x, y, ACTOR_SCALE * 1.1);
      ctx.fillStyle = '#f5c542';
      ctx.beginPath();
      ctx.moveTo(headScreen.x, headScreen.y - 6);
      ctx.lineTo(headScreen.x - 5, headScreen.y - 13);
      ctx.lineTo(headScreen.x + 5, headScreen.y - 13);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // ------------------------------------------------------------------ ball ---
  function drawBall(ctx, cam, ball, time, ghost) {
    const b = ghost || ball;
    const s = cam.worldToScreen(b.x, b.y, b.z);
    const ground = cam.worldToScreen(b.x, b.y, 0);
    const z = cam.zoom;
    const r = BALL_VISUAL * z;

    // Shadow fades and shrinks with height.
    const h = Math.max(0, b.z);
    const shadowScale = U.clamp(1 - h * 0.12, 0.35, 1);
    ctx.fillStyle = `rgba(0,0,0,${0.38 * shadowScale})`;
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y, r * 1.1 * shadowScale, r * 0.45 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    if (ghost) {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill();
      return;
    }

    // Trail (a replayed ball snapshot carries none).
    const trail = ball.trail || [];
    if (trail.length > 1) {
      for (let i = 0; i < trail.length; i++) {
        const t = trail[i];
        const ts = cam.worldToScreen(t.x, t.y, t.z);
        ctx.fillStyle = `rgba(255,255,255,${0.14 * t.life})`;
        ctx.beginPath(); ctx.arc(ts.x, ts.y, r * (0.4 + 0.6 * t.life), 0, Math.PI * 2); ctx.fill();
      }
    }

    const glow = ctx.createRadialGradient(s.x, s.y, r * 0.5, s.x, s.y, r * 2.6);
    glow.addColorStop(0, 'rgba(255,255,255,0.30)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(s.x, s.y, r * 2.6, 0, Math.PI * 2); ctx.fill();

    const grad = ctx.createRadialGradient(s.x - r * 0.3, s.y - r * 0.35, r * 0.1, s.x, s.y, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.7, '#e9ecec');
    grad.addColorStop(1, '#a9b2b4');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill();

    // Panels: a rotating pentagon cluster keyed to the ball's travel.
    const travel = Math.hypot(b.x, b.y) * 2.2 + h * 1.7;
    ctx.save();
    ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = 'rgba(20,24,28,0.85)';
    U.polygon(ctx, s.x + Math.cos(travel) * r * 0.35, s.y + Math.sin(travel) * r * 0.25, r * 0.34, 5, travel);
    ctx.fill();
    for (let i = 0; i < 5; i++) {
      const a = travel + (i / 5) * Math.PI * 2;
      const px = s.x + Math.cos(a) * r * 0.78;
      const py = s.y + Math.sin(a) * r * 0.72;
      U.polygon(ctx, px, py, r * 0.22, 5, -a);
      ctx.fill();
    }
    // Highlight.
    const hl = ctx.createRadialGradient(s.x - r * 0.35, s.y - r * 0.4, 0, s.x, s.y, r);
    hl.addColorStop(0, 'rgba(255,255,255,0.55)');
    hl.addColorStop(0.5, 'rgba(255,255,255,0)');
    ctx.fillStyle = hl;
    ctx.fillRect(s.x - r, s.y - r, r * 2, r * 2);
    ctx.restore();
  }

  // ------------------------------------------------------------- particles ---
  const fx = {
    particles: [],
    spawn(kind, x, y, z, opts) {
      const o = opts || {};
      const n = o.count || 1;
      for (let i = 0; i < n; i++) {
        const ang = o.angle != null ? o.angle + (Math.random() - 0.5) * (o.spread || 1) : Math.random() * Math.PI * 2;
        const speed = (o.speed || 2) * (0.4 + Math.random());
        this.particles.push({
          kind,
          x, y, z,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed * 0.6,
          vz: (o.lift || 1.5) * (0.4 + Math.random()),
          life: (o.life || 0.7) * (0.6 + Math.random() * 0.8),
          maxLife: o.life || 0.7,
          size: (o.size || 0.12) * (0.6 + Math.random()),
          color: o.color || '#d8d8c8',
          rot: Math.random() * Math.PI,
          spin: (Math.random() - 0.5) * 8,
        });
      }
      if (this.particles.length > 600) this.particles.splice(0, this.particles.length - 600);
    },
    /** Drop every live particle (used when a scene is rebuilt from scratch). */
    clear() { this.particles.length = 0; },
    update(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) { this.particles.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.vz -= (p.kind === 'confetti' ? 4 : 9) * dt;
        p.vx *= 0.98; p.vy *= 0.98;
        if (p.z < 0) { p.z = 0; p.vz *= -0.3; p.vx *= 0.6; p.vy *= 0.6; }
        p.rot += p.spin * dt;
      }
    },
    draw(ctx, cam) {
      for (const p of this.particles) {
        const s = cam.worldToScreen(p.x, p.y, p.z);
        const a = U.clamp(p.life / p.maxLife, 0, 1);
        const size = Math.max(1.5, p.size * cam.zoom * (p.kind === 'confetti' ? 1 : (1.2 - a * 0.4)));
        ctx.save();
        ctx.globalAlpha = p.kind === 'flash' ? a : a * 0.85;
        ctx.translate(s.x, s.y);
        ctx.rotate(p.rot);
        if (p.kind === 'confetti') {
          ctx.fillStyle = p.color;
          ctx.fillRect(-size / 2, -size / 4, size, size / 2);
        } else if (p.kind === 'flash') {
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 2.5);
          g.addColorStop(0, 'rgba(255,255,240,0.9)');
          g.addColorStop(1, 'rgba(255,255,240,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(0, 0, size * 2.5, 0, Math.PI * 2); ctx.fill();
        } else if (p.kind === 'grass') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1, size * 0.25);
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(size * 0.9, -size * 0.3); ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.arc(0, 0, size, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
    },
  };
  FC.fx = fx;

  // -------------------------------------------------------------- draw all ---
  RA.draw = function (ctx, cam, match, time, replayFrame) {
    const entries = [];
    const pushActor = (y, fn) => entries.push({ y, fn });

    const players = replayFrame ? replayFrame.players : match.players;
    const ballState = replayFrame ? replayFrame.ball : match.ball;

    if (!replayFrame) {
      for (const p of match.players) {
        pushActor(p.y, () => {
          drawCharacter(ctx, cam, p.x, p.y, {
            club: p.team.club,
            seed: p.number + p.teamSide * 13,
            number: p.number,
            isKeeper: p.role === 'GK',
            isControlled: p.controlled && match.state !== 'GOAL' && !match.shootout,
            pose: {
              runPhase: p.runPhase, speed: p.speed, kick: p.kickTime,
              slide: p.slideTime, slideDirY: p.slideDir.y,
              dive: p.diveTime, diveDirY: p.diveDir.y,
              celebrate: match.state === 'GOAL' && match.goalScorer && match.goalScorer.team === p.team ? 1 : 0,
              time,
            },
          });
        });
      }
      // Referee.
      pushActor(match.referee.y, () => {
        drawCharacter(ctx, cam, match.referee.x, match.referee.y, {
          club: { primary: '#1d1f24', secondary: '#f5c542', accent: '#fff', shorts: '#15161a', keeper: '#f5c542', pattern: 'plain' },
          seed: 3, number: 0, isKeeper: false, isControlled: false,
          pose: { runPhase: time * 6, speed: 3, time },
        });
      });
    } else {
      for (const fp of replayFrame.players) {
        pushActor(fp.y, () => {
          const club = match.teams[fp.team].club;
          drawCharacter(ctx, cam, fp.x, fp.y, {
            club, seed: fp.number + fp.team * 13, number: fp.number, isKeeper: fp.role === 'GK',
            pose: { runPhase: fp.runPhase, speed: 4, kick: fp.kick, slide: fp.slide, dive: fp.dive, time },
          });
        });
      }
    }

    pushActor(ballState.y + 0.01, () => drawBall(ctx, cam, ballState, time));

    entries.sort((a, b) => a.y - b.y);
    for (const e of entries) e.fn();

    fx.draw(ctx, cam);
  };

  FC.renderActors = RA;
}(window.FC = window.FC || {}));
