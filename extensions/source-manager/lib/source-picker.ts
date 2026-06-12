// ============================================================================
// Source Picker - Fuzzy search multi-select with pi-tui compliance
// ============================================================================

import type { Component, Focusable, TUI } from "@earendil-works/pi-tui";
import { matchesKey, Key, visibleWidth, truncateToWidth, CURSOR_MARKER } from "@earendil-works/pi-tui";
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

export class SourcePickerState<T extends { id: string }> {
  private items: T[];
  private filteredItems: T[];
  private fuse: Fuse<T>;
  private searchQuery: string = '';
  private selectedIds: Set<string> = new Set();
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

    // Keep cursor in bounds but DON'T clear selection
    const maxIndex = Math.max(0, this.filteredItems.length - 1);
    this.cursorIndex = Math.min(this.cursorIndex, maxIndex);
    // selectedIds is preserved - selection stays across filter changes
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
    const currentItem = this.filteredItems[this.cursorIndex];
    if (!currentItem) return;

    if (this.selectedIds.has(currentItem.id)) {
      this.selectedIds.delete(currentItem.id);
    } else {
      this.selectedIds.add(currentItem.id);
    }
  }

  selectAll(): void {
    const displayCount = Math.min(this.filteredItems.length, this.maxVisible);
    for (let i = 0; i < displayCount; i++) {
      const item = this.filteredItems[i];
      if (item) this.selectedIds.add(item.id);
    }
  }

  clearSelection(): void {
    this.selectedIds.clear();
  }

  getSelectedItems(): T[] {
    return this.filteredItems.filter(item => this.selectedIds.has(item.id));
  }

  getDisplayItems(): T[] {
    return this.filteredItems.slice(0, this.maxVisible).filter((item): item is T => item !== undefined);
  }

  getCursorIndex(): number {
    return this.cursorIndex;
  }

  getSelectionCount(): number {
    return this.selectedIds.size;
  }

  getTotalCount(): number {
    return this.filteredItems.length;
  }

  hasSelection(): boolean {
    return this.selectedIds.size > 0;
  }

  isItemSelected(item: T): boolean {
    return this.selectedIds.has(item.id);
  }

  reset(): void {
    this.searchQuery = '';
    this.filteredItems = [...this.items];
    this.selectedIds.clear();
    this.cursorIndex = 0;
  }
}

// -----------------------------------------------------------------------------
// SourcePickerComponent - pi-tui compliant
// -----------------------------------------------------------------------------

type Done = (items: SourceDoc[] | undefined) => void;

export class SourcePickerComponent implements Component, Focusable {
  focused = true; // Overlays need to report focused=true to receive input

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
    if (!this.focused) return;

    // Escape - cancel and close
    if (matchesKey(data, Key.escape) || matchesKey(data, Key.esc)) {
      this.done(undefined);
      return;
    }

    // Enter - confirm selection (if any items selected)
    if (matchesKey(data, Key.enter) || matchesKey(data, Key.return)) {
      const selected = this.state.getSelectedItems();
      if (selected.length > 0) {
        this.done(selected);
      }
      return;
    }

    // Arrow up / Ctrl+P - move cursor up
    if (matchesKey(data, Key.up) || matchesKey(data, Key.ctrl("p"))) {
      this.state.moveUp();
      this.invalidate();
      this.tui.requestRender();
      return;
    }

    // Arrow down / Ctrl+N - move cursor down
    if (matchesKey(data, Key.down) || matchesKey(data, Key.ctrl("n"))) {
      this.state.moveDown();
      this.invalidate();
      this.tui.requestRender();
      return;
    }

    // Ctrl+S - toggle selection (not Space, to avoid conflict with typing search queries)
    if (matchesKey(data, Key.ctrl("s"))) {
      this.state.toggleSelection();
      this.invalidate();
      this.tui.requestRender();
      return;
    }

    // Ctrl+A - select all
    if (matchesKey(data, Key.ctrl("a"))) {
      this.state.selectAll();
      this.invalidate();
      this.tui.requestRender();
      return;
    }

    // Backspace - delete last character from search
    if (matchesKey(data, Key.backspace)) {
      const query = this.state.getSearchQuery();
      if (query.length > 0) {
        this.state.search(query.slice(0, -1));
        this.invalidate();
        this.tui.requestRender();
      }
      return;
    }

    // Text input for search (printable characters)
    // Don't add space to search query if it conflicts, but allow it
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
      const isSelected = this.state.isItemSelected(item);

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
      { key: "Ctrl+S", label: "select" },
      { key: "Enter", label: "confirm" },
      { key: "Esc", label: "cancel" },
    ], width, this.theme));

    // Footer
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

export function createSourcePicker(
  tui: TUI,
  theme: Theme,
  items: SourceDoc[],
  done: Done
): SourcePickerComponent {
  const state = new SourcePickerState<SourceDoc>(items, ['title', 'authors', 'tags']);
  return new SourcePickerComponent(tui, theme, state, done);
}