import { useEffect, useRef, useState } from "react";
import CardShell from "./shared/CardShell";
import { CARD_META } from "./shared/cardMeta";
import { CameraIcon } from "./shared/icons";
import { CAMERA_TOPICS } from "../bag/topics";
import { useImageAt } from "../state/hooks";
import { useClock } from "../state/clockStore";
import { fmtT } from "../util/format";

// Short human labels for the four compressed camera streams (panel-spec §4.2 /
// tech-notes §8). RGB = raw front cam, View = annotated stream, plus the stereo pair.
const LABELS: Record<(typeof CAMERA_TOPICS)[number], string> = {
  "/camera/view/image/compressed": "View",
  "/camera/image_raw/compressed": "RGB",
  "/camera/left/image_raw/compressed": "Left",
  "/camera/right/image_raw/compressed": "Right",
};

// "/camera/left/image_raw/compressed" → "left/image_raw" for the footer chip.
function shortTopic(topic: string): string {
  return topic.replace(/^\/camera\//, "").replace(/\/compressed$/, "");
}

const DEFAULT_TOPIC: (typeof CAMERA_TOPICS)[number] = "/camera/view/image/compressed";

export default function CameraCard() {
  const m = CARD_META.camera;
  const [topic, setTopic] = useState<(typeof CAMERA_TOPICS)[number]>(DEFAULT_TOPIC);
  // useImageAt closes the previous bitmap for us — never call bitmap.close() here.
  const frame = useImageAt(topic);

  const startNs = useClock((s) => s.startNs);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (!frame) {
      // Clear when the stream has no frame at the playhead yet.
      if (canvas.width || canvas.height) ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    // Size the backing store to the source bitmap; CSS object-fit:contain
    // handles letterboxing inside the body. No channel swap — createImageBitmap
    // decodes the JPEG colorspace correctly (tech-notes §8).
    if (canvas.width !== frame.width) canvas.width = frame.width;
    if (canvas.height !== frame.height) canvas.height = frame.height;
    ctx.drawImage(frame.bitmap, 0, 0);
  }, [frame]);

  const w = frame?.width ?? 0;
  const h = frame?.height ?? 0;
  const frameT = frame ? fmtT(Number(frame.logTimeNs - startNs) / 1e9) : "--:--";

  return (
    <CardShell
      cardKey="camera"
      accent={m.accent}
      title={m.title}
      subtitle={m.subtitle}
      topicChip={m.chip}
      flex={m.flex}
      minWidth={m.minWidth}
      icon={<CameraIcon color={m.accent} />}
      bodyStyle={{ padding: 0 }}
    >
      <div
        style={{
          position: "relative",
          flex: 1,
          minHeight: 230,
          display: "flex",
          flexDirection: "column",
          background: "linear-gradient(160deg,#16324a,#0c1e30 55%,#0a1626)",
          overflow: "hidden",
        }}
      >
        {/* Viewport (fills above the footer strip) */}
        <div style={{ position: "relative", flex: 1, minHeight: 0, overflow: "hidden" }}>
          {frame ? (
            <canvas
              ref={canvasRef}
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "contain",
                display: "block",
              }}
            />
          ) : (
            // keep the ref mounted-canvas off when there is no frame, but still
            // mount a canvas so the effect can target it once a frame arrives.
            <canvas ref={canvasRef} style={{ display: "none" }} />
          )}

          {!frame && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "var(--text-3)",
                fontFamily: "var(--font-mono)",
                fontSize: 12,
                letterSpacing: "0.05em",
                textTransform: "uppercase",
              }}
            >
              no frame
            </div>
          )}

          {/* Decorative scanline sweep (low opacity). */}
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 0,
              height: 60,
              background: "linear-gradient(180deg, rgba(34,211,238,0.10), transparent)",
              animation: "scan 4.5s linear infinite",
              pointerEvents: "none",
              opacity: 0.7,
            }}
          />

          {/* Top-left: resolution + current topic. */}
          <div
            style={{
              position: "absolute",
              top: 8,
              left: 10,
              fontFamily: "var(--font-mono)",
              fontSize: 10,
              lineHeight: 1.4,
              color: "var(--cyan)",
              textShadow: "0 1px 2px rgba(0,0,0,0.7)",
              pointerEvents: "none",
            }}
          >
            <div>
              {w}×{h}
            </div>
            <div style={{ color: "var(--text-3)" }}>{topic}</div>
          </div>

          {/* Top-right: topic switcher cycling CAMERA_TOPICS. */}
          <div
            style={{
              position: "absolute",
              top: 8,
              right: 10,
              display: "flex",
              gap: 4,
            }}
          >
            {CAMERA_TOPICS.map((t) => {
              const active = t === topic;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTopic(t)}
                  style={{
                    appearance: "none",
                    cursor: "pointer",
                    padding: "2px 7px",
                    borderRadius: 4,
                    fontFamily: "var(--font-mono)",
                    fontSize: 10,
                    lineHeight: 1.4,
                    border: `1px solid ${active ? "var(--cyan)" : "rgba(148,163,184,0.35)"}`,
                    background: active ? "rgba(34,211,238,0.18)" : "rgba(8,18,30,0.55)",
                    color: active ? "var(--cyan)" : "var(--text-3)",
                    backdropFilter: "blur(2px)",
                  }}
                >
                  {LABELS[t]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer stat strip (3 cells). */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr 1fr",
            gap: 1,
            background: "#13243a",
            borderTop: "1px solid #13243a",
            flexShrink: 0,
          }}
        >
          <FooterCell label="STREAM" value={shortTopic(topic)} />
          <FooterCell label="RES" value={frame ? `${w}×${h}` : "n/a"} />
          <FooterCell label="FRAME" value={frame ? `T+${frameT}` : "n/a"} />
        </div>
      </div>
    </CardShell>
  );
}

function FooterCell({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        background: "#0a1120",
        padding: "6px 9px",
        minWidth: 0,
      }}
    >
      <div
        style={{
          fontSize: 9,
          letterSpacing: "0.08em",
          color: "var(--text-3)",
          textTransform: "uppercase",
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontFamily: "var(--font-mono)",
          fontSize: 11,
          color: "var(--cyan)",
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {value}
      </div>
    </div>
  );
}
