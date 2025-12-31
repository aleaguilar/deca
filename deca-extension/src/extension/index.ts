/**
 * DECA VS Code Extension Entry Point
 * Thin orchestrator that initializes all extension services
 */
import * as vscode from 'vscode';
import { DecaEngine } from '../DecaEngine';
import { DecaSidebarProvider } from './sidebar';
import { registerCommands } from './commands';
import { registerMigrationWatchers, clearAllMigrationDiagnostics } from './migrations';

// ============================================================================
// MODULE STATE
// ============================================================================

let sidebarProvider: DecaSidebarProvider;

// ============================================================================
// ACTIVATION
// ============================================================================

export function activate(context: vscode.ExtensionContext): void {
  const engine = new DecaEngine();
  
  // Initialize sidebar provider
  sidebarProvider = new DecaSidebarProvider(context.extensionUri);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(DecaSidebarProvider.viewType, sidebarProvider)
  );

  // Register all commands
  registerCommands(context, engine, sidebarProvider);

  // Register migration file watchers & diagnostics
  registerMigrationWatchers(context);

  // Log activation
  sidebarProvider.addLog('🚀 DECA Extension v0.2.0 activated');
  sidebarProvider.addLog('🗄️ Migration detection enabled');
}

// ============================================================================
// DEACTIVATION
// ============================================================================

export function deactivate(): void {
  clearAllMigrationDiagnostics();
}

// ============================================================================
// RE-EXPORTS
// ============================================================================

export { DecaSidebarProvider } from './sidebar';
export { registerCommands } from './commands';
export { generateWorkflowHtml, WorkflowData } from './panels';
export { 
  isMigrationFile, 
  extractTableFromContent, 
  updateMigrationDiagnostics 
} from './migrations';

