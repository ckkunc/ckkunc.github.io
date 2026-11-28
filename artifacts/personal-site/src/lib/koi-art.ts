import { koiHeadingView, type Koi, type KoiPattern, type KoiSwim } from "./koi.ts";

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const grainAt = (row: number, column: number) => {
  const seed = Math.sin(row * 127.1 + column * 311.7) * 43758.5453;
  return seed - Math.floor(seed);
};

const ivory = ["#697462", "#84917a", "#a0aa91", "#bbc4a9", "#d7ddc2", "#e9e7ce"];
const rust = ["#654333", "#8b4c36", "#a8573e", "#bf6b4c", "#db8962", "#e7a07b"];
const pearl = ["#526c62", "#6b887b", "#8b9d8e", "#a6b8a4", "#c3d4bf", "#dddfc8"];
const ink = ["#283b38", "#304742", "#40564f", "#50665b", "#647b6b", "#758a7d"];
const finVeins = ["#344d45", "#4c6656", "#637b68", "#7d9078", "#9faa8e", "#c0bea0"];
const finTips = ["#465e50", "#5e7461", "#7a8a70", "#98a386", "#b9bc99", "#d4caaa"];
const bodyGlyphs = ".:;ioxX$#";

type Point = { t: number; side: number };
type Pigment = { t: number; side: number; length: number; width: number; palette: string[] };
type Mark = Point & { glyph: string; palette: string[]; shade: number; alpha: number };
type ScaleMark = Mark & { height: number; normalSide: number; normalUp: number };

const pigments: Record<KoiPattern, { base: string[]; spots: Pigment[] }> = {
  kohaku: { base: ivory, spots: [
    { t: 0.125, side: -0.03, length: 0.105, width: 0.080, palette: rust },
    { t: 0.38, side: 0.052, length: 0.12, width: 0.107, palette: rust },
    { t: 0.64, side: -0.028, length: 0.11, width: 0.087, palette: rust },
    { t: 0.86, side: 0.022, length: 0.067, width: 0.058, palette: rust },
  ] },
  silver: { base: pearl, spots: [
    { t: 0.21, side: 0.056, length: 0.079, width: 0.066, palette: ink },
    { t: 0.47, side: -0.045, length: 0.12, width: 0.072, palette: ink },
    { t: 0.71, side: 0.055, length: 0.10, width: 0.061, palette: ink },
    { t: 0.86, side: -0.006, length: 0.055, width: 0.054, palette: rust },
  ] },
  sanke: { base: ivory, spots: [
    { t: 0.16, side: 0.022, length: 0.11, width: 0.086, palette: rust },
    { t: 0.36, side: -0.079, length: 0.083, width: 0.053, palette: ink },
    { t: 0.53, side: 0.038, length: 0.125, width: 0.098, palette: rust },
    { t: 0.69, side: -0.061, length: 0.088, width: 0.059, palette: ink },
    { t: 0.81, side: 0.025, length: 0.055, width: 0.038, palette: ink },
  ] },
};

const bodyProfile = [0.24, 0.75, 0.96, 1, 0.96, 0.86, 0.71, 0.55, 0.38, 0.22, 0.12];

export function koiWidth(t: number) {
  if (t < 0 || t > 1) return 0;
  const index = t * (bodyProfile.length - 1);
  const left = Math.min(bodyProfile.length - 2, Math.floor(index));
  const f = index - left;
  return mix(bodyProfile[left], bodyProfile[left + 1], f * f * (3 - 2 * f));
}

// Drawn in body coordinates, from the nose (0) to the tail stock (1).
// Each contour traces the outer edge of a fin from its leading ray to its last.
const pectoral = {
  root: { t: 0.275, side: 0.09 },
  edge: [
    { t: 0.29, side: 0.13 }, { t: 0.305, side: 0.19 },
    { t: 0.355, side: 0.25 }, { t: 0.425, side: 0.285 },
    { t: 0.49, side: 0.28 }, { t: 0.54, side: 0.245 },
    { t: 0.555, side: 0.20 }, { t: 0.51, side: 0.15 }, { t: 0.42, side: 0.103 },
  ],
};
const pelvic = {
  root: { t: 0.62, side: 0.062 },
  edge: [
    { t: 0.65, side: 0.092 }, { t: 0.68, side: 0.13 },
    { t: 0.76, side: 0.16 }, { t: 0.82, side: 0.137 }, { t: 0.80, side: 0.082 },
  ],
};
const tail = {
  root: { t: 0.965, side: 0 },
  edge: [
    { t: 1.045, side: 0.037 }, { t: 1.14, side: 0.088 },
    { t: 1.26, side: 0.145 }, { t: 1.355, side: 0.143 },
    { t: 1.322, side: 0.112 }, { t: 1.258, side: 0.069 }, { t: 1.19, side: 0 },
  ],
};

function finRays({ root, edge }: typeof pectoral, length: number, spacing: number, alpha: number) {
  const marks: Mark[] = [];
  let ray = 0;
  for (let i = 1; i < edge.length; i++) {
    const a = edge[i - 1], b = edge[i];
    const count = Math.ceil(Math.hypot(b.t - a.t, b.side - a.side) * length / spacing);
    for (let step = 0; step < count; step++, ray++) {
      const t = mix(a.t, b.t, step / count);
      const side = mix(a.side, b.side, step / count);
      const segments = Math.ceil(Math.hypot(t - root.t, side - root.side) * length / spacing);
      const vein = ray % 3 === 0;
      // The rays share a hinge. Leave room between glyphs as they converge.
      for (let j = Math.floor(segments * (vein ? 0.32 : 0.56)) + 1; j <= segments; j++) {
        const reach = j / segments;
        const rim = j === segments;
        marks.push({
          t: mix(root.t, t, reach),
          side: mix(root.side, side, reach),
          glyph: rim ? "." : vein ? ":" : "·",
          palette: rim ? finTips : finVeins,
          shade: 0.35 + reach * 0.31 + (vein ? 0.2 : 0),
          alpha: alpha * (rim ? 0.74 : vein ? 0.92 : 0.60),
        });
      }
    }
  }
  return { root, marks };
}

export function createKoiArtwork(pattern: KoiPattern, length: number, grain: number) {
  const { base, spots } = pigments[pattern];
  const body: ScaleMark[] = [];
  const rows = Math.max(16, Math.ceil(length / (grain * 1.22)));
  for (let row = 0; row <= rows; row++) {
    const t = row / rows;
    const radius = koiWidth(t) * 0.135;
    const columns = Math.max(1, Math.ceil(radius * length * 1.7 / grain));
    for (let column = -columns; column <= columns; column++) {
      // Fill the dorsal surface and flanks of an oval cross-section.
      const angle = (column + (row % 2) * 0.5) / (columns + 0.5) * (Math.PI * 0.75);
      const sine = Math.sin(angle), cosine = Math.cos(angle);
      const side = radius * sine, height = radius * cosine * 0.72;
      const cross = Math.abs(sine);
      const normalLength = Math.hypot(sine * 0.72, cosine);
      const texture = grainAt(row, column);
      const gill = t > 0.18 && Math.abs(t - (0.225 + 0.08 * cross * cross)) < 0.017 && cross > 0.56;
      const palette = gill ? ink : spots.find(spot => {
        const u = (t - spot.t) / spot.length;
        const v = (side - spot.side) / spot.width;
        return u * u + v * v < 1 + (texture - 0.5) * 0.25;
      })?.palette ?? base;
      const ridge = t > 0.37 && t < 0.79 && cross < 0.15 && row % 3 === 0;
      const scale = (row + 2 * Math.abs(column)) % 4 === 0 ? 0.13 : 0;
      const shade = 0.50 + scale + texture * 0.17;
      body.push({
        t, side, height, palette,
        normalSide: sine * 0.72 / normalLength,
        normalUp: cosine / normalLength,
        glyph: gill ? ")" : ridge ? "+" : bodyGlyphs[Math.round(shade * (bodyGlyphs.length - 1))],
        shade: ridge ? 0.94 : shade,
        alpha: 0.75 + texture * 0.2,
      });
    }
  }
  return {
    body,
    pectoral: finRays(pectoral, length, grain * 0.91, 0.73),
    pelvic: finRays(pelvic, length, grain, 0.59),
    tail: finRays(tail, length, grain * 0.88, 0.78),
  };
}

type Artwork = ReturnType<typeof createKoiArtwork>;

export function drawKoi(
  ctx: CanvasRenderingContext2D,
  koi: Koi,
  art: Artwork,
  swim: KoiSwim,
  clarity: (x: number, y: number) => number,
) {
  const view = koiHeadingView(swim.angle);
  const perspective = mix(0.88, 1.09, swim.surface);
  const length = koi.length * view.length * perspective;
  const breadth = koi.length * view.width * perspective;
  const opacity = koi.opacity * mix(0.58, 1, swim.surface);
  const forwardX = Math.cos(swim.angle), forwardY = Math.sin(swim.angle);
  const roll = Math.max(-0.77, Math.min(0.77, swim.roll + view.bank * 0.48));
  const rollCos = Math.cos(roll), rollSin = Math.sin(roll);
  const pitchCos = Math.cos(swim.pitch), pitchSin = Math.sin(swim.pitch);
  const follow = Math.min(0.72, koi.path.length / (6 * length));
  const sectionCount = 30;
  const first = -0.085, last = 1.38;
  const spine = Array.from({ length: sectionCount + 1 }, (_, i) => {
    const t = mix(first, last, i / sectionCount);
    const offset = (0.32 - t) * length * pitchCos;
    const trail = koi.path.at(swim.distance + offset);
    // The head leads. Successive sections follow the arc behind it while
    // the swimming stroke travels down the body and into the forked tail.
    // Limit the bend on small loops so the tail has room to sweep.
    const sway = Math.sin(swim.stroke - t * 5.5) * (0.002 + Math.max(0, t) ** 2 * 0.044) * length * swim.effort;
    return {
      x: mix(swim.x + forwardX * offset, trail.x + swim.driftX, follow) - forwardY * sway,
      y: mix(swim.y + forwardY * offset, trail.y + swim.driftY, follow) + forwardX * sway,
    };
  });
  const normals = spine.map((_, i) => {
    const ahead = spine[Math.max(0, i - 1)];
    const behind = spine[Math.min(sectionCount, i + 1)];
    const dx = ahead.x - behind.x, dy = ahead.y - behind.y;
    const distance = Math.hypot(dx, dy) || 1;
    return { x: -dy / distance, y: dx / distance };
  });

  const project = (t: number, side: number, height: number) => {
    const index = clamp((t - first) / (last - first)) * sectionCount;
    const i = Math.min(sectionCount - 1, Math.floor(index));
    const blend = index - i;
    const across = (side * rollCos - height * rollSin) * breadth;
    const elevation = (side * rollSin + height * rollCos) * breadth + (0.32 - t) * length * pitchSin;
    return {
      x: mix(spine[i].x, spine[i + 1].x, blend) + across * mix(normals[i].x, normals[i + 1].x, blend),
      y: mix(spine[i].y, spine[i + 1].y, blend) + across * mix(normals[i].y, normals[i + 1].y, blend) - elevation * 0.36,
    };
  };

  // The shadow sinks away from the lit scales as the koi rises.
  ctx.save();
  ctx.translate(swim.x - forwardX * length * 0.1 + 4, swim.y - forwardY * length * 0.1 + length * (0.025 + swim.surface * 0.05));
  ctx.rotate(swim.angle);
  ctx.scale(length * 0.74, breadth * 0.25);
  const shadow = ctx.createRadialGradient(0, 0, 0.22, 0, 0, 1);
  shadow.addColorStop(0, "#020909a8");
  shadow.addColorStop(1, "#02090900");
  ctx.globalAlpha = opacity * clarity(swim.x, swim.y);
  ctx.fillStyle = shadow;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();

  const stampFin = (mark: Mark, t: number, side: number, height: number) => {
    const { x, y } = project(t, side, height);
    const light = clamp(mark.shade - side * 0.65 + Math.sign(side) * roll * 0.23);
    ctx.globalAlpha = mark.alpha * opacity * clarity(x, y);
    ctx.fillStyle = mark.palette[Math.round(light * (mark.palette.length - 1))];
    ctx.fillText(mark.glyph, x, y);
  };

  for (const side of [-1, 1]) {
    const paddle = Math.sin(swim.stroke * 0.53 + side * 0.8);
    for (const fin of [art.pectoral, art.pelvic]) {
      const spread = view.fins * (0.91 + 0.17 * paddle + side * view.bank * 0.16);
      for (const mark of fin.marks) {
        const reach = mark.side - fin.root.side;
        stampFin(mark, mark.t - reach * paddle * 0.32, side * (fin.root.side + reach * spread), -0.021 + reach * paddle * 0.32);
      }
    }
    for (const mark of art.tail.marks) {
      const spread = 0.94 + 0.065 * Math.sin(swim.stroke - 4.6 + side * 0.38);
      stampFin(mark, mark.t, side * mark.side * spread, mark.side * Math.sin(swim.stroke - 4.8) * 0.21);
    }
  }

  // Trace the projected sides of the oval so there is a dim, solid volume
  // under the individual character scales.
  const edge = Math.atan2(rollCos - rollSin * forwardX * 0.36, (-rollSin - rollCos * forwardX * 0.36) * 0.72);
  const edgeSide = Math.sin(edge) * 0.135, edgeHeight = Math.cos(edge) * 0.135 * 0.72;
  ctx.beginPath();
  for (let i = 0; i <= 20; i++) {
    const t = i / 20, radius = koiWidth(t);
    const point = project(t, radius * edgeSide, radius * edgeHeight);
    if (i === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  }
  for (let i = 20; i >= 0; i--) {
    const t = i / 20, radius = koiWidth(t);
    const point = project(t, -radius * edgeSide, -radius * edgeHeight);
    ctx.lineTo(point.x, point.y);
  }
  ctx.closePath();
  const bodyLight = ctx.createLinearGradient(
    swim.x - breadth * 0.14, swim.y - breadth * 0.15,
    swim.x + breadth * 0.14, swim.y + breadth * 0.15,
  );
  bodyLight.addColorStop(0, "#6b7864");
  bodyLight.addColorStop(1, "#233a34");
  ctx.globalAlpha = opacity * clarity(swim.x, swim.y) * 0.32;
  ctx.fillStyle = bodyLight;
  ctx.fill();

  for (const mark of art.body) {
    const side = mark.normalSide * rollCos - mark.normalUp * rollSin;
    const up = mark.normalSide * rollSin + mark.normalUp * rollCos;
    const facing = up + side * forwardX * 0.36;
    if (facing <= 0) continue;
    const { x, y } = project(mark.t, mark.side, mark.height);
    const diffuse = clamp(up * 0.84 + side * (forwardY * 0.34 - forwardX * 0.42));
    const glint = diffuse ** 8 * swim.surface * 0.27;
    const ripple = Math.max(0, Math.cos(x * 0.027 + y * 0.023 - swim.stroke * 0.21)) ** 9;
    const light = clamp(0.16 + diffuse * 0.57 + mark.shade * 0.21 + glint * (0.62 + 0.38 * ripple));
    ctx.globalAlpha = mark.alpha * opacity * clarity(x, y) * (0.41 + 0.59 * clamp(facing * 1.8));
    ctx.fillStyle = mark.palette[Math.round(light * (mark.palette.length - 1))];
    ctx.fillText(facing < 0.14 ? "." : mark.glyph, x, y);
  }

  for (const side of [-1, 1]) {
    const visibility = clamp(0.74 + side * roll * 0.63);
    const eye = project(0.101, side * 0.083, 0.035);
    ctx.globalAlpha = opacity * visibility * clarity(eye.x, eye.y);
    ctx.fillStyle = "#121f1c";
    ctx.fillText("●", eye.x, eye.y);
    const catchlight = project(0.092, side * 0.083, 0.039);
    ctx.fillStyle = "#c4bf9e";
    ctx.fillText("·", catchlight.x, catchlight.y);
    for (let step = 0; step < 4; step++) {
      const t = 0.034 - step * 0.024;
      const whisker = project(t, side * (0.028 + step * 0.013), 0);
      ctx.globalAlpha = opacity * visibility * clarity(whisker.x, whisker.y) * (0.64 - step * 0.11);
      ctx.fillText(step ? "·" : "'", whisker.x, whisker.y);
    }
  }
}
