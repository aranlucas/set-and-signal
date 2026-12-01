package training

import (
	"testing"
	"time"
)

func TestTodayISOLocal(t *testing.T) {
	now := time.Date(2026, 8, 24, 1, 30, 0, 0, time.UTC)
	if got := TodayISO("America/Los_Angeles", now); got != "2026-08-23" {
		t.Fatalf("TodayISO = %q, want 2026-08-23", got)
	}
}
