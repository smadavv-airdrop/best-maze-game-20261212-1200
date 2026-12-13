// The shades that hunt the deeper levels: each one walks the corridors cell by cell, turns at
// random while it has not seen the walker, and chases by the shortest route once the walker comes
// within its sight. Touching one costs eight seconds and sends the walker back to the level's
// start, so a wrong turn in the dark is paid for in time, never in a lost run.
import { STALKER_SECONDS_PER_CELL, STALKER_SIGHT_CELLS } from './config.js';
import { neighbours, distanceField, cellIndex, shortestRoute } from './maze.js';

export function createStalkers(maze, random, count) {
  const shades = [];
  if (count <= 0) return shades;
  const far = distanceField(maze, maze.exit.x, maze.exit.y);
  const candidates = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (x === maze.start.x && y === maze.start.y) continue;
      if (x === maze.exit.x && y === maze.exit.y) continue;
      const away = far[cellIndex(maze, x, y)];
      if (away < 3) continue;
      candidates.push({ x, y, away });
    }
  }
  random.shuffle(candidates);
  for (let index = 0; index < Math.min(count, candidates.length); index += 1) {
    const cell = candidates[index];
    shades.push({
      x: cell.x,
      y: cell.y,
      fromX: cell.x,
      fromY: cell.y,
      slide: 1,
      route: [],
      routeIndex: 0,
      timer: 0,
      hunting: false,
      phase: random.random() * Math.PI * 2,
    });
  }
  return shades;
}

/** Where a shade is drawn, between the cell it left and the one it is entering. */
export function stalkerPosition(stalker) {
  const t = Math.min(1, stalker.slide);
  return {
    x: stalker.fromX + (stalker.x - stalker.fromX) * t,
    y: stalker.fromY + (stalker.y - stalker.fromY) * t,
  };
}

function pickTurn(maze, stalker, random) {
  const options = neighbours(maze, stalker.x, stalker.y).filter(
    (step) => step.x !== stalker.fromX || step.y !== stalker.fromY,
  );
  const list = options.length > 0 ? options : neighbours(maze, stalker.x, stalker.y);
  if (list.length === 0) return null;
  return random.pick(list);
}

/**
 * Moves every shade by `dt` seconds. `walker` is the target; returns the number of shades that
 * touched the walker this frame.
 */
export function stepStalkers(maze, shades, walker, dt, random) {
  let hitIndex = -1;
  for (let index = 0; index < shades.length; index += 1) {
    const stalker = shades[index];
    const distance = Math.hypot(stalker.x - walker.x, stalker.y - walker.y);
    if (distance <= STALKER_SIGHT_CELLS) {
      if (!stalker.hunting) {
        stalker.hunting = true;
        stalker.route = shortestRoute(maze, { x: stalker.x, y: stalker.y }, { x: walker.x, y: walker.y });
        stalker.routeIndex = Math.min(1, stalker.route.length - 1);
      } else if (stalker.route.length > 0) {
        const target = stalker.route[stalker.route.length - 1];
        if (target.x !== walker.x || target.y !== walker.y) {
          stalker.route = shortestRoute(maze, { x: stalker.x, y: stalker.y }, { x: walker.x, y: walker.y });
          stalker.routeIndex = Math.min(1, stalker.route.length - 1);
        }
      }
    } else if (stalker.hunting) {
      stalker.hunting = false;
      stalker.route = [];
      stalker.routeIndex = 0;
    }

    if (stalker.slide < 1) {
      stalker.slide = Math.min(1, stalker.slide + dt / STALKER_SECONDS_PER_CELL);
    }
    if (stalker.slide >= 1) {
      stalker.timer -= dt;
      if (stalker.timer <= 0) {
        let next = null;
        if (stalker.hunting && stalker.route.length > 0) {
          while (stalker.routeIndex < stalker.route.length - 1) {
            const candidate = stalker.route[stalker.routeIndex];
            if (candidate.x === stalker.x && candidate.y === stalker.y) {
              stalker.routeIndex += 1;
              continue;
            }
            break;
          }
          next = stalker.route[Math.min(stalker.routeIndex, stalker.route.length - 1)];
        }
        if (next === null || (next.x === stalker.x && next.y === stalker.y)) next = pickTurn(maze, stalker, random);
        if (next !== null) {
          stalker.fromX = stalker.x;
          stalker.fromY = stalker.y;
          stalker.x = next.x;
          stalker.y = next.y;
          stalker.slide = 0;
          stalker.timer = STALKER_SECONDS_PER_CELL;
        }
      }
    }

    if (Math.abs(stalker.x - walker.x) + Math.abs(stalker.y - walker.y) === 0 && stalker.slide > 0.4 && hitIndex < 0) {
      hitIndex = index;
    }
  }
  return hitIndex;
}

/** Moves a shade that just touched the walker to a cell far from them, so it cannot touch twice. */
export function banishShade(maze, stalker, walker, random) {
  const field = distanceField(maze, walker.x, walker.y);
  const options = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (field[cellIndex(maze, x, y)] >= 7) options.push({ x, y });
    }
  }
  if (options.length === 0) return;
  const spot = random.pick(options);
  stalker.x = spot.x;
  stalker.y = spot.y;
  stalker.fromX = spot.x;
  stalker.fromY = spot.y;
  stalker.slide = 1;
  stalker.timer = STALKER_SECONDS_PER_CELL;
  stalker.hunting = false;
  stalker.route = [];
  stalker.routeIndex = 0;
}

/** Sends every shade back to where it started (called when the walker is caught and respawns). */
export function resetStalkers(shades, maze, random) {
  const field = distanceField(maze, maze.start.x, maze.start.y);
  for (const stalker of shades) {
    stalker.hunting = false;
    stalker.route = [];
    stalker.routeIndex = 0;
    stalker.slide = 1;
    if (field[cellIndex(maze, stalker.x, stalker.y)] < 4) {
      const options = [];
      for (let y = 0; y < maze.rows; y += 1) {
        for (let x = 0; x < maze.cols; x += 1) {
          if (field[cellIndex(maze, x, y)] >= 6) options.push({ x, y });
        }
      }
      if (options.length > 0) {
        const spot = random.pick(options);
        stalker.x = spot.x;
        stalker.y = spot.y;
        stalker.fromX = spot.x;
        stalker.fromY = spot.y;
      }
    }
  }
}
