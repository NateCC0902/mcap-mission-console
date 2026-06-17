# Bag Reference — The Data Contract

Authoritative reference for the recorded ROS 2 bag the data panel reads. Everything here is **probe-verified** against the file (summary index + one decoded sample per topic; no full scan) on 2026-06-17, with field semantics confirmed against the `ncku_usv` source repo. When the app and this doc disagree, this doc wins — re-probe the bag before changing it.

---

## 1. Bag Identity

| Property | Value |
|---|---|
| Path | `<path/to/your-bag-dir>/` |
| Data file | `run_20260616-153915_0.mcap` |
| Metadata | `metadata.yaml` present |
| Storage | **MCAP** |
| Serialization | **CDR** (OMG DDS-RTPS) |
| Compression | **zstd** (3016/3017 chunks zstd; 14.01 GiB uncompressed → 6.19 GiB on disk, 55.83%) |
| File size | **6.2 GB** |
| `message_count` | **322,405** |
| `schema_count` | **18** (ids 1–18, contiguous; see §3) |
| `channel_count` | **57** (57 topics — see note below) |
| `start` (ns) | `1781595569812841300` |
| `end` (ns) | `1781600837845906195` |
| Duration | **5268.033 s (~87.8 min)** |

All channel message encodings are `cdr`. All schemas are embedded as `ros2msg` text (see §3).

> **There are 57 channels/topics, not 56.** `mcap info` lists 57 channel records (ids 1–57) and `metadata.yaml` has 57 distinct `name:` entries; the §2 table below has 57 rows. (`mcap info`'s trailing `channels: 56` summary line is the Statistics-record count, which drops the single zero-message channel `/gps/vel` — it is misleading. The channel records are authoritative: 57.)

> **Compression is zstd — `decompressHandlers` are REQUIRED, not optional.** 3016 of 3017 chunks are zstd-compressed (only one tiny chunk is stored uncompressed). The reader MUST be initialized with `decompressHandlers: await loadDecompressHandlers()` from `@mcap/support` (lazy-loads the zstd/lz4 wasm); passing empty `{}` handlers would fail to decode every zstd chunk and the app could not read any message body. (`metadata.yaml`'s `compression_format: ""` is misleading — it does not reflect the MCAP chunk records, which are zstd.)

---

## 2. Full Topic Table

Hz = count / 5268.0. **Usage class** drives how the app treats each topic:

- **light-scalar** — a single number/bool/short string per message; cheap to fully scan up front for charts and the scalar timeline.
- **heavy-frame** — large payload (image / point cloud / big struct); decode lazily on demand at the playhead only.
- **event** — sparse or string/JSON status; parse on demand, may seed timeline markers.
- **empty** — channel exists, zero messages. Do not subscribe; derive instead.

| Topic | Type | Count | ~Hz | Usage class |
|---|---|---|---|---|
| `/camera/camera_info` | sensor_msgs/CameraInfo | 5629 | 1.069 | heavy-frame (intrinsics; small but frame-paired) |
| `/camera/depth/camera_info` | sensor_msgs/CameraInfo | 5629 | 1.069 | heavy-frame |
| `/camera/depth/image_raw` | sensor_msgs/Image | 5629 | 1.069 | heavy-frame |
| `/camera/depth/points` | sensor_msgs/PointCloud2 | 5629 | 1.069 | heavy-frame |
| `/camera/image_raw/compressed` | sensor_msgs/CompressedImage | 5629 | 1.069 | heavy-frame |
| `/camera/left/camera_info` | sensor_msgs/CameraInfo | 5629 | 1.069 | heavy-frame |
| `/camera/left/image_raw/compressed` | sensor_msgs/CompressedImage | 5629 | 1.069 | heavy-frame |
| `/camera/right/camera_info` | sensor_msgs/CameraInfo | 5629 | 1.069 | heavy-frame |
| `/camera/right/image_raw/compressed` | sensor_msgs/CompressedImage | 5629 | 1.069 | heavy-frame |
| `/camera/view/image/compressed` | sensor_msgs/CompressedImage | 5629 | 1.069 | heavy-frame (annotated view) |
| `/gps/fix` | sensor_msgs/NavSatFix | 5629 | 1.069 | light-scalar (lat/lon/alt/status) |
| `/gps/vel` | geometry_msgs/TwistStamped | **0** | **0.000** | **empty** — derive SOG/COG (§7) |
| `/imu/data` | sensor_msgs/Imu | 5629 | 1.069 | light-scalar (orientation + gyro; accel zeroed) |
| `/imu/rpy` | geometry_msgs/Vector3Stamped | 5629 | 1.069 | light-scalar (roll/pitch/yaw in **degrees**) |
| `/lidar/imu` | sensor_msgs/Imu | 5629 | 1.069 | light-scalar (real accel w/ gravity) |
| `/lidar/points` | sensor_msgs/PointCloud2 | 5629 | 1.069 | heavy-frame |
| `/radar/DetectionList` | ars548_messages/DetectionList | 5629 | 1.069 | heavy-frame (Detection[800], 30 valid) |
| `/radar/DirectionVelocity` | geometry_msgs/PoseArray | 5629 | 1.069 | heavy-frame (per-object vel vectors) |
| `/radar/ObjectList` | ars548_messages/ObjectList | 5629 | 1.069 | heavy-frame (Object[50], 4 valid) |
| `/radar/PointCloudDetection` | sensor_msgs/PointCloud2 | 5629 | 1.069 | heavy-frame |
| `/radar/PointCloudObject` | sensor_msgs/PointCloud2 | 5629 | 1.069 | heavy-frame |
| `/radar/Status` | ars548_messages/Status | 5629 | 1.069 | light-scalar (flat status struct) |
| `/sonar/range` | sensor_msgs/Range | 5629 | 1.069 | light-scalar (single-beam range) |
| `/tf` | tf2_msgs/TFMessage | 18505 | 3.513 | event (dynamic frames, ~3.5 Hz) |
| `/tf_static` | tf2_msgs/TFMessage | 11 | 0.002 | event (static frame tree; §6) |
| `/usv/cmd` | std_msgs/String | 5629 | 1.069 | event (JSON command echo) |
| `/usv/events` | std_msgs/String | 5592 | 1.062 | event (JSON log line → markers) |
| `/usv/telemetry` | std_msgs/String | 5629 | 1.069 | event (**JSON superset; primary**, §4) |
| `/usv/telemetry/arduino_connected` | std_msgs/Bool | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/bms_c` | std_msgs/Float64 | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/bms_v` | std_msgs/Float64 | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/can_connected` | std_msgs/Bool | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/commanded_a` | std_msgs/Float64 | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/commanded_b` | std_msgs/Float64 | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/heading` | std_msgs/Float64 | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/heading_locked` | std_msgs/Bool | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/imu_age_sec` | std_msgs/Float64 | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/imu_connected` | std_msgs/Bool | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/imu_serial_connected` | std_msgs/Bool | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/lock_target` | std_msgs/Float64 | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/mode_a` | std_msgs/Float64 | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/mode_b` | std_msgs/Float64 | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/motors_running` | std_msgs/Bool | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/om1_cur` | std_msgs/Float64 | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/om1_rpm` | std_msgs/Float64 | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/om2_cur` | std_msgs/Float64 | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/om2_rpm` | std_msgs/Float64 | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/target_a` | std_msgs/Float64 | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/target_b` | std_msgs/Float64 | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/target_side_left_pwm` | std_msgs/Float64 | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/target_side_right_pwm` | std_msgs/Float64 | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/temp_c` | std_msgs/Float64 | 5629 | 1.069 | light-scalar |
| `/usv/telemetry/temp_m` | std_msgs/Float64 | 5629 | 1.069 | light-scalar |
| `/wifi/bitrate_mbps` | std_msgs/Float32 | 5619 | 1.067 | light-scalar |
| `/wifi/iface` | std_msgs/String | 5619 | 1.067 | event (interface name string) |
| `/wifi/quality_pct` | std_msgs/Float32 | 5619 | 1.067 | light-scalar |
| `/wifi/signal_dbm` | std_msgs/Float32 | 5619 | 1.067 | light-scalar |

### Telemetry mirror topics — do NOT rely on them as the source of truth
The `/usv/telemetry/*` per-field Float64/Bool topics are a **partial** mirror of the `/usv/telemetry` JSON. The JSON String carries **more keys** than there are mirror topics — JSON-only keys include `target_side_port_pwm`, `target_side_starboard_pwm`, `last_arduino_command`, `imu_source`, `stamp_ns`. The mirrors add nothing the JSON lacks.

**Prefer parsing the single `/usv/telemetry` String** (§4) — it is the superset. The mirror scalars exist for convenience/`ros2 topic echo` and are fine as a fast pre-scan input, but every key is also in the JSON.

---

## 3. Embedded Schemas & The Distro-Agnostic Guarantee

All **18** schemas are embedded in the file as `ros2msg` **text** (ids 1–18, contiguous — no gap). Crucially, the custom `ars548_messages` types (`Status`, `DetectionList`, `ObjectList`) are embedded **with their nested `Detection` / `Object` sub-message definitions concatenated** (the `==== MSG: pkg/Type` multi-type format). The parser resolves every referenced type from the embedded text alone.

| id | name | data_len |
|---|---|---|
| 1 | tf2_msgs/msg/TFMessage | 2673 |
| 2 | sensor_msgs/msg/CompressedImage | 1679 |
| 3 | sensor_msgs/msg/CameraInfo | 8295 |
| 4 | sensor_msgs/msg/Image | 2391 |
| 5 | sensor_msgs/msg/PointCloud2 | 2598 |
| 6 | sensor_msgs/msg/Imu | 2755 |
| 7 | geometry_msgs/msg/Vector3Stamped | 1601 |
| 8 | sensor_msgs/msg/NavSatFix | 3428 |
| 9 | geometry_msgs/msg/TwistStamped | 1631 |
| 10 | sensor_msgs/msg/Range | 2961 |
| 11 | ars548_messages/msg/Status | 1958 |
| 12 | ars548_messages/msg/DetectionList | 3527 |
| 13 | ars548_messages/msg/ObjectList | 5118 |
| 14 | geometry_msgs/msg/PoseArray | 1694 |
| 15 | std_msgs/msg/String | 263 |
| 16 | std_msgs/msg/Float64 | 264 |
| 17 | std_msgs/msg/Bool | 261 |
| 18 | std_msgs/msg/Float32 | 264 |

### Implication: the reader needs NO ROS install and is distro-agnostic
The decode path depends only on data inside the file plus two frozen external standards:

1. **Schemas travel inside the file.** `@foxglove/rosmsg`'s `parse(text, {ros2:true})` is a pure text parser with **no built-in type registry** — it never looks anything up on disk. So `ars548_messages` resolves exactly like `std_msgs`, with zero ROS environment. (This is why the bag, recorded on the Jetson's ROS 2 Humble, probes fine from macOS/Jazzy.)
2. **Serialization is standard CDR.** Every ROS 2 distro emits byte-identical CDR for the same field layout; `@foxglove/cdr` (via `rosmsg2-serialization`) reads it. The 4-byte encapsulation header (`[0x00,0x01,0x00,0x00]` = CDR little-endian) is part of the CDR payload and is what `MessageReader.readMessage(message.data)` expects — pass `message.data` directly, no slicing.
3. **The only distro-variable thing is the `.msg` field layout — and that is captured in the embedded schema (point 1).** There is no version coupling between reader and distro.

**One cheap guard:** assert `schema.encoding === "ros2msg"` and surface a clear error otherwise. A bag recorded with `ros2idl` encoding would need `@foxglove/omgidl-*` instead — not the case here (standard `ros2 bag record`), but the guard is one line.

---

## 4. PointCloud2 Layouts & Parsing

All four clouds are little-endian (`is_bigendian = false`), every field `count = 1`. To unpack: for each point `p` in `[0, width)`, read fields at `base = p * point_step + offset` from the `data` `Uint8Array` via a `DataView` (use `getFloat32(base, /*littleEndian=*/true)` etc.). Build a `Float32Array(width * 3)` for XYZ; build a second `Float32Array` for color/intensity as noted per cloud. These feed one `THREE.Points` (`position` attribute = XYZ, `color` attribute = per-vertex RGB 0..1).

### `/lidar/points` — frame `lidar`
`height=1, width=30405, point_step=22, row_step=668910, is_dense=true`

| name | offset | datatype |
|---|---|---|
| x | 0 | FLOAT32 |
| y | 4 | FLOAT32 |
| z | 8 | FLOAT32 |
| intensity | 12 | FLOAT32 |
| t | 16 | UINT32 |
| ring | 20 | UINT16 |

Parse: XYZ from offsets 0/4/8. Color-by-intensity (offset 12) or by height (z) → map to a ramp into the `color` Float32Array. `t` (UINT32, ns within scan) and `ring` (UINT16, 0–31 for OS-0-32) are optional. **point_step is 22, not a multiple of 4** — do not assume 4-byte alignment; index strictly by offset.

### `/radar/PointCloudDetection` — frame `ARS_548`
`height=1, width=30, point_step=29, row_step=870, is_dense=false`

| name | offset | datatype |
|---|---|---|
| x | 0 | FLOAT32 |
| y | 4 | FLOAT32 |
| z | 8 | FLOAT32 |
| v | 12 | FLOAT32 (radial velocity) |
| r | 16 | FLOAT32 (range) |
| RCS | 20 | **INT8** |
| azimuth | 21 | FLOAT32 |
| elevation | 25 | FLOAT32 |

Parse: XYZ from 0/4/8. **Watch the alignment trap:** `RCS` is a single signed byte at offset 20 (`getInt8`), which pushes `azimuth`/`elevation` to odd offsets 21/25 — read them with explicit `getFloat32(base+21,true)` / `getFloat32(base+25,true)`, never via a typed-array stride. Color-by `v` (closing velocity) or `RCS`.

### `/radar/PointCloudObject` — frame `ARS_548`
`height=1, width=4, point_step=20, row_step=80, is_dense=false`

| name | offset | datatype |
|---|---|---|
| x | 0 | FLOAT32 |
| y | 4 | FLOAT32 |
| z | 8 | FLOAT32 |
| vx | 12 | FLOAT32 |
| vy | 16 | FLOAT32 |

Parse: XYZ from 0/4/8; `(vx, vy)` is the object velocity vector (for arrows). Only 4 points — these are the tracked objects (matches `ObjectList` valid count, §5).

### `/camera/depth/points` — frame `oak_camera_optical`
`height=1, width=64000, point_step=20, row_step=1280000, is_dense=true`

| name | offset | datatype |
|---|---|---|
| x | 0 | FLOAT32 |
| y | 4 | FLOAT32 |
| z | 8 | FLOAT32 |
| rgb | 12 | FLOAT32 (packed color) |
| range | 16 | FLOAT32 |

Parse: XYZ from 0/4/8. `rgb` at offset 12 is a **packed color** float — reinterpret its 4 bytes as `0x00RRGGBB` (read the float's bit pattern, then mask: `R=(bits>>16)&0xff`, `G=(bits>>8)&0xff`, `B=bits&0xff`, divide by 255 for the `color` attribute). `range` (offset 16) is per-point depth. 64000 points — this is the densest cloud after lidar; budget accordingly.

---

## 5. ars548 Radar Messages — Fields the UI Uses

> **Critical structural fact:** the nested arrays are **fixed-size** ROS arrays, **not** dynamic. `ObjectList.objectlist_objects` is `Object[50]` and `DetectionList.list_detections` is `Detection[800]` — **every message always carries the full 50 / 800 entries.** The number of *valid* entries is in a counter field; only the first N are populated:
> - `ObjectList.objectlist_numofobjects` → **4 valid** (matches `PointCloudObject` width=4)
> - `DetectionList.list_numofdetections` → **30 valid** (matches `PointCloudDetection` width=30)
>
> **Always slice to the counter** — iterate `[0, numofobjects)` / `[0, numofdetections)`, never the full array. The correct nested field names are **`objectlist_objects`** and **`list_detections`** (earlier `objects`/`detections` names were wrong).

The `/radar/PointCloud*` clouds are pre-extracted XYZ views of these; the message lists carry the rich per-track attributes the clouds don't.

### ObjectList → `ars548_messages/ObjectList`
Top-level: `header, crc, length, sqc, dataid, timestamp_nanoseconds, timestamp_seconds, timestamp_syncstatus, eventdataqualifier, extendedqualifier, objectlist_numofobjects, objectlist_objects[50]`.

Per-`Object` fields the UI cares about (full set is large — position/existence/dynamics/shape/classification groups):
- **id / age:** `u_id`, `u_age`
- **position:** `u_position_x`, `u_position_y`, `u_position_z`, `u_position_orientation` (+ `_std` and covariance variants)
- **velocity:** `f_dynamics_absvel_x/y`, `f_dynamics_relvel_x/y` (+ accel groups)
- **existence:** `u_existence_probability` (0–100)
- **classification (0–100 each):** `u_classification_{car,truck,motorcycle,bicycle,pedestrian,animal,hazard,unknown,overdrivable,underdrivable}` — pick the max for a label
- **movement:** `u_statusmovement`
- **shape:** `u_shape_length_edge_mean`, `u_shape_width_edge_mean`

Sample `object[0]` (of 4 valid): `u_id=15901, u_age=60000, u_position_x=5.607, u_position_y=2.208, u_position_z=0.854, u_position_orientation=0.304, f_dynamics_absvel_x=-0.056, f_dynamics_absvel_y=0.0018, u_existence_probability=100.0, u_classification_hazard=100 (others 0), u_statusmovement=1, u_shape_length_edge_mean=0.814, u_shape_width_edge_mean=0.339`. This position matches `/radar/DirectionVelocity` pose[0] → **DirectionVelocity is derived from ObjectList object positions/velocities** (it is a `geometry_msgs/PoseArray` of per-object velocity vectors).

### DetectionList → `ars548_messages/DetectionList`
Top-level: `header, crc, length, sqc, dataid, timestamp_nanoseconds, timestamp_seconds, timestamp_syncstatus, eventdataqualifier, extendedqualifier, origin_invalidflags, origin_{xpos,xstd,ypos,ystd,zpos,zstd,roll,rollstd,pitch,pitchstd,yaw,yawstd}, list_invalidflags, list_detections[800], list_radveldomain_{min,max}, list_numofdetections, aln_{azimuthcorrection,elevationcorrection,status}`.

Per-`Detection` fields: `f_azimuthangle, f_azimuthanglestd, u_invalidflags, f_elevationangle, f_elevationanglestd, f_range, f_rangestd, f_rangerate, f_rangeratestd, s_rcs, u_measurementid, u_positivepredictivevalue, u_classification, u_multitargetprobabilitym, u_objectid, u_ambiguityflag, u_sortindex`.

Sample `detection[0]` (of 30 valid): `f_range=3.333, f_rangerate=-0.0046, f_azimuthangle=-0.0394, f_elevationangle=0.0828, s_rcs=-6, u_measurementid=2, u_objectid=768, u_positivepredictivevalue=75`.

### Status → `ars548_messages/Status` (flat struct — sample values)
`timestamp_{nanoseconds=905271468, seconds=2155, syncstatus=2}, swversion_{major=5, minor=72, patch=20}, longitudinal=0, lateral=0, vertical=0.61, yaw=0, pitch=0, plugorientation=0, length=4.373, width=1.824, height=1.5, wheelbase=2.67, maximumdistance=301, frequencyslot=1, cycletime=50, timeslot=10, hcc=1, powersave_standstill=0, sensoripaddress_0=168624497, sensoripaddress_1=2852025457, configurationcounter=0, status_radarstatus=1, status_blockagestatus=36, status_voltagestatus=0, status_temperaturestatus=0, status_{longitudinalvelocity,longitudinalacceleration,lateralacceleration,yawrate,steeringangle,drivingdirection,characteristicspeed}=1`.

UI use: SW version `5.72.20`; `status_radarstatus`, `status_blockagestatus`, `status_voltagestatus`, `status_temperaturestatus` are health indicators. Mount `vertical=0.61 m` corroborates the `ARS_548` TF z≈0.72 (§6).

---

## 6. TF — Static Frame Tree

`/tf_static` carries **1 transform per message × 11 messages = 11 unique (parent, child) pairs**. Translation `(x,y,z)` in meters; rotation quaternion `(x,y,z,w)`. These are coarse RViz-only mounts (not calibrated extrinsics), from `sensor_tf.launch.py`.

| parent | child | translation (x,y,z) | rotation (x,y,z,w) | note |
|---|---|---|---|---|
| base_link | gps | (0.255, 0.0, 0.6) | (0, 0, 0, 1) | |
| base_link | lidar | (0.51, 0.0, 0.765) | (0, 0, 0, 1) | |
| base_link | sonar | (0.0, 0.0, -0.2) | (0, 0.7071068, 0, 0.7071068) | pitched 90° down (downward beam) |
| base_link | oak_camera | (0.6, 0.0, 0.6) | (0, 0, 0, 1) | |
| base_link | imu | (-0.72, 0.0, 0.3) | (0, 0, 0, 1) | |
| base_link | ARS_548 | (0.6, 0.0, 0.72) | (0, 0, 0, 1) | radar; cloud frame_ids use this exact name |
| oak_camera | oak_camera_left | (0.0, 0.03761, 0.0) | (0, 0, 0, 1) | |
| oak_camera | oak_camera_right | (0.0, -0.03755, 0.0) | (0, 0, 0, 1) | |
| oak_camera | oak_camera_optical | (0,0,0) | (-0.5, 0.5, -0.5, 0.5) | optical (REP-103) rotation |
| oak_camera_left | oak_camera_left_optical | (0,0,0) | (-0.5, 0.5, -0.5, 0.5) | |
| oak_camera_right | oak_camera_right_optical | (0,0,0) | (-0.5, 0.5, -0.5, 0.5) | |

**Frame tree** (root `base_link`):
```
base_link ─┬─ gps
           ├─ lidar
           ├─ sonar          (90° pitch-down)
           ├─ imu
           ├─ ARS_548        (radar; cloud frames use this exact name)
           └─ oak_camera ─┬─ oak_camera_optical            (depth/points frame)
                          ├─ oak_camera_left  ─ oak_camera_left_optical
                          └─ oak_camera_right ─ oak_camera_right_optical
```

### Recommended common base frame for the 3D scene: `base_link`
Place every cloud into one scene by chaining through these static transforms to `base_link`:
- `/lidar/points` → frame `lidar` → `base_link`
- `/radar/PointCloud{Detection,Object}` → frame `ARS_548` → `base_link`
- `/camera/depth/points` → frame `oak_camera_optical` → `oak_camera` → `base_link`

`/tf` (dynamic, ~3.5 Hz) supplies the moving frames (e.g. `world → base_link` added by `usv_model.launch.py`) layered on top of this static tree. For a vessel-centric view, render in `base_link` and ignore `/tf`; for a world-fixed view, apply the `/tf` `world → base_link` at the playhead. Note `oak_camera_optical` itself is emitted by the depth pipeline and present as a frame_id, consistent with the static chain above.

---

## 7. Sensor Samples & SOG/COG Derivation

### `/gps/fix` (NavSatFix) — frame `gps`
First sample: `lat=0.0, lon=0.0, alt=0.0, status.status=-1 (NO_FIX), status.service=15, position_covariance[0]=62487.5, position_covariance_type=1 (APPROXIMATED)`.

⚠️ **The first sample has NO FIX** (status `-1`, lat/lon `0/0`). The driver only emits a fix from a valid NMEA GGA; this run likely started indoors. **Verify a mid-bag sample before trusting position** — GPS may acquire later (or never, if the whole run was indoor). Guard against `(0,0)` and `status < 0` everywhere.

### `/gps/vel` is EMPTY — derive velocity
`/gps/vel` (geometry_msgs/TwistStamped) channel exists but **message_count = 0** (the driver only publishes it from a valid NMEA RMC, absent here). **Derive SOG/COG yourself:**
- **SOG (speed over ground):** finite-difference consecutive valid `/gps/fix` positions — convert lat/lon deltas to meters (`dN = dlat·111320`, `dE = dlon·111320·cos(lat)`), divide by Δt. Convert to knots with `×1.94384` if needed.
- **COG (course over ground):** `atan2(dE, dN)` from the same deltas.
- **Heading:** use `/usv/telemetry.heading` (degrees, IMU-derived) or `/imu/rpy.yaw` (degrees). Note heading ≠ COG when the boat crabs; per `navigation.py` on-water heading should ultimately come from COG (flagged there as the top correctness risk).
- Only use fixes where `status >= 0` and lat/lon ≠ 0.

### `/sonar/range` (Range) — frame `sonar`
`radiation_type=0 (ULTRASOUND), field_of_view=0.436 rad (~25°), min_range=0.3 m, max_range=100.0 m, range=1.386 m`. **Single-beam echosounder (altimeter), not bathymetry** — one scalar depth/range per message.

### `/imu/rpy` (Vector3Stamped, **degrees**) — frame `base_link`
`roll=0.133, pitch=0.553, yaw=38.392`. **All three are degrees.** (Sample yaw ~38° here vs telemetry `heading` 321° at a different timestamp — both in degrees, just different instants.)

### `/imu/data` (Imu) — frame `imu`
`orientation(xyzw)=(-0.00049, -0.00494, -0.3288, 0.9444), angular_velocity=(0.00038, 0.00728, 0.00069), linear_acceleration=(0,0,0), orientation_covariance[0]=0.01`. ⚠️ **`linear_acceleration` is all-zero on `/imu/data`** (orientation + gyro only). For real acceleration use `/lidar/imu`.

### `/lidar/imu` (Imu, Ouster built-in) — frame `lidar`
`orientation(xyzw)=(0,0,0,1) [unset], angular_velocity=(0.00399, 0.00466, -0.01145), linear_acceleration=(-1.013, 0.205, 9.879) [gravity present], orientation_covariance[0]=-1 [orientation not provided]`. **This one has real accelerometer data** (gravity ≈9.88 on z). Use it for the acceleration chart; do not read orientation from it.

---

## 8. `/usv/telemetry` JSON — Primary Telemetry (30 keys)

`std_msgs/String` whose `.data` is a JSON object. **This is the superset — parse this, not the mirror topics.** Produced by `USVHardware.get_telemetry()` in `usv_hardware.py`. The boat is differential-rear-drive (two outboard motors) + two bow side-thrusters.

Sample (first message — an idle/disarmed boat: motors off, CAN+Arduino disconnected, PWM at 1500 neutral, only IMU live):
```json
{
  "om1_rpm": 0, "om1_cur": 0.0, "om2_rpm": 0, "om2_cur": 0.0,
  "mode_a": 0, "mode_b": 0, "temp_c": 0, "temp_m": 0,
  "bms_v": 0.0, "bms_c": 0.0, "heading": 321.60779354330344,
  "target_a": 0, "target_b": 0, "commanded_a": 0, "commanded_b": 0,
  "target_side_left_pwm": 1500, "target_side_right_pwm": 1500,
  "target_side_port_pwm": 1500, "target_side_starboard_pwm": 1500,
  "last_arduino_command": "", "can_connected": false, "arduino_connected": false,
  "imu_connected": true, "imu_serial_connected": false, "imu_source": "topic",
  "imu_age_sec": 0.000669062999804737, "motors_running": false,
  "heading_locked": false, "lock_target": 0.0, "stamp_ns": 1781595570005210552
}
```

### Key meanings & units

**Drive — rear motors** (OM1 = port, OM2 = starboard; same two physical motors under A/port/OM1 and B/stbd/OM2 names):
| Key | Unit | Meaning |
|---|---|---|
| `om1_rpm` / `om1_cur` | RPM / A | **Port rear motor** measured RPM & current (current = signed16 × 0.1 A). |
| `om2_rpm` / `om2_cur` | RPM / A | **Starboard rear motor** measured RPM & current. |
| `mode_a` / `mode_b` | enum | Controller mode feedback for OM1/OM2. **`1` = CAN operation mode active (armed under CAN speed control); anything else = not armed.** Dashboard: `==1` green, else amber "not armed". |
| `target_a` / `target_b` | RPM | **Commanded setpoint** for port/stbd — what operator/autonomy asked for. |
| `commanded_a` / `commanded_b` | RPM | **Ramp-limited** value actually sent this cycle (slewed toward target at ~2500 RPM/s). Diverges from `target_*` during ramps. Pipeline: `target_*` (request) → `commanded_*` (ramped) → `om*_rpm` (measured). |

**Drive — bow side-thrusters** (~90° to rear pair, lateral/heading trim; push-only):
| Key | Unit | Meaning |
|---|---|---|
| `target_side_left_pwm` / `target_side_right_pwm` | µs | Side-thruster PWM setpoints. **Range 1500–1800, neutral = 1500, push-only (no reverse).** During heading-lock these mirror the live PID correction. |
| `target_side_port_pwm` / `target_side_starboard_pwm` | µs | **Exact aliases** of left/right (port≙left, stbd≙right). Pick one pair for the panel. |
| `last_arduino_command` | string | Last raw serial string to the Arduino thruster board. Thrust: `"T,<right_pwm>,<3000−left_pwm>"` (right channel sent as `3000−left`, a deliberate inversion); mechanism: `"C,1"`/`"C,0"`/`"C,2"` = deploy/stop/retract. Useful as a raw echo line. |

**Heading & lock:**
| Key | Unit | Meaning |
|---|---|---|
| `heading` | deg (0–360) | Current vehicle yaw from IMU quaternion (`/imu/data`) or serial-IMU fallback. |
| `heading_locked` | bool | Heading-lock engaged. When true, **all manual drive/steer/side/mechanism commands are rejected** at the hardware layer (only stop/e-stop work). Auto-releases if IMU heading goes stale (>1 s). |
| `lock_target` | deg | IMU yaw captured as the hold target when lock engaged. Meaningless unless `heading_locked` is true. |

**Power / health:**
| Key | Unit | Meaning |
|---|---|---|
| `bms_v` | V | Battery pack bus voltage (BMS CAN `0x18F810F4`, 0.1 V/bit). Main pack-health gauge. |
| `bms_c` | A | Battery pack bus current (0.1 A/bit with **−1000 A offset**; ~0 at rest, negative on charge). |
| `temp_c` | °C | **Controller/inverter** temperature ("c" = controller). |
| `temp_m` | °C | **Motor** temperature ("m" = motor). Both raw byte °C. |

**IMU / connectivity health:**
| Key | Unit | Meaning |
|---|---|---|
| `imu_age_sec` | s | Seconds since last IMU heading update (`null` if never). **Freshness gauge:** <1 s healthy; >1 s heading-lock auto-drops; >1–2 s treated as stale. |
| `imu_source` | enum | `"topic"` (subscribed `/imu/data`, normal), `"serial"` (MicroStrain serial fallback), or `"none"`. |
| `can_connected` | bool | CAN bus socket open (motors reachable). |
| `arduino_connected` | bool | Arduino thruster serial port open. |
| `imu_connected` | bool | True if serial IMU open **or** a topic-IMU update arrived <1 s ago. |
| `imu_serial_connected` | bool | Serial MicroStrain port specifically open (subset of `imu_connected`). |
| `motors_running` | bool | CAN TX control loop active (arm/unlock ran, speed control live). Distinct from `mode_a/b` (controller's own confirmation); both should be true for a truly armed motor. |

**Misc:**
| Key | Unit | Meaning |
|---|---|---|
| `stamp_ns` | ns | Telemetry generation timestamp (epoch ns). |

**Steering sign convention** (from `navigation.twist_to_motor`, REP-103 / ENU): `linear.x`=forward, `angular.z`=yaw (**+z = turn left**), `linear.y`=sway (**+y = to port**). Differential is negated so +z left ⇒ port motor slower.

---

## 9. `/usv/events` and `/usv/cmd` JSON

Both are `std_msgs/String` from the `power_system` node.

### `/usv/cmd` — inbound command echo
JSON `{"cmd": <kind>}`. Sample:
```json
{"cmd": "heartbeat"}
```
Command kinds: `heartbeat`, `start_motors`, `stop_all`, `emergency_stop`, `heading_lock`, `side_mode` (`deploy`/`stop`/`retract`), `ard_cmd`, `connect_can`/`connect_arduino`/`connect_imu`, `disconnect_*`. This channel is lifecycle/safety/mechanism only — actual motion moved to `/cmd_vel` (`Twist`, not in this bag).

### `/usv/events` — outbound human-readable log → timeline markers
JSON `{"stamp_ns": <epoch ns>, "message": "[HH:MM:SS] <text>"}`. Sample:
```json
{"stamp_ns": 1781595601005221600, "message": "[15:40:00] Arduino connected: /dev/usv_arduino"}
```

### Suggested marker categorization (substring-match on `message`)
| Category | Color | Match (any substring) | Examples |
|---|---|---|---|
| **error / critical** | red | `EMERGENCY` \| `failed` \| `timeout` | "EMERGENCY STOP - all outputs zeroed", "Command timeout (…s) - outputs stopped", "CAN failed: …", "Arduino failed: …", "IMU failed: …" |
| **warn** | amber | `WARNING` \| `stale` \| `unavailable` \| `not connected` \| `not sent` \| `ignored` | "WARNING: OM1/OM2 did not confirm CAN mode …", "Heading lock OFF - IMU heading stale", "IMU heading unavailable - cannot lock heading", "Arduino not connected - … not sent", "Heading lock active - … ignored" |
| **info / ok** | green/neutral | (else) | "… connected: …", "… disconnected", "EZkontrol unlock done - CAN speed control active", "Heading locked -> N deg …", "Heading lock OFF", "Stop - rear motors ramping to zero" |

Apply error → warn → info in that order (first match wins). Use `stamp_ns` (not the `[HH:MM:SS]` text) to place markers on the timeline.

---

## Quick takeaways for implementers
1. **`channel_count = 57`** (57 topics). Compression is **zstd** (3016/3017 chunks → `decompressHandlers: await loadDecompressHandlers()` is REQUIRED); serialization **CDR**; 18 embedded `ros2msg` schemas → **no ROS install, distro-agnostic** by construction (§3). Guard `schema.encoding === "ros2msg"`.
2. **`/usv/telemetry` JSON is the superset** — parse it, treat `/usv/telemetry/*` mirrors as optional fast-scan inputs (§4, §8).
3. **ars548 arrays are FIXED-size** (`Object[50]`, `Detection[800]`) — slice to `objectlist_numofobjects` (4) / `list_numofdetections` (30); nested names are `objectlist_objects` / `list_detections` (§5).
4. **PointCloud2 alignment traps:** lidar `point_step=22`, radar-detection `point_step=29` with `RCS` as INT8 at offset 20 → read strictly by offset, never by typed-array stride (§4).
5. **`/gps/fix` first sample = NO_FIX** and **`/imu/data` linear_accel is zeroed** — verify mid-bag samples; use `/lidar/imu` for acceleration; **`/gps/vel` is empty → derive SOG/COG** from fix deltas + telemetry heading (§7).
6. **Common 3D frame = `base_link`**; chain lidar/`ARS_548`/`oak_camera_optical` clouds through `/tf_static` (§6).
