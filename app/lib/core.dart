// Calls the shared game rules in Rust (core/src/api.rs). The web game sends the same commands through
// WebAssembly (src/core.ts). Every command takes and returns JSON.
import 'dart:convert';

import 'package:ffi/ffi.dart';

import 'src/core_ffi.dart';

class CoreError implements Exception {
  CoreError(this.message);
  final String message;
  @override
  String toString() => message;
}

/// Runs a command and returns its answer. Throws [CoreError] with the core's message if it fails.
T call<T>(String command, [Map<String, Object?> args = const {}]) {
  final c = command.toNativeUtf8();
  final a = jsonEncode(args).toNativeUtf8();
  try {
    final out = atomicCall(c, a);
    final text = out.toDartString();
    atomicFree(out);
    final answer = jsonDecode(text) as Map<String, Object?>;
    if (answer.containsKey('error')) throw CoreError(answer['error'] as String);
    return answer['ok'] as T;
  } finally {
    malloc.free(c);
    malloc.free(a);
  }
}

/// Runs a command that changes saved progress: copies the new progress into [progress] and returns the result.
T change<T>(String command, Map<String, Object?> progress, [Map<String, Object?> args = const {}]) {
  final out = call<Map<String, Object?>>(command, {...args, 'progress': progress});
  final next = out['progress'] as Map<String, Object?>;
  progress
    ..clear()
    ..addAll(next);
  return out['result'] as T;
}
