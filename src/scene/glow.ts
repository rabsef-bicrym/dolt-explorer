/**
 * Bioluminescence glow engine.
 * Computes per-cube emissive intensity based on distance from cursor
 * and scroll direction (asymmetric wake trail).
 */

import type { Mesh, MeshPhysicalMaterial } from "three"

/** Brightness curve by distance from cursor. */
const GLOW_CURVE = [0.76, 0.52, 0.32, 0.18, 0.1, 0.06]

/** Minimum ambient glow for all cubes. */
const AMBIENT_GLOW = 0.035
const WAKE_FRAMES = 24
const MAX_GLOW = 0.92

export interface GlowState {
  /** -1 = scrolling left, 0 = idle, +1 = scrolling right */
  scrollDirection: number
  /** Frame number of last scroll event */
  lastScrollFrame: number
}

export function createGlowState(): GlowState {
  return { scrollDirection: 0, lastScrollFrame: 0 }
}

/**
 * Base brightness at a given distance from the cursor.
 * Falls off per GLOW_CURVE, clamping to AMBIENT_GLOW beyond the curve.
 */
function brightnessAt(distance: number): number {
  if (distance < 0) distance = -distance
  if (distance < GLOW_CURVE.length) return GLOW_CURVE[distance]
  return AMBIENT_GLOW
}

/**
 * Compute the glow intensity for a cube, accounting for asymmetric wake.
 * The trailing side (behind scroll direction) gets the full brightness curve.
 * The approach side drops off faster (halved curve values).
 */
export function computeGlow(
  glowState: GlowState,
  selectedIdx: number,
  cubeIdx: number,
  currentFrame: number,
): number {
  const distance = cubeIdx - selectedIdx
  const absDist = Math.abs(distance)
  let glow = brightnessAt(absDist)

  // If idle (no recent scroll), use symmetric glow
  const framesSinceScroll = currentFrame - glowState.lastScrollFrame
  if (glowState.scrollDirection !== 0 && framesSinceScroll <= WAKE_FRAMES) {
    // Asymmetric wake: trailing side stays brighter, approach side falls off.
    const isTrailing =
      (glowState.scrollDirection > 0 && distance < 0) ||
      (glowState.scrollDirection < 0 && distance > 0)

    const wakeFalloff = Math.max(0.2, 1 - framesSinceScroll / WAKE_FRAMES)
    if (isTrailing) {
      glow *= 1 + 0.16 * wakeFalloff
    } else {
      glow *= Math.max(0.7, 1 - 0.3 * wakeFalloff)
    }
  }

  // Selected cube gets a gentle breathing pulse.
  if (cubeIdx === selectedIdx) {
    glow += 0.04 + Math.sin(currentFrame * 0.13) * 0.025
  }

  return Math.max(AMBIENT_GLOW, Math.min(MAX_GLOW, glow))
}

/**
 * Update emissive intensity on all cube meshes based on current selection.
 * Called every frame in the render loop.
 */
export function updateGlow(
  meshes: Mesh[],
  selectedIndex: number,
  glowState: GlowState,
  currentFrame: number,
): void {
  for (let i = 0; i < meshes.length; i++) {
    const mesh = meshes[i]
    const material = mesh.material as MeshPhysicalMaterial
    const intensity = computeGlow(glowState, selectedIndex, i, currentFrame)
    material.emissiveIntensity = intensity
  }
}
