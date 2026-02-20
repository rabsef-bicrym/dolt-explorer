package main

import "testing"

func TestBuildCubeStreamFromExampleContext(t *testing.T) {
	ctx, err := loadContext("example-context.json")
	if err != nil {
		t.Fatalf("load context: %v", err)
	}

	stream := buildCubeStream(ctx)
	if len(stream) != 48 {
		t.Fatalf("expected 48 cube blocks, got %d", len(stream))
	}

	if stream[0].Tranche != "leaf" {
		t.Fatalf("expected first block tranche leaf, got %q", stream[0].Tranche)
	}

	for i, block := range stream {
		if block.Index != i {
			t.Fatalf("expected index %d, got %d", i, block.Index)
		}

		if i > 0 && block.Tranche != "turn" {
			t.Fatalf("expected block %d tranche turn, got %q", i, block.Tranche)
		}

		expectedWidth, expectedHeight := cubeDimensions(block.Tranche)
		if block.Width != expectedWidth || block.Height != expectedHeight {
			t.Fatalf(
				"unexpected dimensions for %q: got (%d,%d), want (%d,%d)",
				block.Tranche,
				block.Width,
				block.Height,
				expectedWidth,
				expectedHeight,
			)
		}

		if i > 0 && block.EventTime.Before(stream[i-1].EventTime) {
			t.Fatalf(
				"stream is not chronological at index %d: %s before %s",
				i,
				block.EventTime,
				stream[i-1].EventTime,
			)
		}
	}
}
