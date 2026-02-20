/**
 * Core data types for the dolt-explorer memory palace.
 * Mirrors the Go types from context.go, cubes.go, and db.go.
 */

/** Compression tranche levels, ordered from most compressed to rawest. */
export type Level = "bindle" | "leaf" | "turn"

/** Level sort priority: bindles first (oldest/biggest), then leaves, then turns. */
export const LEVEL_PRIORITY: Record<Level, number> = {
  bindle: 0,
  leaf: 1,
  turn: 2,
}

// ---------------------------------------------------------------------------
// Context JSON
// ---------------------------------------------------------------------------

/** Top-level structure of a dolt.context.json file. */
export interface ContextData {
  sessionId: string
  assembledAt: string
  estimatedTokens: number
  budget: Budget
  lanes: Lanes
}

export interface Budget {
  availableTokens: number
  runtimeReserveTokens: number
  laneBudgets: Record<Level, number>
}

export interface Lanes {
  bindle: LaneItem[]
  leaf: LaneItem[]
  turn: LaneItem[]
}

/** A single item in a context lane — one memory block reference. */
export interface LaneItem {
  pointer: string
  tokenCount: number
  eventTsMs: number
  level: Level
}

// ---------------------------------------------------------------------------
// Cube data (after flattening + sorting lanes)
// ---------------------------------------------------------------------------

/** A flattened, positioned cube in the timeline strip. */
export interface CubeData {
  pointer: string
  tokenCount: number
  eventTime: Date
  level: Level
  tranche: Level
  index: number
}

// ---------------------------------------------------------------------------
// Database records
// ---------------------------------------------------------------------------

/** A record retrieved from the dolt_records table. */
export interface RecordContent {
  pointer: string
  level: string
  tokenCount: number
  payload: string
  eventTsMs: number
  sessionId: string
}

// ---------------------------------------------------------------------------
// Cube geometry constants (Three.js units)
// ---------------------------------------------------------------------------

export interface TrancheDimensions {
  width: number
  height: number
  depth: number
  color: number
  gap: number
}

/** Three.js geometry dimensions per tranche — true cubes (equal w/h/d). */
export const TRANCHE_DIMS: Record<Level, TrancheDimensions> = {
  bindle: { width: 4.2, height: 4.2, depth: 4.2, color: 0xcc00cc, gap: 1.2 },
  leaf: { width: 3.0, height: 3.0, depth: 3.0, color: 0x00ccff, gap: 0.8 },
  turn: { width: 2.1, height: 2.1, depth: 2.1, color: 0xff1493, gap: 0.6 },
}
