/**
 * DECA Migration Watcher
 * Watches for database migration file changes
 */

import * as chokidar from 'chokidar';
import * as fs from 'fs';
import * as path from 'path';
import { MigrationInfo, WATCH_PATTERNS, IGNORE_PATTERNS } from './types.js';

// Table extraction patterns
const TABLE_PATTERNS = [
  /\.from\s*\(\s*['"`](\w+)['"`]\s*\)/g,           // Supabase .from('table')
  /prisma\.(\w+)\./g,                               // Prisma prisma.table.
  /ALTER\s+TABLE\s+['"`]?(\w+)['"`]?/gi,           // ALTER TABLE table
  /CREATE\s+TABLE\s+['"`]?(\w+)['"`]?/gi,          // CREATE TABLE table
  /DROP\s+TABLE\s+['"`]?(\w+)['"`]?/gi,            // DROP TABLE table
  /INSERT\s+INTO\s+['"`]?(\w+)['"`]?/gi,           // INSERT INTO table
  /UPDATE\s+['"`]?(\w+)['"`]?\s+SET/gi,            // UPDATE table SET
  /createTable\s*\(\s*['"`](\w+)['"`]/g,           // createTable('table')
  /dropTable\s*\(\s*['"`](\w+)['"`]/g,             // dropTable('table')
  /model\s+(\w+)\s*\{/g                             // Prisma model
];

export class MigrationWatcher {
  private watcher: chokidar.FSWatcher | null = null;
  private pendingMigrations: Map<string, MigrationInfo> = new Map();
  private workspacePath: string;
  private onMigrationCallback: ((info: MigrationInfo) => void) | null = null;

  constructor(workspacePath: string) {
    this.workspacePath = workspacePath;
  }

  /**
   * Start watching for migrations
   */
  start(callback?: (info: MigrationInfo) => void): void {
    this.onMigrationCallback = callback || null;
    
    this.watcher = chokidar.watch(WATCH_PATTERNS, {
      cwd: this.workspacePath,
      ignoreInitial: true,
      persistent: true,
      ignored: IGNORE_PATTERNS
    });

    this.watcher.on('add', (path: string) => this.onMigrationDetected(path, 'created'));
    this.watcher.on('change', (path: string) => this.onMigrationDetected(path, 'modified'));
    this.watcher.on('unlink', (path: string) => this.onMigrationDetected(path, 'deleted'));
    
    console.error(`[DECA Watcher] Watching for migrations in ${this.workspacePath}`);
  }

  /**
   * Stop watching
   */
  stop(): void {
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
    }
  }

  /**
   * Handle migration file detection
   */
  private onMigrationDetected(filePath: string, action: MigrationInfo['action']): void {
    const tables = this.extractTablesFromFile(filePath);
    
    const info: MigrationInfo = {
      path: filePath,
      action,
      tables,
      timestamp: new Date(),
      impactAnalyzed: false
    };
    
    if (action !== 'deleted') {
      this.pendingMigrations.set(filePath, info);
    } else {
      this.pendingMigrations.delete(filePath);
    }

    if (this.onMigrationCallback) {
      this.onMigrationCallback(info);
    }
    
    console.error(`[DECA Watcher] Migration ${action}: ${filePath}`);
    if (tables.length > 0) {
      console.error(`[DECA Watcher] Tables affected: ${tables.join(', ')}`);
    }
  }

  /**
   * Extract table names from a migration file
   */
  private extractTablesFromFile(filePath: string): string[] {
    const tables: string[] = [];
    const fullPath = path.join(this.workspacePath, filePath);
    
    if (!fs.existsSync(fullPath)) return tables;
    
    try {
      const content = fs.readFileSync(fullPath, 'utf-8');
      
      for (const pattern of TABLE_PATTERNS) {
        let match;
        pattern.lastIndex = 0; // Reset regex state
        while ((match = pattern.exec(content)) !== null) {
          const table = match[1];
          if (!tables.includes(table)) {
            tables.push(table);
          }
        }
      }
    } catch (err) {
      console.error(`[DECA Watcher] Error reading file ${filePath}:`, err);
    }
    
    return tables;
  }

  /**
   * Get all pending migrations
   */
  getPendingMigrations(): MigrationInfo[] {
    return Array.from(this.pendingMigrations.values());
  }

  /**
   * Mark a migration as analyzed
   */
  markAsAnalyzed(filePath: string): boolean {
    const info = this.pendingMigrations.get(filePath);
    if (info) {
      info.impactAnalyzed = true;
      return true;
    }
    return false;
  }

  /**
   * Clear all pending migrations
   */
  clearPending(): void {
    this.pendingMigrations.clear();
  }
}

