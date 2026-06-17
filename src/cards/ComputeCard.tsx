import type { CSSProperties } from "react";
import CardShell from "./shared/CardShell";
import MeterBar from "./shared/MeterBar";
import { CARD_META } from "./shared/cardMeta";
import { SystemIcon } from "./shared/icons";
import { useTelemetryRow } from "../state/hooks";
import { f } from "../util/format";

// Compute & Bus — panel-spec §4.10, design §4.
// HONESTY CONTRACT: the bag carries NO CPU/GPU/RAM/board-temp telemetry, so the
// four meter rows (kept only so the layout matches the mockup) render an empty
// fraction and a literal "n/a" value — we never synthesise a number. What IS in
// /usv/telemetry is the connection/health flags, and those drive the real
// connectivity cards and status pills below.

const GREEN = "#34d399";
const RED = "#f87171";
const AMBER = "#fbbf24";

// A telemetry flag is "up" when present and non-zero. Missing (null row, or the
// key absent at this playhead) is reported as DOWN, not faked up.
function flagUp(row: Record<string, number> | null, key: string): boolean {
  const v = row?.[key];
  return v != null && Number.isFinite(v) && v !== 0;
}

export default function ComputeCard() {
  const m = CARD_META.system;
  const row = useTelemetryRow();

  const can = flagUp(row, "can_connected");
  const arduino = flagUp(row, "arduino_connected");
  const imu = flagUp(row, "imu_connected");
  const imuSerial = flagUp(row, "imu_serial_connected");

  // imu_age_sec is real seconds-since-last-IMU-sample. Fresh (<1s) is green,
  // stale is amber; absent is "--".
  const imuAgeRaw = row?.imu_age_sec;
  const imuAge =
    imuAgeRaw != null && Number.isFinite(imuAgeRaw) ? imuAgeRaw : null;
  const imuFresh = imuAge != null && imuAge < 1;
  const imuColor = imuAge == null ? "#56697f" : imuFresh ? GREEN : AMBER;

  return (
    <CardShell
      cardKey="system"
      accent={m.accent}
      title={m.title}
      subtitle={m.subtitle}
      topicChip="/diag"
      flex={m.flex}
      minWidth={m.minWidth}
      icon={<SystemIcon color={m.accent} />}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
        {/* 4 meter rows — no source in the bag, so honest n/a (panel-spec §4.10). */}
        <MeterBar label="CPU" fraction={null} value="n/a" color="#22d3ee" />
        <MeterBar label="GPU" fraction={null} value="n/a" color="#34d399" />
        <MeterBar label="RAM" fraction={null} value="n/a" color="#a78bfa" />
        <MeterBar label="TEMP" fraction={null} value="n/a" color="#fbbf24" />

        {/* Two connectivity cards driven by the REAL telemetry flags. */}
        <div style={{ display: "flex", gap: 8, marginTop: 2 }}>
          <ConnCard label="CAN · PCAN" up={can} value={can ? "UP" : "DOWN"} />
          <ConnCard
            label="ARDUINO"
            up={arduino}
            value={arduino ? "UP" : "DOWN"}
          />
        </div>

        {/* IMU health row — real connection + serial + age in seconds. */}
        <div style={{ display: "flex", gap: 8 }}>
          <ConnCard
            label="IMU"
            up={imu}
            value={imu ? "UP" : "DOWN"}
            note={`serial ${imuSerial ? "ok" : "off"}`}
          />
          <div style={cardStyle}>
            <div style={labelStyle}>IMU AGE</div>
            <div
              style={{
                fontFamily: "var(--font-mono)",
                fontSize: 14,
                marginTop: 3,
                color: imuColor,
              }}
            >
              {imuAge == null ? "--" : f(imuAge, 2)}
              <span style={{ fontSize: 10, color: "#56697f" }}> s</span>
            </div>
          </div>
        </div>

        {/* Status pills — green dot when the real flag is up, red when down. */}
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 2 }}>
          <Pill label="CAN" up={can} />
          <Pill label="ARDUINO" up={arduino} />
          <Pill label="IMU" up={imu} />
        </div>
      </div>
    </CardShell>
  );
}

// --- small card-local primitives (not shared; layout is unique to §4.10) -----

const cardStyle: CSSProperties = {
  flex: 1,
  minWidth: 0,
  background: "var(--inset-bg)",
  border: "1px solid var(--border-primary)",
  borderRadius: 9,
  padding: "8px 10px",
};

const labelStyle: CSSProperties = {
  fontSize: 9,
  fontWeight: 600,
  letterSpacing: 0.5,
  color: "var(--text-3)",
  textTransform: "uppercase",
};

function ConnCard({
  label,
  up,
  value,
  note,
}: {
  label: string;
  up: boolean;
  value: string;
  note?: string;
}) {
  return (
    <div style={cardStyle}>
      <div style={labelStyle}>{label}</div>
      <div
        style={{
          fontFamily: "var(--font-mono)",
          fontSize: 14,
          marginTop: 3,
          color: up ? GREEN : RED,
        }}
      >
        {value}
      </div>
      {note && (
        <div
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: 9,
            color: "#56697f",
            marginTop: 2,
          }}
        >
          {note}
        </div>
      )}
    </div>
  );
}

function Pill({ label, up }: { label: string; up: boolean }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        background: up ? "rgba(52,211,153,.08)" : "rgba(248,113,113,.08)",
        border: `1px solid ${up ? "rgba(52,211,153,.25)" : "rgba(248,113,113,.25)"}`,
        borderRadius: 7,
        padding: "4px 9px",
        fontFamily: "var(--font-mono)",
        fontSize: 10,
        color: up ? "#6ee7b7" : "#f3b0b0",
      }}
    >
      <span
        style={{
          width: 6,
          height: 6,
          borderRadius: "50%",
          background: up ? GREEN : RED,
          boxShadow: `0 0 6px ${up ? GREEN : RED}`,
        }}
      />
      {label}
    </span>
  );
}
