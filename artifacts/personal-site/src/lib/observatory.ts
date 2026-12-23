import { clearOfDisk, diskLight, projectDisk, type DiskCell } from "./accretion.ts";

export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (start: number, end: number, value: number) => {
  const t = clamp((value - start) / (end - start));
  return t * t * (3 - 2 * t);
};
const noise = (a: number, b = 0) => {
  const seed = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return seed - Math.floor(seed);
};
const gaussian = (value: number, spread: number) => Math.exp(-(value * value) / spread);

/** Use the actual travel distance of the sticky section, including on mobile. */
export function observatoryProgress(top: number, sectionHeight: number, viewportHeight: number) {
  const distance = sectionHeight - viewportHeight;
  return distance > 0 ? clamp(-top / distance) : 0;
}

export function observatoryFrame(progress: number, reducedMotion = false) {
  const p = clamp(progress);
  return {
    pullback: reducedMotion ? 1 : ease(0.04, 0.91, p),
    landscape: reducedMotion ? 1 : ease(0.26, 0.96, p),
    stars: reducedMotion ? 1 : ease(0.05, 0.74, p),
    titleOpacity: reducedMotion ? 1 : 1 - ease(0.12, 0.43, p),
  };
}

export const lakeCenter = { x: 0.28, y: 0.797 };

/** An eleven-second gust travels left to right, followed by a long quiet interval. */
export function grassWind(seconds: number, position: number) {
  const cycle = ((seconds - clamp(position) * 5.5) % 28 + 28) % 28;
  if (cycle <= 5 || cycle >= 16) return 0;
  const envelope = Math.sin((Math.PI * (cycle - 5)) / 11) ** 2;
  return envelope * (0.82 + 0.18 * Math.sin(seconds * 0.72 - position * 3));
}

export function observatoryHill(x: number) {
  return 0.91 - 0.214 * gaussian(x - 0.79, 0.062) - 0.05 * gaussian(x - 0.63, 0.0045)
    + 0.018 * Math.sin(x * 8) + 0.026 * gaussian(x - 0.27, 0.022);
}

function distantRidge(x: number) {
  return 0.55 - 0.126 * gaussian(x - 0.13, 0.017) - 0.108 * gaussian(x - 0.79, 0.024)
    + 0.042 * gaussian(x - 0.36, 0.032) + 0.016 * Math.sin(x * 22) + 0.008 * Math.cos(x * 57)
    + 0.0035 * Math.sin(x * 113) + 0.002 * Math.cos(x * 171);
}

function middleRidge(x: number) {
  return 0.694 - 0.094 * gaussian(x - 0.075, 0.014) - 0.097 * gaussian(x - 0.86, 0.020)
    + 0.053 * gaussian(x - 0.30, 0.032) + 0.016 * Math.sin(x * 17 + 0.5) + 0.008 * Math.cos(x * 37);
}

const lakeWidth = 0.265;
const lakeHeight = 0.067;
const shorelineCenter = (u: number) => lakeCenter.y + Math.sin(u * 4.3) * 0.007 + Math.sin(u * 11) * 0.002;

/** Positive inside the irregular, perspective-compressed lake on the left of the valley. */
export function valleyLakeDepth(x: number, y: number) {
  const u = (x - lakeCenter.x) / lakeWidth;
  const v = (y - shorelineCenter(u)) / lakeHeight;
  return 1 - u * u - v * v;
}

type Point = { x: number; y: number };
type Sample = Point & { seed: number };
type Ink = Point & { glyph: string; color: string; opacity: number };
const telescopeGlyphScale = 0.82;

function trace(ctx: CanvasRenderingContext2D, points: Point[]) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
}

function gradient(ctx: CanvasRenderingContext2D, from: number, to: number, colors: string[]) {
  const fill = ctx.createLinearGradient(0, from, 0, to);
  colors.forEach((color, i) => fill.addColorStop(i / (colors.length - 1), color));
  return fill;
}

function buildRidge(
  width: number,
  height: number,
  step: number,
  top: (x: number) => number,
  bottom: (x: number) => number,
  palette: { edge: string; ink: string },
  folds: ReadonlyArray<readonly [start: number, run: number, length: number]>,
) {
  const marks: Ink[] = [];
  const columns = Math.ceil(width / step);
  for (let i = 0; i <= columns; i++) {
    const u = i / columns;
    const x = u * width, y = top(u) * height;
    const bank = (bottom(u) - top(u)) * height;
    if (bank < 0) continue;
    const slope = (top(u + 0.003) - top(u - 0.003)) * height / (width * 0.006);
    const seam = noise(i, 32);
    if (seam > 0.22) {
      const glyph = slope < -0.24 ? "/" : slope > 0.24 ? "\\" : seam > 0.63 ? "_" : ".";
      marks.push({ x, y: y + step * 0.7, glyph, color: palette.edge, opacity: 0.24 + seam * 0.17 });
    }
    for (let strand = 0; strand < 3; strand++) {
      const seed = noise(i, 38 + strand);
      const band = 0.17 + strand * 0.23 + 0.09 * Math.sin(u * (26 + strand * 6) + strand * 1.7);
      if (bank < step * 6 || seed < 0.28 + strand * 0.13) continue;
      const glyph = seed > 0.86 ? "/" : seed > 0.6 ? ":" : ".";
      marks.push({ x, y: y + bank * band + (seed - 0.5) * step, glyph, color: palette.ink, opacity: 0.12 + seed * 0.15 });
    }
    const grit = noise(i, 55);
    if (grit > 0.36 && bank > step * 3) {
      marks.push({ x, y: y + bank * (0.1 + noise(i, 56) * 0.84), glyph: grit > 0.7 ? "," : ".", color: palette.ink, opacity: 0.15 });
    }
  }
  for (const [start, run, length] of folds) {
    const count = Math.ceil(length * height / (step * 1.08));
    for (let i = 1; i <= count; i++) {
      const t = i / count;
      const u = start + run * t ** 1.24;
      const y = top(start) * height + length * height * t;
      if (y < top(u) * height + step || y > bottom(u) * height - step) continue;
      const seed = noise(i, start * 171);
      if (seed < 0.19) continue;
      marks.push({
        x: u * width, y, glyph: seed > 0.52 ? (run > 0 ? "\\" : "/") : ".",
        color: palette.ink, opacity: (1 - t) * 0.14 + 0.14,
      });
    }
  }
  return marks;
}

const telescopeScale = (width: number, height: number) => clamp(Math.min(width / 1090, height / 740), 0.60, 1.18);
const telescopeAnchor = 0.77;

function drawTelescope(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const scale = telescopeScale(width, height);
  const anchor = telescopeAnchor;
  const ground = observatoryHill(anchor) * height;
  const foot = (x: number) => (observatoryHill(anchor + x * scale / width) * height - ground) / scale;
  ctx.save();
  ctx.translate(anchor * width, ground);
  ctx.scale(scale, scale);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const strut = (points: Point[], color: string, weight: number) => {
    trace(ctx, points);
    ctx.strokeStyle = color;
    ctx.lineWidth = weight;
    ctx.stroke();
  };
  const shape = (points: Point[], fill: string | CanvasGradient) => {
    trace(ctx, points);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  const disk = (x: number, y: number, rx: number, ry: number, fill: string) => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  ctx.save();
  ctx.translate(-5, 5);
  ctx.scale(73, 10);
  const shadow = ctx.createRadialGradient(0, 0, 0.12, 0, 0, 1);
  shadow.addColorStop(0, "#14201ca8");
  shadow.addColorStop(1, "#14201c00");
  ctx.fillStyle = shadow;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
  const hub = { x: -13, y: -87 };
  const legs = [
    { x: -57, y: foot(-57) + 1 },
    { x: 39, y: foot(39) + 1 },
    { x: 2, y: foot(2) + 12 },
  ];
  const brace = legs.map(leg => ({ x: mix(hub.x, leg.x, 0.5), y: mix(hub.y, leg.y, 0.5) }));
  strut([brace[0], brace[2], brace[1]], "#5b655e", 2);
  for (const [i, leg] of legs.entries()) {
    const heel = brace[i];
    strut([hub, leg], "#202b28", 6.6);
    strut([hub, heel], i === 2 ? "#9d9279" : "#747763", 3.4);
    strut([heel, leg], i === 2 ? "#6b786d" : "#59685d", 2);
    disk(heel.x, heel.y, 2.5, 2.5, "#b0a484");
    strut([{ x: leg.x - 3.8, y: leg.y }, { x: leg.x + 3.8, y: leg.y }], "#626b5d", 2.8);
  }
  strut([hub, { x: -15, y: -123 }], "#585c50", 10);
  strut([hub, { x: -16, y: -119 }], "#8f8e76", 4);
  strut([{ x: -13, y: -93 }, { x: 23, y: -70 }], "#6f7b6d", 2);
  disk(25, -69, 4.2, 2.8, "#aaa685");
  disk(hub.x, hub.y, 8, 6, "#343f37");
  disk(hub.x, hub.y, 3.6, 3.6, "#b9ab88");

  ctx.translate(-118, -178);
  ctx.rotate(0.59);
  const metal = gradient(ctx, -14, 13, ["#a29c82", "#767c6e", "#48564e"]);
  shape([
    { x: -5, y: -15 }, { x: 18, y: -14 }, { x: 29, y: -10 },
    { x: 110, y: -10 }, { x: 131, y: -8 }, { x: 131, y: 8 },
    { x: 110, y: 10 }, { x: 29, y: 10 }, { x: 18, y: 14 }, { x: -5, y: 15 },
  ], metal);
  strut([{ x: 29, y: -6.8 }, { x: 117, y: -6.8 }], "#aaa78f", 1.4);
  strut([{ x: 31, y: 6.7 }, { x: 116, y: 6.7 }], "#485b53", 1.5);
  for (const [x, weight, halfHeight] of [[14, 2.6, 14], [32, 2.4, 10], [88, 3.8, 10], [116, 3.1, 9], [126, 2.6, 8]]) {
    strut([{ x, y: -halfHeight }, { x, y: halfHeight }], "#424e46", weight);
    strut([{ x: x + 1.4, y: -halfHeight }, { x: x + 1.4, y: halfHeight }], "#c1ad87", 1.25);
  }
  strut([{ x: 132, y: 0 }, { x: 148, y: 0 }], "#a09277", 8);
  strut([{ x: 149, y: -6 }, { x: 149, y: 6 }], "#59685f", 5);
  disk(109, 11, 4.5, 4, "#a18d70");
  strut([{ x: 53, y: -10 }, { x: 53, y: -22 }], "#5a695a", 2.4);
  strut([{ x: 79, y: -10 }, { x: 79, y: -22 }], "#5a695a", 2.4);
  strut([{ x: 42, y: -22 }, { x: 88, y: -22 }], "#87917f", 6);
  strut([{ x: 46, y: -24 }, { x: 85, y: -24 }], "#a3a990", 1.2);
  disk(-6, 0, 6.4, 16.8, "#b9ab8a");
  disk(-7.5, 0, 4.2, 13.5, "#233a42");
  disk(-8.75, -4, 1.2, 6, "#779693");
  ctx.font = "6px Menlo, Consolas, monospace";
  ctx.fillStyle = "#d1c6a6";
  for (let x = 39; x < 111; x += 5) ctx.fillText(x % 3 === 0 ? "=" : ".", x, 0);
  ctx.restore();
}

/** Sample the instrument's geometry into the same type grid as the valley. */
function telescopeInk(document: Document, width: number, height: number, cellWidth: number, cellHeight: number) {
  const draft = document.createElement("canvas");
  const scale = telescopeScale(width, height);
  const anchor = telescopeAnchor * width, ground = observatoryHill(telescopeAnchor) * height;
  const left = Math.max(0, Math.floor(anchor - 140 * scale));
  const top = Math.max(0, Math.floor(ground - 204 * scale));
  const right = Math.min(Math.ceil(width), Math.ceil(anchor + 76 * scale));
  const bottom = Math.min(Math.ceil(height), Math.ceil(ground + 26 * scale));
  draft.width = right - left;
  draft.height = bottom - top;
  const ctx = draft.getContext("2d");
  if (!ctx) return [];
  ctx.translate(-left, -top);
  drawTelescope(ctx, width, height);
  const { data } = ctx.getImageData(0, 0, draft.width, draft.height);
  const marks: Ink[] = [];
  const symbols = ".:;irxX#";
  for (let y = Math.ceil(top / cellHeight) * cellHeight; y < bottom; y += cellHeight) {
    for (let x = Math.ceil(left / cellWidth) * cellWidth; x < right; x += cellWidth) {
      const x0 = Math.max(left, Math.floor(x - cellWidth / 2));
      const x1 = Math.min(right, Math.ceil(x + cellWidth / 2));
      const y0 = Math.max(top, Math.floor(y - cellHeight / 2));
      const y1 = Math.min(bottom, Math.ceil(y + cellHeight / 2));
      let red = 0, green = 0, blue = 0, weight = 0;
      for (let row = y0; row < y1; row++) {
        for (let column = x0; column < x1; column++) {
          const index = ((row - top) * draft.width + column - left) * 4;
          const alpha = data[index + 3] / 255;
          red += data[index] * alpha;
          green += data[index + 1] * alpha;
          blue += data[index + 2] * alpha;
          weight += alpha;
        }
      }
      const coverage = weight / ((x1 - x0) * (y1 - y0));
      if (coverage < 0.095) continue;
      const r = Math.round(red / weight), g = Math.round(green / weight), b = Math.round(blue / weight);
      const brightness = (r * 0.32 + g * 0.52 + b * 0.16) / 255;
      if (brightness < 0.18) continue;
      const tone = clamp(coverage * 0.47 + brightness * 0.68);
      marks.push({
        x, y,
        glyph: symbols[Math.round(tone * (symbols.length - 1))],
        color: `rgb(${Math.min(255, r + 42)} ${Math.min(255, g + 32)} ${Math.min(255, b + 19)})`,
        opacity: 0.58 + coverage * 0.42,
      });
    }
  }
  return marks;
}

/** A deterministic character field; scrolling changes the camera, not the artwork's identity. */
export function createObservatoryRenderer(canvas: HTMLCanvasElement, { openingOnly = false } = {}) {
  const context = canvas.getContext("2d", { alpha: false });
  const backdrop = canvas.ownerDocument.createElement("canvas");
  const backdropContext = backdrop.getContext("2d");
  if (!context || !backdropContext) return null;
  const ctx = context, ink = backdropContext;
  let width = 0, height = 0, cellWidth = 5.6, cellHeight = 10;
  let samples: Sample[] = [];
  let grass: Array<{ x: number; depth: number; seed: number }> = [];
  let water: Sample[] = [];
  let telescope: Ink[] = [];
  const stars = Array.from({ length: openingOnly ? 540 : 240 }, (_, i) => ({
    x: noise(i + 37, 1), y: noise(i + 37, 2) * (openingOnly ? 1 : 0.78),
    brightness: noise(i + 37, 3), shape: noise(i + 37, 4),
  }));
  const ramp = ".,:;irsxXS$@";
  const colors = Array.from({ length: 128 }, (_, i) => {
    const power = (i / 127) * 1.3;
    return `hsl(${11 + power * 27} 95% ${Math.min(92, 25 + power * 51)}%)`;
  });
  const glow = "#ff782b";
  if (openingOnly) {
    // The opening doesn't need the landscape. Reuse its canvas for one
    // soft orange halo, drawn at different sizes behind the ASCII stars.
    backdrop.width = backdrop.height = 64;
    const halo = ink.createRadialGradient(32, 32, 0, 32, 32, 32);
    halo.addColorStop(0, glow);
    halo.addColorStop(0.11, glow + "8a");
    halo.addColorStop(0.24, glow + "42");
    halo.addColorStop(0.48, glow + "16");
    halo.addColorStop(1, glow + "00");
    ink.fillStyle = halo;
    ink.fillRect(0, 0, 64, 64);
  }

  // The star field covers the page, while the black hole stays in its own grid cell.
  let left = 0, top = 0;
  let sky: typeof stars = [];
  let disk: DiskCell[] = [];
  let shadowRadius = 0;
  function resize(
    nextWidth: number, nextHeight: number, pixelRatio: number,
    layout = { left: 0, top: 0, introBottom: 0 },
  ) {
    ({ left, top } = layout);
    width = Math.max(1, nextWidth); height = Math.max(1, nextHeight);
    const ratio = clamp(pixelRatio, 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    if (!openingOnly) {
      backdrop.width = canvas.width;
      backdrop.height = canvas.height;
    }
    const stageWidth = width - left;
    cellWidth = stageWidth < 600 ? 4.2 : stageWidth > 1600 ? 6.4 : 5.4;
    cellHeight = cellWidth * 1.75;
    for (const target of openingOnly ? [ctx] : [ctx, ink]) {
      target.setTransform(ratio, 0, 0, ratio, 0, 0);
      target.font = `${cellWidth * 1.65}px Menlo, Consolas, monospace`;
      target.textAlign = "center";
      target.textBaseline = "middle";
    }
    samples = [];
    for (let row = 1, y = top + cellHeight; y < height; row++, y += cellHeight) {
      for (let column = 1, x = left + cellWidth; x < width; column++, x += cellWidth) {
        samples.push({ x, y, seed: noise(column, row) });
      }
    }
    if (openingOnly) {
      shadowRadius = Math.min(stageWidth * 0.175, (height - top) * 0.223);
      disk = projectDisk(samples, (width + left) / 2, (height + top) / 2, shadowRadius, cellHeight);
      samples = [];
      const count = Math.ceil(width * height / 3550);
      sky = [];
      for (const star of stars.slice(0, count)) {
        const x = star.x * width, y = star.y * height;
        if (x < 9 || x > width - 9 || y < 9 || y > height - 9) continue;
        const overIntro = x < (left || width) && x > Math.min(52, width * 0.035) && y > 20;
        if (overIntro && y < layout.introBottom + 12) continue;
        const dx = (x - (width + left) / 2) / shadowRadius;
        const dy = (y - (height + top) / 2) / shadowRadius;
        if (!clearOfDisk(dx, dy)) continue;
        // Keep neighboring halos from merging into one large glint.
        if (sky.some(s => Math.hypot(x - s.x * width, y - s.y * height) < 16)) continue;
        sky.push(star);
      }
      return;
    }
    const tuftCount = Math.ceil(width / 7);
    grass = Array.from({ length: tuftCount }, (_, i) => ({
      x: (i + noise(i, 61)) / tuftCount,
      depth: noise(i, 62) ** 1.35,
      seed: noise(i, 63),
    }));
    telescope = telescopeInk(canvas.ownerDocument, width, height, cellWidth * telescopeGlyphScale, cellHeight * telescopeGlyphScale);
    const ridges = [
      buildRidge(width, height, cellWidth * 1.4, distantRidge, middleRidge, {
        edge: "#8c9c9a", ink: "#738487",
      }, [
        [0.14, -0.073, 0.13], [0.16, 0.08, 0.16], [0.20, 0.08, 0.14],
        [0.785, -0.091, 0.17], [0.805, 0.065, 0.16], [0.835, 0.105, 0.19],
      ]),
      buildRidge(width, height, cellWidth * 1.35, middleRidge, observatoryHill, {
        edge: "#7d9282", ink: "#6a897d",
      }, [[0.065, -0.045, 0.14], [0.115, 0.075, 0.15], [0.85, 0.091, 0.13]]),
      buildRidge(width, height, cellWidth * 1.2, observatoryHill, () => 1, {
        edge: "#9ba781", ink: "#748e63",
      }, [[0.66, -0.12, 0.22], [0.70, -0.072, 0.18], [0.86, 0.09, 0.17]]),
    ];
    water = [];
    for (const sample of samples) {
      const { x, y, seed } = sample;
      const u = x / width, v = y / height;
      const foreground = observatoryHill(u);
      const range = distantRidge(u);
      if (v < range) continue;
      const edge = valleyLakeDepth(u, v);
      if (edge >= -0.06 && v < foreground) {
        const band = (v - shorelineCenter((u - lakeCenter.x) / lakeWidth)) / lakeHeight;
        const sheen = Math.sin(band * 16 + Math.sin(u * 32) * 0.73) > 0.46;
        const shore = edge < 0.09;
        if (edge >= 0) water.push(sample);
        if (!shore && seed > (sheen ? 0.94 : 0.74)) continue;
        ink.fillStyle = shore ? "#7ca8db" : sheen ? "#639fd5" : "#467fb7";
        ink.globalAlpha = shore ? 0.47 + seed * 0.15 : 0.46 + seed * 0.20;
        const glyph = sheen || shore ? (seed > 0.28 ? "-" : ".") : seed > 0.51 ? "i" : seed > 0.22 ? ":" : ",";
        ink.fillText(glyph, x, y);
        continue;
      }
      const middle = middleRidge(u);
      const closest = v >= foreground;
      const frontRange = v >= middle;
      const crest = closest ? foreground : frontRange ? middle : range;
      const light = clamp(1 - (v - crest) / (closest ? 0.26 : 0.20));
      const face = 0.5 + 0.5 * Math.sin(u * 54 + v * 11 + Math.sin(u * 124) * 0.72);
      if (seed > 0.31 + face * 0.24 + light * 0.13) continue;
      ink.fillStyle = closest ? "#688060" : frontRange ? "#5b7972" : "#647782";
      ink.globalAlpha = 0.20 + light * 0.22 + face * 0.08;
      ink.fillText(seed > 0.55 ? ":" : seed > 0.38 ? "'" : seed > 0.17 ? "," : ".", x, y);
    }

    for (const band of ridges) {
      for (const mark of band) {
        const u = mark.x / width, v = mark.y / height;
        if (v < observatoryHill(u) && valleyLakeDepth(u, v) > 0) continue;
        ink.globalAlpha = mark.opacity;
        ink.fillStyle = mark.color;
        ink.fillText(mark.glyph, mark.x, mark.y);
      }
    }
  }

  function paintGrass(seconds: number, opacity: number) {
    const heightScale = clamp(height / 760, 0.72, 1.22);
    for (const tuft of grass) {
      const horizon = observatoryHill(tuft.x) * height;
      const baseY = horizon + tuft.depth * (height - horizon + 14);
      const cluster = 0.58 + 0.27 * Math.sin(tuft.x * 52) + 0.15 * Math.cos(tuft.x * 115);
      if (tuft.seed > 0.43 + cluster * 0.55) continue;
      const wind = grassWind(seconds, tuft.x);
      for (let blade = 0; blade < 3; blade++) {
        const seed = noise(tuft.seed * 100 + blade, 73);
        const bladeHeight = (7 + tuft.depth * 35) * (0.47 + seed * 0.48 + cluster * 0.38) * heightScale;
        const rootX = tuft.x * width + (blade - 1) * (2 + tuft.depth * 5);
        const bend = (seed - 0.45) * bladeHeight * 0.44 + wind * bladeHeight * (0.28 + seed * 0.1);
        const steps = Math.max(2, Math.ceil(bladeHeight / (cellHeight * 0.83)));
        ctx.fillStyle = seed > 0.79 ? "#82906b" : tuft.depth > 0.48 ? "#6b815b" : "#506749";
        ctx.globalAlpha = opacity * (0.34 + tuft.depth * 0.24 + seed * 0.09);
        for (let step = 0; step <= steps; step++) {
          const t = step / steps;
          const x = rootX + bend * t * t, y = baseY - bladeHeight * t;
          if (y > height) continue;
          const slope = 2 * bend * t / bladeHeight;
          const glyph = step === steps ? "'" : slope > 0.14 ? "/" : slope < -0.14 ? "\\" : "|";
          ctx.fillText(glyph, x, y);
        }
      }
    }
  }

  function draw(progress: number, seconds = 0, reducedMotion = false) {
    if (!width || !height) return;
    const frame = observatoryFrame(openingOnly ? 0 : progress, !openingOnly && reducedMotion);
    const time = reducedMotion ? 0 : seconds;
    const revolution = time * 0.095;
    const tilt = Math.sin(time * 0.065) * 0.24;
    const turnCos = Math.cos(tilt), turnSin = Math.sin(tilt);
    const depth = 0.94 + Math.cos(time * 0.065) * 0.06;
    const cx = openingOnly ? (width + left) / 2 : mix(width * 0.56, width * 0.47, frame.pullback);
    const cy = openingOnly ? (height + top) / 2 : mix(height * 0.43, height * 0.24, frame.pullback);
    const radius = openingOnly ? shadowRadius :
      mix(Math.min(width * 0.255, height * 0.285), Math.min(width * 0.047, height * 0.059), frame.pullback);
    const diskDistance = (bx: number, by: number) => by - 0.17 - bx * 0.09;
    const holeLight = (screenX: number, screenY: number, seed: number) => {
      const bx = screenX * turnCos + screenY * turnSin;
      const by = (-screenX * turnSin + screenY * turnCos) / depth;
      if (Math.abs(bx) > 2.7 || Math.abs(by) > 1.6) return 0;
      const r = Math.hypot(bx, by), angle = Math.atan2(by, bx);
      const orbitAngle = angle - revolution;
      const flow = 0.67 + 0.2 * Math.sin(orbitAngle * 13 + r * 29) + 0.13 * Math.sin(orbitAngle * 7 - r * 17);
      let light = (gaussian(r - 1.015, 0.004) * 0.93 + gaussian(r - 1.13, 0.052) * 0.58 * flow) * Math.max(0.15, 1.12 - bx * 0.63);
      const band = diskDistance(bx, by);
      const disk = gaussian(band, 0.009 + 0.008 * Math.abs(bx)) * gaussian(bx + 0.1, 2.1) * (0.92 - bx * 0.27);
      light += disk;
      if (r < 0.88 && by < 0.08) light *= 0.015;
      if (r < 0.88 && by >= 0.08) light = disk * 0.72;
      return light * (0.66 + seed * 0.48);
    };
    ctx.globalAlpha = 1; ctx.shadowBlur = 0; ctx.fillStyle = "#080909";
    ctx.fillRect(0, 0, width, height);
    if (frame.landscape > 0) {
      ctx.globalAlpha = frame.landscape;
      ctx.fillStyle = "#090d0e";
      ctx.fillRect(0, 0, width, height);
    }
    const field = openingOnly ? sky : stars;
    const originalFont = ctx.font;
    if (openingOnly) {
      ctx.font = "14px Menlo, Consolas, monospace";
      ctx.shadowColor = glow;
    }
    for (let i = 0; i < field.length; i++) {
      const star = field[i];
      const x = star.x * width, y = star.y * height;
      if (openingOnly) {
        // Each star fades smoothly on its own 6–13 second cycle.
        const pulse = 0.5 + 0.5 * Math.sin(time * (0.5 + 0.52 * star.shape) + i * 2.4);
        const glyph = star.shape > 0.91 ? "+" : star.shape > 0.78 ? "*" : ".";
        const light = (0.38 + 0.62 * star.brightness) * (0.32 + 0.68 * pulse);
        const size = (glyph === "." ? 6 : 10) * (0.8 + light);
        ctx.shadowBlur = 0;
        ctx.globalAlpha = light * (glyph === "." ? 0.72 : 1);
        ctx.drawImage(backdrop, x - size, y - size, size * 2, size * 2);
        ctx.globalAlpha = Math.min(1, light + 0.14);
        ctx.shadowBlur = 2 + 2 * pulse;
        ctx.fillStyle = colors[Math.round(57 + light * 44)];
        ctx.fillText(glyph, x, glyph === "." ? y - 4 : y);
      } else {
        if (width < 600 && star.brightness > 0.66) continue;
        if (Math.hypot((x - cx) / radius, (y - cy) / (radius * 0.95)) < 0.89) continue;
        const twinkle = 0.87 + Math.sin(time * 0.33 + i * 1.7) * 0.13;
        ctx.globalAlpha = (0.05 + frame.stars * 0.72) * (0.4 + star.brightness * 0.6) * twinkle;
        ctx.fillStyle = star.shape > 0.93 ? "#edd2b0" : "#a9b5b4";
        ctx.fillText(star.shape > 0.965 ? "+" : star.shape > 0.88 ? "*" : ".", x, y);
      }
    }
    ctx.font = originalFont;
    ctx.shadowBlur = 0;
    if (frame.landscape > 0) {
      ctx.save();
      ctx.translate(0, (1 - frame.landscape) * height * 0.55);
      ctx.globalAlpha = frame.landscape;
      ctx.drawImage(backdrop, 0, 0, width, height);
      for (const { x, y, seed } of water) {
        const reflected = holeLight((x - cx) / (radius * 0.91), -(y - height * lakeCenter.y) / (radius * 0.52), seed);
        if (reflected > 0.09) {
          const power = Math.min(reflected, 1.3);
          ctx.fillStyle = colors[Math.min(127, Math.floor((power / 1.3) * 127))];
          ctx.globalAlpha = frame.landscape * Math.min(0.78, power * 0.69 + 0.14);
          ctx.fillText(ramp[Math.min(ramp.length - 1, Math.floor(power * 8))], x, y);
        }
      }
      paintGrass(time, frame.landscape);
      ctx.font = `${cellWidth * telescopeGlyphScale * 1.65}px Menlo, Consolas, monospace`;
      for (const mark of telescope) {
        ctx.globalAlpha = frame.landscape * mark.opacity;
        ctx.fillStyle = mark.color;
        ctx.fillText(mark.glyph, mark.x, mark.y);
      }
      ctx.restore();
    }
    const drawGlyph = (x: number, y: number, light: number) => {
      if (light < 0.1) return;
      const power = Math.min(light, 1.3);
      ctx.fillStyle = colors[Math.min(127, Math.floor((power / 1.3) * 127))];
      ctx.globalAlpha = Math.min(1, power + 0.17);
      ctx.shadowBlur = power > 0.68 ? 3 : 0;
      ctx.fillText(ramp[Math.min(ramp.length - 1, Math.floor(power * 8))], x, y);
    };
    ctx.shadowColor = glow;
    if (openingOnly) {
      for (const cell of disk) drawGlyph(cell.x, cell.y, diskLight(cell, time));
    } else {
      for (const { x, y, seed } of samples) {
        drawGlyph(x, y, holeLight((x - cx) / radius, (y - cy) / (radius * 0.96), seed));
      }
    }
    ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  }
  return { resize, draw };
}
