// ============================================================================
// Obsidian Provider
// ============================================================================

import { readdir, stat, readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { join, extname, basename } from 'node:path';
import type { SourceDoc, SourceProvider, ImportContent, ObsidianNote } from './types.js';

export function getObsidianVaultFromEnv(): string | null {
  return process.env.OBSIDIAN_VAULT || null;
}

export class ObsidianProvider implements SourceProvider {
  name = 'Obsidian';
  private vaultPath: string;
  private notes: ObsidianNote[] = [];

  constructor(vaultPath: string) {
    this.vaultPath = vaultPath;
  }

  isConfigured(): boolean {
    return Boolean(this.vaultPath);
  }

  getConfigIssues(): string[] {
    if (!this.vaultPath) return ['OBSIDIAN_VAULT not set'];
    return [];
  }

  async fetchIndex(): Promise<SourceDoc[]> {
    this.notes = await this.scanVault();
    return this.notes.map(this.normalizeNote);
  }

  private async scanVault(): Promise<ObsidianNote[]> {
    const notes: ObsidianNote[] = await this.scanDirectory(this.vaultPath);
    return notes.sort((a, b) => b.modified - a.modified);
  }

  private async scanDirectory(dirPath: string, relativeTo?: string): Promise<ObsidianNote[]> {
    const notes: ObsidianNote[] = [];
    
    try {
      const entries = await readdir(dirPath, { withFileTypes: true });

      for (const entry of entries) {
        const fullPath = join(dirPath, entry.name);
        const relativePath = relativeTo 
          ? join(relativeTo, entry.name)
          : entry.name;

        if (entry.isDirectory()) {
          if (!entry.name.startsWith('.') && 
              !['node_modules', '__pycache__'].includes(entry.name)) {
            const subNotes = await this.scanDirectory(fullPath, relativePath);
            notes.push(...subNotes);
          }
        } else if (entry.isFile() && extname(entry.name) === '.md') {
          const stats = await stat(fullPath);
          const title = await this.extractTitle(fullPath) || this.getTitleFromFilename(entry.name);
          
          notes.push({
            path: relativePath,
            title,
            modified: stats.mtimeMs,
            size: stats.size,
          });
        }
      }
    } catch (error) {
      console.error(`Error scanning ${dirPath}:`, error);
    }

    return notes;
  }

  private extractTitle(filePath: string): string | null {
    try {
      const content = readFileSync(filePath, 'utf-8');
      return this.parseTitle(content) || null;
    } catch {
      return null;
    }
  }

  private parseTitle(content: string): string | null {
    // Check frontmatter title
    const frontmatterMatch = content.match(/^title:\s*["']?(.+?)["']?\s*$/m);
    if (frontmatterMatch) return frontmatterMatch[1].trim();

    // Check first H1
    const h1Match = content.match(/^#\s+(.+)$/m);
    if (h1Match) return h1Match[1].trim();

    return null;
  }

  private getTitleFromFilename(filename: string): string {
    return filename
      .replace(/\.md$/, '')
      .replace(/[-_]/g, ' ')
      .replace(/^\d+\.\s*/, '');
  }

  private normalizeNote(note: ObsidianNote): SourceDoc {
    return {
      id: note.path,
      title: note.title,
      authors: '',
      year: null,
      tags: [],
      preview: undefined,
      sourceType: 'obsidian',
    };
  }

  async getContent(id: string): Promise<ImportContent> {
    try {
      const fullPath = join(this.vaultPath, id);
      const content = await readFile(fullPath, 'utf-8');
      return { success: true, markdown: content };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  async getMetadata(id: string): Promise<Record<string, unknown>> {
    const note = this.notes.find(n => n.path === id);
    
    return {
      title: note?.title || basename(id, '.md'),
      sourceType: 'obsidian',
      originalPath: id,
      vault: this.vaultPath,
    };
  }
}

// Need to use sync read for title extraction

