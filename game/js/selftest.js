// selftest.js - a headless soak test: plays many seeded AI-versus-AI matches at
// high speed and fails on exceptions, NaN, a match that never ends, a dead ball
// or a stuck player, or implausible statistics. Run with ?selftest=1 or
// window.__fc.soak(n).

(function (FC) {
  'use strict';

  const ST = {};

  ST.runOne = function (seed, difficulty) {
    const problems = [];
    const match = FC.createMatch({
      seed, difficulty: difficulty || 'Normal',
      homeClub: FC.clubs[seed % FC.clubs.length],
      awayClub: FC.clubs[(seed + 3) % FC.clubs.length],
      halfSeconds: 90, mode: 'soak',
    });
    match.startMatch();
    // Skip the intro quickly.
    let steps = 0;
    const dt = 1 / 120;
    const maxSteps = 120 * 180 * 3;   // three minutes of simulation is plenty
    let deadBall = 0;
    let stuck = new Array(match.players.length).fill(0);
    let lastPos = match.players.map((p) => ({ x: p.x, y: p.y }));
    let goals = 0;

    try {
      while (match.state !== 'FULL_TIME' && steps < maxSteps) {
        match.step(dt);
        steps++;
        const b = match.ball;
        if (!isFinite(b.x + b.y + b.z + b.vx + b.vy + b.vz)) { problems.push('ball NaN at step ' + steps); break; }
        if (b.speed() < 0.1 && !match.ballOwner && match.state === 'PLAY') deadBall += dt; else deadBall = 0;
        if (deadBall > 10) { problems.push('ball dead > 10s at step ' + steps); break; }
        match.players.forEach((p, i) => {
          if (!isFinite(p.x + p.y)) { problems.push('player NaN: ' + p.name); return; }
          const moved = Math.hypot(p.x - lastPos[i].x, p.y - lastPos[i].y);
          // Only live play counts: players stand still by design at restarts,
          // celebrations and half time.
          if (match.state === 'PLAY' && p.role !== 'GK' && moved < 0.002) stuck[i] += dt; else stuck[i] = 0;
          lastPos[i] = { x: p.x, y: p.y };
          if (stuck[i] > 5) { problems.push('player stuck > 5s: ' + p.name); stuck[i] = 0; }
        });
        const totalGoals = match.teams[0].score + match.teams[1].score;
        if (totalGoals > goals) { goals = totalGoals; }
        if (match.teams[0].score + match.teams[1].score > 60) { problems.push('implausible score'); break; }
      }
    } catch (err) {
      problems.push('exception: ' + (err && err.message));
    }

    if (match.state !== 'FULL_TIME') problems.push('never reached full time (state ' + match.state + ')');
    const [pa, pb] = match.possessionPercent();
    if (!isFinite(pa) || !isFinite(pb)) problems.push('possession NaN');
    for (const t of match.teams) {
      if (t.stats.shots > 200) problems.push('implausible shots: ' + t.stats.shots);
      for (const k of Object.keys(t.stats)) if (!isFinite(t.stats[k])) problems.push('stat NaN: ' + k);
    }

    return {
      seed, difficulty,
      score: match.teams[0].score + '-' + match.teams[1].score,
      shots: match.teams[0].stats.shots + '/' + match.teams[1].stats.shots,
      possession: pa + '%',
      steps,
      problems,
    };
  };

  ST.run = function (count, difficulty) {
    const n = count || 10;
    const results = [];
    for (let i = 0; i < n; i++) results.push(ST.runOne(1000 + i * 7, difficulty));
    const failures = results.filter((r) => r.problems.length);
    return {
      count: n,
      passed: n - failures.length,
      failed: failures.length,
      results,
    };
  };

  // Draw a small report card, used by ?selftest=1.
  ST.draw = function (ctx, report) {
    const V = FC.config.view;
    ctx.save();
    ctx.fillStyle = 'rgba(6,10,16,0.94)';
    ctx.fillRect(0, 0, V.width, V.height);
    FC.util.text(ctx, 'SOAK TEST', V.width / 2, 60, { font: '900 30px system-ui, sans-serif', fill: '#fff', align: 'center', baseline: 'middle' });
    FC.util.text(ctx, `${report.passed} passed / ${report.failed} failed of ${report.count} matches`, V.width / 2, 96, {
      font: '700 16px system-ui, sans-serif', fill: report.failed ? '#e5544b' : '#4fd08a', align: 'center', baseline: 'middle',
    });
    let y = 130;
    report.results.forEach((r) => {
      const line = `seed ${r.seed}  ${r.score}  shots ${r.shots}  poss ${r.possession}  ` + (r.problems.length ? r.problems.join('; ') : 'ok');
      FC.util.text(ctx, line, 60, y, { font: '600 12px ui-monospace, Menlo, monospace', fill: r.problems.length ? '#e5544b' : '#cfd6da' });
      y += 18;
    });
    ctx.restore();
  };

  FC.selftest = ST;
}(window.FC = window.FC || {}));
