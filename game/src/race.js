// The race itself: the grid, the countdown, laps and lap times, positions, the finish, and
// the little pieces of theatre (skid marks, drift smoke, dust) the renderer paints. The rules
// live here and nowhere else; the renderer only reads. Progress along the track is unwrapped
// distance: each car accumulates the along-track movement of its nearest centre-line sample,
// clamped per step so cutting across the infield cannot bank distance it did not drive.
import { DRIVERS, RACE, STEP } from './config.js';
import { createCar, createDriver, placeOnGrid, stepCar } from './car.js';
import { createTrack } from './track.js';

export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RUNNING = 'running';
export const PHASE_FINISHED = 'finished';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_GO = 4;
export const EVENT_COUNT = 8;

const SKID_MAX = 520;
const PUFF_MAX = 160;

export function createRace(random) {
  const track = createTrack();
  const cars = DRIVERS.map((driver) => createCar(driver, 0, 0));
  const drivers = cars.map((car, i) => (i === 0 ? null : createDriver(track, i * 7 + 1)));
  const prevSample = [0, 0, 0, 0];
  const state = {
    track,
    cars,
    phase: PHASE_COUNTDOWN,
    countdown: RACE.countdown,
    lastCount: Math.ceil(RACE.countdown),
    time: 0,               // race clock, runs from the green light
    playerLapTime: 0,      // the player's current lap, ticking from the start line
    lastLap: 0,            // the player's last completed lap (0 = none yet)
    bestLap: 0,            // the player's best lap this race (0 = none yet)
    lineCrossed: false,    // the player has reached the start line for the first time
    message: '',
    messageTimer: 0,
    skids: [],             // {x1,y1,x2,y2,life} tyre marks, oldest first
    puffs: [],             // {x,y,r,life,max,dust} smoke and dust
    standings: [0, 1, 2, 3],
  };

  function reset() {
    cars.forEach((car, i) => {
      Object.assign(car, createCar(car.driver, 0, 0));
      placeOnGrid(car, track, i);
      prevSample[i] = car.sample;
    });
    state.phase = PHASE_COUNTDOWN;
    state.countdown = RACE.countdown;
    state.lastCount = Math.ceil(RACE.countdown);
    state.time = 0;
    state.playerLapTime = 0;
    state.lastLap = 0;
    state.bestLap = 0;
    state.lineCrossed = false;
    state.message = '';
    state.messageTimer = 0;
    state.skids.length = 0;
    state.puffs.length = 0;
    sortStandings();
  }

  function sortStandings() {
    state.standings = cars.map((_, i) => i).sort((a, b) => {
      const ca = cars[a];
      const cb = cars[b];
      if (ca.finished && cb.finished) return ca.finishTime - cb.finishTime;
      if (ca.finished) return -1;
      if (cb.finished) return 1;
      return cb.raceDist - ca.raceDist;
    });
  }

  /** The player's place, 1-based. */
  function playerPosition() {
    return state.standings.indexOf(0) + 1;
  }

  function flash(text) {
    state.message = text;
    state.messageTimer = 1.6;
  }

  function addPuff(x, y, r, life, dust) {
    if (state.puffs.length >= PUFF_MAX) state.puffs.shift();
    state.puffs.push({ x, y, r, life, max: life, dust });
  }

  function stepEffects(car, dt) {
    const rearX = car.x - Math.cos(car.angle) * 12;
    const rearY = car.y - Math.sin(car.angle) * 12;
    const sliding = car.slipping > 0.32 && Math.abs(car.speed) > 90 && !car.offroad;
    if (sliding) {
      if (car.skidTail) {
        state.skids.push({ x1: car.skidTail.x, y1: car.skidTail.y, x2: rearX, y2: rearY, life: 1 });
        if (state.skids.length > SKID_MAX) state.skids.shift();
      }
      car.skidTail = { x: rearX, y: rearY };
    } else car.skidTail = null;
    if ((sliding || (car.offroad && Math.abs(car.speed) > 60)) && random() < 0.5) {
      addPuff(rearX, rearY, 5 + random() * 6, 0.7 + random() * 0.5, car.offroad);
    }
  }

  /** Soft separation so the field reads as solid cars, never a pile-up. */
  function separate() {
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.01 && d2 < 30 * 30) {
          const d = Math.sqrt(d2);
          const push = ((30 - d) / 2) * 0.8;
          const ux = dx / d;
          const uy = dy / d;
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
        }
      }
    }
  }

  /**
   * One fixed step. `playerControl` is the player's {throttle, brake, steer, drift}; rivals
   * drive themselves. Returns EVENT_* flags about the player for the caller's sounds and text.
   */
  function step(playerControl, dt = STEP) {
    let events = 0;
    if (state.phase === PHASE_COUNTDOWN) {
      state.countdown -= dt;
      const count = Math.ceil(state.countdown);
      if (count < state.lastCount && count > 0) {
        state.lastCount = count;
        events |= EVENT_COUNT;
      }
      if (state.countdown <= 0) {
        state.phase = PHASE_RUNNING;
        events |= EVENT_GO;
        flash('GO!');
      }
      return events;
    }
    state.time += dt;
    state.playerLapTime += dt;
    if (state.messageTimer > 0) state.messageTimer -= dt;

    const n = track.sampleCount;
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      if (car.finished) {
        car.control.throttle = 0.35; // a finished car cruises its cool-down lap
        car.control.brake = false;
        car.control.steer = 0;
        if (i !== 0) drivers[i](car, dt, 0);
      } else if (i === 0) car.control = playerControl;
      else {
        // Rubber-banding, gentle: a rival far behind the player gains a little pace, one
        // far ahead loses a little, so the field stays close for the whole race.
        const gap = cars[0].raceDist - car.raceDist;
        const rubber = Math.max(-0.045, Math.min(0.055, (gap / track.length) * 0.05));
        drivers[i](car, dt, rubber);
      }

      const prevRaceDist = car.raceDist;
      stepCar(car, track.nearest(car.x, car.y, car.sample), dt);
      const near = track.nearest(car.x, car.y, car.sample);
      car.sample = near.index;

      // Unwrapped progress from the nearest sample's movement, wrap-aware and clamped to
      // what the car's speed could actually cover this step.
      let steps = near.index - prevSample[i];
      if (steps > n / 2) steps -= n;
      if (steps < -n / 2) steps += n;
      const maxSteps = Math.ceil((Math.abs(car.speed) * dt * 1.6 + 4) / track.spacing);
      steps = Math.max(-maxSteps, Math.min(maxSteps, steps));
      const crossedLine = prevSample[i] >= n * 0.9 && near.index < n * 0.06 && steps > 0;
      prevSample[i] = near.index;
      car.dist += steps * track.spacing;
      car.raceDist += steps * track.spacing;

      if (i === 0 && !state.lineCrossed && prevRaceDist < 0 && car.raceDist >= 0) {
        state.lineCrossed = true;
        state.playerLapTime = 0; // lap 1 is timed from the line, not from the grid
      }

      // A lap counts on a forward line crossing with at least 85% of the lap driven since
      // the last one: no rocking back and forth over the line to farm laps.
      if (!car.finished && crossedLine && car.raceDist - car.lapStartDist >= track.length * 0.85) {
        car.lapStartDist += track.length;
        car.lap += 1;
        if (car.lap > RACE.laps) {
          car.finished = true;
          car.finishTime = state.time;
          if (i === 0) {
            state.lastLap = state.playerLapTime;
            if (state.bestLap === 0 || state.playerLapTime < state.bestLap) state.bestLap = state.playerLapTime;
            state.phase = PHASE_FINISHED;
            events |= EVENT_FINISH;
          }
        } else if (i === 0) {
          state.lastLap = state.playerLapTime;
          if (state.bestLap === 0 || state.playerLapTime < state.bestLap) state.bestLap = state.playerLapTime;
          state.playerLapTime = 0;
          events |= EVENT_LAP;
          flash(car.lap === RACE.laps ? 'FINAL LAP' : `LAP ${car.lap}`);
        }
      }
      stepEffects(car, dt);
    }
    separate();

    for (const skid of state.skids) skid.life = Math.max(0.25, skid.life - dt * 0.02);
    for (let i = state.puffs.length - 1; i >= 0; i -= 1) {
      const puff = state.puffs[i];
      puff.life -= dt;
      puff.r += dt * 16;
      puff.x += dt * 6;
      if (puff.life <= 0) state.puffs.splice(i, 1);
    }
    sortStandings();
    return events;
  }

  reset();
  return { state, reset, step, playerPosition };
}

/** Seconds as m:ss.mmm, the way a timing screen writes them. */
export function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

/** Seconds as m:ss.s for the compact HUD chips. */
export function formatShort(seconds) {
  if (!seconds || seconds <= 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
