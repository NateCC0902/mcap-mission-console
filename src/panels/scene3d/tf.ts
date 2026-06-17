// ============================================================================
// Static TF tree (bag-reference.md §6). The 11 /tf_static transforms are
// constant for this hull-fixed sensor set, so we hardcode them here instead of
// decoding /tf_static at load. `frameToBase(frameId)` composes the chain up to
// base_link into a single THREE.Matrix4 (see tech-notes.md §9). Apply per-layer:
//   group.matrixAutoUpdate = false; group.matrix.copy(frameToBase("lidar"));
// so each sensor cloud lands in one coherent base_link scene (+x fwd, +z up).
// ============================================================================
import * as THREE from "three";

interface StaticTf {
  parent: string;
  child: string;
  t: [number, number, number];
  q: [number, number, number, number]; // (x, y, z, w)
}

/** The 11 /tf_static (parent → child) transforms, verbatim from bag-reference §6. */
export const TF_STATIC: StaticTf[] = [
  { parent: "base_link", child: "gps", t: [0.255, 0.0, 0.6], q: [0, 0, 0, 1] },
  { parent: "base_link", child: "lidar", t: [0.51, 0.0, 0.765], q: [0, 0, 0, 1] },
  { parent: "base_link", child: "sonar", t: [0.0, 0.0, -0.2], q: [0, 0.7071068, 0, 0.7071068] },
  { parent: "base_link", child: "oak_camera", t: [0.6, 0.0, 0.6], q: [0, 0, 0, 1] },
  { parent: "base_link", child: "imu", t: [-0.72, 0.0, 0.3], q: [0, 0, 0, 1] },
  { parent: "base_link", child: "ARS_548", t: [0.6, 0.0, 0.72], q: [0, 0, 0, 1] },
  { parent: "oak_camera", child: "oak_camera_left", t: [0.0, 0.03761, 0.0], q: [0, 0, 0, 1] },
  { parent: "oak_camera", child: "oak_camera_right", t: [0.0, -0.03755, 0.0], q: [0, 0, 0, 1] },
  { parent: "oak_camera", child: "oak_camera_optical", t: [0, 0, 0], q: [-0.5, 0.5, -0.5, 0.5] },
  { parent: "oak_camera_left", child: "oak_camera_left_optical", t: [0, 0, 0], q: [-0.5, 0.5, -0.5, 0.5] },
  { parent: "oak_camera_right", child: "oak_camera_right_optical", t: [0, 0, 0], q: [-0.5, 0.5, -0.5, 0.5] },
];

// child → { parent, local matrix (parent ← child) }
interface Node {
  parent: string;
  m: THREE.Matrix4;
}
const LOCAL = new Map<string, Node>();
for (const tf of TF_STATIC) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(tf.t[0], tf.t[1], tf.t[2]),
    new THREE.Quaternion(tf.q[0], tf.q[1], tf.q[2], tf.q[3]),
    new THREE.Vector3(1, 1, 1),
  );
  LOCAL.set(tf.child, { parent: tf.parent, m });
}

// memoised frame → base_link matrices
const TO_BASE = new Map<string, THREE.Matrix4>();

/**
 * Matrix transforming a point in `frameId` into base_link. Returns identity for
 * base_link itself or any unknown frame (graceful — never throws into render).
 * The returned matrix is the shared cached instance; clone before mutating.
 */
export function frameToBase(frameId: string): THREE.Matrix4 {
  if (frameId === "base_link") return IDENTITY;
  const cached = TO_BASE.get(frameId);
  if (cached) return cached;
  const node = LOCAL.get(frameId);
  if (!node) return IDENTITY; // unknown frame → identity (graceful)
  // M_base<-frame = M_base<-parent * M_parent<-frame
  const m = frameToBase(node.parent).clone().multiply(node.m);
  TO_BASE.set(frameId, m);
  return m;
}

const IDENTITY = new THREE.Matrix4();
