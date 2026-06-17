// ============================================================================
// Tiny generic LRU. Pure, no React — used to cache decoded heavy frames keyed
// by `topic+logTime` (tech-notes.md §5). Map iteration order is insertion
// order, so the first key is the least-recently-used; re-set on get to refresh.
// ============================================================================

export class LRU<K, V> {
  private map = new Map<K, V>();

  constructor(private capacity: number) {
    if (capacity < 1) throw new Error(`LRU capacity must be >= 1 (got ${capacity})`);
  }

  get(key: K): V | undefined {
    const v = this.map.get(key);
    if (v === undefined) return undefined;
    // refresh recency: delete + re-insert moves it to the newest position.
    this.map.delete(key);
    this.map.set(key, v);
    return v;
  }

  has(key: K): boolean {
    return this.map.has(key);
  }

  set(key: K, value: V): void {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, value);
    if (this.map.size > this.capacity) {
      // evict least-recently-used = first inserted key still present.
      const oldest = this.map.keys().next().value as K;
      this.map.delete(oldest);
    }
  }

  get size(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }
}
