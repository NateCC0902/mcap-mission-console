# USV MCAP Console — Design

Sibling docs: **implementation-plan.md** (build phases, tasks, package.json), **bag-reference.md** (authoritative topic/schema/field tables), **panel-spec.md** (per-card layout + data bindings, ported from the mockup), **tech-notes.md** (library APIs, version pins, gotchas). This doc is the architectural overview; it defers exact field tables to bag-reference.md and exact pixel/binding detail to panel-spec.md.

---

## 1. Purpose & Scope

A pure client-side web app that replays **one** local rosbag2 MCAP recording (`run_20260616-153915`, 6.2 GB, 322,405 msgs, 57 channels, ~87.8 min) as a Foxglove-style mission console. Offline forensic/analysis tool, not a live dashboard.

**In scope:**
- Open a local `.mcap` via the browser (File System Access picker, drag-drop, or `<input type=file>`). Never load the full 6.2 GB into memory — seek lazily through the MCAP summary index.
- A global playback clock (play/pause/seek/speed) that all panels subscribe to.
- One unified 3D scene (LiDAR + radar + depth) as the hero panel; faithful mockup cards for every other sensor.
- Deserialize every message from the MCAP's **embedded** schemas + standard CDR.

**Out of scope:** any backend, any ROS runtime, live topics, writing/editing the bag, multi-bag merge. See §8.

### Distro-agnostic — and why
The bag was recorded by ROS 2 Humble, but the app has **zero ROS-distro coupling**. The decode path depends only on two self-contained inputs:
1. **Embedded schema text.** Each MCAP `Schema` record carries `encoding:"ros2msg"` and `data` = the full `.msg` definition text with all referenced sub-types concatenated (`==== MSG: pkg/Type` blocks). `@foxglove/rosmsg` `parse(text,{ros2:true})` is a pure text parser with no on-disk type registry — custom `ars548_messages/{Status,DetectionList,ObjectList}` (with nested `Detection`/`Object`) resolve identically to `sensor_msgs`. All 18 schemas in this bag are present this way.
2. **Standard CDR.** ROS 2 `cdr` is OMG DDS-RTPS CDR — a frozen external standard, byte-identical across Humble/Iron/Jazzy. `@foxglove/cdr` (via `@foxglove/rosmsg2-serialization`) decodes it; the 4-byte encapsulation header (`[0,1,0,0]`) is part of the payload and `MessageReader.readMessage` consumes it directly.

Residual edge case (low risk): a schema with `encoding:"ros2idl"` would need `@foxglove/omgidl-*` instead. Guard: assert `schema.encoding === "ros2msg"` at load and surface a clear error otherwise. A standard `ros2 bag record` always emits `ros2msg`, so this is essentially certain here. (Empirically confirmed: the bag probed cleanly from macOS/Jazzy.)

---

## 2. High-Level Architecture

Pure-SPA, no server. React 18 + TypeScript + Vite. One Web Worker owns all bag I/O and decode; the main thread owns UI, the 3D scene, and the playback clock. They communicate over a small typed message protocol (request/response + transferables for binary buffers).

```
┌──────────────────────────────── MAIN THREAD (UI) ─────────────────────────────────┐
│  App Shell  (header · sidebar · card grid · footer transport)                      │
│      │                                                                             │
│      ├── zustand store ── clock {tNs, playing, speed} · ui {show,filter,order,..} │
│      │        ▲ 100ms tick advances tNs by 100e6·speed (absolute log-time ns)     │
│      │        │                                                                    │
│      ├── Light Panels (GNSS, IMU, Power, Propulsion, Comms, Compute, Sonar, Log)  │
│      │        └─ read decimated SERIES STORE at t  (no per-frame worker call)      │
│      │                                                                             │
│      └── Heavy Panels                                                              │
│             ├─ 3D Hero (three / R3F)  ─┐                                           │
│             ├─ Stereo Camera (JPEG)    ├── seek-on-demand: request frame@t        │
│             └─ Radar BEV               ─┘     (debounced, LRU-cached)              │
│      │   ▲ decoded frames (PointCloud Float32Array / ImageBitmap, transferred)    │
│      │   │                                                                         │
│  ════╪═══╪══════════════════ postMessage (structured clone + transfer) ═══════════│
└──────┼───┼─────────────────────────────────────────────────────────────────────┘
       │   │
┌──────▼───┴──────────────────── WEB WORKER (Bag I/O + Decode) ─────────────────────┐
│  Decoder      Map<schemaId, MessageReader>  (parse embedded ros2msg once)          │
│      ▲                                                                             │
│  BagReader    McapIndexedReader  ── readMessages({topics,startTime,endTime})       │
│      │            • Tier-1: summary/index only  (instant, no scan)                 │
│      │            • Tier-2: one-pass scan of LIGHT topics → decimated series       │
│      │            • Heavy: per-request indexed seek of nearest frame to t          │
│      ▼                                                                             │
│  FileReadable (BlobReadable)  ── file.slice(off,len).arrayBuffer()  [lazy]         │
└──────┬────────────────────────────────────────────────────────────────────────────┘
       │ File handle  ▲ scan cache (read/write)
   ┌───▼───┐    ┌─────┴──────┐
   │  File │    │ IndexedDB  │  scalar-scan cache, key = name:size:lastModified
   └───────┘    └────────────┘
```

### Layered design

**Bag I/O layer (worker)** — three collaborators:
- **FileReadable** — `@mcap/browser` `BlobReadable` wrapping the `File`. Implements `IReadable` (`size()`, `read(offset,size)`); each read is `file.slice(...).arrayBuffer()`, so nothing is buffered eagerly. Works in workers (`File` is structured-cloneable).
- **BagReader** — owns `McapIndexedReader.Initialize({readable, decompressHandlers})`. `Initialize` reads only the footer/summary section, giving us `schemasById`, `channelsById`, `statistics`, `chunkIndexes` instantly. All reads go through `readMessages({topics, startTime, endTime})`, which seeks via the index and decompresses only matching chunks. (Compression is **zstd** in this bag — 3016/3017 chunks — so `decompressHandlers: await loadDecompressHandlers()` is **required**, not optional; the zstd/lz4 wasm is loaded at startup.)
- **Decoder** — builds a `Map<schemaId, MessageReader>` once after init: decode `schema.data` → `parse(text,{ros2:true})` → `new MessageReader(defs)`. `decode(channel, data)` returns the plain JS object. Specialized fast-path readers for `PointCloud2` (see §3) and `CompressedImage` (JPEG → `createImageBitmap`) bypass the generic CDR object-build for the hot binary fields.

**Two-tier loading** — the core strategy for making 6.2 GB tractable:
- **Tier 1 (instant, on open):** `Initialize` → derive the file-info chip, full topic/type/Hz table, duration, start/end ns. UI is interactive immediately; the transport bar and sidebar populate before any heavy decode. (Event markers are NOT collected here — they come from the Tier-2 scan below, alongside the other light topics, matching implementation-plan.md P4-T4 / tech-notes.md §5.)
- **Tier 2 (background, one-pass scan):** the worker streams every **light** topic once (the scalar/JSON/small-vector topics: `/usv/telemetry` JSON, `/imu/rpy`, `/imu/data` orientation, `/lidar/imu` accel, `/gps/fix`, `/sonar/range`, `/wifi/*`, `/radar/Status`, plus `/usv/events` → timeline markers) and writes a **decimated time-series** per channel into the **SERIES STORE** (typed arrays: `tArr` + one `Float64Array`/category per field). It does **not** scan `/radar/ObjectList` (a heavy `Object[50]` struct) — its valid-object count is read on demand via `frameAt` at the playhead. The whole result is cached in **IndexedDB** keyed `name:size:lastModified`; subsequent opens skip the scan. A progress bar drives off `statistics.messageCount`. After scan, all light panels read instantly from memory at any `t` via binary search — no worker round-trip per clock tick.
- **Heavy topics (seek-on-demand, never cached whole):** point clouds (`/lidar/points` ~669 KB/msg, `/camera/depth/points` ~1.28 MB/msg), compressed images. These are NEVER scanned or held in bulk. When `t` settles (debounced), the heavy panel asks the worker for the single nearest frame ≤ t on its topic; the worker does an indexed `readMessages` over a tight `[t−window, t]` range, decodes, transfers the `Float32Array`/`ImageBitmap` to the main thread, and an **LRU cache** (small, frame-count-bounded) holds recently seen frames. Optional 1-frame **prefetch** ahead in the play direction.

**Playback clock (zustand)** — a single store slice `{tNs, playing, speed, startNs, durationNs}`. The playhead `tNs` is **absolute log-time nanoseconds as `bigint`** (not the mockup's synthetic 0–480 playback-seconds, and not a relative-seconds `number` — bag epoch ns ~1.78e18 exceeds `Number.MAX_SAFE_INTEGER`, so `bigint` is required). A 100 ms `setInterval` effect advances `tNs += BigInt(round(100e6*speed))` while `playing` (so one wall-second = `speed` bag-seconds); seek/scrub sets `tNs` and pauses; `back/fwd` = `tNs ± 5e9`; speed cycles 1→2→4→8→1. Every panel subscribes with a narrow selector, narrowing to `Number(tNs-startNs)/1e9` seconds only at the chart/axis edge. This is the single source of truth, ported from the mockup's `DCLogic` loop but re-based onto real bag time (the mockup's synthetic `duration=480` becomes the real `durationNs`). The exact store shape + driver code is in **tech-notes.md §6** and **implementation-plan.md P0-T3** (all three docs agree on this absolute-ns model).

**Panels** — pure derivations of `(clock.t, ui, store/frame)`. Light panels select from the series store; heavy panels hold the last decoded frame in local state fed by the worker. Card visibility = `ui.show[key]`, ordering = CSS `order:ui.order.indexOf(key)`, identical to the mockup.

**Shell** — header / sidebar / flex-wrap draggable card grid / footer transport + scrubber. Theme tokens, fonts (Space Grotesk, IBM Plex Sans, IBM Plex Mono), and all layout are ported faithfully from the mockup via CSS modules. State logic (filter chips, show/hide eye toggles, drag-reorder, scrub) ports 1:1 from `DCLogic` to zustand actions. See panel-spec.md.

---

## 3. Unified 3D Hero Panel

One Foxglove-style scene replacing the mockup's separate LiDAR-3D and Radar-BEV vizes (those mockup cards inform styling/legends, but the live app fuses all spatial sensors into this single `<Canvas>`). It is the largest card and the analytical centerpiece.

**Coordinate framing — boat at origin.** The scene is rendered in `base_link`. The `/tf_static` tree (11 transforms, all in bag-reference.md §6) places every sensor frame relative to `base_link`; we load it Tier-1 and build a static frame→matrix lookup. A small boat marker mesh sits at the origin. Per-topic cloud placement:
- `/lidar/points` → frame `lidar` → `base_link` (x 0.51, z 0.765)
- `/radar/PointCloudDetection`, `/radar/PointCloudObject` → frame `ARS_548` (x 0.6, z 0.72)
- `/camera/depth/points` → frame `oak_camera_optical` (chained through `oak_camera`, includes the REP-103 optical rotation `(-0.5,0.5,-0.5,0.5)`)

`/tf` (dynamic, ~3.5 Hz) provides moving frames on top of the static base; for this hull-fixed sensor set the static tree is sufficient to fuse all clouds, with `/tf` reserved for any `world→base_link` motion overlay.

**Layers (toggleable, color-by per layer):**
| Layer | Source | Geometry | Default color-by |
|---|---|---|---|
| LiDAR | `/lidar/points` (~30k pts) | `THREE.Points` | height (z) ramp · or intensity |
| Radar detections | `/radar/PointCloudDetection` (≤30) | points + optional velocity stalks | radial velocity `v` (closing=red) |
| Radar objects | `/radar/PointCloudObject` (≤4) | billboarded boxes/dots | object id / class |
| Depth cloud | `/camera/depth/points` (~64k pts) | `THREE.Points` | packed `rgb` (true color) |
| TF / grid | `/tf_static` (+`/tf`) | axes triads + boat marker | — |

Color-by modes per cloud: **height (z)**, **intensity** (lidar), **radial velocity** (radar), **RGB** (depth). The mockup's height ramp (water `#1f8fb0` → `#22d3ee` → `#2dd4bf` → `#34d399` → tall `#fbbf24`) is the default lidar ramp; radar velocity uses red/amber/green (closing/ambiguous/opening) matching the mockup radar legend.

**Controls:** drei `OrbitControls` (damping off for crisp playhead sync), infinite `Grid`, `GizmoHelper`+`GizmoViewport` orientation cube, per-layer checkboxes + color-by dropdowns, point-size slider. One `<Canvas>`, one `Points` object per cloud layer (never per-point components).

**PointCloud2 decode (worker, fast-path).** Read fields by offset from the raw buffer — do NOT round-trip through generic CDR object construction for the point array. Layouts in bag-reference.md §3; critical traps:
- `/lidar/points` `point_step=22`, fields x(0) y(4) z(8) intensity(12) f32, t(16) u32, ring(20) u16. `is_dense=true`.
- `/radar/PointCloudDetection` `point_step=29`, **RCS is INT8 at offset 20**, breaking float alignment — `azimuth`(21)/`elevation`(25) are NOT 4-aligned; read with explicit `DataView` byte offsets, not a `Float32Array` view.
- `/camera/depth/points` `point_step=20`, `rgb`(12) is a packed float32 holding 3 bytes of color → unpack to per-vertex RGB.
Output is interleaved/positions `Float32Array` + a color `Float32Array`, both **transferred** (zero-copy) to the main thread; R3F writes them into `BufferAttribute`s and sets `needsUpdate`.

**Performance budget.**
- **Point caps:** lidar ~30k and depth ~64k per frame are fine for `THREE.Points`; cap the union at ~150k and **decimate** the depth cloud (stride sampling) before lidar, since depth is the heaviest and least analytically critical.
- **Decimation** is applied in the worker during decode (write every k-th point) so the transferred buffer is already small.
- **Over-allocate** the geometry buffers to a max-point ceiling and use `setDrawRange` per frame; never recreate `BufferGeometry` per frame (avoids GC churn).
- **LRU** frame cache (few frames per heavy topic) so small scrubs are instant.
- **Prefetch** the next frame in play direction while playing.
- **Debounce** seek→decode (~80–120 ms) so dragging the scrubber doesn't queue dozens of decodes.
- **Weak-GPU degrade:** if frame time blows the budget, auto-drop the depth layer first and lower point caps (see §6).

---

## 4. Card Set → Real Topics

Every card is a pure function of `(t, series-store | seeked-frame)`. Full layout, bindings, colors, and the `DCLogic`→zustand action map live in **panel-spec.md**; this is the topic mapping only. The mockup's synthetic fields are replaced by the real topics below.

| Card (key) | Class | Real source topic(s) | Notes |
|---|---|---|---|
| **3D Hero** (lidar/radar) | heavy | `/lidar/points`, `/radar/PointCloud{Detection,Object}`, `/camera/depth/points`, `/tf_static` | §3. Replaces mockup's separate LiDAR + Radar BEV cards. |
| GNSS map (gnss) | light | `/gps/fix` (NavSatFix) + `/usv/telemetry.heading` | `/gps/vel` EMPTY → derive SOG/COG from fix position deltas; heading from telemetry (or `/imu/rpy.yaw`). First fix is NO_FIX (status −1) — gate on `status.status>=0`. |
| Stereo Camera (camera) | heavy | `/camera/view/image/compressed` (annotated) or `/camera/image_raw/compressed` | JPEG → `createImageBitmap` in worker, transfer bitmap. `/camera/depth/image_raw` available for a depth view. |
| IMU/AHRS (imu) | light | `/imu/rpy` (Vector3Stamped, **degrees**) + `/lidar/imu` (accel) | `/imu/data` linear_accel is all-zero; use `/lidar/imu` for real acceleration (gravity ≈9.88 z). Horizon from roll/pitch. |
| Radar BEV | (folded into 3D Hero) | — | Optional 2D top-down can read `/radar/PointCloudDetection`; primary view is the hero scene. |
| Echosounder (sonar) | light | `/sonar/range` (Range) | Single-beam altimeter, NOT bathymetry — render as a depth readout + rolling range trace, not a seabed cross-section. FOV 0.436 rad, 0.3–100 m. |
| Propulsion (prop) | light | `/usv/telemetry` JSON | `om1/om2_rpm/_cur` (measured port/stbd rear), `target_*`/`commanded_*` (request→ramped), `target_side_left/right_pwm` (bow thrusters, 1500=off..1800), `mode_a/b`, `motors_running`. Semantics in bag-reference.md §8. |
| Power/Inverter (power) | light | `/usv/telemetry` JSON | `bms_v`, `bms_c` (−1000 A offset), `temp_c` (controller), `temp_m` (motor). |
| Comms (comms) | light | `/wifi/{quality_pct,signal_dbm,bitrate_mbps,iface}` | Real Wi-Fi only; mockup's dual Wi-Fi/LTE → single live link card + derived bars. |
| Compute (system) | light | `/usv/telemetry` connection flags | `can_connected`, `arduino_connected`, `imu_connected`, `imu_serial_connected`, `imu_source`, `imu_age_sec`. No CPU/GPU/RAM in bag → show link/bus health pills instead of synthetic meters. |
| Raw Message Stream (log) | light | all channels (Tier-1 index) | Streams decoded recent messages around `t`: log-time, topic, type, size, payload preview. Topic colors from panel-spec.md. |

**Prefer the single `/usv/telemetry` String** (JSON superset, 30 keys) over the per-field mirror topics — the mirror set is incomplete (JSON-only keys: `target_side_port/starboard_pwm`, `last_arduino_command`, `imu_source`, `stamp_ns`). Parse JSON once per message in the Tier-2 scan, fan out to series fields.

---

## 5. Data Flow

```
USER picks file
   └─► worker: BlobReadable → McapIndexedReader.Initialize  [summary only]
         └─► main: TIER-1 view  (file chip, topic table, duration, event markers)  ◄─ interactive now
   └─► worker: TIER-2 scan  (one pass over light topics → decimated series)
         ├─ check IndexedDB[name:size:lastModified]  → hit: load & skip scan
         └─ miss: stream → build series → transfer to main → write cache
               └─► main: SERIES STORE populated; light panels live

CLOCK t changes (tick / seek / scrub):
   ├─ LIGHT panels:  binary-search series store at t  → render   (sync, no worker)
   └─ HEAVY panels:  debounce → worker.requestFrame(topic, t)
         └─ worker: readMessages({topics:[topic], startTime:t-w, endTime:t})  [indexed seek]
               → decode nearest ≤ t  → transfer Float32Array/ImageBitmap
                  └─► main: LRU.put(frame); panel renders; prefetch(t + dir·step)
```

Playhead→chart cursor: when `t` changes, each uPlot chart calls `setCursor({left: u.valToPos(t,"x")})` so all rolling charts share the single playhead (no per-chart sync needed). The 3D scene camera is independent (orbit), only the cloud contents update with `t`.

---

## 6. Error Handling & Edge Cases

| Case | Handling |
|---|---|
| **No summary/index** (un-indexed or truncated MCAP) | `Initialize` throws → catch, show "This MCAP has no index; re-record or `mcap recover` it." We do not implement a non-indexed fallback (would require a full scan to seek — violates the 6.2 GB constraint). |
| **Non-Chromium browser** (no File System Access) | Ship `<input type=file>` + drag-drop as the baseline path (both yield a `File` → `BlobReadable` works identically). Handle-persistence (re-open last bag after reload, via IndexedDB-stored `FileSystemFileHandle` + `requestPermission` in a user gesture) is a Chromium-only progressive enhancement. |
| **Unsupported schema encoding** | Guard `schema.encoding === "ros2msg"`; if `ros2idl`/other, mark that topic undecodable and show why, rather than crashing the whole load. |
| **Missing/blank schema for a channel** | Skip that channel's decode, keep it in the topic table greyed with "no schema"; never throw. |
| **Empty `/gps/vel`** (0 msgs) | Expected. Derive SOG/COG from `/gps/fix` deltas + heading from `/usv/telemetry.heading`. |
| **NO_FIX GPS samples** (first sample status −1, lat/lon 0) | Gate map/SOG on `status.status >= 0`; show "Acquiring fix" until first valid fix; don't plot 0,0. |
| **Zeroed `/imu/data` linear accel** | Use `/lidar/imu` (has gravity) for the acceleration chart; treat `/imu/data` as orientation/gyro only. |
| **Corrupt/short message** (CDR underrun) | `readMessage` throws → catch per-message, increment a per-topic error counter, skip the frame, continue. One bad message must not abort a scan or a frame seek. |
| **ars548 fixed arrays** | `objectlist_objects[50]` / `list_detections[800]` are ALWAYS full; read only the first `objectlist_numofobjects` (=4) / `list_numofdetections` (=30) valid entries. Don't render the padding. |
| **Weak GPU / frame budget blown** | Auto-degrade: drop depth layer first, then lower point caps, then raise decimation stride. Surface a "reduced detail" indicator. Depth cloud layer defaults OFF on first load and is opt-in. |
| **IndexedDB unavailable/quota** | Scan still works in-memory for the session; just skip caching (warn once). Cache is an optimization, never required. |
| **Re-recorded/replaced file** | `lastModified`/`size` change invalidates the cache key automatically → fresh scan. |

---

## 7. Testing Strategy

- **Fixture bag.** Generate `test/fixtures/slice_8s.mcap` — an ~8 s indexed slice of the real bag (the exact `mcap filter` recipe is in implementation-plan.md P1-T1; target ~60–90 MB, driven by ~8 lidar frames + depth clouds + JPEGs). It carries all 18 schemas (including the custom ars548 types with their embedded text) plus several messages of every topic, so the Decoder exercises the real `ros2msg` text. Checked into `test/fixtures/`. This is the backbone for fast, deterministic tests without the 6.2 GB file. (A second fixture: an un-indexed MCAP to assert the §6 "no index" error.)
- **Unit (vitest):**
  - Decoder: schema text → `parse` → `MessageReader` round-trips for each type; ars548 nested-array decode reads exactly N valid entries.
  - PointCloud2 fast-path: byte-offset extraction matches expected x/y/z/intensity for lidar and the **misaligned** radar-detection layout (RCS int8 + unaligned floats) — this is the highest-risk parser.
  - Series store binary-search at t (boundaries, before-first, after-last, exact hit).
  - `/usv/telemetry` JSON fan-out; `/usv/events` → marker color heuristic (`EMERGENCY|failed|timeout`→error, `WARNING|stale|…`→warn, else info).
  - SOG/COG derivation from fix deltas; NO_FIX gating.
  - TF static composition (frame→`base_link` matrix, incl. optical rotation).
- **Component (vitest + Testing Library):** each light card renders correct values for a given store snapshot; transport actions (play/pause/seek/speed cycle, scrub-pauses); show/hide eye toggles; filter chips → row/section visibility; drag-reorder mutates `order`.
- **Worker contract:** mock `IReadable` over the fixture bytes; assert `requestFrame` returns the nearest frame ≤ t and that buffers are transferred (not copied).
- **Manual / smoke checklist** against the real 6.2 GB bag: open is interactive <1 s (Tier-1); scan completes with progress; scrubbing the full 87 min stays responsive; 3D fuses lidar+radar+depth in correct relative poses with boat at origin; camera JPEG decodes; memory stays bounded (no full-file load — watch the tab's memory while scrubbing far apart). This is the acceptance gate; automate what's cheap, eyeball the rest.

---

## 8. Non-Goals / YAGNI

- No backend, server, or cloud upload. No ROS runtime, `rosbag2` CLI, or DDS.
- No live/streaming topics, no recording, no editing/writing the bag.
- No multi-bag merge, diff, or cross-session comparison.
- No `ros2idl`/`.idl` schema support (guarded, not implemented) unless a real bag needs it.
- No full decode of heavy topics into memory or IndexedDB — heavy frames are always seek-on-demand + small LRU.
- No Firefox/Safari handle-persistence — those browsers get the re-pick-each-session `<input>` path.
- No synthetic data: cards bind to real topics or show "n/a" (e.g. CPU/GPU/RAM, LTE link — absent from this bag; don't fabricate to match the mockup).
- No general plugin/extension system, no layout persistence beyond the in-session `order` (could add later; not now).
- No server-side or WASM-accelerated point decimation beyond the worker stride sampler unless the perf budget forces it.
