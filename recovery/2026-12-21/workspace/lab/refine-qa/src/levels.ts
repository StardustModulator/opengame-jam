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
  security?: number; // 1..3 alignment gates
  sector?: number;
}

const open = (n: number, row = '#............................#') => Array(n).fill(row);

const training: LevelDef[] = [
  {
    name: 'BOOT SEQUENCE',
    hint: 'A/D or ←/→ to move · SPACE to jump · reach the iris · E on the lit band',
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
    hint: 'Walk onto the plate, then press R to commit a TAKE. Your echo will hold it.',
    tapes: 1, parTakes: 1, parTime: 6,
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
    tapes: 1, parTakes: 1, parTime: 9,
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
    tapes: 2, parTakes: 2, parTime: 12,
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
    name: 'BELT DRIVE',
    hint: 'Belts drag you, but echoes are replays: they hold whatever spot you recorded.',
    tapes: 1, parTakes: 1, parTime: 7,
    map: [
      '##############################',
      '#...................A........#',
      '#...................A........#',
      '#...................A........#',
      '#...................A........#',
      '#...................A........#',
      '#...................A........#',
      '#...................A........#',
      '#...................A........#',
      '#...................A........#',
      '#...................A........#',
      '#...................A........#',
      '#...................A........#',
      '#...................A........#',
      '#S.^^....a..........A......E.#',
      '#####<<<<<<<<<<#####>>>>>>>###',
      '##############################',
    ],
  },
  {
    name: 'RELAY',
    hint: 'One echo per plate. Z undoes your last take, ENTER restarts the run.',
    tapes: 2, parTakes: 2, parTime: 6,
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
    tapes: 1, parTakes: 1, parTime: 7,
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
    tapes: 2, parTakes: 2, parTime: 8,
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
    name: 'POWER LIFT',
    hint: 'The plate powers the lift. Echoes keep your timing: wait before you step on.',
    tapes: 1, parTakes: 1, parTime: 10,
    lifts: [{ x: 19, y: 14.6, toY: 9, ch: 0, speed: 1.1 }],
    map: [
      '##############################',
      '#............................#',
      '#............................#',
      '#............................#',
      '#............................#',
      '#............................#',
      '#............................#',
      '#............................#',
      '#.........................E..#',
      '#.....................########',
      '#............................#',
      '#............................#',
      '#............................#',
      '#............................#',
      '#S........a..................#',
      '##############################',
      '##############################',
    ],
  },
  {
    name: 'ONE-SHOT',
    hint: 'Buttons open the door only for a moment. Let an echo press it while you wait.',
    tapes: 1, parTakes: 1, parTime: 7,
    timer: 150,
    map: [
      '##############################',
      '#........................A...#',
      '#........................A...#',
      '#........................A...#',
      '#........................A...#',
      '#........................A...#',
      '#........................A...#',
      '#........................A...#',
      '#........................A...#',
      '#........................A...#',
      '#........................A...#',
      '#........................A...#',
      '#........................A...#',
      '#........................A...#',
      '#.c..........S...........A.E.#',
      '##############################',
      '##############################',
    ],
  },
  {
    name: 'DOUBLE TAP',
    hint: 'Two buttons, two doors. Can one echo press both?',
    tapes: 2, parTakes: 1, parTime: 4,
    timer: 150,
    map: [
      '##############################',
      '#...................A....B...#',
      '#...................A....B...#',
      '#...................A....B...#',
      '#...................A....B...#',
      '#...................A....B...#',
      '#...................A....B...#',
      '#...................A....B...#',
      '#...................A....B...#',
      '#...................A....B...#',
      '#...................A....B...#',
      '#...................A....B...#',
      '#...................A....B...#',
      '#...................A....B...#',
      '#.c.d.......S.......A....B.E.#',
      '##############################',
      '##############################',
    ],
  },
  {
    name: 'PIGGYBACK',
    hint: 'The lift alone falls short. Ride it up, press R at the top, then ride again and hop onto your echo.',
    tapes: 1, parTakes: 1, parTime: 10,
    lifts: [{ x: 18, y: 14.6, w: 3, toY: 10, period: 240 }],
    map: [
      '##############################',
      '#............................#',
      '#............................#',
      '#............................#',
      '#............................#',
      '#............................#',
      '#.........................E..#',
      '#....................#########',
      '#............................#',
      '#............................#',
      '#............................#',
      '#............................#',
      '#............................#',
      '#............................#',
      '#S...........................#',
      '##############################',
      '##############################',
    ],
  },
  {
    name: 'RUSH HOUR',
    hint: 'The belt fights you and the door will not wait. Time the button.',
    tapes: 1, parTakes: 1, parTime: 7,
    timer: 210,
    map: [
      '##############################',
      '#.....................A......#',
      '#.....................A......#',
      '#.....................A......#',
      '#.....................A......#',
      '#.....................A......#',
      '#.....................A......#',
      '#.....................A......#',
      '#.....................A......#',
      '#.....................A......#',
      '#.....................A......#',
      '#.....................A......#',
      '#.....................A......#',
      '#.....................A......#',
      '#..cS.....^.....^.....A....E.#',
      '######<<<<#<<<<<#<<<<<########',
      '##############################',
    ],
  },
  {
    name: 'UPSWING',
    hint: 'Jump and press R on the way UP: the echo freezes in mid-air, even over spikes. Step on it.',
    tapes: 2, parTakes: 1, parTime: 9,
    map: [
      '##############################',
      ...open(9),
      '#........................E...#',
      '#...................##########',
      ...open(2),
      '#S................^^.........#',
      '##############################',
      '##############################',
    ],
  },
  {
    name: 'TOWER',
    hint: 'Freeze takes in the air to build a staircase. Echo tops must be within one jump.',
    tapes: 3, parTakes: 2, parTime: 14,
    map: [
      '##############################',
      ...open(8),
      '#.......................E....#',
      '#....................#########',
      ...open(3),
      '#S...........................#',
      '##############################',
      '##############################',
    ],
  },
  {
    name: 'SHAFT',
    hint: 'The laser cuts the shaft. Hold it off, then build up from the lift.',
    tapes: 3, parTakes: 2, parTime: 12,
    lifts: [{ x: 19, y: 14.6, w: 3, toY: 10, period: 320 }],
    map: [
      '##############################',
      '#............................#',
      '#............................#',
      '#............................#',
      '#............................#',
      '#............................#',
      '#.........................E..#',
      '#.....................########',
      '#............................#',
      '#XXXXXXXXXXXXXXXXXXXXXXXXXXXX#',
      '#............................#',
      '#............................#',
      '#............................#',
      '#............................#',
      '#S.a.........................#',
      '##############################',
      '##############################',
    ],
  },
  {
    name: 'BELTWAY',
    hint: 'Belts, a pit, a wall and a door. Two takes.',
    tapes: 2, parTakes: 2, parTime: 12,
    map: [
      '##############################',
      '#......................A.....#',
      '#......................A.....#',
      '#......................A.....#',
      '#......................A.....#',
      '#......................A.....#',
      '#......................A.....#',
      '#......................A.....#',
      '#......................A.....#',
      '#......................A.....#',
      '#......................A.....#',
      '#......................A.....#',
      '#................##....A.....#',
      '#................##....A.....#',
      '#S........^^..a..##....A...E.#',
      '####<<<<<<##<<<<<##<<<<#######',
      '##############################',
    ],
  },
  {
    name: 'OPEN LOOP',
    hint: 'Hold the door, then freeze a bridge over the pit. Plan your takes.',
    tapes: 3, parTakes: 2, parTime: 8,
    map: [
      '##############################',
      ...open(13, '#.......A....................#'),
      '#S.a....A................E...#',
      '############^^^^^^############',
      '##############################',
    ],
  },
  {
    name: 'DRY RUN',
    hint: 'Hold the door, build a step, switch off the laser.',
    tapes: 3, parTakes: 3, parTime: 12,
    map: [
      '##############################',
      '#.......A...........Y........#',
      '#.......A...........Y........#',
      '#.......A...........Y........#',
      '#.......A...........Y........#',
      '#.......A...........Y........#',
      '#.......A...........Y........#',
      '#.......A...........Y........#',
      '#.......A...........Y........#',
      '#.......A...........Y........#',
      '#.......A...........Y........#',
      '#.......A.....b.....Y........#',
      '#.......A....###....Y........#',
      '#.......A....###....Y........#',
      '#S..a...A....###....Y....E...#',
      '##############################',
      '##############################',
    ],
  },
  {
    name: 'FINAL CALIBRATION',
    hint: 'Door, ledge, laser, wall. Leave yourself four footholds.',
    tapes: 5, parTakes: 4, parTime: 17,
    map: [
      '##############################',
      ...open(10, '#......A.........Y...........#'),
      '#......A...b.....Y...........#',
      '#......A..###....Y....##.....#',
      '#......A..###....Y....##.....#',
      '#S..a..A..###....Y....##..E..#',
      '##############################',
      '##############################',
    ],
  },
];
// The blackout campaign. Coordinates are tile-space. Strokes: [x, y, glyphs] or [x,y,one glyph,vertical count].
type Stroke = [number, number, string, number?];
function room(name:string, hint:string, tapes:number, parTime:number, strokes:Stroke[]):LevelDef {
  const grid = Array.from({length:17},(_,y)=>Array.from({length:30},(_,x):string=>
    !x || x===29 || !y || y>=15 ? '#' : '.'));
  grid[14][1]='S';
  for (const [x,y,pattern,n] of strokes) {
    if (n) for (let k=0;k<n;k++) grid[y+k][x]=pattern;
    else for (const [i,c] of [...pattern].entries()) grid[y][x+i]=c;
  }
  return {name,hint,tapes,parTime,parTakes:tapes,map:grid.map(row=>row.join(''))};
}
const blackout = [
  room('INDUCTION','The striped coil throws you high. Steer through cores 1 → 2 before extraction.',0,9,[
    [6,14,'!'],[8,14,'^^^^^^^^^^^^^^^^^^^^'],[9,11,'########'],[11,10,'1'],[15,10,'!'],[18,7,'###########'],[21,6,'2'],[27,6,'E']]),
  room('VEIL','Face violet mesh from one tile away. Tap SHIFT to phase through it.',0,8,[
    [8,1,'~',14],[11,14,'1'],[15,14,'^^'],[21,1,'~',14],[27,14,'E']]),
  room('TIDAL LOCK','Amber shutters cycle. Record the first circuit, then slip between pulses.',1,10,[
    [4,14,'a'],[8,1,'A',14],[12,1,'|',14],[16,14,'1'],[21,1,'|',14],[26,14,'E']]),
  room('SHATTER','Glass gives way under your weight. Keep moving after the first plate.',1,10,[
    [4,14,'a'],[7,1,'A',14],[9,15,'%%%%%%%%%%%%%%%%'],[9,16,'................'],[12,14,'1'],[15,14,'^^'],[21,14,'2'],[27,14,'E']]),
  room('BACKFEED','Take the far core first, then double back. Your recording can hold the east door.',1,15,[
    [4,14,'2'],[8,14,'##'],[13,14,'^^'],[19,14,'1'],[21,14,'a'],[24,1,'A',14],[27,14,'E']]),
  room('DEAD DROP','Leave an echo below. Use the launch coil to reach the upper pressure switch.',2,13,[
    [3,14,'a'],[6,1,'A',14],[9,14,'!'],[12,11,'########'],[16,10,'b'],[19,10,'1'],[23,1,'Y',14],[25,14,'2.E']]),
  room('FOLD','Violet rings are bidirectional. Steer LEFT after the fold.',1,11,[
    [4,14,'a'],[8,9,'A',6],[12,14,'1'],[19,14,'@'],[1,8,'###########################'],[23,7,'@'],[16,7,'^^'],[12,7,'2'],[4,7,'E']]),
  room('SWITCHBACK','Climb the turbine stack. Reverse at the crest, then climb again.',0,13,[
    [21,14,'!'],[24,11,'#####'],[26,10,'1'],[23,10,'!'],[8,6,'#############'],[14,5,'2'],[10,5,'E'],[14,14,'^^']]),
  room('FLASHPOINT','Chain dashes through paired veils. A blue capacitor instantly recharges SHIFT.',1,11,[
    [3,14,'a'],[6,1,'A',14],[10,1,'~',14],[12,14,'+'],[14,1,'~',14],[17,14,'1'],[20,14,'^^'],[24,1,'|',14],[27,14,'E']]),
  room('HIGH TREASON','First power the airlock. Then tape the switch high above the ring.',2,14,[
    [4,14,'a'],[8,10,'A',5],[11,14,'@'],[23,8,'@'],[5,9,'######################'],[19,8,'b'],[14,1,'B',8],[10,8,'^^'],[6,8,'1'],[2,8,'E'],[2,9,'###']]),
  room('SPLINTER','Two tapes. Cross the fracture without stopping. The last coil points up.',2,15,[
    [3,14,'a'],[6,1,'A',14],[8,15,'%%%%%%%%%%%%%'],[8,16,'.............'],[11,14,'1'],[14,14,'^^'],[19,14,'b'],[21,1,'Y',14],[23,14,'!'],[26,11,'###'],[27,10,'E']]),
  room('CROSSFIRE','Steal both circuits. Cross the amber grid and burst through violet.',2,15,[
    [4,14,'a'],[7,1,'A',14],[10,1,'|',14],[13,14,'b'],[16,1,'B',14],[19,1,'~',14],[23,14,'^^'],[27,14,'E']]),
  room('UNDERTOW','The upper relay feeds a one-way descent. Grab all three cores.',1,16,[
    [4,14,'a'],[6,10,'A',5],[9,14,'@'],[24,7,'@'],[7,8,'#####################'],[21,7,'1'],[18,1,'|',7],[14,7,'^^'],[9,7,'2'],[5,11,'#####'],[5,10,'3'],[10,10,'E'],[10,11,'##']]),
  room('DOUBLE HELIX','Rehearse the upper circuit. On the return pass, chain the phase meshes.',2,17,[
    [4,14,'a'],[7,9,'A',6],[11,14,'@'],[25,7,'@'],[1,8,'###########################'],[21,7,'b'],[18,1,'B',7],[15,1,'~',7],[13,7,'+'],[11,1,'~',7],[9,7,'1'],[6,7,'^^'],[2,7,'E']]),
  room('EVENT HORIZON','One tape for the door. Another for the beam. Do not stall on the glass.',2,18,[
    [4,14,'a'],[7,1,'A',14],[11,14,'!'],[14,11,'#####'],[16,10,'b'],[18,10,'1'],[20,1,'Y',14],[19,15,'%%%%%%%'],[19,16,'.......'],[22,1,'~',14],[25,14,'2'],[27,14,'E']]),
  room('BLACKOUT','Restore three cores. Hold two circuits. Break the last seal.',2,22,[
    [4,14,'a'],[7,10,'A',5],[9,14,'1'],[12,14,'@'],[26,8,'@'],[1,9,'############################'],[22,8,'b'],[19,1,'B',8],[16,6,'|',3],[13,8,'2'],[10,6,'~',3],[8,8,'+'],[6,6,'~',3],[3,8,'!'],[6,5,'#############'],[9,4,'3'],[12,4,'^^'],[16,4,'E']]),
];
const route = [
  'BOOT SEQUENCE', 'HOLD', 'INDUCTION', 'STEP', 'VEIL', 'STACK',
  'BELT DRIVE', 'RELAY', 'TIDAL LOCK', 'FREEZE FRAME', 'SHATTER', 'BACKFEED',
  'LASER LEDGE', 'POWER LIFT', 'DEAD DROP', 'ONE-SHOT', 'FOLD', 'DOUBLE TAP',
  'PIGGYBACK', 'RUSH HOUR', 'SWITCHBACK', 'UPSWING', 'FLASHPOINT', 'TOWER',
  'HIGH TREASON', 'SHAFT', 'BELTWAY', 'SPLINTER', 'OPEN LOOP', 'CROSSFIRE',
  'DRY RUN', 'UNDERTOW', 'FINAL CALIBRATION', 'DOUBLE HELIX', 'EVENT HORIZON', 'BLACKOUT',
];
export const LEVELS: LevelDef[] = route.map((name,i)=>{
  const room = [...training,...blackout].find(l=>l.name===name)!;
  const security = i<6 ? 1 : i<24 ? 2 : 3;
  return {...room, sector:Math.floor(i/6),security, parTime:room.parTime+security};
});
