/**
 * DECA Librarian Types (v0.9.2)
 *
 * Types for the proactive code coordination layer that prevents
 * duplicate work across parallel agents and enables code reuse.
 *
 * The Librarian is deterministic — it reads scanner + manifest data
 * and maintains a reservation ledger. No AI judgment involved.
 */

// ============================================================================
// REGISTRY
// ============================================================================

export type RegistryCategory =
  | 'function'
  | 'component'
  | 'hook'
  | 'type'
  | 'constant'
  | 'endpoint'
  | 'table';

export interface RegistryEntry {
  /** Export name or identifier */
  name: string;
  /** File path relative to workspace */
  file: string;
  /** What kind of code artifact */
  category: RegistryCategory;
  /** Category-specific metadata (async, props, kind, method, etc.) */
  metadata: Record<string, unknown>;
  /** When this entry was last verified against the codebase */
  lastVerifiedAt: string;
}

export interface LibrarianRegistry {
  schemaVersion: '0.9.2';
  /** When the registry was built */
  builtAt: string;
  /** All indexed code artifacts */
  entries: RegistryEntry[];
  /** How many source files were scanned */
  filesScanned: number;
  /** How many manifests were read */
  manifestsRead: number;
}

// ============================================================================
// QUERY / RESPONSE
// ============================================================================

export interface LibrarianQuery {
  /** What the agent needs — name or keyword */
  need: string;
  /** Optional category filter */
  category?: RegistryCategory;
  /** Which work item is asking */
  agentId: string;
  /** Current session ID */
  sessionId?: string;
}

export interface LibrarianResponse {
  /** Existing code to reuse — already built and verified */
  found: RegistryEntry[];
  /** Being built by another agent — caller should WAIT */
  reserved: LibrarianReservation[];
  /** Not found and not reserved — caller should BUILD these */
  buildList: string[];
}

// ============================================================================
// RESERVATIONS
// ============================================================================

export type ReservationStatus = 'reserved' | 'building' | 'completed' | 'abandoned';

export interface LibrarianReservation {
  /** Unique ID: RES-00001 */
  id: string;
  /** Work item that owns this reservation */
  agentId: string;
  /** Session that created this reservation */
  sessionId: string;
  /** What kind of code artifact is being built */
  category: RegistryCategory;
  /** Name of the artifact being built */
  name: string;
  /** Where it will be created (if known) */
  targetFile?: string;
  /** Current status */
  status: ReservationStatus;
  /** When the reservation was created */
  reservedAt: string;
  /** When the build was completed (if completed) */
  completedAt?: string;
  /** Auto-abandon if this many minutes pass without completion */
  ttlMinutes: number;
}

export interface ReservationStore {
  schemaVersion: '0.9.2';
  /** Active and recent reservations */
  reservations: LibrarianReservation[];
  /** Next reservation ID counter */
  nextId: number;
}

// ============================================================================
// CONFIGURATION
// ============================================================================

export interface LibrarianConfig {
  /** Enable/disable the librarian */
  enabled: boolean;
  /** Default TTL for reservations in minutes */
  reservationTtlMinutes: number;
  /** Rebuild index automatically on query if stale */
  autoIndex: boolean;
  /** Max age of registry before considered stale (minutes) */
  staleTtlMinutes: number;
}

export const DEFAULT_LIBRARIAN_CONFIG: LibrarianConfig = {
  enabled: true,
  reservationTtlMinutes: 60,
  autoIndex: true,
  staleTtlMinutes: 30,
};

// ============================================================================
// STATUS
// ============================================================================

export interface LibrarianStatus {
  /** Whether the registry exists and is indexed */
  indexed: boolean;
  /** When the registry was last built */
  lastBuiltAt?: string;
  /** Whether the registry is stale */
  isStale: boolean;
  /** Total entries in the registry */
  entryCount: number;
  /** Breakdown by category */
  entriesByCategory: Partial<Record<RegistryCategory, number>>;
  /** Active reservations */
  activeReservations: number;
  /** Stale reservations (past TTL) */
  staleReservations: number;
}
