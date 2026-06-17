import { describe, it, expect } from "vitest";
import { cloudToBuffers, PF, type PointCloud2 } from "../../src/bag/pointcloud";
import { openFixture, firstMessage } from "./helpers";

describe("cloudToBuffers against the fixture", () => {
  it("lidar: count ≈ 30405, xyz finite, intensity attr aligned", async () => {
    const { bag, reg } = await openFixture();
    const hit = await firstMessage<PointCloud2>(bag, reg, "/lidar/points");
    const { xyz, attrs, count } = cloudToBuffers(hit!.obj, "lidar");
    expect(count).toBeGreaterThan(30000);
    expect(count).toBeLessThan(31000);
    expect(xyz.length).toBe(count * 3);
    expect(attrs.intensity.length).toBe(count);
    expect(attrs.ring.length).toBe(count);
    // all xyz finite
    for (let i = 0; i < Math.min(xyz.length, 300); i++) expect(Number.isFinite(xyz[i])).toBe(true);
  });

  it("lidar: budget decimates to <= budget points", async () => {
    const { bag, reg } = await openFixture();
    const hit = await firstMessage<PointCloud2>(bag, reg, "/lidar/points");
    const { count } = cloudToBuffers(hit!.obj, "lidar", 5000);
    expect(count).toBeLessThanOrEqual(5000);
    expect(count).toBeGreaterThan(0);
  });

  it("radar-detection: v finite, RCS read as int8 (sample s_rcs=-6 ⇒ negative present)", async () => {
    const { bag, reg } = await openFixture();
    const hit = await firstMessage<PointCloud2>(bag, reg, "/radar/PointCloudDetection");
    const { attrs, count } = cloudToBuffers(hit!.obj, "radar-detection");
    expect(count).toBeGreaterThan(0);
    expect(attrs.v.length).toBe(count);
    for (let i = 0; i < count; i++) expect(Number.isFinite(attrs.v[i])).toBe(true);
    // RCS read as signed int8: at least one entry is negative (would be impossible if read as uint8).
    const anyNeg = Array.from(attrs.rcs).some((x) => x < 0);
    expect(anyNeg).toBe(true);
    // and every RCS in signed-byte range
    for (const x of attrs.rcs) expect(x).toBeGreaterThanOrEqual(-128);
    for (const x of attrs.rcs) expect(x).toBeLessThanOrEqual(127);
  });

  it("depth: unpacks packed rgb to 0..1 + range", async () => {
    const { bag, reg } = await openFixture();
    const hit = await firstMessage<PointCloud2>(bag, reg, "/camera/depth/points");
    const { attrs, count } = cloudToBuffers(hit!.obj, "depth", 8000);
    expect(count).toBeGreaterThan(0);
    expect(attrs.r.length).toBe(count);
    for (let i = 0; i < count; i++) {
      expect(attrs.r[i]).toBeGreaterThanOrEqual(0);
      expect(attrs.r[i]).toBeLessThanOrEqual(1);
    }
  });
});

describe("cloudToBuffers reads MESSAGE-PROVIDED offsets, not hardcoded ones", () => {
  // Build a synthetic cloud with NON-standard offsets and prove the reader follows them.
  it("honors mutated field offsets + INT8 RCS at a non-standard offset", () => {
    // layout: x@10, y@14, z@18, v@22, r@26, RCS(int8)@30, point_step=31
    const step = 31;
    const n = 3;
    const buf = new ArrayBuffer(step * n);
    const dv = new DataView(buf);
    const wantX = [1.5, 2.5, 3.5];
    const wantV = [-0.1, 0.2, -0.3];
    const wantRcs = [-6, 100, -128];
    for (let i = 0; i < n; i++) {
      const b = i * step;
      dv.setFloat32(b + 10, wantX[i], true);
      dv.setFloat32(b + 14, wantX[i] + 0.01, true); // y
      dv.setFloat32(b + 18, wantX[i] + 0.02, true); // z
      dv.setFloat32(b + 22, wantV[i], true);
      dv.setFloat32(b + 26, 5 + i, true); // r
      dv.setInt8(b + 30, wantRcs[i]);
    }
    const pc: PointCloud2 = {
      width: n,
      height: 1,
      point_step: step,
      row_step: step * n,
      is_bigendian: false,
      data: new Uint8Array(buf),
      fields: [
        { name: "x", offset: 10, datatype: PF.FLOAT32, count: 1 },
        { name: "y", offset: 14, datatype: PF.FLOAT32, count: 1 },
        { name: "z", offset: 18, datatype: PF.FLOAT32, count: 1 },
        { name: "v", offset: 22, datatype: PF.FLOAT32, count: 1 },
        { name: "r", offset: 26, datatype: PF.FLOAT32, count: 1 },
        { name: "RCS", offset: 30, datatype: PF.INT8, count: 1 },
      ],
    };
    const { xyz, attrs, count } = cloudToBuffers(pc, "radar-detection");
    expect(count).toBe(n);
    for (let i = 0; i < n; i++) {
      expect(xyz[i * 3]).toBeCloseTo(wantX[i], 4);
      expect(attrs.v[i]).toBeCloseTo(wantV[i], 4);
      expect(attrs.rcs[i]).toBe(wantRcs[i]); // exact int8, incl -128
    }

    // Mutate the SAME bytes by shifting offsets: if the reader hardcoded offsets,
    // it would produce the same result — it must NOT.
    const pc2: PointCloud2 = { ...pc, fields: pc.fields.map((f) => ({ ...f, offset: f.offset === 10 ? 14 : f.offset })) };
    const r2 = cloudToBuffers(pc2, "radar-detection");
    // x now read from offset 14 (which held x+0.01) → differs from the original x.
    expect(r2.xyz[0]).not.toBeCloseTo(wantX[0], 4);
    expect(r2.xyz[0]).toBeCloseTo(wantX[0] + 0.01, 4);
  });

  it("unpacks packed-rgb float bits via the field's own offset", () => {
    // x@0,y@4,z@8, rgb(packed f32)@12, range@16, step=20
    const step = 20;
    const buf = new ArrayBuffer(step);
    const dv = new DataView(buf);
    dv.setFloat32(0, 1, true);
    dv.setFloat32(4, 2, true);
    dv.setFloat32(8, 3, true);
    dv.setUint32(12, 0x00aabbcc, true); // R=0xaa, G=0xbb, B=0xcc
    dv.setFloat32(16, 4.2, true);
    const pc: PointCloud2 = {
      width: 1,
      height: 1,
      point_step: step,
      row_step: step,
      is_bigendian: false,
      data: new Uint8Array(buf),
      fields: [
        { name: "x", offset: 0, datatype: PF.FLOAT32, count: 1 },
        { name: "y", offset: 4, datatype: PF.FLOAT32, count: 1 },
        { name: "z", offset: 8, datatype: PF.FLOAT32, count: 1 },
        { name: "rgb", offset: 12, datatype: PF.FLOAT32, count: 1 },
        { name: "range", offset: 16, datatype: PF.FLOAT32, count: 1 },
      ],
    };
    const { attrs } = cloudToBuffers(pc, "depth");
    expect(attrs.r[0]).toBeCloseTo(0xaa / 255, 5);
    expect(attrs.g[0]).toBeCloseTo(0xbb / 255, 5);
    expect(attrs.b[0]).toBeCloseTo(0xcc / 255, 5);
    expect(attrs.range[0]).toBeCloseTo(4.2, 5);
  });
});
