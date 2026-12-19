import 'package:atomic_sailor/core.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('calls the Rust core', () {
    final v = call<Map<String, Object?>>('judgeAtom', {'p': 1, 'n': 0, 'e': 1, 'owned': <String>[]});
    expect(v['status'], 'ready');
    expect(() => call('nope'), throwsA(isA<CoreError>()));
  });
}
