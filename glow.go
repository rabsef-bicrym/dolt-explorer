package main

import (
	"github.com/charmbracelet/lipgloss"
	"github.com/lucasb-eyer/go-colorful"
)

// Distance-based brightness values [0.0, 1.0].
// Distance 0 = cursor position (selected cube).
// Extended to 7 steps for a longer, more visible comet tail.
var glowCurve = []float64{1.0, 0.75, 0.50, 0.30, 0.18, 0.10, 0.08}

// Index = distance from cursor. Anything beyond len(glowCurve)-1 gets ambient.
const ambientGlow = 0.08

const stationaryFrameThreshold = 30

var (
	approachCurve = []float64{1.0, 0.25, 0.10, 0.05}
	nearBlackGlow = lipgloss.Color("#0D0221")
)

// GlowState tracks recent scroll direction to produce an asymmetric wake trail.
type GlowState struct {
	scrollDirection int // -1, 0, +1
	lastScrollFrame int // frame number of last scroll event
}

// BrightnessAt returns brightness by distance from cursor using glowCurve.
func BrightnessAt(distance int) float64 {
	if distance < 0 {
		distance = -distance
	}
	if distance < len(glowCurve) {
		return glowCurve[distance]
	}
	return ambientGlow
}

// ComputeGlow returns directional glow brightness for one cube at currentFrame.
func ComputeGlow(gs *GlowState, selectedIdx int, cubeIdx int, currentFrame int) float64 {
	distance := abs(cubeIdx - selectedIdx)

	if gs == nil || gs.scrollDirection == 0 {
		return BrightnessAt(distance)
	}
	if currentFrame-gs.lastScrollFrame > stationaryFrameThreshold {
		return BrightnessAt(distance)
	}
	if distance == 0 {
		return BrightnessAt(0)
	}

	relative := cubeIdx - selectedIdx
	wakeSide := false

	switch gs.scrollDirection {
	case 1:
		wakeSide = relative > 0
	case -1:
		wakeSide = relative < 0
	default:
		return BrightnessAt(distance)
	}

	if wakeSide {
		return BrightnessAt(distance)
	}
	return approachBrightnessAt(distance)
}

// InterpolateColor blends near-black and baseColor by brightness [0.0, 1.0].
func InterpolateColor(baseColor lipgloss.Color, brightness float64) lipgloss.Color {
	if brightness <= 0.0 {
		return nearBlackGlow
	}
	if brightness >= 1.0 {
		return baseColor
	}

	base, err := colorful.Hex(string(baseColor))
	if err != nil {
		return baseColor
	}
	nearBlack, err := colorful.Hex(string(nearBlackGlow))
	if err != nil {
		return baseColor
	}

	blended := nearBlack.BlendHsv(base, brightness)
	return lipgloss.Color(blended.Hex())
}

func approachBrightnessAt(distance int) float64 {
	if distance <= 0 {
		return 1.0
	}
	if distance < len(approachCurve) {
		return approachCurve[distance]
	}
	return ambientGlow
}
