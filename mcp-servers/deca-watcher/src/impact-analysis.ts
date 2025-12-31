/**
 * DECA Watcher Impact Analysis
 * Analyzes the impact of database field changes
 */

import { TableQuery, FieldImpact } from './types.js';

/**
 * Calculate risk level based on usage count
 */
function calculateRiskLevel(totalUsage: number): FieldImpact['riskLevel'] {
  if (totalUsage >= 10) return 'critical';
  if (totalUsage >= 5) return 'high';
  if (totalUsage >= 2) return 'medium';
  return 'low';
}

/**
 * Analyze the impact of changing a database field
 */
export function analyzeFieldImpact(fieldSpec: string, allQueries: TableQuery[]): FieldImpact {
  const [table, column] = fieldSpec.split('.');
  const readBy: FieldImpact['readBy'] = [];
  const writtenBy: FieldImpact['writtenBy'] = [];
  const affectedFiles = new Set<string>();
  
  for (const query of allQueries) {
    // Skip if not the target table
    if (query.table !== table) continue;
    
    // Check if column matches
    const columnMatches = column === '*' || 
      query.columns.includes('*') || 
      query.columns.includes(column);
    
    if (!columnMatches) continue;
    
    // Record the match
    affectedFiles.add(query.file);
    
    const location = {
      function: query.functionName,
      file: query.file,
      line: query.line
    };
    
    if (query.operation === 'read') {
      readBy.push(location);
    } else {
      writtenBy.push(location);
    }
  }
  
  return {
    field: fieldSpec,
    readBy,
    writtenBy,
    affectedFiles: [...affectedFiles],
    riskLevel: calculateRiskLevel(readBy.length + writtenBy.length)
  };
}

/**
 * Get table usage statistics
 */
export function getTableUsageStats(allQueries: TableQuery[]): Map<string, {
  reads: number;
  writes: number;
  files: Set<string>;
}> {
  const byTable = new Map<string, { reads: number; writes: number; files: Set<string> }>();
  
  for (const query of allQueries) {
    if (!byTable.has(query.table)) {
      byTable.set(query.table, { reads: 0, writes: 0, files: new Set() });
    }
    
    const stats = byTable.get(query.table)!;
    if (query.operation === 'read') {
      stats.reads++;
    } else {
      stats.writes++;
    }
    stats.files.add(query.file);
  }
  
  return byTable;
}

/**
 * Format impact analysis for display
 */
export function formatImpactAnalysis(impact: FieldImpact): string {
  const riskEmoji: Record<string, string> = {
    low: '🟢',
    medium: '🟡',
    high: '🟠',
    critical: '🔴'
  };
  
  let output = `🗄️ Impact Analysis: ${impact.field}\n\n`;
  output += `${riskEmoji[impact.riskLevel]} Risk Level: ${impact.riskLevel.toUpperCase()}\n\n`;
  
  // Read locations
  output += `📖 READ BY (${impact.readBy.length} locations):\n`;
  for (const r of impact.readBy.slice(0, 10)) {
    output += `   ├── ${r.function}() in ${r.file}:${r.line}\n`;
  }
  if (impact.readBy.length > 10) {
    output += `   └── ... and ${impact.readBy.length - 10} more\n`;
  }
  
  // Write locations
  output += `\n✏️ WRITTEN BY (${impact.writtenBy.length} locations):\n`;
  for (const w of impact.writtenBy.slice(0, 10)) {
    output += `   ├── ${w.function}() in ${w.file}:${w.line}\n`;
  }
  if (impact.writtenBy.length > 10) {
    output += `   └── ... and ${impact.writtenBy.length - 10} more\n`;
  }
  
  // Affected files
  output += `\n📁 AFFECTED FILES (${impact.affectedFiles.length}):\n`;
  for (const f of impact.affectedFiles.slice(0, 10)) {
    output += `   ├── ${f}\n`;
  }
  if (impact.affectedFiles.length > 10) {
    output += `   └── ... and ${impact.affectedFiles.length - 10} more\n`;
  }
  
  // Migration advice for high-risk changes
  if (impact.riskLevel === 'high' || impact.riskLevel === 'critical') {
    output += `\n⚠️ MIGRATION ADVICE:\n`;
    output += `   This is a ${impact.riskLevel}-risk change. Consider:\n`;
    output += `   1. Add new field, dual-write to both\n`;
    output += `   2. Update all reads to use new field\n`;
    output += `   3. Remove old field\n`;
  }
  
  return output;
}

/**
 * Format table usage stats for display
 */
export function formatTableUsage(byTable: Map<string, { reads: number; writes: number; files: Set<string> }>): string {
  let output = `📊 Database Tables Detected\n\n`;
  output += `Found ${byTable.size} tables:\n\n`;
  
  for (const [table, stats] of byTable) {
    output += `📦 ${table}\n`;
    output += `   Reads: ${stats.reads} | Writes: ${stats.writes}\n`;
    const files = [...stats.files];
    output += `   Files: ${files.slice(0, 3).join(', ')}${files.length > 3 ? ` (+${files.length - 3} more)` : ''}\n\n`;
  }
  
  return output;
}

