import type { CardKey, TopicCategory } from "./types";

// ============================================================================
// Topic catalog — maps each of the 57 real topics to a category, the card that
// consumes it, a raw-stream colour, and a usage class. Colours follow
// panel-spec §1 accent palette / §6 static topic colours.
// ============================================================================

export type Usage = "light-scalar" | "heavy-frame" | "event" | "empty";

export interface TopicSpec {
  category: TopicCategory;
  card: CardKey | null;
  color: string;
  usage: Usage;
}

const COLORS = {
  green: "#34d399",
  cyan: "#22d3ee",
  violet: "#a78bfa",
  amber: "#fbbf24",
  teal: "#2dd4bf",
  pink: "#f472b6",
  blue: "#60a5fa",
  orange: "#fb923c",
  slate: "#94a3b8",
} as const;

/** Topics the Tier-2 scalar scan reads in ONE forward pass (light + events).
 *  Never includes point clouds / images (heavy-frame). */
export const LIGHT_SCAN_TOPICS = [
  "/usv/telemetry", // JSON superset → 30 series
  "/imu/rpy",
  "/imu/data",
  "/lidar/imu",
  "/gps/fix",
  "/sonar/range",
  "/radar/Status",
  "/wifi/signal_dbm",
  "/wifi/quality_pct",
  "/wifi/bitrate_mbps",
  "/wifi/iface",
  "/usv/events", // → timeline markers
] as const;

export const CLOUD_TOPICS = {
  lidar: "/lidar/points",
  radarDet: "/radar/PointCloudDetection",
  radarObj: "/radar/PointCloudObject",
  depth: "/camera/depth/points",
} as const;

export const CAMERA_TOPICS = [
  "/camera/view/image/compressed",
  "/camera/image_raw/compressed",
  "/camera/left/image_raw/compressed",
  "/camera/right/image_raw/compressed",
] as const;

/** Explicit specs for non-obvious topics; everything else falls back to rules. */
const EXPLICIT: Record<string, TopicSpec> = {
  "/gps/fix": { category: "nav", card: "gnss", color: COLORS.green, usage: "light-scalar" },
  "/gps/vel": { category: "nav", card: "gnss", color: COLORS.green, usage: "empty" },
  "/imu/data": { category: "nav", card: "imu", color: COLORS.cyan, usage: "light-scalar" },
  "/imu/rpy": { category: "nav", card: "imu", color: COLORS.cyan, usage: "light-scalar" },
  "/lidar/imu": { category: "perc", card: "imu", color: COLORS.violet, usage: "light-scalar" },
  "/lidar/points": { category: "perc", card: "lidar", color: COLORS.violet, usage: "heavy-frame" },
  "/sonar/range": { category: "perc", card: "sonar", color: COLORS.teal, usage: "light-scalar" },
  "/radar/Status": { category: "perc", card: "radar", color: COLORS.amber, usage: "light-scalar" },
  "/usv/telemetry": { category: "drive", card: "prop", color: COLORS.blue, usage: "event" },
  "/usv/events": { category: "sys", card: "log", color: COLORS.slate, usage: "event" },
  "/usv/cmd": { category: "sys", card: "log", color: COLORS.slate, usage: "event" },
  "/tf": { category: "sys", card: null, color: COLORS.slate, usage: "event" },
  "/tf_static": { category: "sys", card: null, color: COLORS.slate, usage: "event" },
};

/** Resolve any topic to a spec (explicit override, then prefix rules). */
export function classifyTopic(topic: string): TopicSpec {
  const hit = EXPLICIT[topic];
  if (hit) return hit;

  if (topic.startsWith("/camera"))
    return { category: "perc", card: "camera", color: COLORS.pink, usage: "heavy-frame" };
  if (topic.startsWith("/radar"))
    return { category: "perc", card: "radar", color: COLORS.amber, usage: "heavy-frame" };
  if (topic.startsWith("/wifi"))
    return { category: "sys", card: "comms", color: COLORS.green, usage: "light-scalar" };
  if (topic.startsWith("/usv/telemetry/"))
    // per-field Float64/Bool mirrors of the JSON — light scalars
    return { category: "drive", card: "prop", color: COLORS.blue, usage: "light-scalar" };
  if (topic.startsWith("/usv"))
    return { category: "sys", card: "log", color: COLORS.slate, usage: "event" };

  return { category: "sys", card: null, color: COLORS.slate, usage: "event" };
}

export function colorForTopic(topic: string): string {
  return classifyTopic(topic).color;
}
