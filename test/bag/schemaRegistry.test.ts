import { describe, it, expect } from "vitest";
import { openFixture, firstMessage } from "./helpers";

describe("schemaRegistry", () => {
  it("builds a reader for the CUSTOM ars548 DetectionList with zero hand-written defs", async () => {
    const { bag, reg } = await openFixture();
    const chId = reg.channelIdForTopic("/radar/DetectionList");
    expect(chId).toBeDefined();
    expect(reg.schemaNameForChannel(chId!)).toBe("ars548_messages/msg/DetectionList");

    // decoding proves the embedded ros2msg text (incl. nested Detection[]) parsed.
    const hit = await firstMessage<Record<string, unknown>>(bag, reg, "/radar/DetectionList");
    expect(hit).not.toBeNull();
    const m = hit!.obj as Record<string, unknown>;
    expect(typeof m.list_numofdetections).toBe("number");
    expect(Array.isArray(m.list_detections)).toBe(true);
    expect((m.list_detections as unknown[]).length).toBe(800); // fixed-size array
  });

  it("resolves topics ↔ channel ids both ways", async () => {
    const { reg } = await openFixture();
    const chId = reg.channelIdForTopic("/imu/data")!;
    expect(reg.topicForChannel(chId)).toBe("/imu/data");
    expect(reg.channelIdForTopic("/does/not/exist")).toBeUndefined();
  });
});
