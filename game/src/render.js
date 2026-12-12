// Rendering: a top-down stone maze lit by the player's lantern. Explored
// cells stay on the map as dim memory, the lantern burns a bright hole in
// the darkness, and the minimap fills cell by cell as the run explores.
// Screens: title (over a full-maze backdrop), play, pause, level complete
// (the whole maze revealed with the walked path), and game complete.

import { LEVELS, PLAYER, TILE } from './config.js';
import { key2 } from './maze.js';
import { cellHash } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';
export const SCREEN_COMPLETE = 'complete';

const TITLE_FONT = 'Georgia, "Times New Roman", serif';
const UI_FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m + ':' + String(s).padStart(2, '0');
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dark = document.createElement('canvas');
  const dctx = dark.getContext('2d');
  let width = 0;
  let height = 0;
  let dpr = 1;
  const camera = { x: 0, y: 0, tile: TILE };
  let buttons = [];

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    dark.width = canvas.width;
    dark.height = canvas.height;
  }
  resize();
  window.addEventListener('resize', resize);

  function layout(state) {
    const grid = state.maze.grid;
    const cols = grid[0].length;
    const rows = grid.length;
    const tile = Math.max(28, Math.min(48, Math.floor(Math.min(width / 19, height / 13))));
    camera.tile = tile;
    const viewW = width / tile;
    const viewH = height / tile;
    let cx = state.player.x - viewW / 2;
    let cy = state.player.y - viewH / 2;
    cx = cols <= viewW ? (cols - viewW) / 2 : Math.max(0, Math.min(cols - viewW, cx));
    cy = rows <= viewH ? (rows - viewH) / 2 : Math.max(0, Math.min(rows - viewH, cy));
    camera.x = cx;
    camera.y = cy;
  }

  function toScreen(wx, wy) {
    return { x: (wx - camera.x) * camera.tile, y: (wy - camera.y) * camera.tile };
  }

  /** Convert a canvas click to a maze cell (used by click-to-walk). */
  function screenToCell(px, py) {
    return {
      x: Math.floor(camera.x + px / camera.tile),
      y: Math.floor(camera.y + py / camera.tile),
    };
  }

  function drawFloorTile(x, y, theme, explored) {
    const p = toScreen(x, y);
    const t = camera.tile;
    if (p.x + t < 0 || p.y + t < 0 || p.x > width || p.y > height) return;
    ctx.fillStyle = (x + y) % 2 === 0 ? theme.floorA : theme.floorB;
    ctx.fillRect(p.x, p.y, t + 1, t + 1);
    ctx.strokeStyle = theme.floorLine;
    ctx.lineWidth = 1;
    ctx.strokeRect(p.x + 0.5, p.y + 0.5, t - 1, t - 1);
    // Pebbles and worn spots, fixed per cell so the floor never shimmers.
    const h1 = cellHash(x, y, 3);
    const h2 = cellHash(x, y, 7);
    if (h1 > 0.55) {
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.beginPath();
      ctx.arc(p.x + t * (0.2 + h2 * 0.6), p.y + t * (0.25 + h1 * 0.5), t * 0.05, 0, Math.PI * 2);
      ctx.fill();
    }
    if (h2 > 0.8) {
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.beginPath();
      ctx.ellipse(p.x + t * 0.5, p.y + t * 0.55, t * 0.22, t * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (!explored) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(p.x, p.y, t + 1, t + 1);
    }
  }

  function drawWallTile(grid, x, y, theme) {
    const p = toScreen(x, y);
    const t = camera.tile;
    if (p.x + t < 0 || p.y + t < 0 || p.x > width || p.y > height) return;
    const below = y + 1 < grid.length && grid[y + 1][x] === 0;
    // Face (front of the block) then a lighter top slab, so walls read 3D.
    ctx.fillStyle = theme.wallFace;
    ctx.fillRect(p.x, p.y, t + 1, t + 1);
    const slab = below ? t * 0.68 : t;
    ctx.fillStyle = theme.wallTop;
    ctx.fillRect(p.x, p.y, t + 1, slab);
    ctx.fillStyle = theme.wallEdge;
    ctx.fillRect(p.x, p.y, t + 1, Math.max(2, t * 0.07));
    if (below) {
      ctx.fillStyle = theme.wallShadow;
      ctx.fillRect(p.x, p.y + slab, t + 1, t - slab + 1);
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(p.x, p.y + slab, t + 1, 2);
    }
    // Brick seams and a crack on some blocks.
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + slab * 0.5);
    ctx.lineTo(p.x + t, p.y + slab * 0.5);
    const seamX = p.x + t * (0.3 + cellHash(x, y, 11) * 0.4);
    ctx.moveTo(seamX, p.y);
    ctx.lineTo(seamX, p.y + slab * 0.5);
    ctx.stroke();
    if (cellHash(x, y, 13) > 0.72) {
      ctx.strokeStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      const cx0 = p.x + t * 0.3;
      const cy0 = p.y + t * 0.15;
      ctx.moveTo(cx0, cy0);
      ctx.lineTo(cx0 + t * 0.12, cy0 + t * 0.2);
      ctx.lineTo(cx0 + t * 0.05, cy0 + t * 0.38);
      ctx.stroke();
    }
  }

  function drawTiles(state, revealAll) {
    const grid = state.maze.grid;
    const theme = state.level.theme;
    const t = camera.tile;
    const x0 = Math.max(0, Math.floor(camera.x) - 1);
    const y0 = Math.max(0, Math.floor(camera.y) - 1);
    const x1 = Math.min(grid[0].length - 1, Math.ceil(camera.x + width / t) + 1);
    const y1 = Math.min(grid.length - 1, Math.ceil(camera.y + height / t) + 1);
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const explored = revealAll || state.explored.has(key2(x, y));
        if (!explored) continue;
        if (grid[y][x] === 0) drawFloorTile(x, y, theme, true);
      }
    }
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const explored = revealAll || state.explored.has(key2(x, y));
        if (!explored) continue;
        if (grid[y][x] === 1) drawWallTile(grid, x, y, theme);
      }
    }
  }

  function drawTrail(state) {
    ctx.fillStyle = 'rgba(255,240,200,0.20)';
    for (const mark of state.trail) {
      const fade = Math.max(0, 1 - mark.age / 26);
      if (fade <= 0) continue;
      const p = toScreen(mark.x, mark.y);
      ctx.globalAlpha = fade * 0.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, camera.tile * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawCoin(x, y, now) {
    const p = toScreen(x + 0.5, y + 0.5);
    const t = camera.tile;
    const squash = Math.abs(Math.sin(now * 3.2 + x * 1.7 + y));
    const r = t * 0.17;
    ctx.fillStyle = 'rgba(255,215,90,0.25)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, Math.max(2, r * squash), r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b8860b';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath();
    ctx.ellipse(p.x - r * 0.25 * squash, p.y - r * 0.3, Math.max(1, r * 0.3 * squash), r * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawFlask(x, y, now, theme) {
    const p = toScreen(x + 0.5, y + 0.5);
    const t = camera.tile;
    const bob = Math.sin(now * 2.4 + x + y * 2) * t * 0.03;
    ctx.fillStyle = 'rgba(' + theme.glow + ',0.28)';
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob, t * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c96a2c';
    rr(ctx, p.x - t * 0.1, p.y - t * 0.12 + bob, t * 0.2, t * 0.3, t * 0.06);
    ctx.fill();
    ctx.fillStyle = '#ffb347';
    rr(ctx, p.x - t * 0.07, p.y - t * 0.02 + bob, t * 0.14, t * 0.16, t * 0.04);
    ctx.fill();
    ctx.fillStyle = '#7a4a21';
    ctx.fillRect(p.x - t * 0.045, p.y - t * 0.2 + bob, t * 0.09, t * 0.09);
  }

  function drawKey(x, y, now) {
    const p = toScreen(x + 0.5, y + 0.5);
    const t = camera.tile;
    const bob = Math.sin(now * 2.8) * t * 0.05;
    ctx.fillStyle = 'rgba(255,230,140,0.35)';
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob, t * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffe27a';
    ctx.lineWidth = Math.max(2.5, t * 0.07);
    ctx.beginPath();
    ctx.arc(p.x - t * 0.1, p.y + bob, t * 0.11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + bob);
    ctx.lineTo(p.x + t * 0.24, p.y + bob);
    ctx.moveTo(p.x + t * 0.16, p.y + bob);
    ctx.lineTo(p.x + t * 0.16, p.y + t * 0.1 + bob);
    ctx.moveTo(p.x + t * 0.24, p.y + bob);
    ctx.lineTo(p.x + t * 0.24, p.y + t * 0.13 + bob);
    ctx.stroke();
  }

  function drawExit(state, now) {
    const exit = state.maze.exit;
    const theme = state.level.theme;
    const p = toScreen(exit.x, exit.y);
    const t = camera.tile;
    const open = state.hasKey;
    // Beacon pillar: a soft shaft of light so the way out is worth finding.
    const explored = state.explored.has(key2(exit.x, exit.y));
    const beam = ctx.createLinearGradient(p.x, p.y - t * 2.4, p.x, p.y + t);
    beam.addColorStop(0, 'rgba(' + theme.glow + ',0)');
    beam.addColorStop(1, 'rgba(' + theme.glow + ',' + (explored ? 0.4 : 0.16) + ')');
    ctx.fillStyle = beam;
    ctx.fillRect(p.x + t * 0.18, p.y - t * 2.4, t * 0.64, t * 3.4);
    // Stone arch with a door.
    ctx.fillStyle = '#3a3f5e';
    rr(ctx, p.x + t * 0.08, p.y + t * 0.04, t * 0.84, t * 0.94, t * 0.3);
    ctx.fill();
    ctx.fillStyle = open ? '#ffe9a8' : '#5d4326';
    rr(ctx, p.x + t * 0.2, p.y + t * 0.18, t * 0.6, t * 0.8, t * 0.22);
    ctx.fill();
    if (open) {
      ctx.fillStyle = 'rgba(255,255,230,0.85)';
      rr(ctx, p.x + t * 0.3, p.y + t * 0.3, t * 0.4, t * 0.62, t * 0.16);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x + t * 0.5, p.y + t * 0.2);
      ctx.lineTo(p.x + t * 0.5, p.y + t * 0.96);
      ctx.stroke();
      // Padlock.
      ctx.fillStyle = '#d9d9e3';
      rr(ctx, p.x + t * 0.4, p.y + t * 0.52, t * 0.2, t * 0.18, 3);
      ctx.fill();
      ctx.strokeStyle = '#d9d9e3';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x + t * 0.5, p.y + t * 0.52, t * 0.07, Math.PI, 0);
      ctx.stroke();
    }
    ctx.fillStyle = theme.accentSoft;
    ctx.font = '700 ' + Math.max(10, t * 0.26) + 'px ' + UI_FONT;
    ctx.textAlign = 'center';
    ctx.fillText('EXIT', p.x + t * 0.5, p.y - t * 0.08 + Math.sin(now * 2) * 1.5);
  }

  function drawShadow(shadow, now) {
    const p = toScreen(shadow.x, shadow.y);
    const t = camera.tile;
    const wobble = Math.sin(shadow.phase) * t * 0.04;
    ctx.fillStyle = 'rgba(10,6,24,0.92)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + wobble, t * 0.3, t * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(90,60,160,0.5)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - t * 0.06 + wobble, t * 0.2, t * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wispy tail.
    ctx.strokeStyle = 'rgba(10,6,24,0.8)';
    ctx.lineWidth = t * 0.1;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + t * 0.3 + wobble);
    ctx.quadraticCurveTo(p.x + Math.sin(now * 5 + shadow.phase) * t * 0.15, p.y + t * 0.5, p.x, p.y + t * 0.62);
    ctx.stroke();
    // Eyes.
    const blink = Math.sin(now * 1.7 + shadow.phase * 2) > 0.92 ? 0.2 : 1;
    ctx.fillStyle = '#c9a7ff';
    ctx.beginPath();
    ctx.ellipse(p.x - t * 0.1, p.y - t * 0.05 + wobble, t * 0.045, t * 0.07 * blink, 0, 0, Math.PI * 2);
    ctx.ellipse(p.x + t * 0.1, p.y - t * 0.05 + wobble, t * 0.045, t * 0.07 * blink, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlayer(state, now) {
    const player = state.player;
    const theme = state.level.theme;
    const p = toScreen(player.x, player.y);
    const t = camera.tile;
    const bob = player.moving ? Math.abs(Math.sin(state.walkPhase)) * t * 0.05 : Math.sin(now * 2) * t * 0.015;
    const hurt = player.hurtTimer > 0 && Math.floor(now * 12) % 2 === 0;
    // Shadow under the figure.
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + t * 0.34, t * 0.26, t * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cloak.
    ctx.fillStyle = hurt ? '#e8e8f2' : '#7a4fd0';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - t * 0.34 - bob);
    ctx.quadraticCurveTo(p.x + t * 0.3, p.y - t * 0.1 - bob, p.x + t * 0.26, p.y + t * 0.32 - bob);
    ctx.lineTo(p.x - t * 0.26, p.y + t * 0.32 - bob);
    ctx.quadraticCurveTo(p.x - t * 0.3, p.y - t * 0.1 - bob, p.x, p.y - t * 0.34 - bob);
    ctx.fill();
    ctx.fillStyle = hurt ? '#ffffff' : '#9a74e8';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - t * 0.34 - bob);
    ctx.quadraticCurveTo(p.x + t * 0.16, p.y - t * 0.12 - bob, p.x + t * 0.12, p.y + t * 0.3 - bob);
    ctx.lineTo(p.x - t * 0.12, p.y + t * 0.3 - bob);
    ctx.quadraticCurveTo(p.x - t * 0.16, p.y - t * 0.12 - bob, p.x, p.y - t * 0.34 - bob);
    ctx.fill();
    // Hood and face.
    ctx.fillStyle = '#5b3aa8';
    ctx.beginPath();
    ctx.arc(p.x, p.y - t * 0.3 - bob, t * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd9b3';
    ctx.beginPath();
    ctx.arc(p.x + player.facing * t * 0.03, p.y - t * 0.27 - bob, t * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b2140';
    ctx.beginPath();
    ctx.arc(p.x + player.facing * t * 0.07, p.y - t * 0.28 - bob, t * 0.02, 0, Math.PI * 2);
    ctx.fill();
    // The lantern, held out on the facing side.
    const lx = p.x + player.facing * t * 0.3;
    const ly = p.y + t * 0.02 - bob + Math.sin(state.walkPhase * 0.5) * t * 0.02;
    ctx.strokeStyle = '#3a2c14';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x + player.facing * t * 0.12, p.y - t * 0.05 - bob);
    ctx.lineTo(lx, ly - t * 0.12);
    ctx.stroke();
    ctx.fillStyle = 'rgba(' + theme.glow + ',0.5)';
    ctx.beginPath();
    ctx.arc(lx, ly, t * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffca6a';
    rr(ctx, lx - t * 0.07, ly - t * 0.11, t * 0.14, t * 0.2, 3);
    ctx.fill();
    ctx.fillStyle = '#fff6d8';
    ctx.beginPath();
    ctx.arc(lx, ly, t * 0.045, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3a2c14';
    ctx.lineWidth = 1.5;
    rr(ctx, lx - t * 0.07, ly - t * 0.11, t * 0.14, t * 0.2, 3);
    ctx.stroke();
  }

  function drawDarkness(state, now, lightTiles) {
    const theme = state.level.theme;
    dctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    dctx.clearRect(0, 0, width, height);
    dctx.globalCompositeOperation = 'source-over';
    dctx.fillStyle = theme.darkness;
    dctx.globalAlpha = 0.84;
    dctx.fillRect(0, 0, width, height);
    dctx.globalAlpha = 1;
    dctx.globalCompositeOperation = 'destination-out';
    // Memory light: every explored cell keeps a dim ghost of itself, so the
    // maze the player has walked stays readable while the dark ahead of the
    // lantern stays black. The map visibly fills as the run explores.
    const t = camera.tile;
    const mx0 = Math.max(0, Math.floor(camera.x) - 1);
    const my0 = Math.max(0, Math.floor(camera.y) - 1);
    const mx1 = Math.min(state.maze.grid[0].length - 1, Math.ceil(camera.x + width / t) + 1);
    const my1 = Math.min(state.maze.grid.length - 1, Math.ceil(camera.y + height / t) + 1);
    for (let cy = my0; cy <= my1; cy += 1) {
      for (let cx = mx0; cx <= mx1; cx += 1) {
        if (!state.explored.has(key2(cx, cy))) continue;
        const c = toScreen(cx + 0.5, cy + 0.5);
        const mr = t * 0.95;
        const mg = dctx.createRadialGradient(c.x, c.y, 1, c.x, c.y, mr);
        mg.addColorStop(0, 'rgba(0,0,0,0.52)');
        mg.addColorStop(1, 'rgba(0,0,0,0)');
        dctx.fillStyle = mg;
        dctx.beginPath();
        dctx.arc(c.x, c.y, mr, 0, Math.PI * 2);
        dctx.fill();
      }
    }
    // Punch the lantern's hole, with a living flicker.
    const p = toScreen(state.player.x, state.player.y);
    const flicker = 1 + Math.sin(now * 11) * 0.02 + Math.sin(now * 23 + 1.3) * 0.015;
    const radius = lightTiles * camera.tile * flicker;
    const hole = dctx.createRadialGradient(p.x, p.y, radius * 0.1, p.x, p.y, radius);
    hole.addColorStop(0, 'rgba(0,0,0,1)');
    hole.addColorStop(0.62, 'rgba(0,0,0,0.94)');
    hole.addColorStop(0.85, 'rgba(0,0,0,0.5)');
    hole.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = hole;
    dctx.beginPath();
    dctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    dctx.fill();
    // A smaller hole over the exit beacon once its cell is explored.
    const exit = state.maze.exit;
    if (state.explored.has(key2(exit.x, exit.y))) {
      const e = toScreen(exit.x + 0.5, exit.y + 0.5);
      const er = camera.tile * 1.15;
      const eg = dctx.createRadialGradient(e.x, e.y, 2, e.x, e.y, er);
      eg.addColorStop(0, 'rgba(0,0,0,0.75)');
      eg.addColorStop(1, 'rgba(0,0,0,0)');
      dctx.fillStyle = eg;
      dctx.beginPath();
      dctx.arc(e.x, e.y, er, 0, Math.PI * 2);
      dctx.fill();
    }
    ctx.drawImage(dark, 0, 0, width, height);
    // Warm tint inside the light.
    ctx.globalCompositeOperation = 'lighter';
    const warm = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, radius * 0.95);
    warm.addColorStop(0, 'rgba(' + theme.glow + ',0.20)');
    warm.addColorStop(0.6, 'rgba(' + theme.glow + ',0.07)');
    warm.addColorStop(1, 'rgba(' + theme.glow + ',0)');
    ctx.fillStyle = warm;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius * 0.95, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }

  function panel(x, y, w, h, theme) {
    ctx.fillStyle = 'rgba(10,10,22,0.78)';
    rr(ctx, x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(' + theme.glow + ',0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function addButton(id, x, y, w, h, label, theme, primary) {
    buttons.push({ id, x, y, w, h });
    ctx.fillStyle = primary ? theme.accent : 'rgba(255,255,255,0.10)';
    rr(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = primary ? theme.accentSoft : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = primary ? '#241a08' : '#f2f0ff';
    ctx.font = '700 ' + Math.max(13, Math.min(17, h * 0.42)) + 'px ' + UI_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
  }

  function drawMinimap(state, x, y, maxW, maxH) {
    const grid = state.maze.grid;
    const cols = grid[0].length;
    const rows = grid.length;
    const cell = Math.max(3, Math.floor(Math.min(maxW / cols, maxH / rows)));
    const w = cell * cols;
    const h = cell * rows;
    const theme = state.level.theme;
    panel(x - 8, y - 26, w + 16, h + 38, theme);
    ctx.fillStyle = theme.accentSoft;
    ctx.font = '700 11px ' + UI_FONT;
    ctx.textAlign = 'left';
    ctx.fillText('MAP', x, y - 10);
    for (let cy = 0; cy < rows; cy += 1) {
      for (let cx = 0; cx < cols; cx += 1) {
        if (!state.explored.has(key2(cx, cy))) {
          // Unexplored: a whisper of a cell, so the map reads as a canvas
          // waiting to be filled rather than empty panel.
          ctx.fillStyle = 'rgba(255,255,255,0.045)';
          ctx.fillRect(x + cx * cell, y + cy * cell, cell - 0.5, cell - 0.5);
          continue;
        }
        ctx.fillStyle = grid[cy][cx] === 1 ? theme.wallEdge : theme.floorA;
        ctx.fillRect(x + cx * cell, y + cy * cell, cell - 0.5, cell - 0.5);
      }
    }
    // Markers only for cells already explored: the map fills as you go.
    const maze = state.maze;
    for (const coin of maze.coins) {
      if (coin.taken || !state.explored.has(key2(coin.x, coin.y))) continue;
      ctx.fillStyle = '#ffd75e';
      ctx.beginPath();
      ctx.arc(x + (coin.x + 0.5) * cell, y + (coin.y + 0.5) * cell, Math.max(1.6, cell * 0.22), 0, Math.PI * 2);
      ctx.fill();
    }
    if (!state.hasKey && state.explored.has(key2(maze.key.x, maze.key.y))) {
      ctx.fillStyle = '#ffe27a';
      ctx.beginPath();
      ctx.arc(x + (maze.key.x + 0.5) * cell, y + (maze.key.y + 0.5) * cell, Math.max(2.2, cell * 0.32), 0, Math.PI * 2);
      ctx.fill();
    }
    if (state.explored.has(key2(maze.exit.x, maze.exit.y))) {
      ctx.fillStyle = state.hasKey ? '#a8ffb0' : '#ff9d9d';
      ctx.fillRect(x + maze.exit.x * cell - 1, y + maze.exit.y * cell - 1, cell + 2, cell + 2);
    }
    for (const shadow of state.shadows) {
      const sx = Math.floor(shadow.x);
      const sy = Math.floor(shadow.y);
      if (!state.explored.has(key2(sx, sy))) continue;
      ctx.fillStyle = '#c9a7ff';
      ctx.beginPath();
      ctx.arc(x + shadow.x * cell, y + shadow.y * cell, Math.max(2, cell * 0.3), 0, Math.PI * 2);
      ctx.fill();
    }
    // Player dot with a soft pulse.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + state.player.x * cell, y + state.player.y * cell, Math.max(2.4, cell * 0.36), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    return { w: w + 16, h: h + 38 };
  }

  function drawHud(state, ui, world) {
    const theme = state.level.theme;
    // Top-left run panel: level, clock, steps, coins, score.
    panel(14, 14, 330, 92, theme);
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.accentSoft;
    ctx.font = '700 17px ' + TITLE_FONT;
    ctx.fillText('Level ' + (state.levelIndex + 1) + ' — ' + state.level.name, 28, 40);
    ctx.fillStyle = '#f2f0ff';
    ctx.font = '600 15px ' + UI_FONT;
    ctx.fillText('Time ' + formatTime(state.time) + '  ·  Steps ' + state.steps, 28, 64);
    ctx.fillText('Coins ' + state.coinsGot + '/' + state.maze.coins.length + '  ·  Score ' + state.score, 28, 86);
    // Lantern oil bar.
    const oilShare = Math.max(0, state.player.oil / PLAYER.startOil);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    rr(ctx, 28, 94, 180, 8, 4);
    ctx.fill();
    ctx.fillStyle = oilShare < 0.25 ? '#ff7a5a' : theme.accent;
    if (oilShare > 0.01) {
      rr(ctx, 28, 94, 180 * oilShare, 8, 4);
      ctx.fill();
    }
    ctx.fillStyle = '#cfd0e8';
    ctx.font = '600 10px ' + UI_FONT;
    ctx.fillText('LANTERN OIL', 214, 102);
    // Key indicator.
    ctx.font = '700 13px ' + UI_FONT;
    ctx.fillStyle = state.hasKey ? '#ffe27a' : 'rgba(255,255,255,0.45)';
    ctx.fillText(state.hasKey ? 'Key: carried' : 'Key: find it', 262, 40);
    // Minimap top-right.
    const mapW = 230;
    const mapSize = drawMinimap(state, width - mapW - 22, 40, mapW, 190);
    const share = Math.round(world.exploredShare() * 100);
    ctx.fillStyle = '#cfd0e8';
    ctx.font = '600 11px ' + UI_FONT;
    ctx.textAlign = 'right';
    ctx.fillText('Explored ' + share + '%', width - 22, 40 - 26 + mapSize.h + 18);
    // Goal line under the run panel.
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(242,240,255,0.92)';
    ctx.font = '600 13px ' + UI_FONT;
    const goal = state.hasKey ? 'Goal: reach the EXIT door' : 'Goal: find the golden key';
    ctx.fillText(goal, 28, 132);
    if (ui.message && ui.messageTimer > 0) {
      ctx.fillStyle = '#ffd9a0';
      ctx.font = '700 15px ' + UI_FONT;
      ctx.fillText(ui.message, 28, 156);
    }
    // Controls reminder, bottom-left.
    ctx.fillStyle = 'rgba(230,230,250,0.75)';
    ctx.font = '500 12px ' + UI_FONT;
    ctx.fillText('WASD / arrows to move · click a tile to walk there · H hint · P pause', 16, height - 14);
    // Buttons bottom-right.
    const bw = 104;
    const bh = 38;
    const by = height - bh - 14;
    addButton('hint', width - (bw + 10) * 4 - 4, by, bw, bh, 'Hint (' + state.hintsLeft + ')', theme, false);
    addButton('restart', width - (bw + 10) * 3 - 4, by, bw, bh, 'Restart', theme, false);
    addButton('sound', width - (bw + 10) * 2 - 4, by, bw, bh, ui.muted ? 'Sound: off' : 'Sound: on', theme, false);
    addButton('pause', width - (bw + 10) - 4, by, bw, bh, 'Pause', theme, false);
  }

  function drawHintPath(state, now) {
    if (!state.hintPath) return;
    const theme = state.level.theme;
    ctx.fillStyle = theme.accent;
    for (let i = 1; i < state.hintPath.length; i += 1) {
      const cell = state.hintPath[i];
      const p = toScreen(cell.x + 0.5, cell.y + 0.5);
      const pulse = 0.6 + 0.4 * Math.sin(now * 5 - i * 0.4);
      ctx.globalAlpha = Math.max(0.25, pulse) * Math.min(1, state.hintTimer);
      ctx.beginPath();
      ctx.arc(p.x, p.y, camera.tile * 0.11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawRouteMarker(state, now) {
    if (!state.route || state.routeIndex >= state.route.length) return;
    const goal = state.route[state.route.length - 1];
    const p = toScreen(goal.x + 0.5, goal.y + 0.5);
    ctx.strokeStyle = state.level.theme.accent;
    ctx.lineWidth = 2;
    const r = camera.tile * (0.2 + 0.05 * Math.sin(now * 5));
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x - r, p.y);
    ctx.lineTo(p.x + r, p.y);
    ctx.moveTo(p.x, p.y - r);
    ctx.lineTo(p.x, p.y + r);
    ctx.stroke();
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      const s = toScreen(p.x, p.y);
      const alpha = 1 - p.age / p.life;
      ctx.fillStyle = 'rgba(' + p.colour + ',' + (alpha * 0.9).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(s.x, s.y, p.size * camera.tile, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlay(state, ui, world, now, revealAll) {
    layout(state);
    ctx.fillStyle = state.level.theme.darkness;
    ctx.fillRect(0, 0, width, height);
    drawTiles(state, revealAll);
    drawTrail(state);
    const maze = state.maze;
    for (const coin of maze.coins) {
      if (!coin.taken && (revealAll || state.explored.has(key2(coin.x, coin.y)))) drawCoin(coin.x, coin.y, now);
    }
    for (const flask of maze.flasks) {
      if (!flask.taken && (revealAll || state.explored.has(key2(flask.x, flask.y)))) {
        drawFlask(flask.x, flask.y, now, state.level.theme);
      }
    }
    if (!state.hasKey && (revealAll || state.explored.has(key2(maze.key.x, maze.key.y)))) {
      drawKey(maze.key.x, maze.key.y, now);
    }
    drawExit(state, now);
    drawHintPath(state, now);
    drawRouteMarker(state, now);
    drawPlayer(state, now);
    drawDarkness(state, now, world.lightRadius());
    // Shadows stay readable at the fog's edge: eyes first, body in the light.
    for (const shadow of state.shadows) {
      const dist = Math.hypot(shadow.x - state.player.x, shadow.y - state.player.y);
      if (revealAll || dist < world.lightRadius() + 1.6) drawShadow(shadow, now);
    }
    drawParticles(state);
    drawHud(state, ui, world);
  }

  function drawFullMazeBackdrop(state, dim) {
    const grid = state.maze.grid;
    const cols = grid[0].length;
    const rows = grid.length;
    const theme = state.level.theme;
    const cell = Math.min(width / (cols + 2), height / (rows + 2));
    const ox = (width - cell * cols) / 2;
    const oy = (height - cell * rows) / 2;
    ctx.fillStyle = theme.darkness;
    ctx.fillRect(0, 0, width, height);
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        ctx.fillStyle = grid[y][x] === 1 ? theme.wallFace : (x + y) % 2 === 0 ? theme.floorA : theme.floorB;
        ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell + 0.5);
        if (grid[y][x] === 1) {
          ctx.fillStyle = theme.wallTop;
          ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell * 0.55);
        }
      }
    }
    ctx.fillStyle = 'rgba(4,4,14,' + dim + ')';
    ctx.fillRect(0, 0, width, height);
    return { ox, oy, cell };
  }

  function drawTitle(state, ui, now) {
    drawFullMazeBackdrop(state, 0.55);
    const theme = state.level.theme;
    const cx = width / 2;
    // Lantern glow behind the title.
    const glow = ctx.createRadialGradient(cx, height * 0.3, 10, cx, height * 0.3, width * 0.42);
    glow.addColorStop(0, 'rgba(' + theme.glow + ',0.30)');
    glow.addColorStop(1, 'rgba(' + theme.glow + ',0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.fillStyle = theme.accentSoft;
    ctx.font = '700 ' + Math.min(84, width * 0.075) + 'px ' + TITLE_FONT;
    ctx.shadowColor = 'rgba(' + theme.glow + ',0.8)';
    ctx.shadowBlur = 26;
    ctx.fillText('LANTERN MAZE', cx, height * 0.24);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#e9e7ff';
    ctx.font = '600 ' + Math.min(21, width * 0.02) + 'px ' + UI_FONT;
    ctx.fillText('Find the key. Reach the door. Mind the dark — and the shadows in it.', cx, height * 0.24 + 42);
    // How-to panel.
    const pw = Math.min(640, width * 0.86);
    const px = cx - pw / 2;
    const py = height * 0.38;
    panel(px, py, pw, 168, theme);
    ctx.fillStyle = '#f2f0ff';
    ctx.font = '500 15px ' + UI_FONT;
    const lines = [
      'Move with WASD or the arrow keys — or click a tile and walk there.',
      'Your lantern reveals the maze; the map fills in as you explore.',
      'Grab coins and oil flasks, take the golden key, then reach the EXIT.',
      'Every run is timed and counted: beat the par time for three stars.',
      'Shadow wisps hunt you — a touch costs 8 seconds. H spends a hint.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, cx, py + 34 + i * 27));
    const startLabel = ui.unlocked > 0 ? 'Continue — Level ' + (ui.unlocked + 1) : 'Start the Maze';
    addButton('start', cx - 130, py + 188, 260, 50, startLabel, theme, true);
    // Level chips.
    ctx.fillStyle = '#cfd0e8';
    ctx.font = '600 12px ' + UI_FONT;
    ctx.fillText('LEVELS', cx, py + 272);
    const chip = 46;
    const totalW = chip * LEVELS.length + 10 * (LEVELS.length - 1);
    LEVELS.forEach((level, i) => {
      const x = cx - totalW / 2 + i * (chip + 10);
      const y = py + 284;
      const open = i <= ui.unlocked;
      buttons.push({ id: 'level:' + i, x, y, w: chip, h: chip });
      ctx.fillStyle = open ? 'rgba(' + theme.glow + ',0.25)' : 'rgba(255,255,255,0.06)';
      rr(ctx, x, y, chip, chip, 10);
      ctx.fill();
      ctx.strokeStyle = open ? theme.accent : 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = open ? '#fff6d8' : 'rgba(255,255,255,0.35)';
      ctx.font = '700 19px ' + UI_FONT;
      ctx.textBaseline = 'middle';
      ctx.fillText(open ? String(i + 1) : '×', x + chip / 2, y + chip / 2 + 1);
      ctx.textBaseline = 'alphabetic';
    });
    if (ui.bestTotal > 0) {
      ctx.fillStyle = theme.accentSoft;
      ctx.font = '600 13px ' + UI_FONT;
      ctx.fillText('Best full run: ' + ui.bestTotal + ' points', cx, py + 356);
    }
  }

  function drawStars(cx, y, stars, theme) {
    for (let i = 0; i < 3; i += 1) {
      const x = cx + (i - 1) * 54;
      ctx.fillStyle = i < stars ? theme.accent : 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      for (let s = 0; s < 10; s += 1) {
        const angle = -Math.PI / 2 + (s * Math.PI) / 5;
        const r = s % 2 === 0 ? 20 : 8.5;
        const px = x + Math.cos(angle) * r;
        const py = y + Math.sin(angle) * r;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawWin(state, ui, now) {
    const map = drawFullMazeBackdrop(state, 0.25);
    const theme = state.level.theme;
    const stats = state.winStats;
    // The walked path, glowing over the revealed maze.
    if (state.trail.length > 1) {
      ctx.strokeStyle = 'rgba(' + theme.glow + ',0.9)';
      ctx.lineWidth = Math.max(2, map.cell * 0.16);
      ctx.lineJoin = 'round';
      ctx.beginPath();
      state.trail.forEach((mark, i) => {
        const px = map.ox + mark.x * map.cell;
        const py = map.oy + mark.y * map.cell;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }
    // Key and exit markers on the revealed map.
    ctx.fillStyle = '#ffe27a';
    ctx.beginPath();
    ctx.arc(map.ox + (state.maze.key.x + 0.5) * map.cell, map.oy + (state.maze.key.y + 0.5) * map.cell, map.cell * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a8ffb0';
    ctx.fillRect(map.ox + state.maze.exit.x * map.cell, map.oy + state.maze.exit.y * map.cell, map.cell, map.cell);
    const cx = width / 2;
    const pw = Math.min(520, width * 0.9);
    const ph = 300;
    const px = cx - pw / 2;
    const py = height / 2 - ph / 2;
    panel(px, py, pw, ph, theme);
    ctx.textAlign = 'center';
    ctx.fillStyle = theme.accentSoft;
    ctx.font = '700 34px ' + TITLE_FONT;
    ctx.fillText(state.level.name + ' cleared!', cx, py + 48);
    drawStars(cx, py + 86, stats.stars, theme);
    ctx.fillStyle = '#f2f0ff';
    ctx.font = '600 16px ' + UI_FONT;
    ctx.fillText('Time ' + formatTime(stats.time) + '  (par ' + formatTime(stats.parTime) + ')', cx, py + 128);
    ctx.fillText('Steps ' + stats.steps + '  ·  Coins ' + stats.coins + '/' + stats.coinsTotal, cx, py + 154);
    ctx.fillText('Time bonus +' + stats.bonus + '  ·  Level score ' + stats.score, cx, py + 180);
    ctx.fillStyle = '#cfd0e8';
    ctx.font = '500 13px ' + UI_FONT;
    ctx.fillText('Total so far: ' + state.totalScore + ' points in ' + formatTime(state.totalTime), cx, py + 206);
    const last = state.levelIndex >= LEVELS.length - 1;
    addButton('next', cx - 210, py + 226, 200, 46, last ? 'Finish' : 'Next Level', theme, true);
    addButton('replay', cx + 10, py + 226, 200, 46, 'Replay Level', theme, false);
    addButton('title', cx - 100, py + ph + 12, 200, 40, 'Title Screen', theme, false);
  }

  function drawComplete(state, ui) {
    drawFullMazeBackdrop(state, 0.5);
    const theme = state.level.theme;
    const cx = width / 2;
    const pw = Math.min(560, width * 0.9);
    const px = cx - pw / 2;
    const py = height / 2 - 170;
    panel(px, py, pw, 340, theme);
    ctx.textAlign = 'center';
    ctx.fillStyle = theme.accentSoft;
    ctx.font = '700 38px ' + TITLE_FONT;
    ctx.fillText('Every Vault Lit!', cx, py + 56);
    ctx.fillStyle = '#f2f0ff';
    ctx.font = '600 17px ' + UI_FONT;
    ctx.fillText('You carried the lantern through all five mazes.', cx, py + 94);
    ctx.font = '700 24px ' + UI_FONT;
    ctx.fillText('Total score: ' + state.totalScore, cx, py + 140);
    ctx.font = '600 16px ' + UI_FONT;
    ctx.fillText('Total time: ' + formatTime(state.totalTime), cx, py + 170);
    if (ui.bestTotal > 0) {
      ctx.fillStyle = '#cfd0e8';
      ctx.fillText('Best full run: ' + ui.bestTotal + ' points', cx, py + 198);
    }
    addButton('again', cx - 210, py + 228, 200, 46, 'Play Again', theme, true);
    addButton('title', cx + 10, py + 228, 200, 46, 'Title Screen', theme, false);
  }

  function drawPaused(state, ui) {
    const theme = state.level.theme;
    ctx.fillStyle = 'rgba(4,4,14,0.62)';
    ctx.fillRect(0, 0, width, height);
    const cx = width / 2;
    const pw = 360;
    const px = cx - pw / 2;
    const py = height / 2 - 150;
    panel(px, py, pw, 300, theme);
    ctx.textAlign = 'center';
    ctx.fillStyle = theme.accentSoft;
    ctx.font = '700 30px ' + TITLE_FONT;
    ctx.fillText('Paused', cx, py + 48);
    ctx.fillStyle = '#f2f0ff';
    ctx.font = '500 14px ' + UI_FONT;
    ctx.fillText('The lantern waits. Time ' + formatTime(state.time) + ' · Steps ' + state.steps, cx, py + 78);
    addButton('resume', cx - 110, py + 100, 220, 44, 'Resume', theme, true);
    addButton('restart', cx - 110, py + 156, 220, 44, 'Restart Level', theme, false);
    addButton('title', cx - 110, py + 212, 220, 44, 'Title Screen', theme, false);
  }

  function draw(state, ui, world, now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buttons = [];
    if (ui.screen === SCREEN_TITLE) drawTitle(state, ui, now);
    else if (ui.screen === SCREEN_WIN) drawWin(state, ui, now);
    else if (ui.screen === SCREEN_COMPLETE) drawComplete(state, ui);
    else {
      drawPlay(state, ui, world, now, false);
      if (ui.screen === SCREEN_PAUSED) drawPaused(state, ui);
    }
    // Gentle vignette over everything.
    const vg = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.42, width / 2, height / 2, Math.max(width, height) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, width, height);
  }

  function buttonAt(px, py) {
    for (const b of buttons) {
      if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) return b.id;
    }
    return null;
  }

  return { draw, screenToCell, buttonAt, camera };
}

export { formatTime };
