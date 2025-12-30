/**
 * Modularization and Code Quality Rules
 * 
 * Detects:
 * - Large files that should be split
 * - Complex functions
 * - Circular dependencies (info - use madge for full analysis)
 * - Poor naming patterns
 * - Missing documentation
 */

import { AuditRule, AuditFinding } from '../types';
import {
  MAX_FILE_LINES,
  MAX_FUNCTION_LINES,
  MAX_IMPORTS_PER_FILE,
  MAX_NESTING_DEPTH,
  MAX_NESTING_FINDINGS_PER_FILE,
  MAX_MAGIC_NUMBER_FINDINGS_PER_FILE,
  CODE_SNIPPET_MAX_LENGTH,
  ALLOWED_MAGIC_NUMBERS,
  MAGIC_NUMBER_FLAG_THRESHOLD,
} from '../../constants';

export const modularizationRules: AuditRule[] = [
  {
    id: 'MOD-001',
    name: 'modularization/large-file',
    severity: 'warning',
    category: 'maintainability',
    description: 'File exceeds recommended line limit',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    exclude: ['**/*.test.*', '**/*.spec.*', '**/*.d.ts', '**/generated/**'],
    detector: (content: string, filePath: string): Omit<AuditFinding, 'id' | 'rule' | 'severity' | 'category' | 'timestamp'>[] => {
      const lines = content.split('\n').length;
      const isTypeScript = filePath.endsWith('.ts') || filePath.endsWith('.tsx');
      const limit = isTypeScript ? MAX_FILE_LINES.TYPESCRIPT : MAX_FILE_LINES.JAVASCRIPT;
      
      if (lines > limit) {
        return [{
          file: filePath,
          line: 1,
          message: `File has ${lines} lines (recommended max: ${limit})`,
          code: `// ${lines} lines total`,
          fix: {
            description: 'Split into smaller, focused modules',
            suggestion: `Consider extracting:
- Utility functions to a separate utils file
- Types/interfaces to a types file
- Related logic to feature-specific modules`
          }
        }];
      }
      return [];
    }
  },
  {
    id: 'MOD-002',
    name: 'modularization/large-function',
    severity: 'warning',
    category: 'maintainability',
    description: 'Function exceeds recommended length',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    detector: (content: string, filePath: string): Omit<AuditFinding, 'id' | 'rule' | 'severity' | 'category' | 'timestamp'>[] => {
      const findings: Omit<AuditFinding, 'id' | 'rule' | 'severity' | 'category' | 'timestamp'>[] = [];
      const lines = content.split('\n');
      
      // Simple function detection (not perfect but catches most cases)
      const functionPattern = /(?:function\s+(\w+)|(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>|(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?function|(\w+)\s*\([^)]*\)\s*\{)/;
      
      let currentFunction: { name: string; startLine: number; braceCount: number } | null = null;
      // Using imported MAX_FUNCTION_LINES constant
      
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        
        if (!currentFunction) {
          const match = line.match(functionPattern);
          if (match) {
            const name = match[1] || match[2] || match[3] || match[4] || 'anonymous';
            currentFunction = { name, startLine: i + 1, braceCount: 0 };
          }
        }
        
        if (currentFunction) {
          currentFunction.braceCount += (line.match(/\{/g) || []).length;
          currentFunction.braceCount -= (line.match(/\}/g) || []).length;
          
          if (currentFunction.braceCount <= 0) {
            const functionLines = i - currentFunction.startLine + 1;
            if (functionLines > MAX_FUNCTION_LINES) {
              findings.push({
                file: filePath,
                line: currentFunction.startLine,
                message: `Function '${currentFunction.name}' has ${functionLines} lines (max: ${MAX_FUNCTION_LINES})`,
                fix: {
                  description: 'Extract logic into smaller helper functions',
                  suggestion: 'Break down into single-responsibility functions'
                }
              });
            }
            currentFunction = null;
          }
        }
      }
      
      return findings;
    }
  },
  {
    id: 'MOD-003',
    name: 'modularization/too-many-imports',
    severity: 'info',
    category: 'maintainability',
    description: 'File has many imports - may have too many responsibilities',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    detector: (content: string, filePath: string): Omit<AuditFinding, 'id' | 'rule' | 'severity' | 'category' | 'timestamp'>[] => {
      const importMatches = content.match(/^import\s+/gm) || [];
      if (importMatches.length > MAX_IMPORTS_PER_FILE) {
        return [{
          file: filePath,
          line: 1,
          message: `File has ${importMatches.length} imports (consider: ${MAX_IMPORTS_PER_FILE} max)`,
          fix: {
            description: 'Consider if this file has too many responsibilities',
            suggestion: `High import count may indicate:
- File does too many things (split it)
- Missing abstraction layer
- Could use a barrel export (index.ts)`
          }
        }];
      }
      return [];
    }
  },
  {
    id: 'MOD-004',
    name: 'modularization/deep-nesting',
    severity: 'warning',
    category: 'maintainability',
    description: 'Deep nesting detected - code may be hard to follow',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    // Exclude test files (describe/it blocks naturally nest deeply)
    exclude: [
      '**/*.test.ts',
      '**/*.test.js',
      '**/*.spec.ts',
      '**/*.spec.js',
      '**/__tests__/**'
    ],
    detector: (content: string, filePath: string): Omit<AuditFinding, 'id' | 'rule' | 'severity' | 'category' | 'timestamp'>[] => {
      const findings: Omit<AuditFinding, 'id' | 'rule' | 'severity' | 'category' | 'timestamp'>[] = [];
      const lines = content.split('\n');
      
      // Track if we're inside a template literal or multi-line string
      let inTemplateLiteral = false;
      
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmedLine = line.trim();
        
        // Track template literals (backticks)
        const backticks = (line.match(/`/g) || []).length;
        if (backticks % 2 !== 0) {
          inTemplateLiteral = !inTemplateLiteral;
        }
        
        // Skip lines inside template literals (formatting, not real nesting)
        if (inTemplateLiteral) continue;
        
        // Skip lines that are just object property assignments (config-like code)
        if (trimmedLine.endsWith(',') && !trimmedLine.includes('if') && !trimmedLine.includes('for')) {
          continue;
        }
        
        // Skip lines that are closing brackets only
        if (/^[\s]*[\}\]\)]+[,;]?$/.test(line)) continue;
        
        // Skip lines that start a multi-line object/array (not control flow)
        if (trimmedLine.endsWith('{') && !trimmedLine.match(/\b(if|else|for|while|switch|try|catch|finally|function|async)\b/)) {
          continue;
        }
        
        // Count leading spaces/tabs as indicator of nesting
        const indent = line.match(/^(\s*)/)?.[1] || '';
        const indentLevel = indent.includes('\t') 
          ? indent.split('\t').length - 1
          : Math.floor(indent.length / 2);
        
        if (indentLevel > MAX_NESTING_DEPTH && trimmedLine.length > 0) {
          // Only flag control flow statements (if, for, while, etc.) not data structures
          if (trimmedLine.match(/\b(if|else|for|while|switch|try|catch)\b/) ||
              trimmedLine.match(/^\w+\s*\(/)) { // function calls
            
            // Only report once per deep section
            const prevLine = i > 0 ? lines[i - 1] : '';
            const prevIndent = prevLine.match(/^(\s*)/)?.[1] || '';
            const prevLevel = prevIndent.includes('\t')
              ? prevIndent.split('\t').length - 1
              : Math.floor(prevIndent.length / 2);
            
            if (prevLevel <= MAX_NESTING_DEPTH) {
              findings.push({
                file: filePath,
                line: i + 1,
                message: `Nesting level ${indentLevel} exceeds recommended max of ${MAX_NESTING_DEPTH}`,
                code: trimmedLine.substring(0, CODE_SNIPPET_MAX_LENGTH) + (trimmedLine.length > CODE_SNIPPET_MAX_LENGTH ? '...' : ''),
                fix: {
                  description: 'Reduce nesting with early returns or extracted functions',
                  suggestion: `// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...`
                }
              });
            }
          }
        }
      }
      
      return findings.slice(0, MAX_NESTING_FINDINGS_PER_FILE);
    }
  },
  {
    id: 'MOD-005',
    name: 'modularization/no-default-export',
    severity: 'info',
    category: 'maintainability',
    description: 'Prefer named exports for better refactoring support',
    include: ['**/*.ts', '**/*.js'],
    exclude: ['**/pages/**', '**/app/**', '**/*.config.*', '**/index.*'],
    patterns: [
      {
        pattern: /export\s+default\s+(?:function|class|const|let|var|\{)/g,
        message: 'Default export - consider named export for better IDE support',
        fix: {
          description: 'Use named exports for easier refactoring',
          suggestion: `// Instead of:
export default function MyComponent() {}

// Use:
export function MyComponent() {}`
        }
      }
    ]
  },
  {
    id: 'MOD-006',
    name: 'modularization/magic-numbers',
    severity: 'info',
    category: 'maintainability',
    description: 'Magic number detected - consider using named constant',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    exclude: ['**/*.test.*', '**/*.spec.*'],
    detector: (content: string, filePath: string): Omit<AuditFinding, 'id' | 'rule' | 'severity' | 'category' | 'timestamp'>[] => {
      const findings: Omit<AuditFinding, 'id' | 'rule' | 'severity' | 'category' | 'timestamp'>[] = [];
      const lines = content.split('\n');
      
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        
        // Skip imports, constants declarations, and comments
        if (line.match(/^\s*(import|const\s+\w+\s*=|\/\/|\/\*|\*)/)) continue;
        
        // Find numbers in conditions, calculations, etc.
        const matches = line.matchAll(/(?<![.\w])(\d{2,})(?![.\d])/g);
        for (const match of matches) {
          const num = match[1];
          if (!ALLOWED_MAGIC_NUMBERS.has(num) && !line.includes('// ') && parseInt(num) > MAGIC_NUMBER_FLAG_THRESHOLD) {
            findings.push({
              file: filePath,
              line: i + 1,
              message: `Magic number ${num} - consider extracting to named constant`,
              code: line.trim(),
              fix: {
                description: 'Extract to a named constant',
                suggestion: `const MEANINGFUL_NAME = ${num};`
              }
            });
          }
        }
      }
      
      return findings.slice(0, MAX_MAGIC_NUMBER_FINDINGS_PER_FILE);
    }
  },
  {
    id: 'MOD-007',
    name: 'modularization/todo-fixme',
    severity: 'info',
    category: 'maintainability',
    description: 'TODO/FIXME comment found - track and resolve',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    patterns: [
      {
        pattern: /\/\/\s*(?:TODO|FIXME|HACK|XXX|BUG)[\s:]/gi,
        message: 'TODO/FIXME comment - ensure these are tracked',
        fix: {
          description: 'Track in issue tracker and resolve or remove',
          suggestion: 'Convert to GitHub issue or resolve the TODO'
        }
      }
    ]
  }
];

export default modularizationRules;
