// 4-bar signal-strength SVG (header chip + comms card). Heights 5/9/13/17,
// bottom-aligned; fills come from fillBars() (panel-spec §2 / §4.9).
interface BarsProps {
  fills: [string, string, string, string];
  width?: number;
  height?: number;
}

export default function Bars({ fills, width = 26, height = 17 }: BarsProps) {
  const heights = [5, 9, 13, 17].map((h) => (h / 17) * height);
  const bw = Math.max(3, width / 4 - 2);
  const gap = (width - bw * 4) / 3;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden>
      {heights.map((h, i) => (
        <rect
          key={i}
          x={i * (bw + gap)}
          y={height - h}
          width={bw}
          height={h}
          rx={1}
          fill={fills[i]}
        />
      ))}
    </svg>
  );
}
