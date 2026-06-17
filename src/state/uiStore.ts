import { create } from "zustand";
import type { CardKey, TopicCategory } from "../bag/types";

// ============================================================================
// UI state — ports panel-spec §6 (show/filter/lidarMode/order/drag) to zustand.
// ============================================================================

export type Filter = "all" | "nav" | "perc" | "drive" | "sys";
export type LidarMode = "3d" | "2d";
export type SpeedUnit = "knots" | "m/s";
export type LidarColorBy = "height" | "intensity" | "ring";

/** Card → category (panel-spec §6d). Drives sidebar filter + section visibility. */
export const CARD_CATEGORY: Record<CardKey, TopicCategory> = {
  gnss: "nav",
  imu: "nav",
  camera: "perc",
  lidar: "perc",
  radar: "perc",
  sonar: "perc",
  prop: "drive",
  power: "sys",
  comms: "sys",
  system: "sys",
  log: "sys",
};

export const DEFAULT_ORDER: CardKey[] = [
  "gnss",
  "camera",
  "imu",
  "lidar",
  "radar",
  "sonar",
  "prop",
  "power",
  "comms",
  "system",
  "log",
];

const ALL_TRUE = (): Record<CardKey, boolean> =>
  Object.fromEntries(DEFAULT_ORDER.map((k) => [k, true])) as Record<CardKey, boolean>;

export interface SceneLayers {
  lidar: boolean;
  radarDet: boolean;
  radarObj: boolean;
  depth: boolean;
}

export interface UiState {
  show: Record<CardKey, boolean>;
  filter: Filter;
  lidarMode: LidarMode;
  order: CardKey[];
  dragKey: CardKey | null;

  // config (panel-spec §6 configurable props)
  timeWindowSec: number; // rolling chart window
  speedUnit: SpeedUnit; // GNSS SOG unit toggle

  // 3D hero scene
  layers: SceneLayers;
  lidarColorBy: LidarColorBy;
  pointSize: number;

  // actions
  toggleShow: (key: CardKey) => void;
  setFilter: (f: Filter) => void;
  setLidarMode: (m: LidarMode) => void;
  reorder: (srcKey: CardKey, dstKey: CardKey) => void;
  dragStart: (key: CardKey) => void;
  dragEnd: () => void;
  setTimeWindow: (sec: number) => void;
  setSpeedUnit: (u: SpeedUnit) => void;
  toggleLayer: (layer: keyof SceneLayers) => void;
  setLidarColorBy: (c: LidarColorBy) => void;
  setPointSize: (s: number) => void;
}

export const useUi = create<UiState>()((set, get) => ({
  show: ALL_TRUE(),
  filter: "all",
  lidarMode: "3d",
  order: [...DEFAULT_ORDER],
  dragKey: null,

  timeWindowSec: 90,
  speedUnit: "knots",

  layers: { lidar: true, radarDet: true, radarObj: true, depth: false },
  lidarColorBy: "height",
  pointSize: 0.045,

  toggleShow: (key) => set((s) => ({ show: { ...s.show, [key]: !s.show[key] } })),
  setFilter: (filter) => set({ filter }),
  setLidarMode: (lidarMode) => set({ lidarMode }),

  reorder: (srcKey, dstKey) => {
    if (srcKey === dstKey) return;
    const order = [...get().order];
    const from = order.indexOf(srcKey);
    if (from < 0) return;
    order.splice(from, 1);
    // target index recomputed AFTER removal (panel-spec §6e drop logic)
    const to = order.indexOf(dstKey);
    order.splice(to < 0 ? from : to, 0, srcKey);
    set({ order });
  },

  dragStart: (dragKey) => set({ dragKey }),
  dragEnd: () => set({ dragKey: null }),

  setTimeWindow: (timeWindowSec) => set({ timeWindowSec }),
  setSpeedUnit: (speedUnit) => set({ speedUnit }),
  toggleLayer: (layer) => set((s) => ({ layers: { ...s.layers, [layer]: !s.layers[layer] } })),
  setLidarColorBy: (lidarColorBy) => set({ lidarColorBy }),
  setPointSize: (pointSize) => set({ pointSize }),
}));

// ---- pure derivations (panel-spec §6d) -------------------------------------

export function rowVisible(filter: Filter, key: CardKey): boolean {
  return filter === "all" || CARD_CATEGORY[key] === filter;
}

export interface SectionVis {
  nav: boolean;
  perc: boolean;
  drive: boolean;
  sys: boolean;
}

export function sectionVis(filter: Filter): SectionVis {
  return {
    nav: filter === "all" || filter === "nav",
    perc: filter === "all" || filter === "perc",
    drive: filter === "all" || filter === "drive",
    sys: filter === "all" || filter === "sys",
  };
}
