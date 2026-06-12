// ============================================================================
// Source List Picker - View and select imported sources
// ============================================================================

import type { Component, Focusable, TUI } from "@earendil-works/pi-tui";
import { matchesKey, Key, truncateToWidth, CURSOR_MARKER } from "@earendil-works/pi-tui";
import type { Theme } from "@earendil-works/pi-coding-agent";
import type { SourceDoc } from './types.js';
import { 
  row, 
  header, 
  footer, 
  separator,
  keys,
  MARKERS,
  truncateMiddle,
} from './render-helpers.js';

// -----------------------------------------------------------------------------
// ImportedSource - Represents a file in the destination folder
// -----------------------------------------------------------------------------

export interface ImportedSource {
  filename: string;  // e.g., "paper-title-2023"
  path: string;
  title: string;      // extracted from frontmatter or filename
  date?: string;      // from frontmatter
}

// -----------------------------------------------------------------------------
// SourceListPickerState
// -----------------------------------------------------------------------------

export class SourceListPickerState {
  private sources: ImportedSource[] = [];
  private cursorIndex: number = 0;
  private selectedIndices: Set<number> = new Set();

  setSources(sources: ImportedSource[]): void {
    this.sources = sources;
    this.cursorIndex = 0;
    this.selectedIndices.clear();
  }

  getSources(): ImportedSource[] {
    return this.sources;
  }

  getDisplaySources(): ImportedSource[] {
    return this.sources.slice(0, 12); // Max visible
  }

  getCursorIndex(): number {
    return this.cursorIndex;
  }

  moveUp(): void {
    if (this.cursorIndex > 0) this.cursorIndex--;
  }

  moveDown(): void {
    if (this.cursorIndex < this.sources.length - 1) this.cursorIndex++;
  }

  toggleSelection(): void {
    if (this.selectedIndices.has(this.cursorIndex)) {
      this.selectedIndices.delete(this.cursorIndex);
    } else {
      this.selectedIndices.add(this.cursorIndex);
    }
  }

  selectAll(): void {
    for (let i = 0; i < this.sources.length; i++) {
      this.selectedIndices.add(i);
    }
  }

  getSelectedSources(): ImportedSource[] {
    return Array.from(this.selectedIndices)
      .map(i => this.sources[i])
      .filter(Boolean);
  }

  getSelectionCount(): number {
    return this.selectedIndices.size;
  }

  hasSelection(): boolean {
    return this.selectedIndices.size > 0;
  }

  isSelected(index: number): boolean {
    return this.selectedIndices.has(index);
  }
}

// -----------------------------------------------------------------------------
// SourceListPickerComponent
// -----------------------------------------------------------------------------

type Done = (selected: ImportedSource[] | undefined) => void;
type Mode = 'view' | 'select'; // view = just browse, select = multi-select for removal

export class SourceListPickerComponent implements Component, Focusable {
  focused = true; // Overlays need to report focused=true to receive input

  // Caching
  private cachedWidth?: number;
  private cachedLines?: string[];
  private cachedVersion = -1;
  private version = 0;

  // Constants
  private static readonly MIN_WIDTH = 50;
  private static readonly MAX_VISIBLE = 12;

  constructor(
    private tui: TUI,
    private theme: Theme,
    private state: SourceListPickerState,
    private mode: Mode,
    private done: Done
  ) {}

  handleInput(data: string): void {
    if (!this.focused) return;

    // Escape - cancel and close
    if (matchesKey(data, Key.escape) || matchesKey(data, Key.esc)) {
      this.done(undefined);
      return;
    }

    // Enter - confirm
    if (matchesKey(data, Key.enter) || matchesKey(data, Key.return)) {
      if (this.mode === 'select' && this.state.hasSelection()) {
        this.done(this.state.getSelectedSources());
      } else {
        // In view mode, Enter just closes (or could show details)
        this.done([]);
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

    // Ctrl+S - toggle selection (for select mode)
    if (matchesKey(data, Key.ctrl("s")) && this.mode === 'select') {
      this.state.toggleSelection();
      this.invalidate();
      this.tui.requestRender();
      return;
    }

    // Ctrl+A - select all (for select mode)
    if (matchesKey(data, Key.ctrl("a")) && this.mode === 'select') {
      this.state.selectAll();
      this.invalidate();
      this.tui.requestRender();
      return;
    }
  }

  render(width: number): string[] {
    const effectiveWidth = Math.max(SourceListPickerComponent.MIN_WIDTH, width);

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

    // Header
    const title = this.mode === 'select' 
      ? `Remove sources (${this.state.getSelectionCount()} selected)` 
      : 'Imported sources';
    lines.push(header(title, width, this.theme));
    
    lines.push(separator(width, this.theme));

    // Source list
    const displaySources = this.state.getDisplaySources();
    const cursorIndex = this.state.getCursorIndex();
    const totalCount = this.state.getSources().length;

    if (displaySources.length === 0) {
      lines.push(row(this.theme.fg("muted", "No sources imported yet"), width, this.theme));
    } else {
      for (let i = 0; i < displaySources.length; i++) {
        const source = displaySources[i];
        const actualIndex = i; // Display from start
        const isCursor = actualIndex === cursorIndex;
        const isSelected = this.state.isSelected(actualIndex);

        // Selection marker
        let marker: string;
        if (this.mode === 'select') {
          marker = isSelected 
            ? this.theme.fg("success", MARKERS.selected + " ") 
            : this.theme.fg("muted", MARKERS.unselected + " ");
        } else {
          marker = isCursor ? this.theme.fg("accent", MARKERS.cursor + " ") : "  ";
        }

        // Title with optional date
        const displayTitle = truncateMiddle(source.title || source.filename, innerW - 6);
        let content = marker + displayTitle;
        if (source.date) {
          content += this.theme.fg("muted", ` (${source.date})`);
        }

        const line = row(content, width, this.theme);

        if (isCursor) {
          lines.push(this.theme.bg("selectedBg", line));
        } else {
          lines.push(line);
        }
      }

      // Show total count if more than visible
      if (totalCount > SourceListPickerComponent.MAX_VISIBLE) {
        lines.push(row(this.theme.fg("muted", `  ... and ${totalCount - SourceListPickerComponent.MAX_VISIBLE} more`), width, this.theme));
      }
    }

    // Bottom separator
    lines.push(separator(width, this.theme));

    // Status line
    lines.push(row(`${totalCount} source${totalCount !== 1 ? 's' : ''}`, width, this.theme));

    // Key hints
    if (this.mode === 'select') {
      lines.push(keys([
        { key: "\u2191\u2193", label: "navigate" },
        { key: "Ctrl+S", label: "select" },
        { key: "Enter", label: "remove" },
        { key: "Esc", label: "cancel" },
      ], width, this.theme));
    } else {
      lines.push(keys([
        { key: "\u2191\u2193", label: "navigate" },
        { key: "Enter/Esc", label: "close" },
      ], width, this.theme));
    }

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
// Factory functions
// -----------------------------------------------------------------------------

export function createSourceListPicker(
  tui: TUI,
  theme: Theme,
  sources: ImportedSource[],
  mode: Mode,
  done: Done
): SourceListPickerComponent {
  const state = new SourceListPickerState();
  state.setSources(sources);
  return new SourceListPickerComponent(tui, theme, state, mode, done);
}

// -----------------------------------------------------------------------------
// Helper: Parse frontmatter to extract metadata
// -----------------------------------------------------------------------------

import { readFileSync, readdirSync, existsSync } from 'node:fs';

export function loadImportedSources(destPath: string): ImportedSource[] {
  if (!existsSync(destPath)) {
    return [];
  }
  
  try {
    const files = readdirSync(destPath).filter(f => f.endsWith('.md'));
    
    return files.map(filename => {
      const filePath = `${destPath}/${filename}`;
      const title = filename.replace(/\.md$/, '');
      let parsedDate: string | undefined;
      
      try {
        const content = readFileSync(filePath, 'utf-8');
        // Try to extract date from frontmatter
        const dateMatch = content.match(/^date:\s*"?(\d{4})"?/m);
        if (dateMatch) {
          parsedDate = dateMatch[1];
        }
        // Try to extract title from frontmatter
        const titleMatch = content.match(/^title:\s*"?(.+?)"?$/m);
        if (titleMatch) {
          return {
            filename,
            path: filePath,
            title: titleMatch[1],
            date: parsedDate,
          };
        }
      } catch {
        // Ignore read errors
      }
      
      return {
        filename,
        path: filePath,
        title,
        date: parsedDate,
      };
    });
  } catch {
    return [];
  }
}