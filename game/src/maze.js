// Builds one level's maze: a grid of cells with walls between them, carved by a randomised
// depth-first walk so the maze is perfect (one route between any two cells), then braided by
// knocking out a share of dead ends so deeper levels loop and a wrong turn can still be recovered.
// It also places the start, the keys and the exit at measured distances, and answers a few grid
// questions the rest of the game asks: neighbours, distance fields and the shortest route.
import { LEVELS } from './config.js';

export const NORTH = 0;
export const EAST = 1;
export const SOUTH = 2;
export const WEST = 3;

const DIRECTION_VECTORS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

const OPPOSITE = [SOUTH, WEST, NORTH, EAST];

/** Index of a cell in the flat arrays the maze keeps. */
export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function cellAt(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
  return { x, y, index: cellIndex(maze, x, y) };
}

/** True when there is no wall between (x, y) and the neighbour one cell in `direction`. */
export function isOpen(maze, x, y, direction) {
  const index = cellIndex(maze, x, y);
  return (maze.open[index] & (1 << direction)) !== 0;
}

function openBetween(maze, x, y, direction) {
  const [dx, dy] = DIRECTION_VECTORS[direction];
  const nx = x + dx;
  const ny = y + dy;
  if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) return;
  maze.open[cellIndex(maze, x, y)] |= 1 << direction;
  maze.open[cellIndex(maze, nx, ny)] |= 1 << OPPOSITE[direction];
}

function closeBetween(maze, x, y, direction) {
  const [dx, dy] = DIRECTION_VECTORS[direction];
  const nx = x + dx;
  const ny = y + dy;
  if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) return;
  maze.open[cellIndex(maze, x, y)] &= ~(1 << direction);
  maze.open[cellIndex(maze, nx, ny)] &= ~(1 << OPPOSITE[direction]);
}

/** Every cell reachable from (x, y) in one step, as { x, y, direction } records. */
export function neighbours(maze, x, y) {
  const found = [];
  for (let direction = 0; direction < 4; direction += 1) {
    if (!isOpen(maze, x, y, direction)) continue;
    const [dx, dy] = DIRECTION_VECTORS[direction];
    found.push({ x: x + dx, y: y + dy, direction });
  }
  return found;
}

/** The direction that steps from (x, y) toward (tx, ty) when the two are one cell apart, or -1. */
export function directionToward(x, y, tx, ty) {
  if (tx === x && ty === y - 1) return NORTH;
  if (tx === x + 1 && ty === y) return EAST;
  if (tx === x && ty === y + 1) return SOUTH;
  if (tx === x - 1 && ty === y) return WEST;
  return -1;
}

/** Steps needed from (sx, sy) to every cell, walking only open corridors; -1 where unreachable. */
export function distanceField(maze, sx, sy) {
  const total = maze.cols * maze.rows;
  const distance = new Int16Array(total).fill(-1);
  const queue = new Int16Array(total);
  let head = 0;
  let tail = 0;
  const start = cellIndex(maze, sx, sy);
  distance[start] = 0;
  queue[tail++] = start;
  while (head < tail) {
    const index = queue[head++];
    const x = index % maze.cols;
    const y = (index - x) / maze.cols;
    for (const step of neighbours(maze, x, y)) {
      const next = cellIndex(maze, step.x, step.y);
      if (distance[next] !== -1) continue;
      distance[next] = distance[index] + 1;
      queue[tail++] = next;
    }
  }
  return distance;
}

/** The shortest corridor route between two cells, as a list of cells from start to target. */
export function shortestRoute(maze, from, to) {
  const distance = distanceField(maze, to.x, to.y);
  const route = [{ x: from.x, y: from.y }];
  let x = from.x;
  let y = from.y;
  let guard = maze.cols * maze.rows;
  while ((x !== to.x || y !== to.y) && guard-- > 0) {
    let best = null;
    for (const step of neighbours(maze, x, y)) {
      const value = distance[cellIndex(maze, step.x, step.y)];
      if (value < 0) continue;
      if (best === null || value < best.value) best = { ...step, value };
    }
    if (best === null) break;
    x = best.x;
    y = best.y;
    route.push({ x, y });
  }
  return route;
}

/** Knocks out walls at dead ends until the share of loops reaches `braid`, so the maze is not a tree. */
function braidMaze(maze, random, braid) {
  if (braid <= 0) return;
  const deadEnds = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (neighbours(maze, x, y).length === 1) deadEnds.push({ x, y });
    }
  }
  random.shuffle(deadEnds);
  const knockOut = Math.floor(deadEnds.length * braid);
  for (let index = 0; index < knockOut; index += 1) {
    const cell = deadEnds[index];
    const closed = [];
    for (let direction = 0; direction < 4; direction += 1) {
      const [dx, dy] = DIRECTION_VECTORS[direction];
      const nx = cell.x + dx;
      const ny = cell.y + dy;
      if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
      if (isOpen(maze, cell.x, cell.y, direction)) continue;
      closed.push(direction);
    }
    if (closed.length === 0) continue;
    const direction = random.pick(closed);
    openBetween(maze, cell.x, cell.y, direction);
  }
}

/**
 * One level: `level` is 1-based. Returns the grid, the wall bitmask per cell, the start, the keys,
 * the exit, and the distance from the start to the exit, which is the level's own length.
 */
export function buildLevel(level, random) {
  const shape = LEVELS[Math.min(level, LEVELS.length) - 1];
  const cols = shape.cols;
  const rows = shape.rows;
  const maze = {
    level,
    cols,
    rows,
    shape,
    open: new Uint8Array(cols * rows),
    visited: new Uint8Array(cols * rows),
    start: { x: 0, y: 0 },
    exit: { x: cols - 1, y: rows - 1 },
    keys: [],
    route: [],
  };

  // Randomised depth-first carve, holding the walk on an explicit stack of cells.
  const stack = [];
  const startX = random.between(0, cols - 1);
  const startY = random.between(0, rows - 1);
  maze.start = { x: startX, y: startY };
  maze.visited[cellIndex(maze, startX, startY)] = 1;
  stack.push({ x: startX, y: startY });
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = [];
    for (let direction = 0; direction < 4; direction += 1) {
      const [dx, dy] = DIRECTION_VECTORS[direction];
      const nx = cell.x + dx;
      const ny = cell.y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (maze.visited[cellIndex(maze, nx, ny)]) continue;
      options.push(direction);
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const direction = random.pick(options);
    const [dx, dy] = DIRECTION_VECTORS[direction];
    const nx = cell.x + dx;
    const ny = cell.y + dy;
    openBetween(maze, cell.x, cell.y, direction);
    maze.visited[cellIndex(maze, nx, ny)] = 1;
    stack.push({ x: nx, y: ny });
  }

  braidMaze(maze, random, shape.braid);

  // The exit is the far corner of the maze from the start, measured along the corridors.
  const fromStart = distanceField(maze, startX, startY);
  let exitCell = { x: cols - 1, y: rows - 1 };
  let exitDistance = -1;
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const value = fromStart[cellIndex(maze, x, y)];
      if (value > exitDistance) {
        exitDistance = value;
        exitCell = { x, y };
      }
    }
  }
  maze.exit = exitCell;
  maze.route = shortestRoute(maze, maze.start, maze.exit);

  // Keys sit along the route to the exit, spaced out, so a run always passes them in order.
  const wanted = Math.min(shape.keys, Math.max(0, maze.route.length - 2));
  const used = new Set([`${maze.start.x},${maze.start.y}`, `${exitCell.x},${exitCell.y}`]);
  for (let index = 0; index < wanted; index += 1) {
    const at = Math.round(((index + 1) / (wanted + 1)) * (maze.route.length - 1));
    let cell = maze.route[at];
    let drift = 0;
    while (used.has(`${cell.x},${cell.y}`) && drift < 8) {
      drift += 1;
      const alternate = maze.route[Math.max(1, Math.min(maze.route.length - 2, at + drift))];
      cell = alternate;
    }
    used.add(`${cell.x},${cell.y}`);
    maze.keys.push({ x: cell.x, y: cell.y, taken: false, phase: random.random() * Math.PI * 2 });
  }

  maze.exitDistance = exitDistance;
  maze.exitOpen = wanted === 0;
  return maze;
}

/** True when the cell is a corridor the walker may stand in (used by the screenshot autopilot). */
export function isCorridor(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

/** Knocks a wall out between two cells the game wants joined (used by the tool shop's shortcuts). */
export function carveShortcut(maze, from, to) {
  const direction = directionToward(from.x, from.y, to.x, to.y);
  if (direction >= 0) openBetween(maze, from.x, from.y, direction);
  return direction >= 0;
}

/** Seals a wall between two cells (the maze's own doors close behind the walker at level five). */
export function sealPassage(maze, from, to) {
  const direction = directionToward(from.x, from.y, to.x, to.y);
  if (direction >= 0) closeBetween(maze, from.x, from.y, direction);
  return direction >= 0;
}
