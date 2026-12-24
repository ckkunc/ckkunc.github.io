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
  return (seconds: number, reducedMotion = false) => {
    renderer.draw(seconds, reducedMotion);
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
