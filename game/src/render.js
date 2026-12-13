// Draws a frame: the floor and walls of the maze as far as the walker has seen it, the keys, the
// exit gate, the shades, the walker and its trail, then the dark that falls outside the torch, the
// sidebar with the run's clock, steps, keys and torch, and the minimap that fills as you go.
// Every colour and size comes from config.js; this module only reads game state and paints it.
import { VIEW, PALETTE, COLORS_BY_LEVEL, TORCH_MIN_RADIUS, TORCH_MAX_RADIUS, FLARE_RADIUS } from './config.js';
import { isOpen, cellIndex } from './maze.js';
import { walkerPosition } from './player.js';
import { stalkerPosition } from './stalkers.js';
import { mappedShare } from './light.js';

const FONT_SANS = "'Inter', 'Segoe UI', system-ui, sans-serif";
const FONT_MONO = "'JetBrains Mono', 'SFMono-Regular', Consolas, monospace";

/** The maze's box on the canvas and the sidebar's, worked out from the grid each level uses. */
export function layoutFor(maze) {
  const sidebar = 296;
  const gutter = VIEW.margin;
  const areaWidth = VIEW.width - sidebar - gutter * 2;
  const areaHeight = VIEW.height - gutter * 2;
  const cell = Math.floor(Math.min(areaWidth / maze.cols, areaHeight / maze.rows));
  const boardWidth = cell * maze.cols;
  const boardHeight = cell * maze.rows;
  return {
    cell,
    boardX: gutter + Math.round((areaWidth - boardWidth) / 2),
    boardY: gutter + Math.round((areaHeight - boardHeight) / 2),
    boardWidth,
    boardHeight,
    sidebarX: VIEW.width - sidebar - gutter,
    sidebarWidth: sidebar,
  };
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const context = canvas.getContext('2d');
  const embers = [];
  for (let index = 0; index < 60; index += 1) {
    embers.push({
      x: Math.random() * VIEW.width,
      y: Math.random() * VIEW.height,
      size: 0.6 + Math.random() * 1.8,
      speed: 6 + Math.random() * 18,
      drift: (Math.random() - 0.5) * 10,
      alpha: 0.12 + Math.random() * 0.35,
    });
  }
  return { canvas, context, embers, time: 0 };
}

function roundRect(context, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
}

function drawBackdrop(renderer, accent) {
  const { context } = renderer;
  const sky = context.createRadialGradient(VIEW.width * 0.42, VIEW.height * 0.34, 60, VIEW.width * 0.5, VIEW.height * 0.5, VIEW.width * 0.86);
  sky.addColorStop(0, PALETTE.skyGlow);
  sky.addColorStop(0.55, PALETTE.sky);
  sky.addColorStop(1, '#04060d');
  context.fillStyle = sky;
  context.fillRect(0, 0, VIEW.width, VIEW.height);
  context.save();
  context.globalCompositeOperation = 'lighter';
  for (const ember of renderer.embers) {
    context.globalAlpha = ember.alpha * 0.7;
    context.fillStyle = accent;
    context.beginPath();
    context.arc(ember.x, ember.y, ember.size, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

function stepEmbers(renderer, dt) {
  for (const ember of renderer.embers) {
    ember.y -= ember.speed * dt;
    ember.x += ember.drift * dt;
    if (ember.y < -10) {
      ember.y = VIEW.height + 10;
      ember.x = Math.random() * VIEW.width;
    }
  }
}

/** The floor: bright where the torch reaches, a remembered blue where it has been, black where not. */
function drawFloor(context, maze, vision, layout, accent) {
  const { cell, boardX, boardY } = layout;
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const index = cellIndex(maze, x, y);
      const lit = vision.lit[index] === 1;
      const seen = vision.seen[index] === 1;
      if (!seen) continue;
      const px = boardX + x * cell;
      const py = boardY + y * cell;
      const checker = (x + y) % 2 === 0;
      context.fillStyle = lit ? (checker ? PALETTE.floorAlt : PALETTE.floor) : (checker ? PALETTE.floorSeenAlt : PALETTE.floorSeen);
      context.fillRect(px, py, cell, cell);
      if (lit) {
        const glow = context.createRadialGradient(px + cell / 2, py + cell / 2, 0, px + cell / 2, py + cell / 2, cell * 0.9);
        glow.addColorStop(0, 'rgba(87, 200, 255, 0.055)');
        glow.addColorStop(1, 'rgba(87, 200, 255, 0)');
        context.fillStyle = glow;
        context.fillRect(px, py, cell, cell);
      }
      context.strokeStyle = lit ? 'rgba(87, 200, 255, 0.09)' : 'rgba(87, 200, 255, 0.05)';
      context.lineWidth = 1;
      context.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
    }
  }
}

/** Walls: a wide soft stroke for bloom, then the solid bevel, drawn only where the walker has been. */
function drawWalls(context, maze, vision, layout, accent) {
  const { cell, boardX, boardY } = layout;
  const thickness = Math.max(4, cell * 0.15);
  const segments = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const index = cellIndex(maze, x, y);
      if (vision.seen[index] !== 1) continue;
      const px = boardX + x * cell;
      const py = boardY + y * cell;
      const lit = vision.lit[index] === 1;
      if (!isOpen(maze, x, y, 0) || y === 0) segments.push([px, py, px + cell, py, lit]);
      if (!isOpen(maze, x, y, 3) || x === 0) segments.push([px, py, px, py + cell, lit]);
      if (y === maze.rows - 1) segments.push([px, py + cell, px + cell, py + cell, lit]);
      if (x === maze.cols - 1) segments.push([px + cell, py, px + cell, py + cell, lit]);
    }
  }
  context.lineCap = 'round';
  context.save();
  context.globalCompositeOperation = 'lighter';
  for (const [x1, y1, x2, y2, lit] of segments) {
    context.strokeStyle = lit ? 'rgba(87, 200, 255, 0.15)' : 'rgba(87, 200, 255, 0.09)';
    context.lineWidth = thickness * 3.1;
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
  }
  context.restore();
  for (const [x1, y1, x2, y2, lit] of segments) {
    context.strokeStyle = lit ? PALETTE.wall : PALETTE.wallSeen;
    context.lineWidth = thickness;
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
    if (lit) {
      context.strokeStyle = 'rgba(87, 200, 255, 0.55)';
      context.lineWidth = Math.max(1, thickness * 0.18);
      context.beginPath();
      context.moveTo(x1, y1);
      context.lineTo(x2, y2);
      context.stroke();
    }
  }
}

/** The trail the walker has taken this level, fading with age. */
function drawTrail(context, walker, layout) {
  const { cell, boardX, boardY } = layout;
  const total = walker.trail.length;
  for (let index = 0; index < total; index += 1) {
    const point = walker.trail[index];
    const age = (index + 1) / total;
    context.fillStyle = `rgba(87, 200, 255, ${0.03 + age * 0.16})`;
    context.beginPath();
    context.arc(boardX + point.x * cell + cell / 2, boardY + point.y * cell + cell / 2, cell * (0.06 + age * 0.07), 0, Math.PI * 2);
    context.fill();
  }
}

/** A key: a turning gold diamond over a soft halo, bobbing on its own phase. */
function drawKey(context, key, layout, time) {
  const { cell, boardX, boardY } = layout;
  const cx = boardX + key.x * cell + cell / 2;
  const cy = boardY + key.y * cell + cell / 2 + Math.sin(time * 2.4 + key.phase) * cell * 0.06;
  const size = cell * 0.22;
  const halo = context.createRadialGradient(cx, cy, 0, cx, cy, cell * 0.75);
  halo.addColorStop(0, 'rgba(255, 215, 110, 0.42)');
  halo.addColorStop(1, 'rgba(255, 215, 110, 0)');
  context.fillStyle = halo;
  context.beginPath();
  context.arc(cx, cy, cell * 0.75, 0, Math.PI * 2);
  context.fill();
  context.save();
  context.translate(cx, cy);
  context.rotate(time * 1.4 + key.phase);
  context.fillStyle = PALETTE.key;
  context.beginPath();
  context.moveTo(0, -size);
  context.lineTo(size * 0.72, 0);
  context.lineTo(0, size);
  context.lineTo(-size * 0.72, 0);
  context.closePath();
  context.fill();
  context.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  context.lineWidth = 1.4;
  context.stroke();
  context.restore();
}

/** The exit gate: a ring of arcs that opens into green fire once every key is in hand. */
function drawExit(context, maze, layout, time, open) {
  const { cell, boardX, boardY } = layout;
  const cx = boardX + maze.exit.x * cell + cell / 2;
  const cy = boardY + maze.exit.y * cell + cell / 2;
  const radius = cell * 0.42;
  const color = open ? PALETTE.exitGlow : '#ff7a4d';
  const halo = context.createRadialGradient(cx, cy, 0, cx, cy, cell * 1.5);
  halo.addColorStop(0, open ? 'rgba(38, 255, 157, 0.5)' : 'rgba(255, 122, 77, 0.34)');
  halo.addColorStop(1, 'rgba(38, 255, 157, 0)');
  context.fillStyle = halo;
  context.beginPath();
  context.arc(cx, cy, cell * 1.5, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = color;
  context.lineWidth = Math.max(2, cell * 0.075);
  for (let arc = 0; arc < 3; arc += 1) {
    const spin = time * (open ? 1.5 : 0.6) + (arc * Math.PI * 2) / 3;
    context.beginPath();
    context.arc(cx, cy, radius, spin, spin + Math.PI * 0.52);
    context.stroke();
  }
  context.fillStyle = open ? 'rgba(125, 255, 178, 0.85)' : 'rgba(255, 122, 77, 0.6)';
  context.beginPath();
  context.arc(cx, cy, radius * 0.34 + Math.sin(time * 3) * radius * 0.05, 0, Math.PI * 2);
  context.fill();
  if (!open) {
    context.strokeStyle = 'rgba(255, 122, 77, 0.9)';
    context.lineWidth = Math.max(1.5, cell * 0.05);
    context.beginPath();
    context.arc(cx, cy, radius * 0.66, 0, Math.PI * 2);
    context.stroke();
  }
}

/** A shade: a red ember with a long shadow that leans toward the walker when it hunts. */
function drawStalker(context, stalker, layout, time, walker) {
  const { cell, boardX, boardY } = layout;
  const position = stalkerPosition(stalker);
  const cx = boardX + position.x * cell + cell / 2;
  const cy = boardY + position.y * cell + cell / 2;
  const pulse = 0.82 + Math.sin(time * 5 + stalker.phase) * 0.18;
  const halo = context.createRadialGradient(cx, cy, 0, cx, cy, cell * 1.1);
  halo.addColorStop(0, `rgba(255, 77, 109, ${0.42 * pulse})`);
  halo.addColorStop(1, 'rgba(255, 77, 109, 0)');
  context.fillStyle = halo;
  context.beginPath();
  context.arc(cx, cy, cell * 1.1, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = `rgba(255, 77, 109, ${0.5 + (stalker.hunting ? 0.3 : 0)})`;
  context.lineWidth = Math.max(1.6, cell * 0.05);
  for (let spike = 0; spike < 7; spike += 1) {
    const angle = (spike / 7) * Math.PI * 2 + time * 0.9;
    const inner = cell * 0.28 * pulse;
    const outer = cell * (stalker.hunting ? 0.5 : 0.4) * (0.8 + Math.sin(time * 6 + spike) * 0.2);
    context.beginPath();
    context.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
    context.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
    context.stroke();
  }
  context.fillStyle = PALETTE.stalker;
  context.beginPath();
  context.arc(cx, cy, cell * 0.3 * pulse, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#2a0410';
  context.beginPath();
  context.arc(cx, cy, cell * 0.13 * pulse, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = 'rgba(255, 77, 109, 0.8)';
  context.lineWidth = 1.8;
  context.beginPath();
  context.arc(cx, cy, cell * 0.46 * pulse, time * 2, time * 2 + Math.PI * 1.2);
  context.stroke();
  if (stalker.hunting) {
    const dx = walker.x - stalker.x;
    const dy = walker.y - stalker.y;
    const length = Math.hypot(dx, dy) || 1;
    context.strokeStyle = 'rgba(255, 77, 109, 0.22)';
    context.lineWidth = 1.2;
    context.beginPath();
    context.moveTo(cx, cy);
    context.lineTo(cx + (dx / length) * cell * 0.9, cy + (dy / length) * cell * 0.9);
    context.stroke();
  }
}

/** The walker: a white lantern orb with a cyan halo, a facing notch and a ring that ticks per step. */
function drawWalker(context, walker, layout, time) {
  const { cell, boardX, boardY } = layout;
  const position = walkerPosition(walker);
  const cx = boardX + position.x * cell + cell / 2 + walker.bump * Math.sin(time * 60) * cell * 0.06;
  const cy = boardY + position.y * cell + cell / 2;
  const halo = context.createRadialGradient(cx, cy, 0, cx, cy, cell * 1.35);
  halo.addColorStop(0, 'rgba(244, 251, 255, 0.5)');
  halo.addColorStop(0.45, 'rgba(87, 200, 255, 0.22)');
  halo.addColorStop(1, 'rgba(87, 200, 255, 0)');
  context.fillStyle = halo;
  context.beginPath();
  context.arc(cx, cy, cell * 1.35, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = PALETTE.player;
  context.beginPath();
  context.arc(cx, cy, cell * 0.19, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = 'rgba(87, 200, 255, 0.9)';
  context.lineWidth = 2;
  context.beginPath();
  context.arc(cx, cy, cell * 0.3, time * 1.6, time * 1.6 + Math.PI * 1.35);
  context.stroke();
  context.fillStyle = 'rgba(244, 251, 255, 0.95)';
  context.beginPath();
  context.moveTo(cx + walker.facing * cell * 0.34, cy);
  context.lineTo(cx + walker.facing * cell * 0.16, cy - cell * 0.09);
  context.lineTo(cx + walker.facing * cell * 0.16, cy + cell * 0.09);
  context.closePath();
  context.fill();
}

/** The dark outside the torch: a soft radial hole in a near-black sheet over the maze box. */
function drawDarkness(context, layout, walker, torchRadius, flareLeft) {
  const { cell, boardX, boardY, boardWidth, boardHeight } = layout;
  const position = walkerPosition(walker);
  const cx = boardX + position.x * cell + cell / 2;
  const cy = boardY + position.y * cell + cell / 2;
  const radius = (flareLeft > 0 ? FLARE_RADIUS : torchRadius) * cell * 1.15;
  const sheet = context.createRadialGradient(cx, cy, radius * 0.28, cx, cy, radius);
  sheet.addColorStop(0, 'rgba(4, 7, 15, 0)');
  sheet.addColorStop(0.5, 'rgba(4, 7, 15, 0.2)');
  sheet.addColorStop(1, 'rgba(4, 7, 15, 0.5)');
  context.save();
  context.beginPath();
  context.rect(boardX, boardY, boardWidth, boardHeight);
  context.clip();
  context.fillStyle = sheet;
  context.fillRect(boardX, boardY, boardWidth, boardHeight);
  if (flareLeft > 0) {
    const flare = context.createRadialGradient(cx, cy, 0, cx, cy, radius * 1.1);
    flare.addColorStop(0, `rgba(255, 157, 77, ${0.16 + Math.min(0.2, flareLeft * 0.04)})`);
    flare.addColorStop(1, 'rgba(255, 157, 77, 0)');
    context.fillStyle = flare;
    context.fillRect(boardX, boardY, boardWidth, boardHeight);
  }
  context.restore();
}

/** A red pulse around the walker when a shade is close and hunting. */
function drawDanger(context, layout, walker, intensity, time) {
  const { cell, boardX, boardY, boardWidth, boardHeight } = layout;
  const position = walkerPosition(walker);
  const cx = boardX + position.x * cell + cell / 2;
  const cy = boardY + position.y * cell + cell / 2;
  const beat = 0.55 + Math.sin(time * 7) * 0.45;
  const glow = context.createRadialGradient(cx, cy, cell * 0.6, cx, cy, cell * 5.2);
  glow.addColorStop(0, 'rgba(255, 77, 109, 0)');
  glow.addColorStop(1, `rgba(255, 40, 80, ${Math.min(0.26, intensity * 0.26) * beat})`);
  context.save();
  context.beginPath();
  context.rect(boardX, boardY, boardWidth, boardHeight);
  context.clip();
  context.fillStyle = glow;
  context.fillRect(boardX, boardY, boardWidth, boardHeight);
  context.restore();
}

function drawBoardFrame(context, layout, accent) {
  const { boardX, boardY, boardWidth, boardHeight } = layout;
  context.strokeStyle = 'rgba(87, 200, 255, 0.22)';
  context.lineWidth = 2;
  roundRect(context, boardX - 10, boardY - 10, boardWidth + 20, boardHeight + 20, 18);
  context.stroke();
  const corner = 26;
  context.strokeStyle = accent;
  context.lineWidth = 3;
  const corners = [
    [boardX - 14, boardY - 14, 1, 1],
    [boardX + boardWidth + 14, boardY - 14, -1, 1],
    [boardX - 14, boardY + boardHeight + 14, 1, -1],
    [boardX + boardWidth + 14, boardY + boardHeight + 14, -1, -1],
  ];
  for (const [x, y, sx, sy] of corners) {
    context.beginPath();
    context.moveTo(x + corner * sx, y);
    context.lineTo(x, y);
    context.lineTo(x, y + corner * sy);
    context.stroke();
  }
}

function drawPanel(context, x, y, width, height) {
  context.fillStyle = PALETTE.panel;
  roundRect(context, x, y, width, height, 16);
  context.fill();
  context.strokeStyle = PALETTE.panelEdge;
  context.lineWidth = 1.4;
  context.stroke();
}

function drawLabel(context, text, x, y, { size = 12, color = PALETTE.textDim, mono = false, weight = 600, align = 'left', spacing = 1.6 } = {}) {
  context.fillStyle = color;
  context.font = `${weight} ${size}px ${mono ? FONT_MONO : FONT_SANS}`;
  context.textAlign = align;
  context.textBaseline = 'alphabetic';
  if (spacing > 0 && 'letterSpacing' in context) context.letterSpacing = `${spacing}px`;
  context.fillText(text, x, y);
  if (spacing > 0 && 'letterSpacing' in context) context.letterSpacing = '0px';
}

function formatClock(seconds) {
  const total = Math.max(0, seconds);
  const minutes = Math.floor(total / 60);
  const rest = total - minutes * 60;
  return `${String(minutes).padStart(2, '0')}:${rest.toFixed(1).padStart(4, '0')}`;
}

/** The minimap: every cell the walker has seen, the keys, the gate and the walker's own dot. */
function drawMinimap(context, maze, vision, walker, shades, layout, x, y, width, height) {
  drawPanel(context, x, y, width, height);
  drawLabel(context, 'MAP', x + 16, y + 24, { size: 11, spacing: 2.4 });
  const innerX = x + 16;
  const innerY = y + 34;
  const innerWidth = width - 32;
  const innerHeight = height - 50;
  const unit = Math.min(innerWidth / maze.cols, innerHeight / maze.rows);
  const offsetX = innerX + (innerWidth - unit * maze.cols) / 2;
  const offsetY = innerY + (innerHeight - unit * maze.rows) / 2;
  for (let cy = 0; cy < maze.rows; cy += 1) {
    for (let cx = 0; cx < maze.cols; cx += 1) {
      const index = cellIndex(maze, cx, cy);
      if (vision.seen[index] !== 1) continue;
      const lit = vision.lit[index] === 1;
      context.fillStyle = lit ? 'rgba(87, 200, 255, 0.85)' : 'rgba(47, 110, 168, 0.42)';
      context.fillRect(offsetX + cx * unit, offsetY + cy * unit, Math.max(1, unit - 0.6), Math.max(1, unit - 0.6));
    }
  }
  for (const key of maze.keys) {
    if (key.taken) continue;
    if (vision.seen[cellIndex(maze, key.x, key.y)] !== 1) continue;
    context.fillStyle = PALETTE.key;
    context.fillRect(offsetX + key.x * unit - 0.5, offsetY + key.y * unit - 0.5, Math.max(2, unit + 0.6), Math.max(2, unit + 0.6));
  }
  if (vision.seen[cellIndex(maze, maze.exit.x, maze.exit.y)] === 1) {
    context.fillStyle = PALETTE.exitGlow;
    context.fillRect(offsetX + maze.exit.x * unit - 1, offsetY + maze.exit.y * unit - 1, Math.max(3, unit + 1.4), Math.max(3, unit + 1.4));
  }
  for (const shade of shades) {
    if (vision.seen[cellIndex(maze, shade.x, shade.y)] !== 1) continue;
    context.fillStyle = PALETTE.stalker;
    context.fillRect(offsetX + shade.x * unit, offsetY + shade.y * unit, Math.max(2, unit - 0.4), Math.max(2, unit - 0.4));
  }
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.arc(offsetX + walker.x * unit + unit / 2, offsetY + walker.y * unit + unit / 2, Math.max(1.8, unit * 0.42), 0, Math.PI * 2);
  context.fill();
}

function drawBar(context, x, y, width, height, share, from, to) {
  context.fillStyle = 'rgba(87, 200, 255, 0.12)';
  roundRect(context, x, y, width, height, height / 2);
  context.fill();
  const filled = Math.max(0, Math.min(1, share));
  if (filled <= 0) return;
  const gradient = context.createLinearGradient(x, y, x + width, y);
  gradient.addColorStop(0, from);
  gradient.addColorStop(1, to);
  context.fillStyle = gradient;
  roundRect(context, x, y, Math.max(height, width * filled), height, height / 2);
  context.fill();
}

/** The compass: a small arrow in the sidebar pointing at the nearest key, or at the open gate. */
function drawCompass(context, maze, walker, keysLeft, x, y, radius, time) {
  const target = keysLeft > 0 ? nearestKey(maze, walker) : maze.exit;
  context.strokeStyle = 'rgba(87, 200, 255, 0.3)';
  context.lineWidth = 1.5;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.stroke();
  if (target === null) return;
  const angle = Math.atan2(target.y - walker.y, target.x - walker.x);
  const length = radius * (0.62 + Math.sin(time * 3) * 0.06);
  const tipX = x + Math.cos(angle) * length;
  const tipY = y + Math.sin(angle) * length;
  context.strokeStyle = keysLeft > 0 ? PALETTE.key : PALETTE.exitGlow;
  context.lineWidth = 2.6;
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(x, y);
  context.lineTo(tipX, tipY);
  context.stroke();
  context.fillStyle = keysLeft > 0 ? PALETTE.key : PALETTE.exitGlow;
  context.beginPath();
  context.arc(tipX, tipY, 3.4, 0, Math.PI * 2);
  context.fill();
}

function nearestKey(maze, walker) {
  let best = null;
  let bestDistance = Infinity;
  for (const key of maze.keys) {
    if (key.taken) continue;
    const distance = Math.hypot(key.x - walker.x, key.y - walker.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = key;
    }
  }
  return best;
}

/** The sidebar: the run's name, clock, steps, keys, torch, flares and map, then the minimap. */
function drawSidebar(context, state, layout, time) {
  const { sidebarX, sidebarWidth } = layout;
  const maze = state.maze;
  const walker = state.walker;
  const keysLeft = maze.keys.filter((key) => !key.taken).length;
  const accent = COLORS_BY_LEVEL[(maze.level - 1) % COLORS_BY_LEVEL.length];

  drawLabel(context, 'EMBER LABYRINTH', sidebarX + 4, 40, { size: 13, color: accent, spacing: 3.2 });
  drawLabel(context, `LEVEL ${maze.level} OF ${state.levelCount}`, sidebarX + 4, 62, { size: 11, spacing: 2 });
  drawLabel(context, maze.shape.name.toUpperCase(), sidebarX + 4, 84, { size: 15, color: PALETTE.text, weight: 700, spacing: 1.2 });

  drawPanel(context, sidebarX, 100, sidebarWidth, 148);
  drawLabel(context, 'TIME', sidebarX + 18, 128, { size: 10, spacing: 2.6 });
  drawLabel(context, formatClock(state.clock), sidebarX + 18, 166, { size: 34, mono: true, color: PALETTE.text, weight: 700, spacing: 0 });
  drawLabel(context, 'STEPS', sidebarX + 18, 196, { size: 10, spacing: 2.6 });
  drawLabel(context, String(walker.steps), sidebarX + 78, 196, { size: 15, mono: true, color: PALETTE.text, weight: 700, spacing: 0 });
  const hasBest = state.bestForLevel !== null && state.bestForLevel !== undefined;
  drawLabel(context, hasBest ? 'BEST' : 'PAR', sidebarX + 150, 196, { size: 10, spacing: 2.6 });
  const parValue = hasBest ? state.bestForLevel : state.parForLevel;
  drawLabel(parValue === null || parValue === undefined ? '—' : formatClock(parValue), sidebarX + 150, 214, {
    size: 14,
    mono: true,
    color: hasBest ? PALETTE.exitGlow : PALETTE.textDim,
    weight: 600,
    spacing: 0,
  });

  drawPanel(context, sidebarX, 262, sidebarWidth, 132);
  drawLabel(context, 'TORCH', sidebarX + 18, 288, { size: 10, spacing: 2.6 });
  const torchShare = state.torchLeft / state.torchTotal;
  drawBar(context, sidebarX + 18, 298, sidebarWidth - 36, 12, torchShare, PALETTE.ember, PALETTE.emberDeep);
  drawLabel(context, `${Math.ceil(state.torchLeft)}s`, sidebarX + sidebarWidth - 18, 288, { size: 12, mono: true, color: PALETTE.ember, align: 'right', weight: 700, spacing: 0 });
  drawLabel(context, 'KEYS', sidebarX + 18, 340, { size: 10, spacing: 2.6 });
  const collected = maze.keys.length - keysLeft;
  for (let index = 0; index < maze.keys.length; index += 1) {
    const cx = sidebarX + 74 + index * 22;
    context.beginPath();
    context.arc(cx, 336, 6, 0, Math.PI * 2);
    context.fillStyle = index < collected ? PALETTE.key : 'rgba(255, 215, 110, 0.3)';
    context.fill();
  }
  drawLabel(context, 'FLARES', sidebarX + 18, 372, { size: 10, spacing: 2.6 });
  drawLabel(context, `× ${state.flares}`, sidebarX + 74, 374, { size: 13, mono: true, color: PALETTE.text, weight: 700, spacing: 0 });
  drawLabel(context, 'MAPPED', sidebarX + 140, 372, { size: 10.5, spacing: 2.4 });
  drawLabel(context, `${Math.round(mappedShare(state.vision) * 100)}%`, sidebarX + sidebarWidth - 18, 374, { size: 13, mono: true, color: PALETTE.text, weight: 700, align: 'right', spacing: 0 });

  drawCompass(context, maze, walker, keysLeft, sidebarX + sidebarWidth - 52, 316, 24, time);
  drawMinimap(context, maze, state.vision, walker, state.shades, layout, sidebarX, 410, sidebarWidth, 296);

  const exitSeen = state.vision.seen[cellIndex(maze, maze.exit.x, maze.exit.y)] === 1;
  const objective = keysLeft > 0
    ? `FIND ${keysLeft} KEY${keysLeft === 1 ? '' : 'S'}`
    : exitSeen
      ? 'GATE OPEN — RUN'
      : 'EVERY KEY HELD — HUNT THE GATE';
  drawLabel(context, objective, sidebarX + 4, 736, {
    size: 12.5,
    color: keysLeft > 0 ? PALETTE.key : PALETTE.exitGlow,
    weight: 700,
    spacing: 1.6,
  });
  drawLabel(context, 'WASD MOVE   SPACE FLARE   R RESTART', sidebarX + 4, 764, { size: 10.5, color: PALETTE.textDim, spacing: 0.3 });
}

/** One frame of a run: the maze, its actors, the dark, then the sidebar. */
export function drawFrame(renderer, state, dt) {
  const { context } = renderer;
  renderer.time += dt;
  const time = renderer.time;
  stepEmbers(renderer, dt);
  const layout = layoutFor(state.maze);
  const accent = COLORS_BY_LEVEL[(state.maze.level - 1) % COLORS_BY_LEVEL.length];
  context.clearRect(0, 0, VIEW.width, VIEW.height);
  drawBackdrop(renderer, accent);
  drawBoardFrame(context, layout, accent);
  drawFloor(context, state.maze, state.vision, layout, accent);
  drawTrail(context, state.walker, layout);
  drawWalls(context, state.maze, state.vision, layout, accent);
  for (const key of state.maze.keys) {
    if (key.taken) continue;
    if (state.vision.seen[cellIndex(state.maze, key.x, key.y)] !== 1) continue;
    drawKey(context, key, layout, time);
  }
  const keysLeft = state.maze.keys.filter((key) => !key.taken).length;
  if (state.vision.seen[cellIndex(state.maze, state.maze.exit.x, state.maze.exit.y)] === 1) {
    drawExit(context, state.maze, layout, time, keysLeft === 0);
  }
  for (const shade of state.shades) {
    if (state.vision.seen[cellIndex(state.maze, shade.x, shade.y)] !== 1) continue;
    drawStalker(context, shade, layout, time, state.walker);
  }
  drawWalker(context, state.walker, layout, time);
  drawDarkness(context, layout, state.walker, state.torchRadius, state.flareLeft);
  const nearestHunting = state.shades.reduce((best, shade) => {
    if (!shade.hunting) return best;
    const distance = Math.hypot(shade.x - state.walker.x, shade.y - state.walker.y);
    return distance < best ? distance : best;
  }, Infinity);
  if (nearestHunting < 4) drawDanger(context, layout, state.walker, 1 - nearestHunting / 4, time);
  drawSidebar(context, state, layout, time);
  if (state.banner !== null) drawBanner(context, state.banner, time);
  if (state.hint !== null) drawHint(context, state.hint);
}

/** A short line across the maze box when a level starts, a key lands or the gate opens. */
function drawBanner(context, banner, time) {
  const alpha = Math.min(1, banner.life * 1.6);
  context.save();
  context.globalAlpha = alpha;
  context.fillStyle = 'rgba(4, 8, 16, 0.78)';
  roundRect(context, VIEW.width / 2 - 210, 44, 420, 46, 12);
  context.fill();
  context.strokeStyle = banner.color;
  context.lineWidth = 1.6;
  context.stroke();
  drawLabel(context, banner.text, VIEW.width / 2, 74, { size: 17, color: banner.color, weight: 700, align: 'center', spacing: 2.4 });
  context.restore();
}

function drawHint(context, hint) {
  context.save();
  context.globalAlpha = Math.min(1, hint.life);
  drawLabel(context, hint.text, VIEW.width / 2, VIEW.height - 18, { size: 12, color: PALETTE.textDim, align: 'center', spacing: 1.2 });
  context.restore();
}

/** The title screen: the name, the run's promise and the key to press. */
export function drawTitle(renderer, dt) {
  const { context } = renderer;
  renderer.time += dt;
  stepEmbers(renderer, dt);
  const time = renderer.time;
  context.clearRect(0, 0, VIEW.width, VIEW.height);
  drawBackdrop(renderer, PALETTE.ember);
  const cx = VIEW.width / 2;
  context.save();
  context.globalCompositeOperation = 'lighter';
  for (let ring = 0; ring < 5; ring += 1) {
    const radius = 120 + ring * 74 + Math.sin(time * 0.8 + ring) * 10;
    context.strokeStyle = `rgba(87, 200, 255, ${0.1 - ring * 0.016})`;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(cx, 380, radius, time * 0.2 + ring, time * 0.2 + ring + Math.PI * 1.5);
    context.stroke();
  }
  context.restore();
  drawLabel(context, 'A MAZE THAT REMEMBERS YOU', cx, 236, { size: 13, color: PALETTE.ember, align: 'center', spacing: 4 });
  drawLabel(context, 'EMBER', cx, 340, { size: 96, color: PALETTE.text, weight: 800, align: 'center', spacing: 8 });
  drawLabel(context, 'LABYRINTH', cx, 424, { size: 62, color: PALETTE.wallEdge, weight: 700, align: 'center', spacing: 16 });
  drawLabel(context, 'Five mazes. One lantern. Find the keys, keep the flame, take the gate.', cx, 486, { size: 16, color: '#a8bed9', align: 'center', spacing: 0.4 });
  const pulse = 0.78 + Math.sin(time * 3) * 0.22;
  context.globalAlpha = pulse;
  drawLabel(context, 'PRESS ENTER TO DESCEND', cx, 588, { size: 18, color: PALETTE.exitGlow, weight: 700, align: 'center', spacing: 3.4 });
  context.globalAlpha = 1;
  drawLabel(context, 'WASD / ARROWS  MOVE      SPACE  FLARE      R  RESTART LEVEL', cx, 640, { size: 11, color: PALETTE.textDim, align: 'center', spacing: 1.4 });
  drawLabel(context, 'a make.fun bounty entry', cx, VIEW.height - 34, { size: 10, color: 'rgba(127, 157, 192, 0.65)', align: 'center', spacing: 2.6 });
}

/** The end screens: the run's totals on a win, the maze that stopped it on a loss. */
export function drawEnd(renderer, state, dt) {
  const { context } = renderer;
  renderer.time += dt;
  stepEmbers(renderer, dt);
  const time = renderer.time;
  context.clearRect(0, 0, VIEW.width, VIEW.height);
  drawBackdrop(renderer, state.won ? PALETTE.exitGlow : PALETTE.stalker);
  const cx = VIEW.width / 2;
  drawLabel(context, state.won ? 'YOU TOOK THE GATE' : 'THE LANTERN WENT OUT', cx, 210, { size: 14, color: state.won ? PALETTE.exitGlow : PALETTE.stalker, align: 'center', spacing: 4.2 });
  drawLabel(context, state.won ? 'ESCAPED' : 'LOST IN THE DARK', cx, 296, { size: 78, color: PALETTE.text, weight: 800, align: 'center', spacing: 6 });
  const rows = [
    ['TIME', formatClock(state.clock)],
    ['STEPS', String(state.runSteps ?? state.steps)],
    ['LEVELS', `${state.won ? state.levelCount : Math.max(1, state.level - 1)} of ${state.levelCount}`],
    ['KEYS', String(state.keysTaken)],
  ];
  const panelWidth = 560;
  drawPanel(context, cx - panelWidth / 2, 350, panelWidth, 190);
  rows.forEach(([label, value], index) => {
    const y = 392 + index * 40;
    drawLabel(context, label, cx - panelWidth / 2 + 30, y, { size: 11, spacing: 2.6 });
    drawLabel(context, value, cx + panelWidth / 2 - 30, y + 2, { size: 22, mono: true, color: PALETTE.text, weight: 700, align: 'right', spacing: 0 });
  });
  const pulse = 0.55 + Math.sin(time * 3) * 0.45;
  context.globalAlpha = pulse;
  drawLabel(context, 'PRESS ENTER TO RUN IT AGAIN', cx, 606, { size: 16, color: state.won ? PALETTE.exitGlow : PALETTE.ember, weight: 700, align: 'center', spacing: 3 });
  context.globalAlpha = 1;
  drawLabel(context, 'EMBER LABYRINTH — a make.fun bounty entry', cx, VIEW.height - 34, { size: 10, color: 'rgba(127, 157, 192, 0.65)', align: 'center', spacing: 2.6 });
}

/** The pause card, drawn over a frozen frame. */
export function drawPause(renderer) {
  const { context } = renderer;
  context.save();
  context.fillStyle = 'rgba(4, 8, 16, 0.72)';
  context.fillRect(0, 0, VIEW.width, VIEW.height);
  drawLabel(context, 'PAUSED', VIEW.width / 2, VIEW.height / 2 - 6, { size: 44, color: PALETTE.text, weight: 800, align: 'center', spacing: 8 });
  drawLabel(context, 'PRESS P TO RESUME', VIEW.width / 2, VIEW.height / 2 + 40, { size: 13, color: PALETTE.textDim, align: 'center', spacing: 3 });
  context.restore();
}
