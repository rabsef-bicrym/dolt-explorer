package main

import (
	"encoding/json"
	"os"
	"sort"
	"time"
)

// ContextData represents the full dolt.context.json structure.
type ContextData struct {
	SessionID       string `json:"sessionId"`
	AssembledAt     string `json:"assembledAt"`
	EstimatedTokens int    `json:"estimatedTokens"`
	Budget          Budget `json:"budget"`
	Lanes           Lanes  `json:"lanes"`
}

// Budget holds the token budget configuration.
type Budget struct {
	AvailableTokens      int         `json:"availableTokens"`
	RuntimeReserveTokens int         `json:"runtimeReserveTokens"`
	LaneBudgets          LaneBudgets `json:"laneBudgets"`
}

// LaneBudgets holds per-lane token budgets.
type LaneBudgets struct {
	Bindle int `json:"bindle"`
	Leaf   int `json:"leaf"`
	Turn   int `json:"turn"`
}

// Lanes holds the three memory lanes.
type Lanes struct {
	Bindle []LaneItem `json:"bindle"`
	Leaf   []LaneItem `json:"leaf"`
	Turn   []LaneItem `json:"turn"`
}

// LaneItem is a single memory block in a lane.
type LaneItem struct {
	Pointer    string `json:"pointer"`
	TokenCount int    `json:"tokenCount"`
	EventTsMs  int64  `json:"eventTsMs"`
	Level      string `json:"level"`
}

// Block is a flattened, display-ready memory block for the timeline.
type Block struct {
	Pointer    string
	TokenCount int
	EventTime  time.Time
	Level      string // "bindle", "leaf", "turn"
}

// loadContext reads and parses the context JSON file.
func loadContext(path string) (*ContextData, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var ctx ContextData
	if err := json.Unmarshal(data, &ctx); err != nil {
		return nil, err
	}
	return &ctx, nil
}

// flattenBlocks merges all lane items into a sorted timeline.
// Order: bindles (oldest, most compressed) -> leaves -> turns (newest, raw).
// Within each level, sorted by event timestamp ascending.
func flattenBlocks(ctx *ContextData) []Block {
	var blocks []Block

	for _, item := range ctx.Lanes.Bindle {
		blocks = append(blocks, Block{
			Pointer:    item.Pointer,
			TokenCount: item.TokenCount,
			EventTime:  time.UnixMilli(item.EventTsMs),
			Level:      "bindle",
		})
	}
	for _, item := range ctx.Lanes.Leaf {
		blocks = append(blocks, Block{
			Pointer:    item.Pointer,
			TokenCount: item.TokenCount,
			EventTime:  time.UnixMilli(item.EventTsMs),
			Level:      "leaf",
		})
	}
	for _, item := range ctx.Lanes.Turn {
		blocks = append(blocks, Block{
			Pointer:    item.Pointer,
			TokenCount: item.TokenCount,
			EventTime:  time.UnixMilli(item.EventTsMs),
			Level:      "turn",
		})
	}

	// Stable sort: bindles first, then leaves, then turns; by time within each level
	levelOrder := map[string]int{"bindle": 0, "leaf": 1, "turn": 2}
	sort.SliceStable(blocks, func(i, j int) bool {
		li, lj := levelOrder[blocks[i].Level], levelOrder[blocks[j].Level]
		if li != lj {
			return li < lj
		}
		return blocks[i].EventTime.Before(blocks[j].EventTime)
	})

	return blocks
}

// laneUsage computes per-lane token totals from the context lanes.
func laneUsage(ctx *ContextData) (bindle, leaf, turn int) {
	for _, item := range ctx.Lanes.Bindle {
		bindle += item.TokenCount
	}
	for _, item := range ctx.Lanes.Leaf {
		leaf += item.TokenCount
	}
	for _, item := range ctx.Lanes.Turn {
		turn += item.TokenCount
	}
	return
}
