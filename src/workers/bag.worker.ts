/// <reference lib="webworker" />

import { BagReader } from "../bag/BagReader";
import {
  decodeEvent,
  decodeObjectList,
  decodeTelemetry,
  markerFromEvent,
  TELEMETRY_BOOL_KEYS,
} from "../bag/decoders";
import { cloudToBuffers, type CloudKind, type PointCloud2 } from "../bag/pointcloud";
import { buildSchemaRegistry, type SchemaRegistry } from "../bag/schemaRegistry";
import { CLOUD_TOPICS, colorForTopic, LIGHT_SCAN_TOPICS } from "../bag/topics";
import type {
  CloudFrame,
  ImageFrame,
  Marker,
  RadarObject,
  ScanResult,
  SeriesGroup,
  SeriesTable,
  StreamRow,
} from "../bag/types";
import type {
  WorkerMethod,
  WorkerMethods,
  WorkerProgress,
  WorkerRequest,
  WorkerResponse,
} from "./workerApi";

// ============================================================================
// Bag worker — owns ONE BagReader + SchemaRegistry. Wires the typed RPC from
// workerApi.ts. See tech-notes.md §5 (two-tier loading) and §8 (JPEG→bitmap).
// ============================================================================

const ctx = self as unknown as DedicatedWorkerGlobalScope;

let bag: BagReader | undefined;
let reg: SchemaRegistry | undefined;

function requireBag(): { bag: BagReader; reg: SchemaRegistry } {
  if (!bag || !reg) throw new Error("bag not opened — call open() first");
  return { bag, reg };
}

/** decode a record generically via the cached reader. */
function decodeRec(rec: { channelId: number; data: Uint8Array }): unknown {
  return reg!.decode(rec.channelId, rec.data);
}

// ---- frameAt: newest decoded message with logTime ≤ tNs --------------------

interface FrameHit {
  obj: Record<string, unknown>;
  logTimeNs: bigint;
}
async function frameAtRaw(topic: string, tNs: bigint): Promise<FrameHit | null> {
  const { bag } = requireBag();
  for await (const rec of bag.readMessages({ topics: [topic], endTime: tNs, reverse: true })) {
    const obj = decodeRec(rec) as Record<string, unknown>;
    return { obj, logTimeNs: rec.logTime };
  }
  return null;
}

// ---- scanScalars ----------------------------------------------------------

/** mutable columnar accumulator: one t array + named value arrays. */
interface SeriesAcc {
  t: number[];
  cols: Record<string, number[]>;
}
function newAcc(colNames: string[]): SeriesAcc {
  const cols: Record<string, number[]> = {};
  for (const c of colNames) cols[c] = [];
  return { t: [], cols };
}
function pushAcc(acc: SeriesAcc, relNs: number, values: Record<string, number>) {
  acc.t.push(relNs);
  for (const k of Object.keys(acc.cols)) acc.cols[k].push(values[k] ?? NaN);
}
function freeze(acc: SeriesAcc): SeriesTable {
  const cols: Record<string, Float64Array> = {};
  for (const k of Object.keys(acc.cols)) cols[k] = Float64Array.from(acc.cols[k]);
  return { t: Float64Array.from(acc.t), cols };
}

// telemetry numeric/bool keys (30 → numeric; bools encoded 0/1)
const TELEMETRY_NUMERIC_KEYS = [
  "om1_rpm", "om1_cur", "om2_rpm", "om2_cur",
  "mode_a", "mode_b", "temp_c", "temp_m",
  "bms_v", "bms_c", "heading",
  "target_a", "target_b", "commanded_a", "commanded_b",
  "target_side_left_pwm", "target_side_right_pwm",
  "target_side_port_pwm", "target_side_starboard_pwm",
  "imu_age_sec", "lock_target", "stamp_ns",
];
const TELEMETRY_KEYS = [...TELEMETRY_NUMERIC_KEYS, ...TELEMETRY_BOOL_KEYS];

async function scanScalars(): Promise<{ result: ScanResult; transfer: ArrayBuffer[] }> {
  const { bag, reg } = requireBag();
  const summary = bag.summary();
  const startNs = summary.startNs;

  const acc: Partial<Record<SeriesGroup, SeriesAcc>> = {
    telemetry: newAcc(TELEMETRY_KEYS),
    gps: newAcc(["lat", "lon", "alt", "status", "sog", "cog"]),
    imuRpy: newAcc(["roll", "pitch", "yaw"]),
    imuData: newAcc(["gx", "gy", "gz", "ox", "oy", "oz", "ow"]),
    lidarImu: newAcc(["ax", "ay", "az"]),
    sonar: newAcc(["range"]),
    wifi: newAcc(["signal_dbm", "quality_pct", "bitrate_mbps"]),
    radarStatus: newAcc(["radarstatus", "blockagestatus", "voltagestatus", "temperaturestatus"]),
  };
  const markers: Marker[] = [];

  // gps SOG/COG needs the previous valid fix
  const { sogCog, isValidFix } = await import("../util/geo");
  let prevFix: { lat: number; lon: number; t: number } | null = null;

  const topics = LIGHT_SCAN_TOPICS as readonly string[];
  const countByTopic = new Map(summary.topics.map((t) => [t.topic, t.count]));
  const total = topics.reduce((s, t) => s + (countByTopic.get(t) ?? 0), 0);

  let done = 0;
  for await (const rec of bag.readMessages({ topics })) {
    const topic = reg.topicForChannel(rec.channelId);
    const relNs = Number(rec.logTime - startNs);
    try {
      switch (topic) {
        case "/usv/telemetry": {
          const tel = decodeTelemetry(decodeRec(rec) as { data: string }) as unknown as Record<string, unknown>;
          const vals: Record<string, number> = {};
          for (const k of TELEMETRY_NUMERIC_KEYS) vals[k] = Number(tel[k] ?? NaN);
          for (const k of TELEMETRY_BOOL_KEYS) vals[k] = tel[k] ? 1 : 0;
          pushAcc(acc.telemetry!, relNs, vals);
          break;
        }
        case "/gps/fix": {
          const m = decodeRec(rec) as { latitude: number; longitude: number; altitude: number; status: { status: number } };
          let sog = NaN, cog = NaN;
          if (isValidFix(m.latitude, m.longitude, m.status.status)) {
            const tSec = relNs / 1e9;
            if (prevFix) {
              const r = sogCog(prevFix, { lat: m.latitude, lon: m.longitude, t: tSec });
              if (r) { sog = r.sog; cog = r.cog; }
            }
            prevFix = { lat: m.latitude, lon: m.longitude, t: tSec };
          }
          pushAcc(acc.gps!, relNs, { lat: m.latitude, lon: m.longitude, alt: m.altitude, status: m.status.status, sog, cog });
          break;
        }
        case "/imu/rpy": {
          const m = decodeRec(rec) as { vector: { x: number; y: number; z: number } };
          pushAcc(acc.imuRpy!, relNs, { roll: m.vector.x, pitch: m.vector.y, yaw: m.vector.z });
          break;
        }
        case "/imu/data": {
          const m = decodeRec(rec) as { angular_velocity: { x: number; y: number; z: number }; orientation: { x: number; y: number; z: number; w: number } };
          pushAcc(acc.imuData!, relNs, {
            gx: m.angular_velocity.x, gy: m.angular_velocity.y, gz: m.angular_velocity.z,
            ox: m.orientation.x, oy: m.orientation.y, oz: m.orientation.z, ow: m.orientation.w,
          });
          break;
        }
        case "/lidar/imu": {
          const m = decodeRec(rec) as { linear_acceleration: { x: number; y: number; z: number } };
          pushAcc(acc.lidarImu!, relNs, { ax: m.linear_acceleration.x, ay: m.linear_acceleration.y, az: m.linear_acceleration.z });
          break;
        }
        case "/sonar/range": {
          const m = decodeRec(rec) as { range: number };
          pushAcc(acc.sonar!, relNs, { range: m.range });
          break;
        }
        case "/wifi/signal_dbm":
        case "/wifi/quality_pct":
        case "/wifi/bitrate_mbps": {
          const m = decodeRec(rec) as { data: number };
          const key = topic === "/wifi/signal_dbm" ? "signal_dbm" : topic === "/wifi/quality_pct" ? "quality_pct" : "bitrate_mbps";
          // wifi channels share one table but arrive interleaved → one row per msg with the others NaN.
          pushAcc(acc.wifi!, relNs, { [key]: m.data });
          break;
        }
        case "/radar/Status": {
          const m = decodeRec(rec) as { status_radarstatus: number; status_blockagestatus: number; status_voltagestatus: number; status_temperaturestatus: number };
          pushAcc(acc.radarStatus!, relNs, {
            radarstatus: m.status_radarstatus,
            blockagestatus: m.status_blockagestatus,
            voltagestatus: m.status_voltagestatus,
            temperaturestatus: m.status_temperaturestatus,
          });
          break;
        }
        case "/usv/events": {
          const ev = decodeEvent(decodeRec(rec) as { data: string });
          const marker = markerFromEvent(ev.message, BigInt(ev.stamp_ns));
          // Collapse runs of the same status line (the real bag re-emits e.g.
          // "Arduino connected" hundreds of times) — keep the first of each run.
          const prev = markers[markers.length - 1];
          if (!prev || prev.label !== marker.label) markers.push(marker);
          break;
        }
        // /wifi/iface is a string channel in LIGHT_SCAN_TOPICS but carries no scalar — skip.
        default:
          break;
      }
    } catch {
      // skip a single bad message; never abort the scan.
    }

    if ((++done & 0x3ff) === 0) {
      postProgress({ type: "progress", phase: "scanScalars", done, total });
    }
  }

  // freeze + collect transferables
  const tables: Partial<Record<SeriesGroup, SeriesTable>> = {};
  const transfer: ArrayBuffer[] = [];
  for (const g of Object.keys(acc) as SeriesGroup[]) {
    const table = freeze(acc[g]!);
    tables[g] = table;
    transfer.push(table.t.buffer);
    for (const c of Object.keys(table.cols)) transfer.push(table.cols[c].buffer);
  }

  // Final safety cap: even after run-collapsing, a pathological bag could carry
  // a very large number of distinct events. Keep an evenly-sampled subset so the
  // scrubber/legend stay legible and the UI can never be swamped.
  const MAX_MARKERS = 120;
  const capped =
    markers.length <= MAX_MARKERS
      ? markers
      : markers.filter((_, i) => i % Math.ceil(markers.length / MAX_MARKERS) === 0);

  return { result: { startNs, tables, markers: capped }, transfer };
}

// ---- cloudAt --------------------------------------------------------------

const CLOUD_KIND_BY_TOPIC: Record<string, CloudKind> = {
  [CLOUD_TOPICS.lidar]: "lidar",
  [CLOUD_TOPICS.radarDet]: "radar-detection",
  [CLOUD_TOPICS.radarObj]: "radar-object",
  [CLOUD_TOPICS.depth]: "depth",
};

async function cloudAt(topic: string, tNs: bigint, budget?: number): Promise<{ result: CloudFrame | null; transfer: ArrayBuffer[] }> {
  const hit = await frameAtRaw(topic, tNs);
  if (!hit) return { result: null, transfer: [] };
  const kind = CLOUD_KIND_BY_TOPIC[topic] ?? "lidar";
  const { xyz, attrs, count } = cloudToBuffers(hit.obj as unknown as PointCloud2, kind, budget);
  const result: CloudFrame = { topic, logTimeNs: hit.logTimeNs, count, xyz, attrs };
  const transfer = [xyz.buffer, ...Object.values(attrs).map((a) => a.buffer)];
  return { result, transfer };
}

// ---- imageAt --------------------------------------------------------------

async function imageAt(topic: string, tNs: bigint): Promise<{ result: ImageFrame | null; transfer: Transferable[] }> {
  const hit = await frameAtRaw(topic, tNs);
  if (!hit) return { result: null, transfer: [] };
  const msg = hit.obj as unknown as { data: Uint8Array; format?: string };
  const blob = new Blob([msg.data], { type: "image/jpeg" });
  const bitmap = await createImageBitmap(blob);
  const result: ImageFrame = {
    topic,
    logTimeNs: hit.logTimeNs,
    bitmap,
    width: bitmap.width,
    height: bitmap.height,
  };
  return { result, transfer: [bitmap] };
}

// ---- objectsAt ------------------------------------------------------------

async function objectsAt(topic: string, tNs: bigint): Promise<RadarObject[]> {
  const hit = await frameAtRaw(topic, tNs);
  if (!hit) return [];
  return decodeObjectList(hit.obj as never);
}

// ---- streamWindow ---------------------------------------------------------

function payloadPreview(type: string, obj: Record<string, unknown>, byteLength: number): string {
  // point clouds → "N pts"
  if (type.endsWith("PointCloud2")) {
    const width = Number(obj.width ?? 0), height = Number(obj.height ?? 1);
    return `${width * Math.max(1, height)} pts`;
  }
  // compressed images → "JPEG K B"
  if (type.endsWith("CompressedImage")) {
    return `JPEG ${Math.round(byteLength / 1024)} KB`;
  }
  // String JSON topics → head of the data
  if (type.endsWith("String") && typeof obj.data === "string") {
    const s = obj.data.replace(/\s+/g, " ").trim();
    return s.length > 80 ? s.slice(0, 80) + "…" : s;
  }
  return type.split("/").pop() ?? type;
}

async function streamWindow(tNs: bigint, limit = 13): Promise<StreamRow[]> {
  const { bag, reg } = requireBag();
  const rows: StreamRow[] = [];
  for await (const rec of bag.readMessages({ endTime: tNs, reverse: true })) {
    const topic = reg.topicForChannel(rec.channelId) ?? "(?)";
    const type = reg.schemaNameForChannel(rec.channelId) ?? "(?)";
    let payload = "";
    try {
      const obj = decodeRec(rec) as Record<string, unknown>;
      payload = payloadPreview(type, obj, rec.data.byteLength);
    } catch {
      payload = `${rec.data.byteLength} B`;
    }
    rows.push({
      logTimeNs: rec.logTime,
      topic,
      type,
      size: rec.data.byteLength,
      color: colorForTopic(topic),
      payload,
    });
    if (rows.length >= limit) break;
  }
  return rows;
}

// ---- RPC plumbing ---------------------------------------------------------

function postProgress(p: WorkerProgress) {
  ctx.postMessage(p);
}
function postResponse(res: WorkerResponse, transfer: Transferable[] = []) {
  ctx.postMessage(res, transfer);
}

async function dispatch(req: WorkerRequest): Promise<{ result: unknown; transfer: Transferable[] }> {
  switch (req.method) {
    case "open": {
      const { file } = req.params as WorkerMethods["open"]["params"];
      bag = await BagReader.open(file);
      reg = buildSchemaRegistry(bag.reader);
      return { result: bag.summary(), transfer: [] };
    }
    case "scanScalars": {
      const { result, transfer } = await scanScalars();
      return { result, transfer };
    }
    case "frameAt": {
      const { topic, tNs } = req.params as WorkerMethods["frameAt"]["params"];
      const hit = await frameAtRaw(topic, tNs);
      if (!hit) return { result: null, transfer: [] };
      return { result: { ...hit.obj, logTimeNs: hit.logTimeNs }, transfer: [] };
    }
    case "cloudAt": {
      const { topic, tNs, budget } = req.params as WorkerMethods["cloudAt"]["params"];
      const { result, transfer } = await cloudAt(topic, tNs, budget);
      return { result, transfer };
    }
    case "imageAt": {
      const { topic, tNs } = req.params as WorkerMethods["imageAt"]["params"];
      const { result, transfer } = await imageAt(topic, tNs);
      return { result, transfer };
    }
    case "objectsAt": {
      const { topic, tNs } = req.params as WorkerMethods["objectsAt"]["params"];
      return { result: await objectsAt(topic, tNs), transfer: [] };
    }
    case "streamWindow": {
      const { tNs, limit } = req.params as WorkerMethods["streamWindow"]["params"];
      return { result: await streamWindow(tNs, limit), transfer: [] };
    }
    default: {
      const _exhaustive: never = req;
      throw new Error(`unknown method: ${(_exhaustive as { method: WorkerMethod }).method}`);
    }
  }
}

ctx.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const req = e.data;
  try {
    const { result, transfer } = await dispatch(req);
    postResponse({ id: req.id, ok: true, result }, transfer);
  } catch (err) {
    postResponse({ id: req.id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
