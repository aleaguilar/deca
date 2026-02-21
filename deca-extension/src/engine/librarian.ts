/**
 * DECA Librarian Engine (v0.9.2)
 *
 * Proactive code coordination layer that prevents duplicate work
 * across parallel agents and enables code reuse.
 *
 * All operations are deterministic — the registry is built from
 * scanner + manifest data, and reservations use file-level locking
 * (same pattern as ledger.ts).
 *
 * No AI judgment is used.
 */

import * as fs from 'fs';
import * as path from 'path';

import * as ScannerUtils from './scanner';
import * as ManifestUtils from './manifest';

import type {
  ModuleInfo,
  RegistryCategory,
  RegistryEntry,
  LibrarianRegistry,
  LibrarianQuery,
  LibrarianResponse,
  LibrarianReservation,
  ReservationStore,
  LibrarianConfig,
  LibrarianStatus,
} from '../types';

import {
  DEFAULT_LIBRARIAN_CONFIG,
} from '../types';

// ============================================================================
// PATHS
// ============================================================================

export function getLibrarianRoot(workspacePath: string): string {
  return path.join(workspacePath, '.deca', 'librarian');
}

export function getRegistryPath(workspacePath: string): string {
  return path.join(getLibrarianRoot(workspacePath), 'registry.json');
}

export function getReservationsPath(workspacePath: string): string {
  return path.join(getLibrarianRoot(workspacePath), 'reservations.json');
}

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

// ============================================================================
// FILE LOCKING (same pattern as ledger.ts)
// ============================================================================

function sleepSync(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function acquireLock(lockPath: string, retries = 10, baseDelayMs = 25): number {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return fs.openSync(lockPath, 'wx');
    } catch (error) {
      const err = error as NodeJS.ErrnoException;
      if (err.code !== 'EEXIST') throw err;
      if (attempt === retries) {
        throw new Error(`Failed to acquire librarian lock: ${lockPath}`);
      }
      sleepSync(baseDelayMs * (attempt + 1));
    }
  }
  throw new Error(`Failed to acquire librarian lock: ${lockPath}`);
}

function releaseLock(lockPath: string, lockFd: number): void {
  try { fs.closeSync(lockFd); } catch { /* ignore */ }
  try { fs.unlinkSync(lockPath); } catch { /* ignore */ }
}

function withLock<T>(workspacePath: string, fn: () => T): T {
  const libRoot = getLibrarianRoot(workspacePath);
  ensureDir(libRoot);
  const lockPath = path.join(libRoot, 'reservations.json.lock');
  const lockFd = acquireLock(lockPath);
  try {
    return fn();
  } finally {
    releaseLock(lockPath, lockFd);
  }
}

// ============================================================================
// REGISTRY: BUILD
// ============================================================================

/**
 * Build the Librarian registry from scanner + manifest data.
 * This is deterministic — reads existing DECA data, no AI.
 */
export function buildRegistry(workspacePath: string): LibrarianRegistry {
  const modules = ScannerUtils.scanModules(workspacePath);
  const coverageMap = ManifestUtils.buildManifestCoverageMap(workspacePath);
  const now = new Date().toISOString();

  const entries: RegistryEntry[] = [];

  for (const mod of modules) {
    const details = mod.exportDetails;
    if (!details) continue;

    // Functions
    for (const fn of details.functions) {
      entries.push({
        name: fn.name,
        file: mod.path,
        category: 'function',
        metadata: {
          async: fn.async,
          params: fn.params,
          returnType: fn.returnType,
        },
        lastVerifiedAt: now,
      });
    }

    // Components
    for (const comp of details.components) {
      entries.push({
        name: comp.name,
        file: mod.path,
        category: 'component',
        metadata: {
          props: comp.props,
          isDefault: comp.isDefault,
        },
        lastVerifiedAt: now,
      });
    }

    // Hooks
    for (const hook of details.hooks) {
      entries.push({
        name: hook.name,
        file: mod.path,
        category: 'hook',
        metadata: {
          params: hook.params,
          returns: hook.returns,
        },
        lastVerifiedAt: now,
      });
    }

    // Types
    for (const type of details.types) {
      entries.push({
        name: type.name,
        file: mod.path,
        category: 'type',
        metadata: {
          kind: type.kind,
        },
        lastVerifiedAt: now,
      });
    }

    // Constants
    for (const constant of details.constants) {
      entries.push({
        name: constant,
        file: mod.path,
        category: 'constant',
        metadata: {},
        lastVerifiedAt: now,
      });
    }

    // Endpoints
    if (mod.endpoints) {
      for (const ep of mod.endpoints) {
        entries.push({
          name: `${ep.method} ${ep.path}`,
          file: mod.path,
          category: 'endpoint',
          metadata: {
            method: ep.method,
            path: ep.path,
            handler: ep.handler,
          },
          lastVerifiedAt: now,
        });
      }
    }

    // Database tables
    if (mod.database) {
      for (const table of mod.database.tables) {
        // Avoid duplicates — only add if not already present
        if (!entries.some(e => e.category === 'table' && e.name === table)) {
          entries.push({
            name: table,
            file: mod.path,
            category: 'table',
            metadata: {
              operations: mod.database.operations
                .filter(op => op.target === table)
                .map(op => op.type),
            },
            lastVerifiedAt: now,
          });
        }
      }
    }
  }

  const registry: LibrarianRegistry = {
    schemaVersion: '0.9.2',
    builtAt: now,
    entries,
    filesScanned: modules.length,
    manifestsRead: coverageMap.size,
  };

  // Persist
  const libRoot = getLibrarianRoot(workspacePath);
  ensureDir(libRoot);
  fs.writeFileSync(getRegistryPath(workspacePath), JSON.stringify(registry, null, 2));

  return registry;
}

// ============================================================================
// REGISTRY: READ
// ============================================================================

export function readRegistry(workspacePath: string): LibrarianRegistry | null {
  const registryPath = getRegistryPath(workspacePath);
  if (!fs.existsSync(registryPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(registryPath, 'utf-8')) as LibrarianRegistry;
  } catch {
    return null;
  }
}

function isRegistryStale(registry: LibrarianRegistry, staleTtlMinutes: number): boolean {
  const builtAt = new Date(registry.builtAt).getTime();
  const now = Date.now();
  return (now - builtAt) > staleTtlMinutes * 60 * 1000;
}

/**
 * Get or build the registry. Auto-rebuilds if stale and config allows.
 */
export function getOrBuildRegistry(
  workspacePath: string,
  config?: Partial<LibrarianConfig>
): LibrarianRegistry {
  const cfg = { ...DEFAULT_LIBRARIAN_CONFIG, ...config };
  const existing = readRegistry(workspacePath);

  if (existing && !isRegistryStale(existing, cfg.staleTtlMinutes)) {
    return existing;
  }

  if (existing && !cfg.autoIndex) {
    return existing; // Stale but autoIndex disabled
  }

  return buildRegistry(workspacePath);
}

// ============================================================================
// RESERVATIONS: CRUD
// ============================================================================

function readReservations(workspacePath: string): ReservationStore {
  const resPath = getReservationsPath(workspacePath);
  if (!fs.existsSync(resPath)) {
    return { schemaVersion: '0.9.2', reservations: [], nextId: 1 };
  }
  try {
    return JSON.parse(fs.readFileSync(resPath, 'utf-8')) as ReservationStore;
  } catch {
    return { schemaVersion: '0.9.2', reservations: [], nextId: 1 };
  }
}

function writeReservations(workspacePath: string, store: ReservationStore): void {
  const libRoot = getLibrarianRoot(workspacePath);
  ensureDir(libRoot);
  fs.writeFileSync(getReservationsPath(workspacePath), JSON.stringify(store, null, 2));
}

function isReservationExpired(res: LibrarianReservation): boolean {
  const reservedAt = new Date(res.reservedAt).getTime();
  const now = Date.now();
  return (now - reservedAt) > res.ttlMinutes * 60 * 1000;
}

function getActiveReservations(store: ReservationStore): LibrarianReservation[] {
  return store.reservations.filter(r =>
    (r.status === 'reserved' || r.status === 'building') &&
    !isReservationExpired(r)
  );
}

// ============================================================================
// QUERY
// ============================================================================

/**
 * Match a query need against a registry entry name.
 * Deterministic string matching — no AI.
 */
function matchesNeed(entry: RegistryEntry, need: string, category?: RegistryCategory): boolean {
  if (category && entry.category !== category) return false;

  const needLower = need.toLowerCase();
  const nameLower = entry.name.toLowerCase();

  // Exact match
  if (nameLower === needLower) return true;

  // Name contains need (e.g., need="auth" matches "useAuth", "AuthProvider")
  if (nameLower.includes(needLower)) return true;

  // Need contains name (e.g., need="useAuth hook" matches "useAuth")
  if (needLower.includes(nameLower) && nameLower.length >= 3) return true;

  return false;
}

function matchesReservation(res: LibrarianReservation, need: string, category?: RegistryCategory): boolean {
  if (category && res.category !== category) return false;

  const needLower = need.toLowerCase();
  const nameLower = res.name.toLowerCase();

  if (nameLower === needLower) return true;
  if (nameLower.includes(needLower)) return true;
  if (needLower.includes(nameLower) && nameLower.length >= 3) return true;

  return false;
}

/**
 * Query the Librarian for code artifacts.
 *
 * Returns:
 * - found: existing code to reuse
 * - reserved: being built by another agent (wait)
 * - buildList: not found, not reserved (build these)
 */
export function queryRegistry(
  workspacePath: string,
  query: LibrarianQuery,
  config?: Partial<LibrarianConfig>
): LibrarianResponse {
  const registry = getOrBuildRegistry(workspacePath, config);

  // Find matching entries in the registry
  const found = registry.entries.filter(e =>
    matchesNeed(e, query.need, query.category)
  );

  // Check active reservations (by other agents)
  const store = readReservations(workspacePath);
  const activeReservations = getActiveReservations(store);
  const reserved = activeReservations.filter(r =>
    matchesReservation(r, query.need, query.category) &&
    r.agentId !== query.agentId // Don't block on own reservations
  );

  // Build list: what's not found and not reserved
  const buildList: string[] = [];
  if (found.length === 0 && reserved.length === 0) {
    buildList.push(query.need);
  }

  return { found, reserved, buildList };
}

// ============================================================================
// RESERVE
// ============================================================================

export interface ReserveBuildOptions {
  agentId: string;
  sessionId: string;
  category: RegistryCategory;
  name: string;
  targetFile?: string;
  ttlMinutes?: number;
}

/**
 * Reserve a code artifact for building.
 * Uses file locking to prevent concurrent reservation of the same name.
 *
 * Throws if the name is already reserved by another agent.
 */
export function reserveBuild(
  workspacePath: string,
  opts: ReserveBuildOptions,
  config?: Partial<LibrarianConfig>
): LibrarianReservation {
  const cfg = { ...DEFAULT_LIBRARIAN_CONFIG, ...config };

  return withLock(workspacePath, () => {
    const store = readReservations(workspacePath);
    const active = getActiveReservations(store);

    // Check for existing reservation by another agent
    const conflict = active.find(r =>
      r.name.toLowerCase() === opts.name.toLowerCase() &&
      r.category === opts.category &&
      r.agentId !== opts.agentId
    );

    if (conflict) {
      throw new Error(
        `"${opts.name}" (${opts.category}) is already reserved by ${conflict.agentId} ` +
        `(${conflict.id}, reserved at ${conflict.reservedAt})`
      );
    }

    // Check if already reserved by same agent (idempotent)
    const existing = active.find(r =>
      r.name.toLowerCase() === opts.name.toLowerCase() &&
      r.category === opts.category &&
      r.agentId === opts.agentId
    );

    if (existing) {
      return existing;
    }

    // Create new reservation
    const id = `RES-${String(store.nextId).padStart(5, '0')}`;
    const reservation: LibrarianReservation = {
      id,
      agentId: opts.agentId,
      sessionId: opts.sessionId,
      category: opts.category,
      name: opts.name,
      targetFile: opts.targetFile,
      status: 'reserved',
      reservedAt: new Date().toISOString(),
      ttlMinutes: opts.ttlMinutes ?? cfg.reservationTtlMinutes,
    };

    store.reservations.push(reservation);
    store.nextId += 1;
    writeReservations(workspacePath, store);

    return reservation;
  });
}

// ============================================================================
// RELEASE
// ============================================================================

/**
 * Release a reservation after the build is complete.
 * Marks it as completed and records the completion time.
 */
export function releaseBuild(workspacePath: string, reservationId: string): LibrarianReservation | null {
  return withLock(workspacePath, () => {
    const store = readReservations(workspacePath);
    const reservation = store.reservations.find(r => r.id === reservationId);

    if (!reservation) return null;

    reservation.status = 'completed';
    reservation.completedAt = new Date().toISOString();
    writeReservations(workspacePath, store);

    return reservation;
  });
}

/**
 * Update a reservation's status to 'building' (in-progress signal).
 */
export function markBuilding(workspacePath: string, reservationId: string): LibrarianReservation | null {
  return withLock(workspacePath, () => {
    const store = readReservations(workspacePath);
    const reservation = store.reservations.find(r => r.id === reservationId);

    if (!reservation || reservation.status !== 'reserved') return null;

    reservation.status = 'building';
    writeReservations(workspacePath, store);

    return reservation;
  });
}

// ============================================================================
// ABANDON STALE
// ============================================================================

/**
 * Find and abandon reservations that have exceeded their TTL.
 * Returns the list of abandoned reservations.
 */
export function abandonStale(workspacePath: string): LibrarianReservation[] {
  return withLock(workspacePath, () => {
    const store = readReservations(workspacePath);
    const abandoned: LibrarianReservation[] = [];

    for (const res of store.reservations) {
      if ((res.status === 'reserved' || res.status === 'building') && isReservationExpired(res)) {
        res.status = 'abandoned';
        abandoned.push(res);
      }
    }

    if (abandoned.length > 0) {
      writeReservations(workspacePath, store);
    }

    return abandoned;
  });
}

// ============================================================================
// STATUS
// ============================================================================

/**
 * Get the current state of the Librarian.
 */
export function getLibrarianStatus(
  workspacePath: string,
  config?: Partial<LibrarianConfig>
): LibrarianStatus {
  const cfg = { ...DEFAULT_LIBRARIAN_CONFIG, ...config };
  const registry = readRegistry(workspacePath);
  const store = readReservations(workspacePath);

  const activeReservations = getActiveReservations(store);
  const staleReservations = store.reservations.filter(r =>
    (r.status === 'reserved' || r.status === 'building') && isReservationExpired(r)
  );

  const entriesByCategory: Partial<Record<RegistryCategory, number>> = {};
  if (registry) {
    for (const entry of registry.entries) {
      entriesByCategory[entry.category] = (entriesByCategory[entry.category] || 0) + 1;
    }
  }

  return {
    indexed: !!registry,
    lastBuiltAt: registry?.builtAt,
    isStale: registry ? isRegistryStale(registry, cfg.staleTtlMinutes) : true,
    entryCount: registry?.entries.length ?? 0,
    entriesByCategory,
    activeReservations: activeReservations.length,
    staleReservations: staleReservations.length,
  };
}
