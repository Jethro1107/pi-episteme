# Source Manager - Implementation Plan

## Overview

The Source Manager imports research sources (Zotero items, Obsidian notes) into the workspace with a clean, user-controlled flow.

---

## Design Decisions (Finalized)

| # | Topic | Decision |
|---|-------|----------|
| 1 | Destination paradigm | `sources/` as default, picker available as override |
| 2 | Folder picker | Flat list of folders from cwd (no nested tree) |
| 3 | Tree scope | Current working directory (`ctx.cwd`) |
| 4 | New folder | `n` key creates new folder |
| 5 | Picker placement | After source selection, before confirm |
| 6 | Selection summary | Show item list preview before folder picker |
| 7 | Batch destination | Same destination for all selected |
| 8 | Multi-select default | Yes |
| 9 | Search behavior | Fuzzy search (fuse.js) |
| 10 | Progress display | Linear progress bar with current item name |
| 11 | Zotero minimum | Always require PDF (skip if unavailable) |
| 12 | PDF failure | Skip the item, report in summary |
| 13 | Pre-import confirm | Yes, Enter to confirm, Ctrl+Enter to skip |
| 14 | Duplicate detection | Skip with summary |
| 15 | Obsidian import | Copy the file (preserve exactly) |
| 16 | Partial failure | Continue regardless, report all at end |
| 17 | Obsidian format | Preserve everything exactly |
| 18 | Slug collision | Append number (-2, -3, etc.) |
| 19 | Zotero cache | Smart cache (persistent + version-based) |
| 20 | Cache invalidation | Version + time (whichever comes first) |
| 21 | Import content | Full PDF conversion (markitdown) |

---

## Architecture

```
extensions/source-manager/
├── index.ts              # Thin extension wrapper (commands, UI orchestration)
└── lib/
    ├── types.ts          # Shared interfaces
    ├── source-provider.ts    # Unified SourceProvider interface
    ├── zotero-provider.ts    # Zotero implementation
    ├── obsidian-provider.ts  # Obsidian implementation
    ├── importer.ts       # Import pipeline (pure function)
    ├── folder-picker.ts  # Folder selection UI
    ├── cache.ts          # Disk cache management
    ├── fuzzy-list.ts     # Fuzzy search for source picker
    ├── frontmatter.ts    # YAML frontmatter builder
    └── slug.ts           # Filename generation
```

### Design Principles

1. **Extension is thin**: Just registers commands and orchestrates UI
2. **Importer is pure**: Takes `(items, destPath, options)` → returns results
3. **Providers are isolated**: Each source type implements `SourceProvider` interface
4. **Path logic in extension**: Extension knows about workspace conventions

---

## SourceProvider Interface

```typescript
interface SourceProvider {
  name: string;
  
  isConfigured(): boolean;
  getConfigIssues(): string[];  // Why not configured
  
  // Fetch items for picker
  fetchIndex(): Promise<SourceDoc[]>;
  
  // Get content for import
  getContent(id: string): Promise<ImportContent>;
  
  // Get metadata for frontmatter
  getMetadata(id: string): Promise<Record<string, unknown>>;
}

interface SourceDoc {
  id: string;
  title: string;
  authors: string;
  year: number | null;
  tags: string[];
  preview?: string;  // Abstract or excerpt
}

interface ImportContent {
  success: boolean;
  markdown?: string;
  error?: string;
}
```

---

## Importer Interface

```typescript
interface ImportOptions {
  destPath: string;           // Where to save files
  onProgress: (progress: ImportProgress) => void;
  onItemComplete: (item: SourceDoc, result: ItemResult) => void;
}

interface ImportProgress {
  current: number;
  total: number;
  status: string;  // "Downloading X", "Converting...", "Saving..."
}

interface ItemResult {
  success: boolean;
  filePath?: string;
  error?: string;
  skipped?: boolean;  // true if skipped (no PDF, etc.)
  reason?: string;   // why skipped
}

async function importSources(
  provider: SourceProvider,
  items: SourceDoc[],
  options: ImportOptions
): Promise<{ imported: number; skipped: number; failed: number }>
```

---

## Folder Picker

A flat list of folders in `ctx.cwd` with creation capability.

```typescript
interface FolderPicker {
  // Show picker, return selected path or null if cancelled
  pick(): Promise<string | null>;
}
```

**UI:**
```
╭─ Select destination ──────────────────────────────╮
│ ~/projects/my-research                            │
├──────────────────────────────────────────────────┤
│  [.] sources                                     │
│  [.] notes                                       │
│  [.] plans                                       │
│  [.] artifacts                                   │
├──────────────────────────────────────────────────┤
│  ↑↓ navigate  Enter select  Esc cancel  n: new │
╰──────────────────────────────────────────────────╯
```

---

## Source Picker

Fuzzy search list for selecting items to import.

```typescript
interface SourcePicker {
  // Show picker, return selected items or empty if cancelled
  pick(docs: SourceDoc[]): Promise<SourceDoc[]>;
}
```

**UI:**
```
╭─ Select sources (multi-select) ──────────────────╮
│ 🔍 [type to filter...                    ] [*]   │
├──────────────────────────────────────────────────┤
│ ◯ │ Attention Is All You Need                    │
│   │ Vaswani et al. (2017)                        │
├──────────────────────────────────────────────────┤
│ ● │ GPT-3: Language Models...                    │
│   │ Brown et al. (2020)                          │
├──────────────────────────────────────────────────┤
│  23 results │ 2 selected                        │
│  ↑↓ navigate  Space select  Enter confirm  Esc  │
╰──────────────────────────────────────────────────╯
```

---

## Import Flow (Step by Step)

### 1. User runs `/source add-zotero`

```
Extension checks:
  - ZOTERO_API_KEY set?
  - ZOTERO_LIBRARY_ID set?
If not configured → show error with instructions
```

### 2. Load Zotero items (with cache)

```
Check cache:
  - Is cache fresh (version + time)?
  - Yes → use cached items
  - No → fetch from API with progress
  
Show "Loading library..." status
```

### 3. Source picker opens

```
Show all items with fuzzy search
User navigates, selects (Space), searches
Enter → proceed to summary
Escape → cancel
```

### 4. Selection summary

```
╭─ Selected (3 items) ─────────────────────────────╮
│  ✓ Attention Is All You Need (2017)              │
│  ✓ GPT-3: Language Models... (2020)              │
│  ✓ BERT: Pre-training... (2018)                  │
├──────────────────────────────────────────────────┤
│  Enter to continue  Esc to go back              │
╰──────────────────────────────────────────────────╯
```

### 5. Folder picker opens

```
Scan ctx.cwd for folders
Show flat list:
  sources/
  notes/
  plans/
  artifacts/
  
n → prompt for new folder name
Enter → select that folder
Escape → go back to summary
```

### 6. Confirmation

```
╭─ Ready to import ────────────────────────────────╮
│  3 items → ~/projects/my-research/sources/       │
├──────────────────────────────────────────────────┤
│  Enter to import  Esc to cancel  Ctrl+Enter skip│
╰──────────────────────────────────────────────────╯
```

### 7. Import with progress

```
╭─ Importing ──────────────────────────────────────╮
│  Downloading 'Attention Is All You Need'           │
│  [============------------] 55% (2/5)           │
├──────────────────────────────────────────────────┤
│  ✓ Attention Is All You Need                      │
│  ✓ BERT: Pre-training...                         │
│  ⚠ GPT-3: No PDF available (skipped)           │
╰──────────────────────────────────────────────────╯
```

### 8. Summary

```
Import complete:
  • 2 imported → sources/
  • 1 skipped (no PDF)
  • 0 failed
```

---

## Error Handling

| Scenario | Behavior |
|----------|---------|
| No PDF for Zotero item | Skip, show in summary as "No PDF" |
| PDF download fails | Retry once, then skip |
| PDF conversion fails | Skip, show "Conversion failed" |
| File already exists | Skip (dedupe by slug), show as "Already exists" |
| Network error | Retry with backoff, then fail |
| Slug collision | Append -2, -3, etc. |
| Partial failure | Continue with remaining, report all at end |

---

## Cache Strategy

**Location:** `~/.pi/agent/cache/source-manager/zotero-{libraryId}/`

**Files:**
- `items.json` - Cached items
- `meta.json` - Cache metadata

**Invalidation:**
- Stale if: `cachedAt < now - ttlHours` OR `libraryVersion changed`
- Default TTL: 4 hours
- On `/source refresh`: clear and refetch

---

## File Naming

```
Slug: lowercase, hyphens, max 50 chars
Collision: append -2, -3, etc.

Examples:
  attention-is-all-you-need.md
  attention-is-all-you-need-2.md
  bert-pretraining-deep-bidirectional.md
```

---

## Frontmatter Format

```yaml
---
title: "Attention Is All You Need"
authors: ["Vaswani, Ashish", "Shazeer, Noam"]
date: 2017
tags: ["transformers", "attention"]
sourceType: "zotero"
zoteroKey: "ABCD1234"
importedAt: 2024-01-15T10:30:00Z
---

[Markdown content from PDF]
```

For Obsidian (preserve original, add frontmatter):
```yaml
---
title: "Research Notes"
sourceType: "obsidian"
originalPath: "notes/research.md"
importedAt: 2024-01-15T10:30:00Z
---

[Original content preserved exactly]
```

---

## Implementation Order

### Phase 1: Core Library ✅

- [x] `types.ts` - Interfaces
- [x] `source-provider.ts` - Unified interface
- [x] `zotero-provider.ts` - Zotero implementation
- [x] `obsidian-provider.ts` - Obsidian implementation  
- [x] `importer.ts` - Import pipeline
- [x] `cache.ts` - Disk cache
- [x] `fuzzy-list.ts` - Fuzzy search
- [x] `frontmatter.ts` - YAML builder
- [x] `slug.ts` - Filename generation

### Phase 2: UI Components (In Progress)

- [ ] `folder-picker.ts` - Flat folder list picker
- [ ] Selection summary component
- [ ] Progress display component
- [ ] Confirmation dialog

### Phase 3: Extension

- [ ] `index.ts` - Thin wrapper
- [ ] Command registration
- [ ] UI orchestration
- [ ] Error handling

### Phase 4: Testing

- [ ] Manual testing
- [ ] Edge cases
- [ ] Error paths

---

## Testing Checklist

```bash
# Pre-flight
export ZOTERO_API_KEY="..."
export ZOTERO_LIBRARY_ID="..."
export OBSIDIAN_VAULT="/path/to/vault"

# Load extension
pi -e ./extensions/source-manager/index.ts

# Test flow
/source add-zotero
# → Should show picker with items

# Test search
type "attention"
# → Should filter to matching items

# Test selection
Space on item
Enter
# → Should show summary

# Continue flow...
```

---

## API Reference

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `ZOTERO_API_KEY` | Yes | Zotero API key |
| `ZOTERO_LIBRARY_ID` | Yes | Your Zotero user ID |
| `ZOTERO_LIBRARY_TYPE` | No | `user` (default) or `group` |
| `OBSIDIAN_VAULT` | Yes | Path to Obsidian vault |

### Cache Location

```
~/.pi/agent/cache/source-manager/
├── zotero-{libraryId}/
│   ├── items.json
│   └── meta.json
```
