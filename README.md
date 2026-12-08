# floodlight-cup

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/unaykuhy/floodlight-cup/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/unaykuhy/floodlight-cup/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

FLOODLIGHT CUP is an 11-a-side night-match arcade soccer game in plain JavaScript on an oblique 2.5D canvas: eight fictional clubs, procedural stadium art, synthesized audio, a referee who gives fouls and cards, penalties and a shootout, and a full broadcast presentation from kickoff to full time.

## Run it

```sh
node serve.ts   # then open http://localhost:8080
```

`game/index.html` also opens directly in desktop Chrome from `file://`: no build step, no modules, no network requests. Keyboard and mouse only.

To build the hand-in dossier: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | Move |
| Shift | Sprint (drains stamina) |
| J | Pass (defending: press / tackle) |
| K | Shoot, hold to charge (defending: slide tackle) |
| L | Lob / through ball |
| Q / Tab | Switch player |
| Esc / P | Pause |
| M | Mute |
| V | Camera: broadcast / wide / tactical |
| Mouse | Aim; left click shoots, right click passes |

## What is in the game

- Eleven a side with 4-4-2, 4-3-3 and 3-5-2 formations that shift with the ball, pressing, marking and support runs, and Easy / Normal / Hard AI.
- A full match: intro, kickoff, live play, goal celebrations with a replay, throw-ins, goal kicks, corners, free kicks, penalties, half time, stoppage time and full time.
- Fouls, yellow and red cards, a defensive wall for free kicks, aimable penalties, and an optional penalty shootout when a match is level (also a quick-play shootout from the main menu).
- 3D ball flight (gravity, bounce, drag, spin), posts and nets, headers, volleys, keepers who dive and parry.
- A broadcast HUD: scoreboard with badges, clock and half, possession bar, event ticker, radar, stamina and shot power.
- A floodlit stadium drawn entirely on canvas: mowing stripes, animated crowd, advertising boards, light cones and shadows.
- Menus for match setup, settings (volumes, camera, full or reduced motion), pause, how to play and the full-time stats card with Man of the Match.
- A cup mode: an eight-club knockout bracket where you play your own fixtures and the rest are quick-simulated, ending in a trophy screen.

## Structure

```
main.ts              hand-in program: writes the dossier from game/ and screenshots/
serve.ts             small static server for development
game/index.html      the canvas page, classic scripts in dependency order
game/js/config.js    every tunable: pitch, physics, camera, match, colours, AI levels
game/js/util.js      maths, vectors, seeded RNG, easing, text helpers
game/js/teams_data.js  the eight fictional clubs, kits, badges and squads
game/js/team.js      a playing side: players, formation anchors, direction, stats
game/js/input.js     keyboard and mouse state with edge detection
game/js/pitch.js     pitch geometry, goals, out-of-play and restart helpers
game/js/ball.js      3D ball physics: gravity, bounce, drag, spin, posts, net
game/js/player.js    movement, stamina, dribbling, slides, dives, collisions
game/js/ai.js        the computer's brain: shape, pressing, on-ball choices, keeper
game/js/referee.js   foul detection, cards, free kicks and penalties
game/js/match.js     the match state machine, rules, clock, stats and events
game/js/camera.js    follow camera with look-ahead, zoom and world-to-screen
game/js/replay.js    ring buffer and playback for goal replays
game/js/cup.js      the eight-club knockout bracket: player fixture, quick-sim, trophy
game/js/render_pitch.js  stadium, stands, crowd, floodlights, pre-rendered pitch
game/js/render_actors.js players, ball, shadows, highlights, particles
game/js/hud.js       broadcast scoreboard, possession, ticker, radar, meters
game/js/ui.js        menus: main, setup, settings, pause, half time, full time
game/js/audio.js     WebAudio synthesis: kicks, whistle, crowd, horn, music
game/js/selftest.js  AI-vs-AI soak test (?selftest=1 or window.__fc.soak())
game/js/main.js      boot, fixed-timestep loop, wiring and debug hooks
```

## How the screenshots were made

Each one is a real render of the game's own code in headless Chrome at 1280x720, taken
from the deterministic scenes the game builds for `?shot=play`, `?shot=goal`,
`?shot=fulltime` and `?shot=menu` (see `shots.json`), then converted to JPEG.

## Limitations

- Arcade rules: no offside, and fouls are judged by the referee's own heuristics.
- Single-machine play only: you against the AI, on one keyboard and mouse.
- Everything is drawn and synthesized at run time; there are no recorded assets.

---

<sub>Entered on [make.fun](https://make.fun/?ref=t2y6a768&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
