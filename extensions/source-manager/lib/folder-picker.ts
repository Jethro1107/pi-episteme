// ============================================================================
// Folder Picker - Flat list of folders in cwd with pi-tui compliance
// ============================================================================

import { readdir, mkdir } from 'node:fs/promises';
import { join, basename } from 'node:path';
import type { Component, Focusable, TUI, KeybindingsManager } from "@earendil-works/pi-tui";
import { matchesKey, Key, visibleWidth, truncateToWidth, CURSOR_MARKER } from "@earendil-works/pi-tui";
import type { Theme } from "@earendil-works/pi-coding-agent";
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
  pad,
} from './render-helpers.js';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface FolderInfo {
  name: string;
  path: string;
}

export interface FolderPickerOptions {
  cwd: string;
  defaultFolder?: string;
  onCreateFolder?: (name: string) => Promise<string>;
}

// -----------------------------------------------------------------------------
// Folder Operations
// -----------------------------------------------------------------------------

export async function getFolders(dirPath: string): Promise<FolderInfo[]> {
  const folders: FolderInfo[] = [];
  
  try {
    const entries = await readdir(dirPath, { withFileTypes: true });
    
    for (const entry of entries) {
      if (entry.isDirectory() && !entry.name.startsWith('.')) {
        folders.push({
          name: entry.name,
          path: join(dirPath, entry.name),
        });
      }
    }
  } catch {
    // Directory doesn't exist
  }
  
  return folders.sort((a, b) => a.name.localeCompare(b.name));
}

export async function createFolder(parentPath: string, name: string): Promise<string> {
  const newPath = join(parentPath, name);
  await mkdir(newPath, { recursive: true });
  return newPath;
}

// -----------------------------------------------------------------------------
// FolderPickerState
// -----------------------------------------------------------------------------

export class FolderPickerState {
  private folders: FolderInfo[] = [];
  private cursorIndex: number = 0;
  private cwd: string;
  private defaultFolder: string;
  private showCreateMode: boolean = false;
  private newFolderName: string = '';

  constructor(options: FolderPickerOptions) {
    this.cwd = options.cwd;
    this.defaultFolder = options.defaultFolder || 'sources';
  }

  async load(): Promise<void> {
    // Add "." as first option for current directory
    this.folders = [{
      name: '.',
      path: this.cwd,
    }];
    
    // Add subfolders
    const subfolders = await getFolders(this.cwd);
    this.folders.push(...subfolders);
    
    // Add default folder if it doesn't exist
    const hasDefault = this.folders.some(f => f.name === this.defaultFolder);
    if (!hasDefault) {
      this.folders.push({
        name: this.defaultFolder,
        path: join(this.cwd, this.defaultFolder),
      });
    }
  }

  moveUp(): void {
    if (this.cursorIndex > 0) this.cursorIndex--;
  }

  moveDown(): void {
    if (this.cursorIndex < this.folders.length - 1) this.cursorIndex++;
  }

  getSelected(): FolderInfo | null {
    return this.folders[this.cursorIndex] || null;
  }

  getCursorIndex(): number {
    return this.cursorIndex;
  }

  getFolders(): FolderInfo[] {
    return this.folders;
  }

  getCwd(): string {
    return this.cwd;
  }

  enterCreateMode(): void {
    this.showCreateMode = true;
    this.newFolderName = '';
  }

  exitCreateMode(): void {
    this.showCreateMode = false;
    this.newFolderName = '';
  }

  setNewFolderName(name: string): void {
    this.newFolderName = name;
  }

  getNewFolderName(): string {
    return this.newFolderName;
  }

  isCreateMode(): boolean {
    return this.showCreateMode;
  }

  async addNewFolder(path: string): Promise<void> {
    const newFolder: FolderInfo = {
      name: basename(path),
      path,
    };
    this.folders.push(newFolder);
    // Sort, keeping "." at position 0
    this.folders = [
      this.folders[0], // Keep "." at top
      ...this.folders.slice(1).sort((a, b) => a.name.localeCompare(b.name))
    ];
    this.cursorIndex = this.folders.findIndex(f => f.path === path);
    this.exitCreateMode();
  }
}

// -----------------------------------------------------------------------------
// FolderPickerComponent - pi-tui compliant component
// -----------------------------------------------------------------------------

type Done = (path: string | undefined) => void;

export class FolderPickerComponent implements Component, Focusable {
  focused = true; // Overlays need to report focused=true to receive input
  
  // Caching
  private cachedWidth?: number;
  private cachedLines?: string[];
  private cachedVersion = -1;
  private version = 0;
  
  // Constants
  private static readonly MAX_VISIBLE = 8;
  private static readonly MIN_WIDTH = 50;

  constructor(
    private tui: TUI,
    private theme: Theme,
    private state: FolderPickerState,
    private done: Done
  ) {}

  handleInput(data: string): void {
    if (!this.focused) return;

    if (matchesKey(data, Key.escape) || matchesKey(data, Key.esc)) {
      this.done(undefined);
      return;
    }

    if (matchesKey(data, Key.enter) || matchesKey(data, Key.return)) {
      if (this.state.isCreateMode()) {
        const name = this.state.getNewFolderName();
        if (name) {
          createFolder(this.state.getCwd(), name).then((newPath) => {
            this.state.addNewFolder(newPath);
            this.done(newPath);
          });
        } else {
          this.state.exitCreateMode();
          this.invalidate();
          this.tui.requestRender();
        }
      } else {
        const selected = this.state.getSelected();
        if (selected) {
          this.done(selected.path);
        }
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

    if (data === 'n' && !this.state.isCreateMode()) {
      this.state.enterCreateMode();
      this.invalidate();
      this.tui.requestRender();
      return;
    }

    // Handle text input in create mode
    if (this.state.isCreateMode()) {
      if (matchesKey(data, Key.backspace)) {
        this.state.setNewFolderName(this.state.getNewFolderName().slice(0, -1));
        this.invalidate();
        this.tui.requestRender();
        return;
      }
      if (data.length === 1 && data.charCodeAt(0) >= 32 && data.charCodeAt(0) <= 126) {
        this.state.setNewFolderName(this.state.getNewFolderName() + data);
        this.invalidate();
        this.tui.requestRender();
        return;
      }
    }
  }

  render(width: number): string[] {
    // Enforce minimum width
    const effectiveWidth = Math.max(FolderPickerComponent.MIN_WIDTH, width);
    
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
    // No cleanup needed for static UI
  }

  private buildLines(width: number): string[] {
    const lines: string[] = [];
    const innerW = Math.max(0, width - 2);

    // Header
    lines.push(header("Select destination", width, this.theme));

    // Current path (truncated to fit)
    const cwd = truncateToWidth(this.state.getCwd(), innerW - 2);
    lines.push(row(cwd, width, this.theme));

    // Separator
    lines.push(separatorBottom(width, this.theme));

    if (this.state.isCreateMode()) {
      // Create folder input mode
      const name = this.state.getNewFolderName();
      const cursor = "_";
      const inputText = `[new folder: ${name}${cursor}]`;
      lines.push(row(truncateToWidth(inputText, innerW - 2), width, this.theme));
    } else {
      // Folder list
      const folders = this.state.getFolders();
      const cursorIndex = this.state.getCursorIndex();
      
      // Calculate visible range (center cursor if possible)
      const maxVisible = FolderPickerComponent.MAX_VISIBLE;
      const start = Math.max(0, Math.min(cursorIndex - Math.floor(maxVisible / 2), folders.length - maxVisible));
      const end = Math.min(start + maxVisible, folders.length);

      for (let i = start; i < end; i++) {
        const folder = folders[i];
        const isCursor = i === cursorIndex;
        const marker = isCursor ? this.theme.fg("accent", MARKERS.cursor + " ") : "  ";
        
        // Special display for current directory
        let name: string;
        if (folder.name === '.') {
          name = '(current directory)';
        } else {
          name = folder.name + '/';
        }
        
        const truncatedName = truncateToWidth(name, innerW - 4);
        const content = marker + truncatedName;
        const line = row(content, width, this.theme);
        
        if (isCursor) {
          lines.push(this.theme.bg("selectedBg", line));
        } else {
          lines.push(line);
        }
      }

      // Fill empty space if needed
      const visibleCount = end - start;
      const emptyCount = Math.max(0, maxVisible - visibleCount);
      for (let i = 0; i < emptyCount; i++) {
        lines.push(emptyLine(width, this.theme));
      }
    }

    // Bottom separator
    lines.push(separator(width, this.theme));

    // Key hints
    if (this.state.isCreateMode()) {
      lines.push(keys([
        { key: "Enter", label: "create" },
        { key: "Esc", label: "cancel" },
      ], width, this.theme));
    } else {
      lines.push(keys([
        { key: "\u2191\u2193", label: "navigate" },
        { key: "Enter", label: "select" },
        { key: "Esc", label: "cancel" },
        { key: "n", label: "new" },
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
// Factory function for easy integration
// -----------------------------------------------------------------------------

type UICustom<T> = (
  factory: (tui: TUI, theme: Theme, kb: KeybindingsManager, done: (result: T) => void) => Component | Promise<Component>,
  options?: any
) => Promise<T>;

export async function pickFolder(
  ctx: any,
  cwd: string,
  defaultFolder: string = 'sources'
): Promise<string | undefined> {
  const state = new FolderPickerState({ cwd, defaultFolder });
  await state.load();

  const ui = ctx.ui as { custom: UICustom<string | undefined> };
  return ui.custom(
    (tui: TUI, theme: Theme, _kb: KeybindingsManager, done: (result: string | undefined) => void) => {
      return new FolderPickerComponent(tui, theme, state, done);
    },
    {
      overlay: true,
      overlayOptions: {
        anchor: "center",
        minWidth: 60,
        visible: (w: number) => w >= 60,
      },
    }
  );
}