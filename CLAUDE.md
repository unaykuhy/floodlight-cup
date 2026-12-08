# FLOODLIGHT CUP - build notes

Entry for make.fun bounty `best-soccer-game-20261207-1600` ("Make the best soccer game").
Deadline 2026-12-08 16:00 UTC; nothing may be submitted after 15:30 UTC.

## HOW I WORK
- One agent session, no subagents, no parallel sessions: every line is written in this session.
- `date -u` at the start of every phase; commit and push after every phase and every working milestone.
- Kit: use the current kit, re-downloaded on 2026-12-08 10:55 UTC to
  `~/workspace/makefun/floodlight-kit159/best-soccer-game-20261207-1600-kit` (the CLI reported the site at
  level 159; the pre-unpacked copy is level 152 and its CLI warns it is older).
  `vendor/makefun-game.ts` is the kit's copy, unchanged (sha256 dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129,
  identical in the current kit).
- Human-only steps go to `~/workspace/makefun/floodlight-cup-human-steps.md` and into the output; work continues meanwhile.
- Progress log for the orchestrator: `~/workspace/makefun/floodlight-cup-status.md` after each phase.

## HOW IT IS JUDGED
An AI judge compares two games at a time from 3-4 screenshots and a short source outline; entries rank by
how often they win. Criteria, in order: (1) a complete soccer game shown in the screenshots (pitch, two goals,
two teams, ball, scoreboard, clock, a match that can end), (2) fun and depth, (3) feel and polish, (4) look and
originality, (5) structure (files with one clear job, named for what they do). The top 10 games are playable
on makefun.gg, so it must really play well.

## HARD RULES
- Original name, art, sounds, team names, badges. No real clubs, players, leagues, sponsors.
- Offline in desktop Chrome from `game/index.html` and from `file://`: no ES modules, no import maps, no fetch/XHR
  of local files, no network requests at all. Classic `<script src>` on one global namespace `window.FC`.
- Plain JavaScript, no frameworks/bundlers/npm runtime deps in `game/`. All art procedural on canvas, all audio
  WebAudio synthesis, no binary assets.
- Keyboard + mouse, 60 FPS, zero console errors. Logical 1280x720 scaled by devicePixelRatio, letterboxed 16:9.
- Audio starts after the first user input.

## PLANNED LAYOUT
```
main.ts, serve.ts, shots.json, README.md, LICENSE, CLAUDE.md, .makefun/owner.json
vendor/makefun-game.ts            the kit's dossier library, unchanged
game/index.html                  canvas page, classic scripts in dependency order
game/js/config.js                every tunable: pitch, physics, camera, match, colours, AI levels
game/js/util.js                  vec2 math, seeded RNG, easing, angle helpers, formatting
game/js/teams_data.js            8 fictional clubs: kits, badges, codes, invented squads
game/js/input.js                 keyboard + mouse state, bindings, edge detection
game/js/pitch.js                 pitch geometry, goals, out-of-play and restart helpers
game/js/ball.js                  3D ball: gravity, bounce, drag, spin, posts, goal line
game/js/player.js                movement, stamina, facing, dribble touches, kick animation state
game/js/team.js                  squad, formation anchors, kit colours, per-team stats
game/js/ai.js                    off-ball positioning, pressing, on-ball choice scoring, goalkeeper
game/js/referee.js               fouls, cards, free kicks, penalties
game/js/match.js                 state machine, clock, score, restarts, stats, events, shootout
game/js/camera.js                follow camera, zoom, modes, world<->screen projection
game/js/replay.js                ring buffer and replay playback
game/js/cup.js                   eight-club knockout bracket: player fixture, quick-sim, trophy
game/js/render_pitch.js          stadium, stands, crowd, floodlights, pitch pre-render
game/js/render_actors.js         players, ball, shadows, controlled-player ring, particles
game/js/hud.js                   broadcast scoreboard, possession, ticker, radar, stamina/power
game/js/ui.js                    menus: main, setup, settings, pause, half-time, full time, shootout
game/js/audio.js                 WebAudio synthesis: kicks, whistle, crowd, horn, music
game/js/selftest.js              soak test (?selftest=1 / window.__fc.soak())
game/js/main.js                  boot, fixed-timestep loop, wiring, debug hooks
screenshots/                     4 real renders of the game, first by name the cover
```

## CHECKLIST
### PHASE 0 - RECON AND SETUP
- [x] Read skill.md's workflow and the competition requirements endpoint (deliverables, gate, judge, quota, submission).
- [x] Read RULES.txt, kit.json, competition.yaml and vendor/makefun-game.ts; kit hashes verified against kit.json.
- [x] Node >= 22.18 (v24.22.1) and a desktop browser (Chrome 158 at /opt/meta-chromium/chrome; the headless shell cache has chromium builds).
- [x] Account already connected (credentials stored; `status` answers as @unay with the wallet); no approval link needed.
- [x] Repository created on GitHub as unaykuhy/floodlight-cup (public, MIT, after the bounty opened) and first commit pushed.
- [x] Note: RULES.txt's GitHub-repository path is followed (copy the starter layout in; `init` is the source-bundle path, so it is not run here).
- [x] CLAUDE.md in the repo; `bundle --dry-run` finds this session after the first commits.

### PHASE 1 - CORE GAMEPLAY
- [x] Loop: fixed 120 Hz sim, interpolated render, clamped delta, auto-pause on blur, seeded RNG (?seed=N).
- [x] Oblique 2.5D camera (broadcast / wide / tactical on V), follow with look-ahead, smoothing, speed zoom.
- [x] Pitch + stadium, ball with 3D physics (gravity, bounce, drag, spin, posts, net), out-of-play detection.
- [x] Players: acceleration, turn limit, sprint + stamina, collisions, dribble touches, first touch, loose balls.
- [x] Actions: ground pass, lob/through, charged shot, standing tackle, slide tackle, headers/volleys, goalkeeper.
- [x] Controls: WASD/arrows, Shift, J pass/tackle, K shoot/slide (hold to charge), L lob, Q/Tab switch, Esc pause, M mute, V camera, mouse aim/click.
- [x] AI: formations (4-4-2, 4-3-3, 3-5-2) shifting with the ball, roles, press, on-ball scoring, support, marking, Easy/Normal/Hard.
- [x] Debug hooks: ?seed=N&sim=1&speed=K, window.__fc (state, startMatch, skipTo, forceScenario, step).
- [x] Acceptance: full match vs AI playable from file://, AI-vs-AI finishes with sim=1, console clean.

### PHASE 2 - A COMPLETE MATCH
- [x] State machine: menu -> intro -> kickoff -> play -> goal -> restarts -> half-time -> second half -> stoppage -> full time -> result -> rematch.
- [x] Clock: accelerated 45:00 halves, selectable real half length (default 1:30), stoppage time, half indicator.
- [x] Menus: main menu with attract mode, match setup, pause + controls, settings, full-time stats + Man of the Match.
- [x] 8 fictional teams with distinct kits, badges, codes, invented players and numbers; keeper/referee kits.
- [x] Robustness: ball never stuck, restarts under ~10 s, every state has an exit, Esc pauses, rematch works.
- [x] Acceptance: 20 seeded AI-vs-AI matches at high speed all finish with no exceptions/NaN/stuck states (90/90 across the three difficulties in Phase 7).

### PHASE 3 - INSURANCE SUBMISSION
- [x] 4 real renders in screenshots/ (wide play, goal celebration, full-time stats, main menu) at the required size.
- [x] README + dossier content per the requirements templates; push, `check` (13 pass, only `thinking_priced` fails), `bundle`.
- [ ] Submit: BLOCKED on the Muse usage rows (see SUBMISSIONS). No submit at Phase 3 by user decision; one submit at Phase 8.

### PHASE 4 - RULES DEPTH
- [x] Fouls + referee decisions, free kicks with wall and aim/power, penalties, yellow/red cards with banner.
- [x] Setting "if level: draw / penalty shootout" with its own scoreboard (first to 5, then sudden death).
- [x] README says "arcade rules" (no offside).

### PHASE 5 - VISUAL AND AUDIO POLISH
- [x] Floodlit stadium, mowing stripes, worn areas, crisp markings, goals with nets, flags, dugouts, ad boards, animated crowd, light cones, vignette, bloom, shadows.
- [x] Actors: layered characters with run/kick/slide/dive/celebrate animation, striped shirts with numbers, varied skin/hair, ball panels and trail.
- [x] Juice: dust, clippings, impacts, shake/zoom punch, slow-mo goals, confetti, GOAL banner, card/whistle feedback.
- [x] Broadcast HUD: scoreboard (badge, code, score, clock, half, stoppage), possession, ticker, radar, stamina, power, fading hints.
- [x] Audio: crowd reacting, kicks, net, post, whistle, horn, UI clicks, music loop; master/SFX/music volume; M mute; unlock on gesture.
- [x] Performance: pre-rendered layers, no per-frame garbage, adaptive render quality that holds 60 FPS on software rendering too.
- [x] 3 review loops: capture, critique (10 weakest things), fix, re-capture (third loop 2026-12-08 10:00-10:45 UTC: goal banner, possession strip, best-moment cover, goal-shot framing, mowing stripes, menu pills, full-time HUD hidden).

### PHASE 6 - SHOWCASE (only if more than 3 h remain when reached)
- [x] Instant replay after goals + R on demand (replay.js); cup mode (eight-club bracket, cup.js); quick-play penalty shootout; reduced-motion setting (skips shake, zoom punch, auto goal replay and confetti).
- [x] Each feature works completely or is left out: local 2-player and "watch goals" highlights are left out (not attempted, so nothing half-built ships).

### PHASE 7 - HARDENING
- [x] selftest.js: 30 seeded AI-vs-AI matches per difficulty at high speed; fail on exceptions/console errors, NaN, no full time, ball dead >10 s, player stuck >5 s, implausible stats; fix root causes (90/90 pass).
- [x] Human-style playthrough in the browser (menu -> setup -> kickoff -> movement -> on-ball actions -> pause -> resume), driven over CDP.
- [x] Pause/resume, window sizes (800x700, 1366x768, 1280x720, 1920x1080, 2560x1080), file:// loading, no network requests; dead code removed, no debug logs or TODOs.
- [x] Keeper positioning fixed (2026-12-08 11:45 UTC): keepers stood behind their own goal line because of a sign error; the level's keeper skill now scales how far they come out and dive. 90/90 soak still passes and the screenshots were re-captured.
- [x] Penalty input fixed (2026-12-08 12:05 UTC): holding K charged a penalty but releasing it never took the kick (only J did); releasing K or clicking now shoots. Verified in the browser, 90/90 soak still passes, UI flows (settings, cup to trophy, pause/restart/quit, full-time rematch) checked headlessly with no console errors.

### PHASE 8 - FINAL SUBMISSION AND PINNING
- [x] Re-capture the 4 screenshots from the final build (2026-12-08 10:44 UTC); 90/90 soak matches pass; dossier rebuilt (766 KB).
- [ ] Update README/dossier to match what exists; push, check, bundle, quota, submit: still BLOCKED on the Muse usage rows.
- [ ] Pin the best submission as final: `node cli/makefun.mjs final best-soccer-game-20261207-1600 <submission_id>`.
- [ ] If time remains: calibrate against the bounty Feed (never copy), pick 3 improvements, repeat Phases 7-8.

## SUBMISSIONS
(none yet)

BLOCKED (2026-12-08 08:30 UTC, rechecked 10:50 and 11:00 UTC): the bundle needs Muse usage rows (`--muse-usage`). `/home/hatch/muse.db` is 0 bytes and no Muse service runs on this machine, so the rows cannot be exported here. Everything else passes `check` (13 passed, only `thinking_priced` fails). A human with a populated muse.db must export the rows; then: bundle with `--muse-usage <file>`, check, submit, pin.
The kit's own dry-run also asks for the run-record flags: `--mcp none`, `--harness claude-code --harness-version 2.1.337 --provider subq --model subq-savant-1.4 --effort max --system-prompt ~/workspace/system/system_prompt.md` (the provider is the one earlier bundles declared: `subq`).
