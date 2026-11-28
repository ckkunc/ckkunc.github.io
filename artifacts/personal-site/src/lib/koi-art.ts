import { koiHeadingView, type Koi, type KoiPattern, type KoiSwim } from "./koi.ts";

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

type Point = { x: number; y: number };
type BodyPoint = readonly [along: number, side: number];
type Marking = { center: BodyPoint; span: BodyPoint; color: string };

const inks: Record<KoiPattern, { skin: string; flank: string; fins: string; markings: Marking[] }> = {
  kohaku: {
    skin: "#e0d1ae", flank: "#a4a58a", fins: "#b4ae96",
    markings: [
      { center: [0.14, -0.03], span: [0.10, 0.08], color: "#c27c58" },
      { center: [0.42, 0.04], span: [0.14, 0.11], color: "#b76d50" },
      { center: [0.72, -0.03], span: [0.10, 0.08], color: "#aa6b52" },
    ],
  },
  silver: {
    skin: "#adbdb1", flank: "#647f7c", fins: "#819b92",
    markings: [
      { center: [0.34, -0.05], span: [0.12, 0.11], color: "#627e77" },
      { center: [0.66, 0.034], span: [0.12, 0.08], color: "#5c7570" },
    ],
  },
  sanke: {
    skin: "#bbb8a1", flank: "#778f83", fins: "#879c89",
    markings: [
      { center: [0.17, 0.025], span: [0.103, 0.092], color: "#a06b55" },
      { center: [0.45, -0.05], span: [0.135, 0.11], color: "#546f69" },
      { center: [0.69, 0.03], span: [0.105, 0.069], color: "#99674e" },
    ],
  },
};

const profile = [0.24, 0.75, 0.96, 1, 0.96, 0.86, 0.71, 0.55, 0.38, 0.22, 0.12];

export function koiWidth(t: number) {
  if (t < 0 || t > 1) return 0;
  const index = t * (profile.length - 1);
  const left = Math.min(profile.length - 2, Math.floor(index));
  const f = index - left;
  return mix(profile[left], profile[left + 1], f * f * (3 - 2 * f));
}

const pectoral: BodyPoint[] = [
  [0.27, 0.065], [0.292, 0.132], [0.34, 0.20], [0.43, 0.236],
  [0.50, 0.217], [0.505, 0.166], [0.43, 0.105],
];
const tail: BodyPoint[] = [
  [0.953, -0.014], [1.09, -0.052], [1.25, -0.145], [1.37, -0.17],
  [1.29, -0.080], [1.18, 0], [1.29, 0.080], [1.37, 0.17],
  [1.25, 0.145], [1.09, 0.052], [0.953, 0.014],
];

function contains(points: Point[], x: number, y: number) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i], b = points[j];
    if ((a.y > y) !== (b.y > y) && x < a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y)) inside = !inside;
  }
  return inside;
}

type InkGrid = { cellWidth: number; cellHeight: number; inWater: (x: number, y: number) => boolean };

export function drawKoi(ctx: CanvasRenderingContext2D, koi: Koi, swim: KoiSwim, opacity: number, grid: InkGrid) {
  const palette = inks[koi.pattern];
  const view = koiHeadingView(swim.angle);
  const perspective = mix(0.91, 1.06, swim.surface);
  const length = koi.length * view.length * perspective;
  const breadth = koi.length * view.width * perspective;
  const visibility = koi.opacity * opacity * mix(0.63, 0.99, swim.surface);
  const forwardX = Math.cos(swim.angle), forwardY = Math.sin(swim.angle);
  const roll = Math.max(-0.64, Math.min(0.64, swim.roll + view.bank * 0.37));
  const rollCos = Math.cos(roll), rollSin = Math.sin(roll);
  const pitchCos = Math.cos(swim.pitch), pitchSin = Math.sin(swim.pitch);
  const follow = Math.min(0.70, koi.path.length / (6 * length));

  // A spine along the route keeps the tail behind the head through the turn.
  const sections = 20;
  const first = 0, last = 1.38;
  const spine = Array.from({ length: sections + 1 }, (_, i) => {
    const t = mix(first, last, i / sections);
    const offset = (0.32 - t) * length * pitchCos;
    const trail = koi.path.at(swim.distance + offset);
    const wave = Math.sin(swim.stroke - t * 5.2) * t * t * length * 0.043 * swim.effort;
    return {
      x: mix(swim.x + forwardX * offset, trail.x + swim.driftX, follow) - forwardY * wave,
      y: mix(swim.y + forwardY * offset, trail.y + swim.driftY, follow) + forwardX * wave,
    };
  });
  const normals = spine.map((_, i) => {
    const ahead = spine[Math.max(0, i - 1)], back = spine[Math.min(sections, i + 1)];
    const dx = ahead.x - back.x, dy = ahead.y - back.y;
    const distance = Math.hypot(dx, dy) || 1;
    return { x: -dy / distance, y: dx / distance };
  });

  function project(t: number, side: number, height = 0) {
    const section = clamp((t - first) / (last - first)) * sections;
    const i = Math.min(sections - 1, Math.floor(section));
    const weight = section - i;
    const across = (side * rollCos - height * rollSin) * breadth;
    const up = (side * rollSin + height * rollCos) * breadth + (0.32 - t) * length * pitchSin;
    return {
      x: mix(spine[i].x, spine[i + 1].x, weight) + across * mix(normals[i].x, normals[i + 1].x, weight),
      y: mix(spine[i].y, spine[i + 1].y, weight) + across * mix(normals[i].y, normals[i + 1].y, weight) - up * 0.31,
    };
  }

  function onBack(t: number, side: number) {
    const radius = koiWidth(t) * 0.145;
    return project(t, side, 0.64 * Math.sqrt(Math.max(0, radius * radius - side * side)));
  }

  const fins = [tail.map(([t, side]) => project(t, side))];
  for (const side of [-1, 1]) {
    const paddle = Math.sin(swim.stroke * 0.49 + side * 0.8);
    const spread = view.fins * (0.92 + paddle * 0.15);
    fins.push(pectoral.map(([t, reach]) =>
      project(t - (reach - 0.065) * paddle * 0.25, side * reach * spread, -0.014)));
  }

  const edgeAngle = Math.atan2(rollCos - rollSin * forwardX * 0.31, (-rollSin - rollCos * forwardX * 0.31) * 0.64);
  const rimSide = Math.sin(edgeAngle) * 0.145, rimHeight = Math.cos(edgeAngle) * 0.145 * 0.64;
  const near: Point[] = [], far: Point[] = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18, radius = koiWidth(t);
    near.push(project(t, radius * rimSide, radius * rimHeight));
    far.push(project(t, -radius * rimSide, -radius * rimHeight));
  }
  const body = [...near, ...far.reverse()];
  const marks = palette.markings.map(({ center, span, color }) => ({
    color,
    points: Array.from({ length: 10 }, (_, i) => {
      const angle = i / 10 * Math.PI * 2;
      const grain = 0.94 + 0.13 * Math.sin(angle * 3 + center[0] * 5);
      return onBack(center[0] + span[0] * Math.cos(angle) * grain, center[1] + span[1] * Math.sin(angle) * grain);
    }),
  }));
  const eyes = [-1, 1].map(side => onBack(0.105, side * 0.071));

  const { cellWidth, cellHeight } = grid;
  const extent = [...body, ...fins.flat()];
  const left = Math.ceil(Math.min(...extent.map(p => p.x)) / cellWidth);
  const right = Math.floor(Math.max(...extent.map(p => p.x)) / cellWidth);
  const top = Math.ceil(Math.min(...extent.map(p => p.y)) / cellHeight);
  const bottom = Math.floor(Math.max(...extent.map(p => p.y)) / cellHeight);
  const ramp = ".:;irxsX";
  for (let row = top; row <= bottom; row++) {
    for (let column = left; column <= right; column++) {
      const x = column * cellWidth, y = row * cellHeight;
      const solid = contains(body, x, y);
      if ((!solid && !fins.some(fin => contains(fin, x, y))) || !grid.inWater(x, y)) continue;
      const grain = Math.sin(column * 72.31 + row * 37.71) * 0.5 + 0.5;
      if (!solid) {
        ctx.globalAlpha = visibility * (0.52 + grain * 0.29);
        ctx.fillStyle = palette.fins;
        const side = (y - swim.y) * forwardX - (x - swim.x) * forwardY;
        ctx.fillText(grain > 0.61 ? (side > 0 ? "/" : "\\") : grain > 0.24 ? ":" : ".", x, y);
        continue;
      }
      const side = ((y - swim.y) * forwardX - (x - swim.x) * forwardY) / (breadth * 0.17);
      const light = clamp(0.97 - Math.abs(side + roll * 0.44) * 0.43 + grain * 0.16);
      const marking = marks.find(mark => contains(mark.points, x, y));
      const eye = eyes.some(point => Math.abs(x - point.x) < cellWidth * 0.47 && Math.abs(y - point.y) < cellHeight * 0.44);
      ctx.fillStyle = eye ? "#526963" : marking?.color ?? (light > 0.55 ? palette.skin : palette.flank);
      ctx.globalAlpha = visibility * (0.64 + light * 0.36);
      ctx.fillText(eye ? "o" : ramp[Math.min(ramp.length - 1, Math.floor(light * ramp.length))], x, y);
    }
  }
}
