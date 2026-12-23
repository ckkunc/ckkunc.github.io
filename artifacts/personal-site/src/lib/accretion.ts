// Distances are in shadow radii. For a Schwarzschild black hole the critical
// impact parameter is sqrt(27) M, and stable circular orbits start at 6 M.
const mass = 1 / Math.sqrt(27);
const inner = 6 * mass;
const outer = 6;
// Fade light from plunging gas between the stable disk and the shadow.
const plunge = 3.3 * mass;
// Position the observer just above the bright part of the disk.
const observer = 1.94;
const sinShadowSquared = (1 - 2 * mass / observer) / (observer * observer);
const cosShadow = Math.sqrt(1 - sinShadowSquared);
const elevation = 0.047;
const cosElevation = Math.cos(elevation), sinElevation = Math.sin(elevation);
export const diskRoll = -0.058;
const cos = Math.cos(diskRoll), sin = Math.sin(diskRoll);

type Ray = { radius: number; angle: number; secondary: boolean };

/** Trace a ray back to the disk or its underside. Only runs on resize. */
export function diskIntersection(x: number, y: number): Ray | null {
  const distance = Math.hypot(x, y);
  if (distance < 0.001) return null;
  const angle = Math.atan2(y / sinElevation, x);
  const crossing = Math.acos(Math.sin(angle) * cosElevation);
  // Inverse radius u obeys u'' + u = 3 M u². Integrate in the ray's
  // orbital plane, landing exactly at each crossing of the gas plane.
  // Launch from a finite radius. Screen distance 1 is the angular
  // radius of the shadow for this observer.
  let u = 1 / observer, velocity = cosShadow / distance;
  for (let pass = 0; pass < 2; pass++) {
    const arc = pass === 0 ? crossing : Math.PI;
    const steps = Math.ceil(arc / 0.035);
    const h = arc / steps;
    for (let i = 0; i < steps; i++) {
      velocity += 0.5 * h * u * (3 * mass * u - 1);
      u += h * velocity;
      if (u <= 0 || u >= 1 / (2 * mass)) return null;
      velocity += 0.5 * h * u * (3 * mass * u - 1);
    }
    const radius = 1 / u;
    if (radius >= plunge && radius < outer) {
      return { radius, angle: angle + pass * Math.PI, secondary: pass === 1 };
    }
  }
  return null;
}

// Cache a revolution for each orbital speed and interpolate instead of
// evaluating the same angular harmonics for every ray on every frame.
const samples = 512;
const perRadian = samples / (2 * Math.PI);
const laneWidth = 0.064;
const lanes = Array.from({ length: Math.ceil((outer - inner) / laneWidth) + 1 }, (_, i) => {
  const radius = inner + i * laneWidth;
  const phase = i * 2.39;
  const profile = Float32Array.from({ length: samples }, (_, j) => {
    const a = j / perRadian;
    const knots = 0.42 * Math.cos(4 * a + phase) + 0.29 * Math.cos(9 * a - 2 * phase)
      + 0.19 * Math.sin(17 * a + phase) + 0.10 * Math.sin(29 * a - phase);
    return 0.90 + 1.36 * knots + 0.73 * knots * knots;
  });
  return { speed: 0.21 * (inner / radius) ** 1.5, profile };
});

type Emission = {
  angle: number; radius: number; front: number; crest: number;
  lane: number; mix: number; light: number;
};
export type DiskCell = { x: number; y: number; rim: number; rimAngle: number; gas: Emission[] };

export function projectDisk(
  points: { x: number; y: number; seed: number }[], cx: number, cy: number, scale: number, rowHeight: number,
) {
  const cells: DiskCell[] = [];
  if (scale <= 0) return cells;
  // Resolve the narrow photon ring even on a coarse phone character grid.
  const ringWidth = Math.max(0.018, 0.64 * rowHeight / scale);
  for (const { x, y, seed } of points) {
    const dx = (x - cx) / scale, dy = (y - cy) / scale;
    const bx = dx * cos + dy * sin, by = dy * cos - dx * sin;
    const grain = 0.91 + seed * 0.18;
    let rim = 0;
    const offsetFromRing = (Math.hypot(bx, by) - 1) / ringWidth;
    const gas: Emission[] = [];
    // Average three rays where the gas recedes into the narrow horizon.
    // A single ray is sufficient for the broader features at our feet.
    const spread = by > 0.65 || by < -0.55 ? 0 : 1;
    const weight = grain / (spread * 2 + 1);
    for (let j = -spread; j <= spread; j++) {
      const offset = j * rowHeight / (3 * scale);
      const xRay = bx + offset * sin, yRay = by + offset * cos;
      const hit = diskIntersection(xRay, yRay);
      // The near surface blocks the lower rim.
      if (offsetFromRing > -2 && offsetFromRing < 22 && (!hit || hit.secondary || yRay < 0 || hit.radius < 0.96)) {
        const thin = Math.exp(-offsetFromRing * offsetFromRing);
        const haze = offsetFromRing > 0 ? Math.exp(-offsetFromRing * 0.24) : thin;
        rim += (1.04 * thin + 0.74 * haze) * (1.04 - 0.26 * bx) * weight;
      }
      if (!hit) continue;
      const impact = xRay / Math.sqrt(1 - sinShadowSquared + sinShadowSquared * (xRay * xRay + yRay * yRay));
      const { radius, angle, secondary } = hit;
      const lane = Math.max(0, radius - inner) / laneWidth;
      const front = secondary ? 0 : Math.min(1, Math.max(0, (yRay - 0.13) / 0.35));
      const stable = Math.max(inner, radius);
      // Gravitational redshift and Doppler beaming, compressed for an ASCII ramp.
      const shift = Math.sqrt(1 - 3 * mass / stable) /
        (1 + impact * cosElevation * Math.sqrt(mass / stable ** 3));
      const edge = Math.min(1, (radius - plunge) / (inner - plunge), (outer - radius) / 1.6);
      const fade = secondary ? 0.8 : 1.12 / (1 + 0.78 * Math.max(0, yRay) ** 2);
      const crest = (yRay > 0 ? 1 : 0.35) * Math.exp(-(((radius - inner) / 0.09) ** 2));
      const light = weight * edge * fade * (inner / stable) ** 1.13 * (0.63 + 0.57 * shift ** 3);
      gas.push({ angle, radius, front, lane: Math.floor(lane), mix: lane % 1, light, crest });
    }
    if (rim || gas.length) {
      const rimAngle = rim ? Math.atan2(by, bx) + 0.055 * offsetFromRing : 0;
      cells.push({ x, y, rim, rimAngle, gas });
    }
  }
  return cells;
}

// Neighboring streams shear past each other without winding into ever finer
// stripes. The foreground flows right, the lensed far side flows left.
function stream(angle: number, lane: number, time: number) {
  const { speed, profile } = lanes[lane];
  const x = (angle + time * speed) * perRadian;
  const i = Math.floor(x);
  const t = x - i;
  return (1 - t) * profile[i & (samples - 1)] + t * profile[(i + 1) & (samples - 1)];
}

// Keep the shadow fixed. Sweep bright arcs along its edge in the direction
// of the inner flow, letting the finer streaks slowly overtake the broad ones.
function rimLight(angle: number, time: number) {
  const a = angle + time * 0.62;
  const knots = 0.40 * Math.cos(3 * a) + 0.28 * Math.cos(5 * a + 1.6)
    + 0.20 * Math.sin(9 * a - 0.55 * time) + 0.12 * Math.cos(15 * a + 1.1 * time);
  return 0.86 + 1.19 * knots + 0.65 * knots * knots;
}

// Measure near-field texture in units of camera height. As the sightline
// approaches the horizon the same ripples project to progressively finer lines.
function surface(angle: number, radius: number, time: number) {
  const d = (observer - radius) / (observer * sinElevation);
  const a = (angle - Math.PI / 2) / sinElevation + time * 0.48;
  const warp = Math.sin(2.3 * a + d * 3.2) + 0.42 * Math.cos(3.8 * a - d * 6.4);
  const z = d + 0.065 * warp + 0.017 * Math.sin(7 * a - 15 * d);
  const waves = 0.49 * Math.cos(14.5 * z + 1.3 * a)
    + 0.26 * Math.sin(39 * z - 2.4 * a + warp)
    + 0.16 * Math.cos(77 * z + a * 4)
    + 0.09 * Math.cos(125 * z + a * 9);
  return 0.63 + 1.14 * waves + 1.17 * waves * waves;
}

export function diskLight(cell: DiskCell, time: number) {
  let light = cell.rim ? cell.rim * rimLight(cell.rimAngle, time) : 0;
  for (const { angle, radius, front, lane, mix, light: intensity, crest } of cell.gas) {
    const motion = (1 - mix) * stream(angle, lane, time) + mix * stream(angle, lane + 1, time);
    let glow = 0;
    if (front > 0) glow += front * (0.6 + 0.4 * motion) * surface(angle, radius, time);
    if (front < 1) {
      const strands = 1 + 0.23 * Math.cos(31 * radius + 2 * angle + 0.41 * time)
        + 0.13 * Math.cos(63 * radius - 3 * angle - 0.64 * time);
      glow += (1 - front) * strands * (0.32 + 0.68 * motion);
    }
    light += intensity * (glow + crest * (0.75 + 0.4 * motion));
  }
  return light;
}
