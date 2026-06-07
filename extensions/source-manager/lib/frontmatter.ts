// ============================================================================
// Frontmatter Builder
// ============================================================================

export interface FrontmatterOptions {
  title: string;
  authors?: string[];
  date?: string | number;
  tags?: string[];
  zoteroKey?: string;
  sourceType: 'zotero' | 'obsidian';
  importedAt: number;
  originalPath?: string;
  note?: string;
}

export function buildFrontmatter(options: FrontmatterOptions): string {
  const lines: string[] = ['---'];
  
  lines.push(`title: "${escapeYaml(options.title)}"`);
  
  if (options.authors && options.authors.length > 0) {
    lines.push(`authors: [${options.authors.map(a => `"${escapeYaml(a)}"`).join(', ')}]`);
  }
  
  if (options.date) {
    const year = typeof options.date === 'number' 
      ? options.date 
      : options.date.toString().substring(0, 4);
    lines.push(`date: ${year}`);
  }
  
  if (options.tags && options.tags.length > 0) {
    lines.push(`tags: [${options.tags.map(t => `"${escapeYaml(t)}"`).join(', ')}]`);
  }
  
  if (options.zoteroKey) {
    lines.push(`zoteroKey: ${options.zoteroKey}`);
  }
  
  lines.push(`sourceType: ${options.sourceType}`);
  lines.push(`importedAt: ${new Date(options.importedAt).toISOString()}`);
  
  if (options.originalPath) {
    lines.push(`originalPath: "${escapeYaml(options.originalPath)}"`);
  }
  
  if (options.note) {
    lines.push(`note: "${escapeYaml(options.note)}"`);
  }
  
  lines.push('---', '');
  
  return lines.join('\n');
}

function escapeYaml(str: string): string {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n');
}
