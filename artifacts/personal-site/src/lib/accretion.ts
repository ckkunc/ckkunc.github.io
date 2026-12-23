// Distances are in shadow radii. For a Schwarzschild black hole the critical
// impact parameter is sqrt(27) M, and stable circular orbits start at 6 M.
const mass = 1 / Math.sqrt(27);
const inner = 6 * mass;
const outer = 2.75;
const elevation = 0.159;
const cosElevation = Math.cos(elevation), sinElevation = Math.sin(elevation);
export const diskRoll = -0.27;
const cos = Math.cos(diskRoll), sin = Math.sin(diskRoll);

type Ray = { radius: number; angle: number; secondary: boolean };

/** Trace a ray back to the disk or its underside. Only runs on resize. */
export function diskIntersection(x: number, y: number): Ray | null {
  const b = Math.hypot(x, y);
  if (b < 0.001 || b > outer + 0.3) return null;
  const angle = Math.atan2(y / sinElevation, x);
  const crossing = Math.acos(Math.sin(angle) * cosElevation);
  // Inverse radius u obeys u'' + u = 3 M u². Integrate in the ray's
  // orbital plane, landing exactly at each crossing of the gas plane.
  let u = 0, velocity = 1 / b;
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
    if (radius >= inner && radius < outer) {
      return { radius, angle: angle + pass * Math.PI, secondary: pass === 1 };
    }
  }
  return null;
}

const laneWidth = 0.21;
const lanes = Array.from({ length: Math.ceil((outer - inner) / laneWidth) + 1 }, (_, i) => {
  const radius = inner + i * laneWidth;
  return { speed: 0.54 * (inner / radius) ** 1.5, phase: i * 2.39 };
});

type Emission = { angle: number; radius: number; lane: number; mix: number; light: number };
export type DiskCell = { x: number; y: number; rim: number; rimAngle: number; gas: Emission[] };

export function projectDisk(
  points: { x: number; y: number; seed: number }[], cx: number, cy: number, scale: number, rowHeight: number,
) {
  const cells: DiskCell[] = [];
  // Resolve the narrow photon ring even on a coarse phone character grid.
  const ringWidth = Math.max(0.055, 0.72 * rowHeight / scale);
  for (const { x, y, seed } of points) {
    const dx = (x - cx) / scale, dy = (y - cy) / scale;
    const bx = dx * cos + dy * sin, by = dy * cos - dx * sin;
    if (Math.abs(bx) > outer + 0.3 || Math.abs(by) > 2.05) continue;
    const distance = Math.hypot(bx, by);
    const grain = 0.87 + seed * 0.26;
    const offsetFromRing = (distance - 1) / ringWidth;
    const rim = Math.abs(offsetFromRing) < 2.2
      ? Math.exp(-offsetFromRing * offsetFromRing) * (1.08 - 0.20 * bx) * grain : 0;
    const gas: Emission[] = [];
    // Vertical sub-samples keep the front ribbon continuous between text rows.
    for (let j = -1; j <= 1; j++) {
      const offset = j * rowHeight / (3 * scale);
      const impact = bx + offset * sin;
      const hit = diskIntersection(impact, by + offset * cos);
      if (!hit) continue;
      const { radius, angle, secondary } = hit;
      const lane = (radius - inner) / laneWidth;
      // Gravitational redshift and Doppler beaming, compressed for an ASCII ramp.
      const shift = Math.sqrt(1 - 3 * mass / radius) /
        (1 + impact * cosElevation * Math.sqrt(mass / radius ** 3));
      const taper = Math.min(1, (radius - inner) / 0.075, (outer - radius) / 0.6);
      // Lift the foreshortened foreground so the moving streaks remain legible.
      const exposure = secondary ? 1.02 : 1 + 0.64 * Math.max(0, Math.sin(angle));
      const light = grain * taper * (inner / radius) ** 1.5 * (0.69 + 0.51 * shift ** 3) * exposure / 3;
      gas.push({ angle, radius, lane: Math.floor(lane), mix: lane % 1, light });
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
  const { speed, phase } = lanes[lane];
  const a = angle + time * speed;
  const knots = 0.42 * Math.cos(4 * a + phase) + 0.29 * Math.cos(9 * a - 2 * phase)
    + 0.19 * Math.sin(17 * a + phase) + 0.10 * Math.sin(29 * a - phase);
  return 0.98 + 1.24 * knots + 0.70 * knots * knots;
}

// Keep the shadow fixed. Sweep bright arcs along its edge in the direction
// of the inner flow, letting the finer streaks slowly overtake the broad ones.
function rimLight(angle: number, time: number) {
  const a = angle + time * 0.62;
  const knots = 0.40 * Math.cos(3 * a) + 0.28 * Math.cos(5 * a + 1.6)
    + 0.20 * Math.sin(9 * a - 0.55 * time) + 0.12 * Math.cos(15 * a + 1.1 * time);
  return 0.97 + 1.10 * knots + 0.66 * knots * knots;
}

export function diskLight(cell: DiskCell, time: number) {
  let light = cell.rim ? cell.rim * rimLight(cell.rimAngle, time) : 0;
  for (const { angle, radius, lane, mix, light: intensity } of cell.gas) {
    // Thin spiral filaments drift through the orbiting gas. Evaluate them at
    // each ray crossing so they continue through the warped back of the disk.
    const strands = 1 + 0.26 * Math.cos(26 * radius + 2 * angle + 0.56 * time)
      + 0.14 * Math.cos(44 * radius - 3 * angle - 1.12 * time);
    light += intensity * strands * ((1 - mix) * stream(angle, lane, time) + mix * stream(angle, lane + 1, time));
  }
  return light;
}
