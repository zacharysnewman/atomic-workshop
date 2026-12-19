// The Atom Builder: add protons, neutrons and electrons from the inventory, then collect the atom.
// The rules and messages come from the Rust core; this draws the atom and passes on taps.
import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';
import 'package:flutter/scheduler.dart';

import '../game/shared.dart';
import '../game/state.dart';
import '../ui/palette.dart';
import '../ui/widgets.dart';

class AtomBuilder extends StatefulWidget {
  const AtomBuilder({super.key, required this.game});
  final GameState game;

  @override
  State<AtomBuilder> createState() => _AtomBuilderState();
}

class _AtomBuilderState extends State<AtomBuilder> {
  int count = 1;

  GameState get game => widget.game;

  @override
  Widget build(BuildContext context) {
    final v = game.verdict;
    final bench = game.bench;
    final symbol = v['element'] as String?;
    final known = symbol != null && game.own.contains(symbol);
    final el = symbol == null ? null : Shared.data.bySymbol[symbol];
    final max = game.maxCollect;
    count = count.clamp(1, math.max(1, max));
    final charge = (v['charge'] as num).toInt();
    final stable = v['stable'] == true;
    final canCollect = v['collect'] != null;
    final empty = bench.values.every((n) => n == 0);
    String what() => known ? t('atom.whatKnown', {'name': el!.name.toLowerCase()}) : t('atom.whatUnknown');
    void say(String s) => setState(() => game.msgA = s);

    return SingleChildScrollView(
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Panel(
            padding: EdgeInsets.zero,
            child: SizedBox(
              height: 260,
              child: Stack(
                children: [
                  Positioned.fill(
                    child: Semantics(
                      label: t('atom.stage'),
                      child: AtomStage(p: bench['p']!, n: bench['n']!, e: bench['e']!, wobble: !stable && bench['p']! > 0),
                    ),
                  ),
                  Positioned(
                    left: 10,
                    top: 10,
                    child: _NameCard(
                      symbol: known ? symbol : '?',
                      name: known
                          ? el!.name
                          : el != null
                          ? t('atom.element', {'protons': el.protons})
                          : t('atom.noElement'),
                      facts: [
                        t('atom.mass', {'mass': v['massNumber']!}),
                        t('atom.charge', {
                          'charge': charge > 0
                              ? '+$charge'
                              : charge < 0
                              ? '−${-charge}'
                              : 0,
                        }),
                        bench['p'] == 0
                            ? t('atom.noNucleus')
                            : stable
                            ? (v['radioactive'] == true ? t('atom.radioactive') : t('atom.stable'))
                            : t('atom.unstable'),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 10),
          for (final k in kinds)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Panel(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                child: Row(
                  children: [
                    Dot(k),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(particleName(k), style: context.text(weight: FontWeight.w600)),
                    ),
                    HoldButton(
                      key: Key('less-$k'),
                      label: '−',
                      semantics: t('atom.less', {'name': particleName(k).toLowerCase()}),
                      act: () => game.moveParticle(k, -1),
                    ),
                    SizedBox(
                      width: 54,
                      child: Text(
                        '${bench[k]}',
                        key: Key('n-$k'),
                        textAlign: TextAlign.center,
                        style: context.text(size: 22, weight: FontWeight.w700),
                      ),
                    ),
                    HoldButton(
                      key: Key('more-$k'),
                      label: '+',
                      semantics: t('atom.more', {'name': particleName(k).toLowerCase()}),
                      act: () => game.moveParticle(k, 1),
                    ),
                  ],
                ),
              ),
            ),
          _Message(game.msgA),
          const SizedBox(height: 8),
          CountStepper(
            value: count,
            max: max,
            onChanged: (n) => setState(() => count = n),
            say: say,
            fewest: t('atom.fewest'),
            most: (m) => t('atom.most', {'max': m, 'what': what()}),
            maxLabel: t('atom.countMax'),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              GameButton(
                key: const Key('collect'),
                label: count > 1 && canCollect ? t('atom.collectMany', {'count': count}) : t('atom.collect'),
                primary: true,
                silent: true,
                onPressed: canCollect
                    ? () {
                        game.collectAtom(count);
                        setState(() => count = 1);
                      }
                    : null,
              ),
              if (game.lastSymbol != null)
                GameButton(
                  label: t('atom.buildAnother', {'name': Shared.data.bySymbol[game.lastSymbol]!.name.toLowerCase()}),
                  silent: true,
                  onPressed: game.buildAgain,
                ),
              GameButton(label: t('atom.empty'), silent: true, onPressed: empty ? null : game.emptyBench),
            ],
          ),
        ],
      ),
    );
  }
}

class _NameCard extends StatelessWidget {
  const _NameCard({required this.symbol, required this.name, required this.facts});
  final String symbol;
  final String name;
  final List<String> facts;

  @override
  Widget build(BuildContext context) {
    final th = context.theme;
    return Container(
      padding: const EdgeInsets.all(8),
      constraints: const BoxConstraints(maxWidth: 150),
      decoration: th.fill('card', radius: th.corners(10), border: th.border()),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            symbol,
            key: const Key('sym'),
            style: context.text(size: 30, color: 'dark', weight: FontWeight.w700, height: 1),
          ),
          Text(
            name,
            key: const Key('nam'),
            style: context.text(size: 14, color: 'deep', weight: FontWeight.w600),
          ),
          for (final f in facts) Text(f, style: context.text(size: 12, color: 'dark')),
        ],
      ),
    );
  }
}

class _Message extends StatelessWidget {
  const _Message(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Text(
      text,
      key: const Key('message'),
      style: context.text(size: 15, color: 'soft'),
    ),
  );
}

/// The atom: a nucleus of protons and neutrons, and electrons as a loose cloud around it. New particles fly in.
class AtomStage extends StatefulWidget {
  const AtomStage({super.key, required this.p, required this.n, required this.e, required this.wobble});
  final int p, n, e;
  final bool wobble;

  @override
  State<AtomStage> createState() => _AtomStageState();
}

class _AtomStageState extends State<AtomStage> with SingleTickerProviderStateMixin {
  late final Ticker _ticker = createTicker((d) => setState(() => _time = d.inMilliseconds.toDouble()));
  double _time = 0;
  final _pos = <String, Offset>{};

  @override
  void initState() {
    super.initState();
    _ticker.start();
  }

  @override
  void dispose() {
    _ticker.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduced = context.feel.reducedMotion;
    return CustomPaint(painter: _AtomPainter(widget, _time, _pos, context.theme, reduced));
  }
}

class _AtomPainter extends CustomPainter {
  _AtomPainter(this.w, this.time, this.pos, this.th, this.reduced);
  final AtomStage w;
  final double time;
  final Map<String, Offset> pos;
  final AppTheme th;
  final bool reduced;

  @override
  void paint(Canvas canvas, Size size) {
    final centre = Offset(size.width / 2, size.height / 2);
    final fit = math.min(size.width / 340, size.height / 300);
    canvas.translate(centre.dx, centre.dy);
    canvas.scale(fit);
    // Protons and neutrons mixed in a stable order, so the nucleus doesn't reshuffle as it grows.
    final order = <String>[];
    for (var i = 0; i < math.max(w.p, w.n); i++) {
      if (i < w.p) order.add('p');
      if (i < w.n) order.add('n');
    }
    final total = w.p + w.n;
    final spacing = math.min(13.5, 100 / math.sqrt(total + 1));
    final r = math.max(4.0, math.min(15.0, (spacing * 1.1).roundToDouble()));
    final fog = math.min(1.0, w.e / 8);
    final cloud = Paint()
      ..shader = RadialGradient(
        colors: [
          th.particle('e').withValues(alpha: 0.5 * fog),
          th.particle('e').withValues(alpha: 0.0),
        ],
        stops: const [0.15, 1],
      ).createShader(Rect.fromCircle(center: Offset.zero, radius: 150));
    canvas.save();
    canvas.scale(1.18, 122 / 150 * 1.18);
    canvas.drawCircle(Offset.zero, 127, cloud);
    canvas.restore();
    final wob = w.wobble && !reduced ? 2.6 : 0.0;
    final keys = <String>{};
    void place(String key, String kind, Offset target, double radius) {
      keys.add(key);
      final start =
          pos[key] ??
          Offset(
            kind == 'p'
                ? -110
                : kind == 'n'
                ? 0
                : 110,
            170,
          );
      final k = reduced ? 1.0 : 0.14;
      final now = start + (target - start) * k;
      pos[key] = now;
      paintBall(canvas, now, radius, th.particle(kind), th.color('pi'), particleSign(kind), th, fontSize: kind == 'e' ? 15 : radius * 1.25);
    }

    for (var i = 0; i < order.length; i++) {
      final d = total < 2 ? 0.0 : spacing * math.sqrt(i + 0.6);
      final a = i * 2.399;
      place('k$i${order[i]}', order[i], Offset(math.cos(a) * d + wob * math.sin(time * 0.04 + i * 2), math.sin(a) * d + wob * math.cos(time * 0.05 + i)), r);
    }
    for (var i = 0; i < w.e; i++) {
      final s = i * 2.399;
      final a = s + (reduced ? 0 : time * (0.00022 + 0.00005 * (i % 4)) * (i.isOdd ? 1 : -1));
      final d = 92 + 22 * math.sin(s * 3 + (reduced ? 0 : time * 0.0007));
      place('e$i', 'e', Offset(math.cos(a) * d * 1.18, math.sin(a) * d * 0.92), 9);
    }
    pos.removeWhere((k, _) => !keys.contains(k));
  }

  @override
  bool shouldRepaint(_AtomPainter old) => true;
}
