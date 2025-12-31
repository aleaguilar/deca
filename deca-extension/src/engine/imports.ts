/**
 * DECA Engine - Import Resolution Module
 * Import resolution, reverse dependency graph, and import extraction
 */

import * as fs from 'fs';
import * as path from 'path';
import { DecaConfig, ModuleInfo } from '../types';

/**
 * Resolve an import specifier to a canonical project-relative path.
 * Returns null if the import cannot be resolved (external package or broken).
 */
export function resolveImport(
  importerPath: string, 
  specifier: string, 
  workspacePath: string
): string | null {
  // Skip external packages (no . or @ prefix that's not an alias)
  if (!specifier.startsWith('.') && !specifier.startsWith('@/') && !specifier.startsWith('~/')) {
    return null;
  }

  const importerDir = path.dirname(importerPath);
  let targetPath: string;

  // Handle path aliases
  if (specifier.startsWith('@/')) {
    targetPath = specifier.replace('@/', 'src/');
  } else if (specifier.startsWith('~/')) {
    targetPath = specifier.replace('~/', 'src/');
  } else {
    // Resolve relative path
    targetPath = path.normalize(path.join(importerDir, specifier));
  }

  // Normalize slashes
  targetPath = targetPath.replace(/\\/g, '/');

  // Try to resolve the actual file
  return resolveFilePath(targetPath, workspacePath);
}

/**
 * Resolve a path to an actual file, trying extensions and index files.
 */
export function resolveFilePath(targetPath: string, workspacePath: string): string | null {
  const extensions = ['.ts', '.tsx', '.js', '.jsx'];
  const fullBase = path.join(workspacePath, targetPath);

  // 1. Try exact path (already has extension)
  if (fs.existsSync(fullBase) && fs.statSync(fullBase).isFile()) {
    return targetPath;
  }

  // 2. Try adding extensions
  for (const ext of extensions) {
    const withExt = fullBase + ext;
    if (fs.existsSync(withExt) && fs.statSync(withExt).isFile()) {
      return targetPath + ext;
    }
  }

  // 3. Try index files (if target is a directory or doesn't exist)
  for (const ext of extensions) {
    const indexPath = path.join(fullBase, `index${ext}`);
    if (fs.existsSync(indexPath) && fs.statSync(indexPath).isFile()) {
      return path.join(targetPath, `index${ext}`).replace(/\\/g, '/');
    }
  }

  // Could not resolve
  return null;
}

/**
 * Build the reverse dependency graph (importedBy map).
 * Maps each file to the list of files that import it.
 */
export function buildImportedByGraph(
  workspacePath: string,
  modules: ModuleInfo[],
  extractImportsFn: (fullPath: string) => string[]
): Map<string, Set<string>> {
  const importedBy = new Map<string, Set<string>>();

  for (const mod of modules) {
    const fullPath = path.join(workspacePath, mod.path);
    const imports = extractImportsFn(fullPath);

    for (const specifier of imports) {
      const resolved = resolveImport(mod.path, specifier, workspacePath);
      if (resolved) {
        if (!importedBy.has(resolved)) {
          importedBy.set(resolved, new Set());
        }
        importedBy.get(resolved)!.add(mod.path);
      }
    }
  }

  return importedBy;
}

/**
 * Query: Get all files that import a given file.
 */
export function whatImports(
  filePath: string, 
  importedBy: Map<string, Set<string>>
): string[] {
  const normalized = filePath.replace(/\\/g, '/');
  const importers = importedBy.get(normalized);
  return importers ? [...importers].sort() : [];
}

/**
 * Convert importedBy Map to a plain object for serialization.
 */
export function importedByToObject(importedBy: Map<string, Set<string>>): Record<string, string[]> {
  const obj: Record<string, string[]> = {};
  for (const [file, importers] of importedBy) {
    obj[file] = [...importers].sort();
  }
  return obj;
}

/**
 * Get list of paths we tried when resolving an import (for error messages).
 */
export function getResolutionAttempts(importerPath: string, specifier: string): string[] {
  const attempts: string[] = [];
  const importerDir = path.dirname(importerPath);
  const extensions = ['.ts', '.tsx', '.js', '.jsx'];
  
  let targetPath: string;

  if (specifier.startsWith('@/')) {
    targetPath = specifier.replace('@/', 'src/');
  } else if (specifier.startsWith('~/')) {
    targetPath = specifier.replace('~/', 'src/');
  } else {
    targetPath = path.normalize(path.join(importerDir, specifier)).replace(/\\/g, '/');
  }

  // Exact path
  attempts.push(targetPath);
  
  // With extensions
  for (const ext of extensions) {
    attempts.push(targetPath + ext);
  }
  
  // Index files
  for (const ext of extensions) {
    attempts.push(path.join(targetPath, `index${ext}`).replace(/\\/g, '/'));
  }

  return attempts;
}

