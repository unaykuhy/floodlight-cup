// ai.js - the computer's football brain for one side: formation shape that shifts
// with the ball, pressing and marking without it, scored decisions with it
// (shoot, pass, dribble, clear), support runs and a goalkeeping brain.
// Difficulty tunes reaction time, accuracy, pressing and support.

(function (FC) {
  'use strict';

  const U = FC.util;
  const PITCH = FC.config.pitch;
  const HALF_L = PITCH.length / 2;
  const HALF_W = PITCH.width / 2;

  const AI = {};

  // Ensure every player has a brain scratchpad.
  function brain(p) {
    if (!p.ai) {
      p.ai = {
        timer: 0,
        target: { x: p.x, y: p.y },
        mode: 'shape',
        markId: -1,
        runPhase: 0,
      };
    }
    return p.ai;
  }

  function goalOf(team) {
    return { x: team.dir * HALF_L, y: 0 };
  }

  function ownGoalOf(team) {
    return { x: -team.dir * HALF_L, y: 0 };
  }

  function distTo(a, b) { return Math.hypot(b.x - a.x, b.y - a.y); }

  function clampPitch(pt, margin) {
    const m = margin || 0.6;
    return {
      x: U.clamp(pt.x, -HALF_L + m, HALF_L - m),
      y: U.clamp(pt.y, -HALF_W + m, HALF_W - m),
    };
  }

  // Closest opponent to a point, ignoring the keeper.
  function nearestOpponent(match, team, pt, skipKeeper) {
    const opp = match.otherTeam(team);
    let best = null, bd = Infinity;
    for (const q of opp.players) {
      if (skipKeeper && q.role === 'GK') continue;
      const d = distTo(q, pt);
      if (d < bd) { bd = d; best = q; }
    }
    return { player: best, dist: bd };
  }

  // How open a straight lane from `from` to `to` is: the distance of the nearest
  // opponent from the lane, capped at 8 m.
  function laneOpenness(match, team, from, to) {
    const opp = match.otherTeam(team);
    const dx = to.x - from.x, dy = to.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = dx / len, ny = dy / len;
    let worst = 8;
    for (const q of opp.players) {
      const rx = q.x - from.x, ry = q.y - from.y;
      const along = rx * nx + ry * ny;
      if (along < 0 || along > len) continue;
      const perp = Math.abs(rx * ny - ry * nx);
      if (perp < worst) worst = perp;
    }
    return worst;
  }

  // --- team shape -----------------------------------------------------------

  function shapeTarget(match, p, teamHasBall, level) {
    const team = p.team;
    const ball = match.ball;
    const base = FC.anchorPosition(team, p.member);
    const influence = p.role === 'DEF' ? 0.5 : 0.46;
    let tx = base.x + (ball.x - base.x) * influence;
    let ty = base.y + (ball.y - base.y) * (p.role === 'DEF' ? 0.5 : 0.44);
    if (teamHasBall) {
      tx += team.dir * (p.role === 'FWD' ? 7 : p.role === 'MID' ? 4.5 : 2.5) * level.support;
    } else {
      tx -= team.dir * (p.role === 'FWD' ? 1 : 3);
    }
    return clampPitch({ x: tx, y: ty });
  }

  // Defensive target: mark the nearest opponent in your zone, staying goal-side.
  function defendTarget(match, p, level) {
    const team = p.team;
    const ownGoal = ownGoalOf(team);
    const opp = match.otherTeam(team);
    let mark = null, bd = Infinity;
    for (const q of opp.players) {
      if (q.role === 'GK') continue;
      if (q === match.ballOwner) continue; // the presser takes the man on the ball
      const d = distTo(p, q);
      if (d < bd) { bd = d; mark = q; }
    }
    if (mark && bd < FC.config.ai.markRadius) {
      brain(p).markId = mark.id;
      const gx = ownGoal.x - mark.x, gy = ownGoal.y - mark.y;
      const gl = Math.hypot(gx, gy) || 1;
      return clampPitch({ x: mark.x + (gx / gl) * 1.1, y: mark.y + (gy / gl) * 1.1 });
    }
    return shapeTarget(match, p, false, level);
  }

  // --- on the ball ----------------------------------------------------------

  function onBallDecision(match, p, level) {
    const team = p.team;
    const rng = match.rng;
    const goal = goalOf(team);
    const distGoal = distTo(p, goal);
    const pressure = nearestOpponent(match, team, p, false).dist;
    const ownGoal = ownGoalOf(team);
    const inOwnThird = Math.abs(p.x - ownGoal.x) < HALF_L * 0.66;

    // 1. Shoot when in range and the angle is worth it.
    const shootRange = FC.config.ai.shootRange;
    if (distGoal < shootRange && Math.abs(p.y) < 20) {
      const angleQuality = 1 - Math.abs(p.y) / 30;
      const pressurePenalty = pressure < 2 ? 0.25 : 0;
      const shootScore = (1 - distGoal / shootRange) * 1.0 + angleQuality * 0.45 - pressurePenalty;
      if (shootScore > 0.42 || (distGoal < 18 && pressure < 5) || (distGoal < 12 && pressure < 9)) {
        // Aim at the far corner, with difficulty-dependent error.
        const corner = { x: goal.x, y: (p.y > 0 ? -1 : 1) * (PITCH.goalWidth / 2 - 0.9) };
        const err = level.shotError;
        const aim = {
          x: corner.x + rng.gauss() * err * 4,
          y: corner.y + rng.gauss() * err * 5,
        };
        match.execShot(p, aim, U.clamp(0.72 + rng() * 0.28, 0, 1));
        return true;
      }
    }

    // 2. Pass: score every teammate by how open the lane is, how far forward, and
    //    how close they are to goal.
    let best = null, bestScore = -Infinity;
    for (const q of match.players) {
      if (q === p || q.team !== team) continue;
      const d = distTo(p, q);
      if (d < 3 || d > 38) continue;
      const openness = laneOpenness(match, team, p, q);
      const forward = (q.x - p.x) * team.dir;
      const qGoal = 1 - distTo(q, goal) / (HALF_L * 2);
      let score = openness * 0.55 + forward * 0.06 + qGoal * 1.2 - d * 0.012;
      const oppNear = nearestOpponent(match, team, q, true).dist;
      score += Math.min(oppNear, 8) * 0.05;
      if (q.role === 'GK') score -= 3;
      if (score > bestScore) { bestScore = score; best = q; }
    }

    const dribbleSpace = nearestOpponent(match, team, p, true).dist;
    const wantQuickRelease = pressure < 2.2 || inOwnThird;

    if (best && (bestScore > 0.75 || wantQuickRelease) && rng() < (p.role === 'DEF' ? 0.9 : 0.8)) {
      const err = level.passError;
      const spread = err * (4 + distTo(p, best) * 0.35);
      const target = {
        x: best.x + rng.gauss() * spread + best.vx * 0.12,
        y: best.y + rng.gauss() * spread + best.vy * 0.12,
      };
      const through = best.x * team.dir > p.x * team.dir + 4;
      match.execPass(p, target, { lob: through && rng() < 0.2, through });
      return true;
    }

    // 3. Clear the ball from danger.
    if (inOwnThird && pressure < 3.5) {
      match.execClear(p);
      return true;
    }

    // 4. Dribble into space toward goal.
    const opp = nearestOpponent(match, team, p, true);
    let avoid = { x: 0, y: 0 };
    if (opp.player && opp.dist < 6) {
      const away = { x: p.x - opp.player.x, y: p.y - opp.player.y };
      avoid = U.scale(U.norm(away), 1.2);
    }
    const towardGoal = U.norm({ x: goal.x - p.x, y: goal.y - p.y });
    const dir = U.norm({ x: towardGoal.x + avoid.x, y: towardGoal.y + avoid.y });
    p.ai.target = clampPitch({ x: p.x + dir.x * 10, y: p.y + dir.y * 10 });
    p.ai.mode = 'dribble';
    return false;
  }

  // --- goalkeeper -----------------------------------------------------------

  function keeperLogic(match, p, dt, level) {
    const team = p.team;
    const ball = match.ball;
    const goal = ownGoalOf(team);
    const side = Math.sign(goal.x);
    const toBall = { x: ball.x - goal.x, y: ball.y - goal.y };
    const distBall = Math.hypot(toBall.x, toBall.y);

    // On the line when the ball is near, on the arc when it is far: always
    // between the ball and the middle of the goal.
    const near = distBall < 24;
    const wantY = U.clamp(ball.y * (near ? 0.8 : 0.4), -PITCH.goalWidth / 2 - 1.2, PITCH.goalWidth / 2 + 1.2);
    // Cutting the angle is a skill: the sharper the level, the further out the
    // keeper comes, but he never stands behind his own line.
    const comeOut = (near ? 0.45 : 1.6) * (level.keeper || 1);
    const wantX = goal.x - side * comeOut;
    let target = { x: wantX, y: wantY };

    // Rush out for a loose ball in the box.
    const closest = match.closestPlayerToBall(team, true);
    const ownClosest = closest && closest.player === p;
    if (distBall < 7 && Math.abs(ball.x - goal.x) < PITCH.penaltyBoxDepth && ball.z < 1.6 && ownClosest && !match.ballOwner) {
      target = { x: ball.x + side * 0.5, y: ball.y };
    }

    // Shot incoming: predict where it crosses the goal line and dive if needed.
    const towardGoal = (ball.vx * side) > 4;
    if (towardGoal) {
      const t = Math.abs((goal.x - ball.x) / (ball.vx || 0.001));
      if (t > 0 && t < 1.4) {
        const yAt = ball.y + ball.vy * t;
        const zAt = ball.z + ball.vz * t - 0.5 * 9.81 * t * t;
        if (Math.abs(yAt) < PITCH.goalWidth / 2 + 1.5 && zAt < PITCH.goalHeight + 0.6) {
          const reach = Math.abs(yAt - p.y);
          const diveReach = 4.4 * (level.keeper || 1);
          if (reach < diveReach && reach > 0.5 && FC.Player.canAct(p)) {
            const dir = { x: U.clamp((ball.x - p.x) * 0.25, -1, 1), y: Math.sign(yAt - p.y) || 0 };
            FC.Player.startDive(p, dir);
          } else {
            target = { x: goal.x - side * 1.0, y: yAt };
          }
        }
      }
    }

    p.ai.target = target;
    p.ai.mode = 'keeper';
    const dx = target.x - p.x, dy = target.y - p.y;
    const d = Math.hypot(dx, dy);
    p.aiCmd = { move: d > 0.25 ? { x: dx / d, y: dy / d } : { x: 0, y: 0 }, sprint: d > 3, slide: false, dive: false };
  }

  // --- per-team update ------------------------------------------------------

  AI.update = function (match, team, dt) {
    const level = match.level;
    const ball = match.ball;
    const owner = match.ballOwner;
    const teamHasBall = owner ? owner.team === team : match.possessionSide === team.side;
    const isHumanTeam = match.humanTeam === team.side;

    const squad = match.players.filter((p) => p.team === team);

    // The nearest outfielder presses the ball.
    let presser = null, pd = Infinity;
    for (const p of squad) {
      if (p.role === 'GK') continue;
      if (isHumanTeam && p.controlled) continue;
      const d = distTo(p, ball);
      if (d < pd) { pd = d; presser = p; }
    }

    for (const p of squad) {
      if (isHumanTeam && (p.controlled || p === match.humanPlayer)) continue;
      const b = brain(p);
      b.timer -= dt;

      if (p.role === 'GK') {
        keeperLogic(match, p, dt, level);
        continue;
      }

      const decide = b.timer <= 0;
      if (decide) b.timer = level.reaction * (0.75 + match.rng() * 0.5);

      const ownerIsThisTeam = owner && owner.team === team;
      const chase = (p === presser) && (!ownerIsThisTeam || owner !== p);

      if (owner && owner === p) {
        if (decide) {
          const acted = onBallDecision(match, p, level);
          if (acted) { p.aiCmd = { move: { x: 0, y: 0 }, sprint: false, slide: false, dive: false }; continue; }
          b.mode = 'dribble';
        }
      } else if (chase) {
        // Close down the ball carrier, or chase a loose ball.
        const lead = owner ? 0.18 : 0.4;
        const aim = { x: ball.x + ball.vx * lead, y: ball.y + ball.vy * lead };
        b.target = aim;
        b.mode = 'press';
      } else if (teamHasBall) {
        if (decide) b.target = shapeTarget(match, p, true, level);
        b.mode = 'support';
      } else {
        if (decide) b.target = defendTarget(match, p, level);
        b.mode = 'defend';
      }

      // Loose ball nearby: still go for it if it is much closer than anything else.
      const loose = !owner && ball.z < 2.2;
      const dBall = distTo(p, ball);
      if (loose && dBall < 6 && p !== presser) {
        b.target = { x: ball.x + ball.vx * 0.2, y: ball.y + ball.vy * 0.2 };
        b.mode = 'chase';
      }

      // Turn the target into a movement command.
      const dx = b.target.x - p.x, dy = b.target.y - p.y;
      const d = Math.hypot(dx, dy);
      const stop = b.mode === 'shape' || b.mode === 'defend' ? 0.8 : 0.15;
      let move = { x: 0, y: 0 };
      if (d > stop) move = { x: dx / d, y: dy / d };
      const sprint = d > 4.5 && (b.mode === 'press' || b.mode === 'chase' || teamHasBall);
      p.aiCmd = { move, sprint, slide: false, dive: false };

      // Tackle the carrier when close. Only one committed slide per team at a
      // time, or a crowd of defenders all ends up on the floor at once.
      const teammateSliding = squad.some((q) => q.slideTime > 0 || q.recovery > 0);
      if (owner && owner.team !== team && !teammateSliding && d < 1.6 && p.cooldown <= 0 && FC.Player.canAct(p)) {
        if (decide && match.rng() < 0.2 * level.pressAggro) {
          FC.Player.startSlide(p, U.norm({ x: ball.x - p.x, y: ball.y - p.y }));
        }
      }
    }
  };

  FC.AI = AI;
}(window.FC = window.FC || {}));
