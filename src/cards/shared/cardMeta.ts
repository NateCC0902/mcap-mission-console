import type { CardKey } from "../../bag/types";

// Per-card chrome (panel-spec §4.x): accent, title, subtitle, topic chip, and
// the flex/min-width that drive the flex-wrap grid. Shared by every card.
export interface CardMeta {
  accent: string;
  title: string;
  subtitle: string;
  chip: string;
  flex: string;
  minWidth: number | string;
}

export const CARD_META: Record<CardKey, CardMeta> = {
  gnss: {
    accent: "#22d3ee",
    title: "GNSS / RTK Positioning",
    subtitle: "u-blox EVK-F9P · Antenna MA752",
    chip: "/gps/fix",
    flex: "2.2 1 460px",
    minWidth: 380,
  },
  camera: {
    accent: "#22d3ee",
    title: "Stereo Camera",
    subtitle: "Luxonis OAK-D S2 · RGB + depth",
    chip: "/camera/view",
    flex: "1.5 1 360px",
    minWidth: 320,
  },
  imu: {
    accent: "#22d3ee",
    title: "IMU / AHRS",
    subtitle: "MicroStrain 3DM-GX3-25",
    chip: "/imu/rpy",
    flex: "1.3 1 330px",
    minWidth: 300,
  },
  lidar: {
    accent: "#a78bfa",
    title: "LiDAR Point Cloud",
    subtitle: "Ouster OS0 · 32ch",
    chip: "/lidar/points",
    flex: "1.4 1 340px",
    minWidth: 320,
  },
  radar: {
    accent: "#fbbf24",
    title: "Radar Tracking",
    subtitle: "Continental ARS548 RDI",
    chip: "/radar/PointCloudDetection",
    flex: "1 1 280px",
    minWidth: 270,
  },
  sonar: {
    accent: "#2dd4bf",
    title: "Echosounder",
    subtitle: "Blue Robotics Ping2",
    chip: "/sonar/range",
    flex: "1.3 1 320px",
    minWidth: 300,
  },
  prop: {
    accent: "#60a5fa",
    title: "Propulsion · 2 Motor + 2 Thruster",
    subtitle: "EZkontrol · EZ-X20 · AQ1020",
    chip: "/usv/telemetry",
    flex: "2 1 460px",
    minWidth: 420,
  },
  power: {
    accent: "#fb923c",
    title: "Power / Inverter",
    subtitle: "NTS-300-148",
    chip: "/usv/telemetry",
    flex: "1 1 250px",
    minWidth: 240,
  },
  comms: {
    accent: "#34d399",
    title: "Comms / Telemetry Link",
    subtitle: "Wi-Fi 802.11ac",
    chip: "/wifi",
    flex: "1.3 1 320px",
    minWidth: 300,
  },
  system: {
    accent: "#34d399",
    title: "Compute & Bus",
    subtitle: "NVIDIA Jetson · PCAN-USB · USB-CAN-A",
    chip: "/usv/telemetry",
    flex: "1 1 270px",
    minWidth: 260,
  },
  log: {
    accent: "#94a3b8",
    title: "Raw Message Stream",
    subtitle: "MCAP deserialized",
    chip: "",
    flex: "100 1 100%",
    minWidth: "100%",
  },
};
