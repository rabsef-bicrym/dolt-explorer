package main

import "github.com/charmbracelet/lipgloss"

// --- Vaporwave Color Palette ---

var (
	// Core palette — deep purples
	colorDeepPurple  = lipgloss.Color("#6B2FA0")
	colorMidPurple   = lipgloss.Color("#9B59B6")
	colorLightPurple = lipgloss.Color("#8E44AD")

	// Hot pinks
	colorHotPink = lipgloss.Color("#FF1493")
	colorPink    = lipgloss.Color("#FF69B4")
	colorRose    = lipgloss.Color("#E91E63")

	// Electric blues
	colorElecBlue  = lipgloss.Color("#00D4FF")
	colorMidBlue   = lipgloss.Color("#0099FF")
	colorLightBlue = lipgloss.Color("#4FC3F7")

	// Neon accents
	colorCyan      = lipgloss.Color("#00FFFF")
	colorNeonGreen = lipgloss.Color("#76FF03")

	// Backgrounds
	colorDarkBg   = lipgloss.Color("#0D0221")
	colorDarkerBg = lipgloss.Color("#1A0533")

	// Utility
	colorDimText   = lipgloss.Color("#5C4D7D")
	colorDimmer    = lipgloss.Color("#3A2855")
	colorMutedPink = lipgloss.Color("#7D3C6F")
	colorWhite     = lipgloss.Color("#FFFFFF")
	colorGold      = lipgloss.Color("#FFD700")
	colorGridLine  = lipgloss.Color("#2A0044")

	// Title animation — cycles through these colors per character
	titleColors = []lipgloss.Color{
		"#FF1493", "#FF69B4", "#E91E63", "#9B59B6",
		"#8E44AD", "#6B2FA0", "#0099FF", "#00D4FF",
		"#00FFFF", "#4FC3F7", "#76FF03", "#FFD700",
	}

	// Block fill colors (dimmer variants for the interior)
	bindleFill = lipgloss.Color("#4A1570")
	leafFill   = lipgloss.Color("#005577")
	turnFill   = lipgloss.Color("#8B0A50")

	// Block border colors (bright variants)
	bindleBorder   = colorDeepPurple
	bindleBorderHi = colorMidPurple
	leafBorder     = colorElecBlue
	leafBorderHi   = colorCyan
	turnBorder     = colorHotPink
	turnBorderHi   = colorPink

	// Selected block pulse colors
	selectedBorderA = colorCyan
	selectedBorderB = colorElecBlue
)

// --- Reusable style constructors ---

// panelStyle returns a bordered panel style stretched to the given width.
func panelStyle(width int, borderColor lipgloss.Color) lipgloss.Style {
	return lipgloss.NewStyle().
		Border(lipgloss.RoundedBorder()).
		BorderForeground(borderColor).
		Padding(0, 1).
		Width(width)
}

// panelTitleStyle returns a style for panel title labels.
func panelTitleStyle() lipgloss.Style {
	return lipgloss.NewStyle().
		Foreground(colorCyan).
		Bold(true)
}

// dimStyle returns a style for dim/muted text.
func dimStyle() lipgloss.Style {
	return lipgloss.NewStyle().Foreground(colorDimText)
}

// brightStyle returns a style for bright accent text.
func brightStyle(color lipgloss.Color) lipgloss.Style {
	return lipgloss.NewStyle().Foreground(color).Bold(true)
}

// labelStyle returns a style for key-value labels in detail panels.
func labelStyle() lipgloss.Style {
	return lipgloss.NewStyle().Foreground(colorMidPurple).Bold(true)
}

// valueStyle returns a style for key-value data in detail panels.
func valueStyle() lipgloss.Style {
	return lipgloss.NewStyle().Foreground(colorPink)
}
