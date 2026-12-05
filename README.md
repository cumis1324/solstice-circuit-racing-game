# Solstice Circuit — Midnight Sun Grand Prix

An original top-down racing game for the browser: three laps of a winding circuit under a sun that never sets, against three rival drivers who brake for corners, wander off the perfect line, and get a little faster when you leave them behind.

The whole circuit is always on screen — a bottom straight past the grandstand, a fast right-hand sweeper, the tight harbour hairpin, a ridge run and the left-hand esses home — so every view shows the whole race at once: the track, the field, the lap counter, the speed readout and the chequered start/finish line the laps are counted on.

![Start](screenshots/1-start.jpg)
![Race](screenshots/2-play.jpg)
![Finish](screenshots/3-end.jpg)

## How to play

- **Objective:** finish 3 laps before the rivals do. The chequered line on the bottom straight starts and ends every lap; the HUD counts your laps, position, speed and lap times.
- **Controls:** arrow keys / WASD to steer, accelerate and brake.

## Running it

```bash
node serve.ts   # serves game/index.html locally
```

Then open the printed URL in a browser. The game itself is plain HTML/CSS/JavaScript in `game/` — no build step, no dependencies.

## Tech stack

- Vanilla JavaScript game engine (canvas rendering, custom physics, procedural sound)
- TypeScript harness (`main.ts`, `serve.ts`) for packaging and screenshots

## Context

Built as a competition entry on make.fun (Best Racing Game bounty, $100 prize pool across 50 places). The game was completed and submitted; it passed all validity checks but finished unranked at the final artifact screening — shared here as a finished, playable project.
