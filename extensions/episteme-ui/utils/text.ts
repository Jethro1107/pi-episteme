// ============================================================================
// Text Utilities - Truncation, width calculation, ANSI handling
// ============================================================================

// -----------------------------------------------------------------------------
// Visible Width (ignoring ANSI escape codes)
// -----------------------------------------------------------------------------

const ANSI_ESCAPE = /\x1b\[[0-9;]*[a-zA-Z]/g;

export function visibleWidth(str: string): number {
  // Remove ANSI escape sequences
  const clean = str.replace(ANSI_ESCAPE, "");
  return clean.length;
}

// -----------------------------------------------------------------------------
// Truncate to width
// -----------------------------------------------------------------------------

export function truncateToWidth(str: string, maxWidth: number, ellipsis = "…"): string {
  const vis = visibleWidth(str);
  if (vis <= maxWidth) return str;

  const ellipsisWidth = visibleWidth(ellipsis);
  if (maxWidth <= ellipsisWidth) return ellipsis.slice(0, maxWidth);

  let result = "";
  let width = 0;

  for (const char of str) {
    const charWidth = char.codePointAt(0)! > 0xFFFF ? 2 : 1; // Emoji width
    if (width + charWidth > maxWidth - ellipsisWidth) break;
    result += char;
    width += charWidth;
  }

  return result + ellipsis;
}

// -----------------------------------------------------------------------------
// Truncate middle (show start and end)
// -----------------------------------------------------------------------------

export function truncateMiddle(str: string, maxWidth: number, ellipsis = "…"): string {
  const vis = visibleWidth(str);
  if (vis <= maxWidth) return str;

  const ellipsisWidth = visibleWidth(ellipsis);
  if (maxWidth <= ellipsisWidth * 2) return ellipsis.slice(0, Math.floor(maxWidth / ellipsisWidth));

  const available = maxWidth - ellipsisWidth;
  const halfAvailable = Math.floor(available / 2);

  let start = "";
  let startWidth = 0;
  let end = "";
  let endWidth = 0;

  // Collect start
  for (const char of str) {
    const charWidth = char.codePointAt(0)! > 0xFFFF ? 2 : 1;
    if (startWidth + charWidth > halfAvailable) break;
    start += char;
    startWidth += charWidth;
  }

  // Collect end (from the end of the string)
  const reversed = str.split("").reverse().join("");
  for (const char of reversed) {
    const charWidth = char.codePointAt(0)! > 0xFFFF ? 2 : 1;
    if (endWidth + charWidth > halfAvailable) break;
    end = char + end;
    endWidth += charWidth;
  }

  return start + ellipsis + end;
}

// -----------------------------------------------------------------------------
// Truncate file paths (show last meaningful segment)
// -----------------------------------------------------------------------------

export function truncatePath(path: string, maxWidth: number): string {
  const segments = path.split(/[/\\]/);
  if (segments.length <= 2) {
    return truncateToWidth(path, maxWidth);
  }

  // Keep last 2 segments, prepend ...
  const last = segments.slice(-2).join("/");
  const full = "…/" + last;

  if (visibleWidth(full) <= maxWidth) {
    return full;
  }

  // Try just the last segment
  return truncateToWidth(segments[segments.length - 1], maxWidth, "…");
}

// -----------------------------------------------------------------------------
// Pad string to width
// -----------------------------------------------------------------------------

export function pad(str: string, len: number, char = " "): string {
  const vis = visibleWidth(str);
  return str + char.repeat(Math.max(0, len - vis));
}

export function padLeft(str: string, len: number, char = " "): string {
  const vis = visibleWidth(str);
  return char.repeat(Math.max(0, len - vis)) + str;
}

// -----------------------------------------------------------------------------
// Split text into lines of max width
// -----------------------------------------------------------------------------

export function wrapText(text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let currentLine = "";
  let currentWidth = 0;

  for (const word of text.split(" ")) {
    const wordWidth = visibleWidth(word);

    if (currentWidth + wordWidth + (currentLine ? 1 : 0) > maxWidth) {
      if (currentLine) lines.push(currentLine);
      currentLine = word;
      currentWidth = wordWidth;
    } else {
      if (currentLine) currentLine += " ";
      currentLine += word;
      currentWidth += wordWidth + (currentLine !== word ? 1 : 0);
    }
  }

  if (currentLine) lines.push(currentLine);
  return lines;
}

// -----------------------------------------------------------------------------
// Parse ANSI escape codes for coloring
// -----------------------------------------------------------------------------

export interface AnsiSegment {
  text: string;
  fg?: string;
  bg?: string;
  bold?: boolean;
  italic?: boolean;
}

export function parseAnsiSegments(str: string): AnsiSegment[] {
  const segments: AnsiSegment[] = [];
  let current: AnsiSegment = { text: "" };
  let inEscape = false;
  let escapeCode = "";

  for (const char of str) {
    if (inEscape) {
      if (char === "m") {
        // End of escape sequence
        const codes = escapeCode.split(";").map(Number);
        for (const code of codes) {
          if (code === 0) {
            // Reset
            if (current.text) segments.push({ ...current });
            current = { text: "" };
          } else if (code === 1) {
            current.bold = true;
          } else if (code === 3) {
            current.italic = true;
          } else if (code >= 30 && code <= 37) {
            current.fg = String(code - 30);
          } else if (code >= 40 && code <= 47) {
            current.bg = String(code - 40);
          } else if (code >= 90 && code <= 97) {
            current.fg = String(code - 90 + 8);
          } else if (code >= 100 && code <= 107) {
            current.bg = String(code - 100 + 8);
          }
        }
        inEscape = false;
        escapeCode = "";
      } else {
        escapeCode += char;
      }
    } else if (char === "\x1b") {
      inEscape = true;
      escapeCode = "";
    } else {
      current.text += char;
    }
  }

  if (current.text) segments.push(current);

  return segments.filter(s => s.text.length > 0);
}