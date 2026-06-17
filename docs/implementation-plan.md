# Implementation Plan — USV Sensor Console (mcap-mission-console)

> **Audience:** the autonomous multi-agent build pass ("ultracode"). This is the executable centerpiece. It assumes the sibling docs in this same directory:
> - `design.md` — architecture & data-flow rationale (the P0–P5 phasing originates there).
> - `panel-spec.md` — the authoritative mockup spec (theme tokens, every card, footer, DCLogic port). **The UI port follows this exactly.**
> - `bag-reference.md` — ground-truth bag facts (topics, schemas, PointCloud2 layouts, tf tree, field semantics).
>
> When building any UI, the implementer MUST invoke the **`frontend-design`** skill and port `panel-spec.md` faithfully (exact hex, fonts, layout). Do not invent visuals.

## 0. Project facts (do not relitigate)

- **App root:** `` (build `src/`, `package.json` here). **Docs:** `docs/`.
- **Real bag:** `<path/to/your-bag.mcap>` — 6.2 GB, MCAP, CDR, **zstd-compressed** (3016/3017 chunks), 322,405 msgs, **57 channels**, duration **5268.033 s (~87.8 min)**, start ns **1781595569812841300**. NEVER load whole-file into memory; seek via the MCAP summary index. The zstd/lz4 wasm decompress handlers are **required** at runtime (see P1-T2).
- **Stack (pinned):** Vite + React **18** + TS; `@mcap/core`+`@mcap/browser`+`@mcap/support`; `@foxglove/rosmsg`+`@foxglove/rosmsg2-serialization`; `three`+`@react-three/fiber@8`+`@react-three/drei@9` (**React-18 line — do NOT use fiber 9 / drei 10**); `uplot`; `zustand`; `idb`. Heavy work in one Web Worker.
- **Pure client-side, offline.** No backend, no ROS runtime. Distro-agnostic: deserialize from MCAP **embedded `ros2msg` schemas** + standard CDR.
- **Hero panel:** ONE unified Foxglove-style 3D scene fusing `/lidar/points` + `/radar/PointCloud{Detection,Object}` (+ optional `/camera/depth/points`), with orbit controls, infinite grid, boat marker at origin, toggleable layers + color-by. All other sensors are mockup-faithful cards.
- **Browser target:** Chromium (File System Access API). Ship `<input type=file>` + drag-drop as the baseline open path; handle-persistence is a Chromium-only enhancement.

---

## 1. Setup (run once, in order)

All commands run from the app root. Node ≥ 18.18 (check `node -v`; nvm if needed). These are **not** ROS/conda — plain Node tooling.

```bash
# 1. Scaffold Vite React-TS into the existing (docs-only) dir.
cd mcap-mission-console
npm create vite@latest . -- --template react-ts
#   -> if prompted "directory not empty", choose "Ignore files and continue" (docs/ must survive).

# 2. Install the EXACT pinned stack. Hard-pin fiber 8 + drei 9 (React-18 gate).
npm install \
  @mcap/core@2.2.1 @mcap/browser@1.1.0 @mcap/support@1.1.0 \
  @foxglove/rosmsg@5.0.5 @foxglove/rosmsg2-serialization@3.1.2 \
  three@0.184.0 @react-three/fiber@8.18.0 @react-three/drei@9.122.0 \
  uplot@1.6.32 zustand@5.0.14 idb@8.0.3

# 3. Force React 18 (Vite 5/6/7 template may pull React 19). Pin explicitly.
npm install react@18.3.1 react-dom@18.3.1
npm install -D @types/react@18 @types/react-dom@18 @types/three@0.184.0

# 4. Dev/test tooling.
npm install -D vitest@^2 @vitest/ui jsdom @testing-library/react @testing-library/jest-dom

# 5. Sanity: install must resolve with NO peer-dep error mentioning react@19.
npm ls react @react-three/fiber @react-three/drei
```

**Acceptance for setup:** `npm ls react` prints `react@18.3.1` (single version, no duplicate 19), `@react-three/fiber@8.18.0`, `@react-three/drei@9.122.0`. `docs/` still present. `npm run dev` serves the Vite default page.

### 1.1 Vite config (`vite.config.ts`)

The MCAP decompress handlers lazy-load zstd/lz4 **wasm**; our bag is **zstd-compressed** (3016/3017 chunks), so they are **required at runtime** — every chunk must be decompressed to read any message. Configure the worker as an ES module and allow wasm/top-level-await so the worker bundle resolves the wasm correctly.

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  worker: { format: "es" },                 // workers are ES modules (import.meta + dynamic import)
  build: { target: "esnext" },              // allow top-level await (wasm loaders use it)
  optimizeDeps: { esbuildOptions: { target: "esnext" } },
  test: { environment: "jsdom", globals: true, setupFiles: ["./test/setup.ts"] },
});
```

> The zstd wasm from `@mcap/support` is loaded at runtime (our chunks are zstd — see P1-T2). If a wasm import error surfaces during bundling, add `vite-plugin-wasm` + `vite-plugin-top-level-await` and register them. `build.target: "esnext"` + `worker.format: "es"` usually suffice, but wire those plugins if the wasm fails to resolve in the worker bundle.

### 1.2 Fonts & global CSS

Add to `index.html` `<head>`:
```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600&family=Space+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet">
```
All theme tokens (colors, fonts, radii, keyframes from `panel-spec.md §1`) live in `src/styles/theme.css` as CSS custom properties. Per-component styles are CSS Modules.

---

## 2. Directory structure (target)

```

├── docs/                          # this plan + design.md, panel-spec.md, bag-reference.md
├── index.html
├── vite.config.ts
├── package.json
├── tsconfig.json
├── src/
│   ├── main.tsx                   # React root, StrictMode
│   ├── app/
│   │   ├── App.tsx                # top-level layout: header / (sidebar + main) / footer
│   │   ├── Header.tsx
│   │   ├── Sidebar.tsx
│   │   ├── Footer.tsx             # transport + scrubber + markers
│   │   ├── CardGrid.tsx           # flex-wrap, drag-reorder, order:CSS, show/hide
│   │   └── OpenBagScreen.tsx      # file picker / drag-drop landing
│   ├── bag/
│   │   ├── BagReader.ts           # McapIndexedReader wrapper (Initialize, readMessages)
│   │   ├── readableFromFile.ts    # BlobReadable factory + handle persistence (idb)
│   │   ├── schemaRegistry.ts      # schemaId -> MessageReader (parse + cache)
│   │   ├── pointcloud.ts          # PointCloud2 -> typed arrays (per layout in bag-reference §3)
│   │   ├── decoders.ts            # per-topic decode helpers (NavSatFix, Imu, Range, ars548, JSON String)
│   │   ├── topics.ts              # topic catalog: name -> {category, schema, color, decoder}
│   │   └── types.ts               # shared TS types (Frame, ScalarSeries, Telemetry, etc.)
│   ├── state/
│   │   ├── clockStore.ts          # zustand: t, playing, speed, duration, startNs (the playhead)
│   │   ├── uiStore.ts             # zustand: show{}, filter, lidarMode, order[], dragKey
│   │   ├── bagStore.ts            # zustand: reader handle, summary (topics/counts/duration), loadState
│   │   └── frameCache.ts          # LRU of decoded frames per topic keyed by nearest msg index
│   ├── workers/
│   │   ├── bag.worker.ts          # owns the McapIndexedReader; RPC: open, frameAt, scanScalars, decodeImage
│   │   └── workerApi.ts           # typed postMessage RPC contract (main <-> worker)
│   ├── panels/
│   │   └── scene3d/
│   │       ├── Scene3D.tsx        # <Canvas> + OrbitControls + Grid + Gizmo + boat + layers
│   │       ├── PointCloudLayer.tsx# one THREE.Points; positions+colors Float32Array
│   │       ├── RadarLayer.tsx     # radar detections/objects markers in same scene
│   │       ├── BoatMarker.tsx     # origin hull mesh
│   │       ├── tf.ts              # static tf tree (bag-reference §6) -> per-frame matrices
│   │       └── colorBy.ts         # intensity/height/radial-velocity -> RGB ramps
│   ├── cards/
│   │   ├── GnssCard.tsx
│   │   ├── CameraCard.tsx
│   │   ├── ImuCard.tsx
│   │   ├── LidarCard.tsx          # hosts Scene3D (3D) + 2D BEV toggle
│   │   ├── RadarCard.tsx          # BEV mockup card (separate from hero scene)
│   │   ├── SonarCard.tsx
│   │   ├── PropulsionCard.tsx
│   │   ├── PowerCard.tsx
│   │   ├── CommsCard.tsx
│   │   ├── ComputeCard.tsx
│   │   ├── RawStreamCard.tsx
│   │   └── shared/                # CardShell, StatTile, MeterBar, MiniChart (uPlot wrapper), Sparkline
│   ├── styles/
│   │   ├── theme.css              # all tokens from panel-spec §1
│   │   └── *.module.css
│   └── util/
│       ├── format.ts             # fmtT (MM:SS), fmtMs, f(v,n), quat->rpy, latlon offsets
│       └── geo.ts                # SOG/COG from /gps/fix deltas (see bag-reference §7)
└── test/
    ├── setup.ts
    ├── fixtures/
    │   ├── slice_8s.mcap          # ~8 s cut, committed (see P1-T1)
    │   └── README.md             # how the fixture was produced (the exact mcap filter cmd)
    ├── bag/                       # unit tests: reader, schemaRegistry, pointcloud, decoders, geo
    └── state/                     # store reducers / derivations
```

---

## 3. Phased tasks

Phasing mirrors `design.md`: **P0** skeleton+shell · **P1** bag core + tests + file-open + Tier-1 readouts + scrubber · **P2** hero 3D lidar+radar · **P3** Tier-2 scalar scan + IndexedDB + light cards + uPlot · **P4** camera/depth + raw stream + event markers + drag/filter · **P5** perf + errors + docs.

Task id scheme: **`P<phase>-T<n>`**. "Deps" are task ids that must complete first.

---

### P0 — Skeleton & shell

**P0-T1 — Scaffold + config**
Files: `vite.config.ts`, `index.html`, `package.json`, `tsconfig.json`, `src/main.tsx`, `test/setup.ts`.
Do: run §1 setup; apply §1.1 vite config + §1.2 fonts; `test/setup.ts` imports `@testing-library/jest-dom`. Strict-mode root in `main.tsx`.
Deps: none.
**Accept:** `npm run dev` boots; `npm run test` runs (0 tests OK); `npm run build` succeeds; React resolves to 18.3.1.

**P0-T2 — Theme tokens + layout shell**
Files: `src/styles/theme.css`, `src/app/App.tsx`, `src/app/Header.tsx`, `src/app/Sidebar.tsx`, `src/app/Footer.tsx`, `src/app/CardGrid.tsx`, `*.module.css`.
Do: port `panel-spec.md §1` tokens to CSS vars. Build the static frame from `panel-spec §2/§3/§4/§5`: header (60px), `flex` body = sidebar (272px) + main (`flex:1`), footer. Hard-code mockup placeholder values for now (no live data). Use the `frontend-design` skill. Card grid is `display:flex; flex-wrap:wrap; gap:14px`.
Deps: P0-T1.
**Accept:** rendered page visually matches the mockup screenshot to the eye: dark `#060c16` bg, cyan logo, sidebar groups NAVIGATION/PERCEPTION/DRIVE/SYSTEM with all 11 rows, footer transport row + scrubber track. Fonts: titles Space Grotesk, values IBM Plex Mono. No console errors.

**P0-T3 — State stores (skeleton)**
Files: `src/state/clockStore.ts`, `src/state/uiStore.ts`, `src/state/bagStore.ts`.
Do: create the three zustand stores with the exact shapes from `panel-spec §6` state model:
- `clockStore`: `{ tNs:bigint, playing:bool, speed:1|2|4|8, startNs:bigint, durationNs:bigint }` + actions `play/pause/togglePlay, setSpeed (cycle 1→2→4→8→1), seekNs, nudge(±5s), restart`. Playhead is **absolute ns** (real bag time), not the mockup's 0–480 synthetic seconds.
- `uiStore`: `{ show:Record<key,bool> (all true), filter:'all'|'nav'|'perc'|'drive'|'sys', lidarMode:'3d'|'2d', order:string[], dragKey:string|null }` + actions `toggleShow(key), setFilter, setLidarMode, reorder(src,dst), drag*`.
- `bagStore`: `{ status:'empty'|'opening'|'ready'|'error', file?:File, summary?:BagSummary, error?:string }`.
Wire the 100 ms play interval as an effect in `App.tsx` that advances `tNs` by `BigInt(round(100e6*speed))`, clamping/looping per `uiStore` (loop default false → stop at end).
Deps: P0-T2.
**Accept:** unit test (`test/state/`) — `setSpeed` cycles 1→2→4→8→1; `nudge(+5s)` adds 5e9 ns clamped to `[startNs, startNs+durationNs]`; `reorder` moves a key to target index (matches `panel-spec §6e` drop logic). Footer play button toggles `playing` and swaps glyph.

---

### P1 — Bag core, tests, file-open, Tier-1 readouts, scrubber

**P1-T1 — Test fixture (8 s slice)** *(do early; unit tests depend on it)*
Files: `test/fixtures/slice_8s.mcap`, `test/fixtures/README.md`.
Do: cut an ~8 s slice from the real bag with the **mcap CLI** (`/opt/homebrew/bin/mcap`, v0.0.62 — note this build has **no `cut` subcommand**, use `filter`). Window = `[startNs, startNs+8e9]`. Use `--last-per-channel-topic-regex .*` so low-rate topics (`/tf_static`=11 msgs, etc.) are retained even if the 8 s window misses them. Keep output **zstd-compressed** (the `mcap filter` default) to mirror the real bag, so the reader path is exercised against real zstd chunks with `decompressHandlers: await loadDecompressHandlers()` — the same path the real bag uses.

```bash
START=1781595569812841300
END=$((START + 8000000000))
/opt/homebrew/bin/mcap filter \
  <path/to/your-bag.mcap> \
  -o test/fixtures/slice_8s.mcap \
  --start "$START" --end "$END" \
  --last-per-channel-topic-regex '.*' \
  --output-compression zstd
# verify:
/opt/homebrew/bin/mcap info test/fixtures/slice_8s.mcap
```
Target fixture size ≈ 60–90 MB (driven by ~8 lidar frames @669 KB + ~8 depth clouds @1.28 MB + ~8 JPEGs/cam). If too large for git comfort (>100 MB), narrow to 4 s (`END=START+4e9`) — still ≥3 messages of each 1.07 Hz topic. Record the exact command used in `fixtures/README.md`.
> **Note:** `/gps/vel` has **0 messages** in the source — it will be absent from the slice. Tests must treat it as legitimately empty (derive velocity; see P1-T6).
Deps: none.
**Accept:** `mcap info slice_8s.mcap` reports it is indexed (has summary section), ≥55 channels present, message_count > 0, all 18 schemas embedded, duration ≈ 4–8 s. File committed and < 100 MB.

**P1-T2 — BagReader + readable + worker open**
Files: `src/bag/readableFromFile.ts`, `src/bag/BagReader.ts`, `src/workers/bag.worker.ts`, `src/workers/workerApi.ts`.
Do:
- `readableFromFile.ts`: export `blobReadable(file: File)` returning `new BlobReadable(file)` from `@mcap/browser`.
- `BagReader.ts`: `static open(file)` → `McapIndexedReader.Initialize({ readable: blobReadable(file), decompressHandlers: await loadDecompressHandlers() })` from `@mcap/support`. **The real bag is zstd (3016/3017 chunks) — the handlers are required**; empty `{}` would fail to decode every chunk. (`loadDecompressHandlers()` is async/wasm — call once and reuse; the test fixture is also zstd, so a single code path covers both.) Expose `summary()` from `reader.statistics` + `channelsById`/`schemasById`: `{ topics: Array<{topic,type,count,hz}>, channelCount, messageCount, startNs, endNs, durationSec }`. **Note `reader.statistics.channelMessageCounts` omits zero-message channels — derive `channelCount` from `reader.channelsById.size` (57), not from the statistics count (56).** Expose `readMessages(opts)` passthrough (async generator).
- `workerApi.ts`: typed RPC `{ id, method, params }` ↔ `{ id, ok, result|error }`. Methods (stubs now, filled later): `open(file)`, `summary()`, `frameAt(topic, tNs)`, `scanScalars(topics)`, `decodeImage(topic, tNs)`.
- `bag.worker.ts`: holds a single `BagReader`; implements `open`+`summary`. `File` is structured-cloneable → pass it across.
Deps: P0-T3, P1-T1.
**Accept:** Vitest test opens `test/fixtures/slice_8s.mcap` (read via Node `fs` → `Blob`/`File` shim; `BlobReadable.slice().arrayBuffer()` works) and asserts: `summary().channelCount >= 55`, `messageCount > 0`, `durationSec` within `[3,9]`, and `topics` includes `/lidar/points`,`/imu/data`,`/gps/fix`,`/usv/telemetry`,`/radar/PointCloudDetection`. **Against the real 6.2 GB bag (manual/integration check, not committed): `summary()` returns within ~2 s and reports 57 channels, 322,405 messages, duration ≈ 5268 s — confirming index-only load (no full read).**

**P1-T3 — Schema registry + CDR decode**
Files: `src/bag/schemaRegistry.ts`, `src/bag/decoders.ts`, `src/bag/topics.ts`, `src/bag/types.ts`.
Do:
- `schemaRegistry.ts`: build `Map<schemaId, MessageReader>`. For each schema: **guard** `schema.encoding === "ros2msg"` (else throw a clear "unsupported schema encoding: needs ros2idl libs" error — see bag-reference). `parse(new TextDecoder().decode(schema.data), { ros2: true })` → `new MessageReader(defs)`. Cache; never re-parse per message.
- `decoders.ts`: `decode(channel, data)` → JS object via the cached reader. Plus typed helpers: `decodeNavSatFix`, `decodeImu`, `decodeImuRpy` (Vector3Stamped, **degrees**), `decodeRange`, `decodeTwistStamped`, `decodeJsonString` (parse `std_msgs/String.data` as JSON → telemetry/event/cmd objects), `decodeArs548ObjectList`/`DetectionList`/`Status` (use counter fields `objectlist_numofobjects`/`list_numofdetections`; arrays are FIXED `[50]`/`[800]` — slice to valid N; nested names `objectlist_objects`/`list_detections`).
- `topics.ts`: static catalog mapping each of the 57 topics → `{ category:'nav'|'perc'|'drive'|'sys', card: key|null, color, kind }` per `panel-spec` topic colors + `bag-reference` semantics.
- `types.ts`: `BagSummary`, `Telemetry` (30 keys, bag-reference §4), `EventMsg`, `PointFrame`, `RadarFrame`, `ImuSample`, `GpsSample`.
Deps: P1-T2.
**Accept:** tests decode one of each from the fixture: `/imu/rpy` yields `{roll,pitch,yaw}` in degrees; `/usv/telemetry` JSON parses to an object containing all 30 keys incl `heading`,`bms_v`,`motors_running`,`stamp_ns`; `/radar/ObjectList` decodes and `objectlist_numofobjects` matches the count of non-zero `objectlist_objects[i].u_id` (≤4 valid); `schemaRegistry` constructs a reader for the custom `ars548_messages/msg/DetectionList` with **zero hand-written defs**.

**P1-T4 — Frame seeking (nearest-message-at-time)**
Files: `src/workers/bag.worker.ts` (frameAt), `src/state/frameCache.ts`, `src/bag/BagReader.ts` (helper).
Do: implement `frameAt(topic, tNs)` in the worker = read the **single newest message with logTime ≤ tNs** for `topic`. Strategy: `readMessages({ topics:[topic], endTime:tNs, reverse:true })`, take first yielded, decode, return. (Reverse iteration yields the nearest-preceding message via the index without scanning the chunk fully.) Add a small main-thread LRU `frameCache` keyed by `topic + logTime` so re-seeks within a chunk are instant.
Deps: P1-T3.
**Accept:** test — `frameAt('/imu/data', startNs+4e9)` returns a decoded Imu whose `logTime ≤ t` and is the max such; calling twice hits cache (no second worker round-trip — assert via a call counter). **Integration (real bag): `frameAt('/lidar/points', startNs+200*1e9)` resolves in < 200 ms.**

**P1-T5 — Open-bag UX (picker / drag-drop / persistence)**
Files: `src/app/OpenBagScreen.tsx`, `src/state/bagStore.ts`, `src/bag/readableFromFile.ts` (handle persistence).
Do: landing screen with (a) "Open .mcap" button → `showOpenFilePicker` (Chromium) and (b) drag-drop zone + `<input type=file accept=".mcap">` fallback (universal). On file chosen → `bagStore.status='opening'` → worker `open(file)` + `summary()` → populate `bagStore.summary`, set `clockStore.startNs/durationNs/tNs=startNs`, `status='ready'`. Persist the `FileSystemFileHandle` in IndexedDB via `idb` (key `bagHandle`); on next load offer "Reopen last bag" which calls `handle.requestPermission({mode:'read'})` inside the click handler. Cache invalidation key for any per-bag cache: `${file.name}:${file.size}:${file.lastModified}`.
Deps: P1-T2.
**Accept:** dropping/picking the **real 6.2 GB bag** transitions empty→opening→ready, header file-info chip shows real `name`, `6.2 GB`, `57 topics`, `322,405 messages`, and mission-time/duration shows `T+ 00:00 … 87:48`. Reload → "Reopen last bag" works after the permission re-grant (Chromium). Non-Chromium: drag-drop still opens it (no persistence).

**P1-T6 — Tier-1 live readouts (header + IMU + GNSS numbers)**
Files: `src/app/Header.tsx`, `src/cards/ImuCard.tsx`, `src/cards/GnssCard.tsx`, `src/util/format.ts`, `src/util/geo.ts`, `src/bag/decoders.ts`.
Do: drive the **directly-decodable, no-scan** readouts off `frameAt` at the current `tNs`:
- Header: mission time `T+ {fmtT(tNs-startNs)}`, REC badge, comms chip stub (real comms in P3). File chip from summary.
- IMU card: roll/pitch/yaw from `/imu/rpy` (degrees, direct); artificial-horizon transform from roll/pitch (panel-spec §4.3); accel chart deferred to P3.
- GNSS card: lat/lon/alt from `/gps/fix`; **status handling** — first sample is NO_FIX (status −1, 0/0); show "NO FIX" badge when `status.status < 0`, else "RTK FIX". SOG/COG derived in `geo.ts` from consecutive `/gps/fix` positions (haversine Δ / Δt); heading from `/usv/telemetry.heading`. SOG unit toggle knots/(m/s).
Deps: P1-T4, P0-T2.
**Accept:** with the real bag loaded, scrubbing the playhead updates IMU roll/pitch/yaw and GNSS lat/lon **live**; GNSS shows "NO FIX" at t=0 and updates if/when a later sample has a fix. `geo.ts` unit-tested: two known lat/lon points → expected SOG (m/s) and COG (deg) within tolerance.

**P1-T7 — Footer transport + scrubber (live)**
Files: `src/app/Footer.tsx`, `src/state/clockStore.ts`.
Do: wire transport buttons to `clockStore` (restart/back −5s/play-pause/fwd +5s/speed-cycle) per `panel-spec §6e`. Scrubber: track `onMouseDown` → ratio `(clientX-left)/width` → `seekNs(startNs + ratio*durationNs)` and **pause**; attach `window` mousemove/mouseup for drag-scrub. Fill width + playhead-left = `(tNs-startNs)/durationNs`. Current-time/duration labels `fmtT`.
Deps: P0-T3, P1-T6.
**Accept:** play advances the playhead and live readouts at `speed×`; speed button cycles 1→2→4→8→1; dragging the scrubber to ~40% seeks to ~t=2107s and pauses; back/fwd nudge ±5 s; restart returns to startNs. Markers row empty until P4.

---

### P2 — Hero unified 3D scene (LiDAR + radar)

**P2-T1 — PointCloud2 → typed arrays**
Files: `src/bag/pointcloud.ts`.
Do: parser driven by `PointCloud2` `fields/point_step/width` (DO NOT hardcode; read the message), returning `{ xyz: Float32Array(n*3), attrs: Record<name, Float32Array|Int8Array|...>, count }`. Handle the exact layouts in `bag-reference §3`:
- `/lidar/points` step **22**: x@0,y@4,z@8 f32, intensity@12 f32, t@16 u32, ring@20 u16 (~30k pts).
- `/radar/PointCloudDetection` step **29**: x,y,z,v,r f32, **RCS@20 INT8** (breaks float alignment — read as Int8 at byte 20), azimuth@21 f32, elevation@25 f32.
- `/radar/PointCloudObject` step **20**: x,y,z,vx,vy f32.
- `/camera/depth/points` step **20**: x,y,z f32, rgb@12 (packed f32 color → unpack to 0..1 RGB), range@16 f32.
Read little-endian (`is_bigendian=false`). Use a single `DataView` over the message bytes; loop by `point_step`.
Deps: P1-T3.
**Accept:** test on the fixture's `/lidar/points`: `count` ≈ 30405, `xyz.length === count*3`, finite values, `attrs.intensity.length === count`; on `/radar/PointCloudDetection`: `count` ≈ 30, `attrs.RCS` is Int8Array, `attrs.azimuth` finite. Parser uses message-provided offsets (verified by mutating a synthetic message with shifted offsets in a test).

**P2-T2 — TF tree + scene scaffold**
Files: `src/panels/scene3d/tf.ts`, `src/panels/scene3d/Scene3D.tsx`, `src/panels/scene3d/BoatMarker.tsx`.
Do:
- `tf.ts`: hard-code the **static** tf tree from `bag-reference §6` (11 transforms, base_link root). Function `frameToBase(frameId)` → `THREE.Matrix4` composing translation+quaternion up the chain. Frames we need: `lidar`, `ARS_548`, `oak_camera_optical` → `base_link`. (Dynamic `/tf` optional; static is sufficient for v1 since all sensors are rigid to base_link.)
- `Scene3D.tsx`: `<Canvas camera={{position:[8,8,8]}}>` with `<OrbitControls makeDefault />`, `<Grid infiniteGrid cellSize=1 sectionSize=10 fadeDistance=80 />`, `<GizmoHelper alignment="bottom-right"><GizmoViewport/></GizmoHelper>`, `<BoatMarker/>` at origin (small hull mesh, bow +x), ambient+directional light. ENU-ish: +x forward(East-ish), +z up.
- `BoatMarker.tsx`: simple extruded hull or boxed arrow at origin, cyan, matching the mockup's vessel-marker vibe.
Deps: P0-T2 (mounts inside LidarCard later).
**Accept:** Scene3D renders an empty scene: infinite grid, orientation gizmo, boat marker at origin; orbit/zoom/pan work with mouse. No R3F React-19 errors (confirms fiber 8 pin). `tf.ts` unit-tested: `frameToBase('lidar')` translation ≈ (0.51,0,0.765); `frameToBase('oak_camera_optical')` applies the optical rotation (a +z-forward point maps toward +x in base_link).

**P2-T3 — LiDAR point-cloud layer**
Files: `src/panels/scene3d/PointCloudLayer.tsx`, `src/panels/scene3d/colorBy.ts`.
Do: one `THREE.Points` with `BufferGeometry`; `position` from `pointcloud.ts` xyz transformed by `frameToBase('lidar')` (bake transform into positions, or set `<points matrix>`); `color` Float32Array from `colorBy`. `colorBy.ts`: ramps for **intensity**, **height(z)** (mockup ramp water `#1f8fb0`→`#22d3ee`→`#2dd4bf`→`#34d399`→tall `#fbbf24`), **ring**. `pointsMaterial size≈0.04 vertexColors sizeAttenuation`. On playhead change, fetch frame via worker `frameAt('/lidar/points', tNs)`, transfer the typed arrays back (transferable), and update geometry in place (`needsUpdate`, `setDrawRange` for count changes — over-allocate to max width 30405*1.2). Guard disposal under StrictMode double-mount.
Deps: P2-T1, P2-T2, P1-T4.
**Accept:** with the real bag, the hero scene shows the live ~30k-point lidar cloud at the playhead; switching color-by toggles intensity/height/ring ramps; scrubbing updates the cloud within ~200 ms; no GC stutter when playing (arrays reused, not reallocated per frame).

**P2-T4 — Radar layer (same scene)**
Files: `src/panels/scene3d/RadarLayer.tsx`.
Do: in the SAME `<Canvas>`, add radar **detections** (`/radar/PointCloudDetection`, ~30 pts) as larger markers colored by radial velocity `v` (closing<−1 red, |v|<1 amber, opening>1 green — panel-spec radar convention) and radar **objects** (`/radar/PointCloudObject`, ~4) as boxes/diamonds with a velocity vector line from `(vx,vy)`. Transform by `frameToBase('ARS_548')`. Toggleable layer (lidar / radar-det / radar-obj / depth) via a small in-scene legend + `uiStore`-backed booleans.
Deps: P2-T1, P2-T2, P1-T4.
**Accept:** radar detections + objects appear in the unified scene alongside lidar, correctly offset by the ARS_548 transform (radar at x≈0.6,z≈0.72 rel base_link); color-by-velocity works; toggling layers shows/hides each cloud independently. This satisfies the **"one unified Foxglove-style 3D scene for lidar + radar"** hero requirement.

**P2-T5 — LidarCard host + 3D/2D toggle**
Files: `src/cards/LidarCard.tsx`, `src/cards/RadarCard.tsx`.
Do: `LidarCard` hosts `Scene3D` in 3D mode (per `panel-spec §4.4`), and a 2D top-down BEV (orthographic camera looking −z, range rings, sweep line) in 2D mode, toggled by `uiStore.lidarMode`. Header mode-toggle buttons per spec. `RadarCard` = the separate mockup BEV card (`panel-spec §4.5`) reading `/radar/PointCloudDetection` for the small wedge view (distinct from the hero scene, which is the fused view). Overlays: "{count} returns", "nearest {m}".
Deps: P2-T3, P2-T4.
**Accept:** LiDAR card shows the live 3D fused scene; toggling to 2D shows a top-down BEV of the same lidar cloud with range rings; Radar card shows its own BEV wedge with live detections. Both cards match mockup chrome (violet/amber accents, topic chips, headers).

---

### P3 — Tier-2 scalar scan, IndexedDB cache, light cards, uPlot charts

**P3-T1 — One-time scalar scan (worker) + IndexedDB cache**
Files: `src/workers/bag.worker.ts` (scanScalars), `src/state/bagStore.ts`, `src/bag/decoders.ts`.
Do: worker `scanScalars()` does ONE forward pass over the **scalar/small** topics only — `/usv/telemetry` (JSON → 30 numeric/bool series), `/wifi/*`, `/imu/rpy`, `/imu/data` (gyro+orientation), `/lidar/imu` (real accel — bag-reference §7), `/sonar/range`, `/gps/fix` (lat/lon/alt + derived SOG/COG), `/radar/Status` — building downsampled time-series arrays (columnar `{tNs:Float64Array, <field>:Float64Array}`, ~5629 samples each ≈ trivial memory; do NOT scan point clouds or images). Emit progress events. Cache the result in IndexedDB (`idb`, store `scalarScan`) keyed by `${name}:${size}:${lastModified}`; on open, load from cache if present (instant) else scan.
Deps: P1-T3, P1-T5.
**Accept:** on the **real bag**, first open runs the scan with a visible progress bar and completes in a reasonable time (target < ~60 s for scalar topics only; it skips the 6 GB of clouds/images so it reads a small fraction); second open loads from IndexedDB in < 1 s (assert cache hit). Resulting series have ~5629 points for 1.07 Hz topics; `/usv/telemetry` series include `bms_v`, `om1_rpm`, `heading`, etc.

**P3-T2 — uPlot mini-chart wrapper**
Files: `src/cards/shared/MiniChart.tsx`, import `uplot/dist/uPlot.min.css`.
Do: imperative uPlot wrapper per tech-notes.md §7: create ONCE in `useLayoutEffect`, `setData` on data change, `setSize` via ResizeObserver, **playhead sync** via `u.setCursor({left:u.valToPos(Number(tNs-startNs)/1e9,'x')})` on clock change (narrow the bigint playhead to seconds-relative-to-start only at the cursor edge). Columnar data `[xs, ...series]`. Rolling-window option (right-anchored, last `win` seconds) mirroring `panel-spec §6c` chart ranges.
Deps: P3-T1.
**Accept:** a MiniChart renders a telemetry series (e.g. `bms_v`) from the scan; resizing the card resizes the chart without recreating it; the cursor tracks the global playhead. No per-render `new uPlot`.

**P3-T3 — Drive / Power / Compute / Sonar / IMU-accel cards**
Files: `src/cards/PropulsionCard.tsx`, `PowerCard.tsx`, `ComputeCard.tsx`, `SonarCard.tsx`, `src/cards/ImuCard.tsx` (accel chart), `src/cards/shared/{StatTile,MeterBar}.tsx`.
Do: bind each card's readouts + charts to the scanned series + `frameAt` at `tNs`, following `panel-spec §4.3/4.6/4.7/4.8/4.10` and `bag-reference` field semantics:
- **Propulsion**: rear motors `om1_rpm/om2_rpm` (port/stbd), currents `om1_cur/om2_cur`; targets `target_a/b`, commanded `commanded_a/b`; side thrusters `target_side_left_pwm/right_pwm` (1500–1800, neutral 1500); `mode_a/b` (==1 armed→green); thrust-map SVG; RPM chart from scan.
- **Power**: `bms_v` (DC bus), `bms_c` (current, signed), `temp_c` (controller), `temp_m` (motor); inverter-load placeholder bar; DC-bus-V chart.
- **Compute**: there is no real CPU/GPU telemetry in the bag → drive CAN/IMU/connectivity from telemetry (`can_connected`, `arduino_connected`, `imu_connected`, `imu_age_sec`, `imu_source`) and render the meter rows with available signals; status pills from the boolean flags. (Document that CPU/GPU% are not in the bag — show "n/a" rather than fabricate.)
- **Sonar**: depth = `/sonar/range.range` (single-beam; label "range", not bathymetry per bag-reference); min/max from message; profile chart = rolling range history from scan.
- **IMU accel chart**: use `/lidar/imu` linear_acceleration (real gravity-bearing data) since `/imu/data` accel is all-zero (bag-reference §7); X/Y/Z paths.
Deps: P3-T1, P3-T2, P1-T6.
**Accept:** all five cards show live values that change as the playhead moves; Propulsion shows neutral/idle at t=0 (PWM 1500, motors off, `mode≠1`→amber "not armed") consistent with the idle first sample; Sonar shows ~1.39 m at t=0; Power shows `bms_v`; IMU accel chart shows ~9.8 on Z (from `/lidar/imu`). No fabricated CPU/GPU numbers.

**P3-T4 — Comms card (wifi)**
Files: `src/cards/CommsCard.tsx`, `src/app/Header.tsx` (comms chip live).
Do: bind to `/wifi/{signal_dbm,quality_pct,bitrate_mbps,iface}` from scan + `frameAt`. Bars from `signal_dbm` (panel-spec `barOf` mapping), active uplink = Wi-Fi (no LTE topic in bag → show Wi-Fi only / mark LTE n/a), down/up from `bitrate_mbps`, signal chart from scan. Header comms chip mirrors active bars + RSSI.
Deps: P3-T1, P3-T2.
**Accept:** Comms card + header chip show live Wi-Fi signal/quality/bitrate that vary over the run; bars reflect `signal_dbm`. LTE shown as n/a (honest — not in bag).

---

### P4 — Camera/depth, raw stream, event markers, drag/filter

**P4-T1 — Camera card (JPEG decode in worker)**
Files: `src/cards/CameraCard.tsx`, `src/workers/bag.worker.ts` (decodeImage).
Do: worker `decodeImage(topic, tNs)` = `frameAt` the `CompressedImage`, `createImageBitmap(new Blob([data],{type:'image/jpeg'}))`, transfer the `ImageBitmap` back (`postMessage(bmp,[bmp])`). Card draws it to a canvas (or `CanvasTexture`). Topic selector among `/camera/image_raw/compressed`, `/camera/left|right/image_raw/compressed`, `/camera/view/image/compressed`. Overlays per `panel-spec §4.2` (resolution, fps, DETECT badge). Detection boxes: the bag has no 2D-detection topic → omit boxes or derive from `/camera/view` (annotated stream) by just showing that stream; do NOT fabricate boxes.
Deps: P1-T4.
**Accept:** Camera card shows live JPEG frames from the real bag that update as the playhead moves; switching camera topic switches the stream; `/camera/view` shows the annotated variant. `bmp.close()` called to avoid leaks (no growing memory while playing).

**P4-T2 — Depth cloud layer (optional hero layer)**
Files: `src/panels/scene3d/PointCloudLayer.tsx` (reuse), `src/cards/LidarCard.tsx` (toggle).
Do: add `/camera/depth/points` (~64k pts, rgb-colored) as a fourth toggleable layer in the hero scene, transformed by `frameToBase('oak_camera_optical')`, colored by its packed `rgb`. Off by default (perf).
Deps: P2-T3, P2-T1.
**Accept:** enabling the depth layer renders the RGB depth cloud correctly placed (camera at x≈0.6,z≈0.6, optical rotation applied) in the unified scene; disabling removes it; lidar+radar+depth coexist.

**P4-T3 — Raw message stream card**
Files: `src/cards/RawStreamCard.tsx`, `src/workers/bag.worker.ts` (streamWindow).
Do: worker method returns the **last ~13 messages across all topics with logTime ≤ tNs** (small reverse merge over channels, decode only header/size + a short payload preview — for clouds/images show "N pts"/"JPEG K B", for String show the JSON head). Render the grid `LOG TIME | TOPIC | TYPE | SIZE | PAYLOAD` per `panel-spec §4.11`, topic color from `topics.ts`. `rate` = messages/s near playhead.
Deps: P1-T3, P1-T4.
**Accept:** Raw Stream card lists real recent messages at the playhead with correct topic colors, types, byte sizes, and a sensible payload preview; updates as the playhead moves; full-width row matches mockup.

**P4-T4 — Event markers on scrubber + legend**
Files: `src/app/Footer.tsx`, `src/state/bagStore.ts`, `src/bag/decoders.ts`, `src/workers/bag.worker.ts` (scan `/usv/events`).
Do: during the P3 scan, also collect `/usv/events` (JSON `{stamp_ns, message}`) and `/usv/cmd`. Map each event to a marker `{ tNs, label, color }` using the bag-reference severity heuristic: substring `EMERGENCY|failed|timeout` → red `#f87171`; `WARNING|stale|unavailable|not connected|not sent|ignored` → amber `#fbbf24`; else green `#34d399`. Render markers on the scrubber (absolute left = `(stamp-startNs)/dur`) + the legend row (`panel-spec §5 row2`). Clicking a marker seeks to it.
Deps: P3-T1, P1-T7.
**Accept:** with the real bag, scrubber shows event markers at the right positions colored by severity (e.g. "Arduino connected" green near the start); hovering/clicking a marker seeks to its time; legend lists them.

**P4-T5 — Card drag-reorder + filter chips + show/hide**
Files: `src/app/CardGrid.tsx`, `src/app/Sidebar.tsx`, `src/state/uiStore.ts`.
Do: port `panel-spec §6e` exactly. Cards are `draggable` `<section data-key>`; `dragStart→dragKey`, `dragOver→preventDefault`, `drop→reorder(src,dst index)`, CSS `order:ord[key]`. Sidebar filter chips All/Nav/Perception/Drive/System set `filter`; rows render per `rowVis[k]=(filter==='all'||cat[k]===filter)`; eye toggles `show[k]`; active left-bar when shown. Section headers per `secVis`.
Deps: P0-T3, all card tasks.
**Accept:** dragging a card to a new slot reorders the grid (persists in `uiStore`); filter chips show/hide sidebar rows by category and (per spec) the grid reflects category; eye toggle hides/shows each card; matches mockup behavior. Unit test for `reorder` + `rowVis`/`secVis` derivations.

---

### P5 — Performance, errors, docs

**P5-T1 — Performance pass**
Files: `src/state/frameCache.ts`, `src/panels/scene3d/*`, `src/workers/bag.worker.ts`.
Do: ensure during playback only **changed** frames are re-fetched (debounce frameAt to the cloud rate ~1 Hz; don't refetch the same nearest message). Reuse Float32Array buffers (over-allocate, `setDrawRange`). Transfer all typed arrays/bitmaps (no structured-clone copies of big buffers). Cap hero scene to ONE Points per layer. Add a frame-fetch in-flight guard (drop stale requests when scrubbing fast).
Deps: P2-*, P3-*, P4-*.
**Accept:** playing the **real 6.2 GB bag** at 1× holds a steady frame rate with no unbounded memory growth over 2 min (DevTools heap flat-ish); fast-scrubbing across the full 88 min stays responsive (stale frames dropped, no queue backlog).

**P5-T2 — Error handling & guards**
Files: `src/app/OpenBagScreen.tsx`, `src/bag/BagReader.ts`, `src/bag/schemaRegistry.ts`, `src/app/App.tsx` (ErrorBoundary).
Do: friendly errors for: non-MCAP / unindexed file (no summary), `schema.encoding !== 'ros2msg'` (point to ros2idl libs), permission denied / handle revoked, non-Chromium without drag-drop, empty topic (`/gps/vel` → show "no data" not a crash), decode failure on a single message (skip + log, don't kill the panel). React `ErrorBoundary` around the card grid so one bad card doesn't blank the app.
Deps: P1-T2, P1-T5.
**Accept:** opening a random non-MCAP file shows a clear inline error (no white screen); a card with a missing topic renders an empty state; the app never fully crashes from one decode error.

**P5-T3 — Docs (README + run/test)**
Files: `README.md`.
Do: write run/test/build instructions (mirror §4/§5 below), Chromium requirement note, the fixture-regeneration command, and a short architecture summary pointing at `docs/`. (This is the only new `.md` allowed; do not auto-generate other docs.)
Deps: all.
**Accept:** a fresh dev can `npm i && npm run dev`, open the real bag, and scrub — following only the README.

---

## 4. How to run

```bash
cd mcap-mission-console
npm install          # first time
npm run dev          # Vite dev server -> http://localhost:5173  (use Chrome/Edge/Arc/Brave)
# In the app: click "Open .mcap" (or drag-drop) and select
#   <path/to/your-bag.mcap>
npm run build && npm run preview   # production build + serve
```
Use a **Chromium** browser for the File System Access picker + handle persistence; drag-drop / `<input>` works everywhere but without reload-persistence.

## 5. How to test

```bash
cd mcap-mission-console
npm run test           # vitest run (CI mode)
npm run test -- --ui   # interactive
```
Unit tests live in `test/bag/`, `test/state/` and read `test/fixtures/slice_8s.mcap` via a Node `File`/`Blob` shim. They cover: reader open + summary, schema parse + CDR decode (incl. custom ars548), PointCloud2 layouts, frameAt nearest-message, geo SOG/COG, store reducers (speed cycle, reorder, rowVis/secVis). Integration checks against the **real 6.2 GB bag** are manual (documented in test files as skipped `it.skip` with the assertions to run by hand) since the bag is not committed.

`package.json` scripts to add:
```jsonc
{ "scripts": {
  "dev": "vite", "build": "tsc -b && vite build", "preview": "vite preview",
  "test": "vitest run", "test:watch": "vitest"
}}
```

---

## 6. Definition of Done (maps to the user's asks)

- [ ] **Mockup-faithful UI** — header / sidebar (filter chips + grouped rows + status footer) / flex-wrap draggable card grid / footer transport + scrubber + markers all match `panel-spec.md` (exact hex, Space Grotesk + IBM Plex Sans/Mono, radii, keyframes). `frontend-design` skill used. *(P0-T2, P3, P4-T5)*
- [ ] **Unified Foxglove-style 3D hero** — ONE scene fusing `/lidar/points` + `/radar/PointCloud{Detection,Object}` (+ optional depth), orbit controls, infinite grid, boat marker at origin, toggleable layers, color-by intensity/height/velocity. *(P2, P4-T2)*
- [ ] **Offline / client-only** — no backend, no ROS; deserializes from embedded ros2msg schemas + CDR; distro-agnostic with `ros2msg` guard. *(P1-T2/T3, P5-T2)*
- [ ] **Opens the real 6.2 GB bag** via picker / drag-drop, index-only load (summary in ~2 s, 57 channels / 322,405 msgs shown), never loads whole file. *(P1-T2/T5)*
- [ ] **Scrubs the full ~88 min** — playhead drives every panel live; nearest-message seek < 200 ms; play at 1×/2×/4×/8×; fast-scrub responsive; scalar scan cached in IndexedDB. *(P1-T4/T7, P3-T1, P5-T1)*
- [ ] **All sensors represented honestly** — GNSS, IMU, camera (live JPEG), LiDAR/Radar (hero), sonar (range), propulsion, power, comms (wifi), compute, raw stream, events-as-markers; missing data (`/gps/vel`, CPU/GPU%, LTE, 2D-detections) shown as n/a, never fabricated. *(P1-T6, P3, P4)*
- [ ] `npm run dev` + `npm run test` green; README written. *(P5-T3)*

---

### Cross-cutting rules for every task
1. **Faithful to `panel-spec.md`** for all visuals; **faithful to `bag-reference.md`** for all field meanings, units, frames, and the fixed-size ars548 arrays. Re-read those before a card task.
2. **No fabricated data.** If a mockup value has no bag source (CPU/GPU%, LTE, detection boxes), render "n/a"/empty — do not synthesize. (The mockup's deterministic generators are a *layout* reference only.)
3. **Heavy work in the worker** (open, frameAt, scan, JPEG decode, cloud parse). Main thread = React + three render only. Transfer typed arrays / bitmaps.
4. **React 18 pins are load-bearing** — never `npm update` fiber/drei to 9/10.
5. **Test against the fixture; integration-verify against the real bag** before checking a 6.2 GB / scrub acceptance criterion.
