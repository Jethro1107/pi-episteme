# pi-episteme

A session-agnostic pi-package that extends pi with knowledge work capabilities.

## Project Overview

This package provides:
- **Source selection and import** from Zotero library and Obsidian vault (`source-manager`)
- **Knowledge-work-optimized UI** for the coding agent (`episteme-ui`)

## Architecture

```
pi-episteme/
├── extensions/
│   ├── source-manager/        # Source import extension
│   │   ├── index.ts           # Entry point
│   │   └── lib/               # Library modules
│   │       ├── types.ts       # TypeScript interfaces (BBT types)
│   │       ├── zotero-provider.ts   # Zotero (BBT JSON) implementation
│   │       ├── obsidian-provider.ts # Obsidian implementation
│   │       ├── importer.ts    # Import pipeline
│   │       ├── folder-picker.ts    # Destination folder selector
│   │       ├── cache.ts        # Disk cache
│   │       ├── fuzzy-list.ts  # Fuzzy search
│   │       ├── frontmatter.ts # YAML frontmatter
│   │       └── slug.ts        # Filename generation
│   └── episteme-ui/           # UI customization extension
│       ├── index.ts           # Entry point
│       └── lib/
│           └── working-indicator.ts   # Working indicator module
├── docs/
│   ├── IMPLEMENTATION-PLAN.md
│   ├── SOURCE-IMPORT-DESIGN.md
│   ├── TUI-PATTERN-PIVOT.md
│   └── EPISTEME-UI.md         # UI extension documentation
└── package.json
```

---

## Extensions

### source-manager

Source selection and import from Zotero library and Obsidian vault.

**Commands:**
| Command | Description |
|---------|-------------|
| `/source-add-zotero` | Import from Zotero library |
| `/source-add-obsidian` | Import from Obsidian vault |
| `/source-list` | List imported sources |
| `/source-remove` | Remove a source |
| `/source-refresh` | Refresh Zotero cache |
| `/source-config` | Show/set configuration |

**Design Decisions:**
1. **Session-agnostic**: Works with any pi session using `ctx.cwd`
2. **Environment-based config**: No custom config files, uses env vars
3. **User-chosen destination**: Folder picker after source selection
4. **Multi-select default**: Select multiple items with Space
5. **Fuzzy search**: Filter sources by typing
6. **PDF required for Zotero**: If no PDF, item is skipped
7. **Copy for Obsidian**: Files copied, originals untouched
8. **Progress per-item**: "Converting X... Saving..."
9. **Better BibTeX JSON**: Uses local JSON export instead of Zotero API
10. **Full PDF content**: markitdown converts entire paper
11. **Proper TUI lifecycle**: Uses `ctx.ui.custom()` for interactive components

**Better BibTeX Integration:**
- Exports library as `bbt-library.json` (auto-export on changes)
- PDF paths stored in `item.attachments[].path`
- Citation keys used as item IDs
- No API keys, no rate limiting, fully offline

**Import Flow:**
```
1. /source-add-zotero
2. → Source picker opens (fuzzy search, multi-select, proper TUI rendering)
3. User selects items, presses Enter
4. → Selection summary shows (item list preview)
5. → Folder picker opens (flat list from cwd)
6. User selects destination folder
7. → Confirmation (Enter to import, Ctrl+Enter to skip)
8. → Import with progress widget
9. → Summary: "Imported 5, skipped 2 (no PDF)"
```

---

### episteme-ui

Knowledge-work-optimized UI customization for pi coding agent.

**Current Features:**
- Working indicator animation (blinking circle: ○ → ◉ → ● → ◉ → ○)

**Keyboard Controls** (for pickers):
| Key | Action |
|-----|--------|
| ↑↓ | Navigate list |
| Space | Toggle selection |
| Enter | Confirm / Import |
| Escape | Cancel |
| Ctrl+Enter | Skip confirmation |
| n | Create new folder (in folder picker) |
| Ctrl+A | Select all |

---

## Configuration

Set environment variables before using:

**Option 1: .env file (Recommended)**
Create a `.env` file in the extension directory or project root:
```bash
cp extensions/source-manager/.env.example extensions/source-manager/.env
# Edit .env with your actual values
```

**Option 2: Export in shell**
```bash
# Zotero (Better BibTeX JSON)
export ZOTERO_LIBRARY_PATH="~/Zotero/bbt-library.json"

# Obsidian
export OBSIDIAN_VAULT="/path/to/vault"
```

The extension automatically loads `.env` files from:
- Current working directory
- Parent directory
- Home directory (`~/.env`)

---

## Installation

```bash
# Local development
cd extensions/source-manager && npm install
pi -e ./extensions/source-manager/index.ts

# As pi-package
pi install git:github.com/user/pi-episteme
```

---

## Documentation

| Document | Description |
|----------|-------------|
| `docs/IMPLEMENTATION-PLAN.md` | Detailed implementation plan |
| `docs/SOURCE-IMPORT-DESIGN.md` | Import flow design |
| `docs/TUI-PATTERN-PIVOT.md` | TUI lifecycle fix (2026-06-05) |
| `docs/EPISTEME-UI.md` | UI extension documentation |

**Research Files:**
| File | Focus |
|------|-------|
| `context-build/research-tool-rendering.md` | Tool display customization |
| `context-build/research-timeline-styling.md` | Git-log message style |
| `context-build/research-thought-reasoning.md` | Thinking display |
| `context-build/research-tool-timing.md` | Tool execution timing |
| `context-build/research-input-bar.md` | Input bar metadata |
| `context-build/research-message-renderers.md` | Message renderer API |

---

## Development Notes

### Extension API Patterns

```typescript
// Event subscription pattern
pi.on("session_start", async (_event, ctx) => {
  if (!ctx.hasUI) return;
  ctx.ui.setWorkingIndicator({ frames: ["○", "◉", "●"], intervalMs: 150 });
});

// Tool registration with custom rendering
pi.registerTool({
  name: "read",
  execute: (toolCallId, params, signal, onUpdate) => {
    return originalRead.execute(toolCallId, params, signal, onUpdate);
  },
  renderCall(args, theme, context) {
    return new Text(`${icon} read ${args.path}`, 0, 0);
  },
  renderResult(result, { expanded }, theme, context) {
    return new Text(summary, 0, 0);
  },
});

// Custom message renderer
pi.registerMessageRenderer("status-update", (message, { expanded }, theme) => {
  return new Box(1, 1, (t) => theme.bg("customMessageBg", t));
});
```

### Key References

- **Extension API docs**: `context.md`
- **Tool rendering**: `research-tool-rendering.md`
- **Message rendering**: `research-message-rendering.md`
- **pi-tui skill**: `.pi/skills/pi-tui-design/SKILL.md`
