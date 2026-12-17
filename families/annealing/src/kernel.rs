//! The two independent choices in annealing. Time t labels the move
//! X_t -> X_{t+1}. The first move always sees the full temperature.

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Schedule {
    Fixed,
    Geometric,
    Linear,
    Logarithmic,
    Inverse,
    Reheat,
}

impl Schedule {
    pub const ALL: [Self; 6] = [
        Self::Fixed,
        Self::Geometric,
        Self::Linear,
        Self::Logarithmic,
        Self::Inverse,
        Self::Reheat,
    ];

    /// h is the time it takes to first halve T0 for every cooling curve.
    pub fn temperature(self, t: usize, initial: f64, h: usize) -> f64 {
        let x = t as f64 / h as f64;
        initial
            * match self {
                Self::Fixed => 1.,
                Self::Geometric => (-x).exp2(),
                Self::Linear => (1. - 0.5 * x).max(0.),
                Self::Logarithmic => (1. + (1. + x).log2()).recip(),
                Self::Inverse => (1. + x).recip(),
                Self::Reheat => (-(x % 5.)).exp2(),
            }
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Rule {
    Metropolis,
    Barker,
    Lazy,
    Threshold,
    Greedy,
}

impl Rule {
    pub const ALL: [Self; 5] = [
        Self::Metropolis,
        Self::Barker,
        Self::Lazy,
        Self::Threshold,
        Self::Greedy,
    ];

    /// log_hastings is log(q(y,x)/q(x,y)). Only the first three rules
    /// use this correction. The last two are optimization heuristics.
    pub fn accept(self, delta: f64, t: f64, log_hastings: f64) -> f64 {
        match self {
            Self::Greedy => return f64::from(delta <= 0.),
            Self::Threshold => return f64::from(delta <= t),
            _ => {}
        }
        // At zero temperature take the T -> 0+ limit, including ties.
        let score = if delta == 0. {
            log_hastings
        } else {
            log_hastings - delta / t.abs()
        };
        match self {
            Self::Metropolis => score.min(0.).exp(),
            Self::Lazy => 0.5 * score.min(0.).exp(),
            Self::Barker if score >= 0. => (1. + (-score).exp()).recip(),
            Self::Barker => {
                let r = score.exp();
                r / (1. + r)
            }
            _ => unreachable!(),
        }
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn acceptance(rule: usize, delta: f64, temperature: f64, log_hastings: f64) -> f64 {
    if !delta.is_finite() || !(0. ..=1e6).contains(&temperature) || !log_hastings.is_finite() {
        return f64::NAN;
    }
    Rule::ALL
        .get(rule)
        .map_or(f64::NAN, |r| r.accept(delta, temperature, log_hastings))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn comparable_clocks_and_reheating() {
        for curve in Schedule::ALL {
            assert_eq!(curve.temperature(0, 3., 24), 3.);
            if curve != Schedule::Fixed {
                assert_eq!(curve.temperature(24, 3., 24), 1.5);
            }
            for t in 0..512 {
                assert!((0. ..=3.).contains(&curve.temperature(t, 3., 24)));
            }
        }
        assert_eq!(Schedule::Reheat.temperature(120, 3., 24), 3.);
        assert_eq!(Schedule::Linear.temperature(49, 3., 24), 0.);
    }

    #[test]
    fn balanced_odds_and_zero_temperature_ties() {
        for rule in [Rule::Metropolis, Rule::Barker, Rule::Lazy] {
            for delta in -15..=15 {
                let d = delta as f64;
                let a = rule.accept(d, 2., 0.4);
                let b = rule.accept(-d, 2., -0.4);
                assert!((a.ln() - b.ln() - (0.4 - d / 2.)).abs() < 1e-12);
                assert!((0. ..=1.).contains(&rule.accept(d, 0., 0.)));
            }
        }
        assert_eq!(Rule::Metropolis.accept(1., 0., 0.), 0.);
        assert_eq!(Rule::Metropolis.accept(-1., 0., 0.), 1.);
        assert_eq!(Rule::Barker.accept(0., 0., 0.), 0.5);
        assert_eq!(Rule::Barker.accept(-1., 0., 0.), 1.);
        assert_eq!(Rule::Threshold.accept(1., 1., 0.), 1.);
        assert_eq!(Rule::Greedy.accept(0., 1., 0.), 1.);
    }
}
