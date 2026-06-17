import { McapIndexedReader, type McapTypes } from "@mcap/core";
import { decompress as zstdDecompress } from "fzstd";
import { blobReadable } from "./readableFromFile";
import { classifyTopic } from "./topics";
import type { BagSummary, TopicInfo } from "./types";

// ============================================================================
// BagReader — thin wrapper over McapIndexedReader. Initialize reads only the
// summary/footer/index (never the whole file). The bag is zstd, so a zstd
// decompress handler is REQUIRED (tech-notes.md §1, bag-reference.md §1).
//
// We register a ZSTD-ONLY handler via `fzstd` (pure JS) instead of
// @mcap/support's loadDecompressHandlers, which pulls the bz2/lz4 emscripten
// wasm (unresolvable wasm `env` import in the Vite worker bundle, and returns
// Node Buffers in the browser). fzstd is wasm-free and identical in Node+browser.
// The one tiny "none"-compressed chunk (1/3017) is handled by mcap-core directly.
// ============================================================================

const DECOMPRESS_HANDLERS: McapTypes.DecompressHandlers = {
  zstd: (buffer: Uint8Array, decompressedSize: bigint) =>
    zstdDecompress(buffer, new Uint8Array(Number(decompressedSize))),
};

export interface ReadMessagesOpts {
  topics?: readonly string[];
  startTime?: bigint;
  endTime?: bigint;
  reverse?: boolean;
}

export class BagReader {
  private constructor(
    readonly reader: McapIndexedReader,
    private readonly fileName: string,
    private readonly fileSize: number,
  ) {}

  static async open(file: File): Promise<BagReader> {
    let reader: McapIndexedReader;
    try {
      reader = await McapIndexedReader.Initialize({
        readable: blobReadable(file),
        decompressHandlers: DECOMPRESS_HANDLERS,
      });
    } catch (e) {
      // Friendly errors for the two common failure modes (design.md §6 / P5-T2):
      // a non-MCAP file, or an MCAP with no summary section (un-indexed/truncated).
      const msg = e instanceof Error ? e.message : String(e);
      if (/magic|not.*mcap|invalid/i.test(msg)) {
        throw new Error(`"${file.name}" is not a valid MCAP file.`);
      }
      if (/summary|index|seek/i.test(msg)) {
        throw new Error(
          `"${file.name}" has no index — re-record it or run \`mcap recover\`. ` +
            `This viewer needs the summary section to seek the 6 GB bag without a full scan.`,
        );
      }
      throw new Error(`Could not open "${file.name}": ${msg}`);
    }
    return new BagReader(reader, file.name, file.size);
  }

  /** Tier-1 summary from the index: topics, counts, time bounds. No bodies read. */
  summary(): BagSummary {
    const r = this.reader;
    const stats = r.statistics;

    // channelCount is authoritative from channelsById (zero-msg channels are
    // dropped from statistics, e.g. /gps/vel in the full bag), NOT statistics.
    const channelCount = r.channelsById.size;

    // time bounds: prefer statistics, fall back to the chunk index extremes.
    let startNs = stats?.messageStartTime ?? 0n;
    let endNs = stats?.messageEndTime ?? 0n;
    if (endNs <= startNs && r.chunkIndexes.length > 0) {
      startNs = r.chunkIndexes.reduce((a, c) => (c.messageStartTime < a ? c.messageStartTime : a), r.chunkIndexes[0].messageStartTime);
      endNs = r.chunkIndexes.reduce((a, c) => (c.messageEndTime > a ? c.messageEndTime : a), r.chunkIndexes[0].messageEndTime);
    }
    const durationSec = endNs > startNs ? Number(endNs - startNs) / 1e9 : 0;

    const counts = stats?.channelMessageCounts;
    const topics: TopicInfo[] = [];
    for (const [chId, ch] of r.channelsById) {
      const schema = r.schemasById.get(ch.schemaId);
      const spec = classifyTopic(ch.topic);
      const count = Number(counts?.get(chId) ?? 0n);
      topics.push({
        topic: ch.topic,
        type: schema?.name ?? "(unknown)",
        count,
        hz: durationSec > 0 ? count / durationSec : 0,
        category: spec.category,
        color: spec.color,
      });
    }
    topics.sort((a, b) => (a.topic < b.topic ? -1 : a.topic > b.topic ? 1 : 0));

    return {
      topics,
      channelCount,
      messageCount: Number(stats?.messageCount ?? 0n),
      startNs,
      endNs,
      durationSec,
      fileName: this.fileName,
      fileSize: this.fileSize,
    };
  }

  /** index-seeking, time-windowed message read (passthrough to McapIndexedReader). */
  readMessages(opts: ReadMessagesOpts = {}): AsyncGenerator<McapTypes.TypedMcapRecords["Message"], void, void> {
    return this.reader.readMessages(opts);
  }
}
