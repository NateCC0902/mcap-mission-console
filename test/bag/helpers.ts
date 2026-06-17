import { readFileSync } from "node:fs";
import { resolve } from "node:path";
// jsdom replaces global File/Blob with an implementation whose
// blob.slice().arrayBuffer() is not a function — use Node's native File from
// node:buffer so BlobReadable can actually read the fixture.
import { File as NodeFile } from "node:buffer";
import { BagReader } from "../../src/bag/BagReader";
import { buildSchemaRegistry, type SchemaRegistry } from "../../src/bag/schemaRegistry";

// vitest runs with cwd = project root; jsdom's import.meta.url is not a file: URL,
// so resolve the fixture against cwd instead of fileURLToPath.
export const FIXTURE_PATH = resolve(process.cwd(), "test/fixtures/slice_8s.mcap");

/** Load the fixture as a (Node-native) File usable by BlobReadable. */
export function fixtureFile(): File {
  const buf = readFileSync(FIXTURE_PATH);
  return new NodeFile([buf], "slice_8s.mcap") as unknown as File;
}

export interface OpenedBag {
  bag: BagReader;
  reg: SchemaRegistry;
}

let cached: OpenedBag | undefined;

/** Open the fixture once and reuse across tests in a file (zstd decode is slow). */
export async function openFixture(): Promise<OpenedBag> {
  if (cached) return cached;
  const bag = await BagReader.open(fixtureFile());
  const reg = buildSchemaRegistry(bag.reader);
  cached = { bag, reg };
  return cached;
}

/** Decode the FIRST message of a topic via the registry. Returns null if absent. */
export async function firstMessage<T = unknown>(
  bag: BagReader,
  reg: SchemaRegistry,
  topic: string,
): Promise<{ obj: T; logTimeNs: bigint } | null> {
  for await (const rec of bag.readMessages({ topics: [topic] })) {
    return { obj: reg.decode<T>(rec.channelId, rec.data), logTimeNs: rec.logTime };
  }
  return null;
}
