import CardShell from "./shared/CardShell";
import { CARD_META } from "./shared/cardMeta";
import { ImuIcon } from "./shared/icons";
import MiniChart from "./shared/MiniChart";
import { useGroupRow, useSeriesWindow } from "../state/hooks";
import { f } from "../util/format";

// IMU / AHRS card (panel-spec §4.3, bag-reference §7).
// Attitude from /imu/rpy (group 'imuRpy', DEGREES). Real acceleration from
// /lidar/imu (group 'lidarImu') — /imu/data accel is zeroed, do NOT use it.

const PX_PER_DEG = 1.5; // pitch-ladder scale for the 118px horizon

// row-of-three inset readout colours (spec §4.3)
const ROLL_C = "#22d3ee";
const PITCH_C = "#2dd4bf";
const YAW_C = "#dce8f5";

export default function ImuCard() {
  const m = CARD_META.imu;
  const rpy = useGroupRow("imuRpy");
  const accel = useSeriesWindow("lidarImu", ["ax", "ay", "az"], 30);

  // null until the rpy scan is ready → level horizon + '--' readouts.
  const roll = rpy?.roll ?? 0;
  const pitch = rpy?.pitch ?? 0;

  // horizon transform: rotate by -roll about centre, then translate the inner
  // group down by pitch (positive pitch → nose up → horizon drops).
  const pitchPx = pitch * PX_PER_DEG;

  return (
    <CardShell
      cardKey="imu"
      accent={m.accent}
      title={m.title}
      subtitle={m.subtitle}
      topicChip={m.chip}
      flex={m.flex}
      minWidth={m.minWidth}
      icon={<ImuIcon color={m.accent} />}
      bodyStyle={{ padding: 13, display: "flex", flexDirection: "column", gap: 12 }}
    >
      {/* ── Artificial horizon ───────────────────────────────────────────── */}
      <div style={{ display: "flex", justifyContent: "center" }}>
        <svg
          width={118}
          height={118}
          viewBox="0 0 118 118"
          style={{
            borderRadius: "50%",
            border: "1px solid var(--border-control)",
            background: "var(--viz-dark-2)",
          }}
        >
          <defs>
            <clipPath id="imuHorizonClip">
              <circle cx={59} cy={59} r={58} />
            </clipPath>
          </defs>
          <g clipPath="url(#imuHorizonClip)">
            <g transform={`rotate(${-roll} 59 59)`}>
              <g transform={`translate(0 ${pitchPx})`}>
                {/* sky (above horizon) / ground (below) — oversized to cover rotation */}
                <rect x={-100} y={-200} width={318} height={259} fill="#2a6da8" />
                <rect x={-100} y={59} width={318} height={259} fill="#7a5638" />
                {/* horizon line */}
                <line x1={-100} y1={59} x2={218} y2={59} stroke="#eaf3fb" strokeWidth={1.5} />
                {/* pitch-ladder lines (+/- 10°) */}
                <line
                  x1={39}
                  y1={59 - 10 * PX_PER_DEG}
                  x2={79}
                  y2={59 - 10 * PX_PER_DEG}
                  stroke="rgba(234,243,251,0.55)"
                  strokeWidth={1}
                />
                <line
                  x1={39}
                  y1={59 + 10 * PX_PER_DEG}
                  x2={79}
                  y2={59 + 10 * PX_PER_DEG}
                  stroke="rgba(234,243,251,0.55)"
                  strokeWidth={1}
                />
              </g>
            </g>
          </g>
          {/* fixed amber aircraft overlay (does not rotate) */}
          <g>
            <path d="M59 8 L55 16 L63 16 Z" fill="#fbbf24" />
            <line x1={28} y1={59} x2={48} y2={59} stroke="#fbbf24" strokeWidth={2} />
            <line x1={70} y1={59} x2={90} y2={59} stroke="#fbbf24" strokeWidth={2} />
            <circle cx={59} cy={59} r={2} fill="#fbbf24" />
          </g>
        </svg>
      </div>

      {/* ── Attitude readouts ────────────────────────────────────────────── */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
        <AttRow label="ROLL" value={`${f(rpy?.roll)}°`} color={ROLL_C} />
        <AttRow label="PITCH" value={`${f(rpy?.pitch)}°`} color={PITCH_C} />
        <AttRow label="YAW" value={`${f(rpy?.yaw)}°`} color={YAW_C} />
      </div>

      {/* ── Acceleration chart ───────────────────────────────────────────── */}
      <div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 6,
          }}
        >
          <span
            style={{
              fontSize: 10,
              fontWeight: 600,
              letterSpacing: "0.05em",
              color: "var(--text-3)",
            }}
          >
            ACCELERATION m/s²
          </span>
          <span style={{ display: "flex", gap: 10, fontSize: 9.5, color: "var(--text-3)" }}>
            <Legend c="#22d3ee" t="X" />
            <Legend c="#34d399" t="Y" />
            <Legend c="#fbbf24" t="Z" />
          </span>
        </div>
        <MiniChart
          data={accel}
          series={[
            { key: "ax", color: "#22d3ee" },
            { key: "ay", color: "#34d399" },
            { key: "az", color: "#fbbf24" },
          ]}
          yRange={[-2, 12]}
          height={70}
          baseline={0}
        />
      </div>
    </CardShell>
  );
}

function AttRow({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "6px 10px",
        background: "#0a1322",
        border: "1px solid #13243a",
        borderRadius: 8,
      }}
    >
      <span style={{ fontSize: 10, fontWeight: 600, color: "#56697f", letterSpacing: "0.04em" }}>
        {label}
      </span>
      <span style={{ fontFamily: "var(--font-mono)", fontSize: 14, color }}>{value}</span>
    </div>
  );
}

function Legend({ c, t }: { c: string; t: string }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
      <span style={{ width: 8, height: 2, background: c, borderRadius: 1 }} />
      {t}
    </span>
  );
}
