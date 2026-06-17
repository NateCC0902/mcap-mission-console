import type { CSSProperties } from "react";
import styles from "./shared.module.css";

// Inset stat tile: small label + mono value (panel-spec §4.1/4.3/4.8 etc).
interface StatTileProps {
  label: string;
  value: string;
  unit?: string;
  /** value colour (default body) */
  color?: string;
  big?: boolean;
  style?: CSSProperties;
}

export default function StatTile({ label, value, unit, color, big, style }: StatTileProps) {
  return (
    <div className={styles.statTile} style={style}>
      <div className={styles.statLabel}>{label}</div>
      <div className={styles.statValue} style={{ color, fontSize: big ? 22 : undefined }}>
        {value}
        {unit && <span className={styles.statUnit}> {unit}</span>}
      </div>
    </div>
  );
}
