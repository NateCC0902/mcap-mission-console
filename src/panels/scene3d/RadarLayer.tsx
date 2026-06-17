// ============================================================================
// Radar layers, both in frame ARS_548 (bag-reference §6) → base_link.
//   • detections (/radar/PointCloudDetection) → larger points, colour-by radial v
//   • objects    (/radar/PointCloudObject)    → small wireframe boxes + a velocity
//     line from attrs.vx/vy
// Each fetches its own CloudFrame via useCloudAt(topic, enabled). The ARS_548
// matrix is applied once to the wrapping group (matrixAutoUpdate=false).
// ============================================================================
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useCloudAt } from "../../state/hooks";
import { useUi } from "../../state/uiStore";
import { CLOUD_TOPICS } from "../../bag/topics";
import { colorRadarRadial, radialColor } from "./colorBy";
import { frameToBase } from "./tf";
import type { CloudFrame } from "../../bag/types";

const ARS = frameToBase("ARS_548");

/** apply the static ARS_548→base_link matrix to a group once it mounts. */
function useArsMatrix(ref: React.RefObject<THREE.Group>) {
  useEffect(() => {
    const g = ref.current;
    if (!g) return;
    g.matrixAutoUpdate = false;
    g.matrix.copy(ARS);
    g.matrixWorldNeedsUpdate = true;
  });
}

export default function RadarLayer() {
  const showDet = useUi((s) => s.layers.radarDet);
  const showObj = useUi((s) => s.layers.radarObj);
  const detFrame = useCloudAt(CLOUD_TOPICS.radarDet, showDet);
  const objFrame = useCloudAt(CLOUD_TOPICS.radarObj, showObj);

  return (
    <>
      {showDet && detFrame && detFrame.count > 0 && <RadarDetections frame={detFrame} />}
      {showObj && objFrame && objFrame.count > 0 && <RadarObjects frame={objFrame} />}
    </>
  );
}

// ---- detections: larger points coloured by closing velocity -----------------
function RadarDetections({ frame }: { frame: CloudFrame }) {
  const ref = useRef<THREE.Group>(null);
  useArsMatrix(ref);
  const geom = useMemo(() => new THREE.BufferGeometry(), []);
  const disposed = useRef(false);

  useEffect(() => {
    disposed.current = false;
    return () => {
      disposed.current = true;
      geom.dispose();
    };
  }, [geom]);

  useEffect(() => {
    if (disposed.current) return;
    geom.setAttribute("position", new THREE.BufferAttribute(frame.xyz, 3));
    geom.setAttribute("color", new THREE.BufferAttribute(colorRadarRadial(frame), 3));
    geom.setDrawRange(0, frame.count);
    geom.computeBoundingSphere();
  }, [frame, geom]);

  return (
    <group ref={ref}>
      <points geometry={geom} frustumCulled={false}>
        <pointsMaterial size={0.28} vertexColors sizeAttenuation />
      </points>
    </group>
  );
}

// ---- objects: small boxes + velocity stalks ---------------------------------
function RadarObjects({ frame }: { frame: CloudFrame }) {
  const ref = useRef<THREE.Group>(null);
  useArsMatrix(ref);

  const objs = useMemo(() => {
    const out: { x: number; y: number; z: number; vx: number; vy: number }[] = [];
    const { xyz, attrs, count } = frame;
    const vx = attrs.vx;
    const vy = attrs.vy;
    for (let i = 0; i < count; i++) {
      out.push({
        x: xyz[i * 3],
        y: xyz[i * 3 + 1],
        z: xyz[i * 3 + 2],
        vx: vx ? vx[i] : 0,
        vy: vy ? vy[i] : 0,
      });
    }
    return out;
  }, [frame]);

  return (
    <group ref={ref}>
      {objs.map((o, i) => (
        <RadarObjectBox key={i} {...o} />
      ))}
    </group>
  );
}

function RadarObjectBox({
  x,
  y,
  z,
  vx,
  vy,
}: {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
}) {
  const speed = Math.hypot(vx, vy);
  const c = radialColor(-speed); // tracked objects: colour by speed magnitude (amber/green band)
  const color = new THREE.Color(c[0], c[1], c[2]);

  // velocity vector built as a THREE.Line object + rendered via <primitive>
  // (the R3F <line> intrinsic collides with SVG's <line> JSX type).
  const velLine = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(vx, vy, 0)]);
    return new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vx, vy]);

  useEffect(
    () => () => {
      velLine.geometry.dispose();
      (velLine.material as THREE.Material).dispose();
    },
    [velLine],
  );

  return (
    <group position={[x, y, z]}>
      <mesh>
        <boxGeometry args={[0.8, 0.4, 0.5]} />
        <meshBasicMaterial color={color} wireframe transparent opacity={0.85} />
      </mesh>
      {speed > 0.05 && <primitive object={velLine} />}
    </group>
  );
}
