/**
 * Floating transcript panel: right side overlay showing full text.
 * Scrollable via up/down arrows when in transcript input mode.
 * Positioned absolutely over the 3D scene at zIndex 15.
 */

export type InputMode = "cubes" | "transcript"

interface TranscriptPanelProps {
  text: string
  scrollOffset: number
  termHeight: number
  inputMode: InputMode
}

/**
 * Word-wrap text to fit within a given column width.
 * Returns an array of lines, each no longer than maxCols.
 */
function wordWrap(text: string, maxCols: number): string[] {
  if (!text || maxCols <= 0) return []

  const lines: string[] = []
  // Split on actual newlines first, then wrap each paragraph
  for (const paragraph of text.split("\n")) {
    if (paragraph.length === 0) {
      lines.push("")
      continue
    }

    const words = paragraph.split(/\s+/).filter(Boolean)
    if (words.length === 0) {
      lines.push("")
      continue
    }

    let current = ""
    for (const word of words) {
      // If the word itself is longer than maxCols, force-break it
      if (word.length > maxCols) {
        if (current) {
          lines.push(current)
          current = ""
        }
        for (let i = 0; i < word.length; i += maxCols) {
          lines.push(word.slice(i, i + maxCols))
        }
        continue
      }

      const candidate = current ? `${current} ${word}` : word
      if (candidate.length <= maxCols) {
        current = candidate
      } else {
        lines.push(current)
        current = word
      }
    }
    if (current) lines.push(current)
  }

  return lines
}

export function TranscriptPanel({ text, scrollOffset, termHeight, inputMode }: TranscriptPanelProps) {
  // Panel height: ~50% of terminal (11/12ths of previous 55%)
  const panelHeight = Math.max(6, Math.floor(termHeight * 0.50))
  // Panel width: 53 cols (6/5ths of previous 44)
  const panelWidth = 53
  // Inner content area (minus border)
  const innerWidth = panelWidth - 4
  const innerHeight = panelHeight - 2

  const wrappedLines = wordWrap(text || "(empty)", innerWidth)
  const totalLines = wrappedLines.length
  const maxScroll = Math.max(0, totalLines - innerHeight)
  const clampedOffset = Math.min(scrollOffset, maxScroll)

  // Visible slice of wrapped text
  const visibleLines = wrappedLines.slice(clampedOffset, clampedOffset + innerHeight)
  const content = visibleLines.join("\n")

  // Scroll position indicator
  const scrollIndicator = totalLines > innerHeight
    ? `${clampedOffset + 1}/${totalLines}`
    : ""

  // Border brightens in transcript mode (active control target)
  const borderColor = inputMode === "transcript" ? "#FF69B4" : "#FF1493"

  // Title shows scroll position when scrollable
  const title = scrollIndicator ? `TRANSCRIPT ${scrollIndicator}` : "TRANSCRIPT"

  return (
    <box
      style={{
        position: "absolute",
        right: 1,
        top: 1,
        width: panelWidth,
        height: panelHeight,
        zIndex: 15,
      }}
    >
      <box
        title={title}
        style={{
          width: panelWidth,
          height: panelHeight,
          border: true,
          borderStyle: "rounded",
          borderColor,
          backgroundColor: "#0D0221",
        }}
      >
        <text content={content} style={{ fg: "#FFFFFF" }} />
      </box>
    </box>
  )
}
