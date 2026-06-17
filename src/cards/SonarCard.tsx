import CardShell from "./shared/CardShell";
import MiniChart from "./shared/MiniChart";
import { CARD_META } from "./shared/cardMeta";
import { SonarIcon } from "./shared/icons";
import { useSeriesValue, useSeriesWindow } from "../state/hooks";
import { f } from "../util/format";

// §4.6 Echosounder — single-beam altimeter (/sonar/range), NOT bathymetry.
// Render the live range as a big teal DEPTH readout plus a rolling 90 s range
// trace. min/max/FOV are message constants (0.3–100 m, 0.436 rad); the bag has
// no confidence/temperature, so those readouts are omitted per spec.
const WINDOW_SEC = 90;
const TEAL = "#2dd4bf";
const TRACE = "#e8b07a";

export default function SonarCard() {
  const m = CARD_META.sonar;
  const range = useSeriesValue("sonar", "range"); // metres
  const win = useSeriesWindow("sonar", ["range"], WINDOW_SEC);

  return (
    <CardShell
      cardKey="sonar"
      accent={m.accent}
      title={m.title}
      subtitle={m.subtitle}
      topicChip={m.chip}
      flex={m.flex}
      minWidth={m.minWidth}
      icon={<SonarIcon color={m.accent} />}
      bodyStyle={{ padding: 0 }}
    >
      <div style={{ display: "flex", minHeight: 200 }}>
        {/* left stats column */}
        <div
          style={{
            width: 118,
            flexShrink: 0,
            borderRight: "1px solid var(--border-card)",
            padding: 12,
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          <div>
            <div
              style={{
                fontSize: 10,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "var(--text-3)",
                marginBottom: 4,
              }}
            >
              Depth
            </div>
            <div
              style={{
                fontFamily: "var(--font-display)",
                fontWeight: 600,
                fontSize: 30,
                lineHeight: 1,
                color: TEAL,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {f(range, 2)}
            </div>
            <div style={{ fontSize: 11, color: "var(--text-2)", marginTop: 3 }}>meters</div>
          </div>

          <div style={{ display: "flex", gap: 14 }}>
            <div>
              <div
                style={{
                  fontSize: 9,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: "var(--text-3)",
                  marginBottom: 2,
                }}
              >
                Min
              </div>
              <div
                style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: 13,
                  color: "var(--text-1b)",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                0.3
              </div>
            </div>
            <div>
              <div
                style={{
                  fontSize: 9,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: "var(--text-3)",
                  marginBottom: 2,
                }}
              >
                Max
              </div>
              <div
                style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: 13,
                  color: "var(--text-1b)",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                100
              </div>
            </div>
          </div>

          <div style={{ marginTop: "auto" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  background: TRACE,
                  flexShrink: 0,
                }}
              />
              <span style={{ fontSize: 11, color: "var(--text-2)" }}>single-beam</span>
            </div>
            <div style={{ fontSize: 10, color: "var(--text-3)", marginTop: 3 }}>0.3–100 m · 25° FOV</div>
          </div>
        </div>

        {/* profile panel — rolling range trace */}
        <div
          style={{
            flex: 1,
            minWidth: 0,
            position: "relative",
            background: "linear-gradient(180deg, #0c2230, #0a1626)",
            padding: 12,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div style={{ flex: 1, minHeight: 0, display: "flex", alignItems: "center" }}>
            <div style={{ width: "100%" }}>
              <MiniChart data={win} series={[{ key: "range", color: TRACE, width: 1.5 }]} height={150} />
            </div>
          </div>
          <div
            style={{
              fontSize: 10,
              letterSpacing: "0.04em",
              color: "var(--text-3)",
              fontFamily: "var(--font-mono)",
              marginTop: 6,
            }}
          >
            range · {WINDOW_SEC}s
          </div>
        </div>
      </div>
    </CardShell>
  );
}
