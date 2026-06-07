// ============================================================================
// Selection Summary - Review selected items before import
// ============================================================================

import type { Component, Focusable, TUI } from "@earendil-works/pi-tui";
import { matchesKey, Key, truncateToWidth } from "@earendil-works/pi-tui";
import type { Theme } from "@earendil-works/pi-coding-agent";
import type { SourceDoc } from './types.js';
import { 
  row, 
  header, 
  footer, 
  separator,
  keys,
  MARKERS,
} from './render-helpers.js';

// -----------------------------------------------------------------------------
// SelectionSummaryComponent
// -----------------------------------------------------------------------------

type OnConfirm = () => void;
type OnBack = () => void;

export class SelectionSummaryComponent implements Component, Focusable {
  focused = false;

  // Caching
  private cachedWidth?: number;
  private cachedLines?: string[];
  private cachedVersion = -1;
  private version = 0;

  // Constants
  private static readonly MIN_WIDTH = 50;

  constructor(
    private tui: TUI,
    private theme: Theme,
    private items: SourceDoc[],
    private onConfirm: OnConfirm,
    private onBack: OnBack
  ) {}

  handleInput(data: string): void {
    if (matchesKey(data, Key.escape)) {
      this.onBack();
      return;
    }

    if (matchesKey(data, Key.enter)) {
      this.onConfirm();
      return;
    }
  }

  render(width: number): string[] {
    const effectiveWidth = Math.max(SelectionSummaryComponent.MIN_WIDTH, width);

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
    // No cleanup needed
  }

  private buildLines(width: number): string[] {
    const lines: string[] = [];

    // Header
    const title = `Selected (${this.items.length} item${this.items.length !== 1 ? 's' : ''})`;
    lines.push(header(title, width, this.theme));

    // Separator
    lines.push(separator(width, this.theme));

    // Item list (up to 8 visible)
    const maxVisible = 8;
    const visibleItems = this.items.slice(0, maxVisible);

    for (let i = 0; i < visibleItems.length; i++) {
      const item = visibleItems[i];
      const num = this.theme.fg("accent", `${i + 1}.`);
      const check = this.theme.fg("success", MARKERS.check + " ");
      
      const titleWidth = width - 8; // Account for number and check
      const truncatedTitle = truncateToWidth(item.title, titleWidth - 4);
      const yearStr = item.year ? ` (${item.year})` : '';
      const yearStyled = this.theme.fg("muted", yearStr);
      
      const content = `${check}${truncatedTitle}${yearStyled}`;
      lines.push(row(content, width, this.theme));
    }

    // Show count if more items
    if (this.items.length > maxVisible) {
      const remaining = this.items.length - maxVisible;
      const moreText = this.theme.fg("muted", `  ... and ${remaining} more`);
      lines.push(row(moreText, width, this.theme));
    }

    // Footer
    lines.push(separator(width, this.theme));

    // Key hints
    lines.push(keys([
      { key: "Enter", label: "continue" },
      { key: "Esc", label: "go back" },
    ], width, this.theme));

    // Bottom border
    lines.push(footer("", width, this.theme));

    return lines;
  }
}

// -----------------------------------------------------------------------------
// Factory function
// -----------------------------------------------------------------------------

export function createSelectionSummary(
  tui: TUI,
  theme: Theme,
  items: SourceDoc[],
  onConfirm: OnConfirm,
  onBack: OnBack
): SelectionSummaryComponent {
  return new SelectionSummaryComponent(tui, theme, items, onConfirm, onBack);
}