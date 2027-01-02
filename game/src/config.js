// Last Rock — sheet geometry, teams, match constants and tuning.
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
  curl: 9.5,          // lateral pull from rotation, strongest as the stone dies
  sweptCurlFactor: 0.42,
  restitution: 0.93,   // stone-on-stone bounce
  stopSpeed: 4,        // below this a stone is at rest
  minSpeed: 235,       // softest delivery (a short guard)
  maxSpeed: 660,       // hardest delivery (a firm take-out)
  spinDecay: 0.82,     // fraction of rotation kept per second — handle settles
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

// ---- Game modes ----------------------------------------------------------
// Each mode gets its own match flow in main.js. The sheet physics are shared.

export const MODES = {
  match: {
    label: 'Quick Match',
    desc: 'Four ends vs the AI skip, hammer and all.',
    ends: 4,
  },
  tournament: {
    label: 'Tournament',
    desc: 'Beat three AI skips, lift the Aurora Cup.',
    ends: 4,
    rounds: 3,
  },
  challenge: {
    label: 'Challenge',
    desc: 'Five set-piece shot puzzles, scored by precision.',
    ends: 0,   // challenge uses a different flow
  },
  hotseat: {
    label: 'Hot Seat',
    desc: 'Two players, one keyboard, alternating at the hack.',
    ends: 4,
  },
  practice: {
    label: 'Practice',
    desc: 'Free drill with eight stones. No scoring pressure.',
    ends: 0,
  },
};

// Tournament opponent ladder — names, colours and skill.
export const OPPONENTS = [
  { name: 'GLACIER', stone: '#5a8fb5', stoneDark: '#2e5a7a', stoneLight: '#9cd0f0', accent: '#c0e0f5', difficulty: 0 },
  { name: 'NEVE',    stone: '#7b6fb0', stoneDark: '#443a70', stoneLight: '#c4b0f0', accent: '#e0d0f8', difficulty: 1 },
  { name: 'AURORA',  stone: '#1f7fd1', stoneDark: '#12548f', stoneLight: '#6fc3ff', accent: '#a8dcff', difficulty: 2 },
];

// Challenge levels — set-piece shots graded by how close the result is to the goal.
export const CHALLENGES = [
  {
    name: 'Draw to the Button',
    brief: 'Throw one stone. Stop closest to the button.',
    stones: [],
    goal: 'button',
    shotsAllowed: 1,
    par: 300,
  },
  {
    name: 'Peel the Guard',
    brief: 'Knock the centre guard out of play. Do not score yourself.',
    stones: [
      { team: 1, x: SHEET.teeX - 200, y: SHEET.centreY, angle: -0.2 },
      { team: 1, x: SHEET.teeX + 30, y: SHEET.centreY, angle: 0.4 },
    ],
    goal: 'peel',
    shotsAllowed: 1,
    par: 0,
  },
  {
    name: 'Run the Double',
    brief: 'Hit your own guard to drive it into the rival shot and clear both.',
    stones: [
      { team: 0, x: SHEET.teeX - 190, y: SHEET.centreY + 12, angle: 0.2 },
      { team: 1, x: SHEET.teeX - 12, y: SHEET.centreY - 20, angle: -0.5 },
      { team: 1, x: SHEET.teeX + 60, y: SHEET.centreY + 30, angle: 0.8 },
    ],
    goal: 'double',
    shotsAllowed: 1,
    par: 0,
  },
  {
    name: 'Tap and Stick',
    brief: 'Nudge the rival stone back but keep yours in the house.',
    stones: [
      { team: 1, x: SHEET.teeX + 10, y: SHEET.centreY, angle: 0.4 },
    ],
    goal: 'tap',
    shotsAllowed: 1,
    par: 0,
  },
  {
    name: 'Come-Around Draw',
    brief: 'Draw around the corner guard to sit shot behind it.',
    stones: [
      { team: 1, x: SHEET.teeX - 180, y: SHEET.centreY + 76, angle: -0.3 },
      { team: 1, x: SHEET.teeX + 20, y: SHEET.centreY, angle: 0.5 },
    ],
    goal: 'comearound',
    shotsAllowed: 1,
    par: 200,
  },
];

// Shot-type hints the skip can call, shown as labels during aim.
export const SHOT_TYPES = [
  { id: 'guard', label: 'GUARD', desc: 'Stop short of the house to protect a shot' },
  { id: 'draw', label: 'DRAW', desc: 'Finish in the house, close to the button' },
  { id: 'takeout', label: 'TAKE-OUT', desc: 'Knock a rival stone out of play' },
  { id: 'raise', label: 'RAISE', desc: 'Push your own guard back into the house' },
  { id: 'freeze', label: 'FREEZE', desc: 'Nose up to a rival stone, no movement' },
];

// Settings persisted to localStorage.
export const DEFAULT_SETTINGS = {
  volume: 0.5,
  quality: 'high',     // high | medium | low
  aimLine: true,       // show the dotted preview path
  shotHints: true,     // show skip's shot-type call
};

// Achievements unlocked by play.
export const ACHIEVEMENTS = [
  { id: 'first_win',   name: 'First Stone',   desc: 'Win your first match.' },
  { id: 'blank_end',   name: 'Tactician',      desc: 'Blank an end while holding the hammer.' },
  { id: 'steal',       name: 'Thief',          desc: 'Steal a point without the hammer.' },
  { id: 'three_spot',  name: 'Three-Spot',     desc: 'Score three in a single end.' },
  { id: 'champ',       name: 'Aurora Cup',     desc: 'Win the tournament.' },
  { id: 'surgical',    name: 'Surgeon',        desc: 'Finish a challenge on the button.' },
  { id: 'sweeper',     name: 'Sweep Sergeant', desc: 'Sweep for five seconds across a match.' },
  { id: 'shutout',     name: 'Frozen Out',     desc: 'Win a match without conceding.' },
];
