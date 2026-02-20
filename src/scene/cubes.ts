/**
 * Cube mesh creation and placement along the X axis.
 * Each tranche gets a different size rounded geometry and color.
 *
 * MeshPhysicalMaterial gives better edge definition and highlight response
 * under the synthwave light rig. A thin edge pass keeps silhouette clarity
 * at low terminal resolutions.
 */

import {
  Color,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Material,
  Mesh,
  MeshPhysicalMaterial,
  Object3D,
} from "three"
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js"
import type { CubeData } from "../data/types"
import { TRANCHE_DIMS } from "../data/types"
import { cubeXPosition } from "../data/context"

interface MaterialProfile {
  emissiveBase: number
  emissiveColorScale: number
  metalness: number
  roughness: number
  clearcoat: number
  clearcoatRoughness: number
  reflectivity: number
  edgeOpacity: number
}

const MATERIAL_PROFILE: Record<CubeData["tranche"], MaterialProfile> = {
  bindle: {
    emissiveBase: 0.08,
    emissiveColorScale: 0.62,
    metalness: 0.08,
    roughness: 0.24,
    clearcoat: 0.95,
    clearcoatRoughness: 0.12,
    reflectivity: 0.72,
    edgeOpacity: 0.24,
  },
  leaf: {
    emissiveBase: 0.07,
    emissiveColorScale: 0.58,
    metalness: 0.08,
    roughness: 0.3,
    clearcoat: 0.82,
    clearcoatRoughness: 0.15,
    reflectivity: 0.64,
    edgeOpacity: 0.2,
  },
  turn: {
    emissiveBase: 0.05,
    emissiveColorScale: 0.48,
    metalness: 0.04,
    roughness: 0.5,
    clearcoat: 0.35,
    clearcoatRoughness: 0.34,
    reflectivity: 0.36,
    edgeOpacity: 0.12,
  },
}

/** Dispose geometry/material resources for a node and all descendants. */
function disposeObject3D(node: Object3D): void {
  const geometry = (node as { geometry?: { dispose?: () => void } }).geometry
  geometry?.dispose?.()

  const material = (node as { material?: Material | Material[] }).material
  if (Array.isArray(material)) {
    for (const item of material) {
      item.dispose()
    }
  } else {
    material?.dispose()
  }

  for (const child of node.children) {
    disposeObject3D(child)
  }
}

/**
 * Create a single cube mesh for the given cube data.
 * MeshPhysicalMaterial with emissive for bioluminescence.
 */
export function createCubeMesh(cube: CubeData): Mesh {
  const dims = TRANCHE_DIMS[cube.tranche]
  const profile = MATERIAL_PROFILE[cube.tranche]
  const cornerRadius = Math.min(dims.width, dims.height, dims.depth) * 0.08
  const geometry = new RoundedBoxGeometry(
    dims.width,
    dims.height,
    dims.depth,
    4,
    cornerRadius,
  )

  const material = new MeshPhysicalMaterial({
    color: dims.color,
    emissive: new Color(dims.color).multiplyScalar(profile.emissiveColorScale),
    emissiveIntensity: profile.emissiveBase, // updated per-frame by glow engine
    metalness: profile.metalness,
    roughness: profile.roughness,
    clearcoat: profile.clearcoat,
    clearcoatRoughness: profile.clearcoatRoughness,
    reflectivity: profile.reflectivity,
  })

  const mesh = new Mesh(geometry, material)
  mesh.name = `cube-${cube.index}`
  mesh.userData = { cubeData: cube }

  const edgeColor = new Color(dims.color).lerp(new Color(0xffffff), 0.2)
  const edges = new EdgesGeometry(geometry, 24)
  const edgeLines = new LineSegments(
    edges,
    new LineBasicMaterial({
      color: edgeColor,
      transparent: true,
      opacity: profile.edgeOpacity,
    }),
  )
  mesh.add(edgeLines)

  return mesh
}

/**
 * Populate a Group with cube meshes positioned along the X axis.
 * Returns the array of meshes for per-frame emissive updates.
 */
export function positionCubes(cubeGroup: Group, cubes: CubeData[]): Mesh[] {
  // Clear existing children and release GPU resources.
  while (cubeGroup.children.length > 0) {
    const child = cubeGroup.children[0]
    cubeGroup.remove(child)
    disposeObject3D(child)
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
 * rotate slightly, and sit further back in Z for a theatrical carousel arc.
 */
export function updateCarouselDepth(
  meshes: Mesh[],
  cubes: CubeData[],
  selectedIndex: number,
): void {
  const SCALE_RATE = 0.18
  const MIN_SCALE = 0.42
  const Z_STEP = 0.75
  const MAX_YAW = 0.35

  for (let i = 0; i < meshes.length; i++) {
    const mesh = meshes[i]
    const dist = Math.abs(i - selectedIndex)

    const scale = Math.max(MIN_SCALE, 1.0 / (1.0 + dist * SCALE_RATE))
    mesh.scale.setScalar(scale)

    const signedDist = i - selectedIndex
    mesh.position.z = -Math.min(8, dist * Z_STEP)
    mesh.rotation.y = Math.max(-MAX_YAW, Math.min(MAX_YAW, signedDist * 0.08))
    mesh.rotation.x = -Math.min(0.08, dist * 0.01)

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
