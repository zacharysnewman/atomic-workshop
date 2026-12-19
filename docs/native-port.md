# Porting Atomic Sailor to a native mobile app

An evaluation of languages, engines and libraries for a native iOS and Android version, assuming time and effort are no object. Written December 2026.

## Summary

**Recommendation: Godot 4, with the chemistry rules and game simulations in a shared Rust library (via godot-rust).**

If the game will be built mainly from code, for example by a coding agent, Flutter with Flame is the better fit. See "If the game is built from code, without an editor" below.

- Godot draws its UI and 2D natively on the GPU. Its 2D renderer is built for 2D, unlike Unity's, which sits on the 3D engine, and it is competitive with Unity for 2D on phones ([Ocean View Games](https://oceanviewgames.co.uk/blog/posts/unity-vs-godot-vs-unreal-mobile-games)).
- One codebase ships to iOS, Android, desktop and the web. The MIT licence means no fees or runtime terms.
- Godot's UI system (Control nodes and Theme resources) suits a game that is mostly panels, steppers and grids. Our `THEMES` tokens map directly onto Godot Theme resources.
- Godot uses resources and scenes as data, which fits the project's data-driven rule.
- The Rust core keeps the pure, unit-tested rules we already have (`chem.ts`, `bench.ts`, `craft.ts`, `collector/game.ts`) in one fast, portable library. The same library can be compiled to WebAssembly for the web version, so web and native never disagree about chemistry.

There are two other options:

- **Fully native**: Swift with SpriteKit or Metal on iOS, and Kotlin with Compose on Android, sharing the Rust core. This gives the best per-platform polish and the deepest haptics (Core Haptics), but every screen is built twice.
- **Capacitor**: wrap the current web app with native plugins for haptics, storage and store features. This takes days, not months, and could ship while the Godot version is built. Capacitor is the common route for HTML5 games to reach the app stores ([Capacitor games guide](https://www.capacitorjs.com/docs/guides/games)). The ceiling is WebView performance, plus audio and haptics latency.

## If the game is built from code, without an editor

If most of the building is done in code, for example by a coding agent while the owner reviews the results, the editor matters less, and how well the option works from code alone matters more.

**Godot can be used without its editor, but loses some of its edge.**

- **Projects are plain text.** Scenes (`.tscn`), resources such as themes (`.tres`), scripts and `project.godot` are text files, and a script can build every node in code.
- **The command line covers the pipeline.**
  - `godot --headless --import` imports assets.
  - `godot --headless --export-release "Android" game.apk` exports a build.
  - GUT and gdUnit4 run tests headless, so CI works.
- **What gets harder without the editor:**
  - Laying out screens, editing animations and tuning particles: these become code and screenshots.
  - Diffs get noisy: hand-edited scene files carry resource IDs, which the editor tends to rewrite when someone opens the scene.

Every option needs the platform tools to make store builds. iOS needs Xcode on a Mac to sign and upload, and Android needs the Android SDK.

| Option | Works from code alone | Notes |
| --- | --- | --- |
| **Flutter + Flame** (Dart) | Fully: the UI is code | Strong mobile tooling, hot reload, golden-image and widget tests, `flutter build` on the command line. Best fit for screens made of panels, steppers and grids |
| **Bevy** (Rust) | Fully: there is no editor | Data-driven ECS, but mobile support and UI are less mature |
| **React Native + Skia** (TypeScript) | Fully | Keeps TypeScript, but there is no game engine, so the game loop, scenes and audio are ours to build |
| **Godot 4** | Mostly: text scenes and headless builds | Layout, animation and particle tuning are best done in the editor |
| **Fully native** (Swift, Kotlin) | Fully: SwiftUI and Compose are code | Two codebases, and iOS work needs a Mac |
| **Unity** | Poorly | Built around its editor; scene and prefab files are awkward to write by hand |

**Recommendation for a code-first workflow: Flutter + Flame,** with the same shared Rust core and the same JSON data. (As built: the app calls the core through `dart:ffi` with JSON commands, the same interface the web game uses through WebAssembly, rather than `flutter_rust_bridge`.)

- Each screen is one Dart widget tree, which a person or an agent can read, write and test as text.
- The Particle Collector maps onto Flame components and Flame's particle system.
- The 3D molecule viewer is the weak spot: Flutter has no built-in 3D. Draw it in 2D with depth sorting, as the web version does now, or use a 3D package after checking its maturity.

If people will design screens and effects by hand in a visual editor, Godot remains the better choice.

## Options considered

| Option | Strengths | Weaknesses | Verdict |
| --- | --- | --- | --- |
| **Godot 4** (GDScript or C#, plus Rust via GDExtension) | Strong 2D and UI, one codebase, MIT, small builds, built-in particles, tweens, Camera2D shake and audio buses | 3D is behind Unity on high-end phones (not needed here). There are anecdotal reports of mobile hitches ([forum](https://forum.godotengine.org/t/godot-4-mobile-performance/142637)), though Godot's mobile crash rates improved in 2026 ([Godot mobile update](https://godotengine.org/article/godot-mobile-update-apr-2026/)) | **Recommended** |
| **Unity** (C#) | The most mature mobile engine, best profiler, large asset store | Runtime licensing history, heavier builds, 2D sits on a 3D engine, UI Toolkit is less pleasant for panel-heavy games | Strong runner-up |
| **Rust + Bevy** | Pure Rust and ECS, very data-driven, fast | iOS and Android work but the setup is rougher. Android has Vulkan inconsistencies, Bevy is still before 1.0 (0.19 is in release candidates) and has no editor or mature UI ([Bevy](https://bevyengine.org), [meetup report](https://news.lavx.hu/article/bevy-meetup-13-from-vfx-editors-to-ios-games-the-community-shows-its-growing-maturity)) | Promising; revisit after Bevy 1.0 |
| **Flutter + Flame** (Dart) | Good UI framework, Flame for 2D, Forge2D physics, shipped casual games ([overview](https://dev.to/synfinity-dynamics-pvt-ltd/flutter-game-development-in-2026-can-you-build-real-games-with-flutter-peh)) | Game tooling is thinner than Godot's, and Dart is used for nothing else here | Viable |
| **React Native + Skia + Reanimated** (TypeScript) | Reuses TypeScript skills. Skia is a good 2D drawing layer, and Doodle Brawl shipped with it ([Expo](https://expo.dev/blog/doodle-brawl-drawn-in-code)) | Not a game engine: no game loop, scenes or audio, so we would build those ourselves. Low-end Android compositing costs ([Margelo](https://margelo.com/blog/profiling-skia-reanimated-low-end-android/llms.txt), [survey](https://dev.to/grzott/the-react-native-game-engine-gap-in-2026-rnge-skia-phaser-in-webview-expo-gl-55hp)) | Only if TypeScript reuse matters most |
| **Fully native** (Swift + SpriteKit/Metal, Kotlin + Compose) | Best feel, lowest latency, full Core Haptics and Game Center or Play Games | Two UI codebases to keep in step | Best quality, highest cost |
| **Capacitor** (current web app in a native shell) | Ships the existing game almost unchanged, with native plugins | WebView ceiling. Haptics and audio go through plugins | **Do first** as a bridge |
| **Tauri 2 mobile** | Rust backend, small | Mobile support is younger, and store features need custom plugins ([comparison](https://www.abratabia.com/native-wrappers/tauri-vs-capacitor.php)) | Not for this |
| **Go** (Ebitengine, gomobile) | Simple language, Ebitengine runs on phones | Small ecosystem for UI, haptics and stores | Not recommended |

Vite is a web bundler, not a runtime, so it only matters for the web build. Keep it there.

## From what we have to what we recommend

| Piece | What we use now | Recommended for native | Why |
| --- | --- | --- | --- |
| Language for rules | TypeScript (`chem.ts`, `bench.ts`, `craft.ts`, `levels.ts`) | **Rust** core library, also built to WebAssembly for the web | Fast, portable and safe. One source of truth for web and native |
| Language for gameplay and UI | TypeScript with DOM | **GDScript** (or C#) in Godot, calling the Rust core through **godot-rust** (GDExtension) | GDScript iterates quickly. Heavy logic stays in Rust |
| Build and bundling | Vite | **Godot export templates + cargo** (and cargo-ndk for Android); keep Vite for the web | Native builds per platform |
| Engine and renderer | DOM, SVG and Canvas 2D | **Godot 4** with the Mobile or Compatibility renderer | GPU rendering of UI and 2D in one engine |
| UI layout | HTML and CSS, tabs, sticky inventory | Godot **Control** nodes, containers and anchors with safe-area margins | Native touch, focus and keyboard navigation |
| Theme system | `THEMES` tokens → CSS variables and traits | One **Theme resource** per theme, generated from the same token data (keep the tokens as JSON) | Keeps themes as data: a new theme is still one entry |
| Fit-text system | `src/fit.ts` | Label **autowrap and text overrun**, plus a small fit script | Godot has the building blocks |
| Particle Collector | Canvas 2D, custom loop | Godot **Node2D** scenes, **GPUParticles2D** for bursts and star streaks, **Camera2D** offset for shake, and the simulation in Rust | Thousands of particles at 60 to 120 fps |
| Atom Builder nucleus | SVG `ball()` sprites | **MultiMeshInstance2D** or sprites with a shared shader. Instancing handles the 118-proton nuclei | Cheap to draw many identical balls |
| Molecule Builder layout | Custom spring solver (`step()`) | Keep the **custom solver**, ported to Rust. Add **Rapier** (Rust) only if rigid-body collisions are wanted later | Bond geometry is constraint solving, not rigid-body physics |
| 3D molecule viewer | SVG spheres sorted by depth | Godot **3D**: MeshInstance3D spheres and cylinders, PBR materials, an orbit camera | Real lighting, cheap on phones |
| Sound | Web Audio synth recipes (`sound.ts`) | Keep recipes as data. Render them to samples at build time or with **AudioStreamGenerator**, and route through Godot **audio buses**. FMOD is optional | Lower latency, effects buses for ducking and reverb |
| Haptics | None | Godot `Input.vibrate_handheld` (recent versions take an amplitude) on Android. A **Core Haptics** plugin on iOS for patterns | Taptic feedback is a large part of game feel |
| Celebrations | `celebrate.ts` overlays and CSS confetti | Godot scene with **Tweens** and GPUParticles2D confetti, driven by the same celebration data | Same system, richer effects |
| Saved progress | `localStorage` | `user://` JSON (same schema), plus iCloud key-value or **Game Center / Play Games** saved games | Survives reinstalls and moves between devices |
| Element data | `data/elements.json`, generated from IAEA and **mendeleev** (Python) | **Keep** the generator and ship the JSON. The Rust **mendeleev** crate exists but is a separate project ([docs](https://docs.rs/mendeleev)) | Our data is checked against IAEA. No runtime API is needed |
| Molecule data and checks | `data/molecules.json`, RDKit in Python (`check_data.py`) | **Keep RDKit offline** in CI. The runtime uses our own SMILES matcher in Rust. **RDKit.js** is too large for a game client ([RDKit.js](https://github.com/rdkit/rdkit-js)) | Small app, chemistry still verified |
| Unit tests | Vitest | **cargo test** for the core, **GUT** or **gdUnit4** for scenes | Same per-element and per-molecule coverage |
| UI tests | Playwright in phone Chromium | **Maestro** flows on emulators and simulators, kept alongside Playwright for the web | Real device UI automation |
| CI and release | GitHub Actions → Pages | GitHub Actions + **fastlane** → TestFlight and Play internal testing; Pages stays for the web | Automated store builds |
| Fonts | Google Fonts (Fredoka, Silkscreen, Share Tech Mono) | **Bundle the font files** (all OFL licensed) | Works offline, no network fonts |
| Analytics and crashes | None | **Sentry** (Godot SDK), with opt-in analytics | Real-device crash reports |

## Suggested path

1. **Now:** wrap the web game with Capacitor and `@capacitor/haptics`, and put it on TestFlight and Play internal testing. This tests the market and haptics cheaply.
   - Native haptics do not need a port. `@capacitor/haptics` gives impact, notification, selection and plain vibration on both platforms, and the web code can call it from any game event, not only from taps.
   - Only long designed patterns, such as a rising rumble, need a small custom or community plugin.
2. **Next:** move the pure rules into a Rust crate, use it from the web build through WebAssembly, and keep all current tests passing. This de-risks the port without changing the game.
3. **Then:** build the Godot version screen by screen against the same Rust core and the same JSON data, starting with the Particle Collector, where native rendering gains the most.

Treat the dated claims above as of December 2026; most come from vendor blogs or community reports and should be re-checked before committing.
