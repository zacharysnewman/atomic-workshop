// The Collection: every element and molecule, how many of each are in the inventory, and the settings.
import 'package:material_ui/material_ui.dart';

import '../game/shared.dart';
import '../game/state.dart';
import '../ui/palette.dart';
import '../ui/widgets.dart';
import 'viewer.dart';

class Collection extends StatefulWidget {
  const Collection({super.key, required this.game, this.settingsKey});
  final GameState game;
  final GlobalKey? settingsKey;

  @override
  State<Collection> createState() => _CollectionState();
}

class _CollectionState extends State<Collection> {
  bool _armed = false;

  GameState get game => widget.game;

  @override
  Widget build(BuildContext context) {
    final th = context.theme;
    final atoms = game.atoms;
    final made = game.molecules;
    return SingleChildScrollView(
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            t('collection.atoms'),
            style: context.text(size: 20, color: 'heading', weight: FontWeight.w700),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [for (final e in Shared.data.elements) _ElementSlot(e: e, on: game.own.contains(e.symbol), count: atoms[e.symbol] ?? 0, game: game)],
          ),
          const SizedBox(height: 16),
          Text(
            t('collection.molecules'),
            style: context.text(size: 20, color: 'heading', weight: FontWeight.w700),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final m in Shared.data.molecules)
                game.found.contains(m.id)
                    ? Semantics(
                        button: true,
                        label: t('collection.moleculeLabel', {'name': m.name, 'count': made[m.id] ?? 0}),
                        excludeSemantics: true,
                        child: InkWell(
                          onTap: () {
                            context.feel('tap');
                            showViewer(context, m);
                          },
                          child: _Slot(top: '${sub(m.formula)} ×${made[m.id] ?? 0}', bottom: m.name),
                        ),
                      )
                    : _Slot(top: '?', bottom: t('collection.notFound'), off: true),
            ],
          ),
          const SizedBox(height: 20),
          Text(
            t('app.settings'),
            key: widget.settingsKey,
            style: context.text(size: 20, color: 'heading', weight: FontWeight.w700),
          ),
          const SizedBox(height: 8),
          Text(
            t('collection.theme'),
            style: context.text(size: 16, color: 'soft', weight: FontWeight.w600),
          ),
          const SizedBox(height: 6),
          for (final theme in AppTheme.all(dark: th.dark))
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: _ThemeButton(theme: theme, on: theme.id == th.id, onTap: () => game.setTheme(theme.id)),
            ),
          const SizedBox(height: 10),
          Text(
            t('collection.feel'),
            style: context.text(size: 16, color: 'soft', weight: FontWeight.w600),
          ),
          const SizedBox(height: 6),
          for (final s in Shared.data.settings)
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: _SettingButton(
                title: '${s['name']}: ${game.feelSetting(s['id'] as String) ? t('collection.on') : t('collection.off')}',
                about: s['about'] as String,
                on: game.feelSetting(s['id'] as String),
                onTap: () => game.setFeelSetting(s['id'] as String, !game.feelSetting(s['id'] as String)),
              ),
            ),
          const SizedBox(height: 16),
          Text('${t('collection.credit')} ${t('collection.creditLink')}', style: context.text(size: 12, color: 'soft')),
          const SizedBox(height: 12),
          Align(
            alignment: Alignment.centerLeft,
            child: GameButton(
              label: _armed ? t('collection.resetConfirm') : t('collection.reset'),
              onPressed: () {
                if (!_armed) {
                  setState(() => _armed = true);
                  Future.delayed(const Duration(seconds: 3), () {
                    if (mounted) setState(() => _armed = false);
                  });
                  return;
                }
                setState(() => _armed = false);
                game.reset();
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _Slot extends StatelessWidget {
  const _Slot({required this.top, required this.bottom, this.off = false});
  final String top, bottom;
  final bool off;
  @override
  Widget build(BuildContext context) {
    final th = context.theme;
    return Opacity(
      opacity: off ? 0.55 : 1,
      child: Container(
        width: 104,
        padding: const EdgeInsets.all(8),
        decoration: th.fill('card', radius: th.corners(10), border: th.border()),
        child: Column(
          children: [
            Text(
              top,
              style: context.text(size: 15, color: 'dark', weight: FontWeight.w700),
            ),
            Text(
              bottom,
              textAlign: TextAlign.center,
              style: context.text(size: 11, color: 'deep'),
            ),
          ],
        ),
      ),
    );
  }
}

class _ElementSlot extends StatelessWidget {
  const _ElementSlot({required this.e, required this.on, required this.count, required this.game});
  final ElementInfo e;
  final bool on;
  final int count;
  final GameState game;

  @override
  Widget build(BuildContext context) {
    final th = context.theme;
    final look = th.element(e.symbol);
    return Semantics(
      button: true,
      label: on ? t('collection.atomLabel', {'name': e.name, 'count': count}) : t('collection.atomUnknown', {'protons': e.protons}),
      excludeSemantics: true,
      child: InkWell(
        key: Key('get-${e.symbol}'),
        onTap: () {
          if (!on || count == 0) {
            context.feel('tap');
            game.craftHint(e.symbol);
            return;
          }
          game.addAtom(e.symbol);
        },
        child: Opacity(
          opacity: on && count == 0 ? 0.55 : 1,
          child: Container(
            width: 52,
            height: 60,
            alignment: Alignment.center,
            decoration: on
                ? BoxDecoration(color: look.fill, borderRadius: th.corners(8))
                : BoxDecoration(
                    borderRadius: th.corners(8),
                    border: Border.all(color: th.color('soft'), width: 1.5),
                  ),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Text(
                  on ? e.symbol : '${e.protons}',
                  style: TextStyle(fontFamily: th.font, fontSize: 17 * th.fontScale, fontWeight: FontWeight.w700, color: on ? look.ink : th.color('soft')),
                ),
                if (on)
                  Text(
                    '×$count',
                    style: TextStyle(fontFamily: th.font, fontSize: 11 * th.fontScale, color: look.ink),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _ThemeButton extends StatelessWidget {
  const _ThemeButton({required this.theme, required this.on, required this.onTap});
  final AppTheme theme;
  final bool on;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final th = context.theme;
    return Semantics(
      button: true,
      selected: on,
      child: InkWell(
        key: Key('theme-${theme.id}'),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.all(10),
          decoration: theme.fill(
            'bg',
            radius: th.corners(12),
            border: Border.all(color: on ? th.color('sun') : th.color('glow'), width: on ? 3 : 1),
          ),
          child: Row(
            children: [
              for (final k in kinds)
                Container(
                  width: 14,
                  height: 14,
                  margin: const EdgeInsets.only(right: 4),
                  decoration: BoxDecoration(color: theme.particle(k), shape: BoxShape.circle),
                ),
              Container(
                margin: const EdgeInsets.only(left: 4, right: 10),
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                decoration: theme.fill('go', radius: BorderRadius.circular(6)),
                child: Text(
                  t('collection.go'),
                  style: TextStyle(fontFamily: theme.font, color: theme.color('goInk'), fontSize: 12 * theme.fontScale),
                ),
              ),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      theme.name,
                      style: TextStyle(fontFamily: theme.font, color: theme.color('ink'), fontWeight: FontWeight.w700, fontSize: 15 * theme.fontScale),
                    ),
                    Text(
                      theme.about,
                      style: TextStyle(fontFamily: theme.font, color: theme.color('soft'), fontSize: 12 * theme.fontScale),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _SettingButton extends StatelessWidget {
  const _SettingButton({required this.title, required this.about, required this.on, required this.onTap});
  final String title, about;
  final bool on;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final th = context.theme;
    return Semantics(
      button: true,
      toggled: on,
      child: InkWell(
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.all(10),
          decoration: th.fill('card', radius: th.corners(12), border: th.border()),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: context.text(color: 'dark', weight: FontWeight.w700),
              ),
              Text(about, style: context.text(size: 12, color: 'deep')),
            ],
          ),
        ),
      ),
    );
  }
}
