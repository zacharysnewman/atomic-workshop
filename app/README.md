# Atomic Sailor app

The same game as the web version, for iOS and Android, built with Flutter and Flame.

The game rules run in the shared Rust core (`../core`). `hook/build.dart` compiles it, through the small C library in
`rust/`, for each platform when the app builds. The app calls it with JSON commands (`lib/core.dart`), the same ones the
web game sends through WebAssembly. Text, themes, sounds and feedback come from `../data` through the core.

| Path | Contents |
| --- | --- |
| `lib/main.dart` | The app shell: header, inventory, level panel, tabs and celebrations |
| `lib/screens/` | Particle Collector (Flame), Atom Builder, Molecule Builder, Collection and the 3D viewer |
| `lib/game/` | Shared data and text (`shared.dart`), saved state (`state.dart`) and game feel (`feel.dart`) |
| `lib/ui/` | Themes (`palette.dart`), shared widgets and screen effects |
| `rust/` | The C functions the app loads, over `../core` |
| `assets/fonts/` | Fredoka, Silkscreen and Share Tech Mono, under the SIL Open Font License |

## Run and test

You need Flutter (the version in `../.github/workflows/app.yml`) and [rustup](https://rustup.rs). The first build
installs the Rust toolchain pinned in `rust/rust-toolchain.toml`.

```sh
flutter test                 # widget tests, against the real Rust core
flutter run                  # on a connected phone or simulator
flutter build apk            # Android
flutter build ios            # iOS, on a Mac
```

To look at every screen in four themes:

```sh
flutter test test/screenshots_test.dart --update-goldens --dart-define=SCREENSHOTS=true
```

The pictures go to `test/screenshots/`.
