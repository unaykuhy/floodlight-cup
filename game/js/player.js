// player.js - one footballer on the field: acceleration, a limited turn rate,
// sprinting and stamina, sliding tackles, keeper dives, animation state and
// body-to-body collisions. Decisions (what to do) live in ai.js and match.js.

(function (FC) {
  'use strict';

  const C = FC.config.player;
  const U = FC.util;
  const PITCH = FC.config.pitch;

  const Player = {};

  // Build the live entity for a team member from team.js.
  Player.create = function (member) {
    return {
      id: member.id,
      team: member.team,
      teamSide: member.team.side,
      member,
      role: member.role,
      number: member.number,
      name: member.name,
      x: 0, y: 0,
      vx: 0, vy: 0,
      facing: member.team.dir > 0 ? 0 : Math.PI,
      stamina: C.staminaMax,
      speed: 0,
      controlled: false,
      sprinting: false,
      cooldown: 0,
      slideTime: 0,
      slideDir: { x: 0, y: 0 },
      recovery: 0,
      diveTime: 0,
      diveDir: { x: 0, y: 0 },
      kickTime: 0,
      kickPower: 0,
      celebrate: 0,
      runPhase: 0,
      stunned: 0,
      lastTouchTime: -99,
      hasBall: false,
    };
  };

  Player.resetTo = function (p, x, y, facing) {
    p.x = x; p.y = y;
    p.vx = 0; p.vy = 0;
    p.facing = facing;
    p.slideTime = 0; p.recovery = 0; p.diveTime = 0;
    p.kickTime = 0; p.cooldown = 0; p.stunned = 0;
    p.stamina = Math.max(p.stamina, 40);
  };

  // Advance one player. `cmd` is {move:{x,y}, sprint, slide, dive} decided by the
  // controller (human input or AI) for this tick.
  Player.step = function (p, dt, cmd) {
    const move = cmd.move || { x: 0, y: 0 };
    const moveLen = Math.hypot(move.x, move.y);

    p.cooldown = Math.max(0, p.cooldown - dt);
    p.stunned = Math.max(0, p.stunned - dt);
    p.kickTime = Math.max(0, p.kickTime - dt * 3.2);
    p.celebrate = Math.max(0, p.celebrate - dt);
    p.recovery = Math.max(0, p.recovery - dt);

    // Sliding: committed momentum, no steering until the slide ends.
    if (p.slideTime > 0) {
      p.slideTime -= dt;
      p.x += p.slideDir.x * C.slideSpeed * dt;
      p.y += p.slideDir.y * C.slideSpeed * dt;
      if (p.slideTime <= 0) {
        p.slideTime = 0;
        p.recovery = C.slideRecovery;
        p.vx = 0; p.vy = 0;
      }
      p.runPhase += dt * 4;
      Player.clampPosition(p);
      return;
    }

    // Keeper dives: a short committed leap toward the ball.
    if (p.diveTime > 0) {
      p.diveTime -= dt;
      const speed = 7.5 * Math.sin(Math.max(0, p.diveTime) * 3.14 + 0.4);
      p.x += p.diveDir.x * speed * dt;
      p.y += p.diveDir.y * speed * dt;
      if (p.diveTime <= 0) { p.recovery = 0.4; p.diveTime = 0; }
      Player.clampPosition(p);
      return;
    }

    const canSprint = cmd.sprint && p.stamina > C.sprintMin && moveLen > 0.05;
    const maxSpeed = p.role === 'GK' ? C.keeperSpeed : (canSprint ? C.sprintSpeed : C.walkSpeed);
    const staminaFactor = 0.75 + 0.25 * (p.stamina / C.staminaMax);
    const target = { x: move.x * maxSpeed * staminaFactor, y: move.y * maxSpeed * staminaFactor };

    const rate = moveLen > 0.05 ? C.accel : C.decel;
    p.vx = U.approach(p.vx, target.x, rate / Math.max(1, maxSpeed) * 3.2, dt);
    p.vy = U.approach(p.vy, target.y, rate / Math.max(1, maxSpeed) * 3.2, dt);

    // Turn rate limit: facing follows the movement direction, not instantly.
    if (moveLen > 0.05) {
      const want = Math.atan2(move.y, move.x);
      const diff = U.angleDiff(p.facing, want);
      const maxTurn = C.turnRate * dt * (1.4 - 0.5 * Math.min(1, p.speed / C.sprintSpeed));
      p.facing += U.clamp(diff, -maxTurn, maxTurn);
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.speed = Math.hypot(p.vx, p.vy);
    p.sprinting = canSprint && p.speed > C.walkSpeed * 0.9;
    p.runPhase += dt * (2.5 + p.speed * 1.35);

    if (canSprint) p.stamina = Math.max(0, p.stamina - C.sprintDrain * dt);
    else p.stamina = Math.min(C.staminaMax, p.stamina + (p.speed < 0.4 ? C.staminaRegenIdle : C.staminaRegen) * dt);

    // A committed slide is the only way past the boundary by much; everyone else
    // stays within a step of the pitch.
    Player.clampPosition(p);
  };

  Player.clampPosition = function (p) {
    const margin = 1.2;
    const hx = PITCH.length / 2 + margin;
    const hy = PITCH.width / 2 + margin;
    if (p.x < -hx) { p.x = -hx; p.vx = Math.max(0, p.vx); }
    if (p.x > hx) { p.x = hx; p.vx = Math.min(0, p.vx); }
    if (p.y < -hy) { p.y = -hy; p.vy = Math.max(0, p.vy); }
    if (p.y > hy) { p.y = hy; p.vy = Math.min(0, p.vy); }
  };

  Player.startSlide = function (p, dir) {
    if (p.slideTime > 0 || p.recovery > 0 || p.cooldown > 0) return false;
    p.slideTime = C.slideTime;
    p.tackledThisSlide = false;
    p.slideDir = U.norm(dir && (dir.x || dir.y) ? dir : U.fromAngle(p.facing));
    p.facing = Math.atan2(p.slideDir.y, p.slideDir.x);
    p.cooldown = C.slideTime + C.slideRecovery;
    return true;
  };

  Player.startDive = function (p, dir) {
    if (p.diveTime > 0 || p.recovery > 0) return false;
    p.diveTime = 0.45;
    p.diveDir = U.norm(dir);
    if (p.diveDir.x === 0 && p.diveDir.y === 0) p.diveDir = U.fromAngle(p.facing);
    p.facing = Math.atan2(p.diveDir.y, p.diveDir.x);
    return true;
  };

  Player.isSliding = (p) => p.slideTime > 0;
  Player.isDiving = (p) => p.diveTime > 0;
  Player.canAct = (p) => p.slideTime <= 0 && p.diveTime <= 0 && p.recovery <= 0 && p.stunned <= 0;

  // Foot position: a little ahead of the body centre, used for kicks.
  Player.foot = function (p, distance) {
    const d = distance || 0.55;
    return { x: p.x + Math.cos(p.facing) * d, y: p.y + Math.sin(p.facing) * d };
  };

  // Push overlapping bodies apart so players never stand inside each other.
  Player.resolveCollisions = function (players) {
    const r2 = (C.radius * 2) * (C.radius * 2);
    for (let i = 0; i < players.length; i++) {
      const a = players[i];
      for (let j = i + 1; j < players.length; j++) {
        const b = players[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.0001 && d2 < r2) {
          const d = Math.sqrt(d2);
          const push = (C.radius * 2 - d) * 0.5;
          const nx = dx / d, ny = dy / d;
          a.x -= nx * push; a.y -= ny * push;
          b.x += nx * push; b.y += ny * push;
        }
      }
    }
  };

  FC.Player = Player;
}(window.FC = window.FC || {}));
