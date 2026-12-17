//! Tiny, reusable differentiable programs for the tensor lessons.
//! Inputs, outputs and edges are dense f64 buffers. Each presentation
//! compiles its index maps once, then edits the seed buffer in place.
mod dual;
mod tape;

use std::cell::RefCell;
use tape::Tape;

#[derive(Default)]
struct Lab {
    code: Vec<f64>,
    n: usize,
    graph: Tape,
}

thread_local! {
    static LAB: RefCell<Lab> = RefCell::new(Lab::default());
}

#[unsafe(no_mangle)]
pub extern "C" fn abi_version() -> u32 {
    1
}

#[unsafe(no_mangle)]
pub extern "C" fn plan(cells: usize, parts: usize) -> *mut f64 {
    LAB.with_borrow_mut(|lab| {
        lab.n = 0;
        if cells == 0 || cells > 8192 || parts > 65536 {
            return std::ptr::null_mut();
        }
        lab.n = cells;
        lab.code.resize(cells * 2 + parts * 3, 0.);
        lab.code.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn compile() -> *mut f64 {
    LAB.with_borrow_mut(|lab| {
        let Some(graph) = Tape::decode(lab.n, &lab.code) else {
            return std::ptr::null_mut();
        };
        lab.graph = graph;
        lab.graph.seeds.as_mut_ptr().cast()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn evaluate() -> *const f64 {
    LAB.with_borrow_mut(|lab| {
        if lab.graph.seeds.is_empty() {
            return std::ptr::null();
        }
        lab.graph.run();
        lab.graph.values.as_ptr().cast()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn slopes() -> *const f64 {
    LAB.with_borrow(|lab| lab.graph.slopes.as_ptr().cast())
}

#[cfg(test)]
mod tests;
