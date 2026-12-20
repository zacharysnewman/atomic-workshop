// Atomic Sailor, the app. The same game as the web version: the rules run in the shared Rust core (core/ in the
// repository), and the text, themes, sounds and feedback come from the same data files.
import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'game/feel.dart';
import 'game/shared.dart';
import 'game/state.dart';
import 'screens/atom_builder.dart';
import 'screens/collection.dart';
import 'screens/collector.dart';
import 'screens/fishing.dart';
import 'screens/molecule_builder.dart';
import 'ui/effects.dart';
import 'ui/palette.dart';
import 'ui/widgets.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final prefs = await SharedPreferences.getInstance();
  runApp(AtomicSailor(state: GameState(prefs, Feel(sound: DeviceSound()))));
}

class AtomicSailor extends StatelessWidget {
  const AtomicSailor({super.key, required this.state});
  final GameState state;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: state,
      builder: (context, _) {
        final dark = MediaQuery.platformBrightnessOf(context) == Brightness.dark;
        final th = AppTheme.byId(state.themeId, dark: dark);
        return MaterialApp(
          title: t('app.title'),
          debugShowCheckedModeBanner: false,
          theme: ThemeData(
            fontFamily: th.font,
            scaffoldBackgroundColor: th.color('bg'),
            colorScheme: ColorScheme.fromSeed(seedColor: th.color('glow'), brightness: dark ? Brightness.dark : Brightness.light),
          ),
          builder: (context, child) {
            state.feel.reducedMotion = MediaQuery.of(context).disableAnimations;
            return Look(theme: th, feel: state.feel, child: child!);
          },
          home: Home(state: state),
        );
      },
    );
  }
}

class Home extends StatefulWidget {
  const Home({super.key, required this.state});
  final GameState state;

  @override
  State<Home> createState() => _HomeState();
}

class _HomeState extends State<Home> {
  final _settings = GlobalKey();
  bool? _levelOpen;
  int _shownLevel = -1;

  GameState get game => widget.state;

  @override
  Widget build(BuildContext context) {
    final th = context.theme;
    final sea = game.tab == Area.fishing;
    return Scaffold(
      body: DecoratedBox(
        decoration: th.fill(sea ? 'seaDeep' : 'bg'),
        child: Effects(
          feel: game.feel,
          child: Stack(
            children: [
              SafeArea(
                // Fishing fills the whole screen, under its own Back button, so it keeps clear of the edges itself.
                top: !sea,
                bottom: !sea,
                left: !sea,
                right: !sea,
                child: Column(
                  children: [
                    if (!sea) ...[_header(context), _inventory(context), _levelPanel(context)],
                    Expanded(
                      key: const ValueKey('screens'),
                      child: IndexedStack(
                        index: game.tab.index,
                        // Hidden tabs keep their state, but their animations stop.
                        children: [
                          for (final (area, screen) in [
                            (Area.collector, Collector(game: game, active: game.tab == Area.collector)),
                            (Area.fishing, Fishing(game: game, active: game.tab == Area.fishing)),
                            (Area.atoms, AtomBuilder(game: game)),
                            (Area.molecules, MoleculeBuilder(game: game)),
                            (Area.collection, Collection(game: game, settingsKey: _settings)),
                          ])
                            TickerMode(enabled: game.tab == area, child: screen),
                        ],
                      ),
                    ),
                    if (!sea) _tabs(context),
                  ],
                ),
              ),
              if (game.celebrations.isNotEmpty) CelebrationOverlay(c: game.celebrations.first, onClose: game.closeCelebration),
            ],
          ),
        ),
      ),
    );
  }

  Widget _header(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(12, 8, 8, 0),
      child: Row(
        children: [
          Expanded(
            child: Text(
              t('app.title'),
              style: context.text(size: 24, color: 'heading', weight: FontWeight.w700),
            ),
          ),
          _IconButton(
            label: game.feel.soundOn ? '🔊' : '🔇',
            semantics: game.feel.soundOn ? t('app.soundOn') : t('app.soundOff'),
            onTap: () => game.setSound(!game.feel.soundOn),
          ),
          _IconButton(
            label: '⚙️',
            semantics: t('app.settingsLabel'),
            onTap: () {
              context.feel('tap');
              game.showTab(Area.collection);
              WidgetsBinding.instance.addPostFrameCallback((_) {
                final c = _settings.currentContext;
                if (c != null) Scrollable.ensureVisible(c, duration: game.feel.reducedMotion ? Duration.zero : const Duration(milliseconds: 300));
              });
            },
          ),
        ],
      ),
    );
  }

  Widget _inventory(BuildContext context) {
    int total(Map<String, int> m) => m.values.fold(0, (a, b) => a + b);
    Widget chip(Widget mark, int n, String label) => Padding(
      padding: const EdgeInsets.only(right: 10),
      child: Column(
        children: [
          Row(
            children: [
              mark,
              const SizedBox(width: 3),
              Text('$n', style: context.text(weight: FontWeight.w700)),
            ],
          ),
          Text(label, style: context.text(size: 10, color: 'soft')),
        ],
      ),
    );
    final have = game.particlesHave;
    final ring = Container(
      width: 12,
      height: 12,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        border: Border.all(color: context.theme.color('soft'), width: 2),
      ),
    );
    return Semantics(
      label: t('app.inventory'),
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        child: Row(
          children: [
            for (final k in kinds) chip(Dot(k), have[k] ?? 0, particleName(k).toLowerCase()),
            chip(ring, total(game.atoms), t('app.atoms')),
            chip(ring, total(game.molecules), t('app.molecules')),
          ],
        ),
      ),
    );
  }

  Widget _levelPanel(BuildContext context) {
    final complete = game.levelsComplete;
    final count = game.levelCount;
    final own = game.own.length, found = game.found.length;
    final elements = Shared.data.elements.length, molecules = Shared.data.molecules.length;
    String title, counter, intro, next;
    List<Json> goals = const [];
    if (complete >= count) {
      title = t('level.freePlay');
      counter = '$own/$elements · $found/$molecules';
      intro = t('level.freePlayIntro');
      next = own >= elements && found >= molecules
          ? '${t('level.allDone')} ${t('level.allDoneText', {'elements': elements, 'molecules': molecules})}'
          : '${t('level.freePlay')}: ${t('level.freePlayText', {'own': own, 'elements': elements, 'found': found, 'molecules': molecules})}';
    } else {
      final level = game.levelView(complete);
      goals = (level['goals'] as List).cast<Json>();
      final done = goals.where((g) => g['done'] == true).length;
      title = t('level.title', {'number': level['number']!, 'total': count, 'title': level['title']!});
      counter = '$done/${goals.length}';
      intro = level['intro'] as String;
      final goal = goals.firstWhere((g) => g['done'] != true, orElse: () => goals.last);
      next = '${t('level.next')} ${goal['hint']}';
      // Open the panel when a new level starts, so its explanation is read.
      if (_shownLevel != level['number']) {
        _levelOpen = _shownLevel != -1 || done == 0;
        _shownLevel = level['number'] as int;
      }
    }
    final open = _levelOpen ?? false;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12),
      child: Panel(
        padding: const EdgeInsets.fromLTRB(12, 6, 12, 8),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            InkWell(
              onTap: () {
                context.feel('tap');
                setState(() => _levelOpen = !open);
              },
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      title,
                      style: context.text(size: 15, color: 'heading', weight: FontWeight.w700),
                    ),
                  ),
                  Text(counter, style: context.text(size: 14, color: 'soft')),
                  Icon(open ? Icons.expand_less : Icons.expand_more, color: context.theme.color('soft')),
                ],
              ),
            ),
            // The level's explanation scrolls in a short box, so the game below always has room.
            if (open)
              ConstrainedBox(
                constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.18),
                child: SingleChildScrollView(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(intro, style: context.text(size: 13, color: 'soft')),
                      for (final g in goals)
                        Text('${g['done'] == true ? '✓' : '○'} ${g['label']}', style: context.text(size: 13, color: g['done'] == true ? 'soft' : 'ink')),
                    ],
                  ),
                ),
              ),
            const SizedBox(height: 2),
            Text(next, style: context.text(size: 13)),
          ],
        ),
      ),
    );
  }

  Widget _tabs(BuildContext context) {
    final th = context.theme;
    final labels = [t('app.tabC'), t('app.tabF'), t('app.tabA'), t('app.tabM'), t('app.tabI')];
    return Semantics(
      label: t('app.tabs'),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(8, 4, 8, 6),
        child: Row(
          children: [
            for (final tab in Area.values)
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 3),
                  child: Semantics(
                    selected: game.tab == tab,
                    button: true,
                    child: InkWell(
                      key: Key('tab-${tab.name}'),
                      onTap: () {
                        context.feel('tap');
                        game.showTab(tab);
                      },
                      child: Container(
                        height: 48,
                        alignment: Alignment.center,
                        decoration: game.tab == tab ? th.fill('tabOn', radius: th.corners(12), border: th.border()) : null,
                        child: FittedBox(
                          child: Text(
                            labels[tab.index],
                            style: context.text(size: 15, color: game.tab == tab ? 'tabOnInk' : 'soft', weight: FontWeight.w600),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _IconButton extends StatelessWidget {
  const _IconButton({required this.label, required this.semantics, required this.onTap});
  final String label, semantics;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: semantics,
    excludeSemantics: true,
    child: InkWell(
      onTap: onTap,
      customBorder: const CircleBorder(),
      child: SizedBox(
        width: 48,
        height: 48,
        child: Center(child: Text(label, style: const TextStyle(fontSize: 22))),
      ),
    ),
  );
}

/// A full-screen celebration: a tile, two lines and a button. Confetti unless motion is reduced.
class CelebrationOverlay extends StatelessWidget {
  const CelebrationOverlay({super.key, required this.c, required this.onClose});
  final Celebration c;
  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) {
    final th = context.theme;
    final look = c.symbol == null ? null : th.element(c.symbol!);
    return Positioned.fill(
      child: GestureDetector(
        onTap: onClose,
        child: ColoredBox(
          color: th.color('overlay'),
          child: Stack(
            children: [
              if (!context.feel.reducedMotion) const Positioned.fill(child: IgnorePointer(child: Confetti())),
              Center(
                child: GestureDetector(
                  onTap: () {},
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Panel(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            c.kicker,
                            textAlign: TextAlign.center,
                            style: context.text(size: 16, color: 'soft', weight: FontWeight.w600),
                          ),
                          const SizedBox(height: 12),
                          Container(
                            constraints: const BoxConstraints(minWidth: 96, minHeight: 96),
                            padding: const EdgeInsets.all(10),
                            decoration: look != null
                                ? BoxDecoration(color: look.fill, borderRadius: th.corners(12))
                                : th.fill(c.sfx == 'level' ? 'go' : 'glow', radius: th.corners(12)),
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                if (c.small.isNotEmpty)
                                  Text(
                                    c.small,
                                    style: TextStyle(fontFamily: th.font, color: look?.ink ?? th.color(c.sfx == 'level' ? 'goInk' : 'ink'), fontSize: 14),
                                  ),
                                Text(
                                  c.big,
                                  style: TextStyle(
                                    fontFamily: th.font,
                                    color: look?.ink ?? th.color(c.sfx == 'level' ? 'goInk' : 'ink'),
                                    fontSize: 40 * th.fontScale,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 12),
                          Text(
                            c.title,
                            textAlign: TextAlign.center,
                            style: context.text(size: 26, color: 'heading', weight: FontWeight.w700),
                          ),
                          const SizedBox(height: 8),
                          for (final l in c.lines)
                            Padding(
                              padding: const EdgeInsets.only(bottom: 4),
                              child: Text(l, textAlign: TextAlign.center, style: context.text(size: 15)),
                            ),
                          const SizedBox(height: 10),
                          GameButton(key: const Key('celebrate-close'), label: c.button, primary: true, onPressed: onClose),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Bits of colour thrown out from the middle of the screen.
class Confetti extends StatefulWidget {
  const Confetti({super.key});
  @override
  State<Confetti> createState() => _ConfettiState();
}

class _ConfettiState extends State<Confetti> with SingleTickerProviderStateMixin {
  late final _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 1400))..forward();
  final _bits = List.generate(48, (i) {
    final r = math.Random(i);
    return (
      angle: i / 48 * math.pi * 2 + r.nextDouble() * 0.3,
      dist: 120 + r.nextDouble() * 180,
      size: 6 + r.nextDouble() * 10,
      delay: r.nextDouble() * 0.25 + (i % 2) * 0.35,
    );
  });

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final th = context.theme;
    final colours = [th.particle('p'), th.particle('n'), th.particle('e'), th.color('sun'), th.color('card')];
    return AnimatedBuilder(
      animation: _c,
      builder: (context, _) => CustomPaint(painter: _ConfettiPainter(_bits, _c.value * 1.4, colours)),
    );
  }
}

class _ConfettiPainter extends CustomPainter {
  _ConfettiPainter(this.bits, this.time, this.colours);
  final List<({double angle, double dist, double size, double delay})> bits;
  final double time;
  final List<Color> colours;

  @override
  void paint(Canvas canvas, Size size) {
    final c = size.center(Offset.zero);
    for (var i = 0; i < bits.length; i++) {
      final b = bits[i];
      final k = ((time - b.delay) / 0.9).clamp(0.0, 1.0);
      if (k <= 0 || k >= 1) continue;
      final ease = 1 - math.pow(1 - k, 3);
      final p = c + Offset(math.cos(b.angle), math.sin(b.angle)) * b.dist * ease.toDouble() + Offset(0, 80 * k * k);
      canvas.drawRect(Rect.fromCenter(center: p, width: b.size, height: b.size * 0.6), Paint()..color = colours[i % colours.length].withValues(alpha: 1 - k));
    }
  }

  @override
  bool shouldRepaint(_ConfettiPainter old) => true;
}
