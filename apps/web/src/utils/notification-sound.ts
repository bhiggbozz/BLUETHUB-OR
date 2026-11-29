/**
 * Short in-class notification chimes, synthesized with Web Audio so there are
 * no sound files to ship or cache. Three distinct sounds so the teacher can tell
 * them apart without looking:
 *  - "join"  — soft two-note rise (a student came into the class);
 *  - "leave" — the same two notes falling (a student left the class);
 *  - "hand"  — brighter three-note ping (a student raised their hand).
 *
 * Browsers only let audio start after the user has interacted with the page.
 * The teacher always clicks into the class, so that's normally already true;
 * `primeNotificationSounds()` additionally resumes the context on the next
 * tap/keypress in case it was created suspended.
 */

export type NotificationSound = "join" | "leave" | "hand";

/** Notes as [frequency Hz, start offset s, duration s]. */
const SOUNDS: Record<NotificationSound, Array<[number, number, number]>> = {
  join: [
    [659.25, 0, 0.18], // E5
    [987.77, 0.12, 0.28], // B5
  ],
  leave: [
    [987.77, 0, 0.18], // B5
    [659.25, 0.12, 0.3], // E5
  ],
  hand: [
    [880, 0, 0.12], // A5
    [1108.73, 0.09, 0.12], // C#6
    [1318.51, 0.18, 0.26], // E6
  ],
};

const PEAK_GAIN = 0.18;

/** Several students joining in the same moment get one chime, not a pile-up. */
const MIN_GAP_MS = 700;

let ctx: AudioContext | null = null;
const lastPlayed: Partial<Record<NotificationSound, number>> = {};

function getContext(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
  } catch {
    return null;
  }
  return ctx;
}

/** Resume the shared context on the next user gesture (one-shot). Returns a cleanup. */
export function primeNotificationSounds(): () => void {
  const unlock = () => {
    const c = getContext();
    if (c && c.state === "suspended") void c.resume().catch(() => {});
  };
  const opts = { once: true, capture: true } as const;
  window.addEventListener("pointerdown", unlock, opts);
  window.addEventListener("keydown", unlock, opts);
  return () => {
    window.removeEventListener("pointerdown", unlock, opts);
    window.removeEventListener("keydown", unlock, opts);
  };
}

export function playNotificationSound(kind: NotificationSound): void {
  const now = Date.now();
  if (now - (lastPlayed[kind] ?? 0) < MIN_GAP_MS) return;
  lastPlayed[kind] = now;

  const c = getContext();
  if (!c) return;
  if (c.state === "suspended") void c.resume().catch(() => {});

  try {
    const start = c.currentTime + 0.01;
    const master = c.createGain();
    master.gain.value = 1;
    master.connect(c.destination);

    for (const [freq, offset, duration] of SOUNDS[kind]) {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const t0 = start + offset;
      // Quick attack, smooth exponential decay — a bell-ish "ding", no click.
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(PEAK_GAIN, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(gain).connect(master);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    }
  } catch {
    // A notification sound is a nicety — never let it break the class.
  }
}
