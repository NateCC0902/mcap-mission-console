import { useBag } from "../state/bagStore";
import { useClock, tSecRel } from "../state/clockStore";
import { useSeriesValue } from "../state/hooks";
import { fmtBytes, fmtInt, fmtT } from "../util/format";
import { barOf, fillBars } from "../util/comms";
import Bars from "../cards/shared/Bars";
import { FileIcon, WifiIcon } from "../cards/shared/icons";
import styles from "./Header.module.css";

function Logo() {
  return (
    <svg width={38} height={38} viewBox="0 0 38 38" aria-hidden>
      <path
        d="M19 2 L34 10.5 L34 27.5 L19 36 L4 27.5 L4 10.5 Z"
        fill="none"
        stroke="#22d3ee"
        strokeWidth={1.4}
        opacity={0.55}
      />
      <path
        d="M19 6 L30 12.5 L30 25.5 L19 32 L8 25.5 L8 12.5 Z"
        fill="rgba(34,211,238,0.07)"
        stroke="#2dd4bf"
        strokeWidth={1}
      />
      <path d="M11 24 Q19 14 27 24" fill="none" stroke="#22d3ee" strokeWidth={1.6} />
      <circle cx="19" cy="22" r="2" fill="#22d3ee" />
    </svg>
  );
}

export default function Header() {
  const summary = useBag((s) => s.summary);
  const cur = useClock(tSecRel);
  const signal = useSeriesValue("wifi", "signal_dbm");
  const bars = signal != null ? barOf(signal) : 0;
  const fills = fillBars(bars);

  return (
    <header className={styles.header}>
      <div className={styles.logoGroup}>
        <Logo />
        <div>
          <div className={styles.title}>
            NCKU <span className={styles.usv}>USV</span> Sensor Console
          </div>
          <div className={styles.subtitle}>
            Autonomous Surface Vessel · National Cheng Kung University
          </div>
        </div>
      </div>

      {summary && (
        <div className={styles.fileChip}>
          <FileIcon />
          <div>
            <div className={styles.fileName}>{summary.fileName}</div>
            <div className={styles.fileMeta}>
              {fmtBytes(summary.fileSize)} · {summary.channelCount} topics ·{" "}
              {fmtInt(summary.messageCount)} messages · MCAP
            </div>
          </div>
        </div>
      )}

      <div className={styles.spacer} />

      <div className={styles.commsChip}>
        <WifiIcon size={15} color="#22d3ee" />
        <Bars fills={fills} />
        <div>
          <div className={styles.commsActive}>{signal != null ? "Wi-Fi" : "n/a"}</div>
          <div className={styles.commsRssi}>{signal != null ? `${Math.round(signal)} dBm` : "—"}</div>
        </div>
      </div>

      <div className={styles.missionGroup}>
        <div className={styles.missionTime}>
          <div className={styles.missionLabel}>MISSION TIME</div>
          <div className={styles.missionValue}>T+ {fmtT(cur)}</div>
        </div>
        <div className={styles.recBadge}>
          <span className={styles.recDot} />
          <span className={styles.recText}>REC · PLAYBACK</span>
        </div>
      </div>
    </header>
  );
}
