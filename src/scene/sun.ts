/**
 * Time-aware celestial body: synthwave sun by day, crescent moon by night.
 *
 * Uses a TSL shader driven by a `timeUniform` (hours 0–24) that controls:
 *   - Disc color: silver moon → orange dawn → amber noon → red sunset → silver
 *   - Crescent mask: right-facing hilal appears during moon hours (10PM–4AM)
 *   - Horizontal stripes: fade out during moon hours for a clean disc
 *   - Horizon glow: color tracks the disc's warmth
 *
 * All transitions are pure shader math (chained smoothstep bands) so they
 * animate smoothly in real time as the system clock ticks.
 *
 * Update `timeUniform.value` each frame from the system clock.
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
  uniform,
} from "three/tsl"

/** Create the celestial body mesh and its time-of-day control uniform. */
export function createSun(): { mesh: Mesh; timeUniform: { value: number } } {
  const geometry = new PlaneGeometry(60, 20)
  const material = new MeshBasicNodeMaterial()

  // ── Time uniform: hours of day (0–24), updated from system clock each frame ──
  const timeHours = uniform(12)
  const t = timeHours

  const screenUv = uv()
  const sunCenter = vec2(0.5, 0.50)
  const sunRadius = float(0.45)
  const aspectRatio = float(3.0) // plane is 60×20

  // ── Moon intensity: 0 = full sun, 1 = full moon ──
  // Night (22–4): ~1.  Day (6–20): ~0.
  // Dawn (4–6) and dusk (20–22) transition smoothly.
  const moonA = mix(float(1), float(0), smoothstep(float(4), float(6), t))
  const moonIntensity = mix(moonA, float(1), smoothstep(float(20), float(22), t))

  // ── Disc gradient colors: chained mix/smoothstep over the 24h cycle ──
  //
  // The chain works because each smoothstep only activates in its hour range.
  // Hours 0–4 leave all bands at 0 → initial moonColor (correct for night).
  // The final band (21–23) returns to moonColor, closing the midnight wrap.

  // Color palette: "top" = upper disc edge, "bot" = lower disc edge
  const moonTopC    = vec3(0.88, 0.88, 1.0)   // #E0E0FF  silver-blue
  const moonBotC    = vec3(0.75, 0.75, 0.87)   // #C0C0DE  cool silver
  const dawnTopC    = vec3(1.0, 0.0, 0.53)     // #FF0088  hot pink
  const dawnBotC    = vec3(1.0, 0.4, 0.0)      // #FF6600  warm orange
  const noonTopC    = vec3(1.0, 0.35, 0.0)     // #FF5900  deep orange
  const noonBotC    = vec3(1.0, 0.75, 0.0)     // #FFBF00  amber-yellow
  const sunsetTopC  = vec3(0.8, 0.0, 0.25)     // #CC0040  crimson
  const sunsetBotC  = vec3(0.85, 0.18, 0.0)    // #D92E00  red-orange

  // Top color chain: moon → dawn → noon → afternoon → sunset → moon
  const top1 = mix(moonTopC, dawnTopC, smoothstep(float(4), float(6), t))
  const top2 = mix(top1, noonTopC, smoothstep(float(8), float(10), t))
  const top3 = mix(top2, dawnTopC, smoothstep(float(15), float(17), t))
  const top4 = mix(top3, sunsetTopC, smoothstep(float(18), float(20), t))
  const topColor = mix(top4, moonTopC, smoothstep(float(21), float(23), t))

  // Bottom color chain: same time bands, warmer tones
  const bot1 = mix(moonBotC, dawnBotC, smoothstep(float(4), float(6), t))
  const bot2 = mix(bot1, noonBotC, smoothstep(float(8), float(10), t))
  const bot3 = mix(bot2, dawnBotC, smoothstep(float(15), float(17), t))
  const bot4 = mix(bot3, sunsetBotC, smoothstep(float(18), float(20), t))
  const bottomColor = mix(bot4, moonBotC, smoothstep(float(21), float(23), t))

  // ── Main disc: aspect-corrected circle with gradient fill ──
  const sunDelta = sub(screenUv, sunCenter)
  const dist = length(vec2(sunDelta.x.mul(aspectRatio), sunDelta.y)).div(sunRadius)

  const gradientT = screenUv.y.sub(sunCenter.y.sub(sunRadius))
    .div(sunRadius.mul(2.0)).clamp(0, 1)
  const discColor = mix(bottomColor, topColor, gradientT)

  // Soft edge circular mask
  const discEdge = smoothstep(float(1.0), float(0.96), dist)

  // ── Crescent moon cutout ──
  // A second circle offset LEFT creates a right-facing crescent (hilal).
  // The shift scales with moonIntensity so the crescent smoothly appears at dusk
  // and dissolves at dawn.
  const crescentShift = float(0.12).mul(moonIntensity)
  const crescentCenter = vec2(sunCenter.x.sub(crescentShift), sunCenter.y)
  const crescentDelta = sub(screenUv, crescentCenter)
  const crescentDist = length(
    vec2(crescentDelta.x.mul(aspectRatio), crescentDelta.y),
  ).div(sunRadius)
  const crescentCut = smoothstep(float(1.0), float(0.92), crescentDist)

  // Subtract crescent from main disc, scaled by moon intensity
  const discMask = discEdge.mul(float(1).sub(crescentCut.mul(moonIntensity)))

  // ── Horizontal stripes: full during sun hours, fade out for the moon ──
  const stripeFreq = float(15.0)
  const stripeY = sub(screenUv.y, sunCenter.y)
  const belowCenter = step(float(0.0), stripeY.negate())
  const stripe = step(float(0.5), mod(stripeY.mul(stripeFreq), float(1.0)))

  // Stripe effect: full disc above center, alternating below
  const stripeEffect = belowCenter.mul(stripe).oneMinus().add(belowCenter.oneMinus())
  // Blend toward no-stripes (1.0) as moon intensity increases
  const stripeBlend = mix(stripeEffect, float(1), moonIntensity)
  const finalMask = discMask.mul(stripeBlend)

  // ── Sky gradient: always dark synthwave ──
  const skyTop = vec3(0.051, 0.008, 0.129)    // #0D0221
  const skyBottom = vec3(0.1, 0.02, 0.2)
  const sky = mix(skyBottom, skyTop, screenUv.y)

  // ── Composite disc onto sky ──
  const withDisc = mix(sky, discColor, finalMask)

  // ── Horizon glow: color tracks the disc's bottom palette ──
  const horizonY = float(0.15)
  const horizonGlow = smoothstep(float(0.04), float(0.0), abs(sub(screenUv.y, horizonY)))
  const withHorizon = mix(withDisc, bottomColor, horizonGlow.mul(float(0.3)))

  material.colorNode = withHorizon

  const mesh = new Mesh(geometry, material)
  mesh.position.set(0, 6, -28)

  return { mesh, timeUniform: timeHours }
}
