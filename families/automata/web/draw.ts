import type { Frame, Pointer } from '../../../runtime/api.ts';
import type { Spec } from './config.ts';
import type { Fields, Board } from './model.ts';
import { inspect, phases } from './pixels.ts';

export function stage(spec: Spec) {
  const w = spec.width,
    h = w / 2;
  const map = document.createElement('canvas');
  map.width = w;
  map.height = h;
  const surface = map.getContext('2d', { alpha: false })!;
  const image = surface.createImageData(w, h);
  let left = 0,
    top = 0,
    u = 0,
    area = 0;
  function locate(at: Pointer) {
    const x = Math.floor((at.x - left) / u),
      y = Math.floor((at.y - top) / u);
    return at.y >= 0 && at.y < area && x >= 0 && x < w && y >= 0 && y < h ? y * w + x : -1;
  }
  function draw(frame: Frame<Board, object>, f: Fields, cell: number) {
    const { w: width, h: height, ctx: g, camera: cam, state: s } = frame;
    area = height - 34;
    u = Math.min((width - 16) / w, (area - 12) / h) * cam.zoom;
    left = Math.round((width - u * w) / 2 + cam.dx * width);
    top = Math.round((area - u * h) / 2 + cam.dy * height);
    g.fillStyle = '#0b172a';
    g.fillRect(0, 0, width, height);
    g.save();
    g.beginPath();
    g.rect(0, 0, width, area);
    g.clip();
    g.imageSmoothingEnabled = spec.art?.smooth || ['waves', 'reaction', 'flock'].includes(spec.kind);
    g.drawImage(map, left, top, w * u, h * u);
    g.strokeStyle = '#283c55';
    g.strokeRect(left - 0.5, top - 0.5, w * u + 1, h * u + 1);
    if (s.lattice && u > 4) {
      g.strokeStyle = u >= 9 ? '#29416388' : '#12263d66';
      g.lineWidth = 0.75;
      g.beginPath();
      for (let x = 1; x < w; x++) {
        const v = Math.round(left + x * u) + 0.5;
        g.moveTo(v, top);
        g.lineTo(v, top + h * u);
      }
      for (let y = 1; y < h; y++) {
        const v = Math.round(top + y * u) + 0.5;
        g.moveTo(left, v);
        g.lineTo(left + w * u, v);
      }
      g.stroke();
    }
    if (spec.art?.draw) {
      g.save();
      g.translate(left, top);
      g.beginPath();
      g.rect(0, 0, u * w, u * h);
      g.clip();
      spec.art.draw(g, s, f, cell, u);
      g.restore();
    } else if (f.agents.length) {
      g.save();
      g.translate(left, top);
      g.beginPath();
      g.rect(0, 0, w * u, h * u);
      g.clip();
      const ants = spec.kind === 'ant',
        a = f.agents;
      if (!ants) {
        g.strokeStyle = '#ffcd7088';
        g.fillStyle = '#fdd27e0c';
        g.lineWidth = 1;
        for (const i of [-w, 0, w])
          for (const j of [-h, 0, h]) {
            g.beginPath();
            g.arc((a[0] + i) * u, (a[1] + j) * u, u * 10, 0, 2 * Math.PI);
            g.stroke();
            g.fill();
          }
      }
      for (let i = a.length - 4; i >= 0; i -= 4) {
        const x = (a[i] + (ants ? 0.5 : 0)) * u,
          y = (a[i + 1] + (ants ? 0.5 : 0)) * u;
        const dx = Math.abs(a[i] - a[0]),
          dy = Math.abs(a[i + 1] - a[1]);
        const close = Math.min(dx, w - dx) ** 2 + Math.min(dy, h - dy) ** 2 < 100;
        const r = ants ? Math.max(5, u * 1.05) : Math.max(i ? 2.5 : 4, u * (i ? 1 : 1.4));
        g.save();
        g.translate(x, y);
        g.rotate(Math.atan2(a[i + 3], a[i + 2]));
        g.fillStyle = ants || !i ? '#ffd27f' : close ? '#62eada' : '#90aefa';
        g.beginPath();
        g.moveTo(1.45 * r, 0);
        g.lineTo(-r, -0.65 * r);
        g.lineTo(-0.55 * r, 0);
        g.lineTo(-r, 0.65 * r);
        g.closePath();
        if (ants || !i) {
          g.strokeStyle = '#021324';
          g.lineWidth = 2.5;
          g.stroke();
        }
        g.fill();
        g.restore();
      }
      g.restore();
    }
    if (cell >= 0) {
      const row = spec.kind === 'elementary' ? Math.min(f.t, h - 1) : Math.floor(cell / w);
      const x = left + ((cell % w) + 0.5) * u,
        y = top + (row + 0.5) * u;
      const r = Math.max(5, 1.55 * u);
      g.lineWidth = 3;
      g.strokeStyle = '#071325';
      g.strokeRect(x - r, y - r, 2 * r, 2 * r);
      g.lineWidth = 1.5;
      g.strokeStyle = '#fff1ad';
      g.strokeRect(x - r, y - r, 2 * r, 2 * r);
      g.fillStyle = '#fff1ad';
      g.fillRect(x - 1.25, y - 1.25, 2.5, 2.5);
      if (spec.kind === 'flock') {
        g.beginPath();
        g.arc(x, y, 10 * u, 0, 2 * Math.PI);
        g.stroke();
      } else if (spec.kind !== 'elementary' && u < 14) {
        // Magnify a neighborhood without obscuring the site under the pointer.
        const d = width > 600 ? 19 : 12,
          side = 5 * d;
        const bx = x > width / 2 ? 16 : width - 16 - side,
          by = 16;
        g.fillStyle = '#09162b';
        g.fillRect(bx - 5, by - 5, side + 10, side + 10);
        g.imageSmoothingEnabled = false;
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) {
            const col = (cell % w) + dx,
              yy = row + dy;
            if (
              (spec.kind === 'sandpile' || spec.kind === 'waves') &&
              (col < 0 || yy < 0 || col >= w || yy >= h)
            )
              continue;
            g.drawImage(
              map,
              spec.kind === 'rewind' ? (cell % w < h ? 0 : h) + ((col + h) % h) : (col + w) % w,
              (yy + h) % h,
              1,
              1,
              bx + (dx + 2) * d,
              by + (dy + 2) * d,
              d - 1,
              d - 1,
            );
          }
        g.strokeStyle = '#86a7d6';
        g.lineWidth = 1;
        g.strokeRect(bx - 5.5, by - 5.5, side + 11, side + 11);
        g.strokeStyle = '#fff1ad';
        g.lineWidth = 2;
        g.strokeRect(bx + 2 * d - 1, by + 2 * d - 1, d + 1, d + 1);
      }
    }
    g.restore();
    g.font = '12px system-ui';
    g.textBaseline = 'middle';
    let x = 13;
    const center = height - 17;
    if (cell >= 0) {
      g.fillStyle = '#ffe2a0';
      g.fillText(inspect(spec, s, f, cell), x, center, width - 110);
    } else {
      if (spec.kind === 'cyclic') {
        g.fillStyle = '#c6d5ea';
        g.fillText('Phase', x, center);
        x += 44;
        const count = +s.states,
          swatch = Math.min(18, (width - 156) / count);
        for (let i = 0; i < count; i++) {
          const rgb = phases[Math.round((255 * i) / count)];
          g.fillStyle =
            'rgb(' + (rgb & 255) + ',' + ((rgb >> 8) & 255) + ',' + ((rgb >> 16) & 255) + ')';
          g.fillRect(x, center - 7, swatch, 14);
          if (swatch >= 14) {
            g.fillStyle = '#071325';
            g.font = 'bold 10px monospace';
            g.textAlign = 'center';
            g.fillText(String(i), x + swatch / 2, center);
          }
          x += swatch;
        }
      }
      for (const [color, label] of spec.art?.key?.(s) ?? spec.key) {
        if (s.trails === false && ['Trail', 'Ash'].includes(label)) continue;
        g.fillStyle = color;
        g.beginPath();
        g.arc(x + 4, center, 4, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#c6d5ea';
        g.fillText(label, x + 15, center);
        x += g.measureText(label).width + 33;
      }
    }
    const pending = f.t !== s.step;
    const metric = pending ? 'Seeking ' + f.t : 't = ' + f.t;
    g.fillStyle = pending ? '#ffd589' : '#70ded2';
    g.textAlign = 'right';
    g.font = '12px monospace';
    if (width > x + g.measureText(metric).width + 8) g.fillText(metric, width - 13, center);
    g.textAlign = 'left';
  }
  return {
    draw,
    locate,
    buf: new Uint32Array(image.data.buffer),
    update: () => surface.putImageData(image, 0, 0),
  };
}
