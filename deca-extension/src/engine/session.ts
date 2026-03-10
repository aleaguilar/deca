/**
 * Session Module - DECA Engine
 *
 * Extracted from DecaEngine.ts (v0.9.1)
 * Contains session management functions:
 * - Start/end sessions
 * - Session prompt generation
 * - Sandbox creation/review/merge/discard
 */

import * as fs from 'fs';
import * as path from 'path';
import { spawnSync } from 'child_process';

import * as ConfigUtils from './config';
import * as ScannerUtils from './scanner';
import * as ManifestUtils from './manifest';
import * as BaselineUtils from './baseline';
import * as cryptoUtils from '../utils/crypto';
import * as gitUtils from '../utils/git';
import { safeReadJsonFile, logDebug } from '../utils/errors';

import {
  SessionInfo,
  SessionSnapshot,
  StatusInfo,
  ParsedManifest,
  AuditLogEntry,
} from '../types';
import {
  EXEC_MAX_BUFFER,
} from '../constants';

// ============================================================================
// SESSION START
// ============================================================================

export async function startSession(
  workspacePath: string,
  description?: string,
  getStatusFn?: (workspacePath: string) => Promise<StatusInfo>
): Promise<SessionInfo> {
  const sessionId = cryptoUtils.generateSessionId();
  const startedAt = new Date().toISOString();
  const branch = gitUtils.getGitBranch(workspacePath);
  const baseCommit = gitUtils.getGitCommit(workspacePath);

  const manifestHashes: Record<string, string> = {};
  const fileHashes: Record<string, string> = {};
  const importGraph: Record<string, string[]> = {};

  const contextFiles = ManifestUtils.findContextFiles(workspacePath);
  for (const ctxPath of contextFiles) {
    const relativePath = path.relative(workspacePath, ctxPath);
    manifestHashes[relativePath] = cryptoUtils.hashFile(ctxPath);
  }

  const modules = ScannerUtils.scanModules(workspacePath);
  for (const mod of modules) {
    const fullPath = path.join(workspacePath, mod.path);
    fileHashes[mod.path] = cryptoUtils.hashFile(fullPath);
    importGraph[mod.path] = mod.imports;
  }

  const snapshot: SessionSnapshot = {
    id: sessionId,
    startedAt,
    description,
    branch,
    baseCommit,
    manifestHashes,
    fileHashes,
    importGraph
  };

  // Save current session
  fs.writeFileSync(
    path.join(workspacePath, '.deca_session.json'),
    JSON.stringify(snapshot, null, 2)
  );

  // Append to session history
  const historyPath = path.join(workspacePath, '.deca_sessions.log');
  const historyEntry = `${sessionId} | ${startedAt} | ${branch || 'no-git'} | ${baseCommit || 'no-commit'} | ${description || 'No description'}\n`;
  fs.appendFileSync(historyPath, historyEntry);

  // Generate prompt (need status)
  let prompt = '';
  if (getStatusFn) {
    const status = await getStatusFn(workspacePath);
    prompt = generateSessionPrompt(sessionId, status);

    fs.writeFileSync(
      path.join(workspacePath, 'DECA_SESSION_PROMPT.md'),
      prompt
    );
  }

  // Log to audit trail
  BaselineUtils.appendAuditLog(workspacePath, {
    timestamp: startedAt,
    operation: 'session_start',
    sessionId: sessionId,
    result: 'pass',
    details: {
      moduleCount: Object.keys(fileHashes).length,
      manifestCount: Object.keys(manifestHashes).length
    }
  });

  return { id: sessionId, startedAt, prompt };
}

// ============================================================================
// SESSION PROMPT
// ============================================================================

export function generateSessionPrompt(sessionId: string, status: StatusInfo): string {
  return `# DECA SESSION: ${sessionId}

## ⚠️ AI AGENT INSTRUCTIONS

You are operating under **DECA protocol** for this coding session.

### Before Modifying ANY File:

1. **READ** the \`CONTEXT.yaml\` in that file's directory
2. **CHECK** the \`permissions.allowed_to_modify\` section
3. **VERIFY** your imports are in \`dependencies\`

### If You Need a New Import:

\`\`\`
REQUIRES_MANIFEST_UPDATE:
  file: [path to file]
  new_import: [module name]
  reason: [why this import is needed]
\`\`\`

**STOP and wait for approval before adding the import.**

### Commit Messages:

All commits must include: \`[${sessionId}]\`

Example: \`[${sessionId}] feat: add user dashboard\`

### Current Project Status:

- Modules: ${status.moduleCount}
- Manifests: ${status.manifestCount}
- Baselined Issues: ${status.issueCount}

---

**Please acknowledge the DECA protocol by responding:**

"I acknowledge DECA session ${sessionId}. I will read CONTEXT.yaml before modifying files and request approval for new imports."
`;
}

// ============================================================================
// SESSION END
// ============================================================================

export async function endSession(
  workspacePath: string,
  parseYamlFn: (content: string) => any,
  matchesAnyPatternFn: (filePath: string, patterns: string[]) => boolean
): Promise<{ session: SessionInfo; changes: { files: number; manifests: number }; violations?: string[] }> {
  const sessionPath = path.join(workspacePath, '.deca_session.json');
  let session: SessionSnapshot = {
    id: 'UNKNOWN',
    startedAt: new Date().toISOString(),
    manifestHashes: {},
    fileHashes: {},
    importGraph: {}
  };

  if (fs.existsSync(sessionPath)) {
    session = safeReadJsonFile(sessionPath, session);
  }

  const endState = {
    manifestHashes: {} as Record<string, string>,
    fileHashes: {} as Record<string, string>,
    importGraph: {} as Record<string, string[]>
  };

  const contextFiles = ManifestUtils.findContextFiles(workspacePath);
  for (const ctxPath of contextFiles) {
    const relativePath = path.relative(workspacePath, ctxPath);
    endState.manifestHashes[relativePath] = cryptoUtils.hashFile(ctxPath);
  }

  const modules = ScannerUtils.scanModules(workspacePath);
  for (const mod of modules) {
    const fullPath = path.join(workspacePath, mod.path);
    endState.fileHashes[mod.path] = cryptoUtils.hashFile(fullPath);
    endState.importGraph[mod.path] = mod.imports;
  }

  const changedFiles = Object.keys(endState.fileHashes).filter(
    f => session.fileHashes[f] !== endState.fileHashes[f]
  );
  const changedManifests = Object.keys(endState.manifestHashes).filter(
    f => session.manifestHashes[f] !== endState.manifestHashes[f]
  );

  // SECURITY CHECK: Verify boundary violations
  const violations: string[] = [];
  const config = ConfigUtils.loadConfig(workspacePath);

  if (config.securityLevel !== 'legacy') {
    const coverageMap = ManifestUtils.buildManifestCoverageMap(workspacePath);

    for (const changedFile of changedFiles) {
      let allowed = false;

      for (const [manifestPath, coverage] of coverageMap) {
        if (coverage.coveredFiles.includes(changedFile)) {
          const manifestFullPath = path.join(workspacePath, manifestPath);
          try {
            const manifestContent = fs.readFileSync(manifestFullPath, 'utf-8');
            const manifest = parseYamlFn(manifestContent) as ParsedManifest;
            const allowedPatterns = manifest.permissions?.allowed_to_modify || [];

            if (allowedPatterns.length === 0 || matchesAnyPatternFn(changedFile, allowedPatterns)) {
              allowed = true;
              break;
            }
          } catch (error) {
            logDebug(`Failed to check permissions for ${changedFile} in ${manifestPath}`, {
              error: error instanceof Error ? error.message : String(error)
            });
          }
        }
      }

      if (!allowed) {
        let isCovered = false;
        for (const [_, coverage] of coverageMap) {
          if (coverage.coveredFiles.includes(changedFile)) {
            isCovered = true;
            break;
          }
        }
        if (isCovered) {
          violations.push(`${changedFile} modified but not in allowed_to_modify`);
        }
      }
    }
  }

  // Log to audit trail
  BaselineUtils.appendAuditLog(workspacePath, {
    timestamp: new Date().toISOString(),
    operation: 'session_end',
    sessionId: session.id,
    result: violations.length === 0 ? 'pass' : 'warning',
    details: {
      changedFiles: changedFiles.length,
      changedManifests: changedManifests.length
    },
    violations: violations.length > 0 ? violations : undefined
  });

  // Also write to JSON audit log
  const auditRecord = {
    sessionId: session.id,
    startedAt: session.startedAt,
    endedAt: new Date().toISOString(),
    changedFiles,
    changedManifests,
    violations,
    startState: {
      fileCount: Object.keys(session.fileHashes).length,
      manifestCount: Object.keys(session.manifestHashes).length
    },
    endState: {
      fileCount: Object.keys(endState.fileHashes).length,
      manifestCount: Object.keys(endState.manifestHashes).length
    }
  };

  const auditPath = path.join(workspacePath, '.deca_audit.json');
  let auditLog: any[] = safeReadJsonFile(auditPath, []);
  auditLog.push(auditRecord);
  fs.writeFileSync(auditPath, JSON.stringify(auditLog, null, 2));

  if (fs.existsSync(sessionPath)) {
    fs.unlinkSync(sessionPath);
  }

  const promptPath = path.join(workspacePath, 'DECA_SESSION_PROMPT.md');
  if (fs.existsSync(promptPath)) {
    fs.unlinkSync(promptPath);
  }

  return {
    session: { id: session.id, startedAt: session.startedAt, prompt: '' },
    changes: {
      files: changedFiles.length,
      manifests: changedManifests.length
    },
    violations: violations.length > 0 ? violations : undefined
  };
}

// ============================================================================
// SANDBOX MODE
// ============================================================================

export async function createSandbox(workspacePath: string): Promise<{ path: string; method: 'worktree' | 'copy'; branch?: string }> {
  const config = ConfigUtils.loadConfig(workspacePath);
  const sandboxConfig = config.sandbox;
  const sandboxPath = path.join(workspacePath, '.deca_sandbox');

  if (fs.existsSync(sandboxPath)) {
    fs.rmSync(sandboxPath, { recursive: true, force: true });
  }

  const useWorktree = sandboxConfig?.method === 'worktree' && gitUtils.isGitAvailable(workspacePath);

  if (useWorktree) {
    const timestamp = Date.now();
    const rand = Math.random().toString(36).substring(2, 8);
    const branchName = `deca-session-${timestamp}-${rand}`;

    try {
      const result = spawnSync('git', ['worktree', 'add', sandboxPath, '-b', branchName], {
        cwd: workspacePath,
        stdio: 'ignore',
        shell: false
      });

      if (result.status === 0) {
        return { path: sandboxPath, method: 'worktree', branch: branchName };
      }
    } catch {
      // Fall back to copy
    }
  }

  copyDirectory(workspacePath, sandboxPath, [
    'node_modules',
    '.git',
    '.deca_sandbox',
    'DECA_BASELINE.json',
    '.deca_session.json'
  ]);

  return { path: sandboxPath, method: 'copy' };
}

export function copyDirectory(src: string, dest: string, exclude: string[]): void {
  fs.mkdirSync(dest, { recursive: true });

  const entries = fs.readdirSync(src, { withFileTypes: true });

  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (exclude.some(ex => entry.name === ex || srcPath.includes(ex))) {
      continue;
    }

    if (entry.isDirectory()) {
      copyDirectory(srcPath, destPath, exclude);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

export async function reviewSandbox(workspacePath: string): Promise<{ changedFiles: string[]; diff: string }> {
  const sandboxPath = path.join(workspacePath, '.deca_sandbox');

  if (!fs.existsSync(sandboxPath)) {
    throw new Error('No active sandbox found');
  }

  const isWorktree = fs.existsSync(path.join(sandboxPath, '.git'));

  if (isWorktree) {
    try {
      const diffResult = spawnSync('git', ['diff', 'HEAD'], {
        cwd: sandboxPath,
        encoding: 'utf-8',
        maxBuffer: EXEC_MAX_BUFFER
      });

      const filesResult = spawnSync('git', ['diff', 'HEAD', '--name-only'], {
        cwd: sandboxPath,
        encoding: 'utf-8'
      });

      if (diffResult.status === 0 && filesResult.status === 0) {
        const diff = diffResult.stdout || '';
        const changedFiles = (filesResult.stdout || '').trim().split('\n').filter(Boolean);
        return { changedFiles, diff };
      }
    } catch {
      // Fall through to manual diff
    }
  }

  const changedFiles: string[] = [];
  const diffs: string[] = [];

  const compareDir = (dir: string, relPath: string = '') => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });

    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;

      const sandboxFile = path.join(dir, entry.name);
      const originalFile = path.join(workspacePath, relPath, entry.name);
      const relativePath = path.join(relPath, entry.name).replace(/\\/g, '/');

      if (entry.isDirectory()) {
        compareDir(sandboxFile, relativePath);
      } else {
        const sandboxContent = fs.readFileSync(sandboxFile, 'utf-8');

        if (!fs.existsSync(originalFile)) {
          changedFiles.push(relativePath);
          diffs.push(`+++ ${relativePath} (new file)`);
        } else {
          const originalContent = fs.readFileSync(originalFile, 'utf-8');
          if (sandboxContent !== originalContent) {
            changedFiles.push(relativePath);
            diffs.push(`--- ${relativePath}\n+++ ${relativePath} (modified)`);
          }
        }
      }
    }
  };

  compareDir(sandboxPath);

  return { changedFiles, diff: diffs.join('\n\n') };
}

export async function mergeSandbox(workspacePath: string): Promise<{ mergedFiles: string[] }> {
  const sandboxPath = path.join(workspacePath, '.deca_sandbox');

  if (!fs.existsSync(sandboxPath)) {
    throw new Error('No active sandbox found');
  }

  const { changedFiles } = await reviewSandbox(workspacePath);

  const sessionPath = path.join(workspacePath, '.deca_sandbox_session.json');
  let sandboxSession: { method: 'worktree' | 'copy'; branch?: string } | null = null;

  if (fs.existsSync(sessionPath)) {
    sandboxSession = safeReadJsonFile<{ method: 'worktree' | 'copy'; branch?: string }>(sessionPath, { method: 'copy' });
  }

  if (sandboxSession?.method === 'worktree' && sandboxSession.branch) {
    try {
      const mergeResult = spawnSync('git', ['merge', sandboxSession.branch], {
        cwd: workspacePath,
        stdio: 'inherit',
        shell: false
      });

      if (mergeResult.status !== 0) {
        throw new Error(`git merge failed with status ${mergeResult.status}`);
      }

      spawnSync('git', ['worktree', 'remove', sandboxPath], {
        cwd: workspacePath,
        stdio: 'ignore',
        shell: false
      });

      spawnSync('git', ['branch', '-D', sandboxSession.branch], {
        cwd: workspacePath,
        stdio: 'ignore',
        shell: false
      });
    } catch (err: any) {
      throw new Error(`Merge failed: ${err.message}`);
    }
  } else {
    for (const file of changedFiles) {
      const sandboxFile = path.join(sandboxPath, file);
      const targetFile = path.join(workspacePath, file);

      if (fs.existsSync(sandboxFile)) {
        fs.mkdirSync(path.dirname(targetFile), { recursive: true });
        fs.copyFileSync(sandboxFile, targetFile);
      }
    }

    fs.rmSync(sandboxPath, { recursive: true, force: true });
  }

  if (fs.existsSync(sessionPath)) {
    fs.unlinkSync(sessionPath);
  }

  BaselineUtils.appendAuditLog(workspacePath, {
    timestamp: new Date().toISOString(),
    operation: 'sandbox_merge',
    result: 'pass',
    details: { mergedFiles: changedFiles.length }
  });

  return { mergedFiles: changedFiles };
}

export async function discardSandbox(workspacePath: string): Promise<void> {
  const sandboxPath = path.join(workspacePath, '.deca_sandbox');
  const sessionPath = path.join(workspacePath, '.deca_sandbox_session.json');

  if (!fs.existsSync(sandboxPath)) {
    return;
  }

  let sandboxSession: { method: 'worktree' | 'copy'; branch?: string } | null = null;

  if (fs.existsSync(sessionPath)) {
    sandboxSession = safeReadJsonFile<{ method: 'worktree' | 'copy'; branch?: string }>(sessionPath, { method: 'copy' });
  }

  if (sandboxSession?.method === 'worktree' && sandboxSession.branch) {
    try {
      spawnSync('git', ['worktree', 'remove', sandboxPath, '--force'], {
        cwd: workspacePath,
        stdio: 'ignore',
        shell: false
      });

      spawnSync('git', ['branch', '-D', sandboxSession.branch], {
        cwd: workspacePath,
        stdio: 'ignore',
        shell: false
      });
    } catch {
      fs.rmSync(sandboxPath, { recursive: true, force: true });
    }
  } else {
    fs.rmSync(sandboxPath, { recursive: true, force: true });
  }

  if (fs.existsSync(sessionPath)) {
    fs.unlinkSync(sessionPath);
  }

  BaselineUtils.appendAuditLog(workspacePath, {
    timestamp: new Date().toISOString(),
    operation: 'sandbox_discard',
    result: 'pass',
    details: {}
  });
}
