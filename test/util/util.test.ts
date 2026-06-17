import { describe, expect, it } from "vitest";
import { fmtT, fmtBytes, fmtInt, f, quatToRpy, deg } from "../../src/util/format";
import { sogCog, isValidFix } from "../../src/util/geo";
import { barOf, qual, fillBars } from "../../src/util/comms";

describe("format", () => {
  it("fmtT → MM:SS", () => {
    expect(fmtT(65)).toBe("01:05");
    expect(fmtT(5268)).toBe("87:48");
    expect(fmtT(-3)).toBe("00:00");
  });
  it("fmtBytes (decimal, matches header chip)", () => {
    expect(fmtBytes(6_227_000_000)).toBe("6.2 GB");
    expect(fmtBytes(76_000_000)).toBe("76.0 MB");
  });
  it("fmtInt with thousands separators", () => {
    expect(fmtInt(322405)).toBe("322,405");
  });
  it("f formats or dashes", () => {
    expect(f(null)).toBe("--");
    expect(f(NaN)).toBe("--");
    expect(f(3.14159, 2)).toBe("3.14");
  });
  it("quatToRpy identity is zero", () => {
    const r = quatToRpy(0, 0, 0, 1);
    expect(deg(r.roll)).toBeCloseTo(0);
    expect(deg(r.pitch)).toBeCloseTo(0);
    expect(deg(r.yaw)).toBeCloseTo(0);
  });
});

describe("geo SOG/COG", () => {
  const base = { lat: 22.99, lon: 120.16 };
  it("1 m north over 1 s → 1 m/s, COG 0°", () => {
    const r = sogCog({ ...base, t: 0 }, { lat: base.lat + 1 / 111320, lon: base.lon, t: 1 });
    expect(r!.sog).toBeCloseTo(1, 2);
    expect(r!.cog).toBeCloseTo(0, 1);
  });
  it("1 m east over 1 s → 1 m/s, COG 90°", () => {
    const dE = 1 / (111320 * Math.cos((base.lat * Math.PI) / 180));
    const r = sogCog({ ...base, t: 0 }, { lat: base.lat, lon: base.lon + dE, t: 1 });
    expect(r!.sog).toBeCloseTo(1, 2);
    expect(r!.cog).toBeCloseTo(90, 1);
  });
  it("zero Δt → null", () => {
    expect(sogCog({ ...base, t: 1 }, { ...base, t: 1 })).toBe(null);
  });
  it("isValidFix gates NO_FIX and (0,0)", () => {
    expect(isValidFix(0, 0, -1)).toBe(false);
    expect(isValidFix(0, 0, 0)).toBe(false);
    expect(isValidFix(22.99, 120.16, 2)).toBe(true);
    expect(isValidFix(22.99, 120.16, -1)).toBe(false);
  });
});

describe("comms bars", () => {
  it("barOf maps RSSI to 0..4", () => {
    expect(barOf(-45)).toBe(4);
    expect(barOf(-85)).toBe(0);
    expect(barOf(-65)).toBe(2);
  });
  it("qual colours by bar count", () => {
    expect(qual(4)).toBe("#34d399");
    expect(qual(2)).toBe("#fbbf24");
    expect(qual(1)).toBe("#f87171");
  });
  it("fillBars lights only lit bars", () => {
    const f2 = fillBars(2);
    expect(f2[0]).toBe("#fbbf24");
    expect(f2[1]).toBe("#fbbf24");
    expect(f2[2]).toBe("#1c3047");
    expect(f2[3]).toBe("#1c3047");
  });
});
