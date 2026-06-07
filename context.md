# TUI Pattern Analysis: Working vs Broken

## Files Retrieved

1. `C:/Users/jethr/AppData/Roaming/npm/node_modules/@earendil-works/pi-coding-agent/examples/extensions/preset.ts` (lines 1-317) - Working extension with interactive preset selector
2. `C:/Users/jethr/AppData/Roaming/npm/node_modules/@earendil-works/pi-coding-agent/examples/extensions/tools.ts` (lines 1-127) - Working extension with tool configuration
3. `C:/Users/jethr/Desktop/Projects/pi-episteme/extensions/source-manager/index.ts` (lines 1-575) - Broken source-manager implementation

---

## Working Pattern (preset.ts, tools.ts)

### Core API: `ctx.ui.custom()`

```typescript
const result = await ctx.ui.custom<ReturnType>((tui, theme, keybindings, done) => {
  // 1. Initialize state
  const items = [...];
  
  // 2. Create component (optional, can inline)
  const container = new Container();
  container.addChild(new SelectList(items, maxVisible, themeOptions));
  
  // 3. Return component object
  return {
    render(width: number): string[] {
      return container.render(width);
    },
    invalidate(): void {
      container.invalidate();
    },
    handleInput(data: string): void {
      // Process input, update state
      if (someCondition) {
        done(result);  // Resolve promise, close TUI
      } else {
        tui.requestRender();  // Trigger re-render
      }
    },
  };
});
```

### Key Characteristics

| Aspect | Working Pattern |
|--------|-----------------|
| **API** | `ctx.ui.custom()` returns Promise |
| **Input handling** | `handleInput(data)` callback on component |
| **Rendering** | `render(width)` returns string array |
| **State** | Kept inside component closure |
| **Lifecycle** | Automatic cleanup on `done()` |
| **Re-render** | Call `tui.requestRender()` after state change |

---

## Broken Pattern (source-manager/index.ts)

### Incorrect: `setCustomContent()` + `awaitKey()` Loop

```typescript
// Lines 371-419 (BROKEN)
const picker = new SourcePicker(items);
const render = () => {
  const lines = picker.render(60);
  ctx.ui.setCustomContent(lines.join('\n'));
};
render();

while (!done) {
  const key = await ctx.ui.awaitKey();  // ← Manual polling
  picker.onKey(key);
  render();
}
```

### Problem 2: `onCustomInput()` Event Handler

```typescript
// Lines 273-291 (BROKEN - memory leak)
ctx.ui.onCustomInput(async (key: string) => {
  if (key === 'return') {
    resolve(selected.path);  // Closure captured
  }
  // Handler NEVER unregistered!
});
```

### Key Characteristics

| Aspect | Broken Pattern |
|--------|---------------|
| **API** | `ctx.ui.setCustomContent()` + `ctx.ui.awaitKey()` |
| **Input handling** | Manual `awaitKey()` polling loop |
| **Rendering** | Manual `render()` called each iteration |
| **State** | Kept in separate class (`SourcePicker`) |
| **Lifecycle** | Handler persists after resolution |
| **Re-render** | Manual `render()` call |

---

## Fix Plan Confirmation

**YES, the fix plan in `TUI-PATTERN-PIVOT.md` is CORRECT.**

The plan correctly identifies:
1. Root cause: `setCustomContent()` + `awaitKey()` bypasses TUI lifecycle
2. Solution: Use `ctx.ui.custom()` with component object pattern
3. The working examples (`preset.ts`, `tools.ts`) follow the exact pattern needed

### Required Changes Summary

| Location | Current (Broken) | Fix (Correct) |
|----------|------------------|---------------|
| Source picker (line 371-419) | `awaitKey()` loop | `ctx.ui.custom()` with `handleInput()` |
| Folder picker (line 273-291) | `onCustomInput()` + memory leak | `ctx.ui.custom()` with `done()` |
| Progress display (line 417, 516) | `setCustomContent()` | `ctx.ui.setWidget()` |

### Component Contract (from fix plan - matches working examples)

```typescript
await ctx.ui.custom<ReturnType>((tui, _theme, _kb, done) => {
  return {
    render(width: number): string[] {
      return myRenderLogic(width);
    },
    invalidate(): void {
      // Clear caches
    },
    handleInput(data: string): void {
      // Update state
      if (shouldClose) {
        done(result);  // ← Key difference: resolves Promise
      } else {
        tui.requestRender();  // ← Key difference: triggers render
      }
    },
  };
});
```

---

## Start Here

1. **Open** `extensions/source-manager/index.ts`
2. **Read lines 260-300** for folder picker pattern
3. **Read lines 370-420** for source picker pattern
4. **Replace** both patterns following the `ctx.ui.custom()` template above
5. **Test** with `/source add-zotero` command

---

## Reference: Working Example (preset.ts lines 175-207)

```typescript
const result = await ctx.ui.custom<string | null>((tui, theme, _kb, done) => {
  const container = new Container();
  container.addChild(new DynamicBorder((str) => theme.fg("accent", str)));
  container.addChild(new Text(theme.fg("accent", theme.bold("Select Preset"))));

  const selectList = new SelectList(items, Math.min(items.length, 10), {
    selectedPrefix: (text) => theme.fg("accent", text),
    // ... theme options
  });

  selectList.onSelect = (item) => done(item.value);
  selectList.onCancel = () => done(null);

  container.addChild(selectList);
  container.addChild(new Text(theme.fg("dim", "↑↓ navigate • enter select • esc cancel")));
  container.addChild(new DynamicBorder((str) => theme.fg("accent", str)));

  return {
    render(width: number) {
      return container.render(width);
    },
    invalidate() {
      container.invalidate();
    },
    handleInput(data: string) {
      selectList.handleInput(data);
      tui.requestRender();
    },
  };
});
```

**Note**: The working examples use pi-tui components (`SelectList`, `Container`, `Text`, etc.). The source-manager uses custom `SourcePicker` class with manual string rendering. Either approach works with `ctx.ui.custom()`, but the key is the component lifecycle integration.