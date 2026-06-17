import type { WorkerMethods, WorkerRequest, WorkerOutbound } from "./workerApi";
import { useBag } from "../state/bagStore";

// ============================================================================
// Main-thread RPC client for the bag worker. Independent of the worker's
// internals — both sides share the workerApi.ts method map. Progress events
// are forwarded to bagStore; request/response is promise-keyed by id.
// ============================================================================

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

function ensureWorker(): Worker {
  if (worker) return worker;
  const w = new Worker(new URL("./bag.worker.ts", import.meta.url), { type: "module" });
  w.onmessage = (e: MessageEvent<WorkerOutbound>) => {
    const msg = e.data;
    if ("type" in msg) {
      // WorkerProgress (only it carries `type`) → forward to the scan progress bar
      useBag.getState().setScanProgress(msg.total > 0 ? msg.done / msg.total : 0);
      return;
    }
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    if (msg.ok) p.resolve(msg.result);
    else p.reject(new Error(msg.error));
  };
  w.onerror = (e) => {
    const err = new Error(e.message || "worker error");
    for (const { reject } of pending.values()) reject(err);
    pending.clear();
  };
  worker = w;
  return w;
}

function call<K extends keyof WorkerMethods>(
  method: K,
  params: WorkerMethods[K]["params"],
): Promise<WorkerMethods[K]["result"]> {
  const w = ensureWorker();
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
    w.postMessage({ id, method, params } as WorkerRequest);
  });
}

export const bagClient = {
  open: (file: File) => call("open", { file }),
  scanScalars: () => call("scanScalars", {}),
  frameAt: (topic: string, tNs: bigint) => call("frameAt", { topic, tNs }),
  cloudAt: (topic: string, tNs: bigint, budget?: number) => call("cloudAt", { topic, tNs, budget }),
  imageAt: (topic: string, tNs: bigint) => call("imageAt", { topic, tNs }),
  objectsAt: (topic: string, tNs: bigint) => call("objectsAt", { topic, tNs }),
  streamWindow: (tNs: bigint, limit?: number) => call("streamWindow", { tNs, limit }),
  reset: () => {
    worker?.terminate();
    worker = null;
    pending.clear();
  },
};
