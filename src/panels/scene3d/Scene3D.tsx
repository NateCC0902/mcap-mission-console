// ============================================================================
// The unified 3D hero scene (design.md §3). ONE @react-three/fiber@8 <Canvas>
// rendering, in base_link, the boat marker at origin plus every enabled cloud
// layer placed by its static frame→base_link matrix (tf.ts). Lidar + depth go
// through PointCloudLayer; radar through RadarLayer. Layer visibility + colour-by
// come from uiStore. +x forward, +z up.
// ============================================================================
import { useCallback, useEffect, useRef } from "react";
import { Canvas } from "@react-three/fiber";
import { Grid, OrbitControls, GizmoHelper, GizmoViewport } from "@react-three/drei";
import * as THREE from "three";
import { useCloudAt } from "../../state/hooks";
import { useUi } from "../../state/uiStore";
import { CLOUD_TOPICS } from "../../bag/topics";
import { frameToBase } from "./tf";
import { colorLidar, colorDepthRgb } from "./colorBy";
import BoatMarker from "./BoatMarker";
import PointCloudLayer from "./PointCloudLayer";
import RadarLayer from "./RadarLayer";
import type { CloudFrame } from "../../bag/types";

const DEPTH_BUDGET = 40_000; // cap the heavy depth cloud (tech-notes §3)

/** wrap a layer in a group carrying the static frame→base_link matrix. */
function FrameGroup({ frame, children }: { frame: string; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const m = frameToBase(frame);
  useEffect(() => {
    const g = ref.current;
    if (!g) return;
    g.matrixAutoUpdate = false;
    g.matrix.copy(m);
    g.matrixWorldNeedsUpdate = true;
  });
  return <group ref={ref}>{children}</group>;
}

function LidarLayer() {
  const enabled = useUi((s) => s.layers.lidar);
  const colorBy = useUi((s) => s.lidarColorBy);
  const pointSize = useUi((s) => s.pointSize);
  const frame = useCloudAt(CLOUD_TOPICS.lidar, enabled);
  const colorFn = useCallback((f: CloudFrame) => colorLidar(f, colorBy), [colorBy]);
  if (!enabled) return null;
  return (
    <FrameGroup frame="lidar">
      <PointCloudLayer frame={frame} colorFn={colorFn} size={pointSize} />
    </FrameGroup>
  );
}

function DepthLayer() {
  const enabled = useUi((s) => s.layers.depth);
  const pointSize = useUi((s) => s.pointSize);
  const frame = useCloudAt(CLOUD_TOPICS.depth, enabled, DEPTH_BUDGET);
  if (!enabled) return null;
  return (
    <FrameGroup frame="oak_camera_optical">
      <PointCloudLayer frame={frame} colorFn={colorDepthRgb} size={pointSize} />
    </FrameGroup>
  );
}

export default function Scene3D() {
  return (
    <Canvas
      camera={{ position: [9, 9, 9], fov: 50, up: [0, 0, 1] }}
      style={{ width: "100%", height: "100%" }}
      dpr={[1, 2]}
      gl={{ antialias: true }}
    >
      <color attach="background" args={["#070e1a"]} />
      <ambientLight intensity={0.7} />
      <directionalLight position={[5, 5, 10]} intensity={0.6} />

      <Grid
        infiniteGrid
        cellSize={1}
        sectionSize={10}
        fadeDistance={80}
        fadeStrength={1.5}
        cellColor="#13243a"
        sectionColor="#1c3047"
        rotation={[Math.PI / 2, 0, 0]} // lay the grid in the XY (z-up) plane
      />

      <BoatMarker />
      <LidarLayer />
      <DepthLayer />
      <RadarLayer />

      <OrbitControls makeDefault enableDamping={false} />
      <GizmoHelper alignment="bottom-right" margin={[60, 60]}>
        <GizmoViewport axisColors={["#f87171", "#34d399", "#fbbf24"]} labelColor="#dce8f5" />
      </GizmoHelper>
    </Canvas>
  );
}
