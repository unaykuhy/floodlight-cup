// match.js - one football match from kickoff to full time: the state machine
// (intro, kickoff, play, goal, restarts, half time, shootout, full time), the
// clock and score, ball ownership and touches, every action a player can take,
// fouls and cards, statistics, the event ticker and the human's controls.

(function (FC) {
  'use strict';

  const U = FC.util;
  const P = FC.config.pitch;
  const MC = FC.config.match;
  const PC = FC.config.player;
  const BC = FC.config.ball;
  const HALF_L = P.length / 2;
  const HALF_W = P.width / 2;

  const RESTART_NAMES = {
    kickoff: 'Kick-off',
    throwIn: 'Throw-in',
    goalKick: 'Goal kick',
    corner: 'Corner',
    freeKick: 'Free kick',
    penalty: 'Penalty',
    shootout: 'Shootout',
  };

  FC.createMatch = function (opts) {
    const o = opts || {};
    const seed = o.seed != null ? o.seed : 1;
    const match = {
      seed,
      rng: U.makeRng(seed),
      teams: [],
      players: [],
      ball: FC.createBall(),
      state: 'INTRO',
      stateTime: 0,
      paused: false,
      half: 1,
      clock: 0,                 // match seconds (accelerated), 0..45:00 per half
      addedTime: 0,
      halfSeconds: o.halfSeconds || MC.halfRealSeconds,
      clockRate: (MC.clockMinutesPerHalf * 60) / (o.halfSeconds || MC.halfRealSeconds),
      possessionSide: 0,
      possessionTicks: [0, 0],
      possessionTime: [0, 0],
      ballOwner: null,
      lastTouchTeam: -1,
      lastTouchPlayer: null,
      humanTeam: o.humanSide != null ? o.humanSide : null,
      humanPlayer: null,
      controlled: null,
      switchCooldown: 0,
      shotCharge: 0,
      charging: false,
      level: FC.config.ai.levels[o.difficulty || 'Normal'],
      difficulty: o.difficulty || 'Normal',
      camera: null,
      events: [],
      ticker: [],
      restart: null,
      kickoffTeam: 0,
      goalScorer: null,
      cardBanner: null,
      whistle: 0,
      celebrate: 0,
      slowMotion: 1,
      shootout: null,
      statsOpen: false,
      ballIdle: 0,
      lastWhistleReason: '',
      matchOver: false,
      mode: o.mode || 'match',
      drawRule: o.drawRule || 'shootout', // 'shootout' | 'level'
      formationHome: o.formationHome,
      formationAway: o.formationAway,
    };

    const homeClub = o.homeClub || FC.clubs[0];
    const awayClub = o.awayClub || FC.clubs[1];
    const home = FC.createTeam(homeClub, 0, 1, o.formationHome || homeClub.formation);
    const away = FC.createTeam(awayClub, 1, -1, o.formationAway || awayClub.formation);
    home.match = match; away.match = match;
    match.teams = [home, away];

    for (const team of match.teams) {
      for (const member of team.players) {
        const p = FC.Player.create(member);
        match.players.push(p);
      }
    }
    match.byId = (id) => match.players.find((p) => p.id === id);

    // The official: a neutral figure who follows play at a distance.
    match.referee = { x: 0, y: -HALF_W * 0.4, facing: 0 };

    match.otherTeam = function (team) { return team === this.teams[0] ? this.teams[1] : this.teams[0]; };
    match.teamPlayers = function (team) { return this.players.filter((p) => p.team === team); };

    // ---------------------------------------------------------------- setup ---
    match.positionForKickoff = function (kickSide, announce) {
      kickSide = kickSide === 1 ? 1 : 0;
      const ball = this.ball;
      ball.reset(0, 0);
      for (const team of this.teams) {
        for (const p of this.teamPlayers(team)) {
          const base = FC.anchorPosition(team, p.member);
          // Both sides squeeze into their own half for the kickoff.
          let x = base.x * 0.55;
          if (team.side === kickSide) {
            if (p.role === 'FWD') x = -team.dir * 1.2;
            else x = Math.min(Math.abs(x), HALF_L * 0.42) * -team.dir * 0.9;
            if (p.role === 'MID') x = -team.dir * 3;
          } else {
            x = Math.max(Math.abs(x), 2) * -team.dir;
            if (p.role === 'FWD') x = -team.dir * 3;
          }
          x = U.clamp(x, -HALF_L + 1, HALF_L - 1);
          if (p.role === 'GK') x = -team.dir * (HALF_L - 1.5);
          FC.Player.resetTo(p, x, base.y * 0.9, team.dir > 0 ? 0 : Math.PI);
          p.ai = null;
        }
      }
      this.kickoffTeam = kickSide;
      this.restart = {
        kind: 'kickoff', team: this.teams[kickSide], spot: { x: 0, y: 0 },
        timer: MC.kickoffDelay, waiting: false, taker: null,
      };
      this.state = 'KICKOFF';
      this.stateTime = 0;
      this.ballOwner = null;
      this.possessionSide = kickSide;
      if (announce !== false) this.addEvent({ type: 'kickoff', text: 'Kick-off' });
    };

    match.startIntro = function () {
      this.state = 'INTRO';
      this.stateTime = 0;
      this.clock = 0;
      this.half = 1;
      this.positionForKickoff(0, false);
      this.state = 'INTRO';
    };

    // ----------------------------------------------------------------- clock ---
    match.timeLabel = function () {
      const base = this.half === 1 ? 0 : MC.clockMinutesPerHalf * 60;
      return U.formatClock(base + this.clock);
    };

    match.minuteLabel = function () {
      const base = this.half === 1 ? 0 : MC.clockMinutesPerHalf;
      return Math.min(90, base + Math.floor(this.clock / 60));
    };

    match.halfLengthSeconds = MC.clockMinutesPerHalf * 60;

    match.updateClock = function (dtReal) {
      if (this.state !== 'PLAY') return;
      this.clock += dtReal * this.clockRate;
    };

    match.stoppageTime = function () {
      // Added time grows with goals, cards and stoppages, capped.
      const extra = Math.min(MC.stoppageMax, 0.4 + this.events.filter((e) => e.type === 'goal' || e.type === 'card' || e.type === 'injury').length * 0.25);
      return extra * 60;
    };

    match.halfOver = function () {
      return this.clock >= this.halfLengthSeconds + this.addedTime;
    };

    // ------------------------------------------------------------- ownership ---
    match.updateOwnership = function () {
      const ball = this.ball;
      let best = null, bd = Infinity;
      for (const p of this.players) {
        if (!FC.Player.canAct(p)) continue;
        const d = Math.hypot(p.x - ball.x, p.y - ball.y);
        const reach = BC.controlRadius + (p.role === 'GK' ? 0.55 : 0);
        if (d < reach && ball.z < (p.role === 'GK' ? 2.2 : 1.5) && d < bd) { bd = d; best = p; }
      }
      if (best && this.ballOwner && this.ballOwner !== best && this.ballOwner.team === best.team) {
        // Team-mates do not fight over it: keep the owner unless the ball moved away.
        if (Math.hypot(this.ballOwner.x - ball.x, this.ballOwner.y - ball.y) < BC.controlRadius) best = this.ballOwner;
      }
      this.ballOwner = best;
      if (best) {
        this.possessionSide = best.teamSide;
        best.lastTouchTime = 0;
      }
    };

    match.touch = function (p) {
      this.ball.lastTouch = p;
      this.ball.lastTouchTeam = p.teamSide;
      this.lastTouchPlayer = p;
      this.lastTouchTeam = p.teamSide;
    };

    // --------------------------------------------------------------- actions ---
    match.execPass = function (p, target, opts) {
      const o = opts || {};
      const ball = this.ball;
      const dx = target.x - p.x, dy = target.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const speed = U.clamp(8 + d * 0.55, 10, BC.passSpeed + 8);
      const lift = o.lob ? 0.34 : (o.through ? 0.05 : 0.02);
      ball.kick(dx, dy, speed, lift, o.curl || 0);
      ball.x = p.x + (dx / d) * 0.3;
      ball.y = p.y + (dy / d) * 0.3;
      ball.z = Math.max(ball.z, BC.radius + 0.02);
      this.touch(p);
      p.kickTime = 1; p.kickPower = 0.5;
      p.team.stats.passes += 1;
      p.cooldown = PC.kickCooldown * 0.7;
      this.ballOwner = null;
      if (FC.audio) FC.audio.kick(0.45);
      return true;
    };

    match.execShot = function (p, aim, power) {
      const ball = this.ball;
      const pw = U.clamp(power || 0.8, 0.2, 1);
      const dx = aim.x - p.x, dy = aim.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const speed = 17 + pw * 15;
      const lift = BC.shotLift * (0.35 + pw * 0.85) * (d > 12 ? 1.15 : 0.85);
      const curl = U.clamp((aim.y - p.y) * 0.05, -0.5, 0.5) + (this.rng() - 0.5) * 0.1;
      ball.kick(dx, dy, speed, lift, curl * 3);
      ball.x = p.x + (dx / d) * 0.32;
      ball.y = p.y + (dy / d) * 0.32;
      ball.z = Math.max(ball.z, BC.radius + 0.02);
      this.touch(p);
      p.kickTime = 1; p.kickPower = pw;
      p.team.stats.shots += 1;
      // On target: where this shot's flight crosses the goal line, inside the frame.
      const goalX = p.team.dir * HALF_L;
      const flight = ball.vx !== 0 ? (goalX - ball.x) / ball.vx : -1;
      if (flight > 0) {
        const yAt = ball.y + ball.vy * flight;
        const zAt = ball.z + ball.vz * flight - 0.5 * 9.81 * flight * flight;
        if (Math.abs(yAt) < P.goalWidth / 2 && zAt < P.goalHeight && zAt > -0.2) p.team.stats.onTarget += 1;
      }
      p.cooldown = PC.kickCooldown;
      this.ballOwner = null;
      this.addEvent({ type: 'shot', team: p.teamSide, player: p.name, text: p.name + ' shoots' });
      if (FC.audio) FC.audio.kick(0.55 + pw * 0.45);
      if (this.onShot) this.onShot(p, pw);
      return true;
    };

    match.execClear = function (p) {
      const dirX = p.team.dir;
      const target = { x: p.x + dirX * 30 + (this.rng() - 0.5) * 18, y: (this.rng() - 0.5) * 40 };
      const ball = this.ball;
      const dx = target.x - p.x, dy = target.y - p.y;
      ball.kick(dx, dy, 22, 0.42, 0);
      this.touch(p);
      p.kickTime = 1; p.kickPower = 0.8;
      p.cooldown = PC.kickCooldown;
      this.ballOwner = null;
      if (FC.audio) FC.audio.kick(0.7);
    };

    match.execHeader = function (p, dirX, dirY, power) {
      const ball = this.ball;
      ball.kick(dirX, dirY, 8 + power * 10, 0.18, 0);
      ball.z = Math.max(ball.z, 1.6);
      this.touch(p);
      p.kickTime = 1; p.kickPower = 0.6;
      p.cooldown = 0.4;
      this.ballOwner = null;
      if (FC.audio) FC.audio.kick(0.5);
    };

    // ----------------------------------------------------------------- clashing ---
    match.contestBall = function (dt) {
      const ball = this.ball;
      for (const p of this.players) {
        // A tackle that reaches the ball knocks it loose.
        if (FC.Player.isSliding(p)) {
          const d = Math.hypot(p.x - ball.x, p.y - ball.y);
          if (d < 1.35 && ball.z < 1.2 && !p.tackledThisSlide) {
            const ang = Math.atan2(p.slideDir.y, p.slideDir.x);
            ball.kick(Math.cos(ang) + (this.rng() - 0.5), Math.sin(ang) + (this.rng() - 0.5), 9 + this.rng() * 5, 0.08, 0);
            this.touch(p);
            p.team.stats.tackles += 1;
            p.tackledThisSlide = true;
            if (FC.audio) FC.audio.kick(0.5);
          }
        }
        // Keeper: catches a slow ball in reach, parries a fast one, always
        // facing the pitch (the ball is in front, toward the keeper's own dir).
        if (p.role === 'GK' && !FC.Player.isSliding(p)) {
          const d = Math.hypot(p.x - ball.x, p.y - ball.y);
          const inFront = Math.sign(ball.x - p.x) === p.team.dir;
          if (d < 1.35 && ball.z < 2.5 && inFront) {
            if (ball.speed() < 24 && this.rng() < 0.8) {
              if (this.ballOwner !== p) {
                this.ballOwner = p;
                this.touch(p);
                ball.vx *= 0.08; ball.vy *= 0.08; ball.vz = 0;
                if (FC.audio) FC.audio.catch();
              }
            } else if (ball.speed() >= 10) {
              const away = { x: p.team.dir, y: (this.rng() - 0.5) * 1.4 };
              ball.kick(away.x, away.y, 9 + this.rng() * 7, 0.3, 0);
              this.touch(p);
              if (FC.audio) FC.audio.kick(0.65);
            }
          }
        }
      }

      // Slider hitting a man: the referee may call it.
      for (const p of this.players) {
        if (!FC.Player.isSliding(p) || p.ai && p.ai.reviewed) continue;
        for (const q of this.players) {
          if (q.team === p.team) continue;
          if (Math.hypot(p.x - q.x, p.y - q.y) < PC.radius * 2 + 0.1) {
            if (this.ballOwner === q || Math.hypot(ball.x - q.x, ball.y - q.y) < 3) {
              const decision = FC.referee.reviewTackle(this, p, q, ball);
              p.ai = p.ai || {};
              p.ai.reviewed = true;
              if (decision) this.applyFoul(decision);
            }
          }
        }
      }
    };

    // ------------------------------------------------------------------- fouls ---
    match.applyFoul = function (decision) {
      if (this.state !== 'PLAY') return;
      const victimTeam = decision.victim.team;
      const offenderTeam = decision.tackler.team;
      offenderTeam.stats.fouls += 1;

      this.addEvent({ type: 'foul', team: offenderTeam.side, player: decision.tackler.name, text: 'Foul by ' + decision.tackler.name });
      if (decision.card) {
        offenderTeam.stats[decision.card === 'red' ? 'red' : 'yellow'] += 1;
        this.addEvent({ type: 'card', team: offenderTeam.side, player: decision.tackler.name, card: decision.card, text: decision.card === 'red' ? 'Red card' : 'Yellow card' });
        this.cardBanner = { card: decision.card, player: decision.tackler, time: MC.kickoffDelay + 0.8, reason: decision.reason };
        if (FC.audio) FC.audio.card();
      }
      if (FC.audio) FC.audio.whistle(decision.card ? 1 : 0.6);

      if (decision.penalty) {
        this.setupRestart('penalty', victimTeam, { x: victimTeam.dir * (HALF_L - P.penaltySpot), y: 0 }, decision.tackler);
      } else {
        const spot = FC.pitch.clampToPitch({ x: decision.victim.x, y: decision.victim.y }, 2);
        this.setupRestart('freeKick', victimTeam, spot, decision.tackler);
      }
    };

    // --------------------------------------------------------------- restarts ---
    match.setupRestart = function (kind, team, spot, offender) {
      this.state = 'RESTART';
      this.stateTime = 0;
      this.ballOwner = null;
      this.charging = false;
      this.shotCharge = 0;
      const ball = this.ball;
      ball.reset(spot.x, spot.y);
      // Everyone gets back into shape, taker stands over the ball.
      const taker = this.pickTaker(team, spot, kind);
      this.restart = {
        kind, team, spot: { x: spot.x, y: spot.y }, timer: 0,
        waiting: this.humanTeam === team.side, taker,
        autoTimer: 0, offender, taken: false,
      };
      for (const p of this.players) {
        const target = FC.anchorPosition(p.team, p.member);
        const homeGoal = -p.team.dir * HALF_L;
        let x = target.x, y = target.y;
        if (kind === 'penalty' && this.shootout && p.role !== 'GK') {
          // In a shootout everyone but the taker waits arm in arm near the
          // halfway line, each team on its own side of it.
          const waiting = this.players.filter((q) => q.role !== 'GK' && q !== taker);
          const row = waiting.indexOf(p);
          x = p.team === team ? -2.5 : 2.5;
          y = U.clamp((row - (waiting.length - 1) / 2) * 3, -15, 15);
        } else if (kind === 'penalty' && p.team !== team) {
          // Defenders wait outside the box and behind the ball for a penalty.
          x = -p.team.dir * (HALF_L - P.penaltyBoxDepth - 2.5);
          y = U.clamp(target.y * 0.5, -P.penaltyBoxWidth / 2, P.penaltyBoxWidth / 2);
        } else if (Math.hypot(x - spot.x, y - spot.y) < 3.5) {
          y += (y >= spot.y ? 1 : -1) * 4;
        }
        FC.Player.resetTo(p, U.clamp(x, -HALF_L + 1, HALF_L - 1), U.clamp(y, -HALF_W + 1, HALF_W - 1), p.team.dir > 0 ? 0 : Math.PI);
        p.ai = null;
      }
      if (taker) {
        taker.x = spot.x - team.dir * 0.8;
        taker.y = spot.y + (kind === 'penalty' ? 0 : 0.3);
        taker.facing = team.dir > 0 ? 0 : Math.PI;
        this.controlled = taker;
        taker.controlled = this.humanTeam === team.side;
      }
      if (kind === 'penalty') this.penaltySetup(team, taker);
      this.addEvent({ type: 'restart', team: team.side, text: RESTART_NAMES[kind] || kind });
    };

    match.pickTaker = function (team, spot, kind) {
      const players = this.teamPlayers(team);
      let best = null, bd = Infinity;
      for (const p of players) {
        if (p.role === 'GK') continue;
        const d = Math.hypot(p.x - spot.x, p.y - spot.y);
        const bonus = p.role === 'FWD' ? -3 : 0;
        if (d + bonus < bd) { bd = d + bonus; best = p; }
      }
      return best;
    };

    match.penaltySetup = function (team, taker) {
      this.restart.penalty = {
        taker,
        keeper: this.teamPlayers(this.otherTeam(team)).find((p) => p.role === 'GK'),
        aim: 0.5,          // -1 left .. 1 right
        power: 0.6,
        phase: 'aim',      // aim -> run -> flight -> done
        timer: 0,
        result: null,
      };
      const spot = this.restart.spot;
      if (taker) FC.Player.resetTo(taker, spot.x - team.dir * 1.6, spot.y, team.dir > 0 ? 0 : Math.PI);
      const keeper = this.restart.penalty.keeper;
      if (keeper) FC.Player.resetTo(keeper, team.dir * (HALF_L - 0.6), 0, team.dir > 0 ? Math.PI : 0);
    };

    match.takeRestart = function () {
      const r = this.restart;
      if (!r || r.taken) return;
      const taker = r.taker;
      if (!taker) { this.resumePlay(); return; }
      const dirX = r.team.dir;
      const ball = this.ball;
      if (r.kind === 'penalty') {
        this.startPenaltyKick();
        return;
      }
      // Aim: for a human taker, toward the mouse; otherwise pick a good target.
      let target;
      if (this.humanTeam === r.team.side && this.controlled === taker && this.camera && FC.input.mouse().inside) {
        const m = this.camera.screenToWorld(FC.input.mouse().x, FC.input.mouse().y);
        target = { x: m.x, y: m.y };
      } else if (r.kind === 'corner') {
        target = { x: dirX * (HALF_L - 8), y: (this.rng() - 0.5) * 8 };
      } else if (r.kind === 'throwIn') {
        target = { x: ball.x + dirX * 12, y: ball.y - Math.sign(ball.y) * 6 };
      } else if (r.kind === 'goalKick') {
        target = { x: dirX * 10, y: (this.rng() - 0.5) * 24 };
      } else if (r.kind === 'freeKick') {
        const goal = { x: dirX * HALF_L, y: 0 };
        const d = Math.hypot(goal.x - ball.x, goal.y - ball.y);
        if (d < 32) target = { x: goal.x - dirX * 2, y: (this.rng() - 0.5) * 5 };
        else target = { x: ball.x + dirX * 25, y: (this.rng() - 0.5) * 20 };
      } else {
        target = { x: ball.x + dirX * 15, y: (this.rng() - 0.5) * 12 };
      }
      const dx = target.x - ball.x, dy = target.y - ball.y;
      const d = Math.hypot(dx, dy) || 1;
      const lob = r.kind === 'throwIn' || r.kind === 'goalKick' || (r.kind === 'freeKick' && d > 18);
      if (r.kind === 'throwIn') {
        ball.kick(dx, dy, 11 + d * 0.25, 0.45, 0);
      } else {
        ball.kick(dx, dy, U.clamp(9 + d * 0.6, 10, 26), lob ? 0.38 : 0.06, 0);
      }
      this.touch(taker);
      taker.kickTime = 1; taker.kickPower = 0.6;
      r.taken = true;
      if (r.kind === 'corner') r.team.stats.corners += 1;
      if (FC.audio) FC.audio.kick(0.6);
      this.resumePlay(0.55);
    };

    match.resumePlay = function (delay) {
      const d = delay || 0;
      this.state = d > 0 ? 'RESUME' : 'PLAY';
      this.stateTime = 0;
      this.resumeDelay = d;
      this.restart = null;
      this.charging = false;
      this.shotCharge = 0;
    };

    // -------------------------------------------------------------- penalties ---
    match.startPenaltyKick = function () {
      const pen = this.restart.penalty;
      pen.phase = 'run';
      pen.timer = 0;
      this.charging = false;
    };

    match.stepPenalty = function (dt) {
      const r = this.restart;
      if (!r || !r.penalty) return;
      const pen = r.penalty;
      pen.timer += dt;
      const ball = this.ball;
      if (pen.phase === 'aim') {
        if (this.humanTeam === r.team.side) {
          // Human aim: mouse x offset or A/D, power with hold.
          const mouse = FC.input.mouse();
          if (mouse.inside !== false) {
            pen.aim = this.camera ? U.clamp((this.camera.screenToWorld(mouse.x, mouse.y).y) / (P.goalWidth / 2 + 1.2), -1, 1) : 0;
          }
          if (FC.input.down('KeyA') || FC.input.down('ArrowLeft')) pen.aim -= dt * 1.2;
          if (FC.input.down('KeyD') || FC.input.down('ArrowRight')) pen.aim += dt * 1.2;
          pen.aim = U.clamp(pen.aim, -1.4, 1.4);
          if (FC.input.down('KeyK') || FC.input.mouseDown()) pen.power = U.clamp(pen.power + dt * 0.9, 0.15, 1);
          if (FC.input.pressed('KeyJ') || (FC.input.released('KeyK')) || FC.input.clicked()) {
            if (FC.input.pressed('KeyJ')) { pen.power = 0.65; this.startPenaltyKick(); }
          }
          if (pen.phase !== 'aim') return;
          pen.timer = 0;
        } else {
          pen.aim = (this.rng() - 0.5) * 1.5;
          pen.power = 0.62 + this.rng() * 0.3;
          if (pen.timer > 0.8) this.startPenaltyKick();
        }
        return;
      }
      if (pen.phase === 'run') {
        const taker = pen.taker;
        if (taker && pen.timer < 0.28) {
          const spot = r.spot;
          taker.x = U.approach(taker.x, spot.x - r.team.dir * 0.5, 20, dt);
          taker.y = U.approach(taker.y, spot.y, 20, dt);
          taker.runPhase += dt * 12;
        } else if (taker && !pen.kicked) {
          pen.kicked = true;
          const goalY = pen.aim * (P.goalWidth / 2 + 0.5);
          const speed = 20 + pen.power * 12;
          ball.kick(r.team.dir, goalY * 0.08, speed, 0.02 + pen.power * 0.03, (this.rng() - 0.5) * 0.4);
          this.touch(taker);
          taker.kickTime = 1; taker.kickPower = pen.power;
          r.team.stats.shots += 1;
          if (FC.audio) FC.audio.kick(0.9);

          // The keeper guesses a side and dives; the outcome follows from
          // whether the hands reach the ball.
          const keeper = pen.keeper;
          const read = this.level.keeper;
          const guess = this.rng() < 0.25 + read * 0.3 ? Math.sign(goalY) : -Math.sign(goalY || 1);
          const reach = 1.15 + read * 0.35;
          let outcome;
          if (Math.abs(goalY) > P.goalWidth / 2 - 0.15) outcome = 'miss';
          else if (Math.abs(goalY - guess * reach) < reach * 0.9 && this.rng() < 0.8) outcome = 'save';
          else outcome = 'goal';
          if (Math.abs(goalY) < P.goalWidth / 2) r.team.stats.onTarget += 1;
          if (keeper) FC.Player.startDive(keeper, { x: 0.4, y: guess });
          pen.predicted = outcome;
          pen.phase = 'flight';
          pen.timer = 0;
        }
      }
      if (pen.phase === 'flight') {
        if (pen.timer > 0.7) {
          pen.phase = 'done';
          pen.result = pen.predicted;
          if (pen.predicted === 'save') {
            // Show the save: the ball stops at the keeper and spins away.
            const keeper = pen.keeper;
            if (keeper) {
              ball.x = keeper.x - r.team.dir * 0.4;
              ball.y = keeper.y;
              ball.z = Math.max(ball.z, 0.5);
              ball.vx = r.team.dir * 4; ball.vy = (this.rng() - 0.5) * 6; ball.vz = 3;
            }
          }
          this.resolvePenalty(pen.predicted);
        }
      }
    };

    match.resolvePenalty = function (outcome) {
      const r = this.restart;
      const team = r.team;
      if (outcome === 'goal') {
        this.addEvent({ type: 'goal', team: team.side, player: r.penalty.taker ? r.penalty.taker.name : 'Penalty', text: 'Penalty scored', minute: this.minuteLabel(), penalty: true });
        if (FC.audio) { FC.audio.goalHorn(); FC.audio.cheer(1); }
        this.celebrate = 1;
        this.goalScorer = r.penalty.taker;
        this.lastGoalTeam = team.side;
      } else {
        this.addEvent({ type: 'penaltyMiss', team: team.side, text: outcome === 'save' ? 'Penalty saved' : 'Penalty missed' });
        if (FC.audio) FC.audio.groan && FC.audio.groan();
        this.celebrate = 0;
        this.lastGoalTeam = 1 - team.side;
      }
      if (this.shootout) {
        this.shootoutResolve(outcome);
      } else {
        this.state = 'GOAL';
        this.stateTime = 0;
      }
    };

    // -------------------------------------------------------------- shootout ---
    match.startShootout = function () {
      this.state = 'SHOOTOUT';
      this.stateTime = 0;
      this.shootout = { round: 0, scores: [0, 0], attempts: [[], []], turn: 0, done: false };
      this.nextShootoutKick();
    };

    match.nextShootoutKick = function () {
      const so = this.shootout;
      if (!so || so.done) return;
      const side = so.turn % 2;
      const team = this.teams[side];
      this.setupRestart('penalty', team, { x: team.dir * (HALF_L - P.penaltySpot), y: 0 });
      this.restart.shootout = true;
      this.restart.penalty.phase = this.humanTeam === side ? 'aim' : 'aim';
      this.restart.penalty.timer = 0;
      this.state = 'SHOOTOUT';
    };

    match.shootoutResolve = function (outcome) {
      const so = this.shootout;
      if (!so) return;
      const side = so.turn % 2;
      const scored = outcome === 'goal';
      so.attempts[side].push(scored);
      if (scored) so.scores[side] += 1;
      so.turn += 1;
      so.round = Math.floor(so.turn / 2);
      const a = so.attempts[0].length, b = so.attempts[1].length;
      const remainingA = Math.max(0, MC.shootoutRounds - a), remainingB = Math.max(0, MC.shootoutRounds - b);
      const decided = (so.scores[0] > so.scores[1] + remainingB) || (so.scores[1] > so.scores[0] + remainingA);
      const suddenDeath = a >= MC.shootoutRounds && b >= MC.shootoutRounds && a === b && so.scores[0] !== so.scores[1];
      if (decided || suddenDeath) {
        so.done = true;
        this.matchOver = true;
        this.state = 'FULL_TIME';
        this.stateTime = 0;
        this.addEvent({ type: 'fulltime', text: 'Shootout ' + so.scores[0] + '-' + so.scores[1] });
        return;
      }
      const wait = (this.restart && this.restart.penalty && this.restart.penalty.phase === 'done') ? 0.9 : 1.2;
      this.state = 'SHOOTOUT_WAIT';
      this.stateTime = 0;
      this.shootoutWait = wait;
    };

    // ---------------------------------------------------------------- goals ---
    match.checkGoal = function () {
      const ball = this.ball;
      const side = ball.x > 0 ? 1 : -1;
      if (Math.abs(ball.x) < HALF_L + BC.radius) return false;
      if (ball.z > P.goalHeight + BC.radius) return false;
      if (Math.abs(ball.y) > P.goalWidth / 2 + BC.radius) return false;
      if (ball.lastTouchTeam >= 0) {
        const toucher = this.teams[ball.lastTouchTeam];
        if (toucher.dir === side) {
          // The attacking side put it in the goal it attacks.
          this.scoreGoal(ball.lastTouchTeam, ball.lastTouch, false);
        } else {
          // The defending side put it in its own goal: credit the attackers.
          this.scoreGoal(1 - ball.lastTouchTeam, ball.lastTouch, true);
        }
      }
      return true;
    };

    match.scoreGoal = function (teamSide, scorer, ownGoal) {
      const team = this.teams[teamSide];
      team.score += 1;
      team.stats.goals += 1;
      this.state = 'GOAL';
      this.stateTime = 0;
      this.celebrate = 1;
      this.goalScorer = scorer;
      this.goalOwn = !!ownGoal;
      this.lastGoalTeam = teamSide;
      this.addEvent({
        type: 'goal', team: teamSide,
        player: scorer ? scorer.name : '',
        ownGoal: !!ownGoal,
        minute: this.minuteLabel(),
        text: scorer ? scorer.name + (ownGoal ? ' (own goal)' : '') : 'Goal',
      });
      if (FC.audio) { FC.audio.goalHorn(); FC.audio.cheer(1); }
      if (this.onGoal) this.onGoal(teamSide, scorer);
    };

    // ----------------------------------------------------------- out of play ---
    match.checkOutOfPlay = function () {
      const ball = this.ball;
      const oop = FC.pitch.outOfPlay(ball, BC.radius);
      if (!oop) return;
      const lastTeam = ball.lastTouchTeam >= 0 ? ball.lastTouchTeam : 0;
      const lastTeamObj = this.teams[lastTeam];
      if (oop.type === 'goalLine') {
        // Who takes it: defending side gets a goal kick, attacking side a corner.
        const defendingSide = oop.side > 0 ? (this.teams[0].dir > 0 ? 0 : 1) : (this.teams[0].dir > 0 ? 1 : 0);
        if (lastTeam === defendingSide) {
          this.setupRestart('corner', this.teams[1 - defendingSide], { x: oop.side * HALF_L, y: Math.sign(oop.y || 1) * HALF_W });
        } else {
          this.setupRestart('goalKick', this.teams[defendingSide], { x: oop.side * (HALF_L - P.goalAreaDepth + 0.5), y: Math.sign(oop.y || 1) * 3 });
        }
      } else if (oop.type === 'touchLine') {
        const throwTeam = this.teams[1 - lastTeam];
        this.setupRestart('throwIn', throwTeam, { x: U.clamp(oop.x, -HALF_L + 1, HALF_L - 1), y: oop.side * HALF_W });
      }
    };

    // ---------------------------------------------------------- player control ---
    match.updateControlled = function () {
      if (this.humanTeam == null) { this.controlled = null; return; }
      const team = this.teams[this.humanTeam];
      this.switchCooldown = Math.max(0, this.switchCooldown - 1 / 120);
      if (!this.controlled || this.controlled.team !== team) {
        this.controlled = this.autoSwitchTarget(team);
      }
      // Auto-switch when the controlled player is far from the action: to the
      // carrier when attacking, to the best-placed defender when the other
      // team has it or the ball is loose. The cooldown and the margin keep it
      // from fighting a switch the player made on purpose.
      if (this.switchCooldown <= 0) {
        if (this.ballOwner && this.ballOwner.team === team) {
          if (this.ballOwner !== this.controlled) {
            this.controlled = this.ballOwner;
            this.switchCooldown = 1.2;
          }
        } else {
          const nearest = this.autoSwitchTarget(team);
          if (nearest && nearest !== this.controlled) {
            const dc = Math.hypot(this.controlled.x - this.ball.x, this.controlled.y - this.ball.y);
            const dn = Math.hypot(nearest.x - this.ball.x, nearest.y - this.ball.y);
            if (dn + 3 < dc) {
              this.controlled = nearest;
              this.switchCooldown = 1;
            }
          }
        }
      }
      for (const p of this.players) p.controlled = p === this.controlled;
      this.humanPlayer = this.controlled;
    };

    match.autoSwitchTarget = function (team) {
      const ball = this.ball;
      let best = null, bd = Infinity;
      for (const p of this.teamPlayers(team)) {
        if (p.role === 'GK') continue;
        const d = Math.hypot(p.x - ball.x, p.y - ball.y);
        if (d < bd) { bd = d; best = p; }
      }
      return best;
    };

    match.cyclePlayer = function () {
      if (this.humanTeam == null) return;
      const team = this.teams[this.humanTeam];
      const candidates = this.teamPlayers(team).filter((p) => p.role !== 'GK');
      if (!candidates.length) return;
      this.switchList = this.switchList || candidates;
      const idx = candidates.indexOf(this.controlled);
      const next = candidates[(idx + 1) % candidates.length];
      this.controlled = next;
      this.switchCooldown = 0.6;
      if (FC.audio) FC.audio.uiClick();
    };

    match.humanAim = function () {
      const p = this.controlled;
      if (!p) return { x: 0, y: 0 };
      if (this.camera && FC.input.mouse().inside) {
        const m = this.camera.screenToWorld(FC.input.mouse().x, FC.input.mouse().y);
        const dx = m.x - p.x, dy = m.y - p.y;
        if (Math.hypot(dx, dy) > 2) return { x: dx, y: dy };
      }
      return { x: Math.cos(p.facing), y: Math.sin(p.facing) };
    };

    match.humanCommand = function (p) {
      const input = FC.input;
      const axis = input.axis();
      const cmd = { move: axis, sprint: input.sprint(), slide: false, dive: false };
      const owner = this.ballOwner === p;
      const team = p.team;
      const canAct = FC.Player.canAct(p);

      // Shot charge while holding shoot.
      const shootHeld = input.down('KeyK') || (input.mouseDown() && !input.mouseRightDown());
      if (owner && shootHeld && canAct) {
        this.charging = true;
        this.shotCharge = Math.min(1, this.shotCharge + (1 / 120) / 1.1);
      }

      if (owner && canAct) {
        if (input.consume('KeyJ') || input.rightClicked()) {
          const aim = this.humanAim();
          const target = this.bestPassTarget(p, aim);
          this.execPass(p, target, { lob: false });
        } else if (input.consume('KeyL')) {
          const aim = this.humanAim();
          const target = this.bestPassTarget(p, aim);
          this.execPass(p, target, { lob: true, through: true });
        }
        const shootReleased = (this.charging && !shootHeld) || input.consumeClick();
        if (shootReleased) {
          const power = Math.max(0.25, this.shotCharge);
          this.shotCharge = 0; this.charging = false;
          const aim = this.humanAim();
          const aimPoint = {
            x: p.x + aim.x * 1.4,
            y: p.y + aim.y * 1.4,
          };
          this.execShot(p, aimPoint, power);
        }
      } else {
        // Defending: J presses, K slides.
        if (input.consume('KeyJ') && canAct) {
          const d = Math.hypot(this.ball.x - p.x, this.ball.y - p.y);
          if (d < PC.tackleRange + 0.6 && this.ball.z < 1.4) {
            const ang = Math.atan2(this.ball.y - p.y, this.ball.x - p.x);
            this.ball.kick(Math.cos(ang), Math.sin(ang), 7 + this.rng() * 4, 0.06, 0);
            this.touch(p);
            team.stats.tackles += 1;
            if (FC.audio) FC.audio.kick(0.5);
          }
        }
        if (input.consume('KeyK') && canAct) {
          const dir = axis.x || axis.y ? axis : U.fromAngle(p.facing);
          FC.Player.startSlide(p, dir);
        }
      }
      if (input.consume('KeyQ') || input.consume('Tab')) this.cyclePlayer();
      return cmd;
    };

    // Choose the team-mate best placed for a pass in the direction the player aims.
    match.bestPassTarget = function (p, aim) {
      const aimAngle = Math.atan2(aim.y, aim.x);
      let best = null, bestScore = -Infinity;
      for (const q of this.teamPlayers(p.team)) {
        if (q === p || q.role === 'GK') continue;
        const dx = q.x - p.x, dy = q.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d < 2 || d > 42) continue;
        const ang = Math.atan2(dy, dx);
        const diff = Math.abs(U.angleDiff(aimAngle, ang));
        if (diff > 1.2) continue;
        const score = Math.cos(diff) * 2 - d * 0.01 + (q.role === 'FWD' ? 0.2 : 0);
        if (score > bestScore) { bestScore = score; best = q; }
      }
      if (!best) {
        return { x: p.x + Math.cos(aimAngle) * 12, y: p.y + Math.sin(aimAngle) * 12 };
      }
      return { x: best.x + best.vx * 0.15, y: best.y + best.vy * 0.15 };
    };

    // ------------------------------------------------------------- dribbling ---
    match.dribble = function (dt) {
      const owner = this.ballOwner;
      const ball = this.ball;
      if (!owner) return;
      const reach = BC.dribbleReach;
      const dx = ball.x - owner.x, dy = ball.y - owner.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > reach + 0.6) return;
      const facing = { x: Math.cos(owner.facing), y: Math.sin(owner.facing) };
      const moveDir = owner.speed > 0.5 ? U.norm({ x: owner.vx, y: owner.vy }) : facing;
      // Touch the ball forward when it drifts behind or under the feet.
      const ahead = dx * moveDir.x + dy * moveDir.y;
      if (ahead < 0.55 || d < 0.4) {
        const touchSpeed = Math.max(2.5, owner.speed * 1.02);
        ball.nudge(moveDir.x, moveDir.y, touchSpeed);
        ball.z = Math.max(ball.z, BC.radius);
        this.touch(owner);
        if (FC.audio && owner.speed > 5 && this.rng() < 0.08) FC.audio.kick(0.18);
      }
    };

    // --------------------------------------------------------------- heading ---
    match.heading = function (dt) {
      const ball = this.ball;
      if (ball.z < 1.3 || ball.z > 2.6) return;
      for (const p of this.players) {
        if (!FC.Player.canAct(p) || p.cooldown > 0) continue;
        if (Math.hypot(p.x - ball.x, p.y - ball.y) < 1.1) {
          const goalDir = p.team.dir;
          const towardGoal = Math.atan2(-p.y, goalDir * HALF_L - p.x);
          this.execHeader(p, Math.cos(towardGoal), Math.sin(towardGoal), 0.6 + this.rng() * 0.4);
          return;
        }
      }
    };

    // --------------------------------------------------------------- watchdog ---
    match.watchdog = function (dt) {
      const ball = this.ball;
      // Ball escaped the world: put it back at the centre spot.
      if (Math.abs(ball.x) > HALF_L + 12 || Math.abs(ball.y) > HALF_W + 12 || Math.abs(ball.z) > 40 || !isFinite(ball.x + ball.y + ball.z)) {
        ball.reset(0, 0);
      }
      const speed = ball.speed() + Math.abs(ball.vz);
      if (speed < 0.25 && !this.ballOwner) {
        this.ballIdle += dt;
        if (this.ballIdle > 5) {
          let best = null, bd = Infinity;
          for (const p of this.players) {
            const d = Math.hypot(p.x - ball.x, p.y - ball.y);
            if (d < bd) { bd = d; best = p; }
          }
          if (best) { this.ballOwner = best; this.touch(best); }
          this.ballIdle = 0;
        }
      } else {
        this.ballIdle = 0;
      }
    };

    // ------------------------------------------------------------------ events ---
    match.addEvent = function (ev) {
      ev.time = this.clock;
      ev.half = this.half;
      ev.id = this.events.length;
      this.events.push(ev);
      this.ticker.push(ev);
      if (this.ticker.length > 6) this.ticker.shift();
    };

    // -------------------------------------------------------------- main step ---
    match.step = function (dt) {
      this.stateTime += dt;
      const s = this.state;

      if (s === 'INTRO') {
        if (this.stateTime > MC.introSeconds) this.positionForKickoff(0);
        return;
      }

      if (s === 'KICKOFF') {
        this.stepActors(dt);
        this.ball.step(dt);
        if (this.stateTime > MC.kickoffDelay) {
          if (FC.audio) FC.audio.whistle(0.5);
          this.resumePlay(0);
          const kickTeam = this.teams[this.kickoffTeam];
          const taker = this.teamPlayers(kickTeam).find((p) => p.role === 'FWD') || this.players[0];
          if (taker) {
            taker.x = -kickTeam.dir * 0.6;
            taker.y = 0.3;
            taker.facing = kickTeam.dir > 0 ? 0 : Math.PI;
            this.touch(taker);
            this.execPass(taker, { x: kickTeam.dir * 10, y: 3 }, {});
          }
        }
        return;
      }

      if (s === 'RESUME') {
        this.stepActors(dt);
        this.ball.step(dt);
        if (this.stateTime >= this.resumeDelay) { this.state = 'PLAY'; this.stateTime = 0; }
        return;
      }

      if (s === 'PLAY') {
        this.updateClock(dt);
        this.stepActors(dt);
        this.ball.step(dt);
        this.updateOwnership();
        if (this.ballOwner) this.possessionTime[this.ballOwner.teamSide] += dt;
        else if (this.lastTouchTeam >= 0) this.possessionTime[this.lastTouchTeam] += dt * 0.35;
        this.dribble(dt);
        this.heading(dt);
        this.contestBall(dt);
        this.watchdog(dt);

        if (this.checkGoal()) return;
        this.checkOutOfPlay();
        if (this.state !== 'PLAY') return;
        if (this.halfOver()) this.endHalf();
        return;
      }

      if (s === 'GOAL') {
        this.stepActors(dt);
        this.ball.step(dt);
        this.celebrate = U.clamp(this.celebrate - dt * 0.3, 0, 1);
        if (this.stateTime > MC.goalCelebration) {
          this.positionForKickoff(1 - this.lastGoalTeam);
        }
        return;
      }

      if (s === 'SHOOTOUT_WAIT') {
        this.stepActors(dt);
        this.ball.step(dt);
        if (this.stateTime > this.shootoutWait) {
          if (this.shootout && !this.shootout.done) this.nextShootoutKick();
        }
        return;
      }

      if (s === 'SHOOTOUT') {
        this.stepActors(dt);
        this.ball.step(dt);
        this.stepPenalty(dt);
        return;
      }

      if (s === 'RESTART') {
        this.stepActors(dt);
        this.ball.step(dt);
        const r = this.restart;
        if (!r) { this.resumePlay(0); return; }
        if (r.kind === 'penalty') {
          this.stepPenalty(dt);
          return;
        }
        const human = this.humanTeam === r.team.side;
        if (human) {
          // The human taker waits over the ball; J takes it, or auto after 8 s.
          r.autoTimer += dt;
          if (FC.input.pressed('KeyJ') || FC.input.clicked() || r.autoTimer > 8) this.takeRestart();
        } else {
          r.timer += dt;
          if (r.timer > 1.1) this.takeRestart();
        }
        return;
      }

      if (s === 'HALF_TIME') {
        this.stepActors(dt);
        if (this.stateTime > MC.halfTimeSeconds || (this.stateTime > 0.6 && FC.input.pressed('Enter'))) {
          this.half = 2;
          this.clock = 0;
          this.addedTime = 0;
          this.positionForKickoff(1);
        }
        return;
      }

      if (s === 'FULL_TIME') {
        this.stepActors(dt);
        this.ball.step(dt);
        return;
      }
    };

    // Advance every player: AI for both sides (except the controlled one), then
    // the human command, then collisions.
    match.stepActors = function (dt) {
      for (const team of this.teams) FC.AI.update(this, team, dt);
      this.updateControlled();
      for (const p of this.players) {
        let cmd = p.aiCmd || { move: { x: 0, y: 0 }, sprint: false };
        if (p === this.controlled && this.humanTeam != null && (this.state === 'PLAY' || this.state === 'RESTART' || this.state === 'KICKOFF')) {
          cmd = this.humanCommand(p);
        }
        FC.Player.step(p, dt, cmd);
      }
      FC.Player.resolveCollisions(this.players);
      // Referee drifts after the ball.
      const target = { x: this.ball.x - Math.sign(this.ball.x || 1) * 12, y: U.clamp(this.ball.y + 10, -HALF_W + 2, HALF_W - 2) };
      this.referee.x = U.approach(this.referee.x, U.clamp(target.x, -HALF_L + 2, HALF_L - 2), 1.2, dt);
      this.referee.y = U.approach(this.referee.y, target.y, 1.2, dt);
      this.referee.facing = Math.atan2(this.ball.y - this.referee.y, this.ball.x - this.referee.x);
    };

    match.endHalf = function () {
      if (FC.audio) FC.audio.whistle(0.8);
      if (this.half === 1) {
        this.state = 'HALF_TIME';
        this.stateTime = 0;
        this.addEvent({ type: 'halftime', text: 'Half time' });
      } else {
        this.state = 'FULL_TIME';
        this.stateTime = 0;
        this.matchOver = true;
        this.addEvent({ type: 'fulltime', text: 'Full time' });
        if (this.onFullTime) this.onFullTime();
      }
    };

    // --------------------------------------------------------------- helpers ---
    match.closestPlayerToBall = function (team, skipKeeper) {
      let best = null, bd = Infinity;
      for (const p of this.players) {
        if (team && p.team !== team) continue;
        if (skipKeeper && p.role === 'GK') continue;
        const d = Math.hypot(p.x - this.ball.x, p.y - this.ball.y);
        if (d < bd) { bd = d; best = p; }
      }
      return best ? { player: best, dist: bd } : null;
    };

    match.possessionPercent = function () {
      const a = this.possessionTime[0], b = this.possessionTime[1];
      const total = a + b;
      if (!total) return [50, 50];
      return [Math.round((a / total) * 100), Math.round((b / total) * 100)];
    };

    match.manOfTheMatch = function () {
      // Goals for your own side and shots weigh most; keepers of a beaten side
      // do not win it by accident.
      let best = null, bestScore = -Infinity;
      for (const p of this.players) {
        let score = p.team.score * 1.5;
        for (const e of this.events) {
          if (e.team !== p.teamSide) continue;
          if (e.type === 'goal' && e.player === p.name && !e.ownGoal) score += 6;
          if (e.type === 'shot' && e.player === p.name) score += 1;
        }
        if (p.role === 'GK') score += p.team.score * 0.5 - this.otherTeam(p.team).score * 1.2;
        if (score > bestScore) { bestScore = score; best = p; }
      }
      return best;
    };

    // ------------------------------------------------------------ debug hooks ---
    match.forceScenario = function (name) {
      this.positionForKickoff(0);
      this.state = 'PLAY';
      this.stateTime = 0;
      this.restart = null;
      const ball = this.ball;
      if (name === 'goal') {
        const p = this.teamPlayers(this.teams[0]).find((q) => q.role === 'FWD');
        const gk = this.teamPlayers(this.teams[1]).find((q) => q.role === 'GK');
        if (p) FC.Player.resetTo(p, HALF_L - 9, 1.5, 0);
        if (gk) FC.Player.resetTo(gk, HALF_L - 1.2, 0.5, Math.PI);
        ball.reset(HALF_L - 8, 1.5);
        ball.kick(1, 0.06, 26, 0.1, 0);
        ball.lastTouchTeam = 0;
        if (p) ball.lastTouch = p;
        this.addEvent({ type: 'shot', team: 0, player: p ? p.name : '', text: 'Shot' });
      } else if (name === 'attacking') {
        ball.reset(this.teams[0].dir * 14, 4);
        const carrier = this.teamPlayers(this.teams[0]).find((q) => q.role === 'MID');
        if (carrier) FC.Player.resetTo(carrier, this.teams[0].dir * 14 - 0.8, 4, this.teams[0].dir > 0 ? 0 : Math.PI);
        this.ballOwner = carrier || null;
      } else if (name === 'corner') {
        this.setupRestart('corner', this.teams[0], { x: HALF_L, y: -HALF_W });
      } else if (name === 'penalty') {
        this.setupRestart('penalty', this.teams[0], { x: this.teams[0].dir * (HALF_L - P.penaltySpot), y: 0 });
      }
    };

    match.startMatch = function () {
      this.startIntro();
    };

    return match;
  };

  FC.RESTART_NAMES = RESTART_NAMES;
}(window.FC = window.FC || {}));
