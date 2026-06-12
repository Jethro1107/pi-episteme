# Progress

## Status
In Progress

## Current Focus
**episteme-ui extension** - Knowledge-work-optimized UI customization

---

## Completed Tasks

### source-manager Extension
- [x] Research message rendering in pi-coding-agent (2026-06-08)
- [x] Research tool rendering system in pi-coding-agent (2026-06-08)
- [x] Full extension implementation

### episteme-ui Extension
- [x] Create initial extension structure (2026-06-09)
  - Working indicator animation (○ → ◉ → ● → ◉ → ○)
  - Uses `ctx.ui.setWorkingIndicator()` API correctly

- [x] Research UI customization options (2026-06-08)
  - Tool rendering system (`registerTool` with `renderCall`/`renderResult`)
  - Message timeline styling (git-log style)
  - Thinking/reasoning display
  - Tool execution timing
  - Input bar metadata pills
  - Message renderer API

---

## Files Changed

### Created
- `docs/EPISTEME-UI.md` - Running documentation for UI extension
- Updated `AGENTS.md` - Reflects both extensions and their status

### Modified
- `AGENTS.md` - Added episteme-ui section
- `progress.md` - This file

---

## Notes

### Key Findings for episteme-ui

1. **Working Indicator API**:
   ```typescript
   ctx.ui.setWorkingIndicator({ frames: ["○", "◉", "●"], intervalMs: 150 });
   ```

2. **Tool Rendering**:
   - Override built-in tools by registering with same `name`
   - Delegate execution to original tool
   - Custom `renderCall` and `renderResult` for display

3. **Message Rendering**:
   - `pi.registerMessageRenderer(customType, renderer)` for custom message types
   - No API for modifying standard (user/assistant/tool) message rendering

4. **Available UI APIs**:
   - `setStatus`, `setWorkingIndicator`, `setWorkingMessage`
   - `setWidget`, `setFooter`, `setEditorComponent`
   - `setTitle`, `custom`, `notify`

---

## Next Steps

User-guided design - feature by feature. Ready for direction.
