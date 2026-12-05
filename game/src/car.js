// One car and the way it moves: a simple bicycle-feel model. The car has a heading and a
// velocity that need not agree; grip pulls the velocity toward the heading, and asking for
// drift (or steering hard at speed) weakens that pull so the tail steps out. Off the asphalt
// the car is dragged down to grass pace. The same step drives the player and the rivals —
// only where their controls come from differs. The AI driver at the bottom reads the track
// ahead (pure pursuit of a look-ahead point, braking for curvature) and produces controls.
import { CAR } from './config.js';
import { wrapAngle } from './track.js';

export function createCar(driver, gridDist, gridSide) {
  return {
    driver,
    x: 0, y: 0, angle: 0,       // pose; set by placeOnGrid
    vx: 0, vy: 0,                // velocity, px/s
    speed: 0,                    // signed speed along the heading, px/s (for the readout)
    steerVisual: 0,              // -1..1, what the front wheels show
    slipping: 0,                 // 0..1, how much the car is sliding this step
    offroad: false,
    sample: 0,                   // nearest centre-line sample index (a search hint)
    dist: gridDist,              // unwrapped distance travelled along the track
    raceDist: gridDist,          // dist since the race began (negative before the line)
    lap: 1,
    lapStartDist: 0,             // raceDist at which the current lap began
    finished: false,
    finishTime: 0,
    control: { throttle: 0, brake: false, steer: 0, drift: false },
  };
}

/** Put a car on the starting grid: two columns behind the line, nose on the heading. */
export function placeOnGrid(car, track, slot) {
  const back = 46 + Math.floor(slot / 2) * 44;
  const side = (slot % 2 === 0 ? -1 : 1) * (track.halfWidth * 0.48);
  const at = track.pointAt(-back);
  car.x = at.x + Math.sin(at.angle) * side; // offset sideways from the centre line
  car.y = at.y - Math.cos(at.angle) * side;
  car.angle = at.angle;
  car.vx = 0;
  car.vy = 0;
  car.speed = 0;
  car.sample = track.nearest(car.x, car.y, 0).index;
  car.dist = -back;
  car.raceDist = -back;
}

/**
 * Advance one car by dt. `near` is the car's nearest-sample reading from the track (the race
 * computes it, since it needs it too). Returns nothing; the car's fields say it all.
 */
export function stepCar(car, near, dt) {
  const c = car.control;
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  let fwd = car.vx * forwardX + car.vy * forwardY;
  let latX = car.vx - forwardX * fwd;
  let latY = car.vy - forwardY * fwd;

  car.offroad = near.distance > 34; // just past the white line counts as on; the kerb is 35
  const topSpeed = car.offroad ? CAR.grassMaxSpeed : CAR.maxSpeed;

  // Throttle, brake and reverse along the heading.
  if (c.throttle > 0) fwd += CAR.accel * c.throttle * dt * (fwd < 0 ? 2.2 : 1);
  if (c.brake) {
    if (fwd > 12) fwd -= CAR.brake * dt;
    else fwd = Math.max(-CAR.maxReverse, fwd - CAR.reverseAccel * dt);
  }
  // Drag and the off-road clamp: past the surface's pace, speed bleeds away fast.
  fwd -= fwd * CAR.drag * dt;
  if (fwd > topSpeed) fwd = Math.max(topSpeed, fwd - 320 * dt);
  if (fwd < -CAR.maxReverse) fwd = -CAR.maxReverse;

  // Steering: full lock bites less as speed rises; the car must be moving to turn at all.
  const speedRatio = Math.min(1, Math.abs(fwd) / 130);
  const lock = CAR.turnRate * (1 - 0.42 * Math.min(1, Math.abs(fwd) / CAR.maxSpeed));
  car.angle = wrapAngle(car.angle + c.steer * lock * speedRatio * dt * (fwd < 0 ? -1 : 1));
  car.steerVisual = c.steer;

  // The velocity still points where it pointed; measured against the new heading it has
  // a sideways part, and grip is how fast that part dies — slowly while drifting, or while
  // steering hard at speed, which is what makes the tail step out in the first place.
  car.vx = forwardX * fwd + latX;
  car.vy = forwardY * fwd + latY;
  const newForwardX = Math.cos(car.angle);
  const newForwardY = Math.sin(car.angle);
  const f2 = car.vx * newForwardX + car.vy * newForwardY;
  let l2 = -car.vx * newForwardY + car.vy * newForwardX;
  const hardSteer = Math.abs(c.steer) > 0.85 && Math.abs(f2) > 235;
  const grip = c.drift || hardSteer ? CAR.driftGrip : CAR.grip;
  l2 *= Math.exp(-grip * dt);
  car.vx = newForwardX * f2 - newForwardY * l2;
  car.vy = newForwardY * f2 + newForwardX * l2;
  car.speed = f2;
  car.slipping = Math.min(1, Math.abs(l2) / 90);

  car.x += car.vx * dt;
  car.y += car.vy * dt;
}

/** How fast the car may take a stretch of track with this peak curvature, px/s. */
export function cornerSpeed(curvature) {
  if (curvature <= 0.0016) return CAR.maxSpeed;
  // v = sqrt(lateral grip budget / curvature); the budget is tuned so the hairpin wants ~175.
  return Math.min(CAR.maxSpeed, Math.sqrt(620 / curvature));
}

/**
 * A rival driver: pure pursuit of a point ahead on the racing line, with a personal lateral
 * offset that wanders as the lap goes on, braking early for corners. `skill` scales its pace;
 * `rubber` is a small pace adjustment the race passes in to keep the field close.
 */
export function createDriver(track, seed) {
  const phase = seed * 2.399963; // golden-angle spacing: every rival wanders differently
  return function drive(car, dt, rubber) {
    const look = 26 + Math.abs(car.speed) * 0.42;
    const offset = Math.sin(car.dist * 0.0016 + phase) * (track.halfWidth * 0.42);
    const target = track.pointAt(car.dist + look);
    const px = target.x + Math.sin(target.angle) * offset;
    const py = target.y - Math.cos(target.angle) * offset;
    const aim = Math.atan2(py - car.y, px - car.x);
    const error = wrapAngle(aim - car.angle);
    const steer = Math.max(-1, Math.min(1, error * 2.6));

    const ahead = track.maxCurvatureAhead(car.dist + Math.abs(car.speed) * 0.35, 120 + Math.abs(car.speed) * 0.8);
    const want = cornerSpeed(ahead) * (0.94 + rubber);
    const c = car.control;
    c.steer = steer;
    c.drift = Math.abs(error) > 0.5 && car.speed > 230;
    if (car.speed < want - 8) {
      c.throttle = 1;
      c.brake = false;
    } else if (car.speed > want + 26) {
      c.throttle = 0;
      c.brake = true;
    } else {
      c.throttle = 0.25;
      c.brake = false;
    }
    return c;
  };
}
