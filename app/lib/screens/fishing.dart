// Fishing: sail an endless ocean and fish for particles. The rules run in the Rust core (core/src/fishing.rs); Flame
// draws the ocean in perspective, as src/fishing/view.ts does on the web. Holding anywhere on the water sails, and the
// drag from where the finger landed steers. Letting go stops the boat, and the line can be cast once it has stopped.
import 'dart:math' as math;

import 'package:flame/game.dart';
import 'package:material_ui/material_ui.dart' hide Image;
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';

import '../core.dart' as core;
import '../game/feel.dart';
import '../game/shared.dart';
import '../game/state.dart';
import '../ui/palette.dart';
import '../ui/widgets.dart';

/// The tuning numbers (data/rules.json), including the drawing numbers in `view`.
Json get _rules => Shared.data.fishing;
Json get _view => _rules['view'] as Json;
double _v(String k) => (_view[k] as num).toDouble();

/// Each particle's name in data/rules.json.
const _rule = {'p': 'proton', 'n': 'neutron', 'e': 'electron'};
double _per(Json m, String k) => (m[_rule[k]] as num).toDouble();

/// The drag, in pixels, at which the drawn knob reaches the edge of its ring.
const _knob = 36.0;

double _hash(int a, int b) {
  final v = math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - v.floorToDouble();
}

/// A point on the ocean as drawn: where it is on screen, its scale, how squashed the ground is there, and how far ahead it is.
class OceanPoint {
  OceanPoint(this.x, this.y, this.s, this.k, this.z);
  final double x, y, s, k, z;
  Offset get o => Offset(x, y);
}

class _Spark {
  _Spark(this.pos, this.vel, this.color);
  Offset pos;
  Offset vel;
  final Color color;
  double age = 0;
}

class _Popup {
  _Popup(this.text, this.color, this.pos);
  final String text;
  final Color color;
  final Offset pos;
  double age = 0;
}

class FishingGame extends FlameGame {
  FishingGame({required this.state, required this.theme, required this.onChange}) {
    game = core.call<Json>('fishNew', {'seed': DateTime.now().millisecondsSinceEpoch & 0x7fffffff, 'calm': state.feel.reducedMotion});
    schools = core.call<List>('fishSchools', {'game': game, 'range': _v('range')}).cast<Json>();
  }

  final GameState state;
  AppTheme theme;
  final VoidCallback onChange;
  late Json game;
  late List<Json> schools;
  String message = t('fishing.howTo');

  /// Where the finger first landed and where it is now, in view units, while it is down.
  Offset? origin, at;
  final keys = <String>{};
  bool act = false;
  final _trail = <Offset>[];
  final _sparks = <_Spark>[];
  final _popups = <_Popup>[];
  double _shake = 0, _shakeLeft = 0;
  final _rand = math.Random();

  double get width => _v('width');

  /// The view is a fixed width of the ocean; its height follows the shape of the screen.
  double get height => size.x > 0 && size.y > 0 ? width * size.y / size.x : width * 16 / 9;
  double get horizon => height * _v('horizon');
  double get focal => (_v('boatAt') * height - horizon) * _v('behind') / _v('camera');
  bool get calm => game['calm'] == true;
  double _g(String k) => (game[k] as num).toDouble();
  Json get line => game['line'] as Json;
  String get lineState => line['state'] as String;

  OceanPoint? project(double wx, double wy) {
    final z = _g('y') - wy;
    final zc = z + _v('behind');
    if (zc < 30) return null;
    final s = focal / zc;
    return OceanPoint(width / 2 + (wx - _g('x')) * s, horizon + _v('camera') * s, s, math.min(1, _v('camera') / zc), z);
  }

  double _fog(OceanPoint p) => (1 - p.z / _v('range')).clamp(0.0, 1.0);

  /// The main button: cast, pull in, hook, or reel when the marker is in the gold zone.
  void press() => act = true;

  void startHold() {
    if (_g('throttle') == 0) state.feel('sail', drawn: true);
  }

  Offset? get _steer {
    if (keys.isNotEmpty) {
      final x = (keys.contains('right') ? 1 : 0) - (keys.contains('left') ? 1 : 0);
      final y = (keys.contains('down') ? 1 : 0) - (keys.contains('up') ? 1 : 0);
      return Offset(x * 100.0, y * 100.0);
    }
    if (origin == null || at == null) return null;
    return (at! - origin!) * (size.x / width);
  }

  void _fx(Plan f, Offset p, {Color? color}) {
    for (var i = 0; i < f.sparks; i++) {
      final a = i / f.sparks * math.pi * 2 + _rand.nextDouble() * 0.5;
      final v = 50 + _rand.nextDouble() * 70;
      _sparks.add(_Spark(p, Offset(math.cos(a) * v, math.sin(a) * v), color ?? theme.color('sun')));
    }
    if (f.shake > 0 && f.shake >= _shake) {
      _shake = f.shake;
      _shakeLeft = 0.25;
    }
  }

  Offset _float() {
    if (lineState == 'idle') return Offset(width / 2, _v('boatAt') * height);
    return project((line['x'] as num).toDouble(), (line['y'] as num).toDouble())?.o ?? Offset(width / 2, _v('boatAt') * height);
  }

  @override
  void update(double dt) {
    super.update(dt);
    dt = math.min(dt, 0.05);
    final steer = _steer;
    final out = core.call<Json>('fishStep', {
      'game': game,
      'dt': dt,
      'input': {
        'steer': steer == null ? null : {'x': steer.dx, 'y': steer.dy},
        'act': act,
      },
      'range': _v('range'),
    });
    act = false;
    game = out['game'] as Json;
    schools = (out['schools'] as List).cast<Json>();
    _handle((out['events'] as List).cast<Json>(), out['say'] as String?);
    final here = Offset(_g('x'), _g('y'));
    if (_trail.isEmpty || (_trail.last - here).distance > 5) {
      _trail.add(here);
      if (_trail.length > _v('trail')) _trail.removeAt(0);
    }
    for (final p in _popups) {
      p.age += dt;
    }
    _popups.removeWhere((p) => p.age >= 1.2);
    for (final s in _sparks) {
      s.age += dt;
      s.pos += s.vel * dt;
      s.vel *= 0.92;
    }
    _sparks.removeWhere((s) => s.age >= 0.5);
    _shakeLeft = math.max(0, _shakeLeft - dt);
    if (lineState == 'reeling') onChange();
  }

  void _handle(List<Json> events, String? say) {
    if (say != null) message = say;
    final f = _float();
    var changed = false;
    for (final ev in events) {
      final k = ev['particle'] as String?;
      switch (ev['kind']) {
        case 'cast':
          _fx(state.feel('cast'), f);
        case 'lineIn' || 'sailedOff':
          state.feel('linein');
        case 'moving':
          state.feel('deny');
        case 'bite':
          _fx(state.feel('bite', drawn: true), f);
        case 'missed' || 'escape':
          _fx(state.feel('escape'), f);
        case 'hook':
          state.feel('hook');
        case 'reelHit':
          // Each hit rises in pitch, towards the catch.
          state.feel('hook', pitch: math.pow(2, (((_rules['reel'] as Json)['hits'] as num) - (ev['left'] as num)) / 6).toDouble());
        case 'reelMiss':
          state.feel('deny');
        case 'catch':
          final amount = (ev['amount'] as num).toInt();
          _fx(state.feel('catch', drawn: true), f, color: theme.particle(k!));
          state.caught(k, amount);
          _popups.add(_Popup(t('fishing.popup', {'count': particleWord(k, amount)}), theme.particle(k), f));
          changed = true;
      }
    }
    if (changed) state.refresh();
    if (events.isNotEmpty) onChange();
  }

  // ---------- drawing ----------
  @override
  void render(Canvas canvas) {
    super.render(canvas);
    canvas.save();
    canvas.scale(size.x / width, size.y / height);
    if (_shakeLeft > 0 && !calm) {
      final m = _shake * (_shakeLeft / 0.25);
      canvas.translate((_rand.nextDouble() * 2 - 1) * m, (_rand.nextDouble() * 2 - 1) * m);
    }
    final sea = theme.color('sea'), deep = theme.color('seaDeep');
    canvas.drawRect(
      Rect.fromLTWH(-10, horizon, width + 20, height - horizon + 10),
      Paint()
        ..shader = LinearGradient(
          colors: [sea, deep],
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
        ).createShader(Rect.fromLTWH(0, horizon, width, height - horizon)),
    );
    canvas.drawRect(
      Rect.fromLTWH(-10, -10, width + 20, horizon + 10),
      Paint()
        ..shader = LinearGradient(
          colors: [theme.color('sky'), sea],
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
        ).createShader(Rect.fromLTWH(0, 0, width, horizon)),
    );
    _waves(canvas);
    final sorted = [...schools]..sort((a, b) => (a['y'] as num).compareTo(b['y'] as num));
    for (final s in sorted) {
      _school(canvas, s);
    }
    _wake(canvas);
    final tip = _boat(canvas);
    _lineAndFloat(canvas, tip);
    for (final p in _popups) {
      final tp = TextPainter(
        text: TextSpan(
          text: p.text,
          style: TextStyle(
            fontFamily: theme.font,
            fontSize: 14 * theme.fontScale,
            color: p.color.withValues(alpha: 1 - p.age / 1.2),
          ),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      tp.paint(canvas, p.pos - Offset(tp.width / 2, tp.height / 2 + 20 + (calm ? 0 : p.age * 30)));
    }
    for (final s in _sparks) {
      canvas.drawRect(Rect.fromCenter(center: s.pos, width: 4, height: 4), Paint()..color = s.color.withValues(alpha: 1 - s.age / 0.5));
    }
    _joystick(canvas);
    canvas.restore();
  }

  void _waves(Canvas canvas) {
    final gap = _v('waveGap');
    final time = calm ? 0.0 : _g('time');
    final x0 = _g('x'), y0 = _g('y');
    final zNear = -(_v('behind') - _v('camera') * 0.5);
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round;
    final foam = theme.color('foam');
    for (var gy = ((y0 - _v('range')) / gap).floor(); gy <= ((y0 - zNear) / gap).ceil(); gy++) {
      final z = y0 - gy * gap;
      final s = focal / (z + _v('behind'));
      final half = width / 2 / s + gap;
      for (var gx = ((x0 - half) / gap).floor(); gx <= ((x0 + half) / gap).ceil(); gx++) {
        final r = _hash(gx, gy);
        final p = project((gx + r) * gap + math.sin(time * 0.8 + r * 6) * 3, (gy + _hash(gy, gx)) * gap);
        if (p == null) continue;
        final w = 7 * p.s;
        paint
          ..color = foam.withValues(alpha: 0.45 * _fog(p))
          ..strokeWidth = math.max(0.7, 1.4 * p.s);
        canvas.drawPath(
          Path()
            ..moveTo(p.x - w, p.y)
            ..quadraticBezierTo(p.x, p.y - w * 0.5 * p.k - 1, p.x + w, p.y),
          paint,
        );
      }
    }
  }

  void _oval(Canvas canvas, Offset c, double rx, double ry, Paint paint) =>
      canvas.drawOval(Rect.fromCenter(center: c, width: math.max(0.2, rx * 2), height: math.max(0.2, ry * 2)), paint);

  void _school(Canvas canvas, Json sc) {
    final x = (sc['x'] as num).toDouble(), y = (sc['y'] as num).toDouble(), r = (sc['r'] as num).toDouble();
    final p = project(x, y);
    if (p == null) return;
    final f = _fog(p);
    if (f <= 0) return;
    final shadow = theme.color('shadow');
    for (final (grow, a) in const [(1.25, 0.08), (1.05, 0.1), (0.85, 0.12)]) {
      _oval(canvas, p.o, r * grow * p.s, r * grow * p.s * p.k, Paint()..color = shadow.withValues(alpha: a * f));
    }
    final k = sc['kind'] as String;
    final members = (sc['members'] as num).toInt();
    final phase = (sc['phase'] as num).toDouble();
    final swim = calm ? 0.0 : _g('time') * _per(_view['swim'] as Json, k);
    final size = _per(_view['member'] as Json, k);
    final colour = theme.particle(k);
    for (var i = 0; i < members; i++) {
      final a = phase * math.pi * 2 + i * 2.39996 + swim;
      final rad = r * 0.8 * math.sqrt((i + 0.5) / members);
      final m = project(x + math.cos(a) * rad, y + math.sin(a) * rad * 0.8);
      if (m == null) continue;
      final rx = size * m.s, ry = rx * math.max(0.45, m.k);
      _oval(canvas, m.o, rx, ry, Paint()..color = shadow.withValues(alpha: 0.7 * f));
      _oval(canvas, m.o, rx * 0.8, ry * 0.8, Paint()..color = colour.withValues(alpha: 0.35 * f));
      if (k == 'e' && !calm) {
        final back = project(x + math.cos(a - 0.35) * rad, y + math.sin(a - 0.35) * rad * 0.8);
        if (back != null) {
          canvas.drawLine(
            m.o,
            back.o,
            Paint()
              ..color = shadow.withValues(alpha: 0.35 * f)
              ..strokeWidth = math.max(0.6, rx * 0.5),
          );
        }
      }
    }
  }

  Offset _dir(double h) => Offset(math.sin(h), -math.cos(h));

  void _wake(Canvas canvas) {
    final foam = theme.color('foam');
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round;
    OceanPoint? prev;
    for (var i = 0; i < _trail.length; i++) {
      final p = project(_trail[i].dx, _trail[i].dy);
      if (p != null && prev != null) {
        paint
          ..color = foam.withValues(alpha: 0.32 * (i / _trail.length) * _fog(p))
          ..strokeWidth = math.max(1, 1.5 * p.s);
        canvas.drawLine(prev.o, p.o, paint);
      }
      prev = p;
    }
    final along = _g('speed') / ((_rules['boat'] as Json)['top'] as num);
    if (along > 0.05) {
      final d = _dir(_g('heading'));
      final half = _v('boat') / 2;
      final stern = Offset(_g('x'), _g('y')) - d * half * 0.8;
      final len = 30 * along;
      for (final side in const [-1.0, 1.0]) {
        final perp = Offset(-d.dy, d.dx) * side;
        final a = project(stern.dx + perp.dx * 3, stern.dy + perp.dy * 3);
        final b = project(stern.dx - d.dx * len + perp.dx * len * 0.5, stern.dy - d.dy * len + perp.dy * len * 0.5);
        if (a == null || b == null) continue;
        paint
          ..color = foam.withValues(alpha: 0.65 * along)
          ..strokeWidth = math.max(1, 1.6 * a.s);
        canvas.drawLine(a.o, b.o, paint);
      }
    }
  }

  Path _hull(double s) => Path()
    ..moveTo(-24 * s, 6 * s)
    ..quadraticBezierTo(-26 * s, -26 * s, 0, -54 * s)
    ..quadraticBezierTo(26 * s, -26 * s, 24 * s, 6 * s)
    ..quadraticBezierTo(22 * s, 30 * s, 0, 36 * s)
    ..quadraticBezierTo(-22 * s, 30 * s, -24 * s, 6 * s)
    ..close();

  Offset _boat(Canvas canvas) {
    final h = _g('heading');
    final p = project(_g('x'), _g('y'))!;
    final ahead = project(_g('x') + _dir(h).dx * 10, _g('y') + _dir(h).dy * 10)!;
    final angle = math.atan2(ahead.x - p.x, -(ahead.y - p.y));
    final u = _v('boat') / 90 * p.s;
    canvas.save();
    canvas.translate(p.x, p.y);
    canvas.rotate(angle);
    canvas.scale(u, u);
    _oval(canvas, const Offset(4, 34), 30, 10, Paint()..color = theme.color('shadow').withValues(alpha: 0.35));
    canvas.drawPath(_hull(1), Paint()..color = theme.color('hull'));
    canvas.drawPath(_hull(0.86), Paint()..color = theme.color('deck'));
    canvas.drawRect(const Rect.fromLTWH(-9, 8, 18, 12), Paint()..color = theme.color('sail'));
    canvas.drawCircle(const Offset(-4, 12), 5, Paint()..color = theme.color('dark'));
    canvas.restore();

    // Mast and sail stand upright on screen. The sail goes up as the throttle opens and comes down to stop.
    final up = 0.18 + 0.82 * _g('throttle');
    final mast = Offset(p.x + math.sin(angle) * 6 * u, p.y - math.cos(angle) * 6 * u);
    final top = mast.translate(0, -110 * u);
    final boom = angle + math.pi - 0.7;
    final back = Offset(mast.dx + math.sin(boom) * 36 * u, mast.dy - math.cos(boom) * 36 * u);
    final head = mast.translate(0, -110 * u * up);
    final hull = theme.color('hull');
    canvas.drawPath(
      Path()
        ..moveTo(head.dx, head.dy)
        ..quadraticBezierTo(back.dx + (head.dx - mast.dx) * 0.2 + 18 * u * up, (head.dy + back.dy) / 2, back.dx, back.dy - 4 * u)
        ..lineTo(mast.dx, mast.dy - 4 * u)
        ..close(),
      Paint()..color = theme.color('sail'),
    );
    final spar = Paint()
      ..color = hull
      ..strokeWidth = math.max(1.4, 3 * u)
      ..strokeCap = StrokeCap.round;
    canvas.drawLine(mast, top, spar);
    canvas.drawLine(mast.translate(0, -4 * u), back.translate(0, -4 * u), spar);
    canvas.drawPath(
      Path()
        ..moveTo(top.dx, top.dy)
        ..lineTo(top.dx + 12 * u, top.dy + 4 * u)
        ..lineTo(top.dx, top.dy + 8 * u)
        ..close(),
      Paint()..color = theme.color('red'),
    );

    final seat = Offset(p.x + (math.cos(angle) * -4 - math.sin(angle) * 12) * u, p.y + (math.sin(angle) * -4 + math.cos(angle) * 12) * u);
    final f = lineState == 'idle' ? null : project((line['x'] as num).toDouble(), (line['y'] as num).toDouble());
    final toward = f != null ? math.atan2(f.y - seat.dy, f.x - seat.dx) : angle - math.pi;
    final tip = Offset(seat.dx + math.cos(toward) * 40 * u, seat.dy + math.sin(toward) * 40 * u - 10 * u);
    canvas.drawLine(
      seat,
      tip,
      Paint()
        ..color = hull
        ..strokeWidth = math.max(1, 2.2 * u),
    );
    return tip;
  }

  void _lineAndFloat(Canvas canvas, Offset rod) {
    if (lineState == 'idle') return;
    final p = project((line['x'] as num).toDouble(), (line['y'] as num).toDouble());
    if (p == null) return;
    final time = calm ? 0.0 : _g('time');
    final biting = lineState == 'bite', reeling = lineState == 'reeling';
    final tug = reeling && !calm ? math.sin(_g('time') * 23) * 1.5 : 0.0;
    final bob = biting ? 2.5 + (math.sin(time * 18)).abs() * 2 : math.sin(time * 2.6);
    final c = Offset(p.x + tug, p.y + bob);
    final r = math.max(2.2, 3.2 * p.s);
    final foam = theme.color('foam');
    final ring = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1;
    _oval(canvas, p.o.translate(0, 1), r * 3, r * 3 * p.k, ring..color = foam.withValues(alpha: 0.6));
    if (biting || reeling) _oval(canvas, p.o.translate(0, 1), r * 5, r * 5 * p.k, ring..color = foam.withValues(alpha: 0.35));
    canvas.drawPath(
      Path()
        ..moveTo(rod.dx, rod.dy)
        ..quadraticBezierTo((rod.dx + c.dx) / 2, math.max(rod.dy, c.dy) + (reeling ? 0 : 10), c.dx, c.dy - r),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 0.9
        ..color = foam,
    );
    canvas.drawArc(Rect.fromCircle(center: c, radius: r), math.pi, math.pi, true, Paint()..color = theme.color('red'));
    canvas.drawArc(Rect.fromCenter(center: c, width: r * 2, height: r * 1.2), 0, math.pi, true, Paint()..color = theme.color('sail'));
    if (biting) {
      final cy = c.dy - r - 14;
      final left = (line['left'] as num).toDouble() / ((_rules['bite'] as Json)['window'] as num);
      canvas.drawArc(
        Rect.fromCircle(center: Offset(c.dx, cy), radius: 10),
        -math.pi / 2,
        math.pi * 2 * math.max(0, left),
        false,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2.5
          ..color = theme.color('sun'),
      );
      final tp = TextPainter(
        text: TextSpan(
          text: '!',
          style: TextStyle(fontFamily: theme.font, fontSize: 13 * theme.fontScale, fontWeight: FontWeight.w700, color: theme.color('sun')),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      tp.paint(canvas, Offset(c.dx - tp.width / 2, cy - tp.height / 2));
    }
  }

  void _joystick(Canvas canvas) {
    if (origin == null || at == null) return;
    final d = at! - origin!;
    final len = d.distance;
    final knob = origin! + (len > _knob ? d * (_knob / len) : d);
    canvas.drawCircle(origin!, _knob, Paint()..color = theme.color('shadow').withValues(alpha: 0.18));
    canvas.drawCircle(
      origin!,
      _knob,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..color = theme.color('foam').withValues(alpha: 0.55),
    );
    canvas.drawCircle(knob, 14, Paint()..color = theme.color('card').withValues(alpha: 0.9));
  }
}

/// The Fishing tab: the ocean, the catch for this trip, the reel meter, the message and the main button.
class Fishing extends StatefulWidget {
  const Fishing({super.key, required this.game, required this.active});
  final GameState game;
  final bool active;

  @override
  State<Fishing> createState() => FishingState();
}

class FishingState extends State<Fishing> {
  late final FishingGame g = FishingGame(state: widget.game, theme: AppTheme.byId(null), onChange: _redraw);

  /// Redraws the controls. The game steps during a frame, so a change found then is shown after the frame.
  void _redraw() {
    if (!mounted) return;
    if (SchedulerBinding.instance.schedulerPhase == SchedulerPhase.persistentCallbacks) {
      SchedulerBinding.instance.addPostFrameCallback((_) {
        if (mounted) setState(() {});
      });
    } else {
      setState(() {});
    }
  }

  final _focus = FocusNode();

  @override
  void didUpdateWidget(Fishing oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (!widget.active) {
      g.origin = g.at = null;
      g.keys.clear();
    } else if (!oldWidget.active) {
      // The ocean fills the screen: put the keyboard on it, so the arrow keys sail at once.
      _focus.requestFocus();
    }
  }

  @override
  void dispose() {
    _focus.dispose();
    super.dispose();
  }

  static String? _keyName(LogicalKeyboardKey k) => switch (k) {
    LogicalKeyboardKey.arrowLeft || LogicalKeyboardKey.keyA => 'left',
    LogicalKeyboardKey.arrowRight || LogicalKeyboardKey.keyD => 'right',
    LogicalKeyboardKey.arrowUp || LogicalKeyboardKey.keyW => 'up',
    LogicalKeyboardKey.arrowDown || LogicalKeyboardKey.keyS => 'down',
    _ => null,
  };

  KeyEventResult _key(FocusNode _, KeyEvent e) {
    final name = _keyName(e.logicalKey);
    if (name != null) {
      if (e is KeyDownEvent) {
        if (g.keys.isEmpty) g.startHold();
        g.keys.add(name);
      } else if (e is KeyUpEvent) {
        g.keys.remove(name);
      }
      return KeyEventResult.handled;
    }
    if (e.logicalKey == LogicalKeyboardKey.escape) {
      if (e is KeyDownEvent) widget.game.leaveFishing();
      return KeyEventResult.handled;
    }
    if (e.logicalKey == LogicalKeyboardKey.space || e.logicalKey == LogicalKeyboardKey.enter) {
      if (e is KeyDownEvent) g.press();
      return KeyEventResult.handled;
    }
    return KeyEventResult.ignored;
  }

  @override
  Widget build(BuildContext context) {
    g.theme = context.theme;
    final th = context.theme;
    final state = g.lineState;
    final label = t(switch (state) {
      'idle' => 'fishing.cast',
      'waiting' => 'fishing.pullIn',
      _ => 'fishing.reel',
    });
    final trip = (g.game['trip'] as Map).cast<String, num>();
    return ColoredBox(
      color: th.color('seaDeep'),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 640),
          child: Stack(
            children: [
              Positioned.fill(
                child: Focus(
                  focusNode: _focus,
                  onKeyEvent: _key,
                  child: Semantics(
                    label: t('fishing.ocean'),
                    child: LayoutBuilder(
                      builder: (context, box) {
                        Offset toView(Offset p) => Offset(p.dx / box.maxWidth * g.width, p.dy / box.maxHeight * g.height);
                        return Listener(
                          key: const Key('ocean'),
                          onPointerDown: (e) {
                            _focus.requestFocus();
                            if (g.origin != null) return;
                            g.origin = g.at = toView(e.localPosition);
                            g.startHold();
                          },
                          onPointerMove: (e) => g.at = toView(e.localPosition),
                          onPointerUp: (_) => g.origin = g.at = null,
                          onPointerCancel: (_) => g.origin = g.at = null,
                          child: GameWidget(game: g),
                        );
                      },
                    ),
                  ),
                ),
              ),
              // The controls sit on the ocean, clear of the notch and the home bar.
              Positioned.fill(
                child: SafeArea(
                  child: Padding(
                    padding: const EdgeInsets.all(12),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            GameButton(
                              key: const Key('fish-back'),
                              label: t('fishing.back'),
                              semantics: t('fishing.backLabel'),
                              onPressed: widget.game.leaveFishing,
                            ),
                            const SizedBox(width: 12),
                            // The trip card shrinks to fit beside Back on a narrow phone.
                            Expanded(
                              child: FittedBox(
                                fit: BoxFit.scaleDown,
                                alignment: Alignment.topRight,
                                child: IgnorePointer(
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                                    decoration: th.fill('card', radius: th.corners(12), border: th.border()),
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Text(t('fishing.trip'), style: context.text(size: 12, color: 'dark')),
                                        Row(
                                          mainAxisSize: MainAxisSize.min,
                                          children: [
                                            for (final k in particles) ...[
                                              Dot(k),
                                              const SizedBox(width: 4),
                                              Text(
                                                '${trip[k]}',
                                                key: Key('trip-$k'),
                                                style: context.text(color: 'dark', weight: FontWeight.w700),
                                              ),
                                              const SizedBox(width: 10),
                                            ],
                                          ],
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                        const Spacer(),
                        if (g.message.isNotEmpty)
                          Semantics(
                            liveRegion: true,
                            child: Container(
                              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                              decoration: BoxDecoration(color: th.color('card').withValues(alpha: 0.9), borderRadius: th.corners(12)),
                              child: Text(
                                g.message,
                                key: const Key('fish-message'),
                                maxLines: 4,
                                overflow: TextOverflow.ellipsis,
                                style: context.text(size: 15, color: 'dark'),
                              ),
                            ),
                          ),
                        if (state == 'reeling') ...[const SizedBox(height: 8), _ReelMeter(line: g.line)],
                        const SizedBox(height: 8),
                        _ActButton(label: label, alert: state == 'bite', onPress: g.press),
                      ],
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

/// The reel meter: the gold zone, the marker sweeping back and forth, and how many good presses are done.
class _ReelMeter extends StatelessWidget {
  const _ReelMeter({required this.line});
  final Json line;

  @override
  Widget build(BuildContext context) {
    final th = context.theme;
    final k = line['particle'] as String;
    final size = _per((_rules['reel'] as Json)['zone'] as Json, k);
    final zone = (line['zone'] as num).toDouble(), marker = (line['marker'] as num).toDouble();
    final meter = (line['hits'] as num) / ((_rules['reel'] as Json)['hits'] as num);
    final inside = (marker - zone).abs() <= size / 2;
    return Semantics(
      label: t('fishing.meter'),
      value: '${(meter * 100).round()}%',
      child: LayoutBuilder(
        builder: (context, box) {
          final w = box.maxWidth;
          return Column(
            children: [
              Container(
                height: 22,
                decoration: th.fill(
                  'stage',
                  radius: th.corners(11),
                  border: Border.all(color: th.color('glow'), width: 2),
                ),
                child: Stack(
                  clipBehavior: Clip.none,
                  children: [
                    Positioned(
                      left: (zone - size / 2) * (w - 4),
                      width: size * (w - 4),
                      top: 0,
                      bottom: 0,
                      child: Container(
                        decoration: BoxDecoration(
                          color: th.color('sun').withValues(alpha: 0.45),
                          border: Border.symmetric(vertical: BorderSide(color: th.color('sun'), width: 2)),
                        ),
                      ),
                    ),
                    Positioned(
                      left: marker * (w - 4) - 3,
                      width: 6,
                      top: -2,
                      bottom: -2,
                      child: Container(
                        decoration: BoxDecoration(color: th.color(inside ? 'sun' : 'ink'), borderRadius: BorderRadius.circular(3)),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 6),
              ClipRRect(
                borderRadius: th.corners(4),
                child: SizedBox(
                  height: 8,
                  child: Stack(
                    children: [
                      Positioned.fill(child: ColoredBox(color: th.color('stage'))),
                      FractionallySizedBox(
                        widthFactor: meter.clamp(0.0, 1.0),
                        child: DecoratedBox(decoration: th.fill('go')),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

/// The main button. It acts the moment it is pressed, not on release, so timing a press in the gold zone is exact.
class _ActButton extends StatelessWidget {
  const _ActButton({required this.label, required this.alert, required this.onPress});
  final String label;
  final bool alert;
  final VoidCallback onPress;

  @override
  Widget build(BuildContext context) {
    final th = context.theme;
    return Semantics(
      button: true,
      label: label,
      excludeSemantics: true,
      onTap: onPress,
      child: Listener(
        key: const Key('fish-act'),
        onPointerDown: (_) => onPress(),
        child: Container(
          height: 52,
          width: double.infinity,
          alignment: Alignment.center,
          decoration: th.fill(
            'go',
            radius: th.corners(12),
            border: alert ? Border.all(color: th.color('sun'), width: 3) : th.border('goInk'),
          ),
          child: Text(
            label,
            style: context.text(size: 17, color: 'goInk', weight: FontWeight.w600),
          ),
        ),
      ),
    );
  }
}
