/**
 * Scroll state with discrete stepping.
 *
 * Each arrow keypress advances exactly one cube. Terminal key repeat
 * handles "hold to go faster" naturally — no intent/release system needed,
 * since terminals don't reliably emit key-up events.
 *
 * The frame callback only lerps currentOffset toward targetOffset
 * for smooth visual scrolling.
 */

import type { CubeData } from "../data/types"
import { cubeXPosition } from "../data/context"
import type { GlowState } from "./glow"

export interface ScrollState {
  /** Current selected cube index (the one under the fixed cursor). */
  selectedIndex: number
  /** Target X offset for the cube group (what we're lerping toward). */
  targetOffset: number
  /** Current X offset (smoothly interpolated). */
  currentOffset: number
}

/** Clamp selection index into valid cube range. */
export function clampSelectionIndex(index: number, cubeCount: number): number {
  if (cubeCount <= 0) return 0
  if (index < 0) return 0
  if (index >= cubeCount) return cubeCount - 1
  return index
}

/** Compute the offset needed to place the selected cube under the cursor. */
function selectionOffset(cubes: CubeData[], selectedIndex: number): number {
  if (cubes.length === 0) return 0
  return -cubeXPosition(cubes, selectedIndex)
}

export function createScrollState(cubes: CubeData[]): ScrollState {
  const selectedIndex = clampSelectionIndex(0, cubes.length)
  const offset = selectionOffset(cubes, selectedIndex)

  return {
    selectedIndex,
    targetOffset: offset,
    currentOffset: offset,
  }
}

/**
 * Step the selection by one cube in the given direction.
 * Called directly from the keyboard handler on each keypress.
 *
 * direction: -1 for left arrow, +1 for right arrow.
 * Returns true if the selection changed.
 */
export function stepScroll(
  scroll: ScrollState,
  direction: number,
  cubes: CubeData[],
  glowState: GlowState,
  currentFrame: number,
): boolean {
  if (cubes.length === 0) {
    return false
  }

  const nextIdx = scroll.selectedIndex + direction
  if (nextIdx < 0 || nextIdx >= cubes.length) {
    return false
  }

  scroll.selectedIndex = nextIdx
  scroll.targetOffset = selectionOffset(cubes, nextIdx)

  // Update glow wake direction
  glowState.scrollDirection = direction
  glowState.lastScrollFrame = currentFrame

  return true
}

/**
 * Keep selection/offset valid after data refresh or initialization changes.
 * Returns true when selectedIndex changed.
 */
export function syncScrollToData(scroll: ScrollState, cubes: CubeData[]): boolean {
  const prevIndex = scroll.selectedIndex
  scroll.selectedIndex = clampSelectionIndex(scroll.selectedIndex, cubes.length)
  const offset = selectionOffset(cubes, scroll.selectedIndex)
  scroll.targetOffset = offset
  scroll.currentOffset = offset
  return scroll.selectedIndex !== prevIndex
}

/**
 * Per-frame lerp: smoothly animate currentOffset toward targetOffset.
 * Called every frame in the render loop. Does NOT advance selection.
 */
export function tickScroll(scroll: ScrollState): void {
  const lerpFactor = 0.15
  const diff = scroll.targetOffset - scroll.currentOffset
  if (Math.abs(diff) > 0.001) {
    scroll.currentOffset += diff * lerpFactor
  } else {
    scroll.currentOffset = scroll.targetOffset
  }
}
