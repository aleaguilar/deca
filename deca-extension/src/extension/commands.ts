/**
 * Command Registration Module
 * Registers all DECA VS Code commands
 */
import * as vscode from 'vscode';
import { DecaEngine } from '../DecaEngine';
import { DecaSidebarProvider } from './sidebar';
import { generateWorkflowHtml } from './panels';
import { extractTableFromContent } from './migrations';

// ============================================================================
// CONSTANTS
// ============================================================================

/** Maximum mismatches to show in sidebar */
const MAX_SIDEBAR_MISMATCHES = 5;

/** Maximum violations to show in sidebar */
const MAX_SIDEBAR_VIOLATIONS = 5;

/** Shared output channel for reconcile results (lazy initialized) */
let reconcileOutputChannel: vscode.OutputChannel | undefined;

// ============================================================================
// HELPER
// ============================================================================

function getWorkspacePath(): string | undefined {
  return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
}

// ============================================================================
// COMMAND REGISTRATION
// ============================================================================

export function registerCommands(
  context: vscode.ExtensionContext,
  engine: DecaEngine,
  sidebarProvider: DecaSidebarProvider
): void {
  // Install Command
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
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        sidebarProvider.addLog(`❌ Install failed: ${message}`);
        vscode.window.showErrorMessage(`DECA Install failed: ${message}`);
      }
    })
  );

  // Start Session Command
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
        
        await vscode.env.clipboard.writeText(session.prompt);
        
        sidebarProvider.addLog(`✅ Session ${session.id} started`);
        sidebarProvider.addLog('📋 Prompt copied to clipboard');
        
        vscode.window.showInformationMessage(
          `DECA Session ${session.id} started! Prompt copied to clipboard - paste it to your AI assistant.`
        );
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        sidebarProvider.addLog(`❌ Start session failed: ${message}`);
        vscode.window.showErrorMessage(`DECA Start Session failed: ${message}`);
      }
    })
  );

  // End Session Command
  context.subscriptions.push(
    vscode.commands.registerCommand('deca.endSession', async () => {
      const workspacePath = getWorkspacePath();
      if (!workspacePath) {
        vscode.window.showErrorMessage('DECA: No workspace folder open');
        return;
      }

      sidebarProvider.addLog('⏹️ Ending session...');

      try {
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
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        sidebarProvider.addLog(`❌ End session failed: ${message}`);
        vscode.window.showErrorMessage(`DECA End Session failed: ${message}`);
      }
    })
  );

  // Reconcile Command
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
          
          for (const m of result.mismatches.slice(0, MAX_SIDEBAR_MISMATCHES)) {
            sidebarProvider.addLog(`   ${m.type}: ${m.details}`);
          }
          
          if (result.mismatches.length > MAX_SIDEBAR_MISMATCHES) {
            sidebarProvider.addLog(`   ... and ${result.mismatches.length - MAX_SIDEBAR_MISMATCHES} more`);
          }

          // Reuse shared output channel to prevent accumulation
          if (!reconcileOutputChannel) {
            reconcileOutputChannel = vscode.window.createOutputChannel('DECA Reconcile');
          }
          reconcileOutputChannel.clear();
          reconcileOutputChannel.appendLine('DECA RECONCILIATION FAILED\n');
          reconcileOutputChannel.appendLine('=' .repeat(50) + '\n');
          
          for (const m of result.mismatches) {
            reconcileOutputChannel.appendLine(`[${m.type.toUpperCase()}] ${m.file}`);
            reconcileOutputChannel.appendLine(`  ${m.details}\n`);
          }
          
          reconcileOutputChannel.show();

          vscode.window.showWarningMessage(
            `DECA Reconcile: FAILED ❌ - ${result.mismatches.length} mismatches found`
          );
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        sidebarProvider.addLog(`❌ Reconcile failed: ${message}`);
        vscode.window.showErrorMessage(`DECA Reconcile failed: ${message}`);
      }
    })
  );

  // Verify Command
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
          
          for (const v of result.newViolations.slice(0, MAX_SIDEBAR_VIOLATIONS)) {
            sidebarProvider.addLog(`   ${v.rule}: ${v.file}`);
          }

          vscode.window.showWarningMessage(
            `DECA Verify: FAILED ❌ - ${result.newViolations.length} new violations`
          );
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        sidebarProvider.addLog(`❌ Verify failed: ${message}`);
        vscode.window.showErrorMessage(`DECA Verify failed: ${message}`);
      }
    })
  );

  // Rescan Command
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
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        sidebarProvider.addLog(`❌ Rescan failed: ${message}`);
        vscode.window.showErrorMessage(`DECA Rescan failed: ${message}`);
      }
    })
  );

  // Generate Workflow Command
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

        const html = generateWorkflowHtml(workflow);
        const htmlPath = vscode.Uri.file(`${workspacePath}/DECA_WORKFLOW.html`);
        
        await vscode.workspace.fs.writeFile(htmlPath, Buffer.from(html, 'utf-8'));
        
        sidebarProvider.addLog('✅ Workflow generated: DECA_WORKFLOW.html');
        
        await vscode.env.openExternal(htmlPath);
        
        vscode.window.showInformationMessage('DECA workflow diagram generated!');
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        sidebarProvider.addLog(`❌ Workflow generation failed: ${message}`);
        vscode.window.showErrorMessage(`DECA Workflow failed: ${message}`);
      }
    })
  );

  // Uninstall Command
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
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        sidebarProvider.addLog(`❌ Uninstall failed: ${message}`);
        vscode.window.showErrorMessage(`DECA Uninstall failed: ${message}`);
      }
    })
  );

  // Impact Analysis Command
  context.subscriptions.push(
    vscode.commands.registerCommand('deca.impact', async () => {
      const workspacePath = getWorkspacePath();
      if (!workspacePath) {
        vscode.window.showErrorMessage('DECA: No workspace folder open');
        return;
      }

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
        const terminal = vscode.window.createTerminal({
          name: 'DECA Impact Analysis',
          cwd: workspacePath
        });
        terminal.show();
        terminal.sendText(`npx ts-node deca-extension/src/cli/index.ts impact ${fieldSpec}`);
        
        sidebarProvider.addLog(`✅ Impact analysis started for ${fieldSpec}`);
        vscode.window.showInformationMessage(`DECA Impact: Analyzing ${fieldSpec}...`);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        sidebarProvider.addLog(`❌ Impact analysis failed: ${message}`);
        vscode.window.showErrorMessage(`DECA Impact failed: ${message}`);
      }
    })
  );
}

