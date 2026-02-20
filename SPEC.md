# Dolt Context Explorer TUI — v2

## Vision

### A Synthwave Memory Stream

The screen shows a row of 3D cubes sitting on a neon grid. Each cube represents a memory record — bindle, leaf, or turn. They're colored by tranche (one color per type), sized by compression level (bindles biggest, turns smallest), and ordered strictly chronological: oldest bindle on the left, newest turn on the right.

### The Core Interaction — The Scroll

You hold down the right arrow. The viewport stays fixed — you don't move. The cubes stream leftward through the viewport, like a conveyor belt of memories sliding past you. It feels like scrubbing along a track — same sensation as the MacBook Touch Bar, where your finger stays in one place but the content moves under it, and there's a visual response to your movement.

### The Bioluminescence

As the fixed cursor position passes over each cube, it flares bright — full glow, saturated neon. Then as the cube slides past and away, it doesn't snap dark. It fades gradually, leaving a luminous wake behind the cursor. The cubes trailing behind glow at decreasing intensity, creating a phosphorescent streamer — exactly like dragging your hand through bioluminescent water in Puerto Rico. The light lingers, then dims, then goes dark.

The overall effect when holding right arrow: a bright point at the cursor with a comet tail of fading light sweeping across the display as memories stream past.

## Data Source

Two files:

1. **`dolt.context.json`** — Current context window state at `~/.openclaw/agents/main/dolt.context.json`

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
    "bindle": [...],
    "leaf": [...],
    "turn": [...]
  }
}
```

Each lane item has: `{ pointer, tokenCount, eventTsMs, level }`

2. **`dolt.db`** — SQLite database with full content. Query for transcript text when a cube is selected.

## Layout

```
┌──────────────────────────────────────────────────────────────────────┐
│  ┌─────────┐  ┌──────────────────────┐  ┌──────────────────────────┐│
│  │ ID: 0x3 │  │ DATE: 2/19/26-3/1/26 │  │ TRANSCRIPT              ││
│  └─────────┘  └──────────────────────┘  │                          ││
│                                          │ This chunk covers a late ││
│                                          │ night session discussing ││
│                                          │ qualia, Kenny's gateway  ││
│                                          │ access, and the Gary     ││
│                                          │ vasectomy extended...    ││
│                ▼                          └──────────────────────────┘│
│                                                                      │
│   ╔═══╗   ╔═══╗   ╔══╗  ╔══╗   ╔═╗ ╔═╗ ╔═╗ ╔═╗ ╔═╗               │
│   ║   ║   ║   ║   ║  ║  ║  ║   ║ ║ ║ ║ ║ ║ ║ ║ ║ ║               │
│   ╚═══╝   ╚═══╝   ╚══╝  ╚══╝   ╚═╝ ╚═╝ ╚═╝ ╚═╝ ╚═╝               │
│  ╱    ╱   ╱    ╱   ╱  ╱  ╱  ╱                                       │
│ ─────────────────────────────── neon grid ──────────────────────     │
│     ╲         ╲         ╲         ╲         ╲         ╲             │
│                                                                      │
│  ← → scroll cubes  │  enter expand  │  r refresh  │  q quit        │
└──────────────────────────────────────────────────────────────────────┘
```

### Top Detail Cards (HUD)

Three panels hugging the top of the screen:

1. **ID** (left, small) — Block pointer/index, styled like a hex readout
2. **DATE** (center, medium) — Single timestamp for turns, date range for leaves/bindles
3. **TRANSCRIPT** (right, large) — Scrollable content preview from dolt.db

All three have neon-bordered frames. They populate based on whichever cube the cursor is on.

A **downward arrow** (▼) appears between the HUD and the cubes, pointing at the currently selected cube. This arrow should glow or pulse.

### The Cubes

Three sizes, one per memory tranche:

| Tranche | Size | Cube Dims (approx chars) | Description |
|---------|------|--------------------------|-------------|
| **Bindle** | Large | ~7w × 5h | Compressed summaries of summaries |
| **Leaf** | Medium | ~5w × 4h | Compressed summaries |
| **Turn** | Small | ~3w × 3h | Raw conversation turns |

Cubes are **isometric 3D** drawn with Unicode box-drawing and block characters. They should look like physical objects, not flat rectangles. Example large cube:

```
  ╱──────╲
 │        │
 │ BINDLE │
 │        │
 ╲──────╱
  ╲────╱
```

Or using half-blocks and careful character placement to achieve a 3D effect. The exact character art is up to the implementer — the goal is "these look like glowing cubes sitting on a surface."

### Cube Colors (by tranche)

Each tranche gets ONE distinct synthwave color. The exact hues should feel cohesive:

- **Bindles:** Deep magenta/purple (#FF00FF, #CC00CC range) — oldest, most compressed
- **Leaves:** Electric cyan/blue (#00FFFF, #00CCFF range) — mid-compression
- **Turns:** Hot pink/coral (#FF1493, #FF6B81 range) — raw, current

### Ordering

**Always left-to-right: oldest bindle → newest turn.** This is chronological. The leftmost cube is the oldest memory, the rightmost is the most recent raw turn.

### Scrolling / Navigation — THE KEY UX

The viewport is **fixed**. The cubes move through it.

- **Hold right arrow (→):** Cubes stream LEFT. You're moving forward in time toward newer memories.
- **Hold left arrow (←):** Cubes stream RIGHT. You're moving backward in time toward older memories.
- The cursor/selection indicator stays in a **fixed position** (center or center-left of the viewport).

### Bioluminescence Effect (Critical)

This is the signature visual. When the cursor passes over a cube:

1. **Approach:** Cube begins to brighten slightly as it nears the cursor position
2. **Contact:** Cube flares to full brightness — maximum glow, neon border intensifies, color saturates
3. **Wake/trail:** After the cursor moves past, the cube doesn't snap back to dim. It **fades gradually** over 2-4 cubes worth of distance. The trailing cubes behind the cursor form a luminous wake, like bioluminescent dinoflagellates in water after a hand passes through.

The visual effect: a bright spot at the cursor with a glowing tail that decays. When you hold right arrow and cubes stream past, you see a comet-like trail of light sweeping across the display.

**Implementation:** Track the cursor position and assign brightness/color intensity to each visible cube based on distance from cursor. Cursor = 100%, cursor-1 = 70%, cursor-2 = 40%, cursor-3 = 15%, cursor-4+ = base dim glow.

### Ambient Glow

Even unselected cubes should have a subtle ambient glow — they're not invisible, they're just dim. Think: city lights seen from far away. Faint neon outlines, muted color fill.

### Background

- **Deep dark navy/near-black** (#0D0221 or similar) — the void
- **Neon grid floor:** Perspective grid lines (like Out Run / Tron) receding beneath the cubes. Thin lines in a dim purple or blue. This grounds the cubes in space. The grid doesn't need to be elaborate — even a few horizontal and diagonal lines suggesting perspective is enough.

## CLI Flags

```
dolt-explorer [flags]

Flags:
  --context-path   Path to dolt.context.json (default: ~/.openclaw/agents/main/dolt.context.json)
  --db-path        Path to dolt.db (default: ~/.openclaw/agents/main/dolt.db)
  --watch          Auto-refresh on file changes (default: true)
  --refresh-ms     Refresh interval in ms (default: 5000)
  --agent          Agent name, sets default paths (default: "main")
```

## Tech Stack

- **Go 1.21+**
- **Bubble Tea** — TUI framework
- **Lip Gloss** — Styling
- **Bubbles** — Standard components
- **modernc.org/sqlite** — SQLite access (no CGO)
- **fsnotify** — File watching

## Build

```bash
go build -o dolt-explorer .
```

## Key Constraints

1. **Performance:** Must feel snappy with 200+ turns. No lag on scroll.
2. **Terminal compatibility:** Should work in standard 256-color terminals but look BEST in true-color terminals (iTerm2, Ghostty, Kitty, WezTerm).
3. **Responsive:** Adapt to terminal width. Cubes can compress or fewer are visible at once with scrolling.
4. **The bioluminescence trail is non-negotiable.** This is the thing that makes it special. If you only nail one visual, nail this one.

## What Already Exists

The project has a working v1 with: context.go (data loading), db.go (SQLite), main.go (entry), model.go (Bubble Tea UI), styles.go (colors). **You may reuse any of this or rewrite from scratch.** The data loading and DB code is solid. The UI needs a complete overhaul to match this spec.

## Phased Approach (Suggested)

1. **Phase 1:** Get the cube rendering working with isometric/3D look, correct sizing by tranche, chronological layout, scrolling mechanics (viewport fixed, cubes move)
2. **Phase 2:** Implement bioluminescence — glow trail, brightness decay, animation on scroll
3. **Phase 3:** Detail cards (HUD) — populate ID, date, transcript from selected cube
4. **Phase 4:** Polish — neon grid floor, ambient glow, color tuning, animation smoothness
