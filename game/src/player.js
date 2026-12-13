// The walker: which cell it stands in, how far it has slid toward the next one, the trail it
// leaves behind and the step it has buffered. Movement answers at once (a buffered key starts the
// next step as the last one lands) and every step is a fixed 0.135 s, so a run is countable.
import { STEP_SECONDS, STEP_BUFFER_SECONDS, TRAIL_LENGTH } from './config.js';
import { isOpen, cellIndex } from './maze.js';

export function createWalker(maze) {
  return {
    x: maze.start.x,
    y: maze.start.y,
    fromX: maze.start.x,
    fromY: maze.start.y,
    slide: 1,
    facing: 1,
    steps: 0,
    buffered: -1,
    bufferAge: 0,
    trail: [{ x: maze.start.x, y: maze.start.y }],
    bump: 0,
    stunned: 0,
  };
}

/** Puts the walker back at the level's start without touching the clock or the step count. */
export function resetWalker(walker, maze) {
  walker.x = maze.start.x;
  walker.y = maze.start.y;
  walker.fromX = maze.start.x;
  walker.fromY = maze.start.y;
  walker.slide = 1;
  walker.buffered = -1;
  walker.bufferAge = 0;
  walker.bump = 0;
  walker.trail = [{ x: maze.start.x, y: maze.start.y }];
}

/** Records a wanted direction, held for a moment so a fast player never loses a press. */
export function bufferDirection(walker, direction) {
  walker.buffered = direction;
  walker.bufferAge = STEP_BUFFER_SECONDS;
}

/** Where the walker is drawn right now, between the cell it left and the one it entered. */
export function walkerPosition(walker) {
  const t = Math.min(1, walker.slide);
  return {
    x: walker.fromX + (walker.x - walker.fromX) * t,
    y: walker.fromY + (walker.y - walker.fromY) * t,
  };
}

/**
 * Advances the walker by `dt` seconds. Returns the direction it stepped this frame (0 to 3) or -1,
 * and sets `blocked` when the press met a wall, so the caller can play the thud and shake the view.
 */
export function stepWalker(maze, walker, dt) {
  walker.bump = Math.max(0, walker.bump - dt * 3);
  if (walker.stunned > 0) {
    walker.stunned = Math.max(0, walker.stunned - dt);
    walker.slide = 1;
    return { stepped: -1, blocked: false };
  }
  if (walker.slide < 1) {
    walker.slide = Math.min(1, walker.slide + dt / STEP_SECONDS);
    if (walker.slide < 1) return { stepped: -1, blocked: false };
  }
  walker.bufferAge = Math.max(0, walker.bufferAge - dt);
  if (walker.bufferAge <= 0) walker.buffered = -1;
  const direction = walker.buffered;
  if (direction < 0) return { stepped: -1, blocked: false };
  walker.buffered = -1;
  walker.bufferAge = 0;
  if (!isOpen(maze, walker.x, walker.y, direction)) {
    walker.bump = 1;
    return { stepped: -1, blocked: true };
  }
  const vectors = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  const [dx, dy] = vectors[direction];
  walker.fromX = walker.x;
  walker.fromY = walker.y;
  walker.x += dx;
  walker.y += dy;
  walker.slide = 0;
  walker.steps += 1;
  if (dx !== 0) walker.facing = dx > 0 ? 1 : -1;
  const last = walker.trail[walker.trail.length - 1];
  if (last === undefined || last.x !== walker.x || last.y !== walker.y) {
    walker.trail.push({ x: walker.x, y: walker.y });
    if (walker.trail.length > TRAIL_LENGTH) walker.trail.shift();
  }
  return { stepped: direction, blocked: false };
}

/** True when the walker stands still on a cell (used by pickups and the exit check). */
export function isSettled(walker) {
  return walker.slide >= 1;
}

/** How many cells the walker has covered, for the HUD. */
export function trailLength(walker) {
  return walker.trail.length;
}

/** The cell index the walker occupies, for the fog and the pickups. */
export function walkerCell(maze, walker) {
  return cellIndex(maze, walker.x, walker.y);
}
