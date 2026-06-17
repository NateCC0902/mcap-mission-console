import { useEffect, useLayoutEffect, useRef } from "react";
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import type { WindowedSeries } from "../../state/series";

// ============================================================================
// Imperative uPlot wrapper (tech-notes.md §7). Created ONCE; `setData` on data
// change, `setSize` via ResizeObserver. Charts are right-anchored rolling
// windows ending at the playhead (the data is already windowed by
// useSeriesWindow), so the playhead is the right edge — no cursor sync needed.
// ============================================================================

export interface ChartSeries {
  key: string; // column name in WindowedSeries.cols
  color: string;
  width?: number;
}

interface MiniChartProps {
  data: WindowedSeries;
  series: ChartSeries[];
  height?: number;
  /** fixed [min,max] y-range; omit for auto */
  yRange?: [number, number];
  /** optional baseline (e.g. midline at 0) */
  baseline?: number;
}

function toAligned(data: WindowedSeries, series: ChartSeries[]): uPlot.AlignedData {
  const xs = Array.from(data.xs);
  const cols = series.map((s) => {
    const arr = data.cols[s.key];
    return arr ? Array.from(arr) : new Array(xs.length).fill(null);
  });
  return [xs, ...cols] as uPlot.AlignedData;
}

export default function MiniChart({ data, series, height = 70, yRange, baseline }: MiniChartProps) {
  const elRef = useRef<HTMLDivElement>(null);
  const uRef = useRef<uPlot | null>(null);

  // create once
  useLayoutEffect(() => {
    const el = elRef.current;
    if (!el) return;
    const opts: uPlot.Options = {
      width: el.clientWidth || 300,
      height,
      pxAlign: false,
      cursor: { show: false },
      legend: { show: false },
      scales: {
        x: { time: false },
        y: yRange ? { range: yRange } : {},
      },
      axes: [
        { show: false },
        { show: false },
      ],
      series: [
        {},
        ...series.map((s) => ({
          stroke: s.color,
          width: s.width ?? 1.3,
          points: { show: false },
          spanGaps: true, // bridge NaN gaps (interleaved series like /wifi/*)
          ...(baseline != null ? { fill: undefined } : {}),
        })),
      ],
    };
    const u = new uPlot(opts, toAligned(data, series), el);
    uRef.current = u;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth > 0) u.setSize({ width: el.clientWidth, height });
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      u.destroy();
      uRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // update data
  useEffect(() => {
    uRef.current?.setData(toAligned(data, series));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, series]);

  return <div ref={elRef} style={{ width: "100%", height }} />;
}
