# pi-episteme

A session-agnostic pi-package that extends pi with knowledge work capabilities.

## Project Overview

This package provides:
- **Source selection and import** from Zotero library and Obsidian vault
- **Workspace file management** for organizing imported sources

## Architecture

```
pi-episteme/
├── extensions/
│   └── source-manager/        # Main extension
│       ├── index.ts           # Entry point (thin wrapper)
│       └── lib/               # Library modules
│           ├── types.ts       # TypeScript interfaces
│           ├── zotero-provider.ts   # Zotero implementation
│           ├── obsidian-provider.ts # Obsidian implementation
│           ├── importer.ts    # Import pipeline
│           ├── folder-picker.ts    # Destination folder selector
│           ├── cache.ts        # Disk cache
│           ├── fuzzy-list.ts  # Fuzzy search
│           ├── frontmatter.ts # YAML frontmatter
│           └── slug.ts        # Filename generation
├── docs/
└── package.json
```

## Configuration

Set environment variables before using:

```bash
# Zotero
export ZOTERO_API_KEY="your-api-key"
export ZOTERO_LIBRARY_ID="1234567"
export ZOTERO_LIBRARY_TYPE="user"  # or "group"

# Obsidian
export OBSIDIAN_VAULT="/path/to/vault"
```

## Commands

| Command | Description |
|---------|-------------|
| `/source add-zotero` | Import from Zotero library |
| `/source add-obsidian` | Import from Obsidian vault |
| `/source list` | List imported sources |
| `/source remove` | Remove a source |
| `/source refresh` | Refresh Zotero cache |
| `/source config` | Show/set configuration |

## Design Decisions

1. **Session-agnostic**: Works with any pi session using `ctx.cwd`
2. **Environment-based config**: No custom config files, uses env vars
3. **User-chosen destination**: Folder picker after source selection
4. **Multi-select default**: Select multiple items with Space
5. **Fuzzy search**: Filter sources by typing
6. **PDF required for Zotero**: If no PDF, item is skipped
7. **Copy for Obsidian**: Files copied, originals untouched
8. **Progress per-item**: "Downloading X... Converting... Saving..."
9. **Smart cache**: Persistent, invalidated by version + time
10. **Full PDF content**: markitdown converts entire paper

## Import Flow

```
1. /source add-zotero
2. → Source picker opens (fuzzy search, multi-select)
3. User selects items, presses Enter
4. → Selection summary shows (item list preview)
5. → Folder picker opens (flat list from cwd)
6. User selects destination folder
7. → Confirmation (Enter to import, Ctrl+Enter to skip)
8. → Import with progress bar per item
9. → Summary: "Imported 5, skipped 2 (no PDF)"
```

## Keyboard Controls

| Key | Action |
|-----|--------|
| ↑↓ | Navigate list |
| Space | Toggle selection |
| Enter | Confirm / Import |
| Escape | Cancel |
| Ctrl+Enter | Skip confirmation |
| n | Create new folder (in folder picker) |
| Ctrl+A | Select all |

## Installation

```bash
# Local development
cd extensions/source-manager && npm install
pi -e ./extensions/source-manager/index.ts

# As pi-package
pi install git:github.com/user/pi-episteme
```

## Status

- [x] Extension structure and entry point
- [x] Library modules (provider interface, importer, etc.)
- [x] Folder picker component
- [x] Source picker UI
- [x] Progress display
- [ ] Full integration testing
- [ ] Error handling polish

## Documentation

- `docs/IMPLEMENTATION-PLAN.md` - Detailed implementation plan
- `docs/SOURCE-IMPORT-DESIGN.md` - Import flow design
