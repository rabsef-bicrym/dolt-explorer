package main

import (
	"fmt"
	"strconv"
	"strings"

	"github.com/charmbracelet/lipgloss"
)

// Cube art templates. Characters are classified for rendering:
//   structural chars (╭╮╰╯╱╲─│) get the border color
//   '░' gets the fill color (dimmer, for cube faces)
//   '▓' gets the border color (brighter, for top face highlight)
//   ' ' is transparent
var (
	bindleCubeTemplate = []string{
		"  ╭─────╮  ",
		" ╱▓▓▓▓▓╱│  ",
		"╱▓▓▓▓▓╱░│  ",
		"│░░░░░│░│  ",
		"│░░░░░│░│  ",
		"│░░░░░│╱   ",
		"╰─────╯    ",
	}

	leafCubeTemplate = []string{
		" ╭────╮  ",
		"╱▓▓▓▓╱│  ",
		"│░░░░│░│ ",
		"│░░░░│╱  ",
		"╰────╯   ",
	}

	turnCubeTemplate = []string{
		" ╭──╮  ",
		"╱▓▓╱│  ",
		"│░░│╱  ",
		"╰──╯   ",
	}
)

// renderCube colorizes tranche-specific ASCII cube art.
// Border/structural chars get the main color, ░ gets a dimmer face fill,
// and ▓ gets a brighter highlight for the top face.
func renderCube(cb CubeBlock, color lipgloss.Color) string {
	template := cubeTemplate(cb.Tranche)
	if len(template) == 0 {
		return ""
	}

	borderStyle := lipgloss.NewStyle().Foreground(color)
	fillStyle := lipgloss.NewStyle().Foreground(darkerColor(color))
	highlightStyle := lipgloss.NewStyle().Foreground(brighterColor(color))

	lines := make([]string, len(template))
	for i, line := range template {
		var b strings.Builder
		for _, ch := range line {
			switch ch {
			case ' ':
				b.WriteRune(' ')
			case '░':
				b.WriteString(fillStyle.Render("░"))
			case '▓':
				b.WriteString(highlightStyle.Render("▓"))
			default:
				b.WriteString(borderStyle.Render(string(ch)))
			}
		}
		lines[i] = b.String()
	}

	return strings.Join(lines, "\n")
}

// renderCubeStrip lays out all visible cubes in a bottom-aligned horizontal strip.
func renderCubeStrip(scroll *ScrollState, glow *GlowState, termWidth int, currentFrame int) string {
	_ = termWidth

	if scroll == nil {
		return ""
	}

	visible := scroll.VisibleBlocks()
	if len(visible) == 0 {
		return ""
	}

	columns := make([][]string, len(visible))
	maxHeight := 0

	selectedIdx := scroll.SelectedIndex()

	for i, block := range visible {
		brightness := ComputeGlow(glow, selectedIdx, block.Index, currentFrame)
		color := InterpolateColor(trancheBaseColor(block.Tranche), brightness)
		rendered := renderCube(block, color)
		lines := strings.Split(rendered, "\n")
		columns[i] = lines

		if len(lines) > maxHeight {
			maxHeight = len(lines)
		}
	}

	for i, block := range visible {
		padCount := maxHeight - len(columns[i])
		if padCount <= 0 {
			continue
		}

		padded := make([]string, 0, maxHeight)
		for j := 0; j < padCount; j++ {
			padded = append(padded, strings.Repeat(" ", block.Width))
		}
		padded = append(padded, columns[i]...)
		columns[i] = padded
	}

	gap := strings.Repeat(" ", cubeGap)
	strip := make([]string, maxHeight)
	for row := 0; row < maxHeight; row++ {
		parts := make([]string, len(columns))
		for col := range columns {
			parts[col] = columns[col][row]
		}
		strip[row] = strings.Join(parts, gap)
	}

	return strings.Join(strip, "\n")
}

func cubeTemplate(tranche string) []string {
	switch tranche {
	case "bindle":
		return bindleCubeTemplate
	case "leaf":
		return leafCubeTemplate
	case "turn":
		return turnCubeTemplate
	default:
		return turnCubeTemplate
	}
}

func trancheBaseColor(tranche string) lipgloss.Color {
	switch tranche {
	case "bindle":
		return lipgloss.Color("#CC00CC")
	case "leaf":
		return lipgloss.Color("#00CCFF")
	case "turn":
		return lipgloss.Color("#FF1493")
	default:
		return colorWhite
	}
}

// darkerColor produces a muted version of the color for side/front face fill.
func darkerColor(color lipgloss.Color) lipgloss.Color {
	r, g, b := parseHexColor(string(color))
	if r < 0 {
		return colorDimmer
	}

	scale := 0.45
	return lipgloss.Color(fmt.Sprintf(
		"#%02X%02X%02X",
		int(float64(r)*scale),
		int(float64(g)*scale),
		int(float64(b)*scale),
	))
}

// brighterColor produces a lighter tint for the top face highlight.
func brighterColor(color lipgloss.Color) lipgloss.Color {
	r, g, b := parseHexColor(string(color))
	if r < 0 {
		return colorWhite
	}

	// Boost toward white by 30%
	boost := 0.30
	nr := r + int(float64(255-r)*boost)
	ng := g + int(float64(255-g)*boost)
	nb := b + int(float64(255-b)*boost)
	return lipgloss.Color(fmt.Sprintf("#%02X%02X%02X", nr, ng, nb))
}

func parseHexColor(raw string) (int, int, int) {
	if len(raw) != 7 || raw[0] != '#' {
		return -1, -1, -1
	}

	value, err := strconv.ParseUint(raw[1:], 16, 32)
	if err != nil {
		return -1, -1, -1
	}

	r := int((value >> 16) & 0xFF)
	g := int((value >> 8) & 0xFF)
	b := int(value & 0xFF)

	return r, g, b
}
