// ui.js - every screen outside live play: the main menu over an attract match,
// match setup, settings, how to play, pause, half time and the full-time result
// with scorers, stat bars and Man of the Match. Keyboard and mouse driven.

(function (FC) {
  'use strict';

  const U = FC.util;
  const V = FC.config.view;
  const COL = FC.config.colours;

  const UI = {
    screen: 'main',
    index: 0,
    items: [],
    rects: [],
    setup: { home: 0, away: 1, difficulty: 'Normal', halfSeconds: 90, formationHome: '4-4-2', formationAway: '4-3-3', drawRule: 'shootout' },
    message: '',
    messageTime: 0,
  };

  const DIFFICULTIES = ['Easy', 'Normal', 'Hard'];
  const HALF_LENGTHS = [{ v: 60, l: '1 min' }, { v: 90, l: '1:30' }, { v: 180, l: '3 min' }];
  const FORMATIONS = ['4-4-2', '4-3-3', '3-5-2'];
  const CAMERAS = ['Broadcast', 'Wide', 'Tactical'];

  function centreText(ctx, str, x, y, opts) { U.text(ctx, str, x, y, opts); }

  // A soft dark panel with a top accent line.
  function panel(ctx, x, y, w, h, accent) {
    ctx.save();
    U.roundRect(ctx, x, y, w, h, 12);
    ctx.fillStyle = 'rgba(9,14,20,0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 1;
    ctx.stroke();
    if (accent) {
      ctx.fillStyle = accent;
      ctx.fillRect(x + 18, y, w - 36, 3);
    }
    ctx.restore();
  }

  function title(ctx, text, x, y, size) {
    U.text(ctx, text, x, y, {
      font: `900 ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`,
      fill: '#f4f6f7', align: 'center', baseline: 'middle',
      stroke: 'rgba(0,0,0,0.5)', strokeWidth: 8,
    });
  }

  // ------------------------------------------------------------- items ------
  function setItems(items) {
    UI.items = items;
    UI.index = 0; // a new screen always starts on its first item
    UI.rects = [];
  }

  function adjust(app, dir) {
    const item = UI.items[UI.index];
    if (!item || !item.options) return;
    let i = item.options.findIndex((o) => o.value === item.get());
    if (i < 0) i = 0;
    i = (i + dir + item.options.length) % item.options.length;
    item.set(item.options[i].value);
    if (FC.audio) FC.audio.uiClick();
  }

  function activate(app) {
    const item = UI.items[UI.index];
    if (!item) return;
    if (item.options) { adjust(app, 1); return; }
    if (FC.audio) FC.audio.uiClick();
    if (item.action) item.action(app);
  }

  // ------------------------------------------------------------- screens ----
  UI.openMain = function () {
    UI.screen = 'main';
    setItems([
      { label: 'Play Match', action: (app) => UI.openSetup(app) },
      { label: 'Cup Mode', action: (app) => app.startCup() },
      { label: 'Penalty Shootout', action: (app) => app.startShootout() },
      { label: 'Settings', action: (app) => UI.openSettings(app) },
      { label: 'How to Play', action: (app) => UI.openControls(app) },
    ]);
  };

  UI.openSetup = function (app) {
    UI.screen = 'setup';
    const s = UI.setup;
    setItems([
      { label: 'Home team', options: FC.clubs.map((c, i) => ({ value: i, label: c.name })), get: () => s.home, set: (v) => { s.home = v; s.formationHome = FC.clubs[v].formation; } },
      { label: 'Away team', options: FC.clubs.map((c, i) => ({ value: i, label: c.name })), get: () => s.away, set: (v) => { s.away = v; s.formationAway = FC.clubs[v].formation; } },
      { label: 'Difficulty', options: DIFFICULTIES.map((d) => ({ value: d, label: d })), get: () => s.difficulty, set: (v) => { s.difficulty = v; } },
      { label: 'Half length', options: HALF_LENGTHS.map((h) => ({ value: h.v, label: h.l })), get: () => s.halfSeconds, set: (v) => { s.halfSeconds = v; } },
      { label: 'Home formation', options: FORMATIONS.map((f) => ({ value: f, label: f })), get: () => s.formationHome, set: (v) => { s.formationHome = v; } },
      { label: 'Away formation', options: FORMATIONS.map((f) => ({ value: f, label: f })), get: () => s.formationAway, set: (v) => { s.formationAway = v; } },
      { label: 'If level', options: [{ value: 'shootout', label: 'Penalty shootout' }, { value: 'level', label: 'Honours even' }], get: () => s.drawRule, set: (v) => { s.drawRule = v; } },
      { label: 'Kick Off', action: (app) => app.startMatch({ humanSide: 0 }) },
      { label: 'Back', action: () => UI.openMain() },
    ]);
  };

  UI.openSettings = function (app) {
    UI.screen = 'settings';
    const audio = FC.audio;
    setItems([
      { label: 'Master volume', options: [0, 0.25, 0.5, 0.75, 1].map((v) => ({ value: v, label: Math.round(v * 100) + '%' })), get: () => audio ? audio.volumes.master : 0.8, set: (v) => audio && audio.setVolume('master', v) },
      { label: 'Effects volume', options: [0, 0.25, 0.5, 0.75, 1].map((v) => ({ value: v, label: Math.round(v * 100) + '%' })), get: () => audio ? audio.volumes.sfx : 0.9, set: (v) => audio && audio.setVolume('sfx', v) },
      { label: 'Music volume', options: [0, 0.25, 0.5, 0.75, 1].map((v) => ({ value: v, label: Math.round(v * 100) + '%' })), get: () => audio ? audio.volumes.music : 0.45, set: (v) => audio && audio.setVolume('music', v) },
      { label: 'Camera', options: CAMERAS.map((c, i) => ({ value: i, label: c })), get: () => app.camera.modeIndex, set: (v) => app.camera.setMode(v) },
      { label: 'Motion', options: [{ value: false, label: 'Full' }, { value: true, label: 'Reduced' }], get: () => app.settings.reducedMotion, set: (v) => { app.settings.reducedMotion = v; } },
      { label: 'Back', action: () => (app.inMatch ? UI.openPause(app) : UI.openMain()) },
    ]);
  };

  UI.openControls = function () {
    UI.screen = 'controls';
    setItems([{ label: 'Back', action: (app) => (app.inMatch ? UI.openPause(app) : UI.openMain()) }]);
  };

  UI.openPause = function (app) {
    UI.screen = 'pause';
    setItems([
      { label: 'Resume', action: (app) => { app.resume(); } },
      { label: 'Settings', action: (app) => UI.openSettings(app) },
      { label: 'Restart match', action: (app) => app.restartMatch() },
      { label: 'Quit to menu', action: (app) => app.toMenu() },
    ]);
  };

  UI.openHalfTime = function (app) {
    UI.screen = 'halftime';
    setItems([
      { label: 'Continue', action: (app) => { app.continueHalf(); } },
      { label: 'Quit to menu', action: (app) => app.toMenu() },
    ]);
  };

  UI.openFullTime = function (app) {
    UI.screen = 'fulltime';
    setItems([
      { label: 'Rematch', action: (app) => app.restartMatch() },
      { label: 'New match', action: (app) => { app.toMenu(); UI.openSetup(app); } },
      { label: 'Quit to menu', action: (app) => app.toMenu() },
    ]);
  };

  UI.openShootoutEnd = function (app) {
    UI.screen = 'fulltime';
    setItems([
      { label: 'Rematch', action: (app) => app.restartMatch() },
      { label: 'Quit to menu', action: (app) => app.toMenu() },
    ]);
  };

  // ------------------------------------------------------------------ cup ----
  // The bracket screen: before the player's fixture (Play), after it
  // (Continue), or the trophy once the cup is over (New cup).
  UI.openCup = function (app) {
    UI.screen = 'cup';
    const cup = app.cup;
    if (!cup) return;
    if (cup.done) {
      setItems([
        { label: 'New cup', action: (app) => { app.startCup(); } },
        { label: 'Quit to menu', action: (app) => { app.cup = null; app.toMenu(); } },
      ]);
      return;
    }
    const f = FC.cup.playerFixture(cup);
    const played = f && f.played;
    const opponent = f ? FC.clubs[f.a === cup.playerIndex ? f.b : f.a] : null;
    if (played) {
      setItems([
        { label: 'Continue', action: (app) => app.continueCup() },
        { label: 'Quit cup', action: (app) => { app.cup = null; app.toMenu(); } },
      ]);
    } else {
      setItems([
        { label: 'Play ' + (opponent ? opponent.name : 'match'), action: (app) => app.playCupFixture() },
        { label: 'Quit cup', action: (app) => { app.cup = null; app.toMenu(); } },
      ]);
    }
  };

  function drawFixture(ctx, f, x, y, w, playerIndex) {
    const h = 34;
    U.roundRect(ctx, x, y, w, h, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fill();
    const mine = f.a === playerIndex || f.b === playerIndex;
    ctx.strokeStyle = mine ? COL.accent : 'rgba(255,255,255,0.12)';
    ctx.lineWidth = mine ? 1.5 : 1;
    ctx.stroke();
    for (const [slot, clubIndex] of [[0, f.a], [1, f.b]]) {
      const club = FC.clubs[clubIndex];
      const ry = y + 4 + slot * 14;
      const score = slot === 0 ? f.scoreA : f.scoreB;
      const winner = f.played && f.winner === clubIndex;
      FC.hud.drawBadge(ctx, club, x + 14, ry + 6, 11, 0.95);
      U.text(ctx, club.code, x + 26, ry + 6, {
        font: (winner ? '800 ' : '600 ') + '11px system-ui, sans-serif',
        fill: winner ? '#fff' : 'rgba(255,255,255,0.72)', baseline: 'middle',
      });
      if (f.played) {
        let line = String(score);
        if (f.pens) line += ' (' + (slot === 0 ? f.pens[0] : f.pens[1]) + ')';
        U.text(ctx, line, x + w - 8, ry + 6, {
          font: (winner ? '800 ' : '600 ') + '11px ui-monospace, monospace',
          fill: winner ? COL.accent : 'rgba(255,255,255,0.6)', align: 'right', baseline: 'middle',
        });
      }
    }
  }

  function drawCup(ctx, app) {
    const cup = app.cup;
    ctx.fillStyle = 'rgba(4,7,12,0.9)';
    ctx.fillRect(0, 0, V.width, V.height);
    if (!cup) { drawMenuList(ctx, app, V.width / 2 - 150, 400, 300, 44); return; }
    panel(ctx, 90, 54, V.width - 180, V.height - 130, COL.accent);
    title(ctx, cup.done ? 'THE TROPHY' : 'FLOODLIGHT CUP', V.width / 2, 92, 24);

    const colW = 250, gap = 26;
    const x0 = (V.width - (3 * colW + 2 * gap)) / 2;
    for (let r = 0; r < 3; r++) {
      const fixtures = cup.rounds[r] || [];
      const x = x0 + r * (colW + gap);
      U.text(ctx, FC.cup.roundNames[r].toUpperCase(), x + colW / 2, 128, {
        font: '800 10px system-ui, sans-serif', fill: r === cup.round ? COL.accent : 'rgba(255,255,255,0.4)',
        align: 'center', baseline: 'middle',
      });
      const count = fixtures.length || Math.max(1, 4 >> r);
      const step = cup.done ? 90 : Math.min(120, 380 / Math.max(1, count));
      const top = 150 + (4 - count) * step * 0.5;
      fixtures.forEach((f, i) => drawFixture(ctx, f, x, top + i * step, colW, cup.playerIndex));
    }

    if (cup.done && cup.champion != null) {
      const club = FC.clubs[cup.champion];
      FC.hud.drawBadge(ctx, club, V.width / 2, 430, 66, 1);
      U.text(ctx, club.name.toUpperCase(), V.width / 2, 480, {
        font: '900 28px system-ui, sans-serif', fill: '#fff', align: 'center', baseline: 'middle',
      });
      U.text(ctx, cup.champion === cup.playerIndex ? 'CHAMPIONS - YOU WON THE CUP' : 'CHAMPIONS', V.width / 2, 504, {
        font: '800 12px system-ui, sans-serif', fill: COL.accent, align: 'center', baseline: 'middle',
      });
    }
    drawMenuList(ctx, app, V.width / 2 - 150, V.height - 150, 300, 40);
  }

  // ------------------------------------------------------------- input ------
  // A match screen can outlive its match (a menu opened while the match ended,
  // or a quit to the menu). Fall back to the main menu instead of reading it.
  function matchScreenOrphaned(app) {
    const s = UI.screen;
    return (s === 'pause' || s === 'halftime' || s === 'fulltime') && !app.match;
  }

  UI.update = function (app) {
    if (matchScreenOrphaned(app)) { UI.openMain(); return; }
    const input = FC.input;
    if (input.consume('ArrowUp') || input.consume('KeyW') || input.consume('KeyW')) UI.index = (UI.index - 1 + UI.items.length) % UI.items.length;
    if (input.consume('ArrowDown') || input.consume('KeyS')) UI.index = (UI.index + 1) % UI.items.length;
    if (input.consume('ArrowLeft') || input.consume('KeyA')) adjust(app, -1);
    if (input.consume('ArrowRight') || input.consume('KeyD')) adjust(app, 1);
    if (input.consume('Enter') || input.consume('Space')) activate(app);
    if (input.consume('Escape') && app.inMatch && UI.screen === 'pause') app.resume();

    if (input.consumeClick()) {
      const m = input.mouse();
      for (let i = 0; i < UI.rects.length; i++) {
        const r = UI.rects[i];
        if (m.x >= r.x && m.x <= r.x + r.w && m.y >= r.y && m.y <= r.y + r.h) {
          UI.index = i;
          activate(app);
          break;
        }
      }
    }
  };

  // -------------------------------------------------------------- drawing ---
  function drawMenuList(ctx, app, x, y, w, itemH) {
    UI.rects = [];
    UI.items.forEach((item, i) => {
      const yy = y + i * itemH;
      const selected = i === UI.index;
      const h = itemH - 6;
      const mid = yy + h / 2;
      // Pill: a warm gradient and soft glow when selected, a quiet slate otherwise.
      ctx.save();
      U.roundRect(ctx, x, yy, w, h, 7);
      if (selected) {
        const g = ctx.createLinearGradient(x, yy, x + w, yy);
        g.addColorStop(0, 'rgba(245,197,66,0.24)');
        g.addColorStop(1, 'rgba(245,197,66,0.06)');
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.035)';
      }
      ctx.fill();
      if (selected) {
        ctx.strokeStyle = 'rgba(245,197,66,0.8)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.restore();
      if (selected) {
        ctx.fillStyle = COL.accent;
        U.roundRect(ctx, x, yy + 8, 3, h - 16, 1.5);
        ctx.fill();
        U.text(ctx, '▸', x + 11, mid, { font: '700 12px system-ui, sans-serif', fill: COL.accent, baseline: 'middle' });
      }
      U.text(ctx, item.label, x + (selected ? 28 : 18), mid, {
        font: '700 15px system-ui, sans-serif', fill: selected ? '#fff' : COL.hudText,
        baseline: 'middle',
      });
      if (item.options) {
        const val = item.get();
        const opt = item.options.find((o) => o.value === val);
        const label = opt ? opt.label : String(val);
        U.text(ctx, selected ? '◂ ' + label + ' ▸' : label, x + w - 18, mid, {
          font: '700 14px system-ui, sans-serif', fill: COL.accent, align: 'right', baseline: 'middle',
        });
      }
      UI.rects.push({ x, y: yy, w, h });
    });
  }

  function drawAttractBackdrop(ctx, app, time) {
    // The attract match is rendered by main.js behind the menu; here we add the
    // darkening layer and a warm glow so the menu reads over it.
    const grad = ctx.createLinearGradient(0, 0, 0, V.height);
    grad.addColorStop(0, 'rgba(4,7,12,0.82)');
    grad.addColorStop(0.55, 'rgba(4,7,12,0.62)');
    grad.addColorStop(1, 'rgba(4,7,12,0.92)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, V.width, V.height);
  }

  function drawTitleBlock(ctx, time) {
    const cx = V.width / 2;
    // Warm floodlight glow behind the wordmark.
    const glow = ctx.createRadialGradient(cx, 190, 20, cx, 190, 340);
    glow.addColorStop(0, 'rgba(245,197,66,0.16)');
    glow.addColorStop(1, 'rgba(245,197,66,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - 360, 0, 720, 330);

    U.text(ctx, 'FLOODLIGHT', cx, 150, {
      font: '900 74px system-ui, sans-serif', fill: '#f4f6f7', align: 'center', baseline: 'middle',
      stroke: 'rgba(0,0,0,0.6)', strokeWidth: 10,
    });
    U.text(ctx, 'CUP', cx, 216, {
      font: '900 74px system-ui, sans-serif', fill: COL.accent, align: 'center', baseline: 'middle',
      stroke: 'rgba(0,0,0,0.6)', strokeWidth: 10,
    });
    // Accent rule fading out at both ends.
    const rule = ctx.createLinearGradient(cx - 190, 0, cx + 190, 0);
    rule.addColorStop(0, 'rgba(245,197,66,0)');
    rule.addColorStop(0.5, 'rgba(245,197,66,0.85)');
    rule.addColorStop(1, 'rgba(245,197,66,0)');
    ctx.fillStyle = rule;
    ctx.fillRect(cx - 190, 242, 380, 2);
    U.text(ctx, 'NIGHT-MATCH ARCADE FOOTBALL', cx, 260, {
      font: '700 13px system-ui, sans-serif', fill: 'rgba(255,255,255,0.6)', align: 'center', baseline: 'middle',
    });

    // A slowly turning football above the wordmark.
    ctx.save();
    ctx.translate(cx, 92);
    ctx.rotate(Math.sin(time * 0.35) * 0.5);
    ctx.fillStyle = '#f6f7f8';
    ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#1b2026';
    U.polygon(ctx, 0, 0, 6.5, 5, -Math.PI / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(27,32,38,0.75)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 6.5, Math.sin(a) * 6.5);
      ctx.lineTo(Math.cos(a) * 14, Math.sin(a) * 14);
      ctx.stroke();
    }
    ctx.restore();
  }

  // The eight clubs as a strip on the main menu, so the roster reads at a glance.
  function drawClubStrip(ctx) {
    const clubs = FC.clubs;
    const size = 26, gap = 54;
    const x0 = V.width / 2 - ((clubs.length - 1) * gap) / 2;
    clubs.forEach((club, i) => FC.hud.drawBadge(ctx, club, x0 + i * gap, 640, size, 0.92));
    U.text(ctx, 'EIGHT CLUBS   ·   THREE FORMATIONS   ·   FULL MATCHES', V.width / 2, 674, {
      font: '700 11px system-ui, sans-serif', fill: 'rgba(255,255,255,0.5)', align: 'center', baseline: 'middle',
    });
  }

  function drawFooter(ctx, text) {
    U.text(ctx, text, V.width / 2, V.height - 24, {
      font: '600 11px system-ui, sans-serif', fill: 'rgba(255,255,255,0.42)', align: 'center', baseline: 'middle',
    });
  }

  function statBar(ctx, label, homeVal, awayVal, x, y, w, homeCol, awayCol) {
    const total = homeVal + awayVal;
    const frac = total > 0 ? homeVal / total : 0.5;
    U.text(ctx, String(homeVal), x, y, { font: '800 13px system-ui, sans-serif', fill: '#fff', baseline: 'middle' });
    U.text(ctx, label, x + w / 2, y, { font: '700 11px system-ui, sans-serif', fill: COL.hudDim, align: 'center', baseline: 'middle' });
    U.text(ctx, String(awayVal), x + w, y, { font: '800 13px system-ui, sans-serif', fill: '#fff', align: 'right', baseline: 'middle' });
    const by = y + 9;
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    U.roundRect(ctx, x, by, w, 5, 2.5); ctx.fill();
    ctx.save();
    U.roundRect(ctx, x, by, w, 5, 2.5); ctx.clip();
    ctx.fillStyle = homeCol; ctx.fillRect(x, by, w * frac, 5);
    ctx.fillStyle = awayCol; ctx.fillRect(x + w * frac, by, w * (1 - frac), 5);
    ctx.restore();
  }

  function drawStatsCard(ctx, match, x, y, w) {
    const h = match.teams[0], a = match.teams[1];
    const rows = [
      ['Possession', Math.round(match.possessionPercent()[0]), Math.round(match.possessionPercent()[1])],
      ['Shots', h.stats.shots, a.stats.shots],
      ['On target', h.stats.onTarget, a.stats.onTarget],
      ['Passes', h.stats.passes, a.stats.passes],
      ['Tackles', h.stats.tackles, a.stats.tackles],
      ['Fouls', h.stats.fouls, a.stats.fouls],
      ['Corners', h.stats.corners, a.stats.corners],
      ['Cards', h.stats.yellow + h.stats.red, a.stats.yellow + a.stats.red],
    ];
    let yy = y;
    for (const [label, hv, av] of rows) {
      statBar(ctx, label, hv, av, x, yy, w, h.club.primary, a.club.primary);
      yy += 30;
    }
  }

  function drawScorers(ctx, match, x, y, w) {
    const goals = match.events.filter((e) => e.type === 'goal');
    U.text(ctx, 'GOALS', x + w / 2, y, { font: '800 11px system-ui, sans-serif', fill: COL.hudDim, align: 'center', baseline: 'middle' });
    let yy = y + 20;
    if (!goals.length) {
      U.text(ctx, 'No goals', x + w / 2, yy, { font: '600 12px system-ui, sans-serif', fill: COL.hudDim, align: 'center', baseline: 'middle' });
      return;
    }
    for (const g of goals) {
      const club = match.teams[g.team].club;
      U.text(ctx, (g.minute != null ? g.minute + "' " : '') + (g.player || 'Goal'), x + w / 2, yy, {
        font: '600 12px system-ui, sans-serif', fill: '#e8ecef', align: 'center', baseline: 'middle',
      });
      HUDdot(ctx, x + w / 2 - 80, yy, club.primary);
      yy += 18;
    }
  }

  function HUDdot(ctx, x, y, color) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
  }

  function drawResult(ctx, app) {
    const match = app.match;
    const h = match.teams[0], a = match.teams[1];
    panel(ctx, 250, 70, 780, 580, COL.accent);
    U.text(ctx, 'FULL TIME', V.width / 2, 108, { font: '800 13px system-ui, sans-serif', fill: COL.hudDim, align: 'center', baseline: 'middle' });

    // Scoreline with badges.
    const cy = 170;
    FC.hud.drawBadge(ctx, h.club, 380, cy, 54);
    FC.hud.drawBadge(ctx, a.club, 900, cy, 54);
    U.text(ctx, h.club.code, 380, cy + 42, { font: '800 13px system-ui, sans-serif', fill: '#fff', align: 'center', baseline: 'middle' });
    U.text(ctx, a.club.code, 900, cy + 42, { font: '800 13px system-ui, sans-serif', fill: '#fff', align: 'center', baseline: 'middle' });
    U.text(ctx, `${h.score}`, 555, cy, { font: '900 56px system-ui, sans-serif', fill: '#fff', align: 'center', baseline: 'middle' });
    U.text(ctx, '-', 640, cy, { font: '800 40px system-ui, sans-serif', fill: COL.hudDim, align: 'center', baseline: 'middle' });
    U.text(ctx, `${a.score}`, 725, cy, { font: '900 56px system-ui, sans-serif', fill: '#fff', align: 'center', baseline: 'middle' });

    // Winner line.
    let verdict = 'Honours even';
    if (match.shootout) verdict = 'Shootout: ' + match.teams[0].club.code + ' ' + match.shootout.scores[0] + ' - ' + match.shootout.scores[1] + ' ' + match.teams[1].club.code;
    else if (h.score > a.score) verdict = h.club.name + ' win';
    else if (a.score > h.score) verdict = a.club.name + ' win';
    U.text(ctx, verdict, V.width / 2, 218, { font: '700 14px system-ui, sans-serif', fill: COL.accent, align: 'center', baseline: 'middle' });

    drawScorers(ctx, match, 380, 250, 260);
    drawStatsCard(ctx, match, 680, 250, 300);

    // Man of the match.
    const motm = match.manOfTheMatch();
    if (motm) {
      U.text(ctx, 'MAN OF THE MATCH', V.width / 2, 498, { font: '800 10px system-ui, sans-serif', fill: COL.hudDim, align: 'center', baseline: 'middle' });
      U.text(ctx, motm.name, V.width / 2, 520, { font: '800 16px system-ui, sans-serif', fill: '#fff', align: 'center', baseline: 'middle' });
      U.text(ctx, motm.team.club.name + '  #' + motm.number, V.width / 2, 538, { font: '600 11px system-ui, sans-serif', fill: COL.hudDim, align: 'center', baseline: 'middle' });
    }

    drawMenuList(ctx, app, V.width / 2 - 150, 556, 300, 28);
  }

  UI.draw = function (ctx, app, time) {
    if (matchScreenOrphaned(app)) return;
    const screen = UI.screen;
    if (screen === 'main') {
      drawAttractBackdrop(ctx, app, time);
      drawTitleBlock(ctx, time);
      drawMenuList(ctx, app, V.width / 2 - 170, 330, 340, 52);
      drawClubStrip(ctx);
      drawFooter(ctx, 'Arrow keys / WASD to choose  -  Enter to select  -  Mouse works too');
      return;
    }
    if (screen === 'cup') {
      drawCup(ctx, app);
      return;
    }
    if (screen === 'setup') {
      drawAttractBackdrop(ctx, app, time);
      panel(ctx, 300, 70, 680, 580, COL.accent);
      title(ctx, 'MATCH SETUP', V.width / 2, 112, 26);
      drawMenuList(ctx, app, 340, 150, 600, 44);
      drawFooter(ctx, 'Left / Right changes a setting  -  Enter starts or goes back');
      return;
    }
    if (screen === 'settings') {
      if (app.inMatch) { ctx.fillStyle = 'rgba(4,7,12,0.72)'; ctx.fillRect(0, 0, V.width, V.height); }
      else drawAttractBackdrop(ctx, app, time);
      panel(ctx, 320, 120, 640, 460, COL.accent);
      title(ctx, 'SETTINGS', V.width / 2, 160, 26);
      drawMenuList(ctx, app, 360, 200, 560, 46);
      return;
    }
    if (screen === 'controls') {
      drawAttractBackdrop(ctx, app, time);
      panel(ctx, 260, 90, 760, 540, COL.accent);
      title(ctx, 'HOW TO PLAY', V.width / 2, 132, 26);
      const lines = [
        ['WASD / arrows', 'Move the controlled player'],
        ['Shift', 'Sprint (drains stamina)'],
        ['J', 'Pass (with the ball) / press tackle (without)'],
        ['K', 'Shoot - hold to charge power (with the ball) / slide tackle'],
        ['L', 'Lob or through ball'],
        ['Q or Tab', 'Switch player'],
        ['Mouse', 'Aim; left click shoots, right click passes'],
        ['V', 'Cycle camera: broadcast, wide, tactical'],
        ['Esc / P', 'Pause'],
        ['M', 'Mute sound'],
        ['R', 'Replay, while the ball is dead'],
      ];
      lines.forEach(([k, d], i) => {
        const y = 180 + i * 30;
        U.text(ctx, k, 310, y, { font: '800 13px ui-monospace, Menlo, monospace', fill: COL.accent, baseline: 'middle' });
        U.text(ctx, d, 470, y, { font: '600 13px system-ui, sans-serif', fill: '#e8ecef', baseline: 'middle' });
      });
      U.text(ctx, 'Arcade rules: no offside. Fouls are judged on late or reckless tackles.', V.width / 2, 560, {
        font: '600 12px system-ui, sans-serif', fill: COL.hudDim, align: 'center', baseline: 'middle',
      });
      drawMenuList(ctx, app, V.width / 2 - 100, 580, 200, 30);
      return;
    }
    if (screen === 'pause') {
      ctx.fillStyle = 'rgba(4,7,12,0.7)';
      ctx.fillRect(0, 0, V.width, V.height);
      panel(ctx, 460, 180, 360, 360, COL.accent);
      title(ctx, 'PAUSED', V.width / 2, 224, 26);
      drawMenuList(ctx, app, 500, 260, 280, 48);
      drawFooter(ctx, 'Esc resumes');
      return;
    }
    if (screen === 'halftime') {
      ctx.fillStyle = 'rgba(4,7,12,0.82)';
      ctx.fillRect(0, 0, V.width, V.height);
      const match = app.match;
      panel(ctx, 300, 110, 680, 480, COL.accent);
      title(ctx, 'HALF TIME', V.width / 2, 150, 26);
      U.text(ctx, `${match.teams[0].club.code} ${match.teams[0].score} - ${match.teams[1].score} ${match.teams[1].club.code}`, V.width / 2, 192, {
        font: '900 34px system-ui, sans-serif', fill: '#fff', align: 'center', baseline: 'middle',
      });
      drawStatsCard(ctx, match, 420, 240, 440);
      drawMenuList(ctx, app, V.width / 2 - 130, 510, 260, 34);
      return;
    }
    if (screen === 'fulltime') {
      ctx.fillStyle = 'rgba(4,7,12,0.86)';
      ctx.fillRect(0, 0, V.width, V.height);
      drawResult(ctx, app);
      return;
    }
  };

  FC.ui = UI;
}(window.FC = window.FC || {}));
