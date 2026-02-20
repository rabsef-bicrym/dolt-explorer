/**
 * Cube mesh creation and placement along the X axis.
 * Each tranche gets a different size BoxGeometry and color.
 *
 * Using regular MeshStandardMaterial (not node material) —
 * simple, proven, compatible with the emissive glow engine.
 * The dual-colored DirectionalLights handle the neon color split.
 */

import {
  BoxGeometry,
  Mesh,
  MeshStandardMaterial,
  Group,
} from "three"
import type { CubeData } from "../data/types"
import { TRANCHE_DIMS } from "../data/types"
import { cubeXPosition } from "../data/context"

/**
 * Create a single cube mesh for the given cube data.
 * MeshStandardMaterial with emissive for bioluminescence.
 */
export function createCubeMesh(cube: CubeData): Mesh {
  const dims = TRANCHE_DIMS[cube.tranche]
  const geometry = new BoxGeometry(dims.width, dims.height, dims.depth)

  const material = new MeshStandardMaterial({
    color: dims.color,
    emissive: dims.color,
    emissiveIntensity: 0.05, // ambient glow, updated per-frame by glow engine
    metalness: 0.3,
    roughness: 0.5,
  })

  const mesh = new Mesh(geometry, material)
  mesh.name = `cube-${cube.index}`
  mesh.userData = { cubeData: cube }

  return mesh
}

/**
 * Populate a Group with cube meshes positioned along the X axis.
 * Returns the array of meshes for per-frame emissive updates.
 */
export function positionCubes(cubeGroup: Group, cubes: CubeData[]): Mesh[] {
  // Clear existing children
  while (cubeGroup.children.length > 0) {
    cubeGroup.remove(cubeGroup.children[0])
  }

  const meshes: Mesh[] = []

  for (const cube of cubes) {
    const mesh = createCubeMesh(cube)
    const dims = TRANCHE_DIMS[cube.tranche]
    const x = cubeXPosition(cubes, cube.index)

    // Position: X along the strip, Y so bottom face sits on y=0
    mesh.position.set(x, dims.height / 2, 0)
    cubeGroup.add(mesh)
    meshes.push(mesh)
  }

  return meshes
}

/**
 * Per-frame scale taper: cubes further from the selected one shrink,
 * giving the impression of a rotary fading into the distance.
 * No Z displacement — all cubes stay on the same flat plane.
 */
export function updateCarouselDepth(
  meshes: Mesh[],
  cubes: CubeData[],
  selectedIndex: number,
): void {
  const SCALE_RATE = 0.12
  const MIN_SCALE = 0.3

  for (let i = 0; i < meshes.length; i++) {
    const mesh = meshes[i]
    const dist = Math.abs(i - selectedIndex)

    const scale = Math.max(MIN_SCALE, 1.0 / (1.0 + dist * SCALE_RATE))
    mesh.scale.setScalar(scale)

    // Adjust Y so the bottom face stays on the ground plane after scaling
    const dims = TRANCHE_DIMS[cubes[i].tranche]
    mesh.position.y = (dims.height * scale) / 2
  }
}

/**
 * Compute the total width of the cube strip (sum of all cube widths + gaps).
 */
export function cubeStripWidth(cubes: CubeData[]): number {
  if (cubes.length === 0) return 0
  let width = 0
  for (const cube of cubes) {
    const dims = TRANCHE_DIMS[cube.tranche]
    width += dims.width + dims.gap
  }
  const lastDims = TRANCHE_DIMS[cubes[cubes.length - 1].tranche]
  width -= lastDims.gap
  return width
}
