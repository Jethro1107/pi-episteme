// ============================================================================
// Tool Microcard - Compact single-line tool display
// ============================================================================

import { fg, bg, TOKENS, styled } from "../theme/tokens.js";
import { visibleWidth, truncatePath, truncateToWidth } from "../utils/text.js";

// -----------------------------------------------------------------------------
// Tool Types
// -----------------------------------------------------------------------------

type ToolType = "read" | "write" | "edit" | "bash" | "ls" | "other";

// -----------------------------------------------------------------------------
// Tool Icon Mapping
// -----------------------------------------------------------------------------

const TOOL_ICONS: Record<ToolType, string> = {
  read: "📖",
  write: "✏️",
  edit: "✏️",
  bash: "⚡",
  ls: "📁",
  other: "🔧",
};

// -----------------------------------------------------------------------------
// Tool Color Mapping
// -----------------------------------------------------------------------------

const TOOL_COLORS: Record<ToolType, string> = {
  read: TOKENS["tool.read"],    // Sage
  write: TOKENS["tool.write"],   // Mauve
  edit: TOKENS["tool.write"],   // Mauve
  bash: TOKENS["tool.bash"],    // Ochre
  ls: TOKENS["tool.read"],      // Sage
  other: TOKENS["fg.dim"],      // Dim
};

// -----------------------------------------------------------------------------
// Parse tool type from name
// -----------------------------------------------------------------------------

export function parseToolType(toolName: string): ToolType {
  const name = toolName.toLowerCase();

  if (name.includes("read") || name.includes("grep") || name.includes("find")) {
    return "read";
  }
  if (name.includes("write") || name.includes("create")) {
    return "write";
  }
  if (name.includes("edit") || name.includes("patch")) {
    return "edit";
  }
  if (name.includes("bash") || name.includes("shell") || name.includes("exec")) {
    return "bash";
  }
  if (name.includes("ls") || name.includes("dir") || name.includes("list")) {
    return "ls";
  }

  return "other";
}

// -----------------------------------------------------------------------------
// Tool Call Microcard
// -----------------------------------------------------------------------------

export interface ToolCallData {
  toolName: string;
  target?: string;
  args?: Record<string, unknown>;
}

export function renderToolCall(data: ToolCallData, maxWidth: number): string {
  const toolType = parseToolType(data.toolName);
  const icon = TOOL_ICONS[toolType];
  const color = TOOL_COLORS[toolType];

  // Icon
  const iconStr = fg(color, icon);

  // Tool name (truncated)
  const nameStr = fg(color, truncateToWidth(data.toolName, 12, ""), true, false);

  // Target (path or description)
  let targetStr = "";
  if (data.target) {
    const truncated = truncatePath(data.target, 40);
    targetStr = " " + fg("fg.dim", truncateToWidth(truncated, 40));
  }

  // Arguments summary (if any)
  let argsStr = "";
  if (data.args) {
    const argSummary = summarizeArgs(data.args);
    if (argSummary) {
      argsStr = " " + fg("fg.faint", argSummary);
    }
  }

  // Build the line
  const parts = [iconStr, nameStr, targetStr, argsStr].filter(Boolean);
  const full = parts.join(" ");

  return truncateToWidth(full, maxWidth);
}

// -----------------------------------------------------------------------------
// Tool Result Microcard
// -----------------------------------------------------------------------------

export interface ToolResultData {
  toolName: string;
  success: boolean;
  lines?: number;
  time?: number;
  error?: string;
}

export function renderToolResult(data: ToolResultData, maxWidth: number): string {
  const toolType = parseToolType(data.toolName);
  const icon = data.success ? "✓" : "✗";
  const color = data.success ? "fg.success" : "fg.error";

  // Status icon
  const iconStr = fg(color, icon);

  // Tool name
  const nameStr = fg("fg.dim", truncateToWidth(data.toolName, 12, ""), false, false);

  // Meta info
  const metaParts: string[] = [];

  if (data.lines !== undefined) {
    metaParts.push(fg("fg.faint", `${data.lines} lines`));
  }

  if (data.time !== undefined) {
    const timeStr = data.time >= 1000 ? `${(data.time / 1000).toFixed(1)}s` : `${data.time}ms`;
    metaParts.push(fg("fg.faint", timeStr));
  }

  if (data.error) {
    metaParts.push(fg("fg.error", truncateToWidth(data.error, 20)));
  }

  // Build line
  const parts = [iconStr, nameStr, ...metaParts].filter(Boolean);
  const full = parts.join(" ");

  return truncateToWidth(full, maxWidth);
}

// -----------------------------------------------------------------------------
// Compact tool microcard (icon + name + target)
// -----------------------------------------------------------------------------

export function renderCompactMicrocard(data: ToolCallData, maxWidth: number): string {
  const toolType = parseToolType(data.toolName);
  const icon = TOOL_ICONS[toolType];
  const color = TOOL_COLORS[toolType];

  const iconStr = fg(color, icon);
  const nameStr = fg(color, truncateToWidth(data.toolName, 10, ""), true, false);

  let targetStr = "";
  if (data.target) {
    targetStr = " " + fg("fg.faint", truncatePath(data.target, 35));
  }

  const full = iconStr + " " + nameStr + targetStr;

  return truncateToWidth(full, maxWidth);
}

// -----------------------------------------------------------------------------
// Tool microcard with progress (for long-running tools)
// -----------------------------------------------------------------------------

export interface ToolProgressData {
  toolName: string;
  progress: number; // 0-100
  currentItem?: string;
}

export function renderToolProgress(data: ToolProgressData, maxWidth: number): string {
  const toolType = parseToolType(data.toolName);
  const icon = TOOL_ICONS[toolType];
  const color = TOOL_COLORS[toolType];

  const iconStr = fg(color, icon);
  const nameStr = fg(color, truncateToWidth(data.toolName, 12, ""), true, false);

  // Progress bar
  const barWidth = 10;
  const filledWidth = Math.round((data.progress / 100) * barWidth);
  const emptyWidth = barWidth - filledWidth;

  const progressBar =
    fg("success", "█".repeat(filledWidth)) +
    fg("fg.faint", "░".repeat(emptyWidth));

  // Current item (if any)
  let itemStr = "";
  if (data.currentItem) {
    itemStr = " " + fg("fg.dim", truncateToWidth(data.currentItem, 25));
  }

  const full = `${iconStr} ${nameStr} [${progressBar}]${itemStr}`;

  return truncateToWidth(full, maxWidth);
}

// -----------------------------------------------------------------------------
// Helper: Summarize arguments
// -----------------------------------------------------------------------------

function summarizeArgs(args: Record<string, unknown>): string {
  const summary: string[] = [];

  for (const [key, value] of Object.entries(args)) {
    if (key === "path" || key === "file" || key === "target") continue; // Handled separately

    if (typeof value === "string") {
      summary.push(truncateToWidth(value, 15));
    } else if (typeof value === "number") {
      summary.push(String(value));
    } else if (Array.isArray(value)) {
      summary.push(`[${value.length}]`);
    } else if (typeof value === "object") {
      summary.push(`{${Object.keys(value).length}}`);
    }
  }

  return summary.slice(0, 3).join(" ");
}

// -----------------------------------------------------------------------------
// Tool Renderer Registration Helper
// -----------------------------------------------------------------------------

export interface ToolRendererContext {
  toolName: string;
  args: Record<string, unknown>;
  isExpanded: boolean;
  isPartial: boolean;
}

export function shouldUseMicrocard(ctx: ToolRendererContext): boolean {
  // Use microcard for compact view, full for expanded
  return !ctx.isExpanded && !ctx.isPartial;
}

export function formatToolCall(ctx: ToolRendererContext, maxWidth: number): string {
  if (ctx.isPartial) {
    // Partial execution - show animated indicator
    const toolType = parseToolType(ctx.toolName);
    const icon = TOOL_ICONS[toolType];
    const color = TOOL_COLORS[toolType];

    return fg(color, icon) + " " + fg(color, ctx.toolName, true, false) + " " + fg("fg.dim", "...");
  }

  return renderToolCall(
    {
      toolName: ctx.toolName,
      target: ctx.args.path as string || ctx.args.file as string || ctx.args.command as string,
      args: ctx.args,
    },
    maxWidth
  );
}

export function formatToolResult(ctx: ToolRendererContext, result: unknown, maxWidth: number): string {
  const success = !result || typeof result !== "object" || Object.keys(result).length > 0;
  const lines = result && typeof result === "object" && "lines" in result
    ? (result as any).lines
    : undefined;
  const time = result && typeof result === "object" && "duration" in result
    ? (result as any).duration
    : undefined;

  return renderToolResult(
    {
      toolName: ctx.toolName,
      success,
      lines,
      time,
    },
    maxWidth
  );
}

// -----------------------------------------------------------------------------
// Standard tool renderers
// -----------------------------------------------------------------------------

export function createToolRenderers() {
  return {
    read: (args: any, maxWidth: number) => {
      return renderToolCall({ toolName: "Read", target: args.path, args }, maxWidth);
    },

    write: (args: any, maxWidth: number) => {
      return renderToolCall({ toolName: "Write", target: args.path, args }, maxWidth);
    },

    edit: (args: any, maxWidth: number) => {
      return renderToolCall({ toolName: "Edit", target: args.path, args }, maxWidth);
    },

    bash: (args: any, maxWidth: number) => {
      return renderToolCall({ toolName: "Bash", target: args.command, args }, maxWidth);
    },

    ls: (args: any, maxWidth: number) => {
      return renderToolCall({ toolName: "List", target: args.path, args }, maxWidth);
    },
  };
}