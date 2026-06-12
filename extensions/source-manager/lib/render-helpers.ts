// ============================================================================
// Render Helpers - Shared utilities for pi-tui compliant UI components
// ============================================================================

import { visibleWidth, truncateToWidth } from "@earendil-works/pi-tui";
import type { Theme } from "@earendil-works/pi-coding-agent";

// -----------------------------------------------------------------------------
// Padding
// -----------------------------------------------------------------------------

export function pad(s: string, len: number): string {
  const vis = visibleWidth(s);
  return s + " ".repeat(Math.max(0, len - vis));
}

export function padLeft(s: string, len: number): string {
  const vis = visibleWidth(s);
  return " ".repeat(Math.max(0, len - vis)) + s;
}

// -----------------------------------------------------------------------------
// Box Drawing Constants
// -----------------------------------------------------------------------------

export const BOX = {
  tl: '\u250C', // ╭
  tr: '\u2510', // ╮
  bl: '\u2514', // ╰
  br: '\u2518', // ╯
  h: '\u2500', // ─
  v: '\u2502', // │
  mt: '\u252C', // ┬
  mb: '\u2534', // ┴
  vr: '\u251C', // ├
  vl: '\u2524', // ┤
  cross: '\u253C', // ┼
} as const;

// -----------------------------------------------------------------------------
// Standard Row (content line between borders)
// -----------------------------------------------------------------------------

export function row(content: string, width: number, theme: Theme): string {
  const innerW = Math.max(0, width - 2);
  return (
    theme.fg("border", BOX.v) +
    pad(" " + truncateToWidth(content, innerW - 1), innerW) +
    theme.fg("border", BOX.v)
  );
}

// -----------------------------------------------------------------------------
// Header Row (rounded corners)
// -----------------------------------------------------------------------------

export function header(title: string, width: number, theme: Theme): string {
  const innerW = Math.max(0, width - 2);
  const visTitle = visibleWidth(title);
  const padLen = Math.max(0, innerW - visTitle);
  const padLeft = Math.floor(padLen / 2);
  const padRight = padLen - padLeft;
  
  return (
    theme.fg("border", BOX.tl) +
    theme.fg("accent", BOX.h.repeat(padLeft)) +
    theme.fg("accent", theme.bold(title)) +
    theme.fg("accent", BOX.h.repeat(padRight)) +
    theme.fg("border", BOX.tr)
  );
}

// -----------------------------------------------------------------------------
// Footer Row (rounded corners)
// -----------------------------------------------------------------------------

export function footer(content: string, width: number, theme: Theme): string {
  const innerW = Math.max(0, width - 2);
  const visContent = visibleWidth(content);
  const padLen = Math.max(0, innerW - visContent);
  const padLeft = Math.floor(padLen / 2);
  const padRight = padLen - padLeft;
  
  return (
    theme.fg("border", BOX.bl) +
    theme.fg("dim", BOX.h.repeat(padLeft)) +
    theme.fg("dim", content) +
    theme.fg("dim", BOX.h.repeat(padRight)) +
    theme.fg("border", BOX.br)
  );
}

// -----------------------------------------------------------------------------
// Separator (vertical bar with horizontal line)
// -----------------------------------------------------------------------------

export function separator(width: number, theme: Theme): string {
  const innerW = Math.max(0, width - 2);
  return theme.fg("border", BOX.vr) + theme.fg("border", BOX.h.repeat(innerW)) + theme.fg("border", BOX.vl);
}

export function separatorBottom(width: number, theme: Theme): string {
  const innerW = Math.max(0, width - 2);
  return theme.fg("border", BOX.vr) + theme.fg("border", BOX.h.repeat(innerW)) + theme.fg("border", BOX.mb) + theme.fg("border", BOX.h.repeat(innerW)) + theme.fg("border", BOX.vl);
}

// -----------------------------------------------------------------------------
// Status/Info Line
// -----------------------------------------------------------------------------

export function infoLine(label: string, value: string, width: number, theme: Theme): string {
  const innerW = Math.max(0, width - 2);
  const visLabel = visibleWidth(label);
  const visValue = visibleWidth(value);
  const valueSpace = innerW - visLabel - 1;
  const truncatedValue = truncateToWidth(value, valueSpace);
  
  return (
    theme.fg("border", BOX.v) +
    " " +
    theme.fg("muted", label) +
    " " +
    truncateToWidth(value, valueSpace) +
    " ".repeat(Math.max(0, valueSpace - visValue)) +
    theme.fg("border", BOX.v)
  );
}

// -----------------------------------------------------------------------------
// Empty Line (for padding)
// -----------------------------------------------------------------------------

export function empty(width: number, theme: Theme): string {
  const innerW = Math.max(0, width - 2);
  return theme.fg("border", BOX.v) + " ".repeat(innerW) + theme.fg("border", BOX.v);
}

// -----------------------------------------------------------------------------
// Key Hints
// -----------------------------------------------------------------------------

/**
 * Simple key hint renderer that doesn't require theme initialization.
 */
function keyHint(key: string, label: string, theme: Theme): string {
  return theme.fg("accent", key) + " " + theme.fg("muted", label);
}

export function keys(
  hints: Array<{ key: string; label: string }>,
  width: number,
  theme: Theme
): string {
  const parts = hints.map(h => keyHint(h.key, h.label, theme));
  return row(parts.join(" • "), width, theme);
}

// -----------------------------------------------------------------------------
// Progress Bar
// -----------------------------------------------------------------------------

export function progressBar(
  current: number,
  total: number,
  width: number,
  theme: Theme,
  filled: string = '\u2588',  // █
  empty: string = '\u2500'   // ─
): string {
  const barWidth = Math.max(4, width - 12); // Leave room for percentage
  const pct = total > 0 ? Math.round((current / total) * 100) : 0;
  const filledCount = Math.round((pct / 100) * barWidth);
  const emptyCount = barWidth - filledCount;
  
  const bar = theme.fg("success", filled.repeat(filledCount)) + 
              theme.fg("muted", empty.repeat(emptyCount));
  const pctText = `${pct}%`;
  
  return (
    theme.fg("border", BOX.v) +
    " [" +
    bar +
    "] " +
    pad(pctText, 5) +
    theme.fg("border", BOX.v)
  );
}

// -----------------------------------------------------------------------------
// Selection Marker
// -----------------------------------------------------------------------------

export const MARKERS = {
  selected: '\u25CF',  // ●
  unselected: '\u25CB', // ○
  cursor: '\u25B6',     // ▶
  check: '\u2713',      // ✓
  warning: '\u26A0',    // ⚠
  error: '\u2717',      // ✗
} as const;

// -----------------------------------------------------------------------------
// Truncation Helpers
// -----------------------------------------------------------------------------

export function truncateMiddle(str: string, maxWidth: number): string {
  const vis = visibleWidth(str);
  if (vis <= maxWidth) return str;
  
  const ellipsis = '\u2026'; // …
  const ellipsisWidth = visibleWidth(ellipsis);
  const available = maxWidth - ellipsisWidth;
  
  if (available <= 0) return ellipsis;
  
  // Take from start and end
  const halfAvailable = Math.floor(available / 2);
  const start = str.slice(0, halfAvailable);
  const end = str.slice(-halfAvailable);
  
  return truncateToWidth(start, halfAvailable) + ellipsis + truncateToWidth(end, halfAvailable);
}