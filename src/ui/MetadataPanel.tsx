/**
 * Floating metadata panel: left side overlay showing selected cube details.
 * Displays ID, date, tokens, and (for turns) speaker badge + content type tags.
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

/** Neon border color per tranche level. */
function trancheBorderColor(selected: CubeData): string {
  if (selected.level === "bindle") return "#CC00CC"
  if (selected.level === "leaf") return "#00CCFF"
  return "#FF1493"
}

export function MetadataPanel({ selected, record, speaker, contentTypes }: MetadataPanelProps) {
  if (!selected) return null

  const borderColor = trancheBorderColor(selected)
  const idStr = `${pointerPreview(selected.pointer)} [${selected.level}]`
  const dateStr = formatDate(selected.eventTime)
  const tokenStr = `${selected.tokenCount.toLocaleString()} tok`
  const isTurn = selected.level === "turn"

  // Speaker badge styling
  const speakerLabel = speaker === "user" ? " USER " : speaker === "agent" ? " AGENT " : null
  const speakerFg = speaker === "user" ? "#86E8FF" : "#FFA4DD"
  const speakerBorder = speaker === "user" ? "#00CCFF" : "#FF1493"

  // Content type tags as a single line: [text] [tool_use] etc.
  const tagLine = contentTypes.length > 0
    ? contentTypes.map((t) => `[${t}]`).join(" ")
    : null

  return (
    <box
      style={{
        position: "absolute",
        left: 1,
        top: 1,
        width: 32,
        flexDirection: "column",
        zIndex: 15,
      }}
    >
      {/* ID row */}
      <box
        title="ID"
        style={{
          height: 3,
          border: true,
          borderStyle: "rounded",
          borderColor,
          backgroundColor: "#0D0221",
        }}
      >
        <text content={idStr} style={{ fg: "#FFFFFF" }} />
      </box>

      {/* Date row */}
      <box
        title="DATE"
        style={{
          height: 3,
          border: true,
          borderStyle: "rounded",
          borderColor: "#00CCFF",
          backgroundColor: "#0D0221",
        }}
      >
        <text content={dateStr} style={{ fg: "#FFFFFF" }} />
      </box>

      {/* Tokens row */}
      <box
        title="TOKENS"
        style={{
          height: 3,
          border: true,
          borderStyle: "rounded",
          borderColor: "#5F79FF",
          backgroundColor: "#0D0221",
        }}
      >
        <text content={tokenStr} style={{ fg: "#FFFFFF" }} />
      </box>

      {/* Speaker badge — turn only */}
      {isTurn && speakerLabel ? (
        <box
          style={{
            height: 3,
            border: true,
            borderStyle: "rounded",
            borderColor: speakerBorder,
            backgroundColor: "#0D0221",
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <text content={speakerLabel} style={{ fg: speakerFg }} />
        </box>
      ) : null}

      {/* Content type tags — agent turn only */}
      {isTurn && tagLine ? (
        <box
          style={{
            height: 3,
            border: true,
            borderStyle: "rounded",
            borderColor: "#FF1493",
            backgroundColor: "#0D0221",
          }}
        >
          <text content={tagLine} style={{ fg: "#FFA4DD" }} />
        </box>
      ) : null}
    </box>
  )
}
