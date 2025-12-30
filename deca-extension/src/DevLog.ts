/**
 * DECA DevLog - Development Journal Module
 * Version: 1.0.0 (DECA v0.7.0)
 * 
 * Provides session continuity for AI-assisted development by maintaining
 * a development journal alongside CONTEXT.yaml manifests.
 */

import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'yaml';
import {
  DevLog,
  DevLogSession,
  DevLogDecision,
  DevLogDebt,
  DevLogRoadmapItem,
  DevLogContext,
  DevLogPRD,
  DevLogTask,
  SessionCategory,
  DEVLOG_VERSION
} from './types';

// ============================================================================
// CONSTANTS
// ============================================================================

export const DEVLOG_FILENAME = 'DEV_LOG.yaml';

const DEFAULT_MODULE_STATE = {
  status: 'stable' as const,
  last_updated: new Date().toISOString(),
  description: 'Module initialized'
};

// ============================================================================
// DEVLOG CLASS
// ============================================================================

export class DevLogManager {
  private workspacePath: string;

  constructor(workspacePath: string) {
    this.workspacePath = workspacePath;
  }

  // --------------------------------------------------------------------------
  // FILE OPERATIONS
  // --------------------------------------------------------------------------

  /**
   * Get the path to DEV_LOG.yaml for a given module directory
   */
  getDevLogPath(modulePath: string): string {
    const fullPath = path.isAbsolute(modulePath) 
      ? modulePath 
      : path.join(this.workspacePath, modulePath);
    return path.join(fullPath, DEVLOG_FILENAME);
  }

  /**
   * Check if a DEV_LOG.yaml exists for a module
   */
  exists(modulePath: string): boolean {
    return fs.existsSync(this.getDevLogPath(modulePath));
  }

  /**
   * Read DEV_LOG.yaml for a module
   */
  read(modulePath: string): DevLog | null {
    const devLogPath = this.getDevLogPath(modulePath);
    
    if (!fs.existsSync(devLogPath)) {
      return null;
    }

    try {
      const content = fs.readFileSync(devLogPath, 'utf-8');
      return yaml.parse(content) as DevLog;
    } catch (error) {
      console.error(`Failed to read DEV_LOG at ${devLogPath}:`, error);
      return null;
    }
  }

  /**
   * Write DEV_LOG.yaml for a module
   */
  write(modulePath: string, devLog: DevLog): void {
    const devLogPath = this.getDevLogPath(modulePath);
    
    // Add header comment
    const header = `# DECA Development Log (v${DEVLOG_VERSION})
# Generated: ${new Date().toISOString()}
# 
# This file tracks the development history of this module.
# It provides context for AI agents across sessions.
#
# DO NOT EDIT MANUALLY - Use 'deca log' commands

`;
    
    const content = header + yaml.stringify(devLog, {
      indent: 2,
      lineWidth: 100
    });
    
    fs.writeFileSync(devLogPath, content, 'utf-8');
  }

  /**
   * Initialize a new DEV_LOG for a module
   */
  initialize(modulePath: string, name?: string): DevLog {
    const relativePath = path.relative(this.workspacePath, 
      path.isAbsolute(modulePath) ? modulePath : path.join(this.workspacePath, modulePath)
    );
    
    const devLog: DevLog = {
      module: {
        path: relativePath,
        name: name || path.basename(relativePath) || 'Root Module'
      },
      current_state: {
        ...DEFAULT_MODULE_STATE,
        last_updated: new Date().toISOString()
      },
      sessions: []
    };

    this.write(modulePath, devLog);
    return devLog;
  }

  // --------------------------------------------------------------------------
  // SESSION OPERATIONS
  // --------------------------------------------------------------------------

  /**
   * Generate a session ID in format: YYYYMMDD_HHMMSS_XXXX
   */
  generateSessionId(): string {
    const now = new Date();
    const date = now.toISOString().slice(0, 10).replace(/-/g, '');
    const time = now.toISOString().slice(11, 19).replace(/:/g, '');
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `${date}_${time}_${random}`;
  }

  /**
   * Add a new session to DEV_LOG
   */
  addSession(
    modulePath: string, 
    session: Omit<DevLogSession, 'id' | 'date'>
  ): DevLogSession {
    let devLog = this.read(modulePath);
    
    if (!devLog) {
      devLog = this.initialize(modulePath);
    }

    const fullSession: DevLogSession = {
      id: this.generateSessionId(),
      date: new Date().toISOString().slice(0, 10),
      ...session
    };

    devLog.sessions.push(fullSession);
    devLog.current_state.last_updated = new Date().toISOString();
    
    if (session.description) {
      devLog.current_state.status = 'in-progress';
    }

    this.write(modulePath, devLog);
    return fullSession;
  }

  /**
   * Update an existing session (e.g., add handoff notes at end)
   */
  updateSession(
    modulePath: string, 
    sessionId: string, 
    updates: Partial<DevLogSession>
  ): boolean {
    const devLog = this.read(modulePath);
    
    if (!devLog) {
      return false;
    }

    const sessionIndex = devLog.sessions.findIndex(s => s.id === sessionId);
    
    if (sessionIndex === -1) {
      return false;
    }

    devLog.sessions[sessionIndex] = {
      ...devLog.sessions[sessionIndex],
      ...updates
    };

    devLog.current_state.last_updated = new Date().toISOString();
    
    // Update status based on outcome
    if (updates.outcome?.reconcile_passed) {
      devLog.current_state.status = 'stable';
    }

    this.write(modulePath, devLog);
    return true;
  }

  /**
   * Get the most recent session for a module
   */
  getLastSession(modulePath: string): DevLogSession | null {
    const devLog = this.read(modulePath);
    
    if (!devLog || devLog.sessions.length === 0) {
      return null;
    }

    return devLog.sessions[devLog.sessions.length - 1];
  }

  /**
   * Get context from DEV_LOG for starting a new session
   */
  getSessionContext(modulePath: string): DevLogContext {
    const devLog = this.read(modulePath);

    if (!devLog) {
      return {
        known_issues: [],
        roadmap: [],
        recent_decisions: [],
        session_count: 0
      };
    }

    const lastSession = this.getLastSession(modulePath);
    
    // Get decisions from last 30 days
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const recentDecisions = (devLog.decisions || []).filter(d => {
      return new Date(d.date) >= thirtyDaysAgo;
    });

    // Get unresolved issues
    const unresolvedIssues = (devLog.known_issues || []).filter(i => {
      return !i.resolved_session;
    });

    return {
      handoff_notes: lastSession?.handoff_notes,
      known_issues: unresolvedIssues,
      roadmap: devLog.roadmap || [],
      recent_decisions: recentDecisions,
      session_count: devLog.sessions.length
    };
  }

  // --------------------------------------------------------------------------
  // DECISION OPERATIONS
  // --------------------------------------------------------------------------

  /**
   * Add an architecture decision
   */
  addDecision(
    modulePath: string, 
    decision: Omit<DevLogDecision, 'date'>
  ): DevLogDecision {
    let devLog = this.read(modulePath);
    
    if (!devLog) {
      devLog = this.initialize(modulePath);
    }

    const fullDecision: DevLogDecision = {
      date: new Date().toISOString().slice(0, 10),
      ...decision
    };

    devLog.decisions = devLog.decisions || [];
    devLog.decisions.push(fullDecision);
    devLog.current_state.last_updated = new Date().toISOString();

    this.write(modulePath, devLog);
    return fullDecision;
  }

  // --------------------------------------------------------------------------
  // TECH DEBT OPERATIONS
  // --------------------------------------------------------------------------

  /**
   * Generate a debt ID
   */
  private generateDebtId(devLog: DevLog): string {
    const existingIds = (devLog.known_issues || [])
      .map(i => parseInt(i.id.replace('DEBT-', ''), 10))
      .filter(n => !isNaN(n));
    
    const nextNum = existingIds.length > 0 ? Math.max(...existingIds) + 1 : 1;
    return `DEBT-${nextNum.toString().padStart(3, '0')}`;
  }

  /**
   * Add a tech debt item
   */
  addDebt(
    modulePath: string, 
    debt: Omit<DevLogDebt, 'id' | 'added_session'>,
    sessionId?: string
  ): DevLogDebt {
    let devLog = this.read(modulePath);
    
    if (!devLog) {
      devLog = this.initialize(modulePath);
    }

    const fullDebt: DevLogDebt = {
      id: this.generateDebtId(devLog),
      added_session: sessionId || this.generateSessionId(),
      ...debt
    };

    devLog.known_issues = devLog.known_issues || [];
    devLog.known_issues.push(fullDebt);
    devLog.current_state.last_updated = new Date().toISOString();

    this.write(modulePath, devLog);
    return fullDebt;
  }

  /**
   * Resolve a tech debt item
   */
  resolveDebt(modulePath: string, debtId: string, sessionId: string): boolean {
    const devLog = this.read(modulePath);
    
    if (!devLog || !devLog.known_issues) {
      return false;
    }

    const debtIndex = devLog.known_issues.findIndex(i => i.id === debtId);
    
    if (debtIndex === -1) {
      return false;
    }

    devLog.known_issues[debtIndex].resolved_session = sessionId;
    devLog.current_state.last_updated = new Date().toISOString();

    this.write(modulePath, devLog);
    return true;
  }

  // --------------------------------------------------------------------------
  // ROADMAP OPERATIONS
  // --------------------------------------------------------------------------

  /**
   * Add a roadmap item
   */
  addRoadmapItem(modulePath: string, item: DevLogRoadmapItem): void {
    let devLog = this.read(modulePath);
    
    if (!devLog) {
      devLog = this.initialize(modulePath);
    }

    devLog.roadmap = devLog.roadmap || [];
    devLog.roadmap.push(item);
    
    // Sort by priority
    devLog.roadmap.sort((a, b) => {
      const order = { high: 0, medium: 1, low: 2 };
      return order[a.priority] - order[b.priority];
    });

    devLog.current_state.last_updated = new Date().toISOString();
    this.write(modulePath, devLog);
  }

  /**
   * Remove a roadmap item (when completed)
   */
  removeRoadmapItem(modulePath: string, feature: string): boolean {
    const devLog = this.read(modulePath);
    
    if (!devLog || !devLog.roadmap) {
      return false;
    }

    const initialLength = devLog.roadmap.length;
    devLog.roadmap = devLog.roadmap.filter(i => i.feature !== feature);

    if (devLog.roadmap.length === initialLength) {
      return false;
    }

    devLog.current_state.last_updated = new Date().toISOString();
    this.write(modulePath, devLog);
    return true;
  }

  // --------------------------------------------------------------------------
  // DISCOVERY
  // --------------------------------------------------------------------------

  /**
   * Find all DEV_LOG.yaml files in workspace
   */
  findAll(): string[] {
    const devLogs: string[] = [];

    const scan = (dir: string): void => {
      if (!fs.existsSync(dir)) return;
      
      try {
        const items = fs.readdirSync(dir, { withFileTypes: true });
        
        for (const item of items) {
          if (item.name === 'node_modules' || item.name.startsWith('.')) {
            continue;
          }

          const fullPath = path.join(dir, item.name);
          
          if (item.isDirectory()) {
            scan(fullPath);
          } else if (item.name === DEVLOG_FILENAME) {
            devLogs.push(path.relative(this.workspacePath, path.dirname(fullPath)));
          }
        }
      } catch {
        // Ignore permission errors
      }
    };

    scan(this.workspacePath);
    return devLogs;
  }

  /**
   * Find modules with CONTEXT.yaml but no DEV_LOG.yaml
   */
  findMissingDevLogs(): string[] {
    const missing: string[] = [];

    const scan = (dir: string): void => {
      if (!fs.existsSync(dir)) return;
      
      try {
        const items = fs.readdirSync(dir, { withFileTypes: true });
        
        const hasContext = items.some(i => i.name === 'CONTEXT.yaml');
        const hasDevLog = items.some(i => i.name === DEVLOG_FILENAME);
        
        if (hasContext && !hasDevLog) {
          missing.push(path.relative(this.workspacePath, dir));
        }
        
        for (const item of items) {
          if (item.name === 'node_modules' || item.name.startsWith('.')) {
            continue;
          }

          if (item.isDirectory()) {
            scan(path.join(dir, item.name));
          }
        }
      } catch {
        // Ignore permission errors
      }
    };

    scan(this.workspacePath);
    return missing;
  }

  // --------------------------------------------------------------------------
  // FORMATTING
  // --------------------------------------------------------------------------

  /**
   * Format DEV_LOG for display
   */
  formatForDisplay(devLog: DevLog): string {
    const lines: string[] = [];

    lines.push('═'.repeat(70));
    lines.push(` 📓 DEV_LOG: ${devLog.module.name}`);
    lines.push('═'.repeat(70));
    lines.push('');
    
    lines.push(`Path: ${devLog.module.path}`);
    lines.push(`Status: ${devLog.current_state.status}`);
    lines.push(`Last Updated: ${devLog.current_state.last_updated}`);
    lines.push('');
    
    if (devLog.current_state.description) {
      lines.push('Description:');
      lines.push(`  ${devLog.current_state.description}`);
      lines.push('');
    }

    // Recent sessions
    if (devLog.sessions.length > 0) {
      lines.push('─'.repeat(70));
      lines.push(' 📅 Recent Sessions');
      lines.push('─'.repeat(70));
      lines.push('');
      
      const recent = devLog.sessions.slice(-5).reverse();
      for (const session of recent) {
        const status = session.outcome?.reconcile_passed ? '✓' : '○';
        lines.push(`  ${status} ${session.id} [${session.category}]`);
        lines.push(`    ${session.description}`);
        if (session.handoff_notes) {
          lines.push(`    → ${session.handoff_notes.split('\n')[0]}`);
        }
        lines.push('');
      }
    }

    // Known issues
    const unresolvedIssues = (devLog.known_issues || []).filter(i => !i.resolved_session);
    if (unresolvedIssues.length > 0) {
      lines.push('─'.repeat(70));
      lines.push(' ⚠️  Known Issues');
      lines.push('─'.repeat(70));
      lines.push('');
      
      for (const issue of unresolvedIssues) {
        const severityIcon = {
          low: '○',
          medium: '◐',
          high: '●',
          critical: '🔴'
        }[issue.severity];
        
        lines.push(`  ${severityIcon} ${issue.id} [${issue.severity}]`);
        lines.push(`    ${issue.description}`);
        if (issue.suggested_fix) {
          lines.push(`    Fix: ${issue.suggested_fix}`);
        }
        lines.push('');
      }
    }

    // Roadmap
    if (devLog.roadmap && devLog.roadmap.length > 0) {
      lines.push('─'.repeat(70));
      lines.push(' 🗺️  Roadmap');
      lines.push('─'.repeat(70));
      lines.push('');
      
      for (const item of devLog.roadmap) {
        const priorityIcon = {
          high: '🔺',
          medium: '🔸',
          low: '🔹'
        }[item.priority];
        
        lines.push(`  ${priorityIcon} ${item.feature}`);
        if (item.notes) {
          lines.push(`    ${item.notes}`);
        }
      }
      lines.push('');
    }

    lines.push('═'.repeat(70));

    return lines.join('\n');
  }

  /**
   * Format session context for agent prompt
   */
  formatContextForPrompt(context: DevLogContext, modulePath: string): string {
    const lines: string[] = [];

    lines.push('## Context from DEV_LOG');
    lines.push('');

    if (context.session_count > 0) {
      lines.push(`Previous sessions: ${context.session_count}`);
      lines.push('');
    }

    if (context.handoff_notes) {
      lines.push('### Handoff Notes from Last Session');
      lines.push('');
      lines.push(context.handoff_notes);
      lines.push('');
    }

    if (context.known_issues.length > 0) {
      lines.push('### Known Issues');
      lines.push('');
      for (const issue of context.known_issues) {
        lines.push(`- **${issue.id}** (${issue.severity}): ${issue.description}`);
        if (issue.suggested_fix) {
          lines.push(`  - Fix: ${issue.suggested_fix}`);
        }
      }
      lines.push('');
    }

    if (context.roadmap.length > 0) {
      lines.push('### Roadmap');
      lines.push('');
      for (const item of context.roadmap) {
        lines.push(`- [${item.priority.toUpperCase()}] ${item.feature}`);
      }
      lines.push('');
    }

    if (context.recent_decisions.length > 0) {
      lines.push('### Recent Decisions');
      lines.push('');
      for (const decision of context.recent_decisions.slice(0, 3)) {
        lines.push(`- **${decision.decision}** (${decision.date})`);
        lines.push(`  - Rationale: ${decision.rationale}`);
      }
      lines.push('');
    }

    return lines.join('\n');
  }
}

// ============================================================================
// CONVENIENCE FUNCTIONS
// ============================================================================

/**
 * Create a DevLogManager for a workspace
 */
export function createDevLogManager(workspacePath: string): DevLogManager {
  return new DevLogManager(workspacePath);
}

/**
 * Quick check if DEV_LOG exists
 */
export function devLogExists(workspacePath: string, modulePath: string): boolean {
  const manager = new DevLogManager(workspacePath);
  return manager.exists(modulePath);
}

/**
 * Get session context for a module
 */
export function getDevLogContext(
  workspacePath: string, 
  modulePath: string
): DevLogContext {
  const manager = new DevLogManager(workspacePath);
  return manager.getSessionContext(modulePath);
}

