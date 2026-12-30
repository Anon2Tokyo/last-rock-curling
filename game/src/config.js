// Last Rock — sheet geometry, teams and match constants.
// The rink is drawn top-down in a 1280x720 canvas. Distances are canvas pixels;
// the sheet is compressed compared with a real 45 m sheet so the whole end,
// from hack to house, stays readable in one view.

export const VIEW = { width: 1280, height: 720 };

export const SHEET = {
  left: 46,
  right: 1234,
  top: 168,
  bottom: 642,
  hackX: 132,          // delivery point
  hogX: 742,           // far hog line: a stone must fully cross it
  teeX: 1046,          // centre of the house
  backX: 1206,         // back line: stones past it are out
  centreY: 405,
  houseRadius: 118,    // the 12-foot ring
  stoneRadius: 17,
};

export const TEAMS = [
  {
    id: 'ember',
    name: 'EMBER',
    label: 'You',
    stone: '#e5482e',
    stoneDark: '#9c2a18',
    stoneLight: '#ff8a66',
    accent: '#ffb199',
  },
  {
    id: 'frost',
    name: 'FROST',
    label: 'Aurora AI',
    stone: '#1f7fd1',
    stoneDark: '#12548f',
    stoneLight: '#6fc3ff',
    accent: '#a8dcff',
  },
];

export const MATCH = {
  ends: 4,
  stonesPerEnd: 6,     // per team, per end: a brisk club game
};

export const PHYSICS = {
  friction: 57,        // px/s^2 of ice drag on an unswept stone
  sweptFriction: 36,   // sweeping polishes the pebble: the stone runs farther
  curl: 7.5,          // lateral pull from rotation, strongest as the stone dies
  sweptCurlFactor: 0.42,
  restitution: 0.93,   // stone-on-stone bounce
  stopSpeed: 4,        // below this a stone is at rest
  minSpeed: 235,       // softest delivery (a short guard)
  maxSpeed: 660,       // hardest delivery (a firm take-out)
};

// Weight zones shown on the delivery meter, as fractions of the speed range.
export const WEIGHT_ZONES = [
  { name: 'GUARD', from: 0.0, to: 0.15, colour: '#3d7ea6' },
  { name: 'DRAW', from: 0.15, to: 0.28, colour: '#2e9e6b' },
  { name: 'TEE', from: 0.28, to: 0.42, colour: '#c9a227' },
  { name: 'TAKE-OUT', from: 0.42, to: 1.0, colour: '#c2452d' },
];

export const DIFFICULTIES = [
  { name: 'Club', aimError: 0.0105, weightError: 0.045 },
  { name: 'Provincial', aimError: 0.0062, weightError: 0.028 },
  { name: 'World', aimError: 0.0034, weightError: 0.016 },
];
