/**
 * Migration Detection Module
 * Detects database schema changes and migration files
 */
import * as vscode from 'vscode';

// ============================================================================
// MIGRATION DETECTION PATTERNS
// ============================================================================

const MIGRATION_FILE_PATTERNS = [
  /migrations?\//i,
  /schema\.prisma$/,
  /\.migration\.(ts|js)$/,
  /\.sql$/,
  /db\/migrate\//,
  /supabase\/migrations\//
];

const MIGRATION_KEYWORDS = [
  /ALTER\s+TABLE/i,
  /ADD\s+COLUMN/i,
  /DROP\s+COLUMN/i,
  /RENAME\s+COLUMN/i,
  /CREATE\s+TABLE/i,
  /DROP\s+TABLE/i,
  /ADD\s+INDEX/i,
  /DROP\s+INDEX/i,
  /createTable/,
  /dropTable/,
  /addColumn/,
  /removeColumn/,
  /\.create\s*\(\s*['"`]\w+['"`]/,  // Prisma create
  /\.drop\s*\(\s*['"`]\w+['"`]/,    // Prisma drop
  /model\s+\w+\s*\{/                 // Prisma model definition
];

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

export function isMigrationFile(fileName: string): boolean {
  return MIGRATION_FILE_PATTERNS.some(pattern => pattern.test(fileName));
}

export function containsMigrationKeywords(text: string): boolean {
  return MIGRATION_KEYWORDS.some(pattern => pattern.test(text));
}

export function extractTableFromContent(text: string): string | null {
  const patterns = [
    /\.from\s*\(\s*['"`](\w+)['"`]\s*\)/,           // Supabase .from('table')
    /prisma\.(\w+)\./,                               // Prisma prisma.table.
    /ALTER\s+TABLE\s+['"`]?(\w+)['"`]?/i,           // ALTER TABLE table
    /CREATE\s+TABLE\s+['"`]?(\w+)['"`]?/i,          // CREATE TABLE table
    /DROP\s+TABLE\s+['"`]?(\w+)['"`]?/i,            // DROP TABLE table
    /INSERT\s+INTO\s+['"`]?(\w+)['"`]?/i,           // INSERT INTO table
    /UPDATE\s+['"`]?(\w+)['"`]?\s+SET/i,            // UPDATE table SET
    /FROM\s+['"`]?(\w+)['"`]?/i                     // FROM table
  ];
  
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return match[1];
  }
  return null;
}

// ============================================================================
// MIGRATION DIAGNOSTICS
// ============================================================================

const migrationDiagnostics = vscode.languages.createDiagnosticCollection('deca-migrations');

export function updateMigrationDiagnostics(document: vscode.TextDocument): void {
  const diagnostics: vscode.Diagnostic[] = [];
  const fileName = document.fileName;
  const text = document.getText();
  
  // Check if this is a migration file
  if (isMigrationFile(fileName)) {
    const range = new vscode.Range(0, 0, 0, 0);
    const diagnostic = new vscode.Diagnostic(
      range,
      '🗄️ Migration file detected! Run "deca impact" before committing.',
      vscode.DiagnosticSeverity.Warning
    );
    diagnostic.source = 'DECA';
    diagnostic.code = 'migration-file';
    diagnostics.push(diagnostic);
  }
  
  // Check for migration keywords in the content
  const lines = text.split('\n');
  let inBlockComment = false;
  
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    
    // Handle block comments that span multiple lines
    if (inBlockComment) {
      const blockEnd = line.indexOf('*/');
      if (blockEnd !== -1) {
        inBlockComment = false;
        line = line.substring(blockEnd + 2);
      } else {
        continue; // Skip entire line if still in block comment
      }
    }
    
    // Remove inline block comments (/* ... */ on same line, possibly multiple)
    line = line.replace(/\/\*[\s\S]*?\*\//g, '');
    
    // Check if a new block comment starts (without closing on same line)
    const blockStart = line.indexOf('/*');
    if (blockStart !== -1) {
      inBlockComment = true;
      line = line.substring(0, blockStart);
    }
    
    // Remove inline single-line comments
    const singleLineCommentIndex = line.indexOf('//');
    if (singleLineCommentIndex !== -1) {
      line = line.substring(0, singleLineCommentIndex);
    }
    
    // Skip if line is empty after removing comments, or is a JSDoc/block comment line
    const trimmedLine = line.trim();
    if (!trimmedLine || trimmedLine.startsWith('*')) continue;
    
    for (const pattern of MIGRATION_KEYWORDS) {
      const match = line.match(pattern);
      if (match) {
        const startCol = line.indexOf(match[0]);
        const range = new vscode.Range(i, startCol, i, startCol + match[0].length);
        
        const table = extractTableFromContent(line) || 'unknown';
        const diagnostic = new vscode.Diagnostic(
          range,
          `🗄️ Schema change detected: "${match[0]}". Run: deca impact ${table}.*`,
          vscode.DiagnosticSeverity.Information
        );
        diagnostic.source = 'DECA';
        diagnostic.code = 'schema-change';
        diagnostics.push(diagnostic);
        break; // Only one diagnostic per line
      }
    }
  }
  
  migrationDiagnostics.set(document.uri, diagnostics);
}

export function clearMigrationDiagnostics(document: vscode.TextDocument): void {
  migrationDiagnostics.delete(document.uri);
}

export function clearAllMigrationDiagnostics(): void {
  migrationDiagnostics.clear();
}

export function getMigrationDiagnosticsCollection(): vscode.DiagnosticCollection {
  return migrationDiagnostics;
}

// ============================================================================
// MIGRATION WATCHERS REGISTRATION
// ============================================================================

export function registerMigrationWatchers(context: vscode.ExtensionContext): void {
  // Update diagnostics for active editor
  if (vscode.window.activeTextEditor) {
    updateMigrationDiagnostics(vscode.window.activeTextEditor.document);
  }
  
  // Watch for editor changes
  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor(editor => {
      if (editor) {
        updateMigrationDiagnostics(editor.document);
      }
    })
  );
  
  // Watch for document changes
  context.subscriptions.push(
    vscode.workspace.onDidChangeTextDocument(event => {
      updateMigrationDiagnostics(event.document);
    })
  );
  
  // Watch for document open
  context.subscriptions.push(
    vscode.workspace.onDidOpenTextDocument(document => {
      updateMigrationDiagnostics(document);
    })
  );
  
  // Clean up on close
  context.subscriptions.push(
    vscode.workspace.onDidCloseTextDocument(document => {
      clearMigrationDiagnostics(document);
    })
  );
  
  // Add diagnostics collection to subscriptions
  context.subscriptions.push(migrationDiagnostics);
  
  // Show migration warning on file open if migration file
  context.subscriptions.push(
    vscode.workspace.onDidOpenTextDocument(async document => {
      if (isMigrationFile(document.fileName)) {
        const action = await vscode.window.showWarningMessage(
          '🗄️ Migration file detected! Run impact analysis before committing.',
          'Run Impact Analysis',
          'Dismiss'
        );
        
        if (action === 'Run Impact Analysis') {
          vscode.commands.executeCommand('deca.impact');
        }
      }
    })
  );
}

