# mcap-mission-console

A pure client-side, **offline** web app that replays one local rosbag2 **MCAP** recording as a
Foxglove-style mission console: a unified 3D scene (LiDAR + radar + depth) as the hero panel and
mockup-faithful cards for every other sensor (GNSS, IMU, camera, sonar, propulsion, power, comms,
compute, raw message stream), all driven by a single global playback clock with a scrubber and
event markers. It opens the real **6.2 GB** bag through the browser file picker / drag-drop and
seeks lazily through the MCAP summary index — it **never loads the whole file into memory**.

No backend, no ROS install. Every message is deserialized from the schemas embedded in the
file (`ros2msg` text) + standard CDR, so the Humble-recorded bag reads fine from anywhere — it is
distro-agnostic by construction.

## Quick start

```bash
cd mcap-mission-console
npm install            # first time
npm run dev            # Vite dev server → http://localhost:5173   (use Chrome/Edge/Arc/Brave)
# In the app: click "Open .mcap" (or drag-drop) and select
#   <path/to/your-bag.mcap>
```

Production build + serve, and tests:

```bash
npm run build && npm run preview   # tsc -b + vite build, then serve dist/
npm run test                       # vitest run (unit tests against the fixture)
npm run typecheck                  # tsc -b, no emit
```

**Use a Chromium browser** (Chrome / Edge / Arc / Brave) for the File System Access picker and
reload-persistence ("Reopen last bag"). The `<input type=file>` / drag-drop path works in any
browser, just without cross-reload persistence.

## What you can do

- **Open** the 6.2 GB bag: the file-info chip, topic table, duration and scrubber populate from the
  index in ~seconds (Tier-1, no message bodies read).
- **Scrub / play** the full ~88 min at 1×/2×/4×/8×. Every panel is a pure function of the global
  playhead. Light panels read an in-memory decimated scan; heavy panels (3D, camera) seek the
  nearest frame on demand.
- **Fuse** LiDAR + radar (+ optional depth) in one orbitable 3D scene with the boat at the origin,
  toggleable layers and colour-by intensity/height/velocity.
- **Inspect** GNSS, IMU/AHRS, sonar, propulsion, power, comms (Wi-Fi) and a live raw-message
  stream — all bound to real topics. Missing data (`/gps/vel`, CPU/GPU/RAM, LTE, 2D detections) is
  shown as **n/a**, never fabricated.

## How it works (architecture)

```
main thread (React 18)                         web worker
─────────────────────                          ──────────
App shell + zustand stores                     BagReader  (McapIndexedReader, fzstd zstd handler)
  clock {tNs,playing,speed}  ── RPC ─────────▶  Decoder    (embedded ros2msg → MessageReader cache)
  ui   {show,filter,order}                      • open      → Tier-1 summary
  bag  {summary,scan}                           • scanScalars (one pass over light topics → series)
light cards ← in-memory series store            • cloudAt / imageAt / objectsAt / frameAt (seek)
heavy cards ← seek-on-demand frames  ◀── transfer (Float32Array / ImageBitmap, zero-copy)
```

- **Two-tier loading.** `Initialize` reads only the footer/index (instant). A one-pass **Tier-2
  scan** of the light/scalar topics builds decimated columnar series (cached in IndexedDB, keyed
  `name:size:lastModified`). Heavy point clouds / images are never bulk-loaded — they're seeked
  one frame at a time at the playhead, debounced, with a small LRU.
- **The playhead is absolute log-time ns as `bigint`** (the bag epoch exceeds
  `Number.MAX_SAFE_INTEGER`); it's narrowed to relative seconds only at chart/label edges.
- **All heavy I/O + decode runs in one Web Worker**; the main thread only renders. Typed arrays
  and `ImageBitmap`s are transferred, not copied.

See `docs/` for the full contracts:

| Doc | What it governs |
|---|---|
| `docs/implementation-plan.md` | The phased build plan (P0–P5). |
| `docs/design.md` | Architecture, two-tier loading, the unified 3D hero, error handling. |
| `docs/panel-spec.md` | Authoritative UI contract — theme tokens, every card's layout + bindings. |
| `docs/bag-reference.md` | Ground-truth data contract — 57 topics, 18 schemas, PointCloud2 layouts, tf tree, `/usv/telemetry` field meanings. |
| `docs/tech-notes.md` | Library APIs + gotchas (MCAP reader, rosmsg decode, three/R3F, uPlot). |

## Stack (pinned — React 18 line)

Vite 5 + React **18.3.1** + TypeScript · `@mcap/core` 2.2.1 / `@mcap/browser` 1.1.0 ·
`@foxglove/rosmsg` 5 + `@foxglove/rosmsg2-serialization` 3 · `three` 0.184 +
`@react-three/fiber` **8** + `@react-three/drei` **9** (React-18 line — do **not** bump fiber/drei
to 9/10, which require React 19) · `uplot` · `zustand` · `idb` · **`fzstd`** for zstd decompression.

> **Decompression note.** The bag's chunks are zstd. Rather than `@mcap/support`'s
> `loadDecompressHandlers()` — which statically pulls the bz2/lz4 **emscripten** wasm (an
> unresolvable wasm `env` import in the Vite worker bundle, and Node `Buffer`s in the browser) — we
> register a **zstd-only handler backed by `fzstd`** (pure JS, identical in Node + browser). The one
> tiny "none"-compressed chunk is handled by `@mcap/core` directly.

## Tests

```bash
npm run test
```

The store / util / marker / tf tests run standalone. The data-layer tests read
`test/fixtures/slice_8s.mcap` — a ~50 s slice of a real bag — and **that fixture is not committed**
(it contains real camera frames + GPS + telemetry). Generate it once before running those tests:
see `test/fixtures/README.md` for the one-line `mcap filter` command (you supply your own `.mcap`).

The fixture-backed tests cover the reader + summary, schema parse + CDR decode (incl. the custom
`ars548_messages/*`), PointCloud2 layouts (incl. the misaligned radar-detection INT8 RCS),
`frameAt` nearest-message, SOG/COG derivation, the static-tf composition, and the store reducers.
Integration checks against the full multi-GB bag are manual.
