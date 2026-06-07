// ============================================================================
// Footer - Grounding status bar with git info
// ============================================================================

import { fg, TOKENS, styled } from "../theme/tokens.js";
import { visibleWidth, truncateToWidth, pad } from "../utils/text.js";
import { GitPoller, type GitInfo } from "../utils/git.js";

// -----------------------------------------------------------------------------
// Footer Segment Interface
// -----------------------------------------------------------------------------

export interface FooterSegment {
  id: string;
  content: string;
  visible: boolean;
}

// -----------------------------------------------------------------------------
// Render left-aligned segment (CWD)
// -----------------------------------------------------------------------------

export function renderCwdSegment(cwd: string, maxWidth: number): string {
  // Truncate CWD to 30% of terminal width
  const cwdWidth = Math.floor(maxWidth * 0.3);
  const truncated = truncateToWidth(cwd, cwdWidth - 3); // Space for prefix

  return fg("fg.dim", "cwd:", false, false) + " " + fg("fg.faint", truncated, false, false);
}

// -----------------------------------------------------------------------------
// Render git segment
// -----------------------------------------------------------------------------

export function renderGitSegment(info: GitInfo, maxWidth: number): string {
  if (!info.branch) {
    return fg("fg.faint", "no git", false, false);
  }

  const parts: string[] = [];

  // Branch name
  const branchColor = info.clean ? "accent.teal" : "accent.ochre";
  parts.push(fg(branchColor, info.branch, false, false));

  // Status indicators
  if (!info.clean) {
    const statusParts: string[] = [];

    if (info.modified > 0) {
      statusParts.push(fg("fg.error", `M:${info.modified}`));
    }
    if (info.staged > 0) {
      statusParts.push(fg("fg.success", `A:${info.staged}`));
    }
    if (info.untracked > 0) {
      statusParts.push(fg("fg.dim", `U:${info.untracked}`));
    }

    if (statusParts.length > 0) {
      parts.push(" " + statusParts.join(" "));
    }
  }

  return parts.join("");
}

// -----------------------------------------------------------------------------
// Render separator
// -----------------------------------------------------------------------------

function renderSeparator(width: number): string {
  const sep = fg("fg.faint", " │ ", false, false);
  return sep;
}

// -----------------------------------------------------------------------------
// Full footer renderer
// -----------------------------------------------------------------------------

export interface FooterState {
  cwd: string;
  gitInfo: GitInfo;
  terminalWidth: number;
}

export function renderFooter(state: FooterState): string[] {
  const { cwd, gitInfo, terminalWidth } = state;
  const maxWidth = terminalWidth || 120;

  // Calculate segment widths
  const cwdSegment = renderCwdSegment(cwd, maxWidth);
  const gitSegment = renderGitSegment(gitInfo, maxWidth);

  // Build the line
  const separator = renderSeparator(maxWidth);
  const leftPart = cwdSegment;
  const rightPart = gitSegment;

  // Calculate padding
  const leftWidth = visibleWidth(leftPart);
  const rightWidth = visibleWidth(rightPart);
  const separatorWidth = visibleWidth(separator);
  const availableSpace = maxWidth - leftWidth - rightWidth - separatorWidth;

  // Ensure at least 2 spaces between segments
  const padding = Math.max(2, availableSpace);

  return [leftPart + separator + " ".repeat(padding) + rightPart];
}

// -----------------------------------------------------------------------------
// Footer Factory (for ctx.ui.setFooter)
// -----------------------------------------------------------------------------

export function createFooterFactory(
  cwd: string,
  pollInterval = 3000
): {
  (tui: any, theme: any, footerData: any): {
    render: (width: number) => string[];
    invalidate: () => void;
    dispose: () => void;
  };
  stop: () => void;
} {
  const gitPoller = new GitPoller();
  let currentGitInfo: GitInfo = {
    branch: null,
    modified: 0,
    untracked: 0,
    staged: 0,
    clean: true,
  };
  let currentCwd = cwd;

  const factory = (tui: any, _theme: any, _footerData: any) => {
    // Start git polling
    gitPoller.start(cwd, pollInterval);

    // Subscribe to updates
    const unsubscribe = gitPoller.onUpdate((info) => {
      currentGitInfo = info;
      tui.requestRender();
    });

    return {
      render(width: number): string[] {
        const line = renderFooter({
          cwd: currentCwd,
          gitInfo: currentGitInfo,
          terminalWidth: width,
        });
        return line;
      },

      invalidate(): void {
        // Called when theme changes
      },

      dispose(): void {
        gitPoller.stop();
        unsubscribe();
      },
    };
  };

  return {
    ...factory,
    stop() {
      gitPoller.stop();
    },
  };
}

// -----------------------------------------------------------------------------
// Compact footer (single segment)
// -----------------------------------------------------------------------------

export function renderCompactFooter(state: FooterState): string {
  const { cwd, gitInfo, terminalWidth } = state;
  const maxWidth = terminalWidth || 120;

  // Left: truncated CWD
  const cwdTruncated = truncateToWidth(cwd, Math.floor(maxWidth * 0.4));

  // Right: git info
  const gitStr = gitInfo.branch
    ? gitInfo.clean
      ? fg("accent.teal", gitInfo.branch)
      : fg("accent.ochre", gitInfo.branch + " ⚡")
    : fg("fg.faint", "");

  // Combine with padding
  const separator = "  ";
  const available = maxWidth - visibleWidth(cwdTruncated) - visibleWidth(gitStr) - visibleWidth(separator);

  return fg("fg.dim", truncateToWidth(cwdTruncated, Math.floor(maxWidth * 0.4))) +
    separator +
    fg("fg.faint", gitStr);
}

// -----------------------------------------------------------------------------
// Status bar mode (minimal)
// -----------------------------------------------------------------------------

export function renderMinimalFooter(state: FooterState): string[] {
  const { gitInfo, terminalWidth } = state;

  if (!gitInfo.branch) {
    return [];
  }

  const branch = gitInfo.clean
    ? fg("accent.teal", "⎇ " + gitInfo.branch)
    : fg("accent.ochre", "⎇ " + gitInfo.branch + " ●");

  // Right-align in available space
  const width = terminalWidth || 120;
  const padding = width - visibleWidth(branch) - 2;

  return [" " + " ".repeat(Math.max(0, padding)) + branch];
}

// -----------------------------------------------------------------------------
// Update footer state
// -----------------------------------------------------------------------------

export function updateFooterState(
  current: FooterState,
  updates: Partial<FooterState>
): FooterState {
  return {
    ...current,
    ...updates,
  };
}