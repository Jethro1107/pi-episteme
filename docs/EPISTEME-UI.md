# Episteme-UI Extension

> **Status**: In Development  
> **Last Updated**: 2026-06-09

Customizes the pi coding agent interface with knowledge-work-optimized UI enhancements.

---

## Features

### 1. Working Indicator ✅ Implemented

**Blinking circle animation** for the working indicator:

```typescript
// Animation frames (5 states, 150ms each = 750ms total cycle)
const FRAMES = ["○", "◉", "●", "◉", "○"];
const INTERVAL_MS = 150;
```

**Behavior:**
- Activates on `agent_start` → shows blinking animation
- Deactivates on `agent_end` → clears indicator
- Cleans up on `session_shutdown`

---

### 2. Compact Tool Rendering ✅ Implemented

**Single-line format** for tool calls and results:

```
│ R src/components/Header.tsx (305 lines)
│ E src/components/Header.tsx +12/-4
│ W src/utils/helpers.ts (50 lines)
│ $ npm install (0 lines) done
```

**Layout:** `[Border] [Icon] [Target] [Meta]` - all on one line

**Features:**
- Tool name with colored background badge
- Path truncation at 40 characters
- Metadata (lines, diff stats, exit code) in muted color
- No background on content/metadata (transparent)

**Supported tools:** `read`, `edit`, `write`, `bash`, `grep`, `find`, `ls`

---

### 3. User Message Left Border ❌ Requires Upstream

**Desired:** `▎` vertical stroke character in muted accent color prepended to every line

**Status:** Cannot be implemented via current extension API.

**Reason:** `pi.registerMessageRenderer()` only handles `role: "custom"` messages, not `role: "user"` messages. Built-in `UserMessageComponent` is hardcoded.

**Workaround:** Would require a feature request to pi-coding-agent to add `pi.registerMessageRenderer("user", renderer)` API.

---

### 4. Assistant Message Git-Log Style ❌ Requires Upstream

**Desired:**
```
○  Thought: The user wants to see my flow visuals...
│  Let me read the checklist and parse the requirements.
└─ [Action: Read file]
```

**Status:** Cannot be implemented via current extension API.

**Reason:** Built-in `AssistantMessageComponent` is hardcoded. No API to customize thinking block rendering.

**Workaround:** Would require a feature request to pi-coding-agent.

---

## API Research Summary

### Available UI APIs (Confirmed)

| API | Purpose | Notes |
|-----|---------|-------|
| `ctx.ui.setStatus(key, text)` | Footer status | Key-scoped, multiple extensions coexist |
| `ctx.ui.setWorkingIndicator()` | Streaming animation | `frames[]` + `intervalMs` |
| `ctx.ui.setWorkingMessage()` | Loading message | String message during streaming |
| `ctx.ui.setWidget()` | Above/below editor | `string[]` or `ComponentFactory` |
| `ctx.ui.setFooter()` | Full footer replacement | Factory with `render(width)` |
| `ctx.ui.setEditorComponent()` | Custom editor | Extend `CustomEditor` class |
| `ctx.ui.setTitle()` | Terminal title | String |
| `ctx.ui.custom()` | Custom overlay | Full `Component` interface |
| `ctx.ui.notify()` | Toast notifications | `info`, `warning`, `error` |
| `pi.registerMessageRenderer()` | Custom message types | Requires `customType` string |
| `pi.registerTool()` | Tool registration | Supports `renderCall`/`renderResult` |

### Extension Events (Confirmed)

| Event | When Fired |
|-------|------------|
| `session_start` | Session begins (including resume) |
| `session_shutdown` | Session ends |
| `agent_start` | Agent begins thinking |
| `agent_end` | Agent finishes thinking |
| `tool_execution_start` | Tool execution begins |
| `tool_execution_end` | Tool execution completes |
| `turn_start` | New turn begins |
| `turn_end` | Turn completes |

---

## File Structure

```
extensions/episteme-ui/
├── index.ts           # Entry point
└── lib/
    ├── working-indicator.ts   # Working indicator module
    └── tool-renderers.ts     # Compact tool rendering
```

---

## Reference

- **Extension API docs**: `context.md` (lines 1-200)
- **Tool rendering docs**: `research-tool-rendering.md`
- **Message rendering docs**: `research-message-rendering.md`
- **pi-tui skill**: `.pi/skills/pi-tui-design/SKILL.md`
- **Tool renderer example**: `node_modules/@earendil-works/pi-coding-agent/examples/extensions/built-in-tool-renderer.ts`
