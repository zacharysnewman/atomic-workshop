// Builds the shared Rust game rules (../core, wrapped by rust/) into a native library for each platform.
import 'package:hooks/hooks.dart';
import 'package:native_toolchain_rust/native_toolchain_rust.dart';

void main(List<String> args) async {
  await build(args, (input, output) async {
    await RustBuilder(assetName: 'src/core_ffi.dart').run(input: input, output: output);
  });
}
