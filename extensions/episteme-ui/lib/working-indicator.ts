// ============================================================================
// Working Indicator Module
// Blinking circle animation (○ → ◉ → ● → ◉ → ○)
// ============================================================================

import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

// Animation frames (5 states, 150ms each = 750ms total cycle)
const FRAMES = ["○", "◉", "●", "◉", "○"];
const INTERVAL_MS = 150;

// Custom message displayed next to the indicator
const WORKING_MESSAGES = [
  "Leaving smoke trails across the heavens...",
  "Charting the void...",
  "Compiling the ether...",
  "Tracing the signal...",
  "Sifting through the noise...",
  "Unraveling the threads...",
  "Weaving through the labyrinth...",
  "Illuminating the margins...",
  "Mapping the constellation...",
  "Tuning the frequencies...",
  "Peeling back the layers...",
  "Following the thread...",
  "Breathing life into code...",
  "Whispering to the machine...",
  "Casting runes into the void...",
];

function getRandomMessage(): string {
  return WORKING_MESSAGES[Math.floor(Math.random() * WORKING_MESSAGES.length)];
}

// ============================================================================
// Event Handlers
// ============================================================================

function onAgentStart(_event: unknown, ctx: ExtensionContext): void {
  if (!ctx.hasUI) return;

  ctx.ui.setWorkingIndicator({
    frames: FRAMES,
    intervalMs: INTERVAL_MS,
  });
  ctx.ui.setWorkingMessage(getRandomMessage());
}

function onAgentEnd(_event: unknown, ctx: ExtensionContext): void {
  if (!ctx.hasUI) return;
  ctx.ui.setWorkingIndicator(undefined);
  ctx.ui.setWorkingMessage(undefined);
}

function onSessionShutdown(_event: unknown, ctx: ExtensionContext): void {
  if (!ctx.hasUI) return;
  ctx.ui.setWorkingIndicator(undefined);
  ctx.ui.setWorkingMessage(undefined);
}

// ============================================================================
// Registration
// ============================================================================

export function registerWorkingIndicator(pi: ExtensionAPI): void {
  pi.on("agent_start", onAgentStart);
  pi.on("agent_end", onAgentEnd);
  pi.on("session_shutdown", onSessionShutdown);
}
