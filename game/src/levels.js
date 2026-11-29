// Tumbleworks levels: five build challenges plus a free sandbox.
// Each level names its statics (platforms, walls, ledges), the bodies it
// starts with, the goal that wins it, and the parts-perfect par for stars.
// Nothing here steps physics or draws; world.js turns these into a scene.

export const LEVELS = [
  {
    id: 'sandbox',
    name: 'Free Sandbox',
    sub: 'No goal — just build, drop and smash things',
    par: 0,
    tools: ['select', 'ball', 'plank', 'wheel', 'crate', 'spring', 'rope', 'rocket', 'bomb', 'bolt', 'erase'],
    statics: [
      { shape: 'box', w: 1280, h: 80, x: 640, y: 680, color: '#8a6b46' },
    ],
    spawns: [
      { part: 'ball', x: 300, y: 500, label: 'ball' },
      { part: 'crate', x: 420, y: 560, label: 'cargo' },
      { part: 'plank', x: 560, y: 560, angle: 0.2, label: '' },
    ],
    links: [],
    goal: null,
    hint: 'Try it: stack a tower, then drop a bomb on it. Space runs the world.',
  },
  {
    id: 'first-roll',
    name: '1 · First Roll',
    sub: 'Get the steel ball into the basket',
    par: 3,
    tools: ['select', 'ball', 'plank', 'bolt', 'erase'],
    statics: [
      { shape: 'box', w: 1280, h: 80, x: 640, y: 680, color: '#8a6b46' },
      // Slightly tilted, so the ball rolls off to the right on its own.
      { shape: 'box', w: 220, h: 24, x: 190, y: 400, angle: 0.15, color: '#7a5a38' },
    ],
    spawns: [
      { part: 'ball', x: 190, y: 350, label: 'ball' },
    ],
    links: [],
    goal: { type: 'zone', label: 'ball', x: 1020, y: 540, w: 160, h: 100, name: 'the basket' },
    hint: 'The ball rolls off the ledge by itself — just press Space. A ramp only slows it down.',
  },
  {
    id: 'over-wall',
    name: '2 · Over the Wall',
    sub: 'Get the crate onto the flag platform',
    par: 4,
    tools: ['select', 'plank', 'spring', 'rocket', 'crate', 'bolt', 'erase'],
    statics: [
      { shape: 'box', w: 1280, h: 80, x: 640, y: 680, color: '#8a6b46' },
      { shape: 'box', w: 44, h: 180, x: 640, y: 550, color: '#6b5a8a' },
      { shape: 'box', w: 320, h: 24, x: 1040, y: 560, color: '#7a5a38' },
    ],
    spawns: [
      { part: 'crate', x: 220, y: 590, label: 'cargo' },
    ],
    links: [],
    goal: { type: 'zone', label: 'cargo', x: 880, y: 380, w: 320, h: 180, name: 'the flag platform' },
    hint: 'Strap a rocket to the crate, tilt it just right, and hop it over the wall.',
  },
  {
    id: 'bridge-gap',
    name: '3 · Bridge the Gap',
    sub: 'Roll the cart across the pit to the flag',
    par: 5,
    tools: ['select', 'ball', 'plank', 'wheel', 'spring', 'rocket', 'bolt', 'rope', 'erase'],
    statics: [
      { shape: 'box', w: 520, h: 80, x: 260, y: 680, color: '#8a6b46' },
      { shape: 'box', w: 520, h: 80, x: 1020, y: 680, color: '#8a6b46' },
    ],
    spawns: [
      { part: 'crate', x: 220, y: 580, label: 'cargo' },
      { part: 'wheel', x: 200, y: 620, label: '' },
      { part: 'wheel', x: 244, y: 620, label: '' },
    ],
    links: [
      { a: 0, b: 1, type: 'pin' },
      { a: 0, b: 2, type: 'pin' },
    ],
    goal: { type: 'zone', label: 'cargo', x: 1050, y: 540, w: 200, h: 100, name: 'the flag' },
    hint: 'Bolt planks into a bridge — bolts grip the cliffs too — then push the cart across.',
  },
  {
    id: 'topple-tower',
    name: '4 · Topple the Tower',
    sub: 'Knock every block off the ledge',
    par: 4,
    tools: ['select', 'ball', 'plank', 'rope', 'bomb', 'bolt', 'erase'],
    statics: [
      { shape: 'box', w: 1280, h: 80, x: 640, y: 680, color: '#8a6b46' },
      // A steep gantry ramp, running all the way down to the ground: the
      // steel ball rolls down it and straight into the tower.
      { shape: 'box', w: 660, h: 24, x: 400, y: 496, angle: 0.426, color: '#7a5a38' },
      { shape: 'box', w: 24, h: 176, x: 250, y: 552, color: '#5a4a6a' },
      { shape: 'box', w: 24, h: 62, x: 600, y: 608, color: '#5a4a6a' },
    ],
    spawns: [
      { part: 'crate', x: 860, y: 617, label: 'tower' },
      { part: 'crate', x: 910, y: 617, label: 'tower' },
      { part: 'crate', x: 885, y: 571, label: 'tower' },
      { part: 'crate', x: 885, y: 525, label: 'tower' },
      { part: 'crate', x: 885, y: 479, label: 'tower' },
      { part: 'crate', x: 885, y: 433, label: 'tower' },
      { part: 'ball', x: 130, y: 340, label: 'wrecker' },
    ],
    links: [],
    goal: { type: 'topple', label: 'tower', name: 'the tower' },
    hint: 'The steel ball rolls down the ramp — straight into the tower. Add more balls, or a bomb.',
  },
  {
    id: 'star-sled',
    name: '5 · Star Sled',
    sub: 'Fly a build up to the star',
    par: 6,
    tools: ['select', 'ball', 'plank', 'wheel', 'crate', 'spring', 'rope', 'rocket', 'bomb', 'bolt', 'erase'],
    statics: [
      { shape: 'box', w: 1280, h: 80, x: 640, y: 680, color: '#8a6b46' },
      { shape: 'box', w: 200, h: 24, x: 200, y: 520, color: '#7a5a38' },
    ],
    spawns: [
      { part: 'plank', x: 200, y: 490, label: 'sled' },
    ],
    links: [],
    goal: { type: 'zone', label: '', x: 900, y: 160, w: 220, h: 220, name: 'the star', anyBody: true },
    hint: 'One rocket, tilted just right, lifts the sled to the star — two rockets overshoot!',
  },
];
