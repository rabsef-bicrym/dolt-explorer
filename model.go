package main

import (
	"fmt"
	"strings"
	"time"

	"github.com/charmbracelet/bubbles/viewport"
	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/lipgloss"
)

// viewMode determines which panel has focus.
type viewMode int

const (
	modeTimeline viewMode = iota // browsing the block list
	modeDetail                   // viewing full payload (scrollable)
)

// --- Tea messages ---

type tickMsg time.Time

type contextLoadedMsg struct {
	ctx    *ContextData
	blocks []Block
	err    error
}

type storeOpenedMsg struct {
	store *Store
	err   error
}

type recordFetchedMsg struct {
	record *RecordContent
	err    error
}

// --- Model ---

// model is the Bubble Tea application state.
type model struct {
	// Configuration
	ctxPath      string
	dbPath       string
	watchEnabled bool
	refreshMs    int

	// Data
	ctx    *ContextData
	blocks []Block
	store  *Store

	// UI state
	cursor int      // selected block index in timeline
	mode   viewMode // current view mode
	vp     viewport.Model
	width  int
	height int
	ready  bool // true once we have a window size
	err    error

	// Currently fetched record (from DB) for the detail panel
	detailRecord *RecordContent

	// Animation frame counter for color cycling
	frame int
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
		return contextLoadedMsg{ctx: ctx, blocks: flattenBlocks(ctx)}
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

// fetchRecordCmd queries a record's payload from the database.
func fetchRecordCmd(store *Store, pointer string) tea.Cmd {
	return func() tea.Msg {
		if store == nil {
			return recordFetchedMsg{err: fmt.Errorf("database not connected")}
		}
		rc, err := store.QueryRecord(pointer)
		if err != nil {
			return recordFetchedMsg{err: err}
		}
		return recordFetchedMsg{record: rc}
	}
}

// tickCmd fires a tick after the configured interval for animation and refresh.
func tickCmd(ms int) tea.Cmd {
	return tea.Tick(time.Duration(ms)*time.Millisecond, func(t time.Time) tea.Msg {
		return tickMsg(t)
	})
}

// animTickCmd fires a fast tick for title color animation.
func animTickCmd() tea.Cmd {
	return tea.Tick(250*time.Millisecond, func(t time.Time) tea.Msg {
		return tickMsg(t)
	})
}

// --- Init ---

func (m model) Init() tea.Cmd {
	return tea.Batch(
		loadContextCmd(m.ctxPath),
		openStoreCmd(m.dbPath),
		animTickCmd(),
	)
}

// --- Update ---

func (m model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {

	case tea.WindowSizeMsg:
		m.width = msg.Width
		m.height = msg.Height
		m.ready = true
		// Size the viewport to fit the right panel's content area
		vpW, vpH := m.viewportDimensions()
		m.vp = viewport.New(vpW, vpH)
		if m.detailRecord != nil {
			m.vp.SetContent(m.renderDetailContent())
		}
		return m, nil

	case tea.KeyMsg:
		return m.handleKey(msg)

	case contextLoadedMsg:
		if msg.err != nil {
			m.err = msg.err
		} else {
			m.ctx = msg.ctx
			m.blocks = msg.blocks
			m.err = nil
			if m.cursor >= len(m.blocks) {
				m.cursor = max(0, len(m.blocks)-1)
			}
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

	case recordFetchedMsg:
		if msg.err != nil {
			m.detailRecord = nil
		} else {
			m.detailRecord = msg.record
			m.vp.SetContent(m.renderDetailContent())
			m.vp.GotoTop()
		}
		return m, nil

	case tickMsg:
		m.frame++
		var cmds []tea.Cmd
		// Reload context periodically if watch is enabled
		if m.watchEnabled && m.frame%20 == 0 {
			cmds = append(cmds, loadContextCmd(m.ctxPath))
		}
		cmds = append(cmds, animTickCmd())
		return m, tea.Batch(cmds...)
	}

	return m, nil
}

// handleKey dispatches keyboard input based on view mode.
func (m model) handleKey(msg tea.KeyMsg) (tea.Model, tea.Cmd) {
	key := msg.String()

	// Global keys
	switch key {
	case "q", "ctrl+c":
		if m.store != nil {
			m.store.Close()
		}
		return m, tea.Quit

	case "esc":
		if m.mode == modeDetail {
			m.mode = modeTimeline
			m.detailRecord = nil
			return m, nil
		}
	}

	// Mode-specific keys
	switch m.mode {
	case modeTimeline:
		return m.handleTimelineKey(key)
	case modeDetail:
		var cmd tea.Cmd
		m.vp, cmd = m.vp.Update(msg)
		return m, cmd
	}

	return m, nil
}

// handleTimelineKey processes navigation keys in the block list.
func (m model) handleTimelineKey(key string) (tea.Model, tea.Cmd) {
	switch key {
	case "up", "k":
		if m.cursor > 0 {
			m.cursor--
		}
	case "down", "j":
		if m.cursor < len(m.blocks)-1 {
			m.cursor++
		}
	case "home", "g":
		m.cursor = 0
	case "end", "G":
		m.cursor = max(0, len(m.blocks)-1)
	case "enter":
		if len(m.blocks) > 0 {
			m.mode = modeDetail
			return m, fetchRecordCmd(m.store, m.blocks[m.cursor].Pointer)
		}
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
	rows = append(rows, m.renderTitle())
	if m.ctx != nil {
		rows = append(rows, m.renderBudget())
	}
	rows = append(rows, m.renderMainArea())
	rows = append(rows, m.renderStatusBar())

	return lipgloss.JoinVertical(lipgloss.Left, rows...)
}

// --- Rendering ---

// viewportDimensions calculates the viewport size for the detail panel.
// Accounts for panel borders (2), padding (2 horiz), and chrome above/below.
func (m model) viewportDimensions() (int, int) {
	rightW := m.width - m.width/2
	vpW := rightW - 6 // border(2) + padding(2) + margin(2)
	if vpW < 20 {
		vpW = 20
	}
	// Main area height minus panel border (2)
	vpH := m.mainAreaHeight() - 2
	if vpH < 5 {
		vpH = 5
	}
	return vpW, vpH
}

// mainAreaHeight returns the available height for the central panels.
// Reserves space for: title(1) + budget(2) + status(2) + gaps
func (m model) mainAreaHeight() int {
	h := m.height - 6
	if h < 8 {
		h = 8
	}
	return h
}

// renderTitle produces the animated vaporwave title banner.
func (m model) renderTitle() string {
	title := "D O L T   C O N T E X T   E X P L O R E R"
	var styled strings.Builder
	styled.WriteString(" ░▒▓ ")
	for i, ch := range title {
		idx := (i + m.frame) % len(titleColors)
		s := lipgloss.NewStyle().Foreground(titleColors[idx]).Bold(true)
		styled.WriteString(s.Render(string(ch)))
	}
	styled.WriteString(" ▓▒░")

	return lipgloss.NewStyle().
		Width(m.width).
		Align(lipgloss.Center).
		Background(colorDarkBg).
		Render(styled.String())
}

// renderBudget shows per-lane token usage bars.
func (m model) renderBudget() string {
	bUsed, lUsed, tUsed := laneUsage(m.ctx)
	bMax := m.ctx.Budget.LaneBudgets.Bindle
	lMax := m.ctx.Budget.LaneBudgets.Leaf
	tMax := m.ctx.Budget.LaneBudgets.Turn
	total := bUsed + lUsed + tUsed
	avail := m.ctx.Budget.AvailableTokens

	barW := m.width/4 - 10
	if barW < 8 {
		barW = 8
	}

	// bar renders a single lane gauge
	bar := func(label string, used, budget int, fill, border lipgloss.Color) string {
		pct := 0.0
		if budget > 0 {
			pct = float64(used) / float64(budget)
		}
		if pct > 1.0 {
			pct = 1.0
		}
		filled := int(pct * float64(barW))
		empty := barW - filled

		gauge := lipgloss.NewStyle().Foreground(fill).Render(strings.Repeat("█", filled)) +
			lipgloss.NewStyle().Foreground(colorDimmer).Render(strings.Repeat("░", empty))

		lbl := lipgloss.NewStyle().Foreground(border).Bold(true).Width(7).Render(label)
		nums := dimStyle().Render(fmt.Sprintf(" %d/%d", used, budget))
		return lbl + gauge + nums
	}

	b := bar("BINDLE", bUsed, bMax, bindleFill, bindleBorder)
	l := bar("LEAF  ", lUsed, lMax, leafFill, leafBorder)
	t := bar("TURN  ", tUsed, tMax, turnFill, turnBorder)

	row := lipgloss.JoinHorizontal(lipgloss.Top, b, "  ", l, "  ", t)
	totalLine := dimStyle().Render(fmt.Sprintf("  Total: %d / %d available", total, avail))

	return lipgloss.NewStyle().
		Width(m.width).
		Padding(0, 1).
		Render(row + "\n" + totalLine)
}

// renderMainArea composes the timeline (left) and detail (right) panels.
func (m model) renderMainArea() string {
	leftW := m.width / 2
	rightW := m.width - leftW
	mainH := m.mainAreaHeight()

	// --- Left panel: timeline ---
	timeline := m.renderTimeline(leftW-4, mainH-2)
	leftPanel := panelStyle(leftW-1, colorDeepPurple).
		Height(mainH).
		Render(timeline)

	// --- Right panel: detail or quick summary ---
	var detail string
	if m.mode == modeDetail {
		detail = m.vp.View()
	} else {
		vpW, vpH := m.viewportDimensions()
		detail = m.renderQuickDetail(vpW, vpH)
	}

	// Pulse the detail border when in detail mode
	borderColor := colorMidBlue
	if m.mode == modeDetail {
		if m.frame%2 == 0 {
			borderColor = selectedBorderA
		} else {
			borderColor = selectedBorderB
		}
	}
	rightPanel := panelStyle(rightW-1, borderColor).
		Height(mainH).
		Render(detail)

	return lipgloss.JoinHorizontal(lipgloss.Top, leftPanel, rightPanel)
}

// renderTimeline renders the scrollable block list for the left panel.
func (m model) renderTimeline(width, height int) string {
	if len(m.blocks) == 0 {
		msg := "No blocks loaded"
		if m.err != nil {
			msg = fmt.Sprintf("Error: %v", m.err)
		}
		return lipgloss.NewStyle().
			Foreground(colorDimText).
			Width(width).
			Align(lipgloss.Center).
			Render("\n\n" + msg)
	}

	title := panelTitleStyle().Render("TIMELINE") +
		dimStyle().Render(fmt.Sprintf(" (%d blocks)", len(m.blocks))) + "\n"

	// Find max token count for proportional bar sizing
	maxTok := 1
	for _, b := range m.blocks {
		if b.TokenCount > maxTok {
			maxTok = b.TokenCount
		}
	}

	// Scrollable window: keep cursor visible
	visibleRows := height - 2
	if visibleRows < 1 {
		visibleRows = 1
	}
	scrollOffset := 0
	if m.cursor >= visibleRows {
		scrollOffset = m.cursor - visibleRows + 1
	}

	barMaxW := width / 4
	if barMaxW < 4 {
		barMaxW = 4
	}

	var lines []string
	end := scrollOffset + visibleRows
	if end > len(m.blocks) {
		end = len(m.blocks)
	}

	for i := scrollOffset; i < end; i++ {
		b := m.blocks[i]
		selected := i == m.cursor

		// Level-specific style
		var indicator string
		var fg, barColor lipgloss.Color
		switch b.Level {
		case "bindle":
			indicator = "◈"
			fg = colorMidPurple
			barColor = bindleFill
		case "leaf":
			indicator = "◇"
			fg = colorElecBlue
			barColor = leafFill
		default: // turn
			indicator = "◆"
			fg = colorHotPink
			barColor = turnFill
		}

		if selected {
			fg = colorWhite
			indicator = "▸"
		}

		// Proportional token bar
		pct := float64(b.TokenCount) / float64(maxTok)
		barW := int(pct * float64(barMaxW))
		if barW < 1 {
			barW = 1
		}
		bar := lipgloss.NewStyle().Foreground(barColor).Render(strings.Repeat("█", barW)) +
			lipgloss.NewStyle().Foreground(colorDimmer).Render(strings.Repeat("░", barMaxW-barW))

		// Truncated pointer
		ptr := b.Pointer
		maxPtrLen := 10
		if len(ptr) > maxPtrLen {
			ptr = ptr[:maxPtrLen] + "…"
		}

		// Compose the row
		lvl := fmt.Sprintf("%-6s", strings.ToUpper(b.Level))
		ts := b.EventTime.Format("Jan02 15:04")
		tok := fmt.Sprintf("%5d", b.TokenCount)

		line := fmt.Sprintf(" %s %s %s %s %stk %s",
			indicator, lvl, bar, ptr, tok, ts)

		style := lipgloss.NewStyle().Foreground(fg).Width(width)
		if selected {
			style = style.Background(colorDarkerBg).Bold(true)
		}

		lines = append(lines, style.Render(line))
	}

	// Scroll position indicator
	scrollInfo := ""
	if len(m.blocks) > visibleRows {
		scrollInfo = dimStyle().Render(
			fmt.Sprintf(" [%d/%d]", m.cursor+1, len(m.blocks)))
	}

	return title + strings.Join(lines, "\n") + "\n" + scrollInfo
}

// renderQuickDetail shows a brief summary of the selected block (timeline mode).
func (m model) renderQuickDetail(width, height int) string {
	title := panelTitleStyle().Render("DETAIL") + "\n\n"

	if len(m.blocks) == 0 {
		return title + dimStyle().Render("  No block selected")
	}

	b := m.blocks[m.cursor]
	lbl := labelStyle()
	val := valueStyle()

	var lines []string
	lines = append(lines, lbl.Render("  Pointer: ")+val.Render(b.Pointer))
	lines = append(lines, lbl.Render("  Level:   ")+val.Render(b.Level))
	lines = append(lines, lbl.Render("  Tokens:  ")+val.Render(fmt.Sprintf("%d", b.TokenCount)))
	lines = append(lines, lbl.Render("  Time:    ")+val.Render(b.EventTime.Format("2006-01-02 15:04:05")))
	lines = append(lines, "")

	// Show a preview if we have a fetched record that matches
	if m.detailRecord != nil && m.detailRecord.Pointer == b.Pointer {
		lines = append(lines, lbl.Render("  Session: ")+val.Render(m.detailRecord.SessionID))
		lines = append(lines, "")
		lines = append(lines, lbl.Render("  Preview:"))
		preview := extractPreview(m.detailRecord.Payload, width*3)
		wrapped := wordWrap(preview, width-4)
		for _, wl := range strings.Split(wrapped, "\n") {
			lines = append(lines, dimStyle().Render("  "+wl))
		}
	} else {
		hint := lipgloss.NewStyle().Foreground(colorDimText).Italic(true)
		lines = append(lines, hint.Render("  Press ENTER to view content"))
	}

	return title + strings.Join(lines, "\n")
}

// renderDetailContent formats the full record payload for the scrollable viewport.
func (m model) renderDetailContent() string {
	if m.detailRecord == nil {
		return dimStyle().Render("  Loading...")
	}

	lbl := labelStyle()
	val := valueStyle()

	var lines []string
	lines = append(lines, panelTitleStyle().Render("CONTENT"))
	lines = append(lines, "")
	lines = append(lines, lbl.Render("  Pointer: ")+val.Render(m.detailRecord.Pointer))
	lines = append(lines, lbl.Render("  Level:   ")+val.Render(m.detailRecord.Level))
	lines = append(lines, lbl.Render("  Tokens:  ")+val.Render(fmt.Sprintf("%d", m.detailRecord.TokenCount)))

	ts := time.UnixMilli(m.detailRecord.EventTsMs).Format("2006-01-02 15:04:05")
	lines = append(lines, lbl.Render("  Time:    ")+val.Render(ts))
	lines = append(lines, lbl.Render("  Session: ")+val.Render(m.detailRecord.SessionID))
	lines = append(lines, "")

	// Separator
	sep := lipgloss.NewStyle().Foreground(colorCyan).
		Render("  " + strings.Repeat("─", 30))
	lines = append(lines, sep)
	lines = append(lines, "")

	// Full formatted payload
	vpW, _ := m.viewportDimensions()
	payload := formatPayload(m.detailRecord.Payload)
	wrapped := wordWrap(payload, vpW-2)
	for _, wl := range strings.Split(wrapped, "\n") {
		lines = append(lines, "  "+wl)
	}

	return strings.Join(lines, "\n")
}

// renderStatusBar shows keybindings and session info at the bottom.
func (m model) renderStatusBar() string {
	var keys string
	switch m.mode {
	case modeTimeline:
		keys = "  ↑/↓ navigate  ENTER view  q quit"
	case modeDetail:
		keys = "  ↑/↓ scroll  ESC back  q quit"
	}

	keyStyle := lipgloss.NewStyle().
		Foreground(colorDimText).
		Background(colorDarkerBg)

	// Right-aligned session info
	status := ""
	if m.ctx != nil {
		status = dimStyle().Render(
			fmt.Sprintf("session: %s  assembled: %s",
				truncateStr(m.ctx.SessionID, 16),
				m.ctx.AssembledAt))
	}
	if m.store == nil {
		status += "  " + lipgloss.NewStyle().Foreground(colorGold).Render("⚠ no db")
	}

	return keyStyle.Width(m.width).Render(keys + "    " + status)
}

// renderError displays a full-screen error when context can't be loaded.
func (m model) renderError() string {
	errStyle := lipgloss.NewStyle().
		Foreground(colorHotPink).
		Bold(true).
		Padding(2, 4)

	return errStyle.Render(fmt.Sprintf(
		"Error loading context:\n\n  %v\n\nExpected file at:\n  %s\n\nPress q to quit.",
		m.err, m.ctxPath))
}

// --- Utilities ---

// wordWrap breaks text into lines that fit within the given width.
func wordWrap(text string, width int) string {
	if width <= 0 {
		return text
	}
	var result strings.Builder
	for _, line := range strings.Split(text, "\n") {
		if len(line) <= width {
			result.WriteString(line)
			result.WriteString("\n")
			continue
		}
		words := strings.Fields(line)
		lineLen := 0
		for i, word := range words {
			wLen := len(word)
			if i > 0 && lineLen+1+wLen > width {
				result.WriteString("\n")
				lineLen = 0
			} else if i > 0 {
				result.WriteString(" ")
				lineLen++
			}
			result.WriteString(word)
			lineLen += wLen
		}
		result.WriteString("\n")
	}
	return strings.TrimRight(result.String(), "\n")
}
