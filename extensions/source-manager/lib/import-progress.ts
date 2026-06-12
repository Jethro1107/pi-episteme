// ============================================================================
// Import Progress - Shows import status with animated progress bar
// ============================================================================

import type { Component, Focusable, TUI } from "@earendil-works/pi-tui";
import { truncateToWidth, CURSOR_MARKER } from "@earendil-works/pi-tui";
import type { Theme } from "@earendil-works/pi-coding-agent";
import type { ImportProgress, ItemResult } from './types.js';
import { 
  row, 
  header, 
  footer, 
  separator,
  keys,
  MARKERS,
  progressBar,
  pad,
} from './render-helpers.js';

// -----------------------------------------------------------------------------
// ImportProgressComponent
// -----------------------------------------------------------------------------

export class ImportProgressComponent implements Component, Focusable {
  focused = true; // Overlays need to report focused=true to receive input
  
  private closeOverlay?: () => void;
  
  setCloseOverlay(closeFn: () => void): void {
    this.closeOverlay = closeFn;
  }
  
  // Caching
  // Caching
  private cachedWidth?: number;
  private cachedLines?: string[];
  private cachedVersion = -1;
  private version = 0;

  // State
  private progress: ImportProgress | null = null;
  private results: ItemResult[] = [];
  private interval: ReturnType<typeof setInterval> | null = null;
  private animationFrame = 0;
  private isComplete = false;
  private summary: { imported: number; skipped: number; failed: number } | null = null;

  // Constants
  private static readonly MIN_WIDTH = 60;
  private static readonly MAX_RESULTS = 5;

  constructor(
    private tui: TUI,
    private theme: Theme,
    private onAbort?: () => void
  ) {}

  setProgress(progress: ImportProgress): void {
    this.progress = progress;
    this.version++;
    this.tui.requestRender();
  }

  addResult(result: ItemResult, itemName: string): void {
    this.results.push({ ...result, itemName });
    this.version++;
    this.tui.requestRender();
  }

  reset(): void {
    this.progress = null;
    this.results = [];
    this.isComplete = false;
    this.summary = null;
    this.version++;
    this.tui.requestRender();
  }

  setComplete(summary: { imported: number; skipped: number; failed: number }): void {
    this.isComplete = true;
    this.summary = summary;
    this.progress = {
      current: this.progress?.total || 0,
      total: this.progress?.total || 0,
      status: 'Import complete',
    };
    this.version++;
    this.tui.requestRender();
  }

  // Animation for activity indicator
  startAnimation(): void {
    if (this.interval) return;
    
    this.interval = setInterval(() => {
      this.animationFrame = (this.animationFrame + 1) % 4;
      this.tui.requestRender();
    }, 200);
  }

  stopAnimation(): void {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  handleInput(data: string): void {
    if (!this.focused) return;
    // Handle Esc to dismiss when complete
    // (import is already done, just need to close the overlay)
  }

  render(width: number): string[] {
    const effectiveWidth = Math.max(ImportProgressComponent.MIN_WIDTH, width);

    // Check cache
    if (this.cachedLines && this.cachedWidth === effectiveWidth && this.cachedVersion === this.version) {
      return this.cachedLines;
    }

    const lines = this.buildLines(effectiveWidth);

    this.cachedWidth = effectiveWidth;
    this.cachedLines = lines;
    this.cachedVersion = this.version;

    return lines;
  }

  invalidate(): void {
    this.cachedWidth = undefined;
    this.cachedLines = undefined;
    this.version++;
  }

  dispose(): void {
    this.stopAnimation();
  }

  private buildLines(width: number): string[] {
    const lines: string[] = [];
    const innerW = Math.max(0, width - 2);

    // Header
    const headerText = this.isComplete ? "Import Complete" : "Importing";
    lines.push(header(headerText, width, this.theme));

    if (!this.progress && !this.isComplete) {
      // Waiting state
      const activityDots = '.'.repeat(this.animationFrame + 1);
      const waitingText = `Loading${activityDots}`;
      lines.push(separator(width, this.theme));
      lines.push(row(this.theme.fg("muted", waitingText), width, this.theme));
      lines.push(separator(width, this.theme));
      lines.push(footer("", width, this.theme));
      return lines;
    }

    // Status line
    const statusText = truncateToWidth(this.progress.status, innerW - 2);
    lines.push(row(statusText, width, this.theme));

    // Progress bar
    const progressLine = progressBar(
      this.progress.current,
      this.progress.total,
      width,
      this.theme
    );
    lines.push(row(progressLine, width, this.theme));

    // Separator
    lines.push(separator(width, this.theme));

    // Result list (most recent first, show max 5)
    const recentResults = this.results.slice(-ImportProgressComponent.MAX_RESULTS).reverse();
    
    for (const result of recentResults) {
      const itemName = truncateToWidth(result.itemName || 'Unknown', innerW - 4);
      let icon: string;
      let color: string;

      if (result.skipped) {
        icon = this.theme.fg("warning", MARKERS.warning + " ");
        color = "warning";
      } else if (result.success) {
        icon = this.theme.fg("success", MARKERS.check + " ");
        color = "success";
      } else {
        icon = this.theme.fg("error", MARKERS.error + " ");
        color = "error";
      }

      const content = icon + itemName;
      lines.push(row(content, width, this.theme));
    }

    // Footer
    lines.push(separator(width, this.theme));
    
    if (this.isComplete && this.summary) {
      lines.push(row(
        `${this.summary.imported} imported, ${this.summary.skipped} skipped, ${this.summary.failed} failed`,
        width, this.theme
      ));
    } else {
      lines.push(keys([
        { key: "Esc", label: "cancel" },
      ], width, this.theme));
    }
    
    lines.push(footer("", width, this.theme));

    // Emit cursor marker at end of last line when focused
    if (this.focused && lines.length > 0) {
      const lastLine = lines.pop()!;
      lines.push(lastLine + CURSOR_MARKER);
    }

    return lines;
  }
}

// -----------------------------------------------------------------------------
// Factory function
// -----------------------------------------------------------------------------

export function createImportProgress(
  tui: TUI,
  theme: Theme,
  onAbort?: () => void
): ImportProgressComponent {
  return new ImportProgressComponent(tui, theme, onAbort);
}

// -----------------------------------------------------------------------------
// Widget renderer for ctx.ui.setWidget()
// -----------------------------------------------------------------------------

export function renderProgressWidget(progress: ImportProgress | null, width: number, theme: Theme): string[] {
  const lines: string[] = [];

  if (!progress) {
    return [theme.fg("muted", "Import: idle")];
  }

  const pct = progress.total > 0 
    ? Math.round((progress.current / progress.total) * 100) 
    : 0;
  
  const barLen = 10;
  const filled = Math.round((pct / 100) * barLen);
  const bar = '\u2588'.repeat(filled) + '\u2500'.repeat(barLen - filled);
  
  const status = truncateToWidth(progress.status, width - 20);
  const line = `${theme.fg("accent", bar)} ${pct}% ${status}`;
  
  return [line];
}