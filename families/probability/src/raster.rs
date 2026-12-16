//! Opaque software framebuffer for browsers without accelerated graphics.
//! Operations use physical pixels. No per-sample allocations or JS calls.
use crate::BASE;
use std::cell::RefCell;

const BACKGROUND: u32 = rgba(13, 26, 47);
const POINT: u32 = rgba(79, 214, 255);
const SURFACE: u32 = rgba(15, 33, 59);

const fn rgba(r: u8, g: u8, b: u8) -> u32 {
    u32::from_le_bytes([r, g, b, 255])
}

// Blend red and blue together, using the spare byte for the fractional part.
#[inline]
fn mix(a: u32, b: u32, weight: u32) -> u32 {
    let channel = |mask: u32| (((a & mask) * (256 - weight) + (b & mask) * weight) >> 8) & mask;
    0xff00_0000u32 | channel(0xff00ff) | channel(0x00ff00)
}

#[derive(Default)]
struct Raster {
    pixels: Vec<u32>,
    skyline: Vec<i32>,
    colors: Vec<u32>,
    glow: Vec<u32>,
    heights: Vec<f32>,
}

thread_local! {
    static RASTER: RefCell<Raster> = RefCell::new(Raster::default());
}

struct Frame {
    w: usize,
    h: usize,
    cx: f32,
    cy: f32,
    x: [f32; 2],
    y: [f32; 2],
    peak: f32,
    dpr: f32,
}

impl Frame {
    // Factor the projected ellipse into horizontal slices. At fixed depth v
    // the projected position is (cx + skew*v + width*u, cy - depth*v).
    fn slices(&self) -> (f32, f32, f32) {
        let [xx, xy] = self.x;
        let [yx, yy] = self.y;
        let depth = (xy * xy + yy * yy).sqrt();
        let skew = -(xx * xy + yx * yy) / depth;
        let width = (xx * yy - yx * xy).abs() / depth;
        (depth, skew, width)
    }
}

impl Raster {
    // Sample a radial color ramp in squared distance, skipping empty margins.
    fn background(&mut self, f: &Frame, points: bool) {
        let (depth, skew, width) = f.slices();
        let ramp = &mut self.glow;
        ramp.resize(1024, 0);
        let center = if points {
            rgba(13, 87, 119)
        } else {
            rgba(12, 141, 170)
        };
        let middle = rgba(19, 55, 95);
        for (i, color) in ramp.iter_mut().enumerate() {
            let d = (i as f32 / 1023.).sqrt();
            *color = if d < 0.55 {
                mix(center, middle, (d * (256. / 0.55)) as u32)
            } else {
                mix(middle, BACKGROUND, ((d - 0.55) * (256. / 0.45)) as u32)
            };
        }
        self.pixels.resize(f.w * f.h, BACKGROUND);
        self.pixels.fill(BACKGROUND);
        let rx = 3.8 * width;
        let ry = 3.8 * depth;
        let top = ((f.cy - ry) as usize).min(f.h);
        let bottom = ((f.cy + ry + 1.) as usize).min(f.h);
        for py in top..bottom {
            let v = (f.cy - py as f32 - 0.5) / ry;
            let mid = f.cx + (3.8 * skew) * v;
            let span = rx * (1. - v * v).max(0.).sqrt();
            let left = ((mid - span + 0.5) as usize).min(f.w);
            let right = ((mid + span + 0.5) as usize).min(f.w);
            let row = &mut self.pixels[py * f.w + left..py * f.w + right];
            // Fixed-point coordinates avoid float-to-index conversions in
            // the inner loop. Keep extra precision for stepping across a row.
            let scale = (1 << 26) as f32 / rx;
            let step = scale.round() as i32;
            let mut pos = ((left as f32 + 0.5 - mid) * scale) as i32;
            let vertical = (1024. * v * v) as usize;
            for pixel in row {
                let u = pos >> 11;
                let horizontal = (u * u) as usize >> 20;
                *pixel = ramp[(vertical + horizontal).min(1023)];
                pos = pos.wrapping_add(step);
            }
        }
    }

    // Front-to-back hidden-line drawing. A column's exposed area is painted
    // only once, even if many of the Gaussian curves overlap there.
    fn surface(&mut self, f: &Frame) {
        let (depth, skew, width) = f.slices();
        let rows = ((depth / f.dpr * 1.3).round() as i32).clamp(18, 40);
        self.skyline.resize(f.w, 0);
        self.skyline.fill(f.h as i32);
        if self.heights.is_empty() {
            self.heights
                .extend((0..=4096).map(|i| (-0.5 * i as f32 * (3.25 * 3.25 / 4096.)).exp()));
        }
        let colors = &mut self.colors;
        colors.resize(f.h, 0);
        let ramp = [
            rgba(255, 220, 128),
            rgba(99, 224, 205),
            rgba(58, 158, 231),
            rgba(85, 109, 233),
        ];
        for (y, color) in colors.iter_mut().enumerate() {
            let t = ((y as f32 - f.cy + f.peak) / (f.peak + 2. * depth)).clamp(0., 1.);
            let (i, p) = if t < 0.28 {
                (0, t / 0.28)
            } else if t < 0.6 {
                (1, (t - 0.28) / 0.32)
            } else {
                (2, (t - 0.6) / 0.4)
            };
            *color = mix(ramp[i], ramp[i + 1], (p * 256.) as u32);
        }
        for i in -rows..=rows {
            let v = i as f32 * 3.2 / rows as f32;
            let center = f.cx + skew * v;
            let base = f.cy - depth * v;
            let half = (3.25 * 3.25 - v * v).sqrt() * width;
            let start = ((center - half) as usize).min(f.w);
            let end = ((center + half + 1.) as usize).min(f.w);
            let inv_width = 1. / width;
            for px in start..end {
                let u = (px as f32 + 0.5 - center) * inv_width;
                let lookup = ((u * u + v * v) * (4096. / (3.25 * 3.25))).min(4095.999);
                let k = lookup as usize;
                let height = f.peak
                    * (self.heights[k]
                        + (self.heights[k + 1] - self.heights[k]) * (lookup - k as f32));
                let pos = base - height;
                let last = self.skyline[px];
                let slope = height * u * inv_width;
                let thickness = 0.63 * f.dpr * (1. + slope * slope).sqrt().min(10.);
                let top = (pos - thickness) as i32;
                if top >= last {
                    continue;
                }
                let bottom = (base as i32).min(last);
                let lip = ((pos + thickness + 1.) as i32).min(last);
                for py in top.max(0)..lip {
                    let index = py as usize * f.w + px;
                    let dist = py as f32 + 0.5 - pos;
                    let alpha = (thickness + 0.5 - dist.abs()).clamp(0., 1.);
                    let bg = if dist > 0. {
                        SURFACE
                    } else {
                        self.pixels[index]
                    };
                    self.pixels[index] = mix(bg, colors[py as usize], (alpha * 256.) as u32);
                }
                for py in lip.max(0)..bottom {
                    self.pixels[py as usize * f.w + px] = SURFACE;
                }
                self.skyline[px] = top;
            }
        }
    }

    fn samples(&mut self, f: &Frame, radius: f32, alpha: f32) {
        if radius < 0.85 {
            // In reduced-resolution motion frames a dot can be smaller
            // than a pixel. Preserve its integrated opacity in a single tap.
            let area = std::f32::consts::PI * ((radius * 0.71).powi(2) + 1. / 12.);
            let weight = (256. * (alpha * area).min(1.)) as u32;
            BASE.with_borrow(|points| {
                for &[u, v, z] in points {
                    let x = f.cx + f.x[0] * u + f.y[0] * v;
                    let y = f.cy + f.x[1] * u + f.y[1] * v - f.peak * z;
                    if x >= 0. && x < f.w as f32 && y >= 0. && y < f.h as f32 {
                        let pixel = &mut self.pixels[y as usize * f.w + x as usize];
                        *pixel = mix(*pixel, POINT, weight);
                    }
                }
            });
            return;
        }
        // Sixteen subpixel phases keep motion smooth. Compute each dot's
        // coverage mask once per frame instead of testing distances per point.
        const STRIDE: usize = 12;
        let mut coverage = [[0u16; STRIDE * STRIDE]; 16];
        let r = (radius + 0.5).floor() as i32;
        let size = 2 * r + 1;
        for (index, stamp) in coverage.iter_mut().enumerate() {
            let dx = (index % 4) as f32 * 0.25 - 0.375;
            let dy = (index / 4) as f32 * 0.25 - 0.375;
            for i in -r..=r {
                for j in -r..=r {
                    let x = j as f32 - dx;
                    let y = i as f32 - dy;
                    let a = (radius * 0.71 + 0.5 - (x * x + y * y).sqrt()).clamp(0., 1.);
                    stamp[((i + r) * size + (j + r)) as usize] = (256. * alpha * a) as u16;
                }
            }
        }

        BASE.with_borrow(|points| {
            for &[u, v, z] in points {
                let x = f.cx + f.x[0] * u + f.y[0] * v;
                let y = f.cy + f.x[1] * u + f.y[1] * v - f.peak * z;
                let px = x.floor() as i32;
                let py = y.floor() as i32;
                if px + r < 0 || px - r >= f.w as i32 || py + r < 0 || py - r >= f.h as i32 {
                    continue;
                }
                let phase = ((y * 4.).floor() as i32 & 3) * 4 + ((x * 4.).floor() as i32 & 3);
                let stamp = &coverage[phase as usize];
                for i in (py - r).max(0)..(py + r + 1).min(f.h as i32) {
                    let row = (i - py + r) * size;
                    for j in (px - r).max(0)..(px + r + 1).min(f.w as i32) {
                        let weight = stamp[(row + j - px + r) as usize];
                        if weight != 0 {
                            let pixel = &mut self.pixels[i as usize * f.w + j as usize];
                            *pixel = mix(*pixel, POINT, weight as u32);
                        }
                    }
                }
            }
        });
    }
}

/// Draw into a persistent RGBA8 buffer. All positions are in backing pixels.
#[unsafe(no_mangle)]
pub extern "C" fn rasterize(
    w: usize,
    h: usize,
    cx: f32,
    cy: f32,
    xx: f32,
    xy: f32,
    yx: f32,
    yy: f32,
    peak: f32,
    dpr: f32,
    radius: f32,
    alpha: f32,
) -> *const u32 {
    if w == 0 || h == 0 || w > 4096 || h > 4096 {
        return std::ptr::null();
    }
    let f = Frame {
        w,
        h,
        cx,
        cy,
        x: [xx, xy],
        y: [yx, yy],
        peak,
        dpr,
    };
    RASTER.with_borrow_mut(|r| {
        r.background(&f, alpha > 0.);
        if peak > 0. {
            r.surface(&f);
        }
        if alpha > 0. {
            r.samples(&f, radius.clamp(0.5, 5.4), alpha.min(1.));
        }
        r.pixels.as_ptr()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tiny_dots_keep_their_projected_position_and_clip_at_the_edge() {
        let draw = || rasterize(64, 64, 32.25, 32.25, 4., 0., 0., -4., 2., 0.6, 0.7, 0.3);
        BASE.with_borrow_mut(|points| points.clear());
        draw();
        let blank = RASTER.with_borrow(|r| r.pixels.clone());
        BASE.with_borrow_mut(|points| {
            points.extend([[0., 0., 1.], [-9., 0., 0.], [0., -9., 0.], [8., 0., 0.]]);
        });
        draw();
        RASTER.with_borrow(|r| {
            for (i, pixel) in r.pixels.iter().enumerate() {
                assert_eq!(*pixel != blank[i], i == 30 * 64 + 32);
            }
        });
    }

    #[test]
    fn clipped_software_frames_are_opaque_and_reuse_storage() {
        crate::sample(10_000, 42);
        let draw =
            |cx, cy, peak| rasterize(240, 180, cx, cy, 25., -30., -6., -8., peak, 2., 5.4, 0.7);
        let ptr = draw(120., 90., 0.);
        assert!(!ptr.is_null());
        for (x, y) in [(0., 0.), (-120., 90.), (240., 180.), (120., 90.)] {
            assert_eq!(ptr, draw(x, y, 190.));
            RASTER.with_borrow(|r| assert!(r.pixels.iter().all(|p| (p >> 24) == 255)));
        }
        assert!(rasterize(65536, 10, 0., 0., 0., 0., 0., 0., 0., 1., 1., 1.).is_null());
    }
}
