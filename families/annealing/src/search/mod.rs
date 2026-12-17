//! One reproducible sequence of symmetric edits. Apply it simultaneously
//! to the chosen chain and to a downhill-or-level control. At row t the
//! two states have already taken t steps. The decision is a preview of t+1.
mod exact;
mod problem;

use crate::kernel::{Rule, Schedule};
use problem::{Data, Id, Kind, Problem, State};
use sampling::SplitMix64;
use std::cell::RefCell;
use std::ptr;

const LAST: usize = 4096;

// Read as 12 doubles followed by two byte arrays. This fixed layout makes
// seeking constant time without replaying edits or storing JS objects.
#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Row {
    temperature: f64,
    energy: f64,
    greedy: f64,
    record: f64,
    i: f64,
    j: f64,
    shift: f64,
    delta: f64,
    chance: f64,
    uniform: f64,
    accepted: f64,
    greedy_delta: f64,
    current: State,
    control: State,
}

#[derive(Clone, Copy)]
struct Settings {
    schedule: Schedule,
    temp: f64,
    half: usize,
    rule: Rule,
    alternate: bool,
    seed: u32,
}

fn simulate(p: &Problem, s: Settings, rows: &mut Vec<Row>) {
    let mut rng = SplitMix64(s.seed as u64);
    rows.clear();
    let mut current = p.start;
    let mut control = p.start;
    let mut energy = p.cost(&current);
    let mut greedy = energy;
    let mut record = 0;
    let mut best = energy;
    for t in 0..=LAST {
        let temperature = s.schedule.temperature(t, s.temp, s.half);
        let e = p.edit(&mut rng, s.alternate);
        let mut trial = current;
        let mut baseline = control;
        p.apply(&mut trial, e, s.alternate);
        p.apply(&mut baseline, e, s.alternate);
        let proposed = p.cost(&trial);
        let other = p.cost(&baseline);
        let delta = (proposed - energy) as f64;
        let chance = s.rule.accept(delta, temperature, 0.);
        let uniform = rng.open_unit();
        let accepted = uniform < chance;
        rows.push(Row {
            temperature,
            energy: energy as f64,
            greedy: greedy as f64,
            record: record as f64,
            i: e.i as f64,
            j: e.j as f64,
            shift: e.shift as f64,
            delta,
            chance,
            uniform,
            accepted: f64::from(accepted),
            greedy_delta: (other - greedy) as f64,
            current,
            control,
        });
        if accepted {
            current = trial;
            energy = proposed;
            if energy < best {
                record = t + 1;
                best = energy;
            }
        }
        if other <= greedy {
            control = baseline;
            greedy = other;
        }
    }
}

struct Cache {
    problem: Problem,
    rows: Vec<Row>,
}

thread_local! {
    static CACHE:RefCell<Option<Cache>>=const { RefCell::new(None) };
}

#[unsafe(no_mangle)]
pub extern "C" fn search_last() -> usize {
    LAST
}
#[unsafe(no_mangle)]
pub extern "C" fn search_stride() -> usize {
    size_of::<Row>()
}

#[unsafe(no_mangle)]
pub extern "C" fn search_trace(
    kind: usize,
    n: usize,
    instance: usize,
    alternate: usize,
    schedule: usize,
    temp: f64,
    half: usize,
    rule: usize,
    seed: u32,
) -> *const Row {
    let (Some(&kind), Some(&schedule), Some(&rule)) = (
        Kind::ALL.get(kind),
        Schedule::ALL.get(schedule),
        Rule::ALL.get(rule),
    ) else {
        return ptr::null();
    };
    if !kind.valid(n)
        || instance > 1000
        || alternate > 1
        || !(0.0..=1000.).contains(&temp)
        || !(1..=LAST).contains(&half)
    {
        return ptr::null();
    }
    let key = Id { kind, n, instance };
    CACHE.with_borrow_mut(|cache| {
        let entry = cache.get_or_insert_with(|| Cache {
            problem: Problem::new(key),
            rows: Vec::with_capacity(LAST + 1),
        });
        if entry.problem.id != key {
            entry.problem = Problem::new(key);
        }
        let s = Settings {
            schedule,
            temp,
            half,
            rule,
            alternate: alternate == 1,
            seed,
        };
        simulate(&entry.problem, s, &mut entry.rows);
        entry.rows.as_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn search_data() -> *const Data {
    CACHE.with_borrow(|cache| {
        cache
            .as_ref()
            .map_or(ptr::null(), |c| ptr::from_ref(&c.problem.data))
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn search_reference() -> i32 {
    CACHE.with_borrow(|cache| cache.as_ref().map_or(-1, |c| c.problem.bound))
}

#[unsafe(no_mangle)]
pub extern "C" fn search_exact() -> u32 {
    CACHE.with_borrow(|cache| u32::from(cache.as_ref().is_some_and(|c| c.problem.exact)))
}

#[cfg(test)]
mod tests;
