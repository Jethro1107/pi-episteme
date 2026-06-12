# Research: pi-coding-agent Extension API for Customizing Built-in Message Rendering

## Summary

The pi-coding-agent extension API provides methods for registering custom tool renderers and custom message types, but **does not currently support overriding built-in message components** (userMessage, assistantMessage) directly. Extensions can customize the UI through event hooks, widget placement, tool rendering, and custom overlays, but built-in message rendering remains hardcoded.

## Findings

### 1. Extension API Overview

**Location**: `extensions/episteme-ui/index.ts` (entry point pattern)

```typescript
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI): void {
  // Register event handlers, commands, tools, and message renderers
}
```

**Available Extension Methods**:
| Method | Purpose |
|--------|---------|
| `pi.on(event, handler)` | Subscribe to lifecycle events |
| `pi.registerCommand(name, config)` | Register slash commands |
| `pi.registerTool(config)` | Register custom tools with renderers |
| `pi.registerMessageRenderer(type, renderer)` | Register custom message types |

### 2. Event Hooks (Available)

**Confirmed events** (from `extensions/episteme-ui/lib/working-indicator.ts`):

```typescript
pi.on("session_start", onSessionStart);      // Session begins
pi.on("session_shutdown", onSessionEnd);     // Session ends
pi.on("agent_start", onAgentStart);          // Agent begins thinking
pi.on("agent_end", onAgentEnd);              // Agent finishes thinking
```

**Additional events** (from `docs/EPISTEME-UI.md`):
- `tool_execution_start` — Tool execution begins
- `tool_execution_end` — Tool execution completes
- `turn_start` — New turn begins
- `turn_end` — Turn completes

**No "message_render" event exists** — this is a gap.

### 3. UI Customization APIs

**Available in `ExtensionContext.ui`**:

```typescript
// Status line (footer)
ctx.ui.setStatus(id: string, content: string | undefined);

// Working indicator animation
ctx.ui.setWorkingIndicator({
  frames: string[],
  intervalMs: number,
} | undefined);

// Working message
ctx.ui.setWorkingMessage(message: string | undefined);

// Widget (above/below editor)
ctx.ui.setWidget(id: string, lines: string[] | factory | undefined, options?);

// Footer replacement
ctx.ui.setFooter((tui, theme, footerData) => ({
  render: (width) => string[],
  invalidate: () => {},
  dispose: () => {},
}));

// Custom overlay/component
ctx.ui.custom(factory, options);

// Toast notification
ctx.ui.notify(message: string, type: "info" | "warning" | "error");

// Terminal title
ctx.ui.setTitle(title: string);

// Editor component (extends CustomEditor)
ctx.ui.setEditorComponent(component: CustomEditor);
```

### 4. Tool Rendering API

**Location**: `docs/EPISTEME-UI.md` and `skills/pi-tui-design/SKILL.md`

```typescript
pi.registerTool({
  name: "my_tool",
  description: "Description",
  
  execute: (toolCallId, params, signal, onUpdate) => {
    // Original execution
    return originalTool.execute(toolCallId, params, signal, onUpdate);
  },
  
  // Custom call rendering
  renderCall(args, theme, context) {
    return new Text(
      theme.fg("toolTitle", theme.bold("my_tool ")) + 
      theme.fg("muted", args.action),
      0, 0
    );
  },
  
  // Custom result rendering
  renderResult(result, { expanded, isPartial }, theme, context) {
    if (isPartial) return new Text(theme.fg("warning", "Working..."), 0, 0);
    let text = theme.fg("success", "✓ Done");
    if (expanded) {
      text += "\n" + theme.fg("dim", JSON.stringify(result.details, null, 2));
    }
    return new Text(text, 0, 0);
  },
});
```

### 5. Custom Message Renderer API

**Location**: `docs/EPISTEME-UI.md`

```typescript
pi.registerMessageRenderer("status-update", (message, { expanded }, theme) => {
  return new Box(1, 1, (t) => theme.bg("customMessageBg", t));
});
```

**Requirement**: Requires `customType` string in message, not for overriding built-in types.

### 6. Theme Token System

**Location**: `skills/pi-tui-design/SKILL.md`

**Background colors for regions** (mentioned in docs):
- `selectedBg`
- `userMessageBg`
- `customMessageBg`
- `toolPendingBg`
- `toolSuccessBg`
- `toolErrorBg`

**Theme color hierarchy**:
- `accent` — primary attention, selections, active elements
- `text` — default body content
- `muted` — secondary, de-emphasized
- `dim` — tertiary, barely visible
- `success` / `error` / `warning` — semantic status
- `border` / `borderAccent` / `borderMuted` — structural elements
- `toolTitle` — headers in tool-like contexts

### 7. setEditorComponent API

**Location**: `skills/pi-tui-design/SKILL.md`

```typescript
ctx.ui.setEditorComponent(component: CustomEditor);
```

**Purpose**: Extend `CustomEditor` class for modal editing (vim), custom shortcuts. **Not documented for message interception**.

### 8. Component Patterns for Custom UI

**Location**: `extensions/source-manager/lib/source-picker.ts`

```typescript
import type { Component, Focusable, TUI } from "@earendil-works/pi-tui";
import type { Theme } from "@earendil-works/pi-coding-agent";

class MyComponent implements Component, Focusable {
  focused = false;
  
  constructor(
    private tui: TUI,
    private theme: Theme,
    private done: Done,
  ) {}
  
  render(width: number): string[] {
    // Build UI lines
  }
  
  handleInput(data: string): void {
    // Handle keyboard input
  }
  
  invalidate(): void {
    // Clear cached render state
  }
  
  dispose(): void {
    // Cleanup
  }
}
```

## Sources

### Kept
- `extensions/episteme-ui/index.ts` — Extension entry point pattern, confirmed API surface
- `extensions/episteme-ui/lib/working-indicator.ts` — Event subscription pattern, UI API usage
- `docs/EPISTEME-UI.md` — Available UI APIs summary, extension events table
- `skills/pi-tui-design/SKILL.md` — Theme token system, component patterns, delivery surfaces
- `extensions/source-manager/lib/source-picker.ts` — Component implementation pattern

### Dropped
- N/A — All sources provided relevant information

## Gaps

### What Could Not Be Answered Confidently

1. **Built-in message override API** — No API found to override `userMessage` or `assistantMessage` rendering. The `registerMessageRenderer` only supports custom types, not built-in type overrides.

2. **dist/core/extensions/types.d.ts** — Could not locate this file. The `node_modules/@earendil-works/pi-coding-agent` package was not found in the project or global npm locations.

3. **setEditorComponent for message interception** — The `setEditorComponent` API exists but is documented only for modal editing (vim-style), not for message rendering interception.

4. **"message_render" event** — No event of this name was found in the codebase or documentation.

5. **userMessageBg / thinkingText theme tokens** — Only mentioned in `skills/pi-tui-design/SKILL.md` as existing but not documented for customization.

### Suggested Next Steps

1. **Search pi-coding-agent source** — The package may be installed in a non-standard location. Run `npm list @earendil-works/pi-coding-agent` or `find ~ -name "pi-coding-agent" -type d 2>/dev/null` to locate.

2. **Check .pi/agent directory** — The `~/.pi/agent/` directory may contain the package source or types.

3. **Examine pi package documentation** — The official pi documentation or GitHub repository may contain extension API details not found in this codebase.

4. **Request feature** — If overriding built-in message rendering is required, file a feature request with the pi-coding-agent maintainers.

## Supervisor Coordination

No supervisor contact needed. This research is complete with documented gaps.

---

**Research Date**: 2026-06-09
**Project**: pi-episteme