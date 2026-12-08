// cup.js - the eight-club knockout: a three-round bracket (quarter-final,
// semi-final, final) where the player's own fixture is played for real and the
// rest are quick-simulated with the same match engine. Pure logic and state;
// ui.js draws it.
//
// A cup is { seed, playerIndex, round, rounds, done, champion, playerOut }.
// rounds[r] is an array of fixtures { a, b, played, scoreA, scoreB, pens,
// winner } where a and b are indexes into FC.clubs and pens is null or
// [shooter, keeper] shootout scores.

(function (FC) {
  'use strict';

  const U = FC.util;
  const CUP = {};

  CUP.roundNames = ['Quarter-final', 'Semi-final', 'Final'];
  CUP.size = 8;

  function makeFixtures(entrants) {
    const fixtures = [];
    for (let i = 0; i + 1 < entrants.length; i += 2) {
      fixtures.push({ a: entrants[i], b: entrants[i + 1], played: false, scoreA: 0, scoreB: 0, pens: null, winner: null });
    }
    return fixtures;
  }

  // A fresh cup: every club goes into the hat, the player's among them.
  CUP.create = function (clubs, playerIndex, seed) {
    const rng = U.makeRng((seed >>> 0) || 1);
    const order = clubs.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = order[i]; order[i] = order[j]; order[j] = t;
    }
    const cup = { seed: seed >>> 0, playerIndex, round: 0, rounds: [makeFixtures(order)], done: false, champion: null, playerOut: false };
    return cup;
  };

  CUP.playerFixture = function (cup) {
    if (cup.done) return null;
    const round = cup.rounds[cup.round];
    if (!round) return null;
    return round.find((f) => f.a === cup.playerIndex || f.b === cup.playerIndex) || null;
  };

  // The player's match ended: record its score (and shootout, if any).
  CUP.recordPlayerMatch = function (cup, scorePlayer, scoreOpponent, pensPlayer, pensOpponent) {
    const f = CUP.playerFixture(cup);
    if (!f) return;
    const playerIsA = f.a === cup.playerIndex;
    f.scoreA = playerIsA ? scorePlayer : scoreOpponent;
    f.scoreB = playerIsA ? scoreOpponent : scorePlayer;
    if (pensPlayer != null) f.pens = playerIsA ? [pensPlayer, pensOpponent] : [pensOpponent, pensPlayer];
    const playerWon = pensPlayer != null ? pensPlayer > pensOpponent : scorePlayer > scoreOpponent;
    f.winner = playerWon ? cup.playerIndex : (playerIsA ? f.b : f.a);
    f.played = true;
    if (!playerWon) cup.playerOut = true;
  };

  // Quick-sim one fixture with the real engine: a short match, and a shootout
  // if it is level, exactly as a played match would be decided.
  CUP.simulateFixture = function (cup, f) {
    const match = FC.createMatch({
      seed: (cup.seed + cup.round * 131 + f.a * 17 + f.b * 7) >>> 0,
      difficulty: 'Normal',
      homeClub: FC.clubs[f.a],
      awayClub: FC.clubs[f.b],
      halfSeconds: 45,
      humanSide: null,
      drawRule: 'level',
      mode: 'soak',
    });
    match.startMatch();
    let guard = 0;
    while (match.state !== 'FULL_TIME' && guard++ < 120 * 180) match.step(1 / 120);
    f.scoreA = match.teams[0].score;
    f.scoreB = match.teams[1].score;
    if (f.scoreA === f.scoreB) {
      match.startShootout();
      guard = 0;
      while (!(match.shootout && match.shootout.done) && guard++ < 120 * 120) match.step(1 / 120);
      f.pens = match.shootout.scores.slice();
    }
    const aWins = f.pens ? f.pens[0] > f.pens[1] : f.scoreA > f.scoreB;
    f.winner = aWins ? f.a : f.b;
    f.played = true;
  };

  // Simulate every fixture of the round that was not played yet.
  CUP.simulateRound = function (cup) {
    for (const f of cup.rounds[cup.round]) if (!f.played) CUP.simulateFixture(cup, f);
  };

  // Move to the next round from this round's winners, or crown the champion.
  CUP.advance = function (cup) {
    const winners = cup.rounds[cup.round].map((f) => f.winner);
    if (cup.round + 1 >= CUP.roundNames.length) {
      cup.done = true;
      cup.champion = winners[0];
      return;
    }
    cup.round++;
    cup.rounds.push(makeFixtures(winners));
  };

  // When the player is out, the rest of the cup still plays out so the bracket
  // and the trophy are honest.
  CUP.finishWithoutPlayer = function (cup) {
    while (!cup.done) {
      CUP.simulateRound(cup);
      CUP.advance(cup);
    }
  };

  FC.cup = CUP;
}(window.FC = window.FC || {}));
