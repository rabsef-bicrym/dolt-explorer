# Dolt Context Explorer TUI

## Overview

A beautiful terminal UI (TUI) built with Go + Bubble Tea + Lip Gloss that visualizes the live context window of OpenClaw's Dolt memory system. Think: a charm bracelet where each bead is a memory — bindles (compressed summaries of summaries), leaves (compressed summaries), and raw turns (live conversation messages) — all rendered as interactive blocks you can explore.

## Data Source

The TUI reads two files:

1. **`dolt.context.json`** — The current context window state. Located at `~/.openclaw/agents/main/dolt.context.json` (configurable via flag). Structure:

```json
{
  "sessionId": "uuid",
  "assembledAt": "ISO timestamp",
  "estimatedTokens": 11478,
  "budget": {
    "availableTokens": 200000,
    "runtimeReserveTokens": 0,
    "laneBudgets": {
      "bindle": 9000,
      "leaf": 9000,
      "turn": 44000
    }
  },
  "lanes": {
    "bindle": [...],  // Array of {pointer, tokenCount, eventTsMs, level}
    "leaf": [...],
    "turn": [...]
  }
}
```

2. **`dolt.db`** — SQLite database with full message history. Located at `~/.openclaw/agents/main/dolt.db`. You'll need to query this for content details when a user selects a block. Explore the schema yourself — it's a standard SQLite database.

## Visual Design

### Aesthetic: Vaporwave / Neon Futurism / Retro Futurist

- **Color palette:**
  - Deep purples (#6B2FA0, #9B59B6, #8E44AD)
  - Hot pinks (#FF1493, #FF69B4, #E91E63)
  - Electric blues (#00D4FF, #0099FF, #4FC3F7)
  - Neon cyan (#00FFFF, #76FF03)
  - Dark background (#0D0221, #1A0533)
- **Typography:** Use box-drawing characters, Unicode blocks (▓░▒█), braille patterns for density visualization
- **Animations:** Smooth cursor transitions, pulse/glow effects on selected blocks, subtle gradient shifts

### Layout

```
┌─────────────────────────────────────────────────────────────────┐
│  D O L T   C O N T E X T   E X P L O R E R      ░▒▓ v0.1  │
│  ═══════════════════════════════════════════════════════════════│
│                                                                 │
│  Context Usage: ████████░░░░░░░░░░░░░░░░░░░░░░  30% (60k/200k)│
│                                                                 │
│  ┌─────────────── Memory Timeline ──────────────────────────┐  │
│  │                                                           │  │
│  │  [BINDLE]  [BINDLE]   [LEAF]  [LEAF]   [turn] [turn]... │  │
│  │  ████████  ████████   ██████  ██████   ████   ████      │  │
│  │  █large█  █medium█   █med██  █sml██   ██     ██        │  │
│  │  ████████  ████████   ██████  ██████   ████   ████      │  │
│  │     ▲                                                     │  │
│  │     └── cursor here                                       │  │
│  └───────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌─── Block Detail ─────────────────────────────────────────┐  │
│  │  Type: BINDLE                                             │  │
│  │  Pointer: bindle:abc123:1234567890:def456                │  │
│  │  Tokens: 2,847                                            │  │
│  │  Timestamp: 2026-02-20 02:15:33 PST                      │  │
│  │  Content Preview:                                         │  │
│  │  "This chunk covers a late-night session discussing..."   │  │
│  │                                                           │  │
│  └───────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌─── Lane Budgets ─────────────────────────────────────────┐  │
│  │  Bindle: ░░░░░░░░░░░░░░░░  0/9,000 tokens               │  │
│  │  Leaf:   ██░░░░░░░░░░░░░░  837/9,000 tokens              │  │
│  │  Turn:   ████████████░░░░  9,564/44,000 tokens            │  │
│  └───────────────────────────────────────────────────────────┘  │
│                                                                 │
│  Session: bc6181aa • Assembled: 2026-02-20 04:21:53            │
│  ← → navigate  │  enter expand  │  r refresh  │  q quit       │
└─────────────────────────────────────────────────────────────────┘
```

### Block Sizing

Blocks should be **proportional to their token count**. A 3,000-token turn should be visually bigger than a 87-token turn. Use block height and/or width to represent size. The blocks should form a horizontal timeline from left (oldest/most compressed) to right (newest/raw).

### Block Colors

- **Bindles:** Deep purple with magenta glow — these are the most compressed, most distant memories
- **Leaves:** Electric blue with cyan accents — compressed but recent
- **Turns:** Hot pink gradient — raw, live, current conversation

### Interactions

- **Arrow keys (← →):** Navigate between blocks
- **Enter:** Expand block to show full content (query dolt.db if needed)
- **r:** Refresh context.json
- **q:** Quit
- **Tab:** Cycle between timeline view and detail panels
- **?:** Help overlay

### Animations

- **Cursor movement:** Smooth sliding highlight with trail effect
- **Block pulse:** Selected block gently pulses/breathes
- **Budget bars:** Animated fill on refresh
- **Header:** Subtle color cycling in the title (like old vaporwave aesthetics)
- **New data:** When refreshing, new blocks should slide in from the right

## Technical Requirements

- **Go 1.21+**
- **Bubble Tea** for TUI framework
- **Lip Gloss** for styling
- **Bubbles** for standard components (viewport, spinner, etc.)
- **go-sqlite3** or **modernc.org/sqlite** for reading dolt.db (prefer modernc for no CGO dependency)
- **File watching** for auto-refresh when context.json changes (fsnotify)

## CLI Flags

```
dolt-explorer [flags]

Flags:
  --context-path   Path to dolt.context.json (default: ~/.openclaw/agents/main/dolt.context.json)
  --db-path        Path to dolt.db (default: ~/.openclaw/agents/main/dolt.db)
  --watch          Auto-refresh on file changes (default: true)
  --refresh-ms     Manual refresh interval in ms (default: 5000)
  --agent          Agent name (default: "main")
```

## Build

```bash
go build -o dolt-explorer .
```

## Notes

- The context.json is written by OpenClaw on every API call, so it updates frequently during active conversation
- Block content from dolt.db may contain markdown, tool calls, system messages — render them readably
- The "pointer" field in each lane item is the key to look up content in dolt.db
- Keep it responsive — this should feel snappy even with 200+ turns in context
- Make it BEAUTIFUL. This is a showcase piece. Eric specifically asked for vaporwave aesthetic with animations. Don't hold back on the visual polish.
