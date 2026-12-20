// Game feel: one call plays an action's sound, haptic and screen effects, as `feel()` does in src/feel.ts.
// The sounds are the recipes in data/sounds.json, rendered to WAV by the Rust core. The haptic and effects come
// from the matching row of data/feedback.json. The Vibration and Screen effects settings, the mute button and
// reduced motion are respected.
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:path_provider/path_provider.dart';

import '../core.dart' as core;
import 'shared.dart';

/// What to play for one action, after the settings. Fields follow data/feedback.json.
class Plan {
  Plan(this.name, Map<String, Object?> f)
    : haptic = f['haptic'] as String?,
      shake = (f['shake'] as num?)?.toDouble() ?? 0,
      flash = (f['flash'] as num?)?.toDouble() ?? 0,
      bad = f['bad'] == true,
      squash = (f['squash'] as num?)?.toDouble() ?? 0,
      wobble = f['wobble'] == true,
      sparks = (f['sparks'] as num?)?.toInt() ?? 0,
      hitStop = (f['hitStop'] as num?)?.toDouble() ?? 0,
      kick = (f['kick'] as num?)?.toDouble() ?? 0;
  final String name;
  final String? haptic;
  final double shake, flash, squash, hitStop, kick;
  final bool bad, wobble;
  final int sparks;
}

/// Plays sounds. Swapped for a recorder in tests, where there is no audio device.
abstract class SoundOut {
  void play(String name, double pitch);
}

class DeviceSound implements SoundOut {
  final _players = List.generate(6, (_) => AudioPlayer()..setReleaseMode(ReleaseMode.stop));
  var _next = 0;
  final _files = <String, Future<String>>{};

  Future<String> _file(String name, double pitch) {
    final key = '$name@${pitch.toStringAsFixed(2)}';
    return _files[key] ??= () async {
      final b64 = core.call<String>('soundWav', {'name': name, 'pitch': pitch});
      final dir = await getTemporaryDirectory();
      final f = File('${dir.path}/sfx-$key.wav');
      await f.writeAsBytes(base64Decode(b64));
      return f.path;
    }();
  }

  @override
  void play(String name, double pitch) {
    final p = _players[_next];
    _next = (_next + 1) % _players.length;
    unawaited(_file(name, pitch).then((path) => p.play(DeviceFileSource(path))).catchError((Object e) => debugPrint('Sound $name did not play: $e')));
  }
}

class RecordedSound implements SoundOut {
  final played = <String>[];
  @override
  void play(String name, double pitch) => played.add(name);
}

/// A visual effect for the screen to draw: shake, flash and sparks, at a point when one is known.
class Effect {
  Effect(this.plan, this.at, this.time);
  final Plan plan;
  final Offset? at;
  final Duration time;
}

class Feel extends ChangeNotifier {
  Feel({required this.sound, this.vibration = true, this.effects = true, this.soundOn = true});

  final SoundOut sound;
  bool vibration;
  bool effects;
  bool soundOn;
  bool reducedMotion = false;
  final haptics = <String>[];
  Effect? last;
  final _clock = Stopwatch()..start();
  var _lastBuzz = -1000;

  bool get fxOn => effects && !reducedMotion;

  /// What to play for an action, given the settings. Same as `plan()` in src/feel.ts.
  Plan plan(String name) {
    final row = Shared.data.feedback[name] ?? const {};
    final out = <String, Object?>{};
    if (fxOn) out.addAll(row);
    out['haptic'] = vibration ? row['haptic'] : null;
    return Plan(name, out);
  }

  /// Plays an action's sound, haptic and screen effects, and returns the plan so a canvas can draw its part.
  Plan call(String name, {double pitch = 1, Offset? at, bool drawn = false}) {
    if (soundOn) sound.play(name, pitch);
    final p = plan(name);
    if (p.haptic != null) buzz(p.haptic!);
    if (!drawn && fxOn) {
      last = Effect(p, at, _clock.elapsed);
      notifyListeners();
    }
    return p;
  }

  /// Plays a haptic, at most one every 40 ms.
  void buzz(String h) {
    if (!vibration) return;
    final now = _clock.elapsedMilliseconds;
    if (now - _lastBuzz < 40) return;
    _lastBuzz = now;
    haptics.add(h);
    final native = (Shared.data.haptics[h]?['native'] as Map?) ?? const {};
    unawaited(switch (native) {
      {'impact': 'LIGHT'} => HapticFeedback.lightImpact(),
      {'impact': 'MEDIUM'} => HapticFeedback.mediumImpact(),
      {'impact': 'HEAVY'} => HapticFeedback.heavyImpact(),
      {'notification': 'SUCCESS'} => HapticFeedback.mediumImpact(),
      {'notification': _} => HapticFeedback.heavyImpact(),
      _ => HapticFeedback.selectionClick(),
    });
  }
}
