// Loads the game rules (WebAssembly from core/) before anything else runs, then starts the game.
import { initCore } from './core';

await initCore();
await import('./main');
