package exercises

import "testing"

func TestLookup(t *testing.T) {
	e, ok := Lookup("0001")
	if !ok || e.N == "" {
		t.Fatalf("lookup 0001 = %v %v", e, ok)
	}
}
