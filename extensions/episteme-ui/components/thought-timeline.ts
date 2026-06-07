// ============================================================================
// Thought Timeline - Git log style thought block rendering
// ============================================================================

import { fg, TOKENS } from "../theme/tokens.js";
import { visibleWidth, truncateToWidth } from "../utils/text.js";

// -----------------------------------------------------------------------------
// Node Types
// -----------------------------------------------------------------------------

type NodeType = "start" | "continue" | "conclude";

// -----------------------------------------------------------------------------
// Thought Line Interface
// -----------------------------------------------------------------------------

interface ThoughtLine {
  type: NodeType;
  content: string;
}

// -----------------------------------------------------------------------------
// Parse content into thought lines with node types
// -----------------------------------------------------------------------------

export function parseThoughtLines(content: string): ThoughtLine[] {
  const lines = content.split("\n");
  const result: ThoughtLine[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isLast = i === lines.length - 1;

    result.push({
      type: isLast ? "conclude" : i === 0 ? "start" : "continue",
      content: line,
    });
  }

  return result;
}

// -----------------------------------------------------------------------------
// Render a single thought line with timeline prefix
// -----------------------------------------------------------------------------

export function renderThoughtLine(line: ThoughtLine, maxWidth: number): string {
  const prefix = getNodePrefix(line.type);
  const content = truncateToWidth(line.content, maxWidth - 3); // 3 for prefix + space

  // Use dim color + italic for thought text
  const styledContent = fg("fg.dim", content, false, true);

  return prefix + " " + styledContent;
}

// -----------------------------------------------------------------------------
// Get prefix character for node type
// -----------------------------------------------------------------------------

function getNodePrefix(type: NodeType): string {
  switch (type) {
    case "start":
      return fg("fg.dim", "○", true, false);
    case "continue":
      return fg("fg.dim", "│", false, false);
    case "conclude":
      return fg("fg.dim", "└─", false, false);
  }
}

// -----------------------------------------------------------------------------
// Full thought block renderer
// -----------------------------------------------------------------------------

export function renderThoughtBlock(content: string, maxWidth: number): string[] {
  const lines = parseThoughtLines(content);

  // Handle empty content
  if (lines.length === 0) {
    return [renderThoughtLine({ type: "start", content: "" }, maxWidth)];
  }

  return lines.map(line => renderThoughtLine(line, maxWidth));
}

// -----------------------------------------------------------------------------
// Inline thought (single line)
// -----------------------------------------------------------------------------

export function renderInlineThought(content: string, maxWidth: number): string {
  const truncated = truncateToWidth(content, maxWidth - 4); // Space for ○ and space
  return fg("fg.dim", "○", true, false) + " " + fg("fg.dim", truncated, false, true);
}

// -----------------------------------------------------------------------------
// Transition marker (when thought becomes action)
// -----------------------------------------------------------------------------

export function renderTransition(maxWidth: number): string {
  const transition = fg("fg.dim", "└─", false, false) + " " + fg("accent.teal", "→", false, false);
  return truncateToWidth(transition, maxWidth);
}

// -----------------------------------------------------------------------------
// Thought block with nested structure (multi-level)
// -----------------------------------------------------------------------------

export function renderNestedThoughtBlock(
  lines: Array<{ depth: number; content: string }>,
  maxWidth: number
): string[] {
  const indent = "  "; // 2 spaces per depth level

  return lines.map(line => {
    const prefix = getNestedPrefix(line.depth);
    const content = truncateToWidth(line.content, maxWidth - (line.depth * 2 + 4));
    const styledContent = fg("fg.dim", content, false, true);

    return indent.repeat(line.depth) + prefix + " " + styledContent;
  });
}

function getNestedPrefix(depth: number): string {
  const colors = [
    TOKENS["fg.dim"],
    TOKENS["fg.faint"],
    TOKENS["accent.teal"],
  ];

  const color = colors[Math.min(depth, colors.length - 1)];

  if (depth === 0) {
    return fg(color, "○", true, false);
  }

  return fg(color, "│", false, false);
}

// -----------------------------------------------------------------------------
// Message Renderer Registration Helper
// -----------------------------------------------------------------------------

export interface MessageRenderContext {
  role: "user" | "assistant" | "system";
  isThought: boolean;
  content: string;
  maxWidth: number;
}

export function shouldRenderAsThought(ctx: MessageRenderContext): boolean {
  return ctx.isThought || ctx.content.includes("<thought>");
}

export function formatThoughtMessage(ctx: MessageRenderContext): string[] {
  // Strip any thought markers
  let content = ctx.content
    .replace(/<thought>/g, "")
    .replace(/<\/thought>/g, "")
    .trim();

  // Remove leading/trailing whitespace per line
  content = content
    .split("\n")
    .map(line => line.trim())
    .join("\n");

  return renderThoughtBlock(content, ctx.maxWidth);
}