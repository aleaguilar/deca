import * as vscode from 'vscode';
import { DecaEngine, StatusInfo } from './DecaEngine';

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

function isMigrationFile(fileName: string): boolean {
  return MIGRATION_FILE_PATTERNS.some(pattern => pattern.test(fileName));
}

function containsMigrationKeywords(text: string): boolean {
  return MIGRATION_KEYWORDS.some(pattern => pattern.test(text));
}

function extractTableFromContent(text: string): string | null {
  // Try to extract table name from common patterns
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
// MIGRATION DIAGNOSTICS COLLECTION
// ============================================================================

const migrationDiagnostics = vscode.languages.createDiagnosticCollection('deca-migrations');

function updateMigrationDiagnostics(document: vscode.TextDocument): void {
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
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    
    // Skip comments
    if (line.trim().startsWith('//') || line.trim().startsWith('*')) continue;
    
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

// ============================================================================
// SIDEBAR PROVIDER
// ============================================================================

class DecaSidebarProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'deca.sidebarView';
  private _view?: vscode.WebviewView;
  private _logs: string[] = [];
  private _engine: DecaEngine;

  constructor(private readonly _extensionUri: vscode.Uri) {
    this._engine = new DecaEngine();
  }

  public addLog(message: string): void {
    const timestamp = new Date().toLocaleTimeString();
    this._logs.push(`[${timestamp}] ${message}`);
    if (this._logs.length > 50) this._logs.shift();
    this.updateWebview();
  }

  public resolveWebviewView(
    webviewView: vscode.WebviewView,
    context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken
  ): void {
    this._view = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this._extensionUri]
    };

    webviewView.webview.html = this._getHtml();

    webviewView.webview.onDidReceiveMessage(async (data) => {
      switch (data.command) {
        case 'install':
          vscode.commands.executeCommand('deca.install');
          break;
        case 'startSession':
          vscode.commands.executeCommand('deca.startSession');
          break;
        case 'endSession':
          vscode.commands.executeCommand('deca.endSession');
          break;
        case 'reconcile':
          vscode.commands.executeCommand('deca.reconcile');
          break;
        case 'verify':
          vscode.commands.executeCommand('deca.verify');
          break;
        case 'rescan':
          vscode.commands.executeCommand('deca.rescan');
          break;
        case 'workflow':
          vscode.commands.executeCommand('deca.generateWorkflow');
          break;
        case 'impact':
          vscode.commands.executeCommand('deca.impact');
          break;
        case 'uninstall':
          vscode.commands.executeCommand('deca.uninstall');
          break;
        case 'refresh':
          this.updateWebview();
          break;
      }
    });

    this.updateWebview();
  }

  private async updateWebview(): Promise<void> {
    if (!this._view) return;

    const workspacePath = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    let status: StatusInfo = {
      installed: false,
      hasBaseline: false,
      hasSession: false,
      moduleCount: 0,
      issueCount: 0,
      manifestCount: 0
    };

    if (workspacePath) {
      status = await this._engine.getStatus(workspacePath);
    }

    this._view.webview.html = this._getHtml(status);
  }

  private _getHtml(status?: StatusInfo): string {
    const s = status || {
      installed: false,
      hasBaseline: false,
      hasSession: false,
      moduleCount: 0,
      issueCount: 0,
      manifestCount: 0
    };

    const logs = this._logs.slice(-10).map(l => `<div class="log">${this._escapeHtml(l)}</div>`).join('');

    return `<!DOCTYPE html>
<html>
<head>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: var(--vscode-font-family); padding: 12px; color: var(--vscode-foreground); }
    h2 { font-size: 14px; margin-bottom: 12px; display: flex; align-items: center; gap: 8px; }
    .section { margin-bottom: 16px; }
    .status-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 12px; }
    .status-item { background: var(--vscode-editor-background); padding: 8px; border-radius: 4px; text-align: center; }
    .status-value { font-size: 18px; font-weight: bold; }
    .status-label { font-size: 10px; opacity: 0.7; text-transform: uppercase; }
    button { 
      width: 100%; padding: 8px 12px; margin-bottom: 6px; 
      background: var(--vscode-button-background); color: var(--vscode-button-foreground);
      border: none; border-radius: 4px; cursor: pointer; font-size: 12px;
      display: flex; align-items: center; justify-content: center; gap: 6px;
    }
    button:hover { background: var(--vscode-button-hoverBackground); }
    button.secondary { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); }
    button.danger { background: #c62828; }
    .badge { 
      display: inline-block; padding: 2px 6px; border-radius: 10px; 
      font-size: 10px; font-weight: bold; margin-left: 8px;
    }
    .badge-success { background: #2e7d32; color: white; }
    .badge-warning { background: #f57c00; color: white; }
    .badge-active { background: #1565c0; color: white; }
    .logs { 
      background: var(--vscode-editor-background); 
      padding: 8px; border-radius: 4px; 
      max-height: 150px; overflow-y: auto;
      font-family: monospace; font-size: 10px;
    }
    .log { padding: 2px 0; border-bottom: 1px solid var(--vscode-widget-border); }
    .log:last-child { border-bottom: none; }
    .divider { height: 1px; background: var(--vscode-widget-border); margin: 12px 0; }
    .session-banner {
      background: #1565c0; color: white; padding: 8px; border-radius: 4px;
      margin-bottom: 12px; text-align: center; font-size: 12px;
    }
  </style>
</head>
<body>
  <h2>📊 DECA v0.2.0</h2>
  
  ${s.hasSession ? `<div class="session-banner">🎮 Session Active: ${s.sessionId || 'Unknown'}</div>` : ''}
  
  <div class="section">
    <div class="status-grid">
      <div class="status-item">
        <div class="status-value">${s.moduleCount}</div>
        <div class="status-label">Modules</div>
      </div>
      <div class="status-item">
        <div class="status-value">${s.manifestCount}</div>
        <div class="status-label">Manifests</div>
      </div>
      <div class="status-item">
        <div class="status-value">${s.issueCount}</div>
        <div class="status-label">Baselined</div>
      </div>
      <div class="status-item">
        <div class="status-value">${s.installed ? '✅' : '❌'}</div>
        <div class="status-label">Installed</div>
      </div>
    </div>
  </div>

  <div class="section">
    ${!s.installed ? `
      <button onclick="send('install')">🚀 Install DECA</button>
    ` : `
      ${!s.hasSession ? `
        <button onclick="send('startSession')">▶️ Start AI Session</button>
      ` : `
        <button onclick="send('endSession')">⏹️ End Session</button>
      `}
      <button class="secondary" onclick="send('reconcile')">🔄 Reconcile</button>
      <button class="secondary" onclick="send('verify')">✓ Verify</button>
    `}
  </div>

  <div class="divider"></div>

  <div class="section">
    <button class="secondary" onclick="send('rescan')">🔍 Re-scan Baseline</button>
    <button class="secondary" onclick="send('workflow')">📈 Generate Workflow</button>
    <button class="secondary" onclick="send('impact')">🗄️ Impact Analysis</button>
    <button class="secondary" onclick="send('refresh')">🔄 Refresh</button>
  </div>

  ${s.installed ? `
    <div class="divider"></div>
    <div class="section">
      <button class="danger" onclick="send('uninstall')">🗑️ Uninstall DECA</button>
    </div>
  ` : ''}

  <div class="divider"></div>

  <div class="section">
    <h2>📋 Activity Log</h2>
    <div class="logs">
      ${logs || '<div class="log">No activity yet</div>'}
    </div>
  </div>

  <script>
    const vscode = acquireVsCodeApi();
    function send(cmd) { vscode.postMessage({ command: cmd }); }
  </script>
</body>
</html>`;
  }

  private _escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}

// ============================================================================
// EXTENSION ACTIVATION
// ============================================================================

let sidebarProvider: DecaSidebarProvider;

export function activate(context: vscode.ExtensionContext) {
  const engine = new DecaEngine();
  
  // Register sidebar
  sidebarProvider = new DecaSidebarProvider(context.extensionUri);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(DecaSidebarProvider.viewType, sidebarProvider)
  );

  // Helper to get workspace path
  const getWorkspacePath = (): string | undefined => {
    return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  };

  // -------------------------------------------------------------------------
  // INSTALL COMMAND
  // -------------------------------------------------------------------------
  context.subscriptions.push(
    vscode.commands.registerCommand('deca.install', async () => {
      const workspacePath = getWorkspacePath();
      if (!workspacePath) {
        vscode.window.showErrorMessage('DECA: No workspace folder open');
        return;
      }

      sidebarProvider.addLog('🚀 Starting DECA installation...');

      try {
        await vscode.window.withProgress(
          { location: vscode.ProgressLocation.Notification, title: 'Installing DECA...' },
          async () => {
            await engine.install(workspacePath);
          }
        );

        const status = await engine.getStatus(workspacePath);
        sidebarProvider.addLog(`✅ Installed: ${status.moduleCount} modules, ${status.manifestCount} manifests`);
        vscode.window.showInformationMessage(`DECA installed! ${status.moduleCount} modules analyzed.`);
      } catch (err: any) {
        sidebarProvider.addLog(`❌ Install failed: ${err.message}`);
        vscode.window.showErrorMessage(`DECA Install failed: ${err.message}`);
      }
    })
  );

  // -------------------------------------------------------------------------
  // START SESSION COMMAND
  // -------------------------------------------------------------------------
  context.subscriptions.push(
    vscode.commands.registerCommand('deca.startSession', async () => {
      const workspacePath = getWorkspacePath();
      if (!workspacePath) {
        vscode.window.showErrorMessage('DECA: No workspace folder open');
        return;
      }

      sidebarProvider.addLog('▶️ Starting AI session...');

      try {
        const session = await engine.startSession(workspacePath);
        
        // Copy prompt to clipboard
        await vscode.env.clipboard.writeText(session.prompt);
        
        sidebarProvider.addLog(`✅ Session ${session.id} started`);
        sidebarProvider.addLog('📋 Prompt copied to clipboard');
        
        vscode.window.showInformationMessage(
          `DECA Session ${session.id} started! Prompt copied to clipboard - paste it to your AI assistant.`
        );
      } catch (err: any) {
        sidebarProvider.addLog(`❌ Start session failed: ${err.message}`);
        vscode.window.showErrorMessage(`DECA Start Session failed: ${err.message}`);
      }
    })
  );

  // -------------------------------------------------------------------------
  // END SESSION COMMAND
  // -------------------------------------------------------------------------
  context.subscriptions.push(
    vscode.commands.registerCommand('deca.endSession', async () => {
      const workspacePath = getWorkspacePath();
      if (!workspacePath) {
        vscode.window.showErrorMessage('DECA: No workspace folder open');
        return;
      }

      sidebarProvider.addLog('⏹️ Ending session...');

      try {
        // Run verification first
        const verifyResult = await engine.verify(workspacePath);
        const reconcileResult = await engine.reconcile(workspacePath);
        const result = await engine.endSession(workspacePath);

        const status = verifyResult.passed && reconcileResult.passed ? '✅' : '⚠️';
        sidebarProvider.addLog(`${status} Session ${result.session.id} ended`);
        sidebarProvider.addLog(`   Changed: ${result.changes.files} files, ${result.changes.manifests} manifests`);
        sidebarProvider.addLog(`   Verify: ${verifyResult.passed ? 'PASS' : 'FAIL'}, Reconcile: ${reconcileResult.passed ? 'PASS' : 'FAIL'}`);

        vscode.window.showInformationMessage(
          `DECA Session ended. Files changed: ${result.changes.files}. Verify: ${verifyResult.passed ? 'PASS' : 'FAIL'}, Reconcile: ${reconcileResult.passed ? 'PASS' : 'FAIL'}`
        );
      } catch (err: any) {
        sidebarProvider.addLog(`❌ End session failed: ${err.message}`);
        vscode.window.showErrorMessage(`DECA End Session failed: ${err.message}`);
      }
    })
  );

  // -------------------------------------------------------------------------
  // RECONCILE COMMAND
  // -------------------------------------------------------------------------
  context.subscriptions.push(
    vscode.commands.registerCommand('deca.reconcile', async () => {
      const workspacePath = getWorkspacePath();
      if (!workspacePath) {
        vscode.window.showErrorMessage('DECA: No workspace folder open');
        return;
      }

      sidebarProvider.addLog('🔄 Running reconciliation...');

      try {
        const result = await engine.reconcile(workspacePath);

        if (result.passed) {
          sidebarProvider.addLog('✅ Reconcile PASSED - manifests match code');
          vscode.window.showInformationMessage('DECA Reconcile: PASSED ✅');
        } else {
          sidebarProvider.addLog(`❌ Reconcile FAILED - ${result.mismatches.length} issues`);
          
          // Show details
          for (const m of result.mismatches.slice(0, 5)) {
            sidebarProvider.addLog(`   ${m.type}: ${m.details}`);
          }
          
          if (result.mismatches.length > 5) {
            sidebarProvider.addLog(`   ... and ${result.mismatches.length - 5} more`);
          }

          // Show in output channel for full details
          const output = vscode.window.createOutputChannel('DECA Reconcile');
          output.clear();
          output.appendLine('DECA RECONCILIATION FAILED\n');
          output.appendLine('=' .repeat(50) + '\n');
          
          for (const m of result.mismatches) {
            output.appendLine(`[${m.type.toUpperCase()}] ${m.file}`);
            output.appendLine(`  ${m.details}\n`);
          }
          
          output.show();

          vscode.window.showWarningMessage(
            `DECA Reconcile: FAILED ❌ - ${result.mismatches.length} mismatches found`
          );
        }
      } catch (err: any) {
        sidebarProvider.addLog(`❌ Reconcile failed: ${err.message}`);
        vscode.window.showErrorMessage(`DECA Reconcile failed: ${err.message}`);
      }
    })
  );

  // -------------------------------------------------------------------------
  // VERIFY COMMAND
  // -------------------------------------------------------------------------
  context.subscriptions.push(
    vscode.commands.registerCommand('deca.verify', async () => {
      const workspacePath = getWorkspacePath();
      if (!workspacePath) {
        vscode.window.showErrorMessage('DECA: No workspace folder open');
        return;
      }

      sidebarProvider.addLog('✓ Running verification...');

      try {
        const result = await engine.verify(workspacePath);

        if (result.passed) {
          sidebarProvider.addLog(`✅ Verify PASSED (${result.baselinedIssues} baselined)`);
          vscode.window.showInformationMessage(
            `DECA Verify: PASSED ✅ (${result.baselinedIssues} pre-existing issues baselined)`
          );
        } else {
          sidebarProvider.addLog(`❌ Verify FAILED - ${result.newViolations.length} new violations`);
          
          for (const v of result.newViolations.slice(0, 5)) {
            sidebarProvider.addLog(`   ${v.rule}: ${v.file}`);
          }

          vscode.window.showWarningMessage(
            `DECA Verify: FAILED ❌ - ${result.newViolations.length} new violations`
          );
        }
      } catch (err: any) {
        sidebarProvider.addLog(`❌ Verify failed: ${err.message}`);
        vscode.window.showErrorMessage(`DECA Verify failed: ${err.message}`);
      }
    })
  );

  // -------------------------------------------------------------------------
  // RESCAN COMMAND
  // -------------------------------------------------------------------------
  context.subscriptions.push(
    vscode.commands.registerCommand('deca.rescan', async () => {
      const workspacePath = getWorkspacePath();
      if (!workspacePath) {
        vscode.window.showErrorMessage('DECA: No workspace folder open');
        return;
      }

      sidebarProvider.addLog('🔍 Re-scanning baseline...');

      try {
        await vscode.window.withProgress(
          { location: vscode.ProgressLocation.Notification, title: 'Re-scanning...' },
          async () => {
            await engine.rescan(workspacePath);
          }
        );

        const status = await engine.getStatus(workspacePath);
        sidebarProvider.addLog(`✅ Rescan complete: ${status.moduleCount} modules`);
        vscode.window.showInformationMessage('DECA baseline re-scanned!');
      } catch (err: any) {
        sidebarProvider.addLog(`❌ Rescan failed: ${err.message}`);
        vscode.window.showErrorMessage(`DECA Rescan failed: ${err.message}`);
      }
    })
  );

  // -------------------------------------------------------------------------
  // GENERATE WORKFLOW COMMAND
  // -------------------------------------------------------------------------
  context.subscriptions.push(
    vscode.commands.registerCommand('deca.generateWorkflow', async () => {
      const workspacePath = getWorkspacePath();
      if (!workspacePath) {
        vscode.window.showErrorMessage('DECA: No workspace folder open');
        return;
      }

      sidebarProvider.addLog('📈 Generating workflow diagram...');

      try {
        const workflow = await engine.generateWorkflow(workspacePath);

        // Create HTML file
        const html = generateWorkflowHtml(workflow);
        const htmlPath = vscode.Uri.file(`${workspacePath}/DECA_WORKFLOW.html`);
        
        await vscode.workspace.fs.writeFile(htmlPath, Buffer.from(html, 'utf-8'));
        
        sidebarProvider.addLog('✅ Workflow generated: DECA_WORKFLOW.html');
        
        // Open in browser
        await vscode.env.openExternal(htmlPath);
        
        vscode.window.showInformationMessage('DECA workflow diagram generated!');
      } catch (err: any) {
        sidebarProvider.addLog(`❌ Workflow generation failed: ${err.message}`);
        vscode.window.showErrorMessage(`DECA Workflow failed: ${err.message}`);
      }
    })
  );

  // -------------------------------------------------------------------------
  // UNINSTALL COMMAND
  // -------------------------------------------------------------------------
  context.subscriptions.push(
    vscode.commands.registerCommand('deca.uninstall', async () => {
      const workspacePath = getWorkspacePath();
      if (!workspacePath) {
        vscode.window.showErrorMessage('DECA: No workspace folder open');
        return;
      }

      const confirm = await vscode.window.showWarningMessage(
        'Remove all DECA files from this project?',
        { modal: true },
        'Yes, Uninstall'
      );

      if (confirm !== 'Yes, Uninstall') return;

      sidebarProvider.addLog('🗑️ Uninstalling DECA...');

      try {
        const result = await engine.uninstall(workspacePath);
        
        sidebarProvider.addLog(`✅ Removed ${result.removed.length} files`);
        vscode.window.showInformationMessage(`DECA uninstalled. Removed ${result.removed.length} files.`);
      } catch (err: any) {
        sidebarProvider.addLog(`❌ Uninstall failed: ${err.message}`);
        vscode.window.showErrorMessage(`DECA Uninstall failed: ${err.message}`);
      }
    })
  );

  // -------------------------------------------------------------------------
  // IMPACT ANALYSIS COMMAND
  // -------------------------------------------------------------------------
  context.subscriptions.push(
    vscode.commands.registerCommand('deca.impact', async () => {
      const workspacePath = getWorkspacePath();
      if (!workspacePath) {
        vscode.window.showErrorMessage('DECA: No workspace folder open');
        return;
      }

      // Get active editor to suggest table/field
      const editor = vscode.window.activeTextEditor;
      let defaultValue = '';
      
      if (editor) {
        const text = editor.document.getText();
        const table = extractTableFromContent(text);
        if (table) {
          defaultValue = `${table}.*`;
        }
      }

      const fieldSpec = await vscode.window.showInputBox({
        prompt: 'Enter table.field to analyze (e.g., users.email or users.*)',
        placeHolder: 'table.field or table.*',
        value: defaultValue
      });

      if (!fieldSpec) return;

      sidebarProvider.addLog(`🔍 Analyzing impact: ${fieldSpec}...`);

      try {
        // Run deca impact via CLI
        const terminal = vscode.window.createTerminal({
          name: 'DECA Impact Analysis',
          cwd: workspacePath
        });
        terminal.show();
        terminal.sendText(`npx ts-node deca-extension/src/cli.ts impact ${fieldSpec}`);
        
        sidebarProvider.addLog(`✅ Impact analysis started for ${fieldSpec}`);
        vscode.window.showInformationMessage(`DECA Impact: Analyzing ${fieldSpec}...`);
      } catch (err: any) {
        sidebarProvider.addLog(`❌ Impact analysis failed: ${err.message}`);
        vscode.window.showErrorMessage(`DECA Impact failed: ${err.message}`);
      }
    })
  );

  // -------------------------------------------------------------------------
  // MIGRATION FILE WATCHER & DIAGNOSTICS
  // -------------------------------------------------------------------------
  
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
      migrationDiagnostics.delete(document.uri);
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

  sidebarProvider.addLog('🚀 DECA Extension v0.2.0 activated');
  sidebarProvider.addLog('🗄️ Migration detection enabled');
}

export function deactivate() {
  migrationDiagnostics.clear();
}

// ============================================================================
// WORKFLOW HTML GENERATOR
// ============================================================================

function generateWorkflowHtml(workflow: { mermaid: string; nodeContexts: Record<string, any> }): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>DECA Workflow</title>
  <script src="https://cdn.jsdelivr.net/npm/mermaid/dist/mermaid.min.js"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f5f5f5; }
    .container { display: flex; height: 100vh; }
    .diagram-panel { flex: 1; overflow: auto; padding: 20px; background: white; }
    .sidebar { width: 300px; background: #1a1a2e; color: white; overflow-y: auto; padding: 20px; }
    .sidebar h1 { font-size: 18px; margin-bottom: 20px; }
    .sidebar p { font-size: 12px; opacity: 0.7; }
    #mermaid-diagram { min-height: 400px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="diagram-panel">
      <div id="mermaid-diagram"></div>
    </div>
    <div class="sidebar">
      <h1>📊 DECA Workflow</h1>
      <p>Generated: ${new Date().toISOString()}</p>
      <p style="margin-top: 20px;">${Object.keys(workflow.nodeContexts).length} pages mapped</p>
    </div>
  </div>
  <script>
    mermaid.initialize({ startOnLoad: false, theme: 'default' });
    async function render() {
      const { svg } = await mermaid.render('diagram', \`${workflow.mermaid.replace(/`/g, '\\`')}\`);
      // Note: Mermaid SVG is trusted library output from workflow data, not user input - safe for innerHTML
      document.getElementById('mermaid-diagram').innerHTML = svg;
    }
    render();
  </script>
</body>
</html>`;
}
