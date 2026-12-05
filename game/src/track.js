// The circuit itself: a closed Catmull-Rom spline through the control points in config.js,
// sampled evenly by arc length. Everything that needs the track's shape reads it from here:
// where the road is, how far along a car has travelled, how sharp the next corner is and
// where the scenery may stand without touching the asphalt.
import { ROAD_HALF, TRACK_POINTS } from './config.js';

/** Metres of track between two samples, near enough: samples are resampled to this spacing. */
const SAMPLE_SPACING = 6;
/** Subdivisions per spline segment before the arc-length resample. */
const SEGMENT_STEPS = 48;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Wrap an angle to (-pi, pi]. */
export function wrapAngle(angle) {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function createTrack() {
  const count = TRACK_POINTS.length;
  // Dense points along the spline, segment by segment.
  const dense = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = TRACK_POINTS[(i + count - 1) % count];
    const p1 = TRACK_POINTS[i];
    const p2 = TRACK_POINTS[(i + 1) % count];
    const p3 = TRACK_POINTS[(i + 2) % count];
    for (let s = 0; s < SEGMENT_STEPS; s += 1) dense.push(catmullRom(p0, p1, p2, p3, s / SEGMENT_STEPS));
  }
  // Resample evenly by arc length so distance along the track means the same everywhere.
  const samples = [];
  let carry = 0;
  for (let i = 0; i < dense.length; i += 1) {
    const a = dense[i];
    const b = dense[(i + 1) % dense.length];
    const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let used = 0;
    while (carry + (segLen - used) >= SAMPLE_SPACING) {
      const need = SAMPLE_SPACING - carry;
      used += need;
      const t = segLen === 0 ? 0 : used / segLen;
      samples.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t });
      carry = 0;
    }
    carry += segLen - used;
  }
  const n = samples.length;
  let length = 0;
  for (let i = 0; i < n; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % n];
    a.dist = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  // Curvature at each sample: how fast the heading turns there, smoothed over a short window.
  for (let i = 0; i < n; i += 1) {
    const ahead = samples[(i + 6) % n];
    const behind = samples[(i + n - 6) % n];
    samples[i].curv = Math.abs(wrapAngle(ahead.angle - behind.angle)) / (12 * SAMPLE_SPACING);
  }

  /** The sample at an unwrapped distance along the track, interpolated, heading included. */
  function pointAt(dist) {
    const wrapped = ((dist % length) + length) % length;
    const index = Math.floor(wrapped / SAMPLE_SPACING) % n;
    const next = samples[(index + 1) % n];
    const here = samples[index];
    const frac = (wrapped - here.dist) / SAMPLE_SPACING;
    return {
      x: here.x + (next.x - here.x) * frac,
      y: here.y + (next.y - here.y) * frac,
      angle: here.angle + wrapAngle(next.angle - here.angle) * frac,
      curv: here.curv,
    };
  }

  /**
   * The sample nearest a point, searched in a window around `hint` (a sample index the caller
   * already trusts, so a lap of searching stays cheap), plus the signed sideways offset of the
   * point from the centre line: negative left of the direction of travel, positive right.
   */
  function nearest(x, y, hint) {
    let best = hint;
    let bestSq = Infinity;
    for (let k = -50; k <= 50; k += 1) {
      const i = (((hint + k) % n) + n) % n;
      const dx = samples[i].x - x;
      const dy = samples[i].y - y;
      const sq = dx * dx + dy * dy;
      if (sq < bestSq) {
        bestSq = sq;
        best = i;
      }
    }
    const s = samples[best];
    const side = Math.sin(s.angle) * (x - s.x) - Math.cos(s.angle) * (y - s.y);
    return { index: best, distance: Math.sqrt(bestSq), side };
  }

  /** Distance from a point to the centre line with no hint: the whole lap, for placing scenery. */
  function clearance(x, y) {
    let bestSq = Infinity;
    for (let i = 0; i < n; i += 3) {
      const dx = samples[i].x - x;
      const dy = samples[i].y - y;
      const sq = dx * dx + dy * dy;
      if (sq < bestSq) bestSq = sq;
    }
    return Math.sqrt(bestSq);
  }

  /** The sharpest curvature in the stretch of track ahead of a distance, for braking points. */
  function maxCurvatureAhead(dist, span) {
    let worst = 0;
    const steps = Math.floor(span / SAMPLE_SPACING);
    const start = Math.floor((((dist % length) + length) % length) / SAMPLE_SPACING);
    for (let k = 0; k <= steps; k += 4) {
      const c = samples[(start + k) % n].curv;
      if (c > worst) worst = c;
    }
    return worst;
  }

  return {
    samples,
    length,
    halfWidth: ROAD_HALF,
    sampleCount: n,
    spacing: SAMPLE_SPACING,
    pointAt,
    nearest,
    clearance,
    maxCurvatureAhead,
    /** The start/finish line sits at distance 0, across the bottom straight. */
    start: samples[0],
  };
}
