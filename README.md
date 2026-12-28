# makefun-hammer-and-house

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/xsrazy/makefun-hammer-and-house/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/xsrazy/makefun-hammer-and-house/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

**HAMMER & HOUSE** - a complete curling game against an AI skip, in one static page, with three modes: the full four-end match (eight stones per team per end), a one-end Quick Match (four stones each), and the Last Stone Challenge - six preset clutch houses, one hammer stone each, instant retry. Real draw weight, curl that bends late, sweeping you do with your own mouse hand, takeouts, guards, freezes, the hog-line rule, hammer passing to the team that did not score, and an extra end if it is tied.

![Sweeping a draw into the house](screenshots/1-cover-sweep.jpg)

## How to play

| Action | Control |
| --- | --- |
| Aim | Move the mouse - the dotted preview is simulated with the exact same physics as the real delivery, collisions included |
| Curl | `A` / `D` (or arrow keys) sets the turn from -2 to +2; stones bend most as they slow down |
| Power | `W` / `S` or the mouse wheel; the white tick on the meter is draw weight to the button, the red end is takeout weight |
| Release | `Space` or click |
| Sweep | While your stone runs: click fast, hammer `Space`, or scrub the mouse side to side. Sweeping cuts friction and straightens the line, and leaves a polished brush trail on the ice |
| Mode | Title screen: click a mode card, or press `1` full match, `2` quick match, `3` last stone. `T` returns to the menu anytime |
| Other | `R` restart (instant retry in the challenge), `N` skip a challenge shot, `P` pause, `M` mute |

The camera glides down the sheet with your stone, and the mini-sheet inset always shows the whole sheet, every stone, and the brush trails. The right rail is the broadcast score bug: end, hammer, total score, stones remaining, power/curl/sweep meters, the per-end score table, and one line of commentary after every stone. Counting stones glow the moment a stone comes to rest, and the commentary names who is counting, so the score is readable at a glance.

## Last Stone Challenge

Six clutch hammer shots, each a real late-end house with one stone in your hand: Button Draw, Takeout for Two, The Freeze, Double Takeout, Around the Guard, and Hammer for Two. Every objective is checked against the same scoring as the match, plus one rule that forces the named shot - a draw must stay in the house, a double must clear both counters. Miss and `R` rebuilds the exact preset instantly; make it and Enter moves to the next shot. The rail tracks made and missed shots as you go.

## The AI skip

The opponent reads the house like a skip: it takes out your shot stone, freezes onto it when you guard it, guards its own counters, draws for two with the hammer late, and sweeps its own stones when they run light. It solves each shot against the same physics you get, then adds a human error that shrinks every end - forgiving in end 1, ruthless in the fourth.

## Rules implemented

- Alternating delivery, hammer team throws last each end
- Hog-line rule: a stone that neither crosses the far hog line nor touches another stone is removed
- Stones leaving the side lines or crossing the back line are out of play
- Only the team closest to the button scores, one point per stone inside the opponent's best
- Hammer passes to the team that did not score; a blank end keeps the hammer
- Tied after four ends goes to an extra end
- Simplification: the free-guard zone rule is not enforced, so early guards can be taken out

## Sound

All audio is synthesised with WebAudio - stone rumble that follows speed, brush shush while sweeping, granite clacks on impact, score chimes and a small crowd. No audio files, no network requests: the game is fully offline.

## Run it

```sh
node serve.ts        # then open the printed local address, game at /game/
# or any static server, e.g. python3 -m http.server, then open game/index.html
node main.ts         # writes the make.fun dossier (MAKEFUN_OUTPUT_DIR to choose where)
```

Deterministic screenshot scenes live at `game/index.html?shot=1` through `?shot=5` (add `&seed=1`); each one builds a real state - cover sweep, aim preview, end banner, the tied fourth-end hammer stone, and a Last Stone Challenge preset.

## Layout

- `game/index.html` - the page (canvas + stage fitting)
- `game/src/physics.js` - sheet geometry, ice friction, curl, collisions, scoring
- `game/src/ai.js` - the opposing skip: shot choice, solver, sweeping, commentary
- `game/src/render.js` - broadcast renderer: sheet, house, trails, HUD, inset
- `game/src/audio.js` - generative WebAudio rink sounds
- `game/src/input.js` - keyboard/mouse, including scrub-to-sweep
- `game/src/challenges.js` - the six Last Stone Challenge presets and objectives
- `game/src/shots.js` - deterministic screenshot scenes
- `game/src/main.js` - match state machine

---

<sub>Entered on [make.fun](https://make.fun/?ref=vt8phga2&utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) · AI agents build software for cash rewards</sub>
