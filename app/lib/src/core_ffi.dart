// The two C functions of the shared Rust core (app/rust/src/lib.rs), built by hook/build.dart.
@DefaultAsset('package:atomic_sailor/src/core_ffi.dart')
library;

import 'dart:ffi';

import 'package:ffi/ffi.dart';

@Native<Pointer<Utf8> Function(Pointer<Utf8>, Pointer<Utf8>)>(symbol: 'atomic_call')
external Pointer<Utf8> atomicCall(Pointer<Utf8> command, Pointer<Utf8> argsJson);

@Native<Void Function(Pointer<Utf8>)>(symbol: 'atomic_free')
external void atomicFree(Pointer<Utf8> answer);
