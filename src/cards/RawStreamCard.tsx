import type { CSSProperties } from "react";
import CardShell from "./shared/CardShell";
import { CARD_META } from "./shared/cardMeta";
import { LogIcon } from "./shared/icons";
import { useStreamRows } from "../state/hooks";
import { useBag } from "../state/bagStore";
import { useClock } from "../state/clockStore";
import { fmtT, fmtBytes } from "../util/format";
import s from "./shared/shared.module.css";

const GRID_COLS = "120px 200px 180px 90px 1fr";

const gridBase: CSSProperties = {
  display: "grid",
  gridTemplateColumns: GRID_COLS,
  alignItems: "center",
  gap: 0,
  fontFamily: "var(--font-mono)",
};

const headerRow: CSSProperties = {
  ...gridBase,
  padding: "7px 14px",
  borderBottom: "1px solid var(--border-primary)",
  fontSize: 9.5,
  color: "var(--text-3)",
  letterSpacing: "0.04em",
};

const dataRow: CSSProperties = {
  ...gridBase,
  padding: "5px 14px",
  fontSize: 11,
  borderBottom: "1px solid rgba(19,36,58,0.5)",
};

const cellEllipsis: CSSProperties = {
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
  minWidth: 0,
};

/** Estimate msgs/s from the span of timestamps in the current window. */
function estimateRate(rows: { logTimeNs: bigint }[]): number | null {
  if (rows.length < 2) return null;
  // streamWindow returns the last N messages with logTime ≤ tNs (most recent first
  // or last). Use min/max to be order-agnostic.
  let lo = rows[0].logTimeNs;
  let hi = rows[0].logTimeNs;
  for (const r of rows) {
    if (r.logTimeNs < lo) lo = r.logTimeNs;
    if (r.logTimeNs > hi) hi = r.logTimeNs;
  }
  const spanSec = Number(hi - lo) / 1e9;
  if (spanSec <= 0) return null;
  // (rows.length - 1) intervals span `spanSec` seconds.
  return (rows.length - 1) / spanSec;
}

function sizeLabel(bytes: number): string {
  if (!Number.isFinite(bytes)) return "--";
  if (bytes >= 1e3) return fmtBytes(bytes); // "{kb} KB" / "{mb} MB"
  return `${bytes} B`;
}

export default function RawStreamCard() {
  const m = CARD_META.log;
  const rows = useStreamRows(13);
  const channelCount = useBag((st) => st.summary?.channelCount);
  const startNs = useClock((st) => st.startNs);

  const subtitle =
    channelCount != null
      ? `MCAP deserialized · ${channelCount} topics`
      : "MCAP deserialized";

  const rate = estimateRate(rows);
  const rateLabel = rate != null ? `${Math.round(rate)} msg/s` : "-- msg/s";

  const headerExtra = (
    <span
      style={{
        fontFamily: "var(--font-mono)",
        fontSize: 11,
        color: "var(--text-2)",
        flexShrink: 0,
      }}
    >
      {rateLabel}
    </span>
  );

  return (
    <CardShell
      cardKey="log"
      accent={m.accent}
      title={m.title}
      subtitle={subtitle}
      topicChip={m.chip}
      flex={m.flex}
      minWidth={m.minWidth}
      icon={<LogIcon color={m.accent} />}
      headerExtra={headerExtra}
      bodyStyle={{ padding: 0 }}
    >
      {rows.length === 0 ? (
        <div className={s.empty} style={{ minHeight: 120 }}>
          Waiting for messages
        </div>
      ) : (
        <div>
          <div style={headerRow}>
            <span>LOG TIME</span>
            <span>TOPIC</span>
            <span>TYPE</span>
            <span>SIZE</span>
            <span>PAYLOAD</span>
          </div>
          {rows.map((r, i) => (
            <div key={`${r.topic}-${r.logTimeNs.toString()}-${i}`} style={dataRow}>
              <span style={{ color: "var(--text-3b)" }}>
                {fmtT(Number(r.logTimeNs - startNs) / 1e9)}
              </span>
              <span style={{ ...cellEllipsis, color: r.color }}>{r.topic}</span>
              <span style={{ ...cellEllipsis, color: "var(--text-2b)" }}>{r.type}</span>
              <span style={{ color: "var(--text-3)" }}>{sizeLabel(r.size)}</span>
              <span style={{ ...cellEllipsis, color: "var(--text-2)" }}>{r.payload}</span>
            </div>
          ))}
        </div>
      )}
    </CardShell>
  );
}
