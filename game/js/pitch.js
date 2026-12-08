// pitch.js - pure geometry of the field: bounds, goal mouths, penalty areas and
// where the ball is out of play. It knows nothing about teams, players or the score.

(function (FC) {
  'use strict';

  const P = FC.config.pitch;
  const HALF_L = P.length / 2;
  const HALF_W = P.width / 2;

  const pitch = {
    halfLength: HALF_L,
    halfWidth: HALF_W,

    inBounds(x, y) {
      return Math.abs(x) <= HALF_L && Math.abs(y) <= HALF_W;
    },

    clampToPitch(x, y, margin) {
      const m = margin || 0;
      return {
        x: Math.max(-HALF_L + m, Math.min(HALF_L - m, x)),
        y: Math.max(-HALF_W + m, Math.min(HALF_W - m, y)),
      };
    },

    // Is a point inside the goal mouth at the end x = side * halfLength?
    inGoalMouth(y, z, side) {
      return Math.abs(y) <= P.goalWidth / 2 && z >= 0 && z <= P.goalHeight;
    },

    goalCentre(side) {
      return { x: side * HALF_L, y: 0, z: 0 };
    },

    inPenaltyBox(x, y, side) {
      const depth = P.penaltyBoxDepth;
      const along = side > 0 ? x >= HALF_L - depth : x <= -HALF_L + depth;
      return along && Math.abs(y) <= P.penaltyBoxWidth / 2;
    },

    inGoalArea(x, y, side) {
      const depth = P.goalAreaDepth;
      const along = side > 0 ? x >= HALF_L - depth : x <= -HALF_L + depth;
      return along && Math.abs(y) <= P.goalAreaWidth / 2;
    },

    // Where the ball left the field, if it did. Returns null while it is in play,
    // else { type: 'goal' | 'throwIn' | 'goalKick' | 'corner', side, x, y } with
    // side the goal-line end (+1 or -1) for goal, goal kick and corner.
    outOfPlay(ball, radius) {
      const r = radius || 0;
      if (Math.abs(ball.x) > HALF_L + r) {
        const side = ball.x > 0 ? 1 : -1;
        if (ball.z <= P.goalHeight + r && Math.abs(ball.y) <= P.goalWidth / 2) {
          return { type: 'goal', side, x: ball.x, y: ball.y };
        }
        return { type: 'goalLine', side, x: ball.x, y: ball.y };
      }
      if (Math.abs(ball.y) > HALF_W + r) {
        return { type: 'touchLine', side: ball.y > 0 ? 1 : -1, x: ball.x, y: ball.y };
      }
      return null;
    },

    // Restart spot for a dead ball. `lastTouchSide` is +1/-1 for the team that
    // touched it last; the side taking the restart is the other one.
    restartSpot(kind, ball, side) {
      const x = Math.max(-HALF_L, Math.min(HALF_L, ball.x));
      const y = Math.max(-HALF_W, Math.min(HALF_W, ball.y));
      if (kind === 'throwIn') {
        return { x, y: side > 0 ? HALF_W : -HALF_W, teamAttack: side > 0 ? -1 : 1 };
      }
      if (kind === 'corner') {
        // The defending side put it behind: corner at the nearest corner.
        const cornerSide = ball.x > 0 ? 1 : -1;
        const ySide = ball.y > 0 ? 1 : -1;
        return { x: cornerSide * HALF_L, y: ySide * HALF_W, teamAttack: -cornerSide };
      }
      if (kind === 'goalKick') {
        return { x: side * (HALF_L - P.goalAreaDepth + 0.6), y: -Math.sign(ball.y || 1) * 4, teamAttack: -side };
      }
      return { x, y };
    },
  };

  FC.pitch = pitch;
}(window.FC = window.FC || {}));
