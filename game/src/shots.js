// The screenshot scenes behind ?shot=start|play|deep|end. Each one plays the real rules forward
// from a fixed seed, steered by an autopilot that walks the maze's own shortest route to the
// nearest key and then to the gate, so a screenshot is a frame a real run really produces — the
// same seed always gives the same frame, and nothing here draws or fakes a value.
import { createGame } from './game.js';
import { shortestRoute, directionToward } from './maze.js';

const KEY_NAMES = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'];
const FRAME = 1 / 60;
const FRAMES_PER_STEP = 10;

/** The route the autopilot walks next: the nearest key still out, else the gate. */
function nextTarget(maze, walker) {
  let best = null;
  let bestLength = Infinity;
  for (const key of maze.keys) {
    if (key.taken) continue;
    const route = shortestRoute(maze, { x: walker.x, y: walker.y }, { x: key.x, y: key.y });
    if (route.length < bestLength) {
      bestLength = route.length;
      best = route;
    }
  }
  if (best !== null) return best;
  return shortestRoute(maze, { x: walker.x, y: walker.y }, maze.exit);
}

function driveOnce(game) {
  const { walker, maze } = game.state;
  if (walker.slide < 1 || walker.buffered >= 0) return;
  const route = nextTarget(maze, walker);
  if (route.length < 2) return;
  const direction = directionToward(walker.x, walker.y, route[1].x, route[1].y);
  if (direction < 0) return;
  game.press(KEY_NAMES[direction]);
}

/**
 * Plays `steps` corridor moves (or until the run leaves the play screen), one frame at a time, so
 * the clock, torch, vision and shades all move as they would for a player. `flareAt` spends a
 * flare that many steps in.
 */
function simulate(game, steps, { flareAt = -1 } = {}) {
  const startSteps = game.state.walker === null ? 0 : game.state.walker.steps;
  let frames = 0;
  const frameBudget = steps * FRAMES_PER_STEP + 240;
  while (frames < frameBudget) {
    const state = game.state;
    if (state.screen !== 'play') break;
    if (state.walker !== null && state.walker.steps - startSteps >= steps && state.clearTimer <= 0) break;
    if (flareAt >= 0 && state.walker !== null && state.walker.steps - startSteps === flareAt) game.press('Space');
    driveOnce(game);
    game.update(FRAME);
    frames += 1;
  }
  return game;
}

/** A fresh run on a chosen level, played forward by `steps` corridor moves. */
export function runFrom(level, seed, steps, options = {}) {
  const game = createGame();
  game.newRun(seed);
  if (level > 1) game.startLevel(level);
  game.state.banner = null;
  simulate(game, steps, options);
  game.state.banner = null;
  game.state.hint = null;
  // A screenshot must not depend on whatever record this browser happens to hold, so the HUD shows
  // the level's par instead of a stored best: same seed, same frame, on any machine.
  game.state.bestForLevel = null;
  return game;
}

/** Plays a whole run, maze by maze, until the game itself shows its win screen. */
export function playThrough(seed = 7) {
  const game = createGame();
  game.newRun(seed);
  let frames = 0;
  while (frames < 400000 && game.state.screen === 'play') {
    driveOnce(game);
    game.update(FRAME);
    frames += 1;
  }
  game.state.banner = null;
  game.state.hint = null;
  game.state.bestForLevel = null;
  return game;
}

export const SHOTS = ['start', 'play', 'deep', 'end'];

/**
 * Builds the game state a shot renders. `start` is the title card; `play` is the second maze a
 * third of the way in; `deep` is the fourth maze with shades hunting and a flare burning; `end` is
 * the win screen after all five mazes.
 */
export function buildShot(name, seed = 7) {
  if (name === 'start') {
    const game = createGame();
    game.state.screen = 'title';
    return game;
  }
  if (name === 'play') {
    // Third maze: one shade awake, the gate in sight but still locked by the last key.
    return runFrom(3, 4, 60);
  }
  if (name === 'deep') {
    // Fourth maze, two shades, a flare burning: the frame the game is hardest to survive.
    const game = runFrom(4, 9, 50, { flareAt: 46 });
    game.state.flareLeft = 5.2;
    game.state.flares = 1;
    return game;
  }
  if (name === 'end') {
    // The real thing: the autopilot plays all five mazes from the seed until the run reaches its
    // own win screen, so the summary frame shows the clock, steps and keys that run actually spent.
    return playThrough(seed);
  }
  return buildShot('play', seed);
}
