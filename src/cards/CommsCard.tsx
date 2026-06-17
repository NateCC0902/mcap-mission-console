import CardShell from "./shared/CardShell";
import { CARD_META } from "./shared/cardMeta";
import Bars from "./shared/Bars";
import MiniChart from "./shared/MiniChart";
import { CommsIcon } from "./shared/icons";
import { useSeriesValue, useSeriesWindow } from "../state/hooks";
import { barOf, qual, fillBars } from "../util/comms";
import { f } from "../util/format";
import css from "./CommsCard.module.css";

// Comms / Telemetry Link (panel-spec §4.9 · bag-reference §2).
// The bag carries Wi-Fi only (/wifi/{signal_dbm,quality_pct,bitrate_mbps},
// interleaved → read each field via useSeriesValue). There is NO LTE topic and
// NO RTT / uplink-bitrate channel, so those readouts render n/a — never faked.
export default function CommsCard() {
  const m = CARD_META.comms;

  const signalDbm = useSeriesValue("wifi", "signal_dbm");
  const bitrateMbps = useSeriesValue("wifi", "bitrate_mbps");
  const sig = useSeriesWindow("wifi", ["signal_dbm"], 90);

  const haveSig = signalDbm != null;
  const bars = haveSig ? barOf(signalDbm) : 0;
  const fills = fillBars(bars);
  const color = qual(bars);
  const rssiTxt = haveSig ? `${f(signalDbm, 0)} dBm` : "-- dBm";

  return (
    <CardShell
      cardKey="comms"
      accent={m.accent}
      title={m.title}
      subtitle={m.subtitle}
      topicChip={m.chip}
      flex={m.flex}
      minWidth={m.minWidth}
      icon={<CommsIcon color={m.accent} />}
      bodyClassName={css.body}
    >
      {/* 1 — active uplink card */}
      <div className={css.uplink}>
        <Bars fills={fills} width={40} height={26} />
        <div className={css.uplinkMid}>
          <div className={css.uplinkTop}>
            <span className={css.uplinkName}>Wi-Fi</span>
            <span className={css.pill}>Active Uplink</span>
          </div>
          <div className={css.uplinkSub}>
            {bars}/4 bars · {rssiTxt}
          </div>
        </div>
        <div className={css.uplinkRtt}>
          {/* no RTT channel in the bag */}
          <div className={css.rttVal}>n/a</div>
          <div className={css.rttUnit}>ms RTT</div>
        </div>
      </div>

      {/* 2 — two link cards: Wi-Fi (real) + LTE (n/a, greyed) */}
      <div className={css.links}>
        <div className={css.link}>
          <span className={css.linkBar} style={{ background: "var(--green)" }} />
          <span className={css.linkIcon} style={{ color }}>
            <CommsIcon size={16} color={color} />
          </span>
          <div className={css.linkMid}>
            <div className={css.linkName}>Wi-Fi</div>
            <div className={css.linkSsid}>NCKU-USV-5G</div>
          </div>
          <div className={css.linkRight}>
            <Bars fills={fills} width={22} height={15} />
            <div className={css.linkRssi}>{rssiTxt}</div>
          </div>
        </div>

        <div className={`${css.link} ${css.linkInactive}`}>
          <span className={css.linkBar} style={{ background: "var(--text-3)" }} />
          <span className={css.linkIcon}>
            <CommsIcon size={16} />
          </span>
          <div className={css.linkMid}>
            <div className={css.linkName}>LTE</div>
            <div className={css.linkSsid}>Chunghwa B3</div>
          </div>
          <div className={css.linkRight}>
            <Bars fills={["#1c3047", "#1c3047", "#1c3047", "#1c3047"]} width={22} height={15} />
            <div className={css.linkRssi}>n/a</div>
          </div>
        </div>
      </div>

      {/* 3 — bottom row: down / up / signal chart */}
      <div className={css.bottom}>
        <div className={css.thru}>
          <div className={css.thruLabel}>↓ Down</div>
          <div className={css.thruVal} style={{ color: "var(--cyan)" }}>
            {f(bitrateMbps, 1)}
            <span className={css.thruUnit}> Mbps</span>
          </div>
        </div>
        <div className={css.thru}>
          <div className={css.thruLabel}>↑ Up</div>
          {/* no uplink-bitrate channel in the bag */}
          <div className={css.thruVal} style={{ color: "var(--text-3)" }}>
            n/a
          </div>
        </div>
        <div className={css.chart}>
          <div className={css.chartHead}>
            <span className={css.chartLabel}>Signal</span>
            <span className={css.chartVal}>{rssiTxt} · 90s</span>
          </div>
          <div className={css.chartBody}>
            <MiniChart
              data={sig}
              series={[{ key: "signal_dbm", color: "#34d399" }]}
              height={42}
              yRange={[-90, -40]}
            />
          </div>
        </div>
      </div>
    </CardShell>
  );
}
