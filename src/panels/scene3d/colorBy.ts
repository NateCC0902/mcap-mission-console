// ============================================================================
// Per-point colouring for the 3D scene. Pure functions: given a CloudFrame and
// a mode, write an RGB Float32Array(count*3) (channels 0..1) for the THREE
// `color` BufferAttribute. Palettes follow panel-spec §1 / design.md §3.
// ============================================================================
import type { CloudFrame } from "../../bag/types";

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

// --- height ramp: water #1f8fb0 → #22d3ee → #2dd4bf → #34d399 → tall #fbbf24 --
const HEIGHT_STOPS: [number, number, number][] = [
  [0x1f / 255, 0x8f / 255, 0xb0 / 255],
  [0x22 / 255, 0xd3 / 255, 0xee / 255],
  [0x2d / 255, 0xd4 / 255, 0xbf / 255],
  [0x34 / 255, 0xd3 / 255, 0x99 / 255],
  [0xfb / 255, 0xbf / 255, 0x24 / 255],
];

/** sample a multi-stop ramp at t∈[0,1] into out[p..p+2]. */
function rampInto(stops: [number, number, number][], t: number, out: Float32Array, p: number) {
  t = clamp01(t);
  const seg = (stops.length - 1) * t;
  const i = Math.min(stops.length - 2, Math.floor(seg));
  const f = seg - i;
  const a = stops[i];
  const b = stops[i + 1];
  out[p] = a[0] + (b[0] - a[0]) * f;
  out[p + 1] = a[1] + (b[1] - a[1]) * f;
  out[p + 2] = a[2] + (b[2] - a[2]) * f;
}

function fill(out: Float32Array, p: number, r: number, g: number, b: number) {
  out[p] = r;
  out[p + 1] = g;
  out[p + 2] = b;
}

export type LidarColorMode = "height" | "intensity" | "ring";

/** ring palette — 8 distinct hues cycled by ring index (Ouster OS-0-32). */
const RING_HUES: [number, number, number][] = [
  [0x22 / 255, 0xd3 / 255, 0xee / 255],
  [0x34 / 255, 0xd3 / 255, 0x99 / 255],
  [0xfb / 255, 0xbf / 255, 0x24 / 255],
  [0xa7 / 255, 0x8b / 255, 0xfa / 255],
  [0xf4 / 255, 0x72 / 255, 0xb6 / 255],
  [0x60 / 255, 0xa5 / 255, 0xfa / 255],
  [0x2d / 255, 0xd4 / 255, 0xbf / 255],
  [0xfb / 255, 0x92 / 255, 0x3c / 255],
];

/** colour a lidar cloud by height(z) / intensity / ring → RGB Float32Array. */
export function colorLidar(frame: CloudFrame, mode: LidarColorMode): Float32Array {
  const n = frame.count;
  const out = new Float32Array(n * 3);
  const xyz = frame.xyz;

  if (mode === "intensity") {
    const intensity = frame.attrs.intensity;
    if (intensity) {
      for (let i = 0; i < n; i++) rampInto(HEIGHT_STOPS, intensity[i] / 255, out, i * 3);
      return out;
    }
    // no intensity attr → fall through to height
  }

  if (mode === "ring") {
    const ring = frame.attrs.ring;
    if (ring) {
      for (let i = 0; i < n; i++) {
        const c = RING_HUES[Math.abs(ring[i] | 0) % RING_HUES.length];
        fill(out, i * 3, c[0], c[1], c[2]);
      }
      return out;
    }
    // no ring attr → fall through to height
  }

  // height (default): map z over a sensible water→tall band.
  for (let i = 0; i < n; i++) {
    const z = xyz[i * 3 + 2];
    rampInto(HEIGHT_STOPS, (z + 2) / 12, out, i * 3);
  }
  return out;
}

// --- radar radial velocity: closing < -1 red, |v| < 1 amber, opening > 1 green
const RED: [number, number, number] = [0xf8 / 255, 0x71 / 255, 0x71 / 255];
const AMBER: [number, number, number] = [0xfb / 255, 0xbf / 255, 0x24 / 255];
const GREEN: [number, number, number] = [0x34 / 255, 0xd3 / 255, 0x99 / 255];

/** colour radar detections by radial velocity (attrs.v) → RGB Float32Array. */
export function colorRadarRadial(frame: CloudFrame): Float32Array {
  const n = frame.count;
  const out = new Float32Array(n * 3);
  const v = frame.attrs.v;
  for (let i = 0; i < n; i++) {
    const vel = v ? v[i] : 0;
    const c = vel < -1 ? RED : vel > 1 ? GREEN : AMBER;
    fill(out, i * 3, c[0], c[1], c[2]);
  }
  return out;
}

/** colour a velocity scalar (single value → rgb triple) for stalks/markers. */
export function radialColor(vel: number): [number, number, number] {
  return vel < -1 ? RED : vel > 1 ? GREEN : AMBER;
}

/** depth cloud: true colour from unpacked attrs.r/g/b (0..1) → RGB Float32Array. */
export function colorDepthRgb(frame: CloudFrame): Float32Array {
  const n = frame.count;
  const out = new Float32Array(n * 3);
  const r = frame.attrs.r;
  const g = frame.attrs.g;
  const b = frame.attrs.b;
  if (r && g && b) {
    for (let i = 0; i < n; i++) fill(out, i * 3, r[i], g[i], b[i]);
  } else {
    // no colour attrs → neutral grey, never crash
    out.fill(0.6);
  }
  return out;
}
