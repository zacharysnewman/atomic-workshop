// Screen effects from data/feedback.json: shake, flash and sparks, played when `feel()` runs an action.
// Off with the Screen effects setting and under reduced motion (Feel.fxOn), as on the web.
import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';
import 'package:flutter/scheduler.dart';

import '../game/feel.dart';
import 'widgets.dart';

class Effects extends StatefulWidget {
  const Effects({super.key, required this.feel, required this.child});
  final Feel feel;
  final Widget child;

  @override
  State<Effects> createState() => _EffectsState();
}

class _EffectsState extends State<Effects> with SingleTickerProviderStateMixin {
  late final Ticker _ticker = createTicker(_tick);
  final _rand = math.Random();
  final _sparks = <({Offset dir, double dist, double life, int colour})>[];
  double _age = 0, _shake = 0, _flash = 0, _flashFor = 1;
  Duration _last = Duration.zero;
  Offset? _at;

  @override
  void initState() {
    super.initState();
    widget.feel.addListener(_play);
  }

  @override
  void dispose() {
    widget.feel.removeListener(_play);
    _ticker.dispose();
    super.dispose();
  }

  void _play() {
    final e = widget.feel.last;
    if (e == null || !widget.feel.fxOn) return;
    final p = e.plan;
    if (p.shake == 0 && p.flash == 0 && p.sparks == 0) return;
    _shake = math.max(_shake, p.shake);
    if (p.flash > 0) _flash = _flashFor = p.flash / 1000;
    _at = e.at;
    _sparks.clear();
    for (var i = 0; i < p.sparks; i++) {
      final a = i / p.sparks * math.pi * 2 + _rand.nextDouble() * 0.6;
      _sparks.add((dir: Offset(math.cos(a), math.sin(a)), dist: 28 + _rand.nextDouble() * 34, life: 0.42 + _rand.nextDouble() * 0.2, colour: i % 4));
    }
    _age = 0;
    _last = Duration.zero;
    if (!_ticker.isActive) _ticker.start();
  }

  void _tick(Duration d) {
    final dt = (d - _last).inMicroseconds / 1e6;
    _last = d;
    setState(() {
      _age += dt;
      _shake = math.max(0, _shake - dt * 30);
      _flash = math.max(0, _flash - dt);
    });
    if (_shake == 0 && _flash == 0 && _age > 0.7) _ticker.stop();
  }

  @override
  Widget build(BuildContext context) {
    final th = context.theme;
    final k = _shake;
    final colours = [th.color('sun'), th.particle('p'), th.particle('e'), th.particle('n')];
    return Stack(
      children: [
        Transform.translate(offset: k > 0 ? Offset((_rand.nextDouble() * 2 - 1) * k, (_rand.nextDouble() * 2 - 1) * k) : Offset.zero, child: widget.child),
        if (_flash > 0)
          Positioned.fill(
            child: IgnorePointer(
              child: ColoredBox(color: th.color('sun').withValues(alpha: 0.12 * _flash / _flashFor)),
            ),
          ),
        if (_sparks.isNotEmpty && _age < 0.7)
          Positioned.fill(
            child: IgnorePointer(child: CustomPaint(painter: _SparkPainter(_sparks, _age, _at, colours))),
          ),
      ],
    );
  }
}

class _SparkPainter extends CustomPainter {
  _SparkPainter(this.sparks, this.age, this.at, this.colours);
  final List<({Offset dir, double dist, double life, int colour})> sparks;
  final double age;
  final Offset? at;
  final List<Color> colours;

  @override
  void paint(Canvas canvas, Size size) {
    final c = at ?? Offset(size.width / 2, size.height * 0.4);
    for (final s in sparks) {
      final k = (age / s.life).clamp(0.0, 1.0);
      if (k >= 1) continue;
      final ease = 1 - math.pow(1 - k, 3).toDouble();
      final r = 4 * (1 - 0.8 * k);
      canvas.drawCircle(c + s.dir * s.dist * ease, r, Paint()..color = colours[s.colour].withValues(alpha: 1 - k));
    }
  }

  @override
  bool shouldRepaint(_SparkPainter old) => true;
}
