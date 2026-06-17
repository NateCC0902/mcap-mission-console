import type { SeriesTable } from "../bag/types";

// ============================================================================
// Series-store read path — nearest-sample binary search at the playhead
// (tech-notes.md §6). `t` is ns relative to startNs (Float64, ascending);
// narrow the bigint playhead with Number(tNs - startNs) before calling.
// ============================================================================

/** largest index with t[i] ≤ relNs; 0 if before first; -1 if empty. */
export function sampleIdx(t: Float64Array, relNs: number): number {
  const n = t.length;
  if (n === 0) return -1;
  let lo = 0,
    hi = n - 1,
    ans = 0;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (t[m] <= relNs) {
      ans = m;
      lo = m + 1;
    } else {
      hi = m - 1;
    }
  }
  return ans;
}

/**
 * Value of one column at the playhead (nearest sample ≤ relNs), or null.
 * NaN-aware: interleaved tables (e.g. /wifi/* where each row updates only one
 * field) leave the others NaN, so we walk back to the last finite sample.
 */
export function valueAt(
  table: SeriesTable | undefined,
  col: string,
  relNs: number,
): number | null {
  if (!table) return null;
  const arr = table.cols[col];
  if (!arr || arr.length === 0) return null;
  let i = sampleIdx(table.t, relNs);
  while (i >= 0 && !Number.isFinite(arr[i])) i--;
  return i < 0 ? null : arr[i];
}

export interface WindowedSeries {
  /** x values in SECONDS relative to start, ascending */
  xs: Float64Array;
  /** one array per requested column, aligned to xs */
  cols: Record<string, Float64Array>;
}

/**
 * Right-anchored rolling window ending at the playhead, [relNs - windowSec, relNs].
 * Used by MiniChart (uPlot). Returns empty arrays when the table/columns are absent.
 */
export function windowSlice(
  table: SeriesTable | undefined,
  colNames: string[],
  relNs: number,
  windowSec: number,
): WindowedSeries {
  if (!table || table.t.length === 0) {
    return { xs: new Float64Array(0), cols: Object.fromEntries(colNames.map((c) => [c, new Float64Array(0)])) };
  }
  const t = table.t;
  const idx = sampleIdx(t, relNs);
  const loNs = relNs - windowSec * 1e9;
  // first index with t >= loNs
  let i0 = 0;
  {
    let lo = 0,
      hi = idx;
    i0 = idx;
    while (lo <= hi) {
      const m = (lo + hi) >> 1;
      if (t[m] >= loNs) {
        i0 = m;
        hi = m - 1;
      } else {
        lo = m + 1;
      }
    }
  }
  const len = Math.max(0, idx - i0 + 1);
  const xs = new Float64Array(len);
  for (let j = 0; j < len; j++) xs[j] = t[i0 + j] / 1e9;
  const cols: Record<string, Float64Array> = {};
  for (const c of colNames) {
    const src = table.cols[c];
    const out = new Float64Array(len);
    if (src) for (let j = 0; j < len; j++) out[j] = src[i0 + j];
    cols[c] = out;
  }
  return { xs, cols };
}
