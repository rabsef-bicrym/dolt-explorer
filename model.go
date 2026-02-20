package main

import (
	"fmt"
	"strings"
	"time"

	tea "github.com/charmbracelet/bubbletea"
)

// --- Tea messages ---

type tickMsg time.Time

type contextLoadedMsg struct {
	ctx *ContextData
	err error
}

type storeOpenedMsg struct {
	store *Store
	err   error
}

// --- Model ---

// model is the Bubble Tea application state.
type model struct {
	// Config (keep existing)
	ctxPath, dbPath string
	watchEnabled    bool
	refreshMs       int

	// Data (keep existing)
	ctx    *ContextData
	store  *Store
	blocks []CubeBlock

	// New scroll state
	scroll ScrollState

	// UI state
	width, height int
	ready         bool
	err           error
	frame         int // animation tick counter

	// HUD state (for later pebbles to populate)
	selectedRecord *RecordContent
}

// newModel creates a fresh model from CLI flags.
func newModel(ctxPath, dbPath string, watch bool, refreshMs int) model {
	return model{
		ctxPath:      ctxPath,
		dbPath:       dbPath,
		watchEnabled: watch,
		refreshMs:    refreshMs,
	}
}

// --- Commands ---

// loadContextCmd reads and parses the context JSON file.
func loadContextCmd(path string) tea.Cmd {
	return func() tea.Msg {
		ctx, err := loadContext(path)
		if err != nil {
			return contextLoadedMsg{err: err}
		}
		return contextLoadedMsg{ctx: ctx}
	}
}

// openStoreCmd opens the SQLite database in the background.
func openStoreCmd(path string) tea.Cmd {
	return func() tea.Msg {
		store, err := openStore(path)
		if err != nil {
			return storeOpenedMsg{err: err}
		}
		return storeOpenedMsg{store: store}
	}
}

// tickCmd fires a tick after the configured interval for animation and refresh.
func tickCmd(ms int) tea.Cmd {
	return tea.Tick(time.Duration(ms)*time.Millisecond, func(t time.Time) tea.Msg {
		return tickMsg(t)
	})
}

// --- Init ---

func (m model) Init() tea.Cmd {
	return tea.Batch(
		loadContextCmd(m.ctxPath),
		openStoreCmd(m.dbPath),
		tickCmd(m.refreshMs),
	)
}

// --- Update ---

func (m model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {

	case tea.WindowSizeMsg:
		m.width = msg.Width
		m.height = msg.Height
		m.ready = true
		m.scroll.Resize(msg.Width)
		return m, nil

	case tea.KeyMsg:
		switch msg.String() {
		case "q", "ctrl+c":
			if m.store != nil {
				_ = m.store.Close()
			}
			return m, tea.Quit
		case "left":
			m.scroll.ScrollLeft()
			return m, nil
		case "right":
			m.scroll.ScrollRight()
			return m, nil
		case "enter":
			// Reserved for future detail expansion.
			return m, nil
		}
		return m, nil

	case contextLoadedMsg:
		if msg.err != nil {
			m.err = msg.err
		} else {
			m.ctx = msg.ctx
			m.blocks = buildCubeStream(msg.ctx)
			m.scroll = NewScrollState(m.blocks, m.width)
			m.err = nil
		}
		return m, nil

	case storeOpenedMsg:
		// Non-fatal if DB is unavailable — we still show the context data
		if msg.err != nil {
			m.store = nil
		} else {
			m.store = msg.store
		}
		return m, nil

	case tickMsg:
		m.frame++
		cmds := []tea.Cmd{tickCmd(m.refreshMs)}
		if m.watchEnabled {
			cmds = append(cmds, loadContextCmd(m.ctxPath))
		}
		return m, tea.Batch(cmds...)
	}

	return m, nil
}

// --- View ---

func (m model) View() string {
	if !m.ready {
		return "\n  Loading..."
	}

	// Fatal error — no context data at all
	if m.err != nil && m.ctx == nil {
		return m.renderError()
	}

	var rows []string
	if hud := m.renderHUD(); hud != "" {
		rows = append(rows, hud)
	}
	rows = append(rows, m.renderCubeStrip())
	rows = append(rows, m.renderStatusBar())

	return strings.Join(rows, "\n")
}

// --- Rendering ---

// renderHUD is reserved for future HUD detail cards.
func (m model) renderHUD() string {
	return ""
}

// renderCubeStrip is reserved for the cube strip renderer pebble.
func (m model) renderCubeStrip() string {
	return "[cubes go here]"
}

// renderStatusBar shows keybindings and session info at the bottom.
func (m model) renderStatusBar() string {
	return "← → scroll | q quit"
}

// renderError displays a full-screen error when context can't be loaded.
func (m model) renderError() string {
	return fmt.Sprintf(
		"Error loading context:\n\n  %v\n\nExpected file at:\n  %s\n\nPress q to quit.",
		m.err, m.ctxPath,
	)
}
