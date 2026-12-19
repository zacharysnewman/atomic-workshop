// Draws the Particle Collector on a canvas and wires up touch, mouse and keyboard.
import { $, type Ctx } from '../app';
import { PARTICLE_LOOK, particleWord } from '../look';
import { hasTrait, onTheme, particleColor, tokens } from '../theme';
import {
  HEIGHT,
  PARTICLES,
  RADIUS,
  SHIELDS,
  SHIP_RADIUS,
  SHIP_Y,
  WIDTH,
  createGame,
  start,
  step,
  type Game,
  type Input,
  type Particle,
} from './game';
import { feel, type Feedback } from '../feel';

interface Popup {
  text: string;
  color: string;
  x: number;
  y: number;
  age: number;
}

export interface Collector {
  /** Called when the tab is shown or hidden. */
  setActive(active: boolean): void;
  readonly game: Game;
}

/** The star field: speeds in game units per second, and how long a star's streak is per unit of speed. */
const STARS = { slowest: 90, fastest: 420, streak: 0.03 } as const;

export function initCollector(ctx: Ctx): Collector {
  const canvas = $<HTMLCanvasElement>('arena');
  const card = $('arcadeCard');
  const play = $<HTMLButtonElement>('play');
  const pause = $<HTMLButtonElement>('pause');
  const msg = $('msgC');
  const g = canvas.getContext('2d');
  if (!g) throw new Error('Canvas is not supported');

  const game = createGame(Date.now(), ctx.reducedMotion);
  const input: Input = { dir: 0, targetX: null };
  const keys = new Set<string>();
  let popups: Popup[] = [];
  let scale = 1;
  let active = false;
  let frame = 0;
  let last = 0;
  // Quick runs of hits rise in pitch.
  let streak = 0;
  let streakUntil = 0;
  // Game feel, drawn on the canvas from the FEEDBACK table in src/feel.ts.
  interface Spark { x: number; y: number; vx: number; vy: number; age: number; color: string }
  let sparks: Spark[] = [];
  let shakePx = 0;
  let shakeLeft = 0;
  let flashLeft = 0;
  let flashFor = 1;
  let freezeUntil = 0;
  let recoil = 0;
  /** Applies the canvas part of a feedback plan at a point. */
  function fx(f: Feedback, x = game.shipX, y = SHIP_Y, color = tokens().sun): void {
    if (f.sparks) {
      for (let i = 0; i < f.sparks; i++) {
        const a = (i / f.sparks) * Math.PI * 2 + Math.random() * 0.5;
        const v = 60 + Math.random() * 90;
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, color });
      }
    }
    if (f.shake && f.shake >= shakePx) {
      shakePx = f.shake;
      shakeLeft = 0.28;
    }
    // Bad news flashes the whole arena red. Good flashes show as sparks at the spot instead.
    if (f.flash && f.bad) flashLeft = flashFor = f.flash / 1000;
    if (f.hitStop) freezeUntil = performance.now() + f.hitStop;
    if (f.kick) recoil = f.kick;
  }

  // Stars stream down past the collector, so it seems to fly upward fast. Nearer stars are bigger, faster and streak.
  const stars = Array.from({ length: 46 }, (_, i) => {
    const near = (i % 4) / 3;
    return { x: (i * 97.3) % WIDTH, y: (i * 53.7) % HEIGHT, r: 0.8 + near * 0.9, v: STARS.slowest + near * (STARS.fastest - STARS.slowest) };
  });

  function resize(): void {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return;
    scale = rect.width / WIDTH;
    if (hasTrait('pixel')) {
      // Pixel themes draw at half the game's resolution and let CSS scale it up with hard edges.
      canvas.width = WIDTH / 2;
      canvas.height = HEIGHT / 2;
      g!.setTransform(0.5, 0, 0, 0.5, 0, 0);
    } else {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      g!.setTransform(dpr * scale, 0, 0, dpr * (rect.height / HEIGHT), 0, 0);
    }
    draw();
  }
  new ResizeObserver(resize).observe(canvas);
  onTheme(resize);
  const font = (size: number) => `600 ${size}px ${tokens().font}`;

  function hud(): void {
    for (const k of PARTICLES) $(`run-${k}`).textContent = String(game.run[k]);
    $('shields').textContent = '◆'.repeat(Math.max(0, game.shields)) + '◇'.repeat(SHIELDS - Math.max(0, game.shields));
    $('shields').setAttribute('aria-label', `${game.shields} of ${SHIELDS} shields left`);
    $('wave').textContent = game.wave ? `Wave ${game.wave}` : '';
    pause.textContent = game.status === 'paused' ? 'Resume' : 'Pause';
    pause.disabled = game.status !== 'playing' && game.status !== 'paused';
    card.hidden = game.status === 'playing';
  }

  function showCard(title: string, body: string, button: string): void {
    card.querySelector('b')!.textContent = title;
    card.querySelector('p')!.textContent = body;
    play.textContent = button;
  }

  function runSummary(): string {
    const got = PARTICLES.filter((k) => game.run[k]).map((k) => particleWord(k, game.run[k]));
    if (!got.length) return 'You collected nothing this time. Keep the collector under a particle: it fires by itself.';
    const list = got.length > 1 ? `${got.slice(0, -1).join(', ')} and ${got[got.length - 1]}` : got[0];
    return `You collected ${list}. They're in your inventory, ready for the Atom Builder.`;
  }

  function begin(): void {
    start(game);
    fx(feel('start', { drawn: true }));
    popups = [];
    sparks = [];
    msg.textContent = 'Move the collector under a particle. It fires by itself. Diving particles knock out a shield.';
    hud();
    canvas.focus({ preventScroll: true });
    loop();
  }

  function togglePause(): void {
    if (game.status === 'playing') {
      game.status = 'paused';
      showCard('Paused', 'Your particles so far are already in your inventory.', 'Resume');
      msg.textContent = 'Paused.';
    } else if (game.status === 'paused') {
      game.status = 'playing';
      msg.textContent = 'Back in the game.';
      canvas.focus({ preventScroll: true });
      loop();
    }
    hud();
  }

  play.addEventListener('click', () => (game.status === 'paused' ? togglePause() : begin()));
  pause.addEventListener('click', togglePause);

  function handle(events: ReturnType<typeof step>): void {
    let changed = false;
    for (const ev of events) {
      if (ev.kind === 'shoot') {
        fx(feel('shoot', { drawn: true }));
      } else if (ev.kind === 'collect') {
        streak = game.time < streakUntil ? Math.min(streak + 1, 12) : 0;
        streakUntil = game.time + 1.2;
        fx(feel(`collect-${ev.particle}`, { pitch: 2 ** (streak / 12), drawn: true }), ev.x, ev.y, particleColor(ev.particle));
        ctx.progress.particles[ev.particle]++;
        ctx.progress.collected++;
        changed = true;
        popups.push({ text: `+1 ${PARTICLE_LOOK[ev.particle].one}`, color: particleColor(ev.particle), x: ev.x, y: ev.y, age: 0 });
      } else if (ev.kind === 'hit') {
        fx(feel('hit', { drawn: true }));
        msg.textContent = ev.shields
          ? `A diving particle knocked out a shield. ${ev.shields} left. Move out of the way of particles heading down.`
          : 'Out of shields.';
      } else if (ev.kind === 'wave') {
        fx(feel('wave', { drawn: true }));
        msg.textContent = `Wave ${ev.wave}. These particles dive more often.`;
      } else if (ev.kind === 'over') {
        fx(feel('over', { drawn: true }));
        showCard('Run over', runSummary(), 'Play again');
        msg.textContent = runSummary();
      }
    }
    if (changed) {
      ctx.save();
      ctx.refresh();
    }
    if (events.some((e) => e.kind !== 'shoot')) hud();
  }

  function loop(): void {
    cancelAnimationFrame(frame);
    last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      input.dir = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
      if (input.dir) input.targetX = null;
      // A freeze frame holds the action for a moment, but effects keep moving.
      if (now >= freezeUntil) handle(step(game, dt, input));
      for (const p of popups) p.age += dt;
      popups = popups.filter((p) => p.age < 0.9);
      for (const k of sparks) {
        k.age += dt;
        k.x += k.vx * dt;
        k.y += k.vy * dt;
        k.vx *= 0.92;
        k.vy *= 0.92;
      }
      sparks = sparks.filter((k) => k.age < 0.45);
      shakeLeft = Math.max(0, shakeLeft - dt);
      flashLeft = Math.max(0, flashLeft - dt);
      recoil = Math.max(0, recoil - dt * 30);
      draw();
      if (active && (game.status === 'playing' || popups.length || sparks.length || shakeLeft || flashLeft)) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  // ---------- drawing ----------
  function particle(type: Particle, x: number, y: number): void {
    const r = RADIUS[type];
    const look = PARTICLE_LOOK[type];
    const fill = particleColor(type);
    const glow = hasTrait('glow');
    g!.beginPath();
    g!.arc(x, y, r, 0, Math.PI * 2);
    if (glow) {
      // Outlines only, with a glow.
      g!.shadowColor = fill;
      g!.shadowBlur = 8;
      g!.strokeStyle = fill;
      g!.lineWidth = 2;
      g!.stroke();
      g!.shadowBlur = 0;
    } else {
      g!.fillStyle = fill;
      g!.fill();
      if (hasTrait('pixel')) {
        g!.strokeStyle = tokens().outline;
        g!.lineWidth = 2;
        g!.stroke();
      } else {
        const shine = g!.createRadialGradient(x - r * 0.35, y - r * 0.4, 0, x, y, r);
        shine.addColorStop(0, 'rgba(255,255,255,.65)');
        shine.addColorStop(0.5, 'rgba(255,255,255,0)');
        shine.addColorStop(1, 'rgba(23,50,58,.4)');
        g!.fillStyle = shine;
        g!.fill();
      }
    }
    if (look.sign) {
      g!.fillStyle = glow ? fill : tokens().pi;
      g!.font = font(type === 'e' ? 13 : 17);
      g!.textAlign = 'center';
      g!.textBaseline = 'middle';
      g!.fillText(look.sign, x, y + 1);
    }
  }

  function draw(): void {
    g!.save();
    g!.clearRect(0, 0, WIDTH, HEIGHT);
    if (shakeLeft > 0) {
      const k = shakePx * (shakeLeft / 0.28);
      g!.translate((Math.random() * 2 - 1) * k, (Math.random() * 2 - 1) * k);
    }
    g!.fillStyle = tokens().star;
    for (const s of stars) {
      // Reduced motion keeps the stars still.
      const y = game.calm ? s.y : (s.y + game.time * s.v) % (HEIGHT + 40) - 20;
      const streak = game.calm ? 0 : s.v * STARS.streak;
      g!.fillRect(s.x - s.r, y - streak, s.r * 2, s.r * 2 + streak);
    }
    for (const e of game.enemies) if (e.mode !== 'wait') particle(e.type, e.x, e.y);
    g!.strokeStyle = tokens().sun;
    g!.lineWidth = 4;
    g!.lineCap = 'round';
    for (const s of game.shots) {
      g!.beginPath();
      g!.moveTo(s.x, s.y);
      g!.lineTo(s.x, s.y + 12);
      g!.stroke();
    }
    // The collector: a rounded dish with a glowing core.
    const blink = game.invulnerable > 0 && !game.calm && Math.floor(game.time * 10) % 2 === 0;
    if (game.status !== 'over' && !blink) {
      const x = game.shipX;
      const y = SHIP_Y + recoil;
      g!.globalAlpha = game.invulnerable > 0 ? 0.6 : 1;
      g!.fillStyle = tokens().ship;
      g!.beginPath();
      g!.moveTo(x, y - SHIP_RADIUS - 4);
      g!.lineTo(x + SHIP_RADIUS + 6, y + SHIP_RADIUS - 2);
      g!.quadraticCurveTo(x, y + 4, x - SHIP_RADIUS - 6, y + SHIP_RADIUS - 2);
      g!.closePath();
      g!.fill();
      g!.fillStyle = tokens().sun;
      g!.beginPath();
      g!.arc(x, y + 1, 5, 0, Math.PI * 2);
      g!.fill();
      g!.globalAlpha = 1;
    }
    g!.textAlign = 'center';
    g!.textBaseline = 'middle';
    g!.font = font(14);
    for (const p of popups) {
      g!.globalAlpha = 1 - p.age / 0.9;
      g!.fillStyle = p.color;
      g!.fillText(p.text, p.x, p.y - (game.calm ? 0 : p.age * 30));
    }
    for (const k of sparks) {
      g!.globalAlpha = 1 - k.age / 0.45;
      g!.fillStyle = k.color;
      g!.fillRect(k.x - 2, k.y - 2, 4, 4);
    }
    g!.globalAlpha = 1;
    g!.restore();
    if (flashLeft > 0) {
      g!.globalAlpha = 0.35 * (flashLeft / flashFor);
      g!.fillStyle = tokens().red;
      g!.fillRect(0, 0, WIDTH, HEIGHT);
      g!.globalAlpha = 1;
    }
    if (game.status === 'playing' && game.wavePause > 0) {
      g!.fillStyle = tokens().ink;
      g!.font = font(22);
      g!.fillText(`Wave ${game.wave + 1}`, WIDTH / 2, HEIGHT * 0.4);
    }
  }

  // ---------- input ----------
  const toGame = (e: PointerEvent) => (e.clientX - canvas.getBoundingClientRect().left) / scale;
  canvas.addEventListener('pointerdown', (e) => {
    input.targetX = toGame(e);
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Not every pointer can be captured.
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' || e.buttons) input.targetX = toGame(e);
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) {
    canvas.addEventListener(type, (e) => {
      if (e.pointerType !== 'mouse' || type === 'pointerleave') input.targetX = null;
    });
  }
  const keyName = (k: string) => (k === 'ArrowLeft' || k === 'a' || k === 'A' ? 'left' : k === 'ArrowRight' || k === 'd' || k === 'D' ? 'right' : null);
  canvas.addEventListener('keydown', (e) => {
    const k = keyName(e.key);
    if (k) {
      keys.add(k);
      e.preventDefault();
    } else if (e.key === ' ' || e.key === 'Enter' || e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
      e.preventDefault();
      if (game.status === 'ready' || game.status === 'over') {
        if (e.key === ' ' || e.key === 'Enter') begin();
      } else togglePause();
    }
  });
  canvas.addEventListener('keyup', (e) => {
    const k = keyName(e.key);
    if (k) keys.delete(k);
  });
  canvas.addEventListener('blur', () => keys.clear());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.status === 'playing') togglePause();
  });

  showCard(
    'Particle Collector',
    'Every atom is made of protons, neutrons and electrons. Collect them here, then build atoms from them in the Atom Builder.',
    'Start',
  );
  hud();

  return {
    game,
    setActive(on: boolean) {
      active = on;
      if (!on && game.status === 'playing') togglePause();
      if (on) {
        resize();
        if (!msg.textContent) msg.textContent = 'Drag, or use the arrow keys, to move. The collector fires by itself.';
      }
    },
  };
}
