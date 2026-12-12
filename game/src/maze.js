// Maze generation and pathfinding. A level is a grid of wall (1) and floor
// (0) cells carved by a recursive backtracker, then braided: a few walls
// between corridors are knocked down so the maze has loops and a wrong turn
// is a detour rather than a dead stop. Placement puts the exit at the cell
// farthest from the start, the key at the cell that maximises the walk
// start -> key -> exit, and coins and oil flasks on scattered floor cells.

export const WALL = 1;
export const FLOOR = 0;

const DIRS = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

export function key2(x, y) {
  return x + ',' + y;
}

export function inBounds(grid, x, y) {
  return y >= 0 && y < grid.length && x >= 0 && x < grid[0].length;
}

export function isFloor(grid, x, y) {
  return inBounds(grid, x, y) && grid[y][x] === FLOOR;
}

/** Carve a maze of cols x rows cells (both odd) with the given braid share. */
export function generateMaze(cols, rows, braid, rng) {
  const grid = [];
  for (let y = 0; y < rows; y += 1) grid.push(new Array(cols).fill(WALL));
  const stack = [{ x: 1, y: 1 }];
  grid[1][1] = FLOOR;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = [];
    for (const d of DIRS) {
      const nx = cell.x + d.x * 2;
      const ny = cell.y + d.y * 2;
      if (inBounds(grid, nx, ny) && grid[ny][nx] === WALL) options.push({ nx, ny, d });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const choice = rng.pick(options);
    grid[cell.y + choice.d.y][cell.x + choice.d.x] = FLOOR;
    grid[choice.ny][choice.nx] = FLOOR;
    stack.push({ x: choice.nx, y: choice.ny });
  }
  // Braid: remove a share of the walls that separate two floor cells, which
  // opens loops without ever breaking the outer rim.
  const removable = [];
  for (let y = 1; y < rows - 1; y += 1) {
    for (let x = 1; x < cols - 1; x += 1) {
      if (grid[y][x] !== WALL) continue;
      const horizontal = grid[y][x - 1] === FLOOR && grid[y][x + 1] === FLOOR;
      const vertical = grid[y - 1][x] === FLOOR && grid[y + 1][x] === FLOOR;
      if (horizontal || vertical) removable.push({ x, y });
    }
  }
  const shuffled = rng.shuffle(removable);
  const count = Math.floor(shuffled.length * braid);
  for (let i = 0; i < count; i += 1) grid[shuffled[i].y][shuffled[i].x] = FLOOR;
  return grid;
}

/** Breadth-first distances from (sx, sy) over floor cells; -1 where unreachable. */
export function distancesFrom(grid, sx, sy) {
  const dist = grid.map((row) => row.map(() => -1));
  const queue = [{ x: sx, y: sy }];
  dist[sy][sx] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    for (const d of DIRS) {
      const nx = cell.x + d.x;
      const ny = cell.y + d.y;
      if (isFloor(grid, nx, ny) && dist[ny][nx] === -1) {
        dist[ny][nx] = dist[cell.y][cell.x] + 1;
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return dist;
}

/** Shortest floor path from start to goal as a list of cells, or null. */
export function findPath(grid, sx, sy, gx, gy) {
  if (!isFloor(grid, gx, gy)) return null;
  const prev = new Map();
  const queue = [{ x: sx, y: sy }];
  prev.set(key2(sx, sy), null);
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    if (cell.x === gx && cell.y === gy) break;
    for (const d of DIRS) {
      const nx = cell.x + d.x;
      const ny = cell.y + d.y;
      const k = key2(nx, ny);
      if (isFloor(grid, nx, ny) && !prev.has(k)) {
        prev.set(k, cell);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  if (!prev.has(key2(gx, gy))) return null;
  const path = [];
  let cursor = { x: gx, y: gy };
  while (cursor !== null) {
    path.push(cursor);
    cursor = prev.get(key2(cursor.x, cursor.y));
  }
  path.reverse();
  return path;
}

/** The nearest floor cell to (x, y), searching outward ring by ring. */
export function nearestFloor(grid, x, y) {
  if (isFloor(grid, x, y)) return { x, y };
  for (let r = 1; r < Math.max(grid.length, grid[0].length); r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (isFloor(grid, x + dx, y + dy)) return { x: x + dx, y: y + dy };
      }
    }
  }
  return { x: 1, y: 1 };
}

/**
 * Build one level: grid plus start, exit, key, coins, flasks and shadow
 * spawn cells, and the par time a good run is measured against.
 */
export function buildLevel(level, rng) {
  const grid = generateMaze(level.cols, level.rows, level.braid, rng);
  const start = { x: 1, y: level.rows - 2 };
  const fromStart = distancesFrom(grid, start.x, start.y);

  // Exit: the reachable cell farthest from the start.
  let exit = start;
  let bestDist = -1;
  for (let y = 0; y < level.rows; y += 1) {
    for (let x = 0; x < level.cols; x += 1) {
      if (fromStart[y][x] > bestDist) {
        bestDist = fromStart[y][x];
        exit = { x, y };
      }
    }
  }
  const fromExit = distancesFrom(grid, exit.x, exit.y);

  // Key: maximises start -> key -> exit, so the run always crosses the maze.
  let key = start;
  let bestWalk = -1;
  for (let y = 0; y < level.rows; y += 1) {
    for (let x = 0; x < level.cols; x += 1) {
      if (fromStart[y][x] < 0 || fromExit[y][x] < 0) continue;
      if (x === exit.x && y === exit.y) continue;
      const walk = fromStart[y][x] + fromExit[y][x];
      if (walk > bestWalk) {
        bestWalk = walk;
        key = { x, y };
      }
    }
  }

  const reserved = new Set([key2(start.x, start.y), key2(exit.x, exit.y), key2(key.x, key.y)]);
  const floorCells = [];
  for (let y = 0; y < level.rows; y += 1) {
    for (let x = 0; x < level.cols; x += 1) {
      if (grid[y][x] === FLOOR && !reserved.has(key2(x, y)) && fromStart[y][x] > 2) {
        floorCells.push({ x, y, dist: fromStart[y][x] });
      }
    }
  }
  const shuffled = rng.shuffle(floorCells);
  const coins = shuffled.slice(0, level.coins).map((c) => ({ x: c.x, y: c.y, taken: false }));
  const flasks = shuffled
    .slice(level.coins, level.coins + level.flasks)
    .map((c) => ({ x: c.x, y: c.y, taken: false }));

  // Shadows spawn on distant cells, spread apart by their start distance.
  const farCells = floorCells
    .filter((c) => c.dist >= Math.floor(bestDist * 0.55))
    .sort((a, b) => b.dist - a.dist);
  const shadows = [];
  for (const cell of farCells) {
    if (shadows.length >= level.shadows) break;
    const spread = shadows.every((s) => Math.abs(s.x - cell.x) + Math.abs(s.y - cell.y) > 6);
    if (spread) shadows.push({ x: cell.x, y: cell.y });
  }

  const solution =
    (findPath(grid, start.x, start.y, key.x, key.y) || []).length +
    (findPath(grid, key.x, key.y, exit.x, exit.y) || []).length;
  // Par: walking the solution at player speed, with room to explore and err.
  const parTime = Math.max(20, Math.round((solution / 4.35) * 2.1));

  return { grid, start, exit, key, coins, flasks, shadowSpawns: shadows, parTime, solutionLength: solution };
}
