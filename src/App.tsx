/**
 * Root React component composing the full dolt-explorer layout:
 * 3D scene body (imperative) + floating overlay panels + StatusBar (bottom).
 *
 * The Three.js scene is managed imperatively via FrameBufferRenderable
 * and ThreeCliRenderer — React handles the overlay HUD and footer bar.
 */

import { useCallback, useEffect, useRef, useState } from "react"
import { useKeyboard, useRenderer } from "@opentui/react"
import {
  FrameBufferRenderable,
  RGBA,
  BloomEffect,
} from "@opentui/core"
import { ThreeCliRenderer, SuperSampleType } from "@opentui/core/3d"
import type { Mesh, Group } from "three"

import type { ContextData, CubeData, RecordContent } from "./data/types"
import { loadContext, buildCubeStream } from "./data/context"
import {
  extractFullText,
  extractTurnSpeaker,
  extractContentTypes,
  openStore,
  type Store,
  type TurnSpeaker,
  type ContentBlockType,
} from "./data/db"
import { createScene, VOID_COLOR } from "./scene/setup"
import { createGridFloor } from "./scene/grid"
import { createSun } from "./scene/sun"
import { positionCubes, updateCarouselDepth } from "./scene/cubes"
import { createGlowState, updateGlow, type GlowState } from "./scene/glow"
import {
  createScrollState,
  syncScrollToData,
  stepScroll,
  tickScroll,
  type ScrollState,
} from "./scene/scroll"
import { MetadataPanel } from "./ui/MetadataPanel"
import { TranscriptPanel, type InputMode } from "./ui/TranscriptPanel"
import { StatusBar } from "./ui/StatusBar"

/** Height reserved for 2D UI: footer status bar only. */
const UI_ROWS = 1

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
  const [refreshFlash, setRefreshFlash] = useState(false)

  // --- Overlay panel state (populated by syncSelectedData) ---
  const [selectedRecord, setSelectedRecord] = useState<RecordContent | null>(null)
  const [speaker, setSpeaker] = useState<TurnSpeaker | null>(null)
  const [contentTypes, setContentTypes] = useState<ContentBlockType[]>([])
  const [transcriptText, setTranscriptText] = useState("")
  const [transcriptScroll, setTranscriptScroll] = useState(0)
  const [inputMode, setInputMode] = useState<InputMode>("cubes")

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
    timeUniform: { value: number }
    frameCallback: ((deltaMs: number) => Promise<void>) | null
  } | null>(null)
  const refreshFlashTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastSelectedPointerRef = useRef("")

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

  /** Populate overlay panel React state from the selected cube and its DB record. */
  const syncSelectedData = useCallback(
    (store: Store | null, stream: CubeData[], index: number) => {
      const cube = stream[index] ?? null
      const pointer = cube?.pointer ?? ""
      const cubeChanged = pointer !== lastSelectedPointerRef.current
      lastSelectedPointerRef.current = pointer

      if (!cube) {
        setSelectedRecord(null)
        setSpeaker(null)
        setContentTypes([])
        setTranscriptText("")
        if (cubeChanged) setTranscriptScroll(0)
        return
      }

      let record: RecordContent | null = null
      let spk: TurnSpeaker | null = null
      let types: ContentBlockType[] = []
      let fullText = `${cube.tokenCount.toLocaleString()} tokens`

      if (store) {
        record = store.queryRecord(cube.pointer) ?? null
        if (record) {
          fullText = extractFullText(record.payload)
          if (cube.level === "turn") {
            spk = extractTurnSpeaker(record.payload)
            types = extractContentTypes(record.payload)
          }
        }
      }

      setSelectedRecord(record)
      setSpeaker(spk)
      setContentTypes(types)
      setTranscriptText(fullText)
      // Only reset scroll when the selected cube actually changes
      if (cubeChanged) setTranscriptScroll(0)
    },
    [],
  )

  /** Apply freshly loaded data to scene + React state while keeping selection valid. */
  const applyStreamToScene = useCallback(
    (state: NonNullable<typeof sceneRef.current>, stream: CubeData[]) => {
      state.cubes = stream
      state.meshes = positionCubes(state.cubeGroup, stream)
      syncScrollToData(state.scroll, stream)
      setSelectedIndex(state.scroll.selectedIndex)
      syncSelectedData(state.store, stream, state.scroll.selectedIndex)
    },
    [syncSelectedData],
  )

  /** Show a short "refreshed" confirmation in the status bar. */
  const flashRefresh = useCallback(() => {
    if (refreshFlashTimeoutRef.current) {
      clearTimeout(refreshFlashTimeoutRef.current)
    }
    setRefreshFlash(true)
    refreshFlashTimeoutRef.current = setTimeout(() => {
      setRefreshFlash(false)
      refreshFlashTimeoutRef.current = null
    }, 1500)
  }, [])

  /** Reload context and update the active scene, if mounted. */
  const refreshData = useCallback((): boolean => {
    const result = loadData()
    if (!result) return false

    const state = sceneRef.current
    if (state) {
      applyStreamToScene(state, result.stream)
    }
    return true
  }, [loadData, applyStreamToScene])

  // --- Initialize 3D scene ---
  useEffect(() => {
    const data = loadData()
    if (!data) return

    const cliRenderer = renderer
    const width = Math.max(1, cliRenderer.terminalWidth)
    const sceneHeight = Math.max(1, cliRenderer.terminalHeight - UI_ROWS)

    // Create the Three.js scene (directional lights, fog, background)
    const { scene, camera, cubeGroup } = createScene()

    // Add the neon grid floor
    const grid = createGridFloor()
    scene.add(grid)

    // Add the time-aware sun/moon backdrop
    const { mesh: sunMesh, timeUniform } = createSun()
    scene.add(sunMesh)

    // Create FrameBufferRenderable for the 3D scene
    const framebuffer = new FrameBufferRenderable(cliRenderer, {
      id: "three-scene",
      width,
      height: sceneHeight,
      position: "absolute",
      left: 0,
      top: 0,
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
      width,
      height: sceneHeight,
      backgroundColor: RGBA.fromValues(r, g, b, 1),
      superSample: SuperSampleType.GPU,
    })
    engine.setActiveCamera(camera)

    // Position cubes in the scene, shifted toward the viewer
    const meshes = positionCubes(cubeGroup, data.stream)
    cubeGroup.position.z = 5

    // Open the SQLite store (may not exist)
    const store = openStore(dbPath)

    // Scroll and glow state
    const scroll = createScrollState(data.stream)
    const glow = createGlowState()

    // Post-processing bloom — threshold raised so only the brightest areas glow
    const bloom = new BloomEffect(0.72, 0.72, 1.2)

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
      timeUniform,
      frameCallback: null,
    }
    setSelectedIndex(scroll.selectedIndex)
    syncSelectedData(store, data.stream, scroll.selectedIndex)

    // Initialize the WebGPU engine, then start the render loop
    let disposed = false
    engine.init().then(() => {
      if (disposed) return

      const frameCallback = async (deltaMs: number) => {
        const state = sceneRef.current
        if (!state || disposed) return

        state.frame++
        const deltaTime = deltaMs / 1000

        // TEMP: fast test cycle — 24h in ~48 seconds (revert to real clock after)
        state.timeUniform.value = ((Date.now() / 1000) * 0.5) % 24

        // Lerp scroll animation (keyboard handler does the discrete stepping)
        tickScroll(state.scroll)

        // Move the cube group to the scroll offset
        state.cubeGroup.position.x = state.scroll.currentOffset
        state.cubeGroup.position.y = Math.sin(state.frame * 0.012) * 0.04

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
      }

      cliRenderer.setFrameCallback(frameCallback)
      if (sceneRef.current) {
        sceneRef.current.frameCallback = frameCallback
      }
    }).catch((err) => {
      console.error("WebGPU init failed:", err)
    })

    // Handle terminal resize
    const onResize = (w: number, h: number) => {
      const state = sceneRef.current
      if (!state) return
      const sceneWidth = Math.max(1, w)
      const nextSceneHeight = Math.max(1, h - UI_ROWS)
      state.framebuffer.frameBuffer.resize(sceneWidth, nextSceneHeight)
      engine.setSize(sceneWidth, nextSceneHeight, true)
      camera.aspect = engine.aspectRatio
      camera.updateProjectionMatrix()
    }
    cliRenderer.on("resize", onResize)

    // Auto-refresh watcher
    let refreshInterval: ReturnType<typeof setInterval> | null = null
    if (watchEnabled) {
      const safeRefreshMs =
        Number.isFinite(refreshMs) && refreshMs > 0 ? Math.floor(refreshMs) : 5000
      refreshInterval = setInterval(() => {
        refreshData()
      }, safeRefreshMs)
    }

    // Cleanup on unmount
    return () => {
      disposed = true
      cliRenderer.off("resize", onResize)
      if (sceneRef.current?.frameCallback) {
        cliRenderer.removeFrameCallback(sceneRef.current.frameCallback)
      }
      if (refreshInterval) clearInterval(refreshInterval)
      if (refreshFlashTimeoutRef.current) {
        clearTimeout(refreshFlashTimeoutRef.current)
        refreshFlashTimeoutRef.current = null
      }
      cliRenderer.root.remove("three-scene")
      sceneRef.current?.store?.close()
      engine.destroy()
      sceneRef.current = null
    }
  }, [contextPath, dbPath, watchEnabled, refreshMs, loadData, refreshData, renderer, syncSelectedData])

  // --- Keyboard input: cubes mode (left/right) and transcript mode (up/down) ---
  useKeyboard((key) => {
    const state = sceneRef.current
    if (!state) return

    if (key.name === "q") {
      renderer.destroy()
      return
    }

    // Tab toggles input mode
    if (key.name === "tab") {
      setInputMode((prev) => (prev === "cubes" ? "transcript" : "cubes"))
      return
    }

    if (inputMode === "cubes") {
      // Arrow keys: step one cube per keypress (terminal repeat handles hold)
      if (key.name === "left" || key.name === "right") {
        const dir = key.name === "left" ? -1 : 1
        const changed = stepScroll(state.scroll, dir, state.cubes, state.glow, state.frame)
        if (changed) {
          setSelectedIndex(state.scroll.selectedIndex)
          syncSelectedData(state.store, state.cubes, state.scroll.selectedIndex)
        }
      }
    } else {
      // Transcript mode: up/down scrolls the transcript panel
      if (key.name === "up") {
        setTranscriptScroll((prev) => Math.max(0, prev - 1))
      }
      if (key.name === "down") {
        setTranscriptScroll((prev) => prev + 1)
      }
    }

    // Refresh context data (available in both modes)
    if (key.name === "r") {
      refreshData()
      flashRefresh()
    }
  })

  // Terminal height for transcript panel sizing
  const termHeight = renderer.terminalHeight

  // Currently selected cube for overlay panels
  const selectedCube = cubes[selectedIndex] ?? null

  return (
    <box style={{ flexDirection: "column", width: "100%", height: "100%", zIndex: 10 }}>
      {/* 3D scene occupies the body via FrameBufferRenderable (imperative, not React). */}
      <box style={{ flexGrow: 1 }} />

      {/* Floating overlay: metadata panel (left) */}
      <MetadataPanel
        selected={selectedCube}
        record={selectedRecord}
        speaker={speaker}
        contentTypes={contentTypes}
      />

      {/* Floating overlay: transcript panel (right) */}
      <TranscriptPanel
        text={transcriptText}
        scrollOffset={transcriptScroll}
        termHeight={termHeight}
        inputMode={inputMode}
      />

      {/* Status bar: bottom row */}
      <box style={{ zIndex: 20, backgroundColor: "#0D0221" }}>
        <StatusBar
          sessionId={contextData?.sessionId ?? ""}
          estimatedTokens={contextData?.estimatedTokens ?? 0}
          availableTokens={contextData?.budget.availableTokens ?? 0}
          selectedIndex={selectedIndex}
          cubeCount={cubes.length}
          refreshFlash={refreshFlash}
          inputMode={inputMode}
        />
      </box>
    </box>
  )
}
