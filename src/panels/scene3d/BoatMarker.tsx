// ============================================================================
// Vessel marker at the base_link origin: a flat cyan hull outline + a bow arrow
// pointing +x (forward). Rendered with line geometry so it reads as a schematic
// rather than a solid mesh. +x forward, +z up (REP-103 / scene convention).
// ============================================================================
import { useMemo } from "react";
import * as THREE from "three";

const HULL = "#22d3ee";
const BOW = "#a5f3fc";

// hull outline in the XY (deck) plane, drawn slightly above the grid (z=0.02).
// Pointed bow at +x, square stern at -x; ~2.4 m long, ~1.0 m beam.
const HULL_PTS: [number, number][] = [
  [1.3, 0.0],
  [0.7, 0.5],
  [-1.0, 0.5],
  [-1.0, -0.5],
  [0.7, -0.5],
  [1.3, 0.0],
];

export default function BoatMarker() {
  const hullGeom = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setFromPoints(HULL_PTS.map(([x, y]) => new THREE.Vector3(x, y, 0.02)));
    return g;
  }, []);

  // forward heading arrow from centre out the bow. Built as a THREE.Line object
  // and rendered via <primitive> — the R3F <line> intrinsic collides with SVG's
  // <line> element type in JSX.
  const arrowLine = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setFromPoints([
      new THREE.Vector3(-0.2, 0, 0.04),
      new THREE.Vector3(1.0, 0, 0.04),
      new THREE.Vector3(0.7, 0.22, 0.04),
      new THREE.Vector3(1.0, 0, 0.04),
      new THREE.Vector3(0.7, -0.22, 0.04),
    ]);
    return new THREE.Line(
      g,
      new THREE.LineBasicMaterial({ color: BOW, transparent: true, opacity: 0.95 }),
    );
  }, []);

  return (
    <group>
      {/* hull outline */}
      <lineLoop geometry={hullGeom}>
        <lineBasicMaterial color={HULL} transparent opacity={0.9} />
      </lineLoop>
      {/* faint deck fill */}
      <mesh position={[-0.1, 0, 0.01]}>
        <circleGeometry args={[0.35, 24]} />
        <meshBasicMaterial color={HULL} transparent opacity={0.12} side={THREE.DoubleSide} />
      </mesh>
      {/* bow heading arrow */}
      <primitive object={arrowLine} />
    </group>
  );
}
