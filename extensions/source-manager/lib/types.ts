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
  /** Local file path for the PDF (zotero only) */
  pdfPath?: string;
  /** Zotero URI for opening in app (zotero only) */
  uri?: string;
  /** Zotero citation key (zotero only) */
  citationKey?: string;
}

export interface SourceListItem {
  id: string;
  title: string;
  authors: string;
  year: number | null;
  type: SourceType;
  selected: boolean;
  citationKey?: string;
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
// Zotero Types (Better BibTeX JSON)
// ----------------------------------------------------------------------------

export interface ZoteroConfig {
  /** Path to Better BibTeX JSON export file */
  libraryPath: string;
}

export interface BBTLibrary {
  config: BBTConfig;
  version: {
    zotero: string;
    bbt: string;
  };
  collections: Record<string, BBTCollection>;
  items: BBTItem[];
}

export interface BBTConfig {
  id: string;
  label: string;
  preferences: {
    baseAttachmentPath: string;
    exportPath: string;
    [key: string]: unknown;
  };
  options: {
    exportDir: string;
    exportPath: string;
    [key: string]: unknown;
  };
}

export interface BBTCollection {
  key: string;
  parent: string;
  name: string;
  collections: string[];
  items: number[];
}

export interface BBTItem {
  key?: string;
  version?: number;
  itemType: string;
  title?: string;
  abstractNote?: string;
  creators?: BBTCreator[];
  date?: string;
  dateAdded?: string;
  dateModified?: string;
  identifier?: string;
  shortTitle?: string;
  url?: string;
  tags?: Array<{ tag: string; type?: number } | string>;
  citationKey?: string;
  uri?: string;
  select?: string;
  attachments?: BBTAttachment[];
  notes?: BBTNote[];
  itemKey?: string;
  libraryID?: number;
  itemID?: number;
}

export interface BBTCreator {
  creatorType?: string;
  firstName?: string;
  lastName?: string;
  name?: string;
}

export interface BBTAttachment {
  itemType: string;
  title: string;
  path?: string;
  url?: string;
  tags: Array<{ tag: string }>;
  relations: Record<string, unknown>;
  dateAdded: string;
  dateModified: string;
  uri: string;
  select?: string;
}

export interface BBTNote {
  itemType: string;
  note: string;
  dateAdded: string;
  dateModified: string;
  uri: string;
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
  itemName?: string;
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
// Helper Functions
// ----------------------------------------------------------------------------

export function formatAuthors(creators: BBTCreator[]): string {
  if (!creators || creators.length === 0) return '';
  
  const authorNames = creators
    .filter(c => c.lastName || c.name)
    .map(c => {
      if (c.name) return c.name;
      if (c.lastName && c.firstName) return `${c.lastName}, ${c.firstName}`;
      if (c.lastName) return c.lastName;
      return '';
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