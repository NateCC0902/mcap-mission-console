# Test fixture — `slice_8s.mcap`

A ~50 s indexed, zstd-compressed slice of the real 6.2 GB bag, used by the unit tests so
they never touch the full file. The canonical name is kept as `slice_8s.mcap` (per the
implementation plan) even though the window was widened to ~50 s — see why below.

## Exact command used

```bash
START=1781595569812841300                 # real bag start ns (bag-reference.md §1)
END=$((START + 50000000000))              # +50 s window
/opt/homebrew/bin/mcap filter \           # mcap CLI v0.0.62 (no `cut` subcommand → use `filter`)
  <path/to/your-bag.mcap> \
  -o test/fixtures/slice_8s.mcap \
  --start "$START" --end "$END" \
  --last-per-channel-topic-regex '.*' \   # retain the latest pre-start msg of low-rate topics
  --include-metadata \
  --output-compression zstd               # mirror the real bag's zstd chunks
```

## Why 50 s instead of 8 s

An 8 s window from the bag start yields only 51 channels and **12 MB**, but it misses
`/wifi/*` (started ~10 s in) and `/usv/events` (first event ~31 s in). Those are needed to
make the Tier-2 scalar-scan, comms-card, and event-marker tests *real* rather than stubbed.
The 50 s window captures them while staying git-friendly:

- **3207 messages · 56 channels · ~50.0 s · 76 MB** (< 100 MB GitHub limit).
- Only `/gps/vel` is absent — it is **legitimately empty** (0 messages in the source).
- All **18 schemas** are embedded (incl. the custom `ars548_messages/*` with nested
  `Detection`/`Object` defs), so the decoder exercises the real `ros2msg` text.
- Contains `/tf_static` (11), `/lidar/points`, `/camera/depth/points`, the radar clouds +
  ObjectList/DetectionList/Status, `/usv/telemetry`, `/usv/events`, and `/wifi/*`.

## Regenerate

Run the command above (needs the real bag at the path in bag-reference.md §1 and the
Homebrew `mcap` CLI). Verify with `mcap info test/fixtures/slice_8s.mcap`.
