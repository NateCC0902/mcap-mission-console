import { describe, it, expect } from "vitest";
import { LRU } from "../../src/state/frameCache";

describe("LRU", () => {
  it("stores, retrieves, and reports presence", () => {
    const lru = new LRU<string, number>(3);
    lru.set("a", 1);
    expect(lru.get("a")).toBe(1);
    expect(lru.has("a")).toBe(true);
    expect(lru.has("z")).toBe(false);
    expect(lru.get("z")).toBeUndefined();
  });

  it("evicts the least-recently-used over capacity", () => {
    const lru = new LRU<string, number>(2);
    lru.set("a", 1);
    lru.set("b", 2);
    lru.get("a"); // refresh a → b is now LRU
    lru.set("c", 3); // evicts b
    expect(lru.has("a")).toBe(true);
    expect(lru.has("b")).toBe(false);
    expect(lru.has("c")).toBe(true);
    expect(lru.size).toBe(2);
  });

  it("rejects capacity < 1", () => {
    expect(() => new LRU<string, number>(0)).toThrow();
  });
});
