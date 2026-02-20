package main

import (
	"testing"

	"github.com/charmbracelet/lipgloss"
)

func TestBrightnessAtUsesCurveAndAmbientFallback(t *testing.T) {
	if got := BrightnessAt(0); got != 1.0 {
		t.Fatalf("expected BrightnessAt(0)=1.0, got %0.2f", got)
	}
	if got := BrightnessAt(1); got != 0.70 {
		t.Fatalf("expected BrightnessAt(1)=0.70, got %0.2f", got)
	}
	if got := BrightnessAt(4); got != 0.05 {
		t.Fatalf("expected BrightnessAt(4)=0.05, got %0.2f", got)
	}
	if got := BrightnessAt(100); got != 0.05 {
		t.Fatalf("expected BrightnessAt(100)=0.05, got %0.2f", got)
	}
}

func TestInterpolateColorRespectsBrightnessBounds(t *testing.T) {
	base := lipgloss.Color("#FF1493")

	if got := InterpolateColor(base, 1.0); got != base {
		t.Fatalf("expected brightness 1.0 to return base color %q, got %q", base, got)
	}

	if got := InterpolateColor(base, 0.0); got != lipgloss.Color("#0D0221") {
		t.Fatalf("expected brightness 0.0 to return near-black #0D0221, got %q", got)
	}
}

func TestComputeGlowDirectionalAndStationaryModes(t *testing.T) {
	gs := &GlowState{
		scrollDirection: 1,
		lastScrollFrame: 10,
	}

	selected := 10
	frame := 20

	if got := ComputeGlow(gs, selected, selected+1, frame); got != 0.70 {
		t.Fatalf("expected wake side to use full curve at distance 1 (0.70), got %0.2f", got)
	}

	if got := ComputeGlow(gs, selected, selected-1, frame); got != 0.15 {
		t.Fatalf("expected approach side to dim quickly at distance 1 (0.15), got %0.2f", got)
	}

	stationaryFrame := 41 // 41 - 10 > 30, so directional wake expires
	if got := ComputeGlow(gs, selected, selected-1, stationaryFrame); got != 0.70 {
		t.Fatalf("expected stationary mode to be symmetric at distance 1 (0.70), got %0.2f", got)
	}
}
