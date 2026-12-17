import type { Surface } from '../../../../rendering/chart.ts';
import type { Bounds } from '../../../../rendering/projection.ts';
import type { Problem, Run, Step } from './model.ts';

export type Puzzle = Problem & {
  metric: string;
  move: (run: Run, k: Step) => string;
  caption: (run: Run, k: Step) => string;
  draw: (frame: Surface, area: Bounds, run: Run, k: Step) => void;
  extra?: (run: Run, k: Step) => [string, string];
};

// The same zoom, pan and clip convention applies to every puzzle.
export function fit({ camera }: Surface, b: Bounds, w: number, h: number) {
  const scale = Math.min(b.w / w, b.h / h) * camera.zoom;
  const x = b.x + b.w * (0.5 + camera.dx);
  const y = b.y + b.h * (0.5 + camera.dy);
  return { x, y, scale, left: x - (w * scale) / 2, top: y - (h * scale) / 2 };
}
