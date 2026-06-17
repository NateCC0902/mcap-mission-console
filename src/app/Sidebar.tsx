import type { CardKey, TopicCategory } from "../bag/types";
import { useUi, rowVisible, sectionVis, type Filter } from "../state/uiStore";
import { CARD_ICONS, EyeIcon, EyeOffIcon, DragGrip } from "../cards/shared/icons";
import styles from "./Sidebar.module.css";

interface RowMeta {
  label: string;
  sub: string;
  warn?: boolean; // amber status dot (radar)
}

const ROW_META: Record<CardKey, RowMeta> = {
  gnss: { label: "GNSS / RTK", sub: "EVK-F9P · MA752" },
  imu: { label: "IMU / AHRS", sub: "3DM-GX3-25" },
  camera: { label: "Stereo Camera", sub: "OAK-D S2" },
  lidar: { label: "LiDAR", sub: "Ouster OS0" },
  radar: { label: "Radar", sub: "ARS548 RDI", warn: true },
  sonar: { label: "Echosounder", sub: "Ping2" },
  prop: { label: "Propulsion", sub: "2 Motor · 2 Thruster" },
  power: { label: "Power / Inverter", sub: "NTS-300-148" },
  comms: { label: "Comms / Link", sub: "Wi-Fi · LTE" },
  system: { label: "Compute", sub: "Jetson · PCAN · CAN-A" },
  log: { label: "Message Stream", sub: "Raw MCAP" },
};

const GROUPS: { cat: TopicCategory; label: string; rows: CardKey[] }[] = [
  { cat: "nav", label: "NAVIGATION", rows: ["gnss", "imu"] },
  { cat: "perc", label: "PERCEPTION", rows: ["camera", "lidar", "radar", "sonar"] },
  { cat: "drive", label: "DRIVE", rows: ["prop"] },
  { cat: "sys", label: "SYSTEM", rows: ["power", "comms", "system", "log"] },
];

const CHIPS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "nav", label: "Nav" },
  { key: "perc", label: "Perception" },
  { key: "drive", label: "Drive" },
  { key: "sys", label: "System" },
];

export default function Sidebar() {
  const filter = useUi((s) => s.filter);
  const setFilter = useUi((s) => s.setFilter);
  const show = useUi((s) => s.show);
  const toggleShow = useUi((s) => s.toggleShow);
  const secVis = sectionVis(filter);

  const shownCount = Object.values(show).filter(Boolean).length;

  return (
    <aside className={styles.sidebar}>
      <div className={styles.filterBlock}>
        <div className={styles.sectionTitle}>SENSOR MODULES</div>
        <div className={styles.chipRow}>
          {CHIPS.map((c) => (
            <button
              key={c.key}
              className={`${styles.chip} ${filter === c.key ? styles.chipActive : ""}`}
              onClick={() => setFilter(c.key)}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.rowList}>
        {GROUPS.map(
          (g) =>
            secVis[g.cat] && (
              <div key={g.cat}>
                <div className={styles.groupHeader}>{g.label}</div>
                {g.rows.map((key) => {
                  if (!rowVisible(filter, key)) return null;
                  const meta = ROW_META[key];
                  const Icon = CARD_ICONS[key];
                  const on = show[key];
                  const dotColor = meta.warn ? "var(--amber)" : "var(--green)";
                  return (
                    <div key={key} className={styles.row} onClick={() => toggleShow(key)}>
                      {on && <span className={styles.activeBar} />}
                      <span
                        className={styles.statusDot}
                        style={{ background: dotColor, boxShadow: `0 0 7px ${dotColor}` }}
                      />
                      <span className={styles.rowIcon}>
                        <Icon size={15} color="#7d93ad" />
                      </span>
                      <div className={styles.rowLabelBlock}>
                        <div className={styles.rowLabel}>{meta.label}</div>
                        <div className={styles.rowSub}>{meta.sub}</div>
                      </div>
                      {on ? <EyeIcon /> : <EyeOffIcon />}
                    </div>
                  );
                })}
              </div>
            ),
        )}
      </div>

      <div className={styles.footer}>
        <div className={styles.statusLine}>
          <span className={styles.footDot} />
          <span>{shownCount} / 11 modules shown</span>
        </div>
        <div className={styles.hintLine}>
          <DragGrip size={11} color="#3a4f63" />
          <span>drag cards to rearrange</span>
        </div>
      </div>
    </aside>
  );
}
