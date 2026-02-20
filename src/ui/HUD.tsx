/**
 * HUD overlay: three neon-bordered panels at the top of the screen.
 * ID (left, 3 rows) | DATE (left, 3 rows) | TURN PILL (left, 2 rows) | TRANSCRIPT (right, 8 rows)
 * The USER/AGENT pill is separate and appears under DATE only for turns.
 */

import type { CubeData, RecordContent } from "../data/types"
import { pointerPreview, formatDate } from "../data/context"
import { extractPreview, extractTurnSpeaker } from "../data/db"

interface HUDProps {
  selected: CubeData | null
  record: RecordContent | null
  width: number
}

/** Neon border colors per section. */
const ID_BORDER = "#CC00CC"
const DATE_BORDER = "#00CCFF"
const TRANSCRIPT_BORDER = "#FF1493"
const VALUE_COLOR = "#FFFFFF"
const USER_PILL_BG = "#062533"
const USER_PILL_FG = "#86E8FF"
const USER_PILL_BORDER = "#00CCFF"
const AGENT_PILL_BG = "#2A0620"
const AGENT_PILL_FG = "#FFA4DD"
const AGENT_PILL_BORDER = "#FF1493"

export function HUD({ selected, record, width }: HUDProps) {
  // Panel widths: ID=12%, DATE=18%, TRANSCRIPT=remaining
  const idWidth = Math.max(18, Math.floor(width * 0.12))
  const dateWidth = Math.max(24, Math.floor(width * 0.18))
  const transcriptWidth = Math.max(40, width - idWidth - dateWidth - 4)

  const idValue = selected ? pointerPreview(selected.pointer) : "---"
  const levelTag = selected ? `[${selected.level}]` : ""
  const dateValue = selected ? formatDate(selected.eventTime) : "---"
  const tokenStr = selected ? `${selected.tokenCount.toLocaleString()} tok` : ""
  const turnSpeaker =
    selected?.level === "turn" && record ? extractTurnSpeaker(record.payload) : null
  const turnPillLabel = turnSpeaker === "user" ? "USER TURN" : turnSpeaker === "agent" ? "AGENT TURN" : null

  // Give transcript enough chars for ~5 wrapped lines
  const previewLen = (transcriptWidth - 4) * 5
  const transcriptValue = record
    ? extractPreview(record.payload, previewLen)
    : selected
      ? `${selected.tokenCount} tokens`
      : "---"

  return (
    <box style={{ flexDirection: "row", height: 8 }}>
      {/* Left column: ID + DATE stacked, compact */}
      <box style={{ flexDirection: "column", width: idWidth + dateWidth }}>
        {/* ID panel: 3 rows */}
        <box
          title="ID"
          style={{
            width: idWidth + dateWidth,
            height: 3,
            border: true,
            borderStyle: "rounded",
            borderColor: ID_BORDER,
          }}
        >
          <text
            content={`${idValue}  ${levelTag}  ${tokenStr}`}
            style={{ fg: VALUE_COLOR }}
          />
        </box>

        {/* DATE panel: 3 rows */}
        <box
          title="DATE"
          style={{
            width: idWidth + dateWidth,
            height: 3,
            border: true,
            borderStyle: "rounded",
            borderColor: DATE_BORDER,
          }}
        >
          <text content={dateValue} style={{ fg: VALUE_COLOR }} />
        </box>

        {/* TURN pill strip: separate from DATE; only populated for turn cubes */}
        <box
          style={{
            width: idWidth + dateWidth,
            height: 2,
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          {turnPillLabel ? (
            <box
              style={{
                border: true,
                borderStyle: "rounded",
                borderColor: turnSpeaker === "user" ? USER_PILL_BORDER : AGENT_PILL_BORDER,
                backgroundColor: turnSpeaker === "user" ? USER_PILL_BG : AGENT_PILL_BG,
              }}
            >
              <text
                content={` ${turnPillLabel} `}
                style={{
                  fg: turnSpeaker === "user" ? USER_PILL_FG : AGENT_PILL_FG,
                }}
              />
            </box>
          ) : (
            <text content="" style={{ fg: VALUE_COLOR }} />
          )}
        </box>
      </box>

      {/* TRANSCRIPT panel: full 8 rows */}
      <box
        title="TRANSCRIPT"
        style={{
          flexGrow: 1,
          height: 8,
          border: true,
          borderStyle: "rounded",
          borderColor: TRANSCRIPT_BORDER,
        }}
      >
        <text content={transcriptValue} style={{ fg: VALUE_COLOR }} />
      </box>
    </box>
  )
}
