//! C functions for the Flutter app (dart:ffi, see lib/core.dart). They pass JSON commands to the shared
//! game rules (core/src/api.rs). Strings are UTF-8 and NUL-terminated.
use std::ffi::{c_char, CStr, CString};

/// Runs a command (see `api::run`). Free the answer with `atomic_free`.
///
/// # Safety
/// `command` and `args_json` must be valid NUL-terminated strings.
#[no_mangle]
pub unsafe extern "C" fn atomic_call(command: *const c_char, args_json: *const c_char) -> *mut c_char {
    let read = |p: *const c_char| {
        if p.is_null() {
            String::new()
        } else {
            CStr::from_ptr(p).to_string_lossy().into_owned()
        }
    };
    let answer = atomic_core::api::call(&read(command), &read(args_json));
    CString::new(answer).unwrap_or_default().into_raw()
}

/// Frees a string returned by `atomic_call`.
///
/// # Safety
/// `s` must come from `atomic_call`, and be freed only once.
#[no_mangle]
pub unsafe extern "C" fn atomic_free(s: *mut c_char) {
    if !s.is_null() {
        drop(CString::from_raw(s));
    }
}
