// ============================================================================
// One THREE.Points for a cloud layer. Position = frame.xyz (SENSOR frame — the
// parent group carries the frame→base_link matrix). Colour = colorFn(frame).
// Buffers are rebuilt on each new frame and the geometry is disposed on unmount
// / frame-swap; disposal is guarded so React 18 StrictMode's double-invoke can't
// free a live buffer (tech-notes.md §3). count drives setDrawRange.
// ============================================================================
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { CloudFrame } from "../../bag/types";

interface Props {
  frame: CloudFrame | null;
  /** RGB Float32Array(count*3), 0..1, from colorBy.ts */
  colorFn: (f: CloudFrame) => Float32Array;
  /** point size (world units); driven by uiStore.pointSize. */
  size: number;
}

export default function PointCloudLayer({ frame, colorFn, size }: Props) {
  // one geometry + material per layer instance; never recreated per frame.
  const geom = useMemo(() => new THREE.BufferGeometry(), []);
  const mat = useMemo(
    () => new THREE.PointsMaterial({ vertexColors: true, sizeAttenuation: true, size }),
    // size handled in its own effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // StrictMode guard: only the mount whose cleanup actually runs disposes.
  const disposed = useRef(false);
  useEffect(() => {
    disposed.current = false;
    return () => {
      disposed.current = true;
      geom.dispose();
      mat.dispose();
    };
  }, [geom, mat]);

  // keep material size in sync without recreating the material
  useEffect(() => {
    mat.size = size;
    mat.needsUpdate = true;
  }, [mat, size]);

  // rebuild attributes on each new frame (identity-compared by hook upstream)
  useEffect(() => {
    if (disposed.current) return;
    if (!frame || frame.count === 0) {
      geom.setDrawRange(0, 0);
      return;
    }
    const colors = colorFn(frame);
    // xyz length is count*3 already; bind directly (no copy needed).
    geom.setAttribute("position", new THREE.BufferAttribute(frame.xyz, 3));
    geom.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geom.setDrawRange(0, frame.count);
    const pos = geom.getAttribute("position") as THREE.BufferAttribute;
    pos.needsUpdate = true;
    geom.computeBoundingSphere();
  }, [frame, colorFn, geom]);

  if (!frame || frame.count === 0) return null;
  return <points geometry={geom} material={mat} frustumCulled={false} />;
}
