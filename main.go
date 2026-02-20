package main

import (
	"flag"
	"fmt"
	"os"
	"path/filepath"

	tea "github.com/charmbracelet/bubbletea"
)

func main() {
	home, _ := os.UserHomeDir()
	defaultCtx := filepath.Join(home, ".openclaw", "agents", "main", "dolt.context.json")
	defaultDB := filepath.Join(home, ".openclaw", "agents", "main", "dolt.db")

	ctxPath := flag.String("context-path", defaultCtx, "Path to dolt.context.json")
	dbPath := flag.String("db-path", defaultDB, "Path to dolt.db")
	watch := flag.Bool("watch", true, "Auto-refresh on file changes")
	refreshMs := flag.Int("refresh-ms", 5000, "Refresh interval in milliseconds")
	agent := flag.String("agent", "main", "Agent name")
	flag.Parse()

	// If a non-default agent is specified, adjust paths accordingly
	if *agent != "main" {
		if *ctxPath == defaultCtx {
			*ctxPath = filepath.Join(home, ".openclaw", "agents", *agent, "dolt.context.json")
		}
		if *dbPath == defaultDB {
			*dbPath = filepath.Join(home, ".openclaw", "agents", *agent, "dolt.db")
		}
	}

	m := newModel(*ctxPath, *dbPath, *watch, *refreshMs)
	p := tea.NewProgram(m, tea.WithAltScreen())
	if _, err := p.Run(); err != nil {
		fmt.Fprintf(os.Stderr, "Error: %v\n", err)
		os.Exit(1)
	}
}
