/**
 * Neon grid floor using Three.js TSL (node materials) for WebGPU compatibility.
 * Features: anti-aliased grid lines, time-based pulsing, depth color gradient
 * (cyan near camera → magenta at horizon), distance fade.
 */

import { PlaneGeometry, Mesh, DoubleSide } from "three"
import { MeshBasicNodeMaterial } from "three/webgpu"
import {
  positionWorld,
  vec3,
  float,
  abs,
  fract,
  fwidth,
  min,
  length,
  smoothstep,
  mix,
  sub,
  mul,
  div,
  sin,
  time,
} from "three/tsl"

/** Create the neon grid floor mesh, lying flat on the XZ plane at y=0. */
export function createGridFloor(): Mesh {
  const geometry = new PlaneGeometry(80, 80)
  // Rotate to lie flat (default faces +Z, we need +Y up)
  geometry.rotateX(-Math.PI / 2)

  const material = new MeshBasicNodeMaterial({ side: DoubleSide })

  // World-space XZ coordinates for grid calculations
  const worldXZ = positionWorld.xz

  // Background: near-black void (#0D0221)
  const bgColor = vec3(0.051, 0.008, 0.129)

  // Depth color gradient: cyan near camera → magenta at horizon
  const nearColor = vec3(0.0, 0.8, 1.0)       // #00CCFF cyan
  const farColor = vec3(0.8, 0.0, 1.0)         // #CC00FF magenta
  const dist = length(worldXZ)
  const depthT = smoothstep(float(2.0), float(25.0), dist)
  const lineColor = mix(nearColor, farColor, depthT)

  // Grid spacing
  const gridSize = float(1.0)

  // Compute anti-aliased grid lines using fract + fwidth
  const scaledPos = div(worldXZ, gridSize)
  const gridFract = abs(sub(fract(sub(scaledPos, float(0.5))), float(0.5)))
  const gridFw = fwidth(scaledPos)
  const gridLines = div(gridFract, gridFw)
  const lineX = min(gridLines.x, float(1.0))
  const lineY = min(gridLines.y, float(1.0))

  // Combined line mask (1 = on line, 0 = off)
  const lineMask = sub(float(1.0), min(min(lineX, lineY), float(1.0)))

  // Distance-based fade: grid fades to background at far edges
  const fade = sub(float(1.0), smoothstep(float(8.0), float(30.0), dist))

  // Time-based pulsing: grid lines breathe between 0.5 and 1.0 brightness
  const pulse = sin(time.mul(float(1.5))).mul(float(0.25)).add(float(0.75))

  // Final color: background with pulsing grid lines, color-graded by depth
  const lineIntensity = mul(mul(mul(lineMask, fade), float(0.7)), pulse)
  const finalColor = mix(bgColor, lineColor, lineIntensity)

  material.colorNode = finalColor

  const mesh = new Mesh(geometry, material)
  // Slightly below y=0 so cubes sit on top
  mesh.position.y = -0.01
  return mesh
}
