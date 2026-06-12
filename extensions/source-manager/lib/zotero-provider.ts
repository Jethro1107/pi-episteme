// ============================================================================
// Zotero Provider (Better BibTeX JSON)
// ============================================================================
// 
// Uses the Better BibTeX JSON export file instead of Zotero API.
// Set ZOTERO_LIBRARY_PATH to the path of your bbt-library.json file.
//
// Auto-export must be enabled in Better BibTeX preferences for real-time updates.
// ============================================================================

import { readFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { spawn } from 'child_process';
import type {
  ZoteroConfig,
  SourceDoc,
  SourceProvider,
  ImportContent,
  BBTLibrary,
  BBTItem,
} from './types.js';
import { formatAuthors, extractYear } from './types.js';

// ============================================================================
// Hardcoded Configuration
// ============================================================================

// Hardcoded path to Better BibTeX JSON library
export function getZoteroConfigFromEnv(): ZoteroConfig | null {
  return {
    libraryPath: '/Users/jethrolai/Zotero/bbt-library.json',
  };
}

export function validateZoteroConfig(config: Partial<ZoteroConfig>): config is ZoteroConfig {
  if (!config.libraryPath) {
    throw new Error('ZOTERO_LIBRARY_PATH is required');
  }
  if (!existsSync(config.libraryPath)) {
    throw new Error(`Library file not found: ${config.libraryPath}`);
  }
  return true;
}

// ============================================================================
// ZoteroProvider
// ============================================================================

export class ZoteroProvider implements SourceProvider {
  name = 'Zotero';
  private config: ZoteroConfig;
  private library: BBTLibrary | null = null;

  constructor(config: ZoteroConfig) {
    this.config = config;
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
    if (!this.config.libraryPath) {
      issues.push('ZOTERO_LIBRARY_PATH not set');
    } else if (!existsSync(this.config.libraryPath)) {
      issues.push(`Library file not found: ${this.config.libraryPath}`);
    }
    return issues;
  }

  /**
   * Load and parse the Better BibTeX JSON library.
   */
  private loadLibrary(): BBTLibrary {
    if (this.library) return this.library;

    try {
      const content = readFileSync(resolve(this.config.libraryPath), 'utf-8');
      this.library = JSON.parse(content) as BBTLibrary;
      return this.library;
    } catch (error) {
      throw new Error(`Failed to load library: ${(error as Error).message}`);
    }
  }

  /**
   * Fetch all paper items from the library.
   * Only returns items that have a PDF attachment (required for import).
   */
  async fetchIndex(): Promise<SourceDoc[]> {
    const library = this.loadLibrary();
    const items = library.items ?? [];

    return items
      .filter((item) => {
        // Exclude attachments and notes
        if (item.itemType === 'attachment' || item.itemType === 'note') return false;
        // Only include items with PDF
        const hasPdf = item.attachments?.some(
          (a) => a.path && a.path.toLowerCase().endsWith('.pdf')
        );
        return hasPdf;
      })
      .map((item) => this.normalizeItem(item, library));
  }

  /**
   * Convert a BBT item to a SourceDoc with PDF path resolved.
   */
  private normalizeItem(item: BBTItem, library: BBTLibrary): SourceDoc {
    // Find PDF attachment
    const pdfPath = item.attachments?.find(
      (a) => a.path && a.path.toLowerCase().endsWith('.pdf')
    )?.path;

    return {
      id: item.citationKey ?? item.key ?? 'unknown',
      title: item.title || 'Untitled',
      authors: formatAuthors(item.creators || []),
      year: extractYear(item.date) || extractYear(item.dateAdded) || null,
      tags: (item.tags || []).map((t) => (typeof t === 'string' ? t : t.tag)),
      preview: item.abstractNote,
      sourceType: 'zotero',
      pdfPath,
      uri: item.uri,
      citationKey: item.citationKey,
    };
  }

  /**
   * Get the PDF path for an item by its citation key.
   */
  private getPdfPath(citationKey: string): string | undefined {
    const library = this.loadLibrary();
    const item = (library.items ?? []).find(
      (i) => i.citationKey === citationKey && i.itemType !== 'attachment' && i.itemType !== 'note'
    );
    
    return item?.attachments?.find(
      (a) => a.path && a.path.toLowerCase().endsWith('.pdf')
    )?.path;
  }

  /**
   * Get full item data for metadata extraction.
   */
  private getItem(citationKey: string): BBTItem | undefined {
    const library = this.loadLibrary();
    return (library.items ?? []).find(
      (i) => i.citationKey === citationKey && i.itemType !== 'attachment' && i.itemType !== 'note'
    );
  }

  /**
   * Get content by converting the PDF to text.
   */
  async getContent(id: string): Promise<ImportContent> {
    const pdfPath = this.getPdfPath(id);
    
    if (!pdfPath) {
      return { success: false, error: 'No PDF attachment found' };
    }

    if (!existsSync(pdfPath)) {
      return { success: false, error: `PDF file not found: ${pdfPath}` };
    }

    try {
      // Convert PDF to text using pdftotext
      const result = await this.convertPdfToText(pdfPath);
      
      if (!result.success || !result.text) {
        return { success: false, error: result.error || 'Failed to extract text from PDF' };
      }

      return { success: true, markdown: result.text };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  /**
   * Convert PDF to text using pdftotext (from poppler-utils).
   * This is a reliable, widely-available tool for PDF text extraction.
   */
  private convertPdfToText(
    pdfPath: string
  ): Promise<{ success: boolean; text?: string; error?: string }> {
    return new Promise((resolve) => {
      // Use shell to properly handle paths with spaces
      const escapedPdfPath = pdfPath.replace(/'/g, "'\\''");
      const command = `pdftotext -layout '${escapedPdfPath}' -`; // Output to stdout
      
      const pdftotext = spawn('sh', ['-c', command], { stdio: ['ignore', 'pipe', 'pipe'] });
      
      let stdout = '';
      let stderr = '';
      
      pdftotext.stdout?.on('data', (data: Buffer) => {
        stdout += data.toString();
      });
      
      pdftotext.stderr?.on('data', (data: Buffer) => {
        stderr += data.toString();
      });
      
      pdftotext.on('close', (code: number | null) => {
        if (code === 0 && stdout.length > 0) {
          resolve({ success: true, text: stdout });
        } else if (stdout.length === 0) {
          resolve({ success: false, error: stderr || 'No text extracted from PDF' });
        } else {
          resolve({ success: false, error: stderr || `pdftotext exited with code ${code}` });
        }
      });
      
      pdftotext.on('error', (error: Error) => {
        resolve({ success: false, error: error.message });
      });
      
      setTimeout(() => {
        pdftotext.kill();
        resolve({ success: false, error: 'Conversion timed out (120s)' });
      }, 120000);
    });
  }

  /**
   * Get metadata for an item.
   */
  async getMetadata(id: string): Promise<Record<string, unknown>> {
    const item = this.getItem(id);
    
    if (!item) {
      return { sourceType: 'zotero' };
    }

    return {
      title: item.title,
      authors: item.creators?.map((c) => 
        c.name || (c.lastName && c.firstName ? `${c.lastName}, ${c.firstName}` : c.lastName)
      ),
      date: extractYear(item.date),
      tags: item.tags?.map((t) => (typeof t === 'string' ? t : t.tag)),
      sourceType: 'zotero',
      citationKey: item.citationKey,
      url: item.url,
      uri: item.uri,
      doi: (item as any).DOI,
      pmid: (item as any).PMID,
      originalPath: this.getPdfPath(id),
    };
  }

  /**
   * Get library statistics.
   */
  getStats(): { total: number; withPdf: number; withoutPdf: number } {
    const library = this.loadLibrary();
    const papers = (library.items ?? []).filter(
      (i) => i.itemType !== 'attachment' && i.itemType !== 'note'
    );
    const withPdf = papers.filter(
      (i) => i.attachments?.some((a) => a.path?.toLowerCase().endsWith('.pdf'))
    ).length;

    return {
      total: papers.length,
      withPdf,
      withoutPdf: papers.length - withPdf,
    };
  }
}