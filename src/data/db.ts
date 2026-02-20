/**
 * SQLite data store for querying dolt_records.
 * Uses bun:sqlite for zero-dependency SQLite access.
 */

import { Database } from "bun:sqlite"
import type { RecordContent } from "./types"

export type TurnSpeaker = "user" | "agent"
type JsonObject = Record<string, unknown>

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
  return renderPayloadText(payload, { preview: true, maxLen })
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
    role === "toolresult" ||
    role === "model" ||
    role === "ai" ||
    role === "system"
  ) {
    return "agent"
  }
  return null
}

/** Content block type as found in turn payloads. */
export type ContentBlockType =
  | "text"
  | "tool_call"
  | "tool_result"
  | "thinking"
  | "image"
  | "intercept"

/**
 * Parse a turn payload's content array and return the distinct block types present.
 * Returns an empty array for non-turn payloads or parse failures.
 */
export function extractContentTypes(payload: string): ContentBlockType[] {
  if (!payload) return []

  try {
    const parsed = JSON.parse(payload)
    if (!isObject(parsed)) return []

    const types = new Set<ContentBlockType>()
    if (isObject(parsed.doltAccountingIntercept)) {
      types.add("intercept")
    }
    const role = toOptionalString(parsed.role)?.toLowerCase()
    if (role === "toolresult") {
      types.add("tool_result")
    }

    if (Array.isArray(parsed.content)) {
      for (const block of parsed.content) {
        if (!isObject(block)) continue
        const normalized = normalizeBlockType(toOptionalString(block.type))
        if (normalized) {
          types.add(normalized)
        }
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
  return renderPayloadText(payload, { preview: false })
}

type RenderOptions = {
  preview: boolean
  maxLen?: number
}

function renderPayloadText(payload: string, opts: RenderOptions): string {
  if (!payload) return "(empty)"

  try {
    const parsed = JSON.parse(payload)
    const raw = renderParsedPayload(parsed, opts)
    if (!raw.trim()) return "(empty)"
    return opts.preview ? truncate(raw, opts.maxLen ?? 80) : raw
  } catch {
    return opts.preview ? truncate(payload, opts.maxLen ?? 80) : payload
  }
}

function renderParsedPayload(parsed: unknown, opts: RenderOptions): string {
  if (typeof parsed === "string") {
    return parsed
  }
  if (!isObject(parsed)) {
    return JSON.stringify(parsed)
  }

  // Leaf/bindle payload: summary with YAML frontmatter.
  if (typeof parsed.summary === "string") {
    return stripYamlFrontmatter(parsed.summary)
  }

  const turnText = renderTurnPayload(parsed, opts)
  if (turnText) {
    return turnText
  }

  const fallback = parsed.text ?? parsed.message ?? JSON.stringify(parsed, null, 2)
  return String(fallback)
}

function renderTurnPayload(payload: JsonObject, opts: RenderOptions): string {
  if (isObject(payload.doltAccountingIntercept)) {
    return renderDoltIntercept(payload.doltAccountingIntercept, opts)
  }

  const role = toOptionalString(payload.role)?.toLowerCase()
  const contentText = renderTurnContent(payload.content, opts)

  if (role === "toolresult") {
    const sessionsHistory = renderSessionsHistorySummary(payload, opts)
    if (sessionsHistory) {
      return sessionsHistory
    }

    const header = renderToolResultHeader(payload)
    return joinNonEmpty([header, contentText], "\n")
  }

  if (contentText) {
    return contentText
  }

  if (role) {
    return `[${role} turn] (no content)`
  }

  return ""
}

function renderTurnContent(content: unknown, opts: RenderOptions): string {
  if (typeof content === "string") {
    return content
  }
  if (!Array.isArray(content)) {
    return ""
  }
  if (content.length === 0) {
    return "(empty turn content)"
  }

  const blocks = content.filter(isObject)
  const hasTextBlock = blocks.some((block) => {
    if (normalizeBlockType(toOptionalString(block.type)) !== "text") return false
    const text = toOptionalString(block.text)
    return Boolean(text)
  })

  const lines: string[] = []
  for (const block of blocks) {
    const normalizedType = normalizeBlockType(toOptionalString(block.type))
    if (normalizedType === "text") {
      const text = toOptionalString(block.text)
      if (text) {
        lines.push(text)
      }
      continue
    }
    if (normalizedType === "tool_call") {
      lines.push(renderToolCallLine(block, opts))
      continue
    }
    if (normalizedType === "tool_result") {
      const text = toOptionalString(block.text)
      lines.push(text ? `[tool result] ${text}` : "[tool result]")
      continue
    }
    if (normalizedType === "image") {
      const mime = toOptionalString(block.mimeType) ?? "unknown"
      lines.push(`[image] mime=${mime}`)
      continue
    }
    if (normalizedType === "thinking") {
      if (hasTextBlock) continue
      const thinking = toOptionalString(block.thinking)
      if (thinking) {
        lines.push(
          `[thinking] ${opts.preview ? truncate(thinking, 160) : truncate(thinking, 480)}`,
        )
      } else {
        lines.push("[thinking block]")
      }
      continue
    }

    // Unknown block: still surface shape to avoid empty transcript turns.
    const typeLabel = toOptionalString(block.type) ?? "unknown_block"
    lines.push(`[${typeLabel}] ${compactJson(block, opts.preview ? 80 : 180)}`)
  }

  return lines.join("\n\n")
}

function renderToolCallLine(block: JsonObject, opts: RenderOptions): string {
  const name = toOptionalString(block.name) ?? "unknown"
  const argsText =
    "arguments" in block ? compactJson(block.arguments, opts.preview ? 110 : 220) : ""
  if (!argsText || argsText === "{}") {
    return `[tool call] ${name}`
  }
  return `[tool call] ${name} ${argsText}`
}

function renderToolResultHeader(payload: JsonObject): string {
  const toolName = toOptionalString(payload.toolName) ?? "unknown"
  const details = isObject(payload.details) ? payload.details : null
  const status = details ? toOptionalString(details.status) : null
  const isError = typeof payload.isError === "boolean" ? payload.isError : null

  const parts = [`[tool result] ${toolName}`]
  if (status) parts.push(`status=${status}`)
  if (isError !== null) parts.push(`error=${isError ? "true" : "false"}`)
  return parts.join(" ")
}

function renderDoltIntercept(intercept: JsonObject, opts: RenderOptions): string {
  const reason = toOptionalString(intercept.reason) ?? "unknown"
  const sourceTokens = toOptionalNumber(intercept.sourceTokenEstimate)
  const thresholdTokens = toOptionalNumber(intercept.thresholdTokenLimit)
  const sha = toOptionalString(intercept.payloadSha256)

  const header =
    reason === "oversized_turn_payload" && sourceTokens !== null && thresholdTokens !== null
      ? `[dolt intercept] oversized turn payload (${sourceTokens} > ${thresholdTokens} tokens)`
      : `[dolt intercept] ${reason}`

  if (opts.preview || !sha) {
    return header
  }
  return `${header}\nsha256=${sha}`
}

function renderSessionsHistorySummary(payload: JsonObject, opts: RenderOptions): string | null {
  const toolName = toOptionalString(payload.toolName)
  if (toolName !== "sessions_history") {
    return null
  }

  const firstText = firstTextBlock(payload.content)
  if (!firstText) {
    return null
  }

  let parsedText: unknown
  try {
    parsedText = JSON.parse(firstText)
  } catch {
    return null
  }
  if (!isObject(parsedText)) {
    return null
  }

  const sessionKey = toOptionalString(parsedText.sessionKey) ?? "unknown"
  const messages = Array.isArray(parsedText.messages)
    ? parsedText.messages.filter(isObject)
    : []
  const truncated = Boolean(parsedText.truncated)
  const contentTruncated = Boolean(parsedText.contentTruncated)
  const droppedMessages = Boolean(parsedText.droppedMessages)
  const bytes = toOptionalNumber(parsedText.bytes)

  const roles = new Map<string, number>()
  for (const message of messages) {
    const role = toOptionalString(message.role) ?? "unknown"
    roles.set(role, (roles.get(role) ?? 0) + 1)
  }
  const roleSummary = Array.from(roles.entries())
    .map(([role, count]) => `${role}:${count}`)
    .join(", ")

  const lastMessage = messages.length > 0 ? messages[messages.length - 1] : null
  const lastRole = lastMessage ? toOptionalString(lastMessage.role) ?? "unknown" : "none"
  const lastTextRaw = lastMessage ? firstTextBlock(lastMessage.content) : null
  const lastText = lastTextRaw ? truncate(lastTextRaw, opts.preview ? 120 : 260) : "(no text)"

  const summaryParts = [
    `[subagent history] ${truncateMiddle(sessionKey, opts.preview ? 40 : 64)}`,
    `messages=${messages.length}`,
    `truncated=${truncated || contentTruncated || droppedMessages ? "true" : "false"}`,
  ]
  if (bytes !== null) summaryParts.push(`bytes=${bytes}`)

  return [
    summaryParts.join(" "),
    roleSummary ? `roles: ${roleSummary}` : "",
    `last: ${lastRole}: ${lastText}`,
  ]
    .filter(Boolean)
    .join("\n")
}

function firstTextBlock(content: unknown): string | null {
  if (typeof content === "string") {
    return content
  }
  if (!Array.isArray(content)) {
    return null
  }
  for (const block of content) {
    if (!isObject(block)) continue
    const normalized = normalizeBlockType(toOptionalString(block.type))
    if (normalized !== "text") continue
    const text = toOptionalString(block.text)
    if (text) return text
  }
  return null
}

function normalizeBlockType(raw: string | null): ContentBlockType | null {
  if (!raw) return null
  const value = raw.trim().toLowerCase()
  if (!value) return null
  if (value === "text") return "text"
  if (value === "thinking") return "thinking"
  if (value === "image") return "image"
  if (value === "toolcall" || value === "tool_use" || value === "tooluse") return "tool_call"
  if (value === "toolresult" || value === "tool_result") return "tool_result"
  return null
}

function compactJson(value: unknown, maxLen: number): string {
  try {
    const text = JSON.stringify(value)
    if (!text) return ""
    if (text.length <= maxLen) return text
    return `${text.slice(0, maxLen - 1)}…`
  } catch {
    return String(value)
  }
}

function truncateMiddle(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text
  if (maxLen < 8) return `${text.slice(0, Math.max(1, maxLen - 1))}…`
  const left = Math.floor((maxLen - 1) / 2)
  const right = maxLen - 1 - left
  return `${text.slice(0, left)}…${text.slice(text.length - right)}`
}

function joinNonEmpty(parts: string[], sep: string): string {
  return parts.map((part) => part.trim()).filter(Boolean).join(sep)
}

function isObject(value: unknown): value is JsonObject {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

function toOptionalString(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return trimmed || null
}

function toOptionalNumber(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null
  return value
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
