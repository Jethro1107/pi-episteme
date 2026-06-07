// ============================================================================
// Zotero Provider
// ============================================================================

import ZoteroApiClient from 'zotero-api-client';
import { spawn } from 'child_process';
import { writeFile, mkdir, readFile, unlink } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import type {
  ZoteroConfig,
  ZoteroItem,
  SourceDoc,
  SourceProvider,
  ImportContent,
} from './types.js';
import { formatAuthors, extractYear } from './types.js';
import { CacheManager, createCacheManager } from './cache.js';

const DEFAULT_LIMIT = 100;
const RATE_LIMIT_WAIT_MS = 2000;

export function getZoteroConfigFromEnv(): ZoteroConfig | null {
  const apiKey = process.env.ZOTERO_API_KEY;
  const libraryId = process.env.ZOTERO_LIBRARY_ID;
  
  if (!apiKey || !libraryId) return null;
  
  return {
    apiKey,
    libraryType: (process.env.ZOTERO_LIBRARY_TYPE as 'user' | 'group') || 'user',
    libraryId,
  };
}

export function validateZoteroConfig(config: Partial<ZoteroConfig>): config is ZoteroConfig {
  if (!config.apiKey) throw new Error('Zotero API key is required');
  if (!config.libraryId) throw new Error('Zotero library ID is required');
  if (!config.libraryType || !['user', 'group'].includes(config.libraryType)) {
    throw new Error('Zotero library type must be "user" or "group"');
  }
  const parsedId = parseInt(config.libraryId, 10);
  if (isNaN(parsedId)) {
    throw new Error('Zotero library ID must be a number');
  }
  return true;
}

export class ZoteroProvider implements SourceProvider {
  name = 'Zotero';
  private config: ZoteroConfig;
  private api: ReturnType<typeof ZoteroApiClient>;
  private cache: CacheManager;

  constructor(config: ZoteroConfig, cacheDir: string, ttlHours = 4) {
    this.config = config;
    this.cache = createCacheManager(cacheDir, ttlHours);
    
    const libraryId = parseInt(config.libraryId, 10);
    this.api = ZoteroApiClient(config.apiKey).library(config.libraryType, libraryId);
  }

  isConfigured(): boolean {
    try {
      validateZoteroConfig(this.config);
      return true;
    } catch {
      return false;
    }
  }

  getConfigIssues(): string[] {
    const issues: string[] = [];
    if (!this.config.apiKey) issues.push('ZOTERO_API_KEY not set');
    if (!this.config.libraryId) issues.push('ZOTERO_LIBRARY_ID not set');
    return issues;
  }

  async fetchIndex(): Promise<SourceDoc[]> {
    const isFresh = await this.cache.isCacheFresh(this.config.libraryId);
    
    if (isFresh) {
      const cached = await this.cache.getItems(this.config.libraryId);
      if (cached) return cached.map(this.normalizeItem);
    }

    return this.fetchFromApi();
  }

  private async fetchFromApi(): Promise<SourceDoc[]> {
    let allItems: ZoteroItem[] = [];
    let totalResults = 0;
    let libraryVersion = 0;

    try {
      // Get total count
      const countResponse = await this.api.items().top().get({ limit: 0 });
      totalResults = (countResponse as any).getTotalResults() ?? 0;
      libraryVersion = (countResponse as any).getVersion() ?? 0;

      if (totalResults === 0) return [];

      // Fetch in pages
      let start = 0;
      while (start < totalResults) {
        const response = await this.api.items().top().get({
          limit: DEFAULT_LIMIT,
          start,
          sort: 'dateModified',
          direction: 'desc',
        });

        const items = (response as any).getData() as ZoteroItem[];
        allItems = allItems.concat(items);
        start += DEFAULT_LIMIT;
      }

      // Cache results
      await this.cache.setItems(this.config.libraryId, allItems);
      await this.cache.setCacheMeta(this.config.libraryId, {
        cachedAt: Date.now(),
        itemCount: allItems.length,
        lastItemKey: allItems.length > 0 ? allItems[allItems.length - 1].key : '',
        libraryVersion,
        totalResults,
      });

      return allItems.map(this.normalizeItem);
    } catch (error) {
      // Try cached on failure
      const cached = await this.cache.getItems(this.config.libraryId);
      if (cached && cached.length > 0) {
        return cached.map(this.normalizeItem);
      }
      throw error;
    }
  }

  private normalizeItem(item: ZoteroItem): SourceDoc {
    return {
      id: item.key,
      title: item.data.title || 'Untitled',
      authors: formatAuthors(item.data.creators || []),
      year: extractYear(item.data.date) || extractYear(item.data.dateAdded) || null,
      tags: (item.data.tags || []).map(t => t.tag),
      preview: item.data.abstractNote,
      sourceType: 'zotero',
    };
  }

  async getContent(id: string): Promise<ImportContent> {
    try {
      // Find PDF attachment
      const attachments = await this.getAttachments(id);
      const pdfAttachment = attachments.find(a => a.mimeType === 'application/pdf');
      
      if (!pdfAttachment) {
        return { success: false, error: 'No PDF attachment found' };
      }

      // Download PDF
      const pdfPath = await this.downloadAttachment(pdfAttachment.key);
      if (!pdfPath) {
        return { success: false, error: 'PDF download failed' };
      }

      // Convert to markdown
      const mdPath = join(dirname(pdfPath), `${id}.md`);
      const converted = await this.convertPdfToMarkdown(pdfPath, mdPath);
      
      // Clean up PDF
      await unlink(pdfPath).catch(() => {});

      if (!converted.success) {
        return { success: false, error: converted.error || 'Conversion failed' };
      }

      // Read converted content
      const content = await readFile(mdPath, 'utf-8');
      await unlink(mdPath).catch(() => {});

      return { success: true, markdown: content };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  private async getAttachments(itemKey: string) {
    try {
      const response = await this.api.items(itemKey).children().get();
      const items = (response as any).getData() as any[];
      
      return items
        .filter((item: any) => item.itemType === 'attachment')
        .map((item: any) => ({
          key: item.key,
          title: item.title || 'Untitled',
          itemType: item.itemType,
          filename: item.filename,
          mimeType: item.mimeType,
          linkMode: item.linkMode,
        }));
    } catch {
      return [];
    }
  }

  private async downloadAttachment(attachmentKey: string): Promise<string | null> {
    try {
      const response = await this.api.items(attachmentKey).get();
      const attachment = (response as any).getData() as any;
      const links = (response as any).getLinks() as any;
      
      if (!attachment.filename) return null;
      
      const downloadUrl = links?.alternate?.href 
        ? `${links.alternate.href}/file`
        : undefined;
      
      if (!downloadUrl) return null;

      const response2 = await fetch(downloadUrl, {
        headers: {
          'Zotero-API-Key': this.config.apiKey,
          'Zotero-API-Version': '3',
        },
      });

      if (!response2.ok) return null;

      const buffer = await response2.arrayBuffer();
      const tempDir = join(process.env.TEMP || '/tmp', 'source-manager');
      await mkdir(tempDir, { recursive: true });
      const ext = attachment.filename.split('.').pop() || 'pdf';
      const tempPath = join(tempDir, `${attachmentKey}.${ext}`);
      
      await writeFile(tempPath, Buffer.from(buffer));
      return tempPath;
    } catch {
      return null;
    }
  }

  private async convertPdfToMarkdown(
    pdfPath: string,
    outputPath: string
  ): Promise<{ success: boolean; error?: string }> {
    return new Promise((resolve) => {
      const markitdown = spawn(
        'npx',
        ['markitdown', pdfPath, '-o', outputPath],
        { stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 }
      );
      
      let stderr = '';
      markitdown.stderr?.on('data', (data: Buffer) => {
        stderr += data.toString();
      });
      
      markitdown.on('close', (code: number | null) => {
        if (code === 0) {
          resolve({ success: true });
        } else {
          resolve({ success: false, error: stderr || `markitdown exited with code ${code}` });
        }
      });
      
      markitdown.on('error', (error: Error) => {
        resolve({ success: false, error: error.message });
      });
      
      setTimeout(() => {
        markitdown.kill();
        resolve({ success: false, error: 'Conversion timed out' });
      }, 120000);
    });
  }

  async getMetadata(id: string): Promise<Record<string, unknown>> {
    const items = await this.cache.getItems(this.config.libraryId);
    const item = items?.find(i => i.key === id);
    
    if (!item) {
      return {
        sourceType: 'zotero',
        zoteroKey: id,
      };
    }

    return {
      title: item.data.title,
      authors: item.data.creators?.map(c => 
        c.name || (c.lastName && c.firstName ? `${c.lastName}, ${c.firstName}` : c.lastName)
      ),
      date: extractYear(item.data.date),
      tags: item.data.tags?.map(t => t.tag),
      sourceType: 'zotero',
      zoteroKey: id,
      url: item.data.url,
    };
  }

  async refresh(): Promise<void> {
    await this.cache.clearCache(this.config.libraryId);
  }
}
