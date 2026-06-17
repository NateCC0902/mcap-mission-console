// ============================================================================
// SOG / COG derivation from /gps/fix position deltas (bag-reference.md §7).
// /gps/vel is empty in this bag, so velocity is finite-differenced from fixes.
// ============================================================================

const M_PER_DEG_LAT = 111_320;

export interface FixPoint {
  lat: number;
  lon: number;
  /** seconds (any consistent base) */
  t: number;
}

export interface SogCog {
  /** speed over ground, m/s */
  sog: number;
  /** course over ground, degrees [0,360) */
  cog: number;
}

/** local east/north metres of `b` relative to `a` (small-distance flat-earth). */
export function deltaMeters(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const dN = (b.lat - a.lat) * M_PER_DEG_LAT;
  const dE = (b.lon - a.lon) * M_PER_DEG_LAT * Math.cos((a.lat * Math.PI) / 180);
  return { dE, dN };
}

/** SOG (m/s) + COG (deg) between two consecutive fixes. null if Δt ≤ 0. */
export function sogCog(prev: FixPoint, cur: FixPoint): SogCog | null {
  const dt = cur.t - prev.t;
  if (dt <= 0) return null;
  const { dE, dN } = deltaMeters(prev, cur);
  const dist = Math.hypot(dE, dN);
  const sog = dist / dt;
  let cog = (Math.atan2(dE, dN) * 180) / Math.PI; // 0° = North, clockwise
  cog = ((cog % 360) + 360) % 360;
  return { sog, cog };
}

export const MS_TO_KNOTS = 1.94384;

export function toKnots(ms: number): number {
  return ms * MS_TO_KNOTS;
}

/** valid fix gate: not NO_FIX and not the (0,0) sentinel (bag-reference.md §7). */
export function isValidFix(lat: number, lon: number, status: number): boolean {
  return status >= 0 && !(lat === 0 && lon === 0);
}
