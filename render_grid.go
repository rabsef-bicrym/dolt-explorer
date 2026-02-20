package main

import (
	"math"
	"strings"

	"github.com/charmbracelet/lipgloss"
)

// renderGridFloor draws a dim perspective grid below the cube strip.
func renderGridFloor(termWidth int, height int) string {
	if termWidth <= 0 || height <= 0 {
		return ""
	}

	grid := make([][]rune, height)
	for y := 0; y < height; y++ {
		grid[y] = []rune(strings.Repeat(" ", termWidth))
	}

	vanishingX := termWidth / 2
	diagonalSpacing := max(4, termWidth/10)
	for startX := 0; startX < termWidth; startX += diagonalSpacing {
		drawPerspectiveLine(grid, startX, vanishingX)
	}
	drawPerspectiveLine(grid, vanishingX, vanishingX)
	drawPerspectiveLine(grid, termWidth-1, vanishingX)

	// Horizontal lines are tighter near the horizon and looser near the front.
	for y := 0; y < height; {
		drawHorizontalLine(grid[y], y == 0)
		step := 2 + (y*3)/max(1, height-1)
		y += step
	}

	rows := make([]string, height)
	style := lipgloss.NewStyle().Foreground(colorGridLine)
	for y := 0; y < height; y++ {
		rows[y] = style.Render(string(grid[y]))
	}

	return strings.Join(rows, "\n")
}

// drawPerspectiveLine projects one line from the floor edge toward the horizon.
func drawPerspectiveLine(grid [][]rune, startX int, vanishingX int) {
	if len(grid) == 0 || len(grid[0]) == 0 {
		return
	}

	height := len(grid)
	width := len(grid[0])
	denominator := float64(max(1, height-1))

	for y := 0; y < height; y++ {
		t := float64(y) / denominator
		x := vanishingX + int(math.Round(float64(startX-vanishingX)*t))
		if x < 0 || x >= width {
			continue
		}

		// Use thin characters for atmospheric depth lines.
		// Lines near center get slashes for structure,
		// outer lines get dots for subtlety.
		distFromCenter := abs(startX - vanishingX)
		marker := '·'
		if distFromCenter < width/4 {
			switch {
			case startX < vanishingX:
				marker = '╲'
			case startX > vanishingX:
				marker = '╱'
			}
		}

		grid[y][x] = mergeGridRune(grid[y][x], marker)
	}
}

// drawHorizontalLine renders one grid row. Baseline is solid, depth lines are dashed.
func drawHorizontalLine(row []rune, solid bool) {
	ch := '─'
	if !solid {
		ch = '╌'
	}
	for x := range row {
		if !solid && x%3 == 2 {
			continue
		}
		row[x] = mergeGridRune(row[x], ch)
	}
}

// mergeGridRune preserves intersections where diagonal and horizontal lines meet.
func mergeGridRune(existing rune, incoming rune) rune {
	if existing == ' ' {
		return incoming
	}
	if existing == incoming || existing == '┼' {
		return existing
	}
	return '┼'
}
