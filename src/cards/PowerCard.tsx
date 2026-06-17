import CardShell from "./shared/CardShell";
import { CARD_META } from "./shared/cardMeta";
import StatTile from "./shared/StatTile";
import MeterBar from "./shared/MeterBar";
import MiniChart from "./shared/MiniChart";
import { PowerIcon } from "./shared/icons";
import { useTelemetryRow, useSeriesWindow } from "../state/hooks";
import { f } from "../util/format";

// Power / Inverter card (panel-spec §4.8, bag-reference §8).
// Real data: /usv/telemetry JSON → bms_v (DC bus V), bms_c (signed A),
// temp_c (controller °C), temp_m (motor °C). The mockup's AC-out volts and
// inverter-load % have NO real bag source → rendered "n/a", never fabricated.
const CYAN = "#22d3ee";
const AMBER = "#fbbf24";

export default function PowerCard() {
  const m = CARD_META.power;
  const row = useTelemetryRow();
  // 90 s right-anchored DC bus voltage window for the bottom chart.
  const volt = useSeriesWindow("telemetry", ["bms_v"], 90);

  // At t=0 the BMS is not energised (idle/disarmed boat) → bms_v ≈ 0. Show the
  // real value, not a placeholder 48 V.
  const dcV = row?.bms_v ?? null;
  const cur = row?.bms_c ?? null;
  const tempC = row?.temp_c ?? null;

  return (
    <CardShell
      cardKey="power"
      accent={m.accent}
      title={m.title}
      subtitle={m.subtitle}
      topicChip={m.chip}
      flex={m.flex}
      minWidth={m.minWidth}
      icon={<PowerIcon color={m.accent} />}
      bodyStyle={{ padding: 13, gap: 9 }}
    >
      {/* 2×2 stat tiles */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 9 }}>
        <StatTile label="DC BUS" value={f(dcV)} unit="V" color={CYAN} />
        {/* No AC-out telemetry in the bag → n/a, never synthesized. */}
        <StatTile label="AC OUT" value="n/a" color="var(--text-3)" />
        <StatTile label="CURRENT" value={f(cur)} unit="A" color={AMBER} />
        <StatTile label="TEMP" value={f(tempC)} unit="°C" />
      </div>

      {/* Inverter load: no real load signal in the bag → fraction null = "n/a". */}
      <MeterBar
        label="INVERTER LOAD"
        fraction={null}
        value="n/a"
        color="#fb923c"
        gradientTo={AMBER}
      />

      {/* DC bus voltage rolling trace (90 s window). */}
      <div
        style={{
          fontFamily: "var(--font-mono)",
          fontSize: 9.5,
          letterSpacing: 0.5,
          color: "var(--text-3)",
          textTransform: "uppercase",
          marginTop: 2,
        }}
      >
        DC BUS V
      </div>
      <MiniChart
        data={volt}
        series={[{ key: "bms_v", color: CYAN }]}
        height={56}
        yRange={[0, 60]}
      />
    </CardShell>
  );
}
