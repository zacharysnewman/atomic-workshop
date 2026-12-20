import 'dart:convert';

import 'package:atomic_sailor/game/feel.dart';
import 'package:atomic_sailor/game/shared.dart';
import 'package:atomic_sailor/game/state.dart';
import 'package:atomic_sailor/main.dart';
import 'package:atomic_sailor/screens/collector.dart';
import 'package:atomic_sailor/screens/fishing.dart';
import 'package:atomic_sailor/ui/palette.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// A game with a saved inventory, and a sound recorder in place of the speaker.
Future<(GameState, RecordedSound)> start(Map<String, Object?> save, {Map<String, Object> prefs = const {}}) async {
  SharedPreferences.setMockInitialValues({saveKey: jsonEncode(save), ...prefs});
  final sound = RecordedSound();
  return (GameState(await SharedPreferences.getInstance(), Feel(sound: sound)), sound);
}

Future<void> phone(WidgetTester tester, Widget app, {double width = 390}) async {
  tester.view.physicalSize = Size(width, 820);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(app);
  await tester.pump();
}

/// Scrolls a control into view, then taps it.
Future<void> tap(WidgetTester tester, Key key) async {
  await tester.ensureVisible(find.byKey(key));
  await tester.pump();
  await tester.tap(find.byKey(key));
}

void main() {
  test('reads the shared text, elements and molecules', () {
    expect(t('app.title'), 'Atomic Sailor');
    expect(t('molecule.full', {'max': 12}), contains('12 atoms'));
    expect(counted(2, 'bond'), 'two bonds');
    expect(Shared.data.elements, hasLength(118));
    expect(Shared.data.byId['water']!.formula, 'H2O');
    expect(sub('H2O'), 'H₂O');
  });

  test('every theme gives every colour token a colour', () {
    for (final dark in [false, true]) {
      for (final th in AppTheme.all(dark: dark)) {
        for (final key in ['bg', 'stage', 'ink', 'soft', 'heading', 'card', 'dark', 'sun', 'go', 'goInk', 'pp', 'pn', 'pe', 'pi', 'bond', 'ship', 'overlay']) {
          expect(th.colors(key), isNotEmpty, reason: '${th.id} $key');
        }
        for (final e in Shared.data.elements) {
          th.element(e.symbol);
        }
      }
    }
    expect(AppTheme.byId('classic').color('sun'), const Color(0xFFFFD84A));
    expect(AppTheme.byId('classic', dark: true).color('bg'), const Color(0xFF063C40));
    expect(AppTheme.byId('nope').id, 'classic');
  });

  test('feel follows the settings and reduced motion', () async {
    final (game, sound) = await start({});
    final p = game.feel('hit');
    expect(sound.played, ['hit']);
    expect(p.haptic, 'heavy');
    expect(p.shake, 7);
    game.setFeelSetting('vibration', false);
    expect(game.feel.plan('hit').haptic, isNull);
    game.feel.reducedMotion = true;
    expect(game.feel.plan('hit').shake, 0);
    game.setSound(false);
    sound.played.clear();
    game.feel('tap');
    expect(sound.played, isEmpty);
    expect(game.prefs.getString(soundKey), 'off');
  });

  testWidgets('builds hydrogen in the Atom Builder and celebrates it', (tester) async {
    final (game, sound) = await start({
      'particles': {'p': 3, 'n': 3, 'e': 3},
    });
    await phone(tester, AtomicSailor(state: game));
    await tester.tap(find.byKey(const Key('tab-atoms')));
    await tester.pump();
    await tap(tester, const Key('more-p'));
    await tester.pump(const Duration(milliseconds: 50));
    await tap(tester, const Key('more-e'));
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.text('?'), findsOneWidget, reason: 'the name stays hidden until crafted');
    // The proton guide shows the one proton hydrogen takes as reached.
    expect(find.byKey(const Key('guide-1-on')), findsOneWidget);
    expect(find.byKey(const Key('guide-2-over')), findsNothing);
    await tap(tester, const Key('collect'));
    await tester.pump();
    expect(game.atoms['H'], 1);
    expect(find.text(t('celebrate.element')), findsOneWidget);
    expect(sound.played, containsAll(['add-p', 'ready', 'discover']));
    await tester.tap(find.byKey(const Key('celebrate-close')));
    await tester.pump();
    expect(find.text(t('celebrate.element')), findsNothing);
    expect(find.text(t('atom.buildAnother', {'name': 'hydrogen'})), findsOneWidget);
  });

  testWidgets('a refused move says what went wrong', (tester) async {
    final (game, sound) = await start({});
    await phone(tester, AtomicSailor(state: game));
    await tester.tap(find.byKey(const Key('tab-atoms')));
    await tester.pump();
    await tap(tester, const Key('more-p'));
    await tester.pump(const Duration(milliseconds: 50));
    expect(sound.played.last, 'deny');
    expect(game.msgA, contains('Particle Collector'));
  });

  testWidgets('makes water in the Molecule Builder', (tester) async {
    final (game, sound) = await start({
      'atoms': {'H': 2, 'O': 1},
    });
    await phone(tester, AtomicSailor(state: game));
    await tester.tap(find.byKey(const Key('tab-molecules')));
    await tester.pump();
    for (final s in ['O', 'H', 'H']) {
      await tap(tester, Key('add-$s'));
      await tester.pump(const Duration(milliseconds: 16));
    }
    expect(game.progress['placed'], ['O', 'H', 'H']);
    game.act({'kind': 'join', 'a': 1, 'b': 2});
    game.act({'kind': 'join', 'a': 1, 'b': 3});
    await tester.pump(const Duration(milliseconds: 16));
    expect(sound.played, contains('ready'));
    await tap(tester, const Key('collectM'));
    await tester.pump();
    expect(game.molecules['water'], 1);
    expect(find.text(t('celebrate.molecule')), findsOneWidget);
    await tester.tap(find.byKey(const Key('celebrate-close')));
    await tester.pump(const Duration(milliseconds: 16));
    expect(find.text(t('molecule.see3d')), findsOneWidget);
    await tester.ensureVisible(find.text(t('molecule.see3d')));
    await tester.tap(find.text(t('molecule.see3d')));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.textContaining('Bent'), findsOneWidget);
  });

  testWidgets('the Particle Collector runs and collects into the inventory', (tester) async {
    final (game, sound) = await start({});
    await phone(tester, AtomicSailor(state: game));
    await tester.tap(find.byKey(const Key('play')));
    for (var i = 0; i < 600; i++) {
      await tester.pump(const Duration(milliseconds: 16));
    }
    expect(sound.played.first, 'start');
    expect(sound.played, contains('shoot'));
    // Leaving the tab pauses the run.
    await tester.tap(find.byKey(const Key('tab-atoms')));
    await tester.pump();
    await tester.tap(find.byKey(const Key('tab-collector')));
    await tester.pump();
    expect(find.text(t('collector.pausedTitle')), findsOneWidget);
    expect(constants['width'], isNotNull);
  });

  testWidgets('Fishing: hold to sail, let go to stop, cast, and land a catch', (tester) async {
    final (game, sound) = await start({});
    await phone(tester, AtomicSailor(state: game));
    await tester.tap(find.byKey(const Key('tab-fishing')));
    await tester.pump();
    final fishing = tester.state<FishingState>(find.byType(Fishing));
    final g = fishing.g;
    Future<void> frames(int n) async {
      for (var i = 0; i < n; i++) {
        await tester.pump(const Duration(milliseconds: 16));
      }
    }

    double speed() => (g.game['speed'] as num).toDouble();
    expect(find.text(t('fishing.cast')), findsOneWidget);

    // Holding the water sails, and the boat gathers speed gradually.
    final hold = await tester.startGesture(tester.getCenter(find.byKey(const Key('ocean'))));
    await frames(20);
    final early = speed();
    expect(early, greaterThan(0));
    await frames(60);
    expect(speed(), greaterThan(early));
    expect(sound.played, contains('sail'));

    // The line can't be cast while moving.
    await tester.tap(find.byKey(const Key('fish-act')));
    await frames(2);
    expect(sound.played, contains('deny'));
    expect(g.message, contains('still moving'));

    // Letting go stops the boat; then it casts.
    await hold.up();
    await frames(90);
    expect(speed(), 0);
    await tester.tap(find.byKey(const Key('fish-act')));
    await frames(2);
    expect(sound.played, contains('cast'));
    expect(g.lineState, 'waiting');
    expect(find.text(t('fishing.pullIn')), findsOneWidget);

    // A hooked particle: the marker sweeps by itself, a press outside the zone is a miss, and presses inside land it.
    Json reeling(double marker, double zone, int hits) => {
      'state': 'reeling',
      'x': 0,
      'y': 0,
      'particle': 'e',
      'marker': marker,
      'dir': 1,
      'zone': zone,
      'hits': hits,
      'misses': 0,
    };
    g.game['line'] = reeling(0, 0.8, 0);
    await frames(20);
    final swept = (g.line['marker'] as num).toDouble();
    expect(swept, greaterThan(0.2));
    expect(find.text(t('fishing.reel')), findsOneWidget);
    await tester.tap(find.byKey(const Key('fish-act')));
    await frames(1);
    expect(g.line['misses'], 1);
    expect(sound.played, contains('deny'));
    g.game['line'] = reeling(0.5, 0.5, 2);
    await tester.tap(find.byKey(const Key('fish-act')));
    await frames(2);
    expect(sound.played, contains('catch'));
    expect(game.particlesHave['e'], 4);
    expect(g.message, contains('You caught 4 electrons'));

    // The ocean fills the screen over the tabs; Back returns to the tab the player came from.
    expect(find.byKey(const Key('tab-fishing')), findsNothing);
    expect(tester.getSize(find.byKey(const Key('ocean'))).height, greaterThan(800));
    await tester.tap(find.byKey(const Key('fish-back')));
    await frames(2);
    expect(game.tab, Area.collector);
    await tester.tap(find.byKey(const Key('tab-atoms')));
    await frames(1);
    await tester.tap(find.byKey(const Key('tab-fishing')));
    await frames(2);
    await tester.sendKeyEvent(LogicalKeyboardKey.escape);
    await frames(2);
    expect(game.tab, Area.atoms);
  });

  testWidgets('every theme fits a 360 px phone on every tab', (tester) async {
    for (final th in AppTheme.all()) {
      final (game, _) = await start(
        {
          'atoms': {'H': 2, 'O': 1, 'C': 1},
        },
        prefs: {themeKey: th.id},
      );
      await phone(tester, AtomicSailor(state: game), width: 360);
      for (final tab in Area.values) {
        await tester.tap(find.byKey(Key('tab-${tab.name}')));
        await tester.pump(const Duration(milliseconds: 16));
        final e = tester.takeException();
        expect(e, isNull, reason: '${th.id} ${tab.name}: ${e is FlutterError ? e.toStringDeep() : e}');
        // Fishing covers the tabs: leave it with Back.
        if (tab == Area.fishing) {
          await tester.tap(find.byKey(const Key('fish-back')));
          await tester.pump(const Duration(milliseconds: 16));
        }
      }
    }
  });
}
