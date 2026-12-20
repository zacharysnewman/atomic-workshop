// The data both apps read (data/*.json in the repository), served by the Rust core's `sharedData` command:
// elements, molecules, levels, themes, sounds, feedback and every piece of on-screen text.
import '../core.dart' as core;

typedef Json = Map<String, Object?>;

class ElementInfo {
  ElementInfo(Json j)
    : protons = j['protons'] as int,
      symbol = j['symbol'] as String,
      name = j['name'] as String,
      kind = j['kind'] as String,
      connectionPoints = j['connectionPoints'] as int?,
      color = j['color'] as String,
      radius = (j['radius'] as num?)?.toDouble() ?? 40;
  final int protons;
  final String symbol;
  final String name;
  final String kind;
  final int? connectionPoints;
  final String color;
  final double radius;
}

class MoleculeInfo {
  MoleculeInfo(Json j) : formula = j['formula'] as String, name = j['name'] as String, smiles = j['smiles'] as String, fact = j['fact'] as String;
  final String formula;
  final String name;
  final String smiles;
  final String fact;

  /// A stable id, used in saves: the name in lower case with dashes (see `molecule_id` in core/src/data.rs).
  String get id => name.toLowerCase().replaceAll(RegExp(r'\s+'), '-');
}

class Shared {
  Shared._(Json all)
    : text = all['text'] as Json,
      elements = ((all['elements'] as Json)['elements'] as List).map((e) => ElementInfo(e as Json)).toList(),
      molecules = ((all['molecules'] as Json)['molecules'] as List).map((m) => MoleculeInfo(m as Json)).toList(),
      themes = ((all['themes'] as Json)['themes'] as List).cast<Json>(),
      feedback = ((all['feedback'] as Json)['feedback'] as Json).cast<String, Json>(),
      haptics = ((all['feedback'] as Json)['haptics'] as Json).cast<String, Json>(),
      settings = ((all['feedback'] as Json)['settings'] as List).cast<Json>(),
      sounds = ((all['sounds'] as Json)['sounds'] as Json).keys.toList(),
      atomLook = (all['rules'] as Json)['atom'] as Json,
      fishing = (all['rules'] as Json)['fishing'] as Json {
    for (final e in elements) {
      bySymbol[e.symbol] = e;
    }
    for (final m in molecules) {
      byId[m.id] = m;
    }
  }

  static Shared? _instance;
  static Shared get data => _instance ??= Shared._(core.call<Json>('sharedData'));

  final Json text;
  final List<ElementInfo> elements;
  final List<MoleculeInfo> molecules;
  final List<Json> themes;
  final Map<String, Json> feedback;
  final Map<String, Json> haptics;
  final List<Json> settings;
  final List<String> sounds;

  /// How the Atom Builder draws closeness to a stable, neutral atom (data/rules.json).
  final Json atomLook;

  /// The Fishing tab's numbers, including how it is drawn (data/rules.json).
  final Json fishing;
  final Map<String, ElementInfo> bySymbol = {};
  final Map<String, MoleculeInfo> byId = {};
}

Object? _find(String key) {
  Object? node = Shared.data.text;
  for (final part in key.split('.')) {
    node = node is Map ? node[part] : null;
  }
  if (node == null) throw StateError('No text for "$key" in data/text.json');
  return node;
}

/// The text for a key in data/text.json, with {name} placeholders filled from [vars]. Same as `t()` in src/text.ts.
String t(String key, [Map<String, Object> vars = const {}]) {
  final s = _find(key);
  if (s is! String) throw StateError('"$key" in data/text.json is not a single text');
  return s.replaceAllMapped(RegExp(r'\{(\w+)\}'), (m) => vars.containsKey(m[1]) ? '${vars[m[1]]}' : m[0]!);
}

/// A list of texts, such as the bond order words.
List<String> list(String key) => (_find(key) as List).cast<String>();

/// "one connection point", "two connection points", "5 connection points".
String counted(int n, String word) {
  final numbers = list('numbers');
  return '${n > 0 && n < numbers.length ? numbers[n] : n} $word${n == 1 ? '' : 's'}';
}

/// Digits as subscripts, as in H₂O.
String sub(String s) => s.replaceAllMapped(RegExp(r'\d'), (m) => String.fromCharCode(0x2080 + int.parse(m[0]!)));

/// The three particles, in order.
const particles = ['p', 'n', 'e'];
String particleName(String k) => t('particles.$k.name');
String particleOne(String k) => t('particles.$k.one');
String particleSign(String k) => t('particles.$k.sign');
String particleWord(String k, int n) => '$n ${n == 1 ? particleOne(k) : particleName(k).toLowerCase()}';
