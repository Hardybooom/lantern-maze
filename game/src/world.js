// The simulation: player movement with wall collision, lantern oil, fog-of-
// war exploration, pickups, shadow wisps that hunt by shortest path, the
// click-to-walk route, hints, and the timed, counted run (clock, steps,
// score). Rendering reads this state; input and the screenshot autopilot
// drive it through the same step() call a human player's keys use.

import { LEVELS, PLAYER, SCORE } from './config.js';
import { buildLevel, findPath, isFloor, key2, nearestFloor } from './maze.js';

export const EVENT_COIN = 1;
export const EVENT_FLASK = 2;
export const EVENT_KEY = 4;
export const EVENT_HURT = 8;
export const EVENT_WIN = 16;
export const EVENT_DOOR_LOCKED = 32;

const SHADOW_SPEED = 2.55; // tiles per second, slower than the player
const SHADOW_SENSE = 7; // tiles: inside this range a shadow hunts directly
const SHADOW_TOUCH = 0.52; // tiles: contact distance
const PICKUP_RANGE = 0.55;

export function createWorld(rng) {
  const state = {
    levelIndex: 0,
    level: LEVELS[0],
    maze: null,
    player: null,
    shadows: [],
    explored: new Set(),
    trail: [],
    particles: [],
    time: 0,
    steps: 0,
    score: 0,
    coinsGot: 0,
    hasKey: false,
    hintsLeft: SCORE.hintsPerLevel,
    hintPath: null,
    hintTimer: 0,
    route: null,
    routeIndex: 0,
    won: false,
    winStats: null,
    totalScore: 0,
    totalTime: 0,
    lastCell: '',
    walkPhase: 0,
    flicker: 0,
  };

  function loadLevel(index) {
    state.levelIndex = index;
    state.level = LEVELS[index];
    state.maze = buildLevel(state.level, rng);
    const start = state.maze.start;
    state.player = {
      x: start.x + 0.5,
      y: start.y + 0.5,
      vx: 0,
      vy: 0,
      facing: 1,
      oil: PLAYER.startOil,
      hurtTimer: 0,
      moving: false,
    };
    state.shadows = state.maze.shadowSpawns.map((spawn) => ({
      x: spawn.x + 0.5,
      y: spawn.y + 0.5,
      path: null,
      pathIndex: 0,
      repath: rng.range(0, 0.4),
      phase: rng.range(0, Math.PI * 2),
      home: spawn,
    }));
    state.explored = new Set();
    state.trail = [];
    state.particles = [];
    state.time = 0;
    state.steps = 0;
    state.score = 0;
    state.coinsGot = 0;
    state.hasKey = false;
    state.hintsLeft = SCORE.hintsPerLevel;
    state.hintPath = null;
    state.hintTimer = 0;
    state.route = null;
    state.routeIndex = 0;
    state.won = false;
    state.winStats = null;
    state.lastCell = key2(start.x, start.y);
    revealAround(state.player.x, state.player.y);
  }

  /** Light radius in tiles for the current oil level. */
  function lightRadius() {
    const share = Math.max(0, Math.min(1, state.player.oil / PLAYER.startOil));
    return PLAYER.minLight + (PLAYER.maxLight - PLAYER.minLight) * share;
  }

  /** Mark every cell inside the lantern's reach (and line of sight) explored. */
  function revealAround(px, py) {
    const radius = lightRadius() + 0.6;
    const grid = state.maze.grid;
    const cx = Math.floor(px);
    const cy = Math.floor(py);
    const span = Math.ceil(radius);
    const litFloors = [];
    for (let y = cy - span; y <= cy + span; y += 1) {
      for (let x = cx - span; x <= cx + span; x += 1) {
        const dx = x + 0.5 - px;
        const dy = y + 0.5 - py;
        if (dx * dx + dy * dy > radius * radius) continue;
        if (y < 0 || y >= grid.length || x < 0 || x >= grid[0].length) continue;
        if (lineOfSight(px, py, x + 0.5, y + 0.5)) {
          state.explored.add(key2(x, y));
          if (grid[y][x] === 0) litFloors.push({ x, y });
        }
      }
    }
    // The lantern also shows the stone around every lit floor cell: walls
    // touching lit floor join the map, so corridors read as corridors with
    // walls rather than paths floating in black.
    for (const cell of litFloors) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = cell.x + dx;
          const ny = cell.y + dy;
          if (ny >= 0 && ny < grid.length && nx >= 0 && nx < grid[0].length) {
            state.explored.add(key2(nx, ny));
          }
        }
      }
    }
  }

  /** Sampled line of sight: walls block the lantern's reveal. */
  function lineOfSight(x0, y0, x1, y1) {
    const grid = state.maze.grid;
    const steps = 14;
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps;
      const x = Math.floor(x0 + (x1 - x0) * t);
      const y = Math.floor(y0 + (y1 - y0) * t);
      if (!isFloor(grid, x, y)) return false;
    }
    return true;
  }

  function collides(x, y) {
    const grid = state.maze.grid;
    const r = PLAYER.radius;
    const corners = [
      [x - r, y - r],
      [x + r, y - r],
      [x - r, y + r],
      [x + r, y + r],
    ];
    for (const [cx, cy] of corners) {
      if (!isFloor(grid, Math.floor(cx), Math.floor(cy))) return true;
    }
    return false;
  }

  /** Set the click-to-walk route to a cell; returns true when a path exists. */
  function routeTo(cellX, cellY) {
    const grid = state.maze.grid;
    const target = nearestFloor(grid, cellX, cellY);
    const from = { x: Math.floor(state.player.x), y: Math.floor(state.player.y) };
    const path = findPath(grid, from.x, from.y, target.x, target.y);
    if (!path || path.length < 2) return false;
    state.route = path;
    state.routeIndex = 1;
    return true;
  }

  /** Spend a hint: show the true route to the key (or exit) for a few seconds. */
  function useHint() {
    if (state.hintsLeft <= 0 || state.won) return false;
    const grid = state.maze.grid;
    const goal = state.hasKey ? state.maze.exit : state.maze.key;
    const from = { x: Math.floor(state.player.x), y: Math.floor(state.player.y) };
    const path = findPath(grid, from.x, from.y, goal.x, goal.y);
    if (!path) return false;
    state.hintsLeft -= 1;
    state.score = Math.max(0, state.score - SCORE.hintCost);
    state.hintPath = path;
    state.hintTimer = 4.5;
    return true;
  }

  function burst(x, y, colour, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = rng.range(0, Math.PI * 2);
      const v = rng.range(speed * 0.3, speed);
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - 0.4,
        life: rng.range(0.35, 0.8),
        age: 0,
        colour,
        size: rng.range(0.03, 0.075),
      });
    }
  }

  function updateShadows(dt) {
    const grid = state.maze.grid;
    const player = state.player;
    let events = 0;
    for (const shadow of state.shadows) {
      shadow.phase += dt * 3.1;
      shadow.repath -= dt;
      const dx = player.x - shadow.x;
      const dy = player.y - shadow.y;
      const dist = Math.hypot(dx, dy);
      if (shadow.repath <= 0) {
        shadow.repath = 0.45;
        const from = { x: Math.floor(shadow.x), y: Math.floor(shadow.y) };
        let goal;
        if (dist <= SHADOW_SENSE) {
          goal = { x: Math.floor(player.x), y: Math.floor(player.y) };
        } else if (!shadow.path || shadow.pathIndex >= shadow.path.length) {
          // Wander: pick a floor cell a few steps away and drift toward it.
          goal = nearestFloor(
            grid,
            from.x + rng.int(-5, 5),
            from.y + rng.int(-5, 5),
          );
        }
        if (goal) {
          const path = findPath(grid, from.x, from.y, goal.x, goal.y);
          if (path && path.length > 1) {
            shadow.path = path;
            shadow.pathIndex = 1;
          }
        }
      }
      if (shadow.path && shadow.pathIndex < shadow.path.length) {
        const node = shadow.path[shadow.pathIndex];
        const tx = node.x + 0.5;
        const ty = node.y + 0.5;
        const mx = tx - shadow.x;
        const my = ty - shadow.y;
        const len = Math.hypot(mx, my);
        if (len < 0.08) {
          shadow.pathIndex += 1;
        } else {
          shadow.x += (mx / len) * SHADOW_SPEED * dt;
          shadow.y += (my / len) * SHADOW_SPEED * dt;
        }
      }
      if (dist < SHADOW_TOUCH && player.hurtTimer <= 0 && !state.won) {
        player.hurtTimer = PLAYER.hurtCooldown;
        state.time += PLAYER.shadowPenalty;
        state.score = Math.max(0, state.score - 40);
        burst(player.x, player.y, '190,140,255', 16, 2.2);
        // The touch shoves the player back along the way they came.
        const push = 0.9;
        const px = player.x - (dx / (dist || 1)) * push;
        const py = player.y - (dy / (dist || 1)) * push;
        if (!collides(px, player.y)) player.x = px;
        if (!collides(player.x, py)) player.y = py;
        state.route = null;
        events |= EVENT_HURT;
      }
    }
    return events;
  }

  function collect() {
    const player = state.player;
    const maze = state.maze;
    let events = 0;
    for (const coin of maze.coins) {
      if (coin.taken) continue;
      if (Math.hypot(coin.x + 0.5 - player.x, coin.y + 0.5 - player.y) < PICKUP_RANGE) {
        coin.taken = true;
        state.coinsGot += 1;
        state.score += SCORE.coin;
        burst(coin.x + 0.5, coin.y + 0.5, '255,215,90', 10, 1.6);
        events |= EVENT_COIN;
      }
    }
    for (const flask of maze.flasks) {
      if (flask.taken) continue;
      if (Math.hypot(flask.x + 0.5 - player.x, flask.y + 0.5 - player.y) < PICKUP_RANGE) {
        flask.taken = true;
        player.oil = Math.min(PLAYER.startOil, player.oil + PLAYER.oilPerFlask);
        state.score += SCORE.flask;
        burst(flask.x + 0.5, flask.y + 0.5, '255,170,60', 12, 1.8);
        events |= EVENT_FLASK;
      }
    }
    if (!state.hasKey) {
      const k = maze.key;
      if (Math.hypot(k.x + 0.5 - player.x, k.y + 0.5 - player.y) < PICKUP_RANGE) {
        state.hasKey = true;
        state.score += SCORE.key;
        burst(k.x + 0.5, k.y + 0.5, '255,230,140', 20, 2.4);
        events |= EVENT_KEY;
      }
    }
    const exit = maze.exit;
    if (Math.hypot(exit.x + 0.5 - player.x, exit.y + 0.5 - player.y) < 0.62) {
      if (state.hasKey && !state.won) {
        state.won = true;
        const bonus = Math.max(0, Math.round(maze.parTime - state.time)) * SCORE.timeBonusPerSecond;
        state.score += bonus;
        const stars = state.time <= maze.parTime ? 3 : state.time <= maze.parTime * 1.6 ? 2 : 1;
        state.winStats = {
          time: state.time,
          steps: state.steps,
          coins: state.coinsGot,
          coinsTotal: maze.coins.length,
          score: state.score,
          bonus,
          stars,
          parTime: maze.parTime,
        };
        state.totalScore += state.score;
        state.totalTime += state.time;
        burst(exit.x + 0.5, exit.y + 0.5, '255,240,180', 34, 3.0);
        events |= EVENT_WIN;
      } else if (!state.hasKey) {
        events |= EVENT_DOOR_LOCKED;
      }
    }
    return events;
  }

  /**
   * Advance the simulation by dt. input is { x, y } in -1..1 (keyboard
   * vector); a zero vector lets an active click route drive instead.
   * Returns an event bitmask for sound and announcements.
   */
  function step(dt, input) {
    if (state.won) {
      updateParticles(dt);
      return 0;
    }
    const player = state.player;
    state.time += dt;
    state.flicker += dt;
    player.oil = Math.max(0, player.oil - PLAYER.oilDrain * state.level.oilScale * dt);
    player.hurtTimer = Math.max(0, player.hurtTimer - dt);
    if (state.hintTimer > 0) {
      state.hintTimer -= dt;
      if (state.hintTimer <= 0) state.hintPath = null;
    }

    let mx = input.x;
    let my = input.y;
    if (mx !== 0 || my !== 0) {
      state.route = null; // the keyboard always wins over a click route
    } else if (state.route && state.routeIndex < state.route.length) {
      const node = state.route[state.routeIndex];
      const dx = node.x + 0.5 - player.x;
      const dy = node.y + 0.5 - player.y;
      const len = Math.hypot(dx, dy);
      if (len < 0.09) {
        state.routeIndex += 1;
      } else {
        mx = dx / len;
        my = dy / len;
      }
    }
    const mag = Math.hypot(mx, my);
    player.moving = mag > 0.01;
    if (player.moving) {
      const vx = (mx / mag) * PLAYER.speed;
      const vy = (my / mag) * PLAYER.speed;
      const nx = player.x + vx * dt;
      if (!collides(nx, player.y)) player.x = nx;
      const ny = player.y + vy * dt;
      if (!collides(player.x, ny)) player.y = ny;
      player.vx = vx;
      player.vy = vy;
      if (Math.abs(vx) > 0.2) player.facing = vx > 0 ? 1 : -1;
      state.walkPhase += dt * 9;
      const cell = key2(Math.floor(player.x), Math.floor(player.y));
      if (cell !== state.lastCell) {
        state.lastCell = cell;
        state.steps += 1;
        state.trail.push({ x: player.x, y: player.y, age: 0 });
        if (state.trail.length > 900) state.trail.shift();
      }
    } else {
      player.vx = 0;
      player.vy = 0;
    }

    revealAround(player.x, player.y);
    let events = collect();
    events |= updateShadows(dt);
    updateParticles(dt);
    for (const mark of state.trail) mark.age += dt;
    return events;
  }

  function updateParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        state.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy = p.vy * 0.92 - dt * 0.5;
    }
  }

  loadLevel(0);
  return {
    state,
    step,
    loadLevel,
    routeTo,
    useHint,
    lightRadius,
    exploredShare() {
      // Share of floor cells explored; revealed wall cells outline the map
      // but do not count toward the explored percentage.
      let floors = 0;
      let seen = 0;
      const grid = state.maze.grid;
      for (let y = 0; y < grid.length; y += 1) {
        for (let x = 0; x < grid[y].length; x += 1) {
          if (grid[y][x] !== 0) continue;
          floors += 1;
          if (state.explored.has(key2(x, y))) seen += 1;
        }
      }
      return floors === 0 ? 0 : seen / floors;
    },
  };
}
