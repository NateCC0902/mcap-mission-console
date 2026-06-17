# Tech Notes — Implementation Patterns + Gotchas

Concrete patterns for the autonomous implementer. Every snippet here is verified against the pinned library versions (see `## Versions`). Read alongside `panel-spec.md` (UI), `bag-reference.md` (data + telemetry field semantics, §8/§9). Bag = `<path/to/your-bag-dir>/` (6.2 GB MCAP, ROS 2 Humble, CDR, **zstd compression** — 3016/3017 chunks, 322,405 msgs, 57 channels, ~5268 s).

The non-negotiable rule that shapes the whole architecture: **never read the 6.2 GB file into memory.** Everything seeks lazily through the MCAP index via `Blob.slice`.

---

## Versions (pin exactly — React 18 line)

```jsonc
{
  "react": "^18.3.1", "react-dom": "^18.3.1",
  "@mcap/core": "2.2.1", "@mcap/browser": "1.1.0", "@mcap/support": "1.1.0",
  "@foxglove/rosmsg": "5.0.5", "@foxglove/rosmsg2-serialization": "3.1.2",
  "three": "0.184.0",
  "@react-three/fiber": "8.18.0",   // NOT 9.x — 9.x needs React 19
  "@react-three/drei": "9.122.0",   // NOT 10.x — 10.x needs React 19
  "uplot": "1.6.32",
  "zustand": "5.0.14",
  "idb": "8.0.3"
}
```

**Highest-priority gotcha:** `@react-three/fiber@latest` (9.x) and `@react-three/drei@latest` (10.x) require **React 19** — drei 10's peerDeps demand `react: ^19`. fiber 8.x's `react >=18.0` peerDep range is misleading; trust drei's `^18` gate. Hard-pin `fiber 8.18.0 + drei 9.122.0`, or the install silently resolves to React-19-only majors and the app breaks on React 18. Do not mix lines.

**mcap version gotcha:** `@mcap/core` is at **2.2.1** but `@mcap/browser` and `@mcap/support` are independently versioned and max out at **1.1.0** on npm — there is **no 2.2.1 of browser/support** (installing `@mcap/browser@2.2.1` fails `ETARGET`). Pin core `2.2.1`, browser `1.1.0`, support `1.1.0`. The 1.1.0 browser/support are wire-compatible with core 2.2.1.

---

## 1. FileReadable — `IReadable` over a File / FileSystemFileHandle

`@mcap/browser` already ships `BlobReadable` (wraps a `File`/`Blob`, does `blob.slice(offset, offset+size).arrayBuffer()` internally). **Prefer it.** Only hand-roll if you need instrumentation (progress, read-coalescing). The `IReadable` contract is tiny:

```ts
// @mcap/core McapTypes.IReadable
interface IReadable {
  size(): Promise<bigint>;
  read(offset: bigint, size: bigint): Promise<Uint8Array>;
}
```

Hand-rolled version (e.g. to count bytes read for the loading UI):

```ts
import type { McapTypes } from "@mcap/core";

export class FileReadable implements McapTypes.IReadable {
  constructor(private file: File) {}
  async size(): Promise<bigint> { return BigInt(this.file.size); }
  async read(offset: bigint, length: bigint): Promise<Uint8Array> {
    const start = Number(offset);
    const end = start + Number(length);
    if (end > this.file.size) throw new Error(`read past EOF: ${end} > ${this.file.size}`);
    const buf = await this.file.slice(start, end).arrayBuffer();
    return new Uint8Array(buf);
  }
}
```

`Number(offset)` is safe: `Number.MAX_SAFE_INTEGER` ≈ 9.007e15 ≫ 6.2e9 byte file. `File`/`Blob.slice` accepts plain numbers.

**Initialize + read by time range:**

```ts
import { McapIndexedReader } from "@mcap/core";
import { BlobReadable } from "@mcap/browser";
import { loadDecompressHandlers } from "@mcap/support"; // async, lazy-loads zstd/lz4 wasm

const decompressHandlers = await loadDecompressHandlers(); // once at startup
const reader = await McapIndexedReader.Initialize({
  readable: new BlobReadable(file),
  decompressHandlers, // REQUIRED — this bag is zstd (3016/3017 chunks); empty {} would fail to decode
});
// Initialize reads ONLY the summary/footer/index — this is what makes 6.2 GB tractable.

// startTime/endTime are log-time NANOSECONDS as bigint, inclusive on both ends.
for await (const rec of reader.readMessages({
  topics: ["/imu/data"],
  startTime: tStartNs,
  endTime: tEndNs,
})) {
  // rec: { type:"Message", topic, sequence, logTime:bigint, publishTime:bigint, data:Uint8Array }
  const msg = decode(rec); // §2
}
```

`readMessages` seeks via the index — it only fetches (and decompresses) chunks overlapping the time range, never the whole file.

**Bag-time facts:** `start ns = 1781595569812841300`, `end ns = 1781600837845906195`, `duration ≈ 5268.033 s`. Convert a UI playhead second `t` to an absolute ns: `tStartNs + BigInt(Math.round(t * 1e9))`. Keep all bag time as `bigint` ns; only narrow to a JS `number` of *seconds-relative-to-start* for charts/clock.

`reader` also exposes for the scan/progress UI: `reader.schemasById`, `reader.channelsById`, `reader.statistics?.messageCount`, `reader.chunkIndexes`, `reader.statistics?.messageStartTime/EndTime`.

---

## 2. Decoder — per-schema readers from embedded `ros2msg` text

This is the crux of the **distro-agnostic + custom-message** claim (see §10). All 18 schemas — including `ars548_messages/{Status,DetectionList,ObjectList}` with their nested `Detection`/`Object` sub-defs — are embedded as concatenated `ros2msg` text. `@foxglove/rosmsg`'s `parse` is a pure text parser with **no type registry**, so custom types resolve exactly like built-ins, no ROS install.

```ts
import { parse } from "@foxglove/rosmsg";
import { MessageReader } from "@foxglove/rosmsg2-serialization";
import type { McapTypes } from "@mcap/core";

export class Decoder {
  private readersByChannel = new Map<number, MessageReader>();

  constructor(reader: McapIndexedReader) {
    for (const [chId, ch] of reader.channelsById) {
      const schema = reader.schemasById.get(ch.schemaId);
      if (!schema) throw new Error(`no schema for channel ${ch.topic}`);
      // GUARD: this bag is ros2msg. ros2idl would need @foxglove/omgidl-* instead.
      if (schema.encoding !== "ros2msg") {
        throw new Error(`unsupported schema encoding "${schema.encoding}" on ${ch.topic} (expected ros2msg)`);
      }
      if (ch.messageEncoding !== "cdr") {
        throw new Error(`unsupported message encoding "${ch.messageEncoding}" on ${ch.topic} (expected cdr)`);
      }
      const text = new TextDecoder().decode(schema.data);   // schema.data: Uint8Array
      const defs = parse(text, { ros2: true });             // MessageDefinition[]; [0] = root type
      this.readersByChannel.set(chId, new MessageReader(defs));
    }
  }

  decode<T = unknown>(rec: { channelId?: number; data: Uint8Array }, channelId: number): T {
    const r = this.readersByChannel.get(channelId);
    if (!r) throw new Error(`no reader for channel ${channelId}`);
    return r.readMessage(rec.data) as T; // data already includes the 4-byte CDR header [0,1,0,0]
  }
}
```

**Gotchas:**
- `readMessage(buffer: ArrayBufferView)` — pass the `Uint8Array` **directly, no slicing**. MCAP's `rec.data` already starts with the 4-byte CDR encapsulation header (`[0x00,0x01,0x00,0x00]` = little-endian CDR) that `readMessage` expects. The README's `readMessage([0,1,...])` array snippet is illustrative pseudocode and will throw (a plain array is not an `ArrayBufferView`).
- **Cache one `MessageReader` per channel/schema id.** `parse` + `MessageReader` construction is non-trivial; building per-message tanks throughput.
- `readMessages` yields records with `topic` but resolve the channel id once: build a `Map<topic, channelId>` from `reader.channelsById` at init. (Records expose `topic`; key your reader cache by either, but channel id is unambiguous.)
- Time fields decode as `{ sec, nanosec }` (ROS 2 default). Headers: `msg.header.stamp = { sec, nanosec }`.
- `std_msgs/String` JSON topics (`/usv/telemetry`, `/usv/events`, `/usv/cmd`): decode to `{ data: string }`, then `JSON.parse(msg.data)`. Prefer the single `/usv/telemetry` String (superset of 30 keys) over the per-field mirror topics — the mirrors are an incomplete subset (see `bag-reference.md`).

---

## 3. PointCloud2 → THREE

Parse by `field.offset`/`field.datatype` honoring `point_step`, little-endian (`is_bigendian=false` for all clouds here). Use **one** `DataView` over the raw `data` buffer; never sub-allocate per point. Output interleaved `Float32Array` position (xyz) + `Float32Array` color (rgb 0..1).

Verified layouts (from `bag-reference.md`):
- `/lidar/points`: `point_step=22`, width≈30405. `x@0,y@4,z@8,intensity@12` f32, `t@16` u32, `ring@20` u16. frame=`lidar`.
- `/radar/PointCloudDetection`: `point_step=29`, width≈30. `x@0,y@4,z@8,v@12,r@16` f32, **`RCS@20` int8** (breaks float alignment — read with `getInt8`), `azimuth@21,elevation@25` f32. frame=`ARS_548`.
- `/radar/PointCloudObject`: `point_step=20`, width≈4. `x@0,y@4,z@8,vx@12,vy@16` f32. frame=`ARS_548`.
- `/camera/depth/points`: `point_step=20`, width≈64000. `x@0,y@4,z@8` f32, **`rgb@12` packed-color f32**, `range@16` f32. frame=`oak_camera_optical`.

```ts
type Cloud = { width:number; height:number; point_step:number; row_step:number;
               is_bigendian:boolean; data:Uint8Array;
               fields:{ name:string; offset:number; datatype:number; count:number }[] };

// ROS PointField datatypes: 1 INT8,2 UINT8,3 INT16,4 UINT16,5 INT32,6 UINT32,7 FLOAT32,8 FLOAT64
const LE = true; // all clouds in this bag

export function cloudToBuffers(
  pc: Cloud,
  colorBy: "intensity" | "height" | "rgb" | "radial" | "fixed",
  budget = 120_000,                 // hard cap on points uploaded to GPU
): { positions: Float32Array; colors: Float32Array; count: number } {
  const n = pc.width * pc.height;
  const stride = pc.point_step;
  const dv = new DataView(pc.data.buffer, pc.data.byteOffset, pc.data.byteLength);
  const off = (name:string) => pc.fields.find(f => f.name === name)!.offset;
  const xo = off("x"), yo = off("y"), zo = off("z");

  // decimation: keep every `step`-th point so total <= budget
  const step = Math.max(1, Math.ceil(n / budget));
  const kept = Math.ceil(n / step);
  const positions = new Float32Array(kept * 3);
  const colors    = new Float32Array(kept * 3);

  // color-by setup
  const hasI = pc.fields.some(f => f.name === "intensity");
  const io = hasI ? off("intensity") : -1;
  const rgbO = colorBy === "rgb" ? off("rgb") : -1;

  let w = 0;
  for (let i = 0; i < n; i += step) {
    const b = i * stride;
    const x = dv.getFloat32(b + xo, LE);
    const y = dv.getFloat32(b + yo, LE);
    const z = dv.getFloat32(b + zo, LE);
    const p = w * 3;
    // NOTE: leave ROS axes as-is here; the frame->base_link transform (§9) handles
    // orientation. (oak_camera_optical is z-forward; its TF fixes that.)
    positions[p] = x; positions[p+1] = y; positions[p+2] = z;

    if (colorBy === "rgb" && rgbO >= 0) {
      // packed color: reinterpret the float32 as uint32 0x00RRGGBB (or BGR — see gotcha)
      const u = dv.getUint32(b + rgbO, LE);
      colors[p]   = ((u >> 16) & 0xff) / 255;
      colors[p+1] = ((u >> 8)  & 0xff) / 255;
      colors[p+2] = ( u        & 0xff) / 255;
    } else if (colorBy === "intensity" && io >= 0) {
      const t = clamp01(dv.getFloat32(b + io, LE) / 255); // OS0 intensity range varies; tune
      ramp(t, colors, p);
    } else if (colorBy === "radial") {
      const v = pc.fields.find(f => f.name === "v"); // radar closing velocity
      const t = v ? clamp01((dv.getFloat32(b + v.offset, LE) + 5) / 10) : 0.5;
      ramp(t, colors, p);
    } else { // "height"
      const t = clamp01((z + 2) / 12); // height ramp: water -> tall (tune to scene)
      ramp(t, colors, p);
    }
    w++;
  }
  return { positions, colors, count: w };
}

const clamp01 = (v:number) => v < 0 ? 0 : v > 1 ? 1 : v;
// height ramp matching the mockup: water #1f8fb0 -> #22d3ee -> #2dd4bf -> #34d399 -> tall #fbbf24
function ramp(t:number, out:Float32Array, p:number) { /* lerp across the 5 stops, write rgb 0..1 */ }
```

**Packed-RGB gotcha:** ROS PointCloud2 `rgb` is a float32 whose bits are a packed uint32. The byte order in the low 24 bits is **bgr** on many ROS pipelines but the float here decodes correctly as 0xRRGGBB on most DepthAI outputs — verify against a known-color frame from `/camera/depth/points` and swap R/B if the scene looks teal-shifted. Read it via `getUint32` over the same offset, **not** `getFloat32` (you want the raw bits).

**Feeding THREE / React-three-fiber (one `Points` object):**

```tsx
function CloudLayer({ positions, colors, size = 0.05 }:
  { positions: Float32Array; colors: Float32Array; size?: number }) {
  const geom = useMemo(() => new THREE.BufferGeometry(), []);
  useLayoutEffect(() => {
    geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geom.setAttribute("color",    new THREE.BufferAttribute(colors, 3));
    geom.computeBoundingSphere();
    return () => geom.dispose(); // dispose on unmount / frame swap
  }, [geom, positions, colors]);
  return (
    <points geometry={geom}>
      <pointsMaterial size={size} vertexColors sizeAttenuation />
    </points>
  );
}
```

**Disposal / streaming:** On each new frame you get fresh typed arrays from the worker. Either (a) recreate the `BufferAttribute` (simple; the `useLayoutEffect` cleanup above disposes the old geometry — guard against StrictMode double-invoke), or (b) over-allocate once to `budget*3`, write in place, set `geom.attributes.position.needsUpdate = true` and `geom.setDrawRange(0, count)`. Option (b) avoids GC churn at 1 Hz playback — preferred for the lidar hero layer. **Always `geometry.dispose()` + `material.dispose()`** when a layer toggles off; THREE leaks GPU buffers otherwise.

**Per-cloud point budgets (the depth cloud is the trap):**
- lidar ~30k → keep most (budget ~60k, effectively no decimation).
- depth `/camera/depth/points` 64k × 1.07 Hz × 20 B = ~1.28 MB/msg — **cap hard at ~40k and treat as opt-in/off-by-default** in the unified scene; it dominates frame decode cost.
- radar clouds (~30 / ~4 pts) → no decimation; render as larger sprites.

---

## 4. File System Access API + handle persistence

Chromium-only (Chrome/Edge/Brave/Arc/Opera). Needs a secure context (HTTPS or `localhost`). **Ship the `<input>`/drag-drop path as the baseline; treat the handle API as progressive enhancement.**

```ts
// --- primary (Chromium): file picker, user-gesture required ---
async function pickViaHandle(): Promise<File> {
  const [handle] = await window.showOpenFilePicker({
    types: [{ description: "MCAP", accept: { "application/octet-stream": [".mcap"] } }],
  });
  await idbSet("bagHandle", handle); // FileSystemFileHandle IS structured-cloneable
  return handle.getFile();           // File extends Blob -> .slice() works
}

// --- reopen on next session ---
async function reopenFromHandle(): Promise<File | null> {
  const handle = await idbGet<FileSystemFileHandle>("bagHandle");
  if (!handle) return null;
  // read permission does NOT silently persist; re-prompt inside a user gesture:
  if ((await handle.queryPermission({ mode: "read" })) !== "granted") {
    if ((await handle.requestPermission({ mode: "read" })) !== "granted") return null;
  }
  return handle.getFile();
}

// --- baseline fallback: <input type="file" accept=".mcap"> and drag-drop ---
function fileFromInput(e: Event): File | undefined {
  return (e.target as HTMLInputElement).files?.[0];
}
function fileFromDrop(e: DragEvent): File | undefined {
  return e.dataTransfer?.items?.[0]?.getAsFile() ?? e.dataTransfer?.files?.[0] ?? undefined;
}
```

All four paths yield a `File`, which `BlobReadable`/`FileReadable` consume identically (`.slice().arrayBuffer()` is universal). The only thing the fallback loses is cross-reload handle persistence (user re-picks after refresh). `requestPermission` **must** be called from within a click/keydown handler or it throws.

---

## 5. Two-tier loading + Web Worker

The whole performance story. **Tier 1** runs on the main thread (cheap, instant). **Tier 2** runs in a Web Worker (the one heavy scan + all on-seek heavy-frame decode). Cache Tier-2 scan results in IndexedDB.

**Tier 1 — summary only (main thread, ~instant):**
`McapIndexedReader.Initialize` reads only the index → topic list, counts, schemas, time bounds, chunk index. Drives the sidebar, header file-chip, scrubber length, and topic colors. No message bodies read.

**Tier 2 — single streaming scan (worker, once per bag):**
Stream **only light/scalar topics** start→end exactly once, extracting into typed arrays (one columnar array per series: `Float32Array` values + `Float64Array`/`BigInt64Array` timestamps-ns). Post back as **transferables** (zero-copy). Light topics to scan: `/usv/telemetry` (parse JSON → ~30 scalar series), `/imu/rpy`, `/imu/data` (orientation+gyro), `/lidar/imu` (real accel), `/gps/fix` (lat/lon/status), `/sonar/range`, `/wifi/*`, `/radar/Status`, `/usv/events` (→ timeline markers). **Never** scan `/lidar/points`, `/camera/*`, `/radar/PointCloud*`, `/camera/depth/points` here.

```ts
// worker.ts (sketch)
self.onmessage = async (e) => {
  const { file } = e.data; // File is structured-cloneable; BlobReadable works in workers
  const reader = await McapIndexedReader.Initialize({
    readable: new BlobReadable(file), decompressHandlers: await loadDecompressHandlers(),
  });
  const dec = new Decoder(reader);
  const series = makeSeriesBuffers(reader.statistics!.messageCount); // pre-size per topic count
  let done = 0;
  for await (const rec of reader.readMessages({ topics: LIGHT_TOPICS })) {
    extractScalars(dec, rec, series);
    if ((++done & 0x3ff) === 0) postMessage({ type: "progress", done }); // throttle
  }
  // hand off zero-copy
  const transfer = collectArrayBuffers(series);
  postMessage({ type: "scan", series }, transfer);
};
```

**Heavy frames on seek (worker, on demand):** When the playhead lands, the worker reads the *one* nearest message (`stamp <= t`) for each visible heavy topic via a tight `readMessages({ topics:[topic], startTime, endTime })` window, decodes (PointCloud2 → typed arrays §3, or CompressedImage → `ImageBitmap` §8), and posts transferables. Main thread keeps a small **LRU cache** (e.g. last 8–16 frames per heavy topic) and **prefetches** the next 1–2 frames in the playback direction.

**IndexedDB cache (skip the rescan):**

```ts
import { openDB } from "idb";
const db = await openDB("usv-viewer", 1, { upgrade(d){ d.createObjectStore("scalarScan"); } });
const key = `${file.name}:${file.size}:${file.lastModified}`; // invalidates on any re-record
const cached = await db.get("scalarScan", key);
if (cached) { /* use it, skip Tier 2 */ } else { /* run scan, then: */ await db.put("scalarScan", series, key); }
```

`name+size+lastModified` is the correct cache key — any re-record changes `size`/`lastModified`. Store the typed-array bundle directly (IndexedDB structured-clones `Float32Array` fine).

---

## 6. Playback clock — zustand + 100 ms setInterval; nearest-sample lookup

> **Single source of truth — this is the authoritative clock model; design.md §5 and implementation-plan.md P0-T3 follow it.** The playhead is **absolute log-time nanoseconds as `bigint`** (`tNs`), NOT a relative-seconds `number` and NOT the mockup's synthetic 0–480 playback-seconds. Bag epoch ns (~1.78e18) far exceeds `Number.MAX_SAFE_INTEGER` (≈9.0e15), so a `number` would lose precision (see §11). Store fields: `{ tNs, playing, speed, startNs, durationNs }`. Drive `tNs` from a single **100 ms `setInterval`** scaled by `speed` (matching the mockup's interval cadence; one wall-second advances `speed` bag-seconds). Everything else is pure derivation over `{ tNs, playing, speed, show, filter, lidarMode, order }` + the once-scanned data.

```ts
// store (zustand) — matches implementation-plan.md P0-T3
interface ClockState {
  tNs: bigint; playing: boolean; speed: 1|2|4|8;
  startNs: bigint; durationNs: bigint;
  set: (p: Partial<ClockState>) => void;
}
const useClock = create<ClockState>((set) => ({
  tNs: 0n, playing: false, speed: 1, startNs: 0n, durationNs: 0n, set: (p) => set(p),
}));

// 100 ms interval driver (mount once, top-level effect in App.tsx)
useEffect(() => {
  const id = setInterval(() => {
    const { playing, speed, tNs, startNs, durationNs, set } = useClock.getState();
    if (!playing) return;
    const endNs = startNs + durationNs;
    let nt = tNs + BigInt(Math.round(100e6 * speed)); // 100 ms × speed, in ns
    if (nt >= endNs) { set({ tNs: endNs, playing: false }); }   // loop default false → stop at end
    else set({ tNs: nt });
  }, 100);
  return () => clearInterval(id);
}, []);
```

`speed` cycles 1→2→4→8→1 (mockup). Scrubbing sets `tNs` and `playing:false`. `back/fwd` = `tNs ± 5e9` ns (clamped to `[startNs, startNs+durationNs]`); `restart` = `tNs = startNs`.

**Light series lookup — nearest-sample binary search** on the per-series ns timestamp array (ascending). The series timestamp arrays may be `BigInt64Array` (exact ns) or `Float64Array` (ns as double — fine for the ~1e18 magnitude *difference* lookups if you store ns-relative-to-start; prefer `BigInt64Array` for exactness). Pass the playhead as `bigint`:

```ts
function sampleAt(tsNs: BigInt64Array, vals: Float64Array, tNs: bigint): number {
  // largest index with tsNs[i] <= tNs
  let lo = 0, hi = tsNs.length - 1, ans = 0;
  while (lo <= hi) { const m = (lo + hi) >> 1;
    if (tsNs[m] <= tNs) { ans = m; lo = m + 1; } else hi = m - 1; }
  return vals[ans];
}
```

**Heavy frames — nearest `stamp <= t`** (don't interpolate point clouds/images): same binary search over that topic's frame-stamp index (built in Tier 1 from `chunkIndexes`/message index, or accumulated during Tier 2), then request that exact frame from the worker if not in the LRU.

`/usv/events` → timeline markers: each event's `stamp_ns` → fractional position on the scrubber; color via the `EMERGENCY|failed|timeout` → red / `WARNING|stale|unavailable|not connected|ignored` → amber / else green heuristic (see `bag-reference.md` §9).

---

## 7. uPlot in React

uPlot has no React binding — manage it imperatively in an effect. Create **once**; update via `setData`/`setSize`. Columnar data: `[xs[], s1[], s2[], ...]`, all equal length, x ascending.

```tsx
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";

function Chart({ data, width, height, opts }:
  { data: uPlot.AlignedData; width:number; height:number; opts: uPlot.Options }) {
  const elRef = useRef<HTMLDivElement>(null);
  const uRef = useRef<uPlot>();
  useLayoutEffect(() => {
    const u = new uPlot({ ...opts, width, height }, data, elRef.current!);
    uRef.current = u;
    return () => u.destroy();           // create ONCE
  }, []);                               // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { uRef.current?.setData(data); }, [data]);
  useEffect(() => { uRef.current?.setSize({ width, height }); }, [width, height]);

  // external playhead -> chart cursor (no interpolation; just position the crosshair)
  // playhead is bigint ns; chart x-axis is seconds-relative-to-start (readable axis).
  // Narrow ONLY for the cursor position — never store the playhead as a number.
  const tSec = useClock(s => Number(s.tNs - s.startNs) / 1e9);
  useEffect(() => {
    const u = uRef.current; if (!u) return;
    u.setCursor({ left: u.valToPos(tSec, "x"), top: 0 });
  }, [tSec]);

  return <div ref={elRef} />;
}
```

Charts are **right-anchored rolling windows** ending at the playhead (mockup `path()`): slice each series to `[idx-span, idx]` where `span = round(windowSec / dt)`. Recreating the uPlot instance on data change kills perf — always `setData`. Use a `ResizeObserver` to drive `setSize`.

---

## 8. CompressedImage JPEG → ImageBitmap

`createImageBitmap` is available in workers (`WorkerGlobalScope`) and the result is transferable — decode in the frame worker, post back zero-copy.

```ts
// in worker, after decoding sensor_msgs/CompressedImage -> { format:string, data:Uint8Array }
const bmp = await createImageBitmap(new Blob([msg.data], { type: "image/jpeg" }));
postMessage({ type: "frame", topic, bmp }, [bmp]); // transfer

// main thread -> THREE texture or canvas
const tex = new THREE.CanvasTexture(bmp); tex.needsUpdate = true;
// or: ctx.drawImage(bmp, 0, 0); then bmp.close();
```

Compressed camera topics: `/camera/image_raw/compressed`, `/camera/left|right/image_raw/compressed`, `/camera/view/image/compressed` (annotated). All `sensor_msgs/CompressedImage`, JPEG. **`bmp.close()`** when replacing the frame — bitmaps are heavy; leaking them in a playback loop OOMs the tab. ROS JPEGs are often tagged BGR in `.format`, but `createImageBitmap` decodes the JPEG's own colorspace correctly — no manual channel swap for standard `jpeg`. (`/camera/depth/image_raw` is raw `sensor_msgs/Image`, not compressed — different path; usually skip in favor of the depth *cloud*.)

---

## 9. TF static → transform matrices; compose frame → base_link

`/tf_static` carries 11 transforms (one per message), forming a tree rooted at `base_link` (full table in `bag-reference.md` §6). Build a `Matrix4` per (parent→child), then for each sensor frame compose the chain up to `base_link` and apply that matrix to the layer's THREE group. This places lidar/radar/depth clouds in one coherent scene.

```ts
import * as THREE from "three";

type TFStatic = { transforms: { header:{frame_id:string}; child_frame_id:string;
  transform:{ translation:{x:number;y:number;z:number};
              rotation:{x:number;y:number;z:number;w:number} } }[] };

function buildFrameMatrices(tfStatic: TFStatic) {
  const local = new Map<string, { parent:string; m:THREE.Matrix4 }>();
  for (const t of tfStatic.transforms) {
    const q = t.transform.rotation, p = t.transform.translation;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(p.x, p.y, p.z),
      new THREE.Quaternion(q.x, q.y, q.z, q.w), // (x,y,z,w) order — matches ROS + THREE
      new THREE.Vector3(1, 1, 1),
    );
    local.set(t.child_frame_id, { parent: t.header.frame_id, m });
  }
  // compose each frame up to base_link: M_base<-frame = M_base<-parent * M_parent<-frame
  const toBase = new Map<string, THREE.Matrix4>();
  const resolve = (frame:string): THREE.Matrix4 => {
    if (frame === "base_link") return new THREE.Matrix4();
    const hit = toBase.get(frame); if (hit) return hit;
    const node = local.get(frame);
    if (!node) throw new Error(`frame ${frame} not in tf_static`);
    const M = resolve(node.parent).clone().multiply(node.m);
    toBase.set(frame, M); return M;
  };
  for (const child of local.keys()) resolve(child);
  return toBase; // Map<frameId, Matrix4 (frame -> base_link)>
}
```

Apply per layer: `group.matrixAutoUpdate = false; group.matrix.copy(toBase.get("lidar")!);` (or `ARS_548`, `oak_camera_optical`). The boat marker sits at the `base_link` origin. **Frame mapping:** `/lidar/points`→`lidar`, `/radar/PointCloud*`→`ARS_548`, `/camera/depth/points`→`oak_camera_optical`. The optical frames already carry the REP-103 optical rotation `(-0.5,0.5,-0.5,0.5)`, so the depth cloud orients correctly once transformed — **do not** also swap axes in §3. `/tf` (dynamic, ~3.5 Hz) provides moving frames on top of the static base; for the replay scene the static tree is sufficient (the sensors are rigid to the hull).

---

## 10. Distro-agnostic explainer (Humble bag, zero ROS install)

Reading this Humble-recorded MCAP needs **no ROS install and is unaffected by ROS distro.** The decode path depends only on (a) data embedded in the file and (b) two frozen external standards:

1. **Schemas travel inside the file.** Each MCAP `Schema` carries `encoding:"ros2msg"` and `data` = the full `.msg` definition text with **all referenced sub-types concatenated** (`==== MSG: pkg/Type` blocks). `@foxglove/rosmsg`'s `parse(text,{ros2:true})` is a pure text parser with **no type registry** — it never looks up `geometry_msgs`/`ars548_messages`/etc. on disk. So custom 3rd-party types (the ARS548 messages, normally Jetson-only) resolve identically to built-ins. This is exactly why it probed fine from macOS/Jazzy.
2. **Serialization is standard CDR (OMG DDS-RTPS).** `ch.messageEncoding === "cdr"`. `@foxglove/cdr` implements the same OMG CDR every distro emits — Humble/Iron/Jazzy/Rolling produce byte-identical CDR for the same field layout. The 4-byte encapsulation header `[0,1,0,0]` is part of CDR and is present in the MCAP payload.
3. **The only distro-variable thing is the field layout — and that's captured in (1).** You read *this file's* schema, not an installed one. No version coupling between reader and any distro.

Residual edge case (low risk, cheaply guarded in §2): a schema encoded as `ros2idl` rather than `ros2msg` would need `@foxglove/omgidl-*`. The `schema.encoding === "ros2msg"` guard surfaces a clear error if so. Standard `ros2 bag record` emits `ros2msg`, so this is essentially certain here.

---

## 11. Performance + pitfalls checklist

- **NEVER** preload or full-scan heavy topics (`/lidar/points`, `/camera/*`, `/radar/PointCloud*`, `/camera/depth/points`). Tier 2 scans light topics only; heavy frames are fetched one-at-a-time on seek.
- **NEVER** read the whole 6.2 GB file. `Initialize` (index only) + `readMessages` (time-windowed, index-seeking) are the only access paths.
- **Transferables, not copies.** Post `ArrayBuffer`/`ImageBitmap` from worker → main via the transfer list (`postMessage(msg, [buf])`). Copying 600 KB+ lidar frames per seek is a needless GC/latency tax.
- **Dispose THREE objects.** `geometry.dispose()` + `material.dispose()` on layer toggle/frame swap; `texture.dispose()` + `bmp.close()` for camera frames. StrictMode double-invokes effects — guard disposal so you don't free a live buffer.
- **Cap the depth cloud** (~40k, off by default). It's 64k pts/msg and will dominate the unified scene's decode + draw cost.
- **One `Points` object per cloud layer**, not per-point meshes. Decimate to a point budget (§3).
- **One `MessageReader` per schema**, cached. **One `DataView` per cloud**, no per-point allocation.
- **uPlot:** create once, `setData` thereafter; never reconstruct on data change.
- **LRU + prefetch** heavy frames (8–16/topic); prefetch in the playback direction so seeks feel instant at 1×.
- **Keep bag time as `bigint` ns** — the playhead `tNs`, `startNs`, and `durationNs` are all `bigint` (§6); only narrow to `number` seconds-from-start at the last moment for UI/charts (avoids precision loss — the epoch ns ~1.78e18 exceeds `MAX_SAFE_INTEGER`).
- **Telemetry:** parse the one `/usv/telemetry` JSON String, not the mirror topics (incomplete subset).
- **Data sanity:** `/gps/fix` first sample is NO_FIX (status -1, 0/0) and `/imu/data.linear_acceleration` is all-zero (orientation+gyro only — use `/lidar/imu` for real accel). Probe mid-bag, not sample 0, before deriving SOG/COG. `/gps/vel` is EMPTY (0 msgs) — derive SOG/COG from `/gps/fix` deltas + `/usv/telemetry.heading`.
- **ars548 arrays are FIXED-size** (`Object[50]`, `Detection[800]`) — always fully present. Slice to the counter fields `objectlist_numofobjects` (=4) / `list_numofdetections` (=30); only the first N are valid. Correct nested names: `objectlist_objects` / `list_detections`.

---

## 12. Testing — fixture bag + Decoder unit tests

**Don't ship the 6.2 GB bag into the repo or CI.** Cut a fixture that preserves the same schemas (so the Decoder exercises the real `ros2msg` text incl. ars548) plus several messages per topic.

The single canonical fixture is **`test/fixtures/slice_8s.mcap`** — an ~8 s slice produced by the `mcap` CLI **v0.0.62** (`/opt/homebrew/bin/mcap`; **no `cut` subcommand — use `filter`**). The full, authoritative recipe (including the `--last-per-channel-topic-regex` quirk that retains low-rate topics like `/tf_static`) lives in **implementation-plan.md P1-T1** — keep them identical; do not invent a second fixture name. Keep the output **zstd-compressed** (the `filter` default) so the reader path is exercised against real zstd chunks, exactly like the 6.2 GB bag.

```bash
START=1781595569812841300
END=$((START + 8000000000))   # ~8 s window
/opt/homebrew/bin/mcap filter \
  <path/to/your-bag.mcap> \
  -o test/fixtures/slice_8s.mcap \
  --start "$START" --end "$END" \
  --last-per-channel-topic-regex '.*' \
  --output-compression zstd
# verify it kept all 18 schemas + is indexed:
/opt/homebrew/bin/mcap info test/fixtures/slice_8s.mcap
```

Target size ≈ **60–90 MB** (driven by ~8 lidar frames @669 KB + ~8 depth clouds @1.28 MB + ~8 JPEGs/cam). If that's too big for git (>100 MB), narrow to 4 s — still ≥3 messages of each 1.07 Hz topic. The slice must contain `/tf_static` and at least one `ars548_messages/*` message; `/gps/vel` is legitimately absent (0 msgs in source).

**Decoder unit tests (Vitest)** against the fixture — assert the distro-agnostic + custom-message path end-to-end, no ROS:

```ts
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { McapIndexedReader } from "@mcap/core";
import { BlobReadable } from "@mcap/browser";
import { loadDecompressHandlers } from "@mcap/support";

function fileFromDisk(path:string): File {
  const buf = readFileSync(path);
  return new File([buf], "slice_8s.mcap"); // Node 20+ has global File; or polyfill Blob+IReadable
}

describe("Decoder", () => {
  it("decodes built-in, custom ars548, and PointCloud2 from embedded schemas", async () => {
    // fixture is zstd-compressed (mirrors the real bag) → handlers are required
    const reader = await McapIndexedReader.Initialize({
      readable: new BlobReadable(fileFromDisk("test/fixtures/slice_8s.mcap")),
      decompressHandlers: await loadDecompressHandlers(),
    });
    const dec = new Decoder(reader);
    const seen = new Map<string, unknown>();
    for await (const rec of reader.readMessages()) {
      if (!seen.has(rec.topic)) seen.set(rec.topic, dec.decode(rec, chIdFor(reader, rec.topic)));
    }
    // built-in
    expect((seen.get("/imu/rpy") as any).vector).toMatchObject({ x:expect.any(Number) });
    // custom ars548 — fixed-size arrays + counter
    const ol = seen.get("/radar/ObjectList") as any;
    expect(ol.objectlist_objects).toHaveLength(50);
    expect(ol.objectlist_numofobjects).toBeGreaterThanOrEqual(0);
    // PointCloud2 layout
    const pc = seen.get("/lidar/points") as any;
    expect(pc.point_step).toBe(22);
    expect(pc.fields.map((f:any)=>f.name)).toEqual(["x","y","z","intensity","t","ring"]);
    // telemetry JSON String
    const tel = JSON.parse((seen.get("/usv/telemetry") as any).data);
    expect(tel).toHaveProperty("heading");
  });
});
```

Also unit-test the pure helpers in isolation (no bag): `cloudToBuffers` (§3) on a hand-built buffer with known points + packed rgb; `buildFrameMatrices` (§9) on the 11 static transforms → assert e.g. `toBase.get("ARS_548")` translation ≈ (0.6, 0, 0.72); `sampleAt` (§6) binary search on a synthetic monotonic series. These need no fixture and run in milliseconds.
