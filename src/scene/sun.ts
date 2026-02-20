/**
 * Synthwave sun: a large plane behind the scene with a TSL shader
 * drawing the iconic gradient circle with horizontal stripe cutouts.
 */

import { PlaneGeometry, Mesh } from "three"
import { MeshBasicNodeMaterial } from "three/webgpu"
import {
  uv,
  vec2,
  vec3,
  float,
  abs,
  length,
  smoothstep,
  mix,
  step,
  mod,
  sub,
} from "three/tsl"

/** Create the synthwave sun mesh, positioned behind the grid. */
export function createSun(): Mesh {
  const geometry = new PlaneGeometry(60, 20)
  const material = new MeshBasicNodeMaterial()

  // UV coordinates of the plane
  const screenUv = uv()

  // Sky gradient: near-black at top → slightly lighter at bottom
  const skyTop = vec3(0.051, 0.008, 0.129)    // #0D0221
  const skyBottom = vec3(0.1, 0.02, 0.2)       // slightly brighter purple

  // Sun circle: centered in the plane, aspect-corrected to appear circular.
  // The plane is 60x20 (3:1), so we stretch UV.x by the aspect ratio.
  const sunCenter = vec2(0.5, 0.50)
  const sunRadius = float(0.45)
  const sunDelta = sub(screenUv, sunCenter)
  const aspectRatio = float(3.0) // plane width / plane height
  const dist = length(vec2(sunDelta.x.mul(aspectRatio), sunDelta.y)).div(sunRadius)

  // Sun gradient: orange at bottom → magenta at top
  const sunBottom = vec3(1.0, 0.4, 0.0)        // #FF6600
  const sunTop = vec3(1.0, 0.0, 0.53)          // #FF0088
  const sunGradientT = screenUv.y.sub(sunCenter.y.sub(sunRadius))
    .div(sunRadius.mul(2.0)).clamp(0, 1)
  const sunColor = mix(sunBottom, sunTop, sunGradientT)

  // Soft edge circular mask
  const sunMask = smoothstep(float(1.0), float(0.96), dist)

  // Horizontal stripe cutouts in the lower half of the sun
  // stripeFreq controls number of stripes (lower = thicker, more visible at terminal res)
  const stripeFreq = float(15.0)
  const stripeY = sub(screenUv.y, sunCenter.y)
  // Only stripe below the sun center
  const belowCenter = step(float(0.0), stripeY.negate())
  // Stripe pattern: alternating on/off
  const stripe = step(float(0.5), mod(stripeY.mul(stripeFreq), float(1.0)))
  // Combine: full sun above center, striped below center
  const stripeMask = sunMask.mul(
    belowCenter.mul(stripe).oneMinus().add(belowCenter.oneMinus())
  )

  // Final color: sky gradient with sun composited on top
  const sky = mix(skyBottom, skyTop, screenUv.y)
  const finalColor = mix(sky, sunColor, stripeMask)

  // Horizon glow: faint bright line at the bottom of the plane
  const horizonY = float(0.15)
  const horizonGlow = smoothstep(float(0.04), float(0.0), abs(sub(screenUv.y, horizonY)))
  const horizonColor = vec3(1.0, 0.0, 1.0) // magenta glow
  const withHorizon = mix(finalColor, horizonColor, horizonGlow.mul(float(0.3)))

  material.colorNode = withHorizon

  const mesh = new Mesh(geometry, material)
  // Position behind the grid, raised to sit in the upper viewport.
  mesh.position.set(0, 6, -28)
  return mesh
}
