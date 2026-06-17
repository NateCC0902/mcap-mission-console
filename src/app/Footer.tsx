import { useRef } from "react";
import { useClock, tSecRel } from "../state/clockStore";
import { useMarkers } from "../state/hooks";
import { fmtT } from "../util/format";
import styles from "./Footer.module.css";

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

function RestartIcon() {
  return (
    <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 3v4h4" />
    </svg>
  );
}
function SkipIcon({ back }: { back?: boolean }) {
  const d = back ? "M11 5 4 12l7 7zM20 5l-7 7 7 7z" : "M13 5l7 7-7 7zM4 5l7 7-7 7z";
  return (
    <svg width={15} height={15} viewBox="0 0 24 24" fill="currentColor">
      <path d={d} />
    </svg>
  );
}

export default function Footer() {
  const trackRef = useRef<HTMLDivElement>(null);
  const cur = useClock(tSecRel);
  const playing = useClock((s) => s.playing);
  const speed = useClock((s) => s.speed);
  const durationNs = useClock((s) => s.durationNs);
  const startNs = useClock((s) => s.startNs);
  const restart = useClock((s) => s.restart);
  const back = useClock((s) => s.back);
  const fwd = useClock((s) => s.fwd);
  const togglePlay = useClock((s) => s.togglePlay);
  const cycleSpeed = useClock((s) => s.cycleSpeed);
  const seekNs = useClock((s) => s.seekNs);
  const markers = useMarkers();

  const durSec = Number(durationNs) / 1e9;
  const frac = durSec > 0 ? clamp01(cur / durSec) : 0;

  function onScrubDown(e: React.MouseEvent) {
    const track = trackRef.current;
    if (!track || durationNs <= 0n) return;
    const rect = track.getBoundingClientRect();
    const seekFromX = (cx: number) => {
      const p = clamp01((cx - rect.left) / rect.width);
      seekNs(startNs + BigInt(Math.round(p * Number(durationNs))));
    };
    seekFromX(e.clientX);
    const move = (ev: MouseEvent) => seekFromX(ev.clientX);
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  }

  const markerLeft = (tNs: bigint) =>
    durationNs > 0n ? `${clamp01(Number(tNs - startNs) / Number(durationNs)) * 100}%` : "0%";

  return (
    <footer className={styles.footer}>
      <div className={styles.row1}>
        <div className={styles.transport}>
          <button className={styles.btn} onClick={restart} title="Restart">
            <RestartIcon />
          </button>
          <button className={styles.btn} onClick={back} title="Back 5s">
            <SkipIcon back />
          </button>
          <button className={styles.playBtn} onClick={togglePlay} title={playing ? "Pause" : "Play"}>
            {playing ? (
              <svg width={18} height={18} viewBox="0 0 24 24" fill="#06121e">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            ) : (
              <svg width={18} height={18} viewBox="0 0 24 24" fill="#06121e">
                <path d="M7 5l12 7-12 7z" />
              </svg>
            )}
          </button>
          <button className={styles.btn} onClick={fwd} title="Forward 5s">
            <SkipIcon />
          </button>
          <button className={styles.speedBtn} onClick={cycleSpeed} title="Playback speed">
            {speed}×
          </button>
        </div>

        <div className={styles.curTime}>{fmtT(cur)}</div>

        <div className={styles.scrubber}>
          <div className={styles.track} ref={trackRef} onMouseDown={onScrubDown}>
            <div className={styles.fill} style={{ width: `${frac * 100}%` }} />
          </div>
          <div className={styles.playhead} style={{ left: `${frac * 100}%` }} />
          {markers.map((m, i) => (
            <button
              key={i}
              className={styles.marker}
              style={{ left: markerLeft(m.tNs), background: m.color }}
              title={m.label}
              onClick={() => seekNs(m.tNs)}
            />
          ))}
        </div>

        <div className={styles.dur}>{fmtT(durSec)}</div>
      </div>

      {markers.length > 0 && (
        <div className={styles.legend}>
          {markers.map((m, i) => (
            <span key={i} className={styles.legendItem} onClick={() => seekNs(m.tNs)}>
              <span className={styles.legendDot} style={{ background: m.color }} />
              {fmtT(Number(m.tNs - startNs) / 1e9)} · {m.label}
            </span>
          ))}
        </div>
      )}
    </footer>
  );
}
