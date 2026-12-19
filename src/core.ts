// The game rules live in the shared Rust library in core/, compiled to WebAssembly (`npm run core`).
// Every rule module (chem, bench, craft, store, levels, geometry, collector/game) calls it through `call()`.
// The Flutter app calls the same commands, so both games follow one set of rules.
import init, { call as wasmCall, initSync } from './core-pkg/atomic_core.js';

let ready = false;

/** Loads the WebAssembly in the browser. Call it once, before any rule is used (see src/boot.ts). */
export async function initCore(): Promise<void> {
  if (ready) return;
  await init();
  ready = true;
}

/** In Node (unit and browser tests import the rule modules there), loads the WebAssembly from disk on first use. */
function initInNode(): boolean {
  const fs = (globalThis as { process?: { getBuiltinModule?(id: string): unknown } }).process?.getBuiltinModule?.('node:fs') as
    | { readFileSync(url: URL): Uint8Array }
    | undefined;
  if (!fs) return false;
  initSync({ module: fs.readFileSync(new URL('./core-pkg/atomic_core_bg.wasm', import.meta.url)) });
  ready = true;
  return true;
}

/** Runs one command in the Rust core. A bad command or argument throws, with the core's message. */
export function call<T>(command: string, args: object = {}): T {
  if (!ready && !initInNode()) throw new Error(`The game rules are not loaded yet (asked for ${command}).`);
  const answer = JSON.parse(wasmCall(command, JSON.stringify(args))) as { ok: T } | { error: string };
  if ('error' in answer) throw new Error(answer.error);
  return answer.ok;
}

/** Runs a command that changes progress (or a game), and copies the change into the object passed in. */
export function change<T>(command: string, target: object, key: string, args: object = {}): T {
  const out = call<{ result: T } & Record<string, unknown>>(command, { ...args, [key]: target });
  Object.assign(target, out[key]);
  return out.result;
}
