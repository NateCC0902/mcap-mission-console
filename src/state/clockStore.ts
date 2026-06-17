import { create } from "zustand";

// ============================================================================
// Playback clock — the single source of truth (design.md §2, tech-notes.md §6).
//
// The playhead `tNs` is ABSOLUTE log-time nanoseconds as bigint. Bag epoch ns
// (~1.78e18) far exceeds Number.MAX_SAFE_INTEGER, so a JS number would lose
// precision — every panel narrows to Number(tNs - startNs) only at the edge.
// ============================================================================

export type Speed = 1 | 2 | 4 | 8;

const NUDGE_NS = 5_000_000_000n; // ±5 s
const TICK_MS = 100;

function clampNs(t: bigint, startNs: bigint, durationNs: bigint): bigint {
  const end = startNs + durationNs;
  return t < startNs ? startNs : t > end ? end : t;
}

export interface ClockState {
  tNs: bigint;
  playing: boolean;
  speed: Speed;
  startNs: bigint;
  durationNs: bigint;
  /** loop at end vs stop (panel-spec §6 `loopPlayback`, default false) */
  loop: boolean;

  // --- actions ---
  setBounds: (startNs: bigint, durationNs: bigint) => void;
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  /** explicit speed */
  setSpeed: (s: Speed) => void;
  /** cycle 1 → 2 → 4 → 8 → 1 (footer speed button) */
  cycleSpeed: () => void;
  /** seek + pause (scrubber, marker click) */
  seekNs: (tNs: bigint) => void;
  /** raw set without pausing (used by the tick driver) */
  setTNs: (tNs: bigint) => void;
  /** add a signed delta, clamped to bounds */
  nudge: (deltaNs: bigint) => void;
  back: () => void;
  fwd: () => void;
  restart: () => void;
  setLoop: (loop: boolean) => void;
  /** advance one 100 ms tick × speed; stop/loop at end. Returns nothing. */
  tick: () => void;
}

export const useClock = create<ClockState>()((set, get) => ({
  tNs: 0n,
  playing: false,
  speed: 1,
  startNs: 0n,
  durationNs: 0n,
  loop: false,

  setBounds: (startNs, durationNs) => set({ startNs, durationNs, tNs: startNs, playing: false }),

  play: () => set({ playing: true }),
  pause: () => set({ playing: false }),
  togglePlay: () => set((s) => ({ playing: !s.playing })),

  setSpeed: (speed) => set({ speed }),
  cycleSpeed: () => set((s) => ({ speed: (s.speed >= 8 ? 1 : s.speed * 2) as Speed })),

  seekNs: (tNs) => {
    const { startNs, durationNs } = get();
    set({ tNs: clampNs(tNs, startNs, durationNs), playing: false });
  },
  setTNs: (tNs) => {
    const { startNs, durationNs } = get();
    set({ tNs: clampNs(tNs, startNs, durationNs) });
  },

  nudge: (deltaNs) => {
    const { tNs, startNs, durationNs } = get();
    set({ tNs: clampNs(tNs + deltaNs, startNs, durationNs) });
  },
  back: () => get().nudge(-NUDGE_NS),
  fwd: () => get().nudge(NUDGE_NS),
  restart: () => set((s) => ({ tNs: s.startNs })),

  setLoop: (loop) => set({ loop }),

  tick: () => {
    const { playing, speed, tNs, startNs, durationNs, loop } = get();
    if (!playing) return;
    const endNs = startNs + durationNs;
    const next = tNs + BigInt(Math.round(TICK_MS * 1e6 * speed)); // 100 ms × speed, in ns
    if (next >= endNs) {
      if (loop) set({ tNs: startNs });
      else set({ tNs: endNs, playing: false });
    } else {
      set({ tNs: next });
    }
  },
}));

/** seconds-relative-to-start at the current playhead (for charts/labels). */
export const tSecRel = (s: ClockState) => Number(s.tNs - s.startNs) / 1e9;
