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

export function createBlackHoleRenderer(canvas: HTMLCanvasElement) {
  const sheet = canvas.ownerDocument.createElement("canvas");
  const ink = sheet.getContext("2d");
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx || !ink) return null;
  let glyphs: ReturnType<typeof prepareGlyphs> = [];
  let cells: DiskCell[] = [];

  const resize = (width: number, height: number, pixelRatio: number, introWidth = 0, introHeight = 0) => {
    const ratio = Math.min(2, Math.max(1, pixelRatio));
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const { wide, step, row, radius, cx, cy } = diskLayout(width, height, ratio);
    glyphs = prepareGlyphs(sheet, ink, step);
    if (radius <= 0) {
      cells = [];
      return;
    }
    const points = [];
    for (let j = -Math.floor(cy / row); cy + j * row < canvas.height; j++) {
      for (let i = -Math.floor(cx / step); cx + i * step < canvas.width; i++) {
        const x = cx + i * step, y = cy + j * row;
        if (wide && x < introWidth * ratio && y < introHeight * ratio) continue;
        const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
        points.push({ x, y, seed: n - Math.floor(n) });
      }
    }
    cells = projectDisk(points, cx, cy, radius * ratio, row);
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

  const draw = (seconds: number, reducedMotion: boolean) => {
    const time = reducedMotion ? 0 : seconds;
    ctx.fillStyle = "#080909";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const cell of cells) {
      const light = diskLight(cell, time);
      if (light < 0.1) continue;
      const index = Math.round(displayLight(light) * (levels - 1) / 1.3);
      const { x, y, half, size } = glyphs[index];
      ctx.drawImage(sheet, x, y, size, size, cell.x - half, cell.y - half, size, size);
    }
  };
  return { resize, draw };
}
