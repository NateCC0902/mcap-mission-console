import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

// WebGL + Web Workers don't exist in jsdom — mock the 3D canvas and the worker
// client so we can render every card and assert it survives mount with both
// live (synthetic scan) and empty data. This is the "graceful empty / no-crash"
// safety net for the React layer that tsc + the data tests can't cover.
vi.mock("../../src/panels/scene3d/Scene3D", () => ({
  default: () => <div data-testid="scene3d-mock" />,
}));
vi.mock("../../src/workers/client", () => ({
  bagClient: {
    open: vi.fn().mockResolvedValue(null),
    scanScalars: vi.fn().mockResolvedValue(null),
    frameAt: vi.fn().mockResolvedValue(null),
    cloudAt: vi.fn().mockResolvedValue(null),
    imageAt: vi.fn().mockResolvedValue(null),
    objectsAt: vi.fn().mockResolvedValue([]),
    streamWindow: vi.fn().mockResolvedValue([]),
    reset: vi.fn(),
  },
}));

import GnssCard from "../../src/cards/GnssCard";
import CameraCard from "../../src/cards/CameraCard";
import ImuCard from "../../src/cards/ImuCard";
import LidarCard from "../../src/cards/LidarCard";
import RadarCard from "../../src/cards/RadarCard";
import SonarCard from "../../src/cards/SonarCard";
import PropulsionCard from "../../src/cards/PropulsionCard";
import PowerCard from "../../src/cards/PowerCard";
import CommsCard from "../../src/cards/CommsCard";
import ComputeCard from "../../src/cards/ComputeCard";
import RawStreamCard from "../../src/cards/RawStreamCard";
import Header from "../../src/app/Header";
import Sidebar from "../../src/app/Sidebar";
import Footer from "../../src/app/Footer";
import { useBag } from "../../src/state/bagStore";
import { useClock } from "../../src/state/clockStore";
import type { ScanResult, SeriesTable, BagSummary } from "../../src/bag/types";

const START = 1781595569812841300n;
const DUR = 50_000_000_000n;

function series(cols: Record<string, number[]>): SeriesTable {
  const len = Math.max(...Object.values(cols).map((a) => a.length));
  const t = new Float64Array(len);
  for (let i = 0; i < len; i++) t[i] = i * 1e9;
  const out: Record<string, Float64Array> = {};
  for (const k in cols) out[k] = Float64Array.from(cols[k]);
  return { t, cols: out };
}

const SCAN: ScanResult = {
  startNs: START,
  tables: {
    telemetry: series({
      bms_v: [0, 48.2, 48.1],
      bms_c: [0, -1.2, -0.8],
      temp_c: [20, 21, 22],
      temp_m: [20, 23, 24],
      om1_rpm: [0, 1200, 1300],
      om2_rpm: [0, 1180, 1280],
      om1_cur: [0, 4.1, 4.3],
      om2_cur: [0, 4.0, 4.2],
      mode_a: [0, 1, 1],
      mode_b: [0, 1, 1],
      target_side_left_pwm: [1500, 1600, 1650],
      target_side_right_pwm: [1500, 1550, 1580],
      heading: [321.6, 322.1, 320.4],
      can_connected: [0, 1, 1],
      arduino_connected: [0, 1, 1],
      imu_connected: [1, 1, 1],
      imu_serial_connected: [0, 0, 0],
      imu_age_sec: [0.001, 0.002, 0.0015],
      motors_running: [0, 1, 1],
      heading_locked: [0, 0, 0],
    }),
    gps: series({
      lat: [0, 22.99, 22.991],
      lon: [0, 120.16, 120.161],
      alt: [0, 3, 3.1],
      status: [-1, 2, 2],
      sog: [0, 1.2, 1.3],
      cog: [0, 45, 47],
    }),
    imuRpy: series({ roll: [0.1, 1.2, -0.8], pitch: [0.5, 1.1, 0.3], yaw: [38, 40, 42] }),
    lidarImu: series({ ax: [-1, -0.9, -1.1], ay: [0.2, 0.3, 0.1], az: [9.88, 9.9, 9.85] }),
    sonar: series({ range: [1.39, 1.42, 1.5] }),
    wifi: series({ signal_dbm: [-52, NaN, -55], quality_pct: [NaN, 78, NaN], bitrate_mbps: [NaN, NaN, 144] }),
    radarStatus: series({ radarstatus: [1, 1, 1], blockagestatus: [36, 36, 36], voltagestatus: [0, 0, 0], temperaturestatus: [0, 0, 0] }),
  },
  markers: [
    { tNs: START + 31_000_000_000n, label: "Arduino connected", kind: "info", color: "#34d399" },
    { tNs: START + 40_000_000_000n, label: "WARNING: heading stale", kind: "warn", color: "#fbbf24" },
  ],
};

const SUMMARY: BagSummary = {
  topics: [],
  channelCount: 57,
  messageCount: 322405,
  startNs: START,
  endNs: START + DUR,
  durationSec: 50,
  fileName: "run_20260616-153915_0.mcap",
  fileSize: 6_227_000_000,
};

const CARDS: [string, React.ComponentType][] = [
  ["GnssCard", GnssCard],
  ["CameraCard", CameraCard],
  ["ImuCard", ImuCard],
  ["LidarCard", LidarCard],
  ["RadarCard", RadarCard],
  ["SonarCard", SonarCard],
  ["PropulsionCard", PropulsionCard],
  ["PowerCard", PowerCard],
  ["CommsCard", CommsCard],
  ["ComputeCard", ComputeCard],
  ["RawStreamCard", RawStreamCard],
];

describe("card + shell rendering", () => {
  beforeEach(() => {
    cleanup();
    useClock.getState().setBounds(START, DUR);
    useClock.setState({ tNs: START + 35_000_000_000n });
  });

  describe("with a live synthetic scan", () => {
    beforeEach(() => {
      useBag.setState({ status: "ready", summary: SUMMARY, scan: SCAN, scanStatus: "done", fileName: SUMMARY.fileName });
    });

    it.each(CARDS)("%s mounts without throwing and shows content", (_name, Card) => {
      const { container } = render(<Card />);
      expect(container.textContent && container.textContent.length).toBeGreaterThan(0);
    });

    it("Header shows the live file chip + mission time", () => {
      const { container } = render(<Header />);
      expect(container.textContent).toContain("Sensor Console");
      expect(container.textContent).toContain("6.2 GB");
      expect(container.textContent).toContain("322,405");
    });

    it("Sidebar lists all groups, Footer shows markers", () => {
      const { container: sb } = render(<Sidebar />);
      expect(sb.textContent).toContain("NAVIGATION");
      expect(sb.textContent).toContain("PERCEPTION");
      const { container: ft } = render(<Footer />);
      expect(ft.textContent).toContain("Arduino connected");
    });
  });

  describe("with NO scan (graceful empty)", () => {
    beforeEach(() => {
      useBag.setState({ status: "ready", summary: SUMMARY, scan: undefined, scanStatus: "scanning" });
    });

    it.each(CARDS)("%s mounts without throwing (empty data)", (_name, Card) => {
      expect(() => render(<Card />)).not.toThrow();
    });
  });
});
