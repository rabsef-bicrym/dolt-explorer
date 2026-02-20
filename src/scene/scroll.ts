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
  /** Total number of cubes. */
  cubeCount: number
}

export function createScrollState(cubeCount: number): ScrollState {
  return {
    selectedIndex: 0,
    targetOffset: 0,
    currentOffset: 0,
    cubeCount,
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
  const nextIdx = scroll.selectedIndex + direction
  if (nextIdx < 0 || nextIdx >= scroll.cubeCount || cubes.length === 0) {
    return false
  }

  scroll.selectedIndex = nextIdx
  scroll.targetOffset = -cubeXPosition(cubes, nextIdx)

  // Update glow wake direction
  glowState.scrollDirection = direction
  glowState.lastScrollFrame = currentFrame

  return true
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
