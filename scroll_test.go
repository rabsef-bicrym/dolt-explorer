package main

import "testing"

func TestNewScrollStateCalculatesVisibleCountAndCursor(t *testing.T) {
	ctx, err := loadContext("example-context.json")
	if err != nil {
		t.Fatalf("load context: %v", err)
	}

	blocks := buildCubeStream(ctx)
	state := NewScrollState(blocks, 120)

	if state.visibleCount < 10 || state.visibleCount > 14 {
		t.Fatalf("expected visibleCount in [10,14], got %d", state.visibleCount)
	}

	expectedCursorPos := state.visibleCount / 3
	if state.cursorScreenPos != expectedCursorPos {
		t.Fatalf("expected cursorScreenPos %d, got %d", expectedCursorPos, state.cursorScreenPos)
	}

	if state.offset != 0 {
		t.Fatalf("expected initial offset 0, got %d", state.offset)
	}
}

func TestScrollRightAdvancesOffsetAndSelectedIndex(t *testing.T) {
	ctx, err := loadContext("example-context.json")
	if err != nil {
		t.Fatalf("load context: %v", err)
	}

	state := NewScrollState(buildCubeStream(ctx), 120)
	initialSelectedIndex := state.SelectedIndex()

	if moved := state.ScrollRight(); !moved {
		t.Fatal("expected ScrollRight to move from offset 0")
	}

	if state.offset != 1 {
		t.Fatalf("expected offset 1 after ScrollRight, got %d", state.offset)
	}

	if state.SelectedIndex() != initialSelectedIndex+1 {
		t.Fatalf("expected SelectedIndex %d, got %d", initialSelectedIndex+1, state.SelectedIndex())
	}
}

func TestScrollLeftAtStartReturnsFalse(t *testing.T) {
	ctx, err := loadContext("example-context.json")
	if err != nil {
		t.Fatalf("load context: %v", err)
	}

	state := NewScrollState(buildCubeStream(ctx), 120)

	if moved := state.ScrollLeft(); moved {
		t.Fatal("expected ScrollLeft to return false at offset 0")
	}
}

func TestScrollRightClampsAtLastSelectablePosition(t *testing.T) {
	ctx, err := loadContext("example-context.json")
	if err != nil {
		t.Fatalf("load context: %v", err)
	}

	blocks := buildCubeStream(ctx)
	state := NewScrollState(blocks, 120)

	for range len(blocks) * 3 {
		state.ScrollRight()
	}

	if state.SelectedIndex() != len(blocks)-1 {
		t.Fatalf("expected SelectedIndex at end (%d), got %d", len(blocks)-1, state.SelectedIndex())
	}

	if state.offset+state.cursorScreenPos > len(blocks)-1 {
		t.Fatalf(
			"offset/cursor exceeded bounds: offset=%d cursor=%d len=%d",
			state.offset,
			state.cursorScreenPos,
			len(blocks),
		)
	}
}

func TestVisibleBlocksReturnsWindowSlice(t *testing.T) {
	ctx, err := loadContext("example-context.json")
	if err != nil {
		t.Fatalf("load context: %v", err)
	}

	blocks := buildCubeStream(ctx)
	state := NewScrollState(blocks, 120)
	state.offset = 3

	visible := state.VisibleBlocks()
	if len(visible) != state.visibleCount {
		t.Fatalf("expected %d visible blocks, got %d", state.visibleCount, len(visible))
	}

	if visible[0].Index != blocks[3].Index {
		t.Fatalf("expected first visible index %d, got %d", blocks[3].Index, visible[0].Index)
	}

	lastExpectedIndex := 3 + state.visibleCount - 1
	if visible[len(visible)-1].Index != blocks[lastExpectedIndex].Index {
		t.Fatalf(
			"expected last visible index %d, got %d",
			blocks[lastExpectedIndex].Index,
			visible[len(visible)-1].Index,
		)
	}
}

func TestCursorDistanceFromUsesSelectedIndex(t *testing.T) {
	ctx, err := loadContext("example-context.json")
	if err != nil {
		t.Fatalf("load context: %v", err)
	}

	state := NewScrollState(buildCubeStream(ctx), 120)
	selected := state.SelectedIndex()

	if dist := state.CursorDistanceFrom(selected); dist != 0 {
		t.Fatalf("expected distance 0 from selected index, got %d", dist)
	}

	if selected >= 2 {
		if dist := state.CursorDistanceFrom(selected - 2); dist != 2 {
			t.Fatalf("expected distance 2, got %d", dist)
		}
	}
}
