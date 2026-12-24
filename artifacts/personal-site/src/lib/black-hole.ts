import { diskLight, projectDisk, type DiskCell } from "./accretion.ts";

const ramp = ".,:;irsxXSW@";
const levels = 128;

// Preserve the tonal differences within hot streams as they pass the rim.
export function displayLight(light: number) {
  return light < 0.72 ? light : 0.72 + 0.58 * (1 - Math.exp(-(light - 0.72) * 2.1));
}

export function diskLayout(width: number, height: number, ratio: number) {
  // Align cells to device pixels, including on high-density phone screens.
  const wide = width > 760;
  const radius = wide ? Math.min(width * 0.28, height * 0.442) : Math.min(width * 0.416, height * 0.332);
  const cx = Math.round(width * ratio * (wide ? 0.705 : 0.51));
  const cy = Math.round(height * ratio * (wide ? 0.531 : 0.474));
  const step = Math.round(Math.max(3.8, width / (wide ? 252 : 150), height / 187) * ratio);
  const row = Math.round(step * 1.5);
  return { wide, step, row, radius, cx, cy };
}

// Rasterize each shade once per resize. Every frame is still made of ASCII
// characters, without thousands of separate text shadows to blur every tick.
function prepareGlyphs(sheet: HTMLCanvasElement, ink: CanvasRenderingContext2D, step: number) {
  const tile = step * 5 + step % 2;
  sheet.width = tile * 16;
  sheet.height = tile * 8;
  ink.font = `${step * 1.65}px Menlo, Consolas, monospace`;
  ink.textAlign = "center";
  ink.textBaseline = "middle";
  ink.shadowColor = "#ff782b";
  return Array.from({ length: levels }, (_, i) => {
    const power = i * 1.3 / (levels - 1);
    ink.fillStyle = `hsl(${11 + power * 27} 95% ${25 + power * 51}%)`;
    ink.globalAlpha = Math.min(1, power + 0.17);
    ink.shadowBlur = step * 0.69 * Math.min(1, Math.max(0, (power - 0.53) * 3.5));
    const x = (i % 16 + 0.5) * tile, y = (Math.floor(i / 16) + 0.5) * tile;
    ink.fillText(ramp[Math.floor(power * 8.8)], x, y);
    // Leave padding around the hottest characters, but avoid copying empty
    // margins for the thousands of dimmer glyphs across the foreground.
    const half = Math.ceil(step + 1.5 * ink.shadowBlur);
    return { x: x - half, y: y - half, half, size: 2 * half };
  });
}

type Pointer = { x: number; y: number };

// Keep displacement separate from the projected light rays. Each glyph samples
// its usual stream while it parts around the pointer and drifts back into line.
function createWake(cells: DiskCell[], ratio: number, step: number) {
  const radius = Math.min(36 * ratio, step * 5.4);
  const reach = 3.4 * radius;
  const shifts = new Float32Array(cells.length * 2);
  let previous: Pointer | null = null;
  let lastTime = 0, lastContact = -Infinity;

  function reset() {
    if (lastContact !== -Infinity) shifts.fill(0);
    lastContact = -Infinity;
    previous = null;
    lastTime = 0;
  }

  function update(time: number, pointer: Pointer | null) {
    const dt = time > lastTime ? time - lastTime : 1 / 60;
    lastTime = time;
    const x = (pointer?.x ?? 0) * ratio, y = (pointer?.y ?? 0) * ratio;
    // Only hit visible gas. A cursor in the shadow must not pull the rim in.
    const hit = pointer && cells.some(cell =>
      Math.abs(cell.x - x) < step * 2 && Math.abs(cell.y - y) < step * 2 &&
      diskLight(cell, time) >= 0.1);
    if (hit) lastContact = time;
    if (time - lastContact > 0.8) {
      if (lastContact !== -Infinity) reset();
      return null;
    }

    // Sweep the gap between frames so even a fast pass opens a continuous wake.
    const vx = previous ? x - previous.x : 0, vy = previous ? y - previous.y : 0;
    const length2 = vx * vx + vy * vy;
    const sweep = length2 > step * step && length2 < 64 * radius * radius;
    const curl = 0.52 + 0.12 * Math.sin(time * 3);
    const attack = 1 - Math.exp(-45 * dt), release = 1 - Math.exp(-8 * dt);
    previous = hit ? { x, y } : null;
    for (let i = 0; i < cells.length; i++) {
      const j = 2 * i;
      const ox = shifts[j], oy = shifts[j + 1];
      let dx = cells[i].x - x, dy = cells[i].y - y;
      let tx = 0, ty = 0;
      if (hit && Math.abs(dx) < reach + Math.abs(vx) && Math.abs(dy) < reach + Math.abs(vy)) {
        if (sweep) {
          const t = Math.min(1, Math.max(0, -(dx * vx + dy * vy) / length2));
          // Retain a small forward bias along the stroke's center line.
          dx += vx * t * 0.95;
          dy += vy * t * 0.95;
        }
        const d2 = dx * dx + dy * dy;
        if (d2 < reach * reach) {
          const d = Math.sqrt(d2);
          // Expand each ring by the area of the obstruction. This keeps
          // neighboring letters evenly spaced along the curved stream.
          const r = radius * (1 - d2 / (reach * reach));
          const scale = d ? Math.sqrt(d2 + r * r) / d : 1;
          const angle = curl * (1 - d / reach) ** 2;
          const cos = Math.cos(angle), sin = Math.sin(angle);
          tx = d ? scale * (dx * cos - dy * sin) - dx : r;
          ty = scale * (dy * cos + dx * sin) - dy;
        }
      }
      if (!ox && !oy && !tx && !ty) continue;
      const ease = tx * tx + ty * ty > ox * ox + oy * oy ? attack : release;
      const sx = ox + ease * (tx - ox), sy = oy + ease * (ty - oy);
      shifts[j] = Math.abs(sx) < 0.2 ? 0 : sx;
      shifts[j + 1] = Math.abs(sy) < 0.2 ? 0 : sy;
    }
    return shifts;
  }
  return { update, reset, radius };
}

export function createBlackHoleRenderer(canvas: HTMLCanvasElement) {
  const sheet = canvas.ownerDocument.createElement("canvas");
  const ink = sheet.getContext("2d");
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx || !ink) return null;
  let glyphs: ReturnType<typeof prepareGlyphs> = [];
  let cells: DiskCell[] = [];
  let wake: ReturnType<typeof createWake> | undefined;
  let textRight = 0, textBottom = 0;

  const resize = (width: number, height: number, pixelRatio: number, introWidth = 0, introHeight = 0) => {
    const ratio = Math.min(2, Math.max(1, pixelRatio));
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const { wide, step, row, radius, cx, cy } = diskLayout(width, height, ratio);
    glyphs = prepareGlyphs(sheet, ink, step);
    wake = undefined;
    textRight = wide ? introWidth * ratio : 0;
    textBottom = wide ? introHeight * ratio : 0;
    if (radius <= 0) {
      cells = [];
      return;
    }
    const points = [];
    for (let j = -Math.floor(cy / row); cy + j * row < canvas.height; j++) {
      for (let i = -Math.floor(cx / step); cx + i * step < canvas.width; i++) {
        const x = cx + i * step, y = cy + j * row;
        if (x < textRight && y < textBottom) continue;
        const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
        points.push({ x, y, seed: n - Math.floor(n) });
      }
    }
    cells = projectDisk(points, cx, cy, radius * ratio, row);
    wake = createWake(cells, ratio, step);
    // The desktop disk extends under the bio. Fade gently up to its bounds.
    for (const cell of cells) {
      const x = cell.x / ratio, y = cell.y / ratio;
      const border = Math.hypot(Math.max(0, x - introWidth), Math.max(0, y - introHeight));
      const mask = wide
        ? Math.min(1, border / (width * 0.20)) * Math.min(1, 0.27 + x / (width * 0.77))
        : Math.min(1, y / (height * 0.18));
      cell.rim *= mask;
      for (const hit of cell.gas) hit.light *= mask;
    }
  };

  const draw = (seconds: number, reducedMotion: boolean, pointer: Pointer | null = null) => {
    const time = reducedMotion ? 0 : seconds;
    if (reducedMotion) wake?.reset();
    const shifts = reducedMotion ? null : wake?.update(time, pointer);
    ctx.fillStyle = "#080909";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      let light = diskLight(cell, time);
      if (light < 0.1) continue;
      let px = cell.x, py = cell.y;
      if (shifts && wake) {
        const dx = shifts[2 * i], dy = shifts[2 * i + 1];
        if (dx || dy) {
          px += Math.round(dx);
          py += Math.round(dy);
          if (px < textRight && py < textBottom) continue;
          const pressure = (dx * dx + dy * dy) / (wake.radius * wake.radius);
          light += (0.42 + 0.8 * light) * pressure;
        }
      }
      const index = Math.round(displayLight(light) * (levels - 1) / 1.3);
      const { x, y, half, size } = glyphs[index];
      ctx.drawImage(sheet, x, y, size, size, px - half, py - half, size, size);
    }
  };
  return { resize, draw };
}
