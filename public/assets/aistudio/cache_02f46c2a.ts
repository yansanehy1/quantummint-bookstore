// Content-addressed audio cache. Same text, speed, pitch and engine version
// give the same file, so re-publishing an unchanged chapter costs nothing.

import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export function cacheKey(parts: Record<string, unknown>): string {
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

export type CacheEntry = { file: string; durationMs: number };

export class AudioCache {
  constructor(private readonly dir: string) {}

  async init(): Promise<void> {
    await mkdir(path.join(this.dir, '.meta'), { recursive: true });
  }

  private metaPath(key: string): string {
    return path.join(this.dir, '.meta', `${key}.json`);
  }

  async get(key: string): Promise<CacheEntry | null> {
    try {
      return JSON.parse(await readFile(this.metaPath(key), 'utf8')) as CacheEntry;
    } catch {
      return null;
    }
  }

  async put(key: string, wav: Buffer, durationMs: number): Promise<CacheEntry> {
    const entry: CacheEntry = { file: `${key}.wav`, durationMs };
    await writeFile(path.join(this.dir, entry.file), wav);
    await writeFile(this.metaPath(key), JSON.stringify(entry));
    return entry;
  }
}
