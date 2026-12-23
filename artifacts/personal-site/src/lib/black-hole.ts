import { diskLight, projectDisk, type DiskCell } from "./accretion.ts";

const ramp = ".,:;irsxXSW@";
const levels = 128;

// Preserve the tonal differences within hot streams as they pass the rim.
export function displayLight(light: number) {
  return light < 0.72 ? light : 0.72 + 0.58 * (1 - Math.exp(-(light - 0.72) * 2.1));
}

export function diskLayout(width: number, height: number, ratio: number) {
  // Align cells to device pixels, including on high-density phone screens.
  const radius = Math.min(width * 0.17, height * 0.23);
  const step = Math.round(Math.max(3.8, radius / 31.6) * ratio);
  const row = Math.round(step * 1.55);
  return { step, row, radius };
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
  for (let i = 0; i < levels; i++) {
    const power = i * 1.3 / (levels - 1);
    ink.fillStyle = `hsl(${11 + power * 27} 95% ${25 + power * 51}%)`;
    ink.globalAlpha = Math.min(1, power + 0.17);
    ink.shadowBlur = step * 0.63 * Math.min(1, Math.max(0, (power - 0.53) * 3.5));
    ink.fillText(ramp[Math.floor(power * 8.8)], (i % 16 + 0.5) * tile, (Math.floor(i / 16) + 0.5) * tile);
  }
  return tile;
}

export function createBlackHoleRenderer(canvas: HTMLCanvasElement) {
  const sheet = canvas.ownerDocument.createElement("canvas");
  const ink = sheet.getContext("2d");
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx || !ink) return null;
  let tile = 0;
  let cells: DiskCell[] = [];

  const resize = (width: number, height: number, pixelRatio: number) => {
    const ratio = Math.min(2, Math.max(1, pixelRatio));
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const { step, row, radius } = diskLayout(width, height, ratio);
    tile = prepareGlyphs(sheet, ink, step);
    const cx = Math.round(canvas.width / 2), cy = Math.round(canvas.height / 2);
    const points = [];
    // Center the grid on the shadow so a resize never shifts it by half a row.
    const columns = Math.floor(Math.min(cx, radius * ratio * 3.1) / step);
    const rows = Math.floor(Math.min(cy, radius * ratio * 2.2) / row);
    for (let j = -rows; j <= rows; j++) {
      for (let i = -columns; i <= columns; i++) {
        const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
        points.push({ x: cx + i * step, y: cy + j * row, seed: n - Math.floor(n) });
      }
    }
    cells = projectDisk(points, cx, cy, radius * ratio, row);
  };

  const draw = (seconds: number, reducedMotion: boolean) => {
    const time = reducedMotion ? 0 : seconds;
    ctx.fillStyle = "#080909";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const cell of cells) {
      const light = diskLight(cell, time);
      if (light < 0.1) continue;
      const index = Math.round(displayLight(light) * (levels - 1) / 1.3);
      ctx.drawImage(sheet, index % 16 * tile, Math.floor(index / 16) * tile, tile, tile,
        cell.x - tile / 2, cell.y - tile / 2, tile, tile);
    }
  };
  return { resize, draw };
}
