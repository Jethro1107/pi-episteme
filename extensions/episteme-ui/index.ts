// ============================================================================
// Episteme-UI Extension
// Premium terminal UI theme for pi - muted palette, timeline thoughts,
// compact tools, and native IDE-like experience
// ============================================================================

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { ensureThemeFile } from "./theme/tokens.js";

// Import all components
import {
  onSessionStart,
  onToolExecutionStart,
  onToolExecutionEnd,
} from "./components/working-indicator.js";

import {
  parseThoughtLines,
  renderThoughtLine,
  renderThoughtBlock,
  formatThoughtMessage,
  shouldRenderAsThought,
} from "./components/thought-timeline.js";

import {
  formatMessage,
  formatContextMessage,
  renderUserMessage,
  renderAssistantMessage,
  applyUserBackground,
} from "./components/message-renderer.js";

import {
  renderInputBar,
  renderCompactInputBar,
  createStandardPills,
  createInputBarComponent,
  type InputBarState,
  type Pill,
} from "./components/input-bar.js";

import {
  renderFooter,
  renderCompactFooter,
  createFooterFactory,
  type FooterState,
  type GitInfo,
} from "./components/footer.js";

import {
  renderToolCall,
  renderToolResult,
  renderCompactMicrocard,
  createToolRenderers,
  parseToolType,
} from "./components/tool-microcard.js";

import { GitPoller } from "./utils/git.js";
import { visibleWidth, truncateToWidth } from "./utils/text.js";

// -----------------------------------------------------------------------------
// Extension State
// -----------------------------------------------------------------------------

interface EpistemeUIState {
  enabled: boolean;
  cwd: string;
  gitPoller: GitPoller | null;
  inputBarState: InputBarState;
  footerState: FooterState;
}

const state: EpistemeUIState = {
  enabled: true,
  cwd: "",
  gitPoller: null,
  inputBarState: {
    model: "unknown",
    thinking: "LOW",
    contextUsed: 0,
    contextMax: 1000000,
  },
  footerState: {
    cwd: "",
    gitInfo: { branch: null, modified: 0, untracked: 0, staged: 0, clean: true },
    terminalWidth: 120,
  },
};

// -----------------------------------------------------------------------------
// Extension Entry Point
// -----------------------------------------------------------------------------

export default function (pi: ExtensionAPI) {
  // Ensure theme file exists
  ensureThemeFile();

  // Initialize state
  state.cwd = process.cwd();
  state.gitPoller = new GitPoller();

  // ---------------------------------------------------------------------------
  // Session Lifecycle Hooks
  // ---------------------------------------------------------------------------

  // On session start
  if (pi.onSessionStart) {
    pi.onSessionStart(() => {
      onSessionStart(pi);
      state.gitPoller?.start(state.cwd, 3000);
    });
  }

  // ---------------------------------------------------------------------------
  // Working Indicator
  // ---------------------------------------------------------------------------

  // Register custom working indicator
  if (pi.registerWorkingIndicator) {
    const phrases = [
      "Leaving smoke trails across the heavens...",
      "Charting the void...",
      "Synthesizing context...",
      "Tracing the signal...",
      "Sifting through the noise...",
      "Weaving threads of meaning...",
      "Parsing the unknown...",
      "Following the thread...",
    ];

    let currentPhrase = phrases[0];
    let currentFrame = 0;
    const frames = ["○", "◉", "●", "◉", "○"];

    pi.registerWorkingIndicator({
      getText: () => currentPhrase,
      getFrame: () => frames[currentFrame],
      isActive: () => true,
    });

    // Animation interval
    setInterval(() => {
      currentFrame = (currentFrame + 1) % frames.length;
    }, 150);
  }

  // ---------------------------------------------------------------------------
  // Message Renderer (Phase 3 & 4)
  // ---------------------------------------------------------------------------

  if (pi.registerMessageRenderer) {
    pi.registerMessageRenderer({
      filter: (msg: any) => {
        // Apply to all messages
        return true;
      },

      render: (msg: any, options: any) => {
        const { maxWidth = 120, isThought = false, role = "assistant" } = options || {};

        // Handle thought blocks (Phase 3)
        if (isThought || msg.isThought) {
          return formatThoughtMessage({
            role,
            isThought: true,
            content: msg.content,
            maxWidth,
          });
        }

        // Role-based rendering (Phase 4)
        if (role === "user") {
          return applyUserBackground(
            msg.content.split("\n").map((line: string) => truncateToWidth(line, maxWidth - 2)),
            maxWidth
          );
        }

        // Assistant: clean output
        return msg.content.split("\n").map((line: string) => truncateToWidth(line, maxWidth));
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Tool Renderer (Phase 6)
  // ---------------------------------------------------------------------------

  if (pi.registerToolRenderer) {
    const toolRenderers = createToolRenderers();

    pi.registerToolRenderer({
      filter: (toolName: string) => {
        const type = parseToolType(toolName);
        return ["read", "write", "edit", "bash", "ls"].includes(type);
      },

      renderCall: (args: any, options: any) => {
        const { maxWidth = 120, isExpanded = false, isPartial = false } = options || {};

        if (isPartial) {
          const toolType = parseToolType(args.toolName || "other");
          return `⟳ ${args.toolName || "Working"}...`;
        }

        const target = args.path || args.file || args.command || "";
        return renderToolCall({ toolName: args.toolName || "unknown", target }, maxWidth);
      },

      renderResult: (result: any, options: any) => {
        const { maxWidth = 120, isExpanded = false } = options || {};

        if (!result || result.error) {
          return `✗ ${result?.error || "Failed"}`;
        }

        const lines = result.lines || result.count || 0;
        const time = result.duration || result.elapsed || 0;

        if (lines > 0) {
          const timeStr = time >= 1000 ? `${(time / 1000).toFixed(1)}s` : `${time}ms`;
          return `✓ ${lines} lines · ${timeStr}`;
        }

        if (time > 0) {
          const timeStr = time >= 1000 ? `${(time / 1000).toFixed(1)}s` : `${time}ms`;
          return `✓ ${timeStr}`;
        }

        return "✓";
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Custom Input Bar (Phase 5.1)
  // ---------------------------------------------------------------------------

  if (pi.setEditorComponent) {
    pi.setEditorComponent((tui: any, theme: any, editorData: any) => {
      return {
        render(width: number): string[] {
          const pills = createStandardPills(state.inputBarState);
          return [renderInputBar("", pills, width, { promptIdle: true })];
        },
        invalidate(): void {
          // Clear cache on state change
        },
      };
    });
  }

  // ---------------------------------------------------------------------------
  // Custom Footer (Phase 5.2)
  // ---------------------------------------------------------------------------

  if (pi.setFooter) {
    const footerFactory = createFooterFactory(state.cwd, 3000);

    pi.setFooter((tui: any, theme: any, footerData: any) => {
      return {
        render(width: number): string[] {
          const cwd = footerData?.cwd || state.cwd;
          const gitInfo = state.footerState.gitInfo;

          return [renderFooter({ cwd, gitInfo, terminalWidth: width })];
        },
        invalidate(): void {
          // Re-render on state change
        },
        dispose(): void {
          // Cleanup polling
        },
      };
    });
  }

  // ---------------------------------------------------------------------------
  // Status Updates
  // ---------------------------------------------------------------------------

  // Update context usage from footer data
  if (pi.onFooterDataUpdate) {
    pi.onFooterDataUpdate((data: any) => {
      if (data.contextUsed !== undefined) {
        state.inputBarState.contextUsed = data.contextUsed;
      }
      if (data.contextMax !== undefined) {
        state.inputBarState.contextMax = data.contextMax;
      }
      if (data.model !== undefined) {
        state.inputBarState.model = data.model;
      }
      if (data.thinking !== undefined) {
        state.inputBarState.thinking = data.thinking;
      }
      if (data.cwd !== undefined) {
        state.cwd = data.cwd;
        state.footerState.cwd = data.cwd;
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Git Status Polling
  // ---------------------------------------------------------------------------

  if (state.gitPoller) {
    state.gitPoller.onUpdate((info: GitInfo) => {
      state.footerState.gitInfo = info;
    });

    state.gitPoller.start(state.cwd, 3000);
  }

  // ---------------------------------------------------------------------------
  // Cleanup on Extension Unload
  // ---------------------------------------------------------------------------

  // Note: pi doesn't have an explicit unload hook, but we could use
  // process.on('exit') or similar if needed
}

// -----------------------------------------------------------------------------
// Exported Utilities (for external use if needed)
// -----------------------------------------------------------------------------

export {
  parseThoughtLines,
  renderThoughtLine,
  renderThoughtBlock,
  formatThoughtMessage,
  formatMessage,
  formatContextMessage,
  renderToolCall,
  renderToolResult,
  createStandardPills,
  createToolRenderers,
};