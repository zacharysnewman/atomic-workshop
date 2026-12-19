// Shared pieces of the screens: themed panels and buttons, hold-to-repeat buttons, the "How many" count control
// and round sprites for particles and atoms. Colours and fonts all come from the current theme.
import 'dart:async';
import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../game/feel.dart';
import '../game/shared.dart';
import 'palette.dart';

/// The current theme and feel, available to every widget.
class Look extends InheritedWidget {
  const Look({super.key, required this.theme, required this.feel, required super.child});
  final AppTheme theme;
  final Feel feel;

  static Look of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<Look>()!;

  @override
  bool updateShouldNotify(Look old) => old.theme != theme;
}

extension LookContext on BuildContext {
  AppTheme get theme => Look.of(this).theme;
  Feel get feel => Look.of(this).feel;

  TextStyle text({double size = 16, String color = 'ink', FontWeight weight = FontWeight.w500, double? height}) =>
      TextStyle(fontFamily: theme.font, fontSize: size * theme.fontScale, color: theme.color(color), fontWeight: weight, height: height);
}

/// A panel: the stage colour, rounded unless the theme is pixel-style, with the theme's border.
class Panel extends StatelessWidget {
  const Panel({super.key, required this.child, this.padding = const EdgeInsets.all(12), this.fill = 'stage'});
  final Widget child;
  final EdgeInsets padding;
  final String fill;

  @override
  Widget build(BuildContext context) {
    final th = context.theme;
    return Container(
      padding: padding,
      decoration: th.fill(fill, radius: th.corners(), border: th.border()),
      child: child,
    );
  }
}

/// A button that plays feedback. With no [sfx], it plays the shared tap, so every button has one.
/// A handler that plays its own feedback passes [sfx] as null and [silent] as true.
class GameButton extends StatefulWidget {
  const GameButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.primary = false,
    this.sfx = 'tap',
    this.silent = false,
    this.semantics,
    this.expand = false,
    this.size = 16,
  });
  final String label;
  final VoidCallback? onPressed;
  final bool primary;
  final String sfx;
  final bool silent;
  final String? semantics;
  final bool expand;
  final double size;

  @override
  State<GameButton> createState() => _GameButtonState();
}

class _GameButtonState extends State<GameButton> with SingleTickerProviderStateMixin {
  late final _squash = AnimationController(vsync: this, duration: const Duration(milliseconds: 220));
  double _amount = 0;

  @override
  void dispose() {
    _squash.dispose();
    super.dispose();
  }

  void squash(double amount) {
    if (amount <= 0) return;
    _amount = amount;
    _squash.forward(from: 0);
  }

  @override
  Widget build(BuildContext context) {
    final th = context.theme;
    final enabled = widget.onPressed != null;
    final fill = widget.primary ? 'go' : 'card';
    final ink = widget.primary ? 'goInk' : 'dark';
    return Semantics(
      button: true,
      enabled: enabled,
      label: widget.semantics,
      excludeSemantics: widget.semantics != null,
      child: AnimatedBuilder(
        animation: _squash,
        builder: (context, child) {
          final x = _squash.value;
          final a = _amount * math.sin(x * math.pi) * (x < 0.5 ? 1 : -0.5);
          return Transform.scale(scaleX: 1 + a, scaleY: 1 - a, child: child);
        },
        child: Opacity(
          opacity: enabled ? 1 : 0.45,
          child: Material(
            type: MaterialType.transparency,
            child: InkWell(
              borderRadius: th.corners(12),
              onTap: enabled
                  ? () {
                      if (!widget.silent) squash(context.feel(widget.sfx).squash);
                      widget.onPressed!();
                    }
                  : null,
              child: Container(
                constraints: const BoxConstraints(minHeight: 44, minWidth: 44),
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                alignment: widget.expand ? Alignment.center : null,
                decoration: th.fill(fill, radius: th.corners(12), border: th.border(widget.primary ? 'goInk' : 'line')),
                child: Text(
                  widget.label,
                  textAlign: TextAlign.center,
                  style: context.text(size: widget.size, color: ink, weight: FontWeight.w600),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The pause before repeating starts, and the repeat speed: the same as HOLD in src/hold.ts.
const holdDelay = Duration(milliseconds: 450);
const holdFirst = 120.0, holdFastest = 35.0, holdSpeedUp = 0.93;

/// Tap to act once; hold to keep acting, faster and faster, while [act] returns true. It never stops by itself.
class HoldButton extends StatefulWidget {
  const HoldButton({super.key, required this.label, required this.act, required this.semantics, this.enabled = true});
  final String label;
  final bool Function() act;
  final String semantics;
  final bool enabled;

  @override
  State<HoldButton> createState() => _HoldButtonState();
}

class _HoldButtonState extends State<HoldButton> {
  Timer? _timer;
  var _every = holdFirst;

  void _start() {
    _stop();
    _every = holdFirst;
    widget.act();
    _timer = Timer(holdDelay, _repeat);
  }

  void _repeat() {
    if (!mounted) return;
    if (widget.act()) _timer = Timer(Duration(milliseconds: _every.round()), _repeat);
    _every = math.max(holdFastest, _every * holdSpeedUp);
  }

  void _stop() => _timer?.cancel();

  @override
  void dispose() {
    _stop();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final th = context.theme;
    return Semantics(
      button: true,
      label: widget.semantics,
      excludeSemantics: true,
      onTap: widget.enabled ? () => widget.act() : null,
      child: Listener(
        onPointerDown: widget.enabled ? (_) => _start() : null,
        onPointerUp: (_) => _stop(),
        onPointerCancel: (_) => _stop(),
        child: Opacity(
          opacity: widget.enabled ? 1 : 0.45,
          child: Container(
            width: 48,
            height: 48,
            alignment: Alignment.center,
            decoration: th.fill('card', radius: th.corners(12), border: th.border()),
            child: Text(
              widget.label,
              style: context.text(size: 24, color: 'dark', weight: FontWeight.w700),
            ),
          ),
        ),
      ),
    );
  }
}

/// The "How many" control: Min, −, the count, + and Max. Same behaviour as src/stepper.ts.
class CountStepper extends StatelessWidget {
  const CountStepper({
    super.key,
    required this.value,
    required this.max,
    required this.onChanged,
    required this.say,
    required this.fewest,
    required this.most,
    required this.maxLabel,
  });
  final int value;
  final int max;
  final ValueChanged<int> onChanged;
  final ValueChanged<String> say;
  final String fewest;
  final String Function(int max) most;
  final String maxLabel;

  bool _step(BuildContext context, String how) {
    if (max == 0) return false;
    final down = how == 'min' || how == 'less';
    if (down ? value <= 1 : value >= max) {
      context.feel('deny');
      say(down ? fewest : most(max));
      return false;
    }
    final next = how == 'min'
        ? 1
        : how == 'max'
        ? max
        : value + (down ? -1 : 1);
    if (how == 'less') {
      context.feel('remove');
    } else if (how == 'more') {
      context.feel('tap', pitch: 1 + math.min(next, 20) * 0.03);
    } else {
      context.feel('toggle');
    }
    onChanged(next);
    return true;
  }

  @override
  Widget build(BuildContext context) {
    final on = max > 0;
    // One row, scaled down to fit narrow phones.
    return FittedBox(
      fit: BoxFit.scaleDown,
      alignment: Alignment.centerLeft,
      child: Row(
        mainAxisSize: MainAxisSize.min,
        spacing: 6,
        children: [
          Text(t('count.label'), style: context.text(size: 14, color: 'soft')),
          GameButton(label: t('count.min'), semantics: t('count.fewestLabel'), silent: true, onPressed: on ? () => _step(context, 'min') : null),
          HoldButton(label: '−', semantics: t('count.lessLabel'), enabled: on, act: () => _step(context, 'less')),
          Container(
            constraints: const BoxConstraints(minWidth: 40),
            alignment: Alignment.center,
            child: Semantics(
              liveRegion: true,
              child: Text('$value', style: context.text(size: 22, weight: FontWeight.w700)),
            ),
          ),
          HoldButton(label: '+', semantics: t('count.moreLabel'), enabled: on, act: () => _step(context, 'more')),
          GameButton(label: t('count.max'), semantics: maxLabel, silent: true, onPressed: on ? () => _step(context, 'max') : null),
        ],
      ),
    );
  }
}

/// Paints a round sprite: a shaded sphere with a label, like `ball()` in src/sprite.ts. Glow themes draw outlines.
void paintBall(Canvas canvas, Offset c, double r, Color fill, Color ink, String label, AppTheme th, {double? fontSize}) {
  if (th.glow) {
    canvas.drawCircle(
      c,
      r,
      Paint()
        ..color = fill
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.5
        ..maskFilter = const MaskFilter.blur(BlurStyle.solid, 3),
    );
  } else {
    canvas.drawCircle(c, r, Paint()..color = fill);
    if (th.pixel) {
      canvas.drawCircle(
        c,
        r,
        Paint()
          ..color = th.color('outline')
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2,
      );
    } else {
      final shade = th.color('outline');
      canvas.drawCircle(
        c,
        r,
        Paint()
          ..shader = RadialGradient(
            center: const Alignment(-0.3, -0.4),
            radius: 0.8,
            colors: [shine.withValues(alpha: 0.65), shine.withValues(alpha: 0), shade.withValues(alpha: 0.45)],
            stops: const [0, 0.45, 1],
          ).createShader(Rect.fromCircle(center: c, radius: r)),
      );
    }
  }
  if (label.isEmpty) return;
  final tp = TextPainter(
    text: TextSpan(
      text: label,
      style: TextStyle(fontFamily: th.font, fontSize: (fontSize ?? r) * th.fontScale, color: th.glow ? fill : ink, fontWeight: FontWeight.w700),
    ),
    textDirection: TextDirection.ltr,
  )..layout();
  tp.paint(canvas, c - Offset(tp.width / 2, tp.height / 2));
}

/// The highlight on sprites.
const shine = Color(0xFFFFFFFF);

/// A dot in a particle's colour.
class Dot extends StatelessWidget {
  const Dot(this.particle, {super.key, this.size = 12});
  final String particle;
  final double size;
  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    decoration: BoxDecoration(color: context.theme.particle(particle), shape: BoxShape.circle),
  );
}

/// Every particle kind, for loops in the screens.
const kinds = particles;
