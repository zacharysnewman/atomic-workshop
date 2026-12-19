// The Particle Collector: move the collector under falling particles to collect them. It fires by itself.
// The game itself runs in the Rust core (core/src/collector.rs); Flame draws it and the effects.
import 'dart:math' as math;

import 'package:flame/game.dart';
import 'package:material_ui/material_ui.dart' hide Image;
import 'package:flutter/services.dart';

import '../core.dart' as core;
import '../game/feel.dart';
import '../game/shared.dart';
import '../game/state.dart';
import '../ui/palette.dart';
import '../ui/widgets.dart';

/// Game constants from the core: the arena size, the collector, particle sizes.
final Json constants = core.call<Json>('collectorConstants');
double _c(String k) => (constants[k] as num).toDouble();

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

/// The Flame game: steps the core's game each frame and draws it in the arena's own units.
class CollectorGame extends FlameGame {
  CollectorGame({required this.state, required this.theme, required this.onChange}) {
    game = core.call<Json>('createGame', {'seed': DateTime.now().millisecondsSinceEpoch & 0x7fffffff, 'calm': state.feel.reducedMotion});
  }

  final GameState state;
  AppTheme theme;
  final VoidCallback onChange;
  late Json game;
  String message = '';
  double? targetX;
  int dir = 0;
  final _sparks = <_Spark>[];
  final _popups = <_Popup>[];
  double _shake = 0, _shakeLeft = 0, _flashLeft = 0, _flashFor = 1, _freeze = 0, _recoil = 0;
  int _streak = 0;
  double _streakUntil = 0;
  final _rand = math.Random();

  String get status => game['status'] as String;
  double get width => _c('width');
  double get height => _c('height');
  bool get calm => game['calm'] == true;

  void begin() {
    game = core.call<Json>('startGame', {'game': game});
    _fx(state.feel('start', drawn: true));
    _sparks.clear();
    _popups.clear();
    message = t('collector.begin');
    onChange();
  }

  void togglePause() {
    if (status == 'playing') {
      game['status'] = 'paused';
      message = t('collector.paused');
    } else if (status == 'paused') {
      game['status'] = 'playing';
      message = t('collector.back');
    }
    onChange();
  }

  void _fx(Plan f, {Offset? at, Color? color}) {
    final p = at ?? Offset((game['shipX'] as num).toDouble(), _c('shipY'));
    for (var i = 0; i < f.sparks; i++) {
      final a = i / f.sparks * math.pi * 2 + _rand.nextDouble() * 0.5;
      final v = 60 + _rand.nextDouble() * 90;
      _sparks.add(_Spark(p, Offset(math.cos(a) * v, math.sin(a) * v), color ?? theme.color('sun')));
    }
    if (f.shake > 0 && f.shake >= _shake) {
      _shake = f.shake;
      _shakeLeft = 0.28;
    }
    // Bad news flashes the whole arena red. Good flashes show as sparks at the spot instead.
    if (f.flash > 0 && f.bad) _flashLeft = _flashFor = f.flash / 1000;
    if (f.hitStop > 0) _freeze = f.hitStop / 1000;
    if (f.kick > 0) _recoil = f.kick;
  }

  String summary() {
    final run = (game['run'] as Map).cast<String, num>();
    final got = [
      for (final k in particles)
        if (run[k]! > 0) particleWord(k, run[k]!.toInt()),
    ];
    if (got.isEmpty) return t('collector.nothing');
    final list = got.length > 1 ? '${got.sublist(0, got.length - 1).join(', ')} and ${got.last}' : got.first;
    return t('collector.summary', {'list': list});
  }

  @override
  void update(double dt) {
    super.update(dt);
    dt = math.min(dt, 0.05);
    // A freeze frame holds the action for a moment, but effects keep moving.
    if (_freeze > 0) {
      _freeze -= dt;
    } else if (status == 'playing') {
      final out = core.call<Json>('stepGame', {
        'game': game,
        'dt': dt,
        'input': {'dir': dir, 'targetX': dir != 0 ? null : targetX},
      });
      game = out['game'] as Json;
      _handle((out['events'] as List).cast<Json>());
    }
    for (final p in _popups) {
      p.age += dt;
    }
    _popups.removeWhere((p) => p.age >= 0.9);
    for (final s in _sparks) {
      s.age += dt;
      s.pos += s.vel * dt;
      s.vel *= 0.92;
    }
    _sparks.removeWhere((s) => s.age >= 0.45);
    _shakeLeft = math.max(0, _shakeLeft - dt);
    _flashLeft = math.max(0, _flashLeft - dt);
    _recoil = math.max(0, _recoil - dt * 30);
  }

  void _handle(List<Json> events) {
    var changed = false, hud = false;
    for (final ev in events) {
      switch (ev['kind']) {
        case 'shoot':
          _fx(state.feel('shoot', drawn: true));
        case 'collect':
          final k = ev['particle'] as String;
          final time = (game['time'] as num).toDouble();
          _streak = time < _streakUntil ? math.min(_streak + 1, 12) : 0;
          _streakUntil = time + 1.2;
          final at = Offset((ev['x'] as num).toDouble(), (ev['y'] as num).toDouble());
          _fx(
            state.feel('collect-$k', pitch: math.pow(2, _streak / 12).toDouble(), drawn: true),
            at: at,
            color: theme.particle(k),
          );
          state.collected(k);
          _popups.add(_Popup(t('collector.popup', {'one': particleOne(k)}), theme.particle(k), at));
          changed = hud = true;
        case 'hit':
          _fx(state.feel('hit', drawn: true));
          final shields = (ev['shields'] as num).toInt();
          message = shields > 0 ? t('collector.hit', {'shields': shields}) : t('collector.outOfShields');
          hud = true;
        case 'wave':
          _fx(state.feel('wave', drawn: true));
          message = t('collector.waveMessage', {'wave': ev['wave']!});
          hud = true;
        case 'over':
          _fx(state.feel('over', drawn: true));
          message = summary();
          hud = true;
      }
    }
    if (changed) state.refresh();
    if (hud) onChange();
  }

  @override
  void render(Canvas canvas) {
    super.render(canvas);
    final scale = size.x / width;
    canvas.save();
    canvas.scale(scale, size.y / height);
    canvas.drawRect(Rect.fromLTWH(0, 0, width, height), Paint()..shader = _arena());
    if (_shakeLeft > 0) {
      final k = _shake * (_shakeLeft / 0.28);
      canvas.translate((_rand.nextDouble() * 2 - 1) * k, (_rand.nextDouble() * 2 - 1) * k);
    }
    _stars(canvas);
    for (final e in (game['enemies'] as List).cast<Json>()) {
      if (e['mode'] == 'wait') continue;
      final k = e['type'] as String;
      final r = ((constants['radius'] as Map)[k] as num).toDouble();
      paintBall(
        canvas,
        Offset((e['x'] as num).toDouble(), (e['y'] as num).toDouble()),
        r,
        theme.particle(k),
        theme.color('pi'),
        particleSign(k),
        theme,
        fontSize: k == 'e' ? 13 : 17,
      );
    }
    final shot = Paint()
      ..color = theme.color('sun')
      ..strokeWidth = 4
      ..strokeCap = StrokeCap.round;
    for (final s in (game['shots'] as List).cast<Json>()) {
      final x = (s['x'] as num).toDouble(), y = (s['y'] as num).toDouble();
      canvas.drawLine(Offset(x, y), Offset(x, y + 12), shot);
    }
    _ship(canvas);
    for (final p in _popups) {
      final tp = TextPainter(
        text: TextSpan(
          text: p.text,
          style: TextStyle(
            fontFamily: theme.font,
            fontSize: 14 * theme.fontScale,
            color: p.color.withValues(alpha: 1 - p.age / 0.9),
          ),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      tp.paint(canvas, p.pos - Offset(tp.width / 2, tp.height / 2 + (calm ? 0 : p.age * 30)));
    }
    for (final s in _sparks) {
      canvas.drawRect(Rect.fromCenter(center: s.pos, width: 4, height: 4), Paint()..color = s.color.withValues(alpha: 1 - s.age / 0.45));
    }
    canvas.restore();
    if (_flashLeft > 0) {
      canvas.drawRect(Offset.zero & Size(size.x, size.y), Paint()..color = theme.color('red').withValues(alpha: 0.35 * (_flashLeft / _flashFor)));
    }
    if (status == 'playing' && (game['wavePause'] as num) > 0) {
      final tp = TextPainter(
        text: TextSpan(
          text: t('collector.wave', {'wave': (game['wave'] as num).toInt() + 1}),
          style: TextStyle(fontFamily: theme.font, fontSize: 22 * theme.fontScale * scale, color: theme.color('ink')),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      tp.paint(canvas, Offset(size.x / 2 - tp.width / 2, size.y * 0.4 - tp.height / 2));
    }
  }

  Shader _arena() {
    final c = theme.colors('arena');
    final rect = Rect.fromLTWH(0, 0, width, height);
    if (c.length < 2) return LinearGradient(colors: [theme.color('arena'), theme.color('arena')]).createShader(rect);
    return (theme.tokens['arena']!.contains('radial')
            ? RadialGradient(colors: c, center: const Alignment(0, -0.4), radius: 0.9)
            : LinearGradient(colors: c, begin: Alignment.topCenter, end: Alignment.bottomCenter) as Gradient)
        .createShader(rect);
  }

  void _stars(Canvas canvas) {
    // Stars stream down past the collector, so it seems to fly upward fast. Reduced motion keeps them still.
    final paint = Paint()..color = theme.color('star');
    final time = (game['time'] as num).toDouble();
    for (var i = 0; i < 46; i++) {
      final near = (i % 4) / 3;
      final x = (i * 97.3) % width, y0 = (i * 53.7) % height, r = 0.8 + near * 0.9, v = 90 + near * 330;
      final y = calm ? y0 : (y0 + time * v) % (height + 40) - 20;
      final streak = calm ? 0.0 : v * 0.03;
      canvas.drawRect(Rect.fromLTWH(x - r, y - streak, r * 2, r * 2 + streak), paint);
    }
  }

  void _ship(Canvas canvas) {
    final inv = (game['invulnerable'] as num).toDouble();
    final time = (game['time'] as num).toDouble();
    final blink = inv > 0 && !calm && (time * 10).floor().isEven;
    if (status == 'over' || blink) return;
    final x = (game['shipX'] as num).toDouble(), y = _c('shipY') + _recoil, r = _c('shipRadius');
    final alpha = inv > 0 ? 0.6 : 1.0;
    final path = Path()
      ..moveTo(x, y - r - 4)
      ..lineTo(x + r + 6, y + r - 2)
      ..quadraticBezierTo(x, y + 4, x - r - 6, y + r - 2)
      ..close();
    canvas.drawPath(path, Paint()..color = theme.color('ship').withValues(alpha: alpha));
    canvas.drawCircle(Offset(x, y + 1), 5, Paint()..color = theme.color('sun').withValues(alpha: alpha));
  }
}

/// The Particle Collector tab: the arena, its score line and its start, pause and game-over card.
class Collector extends StatefulWidget {
  const Collector({super.key, required this.game, required this.active});
  final GameState game;
  final bool active;

  @override
  State<Collector> createState() => _CollectorState();
}

class _CollectorState extends State<Collector> with WidgetsBindingObserver {
  late final CollectorGame _g = CollectorGame(
    state: widget.game,
    theme: AppTheme.byId(null),
    onChange: () {
      if (mounted) setState(() {});
    },
  );
  final _focus = FocusNode();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _g.message = t('collector.howTo');
  }

  @override
  void didUpdateWidget(Collector old) {
    super.didUpdateWidget(old);
    // Leaving the tab pauses the run.
    if (!widget.active && _g.status == 'playing') _g.togglePause();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState s) {
    if (s != AppLifecycleState.resumed && _g.status == 'playing') _g.togglePause();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _focus.dispose();
    super.dispose();
  }

  KeyEventResult _key(FocusNode _, KeyEvent e) {
    final k = e.logicalKey;
    final left = k == LogicalKeyboardKey.arrowLeft || k == LogicalKeyboardKey.keyA;
    final right = k == LogicalKeyboardKey.arrowRight || k == LogicalKeyboardKey.keyD;
    if (left || right) {
      final down = e is! KeyUpEvent;
      _g.dir = down ? (right ? 1 : -1) : 0;
      return KeyEventResult.handled;
    }
    if (e is KeyDownEvent &&
        (k == LogicalKeyboardKey.space || k == LogicalKeyboardKey.enter || k == LogicalKeyboardKey.keyP || k == LogicalKeyboardKey.escape)) {
      if (_g.status == 'ready' || _g.status == 'over') {
        if (k == LogicalKeyboardKey.space || k == LogicalKeyboardKey.enter) _g.begin();
      } else {
        _g.togglePause();
      }
      return KeyEventResult.handled;
    }
    return KeyEventResult.ignored;
  }

  @override
  Widget build(BuildContext context) {
    _g.theme = context.theme;
    final game = _g.game;
    final status = _g.status;
    final shields = (game['shields'] as num).toInt();
    final total = _c('shields').toInt();
    final run = (game['run'] as Map).cast<String, num>();
    final wave = (game['wave'] as num).toInt();
    final (title, body, button) = switch (status) {
      'paused' => (t('collector.pausedTitle'), t('collector.pausedText'), t('collector.resume')),
      'over' => (t('collector.overTitle'), _g.summary(), t('collector.playAgain')),
      _ => (t('collector.introTitle'), t('collector.intro'), t('collector.start')),
    };
    return Padding(
      padding: const EdgeInsets.all(12),
      child: Column(
        children: [
          Row(
            children: [
              for (final k in kinds) ...[
                Dot(k),
                const SizedBox(width: 4),
                Text('${run[k]}', style: context.text(weight: FontWeight.w700)),
                const SizedBox(width: 12),
              ],
              const Spacer(),
              Semantics(
                label: t('collector.shields', {'shields': shields, 'total': total}),
                excludeSemantics: true,
                child: Text('◆' * math.max(0, shields) + '◇' * (total - math.max(0, shields)), style: context.text(color: 'sun')),
              ),
              const SizedBox(width: 8),
              Text(wave > 0 ? t('collector.wave', {'wave': wave}) : '', style: context.text(size: 14, color: 'soft')),
            ],
          ),
          const SizedBox(height: 8),
          // The arena takes the space left over, keeping its shape, so the whole game fits without scrolling.
          Expanded(
            child: Center(
              child: AspectRatio(
                aspectRatio: _g.width / _g.height,
                child: Focus(
                  focusNode: _focus,
                  autofocus: true,
                  onKeyEvent: _key,
                  child: Semantics(
                    label: t('collector.arena'),
                    child: ClipRRect(
                      borderRadius: context.theme.corners(),
                      child: LayoutBuilder(
                        builder: (context, box) {
                          double toGame(Offset p) => p.dx / box.maxWidth * _g.width;
                          return Stack(
                            children: [
                              Positioned.fill(
                                child: Listener(
                                  onPointerDown: (e) {
                                    _focus.requestFocus();
                                    _g.targetX = toGame(e.localPosition);
                                  },
                                  onPointerMove: (e) => _g.targetX = toGame(e.localPosition),
                                  onPointerUp: (_) => _g.targetX = null,
                                  onPointerCancel: (_) => _g.targetX = null,
                                  child: GameWidget(game: _g),
                                ),
                              ),
                              if (status != 'playing')
                                // Scaled down to fit when the arena is short.
                                Center(
                                  child: Padding(
                                    padding: const EdgeInsets.all(16),
                                    child: FittedBox(
                                      fit: BoxFit.scaleDown,
                                      child: SizedBox(
                                        width: 280,
                                        child: Panel(
                                          fill: 'card',
                                          child: Column(
                                            mainAxisSize: MainAxisSize.min,
                                            children: [
                                              Text(
                                                title,
                                                style: context.text(size: 20, color: 'dark', weight: FontWeight.w700),
                                              ),
                                              const SizedBox(height: 6),
                                              Text(
                                                body,
                                                textAlign: TextAlign.center,
                                                style: context.text(size: 14, color: 'dark'),
                                              ),
                                              const SizedBox(height: 10),
                                              GameButton(
                                                key: const Key('play'),
                                                label: button,
                                                primary: true,
                                                silent: true,
                                                onPressed: () => status == 'paused' ? _g.togglePause() : _g.begin(),
                                              ),
                                            ],
                                          ),
                                        ),
                                      ),
                                    ),
                                  ),
                                ),
                            ],
                          );
                        },
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              GameButton(
                label: status == 'paused' ? t('collector.resume') : t('collector.pause'),
                onPressed: status == 'playing' || status == 'paused' ? _g.togglePause : null,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(t('collector.kept'), style: context.text(size: 12, color: 'soft')),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Semantics(
            liveRegion: true,
            child: Text(
              _g.message,
              maxLines: 3,
              overflow: TextOverflow.ellipsis,
              style: context.text(size: 15, color: 'soft'),
            ),
          ),
        ],
      ),
    );
  }
}
