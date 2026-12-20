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
                      child: AtomStage(p: bench['p']!, n: bench['n']!, e: bench['e']!, verdict: v),
                    ),
                  ),
                  Positioned(
                    left: 10,
                    top: 10,
                    child: _NameCard(
                      stripe: symbol == null ? null : context.theme.element(symbol).fill,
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
                  if (game.protonGuide case final g?)
                    Positioned(
                      left: 0,
                      right: 0,
                      bottom: 10,
                      child: _ProtonGuide(have: bench['p']!, target: (g['target'] as num).toInt()),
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

/// The proton guide: dots up to the proton count of the element the level asks for next, filled as protons are added,
/// with the target ringed and extra protons in red. Same as `showGuide` in src/atomBuilder.ts.
class _ProtonGuide extends StatelessWidget {
  const _ProtonGuide({required this.have, required this.target});
  final int have, target;

  @override
  Widget build(BuildContext context) {
    final th = context.theme;
    final most = (Shared.data.atomLook['guideDots'] as num).toInt();
    final p = th.particle('p');
    Widget dot(int n) {
      final over = n > target;
      return Container(
        key: Key('guide-$n-${over ? 'over' : (n <= have ? 'on' : 'off')}'),
        width: 9,
        height: 9,
        margin: const EdgeInsets.all(1.5),
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: over ? th.color('red') : (n <= have ? p : null),
          border: over ? null : Border.all(color: n == target ? th.color('sun') : p, width: 2),
        ),
      );
    }

    return Semantics(
      label: t('atom.guide', {'have': have, 'target': target}),
      child: Center(
        child: FractionallySizedBox(
          widthFactor: 0.78,
          child: target <= most
              ? Wrap(alignment: WrapAlignment.center, children: [for (var n = 1; n <= math.min(math.max(target, have), most); n++) dot(n)])
              : Center(
                  child: Container(
                    width: 160,
                    height: 9,
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(5),
                      border: Border.all(color: p, width: 2),
                    ),
                    alignment: Alignment.centerLeft,
                    child: FractionallySizedBox(
                      widthFactor: math.min(1.0, have / target),
                      child: Container(color: have > target ? th.color('red') : p),
                    ),
                  ),
                ),
        ),
      ),
    );
  }
}

class _NameCard extends StatelessWidget {
  const _NameCard({required this.symbol, required this.name, required this.facts, this.stripe});

  /// The element's colour, as a stripe down the card's side, so each proton count looks different.
  final Color? stripe;
  final String symbol;
  final String name;
  final List<String> facts;

  @override
  Widget build(BuildContext context) {
    final th = context.theme;
    return ClipRRect(
      borderRadius: th.corners(10),
      child: Container(
        padding: const EdgeInsets.all(8),
        constraints: const BoxConstraints(maxWidth: 150),
        decoration: th.fill('card', radius: th.corners(10), border: th.border()),
        foregroundDecoration: stripe == null
            ? null
            : BoxDecoration(
                border: Border(left: BorderSide(color: stripe!, width: 6)),
              ),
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

/// The atom: a nucleus of protons and neutrons, with electrons on shells around it. New particles fly in.
/// It shows how close the atom is to stable and neutral, as the web game does (`src/atomBuilder.ts`): the nucleus shakes
/// harder the further off its neutrons are, empty places and loose electrons sit on the shells, and a stable nucleus
/// glows gold. The numbers come from the `atom` part of data/rules.json.
class AtomStage extends StatefulWidget {
  const AtomStage({super.key, required this.p, required this.n, required this.e, required this.verdict});
  final int p, n, e;
  final Json verdict;

  @override
  State<AtomStage> createState() => _AtomStageState();
}

class _AtomStageState extends State<AtomStage> with SingleTickerProviderStateMixin {
  late final Ticker _ticker = createTicker((d) => setState(() => _time = d.inMilliseconds.toDouble()));
  double _time = 0;
  final _pos = <String, Offset>{};
  final _rings = <double>[];
  double _settledAt = -1e9;
  bool _wasStable = false;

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
    final stable = widget.verdict['stable'] == true && widget.p > 0;
    if (stable && !_wasStable) _settledAt = _time;
    _wasStable = stable;
    return CustomPaint(painter: _AtomPainter(widget, _time, _pos, _rings, _time - _settledAt, context.theme, reduced));
  }
}

class _Seat {
  const _Seat(this.shell, this.slot, this.of, this.loose);
  final int shell, slot, of;
  final bool loose;
}

class _AtomPainter extends CustomPainter {
  _AtomPainter(this.w, this.time, this.pos, this.rings, this.sinceSettled, this.th, this.reduced);
  final AtomStage w;
  final double time;
  final Map<String, Offset> pos;
  final List<double> rings;
  final double sinceSettled;
  final AppTheme th;
  final bool reduced;

  static double _num(Object? v) => (v as num).toDouble();

  @override
  void paint(Canvas canvas, Size size) {
    final look = Shared.data.atomLook;
    final v = w.verdict;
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
    final spacing = math.min(13.5, _num(look['nucleusSize']) / math.sqrt(total + 1));
    final r = math.max(4.0, math.min(15.0, (spacing * 1.1).roundToDouble()));
    final nucleusR = total < 2 ? r : spacing * math.sqrt(total + 0.6) + r;
    final shake = _num(v['shake']);
    final off = (v['neutronsOff'] as num).toInt();
    final stable = v['stable'] == true && w.p > 0;
    final ready = v['collect'] != null;

    // Shells: where each electron and each empty place sits.
    final shells = (v['shells'] as List).cast<Json>();
    final seats = <_Seat>[];
    final ghosts = <_Seat>[];
    for (var k = 0; k < shells.length; k++) {
      final held = (shells[k]['held'] as num).toInt();
      final loose = (shells[k]['loose'] as num).toInt();
      final empty = (shells[k]['empty'] as num).toInt();
      final of = held + loose + empty;
      for (var j = 0; j < held + loose; j++) {
        seats.add(_Seat(k, j, of, j >= held));
      }
      for (var j = 0; j < empty; j++) {
        ghosts.add(_Seat(k, held + loose + j, of, false));
      }
    }
    final sh = look['shells'] as Json;
    final outer = _num(sh['outer']);
    double shellRadius(int k) {
      final inner = nucleusR + _num(sh['gap']);
      final n = shells.length;
      final step = n > 1 ? math.min(34.0, (outer - inner) / (n - 1)) : 0.0;
      return math.min(outer, inner + math.max(0.0, step) * k + (n == 1 ? 18 : 0));
    }

    final k = reduced ? 1.0 : 0.14;
    if (rings.length > shells.length) rings.removeRange(shells.length, rings.length);
    for (var i = 0; i < shells.length; i++) {
      final want = shellRadius(i);
      if (i == rings.length) {
        rings.add(want);
      } else {
        rings[i] += (want - rings[i]) * k;
      }
    }
    final er = look['electronRadius'] as Json;
    final room = <double>[
      for (var i = 0; i < shells.length; i++)
        2 * math.pi * shellRadius(i) / math.max(1, (shells[i]['held'] as num) + (shells[i]['loose'] as num) + (shells[i]['empty'] as num)) / 2.4,
      if (shells.length > 1) (shellRadius(1) - shellRadius(0)) * 0.48,
    ];
    final eR = math.max(_num(er['least']), math.min(_num(er['most']), room.fold(double.infinity, math.min)));

    // A golden glow behind a stable nucleus. It pops in, so settling is easy to see.
    if (stable) {
      final glow = look['glow'] as Json;
      final age = sinceSettled / 300;
      final pop = reduced || age >= 1 ? 1.0 : 1 + _num(glow['pop']) * (1 - age);
      final hr = nucleusR * _num(glow['nucleus']) * pop;
      final sun = th.color('sun');
      canvas.drawCircle(
        Offset.zero,
        hr,
        Paint()
          ..shader = RadialGradient(
            colors: [sun.withValues(alpha: 0.75), sun.withValues(alpha: 0)],
            stops: const [0.35, 1],
          ).createShader(Rect.fromCircle(center: Offset.zero, radius: hr)),
      );
    }
    // Rings, gold once the whole atom is stable and neutral.
    final ring = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = ready ? 2.5 : 1.5
      ..color = (ready ? th.color('sun') : th.particle('e')).withValues(alpha: ready ? 0.9 : 0.4);
    for (final rr in rings) {
      canvas.drawCircle(Offset.zero, rr, ring);
    }
    // Without motion, an unsettled nucleus gets a spiky outline instead of a shake.
    if (reduced && w.p > 0 && shake > 0) {
      final path = Path();
      const n = 18;
      for (var i = 0; i < n * 2; i++) {
        final a = i / (n * 2) * math.pi * 2;
        final rr = nucleusR + 4 + (i.isOdd ? shake * 10 : 0);
        final pt = Offset(math.cos(a) * rr, math.sin(a) * rr);
        i == 0 ? path.moveTo(pt.dx, pt.dy) : path.lineTo(pt.dx, pt.dy);
      }
      path.close();
      canvas.drawPath(
        path,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2
          ..strokeJoin = StrokeJoin.round
          ..color = th.color('red'),
      );
    }

    final keys = <String>{};
    void place(String key, String kind, Offset target, double radius, {double alpha = 1}) {
      keys.add(key);
      final start = pos[key] ?? Offset(kind == 'p' ? -110 : (kind == 'n' ? 0 : 110), 170);
      final now = start + (target - start) * k;
      pos[key] = now;
      final fill = th.particle(kind).withValues(alpha: alpha);
      paintBall(
        canvas,
        now,
        radius,
        fill,
        th.color('pi'),
        radius >= 7 ? particleSign(kind) : '',
        th,
        fontSize: kind == 'e' ? radius * 1.6 : radius * 1.25,
      );
    }

    // Shaking grows with how far the neutrons are from stable, and stops the moment they are right.
    final jig = reduced ? 0.0 : shake * _num((look['shake'] as Json)['most']);
    // Too few neutrons: the protons push apart. Too many: the extra neutrons sit loosely on the surface.
    final spread = off < 0 ? 1 + _num(look['protonSpread']) * shake : 1.0;
    final looseN = <int>{};
    var extra = math.max(0, off);
    for (var i = order.length - 1; i >= 0 && extra > 0; i--) {
      if (order[i] == 'n') {
        looseN.add(i);
        extra--;
      }
    }
    // Each particle is named by its kind and count ("p3" is the fourth proton), not by its place in the nucleus:
    // adding a neutron shifts the places, and the particles then glide to their new spots instead of flying in again.
    final seen = {'p': 0, 'n': 0};
    for (var i = 0; i < order.length; i++) {
      final name = '${order[i]}${seen[order[i]] = seen[order[i]]! + 1}';
      final isLoose = looseN.contains(i);
      final d = (total < 2 ? 0.0 : spacing * math.sqrt(i + 0.6)) * (order[i] == 'p' ? spread : 1);
      final out = isLoose ? math.max(nucleusR * _num(look['looseNeutronOut']) - d, 6.0) : 0.0;
      final a = i * 2.399;
      final j = jig * (isLoose ? 1.6 : 1);
      place(
        name,
        order[i],
        Offset(math.cos(a) * (d + out) + j * math.sin(time * 0.04 + i * 2), math.sin(a) * (d + out) + j * math.cos(time * 0.05 + i)),
        r,
      );
    }
    Offset seatAt(_Seat s, double wobble) {
      final spin = _num(sh['spin']);
      final turn = reduced ? 0.0 : time * spin * (s.shell.isOdd ? 1 : -1) / (1 + s.shell * 0.35);
      final a = turn + s.slot / s.of * math.pi * 2 + s.shell * 0.7;
      final rr = (s.shell < rings.length ? rings[s.shell] : shellRadius(s.shell)) + (s.loose ? _num(look['looseElectronOut']) + wobble : 0);
      return Offset(math.cos(a) * rr, math.sin(a) * rr);
    }

    // Empty places: dashed outlines where the missing electrons go.
    final ghostPaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.5
      ..color = th.particle('e').withValues(alpha: reduced ? 0.85 : 0.7 + 0.25 * math.sin(time * 0.004));
    for (final g in ghosts) {
      final c = seatAt(g, 0);
      for (var d = 0; d < 8; d++) {
        canvas.drawArc(Rect.fromCircle(center: c, radius: eR), d * math.pi / 4, math.pi / 7, false, ghostPaint);
      }
    }
    for (var i = 0; i < w.e && i < seats.length; i++) {
      final s = seats[i];
      // Loose electrons drift and flicker: they are not held as firmly as the rest.
      final drift = reduced ? 0.0 : math.sin(time * 0.006 + i) * 3;
      final alpha = s.loose ? (reduced ? 0.55 : 0.55 + 0.3 * math.sin(time * 0.02 + i)) : 1.0;
      place('e$i', 'e', seatAt(s, drift), eR.roundToDouble(), alpha: alpha);
    }
    pos.removeWhere((k, _) => !keys.contains(k));
  }

  @override
  bool shouldRepaint(_AtomPainter old) => true;
}
