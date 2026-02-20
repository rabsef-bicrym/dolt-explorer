# Turn Anomaly Kinds (Post-Fix)

This file tracks turn payload shapes that are valid but semantically atypical.  
After local parser fixes in `src/data/db.ts`, these are now renderable in the UI, but they still deserve explicit UX treatment decisions.

## Why this list exists
- `dolt.context.json` only stores pointers and metadata.
- Full turn payloads live in `dolt.db`.
- Some turn payloads are not plain text chat turns and need special display semantics.

## Anomalous turn kinds and example IDs

### 1. Assistant tool-call-only turns
- Meaning: assistant emitted tool calls without any user-facing text block.
- Current rendering: shown as `[tool call] ...` lines.
- Example:
  - short ID: `0x085482:1`
  - pointer: `turn:bc6181aa-a75b-49e0-b809-1f631956abf5:1771623085482:1`

### 2. Tool-result turns (`role="toolResult"`)
- Meaning: tool execution result messages (status/output) represented as turns.
- Current rendering: shown with `[tool result] <toolName> status=...` header plus text.
- Example:
  - short ID: `0x085484:1`
  - pointer: `turn:bc6181aa-a75b-49e0-b809-1f631956abf5:1771623085484:1`

### 3. Dolt accounting intercept wrappers
- Meaning: payload replaced/wrapped due to oversized accounting intercept.
- Current rendering: summarized as `[dolt intercept] ...` instead of raw JSON wall.
- Example:
  - short ID: `0x085489:1`
  - pointer: `turn:bc6181aa-a75b-49e0-b809-1f631956abf5:1771623085489:1`

### 4. Sub-agent history tool-result payloads
- Meaning: tool result where text block contains nested JSON transcript/history for a sub-agent session.
- Current rendering: condensed summary (`sessionKey`, message count, roles, last message) rather than dumping the full blob.
- Example:
  - short ID: `0x580533:1`
  - pointer: `turn:bc6181aa-a75b-49e0-b809-1f631956abf5:1771627580533:1`

### 5. Empty content-array turns
- Meaning: payload has `content: []` (often zero-token assistant artifacts).
- Current rendering: shown as `(empty turn content)` (not blank transcript).
- Example:
  - short ID: `0xfcaf6588`
  - pointer: `turn:bc6181aa-a75b-49e0-b809-1f631956abf5:msg:fcaf6588`

### 6. Image-bearing turns
- Meaning: turn contains media blocks (e.g. `type="image"` with base64 payload).
- Current rendering: shown as `[image] mime=...` plus any text block.
- Example:
  - short ID: `0xab1bd8f7`
  - pointer: `turn:bc6181aa-a75b-49e0-b809-1f631956abf5:msg:ab1bd8f7`

## Open UX questions (for joint review)
- Should thinking-only content be hidden by default, collapsed, or shown inline?
- For tool results, should details/status fields get a dedicated metadata panel row?
- For sub-agent history turns, should we offer an explicit "expand nested messages" view?
- For intercept turns, should we surface hash/reason in compact chips vs transcript text?
- For image turns, should we show size/source hints (not full base64) in transcript?
