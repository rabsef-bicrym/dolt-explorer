/**
 * Context JSON loading and cube stream construction.
 * Reads dolt.context.json, merges all lanes, and produces a sorted CubeData array.
 */

import { readFileSync } from "fs"
import type { ContextData, CubeData, LaneItem, Level } from "./types"
import { LEVEL_PRIORITY, TRANCHE_DIMS } from "./types"

/** Load and parse the context JSON file. */
export function loadContext(path: string): ContextData {
  const raw = readFileSync(path, "utf-8")
  return JSON.parse(raw) as ContextData
}

/**
 * Flatten all lanes into a single chronologically sorted cube stream.
 * Sort order: level priority (bindle < leaf < turn), then by eventTsMs ascending.
 */
export function buildCubeStream(ctx: ContextData): CubeData[] {
  const items: LaneItem[] = [
    ...ctx.lanes.bindle,
    ...ctx.lanes.leaf,
    ...ctx.lanes.turn,
  ]

  // Sort by level priority first, then by timestamp
  items.sort((a, b) => {
    const levelDiff = LEVEL_PRIORITY[a.level] - LEVEL_PRIORITY[b.level]
    if (levelDiff !== 0) return levelDiff
    return a.eventTsMs - b.eventTsMs
  })

  return items.map((item, index) => ({
    pointer: item.pointer,
    tokenCount: item.tokenCount,
    eventTime: new Date(item.eventTsMs),
    level: item.level,
    tranche: item.level,
    index,
  }))
}

/**
 * Compute the X-axis position for a cube at the given index.
 * Each cube's X is the cumulative width + gap of all preceding cubes.
 */
export function cubeXPosition(cubes: CubeData[], index: number): number {
  let x = 0
  for (let i = 0; i < index; i++) {
    const dims = TRANCHE_DIMS[cubes[i].tranche]
    x += dims.width + dims.gap
  }
  // Center the cube at x + half its width
  const dims = TRANCHE_DIMS[cubes[index].tranche]
  return x + dims.width / 2
}

/**
 * Helper: extract a short hex preview from a pointer string.
 * Shows last 8 chars prefixed with "0x".
 */
export function pointerPreview(pointer: string): string {
  if (pointer.length <= 8) return `0x${pointer}`
  return `0x${pointer.slice(-8)}`
}

/** Format a date for HUD display. */
export function formatDate(date: Date): string {
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
}
