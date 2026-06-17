import { BlobReadable } from "@mcap/browser";
import type { McapTypes } from "@mcap/core";

// ============================================================================
// IReadable over a File/Blob. @mcap/browser's BlobReadable already does the
// lazy `blob.slice(off, off+len).arrayBuffer()` we need (never reads the whole
// file), so we just wrap it — works identically in the browser, a worker, and
// Node 20+ (which has global File/Blob). See tech-notes.md §1.
// ============================================================================

/** An IReadable over the given File, backed by @mcap/browser's BlobReadable. */
export function blobReadable(file: File): McapTypes.IReadable {
  return new BlobReadable(file);
}
