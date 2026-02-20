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

type recordFetchedMsg struct {
	pointer string
	record  *RecordContent
	err     error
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
	dbDown bool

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

// fetchRecord loads one record from the DB for the selected cube.
func fetchRecord(store *Store, pointer string) tea.Cmd {
	return func() tea.Msg {
		rec, err := store.QueryRecord(pointer)
		if err != nil {
			return recordFetchedMsg{pointer: pointer, err: err}
		}

		// Leaves and bindles display a range end from their latest child event.
		children, err := store.QueryChildren(pointer)
		if err == nil {
			for _, child := range children {
				if child.EventTsMs > rec.EventTsMs {
					rec.EventTsMs = child.EventTsMs
				}
			}
		}

		return recordFetchedMsg{pointer: pointer, record: rec}
	}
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
		return m, m.refreshSelectedRecord()

	case tea.KeyMsg:
		switch msg.String() {
		case "q", "ctrl+c":
			if m.store != nil {
				_ = m.store.Close()
			}
			return m, tea.Quit
		case "left":
			if m.scroll.ScrollLeft() {
				m.selectedRecord = nil
				return m, m.refreshSelectedRecord()
			}
			return m, nil
		case "right":
			if m.scroll.ScrollRight() {
				m.selectedRecord = nil
				return m, m.refreshSelectedRecord()
			}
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
			m.selectedRecord = nil
		}
		return m, m.refreshSelectedRecord()

	case storeOpenedMsg:
		// Non-fatal if DB is unavailable — we still show the context data
		if msg.err != nil {
			m.store = nil
			m.dbDown = true
		} else {
			m.store = msg.store
			m.dbDown = false
		}
		m.selectedRecord = nil
		return m, m.refreshSelectedRecord()

	case recordFetchedMsg:
		selected := m.selectedBlock()
		if selected == nil || selected.Pointer != msg.pointer {
			return m, nil
		}
		if msg.err != nil {
			m.selectedRecord = &RecordContent{Payload: "transcript unavailable"}
			return m, nil
		}
		m.selectedRecord = msg.record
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
	if indicator := renderCursorIndicator(&m.scroll, m.width); indicator != "" {
		rows = append(rows, indicator)
	}
	rows = append(rows, m.renderCubeStrip())
	rows = append(rows, m.renderStatusBar())

	return strings.Join(rows, "\n")
}

// --- Rendering ---

// renderHUD is reserved for future HUD detail cards.
func (m model) renderHUD() string {
	selected := m.selectedBlock()
	if selected == nil {
		return ""
	}

	record := m.selectedRecord
	if m.dbDown {
		record = &RecordContent{Payload: "no database"}
	}

	return renderHUD(selected, record, m.width)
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

// selectedBlock returns the currently selected cube block if one exists.
func (m model) selectedBlock() *CubeBlock {
	if len(m.blocks) == 0 {
		return nil
	}
	selectedIndex := m.scroll.SelectedIndex()
	if selectedIndex < 0 || selectedIndex >= len(m.blocks) {
		return nil
	}
	return &m.blocks[selectedIndex]
}

// refreshSelectedRecord issues a fetch command for the currently selected record.
func (m model) refreshSelectedRecord() tea.Cmd {
	selected := m.selectedBlock()
	if selected == nil || m.store == nil || m.dbDown {
		return nil
	}
	return fetchRecord(m.store, selected.Pointer)
}
