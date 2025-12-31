/**
 * Project Root Detection
 * Utilities for finding and validating project roots
 */

import * as fs from 'fs';
import * as path from 'path';

/**
 * Find the project root by walking up the directory tree.
 * Looks for indicators in priority order:
 * 1. DECA_BASELINE.json (existing DECA project - highest priority)
 * 2. .git (git repository root)
 * 3. package.json (Node.js project root)
 * 4. deca.config.json (DECA config file)
 */
export function findProjectRoot(startDir: string): string {
  let currentDir = startDir;
  
  // Walk up the directory tree
  while (currentDir !== path.dirname(currentDir)) {
    // Check for project root indicators (in priority order)
    const indicators = [
      'DECA_BASELINE.json',  // Already a DECA project
      '.git',                // Git repository root
      'package.json',        // Node.js project root
      'deca.config.json',    // DECA config file
    ];
    
    for (const indicator of indicators) {
      const indicatorPath = path.join(currentDir, indicator);
      if (fs.existsSync(indicatorPath)) {
        return currentDir;
      }
    }
    
    // Move up one directory
    currentDir = path.dirname(currentDir);
  }
  
  // No project root found, return original directory
  return startDir;
}

