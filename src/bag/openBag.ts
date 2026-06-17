import { useBag } from "../state/bagStore";
import { useClock } from "../state/clockStore";
import { bagClient } from "../workers/client";
import { cacheKey, getCachedScan, putCachedScan } from "./persist";

// ============================================================================
// Open-bag orchestration: file → Tier-1 summary (interactive) → Tier-2 scan
// (cache-aware). Errors are surfaced into bagStore, never thrown to the caller.
// ============================================================================

export async function openBagFile(file: File): Promise<void> {
  const bag = useBag.getState();
  bag.setOpening(file.name);
  try {
    const summary = await bagClient.open(file);
    const durationNs = summary.endNs - summary.startNs;
    useClock.getState().setBounds(summary.startNs, durationNs);
    bag.setReady(summary);
    // kick the scalar scan in the background (cache-aware); don't block the UI
    void runScan(file);
  } catch (e) {
    bag.setError(e instanceof Error ? e.message : String(e));
  }
}

async function runScan(file: File): Promise<void> {
  const bag = useBag.getState();
  bag.setScanStatus("scanning");
  bag.setScanProgress(0);
  const key = cacheKey(file);
  const cached = await getCachedScan(key);
  if (cached) {
    bag.setScan(cached, true);
    return;
  }
  try {
    const scan = await bagClient.scanScalars();
    bag.setScan(scan, false);
    void putCachedScan(key, scan);
  } catch (e) {
    // a failed scan is non-fatal — Tier-1 panels still work
    bag.setScanStatus("idle");
    console.warn("scalar scan failed:", e);
  }
}
