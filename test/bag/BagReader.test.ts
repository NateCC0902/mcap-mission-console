import { describe, it, expect } from "vitest";
import { openFixture } from "./helpers";

describe("BagReader.open + summary", () => {
  it("reads the index and reports a coherent summary", async () => {
    const { bag } = await openFixture();
    const s = bag.summary();

    // channelCount comes from channelsById.size (authoritative).
    expect(s.channelCount).toBeGreaterThanOrEqual(55);
    expect(s.messageCount).toBeGreaterThan(0);
    expect(s.durationSec).toBeGreaterThanOrEqual(3);
    expect(s.durationSec).toBeLessThanOrEqual(55);

    const topicNames = s.topics.map((t) => t.topic);
    for (const t of [
      "/lidar/points",
      "/imu/data",
      "/gps/fix",
      "/usv/telemetry",
      "/radar/PointCloudDetection",
    ]) {
      expect(topicNames).toContain(t);
    }
  });

  it("carries schema names, hz, and category/color per topic", async () => {
    const { bag } = await openFixture();
    const s = bag.summary();
    const lidar = s.topics.find((t) => t.topic === "/lidar/points")!;
    expect(lidar.type).toBe("sensor_msgs/msg/PointCloud2");
    expect(lidar.count).toBeGreaterThan(0);
    expect(lidar.hz).toBeGreaterThan(0);
    expect(lidar.category).toBe("perc");
    expect(typeof lidar.color).toBe("string");
  });
});
