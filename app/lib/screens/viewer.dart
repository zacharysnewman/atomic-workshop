// A 3D view of a finished molecule. Drag to turn it. It spins slowly unless the device asks for reduced motion.
// Positions and the shape description come from the Rust core (core/src/geometry.rs).
import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';
import 'package:flutter/scheduler.dart';

import '../core.dart' as core;
import '../game/shared.dart';
import '../ui/palette.dart';
import '../ui/widgets.dart';

Future<void> showViewer(BuildContext context, MoleculeInfo m) {
  final look = Look.of(context);
  return showDialog(
    context: context,
    barrierColor: look.theme.color('overlay'),
    builder: (_) => Look(theme: look.theme, feel: look.feel, child: _Viewer(m)),
  );
}

class _Viewer extends StatefulWidget {
  const _Viewer(this.m);
  final MoleculeInfo m;

  @override
  State<_Viewer> createState() => _ViewerState();
}

class _ViewerState extends State<_Viewer> with SingleTickerProviderStateMixin {
  late final Json graph = core.call<Json>('parseSmiles', {'smiles': widget.m.smiles});
  late final List<String> atoms = (graph['atoms'] as List).cast<String>();
  late final List<Json> bonds = (graph['bonds'] as List).cast<Json>();
  late final List<List<double>> pos;
  late final String shape = core.call<String>('describeShape', {'graph': graph});
  late final Ticker _ticker = createTicker((_) {
    if (_spin) setState(() => _yaw += 0.008);
  });
  double _yaw = 0.6, _pitch = -0.35;
  bool _spin = true;

  @override
  void initState() {
    super.initState();
    double r(String s) => Shared.data.bySymbol[s]!.radius;
    final lengths = [
      for (final b in bonds) {'a': b['a'], 'b': b['b'], 'length': (r(atoms[b['a'] as int]) + r(atoms[b['b'] as int])) * 0.95 - 4},
    ];
    pos = (core.call<List>('layout', {'graph': graph, 'lengths': lengths})).map((p) => (p as List).map((x) => (x as num).toDouble()).toList()).toList();
    _ticker.start();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (context.feel.reducedMotion) _spin = false;
  }

  @override
  void dispose() {
    _ticker.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final th = context.theme;
    final extent = pos.fold<double>(40, (m, p) => math.max(m, math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]) + 24));
    return Dialog(
      backgroundColor: Colors.transparent,
      insetPadding: const EdgeInsets.all(16),
      child: Panel(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              '${widget.m.name}, ${sub(widget.m.formula)}',
              style: context.text(size: 20, color: 'heading', weight: FontWeight.w700),
            ),
            const SizedBox(height: 8),
            Semantics(
              label: t('viewer.model'),
              child: GestureDetector(
                onPanStart: (_) {
                  _spin = false;
                  context.feel('tap', pitch: 0.8);
                },
                onPanUpdate: (d) => setState(() {
                  _yaw += d.delta.dx * 0.012;
                  _pitch = (_pitch + d.delta.dy * 0.012).clamp(-1.4, 1.4);
                }),
                child: AspectRatio(aspectRatio: 1, child: CustomPaint(painter: _MoleculePainter(atoms, bonds, pos, _yaw, _pitch, th, math.max(120, extent)))),
              ),
            ),
            Text(shape, style: context.text(size: 14, color: 'soft')),
            const SizedBox(height: 4),
            Text(widget.m.fact, style: context.text(size: 14)),
            const SizedBox(height: 4),
            Text(t('viewer.hint'), style: context.text(size: 12, color: 'soft')),
            const SizedBox(height: 10),
            GameButton(label: t('viewer.close'), primary: true, onPressed: () => Navigator.of(context).pop()),
          ],
        ),
      ),
    );
  }
}

class _MoleculePainter extends CustomPainter {
  _MoleculePainter(this.atoms, this.bonds, this.pos, this.yaw, this.pitch, this.th, this.half);
  final List<String> atoms;
  final List<Json> bonds;
  final List<List<double>> pos;
  final double yaw, pitch, half;
  final AppTheme th;

  (double, double, double) project(List<double> p) {
    final cy = math.cos(yaw), sy = math.sin(yaw);
    final x1 = p[0] * cy + p[2] * sy;
    final z1 = -p[0] * sy + p[2] * cy;
    final cp = math.cos(pitch), sp = math.sin(pitch);
    final y2 = p[1] * cp - z1 * sp;
    final z2 = p[1] * sp + z1 * cp;
    final k = 420 / (420 + z2);
    return (x1 * k, y2 * k, z2);
  }

  @override
  void paint(Canvas canvas, Size size) {
    final s = size.width / (half * 2);
    canvas.translate(size.width / 2, size.height / 2);
    canvas.scale(s);
    final pts = pos.map(project).toList();
    final items = <(double, void Function())>[];
    for (final b in bonds) {
      final (x1, y1, z1) = pts[b['a'] as int];
      final (x2, y2, z2) = pts[b['b'] as int];
      final o = (b['o'] as num).toInt();
      items.add((
        (z1 + z2) / 2 + 1,
        () {
          final l = math.max(1e-6, math.sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1)));
          final n = Offset(-(y2 - y1) / l, (x2 - x1) / l);
          final p = Paint()
            ..color = th.color('bond')
            ..strokeWidth = o == 1 ? 8 : 5
            ..strokeCap = StrokeCap.round;
          for (final off
              in o == 1
                  ? [0.0]
                  : o == 2
                  ? [-5.0, 5.0]
                  : [-7.0, 0.0, 7.0]) {
            canvas.drawLine(Offset(x1, y1) + n * off, Offset(x2, y2) + n * off, p);
          }
        },
      ));
    }
    for (var i = 0; i < atoms.length; i++) {
      final (x, y, z) = pts[i];
      final look = th.element(atoms[i]);
      final r = look.r * 0.62 * (420 / (420 + z));
      items.add((z, () => paintBall(canvas, Offset(x, y), r, look.fill, look.ink, atoms[i], th, fontSize: r * (atoms[i].length > 1 ? 0.75 : 0.9))));
    }
    // Furthest first, so nearer atoms cover the ones behind.
    items.sort((a, b) => b.$1.compareTo(a.$1));
    for (final i in items) {
      i.$2();
    }
  }

  @override
  bool shouldRepaint(_MoleculePainter old) => true;
}
