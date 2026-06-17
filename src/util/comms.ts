// Wi-Fi signal → bar logic (panel-spec §6d comms). Real bag has Wi-Fi only.

const INACTIVE_BAR = "#1c3047";

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** RSSI (dBm) → 0..4 bars across [lo,hi]. */
export function barOf(rssi: number, lo = -85, hi = -45): number {
  return clamp(Math.round(((rssi - lo) / (hi - lo)) * 4), 0, 4);
}

/** bar count → quality colour. */
export function qual(bars: number): string {
  return bars >= 3 ? "#34d399" : bars >= 2 ? "#fbbf24" : "#f87171";
}

/** per-bar fill colours (1..4); lit bars use the quality colour. */
export function fillBars(bars: number): [string, string, string, string] {
  const q = qual(bars);
  return [1, 2, 3, 4].map((i) => (i <= bars ? q : INACTIVE_BAR)) as [
    string,
    string,
    string,
    string,
  ];
}
