//! Atomic Sailor's game rules, shared by the web game and the native app.
//!
//! This crate is a port of the pure TypeScript modules (`src/data.ts`, `src/chem.ts`, `src/bench.ts`,
//! `src/craft.ts`, `src/levels.ts`, `src/geometry.ts`, `src/store.ts`, `src/collector/game.ts`). Messages are word for word
//! the same, and `tests/parity.rs` checks that against fixtures the TypeScript writes (`npm run parity`). The data
//! comes from the same `data/*.json` files. Other languages call it through `api::call`.

pub mod api;
pub mod bench;
pub mod chem;
pub mod collector;
pub mod craft;
pub mod data;
pub mod geometry;
pub mod levels;
pub mod progress;
pub mod text;

#[cfg(not(target_arch = "wasm32"))]
pub mod ffi;
#[cfg(target_arch = "wasm32")]
pub mod wasm;
