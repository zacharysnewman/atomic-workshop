// Everything the screens share: saved progress, settings, the Molecule Builder workspace, messages and the
// celebration queue. The rules are all in the Rust core; this keeps the state and saves it.
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../core.dart' as core;
import 'feel.dart';
import 'shared.dart';

/// Storage keys, the same as the web game's (src/store.ts, src/theme.ts, src/sound.ts, src/feel.ts).
const saveKey = 'atom-workshop-v1';
const themeKey = 'atom-workshop-theme';
const soundKey = 'atom-workshop-sound';
String feelKey(String id) => 'atom-workshop-$id';

/// A full-screen celebration: a new element, molecule or level.
class Celebration {
  Celebration({
    required this.kicker,
    required this.title,
    required this.big,
    required this.small,
    required this.lines,
    required this.button,
    this.symbol,
    this.sfx = 'discover',
  });
  final String kicker, title, big, small, button, sfx;
  final List<String> lines;

  /// The element whose colours the tile uses. Molecules and levels use theme colours.
  final String? symbol;
}

enum Area { collector, fishing, atoms, molecules, collection }

class GameState extends ChangeNotifier {
  GameState(this.prefs, this.feel) : progress = core.call<Json>('parseProgress', {'raw': prefs.getString(saveKey)}) {
    themeId = prefs.getString(themeKey);
    feel.soundOn = prefs.getString(soundKey) != 'off';
    feel.vibration = prefs.getString(feelKey('vibration')) != 'off';
    feel.effects = prefs.getString(feelKey('effects')) != 'off';
    // A reload gives atoms left on the workspace back to the inventory, as on the web.
    ws = core.call<Json>('workspaceNew');
    view = _view();
    shownLevel = -1;
  }

  final SharedPreferences prefs;
  final Feel feel;
  Json progress;
  String? themeId;
  Area tab = Area.collector;

  /// The tab to go back to when leaving Fishing, which fills the screen.
  Area lastTab = Area.collector;
  String msgA = '';
  String msgM = '';
  late Json ws;
  late Json view;
  late int shownLevel;
  final celebrations = <Celebration>[];

  Map<String, int> _counts(String key) => (progress[key] as Map).map((k, v) => MapEntry(k as String, (v as num).toInt()));
  Map<String, int> get particlesHave => _counts('particles');
  Map<String, int> get bench => _counts('bench');
  Map<String, int> get atoms => _counts('atoms');
  Map<String, int> get molecules => _counts('molecules');
  List<String> get own => (progress['own'] as List).cast<String>();
  List<String> get found => (progress['found'] as List).cast<String>();

  void save() => prefs.setString(saveKey, jsonEncode(progress));

  /// Saves, redraws and celebrates any level just completed.
  void refresh() {
    save();
    _checkLevels();
    notifyListeners();
  }

  void showTab(Area t) {
    if (tab != Area.fishing) lastTab = tab;
    tab = t;
    if (t == Area.molecules && msgM.isEmpty) msgM = own.isEmpty ? _t('molecule.noAtoms') : _t('molecule.first');
    notifyListeners();
  }

  /// Leaves the full-screen ocean for the tab the player came from.
  void leaveFishing() => showTab(lastTab == Area.fishing ? Area.collector : lastTab);

  String _t(String k) => t(k);

  // ---------- settings ----------
  void setTheme(String id) {
    themeId = id;
    prefs.setString(themeKey, id);
    feel('toggle');
    notifyListeners();
  }

  void setSound(bool on) {
    feel.soundOn = on;
    prefs.setString(soundKey, on ? 'on' : 'off');
    if (on) feel('toggle');
    notifyListeners();
  }

  void setFeelSetting(String id, bool on) {
    if (id == 'vibration') feel.vibration = on;
    if (id == 'effects') feel.effects = on;
    prefs.setString(feelKey(id), on ? 'on' : 'off');
    if (on && id == 'vibration') feel.buzz('medium');
    feel('toggle');
    notifyListeners();
  }

  bool feelSetting(String id) => id == 'vibration' ? feel.vibration : feel.effects;

  void reset() {
    progress = core.call<Json>('freshProgress');
    ws = core.call<Json>('workspaceNew');
    view = _view();
    msgA = '';
    msgM = '';
    tab = Area.collector;
    refresh();
  }

  // ---------- celebrations ----------
  void celebrate(Celebration c) {
    celebrations.add(c);
    if (celebrations.length == 1) feel(c.sfx);
    notifyListeners();
  }

  void closeCelebration() {
    if (celebrations.isEmpty) return;
    celebrations.removeAt(0);
    if (celebrations.isNotEmpty) feel(celebrations.first.sfx);
    notifyListeners();
  }

  Celebration elementDiscovery(String symbol, int neutrons) {
    final e = Shared.data.bySymbol[symbol]!;
    String word(int n, String one) => '$n $one${n == 1 ? '' : 's'}';
    final count = own.length, total = Shared.data.elements.length;
    return Celebration(
      kicker: t('celebrate.element'),
      title: e.name,
      big: e.symbol,
      small: '${e.protons}',
      symbol: e.symbol,
      lines: [
        t('celebrate.isotope', {
          'name': e.name,
          'mass': e.protons + neutrons,
          'protons': word(e.protons, particleOne('p')),
          'neutrons': word(neutrons, particleOne('n')),
          'electrons': word(e.protons, particleOne('e')),
        }),
        count >= total ? t('celebrate.allElements', {'total': total}) : t('celebrate.elementsFound', {'count': count, 'total': total}),
      ],
      button: t('celebrate.continue'),
    );
  }

  Celebration moleculeDiscovery(MoleculeInfo m) {
    final count = found.length, total = Shared.data.molecules.length;
    return Celebration(
      kicker: t('celebrate.molecule'),
      title: m.name,
      big: sub(m.formula),
      small: '',
      lines: [
        m.fact,
        count >= total ? t('celebrate.allMolecules', {'total': total}) : t('celebrate.moleculesFound', {'count': count, 'total': total}),
      ],
      button: t('celebrate.continue'),
    );
  }

  // ---------- levels ----------
  int get levelCount => core.call<int>('levelCount');
  int get levelsComplete => core.call<int>('levelsComplete', {'progress': progress});
  Json levelView(int index) => core.call<Json>('levelView', {'index': index, 'progress': progress});

  void _checkLevels() {
    final complete = levelsComplete;
    var shown = (progress['levelsShown'] as num).toInt();
    final count = levelCount;
    while (shown < complete) {
      final level = levelView(shown);
      shown++;
      progress['levelsShown'] = shown;
      final next = shown < count ? levelView(shown) : null;
      celebrate(
        Celebration(
          kicker: t('level.complete', {'number': level['number']!}),
          title: level['title'] as String,
          big: '${level['number']}',
          small: t('level.tileSmall'),
          lines: [
            level['learned'] as String,
            next != null ? t('level.nextLevel', {'number': next['number']!, 'title': (next['title'] as String).toLowerCase()}) : t('level.lastLevel'),
          ],
          button: next != null ? t('level.nextButton') : t('level.keepPlaying'),
          sfx: 'level',
        ),
      );
    }
    save();
  }

  // ---------- Particle Collector ----------
  void collected(String k) => caught(k, 1);

  /// Adds particles to the inventory, from the Particle Collector or a catch in the Fishing tab.
  void caught(String k, int amount) {
    final p = progress['particles'] as Map;
    p[k] = (p[k] as num).toInt() + amount;
    progress['collected'] = (progress['collected'] as num).toInt() + amount;
  }

  // ---------- Atom Builder ----------
  Json get verdict => core.call<Json>('judgeAtom', {'p': bench['p'], 'n': bench['n'], 'e': bench['e'], 'owned': own});

  /// Adds (d = 1) or removes (d = -1) a particle. Returns false, after saying why, when it was refused.
  bool moveParticle(String k, int d) {
    final wasReady = verdict['collect'] != null;
    final problem = core.change<String?>('moveParticle', progress, {'k': k, 'd': d});
    if (problem != null) {
      feel('deny');
      msgA = problem;
      notifyListeners();
      return false;
    }
    final v = verdict;
    // The pitch rises as the neutrons, or the electrons, get closer to right.
    final pitch = k == 'n'
        ? (v['neutronPitch'] as num).toDouble()
        : k == 'e'
        ? (v['electronPitch'] as num).toDouble()
        : ((protonGuide?['pitch'] as num?)?.toDouble() ?? 1.0);
    if (v['collect'] != null && !wasReady) {
      feel('ready');
    } else {
      feel(d > 0 ? 'add-$k' : 'remove', pitch: pitch);
    }
    _afterBench();
    return true;
  }

  void _afterBench() {
    core.change<bool>('noteTried', progress);
    msgA = verdict['message'] as String;
    refresh();
  }

  /// The element the current level asks for next, for the Atom Builder's proton guide: {target, pitch}, or null.
  Json? get protonGuide => core.call<Json?>('protonGuide', {'progress': progress});

  int get maxCollect => core.call<int>('maxCollect', {'progress': progress});
  Map<String, int>? lastRecipe;
  String? lastSymbol;

  void collectAtom(int count) {
    final recipe = Map<String, int>.from(bench);
    final made = core.change<Json?>('collectAtom', progress, {'count': count < 1 ? 1 : count});
    if (made == null) return;
    lastRecipe = recipe;
    lastSymbol = made['element'] as String;
    msgA = made['message'] as String;
    if (made['first'] == true) {
      celebrate(elementDiscovery(lastSymbol!, (made['neutrons'] as num).toInt()));
    } else {
      feel('craft');
    }
    refresh();
  }

  void buildAgain() {
    if (lastRecipe == null) return;
    final problem = core.change<String?>('buildAgain', progress, {'recipe': lastRecipe});
    if (problem != null) {
      feel('deny');
      msgA = problem;
      refresh();
      return;
    }
    feel('ready');
    _afterBench();
  }

  void emptyBench() {
    core.change<Object?>('emptyBench', progress);
    feel('remove', pitch: 0.8);
    msgA = t('atom.emptied');
    refresh();
  }

  /// Points the player at the Atom Builder with how to craft an element they tapped in the collection.
  void craftHint(String symbol) {
    final e = Shared.data.bySymbol[symbol]!;
    final p = e.protons;
    final start = own.contains(symbol) ? t('atom.craftHintKnown', {'name': e.name.toLowerCase()}) : t('atom.craftHintNew', {'protons': p});
    msgA = t('atom.craftHint', {'start': start, 'protons': p, 's': p > 1 ? 's' : '', 'more': p > 1 ? t('atom.craftHintMore') : ''});
    showTab(Area.atoms);
  }

  // ---------- Molecule Builder ----------
  Json _view() => core.call<Json>('workspaceView', {'ws': ws, 'progress': progress});

  /// The reply from the last workspace action, for the screen to animate (shake) and count resets.
  Json? lastReply;
  int countResets = 0;

  Json act(Map<String, Object?> action) {
    final out = core.call<Json>('workspaceAct', {'ws': ws, 'progress': progress, 'action': action});
    ws = out['ws'] as Json;
    progress
      ..clear()
      ..addAll(out['progress'] as Json);
    final r = out['reply'] as Json;
    view = _view();
    lastReply = r;
    if (r['resetCount'] == true) countResets++;
    if (r['feel'] != null) feel(r['feel'] as String, pitch: (r['pitch'] as num).toDouble());
    if (r['say'] != null) msgM = r['say'] as String;
    if (r['discovered'] != null) celebrate(moleculeDiscovery(Shared.data.byId[r['discovered']]!));
    refresh();
    return r;
  }

  void addAtom(String el) {
    if (tab != Area.molecules) showTab(Area.molecules);
    act({'kind': 'add', 'el': el});
  }

  void stepLayout({int? hold, int times = 1}) {
    if ((ws['atoms'] as List).isEmpty) return;
    ws = core.call<Json>('workspaceStep', {'ws': ws, 'hold': hold, 'times': times});
    view = _view();
  }

  int? drag(int id, double x, double y) {
    final out = core.call<Json>('workspaceDrag', {'ws': ws, 'id': id, 'x': x, 'y': y});
    ws = out['ws'] as Json;
    return out['nearest'] as int?;
  }

  void resizeWorkspace(double w, double h) {
    if ((ws['w'] as num).toDouble() == w && (ws['h'] as num).toDouble() == h) return;
    ws = core.call<Json>('workspaceResize', {'ws': ws, 'w': w, 'h': h});
  }
}
