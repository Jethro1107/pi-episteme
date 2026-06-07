// ============================================================================
// Import Pipeline - Pure function
// ============================================================================

import { mkdir, writeFile, readdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import type {
  SourceDoc,
  SourceProvider,
  ImportOptions,
  ImportSummary,
  ImportProgress,
  ItemResult,
} from './types.js';
import { slugify, ensureUniqueSlug } from './slug.js';
import { buildFrontmatter } from './frontmatter.js';

/**
 * Import sources to a destination folder.
 * 
 * This is a pure function - it takes a provider, items, and destination,
 * and returns results. All path logic is handled externally.
 */
export async function importSources(
  provider: SourceProvider,
  items: SourceDoc[],
  options: ImportOptions
): Promise<ImportSummary> {
  const { destPath, onProgress, onItemComplete } = options;
  
  const results: ItemResult[] = [];
  let imported = 0;
  let skipped = 0;
  let failed = 0;
  
  // Load existing slugs to handle collisions
  const existingSlugs = await loadExistingSlugs(destPath);
  
  // Ensure destination exists
  await mkdir(destPath, { recursive: true });
  
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const current = i + 1;
    const total = items.length;
    
    onProgress?.({
      current,
      total,
      status: `Processing "${item.title}"...`,
      itemName: item.title,
    });
    
    // Generate slug
    const baseSlug = slugify(item.title);
    const slug = ensureUniqueSlug(baseSlug, existingSlugs);
    existingSlugs.add(slug);
    
    const filePath = join(destPath, `${slug}.md`);
    
    try {
      // Get content
      onProgress?.({
        current,
        total,
        status: `Fetching content for "${item.title}"...`,
        itemName: item.title,
      });
      
      const content = await provider.getContent(item.id);
      
      if (!content.success) {
        // Content fetch failed - skip
        skipped++;
        const result: ItemResult = {
          success: false,
          filePath,
          skipped: true,
          reason: content.error || 'Failed to fetch content',
        };
        results.push(result);
        onItemComplete?.(item, result);
        continue;
      }
      
      // Get metadata for frontmatter
      const metadata = await provider.getMetadata(item.id);
      
      // Build frontmatter
      const frontmatter = buildFrontmatter({
        title: item.title,
        authors: metadata.authors as string[] || undefined,
        date: metadata.date as number || undefined,
        tags: metadata.tags as string[] || [],
        zoteroKey: metadata.zoteroKey as string || undefined,
        sourceType: item.sourceType,
        importedAt: Date.now(),
        originalPath: metadata.originalPath as string || undefined,
      });
      
      // Write file
      onProgress?.({
        current,
        total,
        status: `Saving "${item.title}"...`,
        itemName: item.title,
      });
      
      const finalContent = frontmatter + (content.markdown || '');
      await mkdir(dirname(filePath), { recursive: true });
      await writeFile(filePath, finalContent, 'utf-8');
      
      imported++;
      const result: ItemResult = { success: true, filePath };
      results.push(result);
      onItemComplete?.(item, result);
      
    } catch (error) {
      failed++;
      const result: ItemResult = {
        success: false,
        filePath,
        error: (error as Error).message,
      };
      results.push(result);
      onItemComplete?.(item, result);
    }
  }
  
  return { imported, skipped, failed, results };
}

/**
 * Load existing slugs from destination folder
 */
async function loadExistingSlugs(destPath: string): Promise<Set<string>> {
  const slugs = new Set<string>();
  
  try {
    const files = await readdir(destPath);
    for (const file of files) {
      if (file.endsWith('.md')) {
        slugs.add(file.replace(/\.md$/, ''));
      }
    }
  } catch {
    // Directory doesn't exist yet
  }
  
  return slugs;
}

/**
 * Create a simple progress summary
 */
export function formatImportSummary(summary: ImportSummary): string {
  const lines: string[] = [];
  
  lines.push(`Import complete:`);
  
  if (summary.imported > 0) {
    lines.push(`  • ${summary.imported} imported`);
  }
  
  if (summary.skipped > 0) {
    lines.push(`  • ${summary.skipped} skipped`);
  }
  
  if (summary.failed > 0) {
    lines.push(`  • ${summary.failed} failed`);
  }
  
  // List skipped/failed items
  for (const result of summary.results) {
    if (result.skipped || !result.success) {
      const name = result.filePath?.split('/').pop()?.replace('.md', '') || 'Unknown';
      if (result.skipped) {
        lines.push(`    - ${name}: ${result.reason}`);
      } else {
        lines.push(`    - ${name}: ${result.error}`);
      }
    }
  }
  
  return lines.join('\n');
}
