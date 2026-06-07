# Progress

## Status
In Progress - Pattern Analysis Complete

## Tasks
- [x] Confirm TUI rendering bug in source-manager extension
- [x] Compare working TUI pattern vs broken pattern
- [x] Verify fix plan correctness

---

## Bug Confirmation

### VERDICT: CONFIRMED

**The TUI rendering bug is confirmed.** The source-manager extension uses the incorrect `setCustomContent()` + `awaitKey()` pattern instead of `ctx.ui.custom()`.

---

## Pattern Comparison Results

### Working Pattern (preset.ts, tools.ts)
```typescript
await ctx.ui.custom<ReturnType>((tui, theme, _kb, done) => {
  return {
    render(width: number): string[] { ... },
    invalidate(): void { ... },
    handleInput(data: string): void {
      // Update state
      if (shouldClose) done(result);      // Resolve promise
      else tui.requestRender();          // Trigger re-render
    },
  };
});
```

**Key characteristics:**
- `ctx.ui.custom()` returns Promise
- Input handled via `handleInput()` callback
- State kept in closure
- Automatic cleanup on `done()`

### Broken Pattern (source-manager/index.ts)
```typescript
const render = () => ctx.ui.setCustomContent(...);
render();
while (!done) {
  const key = await ctx.ui.awaitKey();  // Manual polling
  picker.onKey(key);
  render();
}
```

**Key problems:**
- Bypasses TUI lifecycle
- `awaitKey()` doesn't integrate with TUI framework
- Handler memory leak with `onCustomInput()`
- Agent continues instead of staying in picker

---

## Fix Plan Verification: CORRECT ✓

The `TUI-PATTERN-PIVOT.md` fix plan correctly identifies:
1. Root cause: `setCustomContent()` + `awaitKey()` bypasses lifecycle
2. Solution: `ctx.ui.custom()` with component object
3. Component contract matches working examples

**Required changes:**
| Location | Change |
|----------|--------|
| Source picker (line 371-419) | Replace `awaitKey()` loop with `ctx.ui.custom()` |
| Folder picker (line 273-291) | Replace `onCustomInput()` + resolve with `ctx.ui.custom()` |
| Progress display (line 417, 516) | Use `ctx.ui.setWidget()` instead of `setCustomContent()` |

---

## Files Changed (for fix)
- `extensions/source-manager/index.ts` - Replace awaitKey loops with ctx.ui.custom()
- `extensions/source-manager/lib/folder-picker.ts` - Add component factory (optional)

---

## Next Steps
1. Implement fix in `index.ts` following the working pattern
2. Test `/source add-zotero` command
3. Verify picker renders as TUI (not as message)
4. Test navigation, selection, and escape

---

## Notes
- Full analysis in `context.md`
- TUI-PATTERN-PIVOT.md provides comprehensive fix plan
- Working examples at: `@earendil-works/pi-coding-agent/examples/extensions/preset.ts`