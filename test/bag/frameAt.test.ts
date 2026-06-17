import { describe, it, expect } from "vitest";
import { openFixture } from "./helpers";

// frameAt's contract: the newest message with logTime ≤ t. The worker implements
// this via readMessages({ topics:[topic], endTime:t, reverse:true }) → first. We
// test that exact reader behavior here (the worker is browser/worker-only).
async function frameAt(topic: string, tNs: bigint) {
  const { bag } = await openFixture();
  for await (const rec of bag.readMessages({ topics: [topic], endTime: tNs, reverse: true })) {
    return rec.logTime;
  }
  return null;
}

describe("frameAt nearest-message ≤ t", () => {
  it("returns the newest message at or before t", async () => {
    const { bag } = await openFixture();
    // collect a few lidar logTimes ascending
    const times: bigint[] = [];
    for await (const rec of bag.readMessages({ topics: ["/lidar/points"] })) {
      times.push(rec.logTime);
      if (times.length >= 5) break;
    }
    expect(times.length).toBeGreaterThanOrEqual(3);

    // exactly at the 3rd timestamp → returns the 3rd
    const exact = await frameAt("/lidar/points", times[2]);
    expect(exact).toBe(times[2]);

    // just before the 3rd (between 2nd and 3rd) → returns the 2nd
    const between = times[1] + (times[2] - times[1]) / 2n;
    const got = await frameAt("/lidar/points", between);
    expect(got).toBe(times[1]);

    // before the first → null
    const before = await frameAt("/lidar/points", times[0] - 1n);
    expect(before).toBeNull();
  });
});
