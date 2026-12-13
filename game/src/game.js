// The run itself: the screen the game is on, the clock, the torch that burns down as you walk,
// the keys you pick up, the flares you spend, the shades that hunt you and the gate that ends the
// level. update() advances everything by the frame's seconds and never touches the canvas, so the
// screenshot scenes can play the real rules without a browser.
import { LEVELS, STEP_SECONDS, TORCH_MIN_RADIUS, TORCH_MAX_RADIUS, FLARE_SECONDS, FLARE_RADIUS, FLARE_PENALTY_SECONDS, STALKER_HIT_PENALTY_SECONDS, STALKER_HIT_TORCH_SECONDS, STALKER_STUN_SECONDS } from './config.js';
import { createRandom } from './random.js';
import { buildLevel, cellIndex } from './maze.js';
import { createVision, updateVision } from './light.js';
import { createWalker, bufferDirection, stepWalker, resetWalker } from './player.js';
import { createStalkers, stepStalkers, resetStalkers, banishShade } from './stalkers.js';
import { playStep, playBump, playKey, playFlare, playGate, playCaught, playWin, playLose, wakeAudio } from './audio.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_END = 'end';

const KEY_DIRECTIONS = {
  ArrowUp: 0,
  KeyW: 0,
  ArrowRight: 1,
  KeyD: 1,
  ArrowDown: 2,
  KeyS: 2,
  ArrowLeft: 3,
  KeyA: 3,
};

const BEST_KEY = 'ember-labyrinth-best-v1';

/** The stored best time for a level, or null when this browser has never finished it. */
function readBest(level) {
  try {
    const raw = globalThis.localStorage?.getItem(BEST_KEY);
    if (raw === null || raw === undefined) return null;
    const table = JSON.parse(raw);
    const value = table[String(level)];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

function writeBest(level, seconds) {
  try {
    const raw = globalThis.localStorage?.getItem(BEST_KEY);
    const table = raw === null || raw === undefined ? {} : JSON.parse(raw);
    table[String(level)] = seconds;
    globalThis.localStorage?.setItem(BEST_KEY, JSON.stringify(table));
  } catch {
    // A browser that refuses storage just keeps no record; the run itself is unaffected.
  }
}

export function createGame() {
  const state = {
    screen: SCREEN_TITLE,
    seed: 1,
    random: createRandom(1),
    level: 1,
    levelCount: LEVELS.length,
    maze: null,
    vision: null,
    walker: null,
    shades: [],
    clock: 0,
    steps: 0,
    runSteps: 0,
    torchLeft: 1,
    torchTotal: 1,
    torchRadius: TORCH_MAX_RADIUS,
    flares: 2,
    flareLeft: 0,
    keysTaken: 0,
    bestForLevel: null,
    parForLevel: null,
    banner: null,
    hint: null,
    paused: false,
    won: false,
    clearTimer: 0,
    levelTimes: [],
  };

  function say(text, color, seconds = 2.4) {
    state.banner = { text, color, life: seconds };
  }

  function startLevel(level) {
    state.level = level;
    state.maze = buildLevel(level, state.random);
    state.vision = createVision(state.maze);
    state.walker = createWalker(state.maze);
    state.shades = createStalkers(state.maze, state.random, state.maze.shape.stalkers);
    state.torchTotal = state.maze.shape.torch;
    state.torchLeft = state.torchTotal;
    state.torchRadius = TORCH_MAX_RADIUS;
    state.flareLeft = 0;
    state.clearTimer = 0;
    state.parForLevel = Math.round(state.maze.route.length * STEP_SECONDS * 2.2) + 6;
    state.bestForLevel = readBest(level);
    updateVision(state.maze, state.vision, state.walker.x, state.walker.y, state.torchRadius, FLARE_RADIUS);
    say(`LEVEL ${level} — ${state.maze.shape.name.toUpperCase()}`, '#57c8ff', 2.6);
  }

  function recordLevelTime(level, seconds) {
    const best = readBest(level);
    if (best === null || seconds < best) writeBest(level, seconds);
  }

  function newRun(seed) {
    state.seed = seed;
    state.random = createRandom(seed);
    state.clock = 0;
    state.steps = 0;
    state.runSteps = 0;
    state.keysTaken = 0;
    state.flares = 2;
    state.won = false;
    state.paused = false;
    state.levelTimes = [];
    state.bestForLevel = null;
    state.screen = SCREEN_PLAY;
    startLevel(1);
  }

  function restartLevel() {
    resetWalker(state.walker, state.maze);
    resetStalkers(state.shades, state.maze, state.random);
    state.torchLeft = state.torchTotal;
    state.flareLeft = 0;
    updateVision(state.maze, state.vision, state.walker.x, state.walker.y, state.torchRadius, FLARE_RADIUS);
    say('THE LEVEL BEGINS AGAIN', '#ff9d4d', 1.8);
  }

  function finishLevel() {
    const keysLeft = state.maze.keys.filter((key) => !key.taken).length;
    if (keysLeft > 0) return;
    if (state.clearTimer === 0) {
      state.levelTimes.push(state.clock);
      recordLevelTime(state.level, state.clock);
      state.clearTimer = 0.9;
      playGate();
      say('THE GATE OPENS', '#7dffb2', 1.6);
    }
  }

  function endRun(won) {
    state.won = won;
    state.screen = SCREEN_END;
    if (won) playWin();
    else playLose();
  }

  function update(dt) {
    if (state.screen !== SCREEN_PLAY || state.paused) return;
    const maze = state.maze;
    const walker = state.walker;

    if (state.clearTimer > 0) {
      state.clearTimer -= dt;
      if (state.clearTimer <= 0) {
        state.clearTimer = 0;
        if (state.level >= state.levelCount) {
          endRun(true);
          return;
        }
        startLevel(state.level + 1);
        return;
      }
      return;
    }

    state.clock += dt;
    if (walker.steps > state.steps) state.runSteps += walker.steps - state.steps;
    state.steps = walker.steps;
    state.torchLeft = Math.max(0, state.torchLeft - dt);
    const share = state.torchTotal === 0 ? 0 : state.torchLeft / state.torchTotal;
    state.torchRadius = TORCH_MIN_RADIUS + (TORCH_MAX_RADIUS - TORCH_MIN_RADIUS) * Math.min(1, share * 1.6);
    if (state.flareLeft > 0) {
      state.flareLeft = Math.max(0, state.flareLeft - dt);
    }

    const before = { x: walker.x, y: walker.y };
    const outcome = stepWalker(maze, walker, dt);
    if (outcome.stepped >= 0) {
      playStep();
    } else if (outcome.blocked) {
      playBump();
    }
    if (walker.x !== before.x || walker.y !== before.y) {
      updateVision(maze, state.vision, walker.x, walker.y, state.torchRadius, state.flareLeft > 0 ? FLARE_RADIUS : 0);
      for (const key of maze.keys) {
        if (key.taken) continue;
        if (key.x !== walker.x || key.y !== walker.y) continue;
        key.taken = true;
        state.keysTaken += 1;
        state.torchLeft = Math.min(state.torchTotal, state.torchLeft + 7);
        playKey();
        const left = maze.keys.filter((entry) => !entry.taken).length;
        say(left === 0 ? 'EVERY KEY IS YOURS — FIND THE GATE' : `KEY ${state.keysTaken} — ${left} TO GO`, '#ffd76e', 1.8);
      }
      if (walker.x === maze.exit.x && walker.y === maze.exit.y) finishLevel();
    } else {
      updateVision(maze, state.vision, walker.x, walker.y, state.torchRadius, state.flareLeft > 0 ? FLARE_RADIUS : 0);
    }

    const caught = stepStalkers(maze, state.shades, walker, dt, state.random);
    if (caught >= 0) {
      // A touch costs time and light, stuns the walker and banishes that shade to the far side of
      // the maze — the run keeps its progress, so a shade is a tax rather than a reset.
      state.clock += STALKER_HIT_PENALTY_SECONDS;
      state.torchLeft = Math.max(0, state.torchLeft - STALKER_HIT_TORCH_SECONDS);
      walker.stunned = STALKER_STUN_SECONDS;
      banishShade(maze, state.shades[caught], walker, state.random);
      playCaught();
      say(`A SHADE TOUCHED YOU — ${STALKER_HIT_PENALTY_SECONDS.toFixed(0)}s LOST`, '#ff4d6d', 2);
    }

    if (state.torchLeft <= 0) {
      endRun(false);
      return;
    }

    if (state.banner !== null) {
      state.banner.life -= dt;
      if (state.banner.life <= 0) state.banner = null;
    }
    if (state.hint !== null) {
      state.hint.life -= dt * 0.6;
      if (state.hint.life <= 0) state.hint = null;
    }
  }

  function press(key) {
    wakeAudio();
    if (state.screen === SCREEN_TITLE) {
      if (key === 'Enter' || key === 'Space') newRun(Math.floor(Math.random() * 1e9) + 1);
      return;
    }
    if (state.screen === SCREEN_END) {
      if (key === 'Enter' || key === 'Space') {
        state.screen = SCREEN_TITLE;
      }
      return;
    }
    if (key === 'KeyP' || key === 'Escape') {
      state.paused = !state.paused;
      return;
    }
    if (key === 'KeyR') {
      restartLevel();
      return;
    }
    if (key === 'Space') {
      useFlare();
      return;
    }
    const direction = KEY_DIRECTIONS[key];
    if (direction !== undefined) bufferDirection(state.walker, direction);
  }

  function useFlare() {
    if (state.flares <= 0) {
      state.hint = { text: 'no flares left — the dark stays', life: 2 };
      playBump();
      return;
    }
    state.flares -= 1;
    state.flareLeft = FLARE_SECONDS;
    state.clock += FLARE_PENALTY_SECONDS;
    state.torchLeft = Math.max(0, state.torchLeft - FLARE_PENALTY_SECONDS);
    playFlare();
    say(`FLARE — ${FLARE_PENALTY_SECONDS.toFixed(0)}s OF TORCH BURNED`, '#ff9d4d', 1.8);
  }

  return { state, update, press, newRun, startLevel, restartLevel, endRun, say };
}

/** Seconds a level's clock should be under for a clean run, used by the end screen's verdict. */
export function parSeconds(level) {
  return Math.round(LEVELS[Math.min(level, LEVELS.length) - 1].cols * 2.6 + LEVELS[Math.min(level, LEVELS.length) - 1].rows * 1.8);
}

/** A rough count of how many corridor steps a level's own route takes, for the HUD's pace line. */
export function routeLength(maze) {
  return maze.route.length;
}

export { STEP_SECONDS, cellIndex };
