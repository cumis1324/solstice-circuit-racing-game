// Keyboard and pointer input. Held keys give the car's controls (throttle, brake, steering,
// drift); one-shot presses (start or restart, pause) are queued as bit flags and taken once
// by the loop, so a press between two frames is never lost and never counted twice.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const DRIFT = new Set(['ShiftLeft', 'ShiftRight', 'KeyX']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  const held = new Set();
  let actions = 0;
  let pointerSteer = 0;
  let pointerThrottle = false;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code) || DRIFT.has(event.code)) {
      held.add(event.code);
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.clear();
    pointerSteer = 0;
    pointerThrottle = false;
  });

  // The mouse drives too: hold the button to throttle, and the car steers toward the
  // pointer's side of the screen. A plain click is also the confirm press.
  target.addEventListener('pointerdown', (event) => {
    actions |= ACTION_CONFIRM;
    pointerThrottle = true;
    pointerSteer = event.clientX < window.innerWidth / 2 ? -1 : 1;
  });
  target.addEventListener('pointermove', (event) => {
    if (pointerThrottle) pointerSteer = event.clientX < window.innerWidth / 2 ? -1 : 1;
  });
  window.addEventListener('pointerup', () => {
    pointerThrottle = false;
    pointerSteer = 0;
  });

  const any = (set) => [...set].some((code) => held.has(code));

  return {
    /** The player's car controls right now: {throttle 0..1, brake, steer -1..1, drift}. */
    control() {
      const steer = (any(RIGHT) ? 1 : 0) - (any(LEFT) ? 1 : 0) + pointerSteer;
      return {
        throttle: any(UP) || pointerThrottle ? 1 : 0,
        brake: any(DOWN),
        steer: Math.max(-1, Math.min(1, steer)),
        drift: any(DRIFT),
      };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
