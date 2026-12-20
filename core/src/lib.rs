//! Atomic Sailor's game rules, shared by the web game and the native app.
//!
//! The web game calls it through WebAssembly (`wasm.rs`, loaded by `src/core.ts`) and the Flutter app through
//! C functions (`app/rust`, loaded by `app/lib/core.dart`). Both send the JSON commands in `api.rs`. The data comes
//! from the `data/*.json` files, built into the crate.

pub mod api;
pub mod bench;
pub mod chem;
pub mod collector;
pub mod craft;
pub mod data;
pub mod fishing;
pub mod geometry;
pub mod levels;
pub mod progress;
pub mod rules;
pub mod text;
pub mod words;
pub mod workspace;

#[cfg(not(target_arch = "wasm32"))]
pub mod shared;
#[cfg(not(target_arch = "wasm32"))]
pub mod synth;
#[cfg(target_arch = "wasm32")]
pub mod wasm;
