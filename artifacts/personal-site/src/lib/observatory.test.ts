import test from "node:test";
import assert from "node:assert/strict";
import { createObservatoryRenderer, grassWind, lakeCenter, observatoryFrame, observatoryHill, observatoryProgress, valleyLakeDepth } from "./observatory.ts";

test("sticky travel uses actual viewport dimensions and clamps overscroll", () => {
  assert.equal(observatoryProgress(100, 1680, 800), 0);
  assert.equal(observatoryProgress(-440, 1680, 800), 0.5);
  assert.equal(observatoryProgress(-880, 1680, 800), 1);
  assert.equal(observatoryProgress(-2000, 1680, 800), 1);
  assert.equal(observatoryProgress(-10, 800, 800), 0);
});
test("opening and hilltop have distinct, complete states", () => {
  const opening = observatoryFrame(0), hilltop = observatoryFrame(1);
  assert.equal(opening.titleOpacity, 1); assert.equal(opening.landscape, 0);
  assert.equal(hilltop.titleOpacity, 0); assert.equal(hilltop.pullback, 1);
  assert.equal(hilltop.landscape, 1);
});
test("the whole pullback is continuous and monotonic", () => {
  let previous = observatoryFrame(0);
  for (let step = 1; step <= 1000; step++) {
    const next = observatoryFrame(step / 1000);
    assert.ok(next.pullback >= previous.pullback);
    assert.ok(next.landscape >= previous.landscape);
    assert.ok(next.titleOpacity <= previous.titleOpacity);
    assert.ok(next.pullback - previous.pullback < 0.003);
    previous = next;
  }
});
test("the wide view stays in place as the sticky stage scrolls out with its section", () => {
  const stageHeight = 800, stickyTravel = 1100, navHeight = 72;
  for (const scrolledPast of [0, 100, 400, 800]) {
    const stageTop = navHeight - scrolledPast;
    const sectionTop = stageTop - stickyTravel;
    const progress = observatoryProgress(sectionTop - stageTop, stickyTravel + stageHeight, stageHeight);
    assert.deepEqual(observatoryFrame(progress), observatoryFrame(1));
  }
});
test("reduced motion shows the landscape and name without a scroll animation", () => {
  const still = observatoryFrame(0, true);
  assert.equal(still.pullback, 1); assert.equal(still.landscape, 1);
  assert.equal(still.titleOpacity, 1);
  assert.deepEqual(observatoryFrame(1, true), still);
});
function openingRenderer() {
  const glyphs: [string, number, number, string, number, number, string][] = [];
  const ctx = {
    fillStyle: "", globalAlpha: 1, shadowBlur: 0, shadowColor: "",
    setTransform() {},
    fillRect() {},
    createRadialGradient() { assert.fail("The opening is ASCII only"); },
    drawImage() { assert.fail("Star light should come from glyphs only"); },
    fillText(glyph: string, x: number, y: number) {
      glyphs.push([glyph, x, y, this.fillStyle, this.globalAlpha, this.shadowBlur, this.shadowColor]);
    },
  };
  const canvas = {
    getContext: () => ctx,
    ownerDocument: { createElement: () => ({ getContext: () => ctx }) },
  } as unknown as HTMLCanvasElement;
  const renderer = createObservatoryRenderer(canvas, { openingOnly: true });
  assert.ok(renderer);
  return { renderer, glyphs };
}
test("the standalone black hole and stars freeze on the opening frame with reduced motion", () => {
  const { renderer, glyphs } = openingRenderer();
  renderer.resize(390, 844, 1);
  renderer.draw(0, 0);
  const opening = glyphs.splice(0);
  assert.ok(opening.length > 200);
  renderer.draw(1, 40, true);
  assert.deepEqual(glyphs, opening);
});
test("stars use only ASCII and the disk's orange character shading", () => {
  const { renderer, glyphs } = openingRenderer();
  renderer.resize(1280, 720, 2, { left: 435, top: 0, introBottom: 350 });
  renderer.draw(0, 0);
  // The sky and disk share characters. Sample the left margin and inner disk separately.
  const stars = glyphs.filter(([, x]) => x < 435);
  const disk = glyphs.filter(([, x, y]) => Math.hypot(x - 857.5, y - 360) < 200);
  const colors = new Set(disk.filter(g => g[5] > 0).map(g => g[3]));
  assert.ok(stars.length > 20);
  assert.ok(glyphs.every(([glyph]) => /^[\x20-\x7e]$/.test(glyph)));
  assert.ok(stars.every(g => g[6] === disk[0][6]));
  assert.ok(stars.some(g => g[5] === 3 && colors.has(g[3])));
});
test("stars cycle through letters in place and brighten independently", () => {
  const { renderer, glyphs } = openingRenderer();
  renderer.resize(1280, 720, 1, { left: 435, top: 0, introBottom: 350 });
  const frames = Array.from({ length: 14 }, (_, time) => {
    renderer.draw(0, time);
    const sky = glyphs.splice(0).filter(([, x]) => x < 435);
    return new Map(sky.map(([glyph, x, y, , alpha, blur]) => [`${x},${y}`, { glyph, alpha, blur }]));
  });
  const fixed = [...frames[0].keys()].filter(key => frames.every(frame => frame.has(key)));
  const tracks = fixed.map(key => frames.map(frame => frame.get(key)!));
  assert.ok(tracks.length > 20);
  const cycling = tracks.filter(track => {
    const letters = track.map(g => g.glyph).filter(c => /[a-z]/i.test(c));
    return new Set(letters).size >= 3;
  });
  assert.ok(cycling.length >= 3);
  assert.ok(tracks.some(t => t[2].alpha - t[0].alpha > 0.12 && t[2].blur > t[0].blur));
  assert.ok(tracks.some(t => t[2].alpha - t[0].alpha < -0.12 && t[2].blur < t[0].blur));
});
test("stars frame the intro and the black hole on desktop and mobile", () => {
  const { renderer, glyphs } = openingRenderer();
  for (const [width, height, left, top, introBottom] of [[1280, 720, 435, 0, 350], [390, 844, 0, 300, 300]]) {
    glyphs.length = 0;
    renderer.resize(width, height, 2, { left, top, introBottom });
    renderer.draw(0, 0);
    const cx = (width + left) / 2, cy = (height + top) / 2;
    const radius = Math.min((width - left) * 0.175, (height - top) * 0.223);
    // Only stars reach past the faintest part of the lower arc.
    assert.ok(glyphs.some(([, , y, , alpha]) => y > cy + radius * 2.1 && alpha > 0.2));
    for (const [, x, y] of glyphs) {
      assert.ok(y < 28 || x < width * 0.06 || x >= (left || width) || y > introBottom);
    }
    const ring = glyphs.filter(([, x, y]) => Math.hypot(x - cx, y - cy) < radius * 1.2);
    assert.ok(ring.length > 0 && ring.every(([, x, y]) => x >= left && y >= top));
  }
});
test("grass has calm intervals and a gust travels across the hill", () => {
  for (const x of [0, 0.25, 0.5, 0.75, 1]) assert.equal(grassWind(0, x), 0);
  assert.ok(grassWind(10.5, 0) > 0.6);
  assert.equal(grassWind(10.5, 1), 0);
  assert.ok(grassWind(16, 1) > 0.6);
  for (const x of [0, 0.5, 1]) assert.equal(grassWind(25, x), 0);
  for (let t = 0; t < 56; t += 0.25) assert.ok(grassWind(t, 0.5) >= 0 && grassWind(t, 0.5) <= 1);
});
test("the foreground frames the lake on the left and rises to meet the telescope", () => {
  assert.ok(valleyLakeDepth(0.28, 0.797) > 0.9);
  assert.ok(valleyLakeDepth(0.47, 0.797) > 0);
  assert.ok(valleyLakeDepth(0.77, 0.797) < 0);
  assert.ok(valleyLakeDepth(0.28, 0.5) < 0);
  assert.ok(observatoryHill(lakeCenter.x) > lakeCenter.y + 0.067);
  assert.ok(observatoryHill(0.77) < 0.74);
  assert.ok(observatoryHill(0.77) < observatoryHill(1));
});
