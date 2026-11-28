import { koiHeadingView, type Koi, type KoiPattern, type KoiSwim } from "./koi.ts";

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

type Point = { x: number; y: number };
type BodyPoint = readonly [along: number, side: number];
type Marking = { center: BodyPoint; span: BodyPoint; color: string };

const inks: Record<KoiPattern, { skin: string; flank: string; fins: string; markings: Marking[] }> = {
  kohaku: {
    skin: "#cbc4a7", flank: "#829287", fins: "#8a9e90",
    markings: [
      { center: [0.14, -0.03], span: [0.10, 0.08], color: "#a9654e" },
      { center: [0.42, 0.04], span: [0.14, 0.11], color: "#a46a53" },
      { center: [0.72, -0.03], span: [0.10, 0.08], color: "#9b604c" },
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
  [0.953, -0.014], [1.09, -0.048], [1.25, -0.12], [1.33, -0.131],
  [1.29, -0.073], [1.17, 0], [1.29, 0.073], [1.33, 0.131],
  [1.25, 0.12], [1.09, 0.048], [0.953, 0.014],
];

function outline(ctx: CanvasRenderingContext2D, points: Point[]) {
  const first = points[0], last = points[points.length - 1];
  ctx.beginPath();
  ctx.moveTo((first.x + last.x) / 2, (first.y + last.y) / 2);
  for (let i = 0; i < points.length; i++) {
    const p = points[i], next = points[(i + 1) % points.length];
    ctx.quadraticCurveTo(p.x, p.y, (p.x + next.x) / 2, (p.y + next.y) / 2);
  }
  ctx.closePath();
}

export function drawKoi(ctx: CanvasRenderingContext2D, koi: Koi, swim: KoiSwim, clarity: number) {
  const palette = inks[koi.pattern];
  const view = koiHeadingView(swim.angle);
  const perspective = mix(0.91, 1.06, swim.surface);
  const length = koi.length * view.length * perspective;
  const breadth = koi.length * view.width * perspective;
  const opacity = koi.opacity * clarity * mix(0.58, 0.96, swim.surface);
  const forwardX = Math.cos(swim.angle), forwardY = Math.sin(swim.angle);
  const roll = Math.max(-0.64, Math.min(0.64, swim.roll + view.bank * 0.37));
  const rollCos = Math.cos(roll), rollSin = Math.sin(roll);
  const pitchCos = Math.cos(swim.pitch), pitchSin = Math.sin(swim.pitch);
  const follow = Math.min(0.70, koi.path.length / (6 * length));

  // A spine along the route keeps the tail behind the head through the turn.
  const sections = 20;
  const first = 0, last = 1.35;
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
    const radius = koiWidth(t) * 0.126;
    return project(t, side, 0.64 * Math.sqrt(Math.max(0, radius * radius - side * side)));
  }

  ctx.save();
  ctx.translate(swim.x - forwardX * length * 0.12 + 2, swim.y - forwardY * length * 0.12 + length * 0.075);
  ctx.rotate(swim.angle);
  ctx.scale(length * 0.66, breadth * 0.195);
  const shadow = ctx.createRadialGradient(0, 0, 0.15, 0, 0, 1);
  shadow.addColorStop(0, "#0712128a");
  shadow.addColorStop(1, "#07121200");
  ctx.globalAlpha = opacity;
  ctx.fillStyle = shadow;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();

  ctx.fillStyle = palette.fins;
  ctx.globalAlpha = opacity * 0.67;
  outline(ctx, tail.map(([t, side]) => project(t, side)));
  ctx.fill();
  for (const side of [-1, 1]) {
    const paddle = Math.sin(swim.stroke * 0.49 + side * 0.8);
    const spread = view.fins * (0.92 + paddle * 0.15);
    ctx.globalAlpha = opacity * (0.51 + side * roll * 0.16);
    outline(ctx, pectoral.map(([t, reach]) => project(t - (reach - 0.065) * paddle * 0.25, side * reach * spread, -0.014)));
    ctx.fill();
  }

  const edgeAngle = Math.atan2(rollCos - rollSin * forwardX * 0.31, (-rollSin - rollCos * forwardX * 0.31) * 0.64);
  const rimSide = Math.sin(edgeAngle) * 0.126, rimHeight = Math.cos(edgeAngle) * 0.126 * 0.64;
  const rim = Array.from({ length: 19 }, (_, i) => {
    const t = i / 18, radius = koiWidth(t);
    return { left: project(t, -radius * rimSide, -radius * rimHeight), right: project(t, radius * rimSide, radius * rimHeight) };
  });
  outline(ctx, [...rim.map(point => point.left), ...rim.reverse().map(point => point.right)]);
  ctx.save();
  ctx.clip();
  const light = ctx.createLinearGradient(
    swim.x + forwardY * breadth * 0.16, swim.y - forwardX * breadth * 0.16,
    swim.x - forwardY * breadth * 0.16, swim.y + forwardX * breadth * 0.16,
  );
  light.addColorStop(0, palette.flank);
  light.addColorStop(0.43 - roll * 0.17, palette.skin);
  light.addColorStop(1, palette.flank);
  ctx.fillStyle = light;
  ctx.globalAlpha = opacity;
  ctx.fill();

  for (const { center, span, color } of palette.markings) {
    const points = Array.from({ length: 12 }, (_, i) => {
      const angle = i / 12 * Math.PI * 2;
      const grain = 0.94 + 0.13 * Math.sin(angle * 3 + center[0] * 5);
      return onBack(center[0] + span[0] * Math.cos(angle) * grain, center[1] + span[1] * Math.sin(angle) * grain);
    });
    ctx.fillStyle = color;
    ctx.globalAlpha = opacity * 0.80;
    outline(ctx, points);
    ctx.fill();
  }

  // A broken highlight keeps the same sparse character texture as the grass.
  ctx.fillStyle = "#e0d7be";
  ctx.globalAlpha = opacity * 0.51;
  for (const t of [0.19, 0.25, 0.33, 0.43, 0.53, 0.67, 0.78]) {
    const point = onBack(t, -0.027);
    ctx.fillText(t === 0.33 || t === 0.67 ? "–" : "·", point.x, point.y);
  }
  ctx.restore();

  ctx.fillStyle = "#223630";
  for (const side of [-1, 1]) {
    const eye = onBack(0.105, side * 0.069);
    ctx.globalAlpha = opacity * clamp(0.72 + side * roll);
    ctx.beginPath();
    ctx.arc(eye.x, eye.y, Math.max(0.9, length * 0.009), 0, Math.PI * 2);
    ctx.fill();
  }
}
