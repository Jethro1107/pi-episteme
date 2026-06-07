// ============================================================================
// Source Picker - Fuzzy search multi-select with pi-tui compliance
// ============================================================================

import type { Component, Focusable, TUI } from "@earendil-works/pi-tui";
import { matchesKey, Key, visibleWidth, truncateToWidth } from "@earendil-works/pi-tui";
import type { Theme } from "@earendil-works/pi-coding-agent";
import type { SourceDoc } from './types.js';
import { 
  BOX, 
  row, 
  header, 
  footer, 
  separator,
  separatorBottom,
  empty as emptyLine,
  keys,
  MARKERS,
  truncateMiddle,
} from './render-helpers.js';
import Fuse, { type IFuseOptions } from 'fuse.js';

// -----------------------------------------------------------------------------
// SourcePickerState
// -----------------------------------------------------------------------------

export class SourcePickerState<T> {
  private items: T[];
  private filteredItems: T[];
  private fuse: Fuse<T>;
  private searchQuery: string = '';
  private selectedIndices: Set<number> = new Set();
  private cursorIndex: number = 0;
  private keys: (keyof T)[];
  private maxVisible: number;

  constructor(
    items: T[],
    keys: (keyof T)[],
    options?: { threshold?: number; maxVisible?: number }
  ) {
    this.items = items;
    this.keys = keys;
    this.maxVisible = options?.maxVisible ?? 10;

    const fuseOptions: IFuseOptions<T> = {
      keys: keys.map(k => ({ name: k as string })) as any[],
      threshold: options?.threshold ?? 0.3,
      includeScore: true,
      minMatchCharLength: 1,
    };

    this.fuse = new Fuse(items, fuseOptions);
    this.filteredItems = items;
  }

  search(query: string): void {
    this.searchQuery = query;

    if (!query.trim()) {
      this.filteredItems = [...this.items];
    } else {
      const results = this.fuse.search(query);
      this.filteredItems = results.map(r => r.item);
    }

    this.cursorIndex = 0;
    this.selectedIndices.clear();
  }

  getSearchQuery(): string {
    return this.searchQuery;
  }

  moveUp(): void {
    if (this.cursorIndex > 0) this.cursorIndex--;
  }

  moveDown(): void {
    const max = Math.min(this.filteredItems.length, this.maxVisible) - 1;
    if (this.cursorIndex < max) this.cursorIndex++;
  }

  toggleSelection(): void {
    if (this.selectedIndices.has(this.cursorIndex)) {
      this.selectedIndices.delete(this.cursorIndex);
    } else {
      this.selectedIndices.add(this.cursorIndex);
    }
  }

  selectAll(): void {
    const displayCount = Math.min(this.filteredItems.length, this.maxVisible);
    for (let i = 0; i < displayCount; i++) {
      this.selectedIndices.add(i);
    }
  }

  clearSelection(): void {
    this.selectedIndices.clear();
  }

  getSelectedItems(): T[] {
    return Array.from(this.selectedIndices)
      .map(i => this.filteredItems[i])
      .filter(Boolean);
  }

  getDisplayItems(): T[] {
    return this.filteredItems.slice(0, this.maxVisible);
  }

  getCursorIndex(): number {
    return this.cursorIndex;
  }

  getSelectionCount(): number {
    return this.selectedIndices.size;
  }

  getTotalCount(): number {
    return this.filteredItems.length;
  }

  hasSelection(): boolean {
    return this.selectedIndices.size > 0;
  }

  reset(): void {
    this.searchQuery = '';
    this.filteredItems = [...this.items];
    this.selectedIndices.clear();
    this.cursorIndex = 0;
  }
}

// -----------------------------------------------------------------------------
// SourcePickerComponent - pi-tui compliant
// -----------------------------------------------------------------------------

type Done = (items: SourceDoc[] | undefined) => void;

export class SourcePickerComponent implements Component, Focusable {
  focused = false;

  // Caching
  private cachedWidth?: number;
  private cachedLines?: string[];
  private cachedVersion = -1;
  private version = 0;

  // Constants
  private static readonly MIN_WIDTH = 60;
  private static readonly MAX_VISIBLE = 10;

  constructor(
    private tui: TUI,
    private theme: Theme,
    private state: SourcePickerState<SourceDoc>,
    private done: Done
  ) {}

  handleInput(data: string): void {
    if (matchesKey(data, Key.escape)) {
      this.done(undefined);
      return;
    }

    if (matchesKey(data, Key.enter)) {
      const selected = this.state.getSelectedItems();
      if (selected.length > 0) {
        this.done(selected);
      }
      return;
    }

    if (matchesKey(data, Key.up) || matchesKey(data, Key.ctrl("p"))) {
      this.state.moveUp();
      this.invalidate();
      this.tui.requestRender();
      return;
    }

    if (matchesKey(data, Key.down) || matchesKey(data, Key.ctrl("n"))) {
      this.state.moveDown();
      this.invalidate();
      this.tui.requestRender();
      return;
    }

    if (data === ' ' || data === 'space') {
      this.state.toggleSelection();
      this.invalidate();
      this.tui.requestRender();
      return;
    }

    if (matchesKey(data, Key.ctrl("a"))) {
      this.state.selectAll();
      this.invalidate();
      this.tui.requestRender();
      return;
    }

    if (matchesKey(data, Key.backspace)) {
      const query = this.state.getSearchQuery();
      this.state.search(query.slice(0, -1));
      this.invalidate();
      this.tui.requestRender();
      return;
    }

    // Text input for search
    if (data.length === 1 && data.charCodeAt(0) >= 32 && data.charCodeAt(0) <= 126) {
      this.state.search(this.state.getSearchQuery() + data);
      this.invalidate();
      this.tui.requestRender();
      return;
    }
  }

  render(width: number): string[] {
    const effectiveWidth = Math.max(SourcePickerComponent.MIN_WIDTH, width);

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
    const innerW = Math.max(0, width - 2);

    // Header with search box
    const searchQuery = this.state.getSearchQuery();
    const searchBox = searchQuery || 'type to filter...';
    const searchPlaceholder = `[${searchBox}]`;
    const countText = `${this.state.getSelectionCount()} selected`;
    
    const searchLine = truncateToWidth(searchPlaceholder, innerW - 10) + " ".repeat(5) + countText;
    lines.push(header("Select sources", width, this.theme));
    lines.push(row(searchLine, width, this.theme));
    lines.push(separator(width, this.theme));

    // Source list
    const displayItems = this.state.getDisplayItems();
    const cursorIndex = this.state.getCursorIndex();
    const totalCount = this.state.getTotalCount();

    for (let i = 0; i < displayItems.length; i++) {
      const item = displayItems[i];
      const isCursor = i === cursorIndex;
      const isSelected = this.state.getSelectedItems().includes(item);

      const marker = isSelected 
        ? this.theme.fg("success", MARKERS.selected + " ") 
        : this.theme.fg("muted", MARKERS.unselected + " ");

      const titleWidth = innerW - 8; // Account for marker and padding
      const title = truncateMiddle(item.title, titleWidth - 15);
      
      const meta = item.year ? ` (${item.year})` : '';
      const metaStyled = this.theme.fg("muted", meta);
      
      const content = marker + title + metaStyled;
      const line = row(content, width, this.theme);

      if (isCursor) {
        lines.push(this.theme.bg("selectedBg", line));
      } else {
        lines.push(line);
      }
    }

    // Fill empty space
    const emptyCount = Math.max(0, SourcePickerComponent.MAX_VISIBLE - displayItems.length);
    for (let i = 0; i < emptyCount; i++) {
      lines.push(emptyLine(width, this.theme));
    }

    // Separator with stats
    lines.push(separator(width, this.theme));

    // Status line: total results + selection count
    const statsText = `${totalCount} results`;
    lines.push(row(statsText, width, this.theme));

    // Key hints
    lines.push(keys([
      { key: "\u2191\u2193", label: "navigate" },
      { key: "Space", label: "select" },
      { key: "Enter", label: "confirm" },
      { key: "Esc", label: "cancel" },
    ], width, this.theme));

    // Footer
    lines.push(footer("", width, this.theme));

    return lines;
  }
}

// -----------------------------------------------------------------------------
// Factory function
// -----------------------------------------------------------------------------

export function createSourcePicker(
  tui: TUI,
  theme: Theme,
  items: SourceDoc[],
  done: Done
): SourcePickerComponent {
  const state = new SourcePickerState<SourceDoc>(items, ['title', 'authors', 'tags']);
  return new SourcePickerComponent(tui, theme, state, done);
}