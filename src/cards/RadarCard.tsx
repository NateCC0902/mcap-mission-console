// ============================================================================
// Radar card (panel-spec §4.5, amber accent). A SEPARATE small top-down BEV wedge
// of /radar/PointCloudDetection: FOV wedge, range arcs, vessel arrow, detection
// markers coloured by radial velocity (attrs.v). Overlays "{count} tracks" and
// "nearest {m} m" (min √(x²+y²)). SVG, sensor-frame projection (the wedge is the
// radar's own FOV); the fused view lives in the 3D hero.
// ============================================================================
import { useMemo } from "react";
import CardShell from "./shared/CardShell";
import { CARD_META } from "./shared/cardMeta";
import { RadarIcon } from "./shared/icons";
import { useCloudAt } from "../state/hooks";
import { CLOUD_TOPICS } from "../bag/topics";
import { f } from "../util/format";
import type { CloudFrame } from "../bag/types";
import s from "./RadarCard.module.css";

const VIEW_W = 200;
const VIEW_H = 195;
const APEX_X = 100;
const APEX_Y = 185; // vessel sits near the bottom; +x(forward) projects upward
const MAX_RANGE_M = 80; // outer arc ("80m")
const SCALE = (APEX_Y - 20) / MAX_RANGE_M;

function radialColor(v: number): string {
  return v < -1 ? "#f87171" : v > 1 ? "#34d399" : "#fbbf24";
}

interface Det {
  sx: number;
  sy: number;
  c: string;
}

export default function RadarCard() {
  const m = CARD_META.radar;
  const frame = useCloudAt(CLOUD_TOPICS.radarDet);

  const { dets, count, near, nearV } = useMemo(() => derive(frame), [frame]);

  return (
    <CardShell
      cardKey="radar"
      accent={m.accent}
      title={m.title}
      subtitle={m.subtitle}
      topicChip={m.chip}
      flex={m.flex}
      minWidth={m.minWidth}
      icon={<RadarIcon color={m.accent} />}
      bodyStyle={{ padding: 0 }}
    >
      <div className={s.wrap}>
        <svg className={s.bev} viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="xMidYMid meet">
          {/* FOV wedge */}
          <path
            d={`M${APEX_X} ${APEX_Y} L18 35 A170 170 0 0 1 182 35 Z`}
            fill="rgba(251,191,36,0.03)"
            stroke="rgba(251,191,36,0.12)"
            strokeWidth={0.6}
          />
          {/* range arcs at 20/40/60/80 m */}
          {[20, 40, 60, 80].map((r) => (
            <path
              key={r}
              d={arc(r)}
              fill="none"
              stroke="#13243a"
              strokeWidth={0.6}
            />
          ))}
          {/* centre axis */}
          <line x1={APEX_X} y1={APEX_Y} x2={APEX_X} y2={20} stroke="#13243a" strokeWidth={0.6} />

          {/* detection markers: rotated diamond + dot, coloured by v */}
          {dets.map((d, i) => (
            <g key={i} transform={`translate(${d.sx} ${d.sy})`}>
              <rect
                x={-3}
                y={-3}
                width={6}
                height={6}
                transform="rotate(45)"
                fill="none"
                stroke={d.c}
                strokeWidth={1}
              />
              <circle cx={0} cy={0} r={1.1} fill={d.c} />
            </g>
          ))}

          {/* vessel arrow (bow +x → up) */}
          <g transform={`translate(${APEX_X} ${APEX_Y})`}>
            <path d="M0 -8 L5 7 L0 4 L-5 7 Z" fill="#fbbf24" />
          </g>

          {/* range label */}
          <text x={APEX_X + 3} y={APEX_Y - 80 * SCALE + 8} fontSize={5.5} fill="#3a4f63" fontFamily="var(--font-mono)">
            80m
          </text>
        </svg>

        <div className={s.overlayTL}>{count} tracks</div>
        <div className={s.overlayTR}>
          <div className={s.near}>nearest {f(near, 1)} m</div>
          <div className={s.nearV}>{f(nearV, 2)} m/s</div>
        </div>
      </div>
    </CardShell>
  );
}

// project a sensor-frame range R (m) along the centre axis to a screen arc path.
function arc(rangeM: number): string {
  const rad = rangeM * SCALE;
  const x1 = APEX_X - rad;
  const x2 = APEX_X + rad;
  const y = APEX_Y - rad;
  return `M${x1} ${APEX_Y} A${rad} ${rad} 0 0 1 ${x2} ${APEX_Y} L${APEX_X} ${y} Z`.replace(
    / L.*$/,
    ` A${rad} ${rad} 0 0 1 ${x2} ${APEX_Y}`,
  );
  // (kept simple: a half-ish arc spanning the wedge; rendered fill:none)
}

function derive(frame: CloudFrame | null): {
  dets: Det[];
  count: number;
  near: number | null;
  nearV: number | null;
} {
  if (!frame || frame.count === 0) return { dets: [], count: 0, near: null, nearV: null };
  const { xyz, attrs, count } = frame;
  const v = attrs.v;
  const dets: Det[] = [];
  let near = Infinity;
  let nearV: number | null = null;
  for (let i = 0; i < count; i++) {
    const X = xyz[i * 3]; // forward (+x)
    const Y = xyz[i * 3 + 1]; // lateral (+y → port)
    const range = Math.hypot(X, Y);
    if (range < near) {
      near = range;
      nearV = v ? v[i] : null;
    }
    // screen: +x(forward) → up; +y(port) → left.
    const sx = APEX_X - Y * SCALE;
    const sy = APEX_Y - X * SCALE;
    dets.push({ sx, sy, c: radialColor(v ? v[i] : 0) });
  }
  return { dets, count, near: Number.isFinite(near) ? near : null, nearV };
}
