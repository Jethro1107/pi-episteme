# Implementation Plan: episteme-ui Extension Enhancement

## Goal

Enhance the episteme-ui extension with:
1. **Tool rendering** - Compact single-line format with metadata (FULLY IMPLEMENTABLE)
2. **User message** - Left border accent with ▎ character (REQUIRES UPSTREAM)
3. **Assistant message** - Git-log style thought trail (REQUIRES UPSTREAM)

---

## Feature Analysis

### 1. Tool Use Compact Single-Line ✓ IMPLEMENTABLE

**Status**: Fully customizable via `pi.registerTool()` API.

**Implementation Approach**:
- Override built-in tools (read, bash, edit, write, grep, find, ls) by re-registering with same name
- Delegate execution to original implementations
- Custom `renderCall` and `renderResult` for compact display
- Use `renderShell: "self"` for custom framing (no default box)

**Layout Design**:
```
|  READ  src/components/Header.tsx (305 lines, 0.4s)
|  EDIT  src/components/Header.tsx (+12/-4, 0.2s)
```

- `|` - Left border (box-drawing character)
- `READ` / `EDIT` - Tool name with colored background
- `src/components/Header.tsx` - Target path (truncated at 40 chars)
- `(305 lines, 0.4s)` - Metadata (muted, no background)

**Theme Tokens to Use**:
- `toolTitle` or `accent` for tool name background
- `muted` / `dim` for path and metadata
- No `toolPendingBg` / `toolSuccessBg` - use transparent background

**Files to Create/Modify**:
- `extensions/episteme-ui/lib/tool-renderers.ts` - New file with all tool renderers
- `extensions/episteme-ui/index.ts` - Import and register renderers

---

### 2. User Message Left Border Accent ✗ REQUIRES UPSTREAM

**Status**: NOT directly customizable via extension API.

**Analysis**:
- `registerMessageRenderer()` only handles `role: "custom"` messages, NOT `role: "user"`
- `UserMessageComponent` is a built-in component rendered by the TUI
- No `registerMessageRenderer` or `registerMessageComponent` API exists for built-in roles
- OSC133 zones are used for accessibility tracking (limitation on modification)

**Current Implementation** (`UserMessageComponent`):
```typescript
// From dist/modes/interactive/components/user-message.js
this.contentBox = new Box(1, 1, (content) => theme.bg("userMessageBg", content));
this.contentBox.addChild(new Markdown(text, 0, 0, markdownTheme, {
  color: (content) => theme.fg("userMessageText", content),
}));
```

**Options**:
1. **Feature Request**: Request `pi.registerMessageComponent("user", renderer)` API
2. **Source Modification**: Fork pi-coding-agent and modify `UserMessageComponent`
3. **Accept Limitation**: Cannot customize built-in message types via extension API

**Recommendation**: Submit feature request to pi upstream. The API design would be:
```typescript
pi.registerMessageRenderer("user", (message, options, theme) => {
  // Custom rendering for user messages
});
```

---

### 3. Assistant Message Git-Log Style ✗ REQUIRES UPSTREAM

**Status**: NOT directly customizable via extension API.

**Analysis**:
- `AssistantMessageComponent` renders content blocks (text, thinking, toolCalls)
- No extension API to replace or customize this component
- Built-in thinking display with `thinkingText` color and `hideThinkingBlock` toggle
- `MessageRenderer` only handles `role: "custom"` messages

**Current Implementation** (`AssistantMessageComponent`):
```typescript
// From dist/modes/interactive/components/assistant-message.js
for (const content of message.content) {
  if (content.type === "text" && content.text.trim()) {
    this.contentContainer.addChild(new Markdown(content.text.trim(), 1, 0, ...));
  }
  else if (content.type === "thinking" && content.thinking.trim()) {
    // Thinking traces in thinkingText color, italic
    this.contentContainer.addChild(new Markdown(content.thinking.trim(), 1, 0, ...));
  }
}
```

**Desired Output**:
```
○  Thought: The user wants to see my flow visuals...
│  Let me read the checklist and parse the requirements.
└─ [Action: Read file]
```

**Options**:
1. **Feature Request**: Request API to customize assistant message rendering
2. **Source Modification**: Fork pi-coding-agent and modify `AssistantMessageComponent`
3. **Accept Limitation**: Cannot customize built-in message types via extension API

**Recommendation**: Submit feature request. The API design would be:
```typescript
pi.registerMessageRenderer("assistant", (message, options, theme) => {
  // Custom rendering for assistant messages with thinking blocks
});
```

---

## Implementation Tasks

### Task 1: Implement Compact Tool Rendering ✓

**File**: `extensions/episteme-ui/lib/tool-renderers.ts`

**Approach**:
1. Create renderer functions for each built-in tool
2. Use `renderShell: "self"` for custom framing
3. Single-line layout with metadata
4. Path truncation helper function

**Key Functions**:
```typescript
// Path truncation at 40 chars
function truncatePath(path: string, maxLen = 40): string

// Tool icon mapping
const TOOL_ICONS: Record<string, string> = {
  read: "R",
  edit: "E",
  write: "W",
  bash: "$",
  // ...
}

// Compact single-line renderCall
function renderToolCall(args, theme) {
  const icon = TOOL_ICONS[toolName] || toolName[0].toUpperCase();
  const bgColor = theme.bg("accent", ` ${toolName.toUpperCase()} `);  // Tool name with background
  const path = truncatePath(args.path);
  const meta = extractMetadata(args, result);  // lines, timing
  return new Text(`${theme.fg("border", "│")} ${bgColor} ${path} ${meta}`, 0, 0);
}
```

**Acceptance**: 
- Tools display in single-line format
- Path truncation works at 40 chars
- Metadata shows lines/time
- Background only on tool name

---

### Task 2: Update Extension Entry Point

**File**: `extensions/episteme-ui/index.ts`

**Changes**:
```typescript
import { registerToolRenderers } from "./lib/tool-renderers.js";

export default function (pi: ExtensionAPI): void {
  registerWorkingIndicator(pi);
  registerToolRenderers(pi);  // Add this
}
```

---

### Task 3: Document Upstream Requirements

**File**: `docs/EPISTEME-UI.md`

**Add section** on API limitations:
- User message customization: requires upstream API
- Assistant message customization: requires upstream API
- Tool rendering: fully implemented

---

## Dependencies

- Task 1 must complete before Task 2
- Task 3 can be done in parallel with Tasks 1-2

---

## Risks

1. **Tool Override Timing**: Need to ensure renderers are registered before session starts
   - **Mitigation**: Extension loads at startup, registration is synchronous

2. **Theme Token Availability**: `toolTitle` may not have good background color
   - **Mitigation**: Use `accent` for background, `toolTitle` for foreground text

3. **Path Truncation Edge Cases**: Unicode characters, relative vs absolute paths
   - **Mitigation**: Use `visibleWidth()` from pi-tui for accurate truncation

4. **Upstream API Limitations**: May need to fork pi-coding-agent for full feature set
   - **Mitigation**: Document as feature request, implement tool rendering first

---

## Theme Tokens Reference

| Token | Use Case | Available |
|-------|----------|-----------|
| `accent` | Primary highlights, tool name background | ✓ |
| `toolTitle` | Tool labels | ✓ |
| `toolOutput` | Tool result text | ✓ |
| `muted` | Secondary text, metadata | ✓ |
| `dim` | Tertiary text, timestamps | ✓ |
| `border` | Box-drawing, left border | ✓ |
| `success` | Positive indicators | ✓ |
| `error` | Error indicators | ✓ |
| `warning` | Warning indicators | ✓ |
| `userMessageText` | User message content | ✓ |
| `thinkingText` | Assistant thinking content | ✓ |

---

## Example Implementation Sketch

```typescript
// extensions/episteme-ui/lib/tool-renderers.ts

import { createReadTool, createEditTool, createWriteTool, createBashTool } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { visibleWidth, truncateToWidth } from "@earendil-works/pi-tui";

const MAX_PATH_LENGTH = 40;

function truncatePath(path: string): string {
  if (visibleWidth(path) <= MAX_PATH_LENGTH) return path;
  return truncateToWidth(path, MAX_PATH_LENGTH - 3) + "...";
}

function renderCompactLine(
  toolName: string,
  target: string,
  meta: string,
  theme: Theme
): string {
  const icon = toolName[0].toUpperCase();
  const name = theme.bg("accent", ` ${toolName.toUpperCase()} `);
  const path = theme.fg("muted", truncatePath(target));
  const metadata = theme.fg("dim", meta);
  return `${theme.fg("border", "│")} ${name} ${path} ${metadata}`;
}

// READ tool
const originalRead = createReadTool(cwd);
pi.registerTool({
  name: "read",
  label: "read",
  description: originalRead.description,
  parameters: originalRead.parameters,
  renderShell: "self",
  async execute(toolCallId, params, signal, onUpdate) {
    return originalRead.execute(toolCallId, params, signal, onUpdate);
  },
  renderCall(args, theme, _context) {
    const line = renderCompactLine("read", args.path, "", theme);
    return new Text(line, 0, 0);
  },
  renderResult(result, { isPartial }, theme, _context) {
    if (isPartial) return new Text(theme.fg("warning", "Reading..."), 0, 0);
    const details = result.details as ReadToolDetails;
    const lines = content.text.split("\n").length;
    const line = renderCompactLine("read", args.path, `(${lines} lines)`, theme);
    return new Text(line, 0, 0);
  },
});

// Similar pattern for edit, write, bash, etc.
```

---

## Supervisor coordination

For the user/assistant message customization features, I recommend filing upstream feature requests to pi-coding-agent:

1. **API Design**: `pi.registerMessageRenderer(role: string, renderer: MessageRenderer)`
2. **Scope**: Support "user", "assistant", "toolResult" roles alongside custom types
3. **Motivation**: Enable extensions like episteme-ui to customize message appearance without source modifications

If you want me to proceed with just the tool rendering implementation (which is fully possible), I can begin immediately. For user/assistant messages, we would need either:
- Upstream changes to pi-coding-agent
- Fork-based customization approach