export function pondLayout(width: number, height: number) {
  const compact = width < 700;
  return {
    compact,
    x: width * (compact ? 0.50 : 0.675),
    y: height * (compact ? 0.263 : 0.482),
    radiusX: width * (compact ? 0.393 : 0.264),
    radiusY: height * (compact ? 0.149 : 0.289),
  };
}

export type PondLayout = ReturnType<typeof pondLayout>;

export function pondPoint(pond: PondLayout, u: number, v: number) {
  return { x: pond.x + u * pond.radiusX, y: pond.y + v * pond.radiusY };
}

/** Radial distance from the shoreline in pond units, positive in the water. */
export function pondDepth(pond: PondLayout, x: number, y: number) {
  const u = (x - pond.x) / pond.radiusX;
  const v = (y - pond.y) / pond.radiusY;
  if (Math.abs(u) > 1.35 || Math.abs(v) > 1.35) return -1;
  const angle = Math.atan2(v, u);
  const bank = 1 + 0.073 * Math.cos(angle + 0.45) - 0.079 * Math.cos(2 * angle - 0.4)
    + 0.096 * Math.sin(3 * angle + 0.2) + 0.029 * Math.sin(7 * angle - 0.8);
  return bank - Math.hypot(u, v);
}
