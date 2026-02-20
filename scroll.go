package main

import "math"

// ScrollState tracks horizontal viewport navigation over cube blocks.
type ScrollState struct {
	blocks          []CubeBlock
	offset          int
	cursorScreenPos int
	visibleCount    int
	termWidth       int
}

// NewScrollState builds a new fixed-cursor scroll state for a terminal width.
func NewScrollState(blocks []CubeBlock, termWidth int) ScrollState {
	visibleCount := calculateVisibleCount(blocks, termWidth)

	state := ScrollState{
		blocks:       blocks,
		offset:       0,
		visibleCount: visibleCount,
		termWidth:    termWidth,
	}

	if visibleCount > 0 {
		state.cursorScreenPos = visibleCount / 3
		state.clampOffset()
	}

	return state
}

// Resize updates the viewport sizing and keeps the cursor at a proportional
// screen position relative to the new visible width.
func (s *ScrollState) Resize(termWidth int) {
	oldVisibleCount := s.visibleCount
	oldCursorScreenPos := s.cursorScreenPos

	s.termWidth = termWidth
	s.visibleCount = calculateVisibleCount(s.blocks, termWidth)

	if s.visibleCount <= 0 {
		s.cursorScreenPos = 0
		s.offset = 0
		return
	}

	if oldVisibleCount <= 0 {
		s.cursorScreenPos = s.visibleCount / 3
	} else {
		oldMax := max(oldVisibleCount-1, 1)
		newMax := max(s.visibleCount-1, 0)
		ratio := float64(oldCursorScreenPos) / float64(oldMax)
		s.cursorScreenPos = int(math.Round(ratio * float64(newMax)))
	}

	s.clampCursorScreenPos()
	s.clampOffset()
}

// ScrollRight shifts the viewport right by one block when possible.
func (s *ScrollState) ScrollRight() bool {
	maxOffset := s.maxOffset()
	if s.offset >= maxOffset {
		return false
	}
	s.offset++
	return true
}

// ScrollLeft shifts the viewport left by one block when possible.
func (s *ScrollState) ScrollLeft() bool {
	if s.offset <= 0 {
		return false
	}
	s.offset--
	return true
}

// SelectedIndex returns the global block index currently under the fixed cursor.
func (s *ScrollState) SelectedIndex() int {
	if len(s.blocks) == 0 {
		return 0
	}

	index := s.offset + s.cursorScreenPos
	return clamp(index, 0, len(s.blocks)-1)
}

// VisibleBlocks returns the currently visible block slice in viewport order.
func (s *ScrollState) VisibleBlocks() []CubeBlock {
	if len(s.blocks) == 0 || s.visibleCount <= 0 {
		return []CubeBlock{}
	}

	start := clamp(s.offset, 0, len(s.blocks))
	if start >= len(s.blocks) {
		return []CubeBlock{}
	}

	end := clamp(start+s.visibleCount, start, len(s.blocks))
	return s.blocks[start:end]
}

// CursorDistanceFrom reports absolute distance from a global index to selection.
func (s *ScrollState) CursorDistanceFrom(globalIndex int) int {
	return abs(globalIndex - s.SelectedIndex())
}

func (s *ScrollState) clampCursorScreenPos() {
	if s.visibleCount <= 0 {
		s.cursorScreenPos = 0
		return
	}

	s.cursorScreenPos = clamp(s.cursorScreenPos, 0, s.visibleCount-1)
}

func (s *ScrollState) clampOffset() {
	s.offset = clamp(s.offset, 0, s.maxOffset())
}

func (s *ScrollState) maxOffset() int {
	if len(s.blocks) == 0 {
		return 0
	}
	return max(0, len(s.blocks)-1-s.cursorScreenPos)
}

func calculateVisibleCount(blocks []CubeBlock, termWidth int) int {
	if len(blocks) == 0 || termWidth <= 0 {
		return 0
	}

	usedWidth := 0
	visibleCount := 0
	for _, block := range blocks {
		blockWidth := block.Width
		if visibleCount > 0 {
			blockWidth += cubeGap
		}

		if usedWidth+blockWidth > termWidth {
			break
		}

		usedWidth += blockWidth
		visibleCount++
	}

	if visibleCount == 0 {
		return 1
	}

	return visibleCount
}

func clamp(value, minValue, maxValue int) int {
	if value < minValue {
		return minValue
	}
	if value > maxValue {
		return maxValue
	}
	return value
}

func abs(value int) int {
	if value < 0 {
		return -value
	}
	return value
}
