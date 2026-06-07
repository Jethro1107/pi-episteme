// ============================================================================
// Fuzzy List - Search and Filter
// ============================================================================

import Fuse, { type IFuseOptions } from 'fuse.js';
import type { SourceDoc } from './types.js';

const MAX_DISPLAY_ITEMS = 15;

export class FuzzyList<T> {
  private items: T[];
  private filteredItems: T[];
  private fuse: Fuse<T>;
  private searchQuery: string = '';
  private selectedIndices: Set<number> = new Set();
  private cursorIndex: number = 0;
  private keys: (keyof T)[];

  constructor(items: T[], keys: (keyof T)[], options?: { threshold?: number }) {
    this.items = items;
    this.keys = keys;
    
    const fuseOptions: IFuseOptions<T> = {
      keys: keys.map(k => ({ name: k as string })) as any[],
      threshold: options?.threshold ?? 0.3,
      includeScore: true,
      minMatchCharLength: 1,
    };
    
    this.fuse = new Fuse(items, fuseOptions);
    this.filteredItems = items;
  }

  search(query: string): T[] {
    this.searchQuery = query;
    
    if (!query.trim()) {
      this.filteredItems = [...this.items];
    } else {
      const results = this.fuse.search(query);
      this.filteredItems = results.map(r => r.item);
    }
    
    this.cursorIndex = 0;
    this.selectedIndices.clear();
    
    return this.filteredItems;
  }

  getDisplayItems(): T[] {
    return this.filteredItems.slice(0, MAX_DISPLAY_ITEMS);
  }

  getTotalCount(): number {
    return this.filteredItems.length;
  }

  moveUp(): number {
    if (this.cursorIndex > 0) this.cursorIndex--;
    return this.cursorIndex;
  }

  moveDown(): number {
    const maxIndex = Math.min(this.filteredItems.length, MAX_DISPLAY_ITEMS) - 1;
    if (this.cursorIndex < maxIndex) this.cursorIndex++;
    return this.cursorIndex;
  }

  toggleSelection(): void {
    if (this.selectedIndices.has(this.cursorIndex)) {
      this.selectedIndices.delete(this.cursorIndex);
    } else {
      this.selectedIndices.add(this.cursorIndex);
    }
  }

  toggleSelectionAt(index: number): void {
    if (this.selectedIndices.has(index)) {
      this.selectedIndices.delete(index);
    } else {
      this.selectedIndices.add(index);
    }
  }

  selectAll(): void {
    const displayCount = Math.min(this.filteredItems.length, MAX_DISPLAY_ITEMS);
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

  getSelectedIndices(): Set<number> {
    return new Set(this.selectedIndices);
  }

  getCursorIndex(): number {
    return this.cursorIndex;
  }

  hasSelection(): boolean {
    return this.selectedIndices.size > 0;
  }

  getSelectionCount(): number {
    return this.selectedIndices.size;
  }

  getItemCount(): number {
    return this.items.length;
  }

  reset(): void {
    this.searchQuery = '';
    this.filteredItems = [...this.items];
    this.selectedIndices.clear();
    this.cursorIndex = 0;
  }
}

export function createFuzzyList<T>(
  items: T[],
  keys: (keyof T)[],
  options?: { threshold?: number }
): FuzzyList<T> {
  return new FuzzyList(items, keys, options);
}
