import type { CSSProperties } from "react";
import CardShell from "./shared/CardShell";
import { CARD_META } from "./shared/cardMeta";
import MiniChart from "./shared/MiniChart";
import { PropIcon } from "./shared/icons";
import { useTelemetryRow, useSeriesWindow } from "../state/hooks";
import { f, fmtInt } from "../util/format";

// Propulsion card (panel-spec §4.7, bag-reference §8).
// Real data: /usv/telemetry JSON. Differential rear drive (OM1=port, OM2=stbd
// outboard motors) + two bow side-thrusters (target_side_left/right_pwm, µs,
// 1500 neutral..1800 max, push-only). At t=0 the boat is idle/disarmed: PWMs
// 1500, motors 0, mode≠1 → render neutral / "not armed" honestly. No
// fabrication: every readout maps to a real key, '--' when absent.
const CYAN = "#22d3ee"; // rear · port (OM1)
const GREEN = "#34d399"; // rear · stbd (OM2)
const VIOLET = "#a78bfa"; // side thrusters
const AMBER = "#fbbf24";
const WINDOW_SEC = 90;

// Side-thruster PWM (1500 neutral .. 1800 max) → 0..1 effort.
const sideFrac = (pwm: number | null): number =>
  pwm == null || !Number.isFinite(pwm) ? 0 : Math.max(0, Math.min(1, (pwm - 1500) / 300));
// Rear motor RPM → 0..1 over the ~4000 RPM gauge span.
const rpmFrac = (rpm: number | null): number =>
  rpm == null || !Number.isFinite(rpm) ? 0 : Math.max(0, Math.min(1, rpm / 4000));

const tileLabel: CSSProperties = {
  fontSize: 9,
  fontWeight: 600,
  letterSpacing: 0.5,
  textTransform: "uppercase",
  color: "var(--text-3)",
  display: "flex",
  alignItems: "center",
  gap: 5,
};
const tileVal: CSSProperties = {
  fontFamily: "var(--font-mono)",
  fontSize: 15,
  color: "#dce8f5",
  marginTop: 4,
  whiteSpace: "nowrap",
};
const tileSub: CSSProperties = {
  fontFamily: "var(--font-mono)",
  fontSize: 9.5,
  color: "var(--text-3)",
  marginTop: 4,
  whiteSpace: "nowrap",
};

interface GaugeProps {
  label: string;
  dot: string;
  value: string; // big readout (already formatted, no unit)
  unit: string;
  frac: number; // 0..1 bar fill
  barColor: string;
  sub: string; // bottom caption ("{cur} A · EZ-X20")
}

function Gauge({ label, dot, value, unit, frac, barColor, sub }: GaugeProps) {
  return (
    <div
      style={{
        background: "#0a1322",
        border: "1px solid #13243a",
        borderRadius: 9,
        padding: "9px 10px",
        minWidth: 0,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div style={tileLabel}>
        <span style={{ width: 6, height: 6, borderRadius: "50%", background: dot, flexShrink: 0 }} />
        {label}
      </div>
      <div style={tileVal}>
        {value}
        <span style={{ fontSize: 10, color: "var(--text-3)" }}> {unit}</span>
      </div>
      <div
        style={{
          height: 4,
          background: "#13243a",
          borderRadius: 2,
          overflow: "hidden",
          marginTop: 7,
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${Math.max(0, Math.min(1, frac)) * 100}%`,
            background: barColor,
            borderRadius: 2,
            transition: "width 0.12s linear",
          }}
        />
      </div>
      <div style={tileSub}>{sub}</div>
    </div>
  );
}

export default function PropulsionCard() {
  const m = CARD_META.prop;
  const row = useTelemetryRow();
  const rpmWin = useSeriesWindow("telemetry", ["om1_rpm", "om2_rpm"], WINDOW_SEC);

  // Raw keys (null until the telemetry stream is parsed at/under the playhead).
  const om1Rpm = row?.om1_rpm ?? null;
  const om2Rpm = row?.om2_rpm ?? null;
  const om1Cur = row?.om1_cur ?? null;
  const om2Cur = row?.om2_cur ?? null;
  const sideL = row?.target_side_left_pwm ?? null;
  const sideR = row?.target_side_right_pwm ?? null;

  // Arm state: mode_a/mode_b == 1 → CAN operation mode active (armed).
  const modeA = row?.mode_a ?? null;
  const modeB = row?.mode_b ?? null;
  const armed = modeA === 1 && modeB === 1;
  const motorsRunning = (row?.motors_running ?? 0) === 1;

  // ---- Thrust-map SVG geometry (118×184) ---------------------------------
  // Side thrusters: horizontal lines reaching outward from each mount, length
  // scaled by side-thruster effort. Rear motors: vertical lines rising from the
  // transom (y162) up, length scaled by RPM.
  const SIDE_MAX = 30; // px reach at full PWM
  const REAR_MAX = 56; // px reach at full RPM
  const sidePx1 = 37 - sideFrac(sideL) * SIDE_MAX; // port side line (pushes left)
  const sidePx2 = 81 + sideFrac(sideR) * SIDE_MAX; // stbd side line (pushes right)
  const rearPy = 162 - rpmFrac(om1Rpm) * REAR_MAX; // port motor (cyan)
  const rearSy = 162 - rpmFrac(om2Rpm) * REAR_MAX; // stbd motor (green)
  const throttlePct = Math.round(((rpmFrac(om1Rpm) + rpmFrac(om2Rpm)) / 2) * 100);

  const armBadge = (
    <span
      style={{
        fontFamily: "var(--font-mono)",
        fontSize: 9.5,
        fontWeight: 600,
        letterSpacing: 0.4,
        padding: "2px 8px",
        borderRadius: 999,
        color: armed ? GREEN : AMBER,
        background: armed ? `${GREEN}1c` : `${AMBER}1c`,
        border: `1px solid ${armed ? GREEN : AMBER}40`,
        whiteSpace: "nowrap",
      }}
    >
      {armed ? "ARMED" : "not armed"}
    </span>
  );

  return (
    <CardShell
      cardKey="prop"
      accent={m.accent}
      title={m.title}
      subtitle={m.subtitle}
      topicChip={m.chip}
      flex={m.flex}
      minWidth={m.minWidth}
      icon={<PropIcon color={m.accent} />}
      badge={armBadge}
      bodyStyle={{ padding: 13, flexDirection: "row", gap: 12 }}
    >
      {/* ---- Thrust-map SVG column -------------------------------------- */}
      <div
        style={{
          width: 120,
          flexShrink: 0,
          background: "#0a1322",
          border: "1px solid #13243a",
          borderRadius: 10,
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        <svg width={118} height={184} viewBox="0 0 118 184" style={{ display: "block" }}>
          {/* hull outline */}
          <path
            d="M59 12 C84 30 90 60 90 110 L90 158 C90 168 80 174 59 174 C38 174 28 168 28 158 L28 110 C28 60 34 30 59 12 Z"
            fill="none"
            stroke="#1d3756"
            strokeWidth={1.4}
          />
          {/* centerline */}
          <line x1={59} y1={20} x2={59} y2={168} stroke="#14283f" strokeWidth={1} strokeDasharray="3 4" />

          {/* side thrusters (violet) — port pushes left, stbd pushes right */}
          <line x1={37} y1={70} x2={sidePx1} y2={70} stroke={VIOLET} strokeWidth={3.5} strokeLinecap="round" />
          <line x1={81} y1={70} x2={sidePx2} y2={70} stroke={VIOLET} strokeWidth={3.5} strokeLinecap="round" />
          <circle cx={37} cy={70} r={3} fill={VIOLET} />
          <circle cx={81} cy={70} r={3} fill={VIOLET} />

          {/* rear motors (cyan port / green stbd) rising from the transom */}
          <line x1={48} y1={162} x2={48} y2={rearPy} stroke={CYAN} strokeWidth={3.5} strokeLinecap="round" />
          <line x1={70} y1={162} x2={70} y2={rearSy} stroke={GREEN} strokeWidth={3.5} strokeLinecap="round" />
          <circle cx={48} cy={162} r={3} fill={CYAN} />
          <circle cx={70} cy={162} r={3} fill={GREEN} />

          {/* BOW label */}
          <text
            x={59}
            y={29}
            textAnchor="middle"
            fontFamily="var(--font-mono)"
            fontSize={8}
            letterSpacing={1}
            fill="#56697f"
          >
            BOW
          </text>
        </svg>

        {/* overlays */}
        <div
          style={{
            position: "absolute",
            top: 8,
            left: 10,
            fontFamily: "var(--font-mono)",
            fontSize: 8.5,
            letterSpacing: 0.8,
            color: "var(--text-3)",
            textTransform: "uppercase",
          }}
        >
          Thrust Map
        </div>
        <div
          style={{
            position: "absolute",
            bottom: 8,
            left: 10,
            fontFamily: "var(--font-mono)",
            fontSize: 9,
            color: "var(--text-2)",
          }}
        >
          ▲ {throttlePct}% throttle
        </div>
      </div>

      {/* ---- Gauges column --------------------------------------------- */}
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 9 }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 9 }}>
          <Gauge
            label="REAR · PORT"
            dot={CYAN}
            value={om1Rpm == null ? "--" : fmtInt(om1Rpm)}
            unit="rpm"
            frac={rpmFrac(om1Rpm)}
            barColor={CYAN}
            sub={`${f(om1Cur)} A · EZ-X20`}
          />
          <Gauge
            label="REAR · STBD"
            dot={GREEN}
            value={om2Rpm == null ? "--" : fmtInt(om2Rpm)}
            unit="rpm"
            frac={rpmFrac(om2Rpm)}
            barColor={GREEN}
            sub={`${f(om2Cur)} A · EZ-X20`}
          />
          <Gauge
            label="SIDE · PORT"
            dot={VIOLET}
            value={sideL == null ? "--" : fmtInt(sideL)}
            unit="µs"
            frac={sideFrac(sideL)}
            barColor={VIOLET}
            sub="AQ1020 · push-only"
          />
          <Gauge
            label="SIDE · STBD"
            dot={VIOLET}
            value={sideR == null ? "--" : fmtInt(sideR)}
            unit="µs"
            frac={sideFrac(sideR)}
            barColor={VIOLET}
            sub="AQ1020 · push-only"
          />
        </div>

        {/* drive state strip */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontFamily: "var(--font-mono)",
            fontSize: 10,
            color: "var(--text-3)",
          }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: "50%",
              background: motorsRunning ? GREEN : "#33465c",
              flexShrink: 0,
            }}
          />
          <span style={{ color: motorsRunning ? GREEN : "var(--text-3)" }}>
            {motorsRunning ? "motors running" : "motors stopped"}
          </span>
          <span style={{ marginLeft: "auto" }}>
            mode {modeA == null ? "--" : f(modeA, 0)}/{modeB == null ? "--" : f(modeB, 0)}
          </span>
        </div>

        {/* RPM chart tile */}
        <div
          style={{
            background: "#0a1322",
            border: "1px solid #13243a",
            borderRadius: 9,
            padding: "8px 10px 4px",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: 9,
              letterSpacing: 0.5,
              textTransform: "uppercase",
              color: "var(--text-3)",
              marginBottom: 4,
            }}
          >
            Rear Motor RPM · {WINDOW_SEC}s
          </div>
          <MiniChart
            data={rpmWin}
            series={[
              { key: "om1_rpm", color: CYAN },
              { key: "om2_rpm", color: GREEN },
            ]}
            height={56}
            yRange={[0, 4200]}
          />
        </div>
      </div>
    </CardShell>
  );
}
