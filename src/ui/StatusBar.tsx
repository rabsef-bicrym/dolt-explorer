/**
 * Status bar: bottom line with keybinding hints, input mode, and token counts.
 */

import type { InputMode } from "./TranscriptPanel"

interface StatusBarProps {
  sessionId: string
  estimatedTokens: number
  availableTokens: number
  selectedIndex: number
  cubeCount: number
  refreshFlash?: boolean
  inputMode: InputMode
}

const DIM = "#666666"
const FLASH = "#00FF88"
const CUBES_MODE_COLOR = "#00CCFF"
const TRANSCRIPT_MODE_COLOR = "#FF69B4"

export function StatusBar({
  sessionId,
  estimatedTokens,
  availableTokens,
  selectedIndex,
  cubeCount,
  refreshFlash,
  inputMode,
}: StatusBarProps) {
  const shortSession = sessionId ? sessionId.slice(0, 8) : "---"
  const position = cubeCount > 0 ? `${selectedIndex + 1}/${cubeCount}` : "0/0"
  const tokenStr = `${estimatedTokens.toLocaleString()}/${availableTokens.toLocaleString()}`

  const refreshLabel = refreshFlash ? "\u2713 refreshed" : "r refresh"

  // Mode indicator: arrows + label colored by active mode
  const modeLabel = inputMode === "cubes"
    ? "\u25C0\u25B6 cubes"
    : "\u25B2\u25BC transcript"

  const content = `${modeLabel}  tab switch  ${refreshLabel}  q quit  \u2502  ${position}  \u2502  tokens: ${tokenStr}  \u2502  session: ${shortSession}`

  // Use mode color when not flashing
  const modeColor = inputMode === "cubes" ? CUBES_MODE_COLOR : TRANSCRIPT_MODE_COLOR
  const fg = refreshFlash ? FLASH : modeColor

  return (
    <box style={{ height: 1 }}>
      <text content={content} style={{ fg }} />
    </box>
  )
}
