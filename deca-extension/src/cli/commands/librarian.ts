/**
 * deca librarian - Proactive code coordination layer (v0.9.2)
 *
 * Prevents duplicate work across parallel agents and enables code reuse.
 * Maintains a searchable registry of all code artifacts (functions,
 * components, hooks, types, endpoints, tables) and a reservation system
 * for builds in progress.
 *
 * Usage:
 *   deca librarian query "auth"                Search for existing code
 *   deca librarian query "useAuth" --category hook
 *   deca librarian reserve "useAuth" --category hook --agent WI-00042
 *   deca librarian release RES-00001           Mark build as complete
 *   deca librarian status                      Show registry state
 *   deca librarian index                       Force rebuild index
 */

import { colors, log, logSuccess, logError, logWarning, logInfo } from '../utils';
import { getCurrentSession } from '../io/session-store';
import { getCurrentWorkItem } from '../io/work-item-store';
import {
  buildRegistry,
  queryRegistry,
  reserveBuild,
  releaseBuild,
  markBuilding,
  abandonStale,
  getLibrarianStatus,
} from '../../engine/librarian';
import type { RegistryCategory, RegistryEntry, LibrarianReservation } from '../../types';

// ============================================================================
// QUERY
// ============================================================================

function runQuery(
  workspacePath: string,
  need: string,
  category?: RegistryCategory
): void {
  const session = getCurrentSession(workspacePath);
  const currentWi = getCurrentWorkItem(workspacePath);
  const agentId = currentWi?.workItemId || 'unknown';

  log(`\n🔍 Librarian Query: "${need}"${category ? ` (${category})` : ''}`, colors.bright);
  console.log('');

  const response = queryRegistry(workspacePath, {
    need,
    category,
    agentId,
    sessionId: session?.sessionId,
  });

  // Found — reuse these
  if (response.found.length > 0) {
    log(`  ✅ Found ${response.found.length} existing artifact(s) — REUSE:`, colors.reset);
    for (const entry of response.found) {
      log(`     ${formatEntry(entry)}`, colors.dim);
    }
    console.log('');
  }

  // Reserved — wait for these
  if (response.reserved.length > 0) {
    log(`  ⏳ ${response.reserved.length} artifact(s) being built by other agents — WAIT:`, colors.reset);
    for (const res of response.reserved) {
      log(`     ${formatReservation(res)}`, colors.dim);
    }
    console.log('');
  }

  // Build list — build these
  if (response.buildList.length > 0) {
    log(`  🔨 ${response.buildList.length} artifact(s) not found — BUILD:`, colors.reset);
    for (const name of response.buildList) {
      log(`     "${name}" — not found and not reserved`, colors.dim);
    }
    console.log('');
  }

  if (response.found.length === 0 && response.reserved.length === 0 && response.buildList.length === 0) {
    log('  No results. Try a broader search term.', colors.dim);
    console.log('');
  }
}

// ============================================================================
// RESERVE
// ============================================================================

function runReserve(
  workspacePath: string,
  name: string,
  category: RegistryCategory,
  agentIdOverride?: string,
  targetFile?: string
): void {
  const session = getCurrentSession(workspacePath);
  const currentWi = getCurrentWorkItem(workspacePath);
  const agentId = agentIdOverride || currentWi?.workItemId || 'unknown';
  const sessionId = session?.sessionId || 'unknown';

  log(`\n📌 Reserving: "${name}" (${category})`, colors.bright);

  try {
    const reservation = reserveBuild(workspacePath, {
      agentId,
      sessionId,
      category,
      name,
      targetFile,
    });

    logSuccess(`Reserved: ${reservation.id}`);
    log(`  Agent: ${reservation.agentId}`, colors.dim);
    log(`  TTL: ${reservation.ttlMinutes} minutes`, colors.dim);
    if (reservation.targetFile) {
      log(`  Target: ${reservation.targetFile}`, colors.dim);
    }
  } catch (err: any) {
    logError(`Reservation failed: ${err.message}`);
    process.exit(1);
  }

  console.log('');
}

// ============================================================================
// RELEASE
// ============================================================================

function runRelease(workspacePath: string, reservationId: string): void {
  log(`\n✅ Releasing: ${reservationId}`, colors.bright);

  const released = releaseBuild(workspacePath, reservationId);

  if (released) {
    logSuccess(`Released: ${released.id} ("${released.name}")`);
    log(`  Completed at: ${released.completedAt}`, colors.dim);
  } else {
    logError(`Reservation not found: ${reservationId}`);
    process.exit(1);
  }

  console.log('');
}

// ============================================================================
// STATUS
// ============================================================================

function runStatus(workspacePath: string): void {
  const status = getLibrarianStatus(workspacePath);

  log('\n📚 Librarian Status', colors.bright);
  console.log('');

  if (!status.indexed) {
    log('  Registry not built yet. Run: deca librarian index', colors.dim);
    console.log('');
    return;
  }

  log(`  Indexed: ${status.indexed ? 'yes' : 'no'}`, colors.dim);
  log(`  Last built: ${status.lastBuiltAt?.split('T')[0] || 'never'}`, colors.dim);
  log(`  Stale: ${status.isStale ? 'yes (run "deca librarian index" to refresh)' : 'no'}`, colors.dim);
  log(`  Total entries: ${status.entryCount}`, colors.dim);
  console.log('');

  // Category breakdown
  const cats = status.entriesByCategory;
  if (Object.keys(cats).length > 0) {
    log('  By category:', colors.reset);
    for (const [cat, count] of Object.entries(cats)) {
      log(`    ${cat}: ${count}`, colors.dim);
    }
    console.log('');
  }

  // Reservations
  log(`  Active reservations: ${status.activeReservations}`, colors.dim);
  if (status.staleReservations > 0) {
    logWarning(`  Stale reservations: ${status.staleReservations} (run "deca librarian cleanup")`);
  }
  console.log('');
}

// ============================================================================
// INDEX
// ============================================================================

function runIndex(workspacePath: string): void {
  log('\n🔄 Building Librarian registry...', colors.cyan);

  const registry = buildRegistry(workspacePath);

  logSuccess(`Indexed ${registry.entries.length} artifacts from ${registry.filesScanned} files`);

  // Category summary
  const cats = new Map<string, number>();
  for (const entry of registry.entries) {
    cats.set(entry.category, (cats.get(entry.category) || 0) + 1);
  }
  for (const [cat, count] of cats) {
    log(`  ${cat}: ${count}`, colors.dim);
  }

  console.log('');
}

// ============================================================================
// CLEANUP
// ============================================================================

function runCleanup(workspacePath: string): void {
  log('\n🧹 Cleaning up stale reservations...', colors.cyan);

  const abandoned = abandonStale(workspacePath);

  if (abandoned.length > 0) {
    logSuccess(`Abandoned ${abandoned.length} stale reservation(s)`);
    for (const res of abandoned) {
      log(`  ${res.id}: "${res.name}" (${res.category}) — agent ${res.agentId}`, colors.dim);
    }
  } else {
    log('  No stale reservations found.', colors.dim);
  }

  console.log('');
}

// ============================================================================
// HELPERS
// ============================================================================

function formatEntry(entry: RegistryEntry): string {
  const meta: string[] = [];
  if (entry.metadata.async) meta.push('async');
  if (entry.metadata.kind) meta.push(entry.metadata.kind as string);
  const metaStr = meta.length > 0 ? ` (${meta.join(', ')})` : '';
  return `[${entry.category}] ${entry.name}${metaStr} — ${entry.file}`;
}

function formatReservation(res: LibrarianReservation): string {
  return `[${res.category}] ${res.name} — reserved by ${res.agentId} (${res.id}, ${res.status})`;
}

// ============================================================================
// MAIN COMMAND
// ============================================================================

export async function runLibrarianCommand(
  workspacePath: string,
  subCommand: string,
  args: string[]
): Promise<void> {
  const getArg = (flag: string): string | undefined => {
    const idx = args.indexOf(flag);
    return idx !== -1 ? args[idx + 1] : undefined;
  };

  switch (subCommand) {
    case 'query': {
      const need = args[0];
      if (!need || need.startsWith('--')) {
        logError('Usage: deca librarian query "search term" [--category function|component|hook|type]');
        process.exit(1);
      }
      const category = getArg('--category') as RegistryCategory | undefined;
      runQuery(workspacePath, need, category);
      break;
    }

    case 'reserve': {
      const name = args[0];
      const category = getArg('--category') as RegistryCategory | undefined;
      if (!name || name.startsWith('--') || !category) {
        logError('Usage: deca librarian reserve "name" --category function|component|hook|type [--agent WI-00042]');
        process.exit(1);
      }
      const agentId = getArg('--agent');
      const targetFile = getArg('--target');
      runReserve(workspacePath, name, category, agentId, targetFile);
      break;
    }

    case 'building': {
      const reservationId = args[0];
      if (!reservationId) {
        logError('Usage: deca librarian building RES-00001');
        process.exit(1);
      }
      const result = markBuilding(workspacePath, reservationId);
      if (result) {
        logSuccess(`Marked ${reservationId} as building`);
      } else {
        logError(`Reservation not found or not in reserved state: ${reservationId}`);
      }
      break;
    }

    case 'release': {
      const reservationId = args[0];
      if (!reservationId) {
        logError('Usage: deca librarian release RES-00001');
        process.exit(1);
      }
      runRelease(workspacePath, reservationId);
      break;
    }

    case 'status':
      runStatus(workspacePath);
      break;

    case 'index':
      runIndex(workspacePath);
      break;

    case 'cleanup':
      runCleanup(workspacePath);
      break;

    default:
      log('\nDECA Librarian - Code Coordination Layer (v0.9.2)', colors.bright);
      console.log('');
      log('Commands:', colors.reset);
      log('  deca librarian query "auth"                    Search for existing code', colors.dim);
      log('  deca librarian query "useAuth" --category hook Filter by category', colors.dim);
      log('  deca librarian reserve "useAuth" --category hook  Reserve a build', colors.dim);
      log('  deca librarian building RES-00001              Mark as in-progress', colors.dim);
      log('  deca librarian release RES-00001               Mark build as complete', colors.dim);
      log('  deca librarian status                          Show registry state', colors.dim);
      log('  deca librarian index                           Force rebuild index', colors.dim);
      log('  deca librarian cleanup                         Abandon stale reservations', colors.dim);
      console.log('');
      log('Categories: function, component, hook, type, constant, endpoint, table', colors.dim);
      console.log('');
      break;
  }
}
