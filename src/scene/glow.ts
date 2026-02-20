/**
 * Bioluminescence glow engine.
 * Computes per-cube emissive intensity based on distance from cursor
 * and scroll direction (asymmetric wake trail).
 */

import type { Mesh, MeshStandardMaterial } from "three"

/** Brightness curve by distance from cursor. */
const GLOW_CURVE = [1.0, 0.7, 0.4, 0.15, 0.05]

/** Minimum ambient glow for all cubes. */
const AMBIENT_GLOW = 0.05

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
  const base = brightnessAt(absDist)

  // If idle (no recent scroll), use symmetric glow
  const framesSinceScroll = currentFrame - glowState.lastScrollFrame
  if (glowState.scrollDirection === 0 || framesSinceScroll > 30) {
    return base
  }

  // Asymmetric wake: trailing side gets full curve, approach side is dimmer
  const isTrailing =
    (glowState.scrollDirection > 0 && distance < 0) ||
    (glowState.scrollDirection < 0 && distance > 0)

  if (isTrailing) {
    return base
  } else {
    return Math.max(AMBIENT_GLOW, base * 0.5)
  }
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
    const material = mesh.material as MeshStandardMaterial
    const intensity = computeGlow(glowState, selectedIndex, i, currentFrame)
    material.emissiveIntensity = intensity
  }
}
