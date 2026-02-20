/**
 * Root React component composing the full dolt-explorer layout:
 * HUD (top, 8 rows) + 3D scene (middle, imperative) + StatusBar (bottom).
 *
 * The Three.js scene is managed imperatively via FrameBufferRenderable
 * and ThreeCliRenderer — React only handles the 2D overlay panels.
 */

import { useCallback, useEffect, useRef, useState } from "react"
import { useKeyboard, useRenderer } from "@opentui/react"
import {
  FrameBufferRenderable,
  RGBA,
  BloomEffect,
} from "@opentui/core"
import { ThreeCliRenderer } from "@opentui/core/3d"
import type { Mesh, Group } from "three"

import type { ContextData, CubeData, RecordContent } from "./data/types"
import { loadContext, buildCubeStream } from "./data/context"
import { openStore, type Store } from "./data/db"
import { createScene, VOID_COLOR } from "./scene/setup"
import { createGridFloor } from "./scene/grid"
import { createSun } from "./scene/sun"
import { positionCubes, updateCarouselDepth } from "./scene/cubes"
import { createGlowState, updateGlow, type GlowState } from "./scene/glow"
import {
  createScrollState,
  stepScroll,
  tickScroll,
  type ScrollState,
} from "./scene/scroll"
import { HUD } from "./ui/HUD"
import { StatusBar } from "./ui/StatusBar"

/** Height reserved for 2D UI: 8 HUD rows + 1 status bar row. */
const UI_ROWS = 9

interface AppProps {
  contextPath: string
  dbPath: string
  watchEnabled: boolean
  refreshMs: number
}

export function App({ contextPath, dbPath, watchEnabled, refreshMs }: AppProps) {
  const renderer = useRenderer()

  // --- Reactive state for 2D overlay ---
  const [contextData, setContextData] = useState<ContextData | null>(null)
  const [cubes, setCubes] = useState<CubeData[]>([])
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [selectedRecord, setSelectedRecord] = useState<RecordContent | null>(null)
  const [refreshFlash, setRefreshFlash] = useState(false)

  // --- Refs for imperative 3D scene state (not React-managed) ---
  const sceneRef = useRef<{
    engine: ThreeCliRenderer
    framebuffer: FrameBufferRenderable
    meshes: Mesh[]
    cubeGroup: Group
    scroll: ScrollState
    glow: GlowState
    frame: number
    store: Store | null
    cubes: CubeData[]
    bloom: BloomEffect
  } | null>(null)

  // --- Load context data ---
  const loadData = useCallback(() => {
    try {
      const ctx = loadContext(contextPath)
      const stream = buildCubeStream(ctx)
      setContextData(ctx)
      setCubes(stream)
      return { ctx, stream }
    } catch (e) {
      console.error("Failed to load context:", e)
      return null
    }
  }, [contextPath])

  // --- Initialize 3D scene ---
  useEffect(() => {
    const data = loadData()
    if (!data) return

    const cliRenderer = renderer
    const WIDTH = cliRenderer.terminalWidth
    const HEIGHT = cliRenderer.terminalHeight

    // Create the Three.js scene (directional lights, fog, background)
    const { scene, camera, cubeGroup } = createScene()

    // Add the neon grid floor
    const grid = createGridFloor()
    scene.add(grid)

    // Add the synthwave sun backdrop
    const sun = createSun()
    scene.add(sun)

    // Create FrameBufferRenderable for the 3D scene
    const framebuffer = new FrameBufferRenderable(cliRenderer, {
      id: "three-scene",
      width: WIDTH,
      height: HEIGHT - UI_ROWS,
      position: "absolute",
      left: 0,
      top: 8, // below the 8-row HUD
      zIndex: 0,
      respectAlpha: false,
    })
    cliRenderer.root.add(framebuffer)

    // Initialize Three.js WebGPU renderer
    const bgColor = VOID_COLOR
    const r = ((bgColor >> 16) & 0xff) / 255
    const g = ((bgColor >> 8) & 0xff) / 255
    const b = (bgColor & 0xff) / 255
    const engine = new ThreeCliRenderer(cliRenderer, {
      width: WIDTH,
      height: HEIGHT - UI_ROWS,
      backgroundColor: RGBA.fromValues(r, g, b, 1),
    })
    engine.setActiveCamera(camera)

    // Position cubes in the scene, shifted toward the viewer
    const meshes = positionCubes(cubeGroup, data.stream)
    cubeGroup.position.z = 3

    // Open the SQLite store (may not exist)
    const store = openStore(dbPath)

    // Scroll and glow state
    const scroll = createScrollState(data.stream.length)
    const glow = createGlowState()

    // Post-processing bloom — threshold raised so only the brightest areas glow
    const bloom = new BloomEffect(0.5, 1.0, 2)

    // Query the initial selected record so HUD populates immediately
    if (data.stream.length > 0 && store) {
      const firstCube = data.stream[0]
      const record = store.queryRecord(firstCube.pointer)
      setSelectedRecord(record)
    }

    // Store refs for frame callback and keyboard handler
    sceneRef.current = {
      engine,
      framebuffer,
      meshes,
      cubeGroup,
      scroll,
      glow,
      frame: 0,
      store,
      cubes: data.stream,
      bloom,
    }

    // Initialize the WebGPU engine, then start the render loop
    engine.init().then(() => {
      cliRenderer.setFrameCallback(async (deltaMs) => {
        const state = sceneRef.current
        if (!state) return

        state.frame++
        const deltaTime = deltaMs / 1000

        // Lerp scroll animation (keyboard handler does the discrete stepping)
        tickScroll(state.scroll)

        // Move the cube group to the scroll offset
        state.cubeGroup.position.x = state.scroll.currentOffset

        // Update emissive glow on all cubes
        updateGlow(state.meshes, state.scroll.selectedIndex, state.glow, state.frame)

        // Carousel arc: taper size and push cubes back in Z away from center
        updateCarouselDepth(state.meshes, state.cubes, state.scroll.selectedIndex)

        // Render the Three.js scene to the framebuffer
        const fb = state.framebuffer.frameBuffer
        fb.clear(RGBA.fromValues(r, g, b, 1))
        await state.engine.drawScene(scene, fb, deltaTime)

        // Apply bloom post-processing
        state.bloom.apply(fb)
      })
    }).catch((err) => {
      console.error("WebGPU init failed:", err)
    })

    // Handle terminal resize
    const onResize = (w: number, h: number) => {
      const state = sceneRef.current
      if (!state) return
      state.framebuffer.frameBuffer.resize(w, h - UI_ROWS)
      engine.setSize(w, h - UI_ROWS, true)
      camera.aspect = engine.aspectRatio
      camera.updateProjectionMatrix()
    }
    cliRenderer.on("resize", onResize)

    // Auto-refresh watcher
    let refreshInterval: ReturnType<typeof setInterval> | null = null
    if (watchEnabled) {
      refreshInterval = setInterval(() => {
        const result = loadData()
        if (result) {
          const state = sceneRef.current
          if (state) {
            state.cubes = result.stream
            state.meshes = positionCubes(state.cubeGroup, result.stream)
            state.scroll.cubeCount = result.stream.length
          }
        }
      }, refreshMs)
    }

    // Cleanup on unmount
    return () => {
      cliRenderer.off("resize", onResize)
      cliRenderer.clearFrameCallbacks()
      if (refreshInterval) clearInterval(refreshInterval)
      engine.destroy()
      cliRenderer.root.remove("three-scene")
      sceneRef.current?.store?.close()
      sceneRef.current = null
    }
  }, [contextPath, dbPath, watchEnabled, refreshMs, loadData])

  // --- Keyboard input (discrete stepping, no intent/release system) ---
  useKeyboard((key: any) => {
    const state = sceneRef.current
    if (!state) return

    if (key.name === "q") {
      renderer.destroy()
      return
    }

    // Arrow keys: step one cube per keypress (terminal repeat handles hold)
    if (key.name === "left" || key.name === "right") {
      const dir = key.name === "left" ? -1 : 1
      const changed = stepScroll(state.scroll, dir, state.cubes, state.glow, state.frame)
      if (changed) {
        setSelectedIndex(state.scroll.selectedIndex)
        // Query DB for the selected cube's record
        const cube = state.cubes[state.scroll.selectedIndex]
        if (state.store && cube) {
          setSelectedRecord(state.store.queryRecord(cube.pointer))
        }
      }
    }

    // Refresh context data
    if (key.name === "r") {
      const result = loadData()
      if (result) {
        state.cubes = result.stream
        state.meshes = positionCubes(state.cubeGroup, result.stream)
        state.scroll.cubeCount = result.stream.length
      }
      // Flash refresh indicator
      setRefreshFlash(true)
      setTimeout(() => setRefreshFlash(false), 1500)
    }
  })

  // --- Derived state for HUD ---
  const selectedCube = cubes[selectedIndex] ?? null

  return (
    <box style={{ flexDirection: "column", width: "100%", height: "100%", zIndex: 10 }}>
      {/* HUD: top 8 rows */}
      <box style={{ zIndex: 20, backgroundColor: "#0D0221" }}>
        <HUD
          selected={selectedCube}
          record={selectedRecord}
          width={renderer.terminalWidth}
        />
      </box>

      {/* 3D scene occupies middle via FrameBufferRenderable (imperative, not React) */}
      {/* Spacer to push status bar to bottom */}
      <box style={{ flexGrow: 1 }} />

      {/* Status bar: bottom row */}
      <box style={{ zIndex: 20, backgroundColor: "#0D0221" }}>
        <StatusBar
          sessionId={contextData?.sessionId ?? ""}
          estimatedTokens={contextData?.estimatedTokens ?? 0}
          availableTokens={contextData?.budget.availableTokens ?? 0}
          selectedIndex={selectedIndex}
          cubeCount={cubes.length}
          refreshFlash={refreshFlash}
        />
      </box>
    </box>
  )
}
