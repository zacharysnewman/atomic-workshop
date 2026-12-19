//! The WebAssembly entry point for the web game.
use wasm_bindgen::prelude::*;

/// Runs a command (see `api::run`) and answers with JSON.
#[wasm_bindgen]
pub fn call(command: &str, args_json: &str) -> String {
    crate::api::call(command, args_json)
}
