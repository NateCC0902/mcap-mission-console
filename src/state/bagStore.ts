import { create } from "zustand";
import type { BagSummary, ScanResult } from "../bag/types";

// ============================================================================
// Bag lifecycle state (Tier-1 summary + Tier-2 scan progress/result).
// The heavy I/O lives in the worker (src/workers/client.ts); this is pure state.
// ============================================================================

export type BagStatus = "empty" | "opening" | "ready" | "error";
export type ScanStatus = "idle" | "scanning" | "done";

export interface BagState {
  status: BagStatus;
  fileName?: string;
  summary?: BagSummary;
  error?: string;

  scanStatus: ScanStatus;
  scanProgress: number; // 0..1
  scan?: ScanResult;
  /** true when the scan was served from the IndexedDB cache */
  scanFromCache: boolean;

  setOpening: (fileName: string) => void;
  setReady: (summary: BagSummary) => void;
  setError: (error: string) => void;
  setScanStatus: (s: ScanStatus) => void;
  setScanProgress: (p: number) => void;
  setScan: (scan: ScanResult, fromCache: boolean) => void;
  reset: () => void;
}

export const useBag = create<BagState>()((set) => ({
  status: "empty",
  scanStatus: "idle",
  scanProgress: 0,
  scanFromCache: false,

  setOpening: (fileName) =>
    set({ status: "opening", fileName, error: undefined, summary: undefined }),
  setReady: (summary) => set({ status: "ready", summary, fileName: summary.fileName }),
  setError: (error) => set({ status: "error", error }),
  setScanStatus: (scanStatus) => set({ scanStatus }),
  setScanProgress: (scanProgress) => set({ scanProgress }),
  setScan: (scan, scanFromCache) => set({ scan, scanStatus: "done", scanProgress: 1, scanFromCache }),
  reset: () =>
    set({
      status: "empty",
      fileName: undefined,
      summary: undefined,
      error: undefined,
      scanStatus: "idle",
      scanProgress: 0,
      scan: undefined,
      scanFromCache: false,
    }),
}));
