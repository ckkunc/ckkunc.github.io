import { drawKoi } from "./koi-art.ts";
import { createKoiSchool, sampleKoi, type Koi } from "./koi.ts";
import { pondDepth, pondLayout, pondPoint } from "./pond-layout.ts";

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const noise = (x: number, y = 0) => {
  const seed = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return seed - Math.floor(seed);
};
const rippleRadius = (age: number) => 0.018 + age * 0.037;

export type PondRipple = { x: number; y: number; started: number };

export function rippleAt(distance: number, age: number) {
  if (age < 0 || age > 9) return 0;
  const radius = rippleRadius(age);
  const envelope = Math.sin((Math.PI * age) / 9) ** 0.7;
  const ring = Math.exp(-Math.pow((distance - radius) / 0.009, 2));
  const echo = Math.exp(-Math.pow((distance - radius * 0.77) / 0.006, 2)) * 0.38;
  return (ring + echo) * envelope;
}

const pads = [
  { u: -0.54, v: -0.55, size: 0.12 },
  { u: -0.36, v: -0.69, size: 0.092 },
  { u: -0.32, v: -0.48, size: 0.066 },
  { u: 0.69, v: 0.39, size: 0.103 },
  { u: 0.78, v: 0.26, size: 0.072 },
  { u: 0.54, v: 0.59, size: 0.069 },
];
const stones = [
  { u: -0.90, v: 0.71, marks: ["  .--.", " /rrx_\\", "  '--'"] },
  { u: -0.74, v: 0.84, marks: ["  .--.", " /x;;_\\"] },
  { u: 0.75, v: -0.86, marks: [" .-.", "/rx_\\", " '"] },
  { u: 0.94, v: 0.72, marks: ["  _..", " /r;,\\", " '--'"] },
];

export function createPondRenderer(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d", { alpha: false });
  const backdrop = canvas.ownerDocument.createElement("canvas");
  const backdropContext = backdrop.getContext("2d", { alpha: false });
  if (!context || !backdropContext) return null;
  const ctx = context, ink = backdropContext;
  let width = 0, height = 0, cellWidth = 4.4, cellHeight = 7.5;
  let pond = pondLayout(1, 1);
  let school: Koi[] = [];
  let glints: Array<{ x: number; y: number; phase: number; light: number }> = [];

  const inWater = (x: number, y: number) => pondDepth(pond, x, y) > 0.014;
  const clarity = (x: number, y: number) => {
    if (pond.compact) return 1 - 0.88 * clamp((y / height - 0.43) / 0.16);
    return 0.22 + 0.78 * clamp((x / width - 0.30) / 0.26);
  };

  function paintBackdrop() {
    ink.fillStyle = "#090d0e";
    ink.fillRect(0, 0, width, height);
    for (let row = 1; row * cellHeight < height; row++) {
      const y = row * cellHeight;
      for (let column = 1; column * cellWidth < width; column++) {
        const x = column * cellWidth;
        const depth = pondDepth(pond, x, y);
        const grain = noise(column, row);
        const show = clarity(x, y);
        let glyph: string;
        if (depth > 0.022) {
          const shelf = 1 - clamp(depth / 0.42);
          const current = Math.sin(row * 0.66 + Math.sin(column * 0.075) * 1.6 + Math.sin(column * 0.21) * 0.4);
          const streak = current > 0.82 && noise(Math.floor(column / 6), row) > 0.35;
          if (grain > 0.49 + shelf * 0.21 && !streak) continue;
          ink.fillStyle = shelf > 0.64 ? "#739c91" : "#557e92";
          ink.globalAlpha = show * (0.32 + shelf * 0.22 + (streak ? 0.16 : 0));
          glyph = streak ? (grain > 0.37 ? "-" : ":") : grain > 0.42 ? "," : ".";
        } else if (depth > -0.026) {
          if (grain > 0.81) continue;
          const across = (x - pond.x) / pond.radiusX;
          const down = (y - pond.y) / pond.radiusY;
          ink.fillStyle = depth > 0 ? "#8da19a" : "#737a61";
          ink.globalAlpha = show * (0.39 + grain * 0.25);
          glyph = Math.abs(across) < 0.52 ? (grain > 0.44 ? "_" : ".") :
            (across * down > 0 ? "/" : "\\");
        } else {
          const bank = Math.max(0, 1 + depth / 0.3);
          const patch = 0.5 + Math.sin(column * 0.18 + row * 0.23) * 0.5;
          if (grain > bank * 0.63 + 0.12 * patch) continue;
          ink.fillStyle = bank > 0.63 ? "#7d8d68" : "#4e6450";
          ink.globalAlpha = show * (0.21 + bank * 0.31);
          glyph = bank > 0.53 && grain > 0.34 ? (grain > 0.52 ? "'" : ";") : ".";
        }
        ink.fillText(glyph, x, y);
      }
    }

    const radius = Math.min(pond.radiusX, pond.radiusY);
    for (const pad of pads) {
      const { x, y } = pondPoint(pond, pad.u, pad.v);
      const size = pad.size * radius;
      for (let row = Math.ceil((y - size) / cellHeight); row * cellHeight < y + size; row++) {
        for (let column = Math.ceil((x - size) / cellWidth); column * cellWidth < x + size; column++) {
          const px = column * cellWidth, py = row * cellHeight;
          const u = (px - x) / size, v = (py - y) / (size * 0.72);
          const distance = Math.hypot(u, v);
          if (distance > 1 || (u > 0 && Math.abs(v) < u * 0.28) || !inWater(px, py)) continue;
          ink.fillStyle = distance > 0.63 ? "#617c5c" : "#81916d";
          ink.globalAlpha = clarity(px, py) * 0.59;
          ink.fillText(distance > 0.68 ? ":" : "x", px, py);
        }
      }
    }

    for (const { u, v, marks } of stones) {
      const { x, y } = pondPoint(pond, u, v);
      const column = Math.round(x / cellWidth), row = Math.round(y / cellHeight);
      for (const [line, shape] of marks.entries()) {
        for (const [offset, glyph] of [...shape].entries()) {
          const px = (column + offset - 3) * cellWidth, py = (row + line) * cellHeight;
          if (glyph === " " || inWater(px, py)) continue;
          ink.fillStyle = line === 0 ? "#7e8a75" : "#667a6b";
          ink.globalAlpha = clarity(px, py) * (0.47 - line * 0.08);
          ink.fillText(glyph, px, py);
        }
      }
    }

    const reeds = [[-0.48, 0.91], [-0.29, 1.01], [0.69, 0.89], [0.81, 0.78], [0.93, 0.64], [0.87, -0.48], [-0.54, -0.85]];
    for (const [u, v] of reeds) {
      const { x, y } = pondPoint(pond, u, v);
      const column = Math.round(x / cellWidth), row = Math.round(y / cellHeight);
      for (let offset = -2; offset <= 2; offset++) {
        const px = (column + offset) * cellWidth, py = row * cellHeight;
        if (pondDepth(pond, px, py) >= -0.018) continue;
        const count = 2 + Math.floor(noise(column, offset) * 3);
        ink.fillStyle = "#788867";
        ink.globalAlpha = clarity(px, py) * (0.32 + count * 0.055);
        for (let blade = 0; blade < count; blade++) {
          ink.fillText(blade === count - 1 ? "'" : "|", px, py - blade * cellHeight);
        }
      }
    }
    ink.globalAlpha = 1;
  }

  function resize(w: number, h: number, pixelRatio: number) {
    width = Math.max(1, w);
    height = Math.max(1, h);
    const ratio = Math.min(2, Math.max(1, pixelRatio));
    canvas.width = backdrop.width = Math.round(width * ratio);
    canvas.height = backdrop.height = Math.round(height * ratio);
    pond = pondLayout(width, height);
    cellWidth = pond.compact ? Math.min(3.24, Math.max(2.6, height / 195)) : width > 1600 ? 4.9 : 4.5;
    cellHeight = cellWidth * 1.72;
    for (const target of [ctx, ink]) {
      target.setTransform(ratio, 0, 0, ratio, 0, 0);
      target.font = `${cellWidth * 1.65}px Menlo, Consolas, monospace`;
      target.textAlign = "center";
      target.textBaseline = "middle";
    }
    school = createKoiSchool(width, height);
    glints = Array.from({ length: pond.compact ? 47 : 96 }, (_, i) => {
      const point = pondPoint(pond, noise(i, 7) * 1.83 - 0.915, noise(i, 8) * 1.83 - 0.915);
      return {
        x: Math.round(point.x / cellWidth) * cellWidth,
        y: Math.round(point.y / cellHeight) * cellHeight,
        phase: noise(i, 9) * Math.PI * 2,
        light: noise(i, 10),
      };
    }).filter(({ x, y }) => inWater(x, y));
    paintBackdrop();
  }

  function reflections(time: number) {
    for (const { x, y, phase, light } of glints) {
      const shimmer = (1 + Math.sin(time * 0.44 + phase)) / 2;
      ctx.globalAlpha = clarity(x, y) * shimmer * (0.20 + light * 0.33);
      ctx.fillStyle = light > 0.91 ? "#b2b597" : "#8ca8a6";
      ctx.fillText(light > 0.88 ? "+" : light > 0.49 ? "-" : ".", x, y);
    }
  }

  function ripplesOnWater(time: number, ripples: PondRipple[]) {
    const size = 2 * Math.min(pond.radiusX, pond.radiusY);
    for (const ripple of ripples) {
      const age = time - ripple.started;
      if (age <= 0 || age >= 9) continue;
      const x = ripple.x * width, y = ripple.y * height;
      if (!inWater(x, y)) continue;
      const radius = rippleRadius(age);
      const strength = rippleAt(radius, age);
      ctx.fillStyle = "#93afa7";
      for (const scale of [1, 0.77]) {
        const pixels = radius * size * scale;
        const steps = Math.max(12, Math.ceil(pixels * 4 / cellWidth));
        const marks = new Set<number>();
        for (let i = 0; i < steps; i++) {
          if (noise(i, 72) < 0.22) continue;
          const angle = i / steps * Math.PI * 2;
          const column = Math.round((x + Math.cos(angle) * pixels) / cellWidth);
          const row = Math.round((y + Math.sin(angle) * pixels * 0.67) / cellHeight);
          const px = column * cellWidth, py = row * cellHeight;
          const key = row * 65536 + column;
          if (marks.has(key) || !inWater(px, py)) continue;
          marks.add(key);
          ctx.globalAlpha = strength * clarity(px, py) * (scale === 1 ? 0.61 : 0.28);
          ctx.fillText(Math.abs(Math.sin(angle)) > 0.7 ? "-" : ".", px, py);
        }
      }
    }
  }

  function draw(seconds: number, ripples: PondRipple[] = [], reducedMotion = false, koiOpacity = 1) {
    if (!width || !height) return;
    const time = reducedMotion ? 0 : seconds;
    ctx.globalAlpha = 1;
    ctx.drawImage(backdrop, 0, 0, width, height);
    if (koiOpacity > 0) {
      const swimming = school.map(koi => ({ koi, pose: sampleKoi(koi, time) }));
      swimming.sort((a, b) => a.pose.surface - b.pose.surface);
      const grid = { cellWidth, cellHeight, inWater };
      for (const { koi, pose } of swimming) {
        drawKoi(ctx, koi, pose, clarity(pose.x, pose.y) * koiOpacity, grid);
      }
    }
    reflections(time);
    if (!reducedMotion) ripplesOnWater(time, ripples);
    ctx.globalAlpha = 1;
  }
  return { resize, draw };
}
