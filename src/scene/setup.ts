/**
 * Three.js scene creation: camera, lights, fog, and background.
 *
 * Lighting approach from real synthwave examples:
 * - Hemisphere ambient for sky/ground color separation
 * - Magenta/cyan side keys for synthwave split lighting
 * - Cool rim and warm top fill for edge readability
 * - Fog for depth but gentle enough to keep cubes visible
 */

import {
  Scene,
  PerspectiveCamera,
  HemisphereLight,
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

  // Gentle exponential fog — distant cubes and grid fade into the void.
  scene.fog = new FogExp2(VOID_COLOR, 0.014)

  // Camera at original distance (same cube size), tilted up so cubes sit in bottom half.
  const camera = new PerspectiveCamera(58, 1, 0.1, 120)
  camera.position.set(0, 4.6, 15.2)
  camera.lookAt(0, 3.0, 0)
  scene.add(camera)

  // Hemisphere ambient for cool sky / warm ground separation.
  const hemi = new HemisphereLight(0x6622aa, 0x120022, 0.32)
  scene.add(hemi)

  // Warm top fill brings out top-face curvature on rounded cubes.
  const topFill = new DirectionalLight(0xffb86b, 0.28)
  topFill.position.set(0, 11, 6)
  topFill.target.position.set(0, 0, 0)
  scene.add(topFill)
  scene.add(topFill.target)

  // Magenta key from left.
  const magentaLight = new DirectionalLight(0xff1cd2, 0.92)
  magentaLight.position.set(-14, 3, 7)
  magentaLight.target.position.set(0, 0, 0)
  scene.add(magentaLight)
  scene.add(magentaLight.target)

  // Cyan key from right.
  const cyanLight = new DirectionalLight(0x00e6ff, 0.95)
  cyanLight.position.set(14, 3, 7)
  cyanLight.target.position.set(0, 0, 0)
  scene.add(cyanLight)
  scene.add(cyanLight.target)

  // Faint cool rim from behind to separate cube silhouettes from the horizon.
  const rimLight = new DirectionalLight(0x80a8ff, 0.3)
  rimLight.position.set(0, 4, -15)
  rimLight.target.position.set(0, 0.8, 4)
  scene.add(rimLight)
  scene.add(rimLight.target)

  // Group for all cubes — translating this group scrolls the strip
  const cubeGroup = new Group()
  scene.add(cubeGroup)

  return { scene, camera, cubeGroup }
}
