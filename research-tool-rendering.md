# Tool Rendering System Research in pi-coding-agent

## Files Retrieved

1. **`dist/modes/interactive/components/tool-execution.d.ts`** (lines 1-53) - Main tool execution component interface
2. **`dist/modes/interactive/components/tool-execution.js`** (lines 1-210) - Tool execution component implementation
3. **`dist/core/extensions/types.d.ts`** (lines 230-330) - ToolDefinition, ToolRenderContext, ToolRenderResultOptions interfaces
4. **`dist/core/extensions/wrapper.d.ts`** (lines 1-22) - wrapRegisteredTool/wrapRegisteredTools signatures
5. **`dist/core/extensions/wrapper.js`** (lines 1-22) - wrapRegisteredTool/wrapRegisteredTools implementation
6. **`dist/core/tools/tool-definition-wrapper.d.ts`** (lines 1-18) - wrapToolDefinition/wrapToolDefinitions

## Key Interfaces

### ToolRenderContext
```typescript
interface ToolRenderContext<TState = any, TArgs = any> {
  args: TArgs;                      // Current tool call arguments
  toolCallId: string;               // Unique id for this tool execution
  invalidate: () => void;           // Request redraw
  lastComponent: Component | undefined; // Previously returned component
  state: TState;                    // Shared renderer state for this tool row
  cwd: string;                      // Working directory
  executionStarted: boolean;        // Whether tool has started
  argsComplete: boolean;            // Whether args are complete
  isPartial: boolean;               // Whether result is streaming
  expanded: boolean;                // Whether result is expanded
  showImages: boolean;              // Whether images are shown
  isError: boolean;                 // Whether current result is error
}
```

### ToolRenderResultOptions
```typescript
interface ToolRenderResultOptions {
  expanded: boolean;    // Whether result view is expanded
  isPartial: boolean;   // Whether result is streaming/partial
}
```

### ToolDefinition (render portion)
```typescript
interface ToolDefinition<TParams extends TSchema = TSchema, TDetails = unknown, TState = any> {
  name: string;
  // ...
  
  /** Controls shell rendering: "default" (boxed) or "self" (custom) */
  renderShell?: "default" | "self";
  
  /** Custom rendering for tool call display */
  renderCall?: (
    args: Static<TParams>, 
    theme: Theme, 
    context: ToolRenderContext<TState, Static<TParams>>
  ) => Component;
  
  /** Custom rendering for tool result display */
  renderResult?: (
    result: AgentToolResult<TDetails>, 
    options: ToolRenderResultOptions, 
    theme: Theme, 
    context: ToolRenderContext<TState, Static<TParams>>
  ) => Component;
  
  // ... execute, parameters, etc.
}
```

## Tool Execution Component Architecture

### Renderer Resolution (from `tool-execution.js` lines 57-85)

```typescript
getCallRenderer() {
  if (!this.builtInToolDefinition) {
    return this.toolDefinition?.renderCall;
  }
  if (!this.toolDefinition) {
    return this.builtInToolDefinition.renderCall;
  }
  // Custom renderer takes precedence, falls back to built-in
  return this.toolDefinition.renderCall ?? this.builtInToolDefinition.renderCall;
}

getResultRenderer() {
  // Same pattern - custom renderer with built-in fallback
  if (!this.builtInToolDefinition) {
    return this.toolDefinition?.renderResult;
  }
  if (!this.toolDefinition) {
    return this.builtInToolDefinition.renderResult;
  }
  return this.toolDefinition.renderResult ?? this.builtInToolDefinition.renderResult;
}

getRenderShell() {
  // Same precedence: custom > built-in > "default"
  if (!this.builtInToolDefinition) {
    return this.toolDefinition?.renderShell ?? "default";
  }
  if (!this.toolDefinition) {
    return this.builtInToolDefinition.renderShell ?? "default";
  }
  return this.toolDefinition.renderShell ?? this.builtInToolDefinition.renderShell ?? "default";
}
```

**Key insight**: If you override a built-in tool but omit `renderCall` or `renderResult`, the built-in renderer is used automatically!

### Render Context Construction (lines 87-103)

```typescript
getRenderContext(lastComponent) {
  return {
    args: this.args,
    toolCallId: this.toolCallId,
    invalidate: () => {
      this.invalidate();
      this.ui.requestRender();
    },
    lastComponent,
    state: this.rendererState,
    cwd: this.cwd,
    executionStarted: this.executionStarted,
    argsComplete: this.argsComplete,
    isPartial: this.isPartial,
    expanded: this.expanded,
    showImages: this.showImages,
    isError: this.result?.isError ?? false,
  };
}
```

### Update Display Flow (lines 180-235)

The `updateDisplay()` method:
1. Determines background color based on `isPartial`, `isError`, or success
2. Gets the appropriate render shell ("self" or "default")
3. Calls `renderCall(args, theme, context)` if defined
4. If result exists, calls `renderResult(result, options, theme, context)`
5. Falls back to simple text display if no renderer defined

## wrapRegisteredTool / wrapRegisteredTools

These are for internal use by `AgentSession`:

```typescript
// wrapper.ts
export function wrapRegisteredTool(registeredTool: RegisteredTool, runner: ExtensionRunner): AgentTool {
  return wrapToolDefinition(registeredTool.definition, () => runner.createContext());
}

export function wrapRegisteredTools(registeredTools: RegisteredTool[], runner: ExtensionRunner): AgentTool[] {
  return wrapToolDefinitions(
    registeredTools.map((registeredTool) => registeredTool.definition),
    () => runner.createContext()
  );
}
```

These adapt `ToolDefinition` (extension format) to `AgentTool` (core runtime format) with context factory.

## How to Customize Tool Rendering Without Re-registering

### Pattern 1: Override Built-in Tool with Custom Rendering

Register with same name, delegate execution, add custom renderers:

```typescript
import { createReadTool } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";

const originalRead = createReadTool(process.cwd());

pi.registerTool({
  name: "read",  // Same name = override built-in
  label: "read",
  description: originalRead.description,
  parameters: originalRead.parameters,
  
  async execute(toolCallId, params, signal, onUpdate, ctx) {
    return originalRead.execute(toolCallId, params, signal, onUpdate);
  },
  
  renderCall(args, theme, _context) {
    let text = theme.fg("toolTitle", theme.bold("read "));
    text += theme.fg("accent", args.path);
    return new Text(text, 0, 0);
  },
  
  renderResult(result, { expanded, isPartial }, theme, _context) {
    if (isPartial) return new Text(theme.fg("warning", "Reading..."), 0, 0);
    
    const details = result.details;
    // Custom result rendering...
    return new Text(text, 0, 0);
  },
});
```

### Pattern 2: Override with Built-in Renderer Inheritance

Omit renderers to automatically inherit built-in rendering:

```typescript
pi.registerTool({
  name: "read",  // Same name = override built-in
  label: "read (audited)",
  description: "Read with access logging",
  parameters: readSchema,
  
  async execute(toolCallId, params, signal, onUpdate, ctx) {
    // Custom execute logic
    await logAccess(params.path);
    // Delegate to built-in or implement custom
    return originalRead.execute(toolCallId, params, signal, onUpdate);
  },
  
  // NO renderCall/renderResult = uses built-in renderer automatically!
  // Includes syntax highlighting, line numbers, truncation warnings, etc.
});
```

### Pattern 3: renderShell: "self" for Complete Control

When you need to render your own framing/background:

```typescript
pi.registerTool({
  name: "edit",
  // ...
  renderShell: "self",  // Tool renders its own outer shell
  
  async execute() { /* ... */ },
  
  renderCall(args, theme, context) {
    // Return component - this becomes the entire tool row
    return new Box(1, 1, (text) => theme.bg("toolSuccessBg", text), [
      new Text(theme.fg("toolTitle", "edit ") + theme.fg("accent", args.path), 0, 0)
    ]);
  },
  
  renderResult(result, options, theme, context) {
    // Return component - shown below renderCall (or replaces if shell="self")
    return new DiffView(result, theme);
  },
});
```

## Start Here

For implementing custom tool rendering:

1. **Start with `docs/extensions.md`** (lines 1996-2114) - Contains detailed rendering guide
2. **Study `examples/extensions/built-in-tool-renderer.ts`** - Full example of custom rendering for built-in tools
3. **Study `examples/extensions/minimal-mode.ts`** - Shows override pattern with expand/collapse
4. **Study `examples/extensions/todo.ts`** - Stateful tool with `context.state` usage

## API Signatures Summary

### renderCall
```typescript
renderCall(
  args: TParams,           // Tool arguments (typed)
  theme: Theme,           // Theme object for styling
  context: ToolRenderContext<TState, TParams>
): Component              // Must return a Component (Text, Box, etc.)
```

### renderResult
```typescript
renderResult(
  result: AgentToolResult<TDetails>,  // Tool execution result
  options: { expanded: boolean, isPartial: boolean },
  theme: Theme,                        // Theme object for styling
  context: ToolRenderContext<TState, TParams>
): Component                          // Must return a Component
```

## Key Behaviors

1. **Built-in renderer inheritance**: If you override a built-in tool but omit `renderCall`, the built-in `renderCall` is used. Same for `renderResult`.

2. **`renderShell: "self"`**: Used when the tool must control its own outer shell/background instead of the default Box.

3. **Component reuse**: Use `context.lastComponent` to update existing components instead of creating new ones on each render.

4. **State sharing**: Use `context.state` for cross-slot (call↔result) shared state.

5. **Invalidation**: Call `context.invalidate()` to request a redraw of just this tool row.

6. **`isPartial`**: Indicates streaming/partial results - show "Processing..." state.

7. **`expanded`**: Indicates user toggled to show full output.