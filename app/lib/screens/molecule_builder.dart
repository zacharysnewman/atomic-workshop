// The Molecule Builder: place atoms from the inventory, join them by dragging or tapping, then collect the molecule.
// The workspace rules, messages and layout are in the Rust core (core/src/workspace.rs); this draws and passes on input.
import 'dart:async';
import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';
import 'package:flutter/scheduler.dart';

import '../game/shared.dart';
import '../game/state.dart';
import '../ui/palette.dart';
import '../ui/widgets.dart';
import 'viewer.dart';

class MoleculeBuilder extends StatefulWidget {
  const MoleculeBuilder({super.key, required this.game});
  final GameState game;

  @override
  State<MoleculeBuilder> createState() => _MoleculeBuilderState();
}

class _MoleculeBuilderState extends State<MoleculeBuilder> with SingleTickerProviderStateMixin {
  late final Ticker _ticker = createTicker((_) => _tick());
  int count = 1;
  int _resets = 0;
  ({int id, Offset grab, Offset start, bool moved})? _drag;
  int? _cand;
  int? _shake;
  Timer? _shakeTimer;

  GameState get game => widget.game;
  List<Json> get atoms => (game.ws['atoms'] as List).cast<Json>();
  List<Json> get bonds => (game.ws['bonds'] as List).cast<Json>();

  @override
  void initState() {
    super.initState();
    _ticker.start();
  }

  @override
  void dispose() {
    _ticker.dispose();
    _shakeTimer?.cancel();
    super.dispose();
  }

  void _tick() {
    if (atoms.isEmpty) return;
    final d = _drag;
    game.stepLayout(hold: d != null && d.moved ? d.id : null, times: context.feel.reducedMotion ? 30 : 1);
    setState(() {});
  }

  void _act(Map<String, Object?> action) {
    final r = game.act(action);
    if (r['shake'] != null) {
      _shake = r['shake'] as int;
      _shakeTimer?.cancel();
      _shakeTimer = Timer(const Duration(milliseconds: 400), () => setState(() => _shake = null));
    }
  }

  Json? _atomAt(Offset p) {
    for (final a in atoms.reversed) {
      final r = Shared.data.bySymbol[a['el']]!.radius;
      if ((Offset((a['x'] as num).toDouble(), (a['y'] as num).toDouble()) - p).distance <= r + 6) return a;
    }
    return null;
  }

  int? _bondAt(Offset p) {
    for (var i = 0; i < bonds.length; i++) {
      final a = _pos(bonds[i]['a'] as int), b = _pos(bonds[i]['b'] as int);
      final ab = b - a;
      final len2 = ab.distanceSquared;
      final k = len2 == 0 ? 0.0 : (((p - a).dx * ab.dx + (p - a).dy * ab.dy) / len2).clamp(0.0, 1.0);
      if ((a + ab * k - p).distance < 22) return i;
    }
    return null;
  }

  Offset _pos(int id) {
    final a = atoms.firstWhere((a) => a['id'] == id);
    return Offset((a['x'] as num).toDouble(), (a['y'] as num).toDouble());
  }

  @override
  Widget build(BuildContext context) {
    final th = context.theme;
    final view = game.view;
    if (game.countResets != _resets) {
      _resets = game.countResets;
      count = 1;
    }
    final max = (view['max'] as num).toInt();
    count = count.clamp(1, math.max(1, max));
    final ready = view['ready'] as Json?;
    final readyM = ready == null ? null : Shared.data.byId[ready['molecule']];
    final won = game.ws['won'] as Json?;
    final wonM = won == null ? null : Shared.data.byId[won['molecule']];
    final sel = game.ws['sel'] as int?;
    void say(String s) => setState(() => game.msgM = s);
    final bonding = Shared.data.elements.where((e) => e.connectionPoints != null && game.own.contains(e.symbol)).toList();

    return SingleChildScrollView(
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Panel(
            padding: EdgeInsets.zero,
            child: SizedBox(
              height: 320,
              child: LayoutBuilder(
                builder: (context, box) {
                  game.resizeWorkspace(box.maxWidth, box.maxHeight);
                  return Semantics(
                    label: t('molecule.workspace'),
                    child: GestureDetector(
                      behavior: HitTestBehavior.opaque,
                      onPanStart: (d) {
                        final a = _atomAt(d.localPosition);
                        if (a == null) return;
                        final p = _pos(a['id'] as int);
                        _drag = (id: a['id'] as int, grab: p - d.localPosition, start: d.localPosition, moved: false);
                      },
                      onPanUpdate: (d) {
                        final g = _drag;
                        if (g == null) return;
                        final moved = g.moved || (d.localPosition - g.start).distance > 7;
                        _drag = (id: g.id, grab: g.grab, start: g.start, moved: moved);
                        if (moved) {
                          final to = d.localPosition + g.grab;
                          _cand = game.drag(g.id, to.dx, to.dy);
                          setState(() {});
                        }
                      },
                      onPanEnd: (_) {
                        final g = _drag, c = _cand;
                        _drag = null;
                        _cand = null;
                        if (g == null) return;
                        if (!g.moved) {
                          _act({'kind': 'tapAtom', 'id': g.id});
                        } else if (c != null) {
                          _act({'kind': 'join', 'a': g.id, 'b': c});
                        }
                      },
                      onPanCancel: () {
                        _drag = null;
                        _cand = null;
                      },
                      onTapUp: (d) {
                        final a = _atomAt(d.localPosition);
                        if (a != null) {
                          _act({'kind': 'tapAtom', 'id': a['id']});
                          return;
                        }
                        final b = _bondAt(d.localPosition);
                        if (b != null) _act({'kind': 'tapBond', 'index': b});
                      },
                      child: Stack(
                        children: [
                          Positioned.fill(
                            child: CustomPaint(
                              painter: _WorkspacePainter(
                                atoms: atoms,
                                bonds: bonds,
                                view: view,
                                th: th,
                                sel: sel,
                                ringed: ((won?['ids'] as List?) ?? const []).cast<int>(),
                                shake: _shake,
                                link: _drag != null && _cand != null ? (_pos(_drag!.id), _pos(_cand!)) : null,
                              ),
                            ),
                          ),
                          if (atoms.isEmpty)
                            Center(
                              child: Text(
                                t('molecule.placeHint'),
                                style: context.text(color: 'soft'),
                                textAlign: TextAlign.center,
                              ),
                            ),
                          // Each atom and bond can also be reached by a screen reader.
                          for (final a in (view['atoms'] as List).cast<Json>())
                            _Target(
                              at: _pos(a['id'] as int),
                              r: (a['r'] as num).toDouble(),
                              label: a['label'] as String,
                              selected: sel == a['id'],
                              onTap: () => _act({'kind': 'tapAtom', 'id': a['id']}),
                            ),
                        ],
                      ),
                    ),
                  );
                },
              ),
            ),
          ),
          const SizedBox(height: 8),
          if (wonM != null)
            Panel(
              fill: 'card',
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '${wonM.name}, ${sub(wonM.formula)}',
                    style: context.text(size: 18, color: 'dark', weight: FontWeight.w700),
                  ),
                  const SizedBox(height: 4),
                  Text(wonM.fact, style: context.text(size: 14, color: 'dark')),
                  const SizedBox(height: 4),
                  Text(game.msgM, style: context.text(size: 14, color: 'deep')),
                  const SizedBox(height: 8),
                  GameButton(label: t('molecule.see3d'), primary: true, onPressed: () => showViewer(context, wonM)),
                ],
              ),
            )
          else
            Semantics(
              liveRegion: true,
              child: Text(
                game.msgM,
                key: const Key('msgM'),
                style: context.text(size: 15, color: 'soft'),
              ),
            ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              GameButton(
                key: const Key('collectM'),
                label: readyM != null && view['known'] == true
                    ? t('molecule.collectNamed', {'count': count, 'name': readyM.name.toLowerCase()})
                    : count > 1
                    ? t('molecule.collectMany', {'count': count})
                    : t('molecule.collect'),
                primary: true,
                silent: true,
                onPressed: () => _act({'kind': 'collect', 'count': count}),
              ),
              GameButton(label: t('molecule.undo'), silent: true, onPressed: view['canUndo'] == true ? () => _act({'kind': 'undo'}) : null),
              GameButton(label: t('molecule.remove'), silent: true, onPressed: sel != null ? () => _act({'kind': 'remove'}) : null),
              GameButton(label: t('molecule.clear'), silent: true, onPressed: atoms.isNotEmpty ? () => _act({'kind': 'clear'}) : null),
            ],
          ),
          const SizedBox(height: 8),
          CountStepper(
            value: count,
            max: max,
            onChanged: (n) => setState(() => count = n),
            say: say,
            fewest: t('molecule.fewest'),
            most: (m) => readyM == null
                ? t('molecule.finishFirst')
                : m == 1
                ? t('molecule.noSpare', {'name': readyM.name.toLowerCase()})
                : t('molecule.most', {'max': m, 'more': m - 1}),
            maxLabel: t('molecule.countMax'),
          ),
          const SizedBox(height: 10),
          Text(t('molecule.palette'), style: context.text(size: 14, color: 'soft')),
          const SizedBox(height: 6),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final e in bonding) _AddAtom(symbol: e.symbol, count: game.atoms[e.symbol] ?? 0, onTap: () => _act({'kind': 'add', 'el': e.symbol})),
            ],
          ),
        ],
      ),
    );
  }
}

class _AddAtom extends StatelessWidget {
  const _AddAtom({required this.symbol, required this.count, required this.onTap});
  final String symbol;
  final int count;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final look = context.theme.element(symbol);
    final name = Shared.data.bySymbol[symbol]!.name.toLowerCase();
    return Semantics(
      button: true,
      label: t('collection.addLabel', {'name': name, 'count': count}),
      excludeSemantics: true,
      child: InkWell(
        key: Key('add-$symbol'),
        onTap: onTap,
        customBorder: const CircleBorder(),
        child: Opacity(
          opacity: count > 0 ? 1 : 0.45,
          child: Container(
            width: 52,
            height: 52,
            alignment: Alignment.center,
            decoration: BoxDecoration(color: look.fill, shape: context.theme.pixel ? BoxShape.rectangle : BoxShape.circle),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Text(
                  symbol,
                  style: TextStyle(fontFamily: context.theme.font, color: look.ink, fontSize: 18, fontWeight: FontWeight.w700, height: 1),
                ),
                Text(
                  '$count',
                  style: TextStyle(fontFamily: context.theme.font, color: look.ink, fontSize: 11),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// An invisible button over an atom, for screen readers and keyboards.
class _Target extends StatelessWidget {
  const _Target({required this.at, required this.r, required this.label, required this.selected, required this.onTap});
  final Offset at;
  final double r;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Positioned(
    left: at.dx - r,
    top: at.dy - r,
    width: r * 2,
    height: r * 2,
    child: Semantics(
      button: true,
      selected: selected,
      label: label,
      onTap: onTap,
      child: const ExcludeSemantics(child: IgnorePointer(child: SizedBox.expand())),
    ),
  );
}

class _WorkspacePainter extends CustomPainter {
  _WorkspacePainter({
    required this.atoms,
    required this.bonds,
    required this.view,
    required this.th,
    required this.sel,
    required this.ringed,
    required this.shake,
    required this.link,
  });
  final List<Json> atoms;
  final List<Json> bonds;
  final Json view;
  final AppTheme th;
  final int? sel;
  final List<int> ringed;
  final int? shake;
  final (Offset, Offset)? link;

  static const offsets = {
    1: [0.0],
    2: [-9.0, 9.0],
    3: [-12.0, 0.0, 12.0],
  };

  @override
  void paint(Canvas canvas, Size size) {
    final pos = {for (final a in atoms) a['id'] as int: Offset((a['x'] as num).toDouble(), (a['y'] as num).toDouble())};
    final sun = th.color('sun');
    if (link != null) {
      final p = Paint()
        ..color = sun
        ..strokeWidth = 8
        ..strokeCap = StrokeCap.round;
      final (a, b) = link!;
      final d = b - a;
      final n = (d.distance / 16).floor();
      for (var i = 0; i < n; i++) {
        final s = a + d * (i / n);
        canvas.drawLine(s, s + d * (3 / d.distance), p);
      }
    }
    for (final b in bonds) {
      final a = pos[b['a']]!, c = pos[b['b']]!;
      final o = (b['o'] as num).toInt();
      final l = (c - a).distance == 0 ? 1.0 : (c - a).distance;
      final nrm = Offset(-(c.dy - a.dy) / l, (c.dx - a.dx) / l);
      final p = Paint()
        ..color = th.color('bond')
        ..strokeWidth = o == 3 ? 8 : 11
        ..strokeCap = StrokeCap.round;
      for (final off in offsets[o]!) {
        canvas.drawLine(a + nrm * off, c + nrm * off, p);
      }
    }
    final views = {for (final v in (view['atoms'] as List).cast<Json>()) v['id'] as int: v};
    for (final a in atoms) {
      final id = a['id'] as int;
      final v = views[id];
      if (v == null) continue;
      final look = th.element(a['el'] as String);
      final r = (v['r'] as num).toDouble();
      var c = pos[id]!;
      if (shake == id) c += Offset(math.sin(DateTime.now().millisecondsSinceEpoch / 30) * 5, 0);
      if (ringed.contains(id) || sel == id) {
        canvas.drawCircle(
          c,
          r + 9,
          Paint()
            ..color = sun
            ..style = PaintingStyle.stroke
            ..strokeWidth = 5,
        );
      }
      for (final k in (v['knobs'] as List).cast<num>()) {
        final d = Offset(math.cos(k.toDouble()), math.sin(k.toDouble()));
        canvas.drawLine(
          c + d * (r - 4),
          c + d * (r + 9),
          Paint()
            ..color = sun
            ..strokeWidth = 11
            ..strokeCap = StrokeCap.round,
        );
        canvas.drawCircle(c + d * (r + 10), 8, Paint()..color = sun);
      }
      final el = a['el'] as String;
      paintBall(canvas, c, r, look.fill, look.ink, el, th, fontSize: el.length > 1 ? r * 0.75 : r * 0.9);
    }
  }

  @override
  bool shouldRepaint(_WorkspacePainter old) => true;
}
