import { describe, it, expect } from "vitest";
import {
  decodeImuRpy,
  decodeImuAccel,
  decodeObjectList,
  decodeTelemetry,
  markerFromEvent,
  markerKindFor,
} from "../../src/bag/decoders";
import { openFixture, firstMessage } from "./helpers";

const TELEMETRY_KEYS = [
  "om1_rpm", "om1_cur", "om2_rpm", "om2_cur",
  "mode_a", "mode_b", "temp_c", "temp_m",
  "bms_v", "bms_c", "heading",
  "target_a", "target_b", "commanded_a", "commanded_b",
  "target_side_left_pwm", "target_side_right_pwm",
  "last_arduino_command", "can_connected", "arduino_connected",
  "imu_connected", "imu_serial_connected", "imu_source",
  "imu_age_sec", "motors_running", "heading_locked", "lock_target", "stamp_ns",
];

describe("decoders against the fixture", () => {
  it("/imu/rpy → degrees object", async () => {
    const { bag, reg } = await openFixture();
    const hit = await firstMessage<never>(bag, reg, "/imu/rpy");
    const rpy = decodeImuRpy(hit!.obj, hit!.logTimeNs);
    expect(rpy.roll).toBeTypeOf("number");
    expect(rpy.pitch).toBeTypeOf("number");
    expect(rpy.yaw).toBeTypeOf("number");
    // yaw is in degrees (sample ~38°, certainly |yaw| can exceed 2π)
    expect(rpy.yaw).toBeGreaterThan(2 * Math.PI);
    expect(rpy.logTimeNs).toBe(hit!.logTimeNs);
  });

  it("/usv/telemetry JSON parses with all 30 keys incl heading,bms_v,motors_running,stamp_ns", async () => {
    const { bag, reg } = await openFixture();
    const hit = await firstMessage<{ data: string }>(bag, reg, "/usv/telemetry");
    const tel = decodeTelemetry(hit!.obj) as unknown as Record<string, unknown>;
    for (const k of TELEMETRY_KEYS) expect(tel, `missing key ${k}`).toHaveProperty(k);
    expect(Object.keys(tel).length).toBeGreaterThanOrEqual(30);
    expect(typeof tel.heading).toBe("number");
    expect(typeof tel.bms_v).toBe("number");
    expect(typeof tel.motors_running).toBe("boolean");
    expect(typeof tel.stamp_ns).toBe("number");
  });

  it("/radar/ObjectList decode + objectlist_numofobjects matches valid count", async () => {
    const { bag, reg } = await openFixture();
    const hit = await firstMessage<{ objectlist_numofobjects: number }>(bag, reg, "/radar/ObjectList");
    const n = hit!.obj.objectlist_numofobjects;
    const objs = decodeObjectList(hit!.obj as never);
    expect(objs.length).toBe(n);
    expect(n).toBeGreaterThanOrEqual(0);
    if (objs.length > 0) {
      const o = objs[0];
      expect(o.id).toBeTypeOf("number");
      expect(o.x).toBeTypeOf("number");
      expect(typeof o.classLabel).toBe("string");
      // sample object[0] is classified hazard (u_classification_hazard=100)
      expect(o.existence).toBeGreaterThanOrEqual(0);
    }
  });

  it("/lidar/imu accel z ≈ 9–10 (real gravity-bearing accel)", async () => {
    const { bag, reg } = await openFixture();
    const hit = await firstMessage<never>(bag, reg, "/lidar/imu");
    const a = decodeImuAccel(hit!.obj);
    expect(a.z).toBeGreaterThanOrEqual(9);
    expect(a.z).toBeLessThanOrEqual(10);
  });
});

describe("markerFromEvent severity heuristic", () => {
  it("classifies the three severity classes (error → warn → info, first match wins)", () => {
    expect(markerKindFor("EMERGENCY STOP - all outputs zeroed")).toBe("error");
    expect(markerKindFor("CAN failed: bus off")).toBe("error");
    expect(markerKindFor("Command timeout (1.0s) - outputs stopped")).toBe("error");

    expect(markerKindFor("WARNING: OM1 did not confirm CAN mode")).toBe("warn");
    expect(markerKindFor("Heading lock OFF - IMU heading stale")).toBe("warn");
    expect(markerKindFor("Arduino not connected - command not sent")).toBe("warn");

    expect(markerKindFor("Arduino connected: /dev/usv_arduino")).toBe("info");
    expect(markerKindFor("Heading locked -> 90 deg")).toBe("info");

    // error takes precedence over warn when both substrings present
    expect(markerKindFor("WARNING: IMU failed")).toBe("error");

    const m = markerFromEvent("EMERGENCY STOP", 123n);
    expect(m.kind).toBe("error");
    expect(m.color).toBe("#f87171");
    expect(m.tNs).toBe(123n);
    expect(markerFromEvent("Arduino connected", 1n).color).toBe("#34d399");
    expect(markerFromEvent("Heading stale", 1n).color).toBe("#fbbf24");
  });
});
