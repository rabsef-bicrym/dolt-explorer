/**
 * Three.js scene creation: camera, lights, fog, and background.
 *
 * Lighting approach from real synthwave examples:
 * - Two side DirectionalLights (magenta + cyan) for the color split
 * - Very dim ambient so unlit areas aren't pure black
 * - Fog for depth but gentle enough to keep cubes visible
 * - NO spotlights, NO point lights — emissive intensity handles the glow
 */

import {
  Scene,
  PerspectiveCamera,
  AmbientLight,
  DirectionalLight,
  FogExp2,
  Color,
  Group,
} from "three"

/** Synthwave void background color: deep dark purple-black. */
export const VOID_COLOR = 0x0d0221

/** Create the base Three.js scene with lights, fog, and background. */
export function createScene(): {
  scene: Scene
  camera: PerspectiveCamera
  cubeGroup: Group
} {
  const scene = new Scene()
  scene.background = new Color(VOID_COLOR)

  // Gentle exponential fog — distant cubes and grid fade into the void
  scene.fog = new FogExp2(VOID_COLOR, 0.02)

  // Camera: pulled back with wide FOV to show several cubes
  const camera = new PerspectiveCamera(60, 1, 0.1, 100)
  camera.position.set(0, 5, 14)
  camera.lookAt(0, 0.5, 0)
  scene.add(camera)

  // Very dim ambient — just enough to keep unlit faces from being pure black
  const ambient = new AmbientLight(0x1a0033, 0.15)
  scene.add(ambient)

  // Subtle top-down fill for general cube definition
  const topFill = new DirectionalLight(0xffffff, 0.3)
  topFill.position.set(0, 10, 5)
  topFill.target.position.set(0, 0, 0)
  scene.add(topFill)
  scene.add(topFill.target)

  // Magenta side light from the left — even illumination, not a spotlight
  const magentaLight = new DirectionalLight(0xff00ff, 0.85)
  magentaLight.position.set(-15, 3, 5)
  magentaLight.target.position.set(0, 0, 0)
  scene.add(magentaLight)
  scene.add(magentaLight.target)

  // Cyan side light from the right
  const cyanLight = new DirectionalLight(0x00ffff, 0.85)
  cyanLight.position.set(15, 3, 5)
  cyanLight.target.position.set(0, 0, 0)
  scene.add(cyanLight)
  scene.add(cyanLight.target)

  // Group for all cubes — translating this group scrolls the strip
  const cubeGroup = new Group()
  scene.add(cubeGroup)

  return { scene, camera, cubeGroup }
}
