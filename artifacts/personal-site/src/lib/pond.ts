import { createKoiArtwork, drawKoi } from "./koi-art.ts";
import { createKoiSchool, sampleKoi, type Koi } from "./koi.ts";

const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n));
const noise = (x: number, y = 0) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

export type PondRipple = { x: number; y: number; started: number };
type Point = { x: number; y: number };
type Cell = Point & { seed: number };

/** A spreading, fading surface ripple; its coordinates remain relative to the pond on resize. */
export function rippleAt(distance: number, age: number) {
  if (age < 0 || age > 9) return 0;
  const radius = 0.018 + age * 0.037;
  const envelope = Math.sin((Math.PI * age) / 9) ** 0.7;
  const ring = Math.exp(-Math.pow((distance - radius) / 0.009, 2));
  const echo = Math.exp(-Math.pow((distance - radius * 0.77) / 0.006, 2)) * 0.38;
  return (ring + echo) * envelope;
}

export function createPondRenderer(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) return null;
  const ctx = context;
  let width = 0, height = 0, cellW = 4.8, cellH = 7.4;
  let cells: Cell[] = [];
  let background: CanvasGradient | string = "#071212";
  const glints = Array.from({ length: 235 }, (_, i) => ({ x: noise(i, 41), y: noise(i, 42), brightness: noise(i, 43), phase: noise(i, 44) * Math.PI * 2 }));
  let school: { koi: Koi; artwork: ReturnType<typeof createKoiArtwork> }[] = [];

  function resize(w: number, h: number, pixelRatio: number) {
    width = Math.max(1, w); height = Math.max(1, h);
    const ratio = clamp(pixelRatio, 1, 2);
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    cellW = width < 600 ? 3.6 : width > 1700 ? 5.4 : 4.6;
    cellH = cellW * 1.55;
    school = createKoiSchool(width, height).map(koi => ({
      koi, artwork: createKoiArtwork(koi.pattern, koi.length, cellW),
    }));
    ctx.font = `${cellW * 1.65}px Menlo, Consolas, monospace`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const glow = ctx.createRadialGradient(width * 0.75, height * 0.4, 0, width * 0.68, height * 0.45, Math.max(width, height) * 0.8);
    glow.addColorStop(0, "#102522"); glow.addColorStop(0.6, "#091817"); glow.addColorStop(1, "#060d0e");
    background = glow;
    cells = [];
    for (let row = 1, y = cellH; y < height; row++, y += cellH) {
      for (let column = 1, x = cellW; x < width; column++, x += cellW) cells.push({ x, y, seed: noise(column, row) });
    }
  }

  const clarity = (x: number, y: number) => {
    if (width < 700) return 0.75 + 0.25 * (1 - clamp((y / height - 0.45) / 0.3));
    return 0.45 + 0.55 * clamp((x / width - 0.26) / 0.3);
  };

  function surface(seconds: number, ripples: PondRipple[]) {
    const time = seconds;
    const natural: PondRipple[] = [
      { x: 0.77, y: 0.4, started: time - ((time + 3) % 18) },
      { x: 0.46, y: 0.89, started: time - ((time + 9) % 22) },
    ];
    const active = [...natural, ...ripples].filter(r => time - r.started >= 0 && time - r.started <= 9);
    const dimension = Math.min(width, height);
    for (const { x, y, seed } of cells) {
      const nx = x / width, ny = y / height;
      const current = Math.sin(nx * 24 + ny * 9 + Math.sin(ny * 9 - time * 0.065) * 2.8 + time * 0.095)
        + Math.sin(ny * 47 - nx * 8 + Math.sin(nx * 9 + time * 0.04) * 1.7 - time * 0.12) * 0.44;
      const crease = Math.exp(-Math.pow((current - 0.48) / 0.075, 2));
      const undertone = Math.sin(nx * 71 + ny * 33 + time * 0.05) * 0.5 + 0.5;
      let ring = 0;
      for (const ripple of active) {
        const distance = Math.hypot((x - ripple.x * width) / dimension, (y - ripple.y * height) / (dimension * 0.58));
        ring += rippleAt(distance, time - ripple.started);
      }
      if (crease < 0.06 && ring < 0.025 && seed > 0.13) continue;
      const strength = Math.max(crease * 0.48, ring * 0.8);
      ctx.fillStyle = strength > 0.5 ? "#7e9d8b" : crease > 0.35 ? "#4e7f70" : "#2b4b46";
      ctx.globalAlpha = (0.065 + strength * 0.57 + undertone * 0.025) * clarity(x, y);
      const glyph = ring > 0.3 ? "~" : crease > 0.5 ? (seed > 0.6 ? "~" : "-") : seed > 0.7 ? ":" : seed > 0.32 ? "," : ".";
      ctx.fillText(glyph, x, y);
    }
  }

  function lilyPads(seconds: number) {
    const compact = width < 700;
    const pads = compact ? [
      { x: width * 0.03, y: height * 0.11, radius: width * 0.12, angle: 0.9 },
      { x: width * 0.92, y: height * 0.46, radius: width * 0.085, angle: -1.2 },
    ] : [
      { x: width * 0.46, y: height * 0.09, radius: Math.min(width * 0.042, height * 0.07), angle: 0.9 },
      { x: width * 0.505, y: height * 0.13, radius: Math.min(width * 0.032, height * 0.055), angle: -0.3 },
      { x: width * 0.92, y: height * 0.61, radius: Math.min(width * 0.035, height * 0.065), angle: -1.2 },
    ];
    for (const pad of pads) {
      const px = pad.x + Math.sin(seconds * 0.08 + pad.angle) * 2;
      const py = pad.y + Math.cos(seconds * 0.07 + pad.angle) * 1.5;
      for (const { x, y, seed } of cells) {
        if (Math.abs(x - px) > pad.radius || Math.abs(y - py) > pad.radius * 0.67) continue;
        const dx = (x - px) / pad.radius, dy = (y - py) / (pad.radius * 0.67);
        const r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
        const gap = Math.atan2(Math.sin(a - pad.angle), Math.cos(a - pad.angle));
        if (r > 1 || (Math.abs(gap) < 0.17 && r > 0.16)) continue;
        const vein = Math.abs(Math.sin(a * 7 + r * 0.5)) < 0.14;
        ctx.fillStyle = r > 0.9 ? "#45634a" : vein ? "#3f5c46" : "#284a39";
        ctx.globalAlpha = (r > 0.9 ? 0.68 : 0.37 + seed * 0.17) * clarity(x, y);
        ctx.fillText(r > 0.9 ? ":" : vein ? ";" : seed > 0.5 ? "," : ".", x, y);
      }
    }
  }

  function reflections(seconds: number) {
    for (const glint of glints) {
      const x = glint.x * width + Math.sin(seconds * 0.15 + glint.y * 24) * 2.6;
      const y = glint.y * height + Math.sin(seconds * 0.19 + glint.x * 17) * 1.1;
      const shimmer = 0.5 + Math.sin(seconds * 0.37 + glint.phase) * 0.5;
      ctx.fillStyle = glint.brightness > 0.86 ? "#c1bda0" : "#87a99a";
      ctx.globalAlpha = (0.13 + shimmer * 0.34) * clarity(x, y);
      ctx.fillText(glint.brightness > 0.94 && shimmer > 0.65 ? "+" : glint.brightness > 0.77 ? ":" : ".", x, y);
      if (glint.brightness > 0.82) {
        ctx.globalAlpha *= 0.32;
        ctx.fillText("-", x - cellW * 1.7, y + Math.sin(seconds * 0.2) * 0.8);
        ctx.fillText("-", x + cellW * 1.7, y - Math.sin(seconds * 0.2) * 0.8);
      }
    }
  }

  function draw(seconds: number, ripples: PondRipple[] = [], reducedMotion = false) {
    if (!width || !height) return;
    const time = reducedMotion ? 0 : seconds;
    ctx.globalAlpha = 1; ctx.shadowBlur = 0; ctx.fillStyle = background; ctx.fillRect(0, 0, width, height);
    surface(time, reducedMotion ? [] : ripples);
    lilyPads(time);
    const swimming = school.map(fish => ({ ...fish, pose: sampleKoi(fish.koi, time) }));
    swimming.sort((a, b) => a.pose.surface - b.pose.surface);
    for (const { koi, artwork, pose } of swimming) drawKoi(ctx, koi, artwork, pose, clarity);
    reflections(time);
    ctx.globalAlpha = 1;
  }
  return { resize, draw };
}
