/**
 * Sidebar Provider Module
 * DECA sidebar webview for VS Code
 */
import * as vscode from 'vscode';
import { DecaEngine, StatusInfo } from '../DecaEngine';

// ============================================================================
// CONSTANTS
// ============================================================================

/** Maximum number of logs to retain in sidebar */
const MAX_LOGS = 50;

/** Number of logs to display in UI */
const DISPLAY_LOGS = 10;

// ============================================================================
// SIDEBAR PROVIDER
// ============================================================================

export class DecaSidebarProvider implements vscode.WebviewViewProvider {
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
    if (this._logs.length > MAX_LOGS) this._logs.shift();
    this.updateWebview();
  }

  public resolveWebviewView(
    webviewView: vscode.WebviewView,
    _context: vscode.WebviewViewResolveContext,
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
      try {
        status = await this._engine.getStatus(workspacePath);
      } catch (err) {
        console.error('DECA: Failed to get status:', err);
        // Keep default status values as fallback
      }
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

    const logs = this._logs.slice(-DISPLAY_LOGS).map(l => `<div class="log">${this._escapeHtml(l)}</div>`).join('');

    return getSidebarHtml(s, logs);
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
// HTML HELPERS
// ============================================================================

function escapeHtmlForSidebar(text: string | undefined): string {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ============================================================================
// HTML TEMPLATE
// ============================================================================

function getSidebarHtml(s: StatusInfo, logs: string): string {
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
  
  ${s.hasSession ? `<div class="session-banner">🎮 Session Active: ${escapeHtmlForSidebar(s.sessionId) || 'Unknown'}</div>` : ''}
  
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

