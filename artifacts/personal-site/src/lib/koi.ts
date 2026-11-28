const turn = Math.PI * 2;
const wrap = (phase: number) => ((phase % 1) + 1) % 1;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

type Point = { x: number; y: number };
type Waypoint = readonly [number, number];
export type KoiPattern = "kohaku" | "silver" | "sanke";

// The wide loop skirts the right shore. The silver koi travels against it
// through the center, and the sanke circles the darker water on the left.
const wideRoutes = [
  [[0.65, 0.21], [0.79, 0.23], [0.89, 0.37], [0.88, 0.58], [0.77, 0.77], [0.59, 0.79], [0.45, 0.67], [0.43, 0.47], [0.52, 0.32]],
  [[0.66, 0.60], [0.75, 0.58], [0.78, 0.45], [0.72, 0.34], [0.61, 0.35], [0.54, 0.46], [0.56, 0.58]],
  [[0.31, 0.76], [0.24, 0.68], [0.21, 0.52], [0.25, 0.41], [0.33, 0.43], [0.39, 0.54], [0.40, 0.68], [0.36, 0.78]],
] as const;

// On a phone the two loops fit above the About copy and curve in opposite directions.
const narrowRoutes = [
  [[0.49, 0.13], [0.68, 0.14], [0.79, 0.24], [0.72, 0.35], [0.51, 0.41], [0.29, 0.36], [0.21, 0.26], [0.29, 0.16]],
  [[0.52, 0.33], [0.65, 0.29], [0.66, 0.23], [0.54, 0.19], [0.40, 0.21], [0.34, 0.27], [0.39, 0.33]],
] as const;

const swimmers = [
  { pattern: "kohaku", scale: 1, period: 76, start: 0.07, beat: 0.50, phase: 1.1, driftPeriod: 37, divePeriod: 31, opacity: 1 },
  { pattern: "silver", scale: 0.86, period: 59, start: 0.16, beat: 0.59, phase: 3.4, driftPeriod: 31, divePeriod: 23, opacity: 0.92 },
  { pattern: "sanke", scale: 0.72, period: 68, start: 0.42, beat: 0.47, phase: 5.2, driftPeriod: 43, divePeriod: 29, opacity: 0.79 },
] as const;

function catmullRom(a: number, b: number, c: number, d: number, t: number) {
  return b + 0.5 * t * (
    c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) - a + d))
  );
}

function createSwimPath(waypoints: readonly Waypoint[], width: number, height: number) {
  const points = waypoints.map(([x, y]) => ({ x: x * width, y: y * height }));
  const count = points.length;

  function pointAt(phase: number): Point {
    const position = wrap(phase) * count;
    const index = Math.floor(position);
    const t = position - index;
    const a = points[(index + count - 1) % count];
    const b = points[index];
    const c = points[(index + 1) % count];
    const d = points[(index + 2) % count];
    return {
      x: catmullRom(a.x, b.x, c.x, d.x, t),
      y: catmullRom(a.y, b.y, c.y, d.y, t),
    };
  }

  // Measure each segment in screen pixels so a narrow bend takes less time
  // than a long straightaway on both wide and tall screens.
  const steps = count * 24;
  const distances = [0];
  let previous = points[0];
  for (let step = 1; step <= steps; step++) {
    const next = pointAt(step / steps);
    distances.push(distances[step - 1] + Math.hypot(next.x - previous.x, next.y - previous.y));
    previous = next;
  }
  const length = distances[steps];

  function at(distance: number) {
    const target = wrap(distance / length) * length;
    let low = 0, high = steps;
    while (high - low > 1) {
      const mid = (low + high) >>> 1;
      if (distances[mid] <= target) low = mid;
      else high = mid;
    }
    const fraction = (target - distances[low]) / (distances[high] - distances[low]);
    return pointAt((low + fraction) / steps);
  }

  return { length, at };
}

export function createKoiSchool(width: number, height: number) {
  const compact = width < 700;
  const routes = compact ? narrowRoutes : wideRoutes;
  const bodyLength = compact ? Math.min(width * 0.43, height * 0.24) : Math.min(width * 0.23, height * 0.36);
  return routes.map((points, i) => ({
    ...swimmers[i],
    length: bodyLength * swimmers[i].scale,
    path: createSwimPath(points, width, height),
  }));
}

export type Koi = ReturnType<typeof createKoiSchool>[number];

function swimPosition(koi: Koi, seconds: number) {
  const laps = seconds / koi.period;
  const glide = laps * turn * 2 + koi.phase;
  const distance = koi.path.length * (koi.start + laps + 0.014 * (Math.sin(glide) - Math.sin(koi.phase)));
  const center = koi.path.at(distance);
  // Drift on its own clock and limit its velocity through tighter turns.
  const drift = Math.min(koi.length * 0.115, koi.path.length / koi.period * koi.driftPeriod / turn * 0.36);
  const driftCycle = seconds / koi.driftPeriod * turn + koi.phase * 0.48;
  const driftX = Math.sin(driftCycle) * drift;
  const driftY = Math.cos(driftCycle) * drift * 0.74;
  return { x: center.x + driftX, y: center.y + driftY, distance, driftX, driftY, glide };
}

export function sampleKoi(koi: Koi, seconds: number) {
  const current = swimPosition(koi, seconds);
  const before = swimPosition(koi, seconds - 0.42);
  const after = swimPosition(koi, seconds + 0.42);
  const incomingX = current.x - before.x, incomingY = current.y - before.y;
  const outgoingX = after.x - current.x, outgoingY = after.y - current.y;
  const angle = Math.atan2(after.y - before.y, after.x - before.x);
  const bend = Math.atan2(incomingX * outgoingY - incomingY * outgoingX, incomingX * outgoingX + incomingY * outgoingY);
  const dive = seconds / koi.divePeriod * turn + koi.phase * 0.42;
  const stroke = seconds * turn * koi.beat + koi.phase + 0.27 * Math.sin(current.glide);
  return {
    ...current,
    angle,
    stroke,
    effort: 0.86 + 0.14 * Math.cos(current.glide),
    roll: 0.72 * Math.tanh(bend * 7) + 0.12 * Math.sin(stroke * 0.5),
    pitch: -0.32 * Math.sin(dive),
    surface: 0.6 + 0.29 * Math.cos(dive) + 0.08 * Math.sin(dive * 0.71 + koi.phase),
  };
}

export type KoiSwim = ReturnType<typeof sampleKoi>;

// Eight views, clockwise from east. Foreshortening, fin reach and the exposed
// flank blend continuously as the koi changes direction.
const headingViews = [
  { length: 1.04, width: 0.94, fins: 0.93, bank: -0.23 }, // E
  { length: 1.01, width: 0.99, fins: 0.99, bank: -0.15 }, // SE
  { length: 0.93, width: 1.07, fins: 1.05, bank: 0.02 }, // S
  { length: 0.99, width: 0.99, fins: 0.99, bank: 0.18 }, // SW
  { length: 1.04, width: 0.93, fins: 0.92, bank: 0.24 }, // W
  { length: 1.02, width: 0.97, fins: 0.96, bank: 0.11 }, // NW
  { length: 0.95, width: 1.05, fins: 1.04, bank: 0 }, // N
  { length: 1.01, width: 0.98, fins: 0.98, bank: -0.13 }, // NE
];

export function koiHeadingView(angle: number) {
  const index = wrap(angle / turn) * headingViews.length;
  const current = Math.floor(index);
  const u = index - current;
  const t = u * u * (3 - 2 * u);
  const a = headingViews[current];
  const b = headingViews[(current + 1) % headingViews.length];
  return {
    length: mix(a.length, b.length, t),
    width: mix(a.width, b.width, t),
    fins: mix(a.fins, b.fins, t),
    bank: mix(a.bank, b.bank, t),
  };
}
