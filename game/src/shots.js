// The screenshot scenes behind ?shot=start|play|end. Each one plays the real race forward
// from a fresh start with an AI driver in the player's seat, so the frame is what a real
// race looks like at that moment and the same seed always gives the same frame: `start` is
// a few seconds after the green light with the field still bunched, `play` is half a race
// later with the field spread and the player mid-chase, `end` runs the race out to the
// player's finish and its results panel.
import { STEP } from './config.js';
import { createDriver } from './car.js';
import { PHASE_FINISHED } from './race.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

const START_SECONDS = 4.2;   // of race time, just after the launch
const PLAY_SECONDS = 33;     // of race time, into the second lap
const END_LIMIT_SECONDS = 300;

function runRace(race, pilot, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    pilot(race.state.cars[0], STEP, 0);
    race.step(race.state.cars[0].control);
    if (race.state.phase === PHASE_FINISHED) break;
  }
}

/**
 * Set `race` to the named scene (start, play or end; any other name is start) and return
 * the screen to draw over it and the best lap to show.
 */
export function stageShot(name, race) {
  race.reset();
  const pilot = createDriver(race.state.track, 3);
  if (name === 'play') {
    runRace(race, pilot, PLAY_SECONDS + 3.2);
    return { screen: SCREEN_PLAY, best: race.state.bestLap };
  }
  if (name === 'end') {
    runRace(race, pilot, END_LIMIT_SECONDS);
    return { screen: race.state.phase === PHASE_FINISHED ? SCREEN_OVER : SCREEN_PLAY, best: race.state.bestLap };
  }
  runRace(race, pilot, START_SECONDS + 3.2);
  return { screen: SCREEN_PLAY, best: race.state.bestLap };
}
