// Stroke icons (16px default) ported from the mockup's inline SVGs. Each takes
// a colour; the card icon tiles tint them with the card accent.
import type { CSSProperties } from "react";

interface IconProps {
  size?: number;
  color?: string;
  style?: CSSProperties;
}

function svg(size: number, children: React.ReactNode, color: string, style?: CSSProperties) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={style}
    >
      {children}
    </svg>
  );
}

export const GnssIcon = ({ size = 16, color = "#22d3ee", style }: IconProps) =>
  svg(
    size,
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" />
    </>,
    color,
    style,
  );

export const CameraIcon = ({ size = 16, color = "#22d3ee", style }: IconProps) =>
  svg(
    size,
    <>
      <path d="M3 8a2 2 0 0 1 2-2h2l1.5-2h7L19 6h0a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <circle cx="12" cy="12.5" r="3.2" />
    </>,
    color,
    style,
  );

export const ImuIcon = ({ size = 16, color = "#22d3ee", style }: IconProps) =>
  svg(
    size,
    <>
      <circle cx="12" cy="12" r="9" />
      <ellipse cx="12" cy="12" rx="9" ry="3.4" transform="rotate(35 12 12)" />
      <ellipse cx="12" cy="12" rx="9" ry="3.4" transform="rotate(-35 12 12)" />
    </>,
    color,
    style,
  );

export const LidarIcon = ({ size = 16, color = "#a78bfa", style }: IconProps) =>
  svg(
    size,
    <>
      <circle cx="12" cy="12" r="2" />
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="10" />
    </>,
    color,
    style,
  );

export const RadarIcon = ({ size = 16, color = "#fbbf24", style }: IconProps) =>
  svg(
    size,
    <>
      <path d="M12 12 L20 7" />
      <path d="M4 14a8 8 0 0 1 8-9" />
      <path d="M7 16a5 5 0 0 1 5-6" />
      <circle cx="12" cy="12" r="1.4" fill={color} />
    </>,
    color,
    style,
  );

export const SonarIcon = ({ size = 16, color = "#2dd4bf", style }: IconProps) =>
  svg(
    size,
    <>
      <path d="M12 4v8" />
      <path d="M6 13a8 8 0 0 0 12 0" />
      <path d="M3 11a12 12 0 0 0 18 0" />
      <circle cx="12" cy="12" r="1.2" fill={color} />
    </>,
    color,
    style,
  );

export const PropIcon = ({ size = 16, color = "#60a5fa", style }: IconProps) =>
  svg(
    size,
    <>
      <circle cx="12" cy="12" r="1.8" />
      <path d="M12 10c0-4 1-7 0-8-3 1-4 5-4 7M12 14c0 4-1 7 0 8 3-1 4-5 4-7M10 12c-4 0-7-1-8 0 1 3 5 4 7 4M14 12c4 0 7 1 8 0-1-3-5-4-7-4" />
    </>,
    color,
    style,
  );

export const PowerIcon = ({ size = 16, color = "#fb923c", style }: IconProps) =>
  svg(size, <path d="M13 2 4 14h6l-1 8 9-12h-6z" />, color, style);

export const CommsIcon = ({ size = 16, color = "#34d399", style }: IconProps) =>
  svg(
    size,
    <>
      <path d="M3 9a14 14 0 0 1 18 0" />
      <path d="M6 12.5a9 9 0 0 1 12 0" />
      <path d="M9 16a4 4 0 0 1 6 0" />
      <circle cx="12" cy="19" r="1" fill={color} />
    </>,
    color,
    style,
  );

export const SystemIcon = ({ size = 16, color = "#34d399", style }: IconProps) =>
  svg(
    size,
    <>
      <rect x="7" y="7" width="10" height="10" rx="1.5" />
      <path d="M10 3v2M14 3v2M10 19v2M14 19v2M3 10h2M3 14h2M19 10h2M19 14h2" />
    </>,
    color,
    style,
  );

export const LogIcon = ({ size = 16, color = "#94a3b8", style }: IconProps) =>
  svg(
    size,
    <>
      <path d="M4 6h16M4 10h16M4 14h10M4 18h13" />
    </>,
    color,
    style,
  );

export const WifiIcon = CommsIcon;

export const FileIcon = ({ size = 14, color = "#5b6f86", style }: IconProps) =>
  svg(
    size,
    <>
      <path d="M6 2h7l5 5v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z" />
      <path d="M13 2v5h5" />
    </>,
    color,
    style,
  );

export const EyeIcon = ({ size = 15, color = "#22d3ee", style }: IconProps) =>
  svg(
    size,
    <>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
      <circle cx="12" cy="12" r="2.6" />
    </>,
    color,
    style,
  );

export const EyeOffIcon = ({ size = 15, color = "#3a4a5c", style }: IconProps) =>
  svg(
    size,
    <>
      <path d="M2 12s3.5-7 10-7c1.6 0 3 .4 4.3 1M22 12s-3.5 7-10 7c-1.6 0-3-.4-4.3-1" />
      <path d="M9.5 9.6a2.6 2.6 0 0 0 3.4 3.7" />
      <path d="M2 2l20 20" />
    </>,
    color,
    style,
  );

/** 6-dot drag grip (card header / sidebar hint). */
export const DragGrip = ({ size = 15, color = "#32465c", style }: IconProps) => (
  <svg width={(size * 9) / 15} height={size} viewBox="0 0 9 15" fill={color} style={style}>
    {[3, 7.5, 12].map((cy) =>
      [2, 7].map((cx) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.1" />),
    )}
  </svg>
);

export const CARD_ICONS = {
  gnss: GnssIcon,
  camera: CameraIcon,
  imu: ImuIcon,
  lidar: LidarIcon,
  radar: RadarIcon,
  sonar: SonarIcon,
  prop: PropIcon,
  power: PowerIcon,
  comms: CommsIcon,
  system: SystemIcon,
  log: LogIcon,
} as const;
