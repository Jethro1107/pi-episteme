// ============================================================================
// Git Utilities - Polling for branch and status
// ============================================================================

import { exec } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";

const execAsync = promisify(exec);

// -----------------------------------------------------------------------------
// Git Info Interface
// -----------------------------------------------------------------------------

export interface GitInfo {
  branch: string | null;
  modified: number;
  untracked: number;
  staged: number;
  clean: boolean;
}

// -----------------------------------------------------------------------------
// Parse .git/HEAD for branch name
// -----------------------------------------------------------------------------

export function getGitBranch(cwd: string): string | null {
  const headPath = join(cwd, ".git", "HEAD");

  if (!existsSync(headPath)) {
    return null;
  }

  try {
    const content = readFileSync(headPath, "utf-8").trim();

    // Detached HEAD
    if (content.startsWith("ref: ")) {
      const ref = content.slice(5); // Remove "ref: " prefix
      return ref.split("/").slice(-2).join("/"); // Show last 2 segments
    }

    // Short hash for detached state
    return content.slice(0, 7);
  } catch {
    return null;
  }
}

// -----------------------------------------------------------------------------
// Get git status counts
// -----------------------------------------------------------------------------

export async function getGitStatus(cwd: string): Promise<{ modified: number; untracked: number; staged: number }> {
  try {
    // Get porcelain status
    const { stdout } = await execAsync("git status --porcelain", {
      cwd,
      timeout: 2000,
    });

    let modified = 0;
    let untracked = 0;
    let staged = 0;

    for (const line of stdout.split("\n")) {
      if (!line) continue;

      const index = line[0];
      const worktree = line[1];

      if (index === "?" || worktree === "?") untracked++;
      else if (index === "M" || index === "A" || index === "D" || index === "R") staged++;
      if (worktree === "M") modified++;
    }

    return { modified, untracked, staged };
  } catch {
    return { modified: 0, untracked: 0, staged: 0 };
  }
}

// -----------------------------------------------------------------------------
// Get full git info
// -----------------------------------------------------------------------------

export async function getGitInfo(cwd: string): Promise<GitInfo> {
  const branch = getGitBranch(cwd);

  if (!branch) {
    return { branch: null, modified: 0, untracked: 0, staged: 0, clean: true };
  }

  const status = await getGitStatus(cwd);

  return {
    branch,
    modified: status.modified,
    untracked: status.untracked,
    staged: status.staged,
    clean: status.modified === 0 && status.untracked === 0 && status.staged === 0,
  };
}

// -----------------------------------------------------------------------------
// Git Poller Class
// -----------------------------------------------------------------------------

export class GitPoller {
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private currentCwd: string = "";
  private listeners: Set<(info: GitInfo) => void> = new Set();
  private currentInfo: GitInfo = { branch: null, modified: 0, untracked: 0, staged: 0, clean: true };

  start(cwd: string, intervalMs = 3000): void {
    this.stop();
    this.currentCwd = cwd;

    // Initial fetch
    this.poll();

    // Start polling
    this.intervalId = setInterval(() => this.poll(), intervalMs);
  }

  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  onUpdate(callback: (info: GitInfo) => void): () => void {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  getCurrentInfo(): GitInfo {
    return this.currentInfo;
  }

  private async poll(): Promise<void> {
    if (!this.currentCwd) return;

    const info = await getGitInfo(this.currentCwd);

    // Only notify if something changed
    if (
      info.branch !== this.currentInfo.branch ||
      info.modified !== this.currentInfo.modified ||
      info.untracked !== this.currentInfo.untracked ||
      info.staged !== this.currentInfo.staged
    ) {
      this.currentInfo = info;
      this.notifyListeners();
    }
  }

  private notifyListeners(): void {
    for (const listener of this.listeners) {
      try {
        listener(this.currentInfo);
      } catch {
        // Ignore listener errors
      }
    }
  }
}