//! Atomic Sailor's game rules, shared by the web game and the native app.
//!
//! This crate is a port of the pure TypeScript modules (`src/data.ts`, `src/chem.ts`, `src/bench.ts`,
//! `src/craft.ts`). Messages are word-for-word the same, and `tests/parity.rs` checks that against
//! fixtures the TypeScript writes (`npm run parity`). The data comes from the same `data/*.json` files.

pub mod bench;
pub mod chem;
pub mod craft;
pub mod data;
pub mod progress;
pub mod text;
