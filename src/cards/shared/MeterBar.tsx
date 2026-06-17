import styles from "./shared.module.css";

// Labelled meter row: fixed label + track + fill + value (panel-spec §4.8/4.10).
interface MeterBarProps {
  label: string;
  /** 0..1 fill fraction; pass null for "n/a" (no fill, dashed value) */
  fraction: number | null;
  value: string;
  color: string;
  /** optional gradient end colour (e.g. inverter load #34d399→#fbbf24) */
  gradientTo?: string;
  height?: number;
}

export default function MeterBar({ label, fraction, value, color, gradientTo, height = 7 }: MeterBarProps) {
  const pct = fraction == null ? 0 : Math.max(0, Math.min(1, fraction)) * 100;
  const background = gradientTo ? `linear-gradient(90deg, ${color}, ${gradientTo})` : color;
  return (
    <div className={styles.meterRow}>
      <div className={styles.meterLabel}>{label}</div>
      <div className={styles.meterTrack} style={{ height }}>
        <div className={styles.meterFill} style={{ width: `${pct}%`, background }} />
      </div>
      <div className={styles.meterValue} style={{ color: fraction == null ? "#56697f" : color }}>
        {value}
      </div>
    </div>
  );
}
