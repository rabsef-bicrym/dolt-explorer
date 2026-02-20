package main

import (
	"fmt"
	"strings"
	"time"

	"github.com/charmbracelet/lipgloss"
)

const (
	hudTranscriptPreviewLen  = 200
	hudTranscriptBodyLines   = 5
	hudMinIDPanelWidth       = 16
	hudMinDatePanelWidth     = 20
	hudMinTranscriptPanelWid = 34
)

// renderHUD draws the three top detail cards for the selected cube.
func renderHUD(selected *CubeBlock, record *RecordContent, termWidth int) string {
	if selected == nil || termWidth <= 0 {
		return ""
	}

	idWidth, dateWidth, transcriptWidth := hudPanelWidths(termWidth)
	borderColor := borderColorForTranche(selected.Tranche)

	idPanel := lipgloss.NewStyle().
		Border(lipgloss.RoundedBorder()).
		BorderForeground(borderColor).
		Background(colorDarkBg).
		Padding(0, 1).
		Width(idWidth).
		Render(strings.Join([]string{
			panelTitleStyle().Render("ID:"),
			brightStyle(colorCyan).Render(pointerPreview(selected.Pointer)),
		}, "\n"))

	datePanel := lipgloss.NewStyle().
		Border(lipgloss.RoundedBorder()).
		BorderForeground(colorCyan).
		Background(colorDarkBg).
		Padding(0, 1).
		Width(dateWidth).
		Render(strings.Join([]string{
			panelTitleStyle().Render("DATE:"),
			brightStyle(colorElecBlue).Render(formatSelectedDate(selected, record)),
		}, "\n"))

	transcript := "loading..."
	if record != nil {
		transcript = extractPreview(record.Payload, hudTranscriptPreviewLen)
	}
	bodyWidth := max(1, transcriptWidth-4)
	transcriptBody := wrapAndClip(transcript, bodyWidth, hudTranscriptBodyLines)
	transcriptPanel := lipgloss.NewStyle().
		Border(lipgloss.RoundedBorder()).
		BorderForeground(colorCyan).
		Background(colorDarkBg).
		Padding(0, 1).
		Width(transcriptWidth).
		Height(hudTranscriptBodyLines + 1).
		AlignVertical(lipgloss.Top).
		Render(strings.Join([]string{
			panelTitleStyle().Render("TRANSCRIPT"),
			dimStyle().Render(transcriptBody),
		}, "\n"))

	return lipgloss.JoinHorizontal(lipgloss.Top, idPanel, datePanel, transcriptPanel)
}

// renderCursorIndicator places a pulsing highlighted arrow above the selected cube.
func renderCursorIndicator(scroll *ScrollState, termWidth int, frame int) string {
	if scroll == nil || termWidth <= 0 {
		return ""
	}

	visible := scroll.VisibleBlocks()
	if len(visible) == 0 {
		return strings.Repeat(" ", termWidth)
	}

	selectedGlobal := scroll.SelectedIndex()
	selectedLocal := selectedGlobal - scroll.offset
	selectedLocal = clamp(selectedLocal, 0, len(visible)-1)

	cursorX := 0
	for i := 0; i < selectedLocal; i++ {
		cursorX += visible[i].Width + cubeGap
	}
	cursorX += max(0, visible[selectedLocal].Width/2)
	cursorX = clamp(cursorX, 0, termWidth-1)

	// Pulse between bright cyan and electric blue at ~2Hz
	arrowColor := colorCyan
	if (frame/30)%2 == 1 {
		arrowColor = colorElecBlue
	}
	arrow := brightStyle(arrowColor).Render("▼")
	return strings.Repeat(" ", cursorX) + arrow + strings.Repeat(" ", termWidth-cursorX-1)
}

func hudPanelWidths(termWidth int) (int, int, int) {
	idWidth := max(hudMinIDPanelWidth, int(float64(termWidth)*0.15))
	dateWidth := max(hudMinDatePanelWidth, int(float64(termWidth)*0.30))
	transcriptWidth := termWidth - idWidth - dateWidth

	if transcriptWidth < hudMinTranscriptPanelWid {
		deficit := hudMinTranscriptPanelWid - transcriptWidth
		dateShrink := min(deficit, max(0, dateWidth-hudMinDatePanelWidth))
		dateWidth -= dateShrink
		deficit -= dateShrink
		idShrink := min(deficit, max(0, idWidth-hudMinIDPanelWidth))
		idWidth -= idShrink
		transcriptWidth = termWidth - idWidth - dateWidth
	}

	return idWidth, dateWidth, max(1, transcriptWidth)
}

func pointerPreview(pointer string) string {
	token := pointer
	segments := strings.Split(pointer, ":")
	for i := len(segments) - 1; i >= 0; i-- {
		if segments[i] != "" {
			token = segments[i]
			break
		}
	}
	if len(token) > 8 {
		token = token[:8]
	}
	return "0x" + token
}

func formatSelectedDate(selected *CubeBlock, record *RecordContent) string {
	if selected == nil {
		return ""
	}
	start := selected.EventTime
	if selected.Level == "turn" {
		return start.Format("1/2/06 3:04 PM")
	}

	end := start
	if record != nil && record.EventTsMs > 0 {
		candidate := time.UnixMilli(record.EventTsMs)
		if candidate.After(end) {
			end = candidate
		}
	}
	if end.Equal(start) {
		return start.Format("1/2/06")
	}
	return fmt.Sprintf("%s-%s", start.Format("1/2/06"), end.Format("1/2/06"))
}

func borderColorForTranche(tranche string) lipgloss.Color {
	switch tranche {
	case "bindle":
		return bindleBorderHi
	case "leaf":
		return leafBorderHi
	case "turn":
		return turnBorderHi
	default:
		return colorCyan
	}
}

func wrapAndClip(text string, width int, maxLines int) string {
	if maxLines <= 0 {
		return ""
	}

	words := strings.Fields(strings.TrimSpace(text))
	if len(words) == 0 {
		return strings.Repeat("\n", max(0, maxLines-1))
	}

	lines := make([]string, 0, maxLines)
	current := words[0]
	for _, word := range words[1:] {
		if len(current)+1+len(word) <= width {
			current += " " + word
			continue
		}
		lines = append(lines, current)
		if len(lines) == maxLines {
			return strings.Join(lines, "\n")
		}
		current = word
	}
	lines = append(lines, current)
	if len(lines) > maxLines {
		lines = lines[:maxLines]
	}

	return strings.Join(lines, "\n")
}

