// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area
// that holds the whole circuit; the renderer scales it to the window, so no rule below depends
// on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The race: laps to finish, and how many cars take the grid (the player plus three rivals). */
export const RACE = { laps: 3, cars: 4, countdown: 3.2 };

/**
 * The circuit's centre line as control points the spline runs through, in the order the cars
 * travel: right along the bottom straight (the start/finish line sits on it), up the fast
 * right-hand sweeper, through the tight harbour hairpin at the top right, across the ridge,
 * down the left-hand esses and back to the straight. Screen coordinates, y down.
 */
export const TRACK_POINTS = [
  [430, 578], [690, 552], [915, 592], [1078, 478], [1026, 322], [1118, 196],
  [952, 112], [724, 168], [560, 92], [362, 128], [212, 258], [296, 402],
];

/** Half the road's width in pixels: the asphalt spans this far each side of the centre line. */
export const ROAD_HALF = 35;

export const CAR = {
  length: 34,
  width: 17,
  accel: 300,          // px/s^2 at full throttle
  brake: 430,          // px/s^2 of braking
  reverseAccel: 120,
  maxSpeed: 355,       // px/s on asphalt
  maxReverse: 90,
  grassMaxSpeed: 118,  // px/s the car can hold off the road
  drag: 0.55,          // rolling drag coefficient (1/s at speed)
  turnRate: 3.15,      // rad/s of steering at full lock and low speed
  grip: 11,            // how fast sideways slide is killed, per second (lower when drifting)
  driftGrip: 3.2,
};

/** Pixels per second shown as kilometres per hour on the speed readout. */
export const KMH_PER_PX = 0.55;

export const DRIVERS = [
  { name: 'YOU', team: 'Solstice Seven', color: '#ffd23f', trim: '#1d3557', style: 0 },
  { name: 'K. VANE', team: 'Vane Corse', color: '#2ec4b6', trim: '#083b3a', style: 1 },
  { name: 'R. OKAFOR', team: 'Okafor Works', color: '#ef476f', trim: '#4a0e24', style: 2 },
  { name: 'M. LINDQVIST', team: 'Lindqvist Norr', color: '#8338ec', trim: '#2a0a54', style: 3 },
];

export const PALETTE = {
  backdrop: '#0d1410',
  grassA: '#3e7d3a',
  grassB: '#377133',
  grassDark: '#2c5c29',
  grassLight: '#4c8f45',
  asphalt: '#3c4048',
  asphaltEdge: '#2b2e35',
  kerbRed: '#d64541',
  kerbWhite: '#eef1f5',
  lineWhite: '#e8ecf1',
  sand: '#cbb37e',
  water: '#3d7ea6',
  waterLight: '#57a7cc',
  tree: '#26532a',
  treeLight: '#35703a',
  panel: 'rgba(13, 20, 16, 0.82)',
  panelEdge: 'rgba(255, 255, 255, 0.16)',
  text: '#f2f5ef',
  muted: '#aebba9',
  gold: '#ffd23f',
  red: '#ff5a4e',
  green: '#59d977',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the player's best lap is kept between visits (this browser only). */
export const BEST_KEY = 'solstice-circuit.best-lap';
