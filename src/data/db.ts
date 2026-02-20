/**
 * SQLite data store for querying dolt_records.
 * Uses bun:sqlite for zero-dependency SQLite access.
 */

import { Database } from "bun:sqlite"
import type { RecordContent } from "./types"

export type TurnSpeaker = "user" | "agent"

export class Store {
  private db: Database

  constructor(path: string) {
    this.db = new Database(path, { readonly: true })
  }

  close(): void {
    this.db.close()
  }

  /** Fetch a single record by its pointer. Returns null if not found. */
  queryRecord(pointer: string): RecordContent | null {
    const row = this.db
      .query(
        `SELECT pointer, level, token_count, payload_json, event_ts_ms, session_id
         FROM dolt_records WHERE pointer = ?`
      )
      .get(pointer) as {
        pointer: string
        level: string
        token_count: number
        payload_json: string | null
        event_ts_ms: number
        session_id: string
      } | null

    if (!row) return null

    return {
      pointer: row.pointer,
      level: row.level,
      tokenCount: row.token_count,
      payload: row.payload_json ?? "",
      eventTsMs: row.event_ts_ms,
      sessionId: row.session_id,
    }
  }

  /** Fetch child records of a parent pointer via the lineage table. */
  queryChildren(parentPointer: string): RecordContent[] {
    const rows = this.db
      .query(
        `SELECT r.pointer, r.level, r.token_count, r.payload_json, r.event_ts_ms, r.session_id
         FROM dolt_records r
         JOIN dolt_lineage l ON l.child_pointer = r.pointer
         WHERE l.parent_pointer = ?
         ORDER BY l.child_index`
      )
      .all(parentPointer) as Array<{
        pointer: string
        level: string
        token_count: number
        payload_json: string | null
        event_ts_ms: number
        session_id: string
      }>

    return rows.map((row) => ({
      pointer: row.pointer,
      level: row.level,
      tokenCount: row.token_count,
      payload: row.payload_json ?? "",
      eventTsMs: row.event_ts_ms,
      sessionId: row.session_id,
    }))
  }
}

/**
 * Format a JSON payload string for display.
 * Attempts to pretty-print, falls back to raw string.
 */
export function formatPayload(payload: string): string {
  if (!payload) return "(empty)"
  try {
    const parsed = JSON.parse(payload)
    return JSON.stringify(parsed, null, 2)
  } catch {
    return payload
  }
}

/**
 * Extract a short preview from a payload string.
 * Handles three payload shapes:
 * - leaf/bindle: { summary: "---\nYAML frontmatter\n---\nActual text..." }
 * - turn: { content: [{ type: "text", text: "..." }] } or { content: "..." }
 * - plain string
 */
export function extractPreview(payload: string, maxLen: number = 80): string {
  if (!payload) return "(empty)"

  try {
    const parsed = JSON.parse(payload)
    if (typeof parsed === "string") {
      return truncate(parsed, maxLen)
    }

    // Leaf/bindle: extract summary text, strip YAML frontmatter
    if (typeof parsed.summary === "string") {
      const text = stripYamlFrontmatter(parsed.summary)
      return truncate(text, maxLen)
    }

    // Turn: content is either a string or an array of {type, text} blocks
    if (parsed.content != null) {
      if (typeof parsed.content === "string") {
        return truncate(parsed.content, maxLen)
      }
      if (Array.isArray(parsed.content)) {
        // Concatenate text blocks
        const text = parsed.content
          .filter((b: { type: string }) => b.type === "text")
          .map((b: { text: string }) => b.text)
          .join(" ")
        return truncate(text, maxLen)
      }
    }

    // Fallback: try common fields
    const text = parsed.text ?? parsed.message ?? JSON.stringify(parsed)
    return truncate(String(text), maxLen)
  } catch {
    return truncate(payload, maxLen)
  }
}

/**
 * Infer whether a turn payload belongs to the user or the agent.
 * Returns null when the payload does not expose a recognizable role.
 */
export function extractTurnSpeaker(payload: string): TurnSpeaker | null {
  if (!payload) return null

  try {
    const parsed = JSON.parse(payload)

    const candidates: unknown[] = []
    if (parsed && typeof parsed === "object") {
      const obj = parsed as Record<string, unknown>
      candidates.push(obj.role, obj.speaker)

      if (obj.author && typeof obj.author === "object") {
        const author = obj.author as Record<string, unknown>
        candidates.push(author.role, author.type, author.kind)
      }
      if (obj.message && typeof obj.message === "object") {
        const message = obj.message as Record<string, unknown>
        candidates.push(message.role, message.speaker)
      }
    }

    for (const value of candidates) {
      const normalized = normalizeSpeaker(value)
      if (normalized) return normalized
    }
    return null
  } catch {
    return null
  }
}

function normalizeSpeaker(value: unknown): TurnSpeaker | null {
  if (typeof value !== "string") return null
  const role = value.trim().toLowerCase()
  if (!role) return null

  if (role === "user" || role === "human") return "user"
  if (
    role === "assistant" ||
    role === "agent" ||
    role === "model" ||
    role === "ai" ||
    role === "system"
  ) {
    return "agent"
  }
  return null
}

/** Content block type as found in turn payloads. */
export type ContentBlockType = "text" | "tool_use" | "tool_result" | "thinking"

/**
 * Parse a turn payload's content array and return the distinct block types present.
 * Returns an empty array for non-turn payloads or parse failures.
 */
export function extractContentTypes(payload: string): ContentBlockType[] {
  if (!payload) return []

  try {
    const parsed = JSON.parse(payload)
    if (!parsed || typeof parsed !== "object") return []

    const content = parsed.content
    if (!Array.isArray(content)) return []

    const types = new Set<ContentBlockType>()
    const validTypes: ReadonlySet<string> = new Set(["text", "tool_use", "tool_result", "thinking"])
    for (const block of content) {
      if (block && typeof block.type === "string" && validTypes.has(block.type)) {
        types.add(block.type as ContentBlockType)
      }
    }
    return Array.from(types)
  } catch {
    return []
  }
}

/**
 * Extract the full untruncated text from a payload string.
 * Like extractPreview but returns everything for scrollable display.
 * Strips YAML frontmatter for leaf/bindle, concatenates text blocks for turns.
 */
export function extractFullText(payload: string): string {
  if (!payload) return "(empty)"

  try {
    const parsed = JSON.parse(payload)
    if (typeof parsed === "string") return parsed

    // Leaf/bindle: extract summary text, strip YAML frontmatter
    if (typeof parsed.summary === "string") {
      return stripYamlFrontmatter(parsed.summary)
    }

    // Turn: content is either a string or an array of {type, text} blocks
    if (parsed.content != null) {
      if (typeof parsed.content === "string") return parsed.content
      if (Array.isArray(parsed.content)) {
        return parsed.content
          .filter((b: { type: string }) => b.type === "text")
          .map((b: { text: string }) => b.text)
          .join("\n\n")
      }
    }

    // Fallback
    const text = parsed.text ?? parsed.message ?? JSON.stringify(parsed, null, 2)
    return String(text)
  } catch {
    return payload
  }
}

/** Strip YAML frontmatter delimited by --- lines, return the body text. */
function stripYamlFrontmatter(text: string): string {
  const trimmed = text.trimStart()
  if (!trimmed.startsWith("---")) return text

  // Find the closing --- delimiter
  const endIdx = trimmed.indexOf("\n---", 3)
  if (endIdx === -1) return text

  // Skip past the closing --- and its newline
  const afterFrontmatter = trimmed.slice(endIdx + 4).trimStart()
  return afterFrontmatter || text
}

/** Flatten whitespace and truncate to maxLen with ellipsis. */
function truncate(text: string, maxLen: number): string {
  const flat = text.replace(/\s+/g, " ").trim()
  if (!flat) return "(empty)"
  if (flat.length <= maxLen) return flat
  return flat.slice(0, maxLen - 1) + "\u2026"
}

/** Try to open a store, returning null if the file doesn't exist or can't be opened. */
export function openStore(path: string): Store | null {
  try {
    return new Store(path)
  } catch {
    return null
  }
}
