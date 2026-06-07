// ============================================================================
// Disk Cache for Zotero Items
// ============================================================================

import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { ZoteroItem, ZoteroCacheMeta, CacheOptions } from './types.js';

const DEFAULT_TTL_HOURS = 4;

export class CacheManager {
  private cacheDir: string;
  private ttlMs: number;

  constructor(options: CacheOptions) {
    this.cacheDir = options.cacheDir;
    this.ttlMs = (options.ttlHours || DEFAULT_TTL_HOURS) * 60 * 60 * 1000;
  }

  private getCachePath(libraryId: string): string {
    return join(this.cacheDir, `zotero-${libraryId}`, 'items.json');
  }

  private getMetaPath(libraryId: string): string {
    return join(this.cacheDir, `zotero-${libraryId}`, 'meta.json');
  }

  private async ensureCacheDir(libraryId: string): Promise<void> {
    const dir = join(this.cacheDir, `zotero-${libraryId}`);
    await mkdir(dir, { recursive: true });
  }

  async isCacheFresh(libraryId: string): Promise<boolean> {
    try {
      const metaPath = this.getMetaPath(libraryId);
      const stats = await stat(metaPath);
      const age = Date.now() - stats.mtimeMs;
      return age < this.ttlMs;
    } catch {
      return false;
    }
  }

  async getCacheMeta(libraryId: string): Promise<ZoteroCacheMeta | null> {
    try {
      const metaPath = this.getMetaPath(libraryId);
      const content = await readFile(metaPath, 'utf-8');
      return JSON.parse(content) as ZoteroCacheMeta;
    } catch {
      return null;
    }
  }

  async setCacheMeta(libraryId: string, meta: ZoteroCacheMeta): Promise<void> {
    await this.ensureCacheDir(libraryId);
    const metaPath = this.getMetaPath(libraryId);
    await writeFile(metaPath, JSON.stringify(meta, null, 2), 'utf-8');
  }

  async getItems(libraryId: string): Promise<ZoteroItem[] | null> {
    try {
      const cachePath = this.getCachePath(libraryId);
      const content = await readFile(cachePath, 'utf-8');
      return JSON.parse(content) as ZoteroItem[];
    } catch {
      return null;
    }
  }

  async setItems(libraryId: string, items: ZoteroItem[]): Promise<void> {
    await this.ensureCacheDir(libraryId);
    const cachePath = this.getCachePath(libraryId);
    await writeFile(cachePath, JSON.stringify(items, null, 2), 'utf-8');
  }

  async clearCache(libraryId: string): Promise<void> {
    const dir = join(this.cacheDir, `zotero-${libraryId}`);
    try {
      const { rm } = await import('node:fs/promises');
      await rm(dir, { recursive: true, force: true });
    } catch {
      // Ignore
    }
  }
}

export function createCacheManager(cacheDir: string, ttlHours?: number): CacheManager {
  return new CacheManager({
    cacheDir,
    ttlHours: ttlHours || DEFAULT_TTL_HOURS,
  });
}
