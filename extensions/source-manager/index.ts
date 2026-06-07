// ============================================================================
// Source Manager Extension
// ============================================================================
// Thin extension wrapper - just registers commands and orchestrates UI
// All library logic is in lib/
// ============================================================================

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { TUI, Component, KeybindingsManager } from "@earendil-works/pi-tui";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { join } from "node:path";
import { existsSync, readdirSync, unlinkSync } from "node:fs";

import {
  // Providers
  ZoteroProvider,
  getZoteroConfigFromEnv,
  validateZoteroConfig,
  ObsidianProvider,
  getObsidianVaultFromEnv,
  
  // Import
  importSources,
  
  // UI Components
  FolderPickerState,
  FolderPickerComponent,
  pickFolder,
  SourcePickerState,
  SourcePickerComponent,
  SelectionSummaryComponent,
  createSelectionSummary,
  ImportProgressComponent,
  createImportProgress,
  
  // Types
  type SourceDoc,
  type ImportProgress,
  type ItemResult,
} from './lib/index.js';

// ============================================================================
// Extension State
// ============================================================================

interface ExtensionState {
  defaultDestination: string;
  lastDestination: string;
}

const state: ExtensionState = {
  defaultDestination: 'sources',
  lastDestination: 'sources',
};

// ============================================================================
// Cache Directory
// ============================================================================

function getCacheDir(): string {
  const base = process.env.PI_CODING_AGENT_DIR
    || process.env.HOME
    || process.env.USERPROFILE
    || '';
  return join(base, 'cache', 'source-manager');
}

// ============================================================================
// UI Context Type
// ============================================================================

type UICustom = <T>(
  factory: (tui: TUI, theme: Theme, kb: KeybindingsManager, done: (result: T) => void) => Component | Promise<Component>,
  options?: {
    overlay?: boolean;
    overlayOptions?: {
      anchor?: string;
      minWidth?: number;
      visible?: (w: number) => boolean;
    };
  }
) => Promise<T>;

// ============================================================================
// Helper: Show source picker
// ============================================================================

async function showSourcePicker(
  ctx: any,
  items: SourceDoc[]
): Promise<SourceDoc[] | undefined> {
  const ui = ctx.ui as { custom: UICustom };
  return ui.custom<SourceDoc[] | undefined>((tui: TUI, theme: Theme, _kb: KeybindingsManager, done: (result: SourceDoc[] | undefined) => void) => {
    const pickerState = new SourcePickerState(items, ['title', 'authors', 'tags']);
    return new SourcePickerComponent(tui, theme, pickerState, done);
  }, {
    overlay: true,
    overlayOptions: {
      anchor: "center",
      minWidth: 60,
      visible: (w: number) => w >= 60,
    },
  });
}

// ============================================================================
// Helper: Show selection summary
// ============================================================================

async function showSelectionSummary(
  ctx: any,
  items: SourceDoc[],
  onConfirm: () => void,
  onBack: () => void
): Promise<void> {
  const ui = ctx.ui as { custom: UICustom };
  await ui.custom<void>((tui: TUI, theme: Theme, _kb: KeybindingsManager, _done: () => void) => {
    const component = createSelectionSummary(tui, theme, items, onConfirm, onBack);
    return {
      render(width: number) { return component.render(width); },
      invalidate() { component.invalidate(); },
      handleInput(data: string) { component.handleInput(data); },
      dispose() { component.dispose?.(); },
    };
  }, {
    overlay: true,
    overlayOptions: {
      anchor: "center",
      minWidth: 50,
      visible: (w: number) => w >= 50,
    },
  });
}

// ============================================================================
// Helper: Run import with progress
// ============================================================================

async function runImport(
  ctx: any,
  provider: any,
  items: SourceDoc[],
  destPath: string
): Promise<{ imported: number; skipped: number; failed: number }> {
  const results: ItemResult[] = [];
  const ui = ctx.ui as { custom: UICustom };

  return ui.custom<{ imported: number; skipped: number; failed: number }>(
    (tui: TUI, theme: Theme, _kb: KeybindingsManager, done: (result: { imported: number; skipped: number; failed: number }) => void) => {
      const progressComponent = createImportProgress(tui, theme);
      
      // Start animation while waiting
      progressComponent.startAnimation();

      // Run import
      importSources(provider, items, {
        destPath,
        onProgress: (progress) => {
          progressComponent.setProgress(progress);
        },
        onItemComplete: (item, result) => {
          progressComponent.addResult(result, item.title);
          results.push(result);
        },
      }).then((summary) => {
        progressComponent.stopAnimation();
        done(summary);
      }).catch((_error) => {
        progressComponent.stopAnimation();
        // Return failed summary
        done({
          imported: 0,
          skipped: 0,
          failed: items.length,
        });
      });

      return progressComponent;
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

// ============================================================================
// Extension Setup
// ============================================================================

export default function (pi: ExtensionAPI) {
  
  // ---------------------------------------------------------------------------
  // /source-add-zotero
  // ---------------------------------------------------------------------------
  
  pi.registerCommand('source-add-zotero', {
    description: 'Add sources from Zotero library',
    async handler(_args, ctx) {
      // Check config
      const config = getZoteroConfigFromEnv();
      if (!config) {
        ctx.ui.notify(
          'Zotero not configured.\n\nSet:\n  ZOTERO_API_KEY=your-key\n  ZOTERO_LIBRARY_ID=1234567',
          'error'
        );
        return;
      }

      try {
        validateZoteroConfig(config);
      } catch (e) {
        ctx.ui.notify(`Invalid config: ${(e as Error).message}`, 'error');
        return;
      }

      ctx.ui.setStatus('source-manager', 'Loading Zotero library...');

      try {
        // Create provider and fetch items
        const cacheDir = getCacheDir();
        const provider = new ZoteroProvider(config, cacheDir);
        const items = await provider.fetchIndex();

        if (items.length === 0) {
          ctx.ui.notify('No items in library', 'info');
          return;
        }

        // Show source picker
        const selected = await showSourcePicker(ctx, items);

        if (!selected || selected.length === 0) {
          ctx.ui.notify('Cancelled', 'info');
          ctx.ui.setStatus('source-manager', undefined);
          return;
        }

        // Show selection summary
        let confirmed = false;
        let currentSelection = selected;
        
        while (!confirmed) {
          await showSelectionSummary(
            ctx,
            currentSelection,
            () => { confirmed = true; },
            async () => {
              // Go back to source picker
              const reSelect = await showSourcePicker(ctx, items);
              if (!reSelect || reSelect.length === 0) {
                ctx.ui.notify('Cancelled', 'info');
                ctx.ui.setStatus('source-manager', undefined);
                return;
              }
              currentSelection = reSelect;
            }
          );

          if (!confirmed) {
            // User went back, loop will show new selection
            if (currentSelection === selected) {
              // Was already the original, means they cancelled
              ctx.ui.notify('Cancelled', 'info');
              ctx.ui.setStatus('source-manager', undefined);
              return;
            }
            // Continue loop with new selection
          }
        }

        // Pick destination folder
        const destPath = await pickFolder(ctx, ctx.cwd, state.defaultDestination);
        if (!destPath) {
          ctx.ui.notify('Cancelled', 'info');
          ctx.ui.setStatus('source-manager', undefined);
          return;
        }

        // Run import with progress
        const summary = await runImport(ctx, provider, currentSelection, destPath);

        // Show summary
        ctx.ui.notify(
          `Import complete:\n  • ${summary.imported} imported\n  • ${summary.skipped} skipped\n  • ${summary.failed} failed`,
          'info'
        );
      } catch (error) {
        ctx.ui.notify(`Failed: ${(error as Error).message}`, 'error');
      } finally {
        ctx.ui.setStatus('source-manager', undefined);
      }
    },
  });

  // ---------------------------------------------------------------------------
  // /source-add-obsidian
  // ---------------------------------------------------------------------------
  
  pi.registerCommand('source-add-obsidian', {
    description: 'Add notes from Obsidian vault',
    async handler(_args, ctx) {
      const vaultPath = getObsidianVaultFromEnv();
      if (!vaultPath) {
        ctx.ui.notify(
          'Obsidian not configured.\n\nSet:\n  OBSIDIAN_VAULT=/path/to/vault',
          'error'
        );
        return;
      }

      ctx.ui.setStatus('source-manager', 'Scanning vault...');

      try {
        const provider = new ObsidianProvider(vaultPath);
        const items = await provider.fetchIndex();

        if (items.length === 0) {
          ctx.ui.notify('No notes in vault', 'info');
          return;
        }

        // Show source picker
        const selected = await showSourcePicker(ctx, items);

        if (!selected || selected.length === 0) {
          ctx.ui.notify('Cancelled', 'info');
          ctx.ui.setStatus('source-manager', undefined);
          return;
        }

        // Pick destination folder
        const destPath = await pickFolder(ctx, ctx.cwd, state.defaultDestination);
        if (!destPath) {
          ctx.ui.notify('Cancelled', 'info');
          ctx.ui.setStatus('source-manager', undefined);
          return;
        }

        // Run import with progress
        const summary = await runImport(ctx, provider, selected, destPath);

        ctx.ui.notify(
          `Import complete:\n  • ${summary.imported} imported\n  • ${summary.skipped} skipped\n  • ${summary.failed} failed`,
          'info'
        );
      } catch (error) {
        ctx.ui.notify(`Failed: ${(error as Error).message}`, 'error');
      } finally {
        ctx.ui.setStatus('source-manager', undefined);
      }
    },
  });

  // ---------------------------------------------------------------------------
  // /source-list
  // ---------------------------------------------------------------------------
  
  pi.registerCommand('source-list', {
    description: 'List imported sources',
    async handler(_args, ctx) {
      const destPath = join(ctx.cwd, state.defaultDestination);
      
      if (!existsSync(destPath)) {
        ctx.ui.notify(`No sources imported yet. "${destPath}" doesn't exist.`, 'info');
        return;
      }

      try {
        const files = readdirSync(destPath).filter(f => f.endsWith('.md'));
        
        if (files.length === 0) {
          ctx.ui.notify('No sources imported yet.', 'info');
          return;
        }

        const lines = [
          '',
          `Sources (${files.length} in ${state.defaultDestination}/)`,
          '',
          ...files.map(f => `  • ${f.replace(/\.md$/, '')}`),
        ];

        ctx.ui.notify(lines.join('\n'), 'info');
      } catch (error) {
        ctx.ui.notify(`Failed: ${(error as Error).message}`, 'error');
      }
    },
  });

  // ---------------------------------------------------------------------------
  // /source-remove
  // ---------------------------------------------------------------------------
  
  pi.registerCommand('source-remove', {
    description: 'Remove a source',
    async handler(_args, ctx) {
      const destPath = join(ctx.cwd, state.defaultDestination);
      
      if (!existsSync(destPath)) {
        ctx.ui.notify('No sources to remove.', 'info');
        return;
      }

      try {
        const files = readdirSync(destPath).filter(f => f.endsWith('.md'));
        
        if (files.length === 0) {
          ctx.ui.notify('No sources to remove.', 'info');
          return;
        }

        const options = files.map(f => f.replace(/\.md$/, ''));
        const selected = await ctx.ui.select('Select source to remove:', options);

        if (!selected) return;

        const filePath = join(destPath, `${selected}.md`);
        unlinkSync(filePath);
        
        ctx.ui.notify(`Removed "${selected}"`, 'info');
      } catch (error) {
        ctx.ui.notify(`Failed: ${(error as Error).message}`, 'error');
      }
    },
  });

  // ---------------------------------------------------------------------------
  // /source-refresh
  // ---------------------------------------------------------------------------
  
  pi.registerCommand('source-refresh', {
    description: 'Refresh Zotero cache',
    async handler(_args, ctx) {
      const config = getZoteroConfigFromEnv();
      if (!config) {
        ctx.ui.notify('Zotero not configured', 'error');
        return;
      }

      ctx.ui.setStatus('source-manager', 'Refreshing Zotero cache...');

      try {
        const cacheDir = getCacheDir();
        const provider = new ZoteroProvider(config, cacheDir);
        await provider.refresh();
        
        // Fetch to repopulate
        await provider.fetchIndex();
        
        ctx.ui.notify('Cache refreshed', 'info');
      } catch (error) {
        ctx.ui.notify(`Refresh failed: ${(error as Error).message}`, 'error');
      } finally {
        ctx.ui.setStatus('source-manager', undefined);
      }
    },
  });

  // ---------------------------------------------------------------------------
  // /source-config
  // ---------------------------------------------------------------------------
  
  pi.registerCommand('source-config', {
    description: 'Show source manager configuration',
    async handler(args, ctx) {
      if (args?.startsWith('destination ')) {
        const newDest = args.replace('destination ', '').trim();
        state.defaultDestination = newDest;
        ctx.ui.notify(`Default destination set to: ${newDest}/`, 'info');
      } else {
        const zotero = getZoteroConfigFromEnv();
        const obsidian = getObsidianVaultFromEnv();
        
        ctx.ui.notify(
          `Source Manager Config:\n\n` +
          `Zotero: ${zotero ? `✓ (${zotero.libraryType}/${zotero.libraryId})` : '✗ not configured'}\n` +
          `Obsidian: ${obsidian ? `✓ ${obsidian}` : '✗ not configured'}\n` +
          `Default destination: ${state.defaultDestination}/`,
          'info'
        );
      }
    },
  });
}