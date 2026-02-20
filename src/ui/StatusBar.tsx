/**
 * Status bar: bottom line with keybinding hints and token counts.
 */

interface StatusBarProps {
  sessionId: string
  estimatedTokens: number
  availableTokens: number
  selectedIndex: number
  cubeCount: number
  refreshFlash?: boolean
}

const DIM = "#666666"
const FLASH = "#00FF88"

export function StatusBar({
  sessionId,
  estimatedTokens,
  availableTokens,
  selectedIndex,
  cubeCount,
  refreshFlash,
}: StatusBarProps) {
  const shortSession = sessionId ? sessionId.slice(0, 8) : "---"
  const position = cubeCount > 0 ? `${selectedIndex + 1}/${cubeCount}` : "0/0"
  const tokenStr = `${estimatedTokens.toLocaleString()}/${availableTokens.toLocaleString()}`

  const refreshLabel = refreshFlash ? "\u2713 refreshed" : "r refresh"
  const content = `\u2190 \u2192 scroll  ${refreshLabel}  q quit  \u2502  ${position}  \u2502  tokens: ${tokenStr}  \u2502  session: ${shortSession}`

  return (
    <box style={{ height: 1 }}>
      <text content={content} style={{ fg: refreshFlash ? FLASH : DIM }} />
    </box>
  )
}
