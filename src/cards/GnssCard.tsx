import { useMemo } from "react";
import type { CSSProperties } from "react";
import CardShell from "./shared/CardShell";
import StatTile from "./shared/StatTile";
import { CARD_META } from "./shared/cardMeta";
import { GnssIcon } from "./shared/icons";
import { useGroupRow, useSeriesValue, useSeriesWindow } from "../state/hooks";
import { useUi } from "../state/uiStore";
import { isValidFix, sogCog, toKnots } from "../util/geo";
import { f, wrap360 } from "../util/format";

// ─── Map projection geometry (panel-spec §4.1) ────────────────────────────
const VW = 640;
const VH = 300;
const PAD = 30;

/** Project the windowed lat/lon track into the 0..640 × 0..300 SVG viewport.
 *  Auto-fits bounds with PAD; Y is flipped (north = up). Uses a single uniform
 *  scale so the track keeps its true aspect ratio. Returns null until there are
 *  ≥2 valid points to span. */
function projectTrack(lat: Float64Array, lon: Float64Array) {
  // Collect only valid (non-zero) fixes — the (0,0) NO_FIX samples must not drag bounds.
  const pts: { lat: number; lon: number }[] = [];
  for (let i = 0; i < lat.length; i++) {
    const la = lat[i];
    const lo = lon[i];
    if (Number.isFinite(la) && Number.isFinite(lo) && !(la === 0 && lo === 0)) {
      pts.push({ lat: la, lon: lo });
    }
  }
  if (pts.length === 0) return null;

  // East-metres factor folds longitude→x at the track-centre latitude so the
  // projection is roughly conformal (matches deltaMeters in util/geo).
  const lat0 = pts[Math.floor(pts.length / 2)].lat;
  const cosLat = Math.cos((lat0 * Math.PI) / 180);
  const ex = (lo: number) => lo * cosLat; // east axis
  const ny = (la: number) => la; // north axis

  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const p of pts) {
    const x = ex(p.lon);
    const y = ny(p.lat);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  const spanX = maxX - minX || 1e-9;
  const spanY = maxY - minY || 1e-9;
  const sc = Math.min((VW - 2 * PAD) / spanX, (VH - 2 * PAD) / spanY);
  // Centre the fitted track within the viewport.
  const offX = (VW - spanX * sc) / 2;
  const offY = (VH - spanY * sc) / 2;

  const px = (lo: number) => offX + (ex(lo) - minX) * sc;
  const py = (la: number) => VH - (offY + (ny(la) - minY) * sc); // flip Y

  const poly = pts.map((p) => `${px(p.lon).toFixed(1)},${py(p.lat).toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1];
  const first = pts[0];
  return {
    poly,
    x0: px(first.lon),
    y0: py(first.lat),
    mx: px(last.lon),
    my: py(last.lat),
  };
}

export default function GnssCard() {
  const m = CARD_META.gnss;
  const row = useGroupRow("gps"); // {lat,lon,alt,status,sog,cog}
  const heading = useSeriesValue("telemetry", "heading");
  const win = useSeriesWindow("gps", ["lat", "lon"], 600);
  const speedUnit = useUi((s) => s.speedUnit);
  const setSpeedUnit = useUi((s) => s.setSpeedUnit);

  const lat = row?.lat ?? NaN;
  const lon = row?.lon ?? NaN;
  const status = row?.status ?? -1;
  const valid = isValidFix(lat, lon, status);

  const track = useMemo(() => projectTrack(win.cols.lat, win.cols.lon), [win.cols.lat, win.cols.lon]);

  // SOG/COG from the last two valid fixes in the window (/gps/vel is empty, §7).
  const vel = useMemo(() => {
    const la = win.cols.lat;
    const lo = win.cols.lon;
    const xs = win.xs;
    let curI = -1;
    for (let i = la.length - 1; i >= 0; i--) {
      if (Number.isFinite(la[i]) && Number.isFinite(lo[i]) && !(la[i] === 0 && lo[i] === 0)) {
        curI = i;
        break;
      }
    }
    if (curI <= 0) return null;
    let prevI = -1;
    for (let i = curI - 1; i >= 0; i--) {
      if (Number.isFinite(la[i]) && Number.isFinite(lo[i]) && !(la[i] === 0 && lo[i] === 0)) {
        prevI = i;
        break;
      }
    }
    if (prevI < 0) return null;
    return sogCog(
      { lat: la[prevI], lon: lo[prevI], t: xs[prevI] },
      { lat: la[curI], lon: lo[curI], t: xs[curI] },
    );
  }, [win.cols.lat, win.cols.lon, win.xs]);

  const sogMs = vel?.sog ?? null;
  const sogShown = sogMs == null ? null : speedUnit === "knots" ? toKnots(sogMs) : sogMs;
  const cog = vel?.cog ?? null;
  const hdg = heading != null ? wrap360(heading) : 0;

  const badge = valid ? (
    <span style={badgeStyle("#34d399")}>
      <span style={dotStyle("#34d399")} />
      RTK FIX
    </span>
  ) : (
    <span style={badgeStyle("#f87171")}>
      <span style={dotStyle("#f87171")} />
      NO FIX
    </span>
  );

  return (
    <CardShell
      cardKey="gnss"
      accent={m.accent}
      title={m.title}
      subtitle={m.subtitle}
      topicChip={m.chip}
      flex={m.flex}
      minWidth={m.minWidth}
      icon={<GnssIcon color={m.accent} />}
      badge={badge}
      bodyStyle={{ padding: 0, flexDirection: "row", minHeight: 300 }}
    >
      {/* ── Map panel ─────────────────────────────────────────────── */}
      <div style={{ flex: 1, position: "relative", background: "var(--viz-dark-1)", minWidth: 0 }}>
        <svg viewBox={`0 0 ${VW} ${VH}`} preserveAspectRatio="xMidYMid slice" style={{ width: "100%", height: "100%", display: "block" }}>
          <defs>
            <pattern id="gnssGrid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M40 0 L0 0 0 40" fill="none" stroke="#13243a" strokeWidth="1" opacity="0.6" />
            </pattern>
          </defs>
          <rect x="0" y="0" width={VW} height={VH} fill="url(#gnssGrid)" />

          {valid && track && (
            <>
              {/* traveled track */}
              <polyline points={track.poly} fill="none" stroke="#22d3ee" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
              {/* start marker */}
              <circle cx={track.x0} cy={track.y0} r="4" fill="none" stroke="#34d399" strokeWidth="1.6" />
              {/* vessel arrow, rotated by heading */}
              <g transform={`translate(${track.mx} ${track.my})`}>
                <circle r="11" fill="rgba(34,211,238,0.12)" stroke="rgba(34,211,238,0.4)" strokeWidth="1" />
                <g transform={`rotate(${hdg.toFixed(1)})`}>
                  <path d="M0 -8 L5 7 L0 4 L-5 7 Z" fill="#22d3ee" stroke="#a5f3fc" strokeWidth="0.8" strokeLinejoin="round" />
                </g>
              </g>
            </>
          )}
        </svg>

        {/* Acquiring-fix overlay (never plot 0,0) */}
        {(!valid || !track) && (
          <div style={overlayCenter}>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--text-2)", letterSpacing: 0.5 }}>Acquiring fix…</span>
          </div>
        )}

        {/* Scale bar */}
        <div style={scaleWrap}>
          <div style={scaleBar} />
          <span style={scaleLabel}>50 m</span>
        </div>

        {/* Location label */}
        <div style={locWrap}>
          <div style={{ color: "#9fd8e6", fontWeight: 600 }}>ANPING BAY · TAINAN</div>
          <div style={{ color: "var(--text-3b)", marginTop: 2 }}>Lawnmower survey grid</div>
        </div>
      </div>

      {/* ── Stats column ──────────────────────────────────────────── */}
      <div style={{ width: 170, flexShrink: 0, background: "var(--inset-bg-alt)", padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
        <StatTile label="Latitude" value={valid ? `${f(lat, 6)}°N` : "--"} />
        <StatTile label="Longitude" value={valid ? `${f(lon, 6)}°E` : "--"} />

        <div style={{ display: "flex", gap: 8 }}>
          {/* Clicking the SOG tile toggles knots ↔ m/s (StatTile has no onClick,
              so the click handler lives on a wrapper). */}
          <div
            role="button"
            tabIndex={0}
            title="Toggle speed unit"
            onClick={() => setSpeedUnit(speedUnit === "knots" ? "m/s" : "knots")}
            style={{ flex: 1, cursor: "pointer" }}
          >
            <StatTile
              label="SOG"
              value={f(sogShown, sogShown != null && speedUnit === "m/s" ? 2 : 1)}
              unit={speedUnit}
              color="var(--cyan)"
            />
          </div>
          <StatTile label="COG" value={`${f(cog, 0)}°`} style={{ flex: 1 }} />
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          <StatTile label="Sats" value="n/a" color="var(--green)" style={{ flex: 1 }} />
          <StatTile label="HDOP" value="n/a" style={{ flex: 1 }} />
        </div>
      </div>
    </CardShell>
  );
}

// ─── Inline style helpers ─────────────────────────────────────────────────
function badgeStyle(color: string): CSSProperties {
  const isGreen = color === "#34d399";
  return {
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    fontFamily: "var(--font-mono)",
    fontSize: 10,
    color: isGreen ? "#6ee7b7" : "#f3b0b0",
    background: isGreen ? "rgba(52,211,153,0.1)" : "rgba(248,113,113,0.1)",
    border: `1px solid ${isGreen ? "rgba(52,211,153,0.25)" : "rgba(248,113,113,0.25)"}`,
    padding: "3px 8px",
    borderRadius: 7,
    flexShrink: 0,
    letterSpacing: 0.5,
  };
}

function dotStyle(color: string): CSSProperties {
  return { width: 6, height: 6, borderRadius: "50%", background: color, boxShadow: `0 0 6px ${color}` };
}

const overlayCenter: CSSProperties = {
  position: "absolute",
  inset: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  pointerEvents: "none",
};

const scaleWrap: CSSProperties = {
  position: "absolute",
  left: 12,
  bottom: 12,
  display: "flex",
  alignItems: "center",
  gap: 6,
};
const scaleBar: CSSProperties = {
  width: 44,
  height: 3,
  background: "var(--text-2)",
  borderLeft: "1px solid var(--text-2)",
  borderRight: "1px solid var(--text-2)",
  boxSizing: "content-box",
};
const scaleLabel: CSSProperties = {
  fontFamily: "var(--font-mono)",
  fontSize: 9.5,
  color: "var(--text-2)",
};

const locWrap: CSSProperties = {
  position: "absolute",
  top: 10,
  right: 12,
  textAlign: "right",
  fontFamily: "var(--font-mono)",
  fontSize: 9.5,
  lineHeight: 1.3,
};
