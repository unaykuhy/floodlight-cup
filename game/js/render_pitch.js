// render_pitch.js - the floodlit night stadium: sky, stands with an animated
// crowd, floodlight towers and light cones, the pre-rendered pitch with mowing
// stripes and crisp markings, advertising boards, corner flags, the goals with
// posts, crossbar and mesh nets, and the closing vignette.

(function (FC) {
  'use strict';

  const U = FC.util;
  const P = FC.config.pitch;
  const COL = FC.config.colours;
  const HALF_L = P.length / 2;
  const HALF_W = P.width / 2;

  const PR = {};
  let groundCanvas = null;
  let crowdCanvas = null;
  let sideCrowdCanvas = null;
  let crowdSeed = 12345;

  // ------------------------------------------------------------- ground ------
  function buildGround() {
    const scale = 8;                    // pixels per metre in the pre-render
    const margin = 9;
    const wM = P.length + margin * 2;
    const hM = P.width + margin * 2;
    const cv = document.createElement('canvas');
    cv.width = Math.round(wM * scale);
    cv.height = Math.round(hM * scale);
    const g = cv.getContext('2d');
    g.translate(cv.width / 2, cv.height / 2);
    g.scale(scale, scale);
    const rng = U.makeRng(4242);

    // Base grass.
    const grassGrad = g.createLinearGradient(0, -HALF_W - margin, 0, HALF_W + margin);
    grassGrad.addColorStop(0, '#17642e');
    grassGrad.addColorStop(0.5, '#1c7236');
    grassGrad.addColorStop(1, '#155a29');
    g.fillStyle = grassGrad;
    g.fillRect(-wM / 2, -hM / 2, wM, hM);

    // Mowing stripes across the length.
    const stripe = 5.25;
    for (let i = 0; i < 20; i++) {
      const x0 = -HALF_L + i * stripe;
      if (x0 > HALF_L) break;
      g.fillStyle = i % 2 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.075)';
      g.fillRect(x0, -hM / 2, Math.min(stripe, HALF_L - x0), hM);
    }

    // Worn goalmouths and centre.
    for (const side of [-1, 1]) {
      const grad = g.createRadialGradient(side * (HALF_L - 3), 0, 1, side * (HALF_L - 3), 0, 14);
      grad.addColorStop(0, 'rgba(120,96,48,0.35)');
      grad.addColorStop(1, 'rgba(120,96,48,0)');
      g.fillStyle = grad;
      g.fillRect(side * (HALF_L - 18), -14, 18 * side, 28);
    }
    const cg = g.createRadialGradient(0, 0, 1, 0, 0, 10);
    cg.addColorStop(0, 'rgba(255,255,255,0.05)');
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = cg;
    g.fillRect(-10, -10, 20, 20);

    // Fine grass speckle.
    for (let i = 0; i < 9000; i++) {
      const x = rng.range(-wM / 2, wM / 2);
      const y = rng.range(-hM / 2, hM / 2);
      g.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
      g.fillRect(x, y, rng.range(0.06, 0.22), rng.range(0.06, 0.18));
    }

    // Markings.
    g.strokeStyle = COL.line;
    g.fillStyle = COL.line;
    g.lineWidth = 0.12;
    g.lineCap = 'butt';

    const rect = (x, y, w, h) => g.strokeRect(x, y, w, h);
    // Boundary and halfway line.
    rect(-HALF_L, -HALF_W, P.length, P.width);
    g.beginPath(); g.moveTo(0, -HALF_W); g.lineTo(0, HALF_W); g.stroke();
    // Centre circle and spot.
    g.beginPath(); g.arc(0, 0, P.centreCircle, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(0, 0, 0.16, 0, Math.PI * 2); g.fill();

    for (const side of [-1, 1]) {
      // Penalty area, goal area, penalty spot and the arc outside the box.
      const px = side * HALF_L;
      rect(px - side * P.penaltyBoxDepth, -P.penaltyBoxWidth / 2, side * P.penaltyBoxDepth, P.penaltyBoxWidth);
      rect(px - side * P.goalAreaDepth, -P.goalAreaWidth / 2, side * P.goalAreaDepth, P.goalAreaWidth);
      const spotX = px - side * P.penaltySpot;
      g.beginPath(); g.arc(spotX, 0, 0.16, 0, Math.PI * 2); g.fill();
      const boxEdge = px - side * P.penaltyBoxDepth;
      const a = Math.acos(Math.min(1, P.penaltyBoxDepth - P.penaltySpot) / P.centreCircle);
      g.beginPath();
      if (side > 0) g.arc(spotX, 0, P.centreCircle, Math.PI - a, Math.PI + a);
      else g.arc(spotX, 0, P.centreCircle, -a, a);
      g.stroke();
      // Corner arcs.
      for (const ys of [-1, 1]) {
        g.beginPath();
        const start = side > 0 ? (ys > 0 ? Math.PI * 0.5 : Math.PI) : (ys > 0 ? 0 : Math.PI * 1.5);
        g.arc(px, ys * HALF_W, P.cornerArc, start, start + Math.PI / 2);
        g.stroke();
      }
    }
    return { canvas: cv, scale, wM, hM };
  }

  // ------------------------------------------------------------- crowd -------
  // Spectators as small silhouettes (shoulders + head) grouped in colour blocks,
  // with stair aisles, tier lips and the odd flag: it should read as a crowd of
  // people rather than noise when the stand is stretched across the screen.
  function buildCrowd(width, height, tiers, perspective) {
    const cv = document.createElement('canvas');
    cv.width = width; cv.height = height;
    const g = cv.getContext('2d');
    const rng = U.makeRng(crowdSeed + (tiers || 0) * 31);
    const grad = g.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#070d13');
    grad.addColorStop(0.5, '#101923');
    grad.addColorStop(1, '#080f15');
    g.fillStyle = grad;
    g.fillRect(0, 0, width, height);

    tiers = tiers || 3;
    const tierH = height / tiers;
    for (let tier = 0; tier < tiers; tier++) {
      const y0 = tier * tierH;
      let blockHue = Math.floor(rng() * COL.crowd.length);
      let y = y0 + 5;
      while (y < y0 + tierH - 6) {
        const depth = (y - y0) / tierH; // 0 at the back of the tier, 1 at its front
        // On the tall side texture, rows pack tighter and figures shrink with
        // distance, so the stand reads as receding instead of as wallpaper.
        const rowH = perspective ? 6 + depth * 7 : 11;
        const seatW = perspective ? 5.5 + depth * 3.5 : 8;
        const figW = perspective ? 3.4 + depth * 1.6 : 4.6;
        y += rowH;
        if (rng() < 0.07) continue; // an empty row now and then
        if (rng() < 0.25) blockHue = Math.floor(rng() * COL.crowd.length);
        for (let x = 0; x < width; x += seatW) {
          if (x % 176 < 8) continue; // stair aisles
          if (rng() < 0.13) continue; // empty seats
          const block = Math.floor(x / 128);
          const hue = (blockHue + block + (rng() < 0.07 ? 1 : 0)) % COL.crowd.length;
          g.fillStyle = U.rgba(COL.crowd[hue], 0.3 + depth * 0.45 + rng() * 0.18);
          const jx = x + rng.range(-0.6, 0.6);
          g.fillRect(jx, y, figW, figW * 0.9); // shoulders
          g.beginPath();
          g.arc(jx + figW / 2, y - figW * 0.28, figW * 0.33, 0, Math.PI * 2); // head
          g.fill();
        }
      }
      // A handful of fans hold up flags and scarves.
      for (let f = 0; f < width / 200; f++) {
        const fx = rng() * width;
        const fy = y0 + 10 + rng() * (tierH - 22);
        g.fillStyle = U.rgba(COL.crowd[Math.floor(rng() * COL.crowd.length)], 0.8);
        g.beginPath();
        g.moveTo(fx, fy); g.lineTo(fx + 10, fy + 2.5); g.lineTo(fx, fy + 5);
        g.closePath();
        g.fill();
        g.fillStyle = 'rgba(225,228,232,0.45)';
        g.fillRect(fx - 0.7, fy - 4, 1.4, 9);
      }
      // Front lip of each tier catches the floodlights.
      g.fillStyle = 'rgba(170,185,205,0.10)';
      g.fillRect(0, y0 + tierH - 4, width, 2);
      g.fillStyle = 'rgba(0,0,0,0.6)';
      g.fillRect(0, y0 + tierH - 2, width, 3);
    }
    return cv;
  }

  // A cheap deterministic hash for scattering camera flashes.
  function hash01(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  }

  // Camera flashes twinkling in a stand, drawn over the crowd texture.
  function drawCameraFlashes(ctx, x, y, w, h, time, salt) {
    for (let i = 0; i < 3; i++) {
      const period = 1.7 + i * 0.9;
      const t = time + i * 0.77 + salt;
      const phase = t % period;
      if (phase > 0.22) continue;
      const k = Math.floor(t / period) + i * 100 + salt;
      const fx = x + hash01(k) * w;
      const fy = y + (0.15 + hash01(k + 0.5) * 0.7) * h;
      const a = Math.sin((phase / 0.22) * Math.PI);
      ctx.fillStyle = `rgba(255,252,235,${0.14 * a})`;
      ctx.beginPath(); ctx.arc(fx, fy, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(255,255,245,${0.9 * a})`;
      ctx.beginPath(); ctx.arc(fx, fy, 2.1, 0, Math.PI * 2); ctx.fill();
    }
  }

  PR.init = function () {
    groundCanvas = buildGround();
    crowdCanvas = buildCrowd(1600, 132);
    // A tall texture for the stands behind the goal lines, which can fill the
    // whole screen height when the camera pushes in: tiling the short one would
    // show its seams.
    sideCrowdCanvas = buildCrowd(1024, 720, 7, true);
  };

  // ------------------------------------------------------------- stadium -----
  // Stands and sky in screen space, anchored to the projected pitch rectangle.
  PR.drawStadium = function (ctx, cam, time) {
    const V = FC.config.view;
    const tl = cam.worldToScreen(-HALF_L, -HALF_W);
    const br = cam.worldToScreen(HALF_L, HALF_W);
    const left = tl.x, right = br.x, top = tl.y, bottom = br.y;

    // Night sky above everything.
    const sky = ctx.createLinearGradient(0, 0, 0, V.height);
    sky.addColorStop(0, '#04070d');
    sky.addColorStop(0.55, '#081018');
    sky.addColorStop(1, '#0a1117');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, V.width, V.height);

    // Distant city glow.
    const glow = ctx.createRadialGradient(V.width / 2, top - 60, 20, V.width / 2, top - 60, V.width * 0.7);
    glow.addColorStop(0, 'rgba(60,90,120,0.20)');
    glow.addColorStop(1, 'rgba(60,90,120,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, V.width, top + 40);

    const standH = Math.max(64, Math.min(210, top * 0.9));
    const sideStandW = Math.max(40, Math.min(160, left * 0.7));

    // --- top stand (behind the far touchline) ---
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(left - sideStandW, top - standH);
    ctx.lineTo(right + sideStandW, top - standH);
    ctx.lineTo(right + 6, top + 4);
    ctx.lineTo(left - 6, top + 4);
    ctx.closePath();
    ctx.clip();
    if (crowdCanvas) ctx.drawImage(crowdCanvas, left - sideStandW, top - standH, (right - left) + sideStandW * 2, standH);
    // Warm floodlit wash over the crowd.
    const wash = ctx.createLinearGradient(0, top - standH, 0, top);
    wash.addColorStop(0, 'rgba(120,140,170,0.10)');
    wash.addColorStop(0.6, 'rgba(200,210,220,0.14)');
    wash.addColorStop(1, 'rgba(0,0,0,0.25)');
    ctx.fillStyle = wash;
    ctx.fillRect(left - sideStandW, top - standH, (right - left) + sideStandW * 2, standH);
    drawCameraFlashes(ctx, left - sideStandW, top - standH, (right - left) + sideStandW * 2, standH, time, 1);
    // Tier lip: a dark walkway with a lit edge splits the stand into two decks.
    const tierY = top - standH * 0.55;
    ctx.fillStyle = 'rgba(4,7,11,0.55)';
    ctx.fillRect(left - sideStandW, tierY, (right - left) + sideStandW * 2, 6);
    ctx.fillStyle = 'rgba(190,200,210,0.16)';
    ctx.fillRect(left - sideStandW, tierY, (right - left) + sideStandW * 2, 1);
    // Front railing along the touchline edge.
    ctx.fillStyle = 'rgba(8,11,15,0.9)';
    ctx.fillRect(left - sideStandW, top - 2, (right - left) + sideStandW * 2, 4);
    ctx.fillStyle = 'rgba(200,210,220,0.4)';
    ctx.fillRect(left - sideStandW, top - 2, (right - left) + sideStandW * 2, 1);
    // Roof shadow.
    const roof = ctx.createLinearGradient(0, top - standH, 0, top - standH + 26);
    roof.addColorStop(0, 'rgba(0,0,0,0.85)');
    roof.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = roof;
    ctx.fillRect(left - sideStandW, top - standH, (right - left) + sideStandW * 2, 26);
    ctx.restore();
    // Roof edge and floodlight line.
    ctx.fillStyle = '#05090d';
    ctx.fillRect(left - sideStandW, top - standH - 8, (right - left) + sideStandW * 2, 10);
    ctx.fillStyle = 'rgba(255,250,220,0.35)';
    ctx.fillRect(left - sideStandW, top - standH - 8, (right - left) + sideStandW * 2, 2);

    // --- bottom stand (nearest touchline), clipped to the lower band ---
    const bottomH = Math.max(60, Math.min(170, (V.height - bottom) * 0.9));
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(left - sideStandW, bottom - 2);
    ctx.lineTo(right + sideStandW, bottom - 2);
    ctx.lineTo(right + sideStandW, bottom + bottomH);
    ctx.lineTo(left - sideStandW, bottom + bottomH);
    ctx.closePath();
    ctx.clip();
    if (crowdCanvas) ctx.drawImage(crowdCanvas, left - sideStandW, bottom - 2, (right - left) + sideStandW * 2, bottomH);
    drawCameraFlashes(ctx, left - sideStandW, bottom, (right - left) + sideStandW * 2, bottomH * 0.7, time, 7);
    const nearShadow = ctx.createLinearGradient(0, bottom, 0, bottom + bottomH);
    nearShadow.addColorStop(0, 'rgba(0,0,0,0.15)');
    nearShadow.addColorStop(0.4, 'rgba(0,0,0,0.55)');
    nearShadow.addColorStop(1, 'rgba(0,0,0,0.9)');
    ctx.fillStyle = nearShadow;
    ctx.fillRect(left - sideStandW, bottom, (right - left) + sideStandW * 2, bottomH);
    ctx.fillStyle = 'rgba(200,210,220,0.22)';
    ctx.fillRect(left - sideStandW, bottom, (right - left) + sideStandW * 2, 1);
    ctx.restore();

    // --- side stands ---
    // These sit behind the goal lines. They reach the screen edge however far
    // the camera has pushed in, and their crowd texture tiles at its own size
    // (a stretched copy would smear when the stand is taller than the screen).
    for (const side of [-1, 1]) {
      const edgeX = side < 0 ? left : right;
      const room = side < 0 ? edgeX + 60 : V.width - edgeX + 60;
      const sw = U.clamp(room, 0, 900);
      if (sw <= 1) continue;
      const sx = side < 0 ? edgeX - sw : edgeX;
      const sy = top - standH * 0.5;
      const sh = (bottom - top) + standH * 0.5 + bottomH * 0.6;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(edgeX + side * 2, top);
      ctx.lineTo(edgeX + side * sw, top - standH * 0.5);
      ctx.lineTo(edgeX + side * sw, bottom + bottomH * 0.6);
      ctx.lineTo(edgeX + side * 2, bottom);
      ctx.closePath();
      ctx.clip();
      ctx.fillStyle = '#0a1118';
      ctx.fillRect(sx, sy, sw, sh);
      if (sideCrowdCanvas) {
        ctx.fillStyle = ctx.createPattern(sideCrowdCanvas, 'repeat');
        ctx.fillRect(sx, sy, sw, sh);
      }
      const sideShade = ctx.createLinearGradient(edgeX, 0, sx + sw, 0);
      sideShade.addColorStop(0, 'rgba(0,0,0,0.35)');
      sideShade.addColorStop(1, 'rgba(0,0,0,0.7)');
      ctx.fillStyle = sideShade;
      ctx.fillRect(sx, sy, sw, sh);
      // Tier lip and the railing along the goal-line edge.
      ctx.fillStyle = 'rgba(4,7,11,0.5)';
      ctx.fillRect(sx, sy + sh * 0.45, sw, 5);
      ctx.fillStyle = 'rgba(190,200,210,0.14)';
      ctx.fillRect(sx, sy + sh * 0.45, sw, 1);
      ctx.fillStyle = 'rgba(200,210,220,0.3)';
      ctx.fillRect(edgeX + side * 2, sy, 1, sh);
      ctx.restore();
      // Roof line.
      ctx.fillStyle = '#05090d';
      ctx.fillRect(sx, top - standH * 0.5 - 6, sw, 8);
    }

    // Floodlight towers at the four corners.
    PR.drawFloodlights(ctx, left - sideStandW * 0.5, top - standH - 10, time);
    PR.drawFloodlights(ctx, right + sideStandW * 0.5, top - standH - 10, time);
  };

  // Advertising boards along both touchlines, drawn after the pitch.
  PR.drawBoards = function (ctx, cam, time) {
    const tl = cam.worldToScreen(-HALF_L, -HALF_W);
    const br = cam.worldToScreen(HALF_L, HALF_W);
    const runoff = 4 * cam.zoom * cam.oblique + 2;
    PR.drawAdBoards(ctx, tl.x, br.x, tl.y - runoff, br.y + runoff, time);
  };

  PR.drawAdBoards = function (ctx, left, right, top, bottom, time) {
    const boards = [
      ['VALLEY TYRES', '#c8303e'], ['SOLMAR AIR', '#3fa8d8'], ['IRONWOOD BANK', '#1d5c45'],
      ['HARBOUR GRILL', '#1f4e9e'], ['EMBERS ENERGY', '#e05a2b'], ['PINECREST COFFEE', '#f2a33c'],
      ['COPPER BAY WIRE', '#0f8a86'], ['RAVENSWOOD RADIO', '#5b3a8e'],
    ];
    const boardH = 16;
    for (const row of [{ y: bottom + 5, dir: 1 }, { y: top - boardH - 5, dir: -1 }]) {
      const y = row.y;
      const scroll = (time * 14 * row.dir) % 220;
      ctx.save();
      ctx.beginPath();
      ctx.rect(left - 60, y, (right - left) + 120, boardH);
      ctx.clip();
      ctx.fillStyle = '#0b0f14';
      ctx.fillRect(left - 60, y, (right - left) + 120, boardH);
      let x = left - 60 - scroll;
      let i = 0;
      while (x < right + 70) {
        const [label, col] = boards[i % boards.length];
        const w = 210;
        ctx.fillStyle = col;
        ctx.fillRect(x, y + 2, w - 6, boardH - 4);
        const shine = ctx.createLinearGradient(0, y, 0, y + boardH);
        shine.addColorStop(0, 'rgba(255,255,255,0.25)');
        shine.addColorStop(0.5, 'rgba(255,255,255,0)');
        shine.addColorStop(1, 'rgba(0,0,0,0.25)');
        ctx.fillStyle = shine;
        ctx.fillRect(x, y + 2, w - 6, boardH - 4);
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.font = '700 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x + w / 2 - 3, y + boardH / 2 + 1);
        x += w;
        i++;
      }
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(left - 60, row.dir > 0 ? y - 1 : y + boardH, (right - left) + 120, 1);
    }
  };

  PR.drawFloodlights = function (ctx, x, y, time) {
    const towerH = Math.max(40, y * 0.55);
    ctx.save();
    // Pole.
    ctx.strokeStyle = '#1b232c';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, y + 30);
    ctx.lineTo(x, y - towerH);
    ctx.stroke();
    // Lamp rig.
    const rigW = 62, rigH = 18;
    const ry = y - towerH - rigH;
    ctx.fillStyle = '#111820';
    U.roundRect(ctx, x - rigW / 2, ry, rigW, rigH, 3);
    ctx.fill();
    // Lamps.
    const flicker = 0.85 + Math.sin(time * 3.1 + x) * 0.05;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 6; c++) {
        const lx = x - rigW / 2 + 7 + c * 9.6;
        const ly = ry + 5 + r * 8;
        const lg = ctx.createRadialGradient(lx, ly, 0, lx, ly, 7);
        lg.addColorStop(0, `rgba(255,252,230,${flicker})`);
        lg.addColorStop(1, 'rgba(255,252,230,0)');
        ctx.fillStyle = lg;
        ctx.fillRect(lx - 7, ly - 7, 14, 14);
        ctx.fillStyle = '#fffbea';
        ctx.fillRect(lx - 1.6, ly - 1.6, 3.2, 3.2);
      }
    }
    // Halo.
    const halo = ctx.createRadialGradient(x, ry + rigH / 2, 2, x, ry + rigH / 2, 120);
    halo.addColorStop(0, 'rgba(255,250,220,0.22)');
    halo.addColorStop(1, 'rgba(255,250,220,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(x - 120, ry + rigH / 2 - 120, 240, 240);
    ctx.restore();
  };

  // Light cones and vignette drawn after the pitch.
  PR.drawAtmosphere = function (ctx, cam, time) {
    const V = FC.config.view;
    const tl = cam.worldToScreen(-HALF_L, -HALF_W);
    const br = cam.worldToScreen(HALF_L, HALF_W);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Four floodlight beams falling from the top of the frame onto the grass.
    // A vertical gradient keeps the beam faint where it meets the pitch and
    // brightest at its source, the way a lit haze reads at night.
    const beamTop = tl.y - Math.max(40, tl.y * 0.15);
    const beamBottom = br.y + 120;
    const xs = [tl.x + (br.x - tl.x) * 0.08, tl.x + (br.x - tl.x) * 0.38, tl.x + (br.x - tl.x) * 0.62, tl.x + (br.x - tl.x) * 0.92];
    for (let i = 0; i < xs.length; i++) {
      const sx = xs[i];
      const sway = Math.sin(time * 0.4 + i * 1.7) * 6;
      const g = ctx.createLinearGradient(0, beamTop, 0, beamBottom);
      g.addColorStop(0, 'rgba(255,250,225,0.13)');
      g.addColorStop(0.45, 'rgba(255,250,225,0.05)');
      g.addColorStop(1, 'rgba(255,250,225,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(sx - 26 + sway, beamTop);
      ctx.lineTo(sx + 26 + sway, beamTop);
      ctx.lineTo(sx + 210, beamBottom);
      ctx.lineTo(sx - 210, beamBottom);
      ctx.closePath();
      ctx.fill();
    }

    // A warm pool where the beams meet the middle of the pitch.
    const pool = ctx.createRadialGradient(V.width / 2, (tl.y + br.y) / 2, 40, V.width / 2, (tl.y + br.y) / 2, V.width * 0.62);
    pool.addColorStop(0, 'rgba(255,248,220,0.07)');
    pool.addColorStop(1, 'rgba(255,248,220,0)');
    ctx.fillStyle = pool;
    ctx.fillRect(tl.x - 200, tl.y - 100, (br.x - tl.x) + 400, (br.y - tl.y) + 200);
    ctx.restore();

    // Vignette.
    const vig = ctx.createRadialGradient(V.width / 2, V.height / 2, V.height * 0.42, V.width / 2, V.height / 2, V.height * 0.95);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, V.width, V.height);
  };

  // ------------------------------------------------------------- pitch ------
  PR.drawGround = function (ctx, cam) {
    if (!groundCanvas) return;
    ctx.save();
    cam.applyGround(ctx);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(groundCanvas.canvas, -groundCanvas.wM / 2, -groundCanvas.hM / 2, groundCanvas.wM, groundCanvas.hM);
    ctx.restore();
  };

  // Corner flags, drawn in world space with height.
  PR.drawFlags = function (ctx, cam, time) {
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const base = cam.worldToScreen(sx * HALF_L, sy * HALF_W, 0);
        const top = cam.worldToScreen(sx * HALF_L, sy * HALF_W, 1.5);
        ctx.strokeStyle = '#e8e8e8';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
        const wave = Math.sin(time * 4 + sx + sy) * 3;
        ctx.fillStyle = sx * sy > 0 ? '#f2c14e' : '#e5544b';
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.lineTo(top.x + (sx > 0 ? -16 : 16) + wave, top.y + 4);
        ctx.lineTo(top.x, top.y + 10);
        ctx.closePath();
        ctx.fill();
      }
    }
  };

  // ------------------------------------------------------------- goals ------
  // Draws one goal's frame and net. `front` draws over the actors.
  PR.drawGoal = function (ctx, cam, side, front) {
    const gx = side * HALF_L;
    const hw = P.goalWidth / 2;
    const h = P.goalHeight;
    const depth = P.goalDepth;
    const backX = side * (HALF_L + depth);

    const near = cam.worldToScreen(gx, 0).y;
    if (!front) return;

    // Net mesh: back plane plus side panels, drawn faintly over a shaded back.
    const backTL = cam.worldToScreen(backX, -hw, h);
    const backBR = cam.worldToScreen(backX, hw, 0);
    const netShade = ctx.createLinearGradient(0, backTL.y, 0, backBR.y);
    netShade.addColorStop(0, 'rgba(20,30,26,0.35)');
    netShade.addColorStop(1, 'rgba(30,44,36,0.55)');
    ctx.fillStyle = netShade;
    ctx.fillRect(Math.min(backTL.x, backBR.x), backTL.y, Math.abs(backBR.x - backTL.x) + 2, Math.abs(backBR.y - backTL.y));
    ctx.save();
    ctx.strokeStyle = 'rgba(235,242,238,0.30)';
    ctx.lineWidth = 1;
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = -hw + t * hw * 2;
      const a = cam.worldToScreen(gx, y, 0);
      const b = cam.worldToScreen(gx, y, h);
      const c = cam.worldToScreen(backX, y, 0);
      const d = cam.worldToScreen(backX, y, h);
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(d.x, d.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke();
    }
    for (let j = 0; j <= 6; j++) {
      const t = j / 6;
      const z = t * h;
      const back = cam.worldToScreen(backX, 0, z);
      ctx.beginPath();
      const l = cam.worldToScreen(gx, -hw, z), r = cam.worldToScreen(gx, hw, z);
      const lb = cam.worldToScreen(backX, -hw, z), rb = cam.worldToScreen(backX, hw, z);
      ctx.moveTo(l.x, l.y); ctx.lineTo(r.x, r.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(lb.x, lb.y); ctx.lineTo(rb.x, rb.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(lb.x, lb.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(r.x, r.y); ctx.lineTo(rb.x, rb.y); ctx.stroke();
    }
    // Side netting.
    for (const ys of [-1, 1]) {
      for (let j = 0; j <= 4; j++) {
        const z = (j / 4) * h;
        const a = cam.worldToScreen(gx, ys * hw, z);
        const b = cam.worldToScreen(backX, ys * hw, z);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      for (let j = 0; j <= 4; j++) {
        const t = j / 4;
        const a = cam.worldToScreen(gx + (backX - gx) * t, ys * hw, 0);
        const b = cam.worldToScreen(gx + (backX - gx) * t, ys * hw, h);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
    ctx.restore();

    // Posts and crossbar, thick white.
    const l0 = cam.worldToScreen(gx, -hw, 0), l1 = cam.worldToScreen(gx, -hw, h);
    const r0 = cam.worldToScreen(gx, hw, 0), r1 = cam.worldToScreen(gx, hw, h);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#f4f6f4';
    ctx.lineWidth = Math.max(3, 0.16 * cam.zoom);
    ctx.beginPath(); ctx.moveTo(l0.x, l0.y); ctx.lineTo(l1.x, l1.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(r0.x, r0.y); ctx.lineTo(r1.x, r1.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(l1.x, l1.y); ctx.lineTo(r1.x, r1.y); ctx.stroke();
    // A shadow-side tint on the posts.
    ctx.strokeStyle = 'rgba(120,140,150,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(l0.x, l0.y); ctx.lineTo(l1.x, l1.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(r0.x, r0.y); ctx.lineTo(r1.x, r1.y); ctx.stroke();
  };

  FC.renderPitch = PR;
}(window.FC = window.FC || {}));
