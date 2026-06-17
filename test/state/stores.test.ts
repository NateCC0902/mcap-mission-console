import { beforeEach, describe, expect, it } from "vitest";
import { useClock } from "../../src/state/clockStore";
import { useUi, rowVisible, sectionVis, DEFAULT_ORDER } from "../../src/state/uiStore";
import { sampleIdx, valueAt, windowSlice } from "../../src/state/series";
import type { SeriesTable } from "../../src/bag/types";

describe("clockStore", () => {
  beforeEach(() => {
    useClock.setState({ tNs: 0n, playing: false, speed: 1, startNs: 0n, durationNs: 0n, loop: false });
  });

  it("cycles speed 1→2→4→8→1", () => {
    const seq: number[] = [];
    for (let i = 0; i < 4; i++) {
      useClock.getState().cycleSpeed();
      seq.push(useClock.getState().speed);
    }
    expect(seq).toEqual([2, 4, 8, 1]);
  });

  it("nudge(+5s) clamps to [start, start+duration]", () => {
    useClock.getState().setBounds(0n, 10_000_000_000n); // 10 s
    useClock.getState().fwd(); // +5 s
    expect(useClock.getState().tNs).toBe(5_000_000_000n);
    useClock.getState().fwd(); // +5 s → clamp at end
    expect(useClock.getState().tNs).toBe(10_000_000_000n);
    useClock.getState().back();
    useClock.getState().back();
    useClock.getState().back(); // -15 s → clamp at start
    expect(useClock.getState().tNs).toBe(0n);
  });

  it("tick advances by 100ms × speed and stops at end", () => {
    useClock.getState().setBounds(0n, 1_000_000_000n);
    useClock.getState().play();
    useClock.getState().setSpeed(2);
    useClock.getState().tick();
    expect(useClock.getState().tNs).toBe(200_000_000n); // 100ms × 2
    // jump near the end then tick → clamp + pause
    useClock.getState().setTNs(950_000_000n);
    useClock.getState().tick();
    expect(useClock.getState().tNs).toBe(1_000_000_000n);
    expect(useClock.getState().playing).toBe(false);
  });

  it("seek pauses playback", () => {
    useClock.getState().setBounds(0n, 10_000_000_000n);
    useClock.getState().play();
    useClock.getState().seekNs(3_000_000_000n);
    expect(useClock.getState().playing).toBe(false);
    expect(useClock.getState().tNs).toBe(3_000_000_000n);
  });
});

describe("uiStore", () => {
  beforeEach(() => {
    useUi.setState({ order: [...DEFAULT_ORDER], filter: "all", show: Object.fromEntries(DEFAULT_ORDER.map((k) => [k, true])) as never });
  });

  it("reorder moves src to target's index (after removal)", () => {
    // DEFAULT_ORDER = [gnss, camera, imu, ...]; drop gnss onto imu
    useUi.getState().reorder("gnss", "imu");
    const order = useUi.getState().order;
    expect(order[0]).toBe("camera");
    expect(order.indexOf("gnss")).toBeLessThan(order.indexOf("imu"));
  });

  it("rowVisible + sectionVis derive from filter", () => {
    expect(rowVisible("all", "prop")).toBe(true);
    expect(rowVisible("nav", "prop")).toBe(false);
    expect(rowVisible("drive", "prop")).toBe(true);
    expect(sectionVis("perc")).toEqual({ nav: false, perc: true, drive: false, sys: false });
    expect(sectionVis("all")).toEqual({ nav: true, perc: true, drive: true, sys: true });
  });

  it("toggleShow flips a card", () => {
    useUi.getState().toggleShow("lidar");
    expect(useUi.getState().show.lidar).toBe(false);
    useUi.getState().toggleShow("lidar");
    expect(useUi.getState().show.lidar).toBe(true);
  });
});

describe("series lookup", () => {
  const table: SeriesTable = {
    t: new Float64Array([0, 100, 200, 300]),
    cols: { v: new Float64Array([10, 20, 30, 40]) },
  };

  it("sampleIdx finds the largest index ≤ t", () => {
    expect(sampleIdx(table.t, -5)).toBe(0); // before first → 0
    expect(sampleIdx(table.t, 150)).toBe(1);
    expect(sampleIdx(table.t, 200)).toBe(2); // exact hit
    expect(sampleIdx(table.t, 9999)).toBe(3); // after last
    expect(sampleIdx(new Float64Array(0), 5)).toBe(-1);
  });

  it("valueAt returns the nearest sample value", () => {
    expect(valueAt(table, "v", 150)).toBe(20);
    expect(valueAt(table, "v", 300)).toBe(40);
    expect(valueAt(table, "missing", 150)).toBe(null);
    expect(valueAt(undefined, "v", 0)).toBe(null);
  });

  it("windowSlice returns a right-anchored window in seconds", () => {
    const big: SeriesTable = {
      t: new Float64Array(Array.from({ length: 10 }, (_, i) => i * 1e9)), // 0..9 s
      cols: { v: new Float64Array(Array.from({ length: 10 }, (_, i) => i)) },
    };
    const w = windowSlice(big, ["v"], 9e9, 3); // last 3 s ending at 9 s
    expect(w.xs[w.xs.length - 1]).toBeCloseTo(9);
    expect(w.xs[0]).toBeGreaterThanOrEqual(6);
    expect(w.cols.v[w.cols.v.length - 1]).toBe(9);
  });
});
