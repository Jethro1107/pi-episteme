# Message Rendering Research in pi-coding-agent

## Files Retrieved

1. `dist/modes/interactive/components/custom-message.js` (lines 1-70) - CustomMessageComponent implementation
2. `dist/core/messages.js` / `dist/core/messages.d.ts` (lines 1-67) - CustomMessage type and convertToLlm transformer
3. `dist/core/extensions/types.d.ts` (lines 771-774, 837-840) - MessageRenderer type and registerMessageRenderer API
4. `dist/core/extensions/loader.js` (lines 184-188) - registerMessageRenderer implementation
5. `dist/core/extensions/runner.js` (lines 322-332) - getMessageRenderer lookup
6. `dist/modes/interactive/interactive-mode.js` (lines 2497-2505) - Dispatch to CustomMessageComponent
7. `dist/modes/interactive/theme/theme.d.ts` (lines 1-80) - Theme interface
8. `dist/core/agent-session.js` (lines 272-275, 976-1005) - sendCustomMessage flow
9. `examples/extensions/message-renderer.ts` (lines 1-80) - Complete example
10. `examples/extensions/tic-tac-toe.ts` (lines 685-698) - Complex renderer example

## Key Code

### 1. CustomMessage Type Definition

```typescript
// dist/core/messages.d.ts (lines 32-51)
export interface CustomMessage<T = unknown> {
    role: "custom";
    customType: string;
    content: string | (TextContent | ImageContent)[];
    display: boolean;
    details?: T;
    timestamp: number;
}
```

### 2. MessageRenderer Type Signature

```typescript
// dist/core/extensions/types.d.ts (lines 771-774)
export interface MessageRenderOptions {
    expanded: boolean;
}

export type MessageRenderer<T = unknown> = (
    message: CustomMessage<T>, 
    options: MessageRenderOptions, 
    theme: Theme
) => Component | undefined;
```

### 3. registerMessageRenderer Implementation

```typescript
// dist/core/extensions/loader.js (lines 184-188)
registerMessageRenderer(customType, renderer) {
    runtime.assertActive();
    extension.messageRenderers.set(customType, renderer);
}
```

The renderer is stored in a `Map<string, MessageRenderer>` on the extension object.

### 4. getMessageRenderer Lookup

```typescript
// dist/core/extensions/runner.js (lines 322-332)
getMessageRenderer(customType) {
    for (const ext of this.extensions) {
        const renderer = ext.messageRenderers.get(customType);
        if (renderer) {
            return renderer;
        }
    }
    return undefined;
}
```

Extensions are searched in order; first extension with a matching customType wins.

### 5. CustomMessageComponent Dispatch

```typescript
// dist/modes/interactive/interactive-mode.js (lines 2497-2505)
case "custom": {
    if (message.display) {
        const renderer = this.session.extensionRunner.getMessageRenderer(message.customType);
        const component = new CustomMessageComponent(message, renderer, this.getMarkdownThemeWithSettings());
        component.setExpanded(this.toolOutputExpanded);
        this.chatContainer.addChild(component);
    }
    break;
}
```

### 6. CustomMessageComponent Rendering Logic

```typescript
// dist/modes/interactive/components/custom-message.js (lines 1-70)
export class CustomMessageComponent extends Container {
    message;
    customRenderer;
    // ...
    
    rebuild() {
        // Remove previous content component
        if (this.customComponent) {
            this.removeChild(this.customComponent);
            this.customComponent = undefined;
        }
        this.removeChild(this.box);

        // Try custom renderer first - it handles its own styling
        if (this.customRenderer) {
            try {
                const component = this.customRenderer(this.message, { expanded: this._expanded }, theme);
                if (component) {
                    // Custom renderer provides its own styled component
                    this.customComponent = component;
                    this.addChild(component);
                    return;
                }
            }
            catch {
                // Fall through to default rendering
            }
        }

        // Default rendering uses our box
        this.addChild(this.box);
        this.box.clear();
        
        // Default rendering: label + content
        const label = theme.fg("customMessageLabel", `\x1b[1m[${this.message.customType}]\x1b[22m`);
        this.box.addChild(new Text(label, 0, 0));
        // ... render content as markdown
    }
}
```

###7. Extension API Registration

```typescript
// dist/core/extensions/types.d.ts (lines 837-843)
interface ExtensionAPI {
    /** Register a custom renderer for CustomMessageEntry. */
    registerMessageRenderer<T = unknown>(customType: string, renderer: MessageRenderer<T>): void;
    
    /** Send a custom message to the session. */
    sendMessage<T = unknown>(message: Pick<CustomMessage<T>, "customType" | "content" | "display" | "details">, options?: {
        triggerTurn?: boolean;
        deliverAs?: "steer" | "followUp" | "nextTurn";
    }): void;
}
```

### 8. Example: Simple Status Message Renderer

```typescript
// examples/extensions/message-renderer.ts
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Box, Text } from "@earendil-works/pi-tui";

export default function (pi: ExtensionAPI) {
    // Register custom renderer for "status-update" messages
    pi.registerMessageRenderer("status-update", (message, { expanded }, theme) => {
        const details = message.details as { level: string; timestamp: number } | undefined;
        const level = details?.level ?? "info";

        // Color based on level
        const color = level === "error" ? "error" : level === "warn" ? "warning" : "success";
        const prefix = theme.fg(color, `[${level.toUpperCase()}]`);

        let text = `${prefix} ${message.content}`;

        // Show timestamp when expanded
        if (expanded && details?.timestamp) {
            const time = new Date(details.timestamp).toLocaleTimeString();
            text += `\n${theme.fg("dim", `  at ${time}`)}`;
        }

        // Use Box with customMessageBg for consistent styling
        const box = new Box(1, 1, (t) => theme.bg("customMessageBg", t));
        box.addChild(new Text(text, 0, 0));
        return box;
    });

    // Command to send status messages
    pi.registerCommand("status", {
        description: "Send a status message",
        handler: async (args, _ctx) => {
            pi.sendMessage({
                customType: "status-update",
                content: args || "Status update",
                display: true,
                details: { level: "info", timestamp: Date.now() },
            });
        },
    });
}
```

### 9. Built-in Message Types

| Role | Component | Purpose |
|------|-----------|---------|
| `user` | `UserMessageComponent` | User input messages |
| `assistant` | `AssistantMessageComponent` | LLM responses with thinking support |
| `toolResult` | `ToolExecutionComponent` | Tool call results |
| `bashExecution` | `BashExecutionComponent` | Shell command output |
| `custom` | `CustomMessageComponent` | Extension-injected messages |
| `compactionSummary` | `CompactionSummaryMessageComponent` | History compaction markers |
| `branchSummary` | `BranchSummaryMessageComponent` | Branch return markers |

###10. Theme Interface

```typescript
// dist/modes/interactive/theme/theme.d.ts
export type ThemeColor = "accent" | "border" | "success" | "error" | "warning" | 
 "muted" | "dim" | "text" | "userMessageText" | "customMessageText" | 
    "customMessageLabel" | "toolTitle" | "toolOutput" | /* ... */;

export type ThemeBg = "selectedBg" | "userMessageBg" | "customMessageBg" | 
    "toolPendingBg" | "toolSuccessBg" | "toolErrorBg";

export declare class Theme {
    fg(color: ThemeColor, text: string): string;
    bg(color: ThemeBg, text: string): string;
    bold(text: string): string;
    italic(text: string): string;
    // ...
}
```

## Architecture

### Message Flow

```
Extension
    └─→ pi.sendMessage({ customType, content, display, details })
            └─→ AgentSession.sendCustomMessage()
                    ├─→ agent.state.messages.push(message)
                    ├─→ sessionManager.appendCustomMessageEntry()
                    └─→ emit message_start → message_end events
                            └─→ InteractiveMode.addMessageToChat()
                                    └─→ CustomMessageComponent(message, renderer)
 └─→ renderer(message, options, theme)
                                                    └─→ Component (Box/Container)
```

### Custom Type Handling in Session

1. **Registration**: `pi.registerMessageRenderer("my-type", renderer)` stores in extension's `messageRenderers` Map
2. **Lookup**: `extensionRunner.getMessageRenderer(customType)` searches extensions in load order
3. **Rendering**: `CustomMessageComponent` calls renderer if found, falls back to default `[type] content` format
4. **Persistence**: Custom messages are stored via `sessionManager.appendCustomMessageEntry()` for session history
5. **LLM Context**: `convertToLlm()` transforms custom messages to user role for LLM prompts

## Start Here

For implementing custom message rendering in pi-episteme:

1. **Read first**: `examples/extensions/message-renderer.ts` - complete working example
2. **Understand types**: `dist/core/extensions/types.d.ts` lines 771-774 (MessageRenderer) and 837-843 (API)
3. **See dispatch**: `dist/modes/interactive/interactive-mode.js` lines 2497-2505
4. **Implement component**: `dist/modes/interactive/components/custom-message.js` for fallback/default pattern

## Key Constraints

- Renderers are stored per-extension; first matching customType wins
- Custom messages with `display: false` are not rendered visually but still stored
- Default fallback shows `[customType]` label with markdown content
- Renderer can return `undefined` to fall back to default rendering
- Theme colors: `customMessageBg`, `customMessageText`, `customMessageLabel` for consistent styling
