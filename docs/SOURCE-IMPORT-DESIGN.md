# Source Import Design

## Overview

Source import copies Zotero items and Obsidian notes into the workspace with user-controlled destination selection.

---

## User Flow

```
/source add-zotero
    │
    ├─ 1. Load library (cache or API)
    │
    ├─ 2. Source picker (fuzzy search, multi-select)
    │
    ├─ 3. Selection summary
    │
    ├─ 4. Folder picker (flat list from cwd)
    │
    ├─ 5. Confirmation (Enter to proceed, Ctrl+Enter to skip)
    │
    ├─ 6. Import with progress
    │
    └─ 7. Summary
```

---

## Components

### SourceProvider

Unified interface for fetching and importing from any source.

```typescript
interface SourceProvider {
  name: string;
  isConfigured(): boolean;
  fetchIndex(): Promise<SourceDoc[]>;
  getContent(id: string): Promise<ImportContent>;
  getMetadata(id: string): Promise<Record<string, unknown>>;
}
```

**Implementations:**
- `ZoteroProvider` - Zotero library
- `ObsidianProvider` - Obsidian vault

### Importer

Pure function that takes items and destination, returns results.

```typescript
async function importSources(
  provider: SourceProvider,
  items: SourceDoc[],
  destPath: string,
  onProgress: (p: ImportProgress) => void
): Promise<ImportSummary>
```

### FolderPicker

Flat list of folders in cwd.

```
╭─ Select destination ──────────────────────────────╮
│  sources/                                         │
│  notes/                                           │
│  plans/                                           │
│  artifacts/                                       │
├──────────────────────────────────────────────────┤
│  ↑↓ navigate  Enter select  Esc cancel  n: new   │
╰──────────────────────────────────────────────────╯
```

### SourcePicker

Fuzzy search list with multi-select.

```
╭─ Select sources ──────────────────────────────────╮
│  🔍 [filter...                         ] [*]     │
├──────────────────────────────────────────────────┤
│  ○ Attention Is All You Need (2017)              │
│  ● GPT-3: Language Models... (2020)             │
├──────────────────────────────────────────────────┤
│  23 results │ 1 selected                        │
╰──────────────────────────────────────────────────╯
```

---

## Import Pipeline

### Zotero Import

```
1. Fetch items from API (with caching)
2. User selects in picker
3. For each item:
   a. Find PDF attachment
   b. Download PDF (retry once on failure)
   c. Convert with markitdown
   d. Build frontmatter
   e. Write to destPath/{slug}.md
4. If no PDF → skip item
```

### Obsidian Import

```
1. Scan vault for .md files
2. User selects in picker
3. For each note:
   a. Copy file (preserve exactly)
   b. Prepend import frontmatter
   c. Handle slug collision (append -2, etc.)
```

---

## Error Handling

| Error | Action |
|-------|--------|
| No PDF | Skip, report in summary |
| Download fails | Retry once, then skip |
| Conversion fails | Skip, report in summary |
| File exists | Skip (dedupe), report in summary |
| Network error | Retry with backoff, then fail |

---

## Duplicate Detection

Items are deduplicated by slug (derived from title).

If slug exists in destination:
1. Append `-2`, `-3`, etc.
2. If still exists, skip and report

---

## Progress Display

```
╭─ Importing ──────────────────────────────────────╮
│  Downloading 'Attention Is All You Need'         │
│  [============------------] 55%                  │
├──────────────────────────────────────────────────┤
│  ✓ Attention Is All You Need                      │
│  ✓ BERT: Pre-training...                         │
│  ⚠ GPT-3: No PDF (skipped)                     │
╰──────────────────────────────────────────────────╯
```

---

## Cache

**Location:** `{PI_CODING_AGENT_DIR}/cache/source-manager/zotero-{libraryId}/`

Falls back to `~/.pi/agent/cache/source-manager/` when `PI_CODING_AGENT_DIR` is not set.


**Invalidation:**
- Time-based: stale after 4 hours
- Version-based: stale if Zotero reports new library version

**Refresh:** `/source refresh` clears cache and refetches
