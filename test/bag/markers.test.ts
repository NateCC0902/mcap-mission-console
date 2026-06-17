import { describe, it, expect } from "vitest";
import { markerFromEvent, markerKindFor } from "../../src/bag/decoders";

describe("markerFromEvent", () => {
  it("strips the redundant [HH:MM:SS] wall-clock prefix from the label", () => {
    const m = markerFromEvent("[15:40:00] Arduino connected: /dev/usv_arduino", 100n);
    expect(m.label).toBe("Arduino connected: /dev/usv_arduino");
    expect(m.tNs).toBe(100n);
  });

  it("keeps messages without a prefix unchanged", () => {
    expect(markerFromEvent("Heading locked -> 90 deg", 5n).label).toBe("Heading locked -> 90 deg");
  });

  it("classifies severity (error → warn → info, first match wins)", () => {
    expect(markerKindFor("EMERGENCY STOP - all outputs zeroed")).toBe("error");
    expect(markerKindFor("CAN failed: bus off")).toBe("error");
    expect(markerKindFor("WARNING: OM1 did not confirm CAN mode")).toBe("warn");
    expect(markerKindFor("Heading lock OFF - IMU heading stale")).toBe("warn");
    expect(markerKindFor("Arduino connected: /dev/usv_arduino")).toBe("info");
  });

  it("colours by kind", () => {
    expect(markerFromEvent("EMERGENCY", 0n).color).toBe("#f87171");
    expect(markerFromEvent("WARNING: stale", 0n).color).toBe("#fbbf24");
    expect(markerFromEvent("connected", 0n).color).toBe("#34d399");
  });
});
