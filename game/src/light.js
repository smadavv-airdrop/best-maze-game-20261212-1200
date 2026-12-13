// What the walker can see: a line-of-sight pass from the walker's cell out to the torch radius,
// plus the memory of every cell already seen. Walls stop sight, so corridors stay dark until the
// walker turns into them, and the memory is what the minimap draws as it fills.
import { cellIndex, isOpen, cellAt } from './maze.js';

/** Fresh sight state for one level: lit now, seen before, and how much of the maze is mapped. */
export function createVision(maze) {
  const total = maze.cols * maze.rows;
  return {
    lit: new Uint8Array(total),
    seen: new Uint8Array(total),
    seenCount: 0,
    total,
  };
}

/** True when a straight line from the centre of one cell to another crosses no wall. */
export function hasLineOfSight(maze, from, to) {
  const x0 = from.x + 0.5;
  const y0 = from.y + 0.5;
  const x1 = to.x + 0.5;
  const y1 = to.y + 0.5;
  const steps = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 6));
  let lastX = from.x;
  let lastY = from.y;
  for (let step = 1; step <= steps; step += 1) {
    const t = step / steps;
    const x = Math.floor(x0 + (x1 - x0) * t);
    const y = Math.floor(y0 + (y1 - y0) * t);
    if (x === lastX && y === lastY) continue;
    const dx = x - lastX;
    const dy = y - lastY;
    if (dx !== 0 && dy !== 0) {
      // A diagonal crossing counts only when both of its sides are open.
      const sideA = cellAt(maze, lastX + dx, lastY);
      const sideB = cellAt(maze, lastX, lastY + dy);
      if (sideA === null || sideB === null) return false;
      if (!isOpen(maze, lastX, lastY, dx > 0 ? 1 : 3)) return false;
      if (!isOpen(maze, lastX, lastY, dy > 0 ? 2 : 0)) return false;
      lastX = x;
      lastY = y;
      continue;
    }
    const direction = dx === 1 ? 1 : dx === -1 ? 3 : dy === 1 ? 2 : 0;
    if (!isOpen(maze, lastX, lastY, direction)) return false;
    lastX = x;
    lastY = y;
  }
  return true;
}

/**
 * Marks every cell inside `radius` that the walker can see from (px, py). `flare` widens the
 * radius for a moment. Cells seen stay seen; the returned count is how many are mapped now.
 */
export function updateVision(maze, vision, px, py, radius, flare) {
  vision.lit.fill(0);
  const reach = Math.max(radius, flare);
  const origin = { x: px, y: py };
  const minX = Math.max(0, Math.floor(px - reach));
  const maxX = Math.min(maze.cols - 1, Math.ceil(px + reach));
  const minY = Math.max(0, Math.floor(py - reach));
  const maxY = Math.min(maze.rows - 1, Math.ceil(py + reach));
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const distance = Math.hypot(x - px, y - py);
      const limit = distance <= radius ? radius : flare;
      if (distance > limit) continue;
      if (!hasLineOfSight(maze, origin, { x, y })) continue;
      const index = cellIndex(maze, x, y);
      vision.lit[index] = 1;
      if (!vision.seen[index]) {
        vision.seen[index] = 1;
        vision.seenCount += 1;
      }
    }
  }
  return vision.seenCount;
}

/** How much of the maze the walker has seen, 0 to 1, for the HUD's mapping bar. */
export function mappedShare(vision) {
  return vision.total === 0 ? 0 : vision.seenCount / vision.total;
}
