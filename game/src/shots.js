// Screenshot scenes behind ?shot=title|play1|play3|win. Each scene plays the
// real game forward with an autopilot that uses the same click-to-walk
// routing a mouse player uses — route to the key, then to the exit — so the
// frame is a genuine moment of play: the fog, the half-filled map, the
// collected coins and the clock all come from the simulation itself. With a
// fixed ?seed=N the same scene always stages the same frame.

import { STEP } from './config.js';
import { SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const IDLE = { x: 0, y: 0 };
const MAX_STEPS = 60 * 240;

/** Walk toward the current goal (key, then exit) until stopWhen() is true. */
function walk(world, stopWhen) {
  const state = world.state;
  for (let i = 0; i < MAX_STEPS; i += 1) {
    if (stopWhen(state)) return;
    const routeDone = !state.route || state.routeIndex >= state.route.length;
    if (routeDone) {
      const goal = state.hasKey ? state.maze.exit : state.maze.key;
      if (!world.routeTo(goal.x, goal.y)) return;
    }
    world.step(STEP, IDLE);
    if (state.won) return;
  }
}

function stagePlay1(world) {
  world.loadLevel(0);
  // A mid-run frame with a story: the key is carried, most of the maze is
  // explored, and the player is on the way to the exit.
  walk(world, (state) => state.hasKey);
  const target = Math.floor(world.state.maze.solutionLength * 0.78);
  walk(world, (state) => state.steps >= target);
  return { screen: SCREEN_PLAY };
}

function stagePlay3(world) {
  world.loadLevel(2);
  walk(world, (state) => state.hasKey);
  const exitLeg = Math.floor(world.state.maze.solutionLength * 0.62);
  walk(world, (state) => state.steps >= exitLeg);
  return { screen: SCREEN_PLAY };
}

function stageWin(world) {
  world.loadLevel(1);
  walk(world, () => false);
  return { screen: SCREEN_WIN };
}

/** Set the world to the named scene and return the screen to draw. */
export function stageShot(name, world) {
  if (name === 'play1') return stagePlay1(world);
  if (name === 'play3') return stagePlay3(world);
  if (name === 'win') return stageWin(world);
  world.loadLevel(0);
  return { screen: SCREEN_TITLE };
}
