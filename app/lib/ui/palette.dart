// Themes from data/themes.json, turned into Flutter colours, gradients and fonts.
// The tokens are CSS values, written for the web game. This reads the colours out of them: plain colours,
// rgba(), light-dark() (by the device's brightness), var(--token) references, and gradients.
import 'package:flutter/painting.dart';

import '../game/shared.dart';

class AppTheme {
  AppTheme._(this.id, this.name, this.about, this.traits, this.tokens, this.palette, this.dark);

  /// Every theme. Each lists only the tokens that differ from the first, as in src/theme.ts.
  static List<AppTheme> all({bool dark = false}) {
    final themes = Shared.data.themes;
    final first = (themes.first['tokens'] as Map).cast<String, String>();
    return [
      for (final t in themes)
        AppTheme._(
          t['id'] as String,
          t['name'] as String,
          t['about'] as String,
          ((t['traits'] as List?) ?? const []).cast<String>().toSet(),
          {...first, ...(t['tokens'] as Map).cast<String, String>()},
          (t['palette'] as List?)?.cast<String>(),
          dark,
        ),
    ];
  }

  static AppTheme byId(String? id, {bool dark = false}) {
    final themes = all(dark: dark);
    return themes.firstWhere((t) => t.id == id, orElse: () => themes.first);
  }

  final String id;
  final String name;
  final String about;
  final Set<String> traits;
  final Map<String, String> tokens;
  final List<String>? palette;
  final bool dark;

  bool has(String trait) => traits.contains(trait);
  bool get pixel => has('pixel');
  bool get glow => has('glow');

  /// The colours written in a token, in order, following var(--name) references.
  List<Color> colors(String key) => _colors(tokens[key] ?? '', 0);

  /// The first colour of a token. Transparent when it has none.
  Color color(String key) {
    final c = colors(key);
    return c.isEmpty ? const Color(0x00000000) : c.first;
  }

  /// A token as a fill: a gradient when it has several colours, otherwise a plain colour.
  Gradient? gradient(String key) {
    final css = tokens[key] ?? '';
    final c = colors(key);
    if (c.length < 2) return null;
    if (css.contains('radial-gradient')) return RadialGradient(colors: c, center: const Alignment(0, -0.2), radius: 0.9);
    return LinearGradient(colors: c, begin: Alignment.topCenter, end: Alignment.bottomCenter);
  }

  BoxDecoration fill(String key, {BorderRadius? radius, Border? border}) =>
      BoxDecoration(color: gradient(key) == null ? color(key) : null, gradient: gradient(key), borderRadius: pixel ? null : radius, border: border);

  /// Corner radius for panels and buttons: square in pixel themes.
  BorderRadius corners([double r = 14]) => BorderRadius.circular(pixel ? 0 : r);

  /// The border panels and buttons get in themes with outline, frame or glow traits.
  Border? border([String key = 'line']) {
    final c = color(key);
    if (c.a == 0) return null;
    if (has('outline') || has('glow')) return Border.all(color: c, width: 2);
    if (has('frame')) return Border.all(color: c, width: 3);
    if (has('bevel')) {
      return Border(
        top: BorderSide(color: color('card').withValues(alpha: 0.5), width: 2),
        bottom: BorderSide(color: c, width: 3),
      );
    }
    return null;
  }

  /// The theme's font: the first family in the CSS font list, bundled in assets/fonts.
  String get font {
    final first = (tokens['font'] ?? '').split(',').first.trim().replaceAll("'", '').replaceAll('"', '');
    return first.isEmpty ? 'Fredoka' : first;
  }

  /// Pixel fonts run large; the web game evens this out with font-size-adjust.
  double get fontScale => pixel ? 0.78 : 1;

  Color particle(String k) => color('p$k');

  /// How an element is drawn: its colour and radius from data/elements.json, snapped to the palette in themes with
  /// few colours (never to the card colour), with readable ink. Same as `elementLook` in src/theme.ts.
  ({Color fill, Color ink, double r}) element(String symbol) {
    final e = Shared.data.bySymbol[symbol]!;
    var fill = e.color;
    String ink = _lum(fill) < 0.5 ? '#ffffff' : '#17323a';
    final pal = palette;
    if (pal != null) {
      final card = tokens['card'] ?? '';
      final usable = RegExp(r'^#[0-9a-f]{6}$', caseSensitive: false).hasMatch(card) ? pal.where((c) => c != _nearest(card, pal)).toList() : pal;
      fill = _nearest(fill, usable);
      final byLum = [...pal]..sort((a, b) => _lum(a).compareTo(_lum(b)));
      ink = _lum(fill) > 0.5 ? byLum.first : byLum.last;
    }
    return (fill: _hex(fill)!, ink: _hex(ink)!, r: e.radius);
  }

  List<Color> _colors(String css, int depth) {
    if (depth > 4) return const [];
    var s = css;
    final ld = RegExp(r'light-dark\(([^()]*(?:\([^()]*\))?[^()]*),\s*([^()]*(?:\([^()]*\))?[^()]*)\)');
    s = s.replaceAllMapped(ld, (m) => (dark ? m[2] : m[1])!.trim());
    final out = <Color>[];
    final pattern = RegExp(r'#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|var\(--([\w-]+)\)|\btransparent\b');
    for (final m in pattern.allMatches(s)) {
      final v = m[0]!;
      if (v.startsWith('var(')) {
        final key = m[1]!.replaceAllMapped(RegExp(r'-(\w)'), (x) => x[1]!.toUpperCase());
        out.addAll(_colors(tokens[key] ?? '', depth + 1).take(1));
      } else if (v == 'transparent') {
        out.add(const Color(0x00000000));
      } else {
        final c = v.startsWith('#') ? _hex(v) : _rgba(v);
        if (c != null) out.add(c);
      }
    }
    return out;
  }
}

Color? _hex(String s) {
  var h = s.replaceFirst('#', '');
  if (h.length == 3 || h.length == 4) h = h.split('').map((c) => '$c$c').join();
  if (h.length == 6) h = 'ff$h';
  if (h.length == 8 && s.length == 9) h = h.substring(6) + h.substring(0, 6);
  final v = int.tryParse(h, radix: 16);
  return v == null ? null : Color(v);
}

Color? _rgba(String s) {
  final n = RegExp(r'[\d.]+').allMatches(s).map((m) => double.parse(m[0]!)).toList();
  if (n.length < 3) return null;
  return Color.fromRGBO(n[0].round(), n[1].round(), n[2].round(), n.length > 3 ? n[3] : 1);
}

double _lum(String hex) {
  final c = _hex(hex) ?? const Color(0xff000000);
  return 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
}

double _dist(String a, String b) {
  final x = _hex(a)!, y = _hex(b)!;
  final dr = x.r - y.r, dg = x.g - y.g, db = x.b - y.b;
  return dr * dr + dg * dg + db * db;
}

String _nearest(String hex, List<String> palette) => palette.reduce((best, c) => _dist(hex, c) < _dist(hex, best) ? c : best);
