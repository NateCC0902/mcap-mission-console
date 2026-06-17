// ============================================================================
// Formatting helpers (panel-spec §6d formatters + header chip).
// ============================================================================

const pad2 = (n: number) => String(Math.floor(n)).padStart(2, "0");

/** MM:SS from seconds. */
export function fmtT(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${pad2(m)}:${pad2(s)}`;
}

/** MM:SS.mmm from seconds. */
export function fmtMs(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec - Math.floor(sec)) * 1000);
  return `${pad2(m)}:${pad2(s)}.${String(ms).padStart(3, "0")}`;
}

/** value formatter: '--' for null/NaN, else toFixed(n). */
export function f(v: number | null | undefined, n = 1): string {
  return v == null || !Number.isFinite(v) ? "--" : v.toFixed(n);
}

/** integer with thousands separators (322405 → "322,405"). */
export function fmtInt(v: number): string {
  return Math.round(v).toLocaleString("en-US");
}

/** decimal file size to match the header chip ("6.2 GB"). */
export function fmtBytes(bytes: number): string {
  if (!Number.isFinite(bytes)) return "--";
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(1)} MB`;
  if (bytes >= 1e3) return `${(bytes / 1e3).toFixed(1)} KB`;
  return `${bytes} B`;
}

/** Hz with one decimal, or "—" for empty channels. */
export function fmtHz(hz: number): string {
  return hz > 0 ? `${hz.toFixed(2)} Hz` : "—";
}

export interface Rpy {
  roll: number;
  pitch: number;
  yaw: number;
}

/** quaternion (x,y,z,w) → roll/pitch/yaw in RADIANS (ZYX / REP-103). */
export function quatToRpy(x: number, y: number, z: number, w: number): Rpy {
  // roll (x-axis)
  const sinr = 2 * (w * x + y * z);
  const cosr = 1 - 2 * (x * x + y * y);
  const roll = Math.atan2(sinr, cosr);
  // pitch (y-axis)
  const sinp = 2 * (w * y - z * x);
  const pitch = Math.abs(sinp) >= 1 ? Math.sign(sinp) * (Math.PI / 2) : Math.asin(sinp);
  // yaw (z-axis)
  const siny = 2 * (w * z + x * y);
  const cosy = 1 - 2 * (y * y + z * z);
  const yaw = Math.atan2(siny, cosy);
  return { roll, pitch, yaw };
}

export const deg = (rad: number) => (rad * 180) / Math.PI;
export const rad = (d: number) => (d * Math.PI) / 180;

/** wrap to [0, 360). */
export function wrap360(d: number): number {
  return ((d % 360) + 360) % 360;
}
