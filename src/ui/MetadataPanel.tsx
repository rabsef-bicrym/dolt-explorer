/**
 * Floating metadata panel: left side overlay showing selected cube details.
 * Layout:
 *   1. Info tile (bordered): pointer hash title, level + token count
 *   2. Date tile (bordered): formatted timestamp
 *   3. Pill row (turns only): individually sized rounded-border pills
 *      for speaker badge + content type chips, positioned horizontally
 * Positioned absolutely over the 3D scene at zIndex 15.
 */

import type { CubeData, RecordContent } from "../data/types"
import type { TurnSpeaker, ContentBlockType } from "../data/db"
import { pointerPreview, formatDate } from "../data/context"

interface MetadataPanelProps {
  selected: CubeData | null
  record: RecordContent | null
  speaker: TurnSpeaker | null
  contentTypes: ContentBlockType[]
}

/** Pill descriptor: label, colors, and pre-computed horizontal offset. */
interface PillDef {
  label: string
  fg: string
  bg: string
  border: string
  left: number
}

const PANEL_WIDTH = 34
const INFO_FG = "#888888"

/** Neon border color per tranche level. */
function trancheBorderColor(selected: CubeData): string {
  if (selected.level === "bindle") return "#CC00CC"
  if (selected.level === "leaf") return "#00CCFF"
  return "#FF1493"
}

/** Human-readable label for a content block type. */
function humanContentType(type: ContentBlockType): string {
  switch (type) {
    case "text": return "Text"
    case "tool_call": return "Tool Call"
    case "tool_result": return "Result"
    case "thinking": return "Thinking"
    case "image": return "Image"
    case "intercept": return "Intercept"
  }
}

/**
 * Build pill descriptors with pre-computed left offsets for horizontal layout.
 * Each pill is sized to its label + 2 (border), separated by 1-col gaps.
 */
function buildPills(
  speaker: TurnSpeaker | null,
  contentTypes: ContentBlockType[],
): PillDef[] {
  const pills: PillDef[] = []
  let offset = 0

  if (speaker) {
    const isUser = speaker === "user"
    const label = isUser ? " USER " : " AGENT "
    pills.push({
      label,
      fg: isUser ? "#00E6FF" : "#FF69B4",
      bg: isUser ? "#002838" : "#300028",
      border: isUser ? "#00CCFF" : "#FF1493",
      left: offset,
    })
    offset += label.length + 2 + 1
  }

  for (const ct of contentTypes) {
    const label = ` ${humanContentType(ct)} `
    pills.push({
      label,
      fg: "#CC88DD",
      bg: "#180A28",
      border: "#3A1550",
      left: offset,
    })
    offset += label.length + 2 + 1
  }

  return pills
}

export function MetadataPanel({ selected, record, speaker, contentTypes }: MetadataPanelProps) {
  if (!selected) return null

  const borderColor = trancheBorderColor(selected)
  const title = pointerPreview(selected.pointer)
  const levelTag = selected.level.toUpperCase()
  const tokenStr = `${selected.tokenCount.toLocaleString()} tok`
  const dateStr = formatDate(selected.eventTime)
  const isTurn = selected.level === "turn"

  // Info tile content: LEVEL · token count
  const infoContent = `${levelTag} \u00B7 ${tokenStr}`

  // Build pill descriptors for turns
  const pills = isTurn ? buildPills(speaker, contentTypes) : []

  // Panel height: info tile (3) + date tile (3) + optional pill row (3)
  const panelHeight = pills.length > 0 ? 9 : 6

  return (
    <box
      style={{
        position: "absolute",
        left: 1,
        top: 1,
        width: PANEL_WIDTH,
        height: panelHeight,
        flexDirection: "column",
        zIndex: 15,
      }}
    >
      {/* Info tile: pointer hash (title), level + tokens */}
      <box
        title={title}
        style={{
          height: 3,
          border: true,
          borderStyle: "rounded",
          borderColor,
          backgroundColor: "#0D0221",
        }}
      >
        <text content={infoContent} style={{ fg: INFO_FG }} />
      </box>

      {/* Date tile */}
      <box
        style={{
          height: 3,
          border: true,
          borderStyle: "rounded",
          borderColor: "#5F79FF",
          backgroundColor: "#0D0221",
        }}
      >
        <text content={dateStr} style={{ fg: INFO_FG }} />
      </box>

      {/* Pill row: individually sized rounded-border pills, absolutely positioned */}
      {pills.length > 0 ? (
        <box style={{ height: 3 }}>
          {pills.map((p, i) => (
            <box
              key={`pill-${i}`}
              style={{
                position: "absolute",
                left: p.left,
                top: 0,
                width: p.label.length + 2,
                height: 3,
                border: true,
                borderStyle: "rounded",
                borderColor: p.border,
                backgroundColor: p.bg,
              }}
            >
              <text content={p.label} style={{ fg: p.fg }} />
            </box>
          ))}
        </box>
      ) : null}
    </box>
  )
}
