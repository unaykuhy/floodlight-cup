// main.js - boot and wiring: the canvas with its device-pixel-ratio scaling and
// 16:9 letterbox, the fixed-timestep loop with interpolated rendering, menu and
// match flow, camera and audio keys, replay, screenshot scenarios, the attract
// match, and the debug hooks on window.__fc.

(function (FC) {
  'use strict';

  const U = FC.util;
  const V = FC.config.view;
  const SIM = FC.config.sim;

  const params = new URLSearchParams(location.search);
  const query = {
    seed: params.has('seed') ? parseInt(params.get('seed'), 10) : 7,
    sim: params.get('sim') === '1',
    speed: params.has('speed') ? Math.max(0.25, Math.min(60, parseFloat(params.get('speed')))) : 1,
    shot: params.get('shot') || null,
    selftest: params.get('selftest') === '1',
    soakMatches: params.has('soak') ? Math.max(1, Math.min(200, parseInt(params.get('soak'), 10) || 10)) : 10,
    soakDifficulty: params.get('diff') || 'Normal',
    team: params.get('team'),
    cam: params.has('cam') ? parseInt(params.get('cam'), 10) : null,
  };

  const app = {
    canvas: null,
    ctx: null,
    dpr: 1,
    cssWidth: 0,
    cssHeight: 0,
    match: null,
    attract: null,
    camera: null,
    replay: null,
    inMatch: false,
    mode: 'menu',
    time: 0,
    frozen: false,
    hintsAlpha: 1,
    settings: { muted: false, reducedMotion: false },
    lastMatchOptions: null,
    soakReport: null,
  };

  // ---------------------------------------------------------------- canvas ---
  // The backing store is the logical 1280x720 space times a render scale. The
  // scale starts at CSS size x device pixel ratio (capped at 2x) and the frame
  // loop lowers it when the machine cannot keep 60 FPS, then raises it back
  // when there is headroom again.
  function applyScale(scale) {
    const c = app.canvas;
    app.scale = scale;
    c.width = Math.round(V.width * scale);
    c.height = Math.round(V.height * scale);
    app.ctx.setTransform(scale, 0, 0, scale, 0, 0);
  }

  function resize() {
    const c = app.canvas;
    const winW = window.innerWidth, winH = window.innerHeight;
    const aspect = V.aspect;
    let w = winW, h = w / aspect;
    if (h > winH) { h = winH; w = h * aspect; }
    app.cssWidth = w; app.cssHeight = h;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    // Render at the CSS size times the device pixel ratio (capped at 2x the
    // logical size for fill rate), drawing in the fixed 1280x720 logical space.
    app.targetScale = Math.min(2, (w * dpr) / V.width);
    const floor = app.targetScale * FC.config.perf.minRatio;
    applyScale(Math.max(floor, Math.min(app.targetScale, app.scale || app.targetScale)));
    c.style.width = w + 'px';
    c.style.height = h + 'px';
  }

  // Measure the frame time over a window and trade resolution for smoothness
  // when it is consistently slow, or take the resolution back when it is fast.
  // The wide gap between the two thresholds keeps it from oscillating; a
  // single hitch is ignored, and a slow machine still probes upward now and
  // then so a short dip never costs the resolution for good.
  const perf = { frames: 0, time: 0, fps: 60, probeIn: 0 };
  function adaptQuality(raw) {
    const P = FC.config.perf;
    perf.frames++;
    perf.time += Math.min(raw, P.hitchMs / 1000);
    if (perf.frames < P.windowFrames) return;
    const avg = perf.time / perf.frames;
    const windowSeconds = perf.time;
    perf.fps = 1 / avg;
    perf.frames = 0; perf.time = 0;
    if (app.frozen || !app.inMatch) return;
    const floor = app.targetScale * P.minRatio;
    if (avg * 1000 > P.downMs && app.scale > floor) {
      applyScale(Math.max(floor, app.scale * P.downFactor));
      perf.probeIn = P.probeSeconds;
    } else if (app.scale < app.targetScale) {
      if (avg * 1000 < P.upMs) {
        applyScale(Math.min(app.targetScale, app.scale * P.upFactor));
      } else {
        perf.probeIn -= windowSeconds;
        if (perf.probeIn <= 0) {
          applyScale(Math.min(app.targetScale, app.scale * P.upFactor));
          perf.probeIn = P.probeSeconds;
        }
      }
    } else {
      perf.probeIn = P.probeSeconds;
    }
  }

  // ------------------------------------------------------------- match flow ---
  function buildMatch(opts) {
    const o = opts || {};
    const s = FC.ui.setup;
    const match = FC.createMatch({
      seed: o.seed != null ? o.seed : query.seed,
      difficulty: o.difficulty || s.difficulty,
      homeClub: o.homeClub || FC.clubs[s.home],
      awayClub: o.awayClub || FC.clubs[s.away !== s.home ? s.away : (s.away + 1) % FC.clubs.length],
      halfSeconds: o.halfSeconds || s.halfSeconds,
      humanSide: 'humanSide' in o ? o.humanSide : 0,
      drawRule: o.drawRule || s.drawRule,
      formationHome: s.formationHome,
      formationAway: s.formationAway,
      mode: o.mode || 'match',
    });
    match.camera = app.camera;
    match.onGoal = () => {
      if (app.settings.reducedMotion) return; // no shake, punch, auto replay or confetti
      app.camera.addShake(0.35);
      app.camera.addPunch(0.5);
      if (app.replay) app.replay.start('Goal replay', 1, 3.2);
      bigConfetti();
    };
    match.onShot = () => { if (!app.settings.reducedMotion) app.camera.addShake(0.08); };
    match.onFullTime = () => {
      if (match.shootout) return; // the shootout's own end is handled by the loop
      if (match.drawRule === 'shootout' && match.teams[0].score === match.teams[1].score) {
        match.startShootout();
      } else if (app.cup) {
        recordCupMatch(match);
      } else {
        openFullTime();
      }
    };
    return match;
  }

  function bigConfetti() {
    const colours = ['#f5c542', '#e5544b', '#4fd08a', '#5aa0d8', '#e08a3c', '#ffffff'];
    for (let i = 0; i < 90; i++) {
      FC.fx.spawn('confetti', (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 20, 8 + Math.random() * 6, {
        count: 1, life: 2.5, size: 0.35, lift: 1,
        color: colours[i % colours.length], speed: 3,
      });
    }
  }

  function startAttract() {
    app.attract = buildMatch({ humanSide: null, mode: 'attract', seed: (query.seed + 11) >>> 0, halfSeconds: 600 });
    app.attract.startMatch();
    app.mode = 'menu';
    app.inMatch = false;
    FC.ui.openMain();
  }

  function startMatch(opts) {
    app.match = buildMatch(opts);
    app.lastMatchOptions = opts || {};
    app.inMatch = true;
    app.mode = 'match';
    app.camera.reset();
    app.replay.clear();
    app.hintsAlpha = 1;
    app.match.startMatch();
    FC.ui.screen = null;
    if (FC.audio) FC.audio.setExcitement(0.35); // audio itself starts on the first gesture
  }

  function resume() {
    app.match.paused = false;
    FC.ui.screen = null;
  }

  function openPause() {
    if (!app.match || app.match.state === 'FULL_TIME') return;
    app.match.paused = true;
    FC.ui.openPause(app);
  }

  function openFullTime() {
    FC.ui.openFullTime(app);
  }

  function restartMatch() {
    startMatch(app.lastMatchOptions);
    if (app.lastMatchOptions && app.lastMatchOptions.shootout) app.match.startShootout();
  }

  // Quick play: a penalty shootout on its own, no match before it.
  function startShootout() {
    startMatch({ humanSide: 0, shootout: true });
    app.match.startShootout();
  }

  function toMenu() {
    app.match = null;
    app.cup = null;
    app.inMatch = false;
    app.mode = 'menu';
    app.camera.reset();
    app.camera.setMode(0);
    startAttract();
  }

  // ------------------------------------------------------------------- cup ---
  // A new knockout cup with the club picked in the setup screen.
  function startCup() {
    app.cup = FC.cup.create(FC.clubs, FC.ui.setup.home, (Date.now() & 0x7fffffff) >>> 0);
    FC.ui.openCup(app);
  }

  // Start the player's fixture of the current cup round.
  function playCupFixture() {
    const cup = app.cup;
    const f = cup && FC.cup.playerFixture(cup);
    if (!f) return;
    const playerIsA = f.a === cup.playerIndex;
    startMatch({
      homeClub: FC.clubs[f.a],
      awayClub: FC.clubs[f.b],
      humanSide: playerIsA ? 0 : 1,
      drawRule: 'shootout',
    });
  }

  // Leave the player's match, simulate the other fixtures and move on.
  function continueCup() {
    const cup = app.cup;
    if (!cup) return;
    FC.cup.simulateRound(cup);
    FC.cup.advance(cup);
    if (cup.playerOut && !cup.done) FC.cup.finishWithoutPlayer(cup);
    FC.ui.openCup(app);
  }

  // The player's cup match reached full time (after a shootout if it was level).
  function recordCupMatch(match) {
    if (!app.cup || match.cupRecorded) return;
    match.cupRecorded = true;
    const side = match.humanTeam;
    const other = 1 - side;
    const pens = match.shootout && match.shootout.done ? match.shootout.scores : null;
    FC.cup.recordPlayerMatch(app.cup,
      match.teams[side].score, match.teams[other].score,
      pens ? pens[side] : null, pens ? pens[other] : null);
    FC.ui.openCup(app);
  }

  function continueHalf() {
    FC.ui.screen = null;
    app.match.paused = false;
    // The half-time card holds the clock, so the remaining break has to be
    // skipped here or the card would reopen before the second half starts.
    app.match.stateTime = Math.max(app.match.stateTime, FC.config.match.halfTimeSeconds + 0.01);
  }

  app.startMatch = startMatch;
  app.startShootout = startShootout;
  app.startCup = startCup;
  app.playCupFixture = playCupFixture;
  app.continueCup = continueCup;
  app.resume = resume;
  app.restartMatch = restartMatch;
  app.toMenu = toMenu;
  app.continueHalf = continueHalf;
  app.inMatch = false;

  // ----------------------------------------------------------------- audio ---
  function handleGlobalKeys() {
    const input = FC.input;
    if (input.consume('KeyM')) {
      const muted = FC.audio.toggleMute();
      app.settings.muted = muted;
      app.flash = muted ? 'SOUND OFF' : 'SOUND ON';
      app.flashTime = 1.5;
    }
    if (input.consume('KeyV')) {
      const mode = app.camera.cycleMode();
      app.flash = 'CAMERA: ' + mode.name.toUpperCase();
      app.flashTime = 1.5;
    }
    if (app.inMatch && app.match) {
      if (input.consume('Escape') || input.consume('KeyP')) {
        if (FC.ui.screen === 'pause') resume(); else openPause();
      }
      if (input.consume('KeyR') && !app.replay.playing && app.match.state !== 'PLAY') {
        app.replay.start('Replay', 1, 4);
      }
    }
  };

  // ------------------------------------------------------------------ update ---
  function update(dt) {
    app.time += dt;
    const match = app.inMatch ? app.match : app.attract;
    if (!match) return;

    if (!app.inMatch) {
      // Attract match behind the menu, always running.
      match.step(dt);
      app.camera.update(dt, match.ball, null);
      FC.fx.update(dt);
      if (match.state === 'FULL_TIME') {
        match.half = 1; match.clock = 0; match.teams[0].score = 0; match.teams[1].score = 0;
        match.positionForKickoff(0);
      }
      return;
    }

    if (FC.ui.screen) return; // a menu is open: the match waits

    if (app.replay.playing) {
      const frame = app.replay.update(dt);
      app.replayFrame = frame;
      if (!frame) app.replayFrame = null;
      FC.fx.update(dt);
      return;
    }
    app.replayFrame = null;

    match.step(dt);
    app.replay.record(match, dt);
    // Push the camera in on a goal, then let it settle back for the kickoff.
    const celebration = match.state === 'GOAL' ? U.clamp((match.stateTime - 0.3) / 1.4, 0, 1) : 0;
    app.camera.update(dt, match.ball, match.controlled, celebration);
    FC.fx.update(dt);
    FC.audio.update(dt);

    // Keep the crowd excited by the ball's proximity to goal.
    const nearGoal = Math.min(Math.abs(match.ball.x + 52.5), Math.abs(match.ball.x - 52.5));
    FC.audio.setExcitement(U.clamp(1 - nearGoal / 45, 0.15, 0.9));

    // Goal dust and net feedback.
    if (match.state === 'GOAL' && match.stateTime < 0.05) {
      FC.fx.spawn('flash', match.ball.x, match.ball.y, match.ball.z, { count: 6, life: 0.4, size: 0.5, speed: 3 });
    }

    // Slide clippings.
    for (const p of match.players) {
      if (p.slideTime > 0 && Math.random() < 0.5) {
        FC.fx.spawn('grass', p.x, p.y, 0.1, { count: 1, life: 0.5, size: 0.16, speed: 2, color: '#2f8a4a', lift: 2 });
      }
    }

    if (match.state === 'GOAL' && match.stateTime > FC.config.match.goalCelebration - 0.05) {
      // Nothing: kickoff is positioned by the match itself.
    }

    // Half time and full time open their screens.
    if (match.state === 'HALF_TIME' && FC.ui.screen !== 'halftime') FC.ui.openHalfTime(app);
    if (match.state === 'FULL_TIME' && FC.ui.screen !== 'fulltime' && FC.ui.screen !== 'cup') {
      if (app.cup) recordCupMatch(match);
      else if (!match.shootout) openFullTime();
      else FC.ui.openShootoutEnd(app);
    }

    // Hint fade.
    if (match.state === 'PLAY') app.hintsAlpha = Math.max(0, app.hintsAlpha - dt / FC.config.ui.hintSeconds);
  }

  // ------------------------------------------------------------------ render ---
  function render() {
    const ctx = app.ctx;
    const match = app.inMatch ? app.match : app.attract;
    const cam = app.camera;
    ctx.clearRect(0, 0, V.width, V.height);
    if (!match) return;

    FC.renderPitch.drawStadium(ctx, cam, app.time);
    FC.renderPitch.drawGround(ctx, cam);
    FC.renderPitch.drawBoards(ctx, cam, app.time);
    FC.renderPitch.drawFlags(ctx, cam, app.time);
    FC.renderActors.draw(ctx, cam, match, app.time, app.replayFrame);
    FC.renderPitch.drawGoal(ctx, cam, -1, true);
    FC.renderPitch.drawGoal(ctx, cam, 1, true);
    FC.renderPitch.drawAtmosphere(ctx, cam, app.time);

    // The full-time and half-time cards carry every number themselves, so the
    // broadcast HUD steps aside instead of showing through behind them.
    const cardScreen = FC.ui.screen === 'fulltime' || FC.ui.screen === 'halftime';
    if (app.inMatch && !cardScreen) {
      FC.hud.draw(ctx, match, app.time, app.hintsAlpha);
      if (app.replay.playing) {
        U.text(ctx, 'REPLAY', V.width / 2, 60, {
          font: '900 22px system-ui, sans-serif', fill: '#fff', align: 'center', baseline: 'middle',
          stroke: 'rgba(0,0,0,0.6)', strokeWidth: 5,
        });
      }
    }

    if (app.flash && app.flashTime > 0) {
      U.text(ctx, app.flash, V.width / 2, V.height - 70, {
        font: '800 14px system-ui, sans-serif', fill: '#fff', align: 'center', baseline: 'middle',
        stroke: 'rgba(0,0,0,0.6)', strokeWidth: 4,
      });
    }

    if (app.soakReport) FC.selftest.draw(ctx, app.soakReport);
    else if (FC.ui.screen) FC.ui.draw(ctx, app, app.time);
  }

  // -------------------------------------------------------------------- loop ---
  let lastTs = 0;
  let accumulator = 0;

  function frame(ts) {
    requestAnimationFrame(frame);
    if (!lastTs) lastTs = ts;
    let raw = (ts - lastTs) / 1000;
    lastTs = ts;
    if (!isFinite(raw) || raw < 0) raw = 0;
    raw = Math.min(raw, SIM.maxFrameDelta);
    adaptQuality(raw);

    const dt = SIM.dt;

    // Input that acts on menus and global keys.
    handleGlobalKeys();
    if (FC.ui.screen) FC.ui.update(app);

    if (!app.frozen) {
      accumulator += raw * (query.sim ? query.speed : 1);
      let steps = 0;
      while (accumulator >= dt && steps < SIM.maxStepsPerFrame * (query.sim ? 4 : 1)) {
        update(dt);
        accumulator -= dt;
        steps++;
      }
    }

    FC.renderAlpha = U.clamp(accumulator / dt, 0, 1);
    render();
    if (app.flashTime > 0) app.flashTime -= raw;
    FC.input.endFrame();
  }

  // ----------------------------------------------------------------- shots ---
  // Deterministic scenes for screenshots: set up, run a fixed number of ticks,
  // then freeze so the capture is stable.
  function celebrationAmount(match) {
    return match.state === 'GOAL' ? U.clamp((match.stateTime - 0.3) / 1.4, 0, 1) : 0;
  }

  function runSteps(match, n, withCamera) {
    for (let i = 0; i < n; i++) {
      match.step(SIM.dt);
      if (withCamera) app.camera.update(SIM.dt, match.ball, match.controlled, celebrationAmount(match));
    }
  }

  function setupShot(name) {
    if (name === 'menu') {
      app.frozen = true;
      return;
    }
    if (name === 'play') {
      const opts = { humanSide: 0, seed: 7, halfSeconds: 90 };
      const warmUp = (match) => {
        match.startMatch();
        match.state = 'PLAY';
        match.positionForKickoff(0, false);
        match.state = 'PLAY';
        for (let i = 0; i < 1200; i++) match.step(SIM.dt);
        // A held key so the controlled player is part of the action, not a statue.
        FC.input.state.held.KeyW = true;
        for (let i = 0; i < 900; i++) match.step(SIM.dt);
        FC.input.state.held.KeyW = false;
      };
      // First pass: score every moment of the seeded match and remember the most
      // photogenic one: a carrier on the ball, near the centre, in space, with
      // the possession balanced and no card or slide on screen.
      const trial = buildMatch(opts);
      warmUp(trial);
      let bestIndex = 0, bestScore = -Infinity, lastGoalStep = -Infinity;
      for (let i = 0; i < 6000; i++) {
        trial.step(SIM.dt);
        if (trial.state === 'GOAL') lastGoalStep = i;
        // Skip the few seconds after a goal: confetti still falls and the
        // restart huddle reads as chaos rather than live play.
        if (i - lastGoalStep < 600) continue;
        if (trial.state !== 'PLAY' || !trial.ballOwner) continue;
        if (trial.players.some((p) => p.slideTime > 0)) continue;
        if (trial.cardBanner && trial.cardBanner.time > 0) continue;
        const b = trial.ball;
        const [ph] = trial.possessionPercent();
        const nearest = trial.players.reduce((d, p) => (p === trial.ballOwner ? d : Math.min(d, Math.hypot(p.x - b.x, p.y - b.y))), Infinity);
        const crowd = trial.players.filter((p) => Math.hypot(p.x - b.x, p.y - b.y) < 5).length;
        const lastEvent = trial.ticker.length ? trial.ticker[trial.ticker.length - 1].text : '';
        const dullEvent = /Kick-off|own goal|Foul|card/i.test(lastEvent) ? 1.5 : 0;
        // Mean nearest-neighbour distance: higher means the teams hold a shape
        // instead of standing in a huddle.
        let spacing = 0;
        for (const p of trial.players) {
          let nd = Infinity;
          for (const q of trial.players) if (q !== p) nd = Math.min(nd, Math.hypot(q.x - p.x, q.y - p.y));
          spacing += nd;
        }
        spacing /= trial.players.length;
        const score = 4 - Math.abs(b.x) * 0.12 - Math.abs(b.y) * 0.1 - crowd * 0.35
          + Math.min(nearest, 6) * 0.25 - Math.abs(ph - 50) * 0.02 - dullEvent
          + Math.min(spacing, 9) * 0.45;
        if (score > bestScore) { bestScore = score; bestIndex = i; }
      }
      // Second pass: replay the same seeded match up to that moment with the
      // camera following it.
      const match = buildMatch(opts);
      app.match = match; app.inMatch = true; app.mode = 'match';
      app.camera.setMode(query.cam != null ? query.cam : 1); // wide by default: the whole pitch
      warmUp(match);
      FC.fx.clear(); // fast-forwarding never ages particles: drop the warm-up's frozen confetti
      for (let i = 0; i <= bestIndex; i++) {
        match.step(SIM.dt);
        FC.fx.update(SIM.dt); // age particles as the live loop would, so no stale confetti is frozen mid-air
        app.camera.update(SIM.dt, match.ball, match.controlled, celebrationAmount(match));
      }
      FC.ui.screen = null;
      app.frozen = true;
      return;
    }
    if (name === 'goal') {
      // Prefer a goal by an attacker over an own goal for the celebration shot.
      let match = null;
      for (let seed = 11; seed < 34 && !match; seed++) {
        const candidate = buildMatch({ humanSide: null, seed, halfSeconds: 180, drawRule: 'level' });
        app.match = candidate; app.inMatch = true; app.mode = 'match';
        app.camera.reset();
        app.camera.setMode(0);
        candidate.startMatch();
        let guard = 0;
        while (candidate.state !== 'GOAL' && guard++ < 120 * 240) {
          candidate.step(SIM.dt);
          app.camera.update(SIM.dt, candidate.ball, candidate.controlled, 0);
        }
        if (candidate.state === 'GOAL' && !candidate.goalOwn) match = candidate;
      }
      if (!match) throw new Error('goal shot: no goal found');
      app.match = match;
      // Let the celebration fully arrive so the scorers are in their arms-up
      // pose, then frame the shot by hand: the goal at one side, the celebrating
      // team across the rest, instead of the follow camera's ball-at-the-net view
      // with a wall of crowd filling the frame.
      runSteps(match, 260, true);
      const mates = match.players.filter((p) => p.team === match.goalScorer.team);
      const mx = mates.reduce((s, p) => s + p.x, 0) / mates.length;
      const my = mates.reduce((s, p) => s + p.y, 0) / mates.length;
      app.camera.x = U.clamp(match.ball.x * 0.35 + mx * 0.65, -40, 40);
      app.camera.y = U.clamp(my * 0.7, -18, 18);
      app.camera.zoom = 20;
      FC.ui.screen = null;
      app.frozen = true;
      return;
    }
    if (name === 'fulltime') {
      let match = null;
      for (let seed = 3; seed < 14; seed++) {
        const candidate = buildMatch({ humanSide: null, seed, halfSeconds: 90, drawRule: 'level' });
        candidate.startMatch();
        let guard = 0;
        while (candidate.state !== 'FULL_TIME' && guard++ < 120 * 400) candidate.step(SIM.dt);
        if (candidate.state === 'FULL_TIME' && candidate.teams[0].score + candidate.teams[1].score >= 2) { match = candidate; break; }
      }
      if (!match) match = buildMatch({ humanSide: null, seed: 3, halfSeconds: 20, drawRule: 'level' });
      app.match = match; app.inMatch = true; app.mode = 'match';
      openFullTime();
      app.frozen = true;
      return;
    }
  }

  // ------------------------------------------------------------------- boot ---
  function boot() {
    app.canvas = document.getElementById('game');
    app.ctx = app.canvas.getContext('2d');
    app.canvas.focus();
    FC.input.init(app.canvas);
    FC.audio.init && FC.input.onFirstInput(() => FC.audio.init());
    FC.renderPitch.init();
    app.camera = FC.createCamera();
    app.replay = FC.createReplay();
    resize();
    window.addEventListener('resize', resize);

    // Auto-pause when the tab loses focus.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && app.inMatch && !FC.ui.screen) openPause();
    });
    window.addEventListener('blur', () => {
      if (app.inMatch && !FC.ui.screen && app.match && app.match.state !== 'FULL_TIME') openPause();
    });

    if (query.selftest) {
      const report = FC.selftest.run(query.soakMatches, query.soakDifficulty);
      app.soakReport = report;
      console.log('[soak]', report.passed + '/' + report.count + ' passed');
      for (const r of report.results) {
        console.log('[soak] seed', r.seed, r.score, 'shots', r.shots, 'poss', r.possession);
        if (r.problems.length) console.warn('[soak] seed', r.seed, r.problems.join('; '));
      }
    } else if (query.shot) {
      setupShot(query.shot);
      // Keep an attract match for the menu backdrop.
      if (query.shot === 'menu') startAttract();
    } else if (query.sim) {
      startMatch({ humanSide: null });
    } else {
      startAttract();
    }

    requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------- debug hooks ---
  window.__fc = {
    app,
    get match() { return app.inMatch ? app.match : app.attract; },
    startMatch: (opts) => startMatch(opts),
    skipTo: (minute) => {
      const match = app.inMatch ? app.match : app.attract;
      let guard = 0;
      while (match.minuteLabel() < minute && guard++ < 120 * 60 * 30) match.step(SIM.dt);
    },
    forceScenario: (name) => {
      const match = app.inMatch ? app.match : app.attract;
      match.forceScenario(name);
    },
    step: (n) => {
      const match = app.inMatch ? app.match : app.attract;
      for (let i = 0; i < (n || 1); i++) match.step(SIM.dt);
    },
    soak: (n, difficulty) => FC.selftest.run(n || 10, difficulty || 'Normal'),
    pause: () => { app.frozen = true; },
    resume: () => { app.frozen = false; },
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
}(window.FC = window.FC || {}));
