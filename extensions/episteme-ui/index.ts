// ============================================================================
// Episteme UI Extension
// Customizes the pi coding agent interface with:
// - Working indicator: Blinking circle animation (○ → ◉ → ● → ◉ → ○)
// - Compact tool rendering: Single-line format with metadata
// ============================================================================

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { registerWorkingIndicator } from "./lib/working-indicator.js";
import { registerToolRenderers } from "./lib/tool-renderers.js";
import registerMessageRenderer from "./lib/messange-renderer.js";

// ============================================================================
// Extension Entry Point
// ============================================================================

export default function (pi: ExtensionAPI): void {
  // Register working indicator animation
  registerWorkingIndicator(pi);

  // Register compact tool renderers
  registerToolRenderers(pi);

  // Register custom message renderer for assistant thinking blocks
  registerMessageRenderer(pi);
}
