package main

import (
	"regexp"
	"strings"
	"testing"
	"time"
)

var ansiPattern = regexp.MustCompile(`\x1b\[[0-9;]*m`)

func stripANSI(s string) string {
	return ansiPattern.ReplaceAllString(s, "")
}

func TestPointerPreviewUsesLastSegment(t *testing.T) {
	pointer := "turn:session:msg:f3728876"
	if got, want := pointerPreview(pointer), "0xf3728876"; got != want {
		t.Fatalf("pointerPreview() = %q, want %q", got, want)
	}
}

func TestFormatSelectedDateTurn(t *testing.T) {
	selected := &CubeBlock{
		Level:     "turn",
		EventTime: time.Date(2026, 2, 20, 13, 7, 0, 0, time.UTC),
	}
	got := formatSelectedDate(selected, nil)
	if got != "2/20/26 1:07 PM" {
		t.Fatalf("formatSelectedDate() = %q, want %q", got, "2/20/26 1:07 PM")
	}
}

func TestFormatSelectedDateRangeUsesRecordEnd(t *testing.T) {
	selected := &CubeBlock{
		Level:     "leaf",
		EventTime: time.Date(2026, 2, 20, 13, 7, 0, 0, time.UTC),
	}
	record := &RecordContent{
		EventTsMs: time.Date(2026, 2, 21, 14, 30, 0, 0, time.UTC).UnixMilli(),
	}
	got := formatSelectedDate(selected, record)
	if got != "2/20/26-2/21/26" {
		t.Fatalf("formatSelectedDate() = %q, want %q", got, "2/20/26-2/21/26")
	}
}

func TestRenderCursorIndicatorTracksSelectedBlockCenter(t *testing.T) {
	blocks := []CubeBlock{
		{Width: 4},
		{Width: 4},
		{Width: 4},
	}
	scroll := NewScrollState(blocks, 40)
	scroll.cursorScreenPos = 1
	scroll.offset = 0

	line := stripANSI(renderCursorIndicator(&scroll, 40, 0))
	arrowIndex := strings.Index(line, "▼")
	if arrowIndex != 8 {
		t.Fatalf("arrow index = %d, want %d", arrowIndex, 8)
	}
}

func TestRenderHUDShowsLoadingAndNoDatabaseStates(t *testing.T) {
	selected := &CubeBlock{
		Pointer:   "turn:session:msg:f3728876",
		Level:     "turn",
		Tranche:   "turn",
		EventTime: time.Now(),
	}

	loading := stripANSI(renderHUD(selected, nil, 100))
	if !strings.Contains(loading, "loading...") {
		t.Fatalf("expected loading HUD to contain loading text; got %q", loading)
	}

	noDB := stripANSI(renderHUD(selected, &RecordContent{Payload: "no database"}, 100))
	if !strings.Contains(noDB, "no database") {
		t.Fatalf("expected no database HUD to contain no database text; got %q", noDB)
	}
}
