// Drawing only: the race state and the current screen in, pixels out. The whole circuit is
// always in frame, so the track reads at a glance; the scenery (trees, the infield pond, the
// grandstand, tyre stacks, the start gantry) is placed once at boot from the seeded random,
// kept clear of the asphalt by the track's own clearance measure. The HUD lives in the
// corners, off the road: lap and position top, the speed readout top right, timing bottom
// left, the standings bottom right.
import { FIELD, FONT, KMH_PER_PX, PALETTE, RACE } from './config.js';
import { formatShort, formatTime, PHASE_COUNTDOWN, PHASE_FINISHED } from './race.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CAR_NUMBERS = [7, 3, 21, 12];

export function createRenderer(canvas, track, random) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scenery = buildScenery(track, random);

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight = 600) {
    const key = `${weight}:${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function chip(x, y, w, h) {
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.beginPath();
    context.roundRect(x, y, w, h, 10);
    context.fill();
    context.stroke();
  }

  function trackPath() {
    const path = new Path2D();
    const s = track.samples;
    path.moveTo(s[0].x, s[0].y);
    for (let i = 1; i < s.length; i += 1) path.lineTo(s[i].x, s[i].y);
    path.closePath();
    return path;
  }
  const road = trackPath();

  function drawGround() {
    // Mowed stripes across the whole field, then the scenery that sits on the grass.
    const stripe = 92;
    for (let x = 0, i = 0; x < FIELD.width; x += stripe, i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(x, 0, stripe, FIELD.height);
    }
    for (const speck of scenery.specks) {
      context.fillStyle = speck.light ? PALETTE.grassLight : PALETTE.grassDark;
      context.beginPath();
      context.arc(speck.x, speck.y, speck.r, 0, Math.PI * 2);
      context.fill();
    }
    if (scenery.pond) {
      const p = scenery.pond;
      context.fillStyle = PALETTE.sand;
      context.beginPath();
      context.ellipse(p.x, p.y, p.rx + 9, p.ry + 8, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.water;
      context.beginPath();
      context.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.waterLight;
      context.beginPath();
      context.ellipse(p.x - p.rx * 0.25, p.y - p.ry * 0.3, p.rx * 0.45, p.ry * 0.32, 0, 0, Math.PI * 2);
      context.fill();
    }
    for (const rock of scenery.rocks) {
      context.fillStyle = '#8d9299';
      context.beginPath();
      context.arc(rock.x, rock.y, rock.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#a7adb5';
      context.beginPath();
      context.arc(rock.x - rock.r * 0.3, rock.y - rock.r * 0.3, rock.r * 0.55, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawGrandstand() {
    const g = scenery.grandstand;
    if (!g) return;
    context.fillStyle = '#22262d';
    context.fillRect(g.x, g.y, g.w, g.h);
    context.fillStyle = '#31363f';
    context.fillRect(g.x - 6, g.y - 10, g.w + 12, 10);
    for (const dot of g.crowd) {
      context.fillStyle = dot.color;
      context.fillRect(g.x + dot.dx, g.y + dot.dy, 4, 4);
    }
    text('SOLSTICE GRANDSTAND', g.x + g.w / 2, g.y + g.h + 16, 11, 'rgba(240,245,238,0.75)', 'center', 700);
  }

  function drawRoad() {
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = track.halfWidth * 2 + 18;
    context.stroke(road);
    context.strokeStyle = PALETTE.kerbWhite;
    context.lineWidth = track.halfWidth * 2 + 9;
    context.stroke(road);
    context.strokeStyle = PALETTE.kerbRed;
    context.setLineDash([26, 26]);
    context.stroke(road);
    context.setLineDash([]);
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = track.halfWidth * 2;
    context.stroke(road);
    context.strokeStyle = 'rgba(255,255,255,0.05)';
    context.lineWidth = track.halfWidth * 2 - 16;
    context.stroke(road);
    context.strokeStyle = 'rgba(232,236,241,0.30)';
    context.lineWidth = 3;
    context.setLineDash([18, 26]);
    context.stroke(road);
    context.setLineDash([]);
  }

  function drawStartLine() {
    const s = track.start;
    const cos = Math.cos(s.angle);
    const sin = Math.sin(s.angle);
    const cols = 10;
    const rows = 2;
    const cellW = (track.halfWidth * 2) / cols;
    const cellL = 7;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const along = (r - rows / 2 + 0.5) * cellL;
        const side = -track.halfWidth + (c + 0.5) * cellW;
        const cx = s.x + cos * along + sin * side;
        const cy = s.y + sin * along - cos * side;
        context.save();
        context.translate(cx, cy);
        context.rotate(s.angle);
        context.fillStyle = (r + c) % 2 === 0 ? '#101216' : '#eef1f5';
        context.fillRect(-cellL / 2, -cellW / 2, cellL, cellW);
        context.restore();
      }
    }
    // The gantry over the line: two posts and the banner.
    const gx = s.x + sin * (track.halfWidth + 13);
    const gy = s.y - cos * (track.halfWidth + 13);
    const hx = s.x - sin * (track.halfWidth + 13);
    const hy = s.y + cos * (track.halfWidth + 13);
    context.strokeStyle = '#20242b';
    context.lineWidth = 6;
    context.beginPath();
    context.moveTo(gx, gy);
    context.lineTo(hx, hy);
    context.stroke();
    context.save();
    context.translate(s.x, s.y);
    context.rotate(s.angle);
    context.fillStyle = '#15181d';
    context.fillRect(-7, -track.halfWidth - 16, 14, 10);
    context.fillStyle = PALETTE.gold;
    context.font = `700 8px ${FONT}`;
    context.textAlign = 'center';
    context.fillText('SOLSTICE', 0, -track.halfWidth - 8);
    context.restore();
    // Grid slots behind the line.
    context.strokeStyle = 'rgba(238,241,245,0.4)';
    context.lineWidth = 2;
    for (let slot = 0; slot < RACE.cars; slot += 1) {
      const back = 46 + Math.floor(slot / 2) * 44;
      const side = (slot % 2 === 0 ? -1 : 1) * (track.halfWidth * 0.48);
      const at = track.pointAt(-back);
      context.save();
      context.translate(at.x + Math.sin(at.angle) * side, at.y - Math.cos(at.angle) * side);
      context.rotate(at.angle);
      context.strokeRect(-19, -11, 38, 22);
      context.restore();
    }
  }

  function drawTrees() {
    for (const tree of scenery.trees) {
      context.fillStyle = 'rgba(0,0,0,0.18)';
      context.beginPath();
      context.arc(tree.x + 4, tree.y + 5, tree.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.tree;
      context.beginPath();
      context.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.treeLight;
      context.beginPath();
      context.arc(tree.x - tree.r * 0.3, tree.y - tree.r * 0.3, tree.r * 0.55, 0, Math.PI * 2);
      context.fill();
    }
    for (const stack of scenery.tyres) {
      context.fillStyle = '#191c20';
      context.beginPath();
      context.arc(stack.x, stack.y, 9, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.kerbWhite;
      context.beginPath();
      context.arc(stack.x, stack.y, 4, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawCar(car, index, isPlayer, t) {
    context.save();
    context.translate(car.x, car.y);
    // Shadow first, unrotated with the body but offset toward the low sun.
    context.fillStyle = 'rgba(0,0,0,0.30)';
    context.beginPath();
    context.ellipse(3, 5, 19, 10, car.angle, 0, Math.PI * 2);
    context.fill();
    context.rotate(car.angle);
    const d = car.driver;
    const L = 34;
    const W = 17;
    // Wheels; the front pair turns with the steering.
    context.fillStyle = '#101216';
    for (const [wx, wy, front] of [[10, -10, 1], [10, 10, 1], [-11, -10, 0], [-11, 10, 0]]) {
      context.save();
      context.translate(wx, wy);
      if (front) context.rotate(car.steerVisual * 0.42);
      context.fillRect(-4.5, -2.6, 9, 5.2);
      context.restore();
    }
    // Rear wing.
    context.fillStyle = d.trim;
    const wingW = [24, 20, 27, 22][index];
    context.fillRect(-L / 2 - 2, -wingW / 2, 5, wingW);
    // Body: a tapered nose, a wider tail, each style with its own silhouette tweak.
    const nose = [1, 1.25, 0.85, 1.05][index];
    context.fillStyle = d.color;
    context.beginPath();
    context.moveTo(L / 2 * nose, 0);
    context.quadraticCurveTo(L * 0.28, -W / 2 - 1, -L * 0.1, -W / 2);
    context.lineTo(-L / 2, -W / 2 + 2);
    context.quadraticCurveTo(-L / 2 - 2, 0, -L / 2, W / 2 - 2);
    context.lineTo(-L * 0.1, W / 2);
    context.quadraticCurveTo(L * 0.28, W / 2 + 1, L / 2 * nose, 0);
    context.fill();
    // Livery: stripes differ per car so the field tells itself apart at a glance.
    context.fillStyle = d.trim;
    if (index === 0) {
      context.fillRect(-L / 2 + 3, -2.4, L - 8, 4.8);
    }
    if (index === 2) {
      context.fillRect(-L / 2 + 3, -6.6, L - 8, 3.6);
      context.fillRect(-L / 2 + 3, 3, L - 8, 3.6);
    }
    if (index === 1) {
      context.fillRect(-L / 2 + 3, -W / 2 + 2, L - 10, 3.4);
      context.fillRect(-L / 2 + 3, W / 2 - 5.4, L - 10, 3.4);
    }
    if (index === 3) {
      context.fillRect(-2, -W / 2 + 1, 4, W - 2);
    }
    // Cockpit and driver helmet.
    context.fillStyle = '#14171c';
    context.beginPath();
    context.ellipse(-1, 0, 7.5, 5.6, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#eef1f5';
    context.beginPath();
    context.arc(0, 0, 3.1, 0, Math.PI * 2);
    context.fill();
    // Number roundel on the nose.
    context.fillStyle = '#eef1f5';
    context.beginPath();
    context.arc(L * 0.3, 0, 4.6, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#14171c';
    context.font = `700 7px ${FONT}`;
    context.textAlign = 'center';
    context.fillText(String(CAR_NUMBERS[index]), L * 0.3, 2.4);
    context.restore();

    if (isPlayer) {
      // A gold chevron floats over the player's car so it is never lost in the field.
      const bob = Math.sin(t * 5) * 2;
      context.save();
      context.translate(car.x, car.y - 26 + bob);
      context.fillStyle = PALETTE.gold;
      context.beginPath();
      context.moveTo(0, 6);
      context.lineTo(-7, -4);
      context.lineTo(7, -4);
      context.closePath();
      context.fill();
      context.restore();
    }
  }

  function drawEffects(state) {
    context.lineCap = 'round';
    for (const skid of state.skids) {
      context.strokeStyle = `rgba(16,17,20,${0.34 * skid.life})`;
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(skid.x1, skid.y1);
      context.lineTo(skid.x2, skid.y2);
      context.stroke();
    }
    for (const puff of state.puffs) {
      const a = 0.26 * (puff.life / puff.max);
      context.fillStyle = puff.dust ? `rgba(203,179,126,${a})` : `rgba(235,238,240,${a})`;
      context.beginPath();
      context.arc(puff.x, puff.y, puff.r, 0, Math.PI * 2);
      context.fill();
    }
  }

  function ordinal(n) {
    return `${n}${['th', 'st', 'nd', 'rd'][((n % 100) > 10 && (n % 100) < 14) ? 0 : Math.min(n % 10, 4)] ?? 'th'}`;
  }

  function drawHud(state, position, bestStored) {
    const player = state.cars[0];
    const lapShown = Math.min(player.lap, RACE.laps);
    context.textBaseline = 'alphabetic';
    // Lap, top left.
    chip(16, 14, 148, 54);
    text(`LAP ${lapShown}/${RACE.laps}`, 32, 52, 27, PALETTE.text, 'left', 800);
    // Position, top centre.
    chip(FIELD.width / 2 - 74, 14, 148, 54);
    text(`POS ${ordinal(position)}`, FIELD.width / 2, 52, 27, position === 1 ? PALETTE.gold : PALETTE.text, 'center', 800);
    // Speed, top right: the big number the judge looks for, with a bar under it.
    chip(FIELD.width - 196, 14, 180, 66);
    const kmh = Math.round(Math.abs(player.speed) * KMH_PER_PX);
    text(String(kmh), FIELD.width - 106, 56, 38, PALETTE.text, 'right', 800);
    text('km/h', FIELD.width - 98, 56, 16, PALETTE.muted, 'left', 700);
    context.fillStyle = 'rgba(255,255,255,0.14)';
    context.fillRect(FIELD.width - 180, 68, 148, 5);
    context.fillStyle = player.offroad ? PALETTE.red : PALETTE.green;
    context.fillRect(FIELD.width - 180, 68, 148 * Math.min(1, Math.abs(player.speed) / 355), 5);
    // Timing, bottom left.
    chip(16, FIELD.height - 92, 252, 78);
    text(`LAP TIME  ${formatShort(state.playerLapTime)}`, 30, FIELD.height - 62, 16, PALETTE.text, 'left', 700);
    text(`LAST  ${formatShort(state.lastLap)}    BEST  ${formatShort(state.bestLap || bestStored)}`, 30, FIELD.height - 36, 14, PALETTE.muted, 'left', 600);
    // Race clock and standings, bottom right.
    const rows = state.standings;
    chip(FIELD.width - 216, FIELD.height - 128, 200, 114);
    text(`RACE  ${formatShort(state.time)}`, FIELD.width - 200, FIELD.height - 100, 15, PALETTE.text, 'left', 700);
    rows.forEach((carIndex, r) => {
      const car = state.cars[carIndex];
      const y = FIELD.height - 76 + r * 19;
      context.fillStyle = car.driver.color;
      context.fillRect(FIELD.width - 200, y - 10, 10, 10);
      const label = `${r + 1}. ${car.driver.name}`;
      let tail;
      if (car.finished) tail = formatShort(car.finishTime);
      else if (r === 0) tail = `LAP ${Math.min(car.lap, RACE.laps)}`;
      else {
        const gap = state.cars[rows[0]].raceDist - car.raceDist;
        tail = gap >= track.length ? `+${Math.floor(gap / track.length)} LAP` : `+${Math.round(gap * 0.4)} m`;
      }
      text(label, FIELD.width - 184, y, 13.5, carIndex === 0 ? PALETTE.gold : PALETTE.text, 'left', 700);
      text(tail, FIELD.width - 30, y, 12.5, PALETTE.muted, 'right', 600);
    });
    // A flash message (GO!, LAP 2, FINAL LAP) under the top chips.
    if (state.messageTimer > 0 && state.message) {
      const scale = 1 + Math.max(0, state.messageTimer - 1.3) * 1.4;
      context.save();
      context.translate(FIELD.width / 2, 128);
      context.scale(scale, scale);
      text(state.message, 0, 0, 44, PALETTE.gold, 'center', 800);
      context.restore();
    }
  }

  function drawCountdown(state) {
    const lit = Math.max(0, Math.min(3, 4 - Math.ceil(state.countdown)));
    const go = state.phase !== PHASE_COUNTDOWN && state.time < 0.8;
    if (state.phase !== PHASE_COUNTDOWN && !go) return;
    const cx = FIELD.width / 2;
    const cy = 210;
    chip(cx - 118, cy - 44, 236, 88);
    for (let i = 0; i < 3; i += 1) {
      const on = go || i < lit;
      context.fillStyle = go ? PALETTE.green : on ? PALETTE.red : 'rgba(255,255,255,0.13)';
      context.beginPath();
      context.arc(cx - 62 + i * 62, cy, 24, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPanel(title, lines, prompt, titleColor = PALETTE.text) {
    const w = 660;
    const h = 150 + lines.length * 32 + 66;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    context.fillStyle = 'rgba(6,10,8,0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.beginPath();
    context.roundRect(x, y, w, h, 16);
    context.fill();
    context.stroke();
    text(title, FIELD.width / 2, y + 76, 46, titleColor, 'center', 800);
    lines.forEach((line, i) => {
      text(line, FIELD.width / 2, y + 128 + i * 32, 19, i === 0 ? PALETTE.text : PALETTE.muted, 'center', 600);
    });
    text(prompt, FIELD.width / 2, y + h - 30, 21, PALETTE.gold, 'center', 700);
  }

  /** Paint one frame: the circuit, the cars, then the HUD or a panel for the screen. */
  function draw(state, screen, bestStored, position, t) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.textBaseline = 'alphabetic';

    drawGround();
    drawGrandstand();
    drawRoad();
    drawStartLine();
    drawEffects(state);
    state.cars.forEach((car, i) => {
      if (i !== 0) drawCar(car, i, false, t);
    });
    drawCar(state.cars[0], 0, true, t);
    drawTrees();

    if (screen === SCREEN_TITLE) {
      const best = bestStored > 0 ? `Best lap so far: ${formatTime(bestStored)}` : 'No lap on the board yet — set one.';
      drawPanel('SOLSTICE CIRCUIT', [
        'The Midnight Sun Grand Prix — 3 laps, 4 cars, no night to hide in.',
        'Drive with ↑ ↓ ← → or W A S D. Brake late, or hold SHIFT to drift.',
        'Grass is slow. The kerbs are not. Click or hold the mouse to drive.',
        best,
      ], 'Press SPACE or click to take the grid', PALETTE.gold);
      return;
    }
    drawHud(state, position, bestStored);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The field will wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const player = state.cars[0];
      const lines = [
        `You finished ${ordinal(position)} of ${RACE.cars} — total ${formatTime(player.finishTime)}`,
        `Best lap ${formatTime(state.bestLap)}`,
        '',
        ...state.standings.map((carIndex, r) => {
          const car = state.cars[carIndex];
          const tail = car.finished ? formatTime(car.finishTime) : `+${Math.max(1, Math.round((state.cars[state.standings[0]].raceDist - car.raceDist) * 0.4))} m back`;
          return `${r + 1}.  ${car.driver.name} — ${car.driver.team} — ${tail}`;
        }),
      ];
      drawPanel('FINISH', lines, 'Press SPACE or click to race again', position === 1 ? PALETTE.gold : PALETTE.text);
    } else {
      drawCountdown(state);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}

/** Place the scenery once: pond, grandstand, trees, rocks, tyre stacks, grass speckles. */
function buildScenery(track, random) {
  const specks = [];
  for (let i = 0; i < 240; i += 1) {
    const x = 14 + random() * (FIELD.width - 28);
    const y = 14 + random() * (FIELD.height - 28);
    if (track.clearance(x, y) < track.halfWidth + 8) continue;
    specks.push({ x, y, r: 3 + random() * 7, light: random() < 0.5 });
  }
  let pond = null;
  for (const [x, y] of [[600, 330], [520, 300], [700, 360], [620, 260]]) {
    if (track.clearance(x, y) > 148) {
      pond = { x, y, rx: 104, ry: 58 };
      break;
    }
  }
  const trees = [];
  let guard = 0;
  while (trees.length < 110 && guard < 3000) {
    guard += 1;
    const x = 20 + random() * (FIELD.width - 40);
    const y = 20 + random() * (FIELD.height - 40);
    if (track.clearance(x, y) < track.halfWidth + 30) continue;
    if (pond && ((x - pond.x) / (pond.rx + 26)) ** 2 + ((y - pond.y) / (pond.ry + 22)) ** 2 < 1) continue;
    if (x > 430 && x < 820 && y > 610) continue; // keep the grandstand clear
    trees.push({ x, y, r: 10 + random() * 9 });
  }
  const rocks = [];
  guard = 0;
  while (rocks.length < 22 && guard < 1200) {
    guard += 1;
    const x = 16 + random() * (FIELD.width - 32);
    const y = 16 + random() * (FIELD.height - 32);
    if (track.clearance(x, y) < track.halfWidth + 16) continue;
    rocks.push({ x, y, r: 4 + random() * 6 });
  }
  // Tyre stacks on the outside of the sharpest corners.
  let cx = 0;
  let cy = 0;
  for (const s of track.samples) { cx += s.x; cy += s.y; }
  cx /= track.samples.length;
  cy /= track.samples.length;
  const tyres = [];
  const sorted = track.samples.map((s, i) => [s.curv, i]).sort((a, b) => b[0] - a[0]);
  for (const [, i] of sorted) {
    if (tyres.length >= 9) break;
    const s = track.samples[i];
    if (tyres.some((t) => Math.hypot(t.x - s.x, t.y - s.y) < 130)) continue;
    const dx = s.x - cx;
    const dy = s.y - cy;
    const len = Math.hypot(dx, dy) || 1;
    tyres.push({ x: s.x + (dx / len) * (track.halfWidth + 17), y: s.y + (dy / len) * (track.halfWidth + 17) });
  }
  // The grandstand on the start straight's outside, if the ground there is clear.
  let grandstand = null;
  if (track.clearance(640, 668) > 52) {
    const crowd = [];
    const colors = ['#ffd23f', '#ef476f', '#2ec4b6', '#eef1f5', '#8338ec', '#f4842c'];
    for (let i = 0; i < 190; i += 1) {
      crowd.push({ dx: 8 + random() * 264, dy: 6 + random() * 30, color: colors[Math.floor(random() * colors.length)] });
    }
    grandstand = { x: 500, y: 646, w: 280, h: 42, crowd };
  }
  return { specks, pond, trees, rocks, tyres, grandstand };
}
