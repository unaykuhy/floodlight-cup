// config.js - every tunable of Floodlight Cup: pitch, physics, camera, match, AI,
// controls, colours. Nothing else in the game hard-codes a number that a designer
// would want to change.

(function (FC) {
  'use strict';

  FC.config = {
    // Logical resolution. Everything is drawn at 1280x720 and scaled (letterboxed).
    view: { width: 1280, height: 720, aspect: 16 / 9 },

    // The pitch in metres, centred on the origin: x runs along the length,
    // y across the width, z is height above the grass.
    pitch: {
      length: 105,
      width: 68,
      goalWidth: 7.32,
      goalHeight: 2.44,
      goalDepth: 2.0,
      postRadius: 0.06,
      cornerArc: 1,
      centreCircle: 9.15,
      penaltyBoxDepth: 16.5,
      penaltyBoxWidth: 40.32,
      goalAreaDepth: 5.5,
      goalAreaWidth: 18.32,
      penaltySpot: 11,
      wallDistance: 9.15,
      border: 4.5,          // run-off grass beyond the touchlines
    },

    // Fixed-timestep simulation.
    sim: {
      hz: 120,
      dt: 1 / 120,
      maxFrameDelta: 0.25,   // a tab switch or a hitch never fast-forwards the match
      maxStepsPerFrame: 8,
    },

    // Adaptive render quality: when frames get slower than downMs the backing
    // store shrinks (to minRatio of the target at the lowest), and it grows back
    // under upMs. The floor is relative, so a 1080p window keeps more pixels.
    perf: {
      minRatio: 0.7,
      windowFrames: 90,
      downMs: 18.5,    // about 54 FPS: below a healthy 60 Hz frame (16.7 ms)
      upMs: 13.5,      // about 74 FPS
      downFactor: 0.85,
      upFactor: 1.08,
      hitchMs: 50,        // a single slow frame counts as at most this much
      probeSeconds: 20,   // try a higher resolution again this often
    },

    // Ball physics (SI units, metres and seconds).
    ball: {
      radius: 0.11,
      gravity: 9.81,
      restitution: 0.62,
      groundFriction: 0.72,  // per second velocity decay while rolling
      airDrag: 0.055,        // quadratic drag coefficient while flying
      magnus: 0.020,        // curl from spin
      spinDecay: 0.55,
      maxSpeed: 42,
      postRestitution: 0.7,
      netDrag: 7.0,
      shotSpeed: 24,
      shotLift: 0.16,        // fraction of shot speed that becomes lift at full power
      passSpeed: 17,
      lobSpeed: 13,
      lobLift: 0.62,
      dribbleReach: 1.15,
      controlRadius: 0.5,
    },

    // Player movement.
    player: {
      radius: 0.42,
      walkSpeed: 5.6,
      sprintSpeed: 8.4,
      accel: 26,
      decel: 34,
      turnRate: 11,         // radians per second at full speed
      staminaMax: 100,
      sprintDrain: 15,      // per second
      staminaRegen: 7,
      staminaRegenIdle: 16,
      sprintMin: 12,        // below this the player cannot sprint
      keeperSpeed: 6.4,
      keepRadius: 2.4,
      slideSpeed: 12,
      slideTime: 0.55,
      slideRecovery: 0.75,
      tackleRange: 1.6,
      kickCooldown: 0.28,
      dribbleTouchInterval: 0.22,
      contactPush: 0.55,
    },

    // Camera: metres per second, pixels per metre and the oblique squash.
    camera: {
      modes: [
        // Broadcast is the close follow camera you play in; Wide pulls back to
        // the whole pitch (both goals); Tactical goes high and flat to read shape.
        { name: 'Broadcast', oblique: 0.62, zoom: 14.5, zoomMin: 13, zoomMax: 17, lookAhead: 0.34, height: 1.0 },
        { name: 'Wide',      oblique: 0.52, zoom: 11.4, zoomMin: 11.4, zoomMax: 11.4, lookAhead: 0.1, height: 1.0 },
        { name: 'Tactical',  oblique: 0.86, zoom: 8.4, zoomMin: 7.6, zoomMax: 9.4, lookAhead: 0.28, height: 1.0 },
      ],
      smoothing: 4.0,
      zoomSmoothing: 2.2,
      shakeDecay: 5.5,
      margin: 4,
    },

    // Match rules and clock.
    match: {
      playersPerSide: 11,
      halfRealSeconds: 90,      // default real length of one half
      halfOptions: [60, 90, 180],
      clockMinutesPerHalf: 45,
      stoppageMax: 4,           // shown added minutes cap
      kickoffDelay: 1.6,
      goalCelebration: 3.4,
      restartDelay: 0.9,
      introSeconds: 2.6,
      halfTimeSeconds: 4.5,
      shootoutRounds: 5,
    },

    // AI difficulty: reaction times in seconds, error in metres/radians.
    // keeper scales how far the goalkeeper comes off his line and how far he
    // dives: 0.3 keeps Easy beatable, 1 is a full keeper, above that is sharper.
    ai: {
      levels: {
        Easy:   { reaction: 0.34, passError: 0.16, shotError: 0.20, pressAggro: 0.72, support: 0.8, keeper: 0.3 },
        Normal: { reaction: 0.20, passError: 0.09, shotError: 0.11, pressAggro: 1.0, support: 1.0, keeper: 1.0 },
        Hard:   { reaction: 0.11, passError: 0.045, shotError: 0.055, pressAggro: 1.22, support: 1.12, keeper: 1.12 },
      },
      pressRadius: 26,
      markRadius: 14,
      shootRange: 30,
      supportRun: 0.5,
      decisionInterval: 0.1,
      keeperReach: 10,
    },

    // Fouls and cards.
    referee: {
      slideFoulChance: 0.55,   // a slide that misses the ball and hits the man
      lateTackleWindow: 0.35,
      advantageTime: 1.4,
      yellowSeverity: 0.7,
      redSeverity: 0.98,
      cardSeconds: 2.4,
    },

    colours: {
      grass: ['#1f7a3a', '#1a6b33'],
      grassLight: ['#2a8c46', '#237d3d'],
      line: 'rgba(240,248,240,0.88)',
      night: '#070d10',
      stand: '#101820',
      crowd: ['#e8c463', '#d4574e', '#5aa0d8', '#e8e8e8', '#8a6cc9', '#e08a3c', '#3fa06a'],
      floodlight: 'rgba(255,250,225,0.16)',
      hudBg: 'rgba(8,12,18,0.82)',
      hudEdge: 'rgba(255,255,255,0.16)',
      hudText: '#f2f5f7',
      hudDim: 'rgba(242,245,247,0.62)',
      accent: '#f5c542',
      danger: '#e5544b',
      good: '#4fd08a',
    },

    ui: {
      hintSeconds: 6,
      fadeSeconds: 0.6,
      menuAttractSpeed: 2.0,
    },

    audio: {
      master: 0.8,
      sfx: 0.9,
      music: 0.45,
      crowd: 0.5,
    },
  };
}(window.FC = window.FC || {}));
