//! Carry a directional derivative through the forward AND backward passes.
//! In the backward pass the tangent of the gradient is a Hessian-vector
//! product. The seed of the pullback is held fixed.
use std::ops::{Add, AddAssign, Mul, Sub};

#[derive(Clone, Copy, Debug, Default)]
#[repr(C)]
pub struct Dual {
    pub x: f64,
    pub dx: f64,
}

pub const ONE: Dual = constant(1.);
pub const ZERO: Dual = constant(0.);
pub const fn constant(x: f64) -> Dual {
    Dual { x, dx: 0. }
}

impl Add for Dual {
    type Output = Self;
    fn add(self, b: Self) -> Self {
        Self {
            x: self.x + b.x,
            dx: self.dx + b.dx,
        }
    }
}

impl AddAssign for Dual {
    fn add_assign(&mut self, b: Self) {
        *self = *self + b;
    }
}

impl Sub for Dual {
    type Output = Self;
    fn sub(self, b: Self) -> Self {
        Self {
            x: self.x - b.x,
            dx: self.dx - b.dx,
        }
    }
}

impl Mul for Dual {
    type Output = Self;
    fn mul(self, b: Self) -> Self {
        Self {
            x: self.x * b.x,
            dx: self.dx * b.x + self.x * b.dx,
        }
    }
}

impl Dual {
    pub fn exp(self) -> Self {
        let x = self.x.exp();
        Self { x, dx: self.dx * x }
    }

    pub fn reciprocal(self) -> Self {
        let x = self.x.recip();
        Self {
            x,
            dx: -self.dx * x * x,
        }
    }

    pub fn log(self) -> Self {
        Self {
            x: self.x.ln(),
            dx: self.dx / self.x,
        }
    }

    pub fn tanh(self) -> Self {
        let x = self.x.tanh();
        Self {
            x,
            dx: self.dx * (1. - x * x),
        }
    }

    pub fn rsqrt(self) -> Self {
        let x = self.x.sqrt().recip();
        Self {
            x,
            dx: -0.5 * self.dx * x * x * x,
        }
    }
}
