import type { SchemaRegistry } from "./schemaRegistry";
import type {
  GpsSample,
  ImuRpy,
  Marker,
  MarkerKind,
  RadarObject,
  RangeSample,
  Telemetry,
} from "./types";

// ============================================================================
// Typed decode helpers over a SchemaRegistry. The generic `decode` returns the
// raw decoded object; the typed helpers shape the few light topics the scan and
// frame paths care about. Field names/units verified against bag-reference.md
// §5/§7/§8 and probed against the fixture.
// ============================================================================

// ---- ROS time helper -------------------------------------------------------

interface RosTime {
  sec: number;
  nanosec: number;
}
interface RosHeader {
  stamp: RosTime;
  frame_id: string;
}
interface Vec3 {
  x: number;
  y: number;
  z: number;
}
interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

// ---- generic --------------------------------------------------------------

export function decode<T = unknown>(reg: SchemaRegistry, channelId: number, data: Uint8Array): T {
  return reg.decode<T>(channelId, data);
}

// ---- sensor_msgs/NavSatFix → GpsSample -------------------------------------

interface NavSatFixMsg {
  header: RosHeader;
  status: { status: number; service: number };
  latitude: number;
  longitude: number;
  altitude: number;
}
export function decodeNavSatFix(msg: NavSatFixMsg, logTimeNs: bigint): GpsSample {
  return {
    lat: msg.latitude,
    lon: msg.longitude,
    alt: msg.altitude,
    status: msg.status.status,
    service: msg.status.service,
    logTimeNs,
  };
}

// ---- geometry_msgs/Vector3Stamped (/imu/rpy, already degrees) → ImuRpy ------

interface Vector3StampedMsg {
  header: RosHeader;
  vector: Vec3;
}
export function decodeImuRpy(msg: Vector3StampedMsg, logTimeNs: bigint): ImuRpy {
  return { roll: msg.vector.x, pitch: msg.vector.y, yaw: msg.vector.z, logTimeNs };
}

// ---- sensor_msgs/Range → RangeSample ---------------------------------------

interface RangeMsg {
  header: RosHeader;
  range: number;
  min_range: number;
  max_range: number;
  field_of_view: number;
}
export function decodeRange(msg: RangeMsg, logTimeNs: bigint): RangeSample {
  return {
    range: msg.range,
    minRange: msg.min_range,
    maxRange: msg.max_range,
    fieldOfView: msg.field_of_view,
    logTimeNs,
  };
}

// ---- sensor_msgs/Imu accel / gyro / orientation ----------------------------

interface ImuMsg {
  header: RosHeader;
  orientation: Quat;
  angular_velocity: Vec3;
  linear_acceleration: Vec3;
}
/** real gravity-bearing accel (use /lidar/imu; /imu/data accel is zeroed). */
export function decodeImuAccel(msg: ImuMsg): Vec3 {
  return { ...msg.linear_acceleration };
}
/** gyro + orientation quaternion (from /imu/data). */
export function decodeImuGyroOrientation(msg: ImuMsg): { gyro: Vec3; orientation: Quat } {
  return { gyro: { ...msg.angular_velocity }, orientation: { ...msg.orientation } };
}

// ---- std_msgs/String JSON: telemetry + events ------------------------------

interface StringMsg {
  data: string;
}

const TELEMETRY_BOOL_KEYS = [
  "can_connected",
  "arduino_connected",
  "imu_connected",
  "imu_serial_connected",
  "motors_running",
  "heading_locked",
] as const;

export function decodeTelemetry(msg: StringMsg): Telemetry {
  return JSON.parse(msg.data) as Telemetry;
}

export interface EventPayload {
  stamp_ns: number;
  message: string;
}
export function decodeEvent(msg: StringMsg): EventPayload {
  return JSON.parse(msg.data) as EventPayload;
}

// ---- std_msgs/Float32|Float64|Bool (.data) ---------------------------------

export function decodeFloat(msg: { data: number }): number {
  return msg.data;
}
export function decodeBool(msg: { data: boolean }): boolean {
  return msg.data;
}
/** alias used by the wifi scalars (std_msgs/Float32). */
export const decodeWifiFloat = decodeFloat;

// ---- ars548_messages/ObjectList → RadarObject[] ----------------------------

const RADAR_CLASS_LABELS: { key: string; label: string }[] = [
  { key: "u_classification_car", label: "car" },
  { key: "u_classification_truck", label: "truck" },
  { key: "u_classification_motorcycle", label: "motorcycle" },
  { key: "u_classification_bicycle", label: "bicycle" },
  { key: "u_classification_pedestrian", label: "pedestrian" },
  { key: "u_classification_animal", label: "animal" },
  { key: "u_classification_hazard", label: "hazard" },
  { key: "u_classification_unknown", label: "unknown" },
  { key: "u_classification_overdrivable", label: "overdrivable" },
  { key: "u_classification_underdrivable", label: "underdrivable" },
];

interface RadarObjectRaw {
  u_id: number;
  u_age: number;
  u_position_x: number;
  u_position_y: number;
  u_position_z: number;
  u_position_orientation: number;
  f_dynamics_absvel_x: number;
  f_dynamics_absvel_y: number;
  u_existence_probability: number;
  u_shape_length_edge_mean: number;
  u_shape_width_edge_mean: number;
  [k: string]: number;
}
interface ObjectListMsg {
  objectlist_numofobjects: number;
  objectlist_objects: RadarObjectRaw[];
}

/** pick the classification field with the max score → human label. */
function classLabel(o: RadarObjectRaw): string {
  let best = RADAR_CLASS_LABELS[0];
  let bestV = -Infinity;
  for (const c of RADAR_CLASS_LABELS) {
    const v = o[c.key] ?? 0;
    if (v > bestV) {
      bestV = v;
      best = c;
    }
  }
  return best.label;
}

export function decodeObjectList(msg: ObjectListMsg): RadarObject[] {
  const n = Math.min(msg.objectlist_numofobjects, msg.objectlist_objects.length);
  const out: RadarObject[] = [];
  for (let i = 0; i < n; i++) {
    const o = msg.objectlist_objects[i];
    out.push({
      id: o.u_id,
      x: o.u_position_x,
      y: o.u_position_y,
      z: o.u_position_z,
      orientation: o.u_position_orientation,
      absVelX: o.f_dynamics_absvel_x,
      absVelY: o.f_dynamics_absvel_y,
      existence: o.u_existence_probability,
      classLabel: classLabel(o),
      lengthEdge: o.u_shape_length_edge_mean,
      widthEdge: o.u_shape_width_edge_mean,
    });
  }
  return out;
}

// ---- /usv/events message → timeline Marker (bag-reference.md §9) ------------

const MARKER_COLORS: Record<MarkerKind, string> = {
  error: "#f87171",
  warn: "#fbbf24",
  info: "#34d399",
};

const ERROR_RE = /EMERGENCY|failed|timeout/;
const WARN_RE = /WARNING|stale|unavailable|not connected|not sent|ignored/;

/** severity heuristic: error → warn → info, first match wins. */
export function markerKindFor(message: string): MarkerKind {
  if (ERROR_RE.test(message)) return "error";
  if (WARN_RE.test(message)) return "warn";
  return "info";
}

export function markerFromEvent(message: string, stampNs: bigint): Marker {
  const kind = markerKindFor(message);
  // Strip the redundant leading "[HH:MM:SS] " wall-clock prefix — the legend
  // already shows the playhead-relative time. Keep the rest of the line.
  const label = message.replace(/^\[\d{2}:\d{2}:\d{2}\]\s*/, "");
  return { tNs: stampNs, label, kind, color: MARKER_COLORS[kind] };
}

// re-export bool-key list so the scan can encode them 0/1 consistently.
export { TELEMETRY_BOOL_KEYS };
