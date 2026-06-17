// ============================================================================
// LiDAR card (panel-spec §4.4, violet accent). Header 3D|2D toggle. 3D mode hosts
// the unified <Scene3D/> hero; 2D mode draws a top-down BEV of the lidar cloud.
// Both share an in-scene legend overlay (layer checkboxes + colour-by select) and
// a "{count} returns" readout. Cloud comes from useCloudAt(/lidar/points).
// ============================================================================
import { useMemo } from "react";
import CardShell from "./shared/CardShell";
import { CARD_META } from "./shared/cardMeta";
import { LidarIcon } from "./shared/icons";
import Scene3D from "../panels/scene3d/Scene3D";
import { useCloudAt } from "../state/hooks";
import { useUi } from "../state/uiStore";
import type { LidarColorBy } from "../state/uiStore";
import { CLOUD_TOPICS } from "../bag/topics";
import { fmtInt } from "../util/format";
import type { CloudFrame } from "../bag/types";
import s from "./LidarCard.module.css";

export default function LidarCard() {
  const m = CARD_META.lidar;
  const mode = useUi((st) => st.lidarMode);
  const setMode = useUi((st) => st.setLidarMode);

  // the lidar cloud feeds both the count overlay and the 2D BEV.
  const frame = useCloudAt(CLOUD_TOPICS.lidar);
  const count = frame?.count ?? 0;

  const headerExtra = (
    <div className={s.modeToggle}>
      <button
        className={`${s.modeBtn} ${mode === "3d" ? s.modeBtnActive : ""}`}
        onClick={() => setMode("3d")}
      >
        3D
      </button>
      <button
        className={`${s.modeBtn} ${mode === "2d" ? s.modeBtnActive : ""}`}
        onClick={() => setMode("2d")}
      >
        2D
      </button>
    </div>
  );

  return (
    <CardShell
      cardKey="lidar"
      accent={m.accent}
      title={m.title}
      subtitle={m.subtitle}
      topicChip={m.chip}
      flex={m.flex}
      minWidth={m.minWidth}
      icon={<LidarIcon color={m.accent} />}
      headerExtra={headerExtra}
      bodyStyle={{ padding: 0 }}
    >
      <div className={s.wrap}>
        {mode === "3d" ? (
          <div className={s.canvasHost}>
            <Scene3D />
          </div>
        ) : (
          <Bev2D frame={frame} />
        )}

        <SceneLegend />
        <div className={s.count}>{fmtInt(count)} returns</div>

        <div className={s.rampLegend}>
          <span className={s.rampItem}>
            <i className={s.swatch} style={{ background: "#1f8fb0" }} /> water
          </span>
          <span className={s.rampItem}>
            <i className={s.swatch} style={{ background: "#34d399" }} /> low
          </span>
          <span className={s.rampItem}>
            <i className={s.swatch} style={{ background: "#fbbf24" }} /> tall
          </span>
        </div>
      </div>
    </CardShell>
  );
}

// ---- in-scene legend overlay: layer toggles + colour-by select --------------
const COLOR_BY_OPTS: LidarColorBy[] = ["height", "intensity", "ring"];

function SceneLegend() {
  const layers = useUi((st) => st.layers);
  const toggleLayer = useUi((st) => st.toggleLayer);
  const colorBy = useUi((st) => st.lidarColorBy);
  const setColorBy = useUi((st) => st.setLidarColorBy);

  return (
    <div className={s.legend}>
      <label className={s.layerRow}>
        <input type="checkbox" checked={layers.lidar} onChange={() => toggleLayer("lidar")} />
        lidar
      </label>
      <label className={s.layerRow}>
        <input type="checkbox" checked={layers.radarDet} onChange={() => toggleLayer("radarDet")} />
        radar-det
      </label>
      <label className={s.layerRow}>
        <input type="checkbox" checked={layers.radarObj} onChange={() => toggleLayer("radarObj")} />
        radar-obj
      </label>
      <label className={s.layerRow}>
        <input type="checkbox" checked={layers.depth} onChange={() => toggleLayer("depth")} />
        depth
      </label>
      <select
        className={s.colorSelect}
        value={colorBy}
        onChange={(e) => setColorBy(e.target.value as LidarColorBy)}
      >
        {COLOR_BY_OPTS.map((o) => (
          <option key={o} value={o}>
            colour: {o}
          </option>
        ))}
      </select>
    </div>
  );
}

// ---- 2D top-down BEV --------------------------------------------------------
// Project lidar XY (sensor frame ≈ base_link XY for a level mount) into a 200×200
// SVG with range rings, crosshair, height-coloured points and a faint sweep line.
const VIEW = 200;
const CENTER = VIEW / 2;
const MAX_RANGE_M = 50; // outer ring
const SCALE = (CENTER - 4) / MAX_RANGE_M;

function heightColor(z: number): string {
  // mirror colorBy height ramp in a cheap 3-band form for the SVG
  if (z < -0.5) return "#1f8fb0";
  if (z < 1.5) return "#34d399";
  return "#fbbf24";
}

function Bev2D({ frame }: { frame: CloudFrame | null }) {
  const pts = useMemo(() => {
    if (!frame || frame.count === 0) return [] as { x: number; y: number; c: string }[];
    const out: { x: number; y: number; c: string }[] = [];
    const { xyz, count } = frame;
    // decimate to keep the SVG light (~2000 points max)
    const step = Math.max(1, Math.ceil(count / 2000));
    for (let i = 0; i < count; i += step) {
      const X = xyz[i * 3]; // forward (+x)
      const Y = xyz[i * 3 + 1]; // port (+y)
      const Z = xyz[i * 3 + 2];
      // screen: +x(forward) → up; +y(port) → left. y-down svg.
      const sx = CENTER - Y * SCALE;
      const sy = CENTER - X * SCALE;
      if (sx < 0 || sx > VIEW || sy < 0 || sy > VIEW) continue;
      out.push({ x: sx, y: sy, c: heightColor(Z) });
    }
    return out;
  }, [frame]);

  return (
    <svg className={s.bev} viewBox={`0 0 ${VIEW} ${VIEW}`} preserveAspectRatio="xMidYMid meet">
      <defs>
        <radialGradient id="bevbg" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#0a1626" />
          <stop offset="100%" stopColor="#070e1a" />
        </radialGradient>
      </defs>
      <rect x={0} y={0} width={VIEW} height={VIEW} fill="url(#bevbg)" />
      {/* range rings: 12.5 / 25 / 37.5 / 50 m */}
      {[12.5, 25, 37.5, 50].map((r) => (
        <circle
          key={r}
          cx={CENTER}
          cy={CENTER}
          r={r * SCALE}
          fill="none"
          stroke="#13243a"
          strokeWidth={0.6}
        />
      ))}
      {/* crosshair axes */}
      <line x1={CENTER} y1={4} x2={CENTER} y2={VIEW - 4} stroke="#13243a" strokeWidth={0.6} />
      <line x1={4} y1={CENTER} x2={VIEW - 4} y2={CENTER} stroke="#13243a" strokeWidth={0.6} />
      {/* faint decorative sweep line (top) */}
      <line
        x1={CENTER}
        y1={CENTER}
        x2={CENTER}
        y2={6}
        stroke="rgba(34,211,238,0.4)"
        strokeWidth={1}
      />
      {/* points */}
      {pts.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={0.9} fill={p.c} />
      ))}
      {/* vessel arrow (bow +x → up) */}
      <g transform={`translate(${CENTER} ${CENTER})`}>
        <path d="M0 -7 L4 5 L0 2 L-4 5 Z" fill="#a5f3fc" />
      </g>
      {/* range labels */}
      <text x={CENTER + 2} y={CENTER - 25 * SCALE + 8} fontSize={5} fill="#3a4f63" fontFamily="var(--font-mono)">
        25m
      </text>
      <text x={CENTER + 2} y={CENTER - 50 * SCALE + 8} fontSize={5} fill="#3a4f63" fontFamily="var(--font-mono)">
        50m
      </text>
    </svg>
  );
}
