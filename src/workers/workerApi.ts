import type {
  BagSummary,
  CloudFrame,
  ImageFrame,
  RadarObject,
  ScanResult,
  StreamRow,
} from "../bag/types";

// ============================================================================
// Typed postMessage RPC contract (main ⇄ worker). One method map keeps the
// client (src/workers/client.ts) and the worker (src/workers/bag.worker.ts)
// from drifting. bigint, File, Float32Array and ImageBitmap all survive
// structured clone / transfer.
// ============================================================================

export interface WorkerMethods {
  /** open the file, build the decoder, return the Tier-1 summary in one call */
  open: { params: { file: File }; result: BagSummary };
  /** Tier-2 one-pass scan of light topics → decimated series + markers (emits progress) */
  scanScalars: { params: Record<string, never>; result: ScanResult };
  /** nearest decoded light message with logTime ≤ tNs (generic JS object) */
  frameAt: { params: { topic: string; tNs: bigint }; result: unknown | null };
  /** nearest point cloud ≤ tNs → typed arrays (transferred) */
  cloudAt: { params: { topic: string; tNs: bigint; budget?: number }; result: CloudFrame | null };
  /** nearest CompressedImage ≤ tNs → ImageBitmap (transferred) */
  imageAt: { params: { topic: string; tNs: bigint }; result: ImageFrame | null };
  /** nearest ars548 ObjectList ≤ tNs → the valid RadarObject[] (sliced to count) */
  objectsAt: { params: { topic: string; tNs: bigint }; result: RadarObject[] };
  /** last `limit` messages across all channels with logTime ≤ tNs (decoded preview) */
  streamWindow: { params: { tNs: bigint; limit?: number }; result: StreamRow[] };
}

export type WorkerMethod = keyof WorkerMethods;

export type WorkerRequest = {
  [K in WorkerMethod]: { id: number; method: K; params: WorkerMethods[K]["params"] };
}[WorkerMethod];

export type WorkerResponse =
  | { id: number; ok: true; result: unknown }
  | { id: number; ok: false; error: string };

/** push event (not request/response) — scan progress bar */
export interface WorkerProgress {
  type: "progress";
  phase: string;
  done: number;
  total: number;
}

export type WorkerOutbound = WorkerResponse | WorkerProgress;
