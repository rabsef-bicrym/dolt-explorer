package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"

	_ "modernc.org/sqlite"
)

// Store wraps the SQLite database connection for reading dolt records.
type Store struct {
	db *sql.DB
}

// RecordContent holds the content data retrieved for a single dolt record.
type RecordContent struct {
	Pointer    string
	Level      string
	TokenCount int
	Payload    string
	EventTsMs  int64
	SessionID  string
}

// openStore opens the dolt.db SQLite database in read-only mode.
func openStore(path string) (*Store, error) {
	db, err := sql.Open("sqlite", path+"?mode=ro")
	if err != nil {
		return nil, fmt.Errorf("open db: %w", err)
	}
	// Verify connection
	if err := db.Ping(); err != nil {
		db.Close()
		return nil, fmt.Errorf("ping db: %w", err)
	}
	return &Store{db: db}, nil
}

// Close closes the database connection.
func (s *Store) Close() error {
	if s.db != nil {
		return s.db.Close()
	}
	return nil
}

// QueryRecord fetches a single record's content by its pointer.
func (s *Store) QueryRecord(pointer string) (*RecordContent, error) {
	row := s.db.QueryRow(
		`SELECT pointer, level, token_count, COALESCE(payload_json, '{}'),
		        event_ts_ms, session_id
		 FROM dolt_records WHERE pointer = ?`, pointer)

	var rc RecordContent
	err := row.Scan(&rc.Pointer, &rc.Level, &rc.TokenCount,
		&rc.Payload, &rc.EventTsMs, &rc.SessionID)
	if err != nil {
		return nil, fmt.Errorf("query record %q: %w", pointer, err)
	}
	return &rc, nil
}

// QueryChildren fetches child records for a parent pointer (bindle->leaves, leaf->turns).
func (s *Store) QueryChildren(parentPointer string) ([]RecordContent, error) {
	rows, err := s.db.Query(
		`SELECT r.pointer, r.level, r.token_count,
		        COALESCE(r.payload_json, '{}'), r.event_ts_ms, r.session_id
		 FROM dolt_records r
		 JOIN dolt_lineage l ON r.pointer = l.child_pointer
		 WHERE l.parent_pointer = ?
		 ORDER BY l.child_index`, parentPointer)
	if err != nil {
		return nil, fmt.Errorf("query children of %q: %w", parentPointer, err)
	}
	defer rows.Close()

	var children []RecordContent
	for rows.Next() {
		var rc RecordContent
		if err := rows.Scan(&rc.Pointer, &rc.Level, &rc.TokenCount,
			&rc.Payload, &rc.EventTsMs, &rc.SessionID); err != nil {
			return nil, fmt.Errorf("scan child: %w", err)
		}
		children = append(children, rc)
	}
	return children, rows.Err()
}

// formatPayload attempts to extract readable text from a payload JSON string.
// It looks for common content structures (role/content, summary, text fields)
// and falls back to pretty-printed JSON.
func formatPayload(payload string) string {
	if payload == "" || payload == "{}" {
		return "(empty payload)"
	}

	// Try to parse as JSON object
	var obj map[string]interface{}
	if err := json.Unmarshal([]byte(payload), &obj); err != nil {
		// Not JSON — return raw text, cleaned up
		return payload
	}

	var out strings.Builder

	// Extract role if present
	if role, ok := obj["role"].(string); ok {
		out.WriteString(fmt.Sprintf("[%s]\n\n", strings.ToUpper(role)))
	}

	// Extract content — could be string or array of content blocks
	if content, ok := obj["content"].(string); ok {
		out.WriteString(content)
		return out.String()
	}
	if contentArr, ok := obj["content"].([]interface{}); ok {
		for _, item := range contentArr {
			if block, ok := item.(map[string]interface{}); ok {
				if text, ok := block["text"].(string); ok {
					out.WriteString(text)
					out.WriteString("\n")
				}
				if blockType, ok := block["type"].(string); ok && blockType == "tool_use" {
					name, _ := block["name"].(string)
					out.WriteString(fmt.Sprintf("\n[Tool Use: %s]\n", name))
				}
				if blockType, ok := block["type"].(string); ok && blockType == "tool_result" {
					out.WriteString("\n[Tool Result]\n")
					if text, ok := block["content"].(string); ok {
						out.WriteString(text)
						out.WriteString("\n")
					}
				}
			}
		}
		if out.Len() > 0 {
			return out.String()
		}
	}

	// Try summary field (common in leaves/bindles)
	if summary, ok := obj["summary"].(string); ok {
		out.WriteString(summary)
		return out.String()
	}

	// Fallback: pretty-print the JSON
	pretty, err := json.MarshalIndent(obj, "", "  ")
	if err != nil {
		return payload
	}
	return string(pretty)
}

// extractPreview pulls a short preview string from the payload for the detail panel.
func extractPreview(payload string, maxLen int) string {
	if payload == "" || payload == "{}" {
		return "(no content)"
	}

	var obj map[string]interface{}
	if err := json.Unmarshal([]byte(payload), &obj); err != nil {
		return truncateStr(payload, maxLen)
	}

	// Look for readable content fields
	if content, ok := obj["content"].(string); ok {
		return truncateStr(content, maxLen)
	}
	if summary, ok := obj["summary"].(string); ok {
		return truncateStr(summary, maxLen)
	}
	if contentArr, ok := obj["content"].([]interface{}); ok {
		for _, item := range contentArr {
			if block, ok := item.(map[string]interface{}); ok {
				if text, ok := block["text"].(string); ok {
					return truncateStr(text, maxLen)
				}
			}
		}
	}

	return truncateStr(payload, maxLen)
}

// truncateStr truncates a string to maxLen characters, adding ellipsis.
func truncateStr(s string, maxLen int) string {
	// Remove newlines for preview
	s = strings.ReplaceAll(s, "\n", " ")
	s = strings.ReplaceAll(s, "\r", "")
	if len(s) > maxLen {
		return s[:maxLen] + "..."
	}
	return s
}
