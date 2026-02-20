#!/usr/bin/env bun

/**
 * dolt-explorer v2 — Synthwave memory palace TUI
 * OpenTUI + Three.js rewrite with real 3D WebGPU rendering.
 */

import { createCliRenderer } from "@opentui/core"
import { createRoot } from "@opentui/react"
import { join } from "path"
import { homedir } from "os"
import { parseArgs } from "util"

import { App } from "./App"

// --- CLI argument parsing ---
const { values } = parseArgs({
  args: Bun.argv.slice(2),
  options: {
    "context-path": { type: "string" },
    "db-path": { type: "string" },
    watch: { type: "boolean", default: true },
    "refresh-ms": { type: "string", default: "5000" },
    agent: { type: "string", default: "main" },
    help: { type: "boolean", default: false },
  },
  strict: false,
})

if (values.help) {
  console.log(`
dolt-explorer v2 — Synthwave memory palace TUI

Usage: bun run src/index.tsx [options]

Options:
  --context-path <path>  Path to dolt.context.json
  --db-path <path>       Path to dolt.db
  --watch                Auto-refresh on interval (default: true)
  --refresh-ms <ms>      Refresh interval in ms (default: 5000)
  --agent <name>         Agent name, sets default paths (default: "main")
  --help                 Show this help message
`)
  process.exit(0)
}

// Compute default paths based on agent name
const agentName = String(values.agent ?? "main")
const agentDir = join(homedir(), ".openclaw", "agents", agentName)

const contextPath = String(values["context-path"] ?? join(agentDir, "dolt.context.json"))
const dbPath = String(values["db-path"] ?? join(agentDir, "dolt.db"))
const watchEnabled = values.watch !== false
const refreshMs = parseInt(String(values["refresh-ms"] ?? "5000"), 10)

// --- Launch the TUI ---
const renderer = await createCliRenderer({
  exitOnCtrlC: true,
  targetFps: 60,
})

createRoot(renderer).render(
  <App
    contextPath={contextPath}
    dbPath={dbPath}
    watchEnabled={watchEnabled}
    refreshMs={refreshMs}
  />,
)
