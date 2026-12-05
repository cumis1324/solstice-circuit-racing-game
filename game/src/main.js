// Boot and the one loop: input is read every frame, the race advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and the finish.
// ?seed=N fixes the scenery and the rivals' habits. ?shot=start|play|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createDriver } from './car.js';
import { createRace, EVENT_COUNT, EVENT_FINISH, EVENT_GO, EVENT_LAP, PHASE_FINISHED } from './race.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const race = createRace(createRandom(seed));
const renderer = createRenderer(canvas, race.state.track, createRandom(seed ^ 0x9e3779b9));
const sound = createSound();

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, race);
  let painted = 0;
  function paint() {
    renderer.draw(race.state, scene.screen, scene.best, race.playerPosition(), 1.3);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const cruise = createDriver(race.state.track, 9); // drives the player's car after the finish
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    race.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    sound.unlock();
    announce('On the grid. Lights out in three seconds.');
  }

  function finishRace() {
    screen = SCREEN_OVER;
    if (race.state.bestLap > 0 && (best === 0 || race.state.bestLap < best)) {
      best = race.state.bestLap;
      saveBest(best);
    }
    announce(`Finished. Position ${race.playerPosition()}. Total ${race.state.cars[0].finishTime.toFixed(1)} seconds.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startRace();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function step() {
    let control;
    if (screen === SCREEN_OVER) {
      cruise(race.state.cars[0], STEP, 0);
      control = race.state.cars[0].control;
    } else control = input.control();
    const events = race.step(control);
    if (events & EVENT_COUNT) sound.count();
    if (events & EVENT_GO) {
      sound.go();
      announce('Go!');
    }
    if (events & EVENT_LAP) {
      sound.lap();
      announce(`Lap ${race.state.cars[0].lap} of 3.`);
    }
    if (events & EVENT_FINISH) {
      sound.finish();
      finishRace();
    }
    const player = race.state.cars[0];
    sound.engine(Math.abs(player.speed) / 355, screen === SCREEN_PLAY);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY || screen === SCREEN_OVER) {
      while (accumulator >= STEP && screen !== SCREEN_PAUSED) {
        step();
        accumulator -= STEP;
        if (race.state.phase === PHASE_FINISHED && screen === SCREEN_PLAY) break;
      }
    } else accumulator = 0;
    renderer.draw(race.state, screen, best, race.playerPosition(), now / 1000);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // A handle for automated play-testing: the whole race, readable and startable.
  window.__race = race;
  window.__startRace = startRace;

  announce('Solstice Circuit. Press Space or click to take the grid.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
