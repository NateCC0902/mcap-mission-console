import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { frameToBase } from "../../src/panels/scene3d/tf";

// Matrix4 is column-major; elements[12..14] are the translation column (x,y,z).
function translation(m: THREE.Matrix4): [number, number, number] {
  const e = m.elements;
  return [e[12], e[13], e[14]];
}

describe("frameToBase (static TF tree, bag-reference §6)", () => {
  it("lidar translation ≈ (0.51, 0, 0.765)", () => {
    const [x, y, z] = translation(frameToBase("lidar"));
    expect(x).toBeCloseTo(0.51, 5);
    expect(y).toBeCloseTo(0.0, 5);
    expect(z).toBeCloseTo(0.765, 5);
  });

  it("ARS_548 translation ≈ (0.6, 0, 0.72)", () => {
    const [x, y, z] = translation(frameToBase("ARS_548"));
    expect(x).toBeCloseTo(0.6, 5);
    expect(y).toBeCloseTo(0.0, 5);
    expect(z).toBeCloseTo(0.72, 5);
  });

  it("oak_camera_optical chains through oak_camera (translation ≈ 0.6,0,0.6)", () => {
    // The optical child has zero translation but a rotation; the translation to
    // base_link comes entirely from its oak_camera parent (0.6, 0, 0.6).
    const [x, y, z] = translation(frameToBase("oak_camera_optical"));
    expect(x).toBeCloseTo(0.6, 5);
    expect(y).toBeCloseTo(0.0, 5);
    expect(z).toBeCloseTo(0.6, 5);
    // and it carries the REP-103 optical rotation (not identity)
    const q = new THREE.Quaternion().setFromRotationMatrix(frameToBase("oak_camera_optical"));
    expect(Math.abs(q.x) + Math.abs(q.y) + Math.abs(q.z)).toBeGreaterThan(0.1);
  });

  it("base_link and unknown frames resolve to identity (graceful)", () => {
    expect(frameToBase("base_link").equals(new THREE.Matrix4())).toBe(true);
    expect(frameToBase("does_not_exist").equals(new THREE.Matrix4())).toBe(true);
  });
});
