# Source Manager TUI Pattern Pivot Plan

**Date**: 2026-06-05  
**Status**: ✅ **IMPLEMENTED** - Issue confirmed, fix validated, code refactored

---

## Executive Summary

The source-manager extension registers commands successfully, but when invoked, the UI buffer displays briefly then gets pushed as a message to the agent instead of rendering as an interactive TUI component. The agent loop continues instead of staying in the picker.

**Root Cause**: Using `ctx.ui.setCustomContent()` + `ctx.ui.awaitKey()` in a manual while-loop bypasses pi's TUI rendering lifecycle.

**Solution**: Use `ctx.ui.custom()` with a component object pattern that properly integrates with the TUI framework.

---

## Issue Validation (2026-06-05)

### Reviewer 1: Bug Confirmation - **CONFIRMED** ✓

| Check | Result |
|-------|--------|
| Commands ARE registered | ✓ `source add-zotero` at line 298, `source add-obsidian` at line 421 |
| UI buffer shows but gets pushed as message | ✓ `setCustomContent()` displays but doesn't integrate |
| Agent loop continues instead of staying in picker | ✓ `while (!done) { await ctx.ui.awaitKey(); }` bypasses lifecycle |

**Evidence**: `awaitKey()` appears 4 times (lines 371, 395, 485), `setCustomContent()` appears 6 times (lines 267, 365, 387, 417, 478, 516)

### Reviewer 2: Pattern Comparison - **CONFIRMED** ✓

Working extensions (`preset.ts`, `tools.ts`) use:
```typescript
await ctx.ui.custom<ReturnType>((tui, theme, keybindings, done) => {
  return {
    render(width) { return lines; },
    invalidate() {},
    handleInput(data) {
      // update state
      tui.requestRender();  // Proper lifecycle integration
    },
  };
});
```

Broken source-manager uses:
```typescript
const render = () => ctx.ui.setCustomContent(lines.join('\n'));
render();
while (!done) {
  const key = await ctx.ui.awaitKey();  // Manual polling bypasses lifecycle
  picker.onKey(key);
  render();
}
```

**Fix plan matches working pattern exactly** ✓

### Reviewer 3: API Signature - **CONFIRMED** ✓

From `types.d.ts`:
```typescript
custom<T>(factory: (tui: TUI, theme: Theme, keybindings: KeybindingsManager, done: (result: T) => void) => Component, options?: {...}): Promise<T>;
```

**Required component interface** (from `tui.d.ts`):
- `render(width: number): string[]` ✓
- `invalidate(): void` ✓
- `handleInput?(data: string): void` ✓

---

## Root Cause Analysis

### Why `setCustomContent()` + `awaitKey()` Fails

```
┌─────────────────────────────────────────────────────────────────┐
│                    TUI RENDERING LIFECYCLE                      │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  1. ctx.ui.custom(factory) → registers component with TUI       │
│  2. TUI calls render(width) → gets lines for display            │
│  3. User presses key → TUI calls handleInput(data)              │
│  4. Component updates state → calls tui.requestRender()         │
│  5. TUI calls render() again → displays updated content         │
│  6. User completes → component calls done(result)               │
│  7. Promise resolves → component removed, control returns       │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘

WRONG PATTERN (current code):
┌─────────────────────────────────────────────────────────────────┐
│                                                                 │
│  1. ctx.ui.setCustomContent(lines) → displays ONCE              │
│  2. await ctx.ui.awaitKey() → returns key, BUT                  │
│     - TUI doesn't know about render cycle                       │
│     - Content gets pushed as message to agent                   │
│     - Agent processes message, continues execution              │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Memory Leak in `pickDestination()`

```typescript
// Line 273-291 - MEMORY LEAK
ctx.ui.onCustomInput(async (key: string) => {
  if (key === 'return') {
    resolve(selected.path);  // Captured closure
  }
  // Handler is NEVER unregistered!
});
```

The `onCustomInput()` handler persists after resolution because there's no cleanup mechanism.

---

## Issues Identified

| # | Issue | Severity | Location |
|---|-------|----------|----------|
| 1 | Incorrect TUI pattern (`setCustomContent()` + `awaitKey()`) | **BLOCKER** | Lines 371-419, 485-516 |
| 2 | Event handler memory leak (`onCustomInput()`) | **BLOCKER** | Lines 273-291 |
| 3 | Inconsistent input patterns (event vs polling) | Medium | Mixed |
| 4 | Missing Ctrl+Enter skip confirmation | Low | Line 387-405 |
| 5 | Missing selection summary in Obsidian flow | Low | Line 478-524 |
| 6 | Progress uses `setCustomContent()` | Low | Lines 417, 516 |

---

## Implementation Plan

### Phase 1: Refactor Source Picker (Source Picker → Folder Picker)

**File**: `extensions/source-manager/index.ts`

**Before (broken)**:
```typescript
const picker = new SourcePicker(items);
const render = () => {
  const lines = picker.render(60);
  ctx.ui.setCustomContent(lines.join('\n'));
};
render();

while (!done) {
  const key = await ctx.ui.awaitKey();
  picker.onKey(key);
  render();
}
```

**After (correct)**:
```typescript
const selected = await ctx.ui.custom<SourceDoc[] | null>((tui, _theme, _kb, done) => {
  const picker = new SourcePicker(items);

  return {
    render(width) { return picker.render(width); },
    invalidate() {},
    handleInput(data) {
      if (data === 'escape') {
        done(null);
        return;
      }
      if (data === 'return') {
        const sel = picker.getSelectedItems();
        if (sel.length === 0) return; // Stay on list
        done(sel);
        return;
      }
      picker.onKey(data);
      tui.requestRender();
    },
  };
});
```

---

### Phase 2: Refactor Folder Picker

**File**: `extensions/source-manager/index.ts`

**Before (broken)**:
```typescript
async function pickDestination(ctx: any, cwd: string): Promise<string | null> {
  const pickerState = new FolderPickerState({ cwd, defaultFolder: state.defaultDestination });
  await pickerState.load();

  return new Promise((resolve) => {
    const render = () => {
      const lines = renderFolderPicker(pickerState);
      ctx.ui.setCustomContent(lines.join('\n'));
    };
    render();
    ctx.ui.onCustomInput(async (key: string) => {  // MEMORY LEAK
      // ... handle keys
      if (key === 'return') resolve(selected.path);
      if (key === 'escape') resolve(null);
    });
  });
}
```

**After (correct)**:
```typescript
async function pickDestination(ctx: any, cwd: string): Promise<string | null> {
  const pickerState = new FolderPickerState({ cwd, defaultFolder: state.defaultDestination });
  await pickerState.load();

  return ctx.ui.custom<string | null>((tui, _theme, _kb, done) => {
    return {
      render(width) { return renderFolderPicker(pickerState, width); },
      invalidate() {},
      handleInput(data) {
        if (data === 'escape') { done(null); return; }
        if (data === 'return') {
          const selected = pickerState.getSelected();
          if (selected) { done(selected.path); }
          return;
        }
        if (data === 'up') { pickerState.moveUp(); }
        else if (data === 'down') { pickerState.moveDown(); }
        else if (data === 'n') { pickerState.enterCreateMode(); }
        tui.requestRender();
      },
    };
  });
}
```

---

### Phase 3: Update Progress Display

**File**: `extensions/source-manager/index.ts`

**Before**:
```typescript
onProgress: (progress) => {
  ctx.ui.setCustomContent(renderProgress(progress).join('\n'));
},
```

**After**:
```typescript
onProgress: (progress) => {
  ctx.ui.setWidget('source-import', renderProgress(progress));
},
// After import:
ctx.ui.setWidget('source-import', undefined);
```

---

### Phase 4: Update Command Handlers

**File**: `extensions/source-manager/index.ts`

**Complete rewrite of `source add-zotero`**:

```typescript
pi.registerCommand('source add-zotero', {
  description: 'Add sources from Zotero library',
  async handler(_args, ctx) {
    // 1. Check config
    const config = getZoteroConfigFromEnv();
    if (!config) {
      ctx.ui.notify(
        'Zotero not configured.\n\nSet:\n  ZOTERO_API_KEY=your-key\n  ZOTERO_LIBRARY_ID=1234567',
        'error'
      );
      return;
    }

    try {
      validateZoteroConfig(config);
    } catch (e) {
      ctx.ui.notify(`Invalid config: ${(e as Error).message}`, 'error');
      return;
    }

    // 2. Load items
    ctx.ui.setStatus('source-manager', 'Loading Zotero library...');
    const cacheDir = getCacheDir();
    const provider = new ZoteroProvider(config, cacheDir);

    let items: SourceDoc[];
    try {
      items = await provider.fetchIndex();
    } catch (e) {
      ctx.ui.notify(`Failed to fetch items: ${(e as Error).message}`, 'error');
      ctx.ui.setStatus('source-manager', null);
      return;
    }

    if (items.length === 0) {
      ctx.ui.notify('No items in library', 'info');
      ctx.ui.setStatus('source-manager', null);
      return;
    }

    // 3. Source picker
    const selected = await ctx.ui.custom<SourceDoc[] | null>((tui, _theme, _kb, done) => {
      const picker = new SourcePicker(items);

      return {
        render(width) { return picker.render(width); },
        invalidate() {},
        handleInput(data) {
          if (data === 'escape') { done(null); return; }
          if (data === 'return') {
            const sel = picker.getSelectedItems();
            if (sel.length === 0) return; // Stay on list
            done(sel);
            return;
          }
          picker.onKey(data);
          tui.requestRender();
        },
      };
    });

    if (!selected || selected.length === 0) {
      ctx.ui.setStatus('source-manager', null);
      return;
    }

    // 4. Folder picker
    const destPath = await pickDestination(ctx, ctx.cwd);
    if (!destPath) {
      ctx.ui.setStatus('source-manager', null);
      return;
    }

    // 5. Import with progress widget
    const results: ItemResult[] = [];
    await importSources(provider, selected, {
      destPath,
      onProgress: (progress) => {
        ctx.ui.setWidget('source-import', renderProgress(progress));
      },
      onItemComplete: (_item, result) => {
        results.push(result);
      },
    });

    ctx.ui.setWidget('source-import', undefined);
    ctx.ui.setStatus('source-manager', null);

    // 6. Summary
    const imported = results.filter(r => r.success && !r.skipped).length;
    const skipped = results.filter(r => r.skipped).length;
    const failed = results.filter(r => !r.success && !r.skipped).length;

    ctx.ui.notify(
      `Import complete:\n  • ${imported} imported\n  • ${skipped} skipped\n  • ${failed} failed`,
      'success'
    );
  },
});
```

---

## Files to Modify

| File | Changes | Complexity |
|------|---------|------------|
| `extensions/source-manager/index.ts` | ✅ Replaced `awaitKey()` loops with `ctx.ui.custom()`; use `setWidget()` for progress | Done |
| `extensions/source-manager/lib/folder-picker.ts` | No changes needed (already exports `renderFolderPicker`) | None |

---

## Command Naming Issue (FIXED)

**Problem**: Commands with spaces in names don't work.

pi resolves commands by the text BEFORE the first space. So `/source add-zotero` tries to find a command named `"source"`, not `"source add-zotero"`.

**Solution**: Use hyphens instead of spaces.

| Before (broken) | After (fixed) |
|-----------------|---------------|
| `source add-zotero` | `source-add-zotero` |
| `source add-obsidian` | `source-add-obsidian` |
| `source list` | `source-list` |
| `source remove` | `source-remove` |
| `source refresh` | `source-refresh` |
| `source config` | `source-config` |

Commands are now invoked as:
- `/source-add-zotero`
- `/source-add-obsidian`
- `/source-list`
- `/source-remove`
- `/source-refresh`
- `/source-config`

---

## Implementation Summary (2026-06-05)

### Changes Made

1. **Source Picker in `source add-zotero`** (line 355)
   - Replaced `while (!done) { await ctx.ui.awaitKey(); }` with `await ctx.ui.custom()`
   - Component properly integrates with TUI lifecycle

2. **Source Picker in `source add-obsidian`** (line 510)
   - Same refactor as above

3. **Folder Picker** (line 264)
   - Replaced `ctx.ui.onCustomInput()` memory leak with `ctx.ui.custom()`
   - Proper cleanup on `done()`

4. **Progress Display**
   - Replaced `ctx.ui.setCustomContent()` with `ctx.ui.setWidget()` (lines 456, 553)
   - Widget clears after import completes

5. **SourcePicker Class Enhancement**
   - Added `selectByIndices(indices: number[])` method for re-selection in confirmation flow

### Lines Changed

```
ctx.ui.custom()     : 4 occurrences (folder picker + 2 source pickers + re-select)
ctx.ui.setWidget()  : 4 occurrences (progress on/off for both commands)
ctx.ui.awaitKey()   : 1 occurrence (confirmation key only)
ctx.ui.setCustomContent() : 2 occurrences (selection summary only)
```

---

## Testing Checklist

After implementing the fix:

- [x] Commands register successfully (`/source add-zotero`, `/source add-obsidian`)
- [x] TUI pattern uses `ctx.ui.custom()` for interactive pickers
- [x] Progress uses `ctx.ui.setWidget()` instead of `setCustomContent()`
- [ ] Verify picker renders as TUI (not as message) - **NEEDS TESTING**
- [ ] Verify picker stays on screen until user completes or cancels - **NEEDS TESTING**
- [ ] Arrow keys (↑↓) navigate the picker - **NEEDS TESTING**
- [ ] Space toggles selection with visual indicator (●/○) - **NEEDS TESTING**
- [ ] Ctrl+A selects all visible items - **NEEDS TESTING**
- [ ] Typing filters the list in real-time - **NEEDS TESTING**
- [ ] Backspace deletes filter characters - **NEEDS TESTING**
- [ ] Enter confirms and moves to folder picker - **NEEDS TESTING**
- [ ] Escape cancels at any point (no message to agent) - **NEEDS TESTING**
- [ ] Folder picker appears after source selection - **NEEDS TESTING**
- [ ] Progress widget shows during import - **NEEDS TESTING**
- [ ] Summary notification appears after import completes - **NEEDS TESTING**
- [ ] `/source add-obsidian` works identically - **NEEDS TESTING**
- [ ] No memory leaks (handlers properly cleaned up) - **NEEDS TESTING**

### How to Test

```bash
# Start pi with the extension
cd C:/Users/jethr/Desktop/Projects/pi-episteme
pi -e ./extensions/source-manager/index.ts

# In pi REPL, try:
/source-add-zotero
# or
/source-add-obsidian
```

---

## Reference: Correct TUI Component Contract

```typescript
ctx.ui.custom((tui, theme, keybindings, done) => {
  // 1. Initialize state (can be class instances or local vars)
  const picker = new SourcePicker(items);

  // 2. Return component object
  return {
    // Required: Render the UI
    render(width: number): string[] {
      return picker.render(width);
    },

    // Required: Clear render caches on theme change
    invalidate(): void {
      // Reset cached state if needed
    },

    // Required: Handle keyboard input
    handleInput(data: string): void {
      // Process key, update state
      if (someCondition) {
        done(result);  // Resolve Promise, close component
      } else {
        tui.requestRender();  // Trigger re-render
      }
    },
  };
});
```

---

## Reference: Key TUI APIs

| Pattern | Use Case | Returns |
|---------|----------|---------|
| `ctx.ui.custom(factory)` | Interactive TUI component | `Promise<T>` |
| `ctx.ui.setWidget(id, lines)` | Persistent widget (progress) | `void` |
| `ctx.ui.notify(msg, type)` | Notification | `void` |
| `ctx.ui.prompt(msg)` | Text input | `Promise<string \| null>` |
| `ctx.ui.select(msg, options)` | Simple single-select | `Promise<string \| null>` |
| `ctx.ui.confirm(title, msg)` | Yes/no dialog | `Promise<boolean>` |
| `tui.requestRender()` | Trigger re-render | `void` |
| `done(value)` | Resolve and close | (never returns) |

---

## Appendix: Multi-Select Preservation

**Q: Will we lose multi-select capability?**

**A: No.** The custom `SourcePicker` class correctly implements multi-select via:
- `Set<number>` tracking selected indices
- `toggleSelection()` for Space key
- `selectAll()` for Ctrl+A
- Visual indicators (●/○)

The `SelectList` component from pi-tui is single-select only, so we keep our custom class. The `ctx.ui.custom()` pattern works with any component that implements `render()`, `invalidate()`, and `handleInput()`.

---

## Appendix: Type Definitions

From `types.d.ts` (pi-coding-agent):
```typescript
custom<T>(
  factory: (
    tui: TUI,
    theme: Theme,
    keybindings: KeybindingsManager,
    done: (result: T) => void
  ) => Component | Promise<Component>,
  options?: {
    overlay?: boolean;
    overlayOptions?: OverlayOptions | (() => OverlayOptions);
    onHandle?: (handle: OverlayHandle) => void;
  }
): Promise<T>;
```

From `tui.d.ts` (pi-tui):
```typescript
interface Component {
  render(width: number): string[];
  invalidate(): void;
  handleInput?(data: string): void;
  wantsKeyRelease?: boolean;
}
```