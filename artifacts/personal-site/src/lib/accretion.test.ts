import test from "node:test";
import assert from "node:assert/strict";
import { displayLight } from "./black-hole.ts";
import { diskIntersection, diskLight, diskRoll, projectDisk } from "./accretion.ts";

test("the nearby disk fills the foreground and hides the lower rim", () => {
  assert.equal(diskIntersection(0, 0), null);
  assert.equal(diskIntersection(0.4, -0.3), null);
  const front = diskIntersection(0, 0.25);
  const rear = diskIntersection(0, -1.5);
  const foreground = diskIntersection(0, 1.4);
  assert.ok(front && !front.secondary && Math.sin(front.angle) > 0);
  assert.ok(rear && !rear.secondary && Math.sin(rear.angle) < 0);
  assert.ok(foreground && !foreground.secondary && foreground.radius > front.radius);
  const [top, bottom] = projectDisk([point(0, -1), point(0, 1)], 0, 0, 1, 0.025);
  assert.ok(top.rim > 0 && bottom.rim === 0 && bottom.gas.length > 0);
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

// Track the apparent motion across the frame, measured in character steps.
// At grazing incidence, nearby features move farther than distant ones.
function apparentShift(y: number) {
  const points = Array.from({ length: 51 }, (_, i) => point((i - 25) * 0.02, y));
  const cells = projectDisk(points, 0, 0, 1, 0.04);
  assert.equal(cells.length, points.length);
  const frames = Array.from({ length: 16 }, (_, i) => cells.map(cell => diskLight(cell, i * 0.15)));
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

test("the foreground streams past faster than the distant surface", () => {
  const near = apparentShift(1.2), distant = apparentShift(0.45);
  assert.ok(near > distant && distant > 0);
});

test("bright arcs travel around the rim after compressing bright highlights", () => {
  // Only the upper arc is visible from the surface.
  const points = Array.from({ length: 65 }, (_, i) => {
    const angle = Math.PI + Math.PI * i / 64;
    return point(Math.cos(angle), Math.sin(angle));
  });
  const cells = projectDisk(points, 0, 0, 1, 0.024);
  assert.equal(cells.length, points.length);
  const frame = (t: number) => cells.map(c => displayLight(diskLight(c, t)));
  let stillError = 0, movingError = 0;
  let previous = frame(0);
  for (let i = 1; i <= 40; i++) {
    const next = frame(i / 4);
    // In a quarter second the highlights move about three samples counterclockwise.
    for (let j = 3; j < cells.length - 3; j++) {
      stillError += Math.abs(next[j] - previous[j]);
      movingError += Math.abs(next[j] - previous[j + 3]);
    }
    previous = next;
  }
  assert.ok(stillError / (40 * (cells.length - 6)) > 0.10);
  assert.ok(movingError < stillError * 0.5);
});
