import test from "node:test";
import assert from "node:assert/strict";
import { createKoiSchool, koiHeadingView, sampleKoi } from "./koi.ts";
import { koiWidth } from "./koi-art.ts";
import { rippleAt } from "./pond.ts";

test("ripples spread out and disappear without leaving a bright stationary ring", () => {
  assert.equal(rippleAt(0.1, -1), 0);
  assert.equal(rippleAt(0.1, 10), 0);
  assert.equal(rippleAt(0.018, 0), 0);
  assert.ok(rippleAt(0.018 + 4 * 0.037, 4) > 0.9);
  assert.ok(rippleAt(0.018 + 4 * 0.037, 7) < 0.01);
});
test("koi have full shoulders and tapered tail stocks", () => {
  assert.equal(koiWidth(-0.1), 0); assert.equal(koiWidth(1.1), 0);
  assert.ok(koiWidth(0.3) > koiWidth(0.05));
  assert.ok(koiWidth(0.3) > koiWidth(0.8) * 2);
  assert.ok(koiWidth(1) > 0 && koiWidth(1) < 0.2);
});
test("the guide routes close while swimmers vary their position and depth each lap", () => {
  const desktop = createKoiSchool(1440, 828);
  assert.equal(desktop.length, 3);
  for (const koi of desktop) {
    assert.deepEqual(koi.path.at(koi.path.length), koi.path.at(0));
    const start = sampleKoi(koi, 0);
    const end = sampleKoi(koi, koi.period);
    assert.ok(Math.hypot(end.x - start.x, end.y - start.y) > koi.length * 0.01);
    let previous = start;
    let deepest = start.surface, shallowest = start.surface;
    const averageSpeed = koi.path.length / koi.period;
    for (let frame = 1; frame <= koi.period * 60; frame++) {
      const next = sampleKoi(koi, frame / 30);
      const dx = next.x - previous.x, dy = next.y - previous.y;
      const speed = Math.hypot(dx, dy) * 30;
      assert.ok(speed > averageSpeed * 0.45 && speed < averageSpeed * 1.6);
      assert.ok(dx * Math.cos(previous.angle) + dy * Math.sin(previous.angle) > 0);
      assert.ok(Math.cos(next.angle - previous.angle) > 0.998);
      assert.ok(Math.abs(next.roll - previous.roll) < 0.06);
      deepest = Math.min(deepest, next.surface);
      shallowest = Math.max(shallowest, next.surface);
      previous = next;
    }
    assert.ok(deepest > 0 && shallowest < 1);
    assert.ok(shallowest - deepest > 0.55);
  }
});

test("the phone routes keep both koi in the open water above the copy", () => {
  const mobile = createKoiSchool(390, 780);
  assert.equal(mobile.length, 2);
  for (const koi of mobile) {
    for (let t = 0; t <= 2 * koi.period; t += 0.1) {
      const position = sampleKoi(koi, t);
      assert.ok(position.x > 390 * 0.13 && position.x < 390 * 0.87);
      assert.ok(position.y > 780 * 0.10 && position.y < 780 * 0.45);
    }
  }
});

test("all eight heading drawings are distinct and blend through the compass seam", () => {
  const angles = Array.from({ length: 8 }, (_, i) => i * Math.PI / 4);
  const drawings = angles.map(koiHeadingView);
  assert.equal(new Set(drawings.map(view => JSON.stringify(view))).size, 8);
  for (const angle of angles) {
    const left = koiHeadingView(angle - 1e-5);
    const right = koiHeadingView(angle + 1e-5);
    assert.ok(Math.abs(left.bank - right.bank) < 1e-8);
    assert.ok(Math.abs(left.fins - right.fins) < 1e-8);
  }
  const midway = koiHeadingView(Math.PI / 8);
  assert.ok(midway.length < drawings[0].length && midway.length > drawings[1].length);
});
