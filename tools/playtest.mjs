// A headless self-test: plays the whole game with an autopilot that walks the maze's own shortest
// route, one frame at a time, and prints whether all five mazes can be finished and with how much
// torch left. It is the check that the levels are winnable before anything is submitted:
//   node tools/playtest.mjs [seed]
// Exit code 0 means every level was cleared and the run reached the gate.
import { createGame } from '../game/src/game.js';
import { shortestRoute, directionToward } from '../game/src/maze.js';

const KEYS = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'];
const FRAME = 1 / 60;
const MAX_FRAMES = 400000;

function target(maze, walker) {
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
  return best ?? shortestRoute(maze, { x: walker.x, y: walker.y }, maze.exit);
}

const seed = Number(process.argv[2] ?? '12345') || 12345;
const game = createGame();
game.newRun(seed);
let frames = 0;
let level = 1;
const cleared = [];
const started = Date.now();

while (frames < MAX_FRAMES && game.state.screen === 'play') {
  const state = game.state;
  if (state.walker.slide >= 1 && state.walker.buffered < 0) {
    const route = target(state.maze, state.walker);
    if (route.length >= 2) {
      const direction = directionToward(state.walker.x, state.walker.y, route[1].x, route[1].y);
      if (direction >= 0) game.press(KEYS[direction]);
    }
  }
  game.update(FRAME);
  frames += 1;
  if (game.state.level !== level) {
    cleared.push({ level, seconds: Number(game.state.clock.toFixed(1)), torchLeft: Number(game.state.torchLeft.toFixed(1)), steps: game.state.steps });
    level = game.state.level;
  }
}

cleared.push({ level, seconds: Number(game.state.clock.toFixed(1)), torchLeft: Number(game.state.torchLeft.toFixed(1)), steps: game.state.steps });
const won = game.state.screen === 'end' && game.state.won === true;
console.log(JSON.stringify({ seed, won, frames, wallMs: Date.now() - started, cleared }, null, 2));
if (!won) {
  console.error('run did not reach the gate');
  process.exitCode = 1;
}
