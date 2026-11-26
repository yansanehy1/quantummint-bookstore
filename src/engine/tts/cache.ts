// Content-addressed audio cache. Same text, speed, pitch and engine version
// give the same audio URL and metadata, so repeat synthesis costs nothing.

export function cacheKey(parts: Record<string, unknown>): string {
  const str = JSON.stringify(parts);
  let h1 = 0xdeadbeef ^ str.length;
  let h2 = 0x41c6ce57 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

export type CacheEntry = {
  id: string;
  audioUrl: string;
  durationMs: number;
  byteLength: number;
};

class NativeAudioCache {
  private readonly store = new Map<string, CacheEntry>();

  get(key: string): CacheEntry | null {
    return this.store.get(key) ?? null;
  }

  put(key: string, audioUrl: string, durationMs: number, byteLength: number): CacheEntry {
    const entry: CacheEntry = { id: key, audioUrl, durationMs, byteLength };
    this.store.set(key, entry);
    return entry;
  }

  clear(): void {
    for (const entry of this.store.values()) {
      if (entry.audioUrl.startsWith('blob:')) {
        URL.revokeObjectURL(entry.audioUrl);
      }
    }
    this.store.clear();
  }
}

export const audioCache = new NativeAudioCache();
