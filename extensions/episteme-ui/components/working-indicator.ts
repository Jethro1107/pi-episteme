// ============================================================================
// Working Indicator - Pulsing ring animation with thematic text
// ============================================================================

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

// -----------------------------------------------------------------------------
// Animation Frames (150ms per frame, 750ms full cycle)
// -----------------------------------------------------------------------------

const FRAMES = ["○", "◉", "●", "◉", "○"] as const;
const FRAME_MS = 150;

// -----------------------------------------------------------------------------
// Thematic Text Pool
// -----------------------------------------------------------------------------

const THEMATIC_PHRASES = [
  "Leaving smoke trails across the heavens...",
  "Charting the void...",
  "Synthesizing context...",
  "Tracing the signal...",
  "Sifting through the noise...",
  "Weaving threads of meaning...",
  "Parsing the unknown...",
  "Following the thread...",
  "Reading between the lines...",
  "Calibrating comprehension...",
];

// -----------------------------------------------------------------------------
// Working Indicator State
// -----------------------------------------------------------------------------

interface WorkingState {
  active: boolean;
  frameIndex: number;
  text: string;
  intervalId: ReturnType<typeof setInterval> | null;
  onToolStart: () => void;
  onToolEnd: () => void;
}

// -----------------------------------------------------------------------------
// Create Working Indicator
// -----------------------------------------------------------------------------

export function createWorkingIndicator(pi: ExtensionAPI): void {
  const state: WorkingState = {
    active: false,
    frameIndex: 0,
    text: randomPhrase(),
    intervalId: null,
    onToolStart: () => {
      if (!state.active) {
        state.active = true;
        state.text = randomPhrase();
        state.frameIndex = 0;
        updateIndicator();
        startAnimation();
      }
    },
    onToolEnd: () => {
      // Don't stop immediately - allow for some breathing room
      setTimeout(() => {
        // Check if there are still active tools
        // For now, just stop after a short delay
        if (state.active) {
          stopAnimation();
          state.active = false;
          clearIndicator();
        }
      }, 500);
    },
  };

  // Register the working indicator with pi
  if (pi.registerWorkingIndicator) {
    pi.registerWorkingIndicator({
      getText: () => state.text,
      getFrame: () => FRAMES[state.frameIndex],
      isActive: () => state.active,
    });
  }

  // Hook into tool execution for thematic text changes
  // This would require access to the session lifecycle
  // For now, we rely on session_start and the indicator's built-in behavior
}

// -----------------------------------------------------------------------------
// Animation Control
// -----------------------------------------------------------------------------

let animationState: {
  frameIndex: number;
  intervalId: ReturnType<typeof setInterval> | null;
  updateFn: (frame: string) => void;
} = {
  frameIndex: 0,
  intervalId: null,
  updateFn: () => {},
};

function startAnimation(): void {
  stopAnimation();

  animationState.intervalId = setInterval(() => {
    animationState.frameIndex = (animationState.frameIndex + 1) % FRAMES.length;
    const frame = FRAMES[animationState.frameIndex];
    animationState.updateFn(frame);
  }, FRAME_MS);
}

function stopAnimation(): void {
  if (animationState.intervalId) {
    clearInterval(animationState.intervalId);
    animationState.intervalId = null;
  }
}

function updateIndicator(): void {
  // This would be called by pi to update the UI
  // The actual implementation depends on pi's API
}

function clearIndicator(): void {
  // Clear the indicator from the UI
}

// -----------------------------------------------------------------------------
// Random Phrase Selection
// -----------------------------------------------------------------------------

function randomPhrase(): string {
  return THEMATIC_PHRASES[Math.floor(Math.random() * THEMATIC_PHRASES.length)];
}

// -----------------------------------------------------------------------------
// Session Start Hook
// -----------------------------------------------------------------------------

export function onSessionStart(pi: ExtensionAPI): void {
  // On session start, show initial thematic text
  const initialText = randomPhrase();

  // Set up the working indicator
  createWorkingIndicator(pi);
}

// -----------------------------------------------------------------------------
// Tool Execution Hooks
// -----------------------------------------------------------------------------

export function onToolExecutionStart(pi: ExtensionAPI): void {
  // Trigger new thematic text when a tool starts
  animationState.updateFn = (frame: string) => {
    // This would update pi's working indicator
    // For now, we'll store it for the session
  };
}

export function onToolExecutionEnd(pi: ExtensionAPI): void {
  // Tool execution ended
}

// -----------------------------------------------------------------------------
// Export the state for external access
// -----------------------------------------------------------------------------

export function getWorkingState() {
  return {
    frames: [...FRAMES],
    frameMs: FRAME_MS,
    phrases: [...THEMATIC_PHRASES],
    currentFrame: () => FRAMES[animationState.frameIndex],
    currentText: () => animationState.frameIndex > 0 ? THEMATIC_PHRASES[animationState.frameIndex % THEMATIC_PHRASES.length] : "",
  };
}