// hud.js - the broadcast overlay: scoreboard with badges, codes, score, clock,
// half and stoppage time; possession bar; event ticker; radar; the controlled
// player's stamina and shot power; and the fading control hints. Also the
// procedural club badge used by the menus.

(function (FC) {
  'use strict';

  const U = FC.util;
  const COL = FC.config.colours;
  const V = FC.config.view;
  const P = FC.config.pitch;

  const HUD = {};

  // ---------------------------------------------------------------- badges ---
  // A club badge from its colours and shape: shield, round, diamond, hex or banner.
  HUD.drawBadge = function (ctx, club, x, y, size, alpha) {
    const r = size / 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.beginPath();
    switch (club.badge) {
      case 'round':
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        break;
      case 'diamond':
        ctx.moveTo(0, -r); ctx.lineTo(r, 0); ctx.lineTo(0, r); ctx.lineTo(-r, 0); ctx.closePath();
        break;
      case 'hex':
        U.polygon(ctx, 0, 0, r, 6, Math.PI / 6);
        break;
      case 'banner':
        ctx.moveTo(-r, -r);
        ctx.lineTo(r, -r);
        ctx.lineTo(r, r * 0.6);
        ctx.lineTo(0, r);
        ctx.lineTo(-r, r * 0.6);
        ctx.closePath();
        break;
      default: // shield
        ctx.moveTo(-r, -r);
        ctx.lineTo(r, -r);
        ctx.lineTo(r, r * 0.25);
        ctx.quadraticCurveTo(r, r * 0.85, 0, r);
        ctx.quadraticCurveTo(-r, r * 0.85, -r, r * 0.25);
        ctx.closePath();
    }
    ctx.fillStyle = club.primary;
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, size * 0.09);
    ctx.strokeStyle = club.secondary;
    ctx.stroke();

    // Inner emblem.
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, -size * 0.02, r * 0.62, 0, Math.PI * 2);
    ctx.fillStyle = U.rgba(club.secondary, 0.9);
    ctx.fill();
    ctx.fillStyle = club.primary;
    ctx.font = `800 ${Math.round(size * 0.42)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(club.code.slice(0, 2), 0, -size * 0.02);
    ctx.restore();
    ctx.restore();
  };

  // ------------------------------------------------------------ scoreboard ---
  HUD.drawScoreboard = function (ctx, match) {
    const x = 18, y = 14, w = 342, h = 50;
    ctx.save();
    U.roundRect(ctx, x, y, w, h, 8);
    ctx.fillStyle = COL.hudBg;
    ctx.fill();
    ctx.strokeStyle = COL.hudEdge;
    ctx.lineWidth = 1;
    ctx.stroke();

    const home = match.teams[0], away = match.teams[1];
    const cy = y + h / 2;

    // Home badge and code.
    HUD.drawBadge(ctx, home.club, x + 26, cy, 26);
    U.text(ctx, home.club.code, x + 44, cy + 1, { font: '800 15px system-ui, sans-serif', fill: COL.hudText, baseline: 'middle' });

    // Score block.
    U.text(ctx, `${home.score}`, x + 116, cy + 1, { font: '800 22px system-ui, sans-serif', fill: COL.hudText, align: 'center', baseline: 'middle' });
    U.text(ctx, '-', x + 136, cy, { font: '700 18px system-ui, sans-serif', fill: COL.hudDim, align: 'center', baseline: 'middle' });
    U.text(ctx, `${away.score}`, x + 156, cy + 1, { font: '800 22px system-ui, sans-serif', fill: COL.hudText, align: 'center', baseline: 'middle' });

    U.text(ctx, away.club.code, x + 176, cy + 1, { font: '800 15px system-ui, sans-serif', fill: COL.hudText, baseline: 'middle' });
    HUD.drawBadge(ctx, away.club, x + 220, cy, 26);

    // Clock and half.
    const clockX = x + 282;
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    U.roundRect(ctx, clockX - 6, y + 8, 60, h - 16, 5);
    ctx.fill();
    U.text(ctx, match.timeLabel(), clockX + 24, y + 22, { font: '800 15px ui-monospace, Menlo, monospace', fill: COL.hudText, align: 'center', baseline: 'middle' });
    const halfLabel = match.half === 1 ? '1ST' : '2ND';
    const nearEnd = match.clock > match.halfLengthSeconds - 60;
    const stopped = nearEnd ? '+' + Math.round(match.stoppageTime() / 60) : '';
    U.text(ctx, halfLabel + ' ' + stopped, clockX + 24, y + 37, { font: '700 10px system-ui, sans-serif', fill: COL.accent, align: 'center', baseline: 'middle' });

    // Possession bar under the scoreboard, on its own dark strip so the
    // percentages stay readable over grass, crowd or a zoomed-in camera.
    const [ph, pa] = match.possessionPercent();
    const by = y + h + 6;
    const bw = w, bh = 5;
    ctx.fillStyle = 'rgba(8,12,18,0.62)';
    U.roundRect(ctx, x, by - 4, bw, 24, 5); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    U.roundRect(ctx, x + 4, by, bw - 8, bh, 2.5); ctx.fill();
    ctx.save();
    U.roundRect(ctx, x + 4, by, bw - 8, bh, 2.5); ctx.clip();
    ctx.fillStyle = home.club.primary;
    ctx.fillRect(x + 4, by, (bw - 8) * ph / 100, bh);
    ctx.fillStyle = away.club.primary;
    ctx.fillRect(x + 4 + (bw - 8) * ph / 100, by, (bw - 8) * (1 - ph / 100), bh);
    ctx.restore();
    U.text(ctx, ph + '%', x + 6, by + bh + 9, { font: '700 9px system-ui, sans-serif', fill: COL.hudDim });
    U.text(ctx, pa + '%', x + bw - 6, by + bh + 9, { font: '700 9px system-ui, sans-serif', fill: COL.hudDim, align: 'right' });
    U.text(ctx, 'POSSESSION', x + bw / 2, by + bh + 9, { font: '700 9px system-ui, sans-serif', fill: COL.hudDim, align: 'center' });
    ctx.restore();
  };

  // ---------------------------------------------------------------- ticker ---
  HUD.drawTicker = function (ctx, match, time) {
    // Only recent events: the clock is the accelerated match clock, so this
    // window is about a dozen seconds of real play.
    const recent = match.ticker.filter((e) => match.clock - e.time < 360);
    // The same line can be logged twice (a shot, then the goal it became):
    // keep only the newest of each exact text.
    const events = [];
    for (let i = recent.length - 1; i >= 0 && events.length < 3; i--) {
      if (!events.some((e) => e.text === recent[i].text)) events.unshift(recent[i]);
    }
    if (!events.length) return;
    // Bottom centre, above nothing: the radar and the hints sit in the corners.
    let y = V.height - 44;
    ctx.save();
    for (let i = events.length - 1; i >= 0; i--) {
      const e = events[i];
      const age = i === events.length - 1 ? 1 : 0.72;
      const text = (e.minute != null ? U.formatMinute(e.minute) + ' ' : '') + e.text;
      ctx.globalAlpha = age;
      const w = Math.min(420, 24 + text.length * 7.2);
      U.roundRect(ctx, V.width / 2 - w / 2, y, w, 24, 5);
      ctx.fillStyle = 'rgba(8,12,18,0.7)';
      ctx.fill();
      const club = e.team != null ? match.teams[e.team].club : null;
      if (club) {
        ctx.fillStyle = club.primary;
        ctx.fillRect(V.width / 2 - w / 2, y, 4, 24);
      }
      U.text(ctx, text, V.width / 2, y + 12, {
        font: '600 12px system-ui, sans-serif', fill: COL.hudText,
        align: 'center', baseline: 'middle',
      });
      y -= 30;
    }
    ctx.restore();
  };

  // ----------------------------------------------------------------- radar ---
  function radarPoint(x, y, cx, cy, w, h) {
    return { x: cx + (x / (P.length / 2)) * (w / 2), y: cy + (y / (P.width / 2)) * (h / 2) };
  }

  HUD.drawRadar = function (ctx, match) {
    const w = 148, h = 96;
    const x = 20, y = V.height - h - 20;
    ctx.save();
    U.roundRect(ctx, x, y, w, h, 6);
    ctx.fillStyle = 'rgba(8,12,18,0.72)';
    ctx.fill();
    ctx.strokeStyle = COL.hudEdge;
    ctx.stroke();
    const cx = x + w / 2, cy = y + h / 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 10, y + 8, w - 20, h - 16);
    ctx.beginPath(); ctx.moveTo(cx, y + 8); ctx.lineTo(cx, y + h - 8); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI * 2); ctx.stroke();
    for (const p of match.players) {
      if (p.role === 'GK') continue;
      const rp = radarPoint(p.x, p.y, cx, cy, w - 20, h - 16);
      ctx.fillStyle = p.team.club.primary;
      ctx.beginPath(); ctx.arc(rp.x, rp.y, p.controlled ? 3.4 : 2.1, 0, Math.PI * 2); ctx.fill();
      // A faint outline keeps dark kits readable on the dark panel.
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
      if (p.controlled) { ctx.strokeStyle = '#f5c542'; ctx.lineWidth = 1.6; ctx.stroke(); }
    }
    const bp = radarPoint(match.ball.x, match.ball.y, cx, cy, w - 20, h - 16);
    ctx.fillStyle = '#0a0e14';
    ctx.beginPath(); ctx.arc(bp.x, bp.y, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(bp.x, bp.y, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };

  // ------------------------------------------------------- stamina and power ---
  HUD.drawPlayerMeters = function (ctx, match) {
    const p = match.controlled;
    if (!p || match.humanTeam == null) return;
    // Stacked just above the radar in the bottom-left corner.
    const x = 20, y = V.height - 116 - 40;
    const w = 148;
    ctx.save();
    // Stamina.
    U.roundRect(ctx, x, y, w, 10, 5);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fill();
    const st = p.stamina / FC.config.player.staminaMax;
    const stCol = st > 0.5 ? COL.good : st > 0.22 ? COL.accent : COL.danger;
    U.roundRect(ctx, x, y, Math.max(2, w * st), 10, 5);
    ctx.fillStyle = stCol;
    ctx.fill();
    U.text(ctx, 'STAMINA', x, y - 5, { font: '700 9px system-ui, sans-serif', fill: COL.hudDim });
    U.text(ctx, p.name.toUpperCase(), x + w, y - 5, { font: '700 9px system-ui, sans-serif', fill: COL.hudDim, align: 'right' });

    // Shot power meter while charging.
    if (match.charging || match.shotCharge > 0.01) {
      const py = y + 18;
      U.roundRect(ctx, x, py, w, 8, 4);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fill();
      const grad = ctx.createLinearGradient(x, 0, x + w, 0);
      grad.addColorStop(0, '#4fd08a');
      grad.addColorStop(0.6, '#f5c542');
      grad.addColorStop(1, '#e5544b');
      U.roundRect(ctx, x, py, Math.max(2, w * match.shotCharge), 8, 4);
      ctx.fillStyle = grad;
      ctx.fill();
      U.text(ctx, 'POWER', x, py - 4, { font: '700 9px system-ui, sans-serif', fill: COL.hudDim });
    }
    ctx.restore();
  };

  // ----------------------------------------------------------------- hints ---
  const HINTS = [
    'WASD / arrows  move     Shift  sprint',
    'J  pass / tackle     K  shoot / slide',
    'L  lob / through     Q  switch player',
    'V  camera     Esc  pause     M  mute',
    'Mouse aims: click shoots, right click passes',
  ];
  const HINT_FONT = '600 11px ui-monospace, Menlo, monospace';

  HUD.drawHints = function (ctx, match, alpha) {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = HINT_FONT;
    let textWidth = 0;
    for (const line of HINTS) textWidth = Math.max(textWidth, ctx.measureText(line).width);
    const w = Math.ceil(textWidth) + 28;
    const h = HINTS.length * 18 + 16;
    const x = V.width - w - 20, y = V.height - h - 20;
    U.roundRect(ctx, x, y, w, h, 7);
    ctx.fillStyle = 'rgba(8,12,18,0.66)';
    ctx.fill();
    ctx.strokeStyle = COL.hudEdge;
    ctx.stroke();
    HINTS.forEach((line, i) => {
      U.text(ctx, line, x + 14, y + 20 + i * 18, { font: HINT_FONT, fill: i === 0 ? COL.hudText : COL.hudDim });
    });
    ctx.restore();
  };

  // --------------------------------------------------------- restart prompt ---
  HUD.drawRestartPrompt = function (ctx, match) {
    if (match.state !== 'RESTART' || !match.restart) return;
    const r = match.restart;
    if (r.kind === 'penalty' || match.humanTeam !== r.team.side) return;
    const name = FC.RESTART_NAMES[r.kind] || 'Restart';
    U.text(ctx, name.toUpperCase() + ' - J takes it (aim with the mouse)', V.width / 2, 120, {
      font: '700 13px system-ui, sans-serif', fill: COL.hudText, align: 'center',
      stroke: 'rgba(0,0,0,0.7)', strokeWidth: 4,
    });
  };

  // --------------------------------------------------------------- go / banner ---
  HUD.drawGoalBanner = function (ctx, match, time) {
    if (match.state !== 'GOAL' || !match.goalScorer) return;
    const t = Math.min(1, match.stateTime / 0.45);
    const scale = U.easeOutBack(t);
    const team = match.teams[match.lastGoalTeam];
    const club = team.club;
    ctx.save();
    ctx.translate(V.width / 2, 192);
    ctx.scale(scale, scale);

    // A soft glow in the scoring club's colour behind the band.
    const glow = ctx.createRadialGradient(0, 0, 30, 0, 0, 380);
    glow.addColorStop(0, U.rgba(club.primary, 0.30));
    glow.addColorStop(1, U.rgba(club.primary, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(-380, -76, 760, 152);

    // The band, fading out at both ends.
    const grad = ctx.createLinearGradient(-350, 0, 350, 0);
    grad.addColorStop(0, 'rgba(6,10,16,0)');
    grad.addColorStop(0.2, 'rgba(6,10,16,0.88)');
    grad.addColorStop(0.8, 'rgba(6,10,16,0.88)');
    grad.addColorStop(1, 'rgba(6,10,16,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(-350, -44, 700, 96);

    // Club-coloured hairlines top and bottom.
    const line = ctx.createLinearGradient(-350, 0, 350, 0);
    line.addColorStop(0, U.rgba(club.primary, 0));
    line.addColorStop(0.5, U.rgba(club.primary, 0.95));
    line.addColorStop(1, U.rgba(club.primary, 0));
    ctx.fillStyle = line;
    ctx.fillRect(-350, -44, 700, 2.5);
    ctx.fillRect(-350, 49.5, 700, 2.5);

    // Club badge and name across the top.
    HUD.drawBadge(ctx, club, -104, -29, 24);
    U.text(ctx, club.name.toUpperCase(), -88, -28, {
      font: '800 13px system-ui, sans-serif', fill: 'rgba(255,255,255,0.82)', baseline: 'middle',
    });

    // GOAL! with a club-coloured drop behind the white lettering.
    U.text(ctx, 'GOAL!', 4, 5, {
      font: '900 58px system-ui, sans-serif', fill: U.rgba(club.primary, 0.85), align: 'center', baseline: 'middle',
    });
    U.text(ctx, 'GOAL!', 0, 0, {
      font: '900 58px system-ui, sans-serif', fill: '#ffffff', align: 'center', baseline: 'middle',
      stroke: 'rgba(0,0,0,0.45)', strokeWidth: 6,
    });

    // Scorer and minute in a dark pill with the club colour at its left edge.
    const name = (match.goalScorer.name || '') + (match.goalOwn ? '  (own goal)' : '');
    const minute = match.minuteLabel() + "'";
    ctx.font = '800 15px system-ui, sans-serif';
    const pillW = ctx.measureText(name).width + 92;
    U.roundRect(ctx, -pillW / 2, 25, pillW, 26, 13);
    ctx.fillStyle = 'rgba(8,12,18,0.92)';
    ctx.fill();
    ctx.save();
    U.roundRect(ctx, -pillW / 2, 25, pillW, 26, 13);
    ctx.clip();
    ctx.fillStyle = club.primary;
    ctx.fillRect(-pillW / 2, 25, 7, 26);
    ctx.restore();
    U.text(ctx, name, -pillW / 2 + 16, 38, { font: '800 15px system-ui, sans-serif', fill: '#ffffff', baseline: 'middle' });
    U.text(ctx, minute, pillW / 2 - 14, 38, { font: '900 15px system-ui, sans-serif', fill: COL.accent, align: 'right', baseline: 'middle' });
    ctx.restore();
  };

  HUD.drawCardBanner = function (ctx, match) {
    const b = match.cardBanner;
    if (!b || b.time <= 0) return;
    const cardCol = b.card === 'red' ? '#d33a3a' : '#f2c14e';
    const x = V.width / 2, y = 300;
    ctx.save();
    ctx.translate(x, y);
    const t = U.clamp((FC.config.match.kickoffDelay + 0.8 - b.time) / 0.3, 0, 1);
    ctx.globalAlpha = Math.min(1, t);
    ctx.fillStyle = cardCol;
    U.roundRect(ctx, -14, -20, 28, 40, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.stroke();
    U.text(ctx, b.player.name + ' - ' + (b.card === 'red' ? 'red card' : 'yellow card'), 24, 0, {
      font: '700 15px system-ui, sans-serif', fill: '#fff', baseline: 'middle', stroke: 'rgba(0,0,0,0.6)', strokeWidth: 4,
    });
    ctx.restore();
  };

  // ------------------------------------------------------------------ all ---
  // Scoreboard for a penalty shootout: both codes, the running score and a dot
  // for every attempt taken.
  HUD.drawShootout = function (ctx, match) {
    const so = match.shootout;
    if (!so) return;
    const w = 420, h = 74, x = V.width / 2 - w / 2, y = 16;
    ctx.save();
    U.roundRect(ctx, x, y, w, h, 9);
    ctx.fillStyle = 'rgba(8,12,18,0.88)';
    ctx.fill();
    ctx.strokeStyle = COL.hudEdge;
    ctx.stroke();
    ctx.fillStyle = COL.accent;
    ctx.fillRect(x + 16, y, w - 32, 2);
    U.text(ctx, 'PENALTY SHOOTOUT', V.width / 2, y + 13, { font: '800 10px system-ui, sans-serif', fill: COL.hudDim, align: 'center', baseline: 'middle' });
    const h0 = match.teams[0], h1 = match.teams[1];
    HUD.drawBadge(ctx, h0.club, x + 40, y + 40, 22);
    HUD.drawBadge(ctx, h1.club, x + w - 40, y + 40, 22);
    U.text(ctx, h0.club.code, x + 58, y + 40, { font: '800 13px system-ui, sans-serif', fill: '#fff', baseline: 'middle' });
    U.text(ctx, h1.club.code, x + w - 58, y + 40, { font: '800 13px system-ui, sans-serif', fill: '#fff', align: 'right', baseline: 'middle' });
    U.text(ctx, `${so.scores[0]}`, x + w / 2 - 26, y + 38, { font: '900 26px system-ui, sans-serif', fill: '#fff', align: 'center', baseline: 'middle' });
    U.text(ctx, '-', x + w / 2, y + 38, { font: '800 20px system-ui, sans-serif', fill: COL.hudDim, align: 'center', baseline: 'middle' });
    U.text(ctx, `${so.scores[1]}`, x + w / 2 + 26, y + 38, { font: '900 26px system-ui, sans-serif', fill: '#fff', align: 'center', baseline: 'middle' });
    for (let side = 0; side < 2; side++) {
      so.attempts[side].forEach((scored, i) => {
        const dx = x + w / 2 + (side === 0 ? -70 - i * 11 : 70 + i * 11);
        ctx.fillStyle = scored ? COL.good : COL.danger;
        ctx.beginPath(); ctx.arc(dx, y + 52, 3, 0, Math.PI * 2); ctx.fill();
      });
    }
    ctx.restore();
  };

  // ----------------------------------------------------------------- intro ---
  // The pre-match bumper: both clubs slide in with their badge, name, code and
  // formation, then the band lifts away.
  HUD.drawIntro = function (ctx, match) {
    if (match.state !== 'INTRO') return;
    const dur = FC.config.match.introSeconds;
    const t = U.clamp(match.stateTime / dur, 0, 1);
    const slide = U.easeOutCubic(Math.min(1, t / 0.32));
    const alpha = t > 0.82 ? U.clamp(1 - (t - 0.82) / 0.18, 0, 1) : 1;
    const home = match.teams[0], away = match.teams[1];
    const y0 = 262, bandH = 118, cy = y0 + 50;
    ctx.save();
    ctx.globalAlpha = alpha;

    // Band with a glow of each club's colour at its end.
    const band = ctx.createLinearGradient(0, 0, V.width, 0);
    band.addColorStop(0, U.rgba(home.club.primary, 0.5));
    band.addColorStop(0.3, 'rgba(6,10,16,0.82)');
    band.addColorStop(0.7, 'rgba(6,10,16,0.82)');
    band.addColorStop(1, U.rgba(away.club.primary, 0.5));
    ctx.fillStyle = band;
    ctx.fillRect(0, y0, V.width, bandH);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(0, y0, V.width, 1.5);
    ctx.fillRect(0, y0 + bandH - 1.5, V.width, 1.5);

    const side = (club, sx, dir, formation) => {
      const x = sx + (1 - slide) * dir * 180;
      HUD.drawBadge(ctx, club, x, cy - 4, 52);
      U.text(ctx, club.name.toUpperCase(), x + dir * 38, cy - 12, {
        font: '900 21px system-ui, sans-serif', fill: '#fff', align: dir > 0 ? 'left' : 'right',
        baseline: 'middle', stroke: 'rgba(0,0,0,0.5)', strokeWidth: 5,
      });
      U.text(ctx, club.code + '   ·   ' + formation, x + dir * 38, cy + 13, {
        font: '700 12px system-ui, sans-serif', fill: COL.accent, align: dir > 0 ? 'left' : 'right', baseline: 'middle',
      });
    };
    side(home.club, 250, 1, match.teams[0].formation);
    side(away.club, V.width - 250, -1, match.teams[1].formation);

    // Centre mark.
    const pulse = 1 + Math.sin(match.stateTime * 9) * 0.05;
    ctx.save();
    ctx.translate(V.width / 2, cy - 8);
    ctx.scale(pulse, pulse);
    U.text(ctx, 'VS', 0, 0, { font: '900 30px system-ui, sans-serif', fill: COL.accent, align: 'center', baseline: 'middle', stroke: 'rgba(0,0,0,0.55)', strokeWidth: 6 });
    ctx.restore();
    U.text(ctx, 'KICK OFF', V.width / 2, cy + 17, {
      font: '800 11px system-ui, sans-serif', fill: 'rgba(255,255,255,0.65)', align: 'center', baseline: 'middle',
    });
    ctx.restore();
  };

  HUD.draw = function (ctx, match, time, hintsAlpha) {
    if (match.shootout) HUD.drawShootout(ctx, match);
    else HUD.drawScoreboard(ctx, match);
    HUD.drawRadar(ctx, match);
    HUD.drawPlayerMeters(ctx, match);
    HUD.drawTicker(ctx, match, time);
    HUD.drawHints(ctx, match, hintsAlpha);
    HUD.drawRestartPrompt(ctx, match);
    HUD.drawGoalBanner(ctx, match, time);
    HUD.drawCardBanner(ctx, match);
    HUD.drawIntro(ctx, match);
  };

  FC.hud = HUD;
}(window.FC = window.FC || {}));
