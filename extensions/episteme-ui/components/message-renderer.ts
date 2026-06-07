// ============================================================================
// Message Renderer - Role separation (user vs assistant)
// ============================================================================

import { fg, bg, TOKENS, styled } from "../theme/tokens.js";
import { visibleWidth, truncateToWidth } from "../utils/text.js";

// -----------------------------------------------------------------------------
// Message Types
// -----------------------------------------------------------------------------

type MessageRole = "user" | "assistant" | "system";

// -----------------------------------------------------------------------------
// Render User Message
// -----------------------------------------------------------------------------

export function renderUserMessage(content: string, maxWidth: number): string[] {
  const lines = content.split("\n");
  const result: string[] = [];

  // Background color for user messages
  const bgColor = TOKENS["bg.user"];

  // Left border character
  const border = fg("accent.teal", "▎", false, false);

  for (const line of lines) {
    const truncated = truncateToWidth(line, maxWidth - 2);
    result.push(border + " " + truncated);
  }

  return result;
}

// -----------------------------------------------------------------------------
// Render Assistant Message
// -----------------------------------------------------------------------------

export function renderAssistantMessage(content: string, maxWidth: number): string[] {
  const lines = content.split("\n");

  return lines.map(line => {
    const truncated = truncateToWidth(line, maxWidth);
    return truncated; // No special styling - clean output
  });
}

// -----------------------------------------------------------------------------
// Render System Message
// -----------------------------------------------------------------------------

export function renderSystemMessage(content: string, maxWidth: number): string[] {
  const lines = content.split("\n");

  return lines.map(line => {
    const truncated = truncateToWidth(line, maxWidth);
    return fg("fg.faint", truncated, false, true);
  });
}

// -----------------------------------------------------------------------------
// Prepend left border to each line (for user messages)
// -----------------------------------------------------------------------------

export function prependLeftBorder(lines: string[], maxWidth: number): string[] {
  const borderChar = fg("accent.teal", "▎", false, false);
  const padding = " "; // Space after border

  return lines.map(line => {
    const truncated = truncateToWidth(line, maxWidth - 3);
    return borderChar + padding + truncated;
  });
}

// -----------------------------------------------------------------------------
// Apply background tint to user message
// -----------------------------------------------------------------------------

export function applyUserBackground(lines: string[], maxWidth: number): string[] {
  const bgColor = TOKENS["bg.user"];
  const borderChar = fg("accent.teal", "▎", false, false);

  return lines.map(line => {
    const truncated = truncateToWidth(line, maxWidth - 3);
    return bg(bgColor, borderChar + " " + truncated);
  });
}

// -----------------------------------------------------------------------------
// Format message with role-based styling
// -----------------------------------------------------------------------------

export interface MessageFormatOptions {
  role: MessageRole;
  maxWidth: number;
  showBorder?: boolean;
  showBackground?: boolean;
}

export function formatMessage(content: string, options: MessageFormatOptions): string[] {
  const { role, maxWidth, showBorder = true, showBackground = true } = options;

  // Split content into lines
  const lines = content.split("\n").map(line => truncateToWidth(line, maxWidth - (showBorder ? 3 : 1)));

  switch (role) {
    case "user":
      return formatUserLines(lines, showBorder, showBackground);

    case "assistant":
      return lines; // Clean, no styling

    case "system":
      return lines.map(line => fg("fg.faint", line, false, true));

    default:
      return lines;
  }
}

function formatUserLines(
  lines: string[],
  showBorder: boolean,
  showBackground: boolean
): string[] {
  const borderChar = showBorder ? fg("accent.teal", "▎", false, false) : "";
  const padding = showBorder ? " " : "";
  const bgColor = showBackground ? TOKENS["bg.user"] : undefined;

  if (bgColor) {
    return lines.map(line => bg(bgColor, borderChar + padding + line));
  }

  return lines.map(line => borderChar + padding + line);
}

// -----------------------------------------------------------------------------
// Markdown-aware message rendering
// -----------------------------------------------------------------------------

export function renderMessageWithMarkdown(content: string, maxWidth: number): string[] {
  // Basic markdown handling - detect code blocks, headers, etc.
  const lines = content.split("\n");
  const result: string[] = [];

  let inCodeBlock = false;
  let codeBlockIndent = "";

  for (const line of lines) {
    // Code block detection
    if (line.startsWith("```")) {
      inCodeBlock = !inCodeBlock;
      result.push(fg("fg.faint", truncateToWidth(line, maxWidth)));
      continue;
    }

    if (inCodeBlock) {
      // Inside code block - use fixed-width styling
      result.push(fg("fg.dim", truncateToWidth(line, maxWidth)));
      continue;
    }

    // Headers
    if (line.startsWith("# ")) {
      result.push(fg("accent.teal", truncateToWidth(line, maxWidth), true, false));
      continue;
    }

    if (line.startsWith("## ")) {
      result.push(fg("accent.teal", truncateToWidth(line, maxWidth), true, false));
      continue;
    }

    // List items
    if (line.match(/^[-*]\s/)) {
      const prefix = fg("accent.mauve", line.match(/^[-*]/)?.[0] || "-", false, false);
      const content = line.slice(2);
      result.push(prefix + " " + truncateToWidth(content, maxWidth - 3));
      continue;
    }

    // Numbered lists
    if (line.match(/^\d+\.\s/)) {
      const match = line.match(/^(\d+\.)\s(.*)/);
      if (match) {
        const prefix = fg("accent.mauve", match[1] + " ", false, false);
        result.push(prefix + truncateToWidth(match[2], maxWidth - match[1].length - 2));
        continue;
      }
    }

    // Inline code
    if (line.includes("`")) {
      const parts = line.split("`");
      const formatted = parts.map((part, i) =>
        i % 2 === 1 ? fg("accent.ochre", part, false, false) : truncateToWidth(part, maxWidth)
      );
      result.push(formatted.join(""));
      continue;
    }

    // Regular text
    result.push(truncateToWidth(line, maxWidth));
  }

  return result;
}

// -----------------------------------------------------------------------------
// Context-aware formatting (thought blocks, tool results, etc.)
// -----------------------------------------------------------------------------

export interface MessageContext {
  role: MessageRole;
  isThought?: boolean;
  isToolResult?: boolean;
  isError?: boolean;
}

export function formatContextMessage(content: string, ctx: MessageContext, maxWidth: number): string[] {
  // Handle special message types
  if (ctx.isThought) {
    // Import thought timeline rendering
    const { renderThoughtBlock } = require("./thought-timeline.js");
    return renderThoughtBlock(content, maxWidth);
  }

  if (ctx.isError) {
    return content.split("\n").map(line =>
      fg("fg.error", truncateToWidth(line, maxWidth))
    );
  }

  if (ctx.isToolResult) {
    return content.split("\n").map(line =>
      fg("fg.dim", truncateToWidth(line, maxWidth))
    );
  }

  // Normal role-based rendering
  return formatMessage(content, {
    role: ctx.role,
    maxWidth,
    showBorder: ctx.role === "user",
    showBackground: ctx.role === "user",
  });
}