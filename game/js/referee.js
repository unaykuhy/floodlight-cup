// referee.js - the official's judgement: was that tackle a foul, how bad was it,
// and is it a penalty? It returns a decision; match.js stops play and shows it.

(function (FC) {
  'use strict';

  const U = FC.util;
  const C = FC.config.referee;

  const Referee = {};

  // Review a tackle that made contact. `tackler` slid or lunged at `victim`.
  // Returns null for a fair challenge, or a decision object:
  // { foul, card: null|'yellow'|'red', penalty, severity, reason }
  Referee.reviewTackle = function (match, tackler, victim, ball) {
    if (!tackler || !victim || tackler.team === victim.team) return null;

    const ballDistToTackler = Math.hypot(ball.x - tackler.x, ball.y - tackler.y);
    const wonBall = ballDistToTackler < 1.3;

    // A clean slide that reaches the ball first is a good tackle.
    if (wonBall && match.rng() < 0.8) return null;

    // From behind: the tackler's motion points the same way as the victim's body.
    const fromBehind = Math.cos(victim.facing - Math.atan2(tackler.vy, tackler.vx)) > 0.35;
    const late = ballDistToTackler > 2.2;
    const sliding = FC.Player.isSliding(tackler);

    let severity = 0.2;
    if (sliding) severity += 0.25;
    if (fromBehind) severity += 0.2;
    if (late) severity += 0.25;
    if (!wonBall) severity += 0.15;
    severity = U.clamp(severity + (match.rng() - 0.5) * 0.15, 0, 1);

    if (!sliding && wonBall) return null;
    if (severity < 0.35 && match.rng() < 0.5) return null;

    const penalty = FC.pitch.inPenaltyBox(victim.x, victim.y, victim.team.dir);
    let card = null;
    if (severity >= C.redSeverity) card = 'red';
    else if (severity >= C.yellowSeverity) card = 'yellow';

    const reason = fromBehind ? 'tackle from behind' : (late ? 'late challenge' : 'clumsy tackle');
    return { foul: true, card, penalty, severity, reason, victim, tackler };
  };

  // A foul off the ball (a shove while the ball is elsewhere).
  Referee.reviewShove = function (match, offender, victim) {
    if (match.rng() > 0.35) return null;
    return {
      foul: true, card: null, severity: 0.4,
      penalty: FC.pitch.inPenaltyBox(victim.x, victim.y, victim.team.dir),
      reason: 'shove', victim, tackler: offender,
    };
  };

  FC.referee = Referee;
}(window.FC = window.FC || {}));
