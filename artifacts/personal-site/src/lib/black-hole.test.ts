import test from "node:test";
import assert from "node:assert/strict";
import { projectDisk } from "./accretion.ts";
import { createBlackHoleRenderer, diskLayout } from "./black-hole.ts";

function scene(width: number, height: number, ratio: number, introWidth = 0, introHeight = 0) {
  const letters = new Map<string, string>();
  const marks: { x: number; y: number; seed: number; tone: string }[] = [];
  const ink = {
    fillText(letter: string, x: number, y: number) {
      assert.match(letter, /^[\x20-\x7e]$/);
      letters.set(`${x},${y}`, letter);
    },
  };
  const sheet = { getContext: () => ink };
  const context = {
    fillRect() { marks.length = 0; },
    drawImage(source: unknown, sx: number, sy: number, w: number, h: number, x: number, y: number) {
      assert.equal(source, sheet);
      const tone = `${sx + w / 2},${sy + h / 2}`;
      assert.ok(letters.has(tone));
      marks.push({ x: x + w / 2, y: y + h / 2, seed: 0.5, tone });
    },
  };
  const canvas = {
    getContext: () => context,
    ownerDocument: { createElement: () => sheet },
  } as unknown as HTMLCanvasElement;
  const renderer = createBlackHoleRenderer(canvas);
  assert.ok(renderer);
  renderer.resize(width, height, ratio, introWidth, introHeight);
  return (seconds: number, reducedMotion = false, pointer?: { x: number; y: number } | null) => {
    renderer.draw(seconds, reducedMotion, pointer);
    return marks.slice();
  };
}

test("only disk and rim characters are drawn across phone and desktop sizes", () => {
  for (const [width, height, ratio] of [[375, 510, 2], [1280, 720, 1], [990, 810, 2], [690, 280, 1]]) {
    const { wide, row, radius, cx, cy } = diskLayout(width, height, ratio);
    const introWidth = wide ? width * 0.34 : 0;
    const render = scene(width, height, ratio, introWidth, 360);
    for (const time of [0, 3]) {
      const frame = render(time);
      assert.ok(frame.length > 200);
      assert.equal(projectDisk(frame, cx, cy, radius * ratio, row).length, frame.length);
      assert.ok(frame.every(({ x, y }) => x >= 0 && x < width * ratio && y >= 0 && y < height * ratio));
      assert.ok(frame.every(({ x, y }) => x >= introWidth * ratio || y >= 360 * ratio));
      assert.ok(frame.some(({ y }) => y > height * ratio * 0.90));
      assert.ok(frame.some(({ y }) => y < cy - radius * ratio * 0.9));
    }
  }
});

test("the disk animates and reduced motion holds the opening frame", () => {
  const render = scene(390, 550, 2);
  const opening = render(0);
  assert.notDeepEqual(render(1), opening);
  assert.deepEqual(render(40, true), opening);
});

test("hover displaces nearby disk letters in CSS pixels and leaves a brief wake", () => {
  for (const ratio of [1, 2]) {
    const render = scene(390, 330, ratio);
    const { cx, cy, step, row, radius } = diskLayout(390, 330, ratio);
    const pointer = { x: cx / ratio, y: cy / ratio + 0.18 * radius };
    // The disk changes brightness continuously, but undisturbed letters stay on the grid.
    const displaced = ({ x, y }: { x: number; y: number }) =>
      (x - cx) % step !== 0 || (y - cy) % row !== 0;
    render(0);
    for (let frame = 1; frame < 5; frame++) render(frame / 30, false, pointer);
    const pressed = render(5 / 30, false, pointer);
    const moved = pressed.filter(displaced);
    assert.ok(moved.length > 1);
    assert.ok(pressed.every(({ x, y }) => Math.hypot(x / ratio - pointer.x, y / ratio - pointer.y) > 10));
    assert.ok(moved.every(({ x, y }) => Math.hypot(x / ratio - pointer.x, y / ratio - pointer.y) < 130));
    assert.ok(render(6 / 30, false, null).some(displaced));
    for (let frame = 7; frame < 51; frame++) render(frame / 30);
    assert.ok(!render(51 / 30).some(displaced));
  }
});

test("the dark shadow and reduced motion ignore the pointer", () => {
  const render = scene(960, 540, 1);
  const { cx, cy, radius } = diskLayout(960, 540, 1);
  const opening = render(0);
  const shadow = { x: cx, y: cy - radius / 2 };
  const disk = { x: cx, y: cy + radius * 0.18 };
  const idle = scene(960, 540, 1)(0.1);
  assert.deepEqual(render(0.1, false, shadow), idle);
  render(0.2, false, disk);
  assert.deepEqual(render(0.3, true, disk), opening);
  assert.deepEqual(render(0.4), scene(960, 540, 1)(0.4));
});

test("a fast sweep moves the letters between pointer samples", () => {
  const render = scene(1280, 720, 1);
  const { cx, cy, step, row } = diskLayout(1280, 720, 1);
  const y = cy + 8 * row;
  render(0, false, { x: cx - 100, y });
  const swept = render(1 / 60, false, { x: cx + 100, y });
  assert.ok(swept.some(mark => Math.abs(mark.x - cx) < step &&
    Math.abs(mark.y - y) < 30 && (mark.y - cy) % row !== 0));
});
