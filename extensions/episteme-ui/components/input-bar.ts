// ============================================================================
// Input Bar - Custom editor with right-aligned metadata pills
// ============================================================================

import { fg, bg, TOKENS, styled } from "../theme/tokens.js";
import { visibleWidth, pad, truncateToWidth } from "../utils/text.js";

// -----------------------------------------------------------------------------
// Pill Types
// -----------------------------------------------------------------------------

export interface Pill {
  label: string;
  value: string;
  color?: string;
}

// -----------------------------------------------------------------------------
// Render a single pill
// -----------------------------------------------------------------------------

function renderPill(pill: Pill, maxWidth: number): string {
  const content = `${pill.label}:${pill.value}`;
  const truncated = truncateToWidth(content, maxWidth - 2);

  const bgColor = pill.color || TOKENS["fg.faint"];
  const textColor = TOKENS["bg.base"];

  // Pills use inverted colors (dark bg, light text)
  return bg(bgColor, fg(textColor, " " + truncated + " ", false, false));
}

// -----------------------------------------------------------------------------
// Render input bar line
// -----------------------------------------------------------------------------

export function renderInputBar(
  prompt: string,
  pills: Pill[],
  terminalWidth: number,
  options?: {
    promptActive?: boolean;
    promptIdle?: boolean;
  }
): string {
  const { promptActive = false, promptIdle = true } = options || {};

  // Calculate available space for input
  const pillsWidth = pills.reduce((sum, pill) => {
    return sum + visibleWidth(pill.label) + visibleWidth(pill.value) + 4; // padding + colons
  }, 0);

  const minPillsWidth = 40; // Minimum space reserved for pills
  const promptSymbol = promptActive ? fg("fg.dim", "❯") : fg("fg.faint", "❯");

  // Build the line
  const left = promptSymbol + " ";

  // Calculate what fits
  const reservedWidth = Math.max(pillsWidth + 10, minPillsWidth);
  const inputWidth = Math.max(20, terminalWidth - reservedWidth);

  const inputSpace = promptIdle ? pad("", inputWidth) : "";

  // Build pills string
  const pillsStr = pills.map(p => renderPill(p, 30)).join(" ");

  // Calculate padding to right-align pills
  const leftWidth = visibleWidth(left);
  const pillsActualWidth = visibleWidth(pillsStr);
  const remainingWidth = terminalWidth - leftWidth - pillsActualWidth;

  const padding = remainingWidth > 0 ? " ".repeat(Math.floor(remainingWidth)) : "";

  return left + inputSpace + padding + pillsStr;
}

// -----------------------------------------------------------------------------
// Update input bar with new values
// -----------------------------------------------------------------------------

export function updateInputBar(
  current: string,
  pills: Pill[],
  newValues: Partial<Record<string, string>>
): string {
  // Update pill values
  const updatedPills = pills.map(pill => ({
    ...pill,
    value: newValues[pill.label] ?? pill.value,
  }));

  // Re-render with same width
  const width = visibleWidth(current);
  return renderInputBar("", updatedPills, width);
}

// -----------------------------------------------------------------------------
// Standard pills for pi
// -----------------------------------------------------------------------------

export interface InputBarState {
  model: string;
  thinking: "LOW" | "MED" | "HIGH";
  contextUsed: number;
  contextMax: number;
}

export function createStandardPills(state: InputBarState): Pill[] {
  const contextStr = formatContextSize(state.contextUsed, state.contextMax);

  return [
    {
      label: "Model",
      value: truncateToWidth(state.model, 15),
      color: TOKENS["accent.teal"],
    },
    {
      label: "Thinking",
      value: state.thinking,
      color: TOKENS["accent.mauve"],
    },
    {
      label: "Context",
      value: contextStr,
      color: TOKENS["fg.dim"],
    },
  ];
}

function formatContextSize(used: number, max: number): string {
  const usedStr = formatTokenCount(used);
  const maxStr = formatTokenCount(max);
  return `${usedStr}/${maxStr}`;
}

function formatTokenCount(count: number): string {
  if (count >= 1000000) {
    return `${Math.round(count / 1000000)}M`;
  }
  if (count >= 1000) {
    return `${Math.round(count / 1000)}k`;
  }
  return String(count);
}

// -----------------------------------------------------------------------------
// Input bar with cursor position
// -----------------------------------------------------------------------------

export interface InputBarRenderOptions {
  text: string;
  cursorPosition: number;
  terminalWidth: number;
  pills: Pill[];
  isThinking: boolean;
}

export function renderInputBarWithCursor(options: InputBarRenderOptions): string[] {
  const { text, cursorPosition, terminalWidth, pills, isThinking } = options;

  const promptSymbol = isThinking ? fg("fg.dim", "❯") : fg("fg.faint", "❯");

  // Build pills string
  const pillsStr = pills.map(p => renderPill(p, 30)).join(" ");

  // Calculate space for prompt and pills
  const promptWidth = 2; // "❯ "
  const pillsWidth = visibleWidth(pillsStr);
  const inputSpace = terminalWidth - promptWidth - pillsWidth - 5;

  // Render text with cursor
  const visibleText = truncateToWidth(text, inputSpace - 1);
  const cursorInView = Math.min(cursorPosition, visibleWidth(visibleText));

  // Build segments
  const beforeCursor = visibleText.slice(0, cursorInView);
  const cursorChar = fg("accent.teal", "█", true, false);
  const afterCursor = visibleText.slice(cursorInView);

  // Calculate padding
  const contentWidth = visibleWidth(beforeCursor) + 1 + visibleWidth(afterCursor);
  const padding = " ".repeat(Math.max(0, inputSpace - contentWidth - 1));

  const leftPart = promptSymbol + " " + beforeCursor + cursorChar + afterCursor + padding;
  const remainingWidth = terminalWidth - visibleWidth(leftPart);

  const rightPadding = remainingWidth > 0 ? " ".repeat(remainingWidth) : "";

  return [leftPart + rightPadding + pillsStr];
}

// -----------------------------------------------------------------------------
// Compact input bar (single line)
// -----------------------------------------------------------------------------

export function renderCompactInputBar(
  terminalWidth: number,
  pills: Pill[]
): string {
  // Just show pills with minimal prompt
  const promptSymbol = fg("fg.faint", "❯");

  const pillsStr = pills.map(p => renderPill(p, 25)).join(" ");
  const pillsWidth = visibleWidth(pillsStr);

  const promptSpace = "❯ ".length;
  const padding = " ".repeat(Math.max(0, terminalWidth - promptSpace - pillsWidth - 2));

  return promptSymbol + padding + pillsStr;
}

// -----------------------------------------------------------------------------
// API for setting the editor component
// -----------------------------------------------------------------------------

export interface EditorComponentFactory {
  (tui: any, theme: any, footerData: any): {
    render: (width: number) => string[];
    invalidate: () => void;
    dispose: () => void;
  };
}

export function createInputBarComponent(
  state: InputBarState,
  terminalWidth: number
): {
  render: (width: number) => string[];
  invalidate: () => void;
} {
  let currentState = state;
  let cachedWidth: number | undefined;
  let cachedLine: string | undefined;

  return {
    render(width: number): string[] {
      const effectiveWidth = width || terminalWidth;

      if (cachedWidth === effectiveWidth && cachedLine) {
        return [cachedLine];
      }

      const pills = createStandardPills(currentState);
      const line = renderInputBar("", pills, effectiveWidth, {
        promptActive: currentState.contextUsed > 0,
        promptIdle: true,
      });

      cachedWidth = effectiveWidth;
      cachedLine = line;

      return [line];
    },

    invalidate(): void {
      cachedWidth = undefined;
      cachedLine = undefined;
    },
  };
}