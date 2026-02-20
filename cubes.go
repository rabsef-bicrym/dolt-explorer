package main

import (
	"sort"
	"time"
)

const (
	cubeWidthBindle  = 11
	cubeWidthLeaf    = 9
	cubeWidthTurn    = 7
	cubeHeightBindle = 7
	cubeHeightLeaf   = 5
	cubeHeightTurn   = 4
	cubeGap          = 2
)

// CubeBlock is a flattened memory block enriched with cube dimensions.
type CubeBlock struct {
	Pointer    string
	TokenCount int
	EventTime  time.Time
	Level      string
	Tranche    string
	Width      int
	Height     int
	Index      int
}

// buildCubeStream maps flattened blocks into chronological cube metadata.
func buildCubeStream(ctx *ContextData) []CubeBlock {
	blocks := flattenBlocks(ctx)
	stream := make([]CubeBlock, len(blocks))

	for i, block := range blocks {
		width, height := cubeDimensions(block.Level)
		stream[i] = CubeBlock{
			Pointer:    block.Pointer,
			TokenCount: block.TokenCount,
			EventTime:  block.EventTime,
			Level:      block.Level,
			Tranche:    block.Level,
			Width:      width,
			Height:     height,
			Index:      i,
		}
	}

	sort.SliceStable(stream, func(i, j int) bool {
		if stream[i].EventTime.Equal(stream[j].EventTime) {
			return stream[i].Index < stream[j].Index
		}
		return stream[i].EventTime.Before(stream[j].EventTime)
	})

	for i := range stream {
		stream[i].Index = i
	}

	return stream
}

func cubeDimensions(level string) (width, height int) {
	switch level {
	case "bindle":
		return cubeWidthBindle, cubeHeightBindle
	case "leaf":
		return cubeWidthLeaf, cubeHeightLeaf
	case "turn":
		return cubeWidthTurn, cubeHeightTurn
	default:
		return 0, 0
	}
}
