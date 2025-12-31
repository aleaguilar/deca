/**
 * DECA Watcher I/O Utilities
 * File system operations and source file collection
 */

import * as fs from 'fs';
import * as path from 'path';
import { SOURCE_EXTENSIONS, SOURCE_ROOTS, IGNORE_PATTERNS } from './types.js';

/**
 * Check if a path should be ignored
 */
function shouldIgnore(filePath: string): boolean {
  return IGNORE_PATTERNS.some((pattern: string) => filePath.includes(pattern));
}

/**
 * Recursively walk a directory and collect files
 */
function walkDirectory(dir: string, files: string[]): void {
  if (!fs.existsSync(dir)) return;
  if (shouldIgnore(dir)) return;
  
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    
    if (entry.isDirectory()) {
      walkDirectory(fullPath, files);
    } else if (isSourceFile(entry.name) && !shouldIgnore(fullPath)) {
      files.push(fullPath);
    }
  }
}

/**
 * Check if a filename is a source file
 */
function isSourceFile(filename: string): boolean {
  return SOURCE_EXTENSIONS.some((ext: string) => filename.endsWith(ext));
}

/**
 * Find all source files in the workspace
 */
export function findSourceFiles(workspacePath: string): string[] {
  const files: string[] = [];
  
  for (const root of SOURCE_ROOTS) {
    walkDirectory(path.join(workspacePath, root), files);
  }
  
  return files;
}

/**
 * Read file contents safely
 */
export function readFileContent(filePath: string): string | null {
  if (!fs.existsSync(filePath)) return null;
  
  try {
    return fs.readFileSync(filePath, 'utf-8');
  } catch {
    return null;
  }
}

