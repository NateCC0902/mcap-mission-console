import { useEffect, useRef, useState } from "react";
import { useClock } from "./clockStore";
import { useBag } from "./bagStore";
import { sampleIdx, valueAt, windowSlice, type WindowedSeries } from "./series";
import type { CloudFrame, ImageFrame, Marker, RadarObject, SeriesGroup, StreamRow } from "../bag/types";
import { bagClient } from "../workers/client";

// ============================================================================
// Hooks bridging the stores and the worker.
//   • Light cards read the in-memory SERIES STORE at the playhead (sync, no RPC).
//   • Heavy cards seek-on-demand via the worker (debounced, in-flight-guarded).
// ============================================================================

/** seconds-relative-to-start narrowed from the bigint playhead. */
export function useRelNs(): number {
  return useClock((s) => Number(s.tNs - s.startNs));
}

/** one scanned series value at the playhead (nearest sample ≤ t), or null. */
export function useSeriesValue(group: SeriesGroup, col: string): number | null {
  const relNs = useRelNs();
  const table = useBag((s) => s.scan?.tables[group]);
  return valueAt(table, col, relNs);
}

/** the whole telemetry row at the playhead, as a plain object (cols → value). */
export function useTelemetryRow(): Record<string, number> | null {
  const relNs = useRelNs();
  const table = useBag((s) => s.scan?.tables.telemetry);
  if (!table || table.t.length === 0) return null;
  const i = sampleIdx(table.t, relNs);
  if (i < 0) return null;
  const out: Record<string, number> = {};
  for (const k in table.cols) out[k] = table.cols[k][i];
  return out;
}

/** a single group's row at the playhead. */
export function useGroupRow(group: SeriesGroup): Record<string, number> | null {
  const relNs = useRelNs();
  const table = useBag((s) => s.scan?.tables[group]);
  if (!table || table.t.length === 0) return null;
  const i = sampleIdx(table.t, relNs);
  if (i < 0) return null;
  const out: Record<string, number> = {};
  for (const k in table.cols) out[k] = table.cols[k][i];
  return out;
}

/** right-anchored rolling window for charts. */
export function useSeriesWindow(group: SeriesGroup, cols: string[], windowSec: number): WindowedSeries {
  const relNs = useRelNs();
  const table = useBag((s) => s.scan?.tables[group]);
  // colsKey keeps the dependency stable across renders
  return windowSlice(table, cols, relNs, windowSec);
}

export function useMarkers(): Marker[] {
  return useBag((s) => s.scan?.markers ?? EMPTY_MARKERS);
}
const EMPTY_MARKERS: Marker[] = [];

// ---- async worker frames (heavy panels) ------------------------------------

/** Debounced playhead → bigint tNs (so fast scrubs don't queue dozens of RPCs). */
function useDebouncedTNs(ms: number): bigint {
  const tNs = useClock((s) => s.tNs);
  const [debounced, setDebounced] = useState(tNs);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(tNs), ms);
    return () => clearTimeout(id);
  }, [tNs, ms]);
  return debounced;
}

function useWorkerFrame<T extends { logTimeNs: bigint } | null>(
  fetcher: (tNs: bigint) => Promise<T>,
  enabled: boolean,
  debounceMs = 120,
): T | null {
  const tNs = useDebouncedTNs(debounceMs);
  const [frame, setFrame] = useState<T | null>(null);
  const reqRef = useRef(0);
  const ready = useBag((s) => s.status === "ready");
  useEffect(() => {
    if (!enabled || !ready) return;
    const myReq = ++reqRef.current;
    let cancelled = false;
    fetcher(tNs)
      .then((f) => {
        // drop stale responses (a newer request superseded this one)
        if (cancelled || myReq !== reqRef.current) return;
        if (f && frame && f.logTimeNs === frame.logTimeNs) return; // same nearest msg → no churn
        setFrame(f);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tNs, enabled, ready]);
  return frame;
}

export function useCloudAt(topic: string, enabled = true, budget?: number): CloudFrame | null {
  return useWorkerFrame<CloudFrame | null>((tNs) => bagClient.cloudAt(topic, tNs, budget), enabled);
}

export function useImageAt(topic: string, enabled = true): ImageFrame | null {
  const frame = useWorkerFrame<ImageFrame | null>((tNs) => bagClient.imageAt(topic, tNs), enabled);
  // release the previous bitmap when it is replaced (avoid GPU/heap leak)
  const prev = useRef<ImageFrame | null>(null);
  useEffect(() => {
    if (prev.current && prev.current !== frame) prev.current.bitmap.close();
    prev.current = frame;
  }, [frame]);
  return frame;
}

export function useObjectsAt(topic: string, enabled = true): RadarObject[] {
  const tNs = useDebouncedTNs(120);
  const [objs, setObjs] = useState<RadarObject[]>([]);
  const reqRef = useRef(0);
  const ready = useBag((s) => s.status === "ready");
  useEffect(() => {
    if (!enabled || !ready) return;
    const myReq = ++reqRef.current;
    bagClient
      .objectsAt(topic, tNs)
      .then((r) => {
        if (myReq === reqRef.current) setObjs(r);
      })
      .catch(() => {});
  }, [topic, tNs, enabled, ready]);
  return objs;
}

export function useStreamRows(limit = 13): StreamRow[] {
  const tNs = useDebouncedTNs(150);
  const [rows, setRows] = useState<StreamRow[]>([]);
  const reqRef = useRef(0);
  const ready = useBag((s) => s.status === "ready");
  useEffect(() => {
    if (!ready) return;
    const myReq = ++reqRef.current;
    bagClient
      .streamWindow(tNs, limit)
      .then((r) => {
        if (myReq === reqRef.current) setRows(r);
      })
      .catch(() => {});
  }, [tNs, limit, ready]);
  return rows;
}
