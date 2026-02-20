package main

import (
	"testing"

	"github.com/charmbracelet/lipgloss"
)

func TestBrightnessAtUsesCurveAndAmbientFallback(t *testing.T) {
	if got := BrightnessAt(0); got != 1.0 {
		t.Fatalf("expected BrightnessAt(0)=1.0, got %0.2f", got)
	}
	if got := BrightnessAt(1); got != glowCurve[1] {
		t.Fatalf("expected BrightnessAt(1)=%0.2f, got %0.2f", glowCurve[1], got)
	}
	if got := BrightnessAt(100); got != ambientGlow {
		t.Fatalf("expected BrightnessAt(100)=%0.2f, got %0.2f", ambientGlow, got)
	}
	// Last element in curve should match
	lastIdx := len(glowCurve) - 1
	if got := BrightnessAt(lastIdx); got != glowCurve[lastIdx] {
		t.Fatalf("expected BrightnessAt(%d)=%0.2f, got %0.2f", lastIdx, glowCurve[lastIdx], got)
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

	// Wake side (cubes ahead of cursor in scroll direction) uses full glow curve
	wakeGlow := ComputeGlow(gs, selected, selected+1, frame)
	if wakeGlow != glowCurve[1] {
		t.Fatalf("expected wake side distance 1 = %0.2f, got %0.2f", glowCurve[1], wakeGlow)
	}

	// Approach side (cubes behind cursor) uses the steeper approach curve
	approachGlow := ComputeGlow(gs, selected, selected-1, frame)
	if approachGlow != approachCurve[1] {
		t.Fatalf("expected approach side distance 1 = %0.2f, got %0.2f", approachCurve[1], approachGlow)
	}

	// After stationaryFrameThreshold, wake becomes symmetric (uses full curve both sides)
	stationaryFrame := gs.lastScrollFrame + stationaryFrameThreshold + 1
	stationaryGlow := ComputeGlow(gs, selected, selected-1, stationaryFrame)
	if stationaryGlow != glowCurve[1] {
		t.Fatalf("expected stationary symmetric distance 1 = %0.2f, got %0.2f", glowCurve[1], stationaryGlow)
	}
}
