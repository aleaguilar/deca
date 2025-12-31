/**
 * Git Utilities
 * 
 * Extracted from DecaEngine for better modularity.
 * All functions use spawnSync for security (no shell injection).
 */

import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Check if git is available and the workspace is a git repository.
 */
export function isGitAvailable(workspacePath: string): boolean {
  try {
    const result = spawnSync('git', ['--version'], { stdio: 'pipe' });
    if (result.status !== 0) return false;
    return fs.existsSync(path.join(workspacePath, '.git'));
  } catch {
    return false;
  }
}

/**
 * Get the current git branch name
 */
export function getGitBranch(workspacePath: string): string | undefined {
  try {
    const result = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      cwd: workspacePath,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    
    if (result.status !== 0 || !result.stdout) {
      return undefined;
    }
    
    return result.stdout.trim();
  } catch {
    return undefined;
  }
}

/**
 * Get the current git commit hash (short version)
 */
export function getGitCommit(workspacePath: string): string | undefined {
  try {
    const result = spawnSync('git', ['rev-parse', 'HEAD'], {
      cwd: workspacePath,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    
    if (result.status !== 0 || !result.stdout) {
      return undefined;
    }
    
    return result.stdout.trim().slice(0, 8);
  } catch {
    return undefined;
  }
}

/**
 * Get the full git commit hash
 */
export function getGitCommitFull(workspacePath: string): string | undefined {
  try {
    const result = spawnSync('git', ['rev-parse', 'HEAD'], {
      cwd: workspacePath,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    
    if (result.status !== 0 || !result.stdout) {
      return undefined;
    }
    
    return result.stdout.trim();
  } catch {
    return undefined;
  }
}

/**
 * Get the short git commit hash (12 chars) for signing
 */
export function getGitCommitForSigning(workspacePath: string): string {
  try {
    const result = spawnSync('git', ['rev-parse', 'HEAD'], {
      cwd: workspacePath,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    
    if (result.status !== 0 || !result.stdout) {
      return 'no-git';
    }
    
    return result.stdout.trim().slice(0, 12);
  } catch {
    return 'no-git';
  }
}

/**
 * Get file change count from git log
 */
export function getFileChangeCount(workspacePath: string, filePath: string, days: number = 30): number {
  try {
    const result = spawnSync('git', [
      'log',
      `--since=${days} days ago`,
      '--oneline',
      '--',
      filePath
    ], {
      cwd: workspacePath,
      encoding: 'utf-8'
    });

    if (result.error || result.status !== 0) {
      return 0;
    }

    const stdout = result.stdout || '';
    const lines = stdout.split('\n').filter(line => line.trim().length > 0);
    return lines.length;
  } catch {
    return 0;
  }
}

/**
 * Get list of changed files in the working directory
 */
export function getChangedFiles(workspacePath: string): string[] {
  try {
    const result = spawnSync('git', ['status', '--porcelain'], {
      cwd: workspacePath,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    
    if (result.status !== 0 || !result.stdout) {
      return [];
    }
    
    return result.stdout
      .split('\n')
      .filter(line => line.trim())
      .map(line => line.slice(3)); // Remove status prefix (e.g., " M ", "?? ")
  } catch {
    return [];
  }
}

/**
 * Get diff for a specific file
 */
export function getFileDiff(workspacePath: string, filePath: string): string {
  try {
    const result = spawnSync('git', ['diff', filePath], {
      cwd: workspacePath,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    
    if (result.status !== 0) {
      return '';
    }
    
    return result.stdout || '';
  } catch {
    return '';
  }
}

/**
 * Create a git worktree
 */
export function createWorktree(workspacePath: string, worktreePath: string, branchName: string): boolean {
  try {
    const result = spawnSync('git', ['worktree', 'add', worktreePath, '-b', branchName], {
      cwd: workspacePath,
      stdio: 'ignore'
    });
    return result.status === 0;
  } catch {
    return false;
  }
}

/**
 * Remove a git worktree
 */
export function removeWorktree(workspacePath: string, worktreePath: string): boolean {
  try {
    const result = spawnSync('git', ['worktree', 'remove', worktreePath, '--force'], {
      cwd: workspacePath,
      stdio: 'ignore'
    });
    return result.status === 0;
  } catch {
    return false;
  }
}

/**
 * Delete a git branch
 */
export function deleteBranch(workspacePath: string, branchName: string): boolean {
  try {
    const result = spawnSync('git', ['branch', '-D', branchName], {
      cwd: workspacePath,
      stdio: 'ignore'
    });
    return result.status === 0;
  } catch {
    return false;
  }
}

/**
 * Merge a branch into the current branch
 */
export function mergeBranch(workspacePath: string, branchName: string): { success: boolean; output: string } {
  try {
    const result = spawnSync('git', ['merge', branchName], {
      cwd: workspacePath,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    
    return {
      success: result.status === 0,
      output: result.stdout || result.stderr || ''
    };
  } catch (error) {
    return {
      success: false,
      output: String(error)
    };
  }
}

// ============================================================================
// GIT LOG PARSING (v0.8.0 - for DEV_LOG auto-fill)
// ============================================================================

/**
 * Commit information from git log
 */
export interface GitCommitInfo {
  hash: string;
  shortHash: string;
  author: string;
  date: string;
  subject: string;
  files: string[];
}

/**
 * Get commits since a specific date
 * Returns parsed commit info with changed files
 */
export function getCommitsSince(
  workspacePath: string, 
  since: string | Date,
  maxCommits: number = 50
): GitCommitInfo[] {
  try {
    // Format date for git
    const sinceDate = since instanceof Date ? since.toISOString() : since;
    
    // Custom format: hash|author|date|subject
    // Using \x1f (unit separator) as delimiter to avoid issues with special chars
    const result = spawnSync('git', [
      'log',
      `--since=${sinceDate}`,
      `--max-count=${maxCommits}`,
      '--pretty=format:%H%x1f%an%x1f%aI%x1f%s',
      '--date=iso'
    ], {
      cwd: workspacePath,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    
    if (result.status !== 0 || !result.stdout?.trim()) {
      return [];
    }
    
    const commits: GitCommitInfo[] = [];
    const lines = result.stdout.trim().split('\n');
    
    for (const line of lines) {
      if (!line.trim()) continue;
      
      const [hash, author, date, subject] = line.split('\x1f');
      if (!hash) continue;
      
      // Get files changed in this commit
      const files = getCommitFiles(workspacePath, hash);
      
      commits.push({
        hash,
        shortHash: hash.slice(0, 8),
        author: author || 'Unknown',
        date: date || new Date().toISOString(),
        subject: subject || 'No message',
        files
      });
    }
    
    return commits;
  } catch {
    return [];
  }
}

/**
 * Get files changed in a specific commit
 */
export function getCommitFiles(workspacePath: string, commitHash: string): string[] {
  try {
    const result = spawnSync('git', [
      'diff-tree',
      '--no-commit-id',
      '--name-only',
      '-r',
      commitHash
    ], {
      cwd: workspacePath,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    
    if (result.status !== 0 || !result.stdout) {
      return [];
    }
    
    return result.stdout
      .split('\n')
      .map(f => f.trim())
      .filter(f => f.length > 0);
  } catch {
    return [];
  }
}

/**
 * Get the last commit date for reference
 */
export function getLastCommitDate(workspacePath: string): Date | null {
  try {
    const result = spawnSync('git', [
      'log',
      '-1',
      '--pretty=format:%aI'
    ], {
      cwd: workspacePath,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    
    if (result.status !== 0 || !result.stdout) {
      return null;
    }
    
    return new Date(result.stdout.trim());
  } catch {
    return null;
  }
}

