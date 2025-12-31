/**
 * DECA Watcher Table Detection
 * Detects database table queries in source code
 */

import * as fs from 'fs';
import * as path from 'path';
import { TableQuery } from './types.js';

// ============================================================================
// Pattern Matchers - Each returns a TableQuery or null
// ============================================================================

function matchSupabaseSelect(line: string, relativePath: string, lineNum: number, functionName: string): TableQuery | null {
  const match = line.match(/\.from\s*\(\s*['"`](\w+)['"`]\s*\).*\.select\s*\(\s*['"`]([^'"`]+)['"`]/);
  if (!match) return null;
  
  const [, table, columnsStr] = match;
  const columns = columnsStr.split(',').map(c => c.trim().split(':')[0].trim()).filter(Boolean);
  
  return {
    table,
    columns: columns.length > 0 ? columns : ['*'],
    operation: 'read',
    file: relativePath,
    line: lineNum,
    functionName
  };
}

function matchSupabaseWrite(line: string, relativePath: string, lineNum: number, functionName: string): TableQuery | null {
  const match = line.match(/\.from\s*\(\s*['"`](\w+)['"`]\s*\).*\.(insert|upsert|update|delete)\s*\(/);
  if (!match) return null;
  
  return {
    table: match[1],
    columns: ['*'],
    operation: 'write',
    file: relativePath,
    line: lineNum,
    functionName
  };
}

function matchPrismaRead(line: string, relativePath: string, lineNum: number, functionName: string): TableQuery | null {
  const match = line.match(/prisma\.(\w+)\.(findMany|findUnique|findFirst|count|aggregate)/);
  if (!match) return null;
  
  return {
    table: match[1],
    columns: ['*'],
    operation: 'read',
    file: relativePath,
    line: lineNum,
    functionName
  };
}

function matchPrismaWrite(line: string, relativePath: string, lineNum: number, functionName: string): TableQuery | null {
  const match = line.match(/prisma\.(\w+)\.(create|update|upsert|delete|deleteMany|updateMany)/);
  if (!match) return null;
  
  return {
    table: match[1],
    columns: ['*'],
    operation: 'write',
    file: relativePath,
    line: lineNum,
    functionName
  };
}

function matchSqlSelect(line: string, relativePath: string, lineNum: number, functionName: string): TableQuery | null {
  const match = line.match(/SELECT\s+(.+?)\s+FROM\s+['"`]?(\w+)['"`]?/i);
  if (!match) return null;
  
  const [, columnsStr, table] = match;
  const columns = columnsStr === '*' ? ['*'] : columnsStr.split(',').map(c => c.trim());
  
  return {
    table,
    columns,
    operation: 'read',
    file: relativePath,
    line: lineNum,
    functionName
  };
}

function matchSqlInsert(line: string, relativePath: string, lineNum: number, functionName: string): TableQuery | null {
  const match = line.match(/INSERT\s+INTO\s+['"`]?(\w+)['"`]?/i);
  if (!match) return null;
  
  return {
    table: match[1],
    columns: ['*'],
    operation: 'write',
    file: relativePath,
    line: lineNum,
    functionName
  };
}

function matchSqlUpdate(line: string, relativePath: string, lineNum: number, functionName: string): TableQuery | null {
  const match = line.match(/UPDATE\s+['"`]?(\w+)['"`]?\s+SET/i);
  if (!match) return null;
  
  return {
    table: match[1],
    columns: ['*'],
    operation: 'write',
    file: relativePath,
    line: lineNum,
    functionName
  };
}

// ============================================================================
// Main Detection Function
// ============================================================================

const PATTERN_MATCHERS = [
  matchSupabaseSelect,
  matchSupabaseWrite,
  matchPrismaRead,
  matchPrismaWrite,
  matchSqlSelect,
  matchSqlInsert,
  matchSqlUpdate,
];

/**
 * Detect all table queries in a file
 */
export function detectTableQueries(filePath: string, workspacePath: string): TableQuery[] {
  if (!fs.existsSync(filePath)) return [];
  
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split('\n');
  const relativePath = path.relative(workspacePath, filePath);
  
  const queries: TableQuery[] = [];
  let currentFunction = 'module';
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNum = i + 1;
    
    // Track function context
    const functionMatch = line.match(/(?:function|const|let|var)\s+(\w+)\s*(?:=\s*)?(?:async\s*)?\(/);
    if (functionMatch) currentFunction = functionMatch[1];
    
    // Try each pattern matcher
    for (const matcher of PATTERN_MATCHERS) {
      const query = matcher(line, relativePath, lineNum, currentFunction);
      if (query) queries.push(query);
    }
  }
  
  return queries;
}

/**
 * Collect all queries from multiple files
 */
export function collectAllQueries(files: string[], workspacePath: string): TableQuery[] {
  const queries: TableQuery[] = [];
  
  for (const file of files) {
    queries.push(...detectTableQueries(file, workspacePath));
  }
  
  return queries;
}

