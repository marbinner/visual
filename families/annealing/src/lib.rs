//! Finite-state annealing. Every transition is a proposal followed by a
//! decision. Both the sampler and the exact chain use the same probabilities.
mod graph;
mod kernel;

#[unsafe(no_mangle)]
pub extern "C" fn abi_version() -> u32 {
    1
}
