package main

import (
	"fmt"
	"strings"
	"time"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/lipgloss"
)

// --- Tea messages ---

type tickMsg time.Time

const (
	animationFrameMs       = 16
	arrowIntentTimeoutTick = 3
	scrollRampTickTwo      = 10
	scrollRampTickThree    = 30
)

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
	glow   GlowState

	// UI state
	width, height   int
	ready           bool
	err             error
	frame           int // animation tick counter
	lastReloadFrame int

	// Scroll intent state for smooth key-repeat handling.
	scrollIntent    int
	lastArrowFrame  int
	intentTickCount int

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

// tickCmd fires a tick after the configured interval.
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
		tickCmd(animationFrameMs),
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
			m.setScrollIntent(-1)
			return m, nil
		case "right":
			m.setScrollIntent(1)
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
		m.expireScrollIntent()

		cmds := []tea.Cmd{tickCmd(animationFrameMs)}
		if m.applyScrollIntent() {
			cmds = append(cmds, m.refreshSelectedRecord())
		}
		if m.shouldReloadContext() {
			cmds = append(cmds, loadContextCmd(m.ctxPath))
		}
		return m, tea.Batch(cmds...)
	}

	return m, nil
}

// setScrollIntent stores the current scroll direction from arrow key input.
func (m *model) setScrollIntent(intent int) {
	if intent < -1 || intent > 1 {
		intent = 0
	}
	if m.scrollIntent != intent {
		m.intentTickCount = 0
	}
	m.scrollIntent = intent
	if intent != 0 {
		m.lastArrowFrame = m.frame
	}
}

// expireScrollIntent clears held-arrow intent when repeats stop arriving.
func (m *model) expireScrollIntent() {
	if m.scrollIntent == 0 {
		return
	}
	if m.frame-m.lastArrowFrame >= arrowIntentTimeoutTick {
		m.scrollIntent = 0
		m.intentTickCount = 0
	}
}

// applyScrollIntent advances scrolling each animation frame while intent is active.
func (m *model) applyScrollIntent() bool {
	if m.scrollIntent == 0 {
		m.intentTickCount = 0
		return false
	}

	m.intentTickCount++
	steps := scrollStepsForTickCount(m.intentTickCount)
	didScroll := false
	for i := 0; i < steps; i++ {
		var moved bool
		if m.scrollIntent < 0 {
			moved = m.scroll.ScrollLeft()
		} else {
			moved = m.scroll.ScrollRight()
		}
		if !moved {
			break
		}
		didScroll = true
	}

	if !didScroll {
		return false
	}

	m.glow.scrollDirection = m.scrollIntent
	m.glow.lastScrollFrame = m.frame
	m.selectedRecord = nil
	return true
}

// shouldReloadContext checks whether the configured refresh interval elapsed.
func (m *model) shouldReloadContext() bool {
	if !m.watchEnabled || m.refreshMs <= 0 {
		return false
	}

	elapsedMs := (m.frame - m.lastReloadFrame) * animationFrameMs
	if elapsedMs < m.refreshMs {
		return false
	}

	m.lastReloadFrame = m.frame
	return true
}

// scrollStepsForTickCount ramps scroll speed up during sustained key holds.
func scrollStepsForTickCount(tickCount int) int {
	if tickCount >= scrollRampTickThree {
		return 3
	}
	if tickCount >= scrollRampTickTwo {
		return 2
	}
	return 1
}

// --- View ---

func (m model) View() string {
	if !m.ready {
		return "\n  Loading..."
	}

	var rows []string
	// Fatal error — no context data at all.
	if m.err != nil && m.ctx == nil {
		rows = append(rows, m.renderError())
	} else {
		if hud := m.renderHUD(); hud != "" {
			rows = append(rows, hud)
		}
		if indicator := renderCursorIndicator(&m.scroll, m.width, m.frame); indicator != "" {
			rows = append(rows, indicator)
		}
		if strip := renderCubeStrip(&m.scroll, &m.glow, m.width, m.frame); strip != "" {
			rows = append(rows, strip)
		}
	}

	statusBar := m.renderStatusBar(m.width, m.ctx)
	usedHeight := lipgloss.Height(statusBar)
	for _, row := range rows {
		usedHeight += lipgloss.Height(row)
	}

	gridHeight := max(0, m.height-usedHeight)
	if grid := renderGridFloor(m.width, gridHeight); grid != "" {
		rows = append(rows, grid)
	}
	rows = append(rows, statusBar)

	return m.renderWithBackground(strings.Join(rows, "\n"))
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

// renderStatusBar shows keybindings and session info at the bottom.
func (m model) renderStatusBar(width int, ctx *ContextData) string {
	leftRaw := "← → scroll  enter expand  r refresh  q quit"

	estimatedTokens := 0
	availableTokens := 0
	sessionID := "--------"
	if ctx != nil {
		estimatedTokens = ctx.EstimatedTokens
		availableTokens = ctx.Budget.AvailableTokens
		sessionID = sessionSnippet(ctx.SessionID)
	}
	rightRaw := fmt.Sprintf("tokens: %d/%d  session: %s", estimatedTokens, availableTokens, sessionID)

	if width <= 0 {
		width = lipgloss.Width(leftRaw) + 1 + lipgloss.Width(rightRaw)
	}

	leftWidth := lipgloss.Width(leftRaw)
	rightWidth := lipgloss.Width(rightRaw)
	if leftWidth+1+rightWidth > width {
		remainingForLeft := width - rightWidth - 1
		if remainingForLeft < 0 {
			remainingForLeft = 0
		}
		leftRaw = truncateToWidth(leftRaw, remainingForLeft)
		leftWidth = lipgloss.Width(leftRaw)
	}
	if leftWidth+1+rightWidth > width {
		remainingForRight := width - leftWidth - 1
		if remainingForRight < 0 {
			remainingForRight = 0
		}
		rightRaw = truncateToWidth(rightRaw, remainingForRight)
		rightWidth = lipgloss.Width(rightRaw)
	}

	gap := width - leftWidth - rightWidth
	if gap < 1 {
		gap = 1
	}

	left := dimStyle().Render(leftRaw)
	right := dimStyle().Render(rightRaw)
	row := left + strings.Repeat(" ", gap) + right

	return lipgloss.NewStyle().
		Width(width).
		Background(colorDarkerBg).
		BorderTop(true).
		BorderStyle(lipgloss.NormalBorder()).
		BorderForeground(colorDimmer).
		Render(row)
}

// sessionSnippet returns a short session ID fragment for compact display.
func sessionSnippet(sessionID string) string {
	if sessionID == "" {
		return "--------"
	}
	if len(sessionID) <= 8 {
		return sessionID
	}
	return sessionID[:8]
}

// truncateToWidth clips text to fit the target width in terminal cells.
func truncateToWidth(text string, width int) string {
	if width <= 0 {
		return ""
	}
	if lipgloss.Width(text) <= width {
		return text
	}

	var out []rune
	currentWidth := 0
	for _, r := range text {
		rw := lipgloss.Width(string(r))
		if currentWidth+rw > width {
			break
		}
		out = append(out, r)
		currentWidth += rw
	}
	return string(out)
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

// renderWithBackground applies the terminal-wide synthwave background color.
func (m model) renderWithBackground(content string) string {
	style := lipgloss.NewStyle().Background(colorDarkBg)
	if m.width > 0 {
		style = style.Width(m.width)
	}
	if m.height > 0 {
		style = style.Height(m.height)
	}
	return style.Render(content)
}
