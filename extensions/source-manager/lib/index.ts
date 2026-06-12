// ============================================================================
// Source Manager Library
// ============================================================================

// Types
export * from './types.js';

// Utilities
export { slugify, ensureUniqueSlug } from './slug.js';
export { buildFrontmatter } from './frontmatter.js';

// Fuzzy search
export { FuzzyList, createFuzzyList } from './fuzzy-list.js';

// Providers
export { ZoteroProvider, getZoteroConfigFromEnv, validateZoteroConfig } from './zotero-provider.js';
export { ObsidianProvider, getObsidianVaultFromEnv } from './obsidian-provider.js';

// Importer
export { importSources, formatImportSummary } from './importer.js';

// Render helpers
export * from './render-helpers.js';

// Folder picker
export { 
  FolderPickerState, 
  FolderPickerComponent,
  pickFolder,
  getFolders, 
  createFolder 
} from './folder-picker.js';

// Source picker
export { 
  SourcePickerState,
  SourcePickerComponent,
  createSourcePicker 
} from './source-picker.js';

// Source list picker (for viewing/removing imported sources)
export { 
  SourceListPickerState,
  SourceListPickerComponent,
  createSourceListPicker,
  loadImportedSources,
  type ImportedSource 
} from './source-list-picker.js';

// Selection summary
export { 
  SelectionSummaryComponent,
  createSelectionSummary 
} from './selection-summary.js';

// Import progress
export { 
  ImportProgressComponent,
  createImportProgress,
  renderProgressWidget 
} from './import-progress.js';