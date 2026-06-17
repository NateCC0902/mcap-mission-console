// ============================================================================
// Shared types — the cross-cutting data contract (worker ⇄ main, stores, cards).
// Field semantics & units come from bag-reference.md; keep this in sync with it.
// ============================================================================

// ---- Bag summary (Tier-1, index-only) --------------------------------------

export interface TopicInfo {
  topic: string;
  /** schema name, e.g. "sensor_msgs/msg/PointCloud2" */
  type: string;
  count: number;
  hz: number;
  /** UI category, from topics.ts catalog */
  category: TopicCategory;
  /** topic colour for the raw-stream / legend, from topics.ts */
  color: string;
}

export interface BagSummary {
  topics: TopicInfo[];
  /** authoritative channel count = reader.channelsById.size (57), not statistics (56). */
  channelCount: number;
  messageCount: number;
  startNs: bigint;
  endNs: bigint;
  durationSec: number;
  fileName: string;
  /** bytes */
  fileSize: number;
}

// ---- Categories / card keys ------------------------------------------------

export type TopicCategory = "nav" | "perc" | "drive" | "sys";

/** The 11 card keys (panel-spec §3b / §6). */
export type CardKey =
  | "gnss"
  | "imu"
  | "camera"
  | "lidar"
  | "radar"
  | "sonar"
  | "prop"
  | "power"
  | "comms"
  | "system"
  | "log";

// ---- /usv/telemetry JSON (30 keys — bag-reference.md §8) --------------------

export interface Telemetry {
  om1_rpm: number;
  om1_cur: number;
  om2_rpm: number;
  om2_cur: number;
  mode_a: number;
  mode_b: number;
  temp_c: number;
  temp_m: number;
  bms_v: number;
  bms_c: number;
  heading: number;
  target_a: number;
  target_b: number;
  commanded_a: number;
  commanded_b: number;
  target_side_left_pwm: number;
  target_side_right_pwm: number;
  target_side_port_pwm: number;
  target_side_starboard_pwm: number;
  last_arduino_command: string;
  can_connected: boolean;
  arduino_connected: boolean;
  imu_connected: boolean;
  imu_serial_connected: boolean;
  imu_source: string;
  imu_age_sec: number;
  motors_running: boolean;
  heading_locked: boolean;
  lock_target: number;
  stamp_ns: number;
}

// ---- Per-frame decoded samples (light topics, via frameAt) ------------------

export interface GpsSample {
  lat: number;
  lon: number;
  alt: number;
  /** NavSatStatus.status: -1 NO_FIX, 0 FIX, 1 SBAS, 2 GBAS (RTK etc.) */
  status: number;
  service: number;
  logTimeNs: bigint;
}

export interface ImuRpy {
  /** degrees (Vector3Stamped from /imu/rpy) */
  roll: number;
  pitch: number;
  yaw: number;
  logTimeNs: bigint;
}

export interface RangeSample {
  range: number;
  minRange: number;
  maxRange: number;
  fieldOfView: number;
  logTimeNs: bigint;
}

// ---- Event markers (/usv/events → scrubber) --------------------------------

export type MarkerKind = "error" | "warn" | "info";

export interface Marker {
  tNs: bigint;
  label: string;
  kind: MarkerKind;
  color: string;
}

// ---- Tier-2 scalar scan (columnar series) ----------------------------------

/**
 * One logical group of co-sampled series. `t` holds ns RELATIVE to startNs as
 * Float64 (max ~5.27e12 ≪ MAX_SAFE_INTEGER, so exact), ascending. Every column
 * in `cols` shares `t`'s length. Narrow the bigint playhead with
 * Number(tNs - startNs) to look up.
 */
export interface SeriesTable {
  t: Float64Array;
  cols: Record<string, Float64Array>;
}

export type SeriesGroup =
  | "telemetry"
  | "gps"
  | "imuRpy"
  | "imuData"
  | "lidarImu"
  | "sonar"
  | "wifi"
  | "radarStatus";

export interface ScanResult {
  /** absolute bag start ns (so relative `t` can be re-absolutised) */
  startNs: bigint;
  tables: Partial<Record<SeriesGroup, SeriesTable>>;
  markers: Marker[];
}

// ---- Heavy frames (point clouds / images, via frameAt) ---------------------

/**
 * A decoded point cloud, transferred from the worker. `xyz` is in the cloud's
 * OWN sensor frame (the frame→base_link transform is applied on the main thread
 * via tf.ts). `attrs` carries per-point scalar channels for colour-by; which
 * keys exist depends on the topic (see pointcloud.ts):
 *   lidar  → intensity, ring
 *   radar detection → v (radial vel), r (range), rcs
 *   radar object    → vx, vy
 *   depth  → r, g, b (0..1, unpacked), range
 */
export interface CloudFrame {
  topic: string;
  logTimeNs: bigint;
  count: number;
  xyz: Float32Array;
  attrs: Record<string, Float32Array>;
}

export interface ImageFrame {
  topic: string;
  logTimeNs: bigint;
  bitmap: ImageBitmap;
  width: number;
  height: number;
}

/** A single decoded recent message for the raw-stream card. */
export interface StreamRow {
  logTimeNs: bigint;
  topic: string;
  type: string;
  size: number;
  color: string;
  payload: string;
}

// ---- ars548 (only the fields the UI uses — bag-reference.md §5) -------------

export interface RadarObject {
  id: number;
  x: number;
  y: number;
  z: number;
  orientation: number;
  absVelX: number;
  absVelY: number;
  existence: number;
  classLabel: string;
  lengthEdge: number;
  widthEdge: number;
}
