// ============================================================================
// Episteme Theme Tokens
// Deep charcoal palette with teal/mauve/ochre accents
// ============================================================================

import { homedir } from "node:os";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// -----------------------------------------------------------------------------
// Token Definitions
// -----------------------------------------------------------------------------

export const TOKENS = {
  // Backgrounds
  "bg.base": "#101010",
  "bg.user": "#161616",

  // Foregrounds
  "fg.dim": "#666666",
  "fg.faint": "#4A4A4A",

  // Accents
  "accent.teal": "#5F9EA0",
  "accent.mauve": "#B08CBA",
  "accent.ochre": "#D4A373",

  // Semantic
  "tool.read": "#8F9E7B",    // Sage for read/search
  "tool.write": "#B08CBA",   // Mauve for write/edit
  "tool.bash": "#D4A373",    // Ochre for execute

  // States
  "fg.success": "#7CB87C",
  "fg.error": "#C75050",
} as const;

// -----------------------------------------------------------------------------
// ANSI Color Codes (256-color palette approximation)
// -----------------------------------------------------------------------------

// Convert hex to ANSI 256 color code
function hexToAnsi256(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);

  // Check for grayscale
  if (r === g && g === b) {
    const gray = Math.round(r / 255 * 23) + 232;
    return gray;
  }

  // RGB to ANSI 256
  const ansi = 16 + (36 * Math.round(r / 255 * 5)) + (6 * Math.round(g / 255 * 5)) + Math.round(b / 255 * 5);
  return ansi;
}

// ANSI escape sequence helpers
export function ansi(fg?: string, bg?: string, bold = false, italic = false): string {
  const parts: string[] = [];

  if (bg) {
    parts.push(`\x1b[48;5;${hexToAnsi256(bg)}m`);
  }
  if (fg) {
    parts.push(`\x1b[38;5;${hexToAnsi256(fg)}m`);
  }
  if (bold) parts.push("\x1b[1m");
  if (italic) parts.push("\x1b[3m");

  return parts.join("");
}

export const RESET = "\x1b[0m";

// Convenience functions
export function fg(color: string, text: string, bold = false, italic = false): string {
  return ansi(TOKENS[color as keyof typeof TOKENS] || color, undefined, bold, italic) + text + RESET;
}

export function bg(color: string, text: string): string {
  return ansi(undefined, TOKENS[color as keyof typeof TOKENS] || color) + text + RESET;
}

export function styled(text: string, fgColor?: string, bgColor?: string, bold = false, italic = false): string {
  return ansi(fgColor, bgColor, bold, italic) + text + RESET;
}

// -----------------------------------------------------------------------------
// Theme File Management
// -----------------------------------------------------------------------------

const THEME_DIR = join(homedir(), ".pi", "agent", "themes");
const THEME_FILE = join(THEME_DIR, "episteme.json");

export interface ThemeConfig {
  colors: Record<string, string>;
  font: {
    family: string;
    size: number;
  };
  cursor: {
    style: "block" | "underline" | "bar";
    blink: boolean;
  };
}

const DEFAULT_THEME: ThemeConfig = {
  colors: {
    "bg.base": TOKENS["bg.base"],
    "bg.user": TOKENS["bg.user"],
    "fg.dim": TOKENS["fg.dim"],
    "fg.faint": TOKENS["fg.faint"],
    "accent.teal": TOKENS["accent.teal"],
    "accent.mauve": TOKENS["accent.mauve"],
    "accent.ochre": TOKENS["accent.ochre"],
    "tool.read": TOKENS["tool.read"],
    "tool.write": TOKENS["tool.write"],
    "tool.bash": TOKENS["tool.bash"],
  },
  font: {
    family: "JetBrains Mono Nerd Font, Maple Mono, Fira Code, monospace",
    size: 14,
  },
  cursor: {
    style: "block",
    blink: true,
  },
};

export function ensureThemeFile(): ThemeConfig {
  if (!existsSync(THEME_DIR)) {
    mkdirSync(THEME_DIR, { recursive: true });
  }

  if (!existsSync(THEME_FILE)) {
    writeFileSync(THEME_FILE, JSON.stringify(DEFAULT_THEME, null, 2), "utf-8");
  }

  try {
    const content = readFileSync(THEME_FILE, "utf-8");
    return JSON.parse(content);
  } catch {
    return DEFAULT_THEME;
  }
}

export function getThemeTokens(): Record<string, string> {
  const theme = ensureThemeFile();
  return theme.colors;
}