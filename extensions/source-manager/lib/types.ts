// ============================================================================
// Source Manager - Types
// ============================================================================

// ----------------------------------------------------------------------------
// Source Types
// ----------------------------------------------------------------------------

export type SourceType = 'zotero' | 'obsidian';

export interface SourceDoc {
  id: string;
  title: string;
  authors: string;
  year: number | null;
  tags: string[];
  preview?: string;
  sourceType: SourceType;
}

export interface SourceListItem {
  id: string;
  title: string;
  authors: string;
  year: number | null;
  type: SourceType;
  selected: boolean;
  zoteroKey?: string;
}

// ----------------------------------------------------------------------------
// SourceProvider Interface
// ----------------------------------------------------------------------------

export interface ImportContent {
  success: boolean;
  markdown?: string;
  error?: string;
}

export interface SourceProvider {
  name: string;
  
  isConfigured(): boolean;
  getConfigIssues(): string[];
  
  fetchIndex(): Promise<SourceDoc[]>;
  getContent(id: string): Promise<ImportContent>;
  getMetadata(id: string): Promise<Record<string, unknown>>;
}

// ----------------------------------------------------------------------------
// Zotero Types
// ----------------------------------------------------------------------------

export interface ZoteroConfig {
  apiKey: string;
  libraryType: 'user' | 'group';
  libraryId: string;
}

export interface ZoteroItem {
  key: string;
  version: number;
  library: { type: string; id: number; name: string };
  links: { self: { href: string }; alternate: { href: string } };
  meta: { created: string; modified: string; accessed: string; approved: boolean };
  data: {
    key: string;
    itemType: string;
    title: string;
    abstractNote?: string;
    creators?: ZoteroCreator[];
    date?: string;
    dateAdded?: string;
    dateModified?: string;
    identifier?: string;
    shortTitle?: string;
    url?: string;
    tags?: Array<{ tag: string }>;
    parentItem?: string;
    mimeType?: string;
    filename?: string;
  };
}

export interface ZoteroCreator {
  creatorType: string;
  firstName?: string;
  lastName?: string;
  name?: string;
}

export interface ZoteroAttachment {
  key: string;
  title: string;
  itemType: string;
  filename?: string;
  mimeType?: string;
  linkMode: string;
}

export interface ZoteroCacheMeta {
  cachedAt: number;
  itemCount: number;
  lastItemKey: string;
  libraryVersion: number;
  totalResults: number;
}

// ----------------------------------------------------------------------------
// Obsidian Types
// ----------------------------------------------------------------------------

export interface ObsidianNote {
  path: string;
  title: string;
  modified: number;
  size: number;
}

// ----------------------------------------------------------------------------
// Import Types
// ----------------------------------------------------------------------------

export interface ImportProgress {
  current: number;
  total: number;
  status: string;
  itemName?: string;
}

export interface ItemResult {
  success: boolean;
  filePath?: string;
  error?: string;
  skipped?: boolean;
  reason?: string;
  itemName?: string; // For display in progress UI
}

export interface ImportSummary {
  imported: number;
  skipped: number;
  failed: number;
  results: ItemResult[];
}

export interface ImportOptions {
  destPath: string;
  onProgress?: (progress: ImportProgress) => void;
  onItemComplete?: (item: SourceDoc, result: ItemResult) => void;
}

// ----------------------------------------------------------------------------
// Cache Types
// ----------------------------------------------------------------------------

export interface CacheOptions {
  ttlHours: number;
  cacheDir: string;
}

// ----------------------------------------------------------------------------
// Helper Functions
// ----------------------------------------------------------------------------

export function formatAuthors(creators: ZoteroCreator[]): string {
  if (!creators || creators.length === 0) return '';
  
  const authorNames = creators
    .filter(c => c.creatorType === 'author')
    .map(c => {
      if (c.name) return c.name;
      if (c.lastName && c.firstName) return `${c.lastName}, ${c.firstName}`;
      if (c.lastName) return c.lastName;
      return c.firstName || '';
    })
    .filter(Boolean);

  if (authorNames.length === 0) return '';
  if (authorNames.length === 1) return authorNames[0];
  if (authorNames.length === 2) return `${authorNames[0]} & ${authorNames[1]}`;
  return `${authorNames[0]} et al.`;
}

export function extractYear(dateStr?: string): number | null {
  if (!dateStr) return null;
  const match = dateStr.match(/\d{4}/);
  return match ? parseInt(match[0], 10) : null;
}
