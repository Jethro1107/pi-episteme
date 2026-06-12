// ============================================================================
// Tool Renderers Module - Sleek Knowledge Worker Design
// Single-line components with state-based badge coloring
// ============================================================================
import type {
  ExtensionAPI,
  BashToolDetails,
  EditToolDetails,
  ReadToolDetails,
  Theme,
} from "@earendil-works/pi-coding-agent";
import {
  createReadTool,
  createEditTool,
  createWriteTool,
  createBashTool,
  createGrepTool,
  createFindTool,
  createLsTool,
} from "@earendil-works/pi-coding-agent";
import { Text, type Component } from "@earendil-works/pi-tui";
import { visibleWidth, truncateToWidth } from "@earendil-works/pi-tui";

// ============================================================================
// Constants
// ============================================================================
const MAX_PATH_LENGTH = 60;
const EXPANDED_PREVIEW_LINES = 10;

// ============================================================================
// Helpers
// ============================================================================

/**
 * Empty component that renders 0 lines.
 * Used in renderCall to prevent stacking with renderResult.
 */
class EmptyComponent implements Component {
  render(_width: number): string[] {
    return [];
  }
  invalidate(): void {}
}

/**
 * Truncate path to maximum display width
 */
function truncatePath(path: string, maxLen = MAX_PATH_LENGTH): string {
  if (visibleWidth(path) <= maxLen) return path;
  return truncateToWidth(path, maxLen - 3) + "...";
}

/**
 * Build sleek single-line tool display.
 * Layout: [badge] target · meta
 */
function renderSleekLine(
  toolName: string,
  target: string,
  meta: string,
  theme: Theme,
  state: "pending" | "success" | "error" = "pending"
): string {
  // 1. Badge: Clean, pill-shaped badge using theme backgrounds
  let bg: string;
  let fg: string;
  
  if (state === "pending") {
    bg = "toolPendingBg";
    fg = "accent"; // Uses accent color for "working" feel
  } else if (state === "success") {
    bg = "toolSuccessBg";
    fg = "success"; // Green/Success color
  } else {
    bg = "toolErrorBg";
    fg = "error"; // Red/Error color
  }
  
  // Padding inside badge for "pill" look, uppercase for sleekness
  const badge = theme.bg(bg, theme.fg(fg, ` ${toolName.toUpperCase()} `));
  
  // 2. Target: Main content (path, command, pattern)
  const targetText = theme.fg("text", target);
  
  // 3. Meta: Secondary information (dimmed to reduce visual noise)
  const metaText = meta ? theme.fg("dim", ` · ${meta}`) : "";
  
  return `${badge} ${targetText}${metaText}`;
}

/**
 * Append expanded content with clean indentation.
 */
function expandLines(
  lines: string[],
  maxLines: number,
  theme: Theme,
  themeColor: "dim" | "muted" | "text" = "dim"
): string {
  if (lines.length === 0) return "";
  
  const preview = lines.slice(0, maxLines);
  let out = "";
  for (const line of preview) {
    // Indent slightly for hierarchy
    out += `\n  ${theme.fg(themeColor, line)}`;
  }
  if (lines.length > maxLines) {
    out += `\n  ${theme.fg("muted", `... and ${lines.length - maxLines} more lines`)}`;
  }
  return out;
}

// ============================================================================
// Tool Renderer Registration
// ============================================================================
export function registerToolRenderers(pi: ExtensionAPI): void {
  const cwd = process.cwd();

  // -------------------------------------------------------------------------
  // READ Tool
  // -------------------------------------------------------------------------
  const originalRead = createReadTool(cwd);
  pi.registerTool({
    name: "read",
    label: "read",
    description: originalRead.description,
    parameters: originalRead.parameters,
    async execute(toolCallId, params, signal, onUpdate) {
      return originalRead.execute(toolCallId, params, signal, onUpdate);
    },
    renderShell: "self",
    renderCall(_args, _theme, _context) {
      // Return 0 lines to prevent stacking!
      return new EmptyComponent();
    },
    renderResult(result, { expanded, isPartial }, theme, context) {
      // Handle pending/working state - THIS IS WHERE PENDING SHOWS
      if (isPartial) {
        return new Text(renderSleekLine("read", context.args.path, "loading...", theme, "pending"), 0, 0);
      }
      
      // Handle final state
      const content = result.content[0];
      if (content?.type === "image") {
        return new Text(renderSleekLine("read", context.args.path, "image", theme, "success"), 0, 0);
      }
      if (content?.type !== "text") {
        return new Text(renderSleekLine("read", context.args.path, "empty", theme, "error"), 0, 0);
      }
      
      const allLines = content.text.split("\n");
      const lineCount = allLines.length;
      const meta = `${lineCount} lines`;
      
      let text = renderSleekLine("read", context.args.path, meta, theme, "success");
      
      if (expanded) {
        text += expandLines(allLines, EXPANDED_PREVIEW_LINES, theme);
      }
      
      return new Text(text, 0, 0);
    },
  });

  // -------------------------------------------------------------------------
  // EDIT Tool
  // -------------------------------------------------------------------------
  const originalEdit = createEditTool(cwd);
  pi.registerTool({
    name: "edit",
    label: "edit",
    description: originalEdit.description,
    parameters: originalEdit.parameters,
    async execute(toolCallId, params, signal, onUpdate) {
      return originalEdit.execute(toolCallId, params, signal, onUpdate);
    },
    renderShell: "self",
    renderCall(_args, _theme, _context) {
      return new EmptyComponent();
    },
    renderResult(result, { expanded, isPartial }, theme, context) {
      if (isPartial) {
        return new Text(renderSleekLine("edit", context.args.path, "applying...", theme, "pending"), 0, 0);
      }
      
      const details = result.details as EditToolDetails | undefined;
      const content = result.content[0];
      
      if (content?.type === "text" && content.text.toLowerCase().includes("error")) {
        const errorMsg = content.text.split("\n")[0].substring(0, 50);
        return new Text(renderSleekLine("edit", context.args.path, errorMsg, theme, "error"), 0, 0);
      }
      
      if (!details?.diff) {
        return new Text(renderSleekLine("edit", context.args.path, "no changes", theme, "success"), 0, 0);
      }
      
      const diffLines = details.diff.split("\n");
      let additions = 0, removals = 0;
      for (const line of diffLines) {
        if (line.startsWith("+") && !line.startsWith("+++")) additions++;
        if (line.startsWith("-") && !line.startsWith("---")) removals++;
      }
      
      const meta = `+${additions} -${removals}`;
      let text = renderSleekLine("edit", context.args.path, meta, theme, "success");
      
      if (expanded) {
        const maxDiffLines = 20;
        let diffPreview = "";
        for (const line of diffLines.slice(0, maxDiffLines)) {
          if (line.startsWith("+") && !line.startsWith("+++")) {
            diffPreview += `\n  ${theme.fg("success", line)}`;
          } else if (line.startsWith("-") && !line.startsWith("---")) {
            diffPreview += `\n  ${theme.fg("error", line)}`;
          } else {
            diffPreview += `\n  ${theme.fg("dim", line)}`;
          }
        }
        if (diffLines.length > maxDiffLines) {
          diffPreview += `\n  ${theme.fg("muted", `... ${diffLines.length - maxDiffLines} more lines`)}`;
        }
        text += diffPreview;
      }
      
      return new Text(text, 0, 0);
    },
  });

  // -------------------------------------------------------------------------
  // WRITE Tool
  // -------------------------------------------------------------------------
  const originalWrite = createWriteTool(cwd);
  pi.registerTool({
    name: "write",
    label: "write",
    description: originalWrite.description,
    parameters: originalWrite.parameters,
    async execute(toolCallId, params, signal, onUpdate) {
      return originalWrite.execute(toolCallId, params, signal, onUpdate);
    },
    renderShell: "self",
    renderCall(_args, _theme, _context) {
      return new EmptyComponent();
    },
    renderResult(result, { expanded, isPartial }, theme, context) {
      if (isPartial) {
        return new Text(renderSleekLine("write", context.args.path, "saving...", theme, "pending"), 0, 0);
      }
      
      const content = result.content[0];
      if (content?.type === "text" && content.text.toLowerCase().includes("error")) {
        return new Text(renderSleekLine("write", context.args.path, "failed", theme, "error"), 0, 0);
      }
      
      const lineCount = context.args.content.split("\n").length;
      let text = renderSleekLine("write", context.args.path, `${lineCount} lines`, theme, "success");
      
      if (expanded && context.args.content) {
        const allLines = context.args.content.split("\n");
        text += expandLines(allLines, EXPANDED_PREVIEW_LINES, theme);
      }
      
      return new Text(text, 0, 0);
    },
  });

  // -------------------------------------------------------------------------
  // BASH Tool
  // -------------------------------------------------------------------------
  const originalBash = createBashTool(cwd);
  pi.registerTool({
    name: "bash",
    label: "bash",
    description: originalBash.description,
    parameters: originalBash.parameters,
    async execute(toolCallId, params, signal, onUpdate) {
      return originalBash.execute(toolCallId, params, signal, onUpdate);
    },
    renderShell: "self",
    renderCall(_args, _theme, _context) {
      return new EmptyComponent();
    },
    renderResult(result, { expanded, isPartial }, theme, context) {
      const cmd = context.args.command.length > 50 ? `${context.args.command.slice(0, 47)}...` : context.args.command;
      
      if (isPartial) {
        return new Text(renderSleekLine("bash", cmd, "running...", theme, "pending"), 0, 0);
      }
      
      const content = result.content[0];
      const output = content?.type === "text" ? content.text : "";
      
      const exitMatch = output.match(/exit code: (\d+)/);
      const exitCode = exitMatch ? parseInt(exitMatch[1], 10) : null;
      
      const state = (exitCode !== null && exitCode !== 0) ? "error" : "success";
      const meta = (exitCode !== null && exitCode !== 0) ? `exit ${exitCode}` : "done";
      
      let text = renderSleekLine("bash", cmd, meta, theme, state);
      
      if (expanded) {
        const allLines = output.split("\n").filter(l => l.trim());
        text += expandLines(allLines, 15, theme);
      }
      
      return new Text(text, 0, 0);
    },
  });

  // -------------------------------------------------------------------------
  // GREP Tool
  // -------------------------------------------------------------------------
  const originalGrep = createGrepTool(cwd);
  pi.registerTool({
    name: "grep",
    label: "grep",
    description: originalGrep.description,
    parameters: originalGrep.parameters,
    async execute(toolCallId, params, signal, onUpdate) {
      return originalGrep.execute(toolCallId, params, signal, onUpdate);
    },
    renderShell: "self",
    renderCall(_args, _theme, _context) {
      return new EmptyComponent();
    },
    renderResult(result, { expanded, isPartial }, theme, context) {
      const pattern = context.args.pattern.length > 30 ? `${context.args.pattern.slice(0, 27)}...` : context.args.pattern;
      const target = context.args.path || ".";
      
      if (isPartial) {
        return new Text(renderSleekLine("grep", `"${pattern}"`, "searching...", theme, "pending"), 0, 0);
      }
      
      const content = result.content[0];
      const output = content?.type === "text" ? content.text : "";
      
      const matchCount = output ? (output.match(/\n/g) || []).length + 1 : 0;
      const meta = `${matchCount} matches`;
      
      let text = renderSleekLine("grep", `"${pattern}"`, meta, theme, "success");
      
      if (expanded) {
        const allLines = output.split("\n").filter((l) => l.trim());
        text += expandLines(allLines, EXPANDED_PREVIEW_LINES, theme);
      }
      
      return new Text(text, 0, 0);
    },
  });

  // -------------------------------------------------------------------------
  // FIND Tool
  // -------------------------------------------------------------------------
  const originalFind = createFindTool(cwd);
  pi.registerTool({
    name: "find",
    label: "find",
    description: originalFind.description,
    parameters: originalFind.parameters,
    async execute(toolCallId, params, signal, onUpdate) {
      return originalFind.execute(toolCallId, params, signal, onUpdate);
    },
    renderShell: "self",
    renderCall(_args, _theme, _context) {
      return new EmptyComponent();
    },
    renderResult(result, { expanded, isPartial }, theme, context) {
      if (isPartial) {
        return new Text(renderSleekLine("find", context.args.path || ".", "scanning...", theme, "pending"), 0, 0);
      }
      
      const content = result.content[0];
      const output = content?.type === "text" ? content.text : "";
      const fileCount = output ? (output.match(/\n/g) || []).length + 1 : 0;
      
      let text = renderSleekLine("find", context.args.path || ".", `${fileCount} files`, theme, "success");
      
      if (expanded) {
        const allLines = output.split("\n").filter((l) => l.trim());
        text += expandLines(allLines, EXPANDED_PREVIEW_LINES, theme);
      }
      
      return new Text(text, 0, 0);
    },
  });

  // -------------------------------------------------------------------------
  // LS Tool
  // -------------------------------------------------------------------------
  const originalLs = createLsTool(cwd);
  pi.registerTool({
    name: "ls",
    label: "ls",
    description: originalLs.description,
    parameters: originalLs.parameters,
    async execute(toolCallId, params, signal, onUpdate) {
      return originalLs.execute(toolCallId, params, signal, onUpdate);
    },
    renderShell: "self",
    renderCall(_args, _theme, _context) {
      return new EmptyComponent();
    },
    renderResult(result, { expanded, isPartial }, theme, context) {
      if (isPartial) {
        return new Text(renderSleekLine("ls", context.args.path || ".", "listing...", theme, "pending"), 0, 0);
      }
      
      const content = result.content[0];
      const output = content?.type === "text" ? content.text : "";
      const itemCount = output ? (output.match(/\n/g) || []).length + 1 : 0;
      
      let text = renderSleekLine("ls", context.args.path || ".", `${itemCount} items`, theme, "success");
      
      if (expanded) {
        const allLines = output.split("\n").filter((l) => l.trim());
        text += expandLines(allLines, EXPANDED_PREVIEW_LINES, theme);
      }
      
      return new Text(text, 0, 0);
    },
  });
}