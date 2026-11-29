// The screenshot scenes behind ?shot=start|build|play|win. Each one plays
// the real rules forward from a fresh world for a fixed number of steps,
// placing parts through the same world.placePart the player uses, so the
// frame is what a short game really looks like and the same seed always
// gives the same frame. No teleports, no staged scores: best is always 0
// (a fresh browser has no record yet), and the win scene only shows a win
// the ball earned by rolling into the basket on its own.

import { STEP } from './config.js';
import { SCREEN_PLAY, SCREEN_WIN } from './render.js';

function runSeconds(world, seconds) {
  for (let i = 0; i < seconds / STEP; i++) {
    world.step(STEP);
    if (world.state.won) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it, the
 * best score to show and a ghost preview to paint (build scene only).
 */
export function stageShot(name, world) {
  if (name === 'build') {
    world.loadLevel(3); // Bridge the Gap
    // A stepped bridge: planks at three different heights, not one long
    // overlapping line, so each board reads as its own board.
    world.state.rotation = 0;
    world.placePart('plank', 520, 610);
    world.placePart('plank', 650, 578);
    world.placePart('plank', 780, 610);
    world.state.rotation = 0;
    return { screen: SCREEN_PLAY, best: 0, ghost: { x: 700, y: 520, angle: 0, valid: true }, tool: 'plank' };
  }
  if (name === 'play') {
    world.loadLevel(4); // Topple the Tower
    // The player's own build: a bomb over the tower and an extra ball on
    // the ramp, so the frame shows the player's parts (PARTS 3/26), not
    // just the level's spawns, mid-collapse.
    world.placePart('bomb', 800, 300);
    world.placePart('ball', 180, 300);
    world.placePart('plank', 480, 600);
    world.toggleRun();
    // The steel ball rolls down the ramp and into the tower: catch it mid-collapse.
    runSeconds(world, 2.2);
    return { screen: SCREEN_PLAY, best: 0, tool: 'ball' };
  }
  if (name === 'win') {
    world.loadLevel(1); // First Roll
    // Honest win only: no parts at all, the ball rolls off the ledge and
    // into the basket by itself in ~6 s. If it somehow did not win, the
    // frame stays a play frame — never a teleported ball.
    world.toggleRun();
    runSeconds(world, 12);
    return { screen: world.state.won ? SCREEN_WIN : SCREEN_PLAY, best: 0, tool: 'plank' };
  }
  // Cover: a live sandbox yard mid-game, not the title panel — a tall crate
  // tower, a ramp plank, a rolling ball, a wheel, a bomb and a rocket
  // mid-flight, with the build toolbar visible.
  world.loadLevel(0);
  world.placePart('crate', 620, 590);
  world.placePart('crate', 620, 540);
  world.placePart('crate', 620, 490);
  world.placePart('crate', 670, 590);
  world.state.rotation = 0.5;
  world.placePart('plank', 640, 500);
  world.state.rotation = -0.4;
  world.placePart('rocket', 1000, 520);
  world.state.rotation = 0;
  world.placePart('ball', 760, 560);
  world.placePart('wheel', 860, 600);
  world.placePart('bomb', 980, 600);
  world.toggleRun();
  runSeconds(world, 0.8);
  return { screen: SCREEN_PLAY, best: 0, tool: 'plank' };
}
