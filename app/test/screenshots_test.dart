// Pictures of every screen, for checking the look by eye. Run with:
//   flutter test test/screenshots_test.dart --update-goldens --dart-define=SCREENSHOTS=true
// The pictures go to test/screenshots/, which is not committed.
import 'dart:convert';
import 'dart:io';

import 'package:atomic_sailor/game/feel.dart';
import 'package:atomic_sailor/game/state.dart';
import 'package:atomic_sailor/main.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

const enabled = bool.fromEnvironment('SCREENSHOTS');

Future<void> loadFonts() async {
  for (final (family, file) in [('Fredoka', 'Fredoka.ttf'), ('Silkscreen', 'Silkscreen-Regular.ttf'), ('Share Tech Mono', 'ShareTechMono-Regular.ttf')]) {
    final bytes = File('assets/fonts/$file').readAsBytesSync();
    await (FontLoader(family)..addFont(Future.value(ByteData.sublistView(bytes)))).load();
  }
}

void main() {
  testWidgets('screens', skip: !enabled, (tester) async {
    await loadFonts();
    for (final theme in ['classic', 'vector', 'pocket', 'sunset']) {
      SharedPreferences.setMockInitialValues({
        themeKey: theme,
        saveKey: jsonEncode({
          'particles': {'p': 30, 'n': 30, 'e': 30},
          'bench': {'p': 6, 'n': 6, 'e': 6},
          'atoms': {'H': 6, 'O': 2, 'C': 2, 'N': 1},
          'molecules': {'water': 2},
        }),
      });
      final game = GameState(await SharedPreferences.getInstance(), Feel(sound: RecordedSound()));
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      await tester.pumpWidget(AtomicSailor(state: game));
      for (final tab in Area.values) {
        game.showTab(tab);
        if (tab == Area.molecules && (game.ws['atoms'] as List).isEmpty) {
          for (final s in ['C', 'O', 'O', 'H']) {
            game.addAtom(s);
          }
          game.act({'kind': 'join', 'a': 1, 'b': 2});
          game.act({'kind': 'join', 'a': 1, 'b': 2});
        }
        for (var i = 0; i < 60; i++) {
          await tester.pump(const Duration(milliseconds: 16));
        }
        await expectLater(find.byType(Home), matchesGoldenFile('screenshots/$theme-${tab.name}.png'));
      }
    }
    tester.view.reset();
  });
}
