import test from "node:test";
import assert from "node:assert/strict";
import { diskIntersection, diskLight, diskRoll, projectDisk } from "./accretion.ts";

test("rays see a dark center, the front and rear disk, and a lensed underside", () => {
  assert.equal(diskIntersection(0, 0), null);
  assert.equal(diskIntersection(0.4, -0.3), null);
  const front = diskIntersection(0, 0.25);
  const rear = diskIntersection(0, -1.5);
  const underside = diskIntersection(0, 1.4);
  assert.ok(front && !front.secondary && Math.sin(front.angle) > 0);
  assert.ok(rear && !rear.secondary && Math.sin(rear.angle) < 0);
  assert.ok(underside?.secondary);
});

const point = (x: number, y: number) => ({
  x: x * Math.cos(diskRoll) - y * Math.sin(diskRoll),
  y: x * Math.sin(diskRoll) + y * Math.cos(diskRoll),
  seed: 0.5,
});

test("the approaching side is brighter for symmetric rays", () => {
  const [left, right] = projectDisk([point(-1.6, 0), point(1.6, 0)], 0, 0, 1, 0.04);
  const total = (cell: typeof left) => cell.gas.reduce((sum, hit) => sum + hit.light, 0);
  assert.ok(total(left) > total(right) && total(right) > 0);
});

// Track texture across a scanline. A flicker or rigid wobble can't satisfy
// both the direction reversal and the radial change in speed.
function apparentShift(y: number) {
  const points = Array.from({ length: 51 }, (_, i) => point((i - 25) * 0.02, y));
  const cells = projectDisk(points, 0, 0, 1, 0.04);
  assert.equal(cells.length, points.length);
  const frames = Array.from({ length: 16 }, (_, i) => cells.map(cell => diskLight(cell, i / 4)));
  const errors = Array.from({ length: 17 }, (_, i) => {
    const shift = i - 8;
    let error = 0;
    for (let t = 1; t < frames.length; t++) {
      for (let x = 8; x < cells.length - 8; x++) {
        error += Math.abs(frames[t - 1][x] - frames[t][x + shift]);
      }
    }
    return error;
  });
  return errors.indexOf(Math.min(...errors)) - 8;
}

test("the inner disk flows faster and the far side moves the opposite way", () => {
  const inner = apparentShift(0.25), outer = apparentShift(0.38);
  assert.ok(inner > outer && outer > 0);
  assert.ok(apparentShift(-1.5) < 0);
});
