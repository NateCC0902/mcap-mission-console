import { openDB, type IDBPDatabase } from "idb";
import type { ScanResult } from "./types";

// ============================================================================
// IndexedDB: Tier-2 scan cache + Chromium FileSystemFileHandle persistence.
// Cache key invalidates on any re-record (name:size:lastModified). Both are
// optimizations — failures degrade gracefully (re-scan / re-pick).
// ============================================================================

const SCAN_STORE = "scalarScan";
const HANDLE_STORE = "handles";
const HANDLE_KEY = "bagHandle";

let dbPromise: Promise<IDBPDatabase> | null = null;
function db() {
  if (!dbPromise) {
    dbPromise = openDB("usv-viewer", 1, {
      upgrade(d) {
        d.createObjectStore(SCAN_STORE);
        d.createObjectStore(HANDLE_STORE);
      },
    });
  }
  return dbPromise;
}

export function cacheKey(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

export async function getCachedScan(key: string): Promise<ScanResult | undefined> {
  try {
    return (await db()).get(SCAN_STORE, key);
  } catch {
    return undefined;
  }
}

export async function putCachedScan(key: string, scan: ScanResult): Promise<void> {
  try {
    await (await db()).put(SCAN_STORE, scan, key);
  } catch {
    /* quota / unavailable — caching is optional */
  }
}

// FileSystemFileHandle is structured-cloneable (Chromium only).
export async function saveHandle(handle: FileSystemFileHandle): Promise<void> {
  try {
    await (await db()).put(HANDLE_STORE, handle, HANDLE_KEY);
  } catch {
    /* ignore */
  }
}

export async function loadHandle(): Promise<FileSystemFileHandle | null> {
  try {
    return (await (await db()).get(HANDLE_STORE, HANDLE_KEY)) ?? null;
  } catch {
    return null;
  }
}
