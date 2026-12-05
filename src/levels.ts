// Legend: # wall · . air · S spawn · E dock (exit) · ^ spikes · = one-way platform
// a/b plates · c/d one-shot timer buttons (power channel a/b for `timer` ticks)
// A/B doors (open while channel a/b is on) · X/Y lasers (off while channel a/b is on) · > < conveyor belts
export interface LiftDef { x: number; y: number; w?: number; toX?: number; toY: number; period?: number; ch?: number; speed?: number; }
export interface LevelDef {
  name: string;
  hint: string;
  tapes: number;     // max takes you may commit
  parTakes: number;  // gear for <= this many takes
  parTime: number;   // gear for finishing the final run in <= seconds
  map: string[];
  lifts?: LiftDef[];
  timer?: number;
}

const open = (n: number, row = '#............................#') => Array(n).fill(row);

export const LEVELS: LevelDef[] = [
  {
    name: 'BOOT SEQUENCE',
    hint: 'A/D or ←/→ to move · SPACE to jump · reach the charging dock',
    tapes: 0, parTakes: 0, parTime: 6,
    map: [
      '##############################',
      ...open(12),
      '#..........##.........#......#',
      '#S.........##.....^^..#....E.#',
      '##############################',
      '##############################',
    ],
  },
  {
    name: 'HOLD',
    hint: 'Stand on the plate and press R to commit a TAKE. Your echo will hold it.',
    tapes: 1, parTakes: 1, parTime: 5,
    map: [
      '##############################',
      ...open(13, '#...............A............#'),
      '#S...a..........A..........E.#',
      '##############################',
      '##############################',
    ],
  },
  {
    name: 'STEP',
    hint: 'Too tall to jump. Commit a take beside the wall: a finished echo freezes solid.',
    tapes: 1, parTakes: 1, parTime: 7,
    map: [
      '##############################',
      ...open(11),
      '#.............##.............#',
      '#.............##.............#',
      '#S............##..........E..#',
      '##############################',
      '##############################',
    ],
  },
  {
    name: 'STACK',
    hint: 'Echoes replay your exact path, then freeze. Stand on one, then teach another.',
    tapes: 2, parTakes: 2, parTime: 9,
    map: [
      '##############################',
      ...open(10),
      '#..............##............#',
      '#..............##............#',
      '#..............##............#',
      '#S.............##.........E..#',
      '##############################',
      '##############################',
    ],
  },
  {
    name: 'RELAY',
    hint: 'One echo per plate. Z undoes your last take, ENTER restarts the run.',
    tapes: 2, parTakes: 2, parTime: 5,
    map: [
      '##############################',
      ...open(13, '#.........A........B.........#'),
      '#S..a.....A..b.^^..B......E..#',
      '##############################',
      '##############################',
    ],
  },
  {
    name: 'FREEZE FRAME',
    hint: 'Takes freeze wherever they end — even in mid-air. Press R while falling.',
    tapes: 1, parTakes: 1, parTime: 6,
    map: [
      '##############################',
      ...open(10),
      '#S....................E......#',
      '#########......###############',
      '#########......###############',
      '#########^^^^^^###############',
      '##############################',
      '##############################',
    ],
  },
  {
    name: 'LASER LEDGE',
    hint: 'The plate up there kills the laser. Echoes are recordings: lasers cannot hurt them.',
    tapes: 2, parTakes: 2, parTime: 7,
    map: [
      '##############################',
      ...open(10, '#...................X........#'),
      '#....a..............X........#',
      '#...####............X........#',
      '#...####............X........#',
      '#S..####............X.....E..#',
      '##############################',
      '##############################',
    ],
  },
  {
    name: 'TOWER',
    hint: 'Freeze takes in the air to build a staircase. Echo tops must be within one jump.',
    tapes: 3, parTakes: 2, parTime: 10,
    map: [
      '##############################',
      ...open(7),
      '#.......................E....#',
      '#....................#########',
      ...open(4),
      '#S...........................#',
      '##############################',
      '##############################',
    ],
  },
  {
    name: 'OPEN LOOP',
    hint: 'Hold the door, then freeze a bridge over the pit. Plan your takes.',
    tapes: 3, parTakes: 2, parTime: 7,
    map: [
      '##############################',
      ...open(13, '#.......A....................#'),
      '#S.a....A................E...#',
      '############^^^^^^############',
      '##############################',
    ],
  },
  {
    name: 'FINAL CALIBRATION',
    hint: 'Everything you have learned. Door, ledge, laser, wall.',
    tapes: 5, parTakes: 4, parTime: 13,
    map: [
      '##############################',
      ...open(10, '#......A.........Y...........#'),
      '#......A...b.....Y....##.....#',
      '#......A..###....Y....##.....#',
      '#......A..###....Y....##.....#',
      '#S..a..A..###....Y....##..E..#',
      '##############################',
      '##############################',
    ],
  },
];
