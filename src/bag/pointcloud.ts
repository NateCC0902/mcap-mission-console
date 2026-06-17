// ============================================================================
// PointCloud2 → typed-array buffers. Read fields BY OFFSET from the decoded
// message's own `fields`/`point_step`/`width` — never hardcode offsets. One
// DataView over the raw buffer, little-endian. See tech-notes.md §3 and the
// exact per-cloud layouts in bag-reference.md §4 (lidar step 22; radar-detection
// step 29 with RCS as INT8@20 breaking float alignment; radar-object step 20;
// depth step 20 with packed-rgb f32 @12).
// ============================================================================

/** ROS PointField datatypes. */
export const PF = {
  INT8: 1,
  UINT8: 2,
  INT16: 3,
  UINT16: 4,
  INT32: 5,
  UINT32: 6,
  FLOAT32: 7,
  FLOAT64: 8,
} as const;

export interface PointField {
  name: string;
  offset: number;
  datatype: number;
  count: number;
}

export interface PointCloud2 {
  width: number;
  height: number;
  point_step: number;
  row_step: number;
  is_bigendian: boolean;
  data: Uint8Array;
  fields: PointField[];
}

/** which cloud topic — drives the attribute set we extract. */
export type CloudKind = "lidar" | "radar-detection" | "radar-object" | "depth";

export interface CloudBuffers {
  /** interleaved xyz, length = count*3 */
  xyz: Float32Array;
  /** per-point scalar channels (each length = count) */
  attrs: Record<string, Float32Array>;
  count: number;
}

/** read one numeric field at `base+offset` honoring its datatype. */
function readField(dv: DataView, base: number, f: PointField, le: boolean): number {
  switch (f.datatype) {
    case PF.INT8:
      return dv.getInt8(base + f.offset);
    case PF.UINT8:
      return dv.getUint8(base + f.offset);
    case PF.INT16:
      return dv.getInt16(base + f.offset, le);
    case PF.UINT16:
      return dv.getUint16(base + f.offset, le);
    case PF.INT32:
      return dv.getInt32(base + f.offset, le);
    case PF.UINT32:
      return dv.getUint32(base + f.offset, le);
    case PF.FLOAT32:
      return dv.getFloat32(base + f.offset, le);
    case PF.FLOAT64:
      return dv.getFloat64(base + f.offset, le);
    default:
      return NaN;
  }
}

/**
 * Decode a PointCloud2 into xyz + per-kind attribute buffers, reading every
 * field at the offset the message declares. `budget` caps the point count via
 * stride decimation (keep every step-th point).
 */
export function cloudToBuffers(pc: PointCloud2, kind: CloudKind, budget?: number): CloudBuffers {
  const le = !pc.is_bigendian;
  const stride = pc.point_step;
  const n = pc.width * Math.max(1, pc.height);
  const dv = new DataView(pc.data.buffer, pc.data.byteOffset, pc.data.byteLength);

  const fieldBy = new Map(pc.fields.map((f) => [f.name, f]));
  const need = (name: string): PointField => {
    const f = fieldBy.get(name);
    if (!f) throw new Error(`PointCloud2 missing field "${name}" (${kind})`);
    return f;
  };

  const xf = need("x"), yf = need("y"), zf = need("z");

  // decimation: keep every `step`-th point so kept <= budget.
  const step = budget && budget > 0 ? Math.max(1, Math.ceil(n / budget)) : 1;
  const kept = Math.ceil(n / step);

  const xyz = new Float32Array(kept * 3);
  const attrs: Record<string, Float32Array> = {};

  // per-kind attribute fields (read strictly by the message's own offsets)
  const attrFields: { key: string; field: PointField; rgb?: boolean }[] = [];
  const addAttr = (key: string, fieldName: string) => {
    const f = need(fieldName);
    attrs[key] = new Float32Array(kept);
    attrFields.push({ key, field: f });
  };

  switch (kind) {
    case "lidar":
      addAttr("intensity", "intensity");
      addAttr("ring", "ring");
      break;
    case "radar-detection":
      addAttr("v", "v");
      addAttr("r", "r");
      // RCS is INT8 — readField uses the field's datatype, so getInt8 is honored.
      addAttr("rcs", "RCS");
      break;
    case "radar-object":
      addAttr("vx", "vx");
      addAttr("vy", "vy");
      break;
    case "depth": {
      // packed rgb float at offset 12: reinterpret the 4 bytes as uint32 0x00RRGGBB.
      const rgbF = need("rgb");
      attrs.r = new Float32Array(kept);
      attrs.g = new Float32Array(kept);
      attrs.b = new Float32Array(kept);
      attrFields.push({ key: "rgb", field: rgbF, rgb: true });
      addAttr("range", "range");
      break;
    }
  }

  let w = 0;
  for (let i = 0; i < n; i += step) {
    const base = i * stride;
    const p = w * 3;
    xyz[p] = readField(dv, base, xf, le);
    xyz[p + 1] = readField(dv, base, yf, le);
    xyz[p + 2] = readField(dv, base, zf, le);

    for (const a of attrFields) {
      if (a.rgb) {
        // read raw bits via getUint32 over the field's own offset, unpack 0x00RRGGBB.
        const u = dv.getUint32(base + a.field.offset, le);
        attrs.r[w] = ((u >> 16) & 0xff) / 255;
        attrs.g[w] = ((u >> 8) & 0xff) / 255;
        attrs.b[w] = (u & 0xff) / 255;
      } else {
        attrs[a.key][w] = readField(dv, base, a.field, le);
      }
    }
    w++;
  }

  // w should equal kept; guard against off-by-one from ceil by trimming views.
  if (w !== kept) {
    const xyzT = xyz.subarray(0, w * 3);
    const out: Record<string, Float32Array> = {};
    for (const k of Object.keys(attrs)) out[k] = attrs[k].subarray(0, w);
    return { xyz: new Float32Array(xyzT), attrs: Object.fromEntries(Object.entries(out).map(([k, v]) => [k, new Float32Array(v)])), count: w };
  }

  return { xyz, attrs, count: w };
}
